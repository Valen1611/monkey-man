import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { loadAccountSummaries } from '@/lib/savings';

/**
 * Savings over time, from the "abstracted" point of view: money moved into savings
 * (SAVINGS-group transactions, signed) regardless of which account it landed in.
 * ?months=N (default 12, max 36)
 */
export async function GET(request: Request) {
    try {
        const requested = Number(new URL(request.url).searchParams.get('months'));
        const windowSize = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), 36) : 12;

        const months: string[] = [];
        const now = new Date();
        for (let i = windowSize - 1; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
        }

        const [savingsTxs, incomeTxs, targets, accounts] = await Promise.all([
            prisma.transaction.findMany({
                where: { category: { group: 'SAVINGS' } },
                select: { amount: true, date: true },
            }),
            prisma.transaction.findMany({
                where: { date: { gte: months[0] }, toWalletId: null, category: { group: 'INCOME' } },
                select: { amount: true, date: true },
            }),
            prisma.budget.findMany({
                where: { yearMonth: { gte: months[0] }, category: { group: 'SAVINGS' } },
                select: { yearMonth: true, limit: true },
            }),
            loadAccountSummaries(prisma),
        ]);

        const rows = months.map((m) => {
            const txs = savingsTxs.filter((t) => t.date.startsWith(m));
            const deposits = txs.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
            const withdrawals = -txs.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0);
            const income = incomeTxs.filter((t) => t.date.startsWith(m)).reduce((s, t) => s + t.amount, 0);
            const target = targets.filter((b) => b.yearMonth === m).reduce((s, b) => s + b.limit, 0);
            return { month: m, saved: deposits - withdrawals, deposits, withdrawals, income, target };
        });

        const allTimeSaved = savingsTxs.reduce((s, t) => s + t.amount, 0);
        const periodSaved = rows.reduce((s, r) => s + r.saved, 0);
        const periodIncome = rows.reduce((s, r) => s + r.income, 0);

        return NextResponse.json({
            months: rows,
            periodSaved,
            periodIncome,
            savingsRate: periodIncome > 0 ? periodSaved / periodIncome : null,
            allTimeSaved,
            portfolioValue: accounts.reduce((s, a) => s + a.value, 0),
            portfolioGrowth: accounts.reduce((s, a) => s + a.growth, 0),
        });
    } catch (error) {
        console.error('Failed to fetch savings stats', error);
        return NextResponse.json({ error: 'Failed to fetch savings stats' }, { status: 500 });
    }
}
