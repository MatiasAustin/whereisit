import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { getStoredSupabaseConfig, SupabaseConfigData } from './storage';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export const SUPABASE_CONFIG_COOKIE = 'whereisit_supabase_cfg';

function sanitizeCredential(val?: string | null): string {
  if (!val) return '';
  const cleaned = val.trim().replace(/^["']|["']$/g, '').trim();
  if (
    !cleaned ||
    cleaned.includes('your-project') ||
    cleaned.includes('your-anon-key') ||
    cleaned.includes('your-service-role-key') ||
    cleaned.startsWith('your_') ||
    cleaned.startsWith('your-')
  ) {
    return '';
  }
  return cleaned;
}

export function encodeSupabaseCookie(cfg: SupabaseConfigData): string {
  return Buffer.from(
    JSON.stringify({
      url: sanitizeCredential(cfg.url),
      anonKey: sanitizeCredential(cfg.anonKey),
      serviceRoleKey: sanitizeCredential(cfg.serviceRoleKey),
    }),
    'utf-8'
  ).toString('base64url');
}

export function decodeSupabaseCookie(raw?: string | null): SupabaseConfigData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf-8'));
    if (parsed && typeof parsed === 'object') {
      return {
        url: sanitizeCredential(parsed.url),
        anonKey: sanitizeCredential(parsed.anonKey),
        serviceRoleKey: sanitizeCredential(parsed.serviceRoleKey),
      };
    }
  } catch {
    // Ignore malformed cookie
  }
  return null;
}

async function readCookieSupabaseConfig(): Promise<SupabaseConfigData | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SUPABASE_CONFIG_COOKIE)?.value;
    return decodeSupabaseCookie(raw);
  } catch {
    // Outside request context (e.g. build time)
    return null;
  }
}

export function getActiveSupabaseCredentials(cookieOverride?: SupabaseConfigData | null) {
  let storedUrl = '';
  let storedServiceKey = '';
  let storedAnonKey = '';

  try {
    const stored = getStoredSupabaseConfig();
    storedUrl = sanitizeCredential(stored.url);
    storedServiceKey = sanitizeCredential(stored.serviceRoleKey);
    storedAnonKey = sanitizeCredential(stored.anonKey);
  } catch {
    // Fall back to cookie / env
  }

  const cookieUrl = sanitizeCredential(cookieOverride?.url);
  const cookieServiceKey = sanitizeCredential(cookieOverride?.serviceRoleKey);
  const cookieAnonKey = sanitizeCredential(cookieOverride?.anonKey);

  const envUrl = sanitizeCredential(
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || ''
  );
  const envServiceKey = sanitizeCredential(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  const envAnonKey = sanitizeCredential(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''
  );

  const url = storedUrl || cookieUrl || envUrl;
  const serviceRoleKey = storedServiceKey || cookieServiceKey || envServiceKey;
  const anonKey = storedAnonKey || cookieAnonKey || envAnonKey;
  const key = serviceRoleKey || anonKey;

  const isConfigured = Boolean(url && key);
  const source: 'dashboard' | 'env' | 'none' =
    storedUrl || cookieUrl ? 'dashboard' : envUrl ? 'env' : 'none';

  return {
    url,
    key,
    anonKey,
    serviceRoleKey,
    usingServiceRole: Boolean(serviceRoleKey),
    isConfigured,
    source,
  };
}

export async function resolveSupabaseCredentials() {
  const cookieCfg = await readCookieSupabaseConfig();
  return getActiveSupabaseCredentials(cookieCfg);
}

export const isSupabaseServerConfigured = Boolean(
  sanitizeCredential(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL) &&
    (sanitizeCredential(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
      sanitizeCredential(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
      sanitizeCredential(process.env.SUPABASE_ANON_KEY))
);

// Server-side Supabase client for Route Handlers and Server Actions
export function getSupabaseServerClient(cookieOverride?: SupabaseConfigData | null): SupabaseClient | null {
  const { url, key, isConfigured } = getActiveSupabaseCredentials(cookieOverride);
  if (!isConfigured) return null;

  const cacheId = `${url}::${key}`;
  if (cachedClient && cachedKey === cacheId) {
    return cachedClient;
  }

  try {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKey = cacheId;
    return cachedClient;
  } catch (err) {
    console.warn('Failed to initialize Supabase client:', err);
    return null;
  }
}

export async function getResolvedSupabaseServerClient(): Promise<SupabaseClient | null> {
  const cookieCfg = await readCookieSupabaseConfig();
  return getSupabaseServerClient(cookieCfg);
}

export function formatSupabaseWriteError(table: string, error: any): string {
  const code = error?.code || '';
  const msg = error?.message || String(error || 'Unknown Supabase error');

  if (code === '42501' || msg.toLowerCase().includes('row-level security')) {
    return `Akses ditolak oleh Supabase RLS pada tabel "${table}" (kode 42501). Tambahkan SUPABASE_SERVICE_ROLE_KEY di Settings > Database / Environment Variables, atau jalankan ulang SQL Fix RLS di halaman Database.`;
  }
  if (code === '42P01' || (msg.toLowerCase().includes('relation') && msg.toLowerCase().includes('does not exist'))) {
    return `Tabel "${table}" belum dibuat di project Supabase Anda. Buka Settings > Database dan jalankan SQL Schema di Supabase SQL Editor.`;
  }
  if (msg.toLowerCase().includes('invalid api key') || msg.toLowerCase().includes('jwt')) {
    return `API Key Supabase tidak valid untuk tabel "${table}". Periksa kembali Anon Key / Service Role Key di Settings > Database atau Vercel Environment Variables.`;
  }
  return `Gagal menyimpan ke Supabase (${table}): ${msg}`;
}

export interface TableStatus {
  name: string;
  exists: boolean;
  count: number;
  error?: string;
}

export async function testSupabaseConnection(
  overrideUrl?: string,
  overrideKey?: string
): Promise<{
  connected: boolean;
  url: string;
  tables: TableStatus[];
  error?: string;
}> {
  const creds = await resolveSupabaseCredentials();
  const targetUrl = overrideUrl?.trim() || creds.url;
  const targetKey = overrideKey?.trim() || creds.key;

  if (!targetUrl || !targetKey) {
    return {
      connected: false,
      url: targetUrl || '',
      tables: [],
      error: 'Supabase URL dan API Key belum diisi.',
    };
  }

  let client: SupabaseClient;
  try {
    client = createClient(targetUrl, targetKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (err: any) {
    return {
      connected: false,
      url: targetUrl,
      tables: [],
      error: err.message || 'URL atau Key tidak valid',
    };
  }

  const tableNames = [
    'products',
    'collections',
    'store_settings',
    'customers',
    'orders',
    'draft_orders',
    'abandoned_checkouts',
    'custom_design_inquiries',
    'custom_character_inquiries',
    'product_reviews',
    'journal_articles',
    'discounts',
    'subscribers',
    'strava_orders',
    'notify_list',
  ];

  // Fast connection probe with 3-second timeout
  try {
    const probePromise = client.from('products').select('*', { count: 'exact', head: true });
    const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((_, reject) =>
      setTimeout(() => reject(new Error('Koneksi timeout setelah 3 detik. Pastikan Project URL benar.')), 3000)
    );
    await Promise.race([probePromise, timeoutPromise]);
  } catch (probeErr: any) {
    return {
      connected: false,
      url: targetUrl,
      tables: [],
      error: probeErr.message || 'Gagal terhubung ke host Supabase',
    };
  }

  // Probe succeeded (Postgres responded), now check all tables in parallel
  const tableChecks = await Promise.all(
    tableNames.map(async (name) => {
      try {
        const { count, error } = await client
          .from(name)
          .select('*', { count: 'exact', head: true });
        if (error) {
          return { name, exists: false, count: 0, error: error.message };
        }
        return { name, exists: true, count: count || 0 };
      } catch (e: any) {
        return { name, exists: false, count: 0, error: e.message };
      }
    })
  );

  const atLeastOneSuccess = tableChecks.some((t) => t.exists);
  const firstErr = tableChecks.find((t) => t.error)?.error || '';
  const isInvalidKey =
    firstErr.toLowerCase().includes('invalid api key') ||
    firstErr.toLowerCase().includes('jwt');

  return {
    connected: atLeastOneSuccess,
    url: targetUrl,
    tables: tableChecks,
    error: atLeastOneSuccess
      ? undefined
      : isInvalidKey
      ? `API Key Supabase ditolak (${firstErr}). Pastikan Anon Key / Service Role Key sesuai dengan project URL.`
      : 'Koneksi berhasil tetapi tabel belum dibuat (jalankan SQL schema).',
  };
}
