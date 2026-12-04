import crypto from 'crypto';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export type AdminRole = 'OWNER' | 'ADMIN' | 'STAFF';

export interface AdminTeamMember {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  passwordHash?: string;
  notes?: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface AdminTeamConfig {
  members: AdminTeamMember[];
  masterPasswordHash?: string;
  updatedAt: string;
}

export const DEFAULT_ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
export const DEFAULT_ADMIN_EMAIL = 'whereisit26@gmail.com';
export const DEFAULT_ADMIN_PASSCODE =
  process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSCODE || 'whereisit2026';

const DEFAULT_TEAM_CONFIG: AdminTeamConfig = {
  members: [
    {
      id: 'owner-primary',
      name: 'Owner WhereIsIt',
      email: DEFAULT_ADMIN_EMAIL,
      role: 'OWNER',
      active: true,
      notes: 'Akun utama studio',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  updatedAt: new Date().toISOString(),
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export async function getAdminTeamConfig(): Promise<AdminTeamConfig> {
  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('store_settings')
        .select('data')
        .eq('id', 'admin_team')
        .maybeSingle();

      if (!error && data?.data) {
        const parsed = data.data as Partial<AdminTeamConfig>;
        const members = Array.isArray(parsed.members) && parsed.members.length > 0
          ? parsed.members
          : DEFAULT_TEAM_CONFIG.members;
        return {
          members,
          masterPasswordHash: parsed.masterPasswordHash,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    } catch {}
  }

  return { ...DEFAULT_TEAM_CONFIG, members: [...DEFAULT_TEAM_CONFIG.members] };
}

export async function saveAdminTeamConfig(config: AdminTeamConfig): Promise<AdminTeamConfig> {
  const updated: AdminTeamConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };

  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.from('store_settings').upsert(
      {
        id: 'admin_team',
        data: updated,
        updated_at: updated.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw new Error(error.message || 'Gagal menyimpan data tim admin ke Supabase');
    }
  }

  return updated;
}

export function sanitizeMemberForClient(m: AdminTeamMember) {
  return {
    id: m.id,
    name: m.name,
    email: m.email,
    role: m.role,
    active: m.active,
    hasPassword: Boolean(m.passwordHash),
    notes: m.notes || '',
    lastLoginAt: m.lastLoginAt || null,
    createdAt: m.createdAt,
  };
}
