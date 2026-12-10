import { NextResponse } from 'next/server';
import { getActiveMayarConfig } from '@/lib/mayar';
import {
  getOrderById,
  updateOrderStatus,
  getStravaOrderById,
  updateStravaOrderStatus,
} from '@/lib/storage';

export const dynamic = 'force-dynamic';

/**
 * POST /api/payments/verify-order
 * Directly verifies a pending order against Mayar's live transactions API
 * when the customer returns to /payment-success, so orders automatically flip
 * to PAID even if Mayar's webhook was delayed or not triggered.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const orderId = String(body.orderId || '').trim();

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: 'Order ID wajib diisi.' },
        { status: 400 }
      );
    }

    const regularOrder = await getOrderById(orderId);
    const stravaOrder = regularOrder ? undefined : await getStravaOrderById(orderId);

    if (!regularOrder && !stravaOrder) {
      return NextResponse.json(
        { success: false, error: 'Pesanan tidak ditemukan.' },
        { status: 404 }
      );
    }

    // Already paid?
    if (regularOrder && (regularOrder.paymentStatus === 'PAID' || regularOrder.paymentStatus === 'VERIFIED')) {
      return NextResponse.json({
        success: true,
        verified: true,
        orderId: regularOrder.orderNumber,
        customerName: regularOrder.customer.fullName,
        total: regularOrder.total,
        paymentStatus: 'PAID',
      });
    }

    if (stravaOrder && stravaOrder.status !== 'Menunggu Pembayaran') {
      return NextResponse.json({
        success: true,
        verified: true,
        orderId: stravaOrder.id,
        customerName: stravaOrder.customer.fullName,
        total: stravaOrder.total,
        paymentStatus: 'PAID',
      });
    }

    // Check Mayar live transactions API
    const cfg = await getActiveMayarConfig();
    if (!cfg.apiKey) {
      return NextResponse.json({
        success: true,
        verified: false,
        orderId: regularOrder?.orderNumber || stravaOrder?.id,
        customerName: regularOrder?.customer.fullName || stravaOrder?.customer.fullName,
        total: regularOrder?.total || stravaOrder?.total,
        paymentStatus: 'PENDING',
      });
    }

    const txRes = await fetch(`${cfg.origin}/hl/v1/transactions?page=1&pageSize=25`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      cache: 'no-store',
    });

    if (!txRes.ok) {
      return NextResponse.json({
        success: true,
        verified: false,
        orderId: regularOrder?.orderNumber || stravaOrder?.id,
        customerName: regularOrder?.customer.fullName || stravaOrder?.customer.fullName,
        total: regularOrder?.total || stravaOrder?.total,
        paymentStatus: 'PENDING',
      });
    }

    const txJson = await txRes.json().catch(() => ({}));
    const txList: any[] = Array.isArray(txJson.data) ? txJson.data : [];

    const targetEmail = (regularOrder?.customer.email || stravaOrder?.customer.email || '')
      .trim()
      .toLowerCase();
    const targetMobile = (regularOrder?.customer.phone || stravaOrder?.customer.phone || '').replace(
      /\D/g,
      ''
    );
    const targetTotal = Math.round(Number(regularOrder?.total || stravaOrder?.total || 0));
    const targetInvoiceId =
      regularOrder?.paymentDetails?.invoiceId ||
      stravaOrder?.paymentDetails?.invoiceId ||
      '';
    const orderCreatedMs = new Date(
      regularOrder?.createdAt || stravaOrder?.createdAt || 0
    ).getTime();

    const matchedTx = txList.find((tx) => {
      if (String(tx.status || '').toLowerCase() !== 'paid') return false;
      const txCredit = Math.round(Number(tx.credit || 0));
      if (targetInvoiceId && (tx.paymentLinkId === targetInvoiceId || tx.id === targetInvoiceId)) {
        if (targetTotal > 0 && txCredit > 0 && txCredit + 1 < targetTotal) return false;
        return true;
      }
      if (Math.abs(txCredit - targetTotal) > 1) return false;

      const txEmail = String(tx.customer?.email || '').trim().toLowerCase();
      const txMobile = String(tx.customer?.mobile || '').replace(/\D/g, '');
      const contactMatch =
        (targetEmail && txEmail === targetEmail) ||
        (targetMobile && txMobile && txMobile.endsWith(targetMobile.slice(-9)));

      const txTimeMs = Number(tx.createdAt || 0);
      // Transaction occurred within 5 minutes before or anytime after order creation
      const timeOk = !orderCreatedMs || !txTimeMs || txTimeMs >= orderCreatedMs - 5 * 60 * 1000;

      return Boolean(contactMatch && timeOk);
    });

    if (matchedTx) {
      if (regularOrder) {
        await updateOrderStatus(regularOrder.id, 'PROCESSING', 'PAID', {
          provider: 'mayar',
          transactionId: matchedTx.id,
          mayarTransactionId: matchedTx.id,
          invoiceId: matchedTx.paymentLinkId || targetInvoiceId,
          channel: matchedTx.paymentMethod || 'MAYAR',
        });
      } else if (stravaOrder) {
        const hasFormData = Boolean(
          stravaOrder.stravaData?.stravaUrl ||
            (stravaOrder.customer?.notes && /strava/i.test(stravaOrder.customer.notes))
        );
        const nextPaidStatus = hasFormData
          ? 'Proses Desain'
          : 'Dibayar — Data Belum Lengkap';

        await updateStravaOrderStatus(stravaOrder.id, nextPaidStatus, {
          total: stravaOrder.total,
          shippingFee: stravaOrder.shippingFee,
          paymentStatus: 'Lunas',
          paymentVerified: true,
          paymentVerifiedAt: new Date().toISOString(),
          paymentDetails: {
            ...stravaOrder.paymentDetails,
            provider: 'mayar',
            paymentStatus: 'Lunas',
            paymentVerified: true,
            paymentVerifiedAt: new Date().toISOString(),
            transactionId: matchedTx.id,
            mayarTransactionId: matchedTx.id,
            paidAt: new Date().toISOString(),
            channel: matchedTx.paymentMethod || 'MAYAR',
          },
        });
      }

      return NextResponse.json({
        success: true,
        verified: true,
        orderId: regularOrder?.orderNumber || stravaOrder?.id,
        customerName: regularOrder?.customer.fullName || stravaOrder?.customer.fullName,
        total: targetTotal,
        paymentStatus: 'PAID',
        paymentMethod: matchedTx.paymentMethod || 'Mayar',
      });
    }

    return NextResponse.json({
      success: true,
      verified: false,
      orderId: regularOrder?.orderNumber || stravaOrder?.id,
      customerName: regularOrder?.customer.fullName || stravaOrder?.customer.fullName,
      total: targetTotal,
      paymentStatus: 'PENDING',
    });
  } catch (err: any) {
    console.error('POST /api/payments/verify-order error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memverifikasi pembayaran.' },
      { status: 500 }
    );
  }
}
