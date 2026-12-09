import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { 
  getProducts, 
  getOrders, 
  getStravaOrders,
  getCustomers, 
  getDesignInquiries, 
  getCharacterInquiries,
  getReviews,
  getStoreSettings
} from '@/lib/storage';
import { syncPendingOrdersWithMayar } from '@/lib/mayarSync';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
  }
    await syncPendingOrdersWithMayar();
    const products = await getProducts();
    const orders = await getOrders();
    const stravaOrders = await getStravaOrders();
    const customers = await getCustomers();
    const designInquiries = await getDesignInquiries();
    const characterInquiries = await getCharacterInquiries();
    const reviews = await getReviews();
    const settings = await getStoreSettings();

    const realStravaOrders = stravaOrders.filter(
      (o) => !o.isExample && !String(o.id || '').includes('EXAMPLE')
    );

    const resolveStravaPayment = (o: (typeof realStravaOrders)[number]) => {
      const val = Number(o.total || o.price || 0);
      const rawPay = String(o.paymentStatus || '').trim();
      const isCancelled = o.status === 'Batal' || rawPay === 'Batal';
      if (isCancelled) {
        return { kind: 'CANCELLED' as const, paidAmount: 0, pendingAmount: 0, label: 'FAILED' as const };
      }
      const isLunas =
        rawPay === 'Lunas' ||
        rawPay === 'PAID' ||
        rawPay === 'VERIFIED' ||
        (Boolean(o.paymentVerified) && rawPay !== 'DP') ||
        (rawPay === '' && o.status !== 'Menunggu Pembayaran' && o.status !== 'Baru');
      if (isLunas) {
        return { kind: 'PAID' as const, paidAmount: val, pendingAmount: 0, label: 'PAID' as const };
      }
      if (rawPay === 'DP') {
        const dp = Math.min(val, Math.max(0, Number(o.dpPaid ?? o.paymentDetails?.dpPaid ?? 0)));
        const rem = Math.max(0, val - dp);
        return { kind: 'DP' as const, paidAmount: dp, pendingAmount: rem, label: 'DP' as const };
      }
      return { kind: 'PENDING' as const, paidAmount: 0, pendingAmount: val, label: 'PENDING' as const };
    };

    const paidStoreOrders = orders.filter(
      (o) => o.paymentStatus === 'PAID' || o.paymentStatus === 'VERIFIED'
    );
    const pendingStoreOrders = orders.filter((o) => o.paymentStatus === 'PENDING');

    const stravaEvaluated = realStravaOrders.map((o) => ({
      order: o,
      pay: resolveStravaPayment(o),
    }));

    const paidStravaList = stravaEvaluated.filter((e) => e.pay.kind === 'PAID' || e.pay.kind === 'DP');
    const pendingStravaList = stravaEvaluated.filter((e) => e.pay.pendingAmount > 0);

    const storeSales = paidStoreOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
    const stravaSales = paidStravaList.reduce((sum, e) => sum + e.pay.paidAmount, 0);
    const totalSales = storeSales + stravaSales;

    const pendingStoreSales = pendingStoreOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
    const pendingStravaSales = pendingStravaList.reduce((sum, e) => sum + e.pay.pendingAmount, 0);
    const pendingSales = pendingStoreSales + pendingStravaSales;
    const pendingOrdersCount = pendingStoreOrders.length + pendingStravaList.length;

    const totalOrders = paidStoreOrders.length + paidStravaList.length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0;
    const totalCatalogValue = products.reduce((sum, p) => sum + p.price * p.stock, 0);
    const lowStockItems = products.filter((p) => p.stock <= 5);
    const pendingInquiriesCount = 
      designInquiries.filter((d) => d.status === 'NEW').length + 
      characterInquiries.filter((c) => c.status === 'NEW').length;

    // Harmonize recent orders from regular store and Strava pre-orders
    const mappedStravaOrders = stravaEvaluated.map(({ order: so, pay }) => ({
      id: so.id,
      orderNumber: so.orderNumber || so.id,
      customer: {
        fullName: so.customer?.fullName || 'Pelari',
        city: so.customer?.city || 'Online',
      },
      items: [
        {
          productName: `Keychain Custom Strava (${so.variationName})`,
          quantity: so.qty || 1,
          price: so.price,
        },
      ],
      shippingCarrier: so.production?.courierName || 'SiCepat / JNE',
      paymentStatus: pay.label,
      orderStatus: so.status,
      total: so.total || so.price,
      createdAt: so.createdAt,
    }));

    const recentOrders = [...orders, ...mappedStravaOrders]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);

    return NextResponse.json({
      success: true,
      data: {
        totalSales,
        pendingSales,
        pendingOrdersCount,
        totalOrders,
        avgOrderValue,
        totalCatalogValue,
        totalProducts: products.length,
        totalCustomers: customers.length,
        lowStockCount: lowStockItems.length,
        pendingInquiriesCount,
        recentOrders,
        lowStockItems: lowStockItems.slice(0, 5),
        recentDesignInquiries: designInquiries.slice(0, 3),
        recentCharacterInquiries: characterInquiries.slice(0, 3),
        recentReviews: reviews.slice(0, 3),
        settings,
      }
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to fetch overview data' }, { status: 500 });
  }
}
