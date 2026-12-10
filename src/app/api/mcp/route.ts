import { NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  getOrders,
  getStravaOrders,
  getStravaOrderById,
  updateStravaOrderStatus,
} from '@/lib/storage';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';
import {
  createOrderRevisionToken,
  getEmailLogs,
  getEmailNotificationConfig,
  sendDesignPreviewEmail,
  sendFeatureUpdateEmail,
  sendOrderConfirmationEmail,
  sendOrderEditRequestEmail,
} from '@/lib/orderEmail';
import { pushCustomerNotification } from '@/lib/customerNotifications';
import { StravaOrderStatus, StravaPreOrder } from '@/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MCP_PROTOCOL_VERSION = '2025-03-26';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.whereisitofc.store';

async function getOrCreateMcpToken(): Promise<string> {
  if (process.env.WHEREISIT_MCP_TOKEN) {
    return process.env.WHEREISIT_MCP_TOKEN.trim();
  }

  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    try {
      const { data } = await supabase
        .from('store_settings')
        .select('data')
        .eq('id', 'mcp_config')
        .maybeSingle();
      if (data?.data?.token) {
        return String(data.data.token);
      }

      const token = `wsi_mcp_${crypto.randomBytes(20).toString('hex')}`;
      const now = new Date().toISOString();
      await supabase.from('store_settings').upsert(
        {
          id: 'mcp_config',
          data: { token, createdAt: now, updatedAt: now },
          updated_at: now,
        },
        { onConflict: 'id' }
      );
      return token;
    } catch {}
  }

  return 'wsi_mcp_local_dev_token';
}

async function uploadBase64ImageToStorage(
  dataUrlOrBase64: string,
  prefix: string
): Promise<string> {
  const supabase = await getResolvedSupabaseServerClient();
  const match = dataUrlOrBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  const mimeType = match ? match[1] : 'image/png';
  const base64Body = match ? match[2] : dataUrlOrBase64;
  const ext = mimeType.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') || 'png';

  if (!supabase) {
    return match ? dataUrlOrBase64 : `data:${mimeType};base64,${base64Body}`;
  }

  const buffer = Buffer.from(base64Body, 'base64');
  const filePath = `${prefix}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const { error } = await supabase.storage
    .from('strava-uploads')
    .upload(filePath, buffer, { contentType: mimeType, upsert: true });

  if (error) {
    throw new Error(`Gagal upload ke Supabase Storage: ${error.message}`);
  }

  const { data: pub } = supabase.storage.from('strava-uploads').getPublicUrl(filePath);
  return pub.publicUrl;
}

function parseNotes(notes?: string) {
  const raw = String(notes || '').trim();
  let stravaUrl = '';
  let keychainName = '';
  let eventName = '';
  let pace = '';
  let routeColor = '';

  for (const line of raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim().toLowerCase();
    const v = line.slice(idx + 1).trim();
    if (!v) continue;
    if (k.includes('strava')) {
      const m = v.match(/https?:\/\/\S+/i);
      stravaUrl = m ? m[0] : v;
    } else if (k.includes('keychain') || (k.includes('nama') && k.includes('cetak'))) {
      keychainName = v;
    } else if (k.includes('event')) {
      eventName = v;
    } else if (k.includes('pace')) {
      pace = v;
    } else if (k.includes('warna')) {
      routeColor = v;
    }
  }
  if (!stravaUrl) {
    const m = raw.match(/https?:\/\/(?:www\.)?(?:strava\.app\.link|strava\.com)\/\S+/i);
    if (m) stravaUrl = m[0];
  }
  return { stravaUrl, keychainName, eventName, pace, routeColor };
}

function formatDesignOrder(o: StravaPreOrder) {
  const parsed = parseNotes(o.customer?.notes);
  const varLower = String(o.variationId || o.variationName || '').toLowerCase();
  const cardType = varLower.includes('flazz')
    ? 'Flazz by BCA (embedded chip)'
    : varLower.includes('emoney')
    ? 'Mandiri E-Money (embedded chip)'
    : varLower.includes('brizzi')
    ? 'BRI Brizzi (embedded chip)'
    : varLower.includes('slot')
    ? 'Slot Kosong (hollow card slot for customer own card)'
    : 'Keychain Only (solid body, no card slot)';

  const rawPay = String(o.paymentStatus || '').trim();
  const isPaid =
    rawPay === 'Lunas' ||
    rawPay === 'PAID' ||
    rawPay === 'VERIFIED' ||
    Boolean(o.paymentVerified);

  const courier =
    o.shippingCourier || o.production?.courierName || o.production?.courier || '';
  const trackingNumber =
    o.trackingNumber || o.production?.trackingNumber || o.production?.resiNumber || '';

  return {
    orderId: o.id,
    orderNumber: o.orderNumber || o.id,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    paymentStatus:
      o.status === 'Batal' || rawPay === 'Batal'
        ? 'Batal'
        : isPaid
        ? 'Lunas'
        : 'Belum Bayar',
    productionStatus: o.status,
    customer: {
      fullName: o.customer?.fullName || '',
      email: o.customer?.email || '',
      phone: o.customer?.phone || '',
      address: o.customer?.address || '',
      city: o.customer?.city || o.shippingRegion || '',
    },
    customerName: o.customer?.fullName || '',
    city: o.customer?.city || o.shippingRegion || '',
    variationId: o.variationId,
    variationName: o.variationName,
    qty: Number(o.qty ?? o.paymentDetails?.qty ?? 1),
    dimensionsMm: { width: 60, height: 110 },
    cardSpec: cardType,
    designSpecs: {
      keychainText:
        o.stravaData?.keychainName ||
        o.stravaData?.engravedText ||
        parsed.keychainName ||
        o.customer?.fullName ||
        '',
      eventName: o.stravaData?.eventName || parsed.eventName || '',
      eventLogoUrl: o.stravaData?.eventLogoUrl || '',
      stravaUrl: o.stravaData?.stravaUrl || parsed.stravaUrl || '',
      metricDisplay: o.stravaData?.pace || parsed.pace || 'Pace',
      routeColor: o.stravaData?.routeColor || parsed.routeColor || 'Orange',
      distance: o.stravaData?.distance || '',
      duration: o.stravaData?.duration || '',
    },
    designApproval: {
      status: o.production?.designApprovalStatus || 'NONE',
      previewUrl: o.production?.designPreviewUrl || '',
      designerNote: o.production?.designPreviewNote || '',
      uploadedAt: o.production?.designUploadedAt || '',
      approvedAt: o.production?.designApprovedAt || '',
      latestRevisionNote: o.production?.designRevisionNote || '',
      revisionHistory: o.production?.designRevisionHistory || [],
      emailSentAt: o.production?.designEmailSentAt || '',
      emailSentCount: Number(o.production?.designEmailSentCount || 0),
    },
    shipping: {
      courier,
      trackingNumber,
      shippedAt: o.shippedAt || o.production?.shippedAt || '',
      customerConfirmedDeliveryAt: o.production?.customerConfirmedDeliveryAt || '',
      customerReviewedAt: o.production?.customerReviewedAt || '',
    },
    production: {
      batchName: o.production?.batchName || 'Batch 3 — Reguler',
      assignedMachine: o.production?.assignedMachine || '',
      scheduledDate: o.production?.scheduledDate || '',
      stageEnteredAt: o.production?.stageEnteredAt || o.updatedAt || o.createdAt,
      estimatedCompletionDate:
        o.estimatedCompletionDate || o.production?.estimatedCompletionDate || '',
      adminNotes: o.production?.internalAdminNotes || o.production?.adminNotes || '',
      customRequests: o.production?.customRequests || [],
    },
    financials: {
      itemPrice: Number(o.price || 0),
      shippingFee: Number(o.shippingFee || 0),
      totalPaid: Number(o.total || o.price || 0),
      paymentUrl: !isPaid ? o.paymentDetails?.paymentUrl || '' : '',
    },
    rawFormNotes: o.customer?.notes || '',
  };
}

const EDIT_CASE_PRESETS: Record<string, { title: string; instruction: string }> = {
  strava_private: {
    title: 'Link Strava Masih Privat — Mohon Ubah ke Publik',
    instruction:
      'Link aktivitas Strava yang kamu kirimkan saat ini masih berstatus Privat / Hanya Pengikut sehingga tim desain kami belum bisa membuka peta rute dan statistiknya. Mohon buka aplikasi Strava → pilih aktivitas tersebut → klik titik tiga (•••) → Edit Activity → ubah Privacy Controls / Who Can See menjadi Everyone, lalu klik tombol Revisi Detail di bawah untuk konfirmasi.',
  },
  strava_invalid: {
    title: 'Link Aktivitas Strava Tidak Valid — Mohon Kirim Ulang',
    instruction:
      'Link Strava yang kamu masukkan belum mengarah ke halaman aktivitas lari (atau halaman tidak ditemukan). Mohon buka aktivitas lari di aplikasi Strava → Bagikan (Share) → Salin Tautan, lalu perbarui lewat tombol Revisi Detail di bawah.',
  },
  event_logo: {
    title: 'Fitur Baru: Upload Logo Event untuk Keychain Kamu',
    instruction:
      'Sekarang kamu bisa menambahkan Logo Event / Komunitas di keychain Strava custom kamu! Gunakan file PNG transparan / SVG atau JPG resolusi tinggi (bukan screenshot buram), lalu upload langsung lewat tombol Revisi Detail di bawah.',
  },
  keychain_name: {
    title: 'Konfirmasi Nama / Event yang Dicetak di Keychain',
    instruction:
      'Mohon konfirmasi atau perbaiki penulisan Nama / Event yang ingin dicetak di plat keychain kamu agar hasil cetak 3D terlihat rapi, proporsional, dan mudah dibaca.',
  },
  pace_eg: {
    title: 'Konfirmasi Pilihan Statistik (Pace / Elevation Gain)',
    instruction:
      'Mohon konfirmasi apakah statistik yang ingin ditampilkan pada plat keychain kamu adalah Pace atau Elevation Gain (EG).',
  },
  route_color: {
    title: 'Konfirmasi Pilihan Warna Garis Rute 3D',
    instruction:
      'Mohon konfirmasi ulang pilihan warna garis rute 3D yang kamu inginkan (Orange khas Strava atau Biru) melalui tombol Revisi Detail di bawah.',
  },
  address_incomplete: {
    title: 'Alamat Pengiriman Perlu Dilengkapi',
    instruction:
      'Detail alamat pengiriman kamu (nomor rumah / RT-RW / patokan / kode pos) masih kurang lengkap untuk cetak resi ekspedisi. Mohon lengkapi alamat pengiriman kamu lewat tombol Revisi Detail di bawah.',
  },
  wa_unreachable: {
    title: 'Nomor WhatsApp Tidak Aktif / Tidak Dapat Dihubungi',
    instruction:
      'Tim kami mencoba menghubungi nomor WhatsApp yang kamu daftarkan namun belum berhasil terhubung. Mohon perbarui nomor WhatsApp aktif kamu lewat tombol Revisi Detail di bawah agar koordinasi desain & pengiriman berjalan lancar.',
  },
  custom: {
    title: 'Perlu Konfirmasi & Perbaikan Data Pesanan',
    instruction:
      'Ada detail data pada formulir pre-order kamu yang perlu dikonfirmasi ulang sebelum kami lanjutkan ke tahap desain 3D. Silakan baca catatan admin di bawah lalu perbarui lewat tombol Revisi Detail.',
  },
};

const TOOLS = [
  {
    name: 'list_design_orders',
    description:
      'List WhereIsIt custom 3D Strava Keychain Pre-Orders with complete specs: customer contact, Strava link, Nama Event, Event Logo URL, route color, Pace/EG, design approval/revision status, shipping courier/resi, and batch.',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          enum: [
            'NEEDS_DESIGN',
            'WAITING_APPROVAL',
            'REVISION_REQUESTED',
            'MISSING_EVENT_LOGO',
            'ALL_PAID',
            'IN_PRODUCTION',
            'SHIPPED',
            'COMPLETED',
            'PENDING',
            'ALL',
          ],
          description: 'Filter orders by stage/state. Defaults to ALL_PAID.',
        },
        variant: {
          type: 'string',
          description: 'Optional substring filter by variationName (e.g. "Emoney", "Flazz", "60mm").',
        },
        search: {
          type: 'string',
          description: 'Optional search by orderId, customer name, email, phone, eventName, or courier.',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of orders to return (default 25, max 100).',
        },
      },
    },
  },
  {
    name: 'get_order_design_brief',
    description:
      'Get the full 2D/3D design & fulfillment brief for a specific WhereIsIt order ID (including Event Logo URL, Nama Event, Strava link, revision history, shipping courier/resi, and customer email/phone).',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: {
          type: 'string',
          description: 'Order ID or order number (e.g. WSI-20261204-9EZN)',
        },
      },
      required: ['orderId'],
    },
  },
  {
    name: 'update_order_production_status',
    description:
      'Update the production status, courier/ekspedisi, tracking number (resi), batch, machine, or schedule of a WhereIsIt Strava Pre-Order (and automatically notify the customer via dashboard & email unless skipStatusEmail is true).',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order ID to update' },
        status: {
          type: 'string',
          enum: [
            'Baru',
            'Menunggu Pembayaran',
            'Dibayar — Data Belum Lengkap',
            'Proses Desain',
            'Data Diterima — Menunggu Konfirmasi Desain',
            'Desain Dikonfirmasi',
            'Antri Produksi',
            'Produksi',
            'QC / Finishing',
            'Packing',
            'Siap Kirim',
            'Dikirim',
            'Selesai',
            'Batal',
          ],
          description: 'New production stage',
        },
        trackingNumber: { type: 'string', description: 'Optional courier tracking number (resi)' },
        courier: { type: 'string', description: 'Optional courier name (e.g. JNE REG, J&T EZ, SiCepat)' },
        batchName: { type: 'string', description: 'Optional production batch (e.g. Batch 3 — Reguler)' },
        assignedMachine: { type: 'string', description: 'Optional 3D printer name (e.g. Bambu Lab P2S)' },
        scheduledDate: { type: 'string', description: 'Optional YYYY-MM-DD scheduled print date' },
        adminNotes: { type: 'string', description: 'Optional internal studio note' },
        skipStatusEmail: { type: 'boolean', description: 'Set true to update silently without sending email' },
      },
      required: ['orderId', 'status'],
    },
  },
  {
    name: 'update_order_details',
    description:
      'Edit order data fields directly without changing production status: Event Logo URL (or base64 image), Nama Event, Keychain Name, Strava link, Pace/EG, route color, customer address/phone, courier, tracking number, or admin notes.',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order ID or order number' },
        keychainName: { type: 'string', description: 'Text/name printed on keychain' },
        eventName: { type: 'string', description: 'Event name (e.g. Jakarta Marathon 2026)' },
        eventLogoUrl: {
          type: 'string',
          description: 'Public URL or data:image/...;base64,... string for the Event Logo',
        },
        stravaUrl: { type: 'string', description: 'Strava activity URL' },
        pace: { type: 'string', description: 'Pace or EG display preference' },
        routeColor: { type: 'string', description: 'Route color (Orange / Biru)' },
        distance: { type: 'string', description: 'Distance metric (e.g. 21.1 km)' },
        duration: { type: 'string', description: 'Duration metric (e.g. 1h 55m)' },
        courier: { type: 'string', description: 'Shipping courier name' },
        trackingNumber: { type: 'string', description: 'Tracking number (resi)' },
        batchName: { type: 'string', description: 'Production batch name' },
        adminNotes: { type: 'string', description: 'Internal studio notes' },
      },
      required: ['orderId'],
    },
  },
  {
    name: 'upload_design_preview',
    description:
      'Upload a 2D/3D design preview image (public URL or base64 data URL) for an order, move its status to "Data Diterima — Menunggu Konfirmasi Desain", push in-app notification, and send the Design Approval Email to the customer.',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order ID or order number' },
        designPreviewUrl: {
          type: 'string',
          description: 'Public image URL OR base64 data URL (data:image/png;base64,...) of the finished design preview',
        },
        designerNote: {
          type: 'string',
          description: 'Optional note from the designer to display in the email & customer approval modal',
        },
        sendEmail: {
          type: 'boolean',
          description: 'Whether to send the Design Approval Email to the customer (default true)',
        },
      },
      required: ['orderId', 'designPreviewUrl'],
    },
  },
  {
    name: 'request_customer_edit_data',
    description:
      'Send a 1-click Request Edit Data email with a personalized self-service revision link to a customer (e.g. Strava link is private, invalid link, upload Event Logo, unreachable WA, incomplete address).',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order ID or order number' },
        casePreset: {
          type: 'string',
          enum: [
            'strava_private',
            'strava_invalid',
            'event_logo',
            'keychain_name',
            'pace_eg',
            'route_color',
            'address_incomplete',
            'wa_unreachable',
            'custom',
          ],
          description: 'Preset issue type (default strava_private)',
        },
        customTitle: { type: 'string', description: 'Optional custom headline override' },
        customNote: { type: 'string', description: 'Optional extra note from admin' },
        markDataIncomplete: {
          type: 'boolean',
          description: 'Set status to "Dibayar — Data Belum Lengkap" (default true, without duplicate payment email)',
        },
      },
      required: ['orderId', 'casePreset'],
    },
  },
  {
    name: 'send_customer_followup',
    description:
      'Send a targeted follow-up email + dashboard notification to a customer for a specific order: PAYMENT_REMINDER (unpaid order), DESIGN_APPROVAL_REMINDER (waiting design approval), EVENT_LOGO_INVITE (personalized upload link), or CUSTOM_MESSAGE.',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order ID or order number' },
        type: {
          type: 'string',
          enum: [
            'PAYMENT_REMINDER',
            'DESIGN_APPROVAL_REMINDER',
            'EVENT_LOGO_INVITE',
            'CUSTOM_MESSAGE',
          ],
          description: 'Type of customer follow-up to send',
        },
        customSubject: { type: 'string', description: 'Required for CUSTOM_MESSAGE' },
        customMessage: { type: 'string', description: 'Optional extra message or body for CUSTOM_MESSAGE' },
      },
      required: ['orderId', 'type'],
    },
  },
  {
    name: 'broadcast_feature_update',
    description:
      'Broadcast a system/feature update summary email to customers (MISSING_EVENT_LOGO, ACTIVE_STRAVA, ALL_BUYERS, or TEST) with personalized action links.',
    inputSchema: {
      type: 'object',
      properties: {
        targetAudience: {
          type: 'string',
          enum: ['MISSING_EVENT_LOGO', 'ACTIVE_STRAVA', 'ALL_BUYERS', 'TEST'],
          description: 'Which customer segment to send to',
        },
        testEmail: { type: 'string', description: 'Required when targetAudience is TEST' },
        subject: { type: 'string', description: 'Email subject line' },
        headline: { type: 'string', description: 'Main headline inside the email' },
        highlights: {
          type: 'array',
          items: { type: 'string' },
          description: 'Bullet points describing the new features/updates',
        },
        ctaLabel: { type: 'string', description: 'Primary CTA button text' },
        ctaMode: {
          type: 'string',
          enum: ['REVISE_LOGO', 'ACCOUNT_DASHBOARD'],
          description: 'Use REVISE_LOGO for personalized self-service upload links, or ACCOUNT_DASHBOARD for /account',
        },
      },
      required: ['targetAudience', 'subject', 'headline', 'highlights'],
    },
  },
  {
    name: 'get_email_delivery_logs',
    description:
      'Inspect recent Brevo/Resend email delivery logs (status SENT/FAILED, type, recipient, subject, orderNumber, messageId, error).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max number of recent logs to return (default 25, max 100)' },
        orderNumber: { type: 'string', description: 'Optional filter by orderNumber' },
      },
    },
  },
  {
    name: 'add_order_custom_request',
    description:
      'Attach a custom request / special production note to a WhereIsIt order card (e.g. from WhatsApp conversation tracked by Muse, customer request, or studio admin note) so the design & 3D printing team sees it directly on the Production Board.',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order ID or order number' },
        text: { type: 'string', description: 'The custom request or special note from customer / WhatsApp' },
        source: {
          type: 'string',
          enum: ['WHATSAPP_MCP', 'CUSTOMER', 'ADMIN'],
          description: 'Source of the request (defaults to WHATSAPP_MCP)',
        },
        author: { type: 'string', description: 'Optional author label (e.g. "Muse (WA)", customer name, or admin name)' },
      },
      required: ['orderId', 'text'],
    },
  },
  {
    name: 'get_studio_summary',
    description:
      'Get a complete real-time studio summary: paid orders, needs design, waiting design approval, revision requested, missing event logo, printing, shipped, completed, pending payment, and breakdown by variant.',
    inputSchema: { type: 'object', properties: {} },
  },
];

function jsonRpcResult(id: any, result: any) {
  return NextResponse.json({ jsonrpc: '2.0', id, result });
}

function jsonRpcError(id: any, code: number, message: string, httpStatus = 200) {
  return NextResponse.json(
    { jsonrpc: '2.0', id: id ?? null, error: { code, message } },
    { status: httpStatus }
  );
}

async function authorizeRequest(request: Request): Promise<boolean> {
  const expected = await getOrCreateMcpToken();
  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const { searchParams } = new URL(request.url);
  const queryToken = searchParams.get('token') || '';
  const provided = bearer || queryToken;
  return Boolean(provided && provided === expected);
}

export async function GET(request: Request) {
  if (!(await authorizeRequest(request))) {
    return NextResponse.json({ error: 'Unauthorized MCP token' }, { status: 401 });
  }
  return NextResponse.json({
    name: 'whereisit-orders-mcp',
    version: '2.0.0',
    protocol: MCP_PROTOCOL_VERSION,
    status: 'ready',
    tools: TOOLS.map((t) => t.name),
  });
}

export async function POST(request: Request) {
  if (!(await authorizeRequest(request))) {
    return jsonRpcError(null, -32001, 'Unauthorized: invalid MCP token', 401);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonRpcError(null, -32700, 'Parse error: invalid JSON', 400);
  }

  const { id, method, params } = body || {};

  if (method === 'notifications/initialized') {
    return new NextResponse(null, { status: 202 });
  }

  if (method === 'initialize') {
    return jsonRpcResult(id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
      },
      serverInfo: {
        name: 'whereisit-orders-mcp',
        version: '2.0.0',
      },
    });
  }

  if (method === 'ping') {
    return jsonRpcResult(id, {});
  }

  if (method === 'tools/list') {
    return jsonRpcResult(id, { tools: TOOLS });
  }

  if (method === 'tools/call') {
    const toolName = String(params?.name || '');
    const args = params?.arguments || {};

    try {
      // 1. LIST DESIGN ORDERS
      if (toolName === 'list_design_orders') {
        const filter = String(args.filter || 'ALL_PAID').toUpperCase();
        const variantFilter = String(args.variant || '').trim().toLowerCase();
        const searchQuery = String(args.search || '').trim().toLowerCase();
        const limit = Math.min(100, Math.max(1, Number(args.limit || 25)));

        const all = (await getStravaOrders()).filter(
          (o) => !o.isExample && !String(o.id || '').includes('EXAMPLE')
        );
        const formatted = all.map(formatDesignOrder);

        const filtered = formatted.filter((o) => {
          if (filter === 'PENDING' && o.paymentStatus !== 'Belum Bayar') return false;
          if (filter === 'ALL_PAID' && o.paymentStatus !== 'Lunas') return false;
          if (
            filter === 'NEEDS_DESIGN' &&
            !(
              o.paymentStatus === 'Lunas' &&
              ['Dibayar — Data Belum Lengkap', 'Proses Desain', 'Data Diterima — Menunggu Konfirmasi Desain'].includes(
                o.productionStatus
              )
            )
          ) {
            return false;
          }
          if (
            filter === 'WAITING_APPROVAL' &&
            o.designApproval.status !== 'PENDING_APPROVAL'
          ) {
            return false;
          }
          if (
            filter === 'REVISION_REQUESTED' &&
            o.designApproval.status !== 'REVISION_REQUESTED'
          ) {
            return false;
          }
          if (
            filter === 'MISSING_EVENT_LOGO' &&
            !(
              o.paymentStatus === 'Lunas' &&
              !['Selesai', 'Dikirim', 'Batal'].includes(o.productionStatus) &&
              !o.designSpecs.eventLogoUrl
            )
          ) {
            return false;
          }
          if (
            filter === 'IN_PRODUCTION' &&
            !(
              o.paymentStatus === 'Lunas' &&
              ['Desain Dikonfirmasi', 'Antri Produksi', 'Produksi', 'QC / Finishing', 'Packing', 'Siap Kirim'].includes(
                o.productionStatus
              )
            )
          ) {
            return false;
          }
          if (filter === 'SHIPPED' && o.productionStatus !== 'Dikirim') return false;
          if (filter === 'COMPLETED' && o.productionStatus !== 'Selesai') return false;

          if (variantFilter && !o.variationName.toLowerCase().includes(variantFilter)) {
            return false;
          }
          if (searchQuery) {
            const hay = [
              o.orderId,
              o.orderNumber,
              o.customer.fullName,
              o.customer.email,
              o.customer.phone,
              o.designSpecs.eventName,
              o.designSpecs.keychainText,
              o.shipping.courier,
              o.shipping.trackingNumber,
            ]
              .join(' ')
              .toLowerCase();
            if (!hay.includes(searchQuery)) return false;
          }
          return true;
        });

        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                { count: filtered.length, filter, orders: filtered.slice(0, limit) },
                null,
                2
              ),
            },
          ],
        });
      }

      // 2. GET ORDER DESIGN BRIEF
      if (toolName === 'get_order_design_brief') {
        const orderId = String(args.orderId || '').trim();
        if (!orderId) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'orderId wajib diisi' }],
          });
        }
        const order = await getStravaOrderById(orderId);
        if (!order) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Pesanan ${orderId} tidak ditemukan.` }],
          });
        }
        return jsonRpcResult(id, {
          content: [{ type: 'text', text: JSON.stringify(formatDesignOrder(order), null, 2) }],
        });
      }

      // 3. UPDATE ORDER PRODUCTION STATUS
      if (toolName === 'update_order_production_status') {
        const orderId = String(args.orderId || '').trim();
        const status = String(args.status || '').trim() as StravaOrderStatus;
        if (!orderId || !status) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'orderId dan status wajib diisi.' }],
          });
        }
        const current = await getStravaOrderById(orderId);
        if (!current) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Pesanan ${orderId} tidak ditemukan.` }],
          });
        }
        const res = await updateStravaOrderStatus(
          current.id,
          status,
          {
            ...(args.trackingNumber ? { trackingNumber: String(args.trackingNumber).trim() } : {}),
            ...(args.courier ? { shippingCourier: String(args.courier).trim() } : {}),
            production: {
              ...(current.production || {}),
              ...(args.batchName ? { batchName: String(args.batchName).trim() } : {}),
              ...(args.assignedMachine ? { assignedMachine: String(args.assignedMachine).trim() } : {}),
              ...(args.scheduledDate ? { scheduledDate: String(args.scheduledDate).trim() } : {}),
              ...(args.adminNotes
                ? {
                    adminNotes: String(args.adminNotes).trim(),
                    internalAdminNotes: String(args.adminNotes).trim(),
                  }
                : {}),
            },
          },
          true,
          Boolean(args.skipStatusEmail)
        );
        return jsonRpcResult(id, {
          isError: !res.success,
          content: [
            {
              type: 'text',
              text: res.success
                ? `Berhasil update status ${orderId} -> ${status}${args.skipStatusEmail ? ' (tanpa email)' : ' (notifikasi & email terkirim)'}.`
                : `Gagal update: ${res.error}`,
            },
          ],
        });
      }

      // 4. UPDATE ORDER DETAILS (Event Logo, Nama Event, Strava URL, etc.)
      if (toolName === 'update_order_details') {
        const orderId = String(args.orderId || '').trim();
        if (!orderId) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'orderId wajib diisi.' }],
          });
        }
        const current = await getStravaOrderById(orderId);
        if (!current) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Pesanan ${orderId} tidak ditemukan.` }],
          });
        }

        let resolvedEventLogoUrl = args.eventLogoUrl ? String(args.eventLogoUrl).trim() : undefined;
        if (resolvedEventLogoUrl && resolvedEventLogoUrl.startsWith('data:image/')) {
          resolvedEventLogoUrl = await uploadBase64ImageToStorage(
            resolvedEventLogoUrl,
            'event-logos'
          );
        }

        const res = await updateStravaOrderStatus(
          current.id,
          current.status,
          {
            ...(args.courier ? { shippingCourier: String(args.courier).trim() } : {}),
            ...(args.trackingNumber ? { trackingNumber: String(args.trackingNumber).trim() } : {}),
            stravaData: {
              ...(current.stravaData || {
                stravaUrl: '',
                images: [],
                eventName: '',
                eventDate: '',
                distance: '',
                pace: 'Pace',
                duration: '',
              }),
              ...(args.keychainName !== undefined
                ? {
                    keychainName: String(args.keychainName).trim(),
                    engravedText: String(args.keychainName).trim(),
                  }
                : {}),
              ...(args.eventName !== undefined ? { eventName: String(args.eventName).trim() } : {}),
              ...(resolvedEventLogoUrl !== undefined ? { eventLogoUrl: resolvedEventLogoUrl } : {}),
              ...(args.stravaUrl !== undefined ? { stravaUrl: String(args.stravaUrl).trim() } : {}),
              ...(args.pace !== undefined ? { pace: String(args.pace).trim() } : {}),
              ...(args.routeColor !== undefined ? { routeColor: String(args.routeColor).trim() } : {}),
              ...(args.distance !== undefined ? { distance: String(args.distance).trim() } : {}),
              ...(args.duration !== undefined ? { duration: String(args.duration).trim() } : {}),
            },
            production: {
              ...(current.production || {}),
              ...(args.batchName ? { batchName: String(args.batchName).trim() } : {}),
              ...(args.adminNotes
                ? {
                    adminNotes: String(args.adminNotes).trim(),
                    internalAdminNotes: String(args.adminNotes).trim(),
                  }
                : {}),
            },
          },
          true,
          true
        );

        return jsonRpcResult(id, {
          isError: !res.success,
          content: [
            {
              type: 'text',
              text: res.success
                ? JSON.stringify(
                    {
                      success: true,
                      message: `Detail pesanan ${current.orderNumber || current.id} berhasil diperbarui.`,
                      eventLogoUrl: resolvedEventLogoUrl || current.stravaData?.eventLogoUrl || '',
                    },
                    null,
                    2
                  )
                : `Gagal update detail: ${res.error}`,
            },
          ],
        });
      }

      // 5. UPLOAD DESIGN PREVIEW & SEND APPROVAL EMAIL
      if (toolName === 'upload_design_preview') {
        const orderId = String(args.orderId || '').trim();
        let previewUrl = String(args.designPreviewUrl || '').trim();
        const designerNote = String(args.designerNote || '').trim();
        const sendEmail = args.sendEmail !== false;

        if (!orderId || !previewUrl) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'orderId dan designPreviewUrl wajib diisi.' }],
          });
        }

        const current = await getStravaOrderById(orderId);
        if (!current) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Pesanan ${orderId} tidak ditemukan.` }],
          });
        }

        if (previewUrl.startsWith('data:image/')) {
          previewUrl = await uploadBase64ImageToStorage(previewUrl, 'design-previews');
        }

        const now = new Date().toISOString();
        const isRevisionUpdate = current.production?.designApprovalStatus === 'REVISION_REQUESTED';
        const prevThreadMcp = Array.isArray(current.production?.designCommentThread)
          ? current.production.designCommentThread
          : [];
        const mcpCommentId = `cmt-${Date.now()}-mcp`;
        const baseThreadMcp = [
          ...prevThreadMcp,
          {
            id: mcpCommentId,
            sender: 'ADMIN' as const,
            author: 'Admin / MCP',
            message: designerNote || '(Mengirim preview desain tanpa catatan teks)',
            imageUrl: previewUrl,
            sentAt: now,
            emailSent: false,
          },
        ];

        const updateRes = await updateStravaOrderStatus(
          current.id,
          'Data Diterima — Menunggu Konfirmasi Desain',
          {
            production: {
              ...(current.production || {}),
              designPreviewUrl: previewUrl,
              designPreviewNote: designerNote,
              designUploadedAt: now,
              designApprovalStatus: 'PENDING_APPROVAL',
              designCommentThread: baseThreadMcp,
            },
          },
          true,
          true
        );

        if (!updateRes.success) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: updateRes.error || 'Gagal menyimpan preview desain.' }],
          });
        }

        const orderNum = current.orderNumber || current.id;
        await pushCustomerNotification({
          email: current.customer?.email,
          phone: current.customer?.phone,
          orderNumber: orderNum,
          status: 'Data Diterima — Menunggu Konfirmasi Desain',
          customTitle: isRevisionUpdate
            ? 'Revisi Desain Siap Di-Approve!'
            : 'Preview Desain Kamu Sudah Jadi!',
          customMessage: isRevisionUpdate
            ? 'Tim desain sudah mengupload revisi desain terbaru. Cek preview sekarang untuk menyetujui dan mulai cetak 3D.'
            : 'Tim studio sudah mengupload preview desain keychain kamu. Silakan cek & approve agar pesanan langsung masuk tahap produksi 3D.',
        }).catch(() => {});

        let emailResult: { success: boolean; error?: string } = { success: false, error: 'Skipped' };
        const extraCc = Array.isArray(args.ccEmails)
          ? args.ccEmails.map((e: any) => String(e))
          : args.ccEmail
          ? [String(args.ccEmail)]
          : undefined;
        if (sendEmail && current.customer?.email) {
          emailResult = await sendDesignPreviewEmail({
            toEmail: current.customer.email,
            customerName: current.customer.fullName || 'Pelanggan WhereIsIt',
            orderNumber: orderNum,
            itemTitle: `Keychain Custom Strava — ${current.variationName}`,
            designPreviewUrl: previewUrl,
            designerNote: designerNote || undefined,
            isRevisionUpdate,
            ccEmails: extraCc,
            forceAdminCopy: false,
          });
          if (emailResult.success) {
            await updateStravaOrderStatus(
              current.id,
              'Data Diterima — Menunggu Konfirmasi Desain',
              {
                production: {
                  ...(current.production || {}),
                  designPreviewUrl: previewUrl,
                  designPreviewNote: designerNote,
                  designUploadedAt: now,
                  designApprovalStatus: 'PENDING_APPROVAL',
                  designCommentThread: baseThreadMcp.map((c) =>
                    c.id === mcpCommentId ? { ...c, emailSent: true } : c
                  ),
                  designEmailSentAt: now,
                  designEmailSentTo: current.customer.email,
                  designEmailSentCount: Number(current.production?.designEmailSentCount || 0) + 1,
                },
              },
              true,
              true
            ).catch(() => {});
          }
        }

        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  orderNumber: orderNum,
                  designPreviewUrl: previewUrl,
                  emailSent: emailResult.success,
                  emailError: emailResult.error,
                },
                null,
                2
              ),
            },
          ],
        });
      }

      // 6. REQUEST CUSTOMER EDIT DATA
      if (toolName === 'request_customer_edit_data') {
        const orderId = String(args.orderId || '').trim();
        const presetKey = String(args.casePreset || 'strava_private');
        const preset = EDIT_CASE_PRESETS[presetKey] || EDIT_CASE_PRESETS.custom;
        const caseTitle = String(args.customTitle || '').trim() || preset.title;
        const customNote = String(args.customNote || '').trim();
        const markDataIncomplete = args.markDataIncomplete !== false;

        const order = await getStravaOrderById(orderId);
        if (!order) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Pesanan ${orderId} tidak ditemukan.` }],
          });
        }

        const extraCc = Array.isArray(args.ccEmails)
          ? args.ccEmails.map((e: any) => String(e))
          : args.ccEmail
          ? [String(args.ccEmail)]
          : undefined;
        const emailRes = await sendOrderEditRequestEmail({
          toEmail: order.customer?.email || '',
          customerName: order.customer?.fullName || 'Pelanggan WhereIsIt',
          orderNumber: order.orderNumber || order.id,
          itemTitle: `Keychain Custom Strava — ${order.variationName}`,
          caseTitle,
          caseInstruction: preset.instruction,
          customNote,
          ccEmails: extraCc,
          forceAdminCopy: false,
        });

        if (!emailRes.success) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Gagal kirim email Request Edit: ${emailRes.error}` }],
          });
        }

        await pushCustomerNotification({
          email: order.customer?.email,
          phone: order.customer?.phone,
          orderNumber: order.orderNumber || order.id,
          status: markDataIncomplete ? 'Dibayar — Data Belum Lengkap' : order.status,
          customTitle: `Perlu Perbaikan Data: ${caseTitle}`,
          customMessage: customNote || preset.instruction,
        }).catch(() => {});

        const nowIso = new Date().toISOString();
        const prevCount = Number(order.production?.editRequestCount || 0);
        const nextCount = prevCount + 1;
        const prevHistory = Array.isArray(order.production?.editRequestHistory)
          ? order.production.editRequestHistory
          : [];
        const nextHistory = [
          ...prevHistory,
          {
            title: caseTitle,
            note: customNote || undefined,
            sentAt: nowIso,
            to: order.customer?.email || '',
            via: 'MCP',
          },
        ];

        const stamp = new Date().toLocaleDateString('id-ID');
        const noteLine = `[Request Edit #${nextCount} via MCP ${stamp}] ${caseTitle}${customNote ? ` — ${customNote}` : ''}`;
        const existingNotes = order.production?.adminNotes || '';
        const nextNotes = existingNotes ? `${existingNotes}\n${noteLine}` : noteLine;

        await updateStravaOrderStatus(
          order.id,
          markDataIncomplete ? 'Dibayar — Data Belum Lengkap' : order.status,
          {
            production: {
              ...(order.production || {}),
              editRequestCount: nextCount,
              lastEditRequestAt: nowIso,
              lastEditRequestTitle: caseTitle,
              editRequestHistory: nextHistory,
              adminNotes: nextNotes,
              internalAdminNotes: nextNotes,
            },
          },
          true,
          true
        ).catch(() => {});

        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: `Email Request Edit Data ("${caseTitle}") berhasil dikirim ke ${order.customer?.email}!`,
            },
          ],
        });
      }

      // 7. SEND CUSTOMER FOLLOW-UP
      if (toolName === 'send_customer_followup') {
        const orderId = String(args.orderId || '').trim();
        const type = String(args.type || '').toUpperCase();
        const customSubject = String(args.customSubject || '').trim();
        const customMessage = String(args.customMessage || '').trim();

        const order = await getStravaOrderById(orderId);
        if (!order) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Pesanan ${orderId} tidak ditemukan.` }],
          });
        }

        const orderNum = order.orderNumber || order.id;
        const toEmail = order.customer?.email || '';
        const customerName = order.customer?.fullName || 'Pelanggan WhereIsIt';
        const extraCc = Array.isArray(args.ccEmails)
          ? args.ccEmails.map((e: any) => String(e))
          : args.ccEmail
          ? [String(args.ccEmail)]
          : undefined;

        const recordFollowUpMeta = async (label: string) => {
          const nowIso = new Date().toISOString();
          const prevCount = Number(order.production?.followUpCount || 0);
          const nextCount = prevCount + 1;
          const prevHist = Array.isArray(order.production?.followUpHistory)
            ? order.production.followUpHistory
            : [];
          await updateStravaOrderStatus(
            order.id,
            order.status,
            {
              production: {
                ...(order.production || {}),
                followUpCount: nextCount,
                lastFollowUpAt: nowIso,
                lastFollowUpType: type,
                followUpHistory: [
                  ...prevHist,
                  { type, label: `${label} (MCP)`, sentAt: nowIso, to: toEmail },
                ],
              },
            },
            true,
            true
          ).catch(() => {});
          return nextCount;
        };

        if (type === 'PAYMENT_REMINDER') {
          const rawPay = String(order.paymentStatus || '').trim();
          const isPaid =
            rawPay === 'Lunas' ||
            rawPay === 'PAID' ||
            rawPay === 'VERIFIED' ||
            Boolean(order.paymentVerified);
          if (isPaid || order.status === 'Batal') {
            return jsonRpcResult(id, {
              isError: true,
              content: [{ type: 'text', text: 'Pesanan sudah Lunas/Batal, tidak perlu follow-up pembayaran.' }],
            });
          }
          const r = await sendOrderConfirmationEmail({
            toEmail,
            customerName,
            orderNumber: orderNum,
            itemTitle: `Keychain Custom Strava — ${order.variationName}`,
            itemPrice: Number(order.price || 0),
            shippingFee: Number(order.shippingFee || 0),
            total: Number(order.total || order.price || 0),
            paymentStatus: 'PENDING',
            paymentUrl: order.paymentDetails?.paymentUrl,
            ccEmails: extraCc,
            forceAdminCopy: false,
          });
          if (r.success) await recordFollowUpMeta('Follow-up Pembayaran');
          return jsonRpcResult(id, {
            isError: !r.success,
            content: [
              {
                type: 'text',
                text: r.success
                  ? `Follow-up pembayaran berhasil dikirim ke ${toEmail} + salinan ke Admin (#${orderNum}).`
                  : `Gagal kirim follow-up pembayaran: ${r.error}`,
              },
            ],
          });
        }

        if (type === 'DESIGN_APPROVAL_REMINDER') {
          if (!order.production?.designPreviewUrl) {
            return jsonRpcResult(id, {
              isError: true,
              content: [{ type: 'text', text: 'Preview desain belum diupload untuk pesanan ini.' }],
            });
          }
          const r = await sendDesignPreviewEmail({
            toEmail,
            customerName,
            orderNumber: orderNum,
            itemTitle: `Keychain Custom Strava — ${order.variationName}`,
            designPreviewUrl: order.production.designPreviewUrl,
            designerNote:
              customMessage ||
              order.production.designPreviewNote ||
              'Pengingat ramah: preview desain keychain kamu masih menunggu approval agar segera masuk tahap cetak 3D!',
            ccEmails: extraCc,
            forceAdminCopy: false,
          });
          if (r.success) await recordFollowUpMeta('Follow-up Approval Desain');
          return jsonRpcResult(id, {
            isError: !r.success,
            content: [
              {
                type: 'text',
                text: r.success
                  ? `Follow-up approval desain berhasil dikirim ke ${toEmail} + salinan ke Admin (#${orderNum}).`
                  : `Gagal kirim follow-up approval: ${r.error}`,
              },
            ],
          });
        }

        if (type === 'EVENT_LOGO_INVITE') {
          const token = createOrderRevisionToken(orderNum, toEmail);
          const reviseUrl = `${SITE_URL}/preorder/keychain-strava/revise?orderId=${encodeURIComponent(orderNum)}&token=${encodeURIComponent(token)}&title=${encodeURIComponent('Upload Logo Event')}`;
          const r = await sendFeatureUpdateEmail({
            toEmail,
            customerName,
            orderNumber: orderNum,
            subject: `Upload Logo Event untuk Keychain #${orderNum} — WhereIsIt Studio`,
            headline: 'Kamu Sekarang Bisa Tambahkan Logo Event di Keychain Kamu!',
            highlights: [
              'Upload Logo Event / Komunitas (PNG transparan / SVG / JPG resolusi tinggi) agar desain keychain kamu makin personal.',
              customMessage || 'Klik tombol di bawah untuk langsung upload logo event tanpa perlu isi ulang data lainnya.',
            ],
            ctaLabel: 'Upload Logo Event Sekarang',
            ctaUrl: reviseUrl,
            secondaryUrl: `${SITE_URL}/account`,
            ccEmails: extraCc,
            forceAdminCopy: false,
          });
          if (r.success) await recordFollowUpMeta('Undangan Upload Logo Event');
          return jsonRpcResult(id, {
            isError: !r.success,
            content: [
              {
                type: 'text',
                text: r.success
                  ? `Undangan upload Logo Event berhasil dikirim ke ${toEmail} + salinan ke Admin (#${orderNum}).`
                  : `Gagal kirim undangan Logo Event: ${r.error}`,
              },
            ],
          });
        }

        // CUSTOM_MESSAGE
        if (!customMessage) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'customMessage wajib diisi untuk CUSTOM_MESSAGE.' }],
          });
        }
        const r = await sendFeatureUpdateEmail({
          toEmail,
          customerName,
          orderNumber: orderNum,
          subject: customSubject || `Update Pesanan #${orderNum} — WhereIsIt Studio`,
          headline: customSubject || `Info Pesanan #${orderNum}`,
          introText: customMessage,
          highlights: [],
          ctaLabel: 'Buka Dashboard Pesanan Saya',
          ctaUrl: `${SITE_URL}/account`,
          ccEmails: extraCc,
          forceAdminCopy: false,
        });
        if (r.success) await recordFollowUpMeta(customSubject || 'Follow-up Custom');
        await pushCustomerNotification({
          email: toEmail,
          phone: order.customer?.phone,
          orderNumber: orderNum,
          status: order.status,
          customTitle: customSubject || `Pesan dari WhereIsIt Studio`,
          customMessage,
        }).catch(() => {});
        return jsonRpcResult(id, {
          isError: !r.success,
          content: [
            {
              type: 'text',
              text: r.success
                ? `Pesan follow-up berhasil dikirim ke ${toEmail} (#${orderNum}).`
                : `Gagal kirim pesan: ${r.error}`,
            },
          ],
        });
      }

      // 8. BROADCAST FEATURE UPDATE
      if (toolName === 'broadcast_feature_update') {
        const cfg = await getEmailNotificationConfig();
        if (!cfg.apiKey) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'API Key email belum dikonfigurasi.' }],
          });
        }
        const targetAudience = String(args.targetAudience || 'MISSING_EVENT_LOGO').toUpperCase();
        const subject = String(args.subject || '').trim();
        const headline = String(args.headline || '').trim();
        const highlights = Array.isArray(args.highlights)
          ? args.highlights.map((x: any) => String(x).trim()).filter(Boolean)
          : [];
        const ctaLabel = String(args.ctaLabel || 'Buka Dashboard Pesanan').trim();
        const ctaMode = String(args.ctaMode || 'REVISE_LOGO');

        if (targetAudience === 'TEST') {
          const testEmail = String(args.testEmail || '').trim();
          if (!testEmail) {
            return jsonRpcResult(id, {
              isError: true,
              content: [{ type: 'text', text: 'testEmail wajib diisi untuk targetAudience TEST.' }],
            });
          }
          const r = await sendFeatureUpdateEmail(
            {
              toEmail: testEmail,
              customerName: 'Admin Preview',
              subject: `[PREVIEW] ${subject}`,
              headline,
              highlights,
              ctaLabel,
              ctaUrl: `${SITE_URL}/account`,
            },
            { ...cfg, enabled: true }
          );
          return jsonRpcResult(id, {
            isError: !r.success,
            content: [
              {
                type: 'text',
                text: r.success
                  ? `Preview broadcast terkirim ke ${testEmail}.`
                  : `Gagal kirim preview: ${r.error}`,
              },
            ],
          });
        }

        const stravaOrders = await getStravaOrders();
        const validEmail = (e?: string) =>
          Boolean(e && e.includes('@') && !e.endsWith('@whereisit.studio') && !e.endsWith('@manual.order'));

        let sent = 0;
        let failed = 0;
        const seen = new Set<string>();
        for (const o of stravaOrders) {
          if (o.isExample || o.status === 'Batal' || !validEmail(o.customer?.email)) continue;
          if (
            (targetAudience === 'MISSING_EVENT_LOGO' || targetAudience === 'ACTIVE_STRAVA') &&
            ['Selesai', 'Dikirim'].includes(o.status)
          ) {
            continue;
          }
          if (targetAudience === 'MISSING_EVENT_LOGO' && o.stravaData?.eventLogoUrl) continue;
          const em = o.customer.email.trim().toLowerCase();
          if (targetAudience === 'ALL_BUYERS' && seen.has(em)) continue;
          seen.add(em);

          const orderNum = o.orderNumber || o.id;
          const token = createOrderRevisionToken(orderNum, o.customer.email);
          const reviseUrl = `${SITE_URL}/preorder/keychain-strava/revise?orderId=${encodeURIComponent(orderNum)}&token=${encodeURIComponent(token)}&title=${encodeURIComponent('Upload Logo Event')}`;

          const r = await sendFeatureUpdateEmail(
            {
              toEmail: o.customer.email,
              customerName: o.customer.fullName || 'Pelanggan WhereIsIt',
              orderNumber: orderNum,
              subject,
              headline,
              highlights,
              ctaLabel,
              ctaUrl: ctaMode === 'REVISE_LOGO' ? reviseUrl : `${SITE_URL}/account`,
              secondaryUrl: ctaMode === 'REVISE_LOGO' ? `${SITE_URL}/account` : undefined,
              forceAdminCopy: false,
            },
            { ...cfg, enabled: true }
          );
          if (r.success) sent++;
          else failed++;
        }

        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ success: true, targetAudience, sent, failed }, null, 2),
            },
          ],
        });
      }

      // 9. GET EMAIL DELIVERY LOGS
      if (toolName === 'get_email_delivery_logs') {
        const limit = Math.min(100, Math.max(1, Number(args.limit || 25)));
        const orderNumber = String(args.orderNumber || '').trim().toLowerCase();
        const allLogs = await getEmailLogs();
        const filtered = orderNumber
          ? allLogs.filter((l) => String(l.orderNumber || '').toLowerCase().includes(orderNumber))
          : allLogs;
        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                { count: filtered.length, logs: filtered.slice(0, limit) },
                null,
                2
              ),
            },
          ],
        });
      }

      // 9b. ADD CUSTOM REQUEST (e.g. Muse tracking WhatsApp conversation)
      if (toolName === 'add_order_custom_request') {
        const orderId = String(args.orderId || '').trim();
        const text = String(args.text || '').trim();
        const rawSource = String(args.source || 'WHATSAPP_MCP').toUpperCase();
        const source: 'WHATSAPP_MCP' | 'CUSTOMER' | 'ADMIN' =
          rawSource === 'CUSTOMER' || rawSource === 'ADMIN' ? rawSource : 'WHATSAPP_MCP';
        const author = String(args.author || (source === 'WHATSAPP_MCP' ? 'Muse (WhatsApp)' : 'Studio')).trim();

        if (!orderId || !text) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'orderId dan text wajib diisi.' }],
          });
        }
        const current = await getStravaOrderById(orderId);
        if (!current) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Pesanan ${orderId} tidak ditemukan.` }],
          });
        }

        const prevList = Array.isArray(current.production?.customRequests)
          ? current.production.customRequests
          : [];
        const newEntry = {
          id: `req-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          text,
          source,
          author,
          createdAt: new Date().toISOString(),
        };
        const nextList = [newEntry, ...prevList];

        const res = await updateStravaOrderStatus(
          current.id,
          current.status,
          {
            production: {
              ...(current.production || {}),
              customRequests: nextList,
            },
          },
          true,
          true
        );

        return jsonRpcResult(id, {
          isError: !res.success,
          content: [
            {
              type: 'text',
              text: res.success
                ? JSON.stringify(
                    {
                      success: true,
                      orderNumber: current.orderNumber || current.id,
                      added: newEntry,
                      totalCustomRequests: nextList.length,
                    },
                    null,
                    2
                  )
                : `Gagal menambahkan custom request: ${res.error}`,
            },
          ],
        });
      }

      // 10. GET STUDIO SUMMARY
      if (toolName === 'get_studio_summary') {
        const [stravaOrders, storeOrders] = await Promise.all([
          getStravaOrders(),
          getOrders(),
        ]);
        const realStrava = stravaOrders
          .filter((o) => !o.isExample && !String(o.id || '').includes('EXAMPLE'))
          .map(formatDesignOrder);
        const paidStrava = realStrava.filter((o) => o.paymentStatus === 'Lunas');
        const needsDesign = paidStrava.filter((o) =>
          ['Dibayar — Data Belum Lengkap', 'Proses Desain', 'Data Diterima — Menunggu Konfirmasi Desain'].includes(
            o.productionStatus
          )
        );
        const waitingApproval = paidStrava.filter(
          (o) => o.designApproval.status === 'PENDING_APPROVAL'
        );
        const revisionRequested = paidStrava.filter(
          (o) => o.designApproval.status === 'REVISION_REQUESTED'
        );
        const missingEventLogo = paidStrava.filter(
          (o) =>
            !['Selesai', 'Dikirim', 'Batal'].includes(o.productionStatus) &&
            !o.designSpecs.eventLogoUrl
        );
        const inPrint = paidStrava.filter((o) =>
          ['Desain Dikonfirmasi', 'Antri Produksi', 'Produksi', 'QC / Finishing', 'Packing', 'Siap Kirim'].includes(
            o.productionStatus
          )
        );
        const shipped = paidStrava.filter((o) => o.productionStatus === 'Dikirim');
        const completed = paidStrava.filter((o) => o.productionStatus === 'Selesai');
        const pendingStrava = realStrava.filter((o) => o.paymentStatus === 'Belum Bayar');

        const variantBreakdown: Record<string, number> = {};
        for (const o of paidStrava) {
          const v = o.variationName || 'Lainnya';
          variantBreakdown[v] = (variantBreakdown[v] || 0) + 1;
        }

        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  stravaPreOrders: {
                    paidTotal: paidStrava.length,
                    needsDesign: needsDesign.length,
                    waitingApproval: waitingApproval.length,
                    revisionRequested: revisionRequested.length,
                    missingEventLogo: missingEventLogo.length,
                    readyOrPrinting: inPrint.length,
                    shipped: shipped.length,
                    completed: completed.length,
                    pendingPayment: pendingStrava.length,
                  },
                  variantBreakdown,
                  storeOrdersCount: storeOrders.length,
                },
                null,
                2
              ),
            },
          ],
        });
      }

      return jsonRpcError(id, -32601, `Unknown tool: ${toolName}`);
    } catch (err: any) {
      return jsonRpcResult(id, {
        isError: true,
        content: [{ type: 'text', text: err?.message || 'Tool execution error' }],
      });
    }
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
