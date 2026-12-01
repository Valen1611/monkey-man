/**
 * Centralized transaction balance management.
 * Ensures consistent atomic ledger updates across API routes and background workers.
 */

/**
 * Creates a transaction and applies the balance change to the associated wallet(s) atomically.
 *
 * Financial ledger rules:
 * - TRANSFER (or isInternalTransfer / toWalletId present):
 *     source wallet balance -= amount
 *     destination toWallet balance += amount
 * - INCOME:
 *     source wallet balance += amount
 * - EXPENSE (FIXED, VARIABLE, SAVINGS, or uncategorized):
 *     source wallet balance -= amount
 *   SAVINGS amounts are signed: > 0 moves money wallet → savings, < 0 brings it back
 *   (the same "-= amount" rule then credits the wallet).
 *
 * The applied direction is stored in `creditsWallet`, and reversals use it rather than the category.
 * A transaction left without a category keeps its direction, so uncategorizing never moves money.
 *
 * sourceMessageId (the email it came from) is recorded in the same database transaction. Its unique
 * key makes a second import of that email fail as a whole, balance included.
 *
 * savingsAccountId is only kept for SAVINGS-group transactions; it's cleared otherwise.
 */

const { toStoredDate } = require('./localDate');

/** Direction a transaction should have under a given category group. */
function creditsWalletFor(group, isTransfer) {
  return group === 'INCOME' && !isTransfer;
}

/** Direction that was actually applied to the wallet. `t` needs its category loaded. */
function appliedCreditsWallet(t) {
  return t.creditsWallet ?? creditsWalletFor(t.category ? t.category.group : null, Boolean(t.toWalletId));
}

/** Applies a transaction to its wallet(s), or undoes it with direction = -1. */
async function applyToWallets(tx, t, credits, direction = 1) {
  await tx.wallet.update({
    where: { id: t.walletId },
    data: { balance: { increment: direction * (credits ? t.amount : -t.amount) } },
  });
  if (t.toWalletId) {
    await tx.wallet.update({
      where: { id: t.toWalletId },
      data: { balance: { increment: direction * t.amount } },
    });
  }
}

/** Returns the savings account id to store, validating it exists and isn't archived. */
async function resolveSavingsAccountId(tx, group, savingsAccountId) {
  if (group !== 'SAVINGS' || !savingsAccountId) return null;
  const account = await tx.savingsAccount.findUnique({ where: { id: savingsAccountId } });
  if (!account || account.isArchived) {
    throw new Error('Invalid or archived savings account');
  }
  return account.id;
}

const TX_INCLUDE = {
  category: true,
  wallet: true,
  toWallet: true,
  savingsAccount: { select: { id: true, name: true, color: true } },
};
async function createTransactionWithBalance(prisma, data) {
  return await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { id: data.walletId } });
    if (!wallet || wallet.isDeleted) {
      throw new Error('Invalid or deleted source wallet');
    }

    if (data.toWalletId) {
      const toWallet = await tx.wallet.findUnique({ where: { id: data.toWalletId } });
      if (!toWallet || toWallet.isDeleted) {
        throw new Error('Invalid or deleted destination wallet');
      }
    }

    let category = null;
    if (data.categoryId) {
      category = await tx.category.findUnique({ where: { id: data.categoryId } });
      if (!category) {
        throw new Error('Invalid category ID');
      }
    }

    const savingsAccountId = await resolveSavingsAccountId(
      tx,
      category ? category.group : null,
      data.savingsAccountId
    );

    const creditsWallet = creditsWalletFor(
      category ? category.group : null,
      Boolean(data.isInternalTransfer || data.toWalletId)
    );

    const transaction = await tx.transaction.create({
      data: {
        amount: data.amount,
        date: toStoredDate(data.date),
        description: data.description || null,
        categoryId: category ? category.id : null,
        walletId: data.walletId,
        toWalletId: data.toWalletId || null,
        isAutomatic: data.isAutomatic !== undefined ? Boolean(data.isAutomatic) : false,
        creditsWallet,
        savingsAccountId,
      },
      include: TX_INCLUDE,
    });

    await applyToWallets(tx, transaction, creditsWallet);

    if (data.sourceMessageId) {
      await tx.importedEmail.create({ data: { messageId: data.sourceMessageId, transactionId: transaction.id } });
    }

    return transaction;
  });
}

/**
 * Reverses a transaction's balance changes and deletes the transaction record atomically.
 */
async function deleteTransactionWithBalance(prisma, id) {
  return await prisma.$transaction(async (tx) => {
    const t = await tx.transaction.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!t) return null;

    await applyToWallets(tx, t, appliedCreditsWallet(t), -1);

    await tx.transaction.delete({ where: { id } });
    return t;
  });
}

/**
 * Updates a transaction and reconciles balance changes atomically.
 */
async function updateTransactionWithBalance(prisma, id, updates) {
  return await prisma.$transaction(async (tx) => {
    const oldT = await tx.transaction.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!oldT) throw new Error('Transaction not found');

    // 1. Reverse old balance changes
    const oldCredits = appliedCreditsWallet(oldT);
    await applyToWallets(tx, oldT, oldCredits, -1);

    // 2. Validate new wallets if provided
    const newWalletId = updates.walletId !== undefined ? updates.walletId : oldT.walletId;
    const newToWalletId = updates.toWalletId !== undefined ? updates.toWalletId : oldT.toWalletId;
    const newAmount = updates.amount !== undefined ? updates.amount : oldT.amount;

    const wallet = await tx.wallet.findUnique({ where: { id: newWalletId } });
    if (!wallet || wallet.isDeleted) throw new Error('Invalid or deleted source wallet');

    if (newToWalletId) {
      const toWallet = await tx.wallet.findUnique({ where: { id: newToWalletId } });
      if (!toWallet || toWallet.isDeleted) throw new Error('Invalid or deleted destination wallet');
    }

    // Savings account only applies to SAVINGS-group transactions
    const newCategoryId = updates.categoryId !== undefined ? updates.categoryId || null : oldT.categoryId;
    const newCategory = newCategoryId ? await tx.category.findUnique({ where: { id: newCategoryId } }) : null;
    const newSavingsAccountId = await resolveSavingsAccountId(
      tx,
      newCategory ? newCategory.group : null,
      updates.savingsAccountId !== undefined ? updates.savingsAccountId : oldT.savingsAccountId
    );

    const newCredits = newCategory
      ? creditsWalletFor(newCategory.group, Boolean(newToWalletId))
      : oldCredits && !newToWalletId;

    // 3. Update the record
    const updated = await tx.transaction.update({
      where: { id },
      data: {
        ...(updates.description !== undefined ? { description: updates.description } : {}),
        ...(updates.amount !== undefined ? { amount: updates.amount } : {}),
        ...(updates.date !== undefined ? { date: toStoredDate(updates.date) } : {}),
        ...(updates.categoryId !== undefined ? { categoryId: updates.categoryId || null } : {}),
        ...(updates.walletId !== undefined ? { walletId: updates.walletId } : {}),
        ...(updates.toWalletId !== undefined ? { toWalletId: updates.toWalletId || null } : {}),
        ...(updates.isAutomatic !== undefined ? { isAutomatic: Boolean(updates.isAutomatic) } : {}),
        savingsAccountId: newSavingsAccountId,
        creditsWallet: newCredits,
      },
      include: TX_INCLUDE,
    });

    // 4. Apply new balance changes
    await applyToWallets(tx, updated, newCredits);

    return updated;
  });
}

/**
 * Updates a category. Moving it in or out of INCOME flips its transactions' direction, so their
 * wallets are corrected in the same database transaction.
 */
async function updateCategoryWithBalance(prisma, id, data) {
  return await prisma.$transaction(async (tx) => {
    const transactions = await tx.transaction.findMany({ where: { categoryId: id }, include: { category: true } });
    const category = await tx.category.update({ where: { id }, data });

    for (const t of transactions) {
      const before = appliedCreditsWallet(t);
      // Untouched group: keep what was applied
      const after = t.category.group === category.group ? before : creditsWalletFor(category.group, Boolean(t.toWalletId));
      if (after !== before) {
        await applyToWallets(tx, { ...t, toWalletId: null }, before, -1);
        await applyToWallets(tx, { ...t, toWalletId: null }, after);
      }
      if (t.creditsWallet !== after) {
        await tx.transaction.update({ where: { id: t.id }, data: { creditsWallet: after } });
      }
    }
    return category;
  });
}

/**
 * Deletes a category. Its transactions become uncategorized and keep their direction (balances
 * don't move), its rules are unlinked and its budgets deleted.
 */
async function deleteCategory(prisma, id) {
  await prisma.$transaction(async (tx) => {
    const category = await tx.category.findUniqueOrThrow({ where: { id } });
    // Older rows have no stored direction: record it while the group is still known
    await tx.transaction.updateMany({
      where: { categoryId: id, creditsWallet: null, toWalletId: null },
      data: { creditsWallet: creditsWalletFor(category.group, false) },
    });
    await tx.transaction.updateMany({ where: { categoryId: id }, data: { categoryId: null } });
    await tx.parserRule.updateMany({ where: { categoryId: id }, data: { categoryId: null } });
    await tx.budget.deleteMany({ where: { categoryId: id } });
    await tx.category.delete({ where: { id } });
  });
}

module.exports = {
  updateCategoryWithBalance,
  deleteCategory,
  TX_INCLUDE,
  createTransactionWithBalance,
  deleteTransactionWithBalance,
  updateTransactionWithBalance,
};
