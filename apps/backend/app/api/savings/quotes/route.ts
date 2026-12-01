import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { normalizeTicker } from '@/lib/savings';

/** Manually sets the current price of a ticker (used to value holdings). */
export async function PUT(request: Request) {
    try {
        const body = await request.json();
        const ticker = normalizeTicker(body.ticker);
        const price = Number(body.price);
        if (!ticker || isNaN(price) || price < 0) {
            return NextResponse.json({ error: 'Ticker and a price ≥ 0 are required' }, { status: 400 });
        }
        const quote = await prisma.assetQuote.upsert({ where: { ticker }, update: { price }, create: { ticker, price } });
        return NextResponse.json(quote);
    } catch (error) {
        console.error('Failed to update quote', error);
        return NextResponse.json({ error: 'Failed to update quote' }, { status: 500 });
    }
}
