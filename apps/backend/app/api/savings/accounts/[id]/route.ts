import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ACCOUNT_KINDS, isYmd, loadAccountSummaries, tradeCashEffect } from '@/lib/savings';

export type ActivityKind = 'DEPOSIT' | 'WITHDRAWAL' | 'OPENING' | 'YIELD' | 'ADJUSTMENT' | 'BUY' | 'SELL';

/** Account summary + holdings + a merged, newest-first activity feed. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        const [summary] = await loadAccountSummaries(prisma, { id });
        if (!summary) return NextResponse.json({ error: 'Savings account not found' }, { status: 404 });

        const [transactions, movements, trades] = await Promise.all([
            prisma.transaction.findMany({
                where: { savingsAccountId: id },
                include: { wallet: { select: { id: true, name: true, color: true } } },
            }),
            prisma.savingsMovement.findMany({ where: { accountId: id } }),
            prisma.investmentTrade.findMany({ where: { accountId: id } }),
        ]);

        const activity = [
            ...transactions.map((t) => ({
                id: t.id,
                source: 'transaction' as const,
                kind: (t.amount >= 0 ? 'DEPOSIT' : 'WITHDRAWAL') as ActivityKind,
                date: t.date.slice(0, 10),
                sortKey: t.date.length > 10 ? t.date : `${t.date}T00:00:00.000Z`,
                cashEffect: t.amount,
                note: t.description,
                wallet: t.wallet,
            })),
            ...movements.map((m) => ({
                id: m.id,
                source: 'movement' as const,
                kind: m.type as ActivityKind,
                date: m.date,
                sortKey: `${m.date}T${m.createdAt.toISOString().slice(11)}`,
                cashEffect: m.amount,
                note: m.note,
            })),
            ...trades.map((t) => ({
                id: t.id,
                source: 'trade' as const,
                kind: t.side as ActivityKind,
                date: t.date,
                sortKey: `${t.date}T${t.createdAt.toISOString().slice(11)}`,
                cashEffect: tradeCashEffect(t),
                note: t.note,
                trade: {
                    ticker: t.ticker,
                    assetType: t.assetType,
                    assetName: t.assetName,
                    quantity: t.quantity,
                    price: t.price,
                    fees: t.fees,
                },
            })),
        ].sort((a, b) => (a.sortKey < b.sortKey ? 1 : -1));

        return NextResponse.json({ account: summary, activity });
    } catch (error) {
        console.error('Failed to fetch savings account', error);
        return NextResponse.json({ error: 'Failed to fetch savings account' }, { status: 500 });
    }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        const body = await request.json();
        const existing = await prisma.savingsAccount.findUnique({ where: { id } });
        if (!existing) return NextResponse.json({ error: 'Savings account not found' }, { status: 404 });

        const data: Record<string, unknown> = {};
        if (body.name !== undefined) {
            const name = String(body.name).trim();
            if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
            const clash = await prisma.savingsAccount.findUnique({ where: { name } });
            if (clash && clash.id !== id) {
                return NextResponse.json({ error: 'A savings account with this name already exists' }, { status: 409 });
            }
            data.name = name;
        }
        if (body.kind !== undefined) {
            if (!ACCOUNT_KINDS.includes(body.kind)) return NextResponse.json({ error: 'Invalid account kind' }, { status: 400 });
            data.kind = body.kind;
        }
        if (body.color !== undefined) data.color = body.color;
        if (body.institution !== undefined) data.institution = body.institution?.trim() || null;
        if (body.notes !== undefined) data.notes = body.notes?.trim() || null;
        if (body.goalAmount !== undefined) {
            const g = body.goalAmount === null || body.goalAmount === '' ? null : Number(body.goalAmount);
            if (g !== null && (isNaN(g) || g < 0)) return NextResponse.json({ error: 'Invalid goal amount' }, { status: 400 });
            data.goalAmount = g || null;
        }
        if (body.goalDate !== undefined) data.goalDate = isYmd(body.goalDate) ? body.goalDate : null;
        if (body.isArchived !== undefined) data.isArchived = Boolean(body.isArchived);

        const updated = await prisma.savingsAccount.update({ where: { id }, data });
        return NextResponse.json(updated);
    } catch (error) {
        console.error('Failed to update savings account', error);
        return NextResponse.json({ error: 'Failed to update savings account' }, { status: 500 });
    }
}

/**
 * Archives the account (keeps history). Empty accounts with no history are removed for good.
 * Linked wallet transactions are never deleted — they'd only become "unallocated" again.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        const account = await prisma.savingsAccount.findUnique({
            where: { id },
            include: { _count: { select: { transactions: true, movements: true, trades: true } } },
        });
        if (!account) return NextResponse.json({ error: 'Savings account not found' }, { status: 404 });

        const { transactions, movements, trades } = account._count;
        if (transactions + movements + trades === 0) {
            await prisma.savingsAccount.delete({ where: { id } });
            return NextResponse.json({ deleted: true });
        }
        await prisma.savingsAccount.update({ where: { id }, data: { isArchived: true } });
        return NextResponse.json({ archived: true });
    } catch (error) {
        console.error('Failed to delete savings account', error);
        return NextResponse.json({ error: 'Failed to delete savings account' }, { status: 500 });
    }
}
