import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import { getStravaOrderById, updateStravaOrderStatus } from '@/lib/storage';
import {
  createOrderRevisionToken,
  sendDesignPreviewEmail,
  sendFeatureUpdateEmail,
  sendOrderConfirmationEmail,
} from '@/lib/orderEmail';
import { pushCustomerNotification } from '@/lib/customerNotifications';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.whereisitofc.store';

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    if (!verifyAdminSessionToken(cookieStore.get('whereisit_admin_session')?.value)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const orderId = String(body.orderId || '').trim();
    const type = String(body.type || 'PAYMENT_REMINDER').toUpperCase();
    const customSubject = String(body.customSubject || '').trim();
    const customMessage = String(body.customMessage || '').trim();

    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Order ID wajib diisi.' }, { status: 400 });
    }

    const order = await getStravaOrderById(orderId);
    if (!order) {
      return NextResponse.json({ success: false, error: `Pesanan ${orderId} tidak ditemukan.` }, { status: 404 });
    }

    const orderNum = order.orderNumber || order.id;
    const toEmail = order.customer?.email || '';
    const customerName = order.customer?.fullName || 'Pelanggan WhereIsIt';

    let emailRes: { success: boolean; error?: string } = { success: false, error: 'Tipe follow-up tidak valid' };
    let logLabel = 'Follow-up';

    if (type === 'PAYMENT_REMINDER') {
      logLabel = 'Follow-up Pembayaran';
      emailRes = await sendOrderConfirmationEmail({
        toEmail,
        customerName,
        orderNumber: orderNum,
        itemTitle: `Keychain Custom Strava — ${order.variationName}`,
        itemPrice: Number(order.price || 0),
        shippingFee: Number(order.shippingFee || 0),
        total: Number(order.total || order.price || 0),
        paymentStatus: 'PENDING',
        paymentUrl: order.paymentDetails?.paymentUrl,
      });

      if (emailRes.success) {
        await pushCustomerNotification({
          email: toEmail,
          phone: order.customer?.phone,
          orderNumber: orderNum,
          status: order.status,
          customTitle: 'Pengingat Pembayaran Pesanan',
          customMessage:
            customMessage ||
            `Pesanan #${orderNum} kamu masih menunggu pembayaran agar bisa segera masuk antrian desain 3D.`,
        }).catch(() => {});
      }
    } else if (type === 'DESIGN_APPROVAL_REMINDER') {
      logLabel = 'Follow-up Approval Desain';
      if (!order.production?.designPreviewUrl) {
        return NextResponse.json(
          { success: false, error: 'Preview desain belum diupload untuk pesanan ini.' },
          { status: 400 }
        );
      }
      emailRes = await sendDesignPreviewEmail({
        toEmail,
        customerName,
        orderNumber: orderNum,
        itemTitle: `Keychain Custom Strava — ${order.variationName}`,
        designPreviewUrl: order.production.designPreviewUrl,
        designerNote:
          customMessage ||
          order.production.designPreviewNote ||
          'Pengingat ramah: preview desain keychain kamu masih menunggu approval agar segera masuk tahap cetak 3D!',
      });
    } else if (type === 'EVENT_LOGO_INVITE') {
      logLabel = 'Undangan Upload Logo Event';
      const token = createOrderRevisionToken(orderNum, toEmail);
      const reviseUrl = `${SITE_URL}/preorder/keychain-strava/revise?orderId=${encodeURIComponent(orderNum)}&token=${encodeURIComponent(token)}&title=${encodeURIComponent('Upload Logo Event')}`;
      emailRes = await sendFeatureUpdateEmail({
        toEmail,
        customerName,
        orderNumber: orderNum,
        subject: `Upload Logo Event untuk Keychain #${orderNum} — WhereIsIt Studio`,
        headline: 'Tambahkan Logo Event ke Keychain Custom Kamu!',
        highlights: [
          'Upload Logo Event / Komunitas (PNG transparan / SVG / JPG resolusi tinggi) agar hasil cetak makin personal.',
          customMessage || 'Klik tombol di bawah untuk langsung upload logo event tanpa isi ulang data lainnya.',
        ],
        ctaLabel: 'Upload Logo Event Sekarang',
        ctaUrl: reviseUrl,
        secondaryUrl: `${SITE_URL}/account`,
      });
    } else {
      logLabel = customSubject || 'Follow-up Custom';
      if (!customMessage) {
        return NextResponse.json(
          { success: false, error: 'Pesan follow-up wajib diisi.' },
          { status: 400 }
        );
      }
      emailRes = await sendFeatureUpdateEmail({
        toEmail,
        customerName,
        orderNumber: orderNum,
        subject: customSubject || `Info Pesanan #${orderNum} — WhereIsIt Studio`,
        headline: customSubject || `Halo ${customerName}, ada info untuk pesanan #${orderNum}`,
        introText: customMessage,
        highlights: [],
        ctaLabel: 'Buka Dashboard Pesanan Saya',
        ctaUrl: `${SITE_URL}/account`,
      });

      if (emailRes.success) {
        await pushCustomerNotification({
          email: toEmail,
          phone: order.customer?.phone,
          orderNumber: orderNum,
          status: order.status,
          customTitle: customSubject || 'Pesan dari WhereIsIt Studio',
          customMessage,
        }).catch(() => {});
      }
    }

    if (!emailRes.success) {
      return NextResponse.json(
        { success: false, error: emailRes.error || 'Gagal mengirim email follow-up.' },
        { status: 400 }
      );
    }

    // Record follow-up timestamp in adminNotes without changing status or sending duplicate email
    const stamp = new Date().toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    const noteLine = `[${logLabel} ${stamp}] Terkirim ke ${toEmail}`;
    const existingNotes = order.production?.adminNotes || '';
    const nextNotes = existingNotes ? `${existingNotes}\n${noteLine}` : noteLine;

    await updateStravaOrderStatus(
      order.id,
      order.status,
      {
        production: {
          ...(order.production || {}),
          adminNotes: nextNotes,
          internalAdminNotes: nextNotes,
        },
      },
      true,
      true
    ).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `${logLabel} berhasil dikirim ke ${toEmail}!`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal mengirim follow-up.' },
      { status: 500 }
    );
  }
}
