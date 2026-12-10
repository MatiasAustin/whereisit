import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  getCustomerAccounts,
  normalizePhoneDigits,
  verifyUserSessionToken,
} from '@/lib/customerAuth';
import {
  createReview,
  getOrders,
  getStravaOrders,
  updateOrderStatus,
  updateStravaOrderStatus,
} from '@/lib/storage';
import { syncPendingOrdersWithMayar } from '@/lib/mayarSync';
import { sendDesignFeedbackAdminAlertEmail } from '@/lib/orderEmail';
import { pushCustomerNotification } from '@/lib/customerNotifications';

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
          designPreviewUrl: o.production?.designPreviewUrl || '',
          designPreviewNote: o.production?.designPreviewNote || '',
          designUploadedAt: o.production?.designUploadedAt || '',
          designApprovalStatus: o.production?.designApprovalStatus || 'NONE',
          designApprovedAt: o.production?.designApprovedAt || '',
          designRevisionNote: o.production?.designRevisionNote || '',
          designRevisionHistory: o.production?.designRevisionHistory || [],
          customerConfirmedDeliveryAt: o.production?.customerConfirmedDeliveryAt || '',
          customerReviewedAt: o.production?.customerReviewedAt || '',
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
    const action = String(body.action || 'cancel').trim().toLowerCase();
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

    const customerDisplayName = freshAccount?.name || payload.name || payload.email;

    // ------------------------------------------------------------
    // ACTION 1: APPROVE DESIGN -> AUTOMATICALLY MOVE TO 'Produksi'
    // ------------------------------------------------------------
    if (action === 'approve_design') {
      const targetStrava = stravaOrders.find(
        (o) => o.id === orderId || o.orderNumber === orderId
      );
      if (!targetStrava) {
        return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan.' }, { status: 404 });
      }
      if (!matchesUser(targetStrava.customer?.email, targetStrava.customer?.phone)) {
        return NextResponse.json({ success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' }, { status: 403 });
      }
      if (!targetStrava.production?.designPreviewUrl) {
        return NextResponse.json(
          { success: false, error: 'Preview desain belum tersedia untuk disetujui.' },
          { status: 400 }
        );
      }

      const now = new Date().toISOString();
      const prevThreadApprove = Array.isArray(targetStrava.production?.designCommentThread)
        ? targetStrava.production.designCommentThread
        : [];
      const result = await updateStravaOrderStatus(
        targetStrava.id,
        'Produksi',
        {
          production: {
            ...(targetStrava.production || {}),
            designApprovalStatus: 'APPROVED',
            designApprovedAt: now,
            confirmedAt: now,
            startedAt: now,
            designCommentThread: [
              ...prevThreadApprove,
              {
                id: `cmt-${Date.now()}-approve`,
                sender: 'CUSTOMER',
                author: customerDisplayName,
                message: '✅ Desain disetujui oleh customer (lanjut produksi 3D).',
                sentAt: now,
              },
            ],
          },
        },
        true
      );

      if (!result.success) {
        return NextResponse.json(
          { success: false, error: result.error || 'Gagal menyetujui desain.' },
          { status: 400 }
        );
      }

      await sendDesignFeedbackAdminAlertEmail({
        orderNumber: targetStrava.orderNumber || targetStrava.id,
        customerName: targetStrava.customer?.fullName || customerDisplayName,
        customerEmail: userEmail,
        itemTitle: `Keychain Custom Strava — ${targetStrava.variationName}`,
        action: 'APPROVED',
      }).catch(() => {});

      return NextResponse.json({
        success: true,
        message: `Desain #${targetStrava.orderNumber || targetStrava.id} disetujui! Pesanan otomatis masuk tahap Produksi / Cetak 3D.`,
      });
    }

    // ------------------------------------------------------------
    // ACTION 2: REQUEST DESIGN REVISION WITH COMMENT
    // ------------------------------------------------------------
    if (action === 'request_revision') {
      const revisionNote = String(body.revisionNote || '').trim();
      if (!revisionNote) {
        return NextResponse.json(
          { success: false, error: 'Mohon tulis catatan revisi yang diinginkan.' },
          { status: 400 }
        );
      }

      const targetStrava = stravaOrders.find(
        (o) => o.id === orderId || o.orderNumber === orderId
      );
      if (!targetStrava) {
        return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan.' }, { status: 404 });
      }
      if (!matchesUser(targetStrava.customer?.email, targetStrava.customer?.phone)) {
        return NextResponse.json({ success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' }, { status: 403 });
      }

      const now = new Date().toISOString();
      const prevHistory = Array.isArray(targetStrava.production?.designRevisionHistory)
        ? targetStrava.production.designRevisionHistory
        : [];
      const nextHistory = [
        ...prevHistory,
        { note: revisionNote, requestedAt: now, by: customerDisplayName },
      ];
      const prevThreadRev = Array.isArray(targetStrava.production?.designCommentThread)
        ? targetStrava.production.designCommentThread
        : [];
      const nextThreadRev = [
        ...prevThreadRev,
        {
          id: `cmt-${Date.now()}-rev`,
          sender: 'CUSTOMER' as const,
          author: customerDisplayName,
          message: revisionNote,
          sentAt: now,
        },
      ];

      const result = await updateStravaOrderStatus(
        targetStrava.id,
        'Data Diterima — Menunggu Konfirmasi Desain',
        {
          production: {
            ...(targetStrava.production || {}),
            designApprovalStatus: 'REVISION_REQUESTED',
            designRevisionNote: revisionNote,
            designRevisionHistory: nextHistory,
            designCommentThread: nextThreadRev,
          },
        },
        true,
        true
      );

      if (!result.success) {
        return NextResponse.json(
          { success: false, error: result.error || 'Gagal mengirim permintaan revisi.' },
          { status: 400 }
        );
      }

      await Promise.allSettled([
        pushCustomerNotification({
          email: targetStrava.customer?.email || userEmail,
          phone: targetStrava.customer?.phone,
          orderNumber: targetStrava.orderNumber || targetStrava.id,
          status: 'Data Diterima — Menunggu Konfirmasi Desain',
          customTitle: 'Permintaan Revisi Terkirim',
          customMessage: `Catatan revisi kamu sudah diterima tim desain: "${revisionNote}". Kami akan segera mengirimkan preview terbaru.`,
        }).catch(() => {}),
        sendDesignFeedbackAdminAlertEmail({
          orderNumber: targetStrava.orderNumber || targetStrava.id,
          customerName: targetStrava.customer?.fullName || customerDisplayName,
          customerEmail: userEmail,
          itemTitle: `Keychain Custom Strava — ${targetStrava.variationName}`,
          action: 'REVISION_REQUESTED',
          revisionNote,
        }).catch(() => {}),
      ]);

      return NextResponse.json({
        success: true,
        message: 'Catatan revisi berhasil dikirim ke tim desain WhereIsIt Studio!',
      });
    }

    // ------------------------------------------------------------
    // ACTION 3: CONFIRM DELIVERY -> STATUS BECOMES 'Selesai'
    // ------------------------------------------------------------
    if (action === 'confirm_delivery') {
      const targetStrava = stravaOrders.find(
        (o) => o.id === orderId || o.orderNumber === orderId
      );
      if (targetStrava && (orderType === 'PREORDER' || !orderType)) {
        if (!matchesUser(targetStrava.customer?.email, targetStrava.customer?.phone)) {
          return NextResponse.json({ success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' }, { status: 403 });
        }
        if (!['Dikirim', 'Siap Kirim'].includes(targetStrava.status)) {
          return NextResponse.json(
            { success: false, error: 'Pesanan hanya bisa dikonfirmasi diterima saat status Dikirim.' },
            { status: 400 }
          );
        }

        const now = new Date().toISOString();
        const result = await updateStravaOrderStatus(
          targetStrava.id,
          'Selesai',
          {
            production: {
              ...(targetStrava.production || {}),
              customerConfirmedDeliveryAt: now,
              completedAt: now,
            },
          },
          true
        );

        if (!result.success) {
          return NextResponse.json({ success: false, error: result.error }, { status: 400 });
        }

        await sendDesignFeedbackAdminAlertEmail({
          orderNumber: targetStrava.orderNumber || targetStrava.id,
          customerName: targetStrava.customer?.fullName || customerDisplayName,
          customerEmail: userEmail,
          itemTitle: `Keychain Custom Strava — ${targetStrava.variationName}`,
          action: 'DELIVERED_CONFIRMED',
        }).catch(() => {});

        return NextResponse.json({
          success: true,
          message: 'Terima kasih! Pesanan dikonfirmasi diterima. Yuk beri rating & review kamu!',
        });
      }

      const targetStore = storeOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
      if (targetStore) {
        if (!matchesUser(targetStore.customer?.email, targetStore.customer?.phone)) {
          return NextResponse.json({ success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' }, { status: 403 });
        }
        await updateOrderStatus(targetStore.id, 'DELIVERED');
        return NextResponse.json({
          success: true,
          message: 'Terima kasih! Pesanan dikonfirmasi diterima.',
        });
      }

      return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan.' }, { status: 404 });
    }

    // ------------------------------------------------------------
    // ACTION 4: SUBMIT VERIFIED REVIEW AFTER ORDER COMPLETED
    // ------------------------------------------------------------
    if (action === 'submit_review') {
      const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating || 5))));
      const title = String(body.title || '').trim() || 'Keychain Strava Custom Keren!';
      const content = String(body.content || '').trim();
      if (!content) {
        return NextResponse.json(
          { success: false, error: 'Mohon tulis ulasan kamu terlebih dahulu.' },
          { status: 400 }
        );
      }

      const targetStrava = stravaOrders.find(
        (o) => o.id === orderId || o.orderNumber === orderId
      );
      if (targetStrava && (orderType === 'PREORDER' || !orderType)) {
        if (!matchesUser(targetStrava.customer?.email, targetStrava.customer?.phone)) {
          return NextResponse.json({ success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' }, { status: 403 });
        }
        if (targetStrava.status !== 'Selesai') {
          return NextResponse.json(
            { success: false, error: 'Konfirmasi pesanan diterima terlebih dahulu sebelum menulis review.' },
            { status: 400 }
          );
        }
        if (targetStrava.production?.customerReviewedAt) {
          return NextResponse.json(
            { success: false, error: 'Kamu sudah memberikan review untuk pesanan ini.' },
            { status: 400 }
          );
        }

        const review = await createReview({
          productId: 'prod-strava-keychain',
          productName: `Keychain Custom Data Strava (${targetStrava.variationName})`,
          author: targetStrava.customer?.fullName || customerDisplayName,
          email: userEmail,
          rating,
          title,
          content,
          verifiedPurchase: true,
          status: 'APPROVED',
        });

        const now = new Date().toISOString();
        await updateStravaOrderStatus(
          targetStrava.id,
          'Selesai',
          {
            production: {
              ...(targetStrava.production || {}),
              customerReviewedAt: now,
              customerReviewId: review.id,
            },
          },
          true,
          true
        );

        return NextResponse.json({
          success: true,
          message: 'Terima kasih banyak! Review kamu berhasil dipublikasikan.',
          review,
        });
      }

      const targetStore = storeOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
      if (targetStore) {
        if (!matchesUser(targetStore.customer?.email, targetStore.customer?.phone)) {
          return NextResponse.json({ success: false, error: 'Anda tidak memiliki akses ke pesanan ini.' }, { status: 403 });
        }
        const firstItem = targetStore.items?.[0];
        const review = await createReview({
          productId: firstItem?.productId || 'prod-strava-keychain',
          productName: firstItem?.productName || 'WhereIsIt Studio Product',
          author: targetStore.customer?.fullName || customerDisplayName,
          email: userEmail,
          rating,
          title,
          content,
          verifiedPurchase: true,
          status: 'APPROVED',
        });
        return NextResponse.json({
          success: true,
          message: 'Terima kasih banyak! Review kamu berhasil dipublikasikan.',
          review,
        });
      }

      return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan.' }, { status: 404 });
    }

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
