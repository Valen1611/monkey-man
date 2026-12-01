import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        await prisma.savingsMovement.delete({ where: { id } });
        return new NextResponse(null, { status: 204 });
    } catch (error) {
        console.error('Failed to delete savings movement', error);
        return NextResponse.json({ error: 'Savings movement not found' }, { status: 404 });
    }
}
