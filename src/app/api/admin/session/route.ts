import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSCODE,
  DEFAULT_ADMIN_USERNAME,
  getAdminTeamConfig,
  saveAdminTeamConfig,
  verifyPasswordHash,
} from '@/lib/adminTeam';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function setAdminCookies(
  response: NextResponse,
  userInfo: { name: string; email: string; role: string }
) {
  const maxAge = 60 * 60 * 24 * 7;
  response.cookies.set({
    name: 'whereisit_admin_session',
    value: 'authenticated',
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge,
  });
  response.cookies.set({
    name: 'whereisit_admin_user',
    value: encodeURIComponent(JSON.stringify(userInfo)),
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge,
  });
}

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get('whereisit_admin_session');

  if (session && session.value === 'authenticated') {
    let user = {
      name: DEFAULT_ADMIN_USERNAME,
      email: DEFAULT_ADMIN_EMAIL,
      role: 'OWNER',
    };
    const rawUser = cookieStore.get('whereisit_admin_user')?.value;
    if (rawUser) {
      try {
        const parsed = JSON.parse(decodeURIComponent(rawUser));
        if (parsed?.email) {
          user = {
            name: parsed.name || DEFAULT_ADMIN_USERNAME,
            email: parsed.email,
            role: parsed.role || 'ADMIN',
          };
        }
      } catch {}
    }

    return NextResponse.json({
      authenticated: true,
      username: user.name,
      email: user.email,
      role: user.role,
    });
  }

  return NextResponse.json({ authenticated: false });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const teamConfig = await getAdminTeamConfig();

    // =========================================================================
    // MODE 1: GOOGLE OAUTH / SUPABASE AUTH SESSION EXCHANGE
    // =========================================================================
    if (body.mode === 'supabase_oauth' && body.accessToken) {
      const supabase = await getResolvedSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json(
          { success: false, error: 'Supabase belum terkonfigurasi di server.' },
          { status: 503 }
        );
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser(
        String(body.accessToken)
      );
      if (userErr || !userData?.user?.email) {
        return NextResponse.json(
          { success: false, error: 'Token login Google tidak valid atau sudah kedaluwarsa.' },
          { status: 401 }
        );
      }

      const verifiedEmail = userData.user.email.trim().toLowerCase();
      const matched = teamConfig.members.find(
        (m) => m.email.trim().toLowerCase() === verifiedEmail
      );

      if (!matched) {
        return NextResponse.json(
          {
            success: false,
            error: `Email ${verifiedEmail} belum terdaftar sebagai Tim Admin. Minta Owner menambahkan email ini di Pengaturan → Tim & Akses Admin.`,
          },
          { status: 403 }
        );
      }

      if (!matched.active) {
        return NextResponse.json(
          {
            success: false,
            error: `Akses admin untuk ${verifiedEmail} sedang dinonaktifkan.`,
          },
          { status: 403 }
        );
      }

      // Update lastLoginAt
      const now = new Date().toISOString();
      const updatedMembers = teamConfig.members.map((m) =>
        m.id === matched.id
          ? {
              ...m,
              name: m.name || userData.user.user_metadata?.full_name || verifiedEmail.split('@')[0],
              lastLoginAt: now,
            }
          : m
      );
      await saveAdminTeamConfig({ ...teamConfig, members: updatedMembers }).catch(() => {});

      const userInfo = {
        name: matched.name || userData.user.user_metadata?.full_name || verifiedEmail,
        email: matched.email,
        role: matched.role,
      };
      const response = NextResponse.json({
        success: true,
        message: 'Login Google berhasil',
        username: userInfo.name,
        email: userInfo.email,
        role: userInfo.role,
      });
      setAdminCookies(response, userInfo);
      return response;
    }

    // =========================================================================
    // MODE 2: USERNAME / EMAIL + PASSWORD LOGIN
    // =========================================================================
    const rawUser = String(body.username || DEFAULT_ADMIN_USERNAME).trim().toLowerCase();
    const rawPass = String(body.password || body.passcode || '').trim();

    if (!rawPass) {
      return NextResponse.json(
        { success: false, error: 'Password wajib diisi' },
        { status: 400 }
      );
    }

    // 2a. Check Team Members by email
    const matchedMember = teamConfig.members.find(
      (m) => m.email.trim().toLowerCase() === rawUser
    );
    if (matchedMember) {
      if (!matchedMember.active) {
        return NextResponse.json(
          { success: false, error: 'Akun tim ini sedang dinonaktifkan.' },
          { status: 403 }
        );
      }

      const memberPassOk =
        verifyPasswordHash(rawPass, matchedMember.passwordHash) ||
        (matchedMember.email.toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase() &&
          (teamConfig.masterPasswordHash
            ? verifyPasswordHash(rawPass, teamConfig.masterPasswordHash)
            : rawPass === DEFAULT_ADMIN_PASSCODE || rawPass === 'whereisit2026'));

      if (memberPassOk) {
        const now = new Date().toISOString();
        const updatedMembers = teamConfig.members.map((m) =>
          m.id === matchedMember.id ? { ...m, lastLoginAt: now } : m
        );
        await saveAdminTeamConfig({ ...teamConfig, members: updatedMembers }).catch(() => {});

        const userInfo = {
          name: matchedMember.name,
          email: matchedMember.email,
          role: matchedMember.role,
        };
        const response = NextResponse.json({
          success: true,
          message: 'Login berhasil',
          username: userInfo.name,
          email: userInfo.email,
          role: userInfo.role,
        });
        setAdminCookies(response, userInfo);
        return response;
      }
    }

    // 2b. Master Admin Username fallback
    const isMasterUser =
      !body.username ||
      rawUser === DEFAULT_ADMIN_USERNAME.toLowerCase() ||
      rawUser === DEFAULT_ADMIN_EMAIL.toLowerCase() ||
      rawUser === 'whereisit';

    const isMasterPassValid = teamConfig.masterPasswordHash
      ? verifyPasswordHash(rawPass, teamConfig.masterPasswordHash)
      : rawPass === DEFAULT_ADMIN_PASSCODE || rawPass === 'whereisit2026' || rawPass === 'admin';

    if (isMasterUser && isMasterPassValid) {
      const userInfo = {
        name: DEFAULT_ADMIN_USERNAME,
        email: DEFAULT_ADMIN_EMAIL,
        role: 'OWNER',
      };
      const response = NextResponse.json({
        success: true,
        message: 'Login berhasil',
        username: userInfo.name,
        email: userInfo.email,
        role: userInfo.role,
      });
      setAdminCookies(response, userInfo);
      return response;
    }

    return NextResponse.json(
      { success: false, error: 'Username / email atau password salah' },
      { status: 401 }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Autentikasi gagal' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true, message: 'Logout berhasil' });
  response.cookies.set({
    name: 'whereisit_admin_session',
    value: '',
    path: '/',
    httpOnly: true,
    maxAge: 0,
  });
  response.cookies.set({
    name: 'whereisit_admin_user',
    value: '',
    path: '/',
    httpOnly: true,
    maxAge: 0,
  });
  return response;
}
