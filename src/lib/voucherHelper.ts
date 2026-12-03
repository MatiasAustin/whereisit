import { Discount } from '@/types';

export function calculateVoucherDiscount(
  voucher: Discount,
  subtotal: number,
  shippingFee: number
): { discountAmount: number; label: string } {
  if (voucher.type === 'FREE_SHIPPING') {
    const cap = Number(voucher.value || 0);
    const amount = cap > 0 ? Math.min(shippingFee, cap) : shippingFee;
    return {
      discountAmount: Math.max(0, Math.round(amount)),
      label:
        cap > 0
          ? `Gratis Ongkir (maks. Rp${cap.toLocaleString('id-ID')})`
          : 'Gratis Ongkir 100%',
    };
  }
  if (voucher.type === 'PERCENTAGE') {
    const pct = Math.max(0, Math.min(100, Number(voucher.value || 0)));
    return {
      discountAmount: Math.round((subtotal * pct) / 100),
      label: `Diskon ${pct}%`,
    };
  }
  const fixed = Math.max(0, Number(voucher.value || 0));
  return {
    discountAmount: Math.min(subtotal, Math.round(fixed)),
    label: `Potongan Rp${fixed.toLocaleString('id-ID')}`,
  };
}
