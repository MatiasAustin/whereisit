import { getActiveMayarConfig } from '@/lib/mayar';
import {
  getOrders,
  updateOrderStatus,
  getStravaOrders,
  updateStravaOrderStatus,
} from '@/lib/storage';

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

    const usedTxIds = new Set<string>();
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
        await updateStravaOrderStatus(so.id, 'Dibayar — Data Belum Lengkap', {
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
        });
        updatedCount++;
      }
    }

    return updatedCount;
  } catch (err) {
    console.warn('[MayarSync] Non-fatal sync warning:', err);
    return 0;
  }
}
