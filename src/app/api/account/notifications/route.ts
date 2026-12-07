import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getCustomerAccounts, verifyUserSessionToken } from '@/lib/customerAuth';
import {
  getNotificationsForUser,
  markNotificationsReadForUser,
} from '@/lib/customerNotifications';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const cookieStore = await cookies();
    const payload = verifyUserSessionToken(cookieStore.get('whereisit_user_session')?.value);
    if (!payload) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const accounts = await getCustomerAccounts();
    const fresh = accounts.find(
      (a) => a.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
    );
    const items = await getNotificationsForUser(payload.email, fresh?.phone || payload.phone);
    const unreadCount = items.filter((n) => !n.read).length;

    return NextResponse.json({
      success: true,
      data: { items, unreadCount },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memuat notifikasi' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const cookieStore = await cookies();
    const payload = verifyUserSessionToken(cookieStore.get('whereisit_user_session')?.value);
    if (!payload) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const accounts = await getCustomerAccounts();
    const fresh = accounts.find(
      (a) => a.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
    );

    await markNotificationsReadForUser(
      payload.email,
      fresh?.phone || payload.phone,
      body.notificationId ? String(body.notificationId) : undefined
    );

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memperbarui notifikasi' },
      { status: 500 }
    );
  }
}
