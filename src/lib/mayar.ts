import { getPaymentGatewaysConfig } from './storage';
import { MayarGatewayConfig, PaymentGatewayEnvironment } from '@/types';

export function generateOrderId(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let rand = '';
  for (let i = 0; i < 4; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `WSI-${year}${month}${day}-${rand}`;
}

export function normalizeMayarMobile(phone: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '081234567890';
  if (digits.startsWith('62')) {
    digits = '0' + digits.slice(2);
  } else if (!digits.startsWith('0')) {
    digits = '0' + digits;
  }
  if (digits.length < 10) {
    digits = digits.padEnd(10, '0');
  }
  return digits;
}

export function resolveMayarOrigin(environment: PaymentGatewayEnvironment, customBaseUrl?: string): string {
  if (customBaseUrl && customBaseUrl.trim().startsWith('https://')) {
    try {
      const parsed = new URL(customBaseUrl.trim());
      if (environment === 'production' && parsed.hostname.includes('mayar.id')) {
        return parsed.origin;
      }
      if (environment === 'sandbox' && parsed.hostname.includes('mayar.io')) {
        return parsed.origin;
      }
    } catch {}
  }
  return environment === 'production' ? 'https://api.mayar.id' : 'https://api.mayar.io';
}

export async function getActiveMayarConfig(): Promise<MayarGatewayConfig & { origin: string; allowSimulation: boolean }> {
  const fullConfig = await getPaymentGatewaysConfig();
  const mayar = fullConfig.gateways.mayar;
  const envKey =
    process.env.MAYAR_API_KEY && process.env.MAYAR_API_KEY !== 'your_mayar_api_key_here'
      ? process.env.MAYAR_API_KEY.trim()
      : '';
  const apiKey = (mayar.apiKey || envKey || '').trim();
  const origin = resolveMayarOrigin(mayar.environment, mayar.apiBaseUrl || process.env.MAYAR_API_BASE);

  return {
    ...mayar,
    apiKey,
    origin,
    apiBaseUrl: `${origin}/hl/v1`,
    allowSimulation: fullConfig.allowSandboxSimulationWhenUnconfigured,
  };
}

export function getMayarApiBase(): string {
  return process.env.MAYAR_API_BASE || 'https://api.mayar.io/hl/v1';
}

export interface MayarInvoiceItem {
  description: string;
  quantity: number;
  rate: number;
}

export interface CreateInvoiceParams {
  orderId: string;
  orderType?: 'strava-preorder' | 'store-order';
  name: string;
  email: string;
  mobile: string;
  description?: string;
  items: MayarInvoiceItem[];
  amount?: number;
  redirectUrl: string;
  extraData?: Record<string, string>;
}

export interface MayarInvoiceResponse {
  success: boolean;
  invoiceId?: string;
  transactionId?: string;
  paymentUrl?: string;
  expiredAt?: string;
  environment?: PaymentGatewayEnvironment;
  isSandboxSimulation?: boolean;
  raw?: any;
  error?: string;
}

export async function createMayarInvoice(params: CreateInvoiceParams): Promise<MayarInvoiceResponse> {
  const cfg = await getActiveMayarConfig();
  const expiryHours = Number(cfg.expiryHours) > 0 ? Number(cfg.expiryHours) : 24;
  const expiredAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000).toISOString();

  const totalAmount =
    params.amount && params.amount > 0
      ? params.amount
      : params.items.reduce((sum, item) => sum + Number(item.rate) * Number(item.quantity), 0);

  const cleanMobile = normalizeMayarMobile(params.mobile);
  const cleanEmail = params.email && params.email.includes('@') ? params.email.trim() : `${cleanMobile}@whereisit.studio`;
  const description =
    params.description ||
    `WhereIsIt Studio Order #${params.orderId} (${params.items.map((i) => i.description).join(', ')})`;

  // If explicitly using PayMe Link mode, redirect directly to PayMe Link
  if (cfg.paymentMode === 'payme_link' && cfg.payMeLink) {
    return {
      success: true,
      invoiceId: `PAYME-${params.orderId}`,
      transactionId: `PAYME-${params.orderId}`,
      paymentUrl: cfg.payMeLink.trim(),
      expiredAt,
      environment: cfg.environment,
      isSandboxSimulation: false,
    };
  }

  if (!cfg.apiKey || cfg.apiKey === 'your_mayar_api_key_here') {
    if (cfg.payMeLink && cfg.payMeLink.trim().startsWith('http')) {
      return {
        success: true,
        invoiceId: `PAYME-${params.orderId}`,
        transactionId: `PAYME-${params.orderId}`,
        paymentUrl: cfg.payMeLink.trim(),
        expiredAt,
        environment: cfg.environment,
        isSandboxSimulation: false,
      };
    }

    if (!cfg.allowSimulation) {
      return {
        success: false,
        environment: cfg.environment,
        error: 'MAYAR_API_KEY belum dikonfigurasi. Silakan isi API Key Mayar di halaman Admin > Settings > Payments.',
      };
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    const orderTypeParam = params.orderType ? `&type=${encodeURIComponent(params.orderType)}` : '';
    return {
      success: true,
      invoiceId: `INV-SIM-${params.orderId}`,
      transactionId: `TRX-SIM-${params.orderId}`,
      paymentUrl: `${siteUrl}/preorder/keychain-strava/sandbox-pay?orderId=${encodeURIComponent(params.orderId)}${orderTypeParam}`,
      expiredAt,
      environment: cfg.environment,
      isSandboxSimulation: true,
    };
  }

  try {
    const extraData: Record<string, string> = {
      orderId: String(params.orderId),
      orderType: String(params.orderType || 'strava-preorder'),
      noCustomer: String(params.orderId),
      idProd: params.orderType === 'store-order' ? 'whereisit-store' : 'keychain-strava',
      ...(params.extraData || {}),
    };

    const isSinglePaymentMode = cfg.paymentMode === 'single_payment';
    const endpoint = isSinglePaymentMode
      ? `${cfg.origin}/hl/v1/payment/create`
      : `${cfg.origin}/hl/v1/invoice/create`;

    const payload = isSinglePaymentMode
      ? {
          name: params.name.trim(),
          email: cleanEmail,
          amount: Math.round(totalAmount),
          mobile: cleanMobile,
          redirectUrl: params.redirectUrl,
          redirectURL: params.redirectUrl,
          description,
          expiredAt,
          extraData,
        }
      : {
          name: params.name.trim(),
          email: cleanEmail,
          mobile: cleanMobile,
          redirectUrl: params.redirectUrl,
          description,
          expiredAt,
          items: params.items.map((item) => ({
            quantity: Number(item.quantity) || 1,
            rate: Math.round(Number(item.rate)),
            description: item.description,
          })),
          extraData,
        };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (
      !res.ok ||
      (data.statusCode && data.statusCode !== 200 && data.statusCode !== 201) ||
      (data.status && data.status !== 'success' && data.status !== true)
    ) {
      console.error('[Mayar API] Create payment/invoice failed:', {
        status: res.status,
        endpoint,
        response: data,
      });

      // Automatic fallback to configured PayMe Link if Mayar API rejects the key (e.g. 401 while account/brand is being verified)
      if (cfg.payMeLink && cfg.payMeLink.trim().startsWith('http')) {
        console.warn('[Mayar API] Falling back to configured PayMe Link:', cfg.payMeLink);
        return {
          success: true,
          invoiceId: `PAYME-${params.orderId}`,
          transactionId: `PAYME-${params.orderId}`,
          paymentUrl: cfg.payMeLink.trim(),
          expiredAt,
          environment: cfg.environment,
          isSandboxSimulation: false,
          raw: { fallbackFromApiStatus: res.status, apiResponse: data },
        };
      }

      return {
        success: false,
        environment: cfg.environment,
        error:
          data.messages ||
          data.message ||
          data.error ||
          `Mayar API Error (HTTP ${res.status}): Gagal membuat invoice pembayaran`,
        raw: data,
      };
    }

    const invoiceData = data.data || data;
    const paymentUrl = invoiceData.link || invoiceData.url || invoiceData.paymentUrl;
    const invoiceId = invoiceData.id || invoiceData.invoiceId;
    const transactionId = invoiceData.transactionId || invoiceData.id;

    if (!paymentUrl) {
      return {
        success: false,
        environment: cfg.environment,
        error: 'Mayar API tidak mengembalikan link pembayaran (link/url kosong).',
        raw: data,
      };
    }

    return {
      success: true,
      invoiceId,
      transactionId,
      paymentUrl,
      expiredAt: invoiceData.expiredAt || expiredAt,
      environment: cfg.environment,
      isSandboxSimulation: false,
      raw: invoiceData,
    };
  } catch (err: any) {
    console.error('[Mayar API] Network exception:', err);
    return {
      success: false,
      environment: cfg.environment,
      error: err.message || 'Gagal menghubungi server Mayar Payment Gateway',
    };
  }
}

export async function verifyMayarTransaction(idOrTransactionId: string): Promise<any | null> {
  const cfg = await getActiveMayarConfig();

  if (!cfg.apiKey || cfg.apiKey === 'your_mayar_api_key_here' || !idOrTransactionId) {
    return null;
  }

  const endpointsToTry = [
    `${cfg.origin}/hl/v1/invoice/${encodeURIComponent(idOrTransactionId)}`,
    `${cfg.origin}/hl/v1/payment/${encodeURIComponent(idOrTransactionId)}`,
    `${cfg.origin}/hl/v1/transactions/${encodeURIComponent(idOrTransactionId)}`,
    `${cfg.origin}/hl/v2/transactions/${encodeURIComponent(idOrTransactionId)}`,
  ];

  for (const endpoint of endpointsToTry) {
    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && (data.data || data.id || data.status !== undefined)) {
          return data.data || data;
        }
      }
    } catch {}
  }

  return null;
}

export async function registerMayarWebhook(
  urlHook: string,
  overrideApiKey?: string,
  overrideEnv?: PaymentGatewayEnvironment
): Promise<{ success: boolean; message?: string; error?: string; raw?: any }> {
  const cfg = await getActiveMayarConfig();
  const apiKey = (overrideApiKey || cfg.apiKey || '').trim();
  const env = overrideEnv || cfg.environment;
  const origin = resolveMayarOrigin(env);

  if (!apiKey || apiKey === 'your_mayar_api_key_here') {
    return {
      success: false,
      error: 'API Key Mayar wajib diisi terlebih dahulu sebelum mendaftarkan URL Webhook.',
    };
  }

  const endpoints = [`${origin}/hl/v1/webhook/register`, `${origin}/hl/v2/webhook/register`];
  let lastError = 'Gagal mendaftarkan webhook ke Mayar';

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ urlHook }),
      });

      const data = await res.json().catch(() => ({}));
      if (
        res.ok &&
        (data.statusCode === 200 ||
          data.messages === 'success' ||
          data.status === 'success' ||
          res.status === 200)
      ) {
        return {
          success: true,
          message: `Webhook URL berhasil didaftarkan ke Mayar (${env.toUpperCase()})!`,
          raw: data,
        };
      }
      lastError = data.messages || data.message || data.error || `HTTP ${res.status}`;
    } catch (err: any) {
      lastError = err.message || 'Network error';
    }
  }

  return {
    success: false,
    error: `Gagal mendaftarkan webhook ke Mayar: ${lastError}`,
  };
}

export async function testMayarConnection(
  overrideApiKey?: string,
  overrideEnv?: PaymentGatewayEnvironment
): Promise<{
  connected: boolean;
  environment: PaymentGatewayEnvironment;
  origin: string;
  message: string;
  error?: string;
}> {
  const cfg = await getActiveMayarConfig();
  const apiKey = (overrideApiKey || cfg.apiKey || '').trim();
  const env = overrideEnv || cfg.environment;
  const origin = resolveMayarOrigin(env);

  if (!apiKey || apiKey === 'your_mayar_api_key_here') {
    return {
      connected: false,
      environment: env,
      origin,
      message: 'API Key Mayar belum diisi (Berjalan dalam Mode Simulasi Sandbox Lokal)',
      error: 'Missing API Key',
    };
  }

  const testEndpoints = [
    `${origin}/hl/v1/invoice?page=1&pageSize=1`,
    `${origin}/hl/v1/product?page=1&pageSize=1`,
    `${origin}/hl/v1/customer?page=1&pageSize=1`,
  ];

  for (const ep of testEndpoints) {
    try {
      const res = await fetch(ep, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (res.status === 401 || res.status === 403) {
        return {
          connected: false,
          environment: env,
          origin,
          message:
            'Autentikasi gagal: API Key Mayar tidak valid atau tidak sesuai dengan environment (Sandbox vs Production).',
          error: `HTTP ${res.status} Unauthorized`,
        };
      }

      if (res.ok) {
        return {
          connected: true,
          environment: env,
          origin,
          message: `Terhubung ke Mayar Headless API (${env.toUpperCase()}: ${origin})`,
        };
      }
    } catch (err: any) {
      return {
        connected: false,
        environment: env,
        origin,
        message: `Gagal menghubungi ${origin}: ${err.message}`,
        error: err.message,
      };
    }
  }

  return {
    connected: false,
    environment: env,
    origin,
    message: `Tidak dapat memverifikasi endpoint Mayar di ${origin}. Periksa API Key dan Environment.`,
    error: 'Verification failed',
  };
}
