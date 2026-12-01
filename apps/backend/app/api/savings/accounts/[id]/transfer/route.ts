import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { localIso } from '@/lib/localDate';
import { createTransactionWithBalance } from '@/lib/transactionOperations';
import { ensureSavingsCategory, isYmd } from '@/lib/savings';

/**
 * Moves money between a wallet and this savings account.
 * Recorded as a SAVINGS transaction on the wallet (so it shows in the Log and stats as "saved"):
 *   direction "deposit"  → amount +X (wallet −X)
 *   direction "withdraw" → amount −X (wallet +X)
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        const body = await request.json();
        const amount = Number(body.amount);
        if (!amount || isNaN(amount) || amount <= 0) {
            return NextResponse.json({ error: 'Amount must be a positive number' }, { status: 400 });
        }
        if (body.direction !== 'deposit' && body.direction !== 'withdraw') {
            return NextResponse.json({ error: 'direction must be "deposit" or "withdraw"' }, { status: 400 });
        }
        if (!body.walletId) return NextResponse.json({ error: 'walletId is required' }, { status: 400 });

        const account = await prisma.savingsAccount.findUnique({ where: { id } });
        if (!account || account.isArchived) {
            return NextResponse.json({ error: 'Savings account not found' }, { status: 404 });
        }

        const category = await ensureSavingsCategory(prisma);
        const isDeposit = body.direction === 'deposit';
        const transaction = await createTransactionWithBalance(prisma, {
            amount: isDeposit ? amount : -amount,
            // Keep the chosen day but add the current time so same-day entries stay in order
            date: isYmd(body.date) ? `${body.date}${localIso().slice(10)}` : localIso(),
            description: body.note?.trim() || (isDeposit ? `Saved → ${account.name}` : `Withdrawn ← ${account.name}`),
            categoryId: category.id,
            walletId: body.walletId,
            savingsAccountId: account.id,
            isAutomatic: false,
        });
        return NextResponse.json(transaction, { status: 201 });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Failed to move money';
        console.error(error);
        return NextResponse.json({ error: message }, { status: 400 });
    }
}
