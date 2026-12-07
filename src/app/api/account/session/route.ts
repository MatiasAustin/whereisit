import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import crypto from 'crypto';
import {
  createUserSessionToken,
  CustomerAccount,
  getCustomerAccounts,
  saveCustomerAccounts,
  verifyUserSessionToken,
} from '@/lib/customerAuth';
import {
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSCODE,
  DEFAULT_ADMIN_USERNAME,
  getAdminTeamConfig,
  hashPassword,
  verifyPasswordHash,
} from '@/lib/adminTeam';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function attachSessionCookies(
  response: NextResponse,
  user: { id: string; name: string; email: string; phone?: string },
  adminRole?: string | null
) {
  const maxAge = 60 * 60 * 24 * 14;
  response.cookies.set({
    name: 'whereisit_user_session',
    value: createUserSessionToken(user),
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge,
  });

  if (adminRole) {
    response.cookies.set({
      name: 'whereisit_admin_session',
      value: 'authenticated',
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7,
    });
    response.cookies.set({
      name: 'whereisit_admin_user',
      value: encodeURIComponent(
        JSON.stringify({ name: user.name, email: user.email, role: adminRole })
      ),
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7,
    });
  }
}

export async function GET() {
  const cookieStore = await cookies();
  const userToken = cookieStore.get('whereisit_user_session')?.value;
  const payload = verifyUserSessionToken(userToken);

  if (!payload) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  const [accounts, teamConfig] = await Promise.all([
    getCustomerAccounts(),
    getAdminTeamConfig(),
  ]);
  const fresh = accounts.find(
    (a) => a.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
  );
  const adminMatch = teamConfig.members.find(
    (m) => m.email.trim().toLowerCase() === payload.email.trim().toLowerCase() && m.active
  );

  return NextResponse.json({
    authenticated: true,
    user: {
      id: fresh?.id || payload.id,
      name: fresh?.name || payload.name,
      email: payload.email,
      phone: fresh?.phone || payload.phone || '',
      isAdmin: Boolean(adminMatch),
      role: adminMatch ? adminMatch.role : 'USER',
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const mode = String(body.mode || 'login');
    const teamConfig = await getAdminTeamConfig();

    // =========================================================================
    // MODE 1: GOOGLE OAUTH VIA SUPABASE AUTH (WORKS FOR BOTH USER & ADMIN!)
    // =========================================================================
    if (mode === 'supabase_oauth' && body.accessToken) {
      const supabase = await getResolvedSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json(
          { success: false, error: 'Supabase Auth belum terkonfigurasi.' },
          { status: 503 }
        );
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser(
        String(body.accessToken)
      );
      if (userErr || !userData?.user?.email) {
        return NextResponse.json(
          { success: false, error: 'Sesi Google tidak valid atau kedaluwarsa.' },
          { status: 401 }
        );
      }

      const email = userData.user.email.trim().toLowerCase();
      const googleName =
        userData.user.user_metadata?.full_name ||
        userData.user.user_metadata?.name ||
        email.split('@')[0];

      const accounts = await getCustomerAccounts();
      const now = new Date().toISOString();
      let account = accounts.find((a) => a.email.trim().toLowerCase() === email);

      if (!account) {
        account = {
          id: `usr-${crypto.randomBytes(5).toString('hex')}`,
          name: googleName,
          email,
          phone: '',
          authProvider: 'google',
          createdAt: now,
          lastLoginAt: now,
        };
        await saveCustomerAccounts([...accounts, account]);
      } else {
        account = { ...account, lastLoginAt: now };
        await saveCustomerAccounts(
          accounts.map((a) => (a.id === account!.id ? account! : a))
        ).catch(() => {});
      }

      const adminMatch = teamConfig.members.find(
        (m) => m.email.trim().toLowerCase() === email && m.active
      );

      const response = NextResponse.json({
        success: true,
        user: {
          id: account.id,
          name: account.name,
          email: account.email,
          phone: account.phone || '',
          isAdmin: Boolean(adminMatch),
          role: adminMatch ? adminMatch.role : 'USER',
        },
        redirectTo: adminMatch ? '/admin' : '/account',
      });

      attachSessionCookies(
        response,
        {
          id: account.id,
          name: account.name,
          email: account.email,
          phone: account.phone,
        },
        adminMatch ? adminMatch.role : null
      );
      return response;
    }

    // =========================================================================
    // MODE 2: REGISTER NEW CUSTOMER ACCOUNT
    // =========================================================================
    if (mode === 'register') {
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '').trim();

      if (!name || !email || !email.includes('@')) {
        return NextResponse.json(
          { success: false, error: 'Nama dan alamat email valid wajib diisi.' },
          { status: 400 }
        );
      }
      if (password.length < 6) {
        return NextResponse.json(
          { success: false, error: 'Password minimal 6 karakter.' },
          { status: 400 }
        );
      }

      const accounts = await getCustomerAccounts();
      const existingIdx = accounts.findIndex((a) => a.email.trim().toLowerCase() === email);
      const existingAcc = existingIdx >= 0 ? accounts[existingIdx] : null;

      if (existingAcc && existingAcc.passwordHash) {
        return NextResponse.json(
          { success: false, error: 'Email ini sudah terdaftar. Silakan langsung masuk.' },
          { status: 409 }
        );
      }

      const now = new Date().toISOString();
      const newAcc: CustomerAccount = existingAcc
        ? {
            ...existingAcc,
            name: name || existingAcc.name,
            phone: phone || existingAcc.phone || '',
            passwordHash: hashPassword(password),
            lastLoginAt: now,
          }
        : {
            id: `usr-${crypto.randomBytes(5).toString('hex')}`,
            name,
            email,
            phone,
            passwordHash: hashPassword(password),
            authProvider: 'email',
            createdAt: now,
            lastLoginAt: now,
          };

      const nextList =
        existingIdx >= 0
          ? accounts.map((a, i) => (i === existingIdx ? newAcc : a))
          : [...accounts, newAcc];
      await saveCustomerAccounts(nextList);

      const adminMatch = teamConfig.members.find(
        (m) => m.email.trim().toLowerCase() === email && m.active
      );

      const response = NextResponse.json({
        success: true,
        user: {
          id: newAcc.id,
          name: newAcc.name,
          email: newAcc.email,
          phone: newAcc.phone || '',
          isAdmin: Boolean(adminMatch),
          role: adminMatch ? adminMatch.role : 'USER',
        },
        redirectTo: '/account',
      });

      attachSessionCookies(
        response,
        { id: newAcc.id, name: newAcc.name, email: newAcc.email, phone: newAcc.phone },
        adminMatch ? adminMatch.role : null
      );
      return response;
    }

    // =========================================================================
    // MODE 3: EMAIL / USERNAME + PASSWORD LOGIN (UNIFIED USER & ADMIN)
    // =========================================================================
    const identifier = String(body.email || body.username || '').trim().toLowerCase();
    const password = String(body.password || '').trim();

    if (!identifier || !password) {
      return NextResponse.json(
        { success: false, error: 'Email dan password wajib diisi.' },
        { status: 400 }
      );
    }

    // 3a. Check Customer Accounts
    const accounts = await getCustomerAccounts();
    const custAcc = accounts.find((a) => a.email.trim().toLowerCase() === identifier);
    if (custAcc && !custAcc.passwordHash) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Email kamu sudah otomatis terdaftar dari pesanan! Klik "Lanjutkan dengan Google" di atas, atau buka tab "Daftar Akun" untuk membuat password.',
        },
        { status: 401 }
      );
    }
    if (custAcc && verifyPasswordHash(password, custAcc.passwordHash)) {
      const adminMatch = teamConfig.members.find(
        (m) => m.email.trim().toLowerCase() === identifier && m.active
      );
      const response = NextResponse.json({
        success: true,
        user: {
          id: custAcc.id,
          name: custAcc.name,
          email: custAcc.email,
          phone: custAcc.phone || '',
          isAdmin: Boolean(adminMatch),
          role: adminMatch ? adminMatch.role : 'USER',
        },
        redirectTo: adminMatch ? '/admin' : '/account',
      });
      attachSessionCookies(
        response,
        { id: custAcc.id, name: custAcc.name, email: custAcc.email, phone: custAcc.phone },
        adminMatch ? adminMatch.role : null
      );
      return response;
    }

    // 3b. Check Admin Team Members or Master Admin
    const adminMember = teamConfig.members.find(
      (m) => m.email.trim().toLowerCase() === identifier && m.active
    );
    const isMasterLogin =
      (identifier === DEFAULT_ADMIN_USERNAME.toLowerCase() ||
        identifier === DEFAULT_ADMIN_EMAIL.toLowerCase()) &&
      (teamConfig.masterPasswordHash
        ? verifyPasswordHash(password, teamConfig.masterPasswordHash)
        : password === DEFAULT_ADMIN_PASSCODE || password === 'whereisit2026');

    const isTeamPassOk =
      adminMember && verifyPasswordHash(password, adminMember.passwordHash);

    if (isTeamPassOk || isMasterLogin) {
      const name = adminMember?.name || 'Owner WhereIsIt';
      const email = adminMember?.email || DEFAULT_ADMIN_EMAIL;
      const role = adminMember?.role || 'OWNER';
      const id = adminMember?.id || 'owner-primary';

      const response = NextResponse.json({
        success: true,
        user: {
          id,
          name,
          email,
          phone: '',
          isAdmin: true,
          role,
        },
        redirectTo: '/admin',
      });
      attachSessionCookies(response, { id, name, email }, role);
      return response;
    }

    return NextResponse.json(
      { success: false, error: 'Email atau password salah.' },
      { status: 401 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Autentikasi gagal.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const payload = verifyUserSessionToken(cookieStore.get('whereisit_user_session')?.value);
  if (!payload) {
    return NextResponse.json({ success: false, error: 'Silakan login terlebih dahulu.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const nextName = String(body.name || payload.name).trim();
    const nextPhone = String(body.phone || '').trim();
    const newPassword = String(body.newPassword || '').trim();

    if (newPassword && newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password baru minimal 6 karakter.' },
        { status: 400 }
      );
    }

    const accounts = await getCustomerAccounts();
    const idx = accounts.findIndex(
      (a) => a.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
    );

    const updatedAccount: CustomerAccount =
      idx >= 0
        ? {
            ...accounts[idx],
            name: nextName || accounts[idx].name,
            phone: nextPhone,
            ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
          }
        : {
            id: payload.id,
            name: nextName || payload.name,
            email: payload.email,
            phone: nextPhone,
            ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
            authProvider: 'email',
            createdAt: new Date().toISOString(),
          };

    const nextList =
      idx >= 0 ? accounts.map((a, i) => (i === idx ? updatedAccount : a)) : [...accounts, updatedAccount];
    await saveCustomerAccounts(nextList);

    const response = NextResponse.json({
      success: true,
      user: {
        id: updatedAccount.id,
        name: updatedAccount.name,
        email: updatedAccount.email,
        phone: updatedAccount.phone || '',
      },
    });
    attachSessionCookies(response, {
      id: updatedAccount.id,
      name: updatedAccount.name,
      email: updatedAccount.email,
      phone: updatedAccount.phone,
    });
    return response;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memperbarui profil.' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true, message: 'Logout berhasil' });
  response.cookies.set({
    name: 'whereisit_user_session',
    value: '',
    path: '/',
    httpOnly: true,
    maxAge: 0,
  });
  return response;
}
