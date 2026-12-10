import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import {
  EmailProvider,
  createOrderRevisionToken,
  getEmailLogs,
  getEmailNotificationConfig,
  saveEmailNotificationConfig,
  sendFeatureUpdateEmail,
  sendOrderConfirmationEmail,
} from '@/lib/orderEmail';
import { getOrders, getStravaOrders } from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function isAdminSession() {
  const cookieStore = await cookies();
  return Boolean(verifyAdminSessionToken(cookieStore.get('whereisit_admin_session')?.value));
}

export async function GET() {
  if (!(await isAdminSession())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const [cfg, stravaOrders, storeOrders, logs] = await Promise.all([
    getEmailNotificationConfig(),
    getStravaOrders(),
    getOrders(),
    getEmailLogs(),
  ]);

  const validEmail = (e?: string) =>
    Boolean(e && e.includes('@') && !e.endsWith('@whereisit.studio') && !e.endsWith('@manual.order'));

  const eligibleStrava = stravaOrders.filter(
    (o) => !o.isExample && o.status !== 'Batal' && validEmail(o.customer?.email)
  );
  const activeStrava = eligibleStrava.filter(
    (o) => !['Selesai', 'Dikirim', 'Batal'].includes(o.status)
  );
  const missingLogoStrava = activeStrava.filter((o) => !o.stravaData?.eventLogoUrl);
  const eligibleStore = storeOrders.filter(
    (o) => String(o.orderStatus) !== 'CANCELLED' && validEmail(o.customer?.email)
  );

  return NextResponse.json({
    success: true,
    data: {
      enabled: cfg.enabled,
      provider: cfg.provider,
      hasApiKey: Boolean(cfg.apiKey),
      apiKeyPreview: cfg.apiKey ? `${cfg.apiKey.slice(0, 6)}••••${cfg.apiKey.slice(-4)}` : '',
      fromName: cfg.fromName,
      fromEmail: cfg.fromEmail,
      ccAdminOnAllEmails: Boolean(cfg.ccAdminOnAllEmails),
      adminCcEmail: cfg.adminCcEmail || '',
      eligibleOrdersCount: eligibleStrava.length + eligibleStore.length,
      activeStravaCount: activeStrava.length,
      missingLogoCount: missingLogoStrava.length,
      logs: logs.slice(0, 100),
    },
  });
}

export async function POST(request: Request) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const action = String(body.action || 'save_config');

    if (action === 'save_config') {
      const provider: EmailProvider =
        body.provider === 'resend'
          ? 'resend'
          : body.provider === 'gmail'
          ? 'gmail'
          : 'brevo';
      const saved = await saveEmailNotificationConfig({
        enabled: Boolean(body.enabled),
        provider,
        ...(body.apiKey ? { apiKey: String(body.apiKey).trim() } : {}),
        fromName: String(body.fromName || 'WhereIsIt Studio').trim(),
        fromEmail: String(body.fromEmail || 'whereisit26@gmail.com').trim(),
        ccAdminOnAllEmails: Boolean(body.ccAdminOnAllEmails),
        adminCcEmail: String(body.adminCcEmail || '').trim(),
      });
      return NextResponse.json({
        success: true,
        message: 'Pengaturan email notifikasi berhasil disimpan!',
        data: {
          enabled: saved.enabled,
          provider: saved.provider,
          hasApiKey: Boolean(saved.apiKey),
          fromName: saved.fromName,
          fromEmail: saved.fromEmail,
          ccAdminOnAllEmails: Boolean(saved.ccAdminOnAllEmails),
          adminCcEmail: saved.adminCcEmail || '',
        },
      });
    }

    if (action === 'send_test') {
      const testEmail = String(body.testEmail || '').trim();
      if (!testEmail || !testEmail.includes('@')) {
        return NextResponse.json({ success: false, error: 'Email tujuan tes tidak valid.' }, { status: 400 });
      }
      const cfg = await getEmailNotificationConfig();
      const res = await sendOrderConfirmationEmail(
        {
          toEmail: testEmail,
          customerName: 'Admin WhereIsIt (Tes)',
          orderNumber: 'WSI-TEST-001',
          itemTitle: 'Keychain Custom Strava — 60mm x 110mm',
          itemPrice: 119000,
          shippingFee: 11000,
          total: 130000,
          paymentStatus: 'LUNAS',
        },
        { ...cfg, enabled: true },
        'TEST'
      );
      if (!res.success) {
        return NextResponse.json({ success: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        message: `Email tes berhasil dikirim ke ${testEmail}! Cek Inbox / Spam.`,
      });
    }

    if (action === 'send_past_orders') {
      const cfg = await getEmailNotificationConfig();
      if (!cfg.apiKey) {
        return NextResponse.json(
          { success: false, error: 'Masukkan dan simpan API Key Brevo atau Resend terlebih dahulu.' },
          { status: 400 }
        );
      }

      const [stravaOrders, storeOrders] = await Promise.all([
        getStravaOrders(),
        getOrders(),
      ]);

      const validEmail = (e?: string) =>
        Boolean(e && e.includes('@') && !e.endsWith('@whereisit.studio') && !e.endsWith('@manual.order'));

      const jobs: Array<Parameters<typeof sendOrderConfirmationEmail>[0]> = [];

      for (const o of stravaOrders) {
        if (o.isExample || o.status === 'Batal' || !validEmail(o.customer?.email)) continue;
        const isPaid =
          o.paymentStatus === 'Lunas' ||
          Boolean(o.paymentVerified) ||
          (o.status !== 'Menunggu Pembayaran' && o.status !== 'Baru');
        jobs.push({
          toEmail: o.customer.email,
          customerName: o.customer.fullName || 'Pelanggan WhereIsIt',
          orderNumber: o.orderNumber || o.id,
          itemTitle: `Keychain Custom Strava — ${o.variationName}`,
          itemPrice: Number(o.price || 0),
          shippingFee: Number(o.shippingFee || 0),
          total: Number(o.total || o.price || 0),
          paymentStatus: isPaid ? 'LUNAS' : 'PENDING',
          paymentUrl: !isPaid ? o.paymentDetails?.paymentUrl : undefined,
        });
      }

      for (const o of storeOrders) {
        if (String(o.orderStatus) === 'CANCELLED' || !validEmail(o.customer?.email)) continue;
        const isPaid = o.paymentStatus === 'PAID' || o.paymentStatus === 'VERIFIED';
        const first = o.items?.[0];
        jobs.push({
          toEmail: o.customer.email,
          customerName: o.customer.fullName || 'Pelanggan WhereIsIt',
          orderNumber: o.orderNumber || o.id,
          itemTitle: first?.productName || 'Pesanan WhereIsIt Studio',
          itemPrice: Number(o.subtotal || o.total || 0),
          shippingFee: Number(o.shippingFee || 0),
          total: Number(o.total || 0),
          paymentStatus: isPaid ? 'LUNAS' : 'PENDING',
          paymentUrl: !isPaid ? o.paymentDetails?.paymentUrl : undefined,
        });
      }

      let sent = 0;
      let failed = 0;
      const errors: string[] = [];

      for (const job of jobs) {
        const r = await sendOrderConfirmationEmail(job, { ...cfg, enabled: true });
        if (r.success) {
          sent++;
        } else {
          failed++;
          if (errors.length < 3 && r.error) errors.push(`${job.toEmail}: ${r.error}`);
        }
      }

      return NextResponse.json({
        success: true,
        message: `Selesai! ${sent} email berhasil dikirim${failed > 0 ? `, ${failed} gagal` : ''}.`,
        data: { total: jobs.length, sent, failed, errors },
      });
    }

    if (action === 'send_feature_update') {
      const cfg = await getEmailNotificationConfig();
      if (!cfg.apiKey) {
        return NextResponse.json(
          { success: false, error: 'Simpan API Key email terlebih dahulu sebelum mengirim.' },
          { status: 400 }
        );
      }

      const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.whereisitofc.store';
      const targetAudience = String(body.targetAudience || 'MISSING_EVENT_LOGO');
      const subject = String(body.subject || '').trim() || 'Pembaruan Fitur Baru — WhereIsIt Studio';
      const headline = String(body.headline || '').trim() || 'Ada Fitur Baru di WhereIsIt Studio!';
      const introText = String(body.introText || '').trim() || undefined;
      const ctaLabel = String(body.ctaLabel || '').trim() || 'Upload Logo Event / Buka Dashboard';
      const ctaMode = String(body.ctaMode || 'REVISE_LOGO');
      const rawLines = Array.isArray(body.highlights)
        ? body.highlights
        : String(body.summaryText || '')
            .split(/\r?\n/)
            .map((l: string) => l.replace(/^[•\-*]\s*/, '').trim())
            .filter(Boolean);

      if (rawLines.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Ringkasan update fitur tidak boleh kosong.' },
          { status: 400 }
        );
      }

      if (targetAudience === 'TEST') {
        const testEmail = String(body.testEmail || '').trim();
        if (!testEmail || !testEmail.includes('@')) {
          return NextResponse.json({ success: false, error: 'Email tujuan tes tidak valid.' }, { status: 400 });
        }
        const r = await sendFeatureUpdateEmail(
          {
            toEmail: testEmail,
            customerName: 'Admin WhereIsIt (Preview)',
            orderNumber: 'WSI-PREVIEW-01',
            subject: `[PREVIEW] ${subject}`,
            headline,
            introText,
            highlights: rawLines,
            ctaLabel,
            ctaUrl: `${SITE_URL}/account`,
            secondaryUrl: `${SITE_URL}/account`,
            secondaryLabel: 'Buka Dashboard Pesanan Saya',
          },
          { ...cfg, enabled: true }
        );
        if (!r.success) {
          return NextResponse.json({ success: false, error: r.error || 'Gagal kirim tes.' }, { status: 400 });
        }
        return NextResponse.json({
          success: true,
          message: `Preview email update fitur berhasil dikirim ke ${testEmail}!`,
        });
      }

      const [stravaOrders, storeOrders] = await Promise.all([getStravaOrders(), getOrders()]);
      const validEmail = (e?: string) =>
        Boolean(e && e.includes('@') && !e.endsWith('@whereisit.studio') && !e.endsWith('@manual.order'));

      const jobs: Array<Parameters<typeof sendFeatureUpdateEmail>[0]> = [];

      if (targetAudience === 'MISSING_EVENT_LOGO' || targetAudience === 'ACTIVE_STRAVA') {
        for (const o of stravaOrders) {
          if (o.isExample || ['Selesai', 'Dikirim', 'Batal'].includes(o.status) || !validEmail(o.customer?.email)) {
            continue;
          }
          if (targetAudience === 'MISSING_EVENT_LOGO' && o.stravaData?.eventLogoUrl) {
            continue;
          }
          const orderNum = o.orderNumber || o.id;
          const token = createOrderRevisionToken(orderNum, o.customer.email);
          const reviseUrl = `${SITE_URL}/preorder/keychain-strava/revise?orderId=${encodeURIComponent(orderNum)}&token=${encodeURIComponent(token)}&title=${encodeURIComponent('Upload Logo Event')}`;
          jobs.push({
            toEmail: o.customer.email,
            customerName: o.customer.fullName || 'Pelanggan WhereIsIt',
            orderNumber: orderNum,
            subject,
            headline,
            introText,
            highlights: rawLines,
            ctaLabel,
            ctaUrl: ctaMode === 'REVISE_LOGO' ? reviseUrl : `${SITE_URL}/account`,
            secondaryUrl: ctaMode === 'REVISE_LOGO' ? `${SITE_URL}/account` : undefined,
            secondaryLabel: 'Atau login & pantau progres di Dashboard (/account)',
          });
        }
      } else {
        // ALL_BUYERS (deduplicated by email)
        const seen = new Set<string>();
        for (const o of stravaOrders) {
          if (o.isExample || o.status === 'Batal' || !validEmail(o.customer?.email)) continue;
          const em = o.customer.email.trim().toLowerCase();
          if (seen.has(em)) continue;
          seen.add(em);
          const orderNum = o.orderNumber || o.id;
          const token = createOrderRevisionToken(orderNum, o.customer.email);
          const reviseUrl = `${SITE_URL}/preorder/keychain-strava/revise?orderId=${encodeURIComponent(orderNum)}&token=${encodeURIComponent(token)}&title=${encodeURIComponent('Upload Logo Event')}`;
          jobs.push({
            toEmail: o.customer.email,
            customerName: o.customer.fullName || 'Pelanggan WhereIsIt',
            orderNumber: orderNum,
            subject,
            headline,
            introText,
            highlights: rawLines,
            ctaLabel,
            ctaUrl: ctaMode === 'REVISE_LOGO' ? reviseUrl : `${SITE_URL}/account`,
            secondaryUrl: ctaMode === 'REVISE_LOGO' ? `${SITE_URL}/account` : undefined,
          });
        }
        for (const o of storeOrders) {
          if (String(o.orderStatus) === 'CANCELLED' || !validEmail(o.customer?.email)) continue;
          const em = o.customer.email.trim().toLowerCase();
          if (seen.has(em)) continue;
          seen.add(em);
          jobs.push({
            toEmail: o.customer.email,
            customerName: o.customer.fullName || 'Pelanggan WhereIsIt',
            orderNumber: o.orderNumber || o.id,
            subject,
            headline,
            introText,
            highlights: rawLines,
            ctaLabel: 'Buka Dashboard Akun Saya',
            ctaUrl: `${SITE_URL}/account`,
          });
        }
      }

      if (jobs.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Tidak ada pesanan/pelanggan yang cocok dengan target penerima ini.' },
          { status: 400 }
        );
      }

      let sent = 0;
      let failed = 0;
      const errors: string[] = [];
      for (const job of jobs) {
        const r = await sendFeatureUpdateEmail(job, { ...cfg, enabled: true });
        if (r.success) sent++;
        else {
          failed++;
          if (errors.length < 3 && r.error) errors.push(`${job.toEmail}: ${r.error}`);
        }
      }

      return NextResponse.json({
        success: true,
        message: `Broadcast selesai! ${sent} email update fitur terkirim${failed > 0 ? `, ${failed} gagal` : ''}.`,
        data: { total: jobs.length, sent, failed, errors },
      });
    }

    return NextResponse.json({ success: false, error: 'Action tidak valid.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memproses email notifikasi.' },
      { status: 500 }
    );
  }
}
