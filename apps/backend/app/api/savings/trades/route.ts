import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { localDay } from '@/lib/localDate';
import { ASSET_TYPES, TRADE_SIDES, buildHoldings, isYmd, normalizeTicker } from '@/lib/savings';

/** Logs a buy or sell of an asset inside a savings account. Cash moves within the account. */
export async function POST(request: Request) {
    try {
        const body = await request.json();
        const ticker = normalizeTicker(body.ticker);
        const quantity = Number(body.quantity);
        const price = Number(body.price);
        const fees = body.fees ? Number(body.fees) : 0;

        if (!body.accountId) return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
        if (!TRADE_SIDES.includes(body.side)) return NextResponse.json({ error: 'side must be BUY or SELL' }, { status: 400 });
        if (!ASSET_TYPES.includes(body.assetType)) return NextResponse.json({ error: 'Invalid asset type' }, { status: 400 });
        if (!ticker) return NextResponse.json({ error: 'Ticker is required' }, { status: 400 });
        if (!(quantity > 0) || !(price >= 0) || isNaN(fees) || fees < 0) {
            return NextResponse.json({ error: 'Quantity must be > 0; price and fees must be ≥ 0' }, { status: 400 });
        }

        const account = await prisma.savingsAccount.findUnique({ where: { id: body.accountId } });
        if (!account || account.isArchived) return NextResponse.json({ error: 'Savings account not found' }, { status: 404 });

        if (body.side === 'SELL') {
            const trades = await prisma.investmentTrade.findMany({ where: { accountId: account.id, ticker } });
            const held = buildHoldings(trades, new Map()).find((h) => h.ticker === ticker)?.quantity ?? 0;
            if (quantity > held + 1e-9) {
                return NextResponse.json({ error: `You only hold ${held} ${ticker} in this account` }, { status: 400 });
            }
        }

        const trade = await prisma.investmentTrade.create({
            data: {
                accountId: account.id,
                side: body.side,
                assetType: body.assetType,
                ticker,
                assetName: body.assetName?.trim() || null,
                quantity,
                price,
                fees,
                date: isYmd(body.date) ? body.date : localDay(),
                note: body.note?.trim() || null,
            },
        });

        // A trade price is the freshest price we know for that ticker
        await prisma.assetQuote.upsert({
            where: { ticker },
            update: { price },
            create: { ticker, price },
        });

        return NextResponse.json(trade, { status: 201 });
    } catch (error) {
        console.error('Failed to log trade', error);
        return NextResponse.json({ error: 'Failed to log trade' }, { status: 500 });
    }
}
