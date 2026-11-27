import { NextResponse } from 'next/server';
import { parseAndVerifyWebhook } from '@/lib/paymentGateway';
import {
  getStravaOrderById,
  getStravaOrders,
  updateStravaOrderStatus,
  getOrderById,
  getOrders,
  updateOrderStatus,
} from '@/lib/storage';
import { PaymentGatewayId } from '@/types';

export async function handleGatewayWebhook(
  provider: PaymentGatewayId,
  request: Request,
  urlToken?: string
) {
  try {
    const payload = await request.json().catch(() => ({}));
    const verification = await parseAndVerifyWebhook(provider, payload, request.headers, urlToken);

    if (!verification.verified) {
      console.warn(`[Webhook ${provider}] Verification rejected:`, verification.error);
      return NextResponse.json(
        { success: false, error: verification.error || 'Unauthorized webhook' },
        { status: 401 }
      );
    }

    if (verification.ignored) {
      return NextResponse.json({
        received: true,
        ignored: true,
        provider,
        event: verification.event,
      });
    }

    if (!verification.isPaid) {
      return NextResponse.json({
        received: true,
        isPaid: false,
        provider,
        event: verification.event,
        message: 'Event received but payment status is not settled/paid yet',
      });
    }

    let targetOrderId = verification.orderId;

    if (!targetOrderId) {
      const stravaOrders = await getStravaOrders();
      const matchedByInvoice = stravaOrders.find(
        (o) =>
          (verification.invoiceId &&
            (o.paymentDetails?.invoiceId === verification.invoiceId ||
              o.paymentDetails?.transactionId === verification.invoiceId ||
              o.paymentDetails?.mayarTransactionId === verification.invoiceId)) ||
          (verification.transactionId &&
            (o.paymentDetails?.invoiceId === verification.transactionId ||
              o.paymentDetails?.transactionId === verification.transactionId ||
              o.paymentDetails?.mayarTransactionId === verification.transactionId))
      );

      if (matchedByInvoice) {
        targetOrderId = matchedByInvoice.id;
      } else if (verification.customerEmail) {
        const emailLower = verification.customerEmail.trim().toLowerCase();
        const matchedByEmail = stravaOrders.find(
          (o) =>
            o.status === 'Menunggu Pembayaran' &&
            o.customer.email.trim().toLowerCase() === emailLower &&
            (verification.amount === undefined || Math.abs(Number(o.total) - verification.amount) === 0)
        );
        if (matchedByEmail) {
          targetOrderId = matchedByEmail.id;
        }
      }
    }

    if (!targetOrderId) {
      const regularOrders = await getOrders();
      const matchedRegular = regularOrders.find(
        (o) =>
          (verification.invoiceId && o.paymentDetails?.invoiceId === verification.invoiceId) ||
          (verification.customerEmail &&
            o.paymentStatus === 'PENDING' &&
            o.customer.email.trim().toLowerCase() === verification.customerEmail.trim().toLowerCase())
      );
      if (matchedRegular) {
        targetOrderId = matchedRegular.orderNumber;
      }
    }

    if (!targetOrderId) {
      console.error(`[Webhook ${provider}] Could not resolve orderId from payload:`, payload);
      return NextResponse.json(
        { error: 'Missing orderId (extraData.orderId) and no matching pending order found' },
        { status: 400 }
      );
    }

    const stravaOrder = await getStravaOrderById(targetOrderId);
    if (stravaOrder) {
      if (
        stravaOrder.status !== 'Menunggu Pembayaran' ||
        (verification.transactionId &&
          stravaOrder.paymentDetails?.mayarTransactionId === verification.transactionId)
      ) {
        return NextResponse.json({
          success: true,
          idempotent: true,
          provider,
          orderId: stravaOrder.id,
          currentStatus: stravaOrder.status,
        });
      }

      if (
        verification.amount !== undefined &&
        !Number.isNaN(verification.amount) &&
        Math.abs(verification.amount - Number(stravaOrder.total)) > 1
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Payment amount (${verification.amount}) does not match order total (${stravaOrder.total})`,
          },
          { status: 400 }
        );
      }

      const updateResult = await updateStravaOrderStatus(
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
            transactionId: verification.transactionId || `TX-${stravaOrder.id}`,
            mayarTransactionId: verification.transactionId || `TX-${stravaOrder.id}`,
            paidAt: verification.paidAt || new Date().toISOString(),
            channel: verification.channel || provider.toUpperCase(),
          },
        }
      );

      if (!updateResult.success) {
        return NextResponse.json({ error: updateResult.error }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        provider,
        orderId: stravaOrder.id,
        orderType: 'strava-preorder',
        status: 'Dibayar — Data Belum Lengkap',
      });
    }

    const regularOrder = await getOrderById(targetOrderId);
    if (regularOrder) {
      if (regularOrder.paymentStatus === 'PAID' || regularOrder.paymentStatus === 'VERIFIED') {
        return NextResponse.json({
          success: true,
          idempotent: true,
          provider,
          orderId: regularOrder.orderNumber,
          currentStatus: regularOrder.paymentStatus,
        });
      }

      await updateOrderStatus(regularOrder.id, 'PROCESSING', 'PAID', {
        provider,
        transactionId: verification.transactionId || `TX-${regularOrder.orderNumber}`,
        mayarTransactionId: verification.transactionId,
        paidAt: verification.paidAt || new Date().toISOString(),
        channel: verification.channel || provider.toUpperCase(),
      });

      return NextResponse.json({
        success: true,
        provider,
        orderId: regularOrder.orderNumber,
        orderType: 'store-order',
        status: 'PAID',
      });
    }

    return NextResponse.json(
      { error: `Order not found for ID: ${targetOrderId}` },
      { status: 404 }
    );
  } catch (error: any) {
    console.error(`[Webhook ${provider}] Exception:`, error);
    return NextResponse.json(
      { error: error.message || 'Webhook internal error' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  const url = new URL(request.url);
  const token =
    url.searchParams.get('token') ||
    request.headers.get('x-mayar-token') ||
    request.headers.get('x-callback-token') ||
    undefined;

  const cleanProvider = (provider?.toLowerCase() || 'mayar') as PaymentGatewayId;
  return handleGatewayWebhook(cleanProvider, request, token);
}
