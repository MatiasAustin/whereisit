import { NextResponse } from 'next/server';
import { generateOrderId } from '@/lib/mayar';
import { createPaymentCheckout, PAYMENT_GATEWAY_CATALOG } from '@/lib/paymentGateway';
import { CLICKY_SHIPPING_RATES, ClickyShippingRegion, normalizeVariationId } from '@/lib/clicky';
import { ensureCustomerAccountFromOrder } from '@/lib/customerAuth';
import { sendOrderConfirmationEmail, sendNewOrderAdminAlertEmail } from '@/lib/orderEmail';
import { STRAVA_PRODUCT_CONFIG } from '@/data/stravaKeychainConfig';
import {
  createStravaOrder,
  getStravaOrderById,
  getStravaVariations,
  getProducts,
  createOrder,
  deleteOrder,
  getOrderById,
  updateOrderStatus,
  getPaymentGatewaysConfig,
  getDiscounts,
  updateDiscount,
} from '@/lib/storage';
import { calculateVoucherDiscount } from '@/lib/voucherHelper';
import { PaymentGatewayId, StravaPreOrder } from '@/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const config = await getPaymentGatewaysConfig();
    const activeMeta =
      PAYMENT_GATEWAY_CATALOG.find((g) => g.id === config.activeGateway) ||
      PAYMENT_GATEWAY_CATALOG[0];

    return NextResponse.json({
      success: true,
      activeGateway: config.activeGateway,
      gatewayName: activeMeta.name,
      environment: (config.gateways as any)[config.activeGateway]?.environment || 'production',
      supportedChannels: activeMeta.supportedChannels,
      catalog: PAYMENT_GATEWAY_CATALOG.map((g) => ({
        ...g,
        enabled: Boolean((config.gateways as any)[g.id]?.enabled),
        isActive: config.activeGateway === g.id,
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Gagal memuat info payment gateway' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      orderType = 'strava-preorder',
      customer,
      variationId,
      shippingRegion,
      existingOrderId,
      items,
      subtotal,
      shippingFee: rawShippingFee,
      shippingCarrier,
      paymentMethod,
      gateway,
      voucherCode,
    } = body;

    if (!customer?.fullName?.trim()) {
      return NextResponse.json({ success: false, error: 'Nama lengkap wajib diisi' }, { status: 400 });
    }
    if (!customer?.phone?.trim() || customer.phone.replace(/\D/g, '').length < 8) {
      return NextResponse.json(
        { success: false, error: 'Nomor WhatsApp / HP wajib diisi dengan benar' },
        { status: 400 }
      );
    }
    if (!customer?.address?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Alamat pengiriman wajib diisi' },
        { status: 400 }
      );
    }

    const gwConfig = await getPaymentGatewaysConfig();
    const selectedGateway: PaymentGatewayId = gateway || gwConfig.activeGateway || 'mayar';
    const gwMeta =
      PAYMENT_GATEWAY_CATALOG.find((g) => g.id === selectedGateway) || PAYMENT_GATEWAY_CATALOG[0];
    const reqOrigin = request.headers.get('origin');
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL ||
      (reqOrigin && reqOrigin.startsWith('http') ? reqOrigin : 'https://www.whereisitofc.store');
    const cleanEmail =
      customer?.email?.trim() && customer.email.includes('@')
        ? customer.email.trim()
        : `${customer.phone.replace(/\D/g, '')}@whereisit.studio`;

    // Helper: validate & compute server-side voucher discount
    const applyServerVoucher = async (sub: number, ship: number) => {
      const cleanCode = String(voucherCode || '').trim().toUpperCase();
      if (!cleanCode) return { discountAmount: 0, effectiveShipping: ship, appliedCode: '' };
      try {
        const all = await getDiscounts();
        const found = all.find(
          (d) =>
            String(d.code || '').trim().toUpperCase() === cleanCode &&
            d.status === 'ACTIVE' &&
            (!d.usageLimit || d.usageCount < d.usageLimit) &&
            (!d.endsAt || new Date(d.endsAt).getTime() >= Date.now()) &&
            (!d.minPurchase || sub >= d.minPurchase)
        );
        if (!found) return { discountAmount: 0, effectiveShipping: ship, appliedCode: '' };
        const { discountAmount } = calculateVoucherDiscount(found, sub, ship);
        const effectiveShipping =
          found.type === 'FREE_SHIPPING' ? Math.max(0, ship - discountAmount) : ship;
        await updateDiscount(found.id, { usageCount: (found.usageCount || 0) + 1 }).catch(() => {});
        return { discountAmount, effectiveShipping, appliedCode: found.code };
      } catch {
        return { discountAmount: 0, effectiveShipping: ship, appliedCode: '' };
      }
    };

    // =========================================================================
    // FLOW A: REGULAR STORE CART ORDER
    // =========================================================================
    if (orderType === 'store-order') {
      if (!Array.isArray(items) || items.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Keranjang belanja kosong' },
          { status: 400 }
        );
      }

      // Server-side price lookup: never trust client-submitted item.price or subtotal
      const catalogProducts = await getProducts();
      const verifiedItems: any[] = [];
      for (const item of items) {
        const prod = catalogProducts.find((p) => p.id === item.productId);
        if (!prod) {
          return NextResponse.json(
            { success: false, error: `Produk tidak ditemukan: ${item.productId || 'unknown'}` },
            { status: 400 }
          );
        }
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        verifiedItems.push({
          ...item,
          productName: prod.name,
          price: Number(prod.price),
          quantity: qty,
        });
      }

      const computedSubtotal = verifiedItems.reduce(
        (acc: number, item: any) => acc + item.price * item.quantity,
        0
      );

      let rawShip = 16000;
      if (rawShippingFee !== undefined && rawShippingFee !== null && rawShippingFee !== '') {
        const parsedShip = Number(rawShippingFee);
        if (!Number.isFinite(parsedShip) || parsedShip < 5000) {
          return NextResponse.json(
            { success: false, error: 'Ongkos kirim tidak valid (minimal Rp 5.000).' },
            { status: 400 }
          );
        }
        rawShip = parsedShip;
      }

      const voucherRes = await applyServerVoucher(computedSubtotal, rawShip);
      const computedShipping = voucherRes.effectiveShipping;
      const productDiscount =
        voucherRes.appliedCode && computedShipping === rawShip ? voucherRes.discountAmount : 0;
      const total = Math.max(1000, computedSubtotal - productDiscount + computedShipping);

      let order = existingOrderId ? await getOrderById(existingOrderId) : undefined;
      if (order && (order.paymentStatus === 'PAID' || order.paymentStatus === 'VERIFIED')) {
        return NextResponse.json(
          { success: false, error: 'Pesanan ini sudah dibayar.' },
          { status: 400 }
        );
      }
      if (!order) {
        order = await createOrder({
          customer: {
            fullName: customer.fullName.trim(),
            email: cleanEmail,
            phone: customer.phone.trim(),
            address: customer.address.trim(),
            city: customer.city?.trim() || 'Jakarta',
            postalCode: customer.postalCode?.trim() || '',
            notes: customer.notes?.trim() || '',
          },
          items: verifiedItems,
          subtotal: computedSubtotal,
          shippingFee: computedShipping,
          total,
          shippingCarrier: shippingCarrier || 'Ekspedisi Reguler',
          paymentMethod: paymentMethod || gwMeta.name,
          paymentStatus: 'PENDING',
          orderStatus: 'PENDING',
          paymentGateway: selectedGateway,
        });
      }

      const redirectUrl = `${siteUrl}/payment-success?orderId=${encodeURIComponent(order.orderNumber)}`;
      const lineItems = verifiedItems.map((item: any, idx: number) => {
        let itemRate = item.price;
        if (idx === 0 && productDiscount > 0) {
          const totalItemVal = item.price * item.quantity;
          itemRate = Math.max(1000, Math.round((totalItemVal - productDiscount) / item.quantity));
        }
        return {
          id: item.productId,
          name: item.productName || 'WhereIsIt 3D Object',
          description: `${item.productName}${item.selectedColor ? ` (${item.selectedColor})` : ''}${idx === 0 && productDiscount > 0 ? ` (Diskon Voucher ${voucherRes.appliedCode})` : ''}`,
          quantity: item.quantity,
          price: itemRate,
        };
      });

      if (computedShipping > 0) {
        lineItems.push({
          id: 'SHIPPING',
          name: `Ongkos Kirim (${shippingCarrier || 'Reguler'})`,
          description: `Ongkos Kirim (${shippingCarrier || 'Reguler'})`,
          quantity: 1,
          price: computedShipping,
        });
      }

      const paymentRes = await createPaymentCheckout({
        orderId: order.orderNumber,
        orderType: 'store-order',
        customer: {
          name: order.customer.fullName,
          email: order.customer.email,
          phone: order.customer.phone,
          address: order.customer.address,
          city: order.customer.city,
          postalCode: order.customer.postalCode,
        },
        items: lineItems,
        amount: total,
        description: `WhereIsIt Store Order #${order.orderNumber}`,
        redirectUrl,
        gateway: selectedGateway,
      });

      if (!paymentRes.success || !paymentRes.paymentUrl) {
        if (!existingOrderId) {
          await deleteOrder(order.id).catch(() => {});
        }
        return NextResponse.json(
          {
            success: false,
            error: paymentRes.error || `Gagal membuat link pembayaran ${gwMeta.name}.`,
          },
          { status: 502 }
        );
      }

      await updateOrderStatus(order.id, 'PENDING', 'PENDING', {
        provider: selectedGateway,
        invoiceId: paymentRes.invoiceId,
        transactionId: paymentRes.transactionId,
        paymentUrl: paymentRes.paymentUrl,
        environment: paymentRes.environment,
      });

      await ensureCustomerAccountFromOrder({
        name: order.customer.fullName,
        email: order.customer.email,
        phone: order.customer.phone,
      });

      await Promise.allSettled([
        sendOrderConfirmationEmail({
          toEmail: order.customer.email,
          customerName: order.customer.fullName,
          orderNumber: order.orderNumber,
          itemTitle: items[0]?.productName || 'Pesanan WhereIsIt Studio',
          itemPrice: computedSubtotal,
          shippingFee: computedShipping,
          total,
          paymentStatus: 'PENDING',
          paymentUrl: paymentRes.paymentUrl,
        }).catch(() => {}),
        sendNewOrderAdminAlertEmail({
          orderNumber: order.orderNumber,
          orderType: 'STORE',
          eventType: 'NEW_ORDER',
          customerName: order.customer.fullName,
          customerEmail: order.customer.email,
          customerPhone: order.customer.phone,
          city: order.customer.city,
          itemTitle: items[0]?.productName || 'Pesanan WhereIsIt Studio',
          itemPrice: computedSubtotal,
          shippingFee: computedShipping,
          total,
        }).catch(() => {}),
      ]);

      return NextResponse.json({
        success: true,
        orderId: order.orderNumber,
        order,
        provider: selectedGateway,
        environment: paymentRes.environment,
        invoiceId: paymentRes.invoiceId,
        paymentUrl: paymentRes.paymentUrl,
        isSandbox: paymentRes.isSandboxSimulation,
      });
    }

    // =========================================================================
    // FLOW B: STRAVA 3D KEYCHAIN PRE-ORDER (Batch 2 with Region & 3 Variations)
    // =========================================================================
    const variations = await getStravaVariations();
    const rawVarId = String(variationId || '').trim();
    const rawVarLower = rawVarId.toLowerCase();
    const normVarId = normalizeVariationId(rawVarId);
    const variation =
      variations.find(
        (v) =>
          v.id === rawVarId ||
          v.id.toLowerCase() === rawVarLower ||
          v.name.toLowerCase() === rawVarLower
      ) ||
      variations.find((v) => normalizeVariationId(v.id) === normVarId) ||
      variations[0];

    const validRegion: ClickyShippingRegion =
      shippingRegion === 'Luar Jabodetabek' ? 'Luar Jabodetabek' : 'Jabodetabek';
    let shippingFee = CLICKY_SHIPPING_RATES[validRegion] || 16000;
    if (rawShippingFee !== undefined && rawShippingFee !== null && rawShippingFee !== '') {
      const parsedShip = Number(rawShippingFee);
      if (!Number.isFinite(parsedShip) || parsedShip < 5000) {
        return NextResponse.json(
          { success: false, error: 'Ongkos kirim tidak valid (minimal Rp 5.000).' },
          { status: 400 }
        );
      }
      shippingFee = parsedShip;
    }

    let orderId = existingOrderId;
    let existingOrder: StravaPreOrder | undefined;

    if (orderId) {
      existingOrder = await getStravaOrderById(orderId);
      if (existingOrder && existingOrder.status !== 'Menunggu Pembayaran') {
        return NextResponse.json(
          { success: false, error: 'Pesanan ini sudah dibayar atau sedang diproses.' },
          { status: 400 }
        );
      }
    }

    if (!existingOrder) {
      orderId = generateOrderId();
    } else {
      orderId = existingOrder.id;
    }

    const price = variation.price;
    const stravaVoucher = await applyServerVoucher(price, shippingFee);
    const effectiveShippingFee = stravaVoucher.effectiveShipping;
    const stravaProductDiscount =
      stravaVoucher.appliedCode && effectiveShippingFee === shippingFee
        ? stravaVoucher.discountAmount
        : 0;
    const total = Math.max(1000, price - stravaProductDiscount + effectiveShippingFee);
    const redirectUrl = `${siteUrl}/payment-success?orderId=${encodeURIComponent(orderId)}`;

    const combinedNotes = [
      customer.notes?.trim() || '',
      stravaVoucher.appliedCode
        ? `Voucher: ${stravaVoucher.appliedCode} (-Rp${stravaVoucher.discountAmount.toLocaleString('id-ID')})`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    // Auto-extract Strava PO form answers from customer.notes into structured stravaData
    const extractStravaDataFromNotes = (notesText: string) => {
      const lines = notesText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      let stravaUrl = '';
      let keychainName = '';
      let pace = '';
      let routeColor = '';
      let eventName = '';

      for (const line of lines) {
        const idx = line.indexOf(':');
        if (idx === -1) continue;
        const key = line.slice(0, idx).trim().toLowerCase();
        const val = line.slice(idx + 1).trim();
        if (!val) continue;
        if (key.includes('strava')) {
          const urlMatch = val.match(/https?:\/\/\S+/i);
          stravaUrl = urlMatch ? urlMatch[0] : val;
        } else if (key.includes('keychain') || (key.includes('nama') && key.includes('cetak'))) {
          keychainName = val;
        } else if (key.includes('pace')) {
          pace = val;
        } else if (key.includes('warna')) {
          routeColor = val;
        } else if (key.includes('event')) {
          eventName = val;
        }
      }

      if (!stravaUrl) {
        const anyUrl = notesText.match(/https?:\/\/(?:www\.)?(?:strava\.app\.link|strava\.com)\/\S+/i);
        if (anyUrl) stravaUrl = anyUrl[0];
      }

      if (!stravaUrl && !keychainName && !pace && !routeColor) return undefined;
      return {
        stravaUrl,
        images: [],
        eventName: eventName || keychainName || customer.fullName.trim(),
        eventDate: '',
        distance: '',
        pace,
        duration: '',
        keychainName: keychainName || customer.fullName.trim(),
        routeColor,
        engravedText: keychainName || '',
        adminNotes: routeColor ? `Warna Route: ${routeColor}` : '',
        submittedAt: new Date().toISOString(),
      };
    };

    const rawEventLogoUrl = String(body.eventLogoUrl || '').trim();
    const baseStravaData = existingOrder?.stravaData || extractStravaDataFromNotes(combinedNotes);
    const parsedStravaData = baseStravaData
      ? {
          ...baseStravaData,
          ...(rawEventLogoUrl ? { eventLogoUrl: rawEventLogoUrl } : {}),
        }
      : rawEventLogoUrl
      ? {
          stravaUrl: '',
          images: [],
          eventName: customer.fullName.trim(),
          eventDate: '',
          distance: '',
          pace: '',
          duration: '',
          keychainName: customer.fullName.trim(),
          eventLogoUrl: rawEventLogoUrl,
          submittedAt: new Date().toISOString(),
        }
      : undefined;

    const rawCustomRequest = String(body.customRequestNote || '').trim();
    const initialProduction: StravaPreOrder['production'] = {
      ...(existingOrder?.production || {}),
      ...(body.shippingCourier || shippingCarrier
        ? {
            courier: String(body.shippingCourier || shippingCarrier).trim(),
            courierName: String(body.shippingCourier || shippingCarrier).trim(),
          }
        : {}),
      ...(rawCustomRequest
        ? {
            customRequests: [
              {
                id: `req-${Date.now()}-checkout`,
                text: rawCustomRequest,
                source: 'CUSTOMER' as const,
                author: customer.fullName.trim() || 'Customer',
                createdAt: new Date().toISOString(),
              },
              ...(Array.isArray(existingOrder?.production?.customRequests)
                ? existingOrder.production.customRequests
                : []),
            ],
          }
        : {}),
    };

    const newOrder: StravaPreOrder = {
      id: orderId,
      orderNumber: orderId,
      productType: 'keychain-strava',
      variationId: variation.id,
      variationName: variation.name,
      customer: {
        fullName: customer.fullName.trim(),
        email: cleanEmail,
        phone: customer.phone.trim(),
        address: customer.address.trim(),
        city: customer.city?.trim() || validRegion,
        postalCode: customer.postalCode?.trim() || '',
        notes: rawCustomRequest
          ? `${combinedNotes}${combinedNotes ? '\n' : ''}Catatan / Custom Request: ${rawCustomRequest}`
          : combinedNotes,
      },
      price,
      subtotal: price,
      shippingFee: effectiveShippingFee,
      shippingRegion: validRegion,
      shippingCourier: String(body.shippingCourier || shippingCarrier || '').trim() || undefined,
      total,
      status:
        existingOrder?.status === 'Dibayar — Data Belum Lengkap'
          ? existingOrder.status
          : 'Menunggu Pembayaran',
      paymentMethod: `${gwMeta.name} (QRIS, VA, E-Wallet, Kartu)`,
      ...(parsedStravaData ? { stravaData: parsedStravaData } : {}),
      ...(Object.keys(initialProduction).length > 0 ? { production: initialProduction } : {}),
      createdAt: existingOrder?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await createStravaOrder(newOrder);
    await ensureCustomerAccountFromOrder({
      name: newOrder.customer.fullName,
      email: newOrder.customer.email,
      phone: newOrder.customer.phone,
    });

    const discountedUnitPrice = Math.max(1000, variation.price - stravaProductDiscount);
    const checkoutItems = [
      {
        id: variation.id,
        name: `${STRAVA_PRODUCT_CONFIG.shortName || STRAVA_PRODUCT_CONFIG.name} - ${variation.name}`,
        description: `${STRAVA_PRODUCT_CONFIG.shortName || STRAVA_PRODUCT_CONFIG.name} (${variation.name})${stravaProductDiscount > 0 ? ` — Diskon ${stravaVoucher.appliedCode}` : ''}`,
        quantity: 1,
        price: discountedUnitPrice,
      },
    ];

    if (effectiveShippingFee > 0) {
      checkoutItems.push({
        id: 'SHIPPING',
        name: `Ongkos Kirim (${validRegion})`,
        description: `Ongkos Kirim (${validRegion})`,
        quantity: 1,
        price: effectiveShippingFee,
      });
    }

    const paymentRes = await createPaymentCheckout({
      orderId,
      orderType: 'strava-preorder',
      variationId: variation.id,
      shippingRegion: validRegion,
      customer: {
        name: newOrder.customer.fullName,
        email: newOrder.customer.email,
        phone: newOrder.customer.phone,
        address: newOrder.customer.address,
        city: newOrder.customer.city,
        postalCode: newOrder.customer.postalCode,
      },
      items: checkoutItems,
      amount: total,
      description: `Keychain Strava (${variation.name}) - Order #${orderId}`,
      redirectUrl,
      gateway: selectedGateway,
    });

    if (!paymentRes.success || !paymentRes.paymentUrl) {
      console.error(`[Checkout ${selectedGateway}] Error:`, paymentRes.error);
      return NextResponse.json(
        {
          success: false,
          error:
            paymentRes.error ||
            `Gagal membuat invoice pembayaran ${gwMeta.name}. Silakan coba lagi.`,
        },
        { status: 502 }
      );
    }

    newOrder.paymentDetails = {
      provider: selectedGateway,
      invoiceId: paymentRes.invoiceId,
      transactionId: paymentRes.transactionId,
      paymentUrl: paymentRes.paymentUrl,
      environment: paymentRes.environment,
      shippingRegion: validRegion,
    };
    await createStravaOrder(newOrder);
    await ensureCustomerAccountFromOrder({
      name: newOrder.customer.fullName,
      email: newOrder.customer.email,
      phone: newOrder.customer.phone,
    });

    await Promise.allSettled([
      sendOrderConfirmationEmail({
        toEmail: newOrder.customer.email,
        customerName: newOrder.customer.fullName,
        orderNumber: newOrder.orderNumber,
        itemTitle: `Keychain Custom Strava — ${newOrder.variationName}`,
        itemPrice: price,
        shippingFee: effectiveShippingFee,
        total,
        paymentStatus: 'PENDING',
        paymentUrl: paymentRes.paymentUrl,
      }).catch(() => {}),
      sendNewOrderAdminAlertEmail({
        orderNumber: newOrder.orderNumber,
        orderType: 'PREORDER',
        eventType: 'NEW_ORDER',
        customerName: newOrder.customer.fullName,
        customerEmail: newOrder.customer.email,
        customerPhone: newOrder.customer.phone,
        city: newOrder.customer.city,
        itemTitle: `Keychain Custom Strava — ${newOrder.variationName}`,
        itemPrice: price,
        shippingFee: effectiveShippingFee,
        total,
        stravaUrl: newOrder.stravaData?.stravaUrl,
        notes: newOrder.customer.notes,
      }).catch(() => {}),
    ]);

    return NextResponse.json({
      success: true,
      orderId,
      orderNumber: orderId,
      provider: selectedGateway,
      environment: paymentRes.environment,
      invoiceId: paymentRes.invoiceId,
      paymentUrl: paymentRes.paymentUrl,
      price,
      shippingFee,
      shippingRegion: validRegion,
      total,
      variationId: variation.id,
      variationName: variation.name,
      isSandbox: paymentRes.isSandboxSimulation,
    });
  } catch (error: any) {
    console.error('[Unified Checkout] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Terjadi kesalahan saat memproses checkout.',
      },
      { status: 500 }
    );
  }
}
