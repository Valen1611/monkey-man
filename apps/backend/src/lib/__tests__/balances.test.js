// Runs against a throwaway SQLite file, never the configured database.
const { execFileSync } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'balances-'));
const url = `file:${path.join(dir, 'test.db')}`;
const root = path.join(__dirname, '../../..');
execFileSync(path.join(root, 'node_modules/.bin/prisma'), ['db', 'push', '--skip-generate'], {
  cwd: root, env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe',
});
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ datasources: { db: { url } } });
const ops = require('../transactionOperations');

let n = 0;
async function setup(group, { legacy = false, toWallet = false } = {}) {
  n++;
  const w = await prisma.wallet.create({ data: { name: `w${n}`, balance: 1000 } });
  const w2 = await prisma.wallet.create({ data: { name: `x${n}`, balance: 1000 } });
  const c = await prisma.category.create({ data: { name: `c${n}`, color: '#000000', group } });
  const t = await ops.createTransactionWithBalance(prisma, {
    amount: 100, walletId: w.id, categoryId: c.id, toWalletId: toWallet ? w2.id : null,
  });
  if (legacy) await prisma.transaction.update({ where: { id: t.id }, data: { creditsWallet: null } });
  const cat = (g) => prisma.category.create({ data: { name: `c${++n}`, color: '#000000', group: g } });
  const bal = async () => (await prisma.wallet.findUnique({ where: { id: w.id } })).balance;
  const bal2 = async () => (await prisma.wallet.findUnique({ where: { id: w2.id } })).balance;
  return { w, c, t, cat, bal, bal2 };
}
const set = (id, u) => ops.updateTransactionWithBalance(prisma, id, u);
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

for (const legacy of [false, true]) {
  const L = legacy ? ' (old row)' : '';
  test(`delete income category, recategorize as income${L}`, async () => {
    const s = await setup('INCOME', { legacy });
    await ops.deleteCategory(prisma, s.c.id);
    assert.equal(await s.bal(), 1100);
    await set(s.t.id, { categoryId: (await s.cat('INCOME')).id });
    assert.equal(await s.bal(), 1100);
  });
  test(`delete income category, recategorize as expense${L}`, async () => {
    const s = await setup('INCOME', { legacy });
    await ops.deleteCategory(prisma, s.c.id);
    await set(s.t.id, { categoryId: (await s.cat('VARIABLE')).id });
    assert.equal(await s.bal(), 900);
  });
  test(`delete income category, edit amount, delete transaction${L}`, async () => {
    const s = await setup('INCOME', { legacy });
    await ops.deleteCategory(prisma, s.c.id);
    await set(s.t.id, { amount: 150 });
    assert.equal(await s.bal(), 1150);
    await ops.deleteTransactionWithBalance(prisma, s.t.id);
    assert.equal(await s.bal(), 1000);
  });
  test(`group to income and back, then delete${L}`, async () => {
    const s = await setup('VARIABLE', { legacy });
    assert.equal(await s.bal(), 900);
    await ops.updateCategoryWithBalance(prisma, s.c.id, { group: 'INCOME' });
    assert.equal(await s.bal(), 1100);
    await ops.updateCategoryWithBalance(prisma, s.c.id, { group: 'FIXED' });
    assert.equal(await s.bal(), 900);
    await ops.deleteTransactionWithBalance(prisma, s.t.id);
    assert.equal(await s.bal(), 1000);
  });
  test(`renaming a category moves nothing${L}`, async () => {
    const s = await setup('INCOME', { legacy });
    await ops.updateCategoryWithBalance(prisma, s.c.id, { name: `r${++n}`, group: 'INCOME' });
    assert.equal(await s.bal(), 1100);
  });
  test(`wallet transfers are unaffected by groups or deletion${L}`, async () => {
    const s = await setup('TRANSFER', { legacy, toWallet: true });
    await ops.updateCategoryWithBalance(prisma, s.c.id, { group: 'INCOME' });
    await ops.deleteCategory(prisma, s.c.id);
    assert.deepEqual([await s.bal(), await s.bal2()], [900, 1100]);
    await ops.deleteTransactionWithBalance(prisma, s.t.id);
    assert.deepEqual([await s.bal(), await s.bal2()], [1000, 1000]);
  });
}
test('uncategorized expense to income', async () => {
  const s = await setup('VARIABLE');
  await ops.deleteCategory(prisma, s.c.id);
  assert.equal(await s.bal(), 900);
  await set(s.t.id, { categoryId: (await s.cat('INCOME')).id });
  assert.equal(await s.bal(), 1100);
});
test('savings withdrawal (negative amount) credits the wallet and reverses', async () => {
  const s = await setup('SAVINGS');
  await set(s.t.id, { amount: -50 });
  assert.equal(await s.bal(), 1050);
  await ops.deleteTransactionWithBalance(prisma, s.t.id);
  assert.equal(await s.bal(), 1000);
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log(`  ✓ ${name}`); } catch (e) { failed++; console.error(`  ✗ ${name}\n    ${e.message}`); }
  }
  console.log(`${tests.length - failed}/${tests.length} balance tests OK`);
  await prisma.$disconnect();
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
})();
