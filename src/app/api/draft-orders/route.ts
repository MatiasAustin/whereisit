import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { getDraftOrders, createDraftOrder } from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    const drafts = await getDraftOrders();
    return NextResponse.json({ success: true, data: drafts });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to fetch draft orders' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    const body = await request.json();
    if (!body.customerName || !body.items || !body.items.length) {
      return NextResponse.json({ success: false, error: 'Customer name and items are required' }, { status: 400 });
    }
    const newDraft = await createDraftOrder({
      customerName: body.customerName,
      email: body.email,
      phone: body.phone,
      items: body.items,
      subtotal: body.subtotal,
      shippingFee: body.shippingFee || 0,
      total: body.total,
      status: body.status || 'DRAFT',
      notes: body.notes,
    });
    return NextResponse.json({ success: true, data: newDraft }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to create draft order' }, { status: 500 });
  }
}
