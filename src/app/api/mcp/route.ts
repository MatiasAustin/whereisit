import { NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  getOrders,
  getStravaOrders,
  getStravaOrderById,
  updateStravaOrderStatus,
} from '@/lib/storage';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';
import { StravaOrderStatus, StravaPreOrder } from '@/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MCP_PROTOCOL_VERSION = '2025-03-26';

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

function parseNotes(notes?: string) {
  const raw = String(notes || '').trim();
  let stravaUrl = '';
  let keychainName = '';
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
  return { stravaUrl, keychainName, pace, routeColor };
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

  return {
    orderId: o.id,
    orderNumber: o.orderNumber || o.id,
    createdAt: o.createdAt,
    paymentStatus: o.status === 'Batal' || rawPay === 'Batal' ? 'Batal' : isPaid ? 'Lunas' : 'Belum Bayar',
    productionStatus: o.status,
    customerName: o.customer?.fullName || '',
    city: o.customer?.city || '',
    variationId: o.variationId,
    variationName: o.variationName,
    qty: Number(o.qty ?? o.paymentDetails?.qty ?? 1),
    dimensionsMm: { width: 60, height: 110 },
    cardSpec: cardType,
    designSpecs: {
      keychainText: o.stravaData?.keychainName || o.stravaData?.engravedText || parsed.keychainName || o.customer?.fullName || '',
      stravaUrl: o.stravaData?.stravaUrl || parsed.stravaUrl || '',
      metricDisplay: o.stravaData?.pace || parsed.pace || 'Pace',
      routeColor: o.stravaData?.routeColor || parsed.routeColor || 'Orange',
      eventName: o.stravaData?.eventName || '',
      distance: o.stravaData?.distance || '',
      duration: o.stravaData?.duration || '',
    },
    financials: {
      itemPrice: Number(o.price || 0),
      shippingFee: Number(o.shippingFee || 0),
      totalPaid: Number(o.total || o.price || 0),
    },
    rawFormNotes: o.customer?.notes || '',
  };
}

const TOOLS = [
  {
    name: 'list_design_orders',
    description:
      'List WhereIsIt custom 3D Strava Keychain Pre-Orders with complete 3D design specs (keychain text, Strava link, route color, Pace/EG, dimensions 60x110mm, and card slot type). Defaults to paid orders needing design/production.',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          enum: ['NEEDS_DESIGN', 'ALL_PAID', 'IN_PRODUCTION', 'PENDING', 'ALL'],
          description: 'Filter orders by stage. Defaults to ALL_PAID.',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of orders to return (default 20).',
        },
      },
    },
  },
  {
    name: 'get_order_design_brief',
    description:
      'Get the full 3D design brief for a specific WhereIsIt order ID (e.g. WSI-20261204-9EZN) so you can build the 3D keychain design in Blender/CAD.',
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
      'Update the production status of a WhereIsIt Strava Pre-Order (and automatically notify the customer on their dashboard & email).',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order ID to update' },
        status: {
          type: 'string',
          enum: [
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
        courier: { type: 'string', description: 'Optional courier name (e.g. JNE, J&T)' },
        adminNotes: { type: 'string', description: 'Optional internal studio note' },
      },
      required: ['orderId', 'status'],
    },
  },
  {
    name: 'get_studio_summary',
    description: 'Get a real-time summary of WhereIsIt paid orders, pending orders, and orders waiting for 3D design/printing.',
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
    version: '1.0.0',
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

  // Notifications have no id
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
        version: '1.0.0',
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
      if (toolName === 'list_design_orders') {
        const filter = String(args.filter || 'ALL_PAID').toUpperCase();
        const limit = Math.min(50, Math.max(1, Number(args.limit || 20)));
        const all = (await getStravaOrders()).filter(
          (o) => !o.isExample && !String(o.id || '').includes('EXAMPLE')
        );
        const formatted = all.map(formatDesignOrder);

        const filtered = formatted.filter((o) => {
          if (filter === 'ALL') return true;
          if (filter === 'PENDING') return o.paymentStatus === 'Belum Bayar';
          if (filter === 'ALL_PAID') return o.paymentStatus === 'Lunas';
          if (filter === 'NEEDS_DESIGN')
            return (
              o.paymentStatus === 'Lunas' &&
              ['Dibayar — Data Belum Lengkap', 'Proses Desain', 'Data Diterima — Menunggu Konfirmasi Desain'].includes(
                o.productionStatus
              )
            );
          if (filter === 'IN_PRODUCTION')
            return (
              o.paymentStatus === 'Lunas' &&
              ['Desain Dikonfirmasi', 'Antri Produksi', 'Produksi', 'QC / Finishing', 'Packing'].includes(
                o.productionStatus
              )
            );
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

      if (toolName === 'update_order_production_status') {
        const orderId = String(args.orderId || '').trim();
        const status = String(args.status || '').trim() as StravaOrderStatus;
        if (!orderId || !status) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: 'text', text: 'orderId dan status wajib diisi.' }],
          });
        }
        const res = await updateStravaOrderStatus(
          orderId,
          status,
          {
            ...(args.trackingNumber ? { trackingNumber: String(args.trackingNumber).trim() } : {}),
            ...(args.courier ? { shippingCourier: String(args.courier).trim() } : {}),
            ...(args.adminNotes
              ? { production: { adminNotes: String(args.adminNotes).trim() } }
              : {}),
          },
          true
        );
        return jsonRpcResult(id, {
          isError: !res.success,
          content: [
            {
              type: 'text',
              text: res.success
                ? `Berhasil update status ${orderId} -> ${status} (notifikasi user & email terkirim).`
                : `Gagal update: ${res.error}`,
            },
          ],
        });
      }

      if (toolName === 'get_studio_summary') {
        const [stravaOrders, storeOrders] = await Promise.all([
          getStravaOrders(),
          getOrders(),
        ]);
        const realStrava = stravaOrders.filter((o) => !o.isExample).map(formatDesignOrder);
        const paidStrava = realStrava.filter((o) => o.paymentStatus === 'Lunas');
        const needsDesign = paidStrava.filter((o) =>
          ['Dibayar — Data Belum Lengkap', 'Data Diterima — Menunggu Konfirmasi Desain'].includes(
            o.productionStatus
          )
        );
        const inPrint = paidStrava.filter((o) =>
          ['Desain Dikonfirmasi', 'Antri Produksi', 'Produksi'].includes(o.productionStatus)
        );
        const pendingStrava = realStrava.filter((o) => o.paymentStatus === 'Belum Bayar');

        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  stravaPreOrders: {
                    paidTotal: paidStrava.length,
                    needs3DDesign: needsDesign.length,
                    readyOrPrinting: inPrint.length,
                    pendingPayment: pendingStrava.length,
                  },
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
