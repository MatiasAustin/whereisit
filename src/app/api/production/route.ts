import { NextResponse } from 'next/server';
import { 
  getStravaOrders, 
  getStravaOrderById,
  getOrders, 
  updateStravaOrderStatus, 
  createStravaOrder, 
  getProductionBatches, 
  createProductionBatch, 
  updateProductionBatch, 
  deleteProductionBatch, 
  batchImportStravaOrders 
} from '@/lib/storage';
import { generateOrderId } from '@/lib/mayar';
import { sendDesignPreviewEmail } from '@/lib/orderEmail';
import { pushCustomerNotification } from '@/lib/customerNotifications';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import { StravaOrderStatus, StravaPreOrder } from '@/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function checkAdminAuth() {
  const cookieStore = await cookies();
  const session = cookieStore.get('whereisit_admin_session');
  return Boolean(verifyAdminSessionToken(session?.value));
}

export async function GET() {
  try {
    const isAuth = await checkAdminAuth();
    if (!isAuth) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const [batches, stravaOrdersRaw, storeOrdersRaw] = await Promise.all([
      getProductionBatches(),
      getStravaOrders(),
      getOrders(),
    ]);

    // Strictly exclude unpaid / pending-payment and cancelled orders from the Production Queue
    const stravaOrders = stravaOrdersRaw.filter((o) => {
      if (o.isExample || String(o.id || '').includes('EXAMPLE')) return false;
      const rawPay = String(o.paymentStatus || '').trim();
      if (o.status === 'Menunggu Pembayaran' || o.status === 'Baru' || o.status === 'Batal') return false;
      if (rawPay === 'Belum Bayar' || rawPay === 'PENDING' || rawPay === 'Batal') return false;
      return (
        rawPay === 'Lunas' ||
        rawPay === 'PAID' ||
        rawPay === 'VERIFIED' ||
        rawPay === 'DP' ||
        Boolean(o.paymentVerified)
      );
    });

    const storeOrders = storeOrdersRaw.filter(
      (o) => o.paymentStatus === 'PAID' || o.paymentStatus === 'VERIFIED'
    );

    return NextResponse.json({
      success: true,
      data: {
        batches,
        stravaOrders,
        storeOrders,
      },
    });
  } catch (error: any) {
    console.error('Error fetching production data:', error);
    return NextResponse.json({ success: false, error: 'Gagal mengambil data produksi' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const isAuth = await checkAdminAuth();
    if (!isAuth) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const body = await request.json();
    const { action } = body;

    // 1. Import from Spreadsheet (CSV, TSV, or Google Sheet rows)
    if (action === 'import_sheet') {
      const { orders } = body;
      if (!Array.isArray(orders) || orders.length === 0) {
        return NextResponse.json({ success: false, error: 'Data pesanan sheet tidak valid atau kosong' }, { status: 400 });
      }

      const importResult = await batchImportStravaOrders(orders);
      return NextResponse.json({
        success: true,
        message: `${importResult.count} baru, ${importResult.skippedCount} duplikat dilewati`,
        count: importResult.count,
        skippedCount: importResult.skippedCount,
        data: importResult.imported,
      });
    }

    // 2. Create Single Production Item Manually
    if (action === 'create_item') {
      const {
        customerName,
        phone,
        email,
        address,
        stravaUrl,
        pace,
        engravedText,
        eventName,
        batchName,
        scheduledDate,
        assignedMachine,
        notes,
        status = 'Desain Dikonfirmasi',
        variationName = '60mm x 110mm',
        price = 119000,
      } = body;

      if (!customerName || !phone) {
        return NextResponse.json({ success: false, error: 'Nama dan WhatsApp wajib diisi' }, { status: 400 });
      }

      const now = new Date().toISOString();
      const orderId = generateOrderId();

      const newOrder: StravaPreOrder = {
        id: orderId,
        orderNumber: orderId,
        productType: 'keychain-strava',
        variationId: 'var-57x94',
        variationName: variationName || '60mm x 110mm',
        customer: {
          fullName: customerName.trim(),
          phone: phone.trim(),
          email: email?.trim() || `${phone.replace(/\D/g, '')}@manual.order`,
          address: address?.trim() || 'Alamat dikonfirmasi via WhatsApp',
          city: 'Indonesia',
        },
        price: Number(price),
        subtotal: Number(price),
        shippingFee: 0,
        total: Number(price),
        status: status as StravaOrderStatus,
        paymentMethod: 'Manual Production Add',
        paymentVerified: true,
        paymentVerifiedAt: now,
        paymentDetails: {
          channel: 'Workshop Admin',
          paidAt: now,
        },
        stravaData: {
          stravaUrl: stravaUrl?.trim() || '',
          images: ['/images/strava-keychain/keychain-04.jpg'],
          eventName: eventName?.trim() || 'Strava Keychain Run',
          eventDate: now.split('T')[0],
          distance: '10.0 km',
          pace: pace?.trim() || 'Pace',
          duration: '00:50:00',
          engravedText: engravedText?.trim() || customerName.trim(),
          adminNotes: notes?.trim() || '',
          submittedAt: now,
        },
        production: {
          batchName: batchName || 'Batch 3 — Reguler',
          scheduledDate: scheduledDate || now.split('T')[0],
          assignedMachine: assignedMachine || 'Bambu Lab X1C',
          internalAdminNotes: notes?.trim() || 'Manual add via Production Board',
          confirmedAt: now,
        },
        isExample: false,
        createdAt: now,
        updatedAt: now,
      };

      const saved = await createStravaOrder(newOrder, true);
      return NextResponse.json({
        success: true,
        message: 'Pesanan berhasil ditambahkan ke antrian produksi!',
        data: saved,
      });
    }

    // 3. Batch Management
    if (action === 'create_batch') {
      const { name, scheduledDate, notes } = body;
      if (!name || !name.trim()) {
        return NextResponse.json({ success: false, error: 'Nama batch wajib diisi' }, { status: 400 });
      }
      const newBatch = await createProductionBatch({ name, scheduledDate, notes });
      return NextResponse.json({ success: true, data: newBatch });
    }

    if (action === 'update_batch') {
      const { id, updates } = body;
      if (!id) {
        return NextResponse.json({ success: false, error: 'ID batch wajib diisi' }, { status: 400 });
      }
      const updated = await updateProductionBatch(id, updates);
      return NextResponse.json({ success: true, data: updated });
    }

    if (action === 'delete_batch') {
      const { id } = body;
      if (!id) {
        return NextResponse.json({ success: false, error: 'ID batch wajib diisi' }, { status: 400 });
      }
      await deleteProductionBatch(id);
      return NextResponse.json({ success: true, message: 'Batch berhasil dihapus' });
    }

    // 4. Upload Design Preview & Notify Customer for Approval
    if (action === 'upload_design_preview') {
      const { id, designPreviewUrl, designPreviewNote = '', sendEmail = true } = body;
      if (!id || !designPreviewUrl) {
        return NextResponse.json(
          { success: false, error: 'ID pesanan dan gambar preview desain wajib diisi' },
          { status: 400 }
        );
      }

      const currentOrder = await getStravaOrderById(id);
      if (!currentOrder) {
        return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan' }, { status: 404 });
      }

      const now = new Date().toISOString();
      const isRevisionUpdate = currentOrder.production?.designApprovalStatus === 'REVISION_REQUESTED';
      const trimmedNote = String(designPreviewNote || '').trim();
      const trimmedUrl = String(designPreviewUrl).trim();
      const prevThread = Array.isArray(currentOrder.production?.designCommentThread)
        ? currentOrder.production.designCommentThread
        : [];
      const commentId = `cmt-${Date.now()}-admin`;
      const baseThread = [
        ...prevThread,
        {
          id: commentId,
          sender: 'ADMIN' as const,
          author: 'Admin / Desainer',
          message: trimmedNote || '(Mengirim preview desain tanpa catatan teks)',
          imageUrl: trimmedUrl,
          sentAt: now,
          emailSent: false,
        },
      ];

      const result = await updateStravaOrderStatus(
        currentOrder.id,
        'Data Diterima — Menunggu Konfirmasi Desain',
        {
          production: {
            ...(currentOrder.production || {}),
            designPreviewUrl: trimmedUrl,
            designPreviewNote: trimmedNote,
            designUploadedAt: now,
            designApprovalStatus: 'PENDING_APPROVAL',
            designCommentThread: baseThread,
          },
        },
        true,
        true // skip generic status email; we send dedicated design preview email below
      );

      if (!result.success) {
        return NextResponse.json({ success: false, error: result.error }, { status: 400 });
      }

      const orderNumber = currentOrder.orderNumber || currentOrder.id;
      const itemTitle = `Keychain Custom Strava — ${currentOrder.variationName}`;

      // Push in-app notification
      await pushCustomerNotification({
        email: currentOrder.customer?.email,
        phone: currentOrder.customer?.phone,
        orderNumber,
        status: 'Data Diterima — Menunggu Konfirmasi Desain',
        customTitle: isRevisionUpdate
          ? 'Revisi Desain Siap Di-Approve!'
          : 'Preview Desain Kamu Sudah Jadi!',
        customMessage: isRevisionUpdate
          ? 'Tim desain sudah mengupload revisi desain terbaru. Cek preview sekarang untuk menyetujui dan mulai cetak 3D.'
          : 'Tim studio sudah mengupload preview desain keychain kamu. Silakan cek & approve agar pesanan langsung masuk tahap produksi 3D.',
      }).catch(() => {});

      let emailResult: { success: boolean; error?: string } = { success: false, error: 'Not requested' };
      let nextEmailSentAt = currentOrder.production?.designEmailSentAt;
      let nextEmailSentTo = currentOrder.production?.designEmailSentTo;
      let nextEmailSentCount = Number(currentOrder.production?.designEmailSentCount || 0);

      if (sendEmail && currentOrder.customer?.email) {
        emailResult = await sendDesignPreviewEmail({
          toEmail: currentOrder.customer.email,
          customerName: currentOrder.customer.fullName || 'Pelanggan WhereIsIt',
          orderNumber,
          itemTitle,
          designPreviewUrl: String(designPreviewUrl).trim(),
          designerNote: String(designPreviewNote || '').trim() || undefined,
          isRevisionUpdate,
        });

        if (emailResult.success) {
          nextEmailSentAt = now;
          nextEmailSentTo = currentOrder.customer.email;
          nextEmailSentCount += 1;
          const updatedThread = baseThread.map((c) =>
            c.id === commentId ? { ...c, emailSent: true } : c
          );
          await updateStravaOrderStatus(
            currentOrder.id,
            'Data Diterima — Menunggu Konfirmasi Desain',
            {
              production: {
                ...(currentOrder.production || {}),
                designPreviewUrl: trimmedUrl,
                designPreviewNote: trimmedNote,
                designUploadedAt: now,
                designApprovalStatus: 'PENDING_APPROVAL',
                designCommentThread: updatedThread,
                designEmailSentAt: nextEmailSentAt,
                designEmailSentTo: nextEmailSentTo,
                designEmailSentCount: nextEmailSentCount,
              },
            },
            true,
            true
          ).catch(() => {});
        }
      }

      const finalThread = emailResult.success
        ? baseThread.map((c) => (c.id === commentId ? { ...c, emailSent: true } : c))
        : baseThread;

      return NextResponse.json({
        success: true,
        message: emailResult.success
          ? 'Preview desain berhasil diupload & email approval terkirim ke customer!'
          : 'Preview desain berhasil disimpan.' + (emailResult.error ? ` (Email: ${emailResult.error})` : ''),
        emailSent: emailResult.success,
        emailError: emailResult.error,
        designEmailSentAt: nextEmailSentAt || '',
        designEmailSentTo: nextEmailSentTo || '',
        designEmailSentCount: nextEmailSentCount,
        designCommentThread: finalThread,
      });
    }

    // 5. Add Custom Request / Note (Admin Manual, Customer, or WA/MCP)
    if (action === 'add_custom_request') {
      const { id, text, source = 'ADMIN', author = 'Admin Studio' } = body;
      const cleanText = String(text || '').trim();
      if (!id || !cleanText) {
        return NextResponse.json(
          { success: false, error: 'ID pesanan dan isi custom request wajib diisi.' },
          { status: 400 }
        );
      }
      const currentOrder = await getStravaOrderById(id);
      if (!currentOrder) {
        return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan' }, { status: 404 });
      }
      const validSource: 'CUSTOMER' | 'ADMIN' | 'WHATSAPP_MCP' =
        source === 'CUSTOMER' || source === 'WHATSAPP_MCP' ? source : 'ADMIN';
      const prevList = Array.isArray(currentOrder.production?.customRequests)
        ? currentOrder.production.customRequests
        : [];
      const newEntry = {
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: cleanText,
        source: validSource,
        author: String(author || 'Admin Studio').trim(),
        createdAt: new Date().toISOString(),
      };
      const nextList = [newEntry, ...prevList];

      const res = await updateStravaOrderStatus(
        currentOrder.id,
        currentOrder.status,
        {
          production: {
            ...(currentOrder.production || {}),
            customRequests: nextList,
          },
        },
        true,
        true
      );
      if (!res.success) {
        return NextResponse.json({ success: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        message: 'Custom request berhasil ditambahkan!',
        data: newEntry,
        customRequests: nextList,
      });
    }

    if (action === 'delete_custom_request') {
      const { id, requestId } = body;
      if (!id || !requestId) {
        return NextResponse.json({ success: false, error: 'ID pesanan & requestId wajib diisi.' }, { status: 400 });
      }
      const currentOrder = await getStravaOrderById(id);
      if (!currentOrder) {
        return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan' }, { status: 404 });
      }
      const prevList = Array.isArray(currentOrder.production?.customRequests)
        ? currentOrder.production.customRequests
        : [];
      const nextList = prevList.filter((r) => r.id !== requestId);
      await updateStravaOrderStatus(
        currentOrder.id,
        currentOrder.status,
        {
          production: {
            ...(currentOrder.production || {}),
            customRequests: nextList,
          },
        },
        true,
        true
      );
      return NextResponse.json({ success: true, customRequests: nextList });
    }

    return NextResponse.json({ success: false, error: 'Aksi tidak dikenali' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in production POST:', error);
    return NextResponse.json({ success: false, error: error.message || 'Gagal memproses data produksi' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const isAuth = await checkAdminAuth();
    if (!isAuth) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const body = await request.json();
    const { 
      id, 
      status, 
      batchName, 
      scheduledDate, 
      assignedMachine, 
      internalAdminNotes, 
      stravaData,
      customer
    } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'ID pesanan wajib disertakan' }, { status: 400 });
    }

    const updatePayload: any = {
      ...(customer ? { customer } : {}),
      ...(stravaData ? { stravaData } : {}),
      production: {
        ...(body.productionUpdates || {}),
        ...(batchName !== undefined ? { batchName } : {}),
        ...(scheduledDate !== undefined ? { scheduledDate } : {}),
        ...(assignedMachine !== undefined ? { assignedMachine } : {}),
        ...(internalAdminNotes !== undefined ? { internalAdminNotes } : {}),
      },
    };

    if (status === 'Produksi') {
      updatePayload.production.startedAt = new Date().toISOString();
    } else if (status === 'Selesai') {
      updatePayload.production.completedAt = new Date().toISOString();
    }

    const result = await updateStravaOrderStatus(id, status as StravaOrderStatus, updatePayload, true);
    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: 'Status produksi berhasil diperbarui' });
  } catch (error: any) {
    console.error('Error updating production item:', error);
    return NextResponse.json({ success: false, error: error.message || 'Gagal memperbarui status produksi' }, { status: 500 });
  }
}
