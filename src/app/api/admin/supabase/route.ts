import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import {
  resolveSupabaseCredentials,
  testSupabaseConnection,
  SUPABASE_CONFIG_COOKIE,
  encodeSupabaseCookie,
} from '@/lib/supabaseServer';
import {
  getStoredSupabaseConfig,
  saveStoredSupabaseConfig,
} from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 10) return '********';
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('whereisit_admin_session');
    if (!verifyAdminSessionToken(session?.value)) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const creds = await resolveSupabaseCredentials();
    const stored = getStoredSupabaseConfig();
    const hasCookieConfig = Boolean(cookieStore.get(SUPABASE_CONFIG_COOKIE)?.value);
    const health = await testSupabaseConnection(creds.url, creds.key);

    return NextResponse.json({
      success: true,
      config: {
        url: creds.url,
        anonKeyMasked: maskKey(creds.anonKey),
        serviceRoleKeyMasked: maskKey(creds.serviceRoleKey),
        hasStoredConfig: Boolean(stored.url || hasCookieConfig),
        hasAnonKey: Boolean(creds.anonKey),
        hasServiceRoleKey: Boolean(creds.serviceRoleKey),
        usingServiceRole: creds.usingServiceRole,
        isConfigured: creds.isConfigured,
        source: creds.source,
        updatedAt: stored.updatedAt || null,
      },
      health,
    });
  } catch (error: any) {
    console.error('Error fetching supabase settings:', error);
    return NextResponse.json({ success: false, error: error.message || 'Gagal memuat konfigurasi Supabase' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('whereisit_admin_session');
    if (!verifyAdminSessionToken(session?.value)) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const body = await request.json();
    const { url, anonKey, serviceRoleKey, clearStored } = body;

    // Reset to .env defaults if requested
    if (clearStored) {
      saveStoredSupabaseConfig({ url: '', anonKey: '', serviceRoleKey: '' });
      const res = NextResponse.json({
        success: true,
        message: 'Konfigurasi runtime telah direset ke nilai environment variables (.env)',
      });
      res.cookies.set({
        name: SUPABASE_CONFIG_COOKIE,
        value: '',
        path: '/',
        httpOnly: true,
        maxAge: 0,
      });
      return res;
    }

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ success: false, error: 'Supabase Project URL wajib diisi' }, { status: 400 });
    }

    const cleanUrl = url.trim().replace(/\/+$/, '');
    if (!cleanUrl.startsWith('https://')) {
      return NextResponse.json({ success: false, error: 'Supabase URL harus diawali dengan https://' }, { status: 400 });
    }

    const currentCreds = await resolveSupabaseCredentials();
    const newAnonKey = (anonKey !== undefined && anonKey !== '') ? anonKey.trim() : currentCreds.anonKey;
    const newServiceKey = (serviceRoleKey !== undefined && serviceRoleKey !== '') ? serviceRoleKey.trim() : currentCreds.serviceRoleKey;

    if (!newAnonKey && !newServiceKey) {
      return NextResponse.json({ success: false, error: 'Minimal Anon Key atau Service Role Key harus diisi' }, { status: 400 });
    }

    // Test connection with new credentials before saving
    const testResult = await testSupabaseConnection(cleanUrl, newServiceKey || newAnonKey);

    // Save to runtime file storage (persists on disk in local dev & warm lambda)
    saveStoredSupabaseConfig({
      url: cleanUrl,
      anonKey: newAnonKey,
      serviceRoleKey: newServiceKey,
    });

    const response = NextResponse.json({
      success: true,
      message: testResult.connected
        ? 'Koneksi Supabase berhasil disimpan dan aktif!'
        : 'Konfigurasi disimpan. Catatan: Jalankan SQL schema jika tabel belum dibuat di Supabase.',
      health: testResult,
    });

    // Also persist in httpOnly admin cookie so all serverless Vercel Lambdas share the config immediately
    response.cookies.set({
      name: SUPABASE_CONFIG_COOKIE,
      value: encodeSupabaseCookie({
        url: cleanUrl,
        anonKey: newAnonKey,
        serviceRoleKey: newServiceKey,
      }),
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return response;
  } catch (error: any) {
    console.error('Error updating supabase settings:', error);
    return NextResponse.json({ success: false, error: error.message || 'Gagal menyimpan konfigurasi Supabase' }, { status: 500 });
  }
}
