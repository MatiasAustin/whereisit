'use client';

import React, { useState, useEffect } from 'react';
import { Tag, CheckCircle2, X, RefreshCw, AlertCircle } from 'lucide-react';
import { formatRupiah } from '@/lib/utils';

export interface AppliedVoucher {
  id: string;
  code: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
  value: number;
  discountAmount: number;
  label: string;
}

interface VoucherInputProps {
  subtotal: number;
  shippingFee: number;
  appliedVoucher: AppliedVoucher | null;
  onApplyVoucher: (voucher: AppliedVoucher | null) => void;
}

export default function VoucherInput({
  subtotal,
  shippingFee,
  appliedVoucher,
  onApplyVoucher,
}: VoucherInputProps) {
  const [code, setCode] = useState(appliedVoucher?.code || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Recalculate discount amount automatically when subtotal or shippingFee changes
  useEffect(() => {
    if (!appliedVoucher) return;
    let nextAmount = 0;
    if (appliedVoucher.type === 'FREE_SHIPPING') {
      nextAmount =
        appliedVoucher.value > 0
          ? Math.min(shippingFee, appliedVoucher.value)
          : shippingFee;
    } else if (appliedVoucher.type === 'PERCENTAGE') {
      nextAmount = Math.round((subtotal * appliedVoucher.value) / 100);
    } else {
      nextAmount = Math.min(subtotal, appliedVoucher.value);
    }
    if (nextAmount !== appliedVoucher.discountAmount) {
      onApplyVoucher({ ...appliedVoucher, discountAmount: Math.max(0, nextAmount) });
    }
  }, [subtotal, shippingFee, appliedVoucher, onApplyVoucher]);

  const handleApply = async () => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setError('Masukkan kode voucher terlebih dahulu.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/discounts/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: clean,
          subtotal,
          shippingFee,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.data) {
        setError(data.error || 'Kode voucher tidak valid.');
        return;
      }
      onApplyVoucher(data.data);
      setCode(data.data.code);
    } catch {
      setError('Gagal memverifikasi kode voucher.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    onApplyVoucher(null);
    setCode('');
    setError('');
  };

  return (
    <div className="space-y-2 pt-2 border-t border-[#ECE6DC]">
      <span className="text-xs font-semibold uppercase tracking-wider text-[#556473] flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5 text-[#5C7489]" />
        <span>Kode Voucher / Promo</span>
      </span>

      {appliedVoucher ? (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-bold text-xs text-emerald-900 bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                  {appliedVoucher.code}
                </span>
                <span className="text-xs font-semibold text-emerald-800">
                  {appliedVoucher.label}
                </span>
              </div>
              <p className="text-[11px] text-emerald-700 mt-0.5">
                {appliedVoucher.type === 'FREE_SHIPPING' && shippingFee === 0
                  ? 'Voucher aktif — potongan ongkir otomatis diterapkan begitu kurir dipilih.'
                  : `Hemat ${formatRupiah(appliedVoucher.discountAmount)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRemove}
            className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 shrink-0"
            title="Hapus voucher"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                if (error) setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleApply();
                }
              }}
              placeholder="Masukkan kode voucher (cth: GRATISONGKIR)"
              className="flex-1 h-10 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-mono uppercase focus:outline-none focus:border-[#5C7489]"
            />
            <button
              type="button"
              onClick={handleApply}
              disabled={loading || !code.trim()}
              className="h-10 px-4 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40 transition-colors"
            >
              {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>Pakai</span>
            </button>
          </div>

          {error && (
            <p className="text-[11px] text-red-600 flex items-center gap-1.5 px-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
