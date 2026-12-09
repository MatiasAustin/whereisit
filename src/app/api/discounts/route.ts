import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { getDiscounts, createDiscount, updateDiscount, deleteDiscount } from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    const discounts = await getDiscounts();
    return NextResponse.json({ success: true, data: discounts });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to fetch discounts' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    const body = await request.json();
    if (!body.code || (body.type !== 'FREE_SHIPPING' && !body.value)) {
      return NextResponse.json({ success: false, error: 'Code and value are required' }, { status: 400 });
    }
    const newDiscount = await createDiscount({
      code: body.code.toUpperCase().trim(),
      type: body.type || 'PERCENTAGE',
      value: body.value !== undefined && body.value !== '' ? Number(body.value) : 0,
      minPurchase: body.minPurchase ? Number(body.minPurchase) : 0,
      usageLimit: body.usageLimit ? Number(body.usageLimit) : undefined,
      status: body.status || 'ACTIVE',
      startsAt: body.startsAt,
      endsAt: body.endsAt,
    });
    return NextResponse.json({ success: true, data: newDiscount }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to create discount' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    const body = await request.json();
    const { id, ...updates } = body;
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
    }
    const updated = await updateDiscount(id, updates);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Discount not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update discount' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
    }
    const deleted = await deleteDiscount(id);
    return NextResponse.json({ success: deleted });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to delete discount' }, { status: 500 });
  }
}
