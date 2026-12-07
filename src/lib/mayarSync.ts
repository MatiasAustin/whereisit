import { getActiveMayarConfig } from '@/lib/mayar';
import {
  getOrders,
  updateOrderStatus,
  getStravaOrders,
  updateStravaOrderStatus,
} from '@/lib/storage';
import { sendOrderConfirmationEmail, sendNewOrderAdminAlertEmail } from '@/lib/orderEmail';

let lastSyncAt = 0;
const SYNC_COOLDOWN_MS = 15_000; // max 1 sync every 15 seconds

/**
 * Checks pending orders against Mayar's live transactions API and automatically
 * marks matching paid transactions as PAID / PROCESSING in Supabase.
 * Ensures orders never stay stuck on PENDING even if Mayar doesn't deliver a webhook
 * or the customer closes the browser before redirecting to /payment-success.
 */
export async function syncPendingOrdersWithMayar(force = false): Promise<number> {
  const now = Date.now();
  if (!force && now - lastSyncAt < SYNC_COOLDOWN_MS) {
    return 0;
  }

  try {
    const [orders, stravaOrders] = await Promise.all([getOrders(), getStravaOrders()]);
    const pendingStore = orders.filter(
      (o) => o.paymentStatus === 'PENDING' && String(o.orderStatus) !== 'CANCELLED'
    );
    const pendingStrava = stravaOrders.filter((o) => o.status === 'Menunggu Pembayaran');

    if (pendingStore.length === 0 && pendingStrava.length === 0) {
      return 0;
    }

    const cfg = await getActiveMayarConfig();
    if (!cfg.apiKey) return 0;

    lastSyncAt = now;

    const txRes = await fetch(`${cfg.origin}/hl/v1/transactions?page=1&pageSize=30`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      cache: 'no-store',
    });
    if (!txRes.ok) return 0;

    const txJson = await txRes.json().catch(() => ({}));
    const paidTxs: any[] = (Array.isArray(txJson.data) ? txJson.data : []).filter(
      (tx: any) => String(tx.status || '').toLowerCase() === 'paid'
    );
    if (paidTxs.length === 0) return 0;

    // Seed usedTxIds with ALL Mayar transaction IDs already claimed by paid orders so 1 payment NEVER marks 2 orders as paid
    const usedTxIds = new Set<string>();
    for (const o of orders) {
      if (o.paymentStatus === 'PAID' || o.paymentStatus === 'VERIFIED') {
        if (o.paymentDetails?.mayarTransactionId) usedTxIds.add(o.paymentDetails.mayarTransactionId);
        if (o.paymentDetails?.transactionId) usedTxIds.add(o.paymentDetails.transactionId);
      }
    }
    for (const so of stravaOrders) {
      if (so.paymentVerified || so.paymentStatus === 'Lunas') {
        if (so.paymentDetails?.mayarTransactionId) usedTxIds.add(so.paymentDetails.mayarTransactionId);
        if (so.paymentDetails?.transactionId) usedTxIds.add(so.paymentDetails.transactionId);
      }
    }

    let updatedCount = 0;

    const matchTx = (
      email: string,
      phone: string,
      total: number,
      invoiceId: string | undefined,
      createdAt: string
    ) => {
      const targetEmail = (email || '').trim().toLowerCase();
      const targetPhone = (phone || '').replace(/\D/g, '');
      const targetTotal = Math.round(Number(total || 0));
      const orderMs = new Date(createdAt || 0).getTime();

      return paidTxs.find((tx) => {
        if (usedTxIds.has(tx.id)) return false;
        if (invoiceId && (tx.paymentLinkId === invoiceId || tx.id === invoiceId)) {
          return true;
        }
        // If both invoiceId and tx.paymentLinkId exist and differ, this payment belongs to a DIFFERENT invoice — never cross-match!
        if (invoiceId && tx.paymentLinkId && tx.paymentLinkId !== invoiceId) {
          return false;
        }
        const txCredit = Math.round(Number(tx.credit || 0));
        if (Math.abs(txCredit - targetTotal) > 1) return false;

        const txEmail = String(tx.customer?.email || '').trim().toLowerCase();
        const txMobile = String(tx.customer?.mobile || '').replace(/\D/g, '');
        const contactMatch =
          (targetEmail && txEmail === targetEmail) ||
          (targetPhone && txMobile && txMobile.endsWith(targetPhone.slice(-9)));

        const txTimeMs = Number(tx.createdAt || 0);
        const timeOk = !orderMs || !txTimeMs || txTimeMs >= orderMs - 5 * 60 * 1000;
        return Boolean(contactMatch && timeOk);
      });
    };

    for (const o of pendingStore) {
      const matched = matchTx(
        o.customer.email,
        o.customer.phone,
        o.total,
        o.paymentDetails?.invoiceId,
        o.createdAt
      );
      if (matched) {
        usedTxIds.add(matched.id);
        await updateOrderStatus(o.id, 'PROCESSING', 'PAID', {
          provider: 'mayar',
          transactionId: matched.id,
          mayarTransactionId: matched.id,
          invoiceId: matched.paymentLinkId || o.paymentDetails?.invoiceId,
          channel: matched.paymentMethod || 'MAYAR',
        });
        updatedCount++;
      }
    }

    for (const so of pendingStrava) {
      const matched = matchTx(
        so.customer.email,
        so.customer.phone,
        so.total,
        so.paymentDetails?.invoiceId,
        so.createdAt
      );
      if (matched) {
        usedTxIds.add(matched.id);
        const nextStatus =
          so.stravaData?.stravaUrl || (so.customer?.notes && /strava/i.test(so.customer.notes))
            ? 'Proses Desain'
            : 'Dibayar — Data Belum Lengkap';
        await updateStravaOrderStatus(
          so.id,
          nextStatus,
          {
            total: so.total,
            shippingFee: so.shippingFee,
            paymentStatus: 'Lunas',
            paymentVerified: true,
            paymentVerifiedAt: new Date().toISOString(),
            paymentDetails: {
              ...so.paymentDetails,
              provider: 'mayar',
              paymentStatus: 'Lunas',
              paymentVerified: true,
              paymentVerifiedAt: new Date().toISOString(),
              transactionId: matched.id,
              mayarTransactionId: matched.id,
              paidAt: new Date().toISOString(),
              channel: matched.paymentMethod || 'MAYAR',
            },
          },
          true,
          true // skipStatusEmail: avoid duplicate email with sendOrderConfirmationEmail below
        );
        await Promise.allSettled([
          sendOrderConfirmationEmail({
            toEmail: so.customer.email,
            customerName: so.customer.fullName,
            orderNumber: so.orderNumber || so.id,
            itemTitle: `Keychain Custom Strava — ${so.variationName}`,
            itemPrice: Number(so.price || 0),
            shippingFee: Number(so.shippingFee || 0),
            total: Number(so.total || so.price || 0),
            paymentStatus: 'LUNAS',
          }).catch(() => {}),
          sendNewOrderAdminAlertEmail({
            orderNumber: so.orderNumber || so.id,
            orderType: 'PREORDER',
            eventType: 'PAYMENT_CONFIRMED',
            customerName: so.customer.fullName,
            customerEmail: so.customer.email,
            customerPhone: so.customer.phone,
            city: so.customer.city,
            itemTitle: `Keychain Custom Strava — ${so.variationName}`,
            itemPrice: Number(so.price || 0),
            shippingFee: Number(so.shippingFee || 0),
            total: Number(so.total || so.price || 0),
            stravaUrl: so.stravaData?.stravaUrl,
          }).catch(() => {}),
        ]);
        updatedCount++;
      }
    }

    return updatedCount;
  } catch (err) {
    console.warn('[MayarSync] Non-fatal sync warning:', err);
    return 0;
  }
}
