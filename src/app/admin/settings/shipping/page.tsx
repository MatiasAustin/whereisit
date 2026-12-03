'use client';

import React, { useState, useEffect } from 'react';
import {
  Truck,
  Save,
  KeyRound,
  MapPin,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FlaskConical,
} from 'lucide-react';
import { useToast } from '@/lib/toastContext';
import { formatRupiah } from '@/lib/utils';

const AVAILABLE_COURIERS = [
  { code: 'jne', label: 'JNE' },
  { code: 'jnt', label: 'J&T Express' },
  { code: 'sicepat', label: 'SiCepat' },
  { code: 'anteraja', label: 'AnterAja' },
  { code: 'pos', label: 'Pos Indonesia' },
  { code: 'tiki', label: 'TIKI' },
  { code: 'ninja', label: 'Ninja Xpress' },
  { code: 'paxel', label: 'Paxel' },
];

export default function ShippingSettingsPage() {
  const { showSuccess, showError } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [hasApiKey, setHasApiKey] = useState(false);
  const [maskedApiKey, setMaskedApiKey] = useState('');
  const [newApiKey, setNewApiKey] = useState('');
  const [originPostalCode, setOriginPostalCode] = useState('41374');
  const [originAreaName, setOriginAreaName] = useState('Kotabaru, Kab. Karawang, Jawa Barat');
  const [selectedCouriers, setSelectedCouriers] = useState<string[]>([
    'jne',
    'jnt',
    'sicepat',
    'anteraja',
    'pos',
  ]);
  const [defaultWeightGrams, setDefaultWeightGrams] = useState('100');

  const [testPostal, setTestPostal] = useState('12190');
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    rates?: { courierName: string; serviceName: string; price: number; duration: string }[];
  } | null>(null);

  useEffect(() => {
    fetch(`/api/admin/shipping?_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          setHasApiKey(Boolean(d.data.hasApiKey));
          setMaskedApiKey(d.data.maskedApiKey || '');
          setOriginPostalCode(String(d.data.originPostalCode || '41374'));
          setOriginAreaName(d.data.originAreaName || 'Kotabaru, Kab. Karawang, Jawa Barat');
          setDefaultWeightGrams(String(d.data.defaultWeightGrams || '100'));
          if (typeof d.data.couriers === 'string' && d.data.couriers.trim()) {
            setSelectedCouriers(
              d.data.couriers
                .split(',')
                .map((c: string) => c.trim().toLowerCase())
                .filter(Boolean)
            );
          }
        }
      })
      .catch(() => {
        showError('Gagal memuat konfigurasi ongkir.');
      })
      .finally(() => setLoading(false));
  }, [showError]);

  const toggleCourier = (code: string) => {
    setSelectedCouriers((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCouriers.length === 0) {
      showError('Pilih minimal 1 kurir ekspedisi.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/shipping', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: newApiKey.trim() || undefined,
          originPostalCode: Number(originPostalCode) || 41374,
          originAreaName,
          couriers: selectedCouriers.join(','),
          defaultWeightGrams: Number(defaultWeightGrams) || 100,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal menyimpan pengaturan ongkir.');
      }

      setHasApiKey(Boolean(data.data?.hasApiKey));
      setMaskedApiKey(data.data?.maskedApiKey || '');
      setNewApiKey('');
      showSuccess('Pengaturan API Ongkir Biteship berhasil disimpan ke Supabase!');
    } catch (err: any) {
      showError(err?.message || 'Gagal menyimpan pengaturan ongkir.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestRates = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/shipping/rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationPostalCode: testPostal,
          weightGrams: Number(defaultWeightGrams) || 100,
          itemValue: 119000,
          itemName: 'Test Cek Ongkir WhereIsIt',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTestResult({
          ok: true,
          message: `Berhasil! Ditemukan ${data.rates?.length || 0} layanan kurir ke kode pos ${testPostal}.`,
          rates: data.rates?.slice(0, 5) || [],
        });
      } else {
        setTestResult({
          ok: false,
          message: data.error || 'Tes cek ongkir gagal.',
        });
      }
    } catch (err: any) {
      setTestResult({
        ok: false,
        message: err?.message || 'Terjadi kesalahan jaringan saat tes ongkir.',
      });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-xs text-[#7A8B99]">
        Memuat konfigurasi kurir &amp; API ongkir...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div className="pb-5 border-b border-[#ECE6DC]">
        <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
          Logistik &amp; API Ongkir
        </span>
        <h1 className="text-2xl font-bold text-[#14191F] mt-0.5">
          Kurir &amp; Pengaturan Ongkir (Biteship)
        </h1>
        <p className="text-xs text-[#6C7E8E] mt-1">
          Atur API Key Biteship, kode pos gudang asal, berat paket default, dan daftar kurir yang tampil otomatis saat customer checkout.
        </p>
      </div>

      {/* Main Biteship Config Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6"
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#F0EBE3]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EDF3F7] text-[#5C7489] flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#14191F]">Integrasi Biteship Rates API</h2>
              <p className="text-xs text-[#6C7E8E]">
                Menghitung ongkir real-time berdasarkan Provinsi → Kota → Kecamatan → Desa &amp; Kode Pos pembeli.
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
              hasApiKey
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {hasApiKey ? 'API Key Terpasang' : 'Belum Diisi'}
          </span>
        </div>

        {/* API Key */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#44505C] flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#5C7489]" />
            <span>Biteship API Key</span>
          </label>
          {hasApiKey && (
            <div className="text-[11px] text-[#556473] bg-[#FAF8F5] border border-[#E8E2D7] rounded-xl px-3.5 py-2 font-mono">
              Aktif: {maskedApiKey}
            </div>
          )}
          <input
            type="password"
            value={newApiKey}
            onChange={(e) => setNewApiKey(e.target.value)}
            placeholder={
              hasApiKey
                ? 'Kosongkan jika tidak ingin mengganti API Key'
                : 'Tempel biteship_live.eyJ...'
            }
            className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none focus:border-[#5C7489]"
          />
        </div>

        {/* Origin & Weight */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#44505C] mb-1.5 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#5C7489]" />
              <span>Kode Pos Asal *</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              required
              value={originPostalCode}
              onChange={(e) => setOriginPostalCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
              className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none focus:border-[#5C7489]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
              Berat Default (gram)
            </label>
            <input
              type="number"
              min={50}
              max={30000}
              required
              value={defaultWeightGrams}
              onChange={(e) => setDefaultWeightGrams(e.target.value)}
              className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none focus:border-[#5C7489]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
              Label Lokasi Gudang
            </label>
            <input
              type="text"
              value={originAreaName}
              onChange={(e) => setOriginAreaName(e.target.value)}
              className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
          </div>
        </div>

        {/* Active Couriers */}
        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-[#44505C]">
            Kurir Ekspedisi Aktif ({selectedCouriers.length} dipilih)
          </label>
          <div className="flex flex-wrap gap-2">
            {AVAILABLE_COURIERS.map((c) => {
              const active = selectedCouriers.includes(c.code);
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => toggleCourier(c.code)}
                  className={`h-9 px-4 rounded-full text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-[#14191F] text-white border-[#14191F]'
                      : 'bg-[#FAF8F5] text-[#556473] border-[#DDD5C7] hover:border-[#8BA1B4]'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-[#F0EBE3] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Ongkir'}</span>
          </button>
        </div>
      </form>

      {/* Live Connection Tester */}
      <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-4">
        <div className="flex items-center gap-2.5">
          <FlaskConical className="w-4 h-4 text-[#5C7489]" />
          <h3 className="text-sm font-bold text-[#14191F]">Tes Cek Ongkir Langsung</h3>
        </div>
        <p className="text-xs text-[#6C7E8E]">
          Uji koneksi API Biteship dari kode pos asal <strong>{originPostalCode}</strong> ke kode pos tujuan contoh.
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={testPostal}
            onChange={(e) => setTestPostal(e.target.value.replace(/\D/g, '').slice(0, 5))}
            placeholder="Kode pos tujuan (cth: 12190)"
            className="sm:w-56 h-10 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono"
          />
          <button
            type="button"
            onClick={handleTestRates}
            disabled={testing || testPostal.length !== 5}
            className="h-10 px-5 rounded-full bg-[#EDF3F7] hover:bg-[#DCE7F0] border border-[#C5D5E2] text-[#3E5161] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
            <span>{testing ? 'Mengecek...' : 'Jalankan Tes Ongkir'}</span>
          </button>
        </div>

        {testResult && (
          <div
            className={`p-4 rounded-2xl border text-xs space-y-2 ${
              testResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2 font-semibold">
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <span>{testResult.message}</span>
            </div>

            {testResult.rates && testResult.rates.length > 0 && (
              <div className="pt-2 space-y-1.5 border-t border-emerald-200/70">
                {testResult.rates.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span>
                      {r.courierName} — {r.serviceName} ({r.duration})
                    </span>
                    <strong className="font-mono">{formatRupiah(r.price)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
