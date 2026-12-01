import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { updateCategoryWithBalance, deleteCategory } from '@/lib/transactionOperations';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        const body = await request.json();
        const category = await updateCategoryWithBalance(prisma, id, {
            name: body.name,
            color: body.color,
            group: body.group,
        });
        return NextResponse.json(category);
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed to update category' }, { status: 500 });
    }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    try {
        await deleteCategory(prisma, id);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 });
    }
}
