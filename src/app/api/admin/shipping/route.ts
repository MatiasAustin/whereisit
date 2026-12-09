import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

function maskApiKey(key?: string): string {
  if (!key || key.length < 12) return key ? '••••••••' : '';
  return `${key.slice(0, 14)}••••${key.slice(-6)}`;
}

async function readShippingConfig() {
  const envKey = process.env.BITESHIP_API_KEY?.trim() || '';
  const defaults = {
    provider: 'biteship',
    apiKey: envKey,
    originPostalCode: 41374,
    originAreaName: 'Kotabaru, Kab. Karawang, Jawa Barat',
    couriers: 'jne,jnt,sicepat,anteraja,pos',
    defaultWeightGrams: 100,
  };

  const supabase = await getResolvedSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase
      .from('store_settings')
      .select('data')
      .eq('id', 'shipping_config')
      .maybeSingle();
    if (data?.data) {
      return {
        ...defaults,
        ...data.data,
        apiKey: data.data.apiKey || envKey,
      };
    }
  }
  return defaults;
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('whereisit_admin_session');
    if (!verifyAdminSessionToken(session?.value)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const cfg = await readShippingConfig();
    return NextResponse.json({
      success: true,
      data: {
        provider: cfg.provider,
        hasApiKey: Boolean(cfg.apiKey),
        maskedApiKey: maskApiKey(cfg.apiKey),
        originPostalCode: cfg.originPostalCode,
        originAreaName: cfg.originAreaName,
        couriers: cfg.couriers,
        defaultWeightGrams: cfg.defaultWeightGrams,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memuat konfigurasi ongkir.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('whereisit_admin_session');
    if (!verifyAdminSessionToken(session?.value)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const existing = await readShippingConfig();

    const nextApiKey =
      typeof body.apiKey === 'string' && body.apiKey.trim().length > 8
        ? body.apiKey.trim()
        : existing.apiKey;

    const updated = {
      provider: 'biteship',
      apiKey: nextApiKey,
      originPostalCode: Number(body.originPostalCode) || existing.originPostalCode || 41374,
      originAreaName:
        typeof body.originAreaName === 'string' && body.originAreaName.trim()
          ? body.originAreaName.trim()
          : existing.originAreaName,
      couriers:
        typeof body.couriers === 'string' && body.couriers.trim()
          ? body.couriers.trim()
          : existing.couriers,
      defaultWeightGrams: Math.max(50, Number(body.defaultWeightGrams) || 100),
    };

    const supabase = await getResolvedSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: 'Supabase belum terhubung.' },
        { status: 500 }
      );
    }

    const { error } = await supabase.from('store_settings').upsert(
      {
        id: 'shipping_config',
        data: updated,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        provider: updated.provider,
        hasApiKey: Boolean(updated.apiKey),
        maskedApiKey: maskApiKey(updated.apiKey),
        originPostalCode: updated.originPostalCode,
        originAreaName: updated.originAreaName,
        couriers: updated.couriers,
        defaultWeightGrams: updated.defaultWeightGrams,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal menyimpan konfigurasi ongkir.' },
      { status: 500 }
    );
  }
}
