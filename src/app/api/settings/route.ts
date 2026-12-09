import { NextResponse } from 'next/server';
import { getStoreSettings, updateStoreSettings } from '@/lib/storage';
import { resolveSupabaseCredentials } from '@/lib/supabaseServer';
import { isAdminAuthenticated } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  'Pragma': 'no-cache',
  'Expires': '0',
};

export async function GET() {
  try {
    const [settings, creds] = await Promise.all([
      getStoreSettings(),
      resolveSupabaseCredentials(),
    ]);
    return NextResponse.json(
      {
        success: true,
        data: settings,
        supabaseConnected: creds.isConfigured,
        supabaseUrl: creds.url || null,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch settings' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function PUT(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin session required' },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }
    const body = await request.json();
    const creds = await resolveSupabaseCredentials();
    const updated = await updateStoreSettings(body);
    return NextResponse.json(
      {
        success: true,
        data: updated,
        supabaseSaved: creds.isConfigured,
        supabaseUrl: creds.url || null,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error: any) {
    console.error('PUT /api/settings error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menyimpan pengaturan ke database' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
