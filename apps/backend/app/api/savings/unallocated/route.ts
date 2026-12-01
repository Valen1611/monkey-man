import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

/** SAVINGS transactions not yet assigned to a savings account (e.g. auto-ingested by the worker). */
export async function GET() {
    try {
        const transactions = await prisma.transaction.findMany({
            where: { savingsAccountId: null, category: { group: 'SAVINGS' } },
            include: { category: true, wallet: true, toWallet: true },
            orderBy: { date: 'desc' },
        });
        return NextResponse.json(transactions);
    } catch (error) {
        console.error('Failed to fetch unallocated savings', error);
        return NextResponse.json({ error: 'Failed to fetch unallocated savings' }, { status: 500 });
    }
}
