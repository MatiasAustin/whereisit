import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export type EmailProvider = 'brevo' | 'resend';

export interface EmailNotificationConfig {
  enabled: boolean;
  provider: EmailProvider;
  apiKey: string;
  fromName: string;
  fromEmail: string;
  updatedAt: string;
}

export interface OrderEmailPayload {
  toEmail: string;
  customerName: string;
  orderNumber: string;
  itemTitle: string;
  itemPrice: number;
  shippingFee: number;
  total: number;
  paymentStatus: 'LUNAS' | 'PENDING';
  paymentUrl?: string;
}

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.whereisitofc.store';

function formatIdr(n: number): string {
  return `Rp ${Math.round(Number(n || 0)).toLocaleString('id-ID')}`;
}

export async function getEmailNotificationConfig(): Promise<EmailNotificationConfig> {
  const envBrevo = process.env.BREVO_API_KEY || '';
  const envResend = process.env.RESEND_API_KEY || '';

  const fallback: EmailNotificationConfig = {
    enabled: Boolean(envBrevo || envResend),
    provider: envBrevo ? 'brevo' : 'resend',
    apiKey: envBrevo || envResend,
    fromName: 'WhereIsIt Studio',
    fromEmail: 'whereisit26@gmail.com',
    updatedAt: new Date().toISOString(),
  };

  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('store_settings')
        .select('data')
        .eq('id', 'email_settings')
        .maybeSingle();
      if (!error && data?.data) {
        const stored = data.data as Partial<EmailNotificationConfig>;
        return {
          ...fallback,
          ...stored,
          apiKey: stored.apiKey || fallback.apiKey,
        };
      }
    } catch {}
  }

  return fallback;
}

export async function saveEmailNotificationConfig(
  updates: Partial<EmailNotificationConfig>
): Promise<EmailNotificationConfig> {
  const current = await getEmailNotificationConfig();
  const next: EmailNotificationConfig = {
    ...current,
    ...updates,
    apiKey:
      updates.apiKey !== undefined && updates.apiKey.trim() !== ''
        ? updates.apiKey.trim()
        : current.apiKey,
    updatedAt: new Date().toISOString(),
  };

  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.from('store_settings').upsert(
      {
        id: 'email_settings',
        data: next,
        updated_at: next.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw new Error(error.message || 'Gagal menyimpan pengaturan email ke Supabase');
    }
  }
  return next;
}

export function buildOrderEmailHtml(p: OrderEmailPayload): { subject: string; html: string } {
  const loginUrl = `${SITE_URL}/login`;
  const trackUrl = `${SITE_URL}/track?orderId=${encodeURIComponent(p.orderNumber)}`;
  const isPaid = p.paymentStatus === 'LUNAS';

  const subject = isPaid
    ? `Pesanan #${p.orderNumber} Diterima & Lunas — WhereIsIt Studio`
    : `Konfirmasi Pesanan #${p.orderNumber} — WhereIsIt Studio`;

  const statusBadge = isPaid
    ? `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#DCFCE7;color:#166534;font-size:12px;font-weight:700;">Pembayaran Lunas</span>`
    : `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:12px;font-weight:700;">Menunggu Pembayaran</span>`;

  const payButton =
    !isPaid && p.paymentUrl
      ? `<div style="margin:16px 0 8px;">
          <a href="${p.paymentUrl}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#D97706;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;">Selesaikan Pembayaran</a>
        </div>`
      : '';

  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8F6F1;padding:32px 16px;color:#14191F;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #ECE6DC;overflow:hidden;">
      <div style="padding:28px 28px 20px;border-bottom:1px solid #F0EBE3;">
        <div style="font-size:20px;font-weight:900;letter-spacing:-0.5px;">where<span style="color:#5C7489;">is</span>it.</div>
        <h1 style="margin:12px 0 6px;font-size:20px;font-weight:800;color:#14191F;">Halo ${p.customerName}, terima kasih sudah memesan!</h1>
        <p style="margin:0;font-size:13px;color:#556473;line-height:1.6;">
          Pesanan kamu dengan nomor <strong style="color:#14191F;">#${p.orderNumber}</strong> sudah tercatat di sistem WhereIsIt Studio.
        </p>
        <div style="margin-top:12px;">${statusBadge}</div>
      </div>

      <div style="padding:24px 28px;background:#FAF8F5;border-bottom:1px solid #F0EBE3;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <tr>
            <td style="padding:6px 0;color:#6C7E8E;">Produk / Varian</td>
            <td style="padding:6px 0;text-align:right;font-weight:700;color:#14191F;">${p.itemTitle}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#6C7E8E;">Harga Item</td>
            <td style="padding:6px 0;text-align:right;font-family:monospace;color:#14191F;">${formatIdr(p.itemPrice)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#6C7E8E;">Ongkos Kirim</td>
            <td style="padding:6px 0;text-align:right;font-family:monospace;color:#14191F;">${p.shippingFee > 0 ? formatIdr(p.shippingFee) : 'Gratis (Rp 0)'}</td>
          </tr>
          <tr>
            <td style="padding:10px 0 0;border-top:1px solid #E5DFD4;font-weight:700;color:#14191F;">Total Bayar</td>
            <td style="padding:10px 0 0;border-top:1px solid #E5DFD4;text-align:right;font-family:monospace;font-size:16px;font-weight:900;color:#14191F;">${formatIdr(p.total)}</td>
          </tr>
        </table>
      </div>

      <div style="padding:24px 28px;text-align:center;">
        <p style="margin:0 0 16px;font-size:13px;color:#44505C;line-height:1.6;">
          Email <strong>${p.toEmail}</strong> sudah otomatis terdaftar. Klik tombol di bawah lalu pilih <strong>Lanjutkan dengan Google</strong> (atau daftar password) untuk memantau progres cetak 3D dan nomor resi kamu kapan saja:
        </p>
        ${payButton}
        <div style="margin:12px 0;">
          <a href="${loginUrl}" style="display:inline-block;padding:13px 28px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;">Login &amp; Cek Pesanan Saya</a>
        </div>
        <div style="margin-top:14px;">
          <a href="${trackUrl}" style="font-size:12px;color:#5C7489;font-weight:600;text-decoration:underline;">Atau lacak langsung tanpa login (#${p.orderNumber})</a>
        </div>
      </div>

      <div style="padding:16px 28px;background:#FAF8F5;border-top:1px solid #F0EBE3;text-align:center;font-size:11px;color:#7A8B99;">
        WhereIsIt Studio • Custom 3D Print • <a href="${SITE_URL}" style="color:#5C7489;text-decoration:none;">whereisitofc.store</a>
      </div>
    </div>
  </div>`;

  return { subject, html };
}

export async function sendOrderConfirmationEmail(
  payload: OrderEmailPayload,
  overrideConfig?: EmailNotificationConfig
): Promise<{ success: boolean; error?: string }> {
  const toEmail = String(payload.toEmail || '').trim().toLowerCase();
  if (!toEmail || !toEmail.includes('@') || toEmail.endsWith('@whereisit.studio') || toEmail.endsWith('@manual.order')) {
    return { success: false, error: 'Email penerima tidak valid' };
  }

  const cfg = overrideConfig || (await getEmailNotificationConfig());
  if (!cfg.enabled || !cfg.apiKey) {
    return { success: false, error: 'Email notifikasi belum diaktifkan / API Key belum diisi' };
  }

  const { subject, html } = buildOrderEmailHtml(payload);

  try {
    if (cfg.provider === 'brevo') {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': cfg.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
          to: [{ email: toEmail, name: payload.customerName || toEmail }],
          subject,
          htmlContent: html,
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `Brevo ${res.status}: ${errText.slice(0, 180)}` };
      }
      return { success: true };
    }

    // Resend API
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${cfg.fromName || 'WhereIsIt Studio'} <${cfg.fromEmail}>`,
        to: [toEmail],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      return { success: false, error: `Resend ${res.status}: ${errText.slice(0, 180)}` };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Gagal mengirim email' };
  }
}

export interface OrderStatusEmailPayload {
  toEmail: string;
  customerName: string;
  orderNumber: string;
  itemTitle: string;
  statusLabel: string;
  headline: string;
  description: string;
  courier?: string;
  trackingNumber?: string;
}

export async function sendOrderStatusUpdateEmail(
  payload: OrderStatusEmailPayload
): Promise<{ success: boolean; error?: string }> {
  const toEmail = String(payload.toEmail || '').trim().toLowerCase();
  if (
    !toEmail ||
    !toEmail.includes('@') ||
    toEmail.endsWith('@whereisit.studio') ||
    toEmail.endsWith('@manual.order')
  ) {
    return { success: false, error: 'Email penerima tidak valid' };
  }

  const cfg = await getEmailNotificationConfig();
  if (!cfg.enabled || !cfg.apiKey) {
    return { success: false, error: 'Email notifikasi belum diaktifkan' };
  }

  const loginUrl = `${SITE_URL}/login`;
  const trackUrl = `${SITE_URL}/track?orderId=${encodeURIComponent(payload.orderNumber)}`;
  const subject = `[Update Pesanan #${payload.orderNumber}] ${payload.headline} — WhereIsIt`;

  const resiBox =
    payload.trackingNumber || payload.courier
      ? `<div style="margin-top:14px;padding:12px 16px;border-radius:14px;background:#EDF3F7;border:1px solid #C5D5E2;font-size:13px;color:#14191F;">
          <strong>Info Pengiriman:</strong> ${payload.courier || 'Ekspedisi'}${payload.trackingNumber ? ` • No. Resi: <span style="font-family:monospace;font-weight:700;">${payload.trackingNumber}</span>` : ''}
        </div>`
      : '';

  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8F6F1;padding:32px 16px;color:#14191F;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #ECE6DC;overflow:hidden;">
      <div style="padding:28px 28px 20px;border-bottom:1px solid #F0EBE3;">
        <div style="font-size:20px;font-weight:900;letter-spacing:-0.5px;">where<span style="color:#5C7489;">is</span>it.</div>
        <div style="margin-top:14px;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#EDF3F7;color:#3E5161;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">${payload.statusLabel}</span>
        </div>
        <h1 style="margin:12px 0 6px;font-size:20px;font-weight:800;color:#14191F;">${payload.headline}</h1>
        <p style="margin:0;font-size:13px;color:#556473;line-height:1.6;">
          Halo <strong>${payload.customerName}</strong>, ${payload.description}
        </p>
        ${resiBox}
      </div>

      <div style="padding:20px 28px;background:#FAF8F5;border-bottom:1px solid #F0EBE3;font-size:13px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
          <span style="color:#6C7E8E;">Nomor Pesanan:</span>
          <strong style="font-family:monospace;color:#14191F;">#${payload.orderNumber}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;">
          <span style="color:#6C7E8E;">Produk:</span>
          <strong style="color:#14191F;">${payload.itemTitle}</strong>
        </div>
      </div>

      <div style="padding:24px 28px;text-align:center;">
        <a href="${loginUrl}" style="display:inline-block;padding:13px 28px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;">Pantau di Dashboard Saya</a>
        <div style="margin-top:12px;">
          <a href="${trackUrl}" style="font-size:12px;color:#5C7489;font-weight:600;text-decoration:underline;">Lacak langsung tanpa login</a>
        </div>
      </div>

      <div style="padding:16px 28px;background:#FAF8F5;border-top:1px solid #F0EBE3;text-align:center;font-size:11px;color:#7A8B99;">
        WhereIsIt Studio • Custom 3D Print • <a href="${SITE_URL}" style="color:#5C7489;text-decoration:none;">whereisitofc.store</a>
      </div>
    </div>
  </div>`;

  try {
    if (cfg.provider === 'brevo') {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': cfg.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
          to: [{ email: toEmail, name: payload.customerName || toEmail }],
          subject,
          htmlContent: html,
        }),
      });
      if (!res.ok) return { success: false, error: `Brevo ${res.status}` };
      return { success: true };
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${cfg.fromName || 'WhereIsIt Studio'} <${cfg.fromEmail}>`,
        to: [toEmail],
        subject,
        html,
      }),
    });
    if (!res.ok) return { success: false, error: `Resend ${res.status}` };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Gagal mengirim email update status' };
  }
}
