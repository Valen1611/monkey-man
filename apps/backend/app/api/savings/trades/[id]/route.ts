import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        await prisma.investmentTrade.delete({ where: { id } });
        return new NextResponse(null, { status: 204 });
    } catch (error) {
        console.error('Failed to delete trade', error);
        return NextResponse.json({ error: 'Trade not found' }, { status: 404 });
    }
}
