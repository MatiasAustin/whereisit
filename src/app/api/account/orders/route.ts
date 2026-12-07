import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  getCustomerAccounts,
  normalizePhoneDigits,
  verifyUserSessionToken,
} from '@/lib/customerAuth';
import {
  getOrders,
  getStravaOrders,
  updateOrderStatus,
  updateStravaOrderStatus,
} from '@/lib/storage';
import { syncPendingOrdersWithMayar } from '@/lib/mayarSync';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const cookieStore = await cookies();
    const payload = verifyUserSessionToken(cookieStore.get('whereisit_user_session')?.value);
    if (!payload) {
      return NextResponse.json(
        { success: false, error: 'Silakan login terlebih dahulu.' },
        { status: 401 }
      );
    }

    await syncPendingOrdersWithMayar().catch(() => {});

    const [accounts, stravaOrders, storeOrders] = await Promise.all([
      getCustomerAccounts(),
      getStravaOrders(),
      getOrders(),
    ]);

    const freshAccount = accounts.find(
      (a) => a.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
    );
    const userEmail = payload.email.trim().toLowerCase();
    const userPhone = normalizePhoneDigits(freshAccount?.phone || payload.phone);

    const matchesUser = (orderEmail?: string, orderPhone?: string) => {
      if (orderEmail && orderEmail.trim().toLowerCase() === userEmail) return true;
      if (userPhone && userPhone.length >= 9 && orderPhone) {
        const normOrderPhone = normalizePhoneDigits(orderPhone);
        if (normOrderPhone && normOrderPhone === userPhone) return true;
      }
      return false;
    };

    const myStravaOrders = stravaOrders
      .filter(
        (o) =>
          !o.isExample &&
          !String(o.id || '').includes('EXAMPLE') &&
          matchesUser(o.customer?.email, o.customer?.phone)
      )
      .map((o) => {
        const rawPay = String(o.paymentStatus || '').trim();
        const isPaid =
          rawPay === 'Lunas' ||
          rawPay === 'PAID' ||
          rawPay === 'VERIFIED' ||
          Boolean(o.paymentVerified);
        const isCancelled = o.status === 'Batal' || rawPay === 'Batal';
        return {
          id: o.id,
          orderNumber: o.orderNumber || o.id,
          type: 'PREORDER' as const,
          title: `Keychain Custom Strava — ${o.variationName}`,
          variationName: o.variationName,
          qty: Number(o.qty ?? o.paymentDetails?.qty ?? 1),
          total: Number(o.total || o.price || 0),
          paymentStatus: isCancelled ? 'BATAL' : isPaid ? 'LUNAS' : 'PENDING',
          orderStatus: o.status,
          paymentUrl: !isPaid && !isCancelled ? o.paymentDetails?.paymentUrl || '' : '',
          trackingNumber:
            o.trackingNumber || o.production?.trackingNumber || o.production?.resiNumber || '',
          courier: o.shippingCourier || o.production?.courierName || o.production?.courier || '',
          estimatedDate:
            o.estimatedCompletionDate || o.production?.estimatedCompletionDate || '',
          stravaUrl: o.stravaData?.stravaUrl || '',
          keychainName: o.stravaData?.keychainName || o.customer?.fullName || '',
          createdAt: o.createdAt,
        };
      });

    const myStoreOrders = storeOrders
      .filter((o) => matchesUser(o.customer?.email, o.customer?.phone))
      .map((o) => {
        const isPaid = o.paymentStatus === 'PAID' || o.paymentStatus === 'VERIFIED';
        const isCancelled =
          o.paymentStatus === 'FAILED' ||
          o.paymentStatus === 'EXPIRED' ||
          String(o.orderStatus) === 'CANCELLED';
        const firstItem = o.items?.[0];
        const title = firstItem
          ? o.items.length > 1
            ? `${firstItem.productName} (+${o.items.length - 1} produk lainnya)`
            : firstItem.productName
          : 'Pesanan Studio WhereIsIt';

        return {
          id: o.id,
          orderNumber: o.orderNumber || o.id,
          type: 'STORE' as const,
          title,
          variationName: firstItem?.selectedColor || 'Reguler',
          qty: o.items?.reduce((acc, it) => acc + (it.quantity || 1), 0) || 1,
          total: Number(o.total || 0),
          paymentStatus: isCancelled ? 'BATAL' : isPaid ? 'LUNAS' : 'PENDING',
          orderStatus: o.orderStatus,
          paymentUrl: !isPaid && !isCancelled ? o.paymentDetails?.paymentUrl || '' : '',
          trackingNumber: '',
          courier: o.shippingCarrier || '',
          estimatedDate: '',
          stravaUrl: '',
          keychainName: '',
          createdAt: o.createdAt,
        };
      });

    const unified = [...myStravaOrders, ...myStoreOrders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const summary = {
      totalOrders: unified.length,
      pendingPayment: unified.filter((o) => o.paymentStatus === 'PENDING').length,
      inProgress: unified.filter(
        (o) =>
          o.paymentStatus === 'LUNAS' &&
          !['Selesai', 'DELIVERED', 'Dikirim', 'SHIPPED', 'Batal'].includes(o.orderStatus)
      ).length,
      completed: unified.filter((o) =>
        ['Selesai', 'DELIVERED', 'Dikirim', 'SHIPPED'].includes(o.orderStatus)
      ).length,
      totalSpent: unified
        .filter((o) => o.paymentStatus === 'LUNAS')
        .reduce((sum, o) => sum + o.total, 0),
    };

    return NextResponse.json({
      success: true,
      data: {
        orders: unified,
        summary,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memuat riwayat pesanan.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const cookieStore = await cookies();
    const payload = verifyUserSessionToken(cookieStore.get('whereisit_user_session')?.value);
    if (!payload) {
      return NextResponse.json(
        { success: false, error: 'Silakan login terlebih dahulu.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const orderId = String(body.orderId || '').trim();
    const orderType = String(body.orderType || '').toUpperCase();
    const reason = String(body.reason || '').trim() || 'Dibatalkan oleh pembeli';

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: 'ID pesanan wajib diisi.' },
        { status: 400 }
      );
    }

    const [accounts, stravaOrders, storeOrders] = await Promise.all([
      getCustomerAccounts(),
      getStravaOrders(),
      getOrders(),
    ]);

    const freshAccount = accounts.find(
      (a) => a.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
    );
    const userEmail = payload.email.trim().toLowerCase();
    const userPhone = normalizePhoneDigits(freshAccount?.phone || payload.phone);

    const matchesUser = (orderEmail?: string, orderPhone?: string) => {
      if (orderEmail && orderEmail.trim().toLowerCase() === userEmail) return true;
      if (userPhone && userPhone.length >= 9 && orderPhone) {
        const normOrderPhone = normalizePhoneDigits(orderPhone);
        if (normOrderPhone && normOrderPhone === userPhone) return true;
      }
      return false;
    };

    // Check Strava Pre-Order first
    if (orderType === 'PREORDER' || !orderType) {
      const targetStrava = stravaOrders.find(
        (o) => o.id === orderId || o.orderNumber === orderId
      );
      if (targetStrava) {
        if (!matchesUser(targetStrava.customer?.email, targetStrava.customer?.phone)) {
          return NextResponse.json(
            { success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' },
            { status: 403 }
          );
        }

        const rawPay = String(targetStrava.paymentStatus || '').trim();
        const isPaid =
          rawPay === 'Lunas' ||
          rawPay === 'PAID' ||
          rawPay === 'VERIFIED' ||
          Boolean(targetStrava.paymentVerified);

        if (isPaid) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Pesanan yang sudah lunas tidak dapat dibatalkan mandiri. Silakan hubungi WhatsApp Admin.',
            },
            { status: 400 }
          );
        }

        const existingNote = targetStrava.production?.adminNotes || '';
        const cancelNote = `[Dibatalkan Pembeli ${new Date().toLocaleDateString('id-ID')}]: ${reason}`;
        const result = await updateStravaOrderStatus(
          targetStrava.id,
          'Batal',
          {
            paymentStatus: 'Batal',
            production: {
              ...(targetStrava.production || {}),
              adminNotes: existingNote ? `${existingNote}\n${cancelNote}` : cancelNote,
            },
          },
          true
        );

        if (!result.success) {
          return NextResponse.json(
            { success: false, error: result.error || 'Gagal membatalkan pesanan.' },
            { status: 400 }
          );
        }

        return NextResponse.json({
          success: true,
          message: `Pesanan #${targetStrava.orderNumber || targetStrava.id} berhasil dibatalkan.`,
        });
      }
    }

    // Check Regular Store Order
    const targetStore = storeOrders.find(
      (o) => o.id === orderId || o.orderNumber === orderId
    );
    if (targetStore) {
      if (!matchesUser(targetStore.customer?.email, targetStore.customer?.phone)) {
        return NextResponse.json(
          { success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' },
          { status: 403 }
        );
      }

      const isPaid =
        targetStore.paymentStatus === 'PAID' || targetStore.paymentStatus === 'VERIFIED';
      if (isPaid) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Pesanan yang sudah lunas tidak dapat dibatalkan mandiri. Silakan hubungi WhatsApp Admin.',
          },
          { status: 400 }
        );
      }

      await updateOrderStatus(targetStore.id, 'CANCELLED' as any, 'EXPIRED');
      return NextResponse.json({
        success: true,
        message: `Pesanan #${targetStore.orderNumber || targetStore.id} berhasil dibatalkan.`,
      });
    }

    return NextResponse.json(
      { success: false, error: 'Pesanan tidak ditemukan.' },
      { status: 404 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal membatalkan pesanan.' },
      { status: 500 }
    );
  }
}
