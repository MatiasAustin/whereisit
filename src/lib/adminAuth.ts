import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const ADMIN_SESSION_COOKIE = 'whereisit_admin_session';
export const ADMIN_USER_COOKIE = 'whereisit_admin_user';

export interface AdminSessionPayload {
  name: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

function getAdminSigningSecret(): string {
  const secret =
    process.env.ADMIN_SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.WHEREISIT_MCP_TOKEN ||
    'whereisit-studio-admin-local-dev-secret-v2';
  return crypto.createHash('sha256').update(`wsi-admin-v2:${secret}`).digest('hex');
}

export function createAdminSessionToken(user: {
  name: string;
  email: string;
  role: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    name: String(user.name || 'Admin Studio'),
    email: String(user.email || '').trim().toLowerCase(),
    role: String(user.role || 'ADMIN'),
    iat: now,
    exp: now + 60 * 60 * 24 * 7, // 7 days
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAdminSigningSecret())
    .update(encoded)
    .digest('base64url');

  return `v2.${encoded}.${sig}`;
}

export function verifyAdminSessionToken(token?: string | null): AdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  // Strictly reject legacy static 'authenticated' cookie value
  if (!token.startsWith('v2.')) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAdminSigningSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!parsed || !parsed.email || typeof parsed.exp !== 'number') return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAuthenticatedAdminUser(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(raw);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const user = await getAuthenticatedAdminUser();
  return Boolean(user);
}

export function setSignedAdminCookies(
  response: NextResponse,
  userInfo: { name: string; email: string; role: string }
): void {
  const maxAge = 60 * 60 * 24 * 7;
  const isProd = process.env.NODE_ENV === 'production';
  const signedToken = createAdminSessionToken(userInfo);

  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: signedToken,
    path: '/',
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge,
  });
  response.cookies.set({
    name: ADMIN_USER_COOKIE,
    value: encodeURIComponent(JSON.stringify(userInfo)),
    path: '/',
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge,
  });
}

export function clearAdminCookies(response: NextResponse): void {
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: '',
    path: '/',
    httpOnly: true,
    maxAge: 0,
  });
  response.cookies.set({
    name: ADMIN_USER_COOKIE,
    value: '',
    path: '/',
    httpOnly: true,
    maxAge: 0,
  });
}
