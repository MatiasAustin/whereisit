import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import {
  getStravaOrderById,
  updateStravaOrderStatus,
  getOrderById,
  updateOrderStatus,
} from '@/lib/storage';

export async function POST(request: Request) {
  try {
    // SECURITY: Never allow public payment simulation in production
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { success: false, error: 'Payment simulation is disabled in production.' },
        { status: 403 }
      );
    }
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin session required.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { orderId, provider = 'mayar' } = body;

    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Order ID is required' }, { status: 400 });
    }

    const stravaOrder = await getStravaOrderById(orderId);
    if (stravaOrder) {
      const result = await updateStravaOrderStatus(
        stravaOrder.id,
        'Dibayar — Data Belum Lengkap',
        {
          paymentStatus: 'Lunas',
          paymentVerified: true,
          paymentVerifiedAt: new Date().toISOString(),
          paymentDetails: {
            ...stravaOrder.paymentDetails,
            provider,
            paymentStatus: 'Lunas',
            paymentVerified: true,
            paymentVerifiedAt: new Date().toISOString(),
            invoiceId: stravaOrder.paymentDetails?.invoiceId || `INV-SIM-${stravaOrder.id}`,
            transactionId: `TRX-SIM-${Date.now()}`,
            mayarTransactionId: `TRX-SIM-${Date.now()}`,
            paidAt: new Date().toISOString(),
            channel: `Sandbox Simulation (${String(provider).toUpperCase()} QRIS/VA)`,
          },
        }
      );

      if (!result.success) {
        return NextResponse.json({ success: false, error: result.error }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        orderType: 'strava-preorder',
        message: 'Pembayaran sandbox berhasil disimulasikan!',
        orderId: stravaOrder.id,
        status: 'Dibayar — Data Belum Lengkap',
      });
    }

    const regularOrder = await getOrderById(orderId);
    if (regularOrder) {
      await updateOrderStatus(regularOrder.id, 'PROCESSING', 'PAID', {
        provider,
        invoiceId: regularOrder.paymentDetails?.invoiceId || `INV-SIM-${regularOrder.orderNumber}`,
        transactionId: `TRX-SIM-${Date.now()}`,
        paidAt: new Date().toISOString(),
        channel: `Sandbox Simulation (${String(provider).toUpperCase()} QRIS/VA)`,
      });

      return NextResponse.json({
        success: true,
        orderType: 'store-order',
        message: 'Pembayaran pesanan toko berhasil disimulasikan!',
        orderId: regularOrder.orderNumber,
        status: 'PAID',
      });
    }

    return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
