import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { getOrders, createOrder, updateOrderStatus, deleteOrder } from '@/lib/storage';
import { syncPendingOrdersWithMayar } from '@/lib/mayarSync';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    await syncPendingOrdersWithMayar();
    const orders = await getOrders();
    return NextResponse.json({ success: true, data: orders });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to fetch orders' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
    }
    if (!body.customer || !body.items || !body.items.length) {
      return NextResponse.json({ success: false, error: 'Customer information and items are required' }, { status: 400 });
    }

    const newOrder = await createOrder({
      customer: body.customer,
      items: body.items,
      subtotal: body.subtotal,
      shippingFee: body.shippingFee || 35000,
      total: body.total,
      shippingCarrier: body.shippingCarrier || 'JNE Express Standard',
      paymentMethod: body.paymentMethod || 'QRIS Instant',
      paymentStatus: 'PAID',
      orderStatus: 'PROCESSING',
    });

    return NextResponse.json({ success: true, data: newOrder }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to create order' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    const body = await request.json();
    const { id, orderStatus, paymentStatus } = body;
    if (!id || !orderStatus) {
      return NextResponse.json({ success: false, error: 'Order ID and status are required' }, { status: 400 });
    }

    const success = await updateOrderStatus(id, orderStatus, paymentStatus);
    if (!success) {
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Order status updated' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update order' }, { status: 500 });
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
      return NextResponse.json({ success: false, error: 'Order ID is required' }, { status: 400 });
    }
    const deleted = await deleteOrder(id);
    if (!deleted) {
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: 'Order deleted' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to delete order' }, { status: 500 });
  }
}
