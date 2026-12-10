import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';
import { getAdminTeamConfig } from '@/lib/adminTeam';
import crypto from 'crypto';
import nodemailer from 'nodemailer';

export type EmailProvider = 'brevo' | 'resend' | 'gmail';

export interface EmailLogEntry {
  id: string;
  type:
    | 'ORDER_CONFIRMATION'
    | 'STATUS_UPDATE'
    | 'ADMIN_ALERT'
    | 'EDIT_REQUEST'
    | 'DESIGN_APPROVAL'
    | 'FEATURE_UPDATE'
    | 'TEST';
  to: string;
  subject: string;
  orderNumber?: string;
  provider: EmailProvider;
  status: 'SENT' | 'FAILED';
  messageId?: string;
  error?: string;
  createdAt: string;
}

export async function getEmailLogs(): Promise<EmailLogEntry[]> {
  const supabase = await getResolvedSupabaseServerClient();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('store_settings')
      .select('data')
      .eq('id', 'email_logs')
      .maybeSingle();
    if (!error && data?.data && Array.isArray(data.data.logs)) {
      return data.data.logs as EmailLogEntry[];
    }
  } catch {}
  return [];
}

async function recordEmailLog(entry: Omit<EmailLogEntry, 'id' | 'createdAt'>): Promise<void> {
  const supabase = await getResolvedSupabaseServerClient();
  if (!supabase) return;
  try {
    const existing = await getEmailLogs();
    const now = new Date().toISOString();
    const full: EmailLogEntry = {
      id: `eml-${crypto.randomBytes(5).toString('hex')}`,
      ...entry,
      createdAt: now,
    };
    const next = [full, ...existing].slice(0, 200);
    await supabase.from('store_settings').upsert(
      {
        id: 'email_logs',
        data: { logs: next, updatedAt: now },
        updated_at: now,
      },
      { onConflict: 'id' }
    );
  } catch {}
}

export interface EmailNotificationConfig {
  enabled: boolean;
  provider: EmailProvider;
  apiKey: string;
  fromName: string;
  fromEmail: string;
  ccAdminOnAllEmails?: boolean;
  adminCcEmail?: string;
  updatedAt: string;
}

async function sendViaGmailSmtp(
  cfg: EmailNotificationConfig,
  params: {
    to: string | string[];
    subject: string;
    html: string;
    logType: EmailLogEntry['type'];
    orderNumber?: string;
    adminCopyEmails?: string[];
  }
): Promise<{ success: boolean; error?: string; messageId?: string }> {
  const pass = String(cfg.apiKey || '').replace(/\s+/g, '');
  const user = String(cfg.fromEmail || '').trim();
  const toStr = Array.isArray(params.to) ? params.to.join(', ') : params.to;

  if (!user || !pass) {
    const errMsg = 'Email Gmail pengirim atau App Password belum diisi.';
    await recordEmailLog({
      type: params.logType,
      to: toStr,
      subject: params.subject,
      orderNumber: params.orderNumber,
      provider: 'gmail',
      status: 'FAILED',
      error: errMsg,
    });
    return { success: false, error: errMsg };
  }

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass },
    });

    const from = `${cfg.fromName || 'WhereIsIt Studio'} <${user}>`;
    const info = await transporter.sendMail({
      from,
      to: toStr,
      subject: params.subject,
      html: params.html,
      text: htmlToPlainText(params.html),
    });

    const adminCopy = params.adminCopyEmails?.filter(Boolean) || [];
    if (adminCopy.length > 0 && !Array.isArray(params.to)) {
      const copySubject = `[Salinan Admin] ${params.subject} (${params.to})`;
      try {
        const copyInfo = await transporter.sendMail({
          from,
          to: adminCopy.join(', '),
          subject: copySubject,
          html: params.html,
          text: htmlToPlainText(params.html),
        });
        await recordEmailLog({
          type: 'ADMIN_ALERT',
          to: adminCopy.join(', '),
          subject: copySubject,
          orderNumber: params.orderNumber,
          provider: 'gmail',
          status: 'SENT',
          messageId: copyInfo?.messageId,
        });
      } catch (copyErr: any) {
        await recordEmailLog({
          type: 'ADMIN_ALERT',
          to: adminCopy.join(', '),
          subject: copySubject,
          orderNumber: params.orderNumber,
          provider: 'gmail',
          status: 'FAILED',
          error: copyErr?.message || 'Gmail AdminCopy error',
        });
      }
    }

    const loggedTo =
      adminCopy.length > 0 && !Array.isArray(params.to)
        ? `${toStr} (Copy: ${adminCopy.length} admin)`
        : toStr;
    await recordEmailLog({
      type: params.logType,
      to: loggedTo,
      subject: params.subject,
      orderNumber: params.orderNumber,
      provider: 'gmail',
      status: 'SENT',
      messageId: info?.messageId,
    });
    return { success: true, messageId: info?.messageId };
  } catch (err: any) {
    const errMsg = err?.message || 'Gmail SMTP error';
    await recordEmailLog({
      type: params.logType,
      to: toStr,
      subject: params.subject,
      orderNumber: params.orderNumber,
      provider: 'gmail',
      status: 'FAILED',
      error: errMsg,
    });
    return { success: false, error: errMsg };
  }
}

async function sendBrevoAdminCopy(
  cfg: EmailNotificationConfig,
  adminEmails: string[],
  subject: string,
  html: string,
  customerEmail: string,
  orderNumber?: string
): Promise<void> {
  if (!adminEmails.length || cfg.provider !== 'brevo' || !cfg.apiKey) return;
  const copySubject = `[Salinan Admin] ${subject} (${customerEmail})`;
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': cfg.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
        to: adminEmails.map((email) => ({ email })),
        subject: copySubject,
        htmlContent: html,
        textContent: htmlToPlainText(html),
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      await recordEmailLog({
        type: 'ADMIN_ALERT',
        to: adminEmails.join(', '),
        subject: copySubject,
        orderNumber,
        provider: 'brevo',
        status: 'FAILED',
        error: `AdminCopy Brevo ${res.status}: ${errText.slice(0, 140)}`,
      });
      return;
    }
    const okJson = await res.json().catch(() => ({}));
    await recordEmailLog({
      type: 'ADMIN_ALERT',
      to: adminEmails.join(', '),
      subject: copySubject,
      orderNumber,
      provider: 'brevo',
      status: 'SENT',
      messageId: okJson?.messageId,
    });
  } catch (err: any) {
    await recordEmailLog({
      type: 'ADMIN_ALERT',
      to: adminEmails.join(', '),
      subject: copySubject,
      orderNumber,
      provider: 'brevo',
      status: 'FAILED',
      error: err?.message || 'AdminCopy network error',
    }).catch(() => {});
  }
}

export async function getAdminCopyRecipients(
  cfg: EmailNotificationConfig,
  excludeEmail?: string,
  forceInclude: boolean = false
): Promise<string[]> {
  if (!forceInclude && !cfg.ccAdminOnAllEmails) return [];
  const excluded = String(excludeEmail || '').trim().toLowerCase();

  // If admin specified custom CC email(s) (comma-separated supported), use those
  if (cfg.adminCcEmail && cfg.adminCcEmail.trim()) {
    return Array.from(
      new Set(
        cfg.adminCcEmail
          .split(/[,;\s]+/)
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e.includes('@') && e !== excluded)
      )
    );
  }

  // Otherwise use active Admin Team emails (fallback to fromEmail)
  try {
    const teamConfig = await getAdminTeamConfig();
    const teamEmails = (teamConfig.members || [])
      .filter((m) => m.active && m.email && m.email.includes('@'))
      .map((m) => m.email.trim().toLowerCase())
      .filter((e) => e !== excluded);
    if (teamEmails.length > 0) return Array.from(new Set(teamEmails));
  } catch {}

  const fallback = String(cfg.fromEmail || '').trim().toLowerCase();
  return fallback && fallback.includes('@') && fallback !== excluded ? [fallback] : [];
}

function mergeUniqueEmails(listA: string[], extra?: string[], excludeEmail?: string): string[] {
  const excluded = String(excludeEmail || '').trim().toLowerCase();
  const combined = [...listA, ...(extra || [])]
    .flatMap((s) => String(s || '').split(/[,;\s]+/))
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@') && e !== excluded);
  return Array.from(new Set(combined));
}

function htmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h1|h2|h3)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&rarr;/g, '->')
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
  ccEmails?: string[];
  forceAdminCopy?: boolean;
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
  overrideConfig?: EmailNotificationConfig,
  logType: EmailLogEntry['type'] = 'ORDER_CONFIRMATION'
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
  const adminBcc = mergeUniqueEmails(
    await getAdminCopyRecipients(cfg, toEmail, Boolean(payload.forceAdminCopy)),
    payload.ccEmails,
    toEmail
  );

  try {
    if (cfg.provider === 'gmail') {
      return sendViaGmailSmtp(cfg, {
        to: toEmail,
        subject,
        html,
        logType,
        orderNumber: payload.orderNumber,
        adminCopyEmails: adminBcc,
      });
    }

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
          replyTo: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
          to: [{ email: toEmail, name: payload.customerName || toEmail }],
          subject,
          htmlContent: html,
          textContent: htmlToPlainText(html),
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        const errMsg = `Brevo ${res.status}: ${errText.slice(0, 180)}`;
        await recordEmailLog({ type: logType, to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'FAILED', error: errMsg });
        return { success: false, error: errMsg };
      }
      const okJson = await res.json().catch(() => ({}));
      await sendBrevoAdminCopy(cfg, adminBcc, subject, html, toEmail, payload.orderNumber);
      const loggedTo = adminBcc.length > 0 ? `${toEmail} (Copy: ${adminBcc.length} admin)` : toEmail;
      await recordEmailLog({ type: logType, to: loggedTo, subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'SENT', messageId: okJson?.messageId });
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
        ...(adminBcc.length > 0 ? { bcc: adminBcc } : {}),
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      const errMsg = `Resend ${res.status}: ${errText.slice(0, 180)}`;
      await recordEmailLog({ type: logType, to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'FAILED', error: errMsg });
      return { success: false, error: errMsg };
    }
    const okJson = await res.json().catch(() => ({}));
    await recordEmailLog({ type: logType, to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'SENT', messageId: okJson?.id });
    return { success: true };
  } catch (err: any) {
    const errMsg = err?.message || 'Gagal mengirim email';
    await recordEmailLog({ type: logType, to: toEmail, subject, orderNumber: payload.orderNumber, provider: cfg.provider, status: 'FAILED', error: errMsg });
    return { success: false, error: errMsg };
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
  ccEmails?: string[];
  forceAdminCopy?: boolean;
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

  const isShipped = payload.statusLabel === 'Dikirim' || payload.statusLabel === 'SHIPPED';
  const loginUrl = isShipped
    ? `${SITE_URL}/account?confirm=${encodeURIComponent(payload.orderNumber)}`
    : `${SITE_URL}/account`;
  const ctaLabel = isShipped ? 'Pantau & Konfirmasi Pesanan Diterima' : 'Pantau di Dashboard Saya';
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
        <a href="${loginUrl}" style="display:inline-block;padding:13px 28px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;">${ctaLabel}</a>
        <div style="margin-top:12px;">
          <a href="${trackUrl}" style="font-size:12px;color:#5C7489;font-weight:600;text-decoration:underline;">Lacak langsung tanpa login</a>
        </div>
      </div>

      <div style="padding:16px 28px;background:#FAF8F5;border-top:1px solid #F0EBE3;text-align:center;font-size:11px;color:#7A8B99;">
        WhereIsIt Studio • Custom 3D Print • <a href="${SITE_URL}" style="color:#5C7489;text-decoration:none;">whereisitofc.store</a>
      </div>
    </div>
  </div>`;

  const adminBcc = mergeUniqueEmails(
    await getAdminCopyRecipients(cfg, toEmail, Boolean(payload.forceAdminCopy)),
    payload.ccEmails,
    toEmail
  );

  try {
    if (cfg.provider === 'gmail') {
      return sendViaGmailSmtp(cfg, {
        to: toEmail,
        subject,
        html,
        logType: 'STATUS_UPDATE',
        orderNumber: payload.orderNumber,
        adminCopyEmails: adminBcc,
      });
    }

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
          replyTo: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
          to: [{ email: toEmail, name: payload.customerName || toEmail }],
          subject,
          htmlContent: html,
          textContent: htmlToPlainText(html),
        }),
      });
      if (!res.ok) {
        const errMsg = `Brevo ${res.status}`;
        await recordEmailLog({ type: 'STATUS_UPDATE', to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'FAILED', error: errMsg });
        return { success: false, error: errMsg };
      }
      const okJson = await res.json().catch(() => ({}));
      await sendBrevoAdminCopy(cfg, adminBcc, subject, html, toEmail, payload.orderNumber);
      const loggedTo = adminBcc.length > 0 ? `${toEmail} (Copy: ${adminBcc.length} admin)` : toEmail;
      await recordEmailLog({ type: 'STATUS_UPDATE', to: loggedTo, subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'SENT', messageId: okJson?.messageId });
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
        ...(adminBcc.length > 0 ? { bcc: adminBcc } : {}),
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errMsg = `Resend ${res.status}`;
      await recordEmailLog({ type: 'STATUS_UPDATE', to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'FAILED', error: errMsg });
      return { success: false, error: errMsg };
    }
    const okJson = await res.json().catch(() => ({}));
    await recordEmailLog({ type: 'STATUS_UPDATE', to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'SENT', messageId: okJson?.id });
    return { success: true };
  } catch (err: any) {
    const errMsg = err?.message || 'Gagal mengirim email update status';
    await recordEmailLog({ type: 'STATUS_UPDATE', to: toEmail, subject, orderNumber: payload.orderNumber, provider: cfg.provider, status: 'FAILED', error: errMsg });
    return { success: false, error: errMsg };
  }
}

export interface AdminOrderAlertPayload {
  orderNumber: string;
  orderType: 'PREORDER' | 'STORE';
  eventType: 'NEW_ORDER' | 'PAYMENT_CONFIRMED' | 'DATA_REVISED';
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  city?: string;
  itemTitle: string;
  itemPrice: number;
  shippingFee: number;
  total: number;
  stravaUrl?: string;
  notes?: string;
}

export async function sendNewOrderAdminAlertEmail(
  payload: AdminOrderAlertPayload
): Promise<{ success: boolean; sentTo: string[]; error?: string }> {
  try {
    const cfg = await getEmailNotificationConfig();
    if (!cfg.enabled || !cfg.apiKey) {
      return { success: false, sentTo: [], error: 'Email notifikasi belum diaktifkan' };
    }

    const teamConfig = await getAdminTeamConfig();
    const recipients = Array.from(
      new Set(
        (teamConfig.members || [])
          .filter((m) => m.active && m.email && m.email.includes('@'))
          .map((m) => m.email.trim().toLowerCase())
      )
    );

    if (recipients.length === 0) {
      return { success: false, sentTo: [], error: 'Belum ada email admin aktif terdaftar' };
    }

    const isPaid = payload.eventType === 'PAYMENT_CONFIRMED';
    const isRevised = payload.eventType === 'DATA_REVISED';
    const subject = isRevised
      ? `📝 [REVISI DATA DITERIMA] Pesanan #${payload.orderNumber} — ${payload.customerName}`
      : isPaid
      ? `💰 [LUNAS] Pesanan #${payload.orderNumber} — ${payload.customerName} (${formatIdr(payload.total)})`
      : `🛒 [Order Baru] #${payload.orderNumber} — ${payload.customerName} (${formatIdr(payload.total)})`;

    const badgeBg = isRevised ? '#EDF3F7' : isPaid ? '#DCFCE7' : '#FEF3C7';
    const badgeColor = isRevised ? '#3E5161' : isPaid ? '#166534' : '#92400E';
    const badgeText = isRevised
      ? 'REVISI DATA / LOGO DITERIMA — SIAP LANJUT DESAIN'
      : isPaid
      ? 'PEMBAYARAN LUNAS — SIAP PROSES'
      : 'CHECKOUT BARU — MENUNGGU BAYAR';

    const waDigits = String(payload.customerPhone || '').replace(/\D/g, '');
    const waFormatted = waDigits
      ? waDigits.startsWith('0')
        ? '62' + waDigits.slice(1)
        : waDigits.startsWith('62')
        ? waDigits
        : '62' + waDigits
      : '';
    const waLink = waFormatted ? `https://wa.me/${waFormatted}` : '';

    const adminOrdersUrl = isRevised ? `${SITE_URL}/admin/production` : `${SITE_URL}/admin/orders`;
    const adminCtaLabel = isRevised ? 'Buka Production Board & Cek Data' : 'Buka Admin Orders &amp; Kelola';

    const priceRowsHtml = isRevised
      ? ''
      : `<tr>
              <td style="padding:5px 0;color:#6C7E8E;">Harga Item</td>
              <td style="padding:5px 0;text-align:right;font-family:monospace;">${formatIdr(payload.itemPrice)}</td>
            </tr>
            <tr>
              <td style="padding:5px 0;color:#6C7E8E;">Ongkos Kirim</td>
              <td style="padding:5px 0;text-align:right;font-family:monospace;">${payload.shippingFee > 0 ? formatIdr(payload.shippingFee) : 'Gratis (Rp 0)'}</td>
            </tr>
            <tr>
              <td style="padding:10px 0 0;border-top:1px solid #E5DFD4;font-weight:800;">Total Bayar (Mayar)</td>
              <td style="padding:10px 0 0;border-top:1px solid #E5DFD4;text-align:right;font-family:monospace;font-size:16px;font-weight:900;color:#14191F;">${formatIdr(payload.total)}</td>
            </tr>`;

    const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8F6F1;padding:28px 16px;color:#14191F;">
      <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #ECE6DC;overflow:hidden;">
        <div style="padding:24px 28px 18px;border-bottom:1px solid #F0EBE3;">
          <div style="font-size:18px;font-weight:900;letter-spacing:-0.5px;">where<span style="color:#5C7489;">is</span>it. <span style="font-size:11px;font-weight:700;color:#7A8B99;text-transform:uppercase;letter-spacing:1px;">Admin Alert</span></div>
          <div style="margin-top:12px;">
            <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:800;">${badgeText}</span>
          </div>
          <h1 style="margin:10px 0 4px;font-size:19px;font-weight:800;color:#14191F;">Pesanan #${payload.orderNumber}</h1>
          <p style="margin:0;font-size:13px;color:#556473;">
            ${payload.orderType === 'PREORDER' ? 'Pre-Order 3D Keychain Strava' : 'Pesanan Toko Reguler'} dari <strong>${payload.customerName}</strong>
          </p>
        </div>

        <div style="padding:20px 28px;background:#FAF8F5;border-bottom:1px solid #F0EBE3;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <tr>
              <td style="padding:5px 0;color:#6C7E8E;">Pembeli</td>
              <td style="padding:5px 0;text-align:right;font-weight:700;">${payload.customerName}</td>
            </tr>
            ${payload.customerPhone ? `<tr><td style="padding:5px 0;color:#6C7E8E;">WhatsApp</td><td style="padding:5px 0;text-align:right;font-family:monospace;">${waLink ? `<a href="${waLink}" style="color:#059669;font-weight:700;text-decoration:none;">${payload.customerPhone} (Chat WA)</a>` : payload.customerPhone}</td></tr>` : ''}
            ${payload.customerEmail ? `<tr><td style="padding:5px 0;color:#6C7E8E;">Email</td><td style="padding:5px 0;text-align:right;">${payload.customerEmail}</td></tr>` : ''}
            ${payload.city ? `<tr><td style="padding:5px 0;color:#6C7E8E;">Kota Tujuan</td><td style="padding:5px 0;text-align:right;">${payload.city}</td></tr>` : ''}
            <tr>
              <td style="padding:5px 0;color:#6C7E8E;">Produk / Varian</td>
              <td style="padding:5px 0;text-align:right;font-weight:700;">${payload.itemTitle}</td>
            </tr>
            ${priceRowsHtml}
          </table>
          ${payload.stravaUrl ? `<div style="margin-top:12px;padding:10px 12px;border-radius:12px;background:#FFFFFF;border:1px solid #DDD5C7;font-size:12px;"><strong>Link Strava:</strong> <a href="${payload.stravaUrl}" style="color:#5C7489;word-break:break-all;">${payload.stravaUrl}</a></div>` : ''}
          ${isRevised && payload.notes ? `<div style="margin-top:10px;padding:10px 12px;border-radius:12px;background:#FFFFFF;border:1px solid #DDD5C7;font-size:12px;color:#3E5161;"><strong>Detail Revisi:</strong><br/>${payload.notes}</div>` : ''}
        </div>

        <div style="padding:22px 28px;text-align:center;">
          <a href="${adminOrdersUrl}" style="display:inline-block;padding:12px 28px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;">${adminCtaLabel}</a>
        </div>
      </div>
    </div>`;

    if (cfg.provider === 'gmail') {
      const gRes = await sendViaGmailSmtp(cfg, {
        to: recipients,
        subject,
        html,
        logType: 'ADMIN_ALERT',
        orderNumber: payload.orderNumber,
      });
      return { success: gRes.success, sentTo: gRes.success ? recipients : [], error: gRes.error };
    }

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
          to: recipients.map((email) => ({ email })),
          subject,
          htmlContent: html,
        }),
      });
      if (!res.ok) {
        const errMsg = `Brevo ${res.status}`;
        await recordEmailLog({ type: 'ADMIN_ALERT', to: recipients.join(', '), subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'FAILED', error: errMsg });
        return { success: false, sentTo: [], error: errMsg };
      }
      const okJson = await res.json().catch(() => ({}));
      await recordEmailLog({ type: 'ADMIN_ALERT', to: recipients.join(', '), subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'SENT', messageId: okJson?.messageId });
      return { success: true, sentTo: recipients };
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${cfg.fromName || 'WhereIsIt Studio'} <${cfg.fromEmail}>`,
        to: recipients,
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errMsg = `Resend ${res.status}`;
      await recordEmailLog({ type: 'ADMIN_ALERT', to: recipients.join(', '), subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'FAILED', error: errMsg });
      return { success: false, sentTo: [], error: errMsg };
    }
    const okJson = await res.json().catch(() => ({}));
    await recordEmailLog({ type: 'ADMIN_ALERT', to: recipients.join(', '), subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'SENT', messageId: okJson?.id });
    return { success: true, sentTo: recipients };
  } catch (err: any) {
    const errMsg = err?.message || 'Gagal kirim notifikasi admin';
    await recordEmailLog({ type: 'ADMIN_ALERT', to: 'admin-team', subject: `Admin Alert #${payload.orderNumber}`, orderNumber: payload.orderNumber, provider: 'brevo', status: 'FAILED', error: errMsg });
    return { success: false, sentTo: [], error: errMsg };
  }
}

export interface OrderEditRequestEmailPayload {
  toEmail: string;
  customerName: string;
  orderNumber: string;
  itemTitle: string;
  caseTitle: string;
  caseInstruction: string;
  customNote?: string;
  reviseUrl?: string;
  whatsappAdminUrl?: string;
  ccEmails?: string[];
  forceAdminCopy?: boolean;
}

const REVISION_SECRET =
  process.env.USER_SESSION_SECRET ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'whereisit-revise-secret-2026';

export function createOrderRevisionToken(orderId: string, email: string): string {
  return crypto
    .createHmac('sha256', REVISION_SECRET)
    .update(`${orderId.trim().toUpperCase()}::${email.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyOrderRevisionToken(orderId: string, email: string, token: string): boolean {
  if (!orderId || !email || !token) return false;
  const expected = createOrderRevisionToken(orderId, email);
  try {
    const a = Buffer.from(token.trim());
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function sendOrderEditRequestEmail(
  payload: OrderEditRequestEmailPayload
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
    return { success: false, error: 'Email notifikasi belum diaktifkan / API Key belum diisi di Pengaturan → Email Notifikasi' };
  }

  const loginUrl = `${SITE_URL}/login`;
  const reviseToken = createOrderRevisionToken(payload.orderNumber, toEmail);
  const reviseUrl =
    payload.reviseUrl ||
    `${SITE_URL}/preorder/keychain-strava/revise?orderId=${encodeURIComponent(payload.orderNumber)}&token=${encodeURIComponent(reviseToken)}&title=${encodeURIComponent(payload.caseTitle)}`;
  const waUrl =
    payload.whatsappAdminUrl ||
    `https://wa.me/6285117118678?text=${encodeURIComponent(
      `Halo Admin WhereIsIt, saya ingin mengirimkan perbaikan data untuk pesanan #${payload.orderNumber} (${payload.caseTitle}).`
    )}`;
  const subject = `[Perlu Perbaikan Data #${payload.orderNumber}] ${payload.caseTitle} — WhereIsIt`;

  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8F6F1;padding:32px 16px;color:#14191F;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #ECE6DC;overflow:hidden;">
      <div style="padding:28px 28px 20px;border-bottom:1px solid #F0EBE3;">
        <div style="font-size:20px;font-weight:900;letter-spacing:-0.5px;">where<span style="color:#5C7489;">is</span>it.</div>
        <div style="margin-top:14px;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.5px;">Perlu Perbaikan Data PO</span>
        </div>
        <h1 style="margin:12px 0 6px;font-size:20px;font-weight:800;color:#14191F;">${payload.caseTitle}</h1>
        <p style="margin:0;font-size:13px;color:#556473;line-height:1.6;">
          Halo <strong>${payload.customerName}</strong>, tim desain kami sedang memproses pesanan <strong>#${payload.orderNumber}</strong> (${payload.itemTitle}), namun ada data yang perlu diperbaiki dulu agar desain 3D bisa segera dibuat:
        </p>
      </div>

      <div style="padding:20px 28px;background:#FFFBEB;border-bottom:1px solid #FDE68A;">
        <div style="font-size:12px;font-weight:800;color:#92400E;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;">Yang Perlu Dilakukan</div>
        <p style="margin:0;font-size:13px;color:#78350F;line-height:1.65;">${payload.caseInstruction}</p>
        ${
          payload.customNote
            ? `<div style="margin-top:12px;padding:10px 14px;border-radius:12px;background:#FFFFFF;border:1px solid #FDE68A;font-size:13px;color:#14191F;"><strong>Catatan Tambahan Admin:</strong><br/>${payload.customNote.replace(/\n/g, '<br/>')}</div>`
            : ''
        }
      </div>

      <div style="padding:24px 28px;text-align:center;">
        <div style="margin-bottom:12px;">
          <a href="${reviseUrl}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:14px;">Revisi Detail Pesanan Sekarang &rarr;</a>
        </div>
        <p style="margin:0 0 14px;font-size:12px;color:#6C7E8E;">
          Klik tombol di atas untuk langsung memperbarui link Strava, nama cetak, warna rute, atau alamat tanpa perlu login ulang.
        </p>
        <div>
          <a href="${waUrl}" style="display:inline-block;padding:10px 22px;border-radius:999px;background:#059669;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:12px;margin-right:8px;">Chat WhatsApp Admin</a>
          <a href="${loginUrl}" style="display:inline-block;padding:10px 22px;border-radius:999px;background:#FAF8F5;border:1px solid #DDD5C7;color:#14191F;text-decoration:none;font-weight:700;font-size:12px;">Dashboard Saya</a>
        </div>
      </div>

      <div style="padding:16px 28px;background:#FAF8F5;border-top:1px solid #F0EBE3;text-align:center;font-size:11px;color:#7A8B99;">
        WhereIsIt Studio • Custom 3D Print • <a href="${SITE_URL}" style="color:#5C7489;text-decoration:none;">whereisitofc.store</a>
      </div>
    </div>
  </div>`;

  const adminBcc = mergeUniqueEmails(
    await getAdminCopyRecipients(cfg, toEmail, Boolean(payload.forceAdminCopy)),
    payload.ccEmails,
    toEmail
  );

  try {
    if (cfg.provider === 'gmail') {
      return sendViaGmailSmtp(cfg, {
        to: toEmail,
        subject,
        html,
        logType: 'EDIT_REQUEST',
        orderNumber: payload.orderNumber,
        adminCopyEmails: adminBcc,
      });
    }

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
          replyTo: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
          to: [{ email: toEmail, name: payload.customerName || toEmail }],
          subject,
          htmlContent: html,
          textContent: htmlToPlainText(html),
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        const errMsg = `Brevo ${res.status}: ${errText.slice(0, 160)}`;
        await recordEmailLog({ type: 'EDIT_REQUEST', to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'FAILED', error: errMsg });
        return { success: false, error: errMsg };
      }
      const okJson = await res.json().catch(() => ({}));
      await sendBrevoAdminCopy(cfg, adminBcc, subject, html, toEmail, payload.orderNumber);
      const loggedTo = adminBcc.length > 0 ? `${toEmail} (Copy: ${adminBcc.length} admin)` : toEmail;
      await recordEmailLog({ type: 'EDIT_REQUEST', to: loggedTo, subject, orderNumber: payload.orderNumber, provider: 'brevo', status: 'SENT', messageId: okJson?.messageId });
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
        ...(adminBcc.length > 0 ? { bcc: adminBcc } : {}),
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      const errMsg = `Resend ${res.status}: ${errText.slice(0, 160)}`;
      await recordEmailLog({ type: 'EDIT_REQUEST', to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'FAILED', error: errMsg });
      return { success: false, error: errMsg };
    }
    const okJson = await res.json().catch(() => ({}));
    await recordEmailLog({ type: 'EDIT_REQUEST', to: toEmail, subject, orderNumber: payload.orderNumber, provider: 'resend', status: 'SENT', messageId: okJson?.id });
    return { success: true };
  } catch (err: any) {
    const errMsg = err?.message || 'Gagal mengirim email request edit';
    await recordEmailLog({ type: 'EDIT_REQUEST', to: toEmail, subject, orderNumber: payload.orderNumber, provider: cfg.provider, status: 'FAILED', error: errMsg });
    return { success: false, error: errMsg };
  }
}

export interface DesignPreviewEmailPayload {
  toEmail: string;
  customerName: string;
  orderNumber: string;
  itemTitle: string;
  designPreviewUrl: string;
  designerNote?: string;
  isRevisionUpdate?: boolean;
  ccEmails?: string[];
  forceAdminCopy?: boolean;
}

export async function sendDesignPreviewEmail(
  payload: DesignPreviewEmailPayload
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

  const approveUrl = `${SITE_URL}/account?approve=${encodeURIComponent(payload.orderNumber)}`;
  const isRev = Boolean(payload.isRevisionUpdate);
  const subject = isRev
    ? `[Revisi Desain Siap] Approve Desain #${payload.orderNumber} — WhereIsIt Studio`
    : `[Desain Siap Di-Approve] Cek Preview Desain #${payload.orderNumber} — WhereIsIt Studio`;

  const resolvedImgUrl = payload.designPreviewUrl.startsWith('http')
    ? payload.designPreviewUrl
    : payload.designPreviewUrl.startsWith('/')
    ? `${SITE_URL}${payload.designPreviewUrl}`
    : '';

  const previewImgBlock = resolvedImgUrl
    ? `<div style="margin:18px 0;text-align:center;">
         <img src="${resolvedImgUrl}" alt="Preview Desain #${payload.orderNumber}" style="max-width:100%;max-height:360px;border-radius:16px;border:1px solid #E5DFD4;object-fit:contain;background:#FAF8F5;" />
       </div>`
    : '';

  const noteBlock = payload.designerNote
    ? `<div style="margin-top:14px;padding:12px 16px;border-radius:14px;background:#FAF8F5;border:1px solid #ECE6DC;font-size:13px;color:#3E5161;">
         <strong style="color:#14191F;">Catatan Desainer:</strong><br/>${payload.designerNote}
       </div>`
    : '';

  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8F6F1;padding:32px 16px;color:#14191F;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #ECE6DC;overflow:hidden;">
      <div style="padding:28px 28px 20px;border-bottom:1px solid #F0EBE3;">
        <div style="font-size:20px;font-weight:900;letter-spacing:-0.5px;">where<span style="color:#5C7489;">is</span>it.</div>
        <div style="margin-top:14px;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.5px;">
            ${isRev ? 'REVISI DESAIN SIAP DICEK' : 'MENUNGGU APPROVAL DESAIN'}
          </span>
        </div>
        <h1 style="margin:12px 0 6px;font-size:20px;font-weight:800;color:#14191F;">
          ${isRev ? 'Revisi Desain Keychain Kamu Sudah Jadi!' : 'Desain Keychain Strava Kamu Sudah Jadi!'}
        </h1>
        <p style="margin:0;font-size:13px;color:#556473;line-height:1.6;">
          Halo <strong>${payload.customerName}</strong>, tim studio sudah menyelesaikan ${isRev ? 'revisi ' : ''}desain custom untuk pesanan <strong>#${payload.orderNumber}</strong> (${payload.itemTitle}).
          Silakan login ke dashboard untuk mengecek preview desain, lalu klik <strong>Setujui Desain</strong> agar langsung masuk tahap cetak 3D — atau kirim catatan jika butuh revisi.
        </p>
        ${previewImgBlock}
        <div style="margin-top:14px;padding:12px 16px;border-radius:14px;background:#FAF8F5;border:1px solid #ECE6DC;font-size:12px;color:#44505C;line-height:1.6;">
          <strong style="color:#14191F;">Info Hasil Cetak 3D Fisik (Filament PLA+):</strong><br/>
          Preview di atas adalah acuan 2D untuk cek jalur rute &amp; teks. Hasil fisik dicetak 3D timbul dengan spesifikasi warna:
          <strong>Base Card Hitam</strong> • <strong>Base Map 3D Abu-abu</strong> • <strong>Rute Timbul Orange / Biru (kontras)</strong> • <strong>Dot Start Hijau</strong> • <strong>Dot Finish Hitam–Putih</strong>.
          <div style="margin-top:10px;">
            <a href="${SITE_URL}/preorder/keychain-strava" style="display:inline-block;padding:7px 14px;border-radius:999px;background:#FFFFFF;border:1px solid #DDD5C7;color:#14191F;text-decoration:none;font-size:11px;font-weight:700;">Lihat Contoh Hasil Fisik 3D di Website &rarr;</a>
          </div>
        </div>
        ${noteBlock}
      </div>

      <div style="padding:24px 28px;text-align:center;">
        <a href="${approveUrl}" style="display:inline-block;padding:14px 30px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;">
          Login &amp; Approve Desain Sekarang
        </a>
        <p style="margin:14px 0 0;font-size:11px;color:#7A8B99;line-height:1.5;">
          Demi keamanan &amp; keakuratan data pesanan, silakan login menggunakan email <strong>${toEmail}</strong>.
        </p>
      </div>

      <div style="padding:16px 28px;background:#FAF8F5;border-top:1px solid #F0EBE3;text-align:center;font-size:11px;color:#7A8B99;">
        WhereIsIt Studio • Custom 3D Print • <a href="${SITE_URL}" style="color:#5C7489;text-decoration:none;">whereisitofc.store</a>
      </div>
    </div>
  </div>`;

  const adminBcc = mergeUniqueEmails(
    await getAdminCopyRecipients(cfg, toEmail, Boolean(payload.forceAdminCopy)),
    payload.ccEmails,
    toEmail
  );

  try {
    if (cfg.provider === 'gmail') {
      return sendViaGmailSmtp(cfg, {
        to: toEmail,
        subject,
        html,
        logType: 'DESIGN_APPROVAL',
        orderNumber: payload.orderNumber,
        adminCopyEmails: adminBcc,
      });
    }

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
          replyTo: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
          to: [{ email: toEmail, name: payload.customerName || toEmail }],
          subject,
          htmlContent: html,
          textContent: htmlToPlainText(html),
        }),
      });
      const resText = await res.text();
      if (!res.ok) {
        const errMsg = `Brevo ${res.status}: ${resText.slice(0, 160)}`;
        await recordEmailLog({
          type: 'DESIGN_APPROVAL',
          to: toEmail,
          subject,
          orderNumber: payload.orderNumber,
          provider: 'brevo',
          status: 'FAILED',
          error: errMsg,
        });
        return { success: false, error: errMsg };
      }
      let messageId: string | undefined;
      try {
        messageId = JSON.parse(resText)?.messageId;
      } catch {}
      await sendBrevoAdminCopy(cfg, adminBcc, subject, html, toEmail, payload.orderNumber);
      await recordEmailLog({
        type: 'DESIGN_APPROVAL',
        to: adminBcc.length > 0 ? `${toEmail} (Copy: ${adminBcc.length} admin)` : toEmail,
        subject,
        orderNumber: payload.orderNumber,
        provider: 'brevo',
        status: 'SENT',
        messageId,
      });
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
        ...(adminBcc.length > 0 ? { bcc: adminBcc } : {}),
        subject,
        html,
      }),
    });
    const resText = await res.text();
    if (!res.ok) {
      const errMsg = `Resend ${res.status}: ${resText.slice(0, 160)}`;
      await recordEmailLog({
        type: 'DESIGN_APPROVAL',
        to: toEmail,
        subject,
        orderNumber: payload.orderNumber,
        provider: 'resend',
        status: 'FAILED',
        error: errMsg,
      });
      return { success: false, error: errMsg };
    }
    let messageId: string | undefined;
    try {
      messageId = JSON.parse(resText)?.id;
    } catch {}
    await recordEmailLog({
      type: 'DESIGN_APPROVAL',
      to: toEmail,
      subject,
      orderNumber: payload.orderNumber,
      provider: 'resend',
      status: 'SENT',
      messageId,
    });
    return { success: true };
  } catch (err: any) {
    const errMsg = err?.message || 'Gagal mengirim email preview desain';
    await recordEmailLog({
      type: 'DESIGN_APPROVAL',
      to: toEmail,
      subject,
      orderNumber: payload.orderNumber,
      provider: cfg.provider,
      status: 'FAILED',
      error: errMsg,
    });
    return { success: false, error: errMsg };
  }
}

export interface DesignFeedbackAdminAlertPayload {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  itemTitle: string;
  action: 'APPROVED' | 'REVISION_REQUESTED' | 'DELIVERED_CONFIRMED';
  revisionNote?: string;
}

export async function sendDesignFeedbackAdminAlertEmail(
  payload: DesignFeedbackAdminAlertPayload
): Promise<{ success: boolean; sentTo: string[]; error?: string }> {
  try {
    const cfg = await getEmailNotificationConfig();
    if (!cfg.enabled || !cfg.apiKey) {
      return { success: false, sentTo: [], error: 'Email notifikasi belum diaktifkan' };
    }

    const teamConfig = await getAdminTeamConfig();
    const recipients = Array.from(
      new Set(
        (teamConfig.members || [])
          .filter((m) => m.active && m.email && m.email.includes('@'))
          .map((m) => m.email.trim().toLowerCase())
      )
    );
    if (recipients.length === 0) {
      return { success: false, sentTo: [], error: 'Belum ada email admin aktif' };
    }

    const adminProdUrl = `${SITE_URL}/admin/production`;
    let subject = '';
    let badgeBg = '#DCFCE7';
    let badgeColor = '#166534';
    let badgeText = '';
    let headline = '';
    let detailHtml = '';

    if (payload.action === 'APPROVED') {
      subject = `✅ [DESAIN DISETUJUI] #${payload.orderNumber} — ${payload.customerName} (Siap Cetak 3D)`;
      badgeBg = '#DCFCE7';
      badgeColor = '#166534';
      badgeText = 'DESAIN APPROVED — STATUS OTOMATIS: PRODUKSI';
      headline = `Desain #${payload.orderNumber} Disetujui Pembeli`;
      detailHtml = `<p style="margin:0;font-size:13px;color:#44505C;line-height:1.6;">
        <strong>${payload.customerName}</strong> (${payload.customerEmail}) telah menyetujui preview desain untuk <strong>${payload.itemTitle}</strong>. Status pesanan otomatis dipindahkan ke <strong>Produksi (Cetak 3D)</strong>.
      </p>`;
    } else if (payload.action === 'REVISION_REQUESTED') {
      subject = `✏️ [MINTA REVISI] #${payload.orderNumber} — ${payload.customerName}`;
      badgeBg = '#FEF3C7';
      badgeColor = '#92400E';
      badgeText = 'PEMBELI MEMINTA REVISI DESAIN';
      headline = `Revisi Desain Diminta untuk #${payload.orderNumber}`;
      detailHtml = `<p style="margin:0 0 12px;font-size:13px;color:#44505C;line-height:1.6;">
        <strong>${payload.customerName}</strong> (${payload.customerEmail}) meminta revisi pada desain <strong>${payload.itemTitle}</strong>:
      </p>
      <div style="padding:14px 16px;border-radius:14px;background:#FFFBEB;border:1px solid #FDE68A;font-size:13px;color:#78350F;line-height:1.6;">
        <strong>Catatan Revisi Pembeli:</strong><br/>${payload.revisionNote || '-'}
      </div>`;
    } else {
      subject = `📦 [PESANAN DITERIMA] #${payload.orderNumber} — ${payload.customerName}`;
      badgeBg = '#EDF3F7';
      badgeColor = '#3E5161';
      badgeText = 'PESANAN DIKONFIRMASI DITERIMA PEMBELI';
      headline = `Pesanan #${payload.orderNumber} Selesai`;
      detailHtml = `<p style="margin:0;font-size:13px;color:#44505C;line-height:1.6;">
        <strong>${payload.customerName}</strong> telah mengonfirmasi bahwa paket <strong>${payload.itemTitle}</strong> sudah diterima. Status otomatis diperbarui menjadi <strong>Selesai</strong>.
      </p>`;
    }

    const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8F6F1;padding:28px 16px;color:#14191F;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #ECE6DC;overflow:hidden;">
        <div style="padding:24px 28px;border-bottom:1px solid #F0EBE3;">
          <div style="font-size:18px;font-weight:900;letter-spacing:-0.5px;">where<span style="color:#5C7489;">is</span>it. <span style="font-size:11px;font-weight:700;color:#7A8B99;text-transform:uppercase;letter-spacing:1px;">Workshop Alert</span></div>
          <div style="margin-top:12px;">
            <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:800;">${badgeText}</span>
          </div>
          <h1 style="margin:12px 0 8px;font-size:19px;font-weight:800;color:#14191F;">${headline}</h1>
          ${detailHtml}
        </div>
        <div style="padding:20px 28px;text-align:center;">
          <a href="${adminProdUrl}" style="display:inline-block;padding:12px 26px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;">Buka Production Board</a>
        </div>
      </div>
    </div>`;

    if (cfg.provider === 'gmail') {
      const gRes = await sendViaGmailSmtp(cfg, {
        to: recipients,
        subject,
        html,
        logType: 'ADMIN_ALERT',
        orderNumber: payload.orderNumber,
      });
      return { success: gRes.success, sentTo: gRes.success ? recipients : [], error: gRes.error };
    }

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
          to: recipients.map((email) => ({ email })),
          subject,
          htmlContent: html,
        }),
      });
      const resText = await res.text();
      if (!res.ok) {
        const errMsg = `Brevo ${res.status}: ${resText.slice(0, 160)}`;
        await recordEmailLog({
          type: 'ADMIN_ALERT',
          to: recipients.join(', '),
          subject,
          orderNumber: payload.orderNumber,
          provider: 'brevo',
          status: 'FAILED',
          error: errMsg,
        });
        return { success: false, sentTo: [], error: errMsg };
      }
      let messageId: string | undefined;
      try {
        messageId = JSON.parse(resText)?.messageId;
      } catch {}
      await recordEmailLog({
        type: 'ADMIN_ALERT',
        to: recipients.join(', '),
        subject,
        orderNumber: payload.orderNumber,
        provider: 'brevo',
        status: 'SENT',
        messageId,
      });
      return { success: true, sentTo: recipients };
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${cfg.fromName || 'WhereIsIt Studio'} <${cfg.fromEmail}>`,
        to: recipients,
        subject,
        html,
      }),
    });
    const resText = await res.text();
    if (!res.ok) {
      const errMsg = `Resend ${res.status}: ${resText.slice(0, 160)}`;
      await recordEmailLog({
        type: 'ADMIN_ALERT',
        to: recipients.join(', '),
        subject,
        orderNumber: payload.orderNumber,
        provider: 'resend',
        status: 'FAILED',
        error: errMsg,
      });
      return { success: false, sentTo: [], error: errMsg };
    }
    let messageId: string | undefined;
    try {
      messageId = JSON.parse(resText)?.id;
    } catch {}
    await recordEmailLog({
      type: 'ADMIN_ALERT',
      to: recipients.join(', '),
      subject,
      orderNumber: payload.orderNumber,
      provider: 'resend',
      status: 'SENT',
      messageId,
    });
    return { success: true, sentTo: recipients };
  } catch (err: any) {
    return { success: false, sentTo: [], error: err?.message || 'Gagal kirim alert admin' };
  }
}

export interface FeatureUpdateEmailPayload {
  toEmail: string;
  customerName: string;
  orderNumber?: string;
  subject: string;
  headline: string;
  introText?: string;
  highlights: string[];
  ctaLabel: string;
  ctaUrl: string;
  secondaryUrl?: string;
  secondaryLabel?: string;
  ccEmails?: string[];
  forceAdminCopy?: boolean;
}

export async function sendFeatureUpdateEmail(
  payload: FeatureUpdateEmailPayload,
  overrideConfig?: EmailNotificationConfig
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

  const cfg = overrideConfig || (await getEmailNotificationConfig());
  if (!cfg.enabled || !cfg.apiKey) {
    return { success: false, error: 'Email notifikasi belum diaktifkan' };
  }

  const subject = payload.subject.trim() || 'Pembaruan Fitur Baru — WhereIsIt Studio';
  const highlightsHtml = (payload.highlights || [])
    .filter((line) => line.trim())
    .map(
      (line) =>
        `<li style="margin:0 0 8px;padding-left:4px;color:#3E5161;line-height:1.55;">${line.trim()}</li>`
    )
    .join('');

  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8F6F1;padding:32px 16px;color:#14191F;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #ECE6DC;overflow:hidden;">
      <div style="padding:28px 28px 20px;border-bottom:1px solid #F0EBE3;">
        <div style="font-size:20px;font-weight:900;letter-spacing:-0.5px;">where<span style="color:#5C7489;">is</span>it.</div>
        <div style="margin-top:14px;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#EDF3F7;color:#3E5161;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.5px;">
            PEMBARUAN SISTEM WHEREISIT
          </span>
        </div>
        <h1 style="margin:12px 0 8px;font-size:20px;font-weight:800;color:#14191F;">${payload.headline}</h1>
        <p style="margin:0;font-size:13px;color:#556473;line-height:1.6;">
          Halo <strong>${payload.customerName}</strong>${payload.orderNumber ? ` (Pesanan <strong>#${payload.orderNumber}</strong>)` : ''}, ${payload.introText || 'kami baru saja merilis pembaruan sistem untuk membuat pengalaman pesanan Keychain Custom Strava kamu makin mudah & transparan:'}
        </p>
      </div>

      ${
        highlightsHtml
          ? `<div style="padding:20px 28px;background:#FAF8F5;border-bottom:1px solid #F0EBE3;">
              <p style="margin:0 0 10px;font-size:12px;font-weight:800;color:#14191F;text-transform:uppercase;letter-spacing:0.4px;">Ringkasan Fitur Baru:</p>
              <ul style="margin:0;padding-left:18px;font-size:13px;">
                ${highlightsHtml}
              </ul>
            </div>`
          : ''
      }

      <div style="padding:24px 28px;text-align:center;">
        <a href="${payload.ctaUrl}" style="display:inline-block;padding:14px 30px;border-radius:999px;background:#14191F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;">
          ${payload.ctaLabel || 'Buka Dashboard Pesanan'}
        </a>
        ${
          payload.secondaryUrl
            ? `<div style="margin-top:12px;">
                <a href="${payload.secondaryUrl}" style="font-size:12px;color:#5C7489;font-weight:600;text-decoration:underline;">${payload.secondaryLabel || 'Pantau di Dashboard Akun (/account)'}</a>
              </div>`
            : ''
        }
      </div>

      <div style="padding:16px 28px;background:#FAF8F5;border-top:1px solid #F0EBE3;text-align:center;font-size:11px;color:#7A8B99;">
        WhereIsIt Studio • Custom 3D Print • <a href="${SITE_URL}" style="color:#5C7489;text-decoration:none;">whereisitofc.store</a>
      </div>
    </div>
  </div>`;

  const adminBcc = mergeUniqueEmails(
    await getAdminCopyRecipients(cfg, toEmail, Boolean(payload.forceAdminCopy)),
    payload.ccEmails,
    toEmail
  );

  try {
    if (cfg.provider === 'gmail') {
      return sendViaGmailSmtp(cfg, {
        to: toEmail,
        subject,
        html,
        logType: 'FEATURE_UPDATE',
        orderNumber: payload.orderNumber,
        adminCopyEmails: adminBcc,
      });
    }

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
          replyTo: { name: cfg.fromName || 'WhereIsIt Studio', email: cfg.fromEmail },
          to: [{ email: toEmail, name: payload.customerName || toEmail }],
          subject,
          htmlContent: html,
          textContent: htmlToPlainText(html),
        }),
      });
      const resText = await res.text();
      if (!res.ok) {
        const errMsg = `Brevo ${res.status}: ${resText.slice(0, 160)}`;
        await recordEmailLog({
          type: 'FEATURE_UPDATE',
          to: toEmail,
          subject,
          orderNumber: payload.orderNumber,
          provider: 'brevo',
          status: 'FAILED',
          error: errMsg,
        });
        return { success: false, error: errMsg };
      }
      let messageId: string | undefined;
      try {
        messageId = JSON.parse(resText)?.messageId;
      } catch {}
      await sendBrevoAdminCopy(cfg, adminBcc, subject, html, toEmail, payload.orderNumber);
      await recordEmailLog({
        type: 'FEATURE_UPDATE',
        to: adminBcc.length > 0 ? `${toEmail} (Copy: ${adminBcc.length} admin)` : toEmail,
        subject,
        orderNumber: payload.orderNumber,
        provider: 'brevo',
        status: 'SENT',
        messageId,
      });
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
        ...(adminBcc.length > 0 ? { bcc: adminBcc } : {}),
        subject,
        html,
      }),
    });
    const resText = await res.text();
    if (!res.ok) {
      const errMsg = `Resend ${res.status}: ${resText.slice(0, 160)}`;
      await recordEmailLog({
        type: 'FEATURE_UPDATE',
        to: toEmail,
        subject,
        orderNumber: payload.orderNumber,
        provider: 'resend',
        status: 'FAILED',
        error: errMsg,
      });
      return { success: false, error: errMsg };
    }
    let messageId: string | undefined;
    try {
      messageId = JSON.parse(resText)?.id;
    } catch {}
    await recordEmailLog({
      type: 'FEATURE_UPDATE',
      to: toEmail,
      subject,
      orderNumber: payload.orderNumber,
      provider: 'resend',
      status: 'SENT',
      messageId,
    });
    return { success: true };
  } catch (err: any) {
    const errMsg = err?.message || 'Gagal mengirim email update fitur';
    await recordEmailLog({
      type: 'FEATURE_UPDATE',
      to: toEmail,
      subject,
      orderNumber: payload.orderNumber,
      provider: cfg.provider,
      status: 'FAILED',
      error: errMsg,
    });
    return { success: false, error: errMsg };
  }
}
