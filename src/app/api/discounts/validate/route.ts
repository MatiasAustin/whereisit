import { NextResponse } from 'next/server';
import { getDiscounts } from '@/lib/storage';
import { calculateVoucherDiscount } from '@/lib/voucherHelper';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawCode = String(body.code || '').trim().toUpperCase();
    const subtotal = Math.max(0, Number(body.subtotal || 0));
    const shippingFee = Math.max(0, Number(body.shippingFee || 0));

    if (!rawCode) {
      return NextResponse.json(
        { success: false, error: 'Masukkan kode voucher terlebih dahulu.' },
        { status: 400 }
      );
    }

    const discounts = await getDiscounts();
    const voucher = discounts.find(
      (d) => String(d.code || '').trim().toUpperCase() === rawCode
    );

    if (!voucher) {
      return NextResponse.json(
        { success: false, error: `Kode voucher "${rawCode}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    if (voucher.status !== 'ACTIVE') {
      return NextResponse.json(
        { success: false, error: `Kode voucher "${rawCode}" sudah tidak aktif.` },
        { status: 400 }
      );
    }

    if (voucher.usageLimit && voucher.usageCount >= voucher.usageLimit) {
      return NextResponse.json(
        { success: false, error: `Kuota pemakaian voucher "${rawCode}" sudah habis.` },
        { status: 400 }
      );
    }

    if (voucher.endsAt && new Date(voucher.endsAt).getTime() < Date.now()) {
      return NextResponse.json(
        { success: false, error: `Kode voucher "${rawCode}" sudah kedaluwarsa.` },
        { status: 400 }
      );
    }

    if (voucher.minPurchase && subtotal < voucher.minPurchase) {
      return NextResponse.json(
        {
          success: false,
          error: `Minimal belanja Rp${Number(voucher.minPurchase).toLocaleString('id-ID')} untuk memakai voucher "${rawCode}".`,
        },
        { status: 400 }
      );
    }

    const { discountAmount, label } = calculateVoucherDiscount(voucher, subtotal, shippingFee);

    return NextResponse.json({
      success: true,
      data: {
        id: voucher.id,
        code: voucher.code,
        type: voucher.type,
        value: voucher.value,
        discountAmount,
        label,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memvalidasi kode voucher.' },
      { status: 500 }
    );
  }
}
