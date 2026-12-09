import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import {
  getPaymentGatewaysConfig,
  savePaymentGatewaysConfig,
} from '@/lib/storage';
import {
  PAYMENT_GATEWAY_CATALOG,
  testPaymentGatewayConnection,
} from '@/lib/paymentGateway';
import { registerMayarWebhook } from '@/lib/mayar';
import { PaymentGatewayId } from '@/types';

function maskSecret(secret?: string): string {
  if (!secret || secret.trim() === '') return '';
  const s = secret.trim();
  if (s.length <= 10) return '********';
  return `${s.slice(0, 6)}••••${s.slice(-4)}`;
}

async function isAdminAuthenticated(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('whereisit_admin_session');
    return Boolean(verifyAdminSessionToken(session?.value));
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin session required' },
        { status: 401 }
      );
    }

    const config = await getPaymentGatewaysConfig();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://whereisit-coral.vercel.app';
    const mayarToken = config.gateways.mayar.webhookToken || 'whereisit-mayar-secret';

    return NextResponse.json({
      success: true,
      catalog: PAYMENT_GATEWAY_CATALOG,
      config: {
        activeGateway: config.activeGateway,
        allowSandboxSimulationWhenUnconfigured: config.allowSandboxSimulationWhenUnconfigured,
        updatedAt: config.updatedAt,
        gateways: {
          mayar: {
            ...config.gateways.mayar,
            apiKey: '',
            apiKeyMasked: maskSecret(config.gateways.mayar.apiKey),
            hasApiKey: Boolean(config.gateways.mayar.apiKey),
            webhookUrl: `${siteUrl}/api/webhooks/mayar/${mayarToken}`,
            unifiedWebhookUrl: `${siteUrl}/api/webhooks/payment/mayar?token=${mayarToken}`,
          },
          clicky: {
            ...config.gateways.clicky,
          },
          midtrans: {
            ...config.gateways.midtrans,
            serverKey: '',
            serverKeyMasked: maskSecret(config.gateways.midtrans.serverKey),
            hasServerKey: Boolean(config.gateways.midtrans.serverKey),
            webhookUrl: `${siteUrl}/api/webhooks/payment/midtrans`,
          },
          xendit: {
            ...config.gateways.xendit,
            secretKey: '',
            secretKeyMasked: maskSecret(config.gateways.xendit.secretKey),
            hasSecretKey: Boolean(config.gateways.xendit.secretKey),
            webhookUrl: `${siteUrl}/api/webhooks/payment/xendit`,
          },
          tripay: {
            ...config.gateways.tripay,
            apiKey: '',
            privateKey: '',
            apiKeyMasked: maskSecret(config.gateways.tripay.apiKey),
            privateKeyMasked: maskSecret(config.gateways.tripay.privateKey),
            hasApiKey: Boolean(config.gateways.tripay.apiKey),
            webhookUrl: `${siteUrl}/api/webhooks/payment/tripay`,
          },
          doku: {
            ...config.gateways.doku,
            secretKey: '',
            secretKeyMasked: maskSecret(config.gateways.doku.secretKey),
            hasSecretKey: Boolean(config.gateways.doku.secretKey),
            webhookUrl: `${siteUrl}/api/webhooks/payment/doku`,
          },
        },
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Gagal memuat konfigurasi payment gateway' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin session required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const current = await getPaymentGatewaysConfig();

    const updated = await savePaymentGatewaysConfig({
      activeGateway: body.activeGateway || current.activeGateway,
      allowSandboxSimulationWhenUnconfigured:
        body.allowSandboxSimulationWhenUnconfigured !== undefined
          ? Boolean(body.allowSandboxSimulationWhenUnconfigured)
          : current.allowSandboxSimulationWhenUnconfigured,
      gateways: {
        mayar: {
          ...current.gateways.mayar,
          ...(body.gateways?.mayar || {}),
          apiKey:
            body.gateways?.mayar?.apiKey && body.gateways.mayar.apiKey.trim() !== ''
              ? body.gateways.mayar.apiKey.trim()
              : current.gateways.mayar.apiKey,
          webhookToken:
            body.gateways?.mayar?.webhookToken && body.gateways.mayar.webhookToken.trim() !== ''
              ? body.gateways.mayar.webhookToken.trim()
              : current.gateways.mayar.webhookToken,
        },
        clicky: {
          ...current.gateways.clicky,
          ...(body.gateways?.clicky || {}),
        },
        midtrans: {
          ...current.gateways.midtrans,
          ...(body.gateways?.midtrans || {}),
          serverKey:
            body.gateways?.midtrans?.serverKey && body.gateways.midtrans.serverKey.trim() !== ''
              ? body.gateways.midtrans.serverKey.trim()
              : current.gateways.midtrans.serverKey,
        },
        xendit: {
          ...current.gateways.xendit,
          ...(body.gateways?.xendit || {}),
          secretKey:
            body.gateways?.xendit?.secretKey && body.gateways.xendit.secretKey.trim() !== ''
              ? body.gateways.xendit.secretKey.trim()
              : current.gateways.xendit.secretKey,
        },
        tripay: {
          ...current.gateways.tripay,
          ...(body.gateways?.tripay || {}),
          apiKey:
            body.gateways?.tripay?.apiKey && body.gateways.tripay.apiKey.trim() !== ''
              ? body.gateways.tripay.apiKey.trim()
              : current.gateways.tripay.apiKey,
          privateKey:
            body.gateways?.tripay?.privateKey && body.gateways.tripay.privateKey.trim() !== ''
              ? body.gateways.tripay.privateKey.trim()
              : current.gateways.tripay.privateKey,
        },
        doku: {
          ...current.gateways.doku,
          ...(body.gateways?.doku || {}),
          secretKey:
            body.gateways?.doku?.secretKey && body.gateways.doku.secretKey.trim() !== ''
              ? body.gateways.doku.secretKey.trim()
              : current.gateways.doku.secretKey,
        },
      },
    });

    return NextResponse.json({
      success: true,
      message: `Konfigurasi Payment Gateway berhasil disimpan (Gateway Aktif: ${updated.activeGateway.toUpperCase()})`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Gagal menyimpan konfigurasi payment gateway' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin session required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { action, provider = 'mayar', credentials, urlHook } = body;

    if (action === 'test_connection') {
      const result = await testPaymentGatewayConnection(
        provider as PaymentGatewayId,
        credentials
      );
      return NextResponse.json({
        success: result.connected,
        data: result,
      });
    }

    if (action === 'register_mayar_webhook') {
      const config = await getPaymentGatewaysConfig();
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://whereisit-coral.vercel.app';
      const token =
        credentials?.webhookToken ||
        config.gateways.mayar.webhookToken ||
        'whereisit-mayar-secret';
      const targetUrlHook = urlHook || `${siteUrl}/api/webhooks/mayar/${token}`;

      const res = await registerMayarWebhook(
        targetUrlHook,
        credentials?.apiKey,
        credentials?.environment
      );
      return NextResponse.json({
        success: res.success,
        message: res.message,
        error: res.error,
        urlHook: targetUrlHook,
      });
    }

    return NextResponse.json(
      { success: false, error: 'Action tidak valid' },
      { status: 400 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Gagal memproses aksi payment gateway' },
      { status: 500 }
    );
  }
}
