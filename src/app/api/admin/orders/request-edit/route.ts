import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import { getStravaOrderById, updateStravaOrderStatus } from '@/lib/storage';
import { sendOrderEditRequestEmail } from '@/lib/orderEmail';
import { pushCustomerNotification } from '@/lib/customerNotifications';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    if (!verifyAdminSessionToken(cookieStore.get('whereisit_admin_session')?.value)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const orderId = String(body.orderId || '').trim();
    const caseTitle = String(body.caseTitle || '').trim();
    const caseInstruction = String(body.caseInstruction || '').trim();
    const customNote = String(body.customNote || '').trim();
    const markDataIncomplete = Boolean(body.markDataIncomplete);

    if (!orderId || !caseTitle || !caseInstruction) {
      return NextResponse.json(
        { success: false, error: 'Order ID, jenis kendala, dan instruksi wajib diisi.' },
        { status: 400 }
      );
    }

    const order = await getStravaOrderById(orderId);
    if (!order) {
      return NextResponse.json(
        { success: false, error: `Pesanan ${orderId} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const customerEmail = order.customer?.email || '';
    const emailRes = await sendOrderEditRequestEmail({
      toEmail: customerEmail,
      customerName: order.customer?.fullName || 'Pelanggan WhereIsIt',
      orderNumber: order.orderNumber || order.id,
      itemTitle: `Keychain Custom Strava — ${order.variationName}`,
      caseTitle,
      caseInstruction,
      customNote,
    });

    if (!emailRes.success) {
      return NextResponse.json(
        { success: false, error: emailRes.error || 'Gagal mengirim email ke customer.' },
        { status: 400 }
      );
    }

    // Push in-app notification on customer dashboard
    await pushCustomerNotification({
      email: order.customer?.email,
      phone: order.customer?.phone,
      orderNumber: order.orderNumber || order.id,
      status: markDataIncomplete ? 'Dibayar — Data Belum Lengkap' : order.status,
      customTitle: `Perlu Perbaikan Data: ${caseTitle}`,
      customMessage: customNote || caseInstruction,
    }).catch(() => {});

    // Record note in admin notes & structured editRequestHistory
    const nowIso = new Date().toISOString();
    const prevCount = Number(order.production?.editRequestCount || 0);
    const nextCount = prevCount + 1;
    const prevHistory = Array.isArray(order.production?.editRequestHistory)
      ? order.production.editRequestHistory
      : [];
    const nextHistory = [
      ...prevHistory,
      {
        title: caseTitle,
        note: customNote || undefined,
        sentAt: nowIso,
        to: customerEmail,
        via: 'Admin Dashboard',
      },
    ];

    const stamp = new Date().toLocaleDateString('id-ID');
    const noteLine = `[Request Edit #${nextCount} ${stamp}] ${caseTitle}${customNote ? ` — ${customNote}` : ''}`;
    const existingNotes = order.production?.adminNotes || '';
    const nextNotes = existingNotes ? `${existingNotes}\n${noteLine}` : noteLine;

    await updateStravaOrderStatus(
      order.id,
      markDataIncomplete ? 'Dibayar — Data Belum Lengkap' : order.status,
      {
        total: order.total,
        shippingFee: order.shippingFee,
        production: {
          ...(order.production || {}),
          editRequestCount: nextCount,
          lastEditRequestAt: nowIso,
          lastEditRequestTitle: caseTitle,
          editRequestHistory: nextHistory,
          adminNotes: nextNotes,
          internalAdminNotes: nextNotes,
        },
      },
      true,
      true // skipStatusEmail: jangan kirim email "Pembayaran Diterima!" dobel
    ).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `Email Request Edit #${nextCount} ("${caseTitle}") berhasil dikirim ke ${customerEmail}!`,
      editRequestCount: nextCount,
      lastEditRequestAt: nowIso,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal mengirim request edit' },
      { status: 500 }
    );
  }
}
