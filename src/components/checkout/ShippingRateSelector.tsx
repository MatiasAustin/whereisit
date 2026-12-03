'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Truck, RefreshCw, AlertCircle, Check, MapPin } from 'lucide-react';
import { formatRupiah } from '@/lib/utils';

export interface SelectedShippingRate {
  courierName: string;
  serviceName: string;
  price: number;
  duration: string;
  postalCode: string;
}

export interface StructuredAddress {
  province: string;
  regency: string;
  district: string;
  village: string;
  detail: string;
  postalCode: string;
  fullAddress: string;
}

interface RegionOption {
  id: string;
  name: string;
}

interface ShippingRateSelectorProps {
  itemName: string;
  itemValue: number;
  weightGrams?: number;
  required?: boolean;
  selectedRate: SelectedShippingRate | null;
  onSelectRate: (rate: SelectedShippingRate | null) => void;
  onAddressChange?: (addr: StructuredAddress) => void;
}

function formatRegionTitle(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bDki\b/g, 'DKI')
    .replace(/\bDi\b/g, 'DI');
}

export default function ShippingRateSelector({
  itemName,
  itemValue,
  weightGrams = 100,
  required = true,
  selectedRate,
  onSelectRate,
  onAddressChange,
}: ShippingRateSelectorProps) {
  // Cascading Indonesian region state
  const [provinces, setProvinces] = useState<RegionOption[]>([]);
  const [regencies, setRegencies] = useState<RegionOption[]>([]);
  const [districts, setDistricts] = useState<RegionOption[]>([]);
  const [villages, setVillages] = useState<RegionOption[]>([]);

  const [provinceId, setProvinceId] = useState('');
  const [regencyId, setRegencyId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [villageId, setVillageId] = useState('');

  const [detailAddress, setDetailAddress] = useState('');
  const [postalCode, setPostalCode] = useState(selectedRate?.postalCode || '');
  const autoFilledPostalRef = useRef<string>('');

  const [loadingRates, setLoadingRates] = useState(false);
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

  const selectedProvince = provinces.find((p) => p.id === provinceId);
  const selectedRegency = regencies.find((r) => r.id === regencyId);
  const selectedDistrict = districts.find((d) => d.id === districtId);
  const selectedVillage = villages.find((v) => v.id === villageId);

  // Load provinces on mount
  useEffect(() => {
    fetch('/api/regions?type=provinces')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.data)) setProvinces(d.data);
      })
      .catch(() => {});
  }, []);

  // Load regencies when province changes
  useEffect(() => {
    setRegencies([]);
    setRegencyId('');
    setDistricts([]);
    setDistrictId('');
    setVillages([]);
    setVillageId('');
    setPostalCode('');
    autoFilledPostalRef.current = '';
    setRates([]);
    setError('');
    onSelectRate(null);
    if (!provinceId) return;
    fetch(`/api/regions?type=regencies&id=${provinceId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.data)) setRegencies(d.data);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provinceId]);

  // Load districts when regency changes
  useEffect(() => {
    setDistricts([]);
    setDistrictId('');
    setVillages([]);
    setVillageId('');
    setPostalCode('');
    autoFilledPostalRef.current = '';
    setRates([]);
    setError('');
    onSelectRate(null);
    if (!regencyId) return;
    fetch(`/api/regions?type=districts&id=${regencyId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.data)) setDistricts(d.data);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regencyId]);

  // Load villages when district changes
  useEffect(() => {
    setVillages([]);
    setVillageId('');
    setPostalCode('');
    autoFilledPostalRef.current = '';
    setRates([]);
    setError('');
    onSelectRate(null);
    if (!districtId) return;
    fetch(`/api/regions?type=villages&id=${districtId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.data)) setVillages(d.data);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [districtId]);

  // Emit combined structured address to parent whenever any piece updates
  useEffect(() => {
    if (!onAddressChange) return;
    const prov = selectedProvince ? formatRegionTitle(selectedProvince.name) : '';
    const reg = selectedRegency ? formatRegionTitle(selectedRegency.name) : '';
    const dist = selectedDistrict ? formatRegionTitle(selectedDistrict.name) : '';
    const vil = selectedVillage ? formatRegionTitle(selectedVillage.name) : '';
    const parts = [
      detailAddress.trim(),
      vil ? `Kel/Desa ${vil}` : '',
      dist ? `Kec. ${dist}` : '',
      reg,
      prov,
      postalCode.trim() ? `Kode Pos ${postalCode.trim()}` : '',
    ].filter(Boolean);

    onAddressChange({
      province: prov,
      regency: reg,
      district: dist,
      village: vil,
      detail: detailAddress.trim(),
      postalCode: postalCode.trim(),
      fullAddress: parts.join(', '),
    });
  }, [
    selectedProvince,
    selectedRegency,
    selectedDistrict,
    selectedVillage,
    detailAddress,
    postalCode,
    onAddressChange,
  ]);

  const fetchRates = useCallback(
    async (params: { postal?: string; query?: string }) => {
      const cleanPostal = (params.postal || '').replace(/\D/g, '');
      const cleanQuery = (params.query || '').trim();
      if (cleanPostal.length !== 5 && cleanQuery.length < 3) return;

      setLoadingRates(true);
      setError('');
      setRates([]);
      onSelectRate(null);

      try {
        const res = await fetch('/api/shipping/rates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            destinationPostalCode: cleanPostal.length === 5 ? cleanPostal : undefined,
            destinationQuery: cleanQuery || undefined,
            weightGrams,
            itemValue,
            itemName,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          if (data.code === 'INSUFFICIENT_BALANCE') {
            setError(
              'Estimasi ongkir otomatis sementara belum aktif — kamu tetap bisa checkout, ongkir akan dikonfirmasi via WhatsApp.'
            );
          } else {
            setError(data.error || 'Gagal cek ongkir untuk wilayah tersebut.');
          }
          return;
        }

        if (data.destinationPostalCode && !cleanPostal) {
          const resolved = String(data.destinationPostalCode);
          autoFilledPostalRef.current = resolved;
          setPostalCode(resolved);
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
            postalCode: cleanPostal || String(data.destinationPostalCode || ''),
          });
        } else {
          setError('Tidak ada layanan kurir tersedia untuk wilayah tersebut.');
        }
      } catch {
        setError('Gagal menghubungi layanan cek ongkir.');
      } finally {
        setLoadingRates(false);
      }
    },
    [itemName, itemValue, onSelectRate, weightGrams]
  );

  // Auto-calculate shipping when village is selected (always resolve fresh postal code for new area)
  useEffect(() => {
    if (selectedVillage && selectedDistrict && selectedRegency) {
      setPostalCode('');
      autoFilledPostalRef.current = '';
      const cleanReg = selectedRegency.name.replace(/^(KABUPATEN|KOTA)\s+/i, '');
      const query = `${selectedVillage.name}, ${selectedDistrict.name}, ${cleanReg}`;
      fetchRates({ query });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [villageId]);

  // Also auto-calculate when user manually types a 5-digit postal code
  useEffect(() => {
    if (postalCode.length === 5 && postalCode !== autoFilledPostalRef.current) {
      fetchRates({ postal: postalCode });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postalCode]);

  return (
    <div className="space-y-4 pt-3 border-t border-[#ECE6DC]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#556473] flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#5C7489]" />
          <span>Alamat Pengiriman &amp; Ongkos Kirim</span>
        </span>
      </div>

      {/* Cascading Region Dropdowns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#44505C] mb-1">
            Provinsi {required ? '*' : ''}
          </label>
          <select
            required={required}
            value={provinceId}
            onChange={(e) => setProvinceId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm text-[#14191F] focus:outline-none focus:border-[#5C7489]"
          >
            <option value="">Pilih Provinsi</option>
            {provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {formatRegionTitle(p.name)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#44505C] mb-1">
            Kabupaten / Kota {required ? '*' : ''}
          </label>
          <select
            required={required}
            disabled={!provinceId || regencies.length === 0}
            value={regencyId}
            onChange={(e) => setRegencyId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm text-[#14191F] focus:outline-none focus:border-[#5C7489] disabled:opacity-50"
          >
            <option value="">Pilih Kabupaten / Kota</option>
            {regencies.map((r) => (
              <option key={r.id} value={r.id}>
                {formatRegionTitle(r.name)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#44505C] mb-1">
            Kecamatan {required ? '*' : ''}
          </label>
          <select
            required={required}
            disabled={!regencyId || districts.length === 0}
            value={districtId}
            onChange={(e) => setDistrictId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm text-[#14191F] focus:outline-none focus:border-[#5C7489] disabled:opacity-50"
          >
            <option value="">Pilih Kecamatan</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {formatRegionTitle(d.name)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#44505C] mb-1">
            Kelurahan / Desa {required ? '*' : ''}
          </label>
          <select
            required={required}
            disabled={!districtId || villages.length === 0}
            value={villageId}
            onChange={(e) => setVillageId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm text-[#14191F] focus:outline-none focus:border-[#5C7489] disabled:opacity-50"
          >
            <option value="">Pilih Kelurahan / Desa</option>
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {formatRegionTitle(v.name)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Detail Street / House Number + Postal Code */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-[#44505C] mb-1">
            Detail Alamat &amp; No. Rumah {required ? '*' : ''}
          </label>
          <input
            type="text"
            required={required}
            placeholder="Nama jalan, nomor rumah, RT/RW, patokan"
            value={detailAddress}
            onChange={(e) => setDetailAddress(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm focus:outline-none focus:border-[#5C7489]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#44505C] mb-1">
            Kode Pos (5 Digit)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            placeholder="cth: 12190"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
            className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm font-mono focus:outline-none focus:border-[#5C7489]"
          />
        </div>
      </div>

      {/* Live Shipping Rates */}
      {loadingRates && (
        <div className="p-3.5 rounded-xl bg-white border border-[#E8E2D7] text-xs text-[#556473] flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#5C7489]" />
          <span>Menghitung estimasi ongkos kirim...</span>
        </div>
      )}

      {error && !loadingRates && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      {rates.length > 0 && !loadingRates && (
        <div className="space-y-2">
          <span className="text-[11px] font-semibold text-[#556473] flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-[#5C7489]" />
            <span>Pilih Layanan Pengiriman</span>
          </span>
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
        </div>
      )}
    </div>
  );
}
