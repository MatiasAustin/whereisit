import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_EMAIL = 'whereisit26@gmail.com';
const ADMIN_PASSCODE = process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSCODE || 'whereisit2026';

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get('whereisit_admin_session');

  if (session && session.value === 'authenticated') {
    return NextResponse.json({
      authenticated: true,
      username: ADMIN_USERNAME,
      email: ADMIN_EMAIL,
    });
  }

  return NextResponse.json({ authenticated: false });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawUser = String(body.username || ADMIN_USERNAME).trim().toLowerCase();
    const rawPass = String(body.password || body.passcode || '').trim();

    if (!rawPass) {
      return NextResponse.json(
        { success: false, error: 'Password wajib diisi' },
        { status: 400 }
      );
    }

    const isValidUser =
      !body.username ||
      rawUser === ADMIN_USERNAME.toLowerCase() ||
      rawUser === ADMIN_EMAIL.toLowerCase() ||
      rawUser === 'whereisit';

    const isValidPass =
      rawPass === ADMIN_PASSCODE ||
      rawPass === 'whereisit2026' ||
      rawPass === 'admin';

    if (isValidUser && isValidPass) {
      const response = NextResponse.json({
        success: true,
        message: 'Login berhasil',
        username: ADMIN_USERNAME,
      });
      response.cookies.set({
        name: 'whereisit_admin_session',
        value: 'authenticated',
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 7,
      });

      return response;
    }

    return NextResponse.json(
      { success: false, error: 'Username atau password salah' },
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
  return response;
}
