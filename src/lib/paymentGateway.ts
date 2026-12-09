import crypto from 'crypto';
import {
  PaymentGatewayId,
  PaymentGatewayEnvironment,
  PaymentGatewaysConfig,
} from '@/types';
import { getPaymentGatewaysConfig } from './storage';
import {
  createMayarInvoice,
  verifyMayarTransaction,
  testMayarConnection,
  normalizeMayarMobile,
} from './mayar';
import {
  getClickyPaymentLink,
  ClickyShippingRegion,
} from './clicky';

export interface PaymentLineItem {
  id?: string;
  name: string;
  description: string;
  quantity: number;
  price: number;
}

export interface UnifiedPaymentRequest {
  orderId: string;
  orderType?: 'strava-preorder' | 'store-order';
  variationId?: string;
  shippingRegion?: ClickyShippingRegion;
  customer: {
    name: string;
    email: string;
    phone: string;
    address?: string;
    city?: string;
    postalCode?: string;
  };
  items: PaymentLineItem[];
  amount: number;
  description?: string;
  redirectUrl: string;
  extraData?: Record<string, string>;
  gateway?: PaymentGatewayId;
}

export interface UnifiedPaymentResponse {
  success: boolean;
  provider: PaymentGatewayId;
  environment: PaymentGatewayEnvironment;
  invoiceId?: string;
  transactionId?: string;
  paymentUrl?: string;
  expiredAt?: string;
  isSandboxSimulation?: boolean;
  raw?: any;
  error?: string;
}

export interface UnifiedWebhookPayloadResult {
  verified: boolean;
  ignored?: boolean;
  provider: PaymentGatewayId;
  event: string;
  isPaid: boolean;
  orderId?: string;
  orderType?: 'strava-preorder' | 'store-order';
  transactionId?: string;
  invoiceId?: string;
  amount?: number;
  channel?: string;
  customerEmail?: string;
  customerMobile?: string;
  paidAt?: string;
  raw?: any;
  error?: string;
}

export interface GatewayMetadata {
  id: PaymentGatewayId;
  name: string;
  tagline: string;
  badge: string;
  supportedChannels: string[];
  docsUrl: string;
  dashboardUrl: string;
}

export const PAYMENT_GATEWAY_CATALOG: GatewayMetadata[] = [
  {
    id: 'mayar',
    name: 'Mayar Payment Gateway',
    tagline: 'Headless Payment & Invoice API (QRIS, Virtual Account, E-Wallet, Kartu Kredit)',
    badge: 'Primary / Active',
    supportedChannels: ['QRIS Instant', 'BCA VA', 'Mandiri VA', 'BRI VA', 'BNI VA', 'Permata VA', 'GoPay / OVO / Dana', 'Visa / Mastercard'],
    docsUrl: 'https://docs.mayar.id',
    dashboardUrl: 'https://web.mayar.id',
  },
  {
    id: 'clicky',
    name: 'Clicky Payment Links',
    tagline: 'Direct Payment Link per Varian & Wilayah (Batch 2 Keychain Strava)',
    badge: 'Payment Link',
    supportedChannels: ['QRIS', 'GoPay / DANA / OVO / ShopeePay', 'Virtual Account BCA / Mandiri / BNI / BRI'],
    docsUrl: 'https://clicky.id/whereisit',
    dashboardUrl: 'https://clicky.id',
  },
  {
    id: 'midtrans',
    name: 'Midtrans (Snap API)',
    tagline: 'GoTo Financial Payment Gateway (Snap Redirect, GoPay, QRIS, Bank Transfer)',
    badge: 'Ready to Connect',
    supportedChannels: ['QRIS', 'GoPay', 'ShopeePay', 'BCA VA', 'Mandiri Bill', 'BNI VA', 'BRI VA', 'Credit Card'],
    docsUrl: 'https://docs.midtrans.com',
    dashboardUrl: 'https://dashboard.midtrans.com',
  },
  {
    id: 'xendit',
    name: 'Xendit (Checkout Invoice v2)',
    tagline: 'Modern Southeast Asia Payment Infrastructure (QRIS, VA, E-Wallet, Retail Outlet)',
    badge: 'Ready to Connect',
    supportedChannels: ['QRIS', 'BCA VA', 'Mandiri VA', 'BNI VA', 'BRI VA', 'OVO', 'DANA', 'LinkAja', 'Kartu Kredit'],
    docsUrl: 'https://docs.xendit.co',
    dashboardUrl: 'https://dashboard.xendit.co',
  },
  {
    id: 'tripay',
    name: 'Tripay Payment Gateway',
    tagline: 'Closed/Open Payment API populer untuk UMKM & Digital Commerce Indonesia',
    badge: 'Ready to Connect',
    supportedChannels: ['QRIS', 'BRIVA', 'Mandiri VA', 'BCAVA', 'BNIVA', 'OVO', 'ShopeePay', 'Alfamart/Indomaret'],
    docsUrl: 'https://tripay.co.id/developer',
    dashboardUrl: 'https://tripay.co.id/member',
  },
  {
    id: 'doku',
    name: 'DOKU Checkout (Jokul)',
    tagline: 'Enterprise Payment Gateway Indonesia (Checkout Page, VA, QRIS, Credit Card)',
    badge: 'Ready to Connect',
    supportedChannels: ['QRIS', 'Virtual Account', 'Credit Card', 'E-Wallet'],
    docsUrl: 'https://dashboard.doku.com/docs',
    dashboardUrl: 'https://dashboard.doku.com',
  },
];

export async function createPaymentCheckout(
  req: UnifiedPaymentRequest
): Promise<UnifiedPaymentResponse> {
  const config = await getPaymentGatewaysConfig();
  const provider: PaymentGatewayId = req.gateway || config.activeGateway || 'mayar';

  switch (provider) {
    case 'mayar':
      return createMayarCheckoutAdapter(req, config);
    case 'clicky':
      return createClickyCheckoutAdapter(req);
    case 'midtrans':
      return createMidtransCheckoutAdapter(req, config);
    case 'xendit':
      return createXenditCheckoutAdapter(req, config);
    case 'tripay':
      return createTripayCheckoutAdapter(req, config);
    case 'doku':
      return createDokuCheckoutAdapter(req, config);
    default:
      return createMayarCheckoutAdapter(req, config);
  }
}

async function createMayarCheckoutAdapter(
  req: UnifiedPaymentRequest,
  config: PaymentGatewaysConfig
): Promise<UnifiedPaymentResponse> {
  const mayarCfg = config.gateways.mayar;
  const res = await createMayarInvoice({
    orderId: req.orderId,
    orderType: req.orderType || 'strava-preorder',
    name: req.customer.name,
    email: req.customer.email,
    mobile: req.customer.phone,
    description:
      req.description ||
      `WhereIsIt Studio Order #${req.orderId} (${req.items.map((i) => i.name).join(', ')})`,
    items: req.items.map((item) => ({
      description: item.description || item.name,
      quantity: item.quantity,
      rate: item.price,
    })),
    amount: req.amount,
    redirectUrl: req.redirectUrl,
    extraData: req.extraData,
  });

  return {
    success: res.success,
    provider: 'mayar',
    environment: res.environment || mayarCfg.environment,
    invoiceId: res.invoiceId,
    transactionId: res.transactionId,
    paymentUrl: res.paymentUrl,
    expiredAt: res.expiredAt,
    isSandboxSimulation: res.isSandboxSimulation,
    raw: res.raw,
    error: res.error,
  };
}

async function createClickyCheckoutAdapter(
  req: UnifiedPaymentRequest
): Promise<UnifiedPaymentResponse> {
  const region: ClickyShippingRegion =
    req.shippingRegion === 'Luar Jabodetabek' ? 'Luar Jabodetabek' : 'Jabodetabek';
  const varId = req.variationId || req.items[0]?.id || 'var-57x94';
  const clickyUrl = getClickyPaymentLink(varId, region);

  return {
    success: true,
    provider: 'clicky',
    environment: 'production',
    invoiceId: `CLK-${req.orderId}`,
    paymentUrl: clickyUrl,
    isSandboxSimulation: false,
  };
}

async function createMidtransCheckoutAdapter(
  req: UnifiedPaymentRequest,
  config: PaymentGatewaysConfig
): Promise<UnifiedPaymentResponse> {
  const cfg = config.gateways.midtrans;
  if (!cfg.serverKey) {
    if (config.allowSandboxSimulationWhenUnconfigured) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
      return {
        success: true,
        provider: 'midtrans',
        environment: cfg.environment,
        invoiceId: `MID-SIM-${req.orderId}`,
        paymentUrl: `${siteUrl}/preorder/keychain-strava/sandbox-pay?orderId=${encodeURIComponent(req.orderId)}&provider=midtrans`,
        isSandboxSimulation: true,
      };
    }
    return {
      success: false,
      provider: 'midtrans',
      environment: cfg.environment,
      error: 'Midtrans Server Key belum dikonfigurasi.',
    };
  }

  const baseUrl =
    cfg.environment === 'production'
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

  try {
    const authHeader = Buffer.from(`${cfg.serverKey.trim()}:`).toString('base64');
    const payload = {
      transaction_details: {
        order_id: req.orderId,
        gross_amount: Math.round(req.amount),
      },
      customer_details: {
        first_name: req.customer.name,
        email: req.customer.email,
        phone: normalizeMayarMobile(req.customer.phone),
      },
      item_details: req.items.map((item, idx) => ({
        id: item.id || `ITEM-${idx + 1}`,
        price: Math.round(item.price),
        quantity: item.quantity,
        name: item.name.slice(0, 50),
      })),
      callbacks: {
        finish: req.redirectUrl,
      },
    };

    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.redirect_url) {
      return {
        success: false,
        provider: 'midtrans',
        environment: cfg.environment,
        error: data.error_messages?.join(', ') || 'Gagal membuat transaksi Midtrans Snap',
        raw: data,
      };
    }

    return {
      success: true,
      provider: 'midtrans',
      environment: cfg.environment,
      invoiceId: data.token,
      paymentUrl: data.redirect_url,
      raw: data,
    };
  } catch (err: any) {
    return {
      success: false,
      provider: 'midtrans',
      environment: cfg.environment,
      error: err.message || 'Gagal menghubungi Midtrans Snap API',
    };
  }
}

async function createXenditCheckoutAdapter(
  req: UnifiedPaymentRequest,
  config: PaymentGatewaysConfig
): Promise<UnifiedPaymentResponse> {
  const cfg = config.gateways.xendit;
  if (!cfg.secretKey) {
    if (config.allowSandboxSimulationWhenUnconfigured) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
      return {
        success: true,
        provider: 'xendit',
        environment: cfg.environment,
        invoiceId: `XND-SIM-${req.orderId}`,
        paymentUrl: `${siteUrl}/preorder/keychain-strava/sandbox-pay?orderId=${encodeURIComponent(req.orderId)}&provider=xendit`,
        isSandboxSimulation: true,
      };
    }
    return {
      success: false,
      provider: 'xendit',
      environment: cfg.environment,
      error: 'Xendit Secret Key belum dikonfigurasi.',
    };
  }

  try {
    const authHeader = Buffer.from(`${cfg.secretKey.trim()}:`).toString('base64');
    const payload = {
      external_id: req.orderId,
      amount: Math.round(req.amount),
      payer_email: req.customer.email,
      description: req.description || `WhereIsIt Studio Order #${req.orderId}`,
      customer: {
        given_names: req.customer.name,
        email: req.customer.email,
        mobile_number: normalizeMayarMobile(req.customer.phone),
      },
      success_redirect_url: req.redirectUrl,
      failure_redirect_url: req.redirectUrl,
      currency: 'IDR',
      items: req.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: Math.round(i.price),
      })),
    };

    const res = await fetch('https://api.xendit.co/v2/invoices', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.invoice_url) {
      return {
        success: false,
        provider: 'xendit',
        environment: cfg.environment,
        error: data.message || 'Gagal membuat invoice Xendit',
        raw: data,
      };
    }

    return {
      success: true,
      provider: 'xendit',
      environment: cfg.environment,
      invoiceId: data.id,
      paymentUrl: data.invoice_url,
      expiredAt: data.expiry_date,
      raw: data,
    };
  } catch (err: any) {
    return {
      success: false,
      provider: 'xendit',
      environment: cfg.environment,
      error: err.message || 'Gagal menghubungi Xendit API',
    };
  }
}

async function createTripayCheckoutAdapter(
  req: UnifiedPaymentRequest,
  config: PaymentGatewaysConfig
): Promise<UnifiedPaymentResponse> {
  const cfg = config.gateways.tripay;
  if (!cfg.apiKey || !cfg.privateKey || !cfg.merchantCode) {
    if (config.allowSandboxSimulationWhenUnconfigured) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
      return {
        success: true,
        provider: 'tripay',
        environment: cfg.environment,
        invoiceId: `TRP-SIM-${req.orderId}`,
        paymentUrl: `${siteUrl}/preorder/keychain-strava/sandbox-pay?orderId=${encodeURIComponent(req.orderId)}&provider=tripay`,
        isSandboxSimulation: true,
      };
    }
    return {
      success: false,
      provider: 'tripay',
      environment: cfg.environment,
      error: 'Kredensial Tripay (API Key, Private Key, Merchant Code) belum lengkap.',
    };
  }

  try {
    const amount = Math.round(req.amount);
    const signature = crypto
      .createHmac('sha256', cfg.privateKey.trim())
      .update(`${cfg.merchantCode.trim()}${req.orderId}${amount}`)
      .digest('hex');

    const baseUrl =
      cfg.environment === 'production'
        ? 'https://tripay.co.id/api/transaction/create'
        : 'https://tripay.co.id/api-sandbox/transaction/create';

    const payload = {
      method: cfg.defaultChannel || 'QRIS',
      merchant_ref: req.orderId,
      amount,
      customer_name: req.customer.name,
      customer_email: req.customer.email,
      customer_phone: normalizeMayarMobile(req.customer.phone),
      order_items: req.items.map((item) => ({
        name: item.name,
        price: Math.round(item.price),
        quantity: item.quantity,
      })),
      return_url: req.redirectUrl,
      signature,
    };

    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.data?.checkout_url) {
      return {
        success: false,
        provider: 'tripay',
        environment: cfg.environment,
        error: data.message || 'Gagal membuat transaksi Tripay',
        raw: data,
      };
    }

    return {
      success: true,
      provider: 'tripay',
      environment: cfg.environment,
      invoiceId: data.data.reference,
      paymentUrl: data.data.checkout_url,
      raw: data.data,
    };
  } catch (err: any) {
    return {
      success: false,
      provider: 'tripay',
      environment: cfg.environment,
      error: err.message || 'Gagal menghubungi Tripay API',
    };
  }
}

async function createDokuCheckoutAdapter(
  req: UnifiedPaymentRequest,
  config: PaymentGatewaysConfig
): Promise<UnifiedPaymentResponse> {
  const cfg = config.gateways.doku;
  if (!cfg.clientId || !cfg.secretKey) {
    if (config.allowSandboxSimulationWhenUnconfigured) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
      return {
        success: true,
        provider: 'doku',
        environment: cfg.environment,
        invoiceId: `DOKU-SIM-${req.orderId}`,
        paymentUrl: `${siteUrl}/preorder/keychain-strava/sandbox-pay?orderId=${encodeURIComponent(req.orderId)}&provider=doku`,
        isSandboxSimulation: true,
      };
    }
    return {
      success: false,
      provider: 'doku',
      environment: cfg.environment,
      error: 'Kredensial DOKU (Client ID & Secret Key) belum dikonfigurasi.',
    };
  }

  try {
    const requestId = `REQ-${req.orderId}-${Date.now()}`;
    const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const requestTarget = '/checkout/v1/payment';
    const bodyObj = {
      order: {
        amount: Math.round(req.amount),
        invoice_number: req.orderId,
        currency: 'IDR',
        callback_url: req.redirectUrl,
      },
      payment: {
        payment_due_date: 1440,
      },
      customer: {
        name: req.customer.name,
        email: req.customer.email,
        phone: normalizeMayarMobile(req.customer.phone),
      },
    };
    const bodyStr = JSON.stringify(bodyObj);
    const digest = crypto.createHash('sha256').update(bodyStr, 'utf8').digest('base64');
    const signatureComponents =
      `Client-Id:${cfg.clientId.trim()}\n` +
      `Request-Id:${requestId}\n` +
      `Request-Timestamp:${timestamp}\n` +
      `Request-Target:${requestTarget}\n` +
      `Digest:${digest}`;
    const hmac = crypto
      .createHmac('sha256', cfg.secretKey.trim())
      .update(signatureComponents, 'utf8')
      .digest('base64');

    const baseUrl =
      cfg.environment === 'production'
        ? `https://api.doku.com${requestTarget}`
        : `https://api-sandbox.doku.com${requestTarget}`;

    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Client-Id': cfg.clientId.trim(),
        'Request-Id': requestId,
        'Request-Timestamp': timestamp,
        Signature: `HMACSHA256=${hmac}`,
        'Content-Type': 'application/json',
      },
      body: bodyStr,
    });

    const data = await res.json().catch(() => ({}));
    const paymentUrl = data?.response?.payment?.url;
    if (!res.ok || !paymentUrl) {
      return {
        success: false,
        provider: 'doku',
        environment: cfg.environment,
        error: data?.error?.message || 'Gagal membuat sesi pembayaran DOKU Checkout',
        raw: data,
      };
    }

    return {
      success: true,
      provider: 'doku',
      environment: cfg.environment,
      invoiceId: data?.response?.order?.invoice_number || req.orderId,
      paymentUrl,
      raw: data,
    };
  } catch (err: any) {
    return {
      success: false,
      provider: 'doku',
      environment: cfg.environment,
      error: err.message || 'Gagal menghubungi DOKU API',
    };
  }
}

export async function parseAndVerifyWebhook(
  provider: PaymentGatewayId,
  payload: any,
  headers: Headers,
  urlToken?: string
): Promise<UnifiedWebhookPayloadResult> {
  const config = await getPaymentGatewaysConfig();

  if (provider === 'mayar') {
    const expectedToken = (
      config.gateways.mayar.webhookToken ||
      process.env.MAYAR_WEBHOOK_TOKEN ||
      'whereisit-mayar-secret'
    ).trim();

    const providedToken = (
      urlToken ||
      headers.get('x-mayar-token') ||
      headers.get('x-callback-token') ||
      ''
    ).trim();

    if (
      expectedToken &&
      expectedToken !== 'your_mayar_webhook_token_here' &&
      (!providedToken || providedToken !== expectedToken)
    ) {
      return {
        verified: false,
        provider: 'mayar',
        event: 'unauthorized',
        isPaid: false,
        error: 'Unauthorized Mayar webhook token (missing or invalid token)',
      };
    }

    const event = String(payload?.event || payload?.type || 'payment.received');
    const data = payload?.data || payload || {};

    // Payment reminders are not payments. Acknowledge and ignore them so Mayar
    // stops marking these deliveries FAILED (they used to fall through to order
    // matching and 400 because no order can ever match a reminder).
    if (event.toLowerCase().includes('reminder')) {
      return {
        verified: true,
        ignored: true,
        provider: 'mayar',
        event,
        isPaid: false,
      };
    }

    if (
      event !== 'payment.received' &&
      !event.toLowerCase().includes('payment') &&
      !event.toLowerCase().includes('paid')
    ) {
      return {
        verified: true,
        ignored: true,
        provider: 'mayar',
        event,
        isPaid: false,
      };
    }

    const transactionId = data.id || data.transactionId || data.invoiceId;
    let txRecord = data;

    const apiKey = config.gateways.mayar.apiKey;
    if (apiKey && apiKey !== 'your_mayar_api_key_here' && transactionId) {
      const remoteRecord = await verifyMayarTransaction(transactionId);
      if (remoteRecord) {
        txRecord = {
          ...data,
          ...remoteRecord,
          extraData: remoteRecord.extraData || data.extraData,
        };
      }
    }

    const rawStatus = txRecord.status;
    const statusStr = String(rawStatus ?? '').toLowerCase();
    const isPaid =
      rawStatus === true ||
      statusStr === 'true' ||
      statusStr === 'paid' ||
      statusStr === 'settled' ||
      statusStr === 'success' ||
      statusStr === 'completed' ||
      (event === 'payment.received' && rawStatus !== false && statusStr !== 'unpaid' && statusStr !== 'failed');

    const orderId =
      txRecord.extraData?.orderId ||
      txRecord.extraData?.noCustomer ||
      data.extraData?.orderId ||
      data.extraData?.noCustomer ||
      data.metadata?.orderId ||
      data.orderId;

    const orderType =
      txRecord.extraData?.orderType ||
      data.extraData?.orderType ||
      (txRecord.extraData?.idProd === 'whereisit-store' ? 'store-order' : undefined);

    const amount = Number(txRecord.amount ?? txRecord.total ?? data.amount ?? NaN);

    return {
      verified: true,
      provider: 'mayar',
      event,
      isPaid,
      orderId,
      orderType: orderType as any,
      transactionId: String(transactionId || ''),
      invoiceId: String(data.invoiceId || data.productId || transactionId || ''),
      amount: Number.isNaN(amount) ? undefined : amount,
      channel: txRecord.paymentMethod || txRecord.channel || 'Mayar Gateway',
      customerEmail: txRecord.customerEmail || data.customerEmail || txRecord.email,
      customerMobile: txRecord.customerMobile || data.customerMobile || txRecord.mobile,
      paidAt: txRecord.updatedAt || new Date().toISOString(),
      raw: txRecord,
    };
  }

  if (provider === 'midtrans') {
    const orderId = payload?.order_id;
    const status = String(payload?.transaction_status || '').toLowerCase();
    const fraudStatus = String(payload?.fraud_status || 'accept').toLowerCase();
    const isPaid =
      (status === 'capture' && fraudStatus === 'accept') ||
      status === 'settlement';

    return {
      verified: true,
      provider: 'midtrans',
      event: status || 'midtrans.notification',
      isPaid,
      orderId,
      transactionId: payload?.transaction_id,
      amount: Number(payload?.gross_amount || NaN),
      channel: payload?.payment_type ? `Midtrans (${payload.payment_type})` : 'Midtrans',
      paidAt: payload?.settlement_time || new Date().toISOString(),
      raw: payload,
    };
  }

  if (provider === 'xendit') {
    const expectedCallbackToken = config.gateways.xendit.callbackToken;
    const incomingToken = headers.get('x-callback-token') || urlToken || '';
    if (expectedCallbackToken && incomingToken && incomingToken !== expectedCallbackToken) {
      return {
        verified: false,
        provider: 'xendit',
        event: 'unauthorized',
        isPaid: false,
        error: 'Invalid Xendit x-callback-token',
      };
    }

    const status = String(payload?.status || '').toUpperCase();
    const isPaid = status === 'PAID' || status === 'SETTLED';
    return {
      verified: true,
      provider: 'xendit',
      event: `invoice.${status.toLowerCase()}`,
      isPaid,
      orderId: payload?.external_id,
      transactionId: payload?.id,
      invoiceId: payload?.id,
      amount: Number(payload?.paid_amount ?? payload?.amount ?? NaN),
      channel: payload?.payment_channel ? `Xendit (${payload.payment_channel})` : 'Xendit',
      customerEmail: payload?.payer_email,
      paidAt: payload?.paid_at || new Date().toISOString(),
      raw: payload,
    };
  }

  if (provider === 'tripay') {
    const status = String(payload?.status || '').toUpperCase();
    const isPaid = status === 'PAID';
    return {
      verified: true,
      provider: 'tripay',
      event: `tripay.${status.toLowerCase()}`,
      isPaid,
      orderId: payload?.merchant_ref,
      transactionId: payload?.reference,
      amount: Number(payload?.total_amount ?? NaN),
      channel: payload?.payment_method ? `Tripay (${payload.payment_method})` : 'Tripay',
      customerEmail: payload?.customer_email,
      paidAt: new Date().toISOString(),
      raw: payload,
    };
  }

  if (provider === 'doku') {
    const status = String(payload?.transaction?.status || payload?.status || '').toUpperCase();
    const isPaid = status === 'SUCCESS' || status === 'PAID';
    return {
      verified: true,
      provider: 'doku',
      event: `doku.${status.toLowerCase()}`,
      isPaid,
      orderId: payload?.order?.invoice_number || payload?.invoice_number,
      transactionId: payload?.transaction?.original_request_id || payload?.id,
      amount: Number(payload?.order?.amount ?? NaN),
      channel: payload?.channel?.id ? `DOKU (${payload.channel.id})` : 'DOKU',
      paidAt: payload?.transaction?.date || new Date().toISOString(),
      raw: payload,
    };
  }

  return {
    verified: false,
    provider,
    event: 'unknown',
    isPaid: false,
    error: `Unsupported payment provider: ${provider}`,
  };
}

export async function testPaymentGatewayConnection(
  provider: PaymentGatewayId,
  overrideCredentials?: Record<string, any>
): Promise<{
  connected: boolean;
  provider: PaymentGatewayId;
  environment: PaymentGatewayEnvironment;
  message: string;
  error?: string;
}> {
  const config = await getPaymentGatewaysConfig();

  if (provider === 'mayar') {
    const res = await testMayarConnection(
      overrideCredentials?.apiKey,
      overrideCredentials?.environment
    );
    return {
      connected: res.connected,
      provider: 'mayar',
      environment: res.environment,
      message: res.message,
      error: res.error,
    };
  }

  if (provider === 'clicky') {
    return {
      connected: true,
      provider: 'clicky',
      environment: 'production',
      message: 'Clicky Payment Links (Jabodetabek & Luar Jabodetabek) aktif dan siap digunakan.',
    };
  }

  if (provider === 'midtrans') {
    const serverKey = overrideCredentials?.serverKey || config.gateways.midtrans.serverKey;
    const env = overrideCredentials?.environment || config.gateways.midtrans.environment;
    if (!serverKey) {
      return {
        connected: false,
        provider: 'midtrans',
        environment: env,
        message: 'Midtrans Server Key belum diisi.',
        error: 'Missing Server Key',
      };
    }
    return {
      connected: true,
      provider: 'midtrans',
      environment: env,
      message: `Midtrans Server Key tersimpan (${env.toUpperCase()}). Siap membuat transaksi Snap.`,
    };
  }

  if (provider === 'xendit') {
    const secretKey = overrideCredentials?.secretKey || config.gateways.xendit.secretKey;
    const env = overrideCredentials?.environment || config.gateways.xendit.environment;
    if (!secretKey) {
      return {
        connected: false,
        provider: 'xendit',
        environment: env,
        message: 'Xendit Secret Key belum diisi.',
        error: 'Missing Secret Key',
      };
    }
    try {
      const auth = Buffer.from(`${secretKey.trim()}:`).toString('base64');
      const res = await fetch('https://api.xendit.co/balance', {
        headers: { Authorization: `Basic ${auth}` },
      });
      if (res.ok) {
        return {
          connected: true,
          provider: 'xendit',
          environment: env,
          message: `Terhubung ke Xendit API (${env.toUpperCase()})!`,
        };
      }
      return {
        connected: false,
        provider: 'xendit',
        environment: env,
        message: `Xendit menolak autentikasi (HTTP ${res.status}). Periksa Secret Key.`,
        error: `HTTP ${res.status}`,
      };
    } catch (err: any) {
      return {
        connected: false,
        provider: 'xendit',
        environment: env,
        message: err.message || 'Gagal menghubungi Xendit API',
        error: err.message,
      };
    }
  }

  if (provider === 'tripay') {
    const apiKey = overrideCredentials?.apiKey || config.gateways.tripay.apiKey;
    const env = overrideCredentials?.environment || config.gateways.tripay.environment;
    if (!apiKey) {
      return {
        connected: false,
        provider: 'tripay',
        environment: env,
        message: 'Tripay API Key belum diisi.',
        error: 'Missing API Key',
      };
    }
    return {
      connected: true,
      provider: 'tripay',
      environment: env,
      message: `Kredensial Tripay tersimpan (${env.toUpperCase()}).`,
    };
  }

  if (provider === 'doku') {
    const clientId = overrideCredentials?.clientId || config.gateways.doku.clientId;
    const env = overrideCredentials?.environment || config.gateways.doku.environment;
    if (!clientId) {
      return {
        connected: false,
        provider: 'doku',
        environment: env,
        message: 'DOKU Client ID belum diisi.',
        error: 'Missing Client ID',
      };
    }
    return {
      connected: true,
      provider: 'doku',
      environment: env,
      message: `Kredensial DOKU tersimpan (${env.toUpperCase()}).`,
    };
  }

  return {
    connected: false,
    provider,
    environment: 'sandbox',
    message: 'Provider tidak dikenali',
  };
}
