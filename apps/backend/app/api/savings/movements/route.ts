import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { localDay } from '@/lib/localDate';
import { MOVEMENT_TYPES, isYmd } from '@/lib/savings';

/** Opening balance, yield (interest / dividends) or a manual adjustment on a savings account. */
export async function POST(request: Request) {
    try {
        const body = await request.json();
        const amount = Number(body.amount);
        if (!body.accountId) return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
        if (!MOVEMENT_TYPES.includes(body.type)) return NextResponse.json({ error: 'Invalid movement type' }, { status: 400 });
        if (!amount || isNaN(amount)) return NextResponse.json({ error: 'Valid amount is required' }, { status: 400 });
        if (body.type !== 'ADJUSTMENT' && amount < 0) {
            return NextResponse.json({ error: 'Amount must be positive (use an adjustment for corrections)' }, { status: 400 });
        }
        const account = await prisma.savingsAccount.findUnique({ where: { id: body.accountId } });
        if (!account || account.isArchived) return NextResponse.json({ error: 'Savings account not found' }, { status: 404 });

        const movement = await prisma.savingsMovement.create({
            data: {
                accountId: account.id,
                type: body.type,
                amount,
                date: isYmd(body.date) ? body.date : localDay(),
                note: body.note?.trim() || null,
            },
        });
        return NextResponse.json(movement, { status: 201 });
    } catch (error) {
        console.error('Failed to create savings movement', error);
        return NextResponse.json({ error: 'Failed to create savings movement' }, { status: 500 });
    }
}
