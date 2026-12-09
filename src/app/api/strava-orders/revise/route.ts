import { NextResponse } from 'next/server';
import { getStravaOrderById, updateStravaOrderStatus } from '@/lib/storage';
import { sendNewOrderAdminAlertEmail, verifyOrderRevisionToken } from '@/lib/orderEmail';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function extractFromNotes(notes?: string) {
  const raw = String(notes || '').trim();
  let stravaUrl = '';
  let keychainName = '';
  let pace = '';
  let routeColor = '';
  for (const line of raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim().toLowerCase();
    const v = line.slice(idx + 1).trim();
    if (!v) continue;
    if (k.includes('strava')) {
      const m = v.match(/https?:\/\/\S+/i);
      stravaUrl = m ? m[0] : v;
    } else if (k.includes('keychain') || (k.includes('nama') && k.includes('cetak'))) {
      keychainName = v;
    } else if (k.includes('pace')) {
      pace = v;
    } else if (k.includes('warna')) {
      routeColor = v;
    }
  }
  return { stravaUrl, keychainName, pace, routeColor };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = String(searchParams.get('orderId') || '').trim();
    const token = String(searchParams.get('token') || '').trim();

    if (!orderId || !token) {
      return NextResponse.json(
        { success: false, error: 'Tautan revisi tidak lengkap.' },
        { status: 400 }
      );
    }

    const order = await getStravaOrderById(orderId);
    if (!order) {
      return NextResponse.json(
        { success: false, error: `Pesanan #${orderId} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const email = order.customer?.email || '';
    const isValid =
      verifyOrderRevisionToken(order.orderNumber || order.id, email, token) ||
      verifyOrderRevisionToken(order.id, email, token);

    if (!isValid) {
      return NextResponse.json(
        { success: false, error: 'Token revisi tidak valid. Gunakan link resmi dari email WhereIsIt.' },
        { status: 403 }
      );
    }

    const parsed = extractFromNotes(order.customer?.notes);

    return NextResponse.json({
      success: true,
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber || order.id,
        customerName: order.customer?.fullName || '',
        email: order.customer?.email || '',
        phone: order.customer?.phone || '',
        address: order.customer?.address || '',
        variationName: order.variationName,
        status: order.status,
        stravaUrl: order.stravaData?.stravaUrl || parsed.stravaUrl || '',
        keychainName:
          order.stravaData?.keychainName ||
          order.stravaData?.engravedText ||
          parsed.keychainName ||
          order.customer?.fullName ||
          '',
        eventName: order.stravaData?.eventName || '',
        pace: order.stravaData?.pace || parsed.pace || 'Pace',
        routeColor: order.stravaData?.routeColor || parsed.routeColor || 'Orange',
        eventLogoUrl: order.stravaData?.eventLogoUrl || '',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memuat data pesanan.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderId = String(body.orderId || '').trim();
    const token = String(body.token || '').trim();
    const stravaUrl = String(body.stravaUrl || '').trim();
    const keychainName = String(body.keychainName || '').trim();
    const eventName = String(body.eventName || '').trim();
    const pace = String(body.pace || 'Pace').trim();
    const routeColor = String(body.routeColor || 'Orange').trim();
    const address = String(body.address || '').trim();
    const eventLogoUrl = String(body.eventLogoUrl || '').trim();
    const customerNote = String(body.customerNote || '').trim();
    const privacyConfirmed = Boolean(body.privacyConfirmed);

    if (!orderId || !token) {
      return NextResponse.json(
        { success: false, error: 'Token revisi tidak valid.' },
        { status: 400 }
      );
    }

    const order = await getStravaOrderById(orderId);
    if (!order) {
      return NextResponse.json(
        { success: false, error: `Pesanan #${orderId} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const email = order.customer?.email || '';
    const isValid =
      verifyOrderRevisionToken(order.orderNumber || order.id, email, token) ||
      verifyOrderRevisionToken(order.id, email, token);

    if (!isValid) {
      return NextResponse.json(
        { success: false, error: 'Token revisi tidak valid.' },
        { status: 403 }
      );
    }

    const updatedNotes = [
      `Nama yang mau dicetak di Keychain: ${keychainName || order.customer.fullName}`,
      eventName ? `Nama Event: ${eventName}` : '',
      `Strava Link: ${stravaUrl}`,
      `Pace/EG: ${pace}`,
      `Address: ${address || order.customer.address}`,
      `Email: ${order.customer.email}`,
      `Whatsapp: ${order.customer.phone}`,
      `Warna Route: ${routeColor}`,
      privacyConfirmed ? `Privasi Strava: Sudah diubah ke Publik (Everyone)` : '',
      customerNote ? `Catatan Revisi Customer: ${customerNote}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const nextStatus =
      order.status === 'Dibayar — Data Belum Lengkap' || order.status === 'Baru'
        ? 'Proses Desain'
        : order.status;

    const stamp = new Date().toLocaleString('id-ID');
    const finalEventLogoUrl = eventLogoUrl || order.stravaData?.eventLogoUrl || '';
    const adminLog = `[Revisi Customer ${stamp}] Link: ${stravaUrl || '-'} | Nama: ${keychainName || '-'} | Warna: ${routeColor}${finalEventLogoUrl ? ' | Logo Event: Terupload' : ''}${privacyConfirmed ? ' | Privasi Strava: Everyone' : ''}${customerNote ? ` | Catatan: ${customerNote}` : ''}`;
    const existingAdminNotes = order.production?.adminNotes || '';

    const updateRes = await updateStravaOrderStatus(
      order.id,
      nextStatus,
      {
        total: order.total,
        shippingFee: order.shippingFee,
        customer: {
          ...order.customer,
          address: address || order.customer.address,
          notes: updatedNotes,
        },
        stravaData: {
          ...(order.stravaData || { images: [], eventDate: '', distance: '', duration: '' }),
          stravaUrl: stravaUrl || order.stravaData?.stravaUrl || '',
          keychainName: keychainName || order.stravaData?.keychainName || order.customer.fullName,
          engravedText: keychainName || order.stravaData?.engravedText || '',
          eventName: eventName || order.stravaData?.eventName || keychainName || order.customer.fullName,
          pace,
          routeColor,
          ...(finalEventLogoUrl ? { eventLogoUrl: finalEventLogoUrl } : {}),
          adminNotes: `Warna Route: ${routeColor}${customerNote ? ` • ${customerNote}` : ''}`,
          submittedAt: new Date().toISOString(),
        },
        production: {
          ...(order.production || {}),
          adminNotes: existingAdminNotes ? `${existingAdminNotes}\n${adminLog}` : adminLog,
          internalAdminNotes: existingAdminNotes ? `${existingAdminNotes}\n${adminLog}` : adminLog,
          ...(customerNote
            ? {
                customRequests: [
                  {
                    id: `req-${Date.now()}-cust`,
                    text: customerNote,
                    source: 'CUSTOMER' as const,
                    author: order.customer.fullName || 'Customer',
                    createdAt: new Date().toISOString(),
                  },
                  ...(Array.isArray(order.production?.customRequests)
                    ? order.production.customRequests
                    : []),
                ],
              }
            : {}),
        },
      },
      true
    );

    if (!updateRes.success) {
      return NextResponse.json(
        { success: false, error: updateRes.error || 'Gagal menyimpan revisi data.' },
        { status: 500 }
      );
    }

    // Notify all active admins via email that customer submitted the revision!
    await sendNewOrderAdminAlertEmail({
      orderNumber: order.orderNumber || order.id,
      orderType: 'PREORDER',
      eventType: 'DATA_REVISED',
      customerName: order.customer.fullName,
      customerEmail: order.customer.email,
      customerPhone: order.customer.phone,
      city: order.customer.city,
      itemTitle: `Keychain Custom Strava — ${order.variationName}`,
      itemPrice: Number(order.price || 0),
      shippingFee: Number(order.shippingFee || 0),
      total: Number(order.total || order.price || 0),
      stravaUrl,
      notes: updatedNotes,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: 'Perbaikan data pesanan kamu berhasil disimpan! Tim desain WhereIsIt sudah diberitahu dan akan segera memproses.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal menyimpan revisi.' },
      { status: 500 }
    );
  }
}
