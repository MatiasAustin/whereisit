import { NextResponse } from 'next/server';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

interface ShippingConfig {
  provider?: string;
  apiKey?: string;
  originAreaId?: string;
  originAreaName?: string;
  originPostalCode?: number;
  couriers?: string;
  defaultWeightGrams?: number;
}

export interface ShippingRateOption {
  courierCode: string;
  courierName: string;
  serviceName: string;
  serviceType: string;
  price: number;
  duration: string;
}

// 1-hour in-memory caches to save Biteship per-request balance
const ratesCache = new Map<
  string,
  { expiresAt: number; rates: ShippingRateOption[]; resolvedPostalCode?: string }
>();
const areaCache = new Map<
  string,
  { expiresAt: number; areaId: string; postalCode?: string }
>();

async function getShippingConfig(): Promise<ShippingConfig> {
  const envKey = process.env.BITESHIP_API_KEY?.trim() || '';
  const fallback: ShippingConfig = {
    provider: 'biteship',
    apiKey: envKey,
    originPostalCode: 41374,
    originAreaName: 'Kotabaru, Kab. Karawang, Jawa Barat',
    couriers: 'jne,jnt,sicepat,anteraja,pos',
    defaultWeightGrams: 100,
  };

  try {
    const supabase = await getResolvedSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase
        .from('store_settings')
        .select('data')
        .eq('id', 'shipping_config')
        .maybeSingle();
      if (data?.data) {
        return {
          ...fallback,
          ...data.data,
          apiKey: data.data.apiKey || envKey,
        };
      }
    }
  } catch {}

  return fallback;
}

/**
 * POST /api/shipping/rates
 * Calculates real-time courier rates via Biteship using either:
 * - 5-digit `destinationPostalCode`, OR
 * - `destinationQuery` (e.g. "Kebayoran Baru, Jakarta Selatan") which resolves area_id + postal_code automatically.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawPostal = String(body.destinationPostalCode || '').replace(/\D/g, '');
    const destinationQuery = String(body.destinationQuery || '').trim();
    const weightGrams = Math.max(50, Number(body.weightGrams) || 100);
    const itemValue = Math.max(1000, Number(body.itemValue) || 119000);
    const itemName = String(body.itemName || 'WhereIsIt 3D Product');

    if (rawPostal.length !== 5 && destinationQuery.length < 3) {
      return NextResponse.json(
        { success: false, error: 'Pilih kecamatan/desa atau masukkan 5 digit kode pos tujuan.' },
        { status: 400 }
      );
    }

    const cfg = await getShippingConfig();
    if (!cfg.apiKey) {
      return NextResponse.json(
        { success: false, code: 'NOT_CONFIGURED', error: 'API ongkir Biteship belum dikonfigurasi.' },
        { status: 400 }
      );
    }

    const originPostal = Number(cfg.originPostalCode) || 41374;
    const weightBucket = Math.ceil(weightGrams / 1000) * 1000;
    const cacheKey = `${originPostal}-${rawPostal || destinationQuery.toLowerCase()}-${weightBucket}`;

    const cached = ratesCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json({
        success: true,
        cached: true,
        destinationPostalCode: rawPostal || cached.resolvedPostalCode || '',
        rates: cached.rates,
      });
    }

    let destinationAreaId = '';
    let resolvedPostalCode = rawPostal;

    // If no 5-digit postal code was provided, resolve destination area from Biteship Maps API
    if (rawPostal.length !== 5 && destinationQuery) {
      const areaKey = destinationQuery.toLowerCase();
      const cachedArea = areaCache.get(areaKey);
      if (cachedArea && cachedArea.expiresAt > Date.now()) {
        destinationAreaId = cachedArea.areaId;
        resolvedPostalCode = cachedArea.postalCode || '';
      } else {
        const areaRes = await fetch(
          `https://api.biteship.com/v1/maps/areas?countries=ID&input=${encodeURIComponent(destinationQuery)}&type=single`,
          { headers: { Authorization: cfg.apiKey } }
        );
        const areaJson = await areaRes.json().catch(() => ({}));
        if (areaRes.status === 402 || areaJson.code === 40200000) {
          return NextResponse.json(
            {
              success: false,
              code: 'INSUFFICIENT_BALANCE',
              error: 'Saldo API Biteship sedang kosong. Top up saldo Biteship untuk mengaktifkan cek ongkir otomatis.',
            },
            { status: 402 }
          );
        }
        const firstArea = Array.isArray(areaJson.areas) ? areaJson.areas[0] : null;
        if (!firstArea?.id) {
          return NextResponse.json(
            {
              success: false,
              error: 'Wilayah tujuan tidak ditemukan. Coba masukkan 5 digit kode pos secara manual.',
            },
            { status: 400 }
          );
        }
        destinationAreaId = String(firstArea.id);
        resolvedPostalCode = firstArea.postal_code ? String(firstArea.postal_code) : '';
        areaCache.set(areaKey, {
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
          areaId: destinationAreaId,
          postalCode: resolvedPostalCode,
        });
      }
    }

    const ratePayload: Record<string, any> = {
      origin_postal_code: originPostal,
      couriers: cfg.couriers || 'jne,jnt,sicepat,anteraja,pos',
      items: [
        {
          name: itemName,
          value: itemValue,
          weight: weightGrams,
          quantity: 1,
        },
      ],
    };

    if (resolvedPostalCode.length === 5) {
      ratePayload.destination_postal_code = Number(resolvedPostalCode);
    } else if (destinationAreaId) {
      ratePayload.destination_area_id = destinationAreaId;
    }

    const res = await fetch('https://api.biteship.com/v1/rates/couriers', {
      method: 'POST',
      headers: {
        Authorization: cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(ratePayload),
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 402 || data.code === 40200000) {
      return NextResponse.json(
        {
          success: false,
          code: 'INSUFFICIENT_BALANCE',
          error: 'Saldo API Biteship sedang kosong. Silakan top up saldo di dashboard Biteship agar cek ongkir aktif.',
        },
        { status: 402 }
      );
    }

    if (!res.ok || !data.success || !Array.isArray(data.pricing)) {
      return NextResponse.json(
        {
          success: false,
          error: data.error || 'Wilayah/kode pos tidak ditemukan atau layanan kurir tidak tersedia.',
        },
        { status: 400 }
      );
    }

    const rates: ShippingRateOption[] = data.pricing
      .filter((p: any) => typeof p.price === 'number' && p.price > 0)
      .map((p: any) => ({
        courierCode: String(p.courier_code || '').toLowerCase(),
        courierName: String(p.courier_name || p.company || '').toUpperCase(),
        serviceName: String(p.courier_service_name || p.service_name || 'Reguler'),
        serviceType: String(p.courier_service_code || p.type || ''),
        price: Math.round(Number(p.price)),
        duration: String(p.duration || p.shipment_duration_range || '2-4 hari'),
      }))
      .sort((a: ShippingRateOption, b: ShippingRateOption) => a.price - b.price);

    ratesCache.set(cacheKey, {
      expiresAt: Date.now() + 60 * 60 * 1000,
      rates,
      resolvedPostalCode,
    });

    return NextResponse.json({
      success: true,
      destinationPostalCode: resolvedPostalCode,
      rates,
    });
  } catch (err: any) {
    console.error('POST /api/shipping/rates error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal menghitung ongkos kirim.' },
      { status: 500 }
    );
  }
}
