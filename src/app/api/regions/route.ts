import { NextResponse } from 'next/server';

const BASE = 'https://emsifa.github.io/api-wilayah-indonesia/api';

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
};

/**
 * GET /api/regions?type=provinces|regencies|districts|villages&id=<parentId>
 * Proxies the free open-source Kemendagri Indonesian region dataset cleanly with CDN caching.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'provinces';
    const id = (searchParams.get('id') || '').replace(/[^0-9]/g, '');

    let targetUrl = `${BASE}/provinces.json`;
    if (type === 'regencies') {
      if (!id) return NextResponse.json({ success: false, error: 'Missing province id' }, { status: 400 });
      targetUrl = `${BASE}/regencies/${id}.json`;
    } else if (type === 'districts') {
      if (!id) return NextResponse.json({ success: false, error: 'Missing regency id' }, { status: 400 });
      targetUrl = `${BASE}/districts/${id}.json`;
    } else if (type === 'villages') {
      if (!id) return NextResponse.json({ success: false, error: 'Missing district id' }, { status: 400 });
      targetUrl = `${BASE}/villages/${id}.json`;
    }

    const res = await fetch(targetUrl, { next: { revalidate: 86400 } });
    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: 'Gagal memuat data wilayah Indonesia.' },
        { status: 502 }
      );
    }

    const data = await res.json();
    return NextResponse.json(
      { success: true, data: Array.isArray(data) ? data : [] },
      { headers: CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memuat data wilayah.' },
      { status: 500 }
    );
  }
}
