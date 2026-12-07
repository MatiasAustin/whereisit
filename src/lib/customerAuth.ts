import crypto from 'crypto';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  passwordHash?: string;
  authProvider: 'email' | 'google';
  createdAt: string;
  lastLoginAt?: string;
}

interface CustomerAccountsStore {
  accounts: CustomerAccount[];
  updatedAt: string;
}

const SESSION_SECRET =
  process.env.USER_SESSION_SECRET ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'whereisit-customer-session-key-2026';

export interface UserSessionPayload {
  id: string;
  name: string;
  email: string;
  phone?: string;
  exp: number;
}

export function createUserSessionToken(payload: Omit<UserSessionPayload, 'exp'>): string {
  const full: UserSessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  };
  const data = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyUserSessionToken(token?: string): UserSessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  try {
    const expected = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(data)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as UserSessionPayload;
    if (!parsed?.email || !parsed?.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function normalizePhoneDigits(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return '0' + digits.slice(2);
  if (digits.startsWith('8')) return '0' + digits;
  return digits;
}

export async function getCustomerAccounts(): Promise<CustomerAccount[]> {
  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('store_settings')
        .select('data')
        .eq('id', 'customer_accounts')
        .maybeSingle();
      if (!error && data?.data) {
        const parsed = data.data as Partial<CustomerAccountsStore>;
        if (Array.isArray(parsed.accounts)) {
          return parsed.accounts;
        }
      }
    } catch {}
  }
  return [];
}

export async function saveCustomerAccounts(accounts: CustomerAccount[]): Promise<CustomerAccount[]> {
  const now = new Date().toISOString();
  const store: CustomerAccountsStore = {
    accounts,
    updatedAt: now,
  };
  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.from('store_settings').upsert(
      {
        id: 'customer_accounts',
        data: store,
        updated_at: now,
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw new Error(error.message || 'Gagal menyimpan akun pelanggan ke Supabase');
    }
  }
  return accounts;
}

export async function ensureCustomerAccountFromOrder(input: {
  name?: string;
  email?: string;
  phone?: string;
}): Promise<CustomerAccount | null> {
  const email = String(input.email || '').trim().toLowerCase();
  if (!email || !email.includes('@') || email.endsWith('@whereisit.studio') || email.endsWith('@manual.order')) {
    return null;
  }

  try {
    const accounts = await getCustomerAccounts();
    const existingIdx = accounts.findIndex((a) => a.email.trim().toLowerCase() === email);
    const cleanName = String(input.name || '').trim() || email.split('@')[0];
    const cleanPhone = String(input.phone || '').trim();

    if (existingIdx >= 0) {
      const existing = accounts[existingIdx];
      // Enrich phone or name if missing
      if ((!existing.phone && cleanPhone) || (!existing.name && cleanName)) {
        const updated: CustomerAccount = {
          ...existing,
          name: existing.name || cleanName,
          phone: existing.phone || cleanPhone,
        };
        const next = accounts.map((a, i) => (i === existingIdx ? updated : a));
        await saveCustomerAccounts(next);
        return updated;
      }
      return existing;
    }

    const created: CustomerAccount = {
      id: `usr-${crypto.randomBytes(5).toString('hex')}`,
      name: cleanName,
      email,
      phone: cleanPhone,
      authProvider: 'google',
      createdAt: new Date().toISOString(),
    };
    await saveCustomerAccounts([...accounts, created]);
    return created;
  } catch {
    return null;
  }
}
