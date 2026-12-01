import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { localDay } from '@/lib/localDate';
import { ACCOUNT_KINDS, isYmd, loadAccountSummaries } from '@/lib/savings';

/** All savings accounts with computed value / goal status, plus portfolio totals. */
export async function GET(request: Request) {
    try {
        const includeArchived = new URL(request.url).searchParams.get('archived') === '1';
        const accounts = await loadAccountSummaries(prisma, { includeArchived });
        const active = accounts.filter((a) => !a.isArchived);
        const unallocated = await prisma.transaction.aggregate({
            where: { savingsAccountId: null, category: { group: 'SAVINGS' } },
            _sum: { amount: true },
            _count: true,
        });

        const totals = {
            value: active.reduce((s, a) => s + a.value, 0),
            contributed: active.reduce((s, a) => s + a.contributed, 0),
            growth: active.reduce((s, a) => s + a.growth, 0),
            cash: active.reduce((s, a) => s + a.cash, 0),
            invested: active.reduce((s, a) => s + a.invested, 0),
            unallocatedAmount: unallocated._sum.amount ?? 0,
            unallocatedCount: unallocated._count,
        };

        return NextResponse.json({ accounts, totals });
    } catch (error) {
        console.error('Failed to fetch savings accounts', error);
        return NextResponse.json({ error: 'Failed to fetch savings accounts' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
        if (body.kind && !ACCOUNT_KINDS.includes(body.kind)) {
            return NextResponse.json({ error: 'Invalid account kind' }, { status: 400 });
        }
        if (await prisma.savingsAccount.findUnique({ where: { name } })) {
            return NextResponse.json({ error: 'A savings account with this name already exists' }, { status: 409 });
        }

        const goalAmount = body.goalAmount ? Number(body.goalAmount) : null;
        const opening = body.openingBalance ? Number(body.openingBalance) : 0;
        if ((goalAmount !== null && isNaN(goalAmount)) || isNaN(opening)) {
            return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
        }

        const account = await prisma.savingsAccount.create({
            data: {
                name,
                color: body.color || '#0d9488',
                kind: body.kind || 'SAVINGS',
                institution: body.institution?.trim() || null,
                goalAmount,
                goalDate: isYmd(body.goalDate) ? body.goalDate : null,
                notes: body.notes?.trim() || null,
                // Money that was already saved before tracking started
                ...(opening
                    ? { movements: { create: { type: 'OPENING', amount: opening, date: localDay(), note: 'Opening balance' } } }
                    : {}),
            },
        });
        return NextResponse.json(account, { status: 201 });
    } catch (error) {
        console.error('Failed to create savings account', error);
        return NextResponse.json({ error: 'Failed to create savings account' }, { status: 500 });
    }
}
