import { NextResponse } from 'next/server';
import { parseAndVerifyWebhook, type UnifiedWebhookPayloadResult } from '@/lib/paymentGateway';
import {
  getStravaOrderById,
  getStravaOrders,
  createStravaOrder,
  updateStravaOrderStatus,
  getOrderById,
  getOrders,
  updateOrderStatus,
} from '@/lib/storage';
import { generateOrderId, normalizeMayarMobile } from '@/lib/mayar';
import { PaymentGatewayId, type StravaPreOrder } from '@/types';
import { sendNewOrderAdminAlertEmail, sendOrderConfirmationEmail } from '@/lib/orderEmail';

/**
 * Builds a Strava preorder from a Mayar product-link payment. Mayar product
 * payments carry no extraData.orderId and have no store order yet, so the
 * webhook records the payment as a new order instead of dropping it.
 * The order is created as 'Dibayar — Data Belum Lengkap': variant, address
 * and route data still need admin follow-up with the customer.
 */
function buildStravaOrderFromMayarPayload(
  verification: UnifiedWebhookPayloadResult
): StravaPreOrder | null {
  const raw: any = verification.raw || {};
  const amount = verification.amount;
  if (amount === undefined || Number.isNaN(amount) || amount <= 0) return null;

  const email = (verification.customerEmail || '').trim();
  const mobile = normalizeMayarMobile(verification.customerMobile || '');
  const cleanEmail = email.includes('@') ? email : `${mobile}@whereisit.studio`;
  const customerName =
    String(raw.customerName || raw.customer_name || '').trim() || 'Customer Mayar';
  const productId = String(raw.productId || '').trim();
  const productName =
    String(raw.productName || raw.product_name || '').trim() || 'Keychain Custom Strava';
  const orderId = generateOrderId();
  const now = new Date().toISOString();

  return {
    id: orderId,
    orderNumber: orderId,
    productType: 'keychain-strava',
    variationId: productId ? `mayar-${productId}` : 'mayar-product',
    variationName: productName,
    customer: {
      fullName: customerName,
      email: cleanEmail,
      phone: mobile,
      address: '',
      city: '',
      notes: `Dibuat otomatis dari webhook Mayar (produk: ${productName}${productId ? ` [${productId}]` : ''}, transaksi: ${verification.transactionId || '-'}). Alamat pengiriman & data rute belum lengkap — hubungi customer untuk melengkapi dan konfirmasi varian.`,
    },
    price: amount,
    subtotal: amount,
    shippingFee: 0,
    total: amount,
    status: 'Dibayar — Data Belum Lengkap',
    paymentMethod: 'Mayar Gateway (QRIS, VA, E-Wallet, Kartu)',
    paymentStatus: 'Lunas',
    paymentVerified: true,
    paymentVerifiedAt: now,
    channel: verification.channel || 'Mayar Gateway',
    paymentDetails: {
      provider: 'mayar',
      paymentStatus: 'Lunas',
      paymentVerified: true,
      paymentVerifiedAt: now,
      transactionId: verification.transactionId || `TX-${orderId}`,
      mayarTransactionId: verification.transactionId || `TX-${orderId}`,
      invoiceId: verification.invoiceId || '',
      paidAt: verification.paidAt || now,
      channel: verification.channel || 'Mayar Gateway',
    },
    createdAt: now,
    updatedAt: now,
  };
}

async function handleGatewayWebhook(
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
      // Mayar product-link payments carry no extraData.orderId and have no store
      // order yet. Never 400 here: Mayar treats any non-2xx as FAILED and
      // retries forever. Record the payment as a new order (idempotent on the
      // Mayar transaction id) and acknowledge with 200.
      if (provider === 'mayar' && verification.transactionId) {
        const [allStrava, allRegular] = await Promise.all([getStravaOrders(), getOrders()]);
        const alreadyRecorded =
          allStrava.find(
            (o) => o.paymentDetails?.mayarTransactionId === verification.transactionId
          ) ||
          allRegular.find(
            (o) => o.paymentDetails?.mayarTransactionId === verification.transactionId
          );
        if (alreadyRecorded) {
          return NextResponse.json({
            success: true,
            idempotent: true,
            provider,
            orderId: alreadyRecorded.orderNumber,
          });
        }
      }

      if (provider === 'mayar' && verification.isPaid) {
        const draft = buildStravaOrderFromMayarPayload(verification);
        if (draft) {
          try {
            const created = await createStravaOrder(draft);
            const persisted = await getStravaOrderById(created.id);
            if (!persisted) {
              throw new Error('Order was not persisted to Supabase');
            }
            const emailJobs: Promise<unknown>[] = [];
            if (!created.customer.email.endsWith('@whereisit.studio')) {
              emailJobs.push(
                sendOrderConfirmationEmail({
                  toEmail: created.customer.email,
                  customerName: created.customer.fullName,
                  orderNumber: created.orderNumber,
                  itemTitle: `Keychain Custom Strava — ${created.variationName}`,
                  itemPrice: Number(created.price || 0),
                  shippingFee: Number(created.shippingFee || 0),
                  total: Number(created.total || 0),
                  paymentStatus: 'LUNAS',
                }).catch(() => {})
              );
            }
            emailJobs.push(
              sendNewOrderAdminAlertEmail({
                orderNumber: created.orderNumber,
                orderType: 'PREORDER',
                eventType: 'PAYMENT_CONFIRMED',
                customerName: created.customer.fullName,
                customerEmail: created.customer.email,
                customerPhone: created.customer.phone,
                city: created.customer.city,
                itemTitle: `Keychain Custom Strava — ${created.variationName}`,
                itemPrice: Number(created.price || 0),
                shippingFee: Number(created.shippingFee || 0),
                total: Number(created.total || 0),
              }).catch(() => {})
            );
            await Promise.allSettled(emailJobs);
            return NextResponse.json({
              success: true,
              provider,
              orderId: created.id,
              orderType: 'strava-preorder',
              status: created.status,
              autoCreated: true,
            });
          } catch (err: any) {
            // Persisting failed: return 500 so Mayar retries the delivery
            // instead of silently dropping a paid order.
            console.error(`[Webhook ${provider}] Failed to record Mayar payment:`, err);
            return NextResponse.json(
              { error: err.message || 'Failed to record Mayar payment' },
              { status: 500 }
            );
          }
        }
      }

      console.warn(
        `[Webhook ${provider}] Unmatched paid event, acknowledged without order:`,
        JSON.stringify(payload).slice(0, 2000)
      );
      return NextResponse.json({
        received: true,
        unmatched: true,
        provider,
        event: verification.event,
      });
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

      const hasFormData = Boolean(
        stravaOrder.stravaData?.stravaUrl ||
          (stravaOrder.customer?.notes && /strava/i.test(stravaOrder.customer.notes))
      );
      const nextPaidStatus = hasFormData
        ? 'Proses Desain'
        : 'Dibayar — Data Belum Lengkap';

      const updateResult = await updateStravaOrderStatus(
        stravaOrder.id,
        nextPaidStatus,
        {
          total: stravaOrder.total,
          shippingFee: stravaOrder.shippingFee,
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
        },
        true,
        true // skipStatusEmail: avoid duplicate email with sendOrderConfirmationEmail below
      );

      if (!updateResult.success) {
        return NextResponse.json({ error: updateResult.error }, { status: 500 });
      }

      await Promise.allSettled([
        sendOrderConfirmationEmail({
          toEmail: stravaOrder.customer.email,
          customerName: stravaOrder.customer.fullName,
          orderNumber: stravaOrder.orderNumber || stravaOrder.id,
          itemTitle: `Keychain Custom Strava — ${stravaOrder.variationName}`,
          itemPrice: Number(stravaOrder.price || 0),
          shippingFee: Number(stravaOrder.shippingFee || 0),
          total: Number(stravaOrder.total || stravaOrder.price || 0),
          paymentStatus: 'LUNAS',
        }).catch(() => {}),
        sendNewOrderAdminAlertEmail({
          orderNumber: stravaOrder.orderNumber || stravaOrder.id,
          orderType: 'PREORDER',
          eventType: 'PAYMENT_CONFIRMED',
          customerName: stravaOrder.customer.fullName,
          customerEmail: stravaOrder.customer.email,
          customerPhone: stravaOrder.customer.phone,
          city: stravaOrder.customer.city,
          itemTitle: `Keychain Custom Strava — ${stravaOrder.variationName}`,
          itemPrice: Number(stravaOrder.price || 0),
          shippingFee: Number(stravaOrder.shippingFee || 0),
          total: Number(stravaOrder.total || stravaOrder.price || 0),
          stravaUrl: stravaOrder.stravaData?.stravaUrl,
        }).catch(() => {}),
      ]);

      return NextResponse.json({
        success: true,
        provider,
        orderId: stravaOrder.id,
        orderType: 'strava-preorder',
        status: nextPaidStatus,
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

      await updateOrderStatus(
        regularOrder.id,
        'PROCESSING',
        'PAID',
        {
          provider,
          transactionId: verification.transactionId || `TX-${regularOrder.orderNumber}`,
          mayarTransactionId: verification.transactionId,
          paidAt: verification.paidAt || new Date().toISOString(),
          channel: verification.channel || provider.toUpperCase(),
        },
        true // skipStatusEmail: avoid duplicate email with sendOrderConfirmationEmail below
      );

      await Promise.allSettled([
        sendOrderConfirmationEmail({
          toEmail: regularOrder.customer.email,
          customerName: regularOrder.customer.fullName,
          orderNumber: regularOrder.orderNumber,
          itemTitle: regularOrder.items?.[0]?.productName || 'Pesanan WhereIsIt Studio',
          itemPrice: Number(regularOrder.subtotal || regularOrder.total || 0),
          shippingFee: Number(regularOrder.shippingFee || 0),
          total: Number(regularOrder.total || 0),
          paymentStatus: 'LUNAS',
        }).catch(() => {}),
        sendNewOrderAdminAlertEmail({
          orderNumber: regularOrder.orderNumber,
          orderType: 'STORE',
          eventType: 'PAYMENT_CONFIRMED',
          customerName: regularOrder.customer.fullName,
          customerEmail: regularOrder.customer.email,
          customerPhone: regularOrder.customer.phone,
          city: regularOrder.customer.city,
          itemTitle: regularOrder.items?.[0]?.productName || 'Pesanan WhereIsIt Studio',
          itemPrice: Number(regularOrder.subtotal || regularOrder.total || 0),
          shippingFee: Number(regularOrder.shippingFee || 0),
          total: Number(regularOrder.total || 0),
        }).catch(() => {}),
      ]);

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
