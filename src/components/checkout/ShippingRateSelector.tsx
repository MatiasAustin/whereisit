'use client';

import React, { useState } from 'react';
import { Truck, Search, RefreshCw, AlertCircle, Check } from 'lucide-react';
import { formatRupiah } from '@/lib/utils';

export interface SelectedShippingRate {
  courierName: string;
  serviceName: string;
  price: number;
  duration: string;
  postalCode: string;
}

interface ShippingRateSelectorProps {
  itemName: string;
  itemValue: number;
  weightGrams?: number;
  selectedRate: SelectedShippingRate | null;
  onSelectRate: (rate: SelectedShippingRate | null) => void;
}

export default function ShippingRateSelector({
  itemName,
  itemValue,
  weightGrams = 100,
  selectedRate,
  onSelectRate,
}: ShippingRateSelectorProps) {
  const [postalCode, setPostalCode] = useState(selectedRate?.postalCode || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rates, setRates] = useState<
    {
      courierCode: string;
      courierName: string;
      serviceName: string;
      serviceType: string;
      price: number;
      duration: string;
    }[]
  >([]);

  const handleCheckRates = async () => {
    const clean = postalCode.replace(/\D/g, '');
    if (clean.length !== 5) {
      setError('Masukkan 5 digit kode pos tujuan (contoh: 12190).');
      return;
    }
    setLoading(true);
    setError('');
    setRates([]);
    onSelectRate(null);

    try {
      const res = await fetch('/api/shipping/rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationPostalCode: clean,
          weightGrams,
          itemValue,
          itemName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.code === 'INSUFFICIENT_BALANCE') {
          setError(
            'Cek ongkir otomatis sementara belum aktif — kamu tetap bisa checkout, ongkir akan dikonfirmasi via WhatsApp.'
          );
        } else {
          setError(data.error || 'Gagal cek ongkir. Pastikan kode pos benar.');
        }
        return;
      }

      const list = Array.isArray(data.rates) ? data.rates : [];
      setRates(list);
      if (list.length > 0) {
        const first = list[0];
        onSelectRate({
          courierName: first.courierName,
          serviceName: first.serviceName,
          price: first.price,
          duration: first.duration,
          postalCode: clean,
        });
      } else {
        setError('Tidak ada layanan kurir tersedia untuk kode pos tersebut.');
      }
    } catch {
      setError('Gagal menghubungi layanan cek ongkir.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3 pt-2 border-t border-[#ECE6DC]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#556473] flex items-center gap-1.5">
          <Truck className="w-3.5 h-3.5 text-[#5C7489]" />
          <span>Estimasi Ongkir Real-Time (dari Karawang)</span>
        </span>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={5}
          placeholder="Kode Pos Tujuan (5 digit, cth: 12190)"
          value={postalCode}
          onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleCheckRates();
            }
          }}
          className="flex-1 h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-sm font-mono focus:outline-none focus:border-[#5C7489]"
        />
        <button
          type="button"
          onClick={handleCheckRates}
          disabled={loading || postalCode.length !== 5}
          className="h-11 px-4 rounded-xl bg-[#EDF3F7] hover:bg-[#DCE7F0] border border-[#C5D5E2] text-[#3E5161] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 transition-colors"
        >
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Search className="w-3.5 h-3.5" />
          )}
          <span>{loading ? 'Cek...' : 'Cek Ongkir'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      {rates.length > 0 && (
        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {rates.slice(0, 8).map((r, idx) => {
            const isSelected =
              selectedRate?.courierName === r.courierName &&
              selectedRate?.serviceName === r.serviceName &&
              selectedRate?.price === r.price;
            return (
              <button
                key={`${r.courierCode}-${r.serviceType}-${idx}`}
                type="button"
                onClick={() =>
                  onSelectRate({
                    courierName: r.courierName,
                    serviceName: r.serviceName,
                    price: r.price,
                    duration: r.duration,
                    postalCode,
                  })
                }
                className={`w-full p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-[#EDF3F7] border-[#5C7489] ring-1 ring-[#5C7489]'
                    : 'bg-white border-[#E8E2D7] hover:border-[#8BA1B4]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#14191F]">
                      {r.courierName} — {r.serviceName}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#5C7489] shrink-0" />}
                  </div>
                  <span className="text-[11px] text-[#6C7E8E]">Estimasi {r.duration}</span>
                </div>
                <span className="text-xs sm:text-sm font-black font-mono text-[#14191F] shrink-0">
                  {formatRupiah(r.price)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
