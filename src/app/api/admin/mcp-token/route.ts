import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import crypto from 'crypto';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

const MCP_TOOLS = [
  'list_design_orders',
  'get_order_design_brief',
  'update_order_production_status',
  'get_studio_summary',
];

function maskToken(token: string): string {
  if (!token) return '';
  if (token.length <= 12) return '********';
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

// Same session check as /api/admin/supabase: the admin layout sets
// cookie `whereisit_admin_session=authenticated` after login.
async function requireAdmin() {
  const cookieStore = await cookies();
  const session = cookieStore.get('whereisit_admin_session');
  return Boolean(verifyAdminSessionToken(session?.value));
}

async function readSupabaseToken(): Promise<{
  token: string | null;
  createdAt: string | null;
}> {
  const supabase = await getResolvedSupabaseServerClient();
  if (!supabase) return { token: null, createdAt: null };
  const { data } = await supabase
    .from('store_settings')
    .select('data')
    .eq('id', 'mcp_config')
    .maybeSingle();
  const token = data?.data?.token ? String(data.data.token) : null;
  const createdAt = data?.data?.createdAt ? String(data.data.createdAt) : null;
  return { token, createdAt };
}

async function createSupabaseToken(): Promise<{
  token: string;
  createdAt: string;
}> {
  const supabase = await getResolvedSupabaseServerClient();
  if (!supabase) {
    throw new Error('Supabase belum terkonfigurasi');
  }
  const token = `wsi_mcp_${crypto.randomBytes(20).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const { error } = await supabase.from('store_settings').upsert(
    {
      id: 'mcp_config',
      data: { token, createdAt, updatedAt: createdAt },
      updated_at: createdAt,
    },
    { onConflict: 'id' }
  );
  if (error) throw new Error(error.message || 'Gagal menyimpan token MCP');
  return { token, createdAt };
}

// GET: show the effective MCP token (Supabase only).
// If WHEREISIT_MCP_TOKEN is set in Vercel env, the MCP server in
// src/app/api/mcp/route.ts uses that env token first and ignores the
// Supabase token, so this endpoint reports that instead of returning
// a Supabase token that would not work. The owner confirmed on
// 9 Dec 2026 that the Vercel env has no WHEREISIT_MCP_TOKEN, so the
// normal path is the Supabase token below.
export async function GET() {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin session required' },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    const envTokenSet = Boolean(process.env.WHEREISIT_MCP_TOKEN?.trim());
    if (envTokenSet) {
      return NextResponse.json(
        {
          success: true,
          source: 'vercel-env',
          token: null,
          tokenMasked: null,
          endpoint: '/api/mcp',
          serverName: 'whereisit-orders-mcp',
          tools: MCP_TOOLS,
          message:
            'Token MCP berasal dari env Vercel WHEREISIT_MCP_TOKEN. Token Supabase diabaikan server selama env ini ada. Ubah token di Vercel, bukan dari halaman ini.',
        },
        { headers: NO_CACHE_HEADERS }
      );
    }

    let { token, createdAt } = await readSupabaseToken();
    let created = false;
    if (!token) {
      // Same behaviour as the MCP server itself: the first read
      // creates the token so there is always one to show/copy.
      const made = await createSupabaseToken();
      token = made.token;
      createdAt = made.createdAt;
      created = true;
    }

    return NextResponse.json(
      {
        success: true,
        source: 'supabase',
        token,
        tokenMasked: maskToken(token),
        endpoint: '/api/mcp',
        serverName: 'whereisit-orders-mcp',
        tools: MCP_TOOLS,
        createdAt,
        created,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error: any) {
    console.error('Error fetching MCP token:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memuat token MCP' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// POST: regenerate the Supabase MCP token. The old token stops
// working immediately. Refused while a Vercel env token is set,
// because the env token would keep taking precedence.
export async function POST() {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin session required' },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    if (process.env.WHEREISIT_MCP_TOKEN?.trim()) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Token MCP berasal dari env Vercel WHEREISIT_MCP_TOKEN. Hapus env itu dulu di Vercel kalau mau pakai token Supabase.',
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const { token, createdAt } = await createSupabaseToken();
    return NextResponse.json(
      {
        success: true,
        source: 'supabase',
        token,
        tokenMasked: maskToken(token),
        endpoint: '/api/mcp',
        serverName: 'whereisit-orders-mcp',
        tools: MCP_TOOLS,
        createdAt,
        created: true,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error: any) {
    console.error('Error regenerating MCP token:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal membuat token MCP baru' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
