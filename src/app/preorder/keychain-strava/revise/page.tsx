'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import { CheckCircle2, AlertTriangle, Loader2, Save, ArrowLeft, ExternalLink } from 'lucide-react';
import ImageUploadWithCompress from '@/components/ui/ImageUploadWithCompress';

function ReviseOrderContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId') || '';
  const token = searchParams.get('token') || '';
  const caseTitle = searchParams.get('title') || 'Perbaikan Detail Pesanan';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const [orderNumber, setOrderNumber] = useState(orderId);
  const [variationName, setVariationName] = useState('');
  const [stravaUrl, setStravaUrl] = useState('');
  const [keychainName, setKeychainName] = useState('');
  const [eventName, setEventName] = useState('');
  const [pace, setPace] = useState('Pace');
  const [routeColor, setRouteColor] = useState('Orange');
  const [eventLogoUrl, setEventLogoUrl] = useState('');
  const [address, setAddress] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);

  useEffect(() => {
    if (!orderId || !token) {
      setError('Tautan revisi tidak valid atau tidak lengkap.');
      setLoading(false);
      return;
    }

    fetch(
      `/api/strava-orders/revise?orderId=${encodeURIComponent(orderId)}&token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    )
      .then((r) => r.json())
      .then((json) => {
        if (!json.success || !json.data) {
          setError(json.error || 'Gagal memuat detail pesanan.');
        } else {
          const d = json.data;
          setOrderNumber(d.orderNumber || orderId);
          setVariationName(d.variationName || '');
          setStravaUrl(d.stravaUrl || '');
          setKeychainName(d.keychainName || '');
          setEventName(d.eventName || '');
          setPace(d.pace || 'Pace');
          setRouteColor(d.routeColor || 'Orange');
          setEventLogoUrl(d.eventLogoUrl || '');
          setAddress(d.address || '');
        }
      })
      .catch(() => setError('Gagal terhubung ke server.'))
      .finally(() => setLoading(false));
  }, [orderId, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const res = await fetch('/api/strava-orders/revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          token,
          stravaUrl,
          keychainName,
          eventName,
          pace,
          routeColor,
          eventLogoUrl: eventLogoUrl.trim(),
          address,
          customerNote,
          privacyConfirmed,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || 'Gagal menyimpan revisi data.');
      } else {
        setSavedMsg(json.message);
      }
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#14191F]">
      <Navbar />

      <main className="flex-1 max-w-2xl w-full mx-auto px-5 py-10 sm:py-14">
        <div className="bg-white rounded-3xl border border-[#E5DFD4] shadow-lg p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 border-b border-[#F0EBE3] pb-4">
            <span className="text-[11px] uppercase tracking-widest font-bold text-[#5C7489]">
              Revisi Detail Pesanan #{orderNumber}
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[#14191F] tracking-tight">
              {caseTitle}
            </h1>
            {variationName && (
              <p className="text-xs text-[#6C7E8E]">
                Varian: <strong className="text-[#14191F]">{variationName}</strong>
              </p>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#5C7489] mx-auto" />
              <p className="text-xs text-[#6C7E8E]">Memuat data pesanan kamu...</p>
            </div>
          ) : error && !savedMsg && !variationName ? (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 text-center space-y-3">
              <p className="font-semibold">{error}</p>
              <Link href="/login" className="inline-flex items-center gap-1 text-[#14191F] font-bold underline">
                Masuk ke Dashboard Saya
              </Link>
            </div>
          ) : savedMsg ? (
            <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base font-black text-emerald-900">Perbaikan Data Terkirim!</h2>
                <p className="text-xs text-emerald-800 leading-relaxed">{savedMsg}</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <Link
                  href="/login"
                  className="px-6 py-2.5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold"
                >
                  Pantau di Dashboard Saya
                </Link>
                <Link
                  href={`/track?orderId=${encodeURIComponent(orderNumber)}`}
                  className="px-5 py-2.5 rounded-full bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F]"
                >
                  Lacak Pesanan
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Jika kendalanya <strong>Link Strava Privat</strong>: buka aplikasi Strava &rarr; pilih aktivitas lari &rarr; titik tiga (&bull;&bull;&bull;) &rarr; <strong>Edit Activity</strong> &rarr; ubah <strong>Privacy Controls / Who Can See</strong> ke <strong>Everyone</strong>, lalu centang konfirmasi di bawah dan klik Simpan.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-bold text-[#44505C] mb-1">Link Aktivitas Strava</label>
                <input
                  type="text"
                  required
                  value={stravaUrl}
                  onChange={(e) => setStravaUrl(e.target.value)}
                  placeholder="https://strava.app.link/... atau https://www.strava.com/activities/..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-mono text-xs focus:outline-none focus:border-[#5C7489]"
                />
                {stravaUrl && stravaUrl.startsWith('http') && (
                  <a
                    href={stravaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#5C7489] font-semibold mt-1 hover:underline"
                  >
                    <span>Cek link saat ini</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EDF3F7]/70 border border-[#C5D5E2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyConfirmed}
                  onChange={(e) => setPrivacyConfirmed(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <span className="text-[11px] font-semibold text-[#14191F]">
                  Saya sudah memastikan aktivitas Strava di atas berstatus <strong>Publik (Everyone)</strong> sehingga bisa dibuka tim desain.
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#44505C] mb-1">
                    Nama yang Dicetak di Keychain
                  </label>
                  <input
                    type="text"
                    required
                    value={keychainName}
                    onChange={(e) => setKeychainName(e.target.value)}
                    placeholder="Contoh: BUDI SANTOSO"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold focus:outline-none focus:border-[#5C7489]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#44505C] mb-1">
                    Nama Event
                  </label>
                  <input
                    type="text"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="Contoh: Jakarta Marathon 2026"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold focus:outline-none focus:border-[#5C7489]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#44505C] mb-1">Tampilkan Pace / EG</label>
                  <select
                    value={pace}
                    onChange={(e) => setPace(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold"
                  >
                    <option value="Pace">Pace</option>
                    <option value="EG (Elevation Gain)">EG (Elevation Gain)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#44505C] mb-1">Warna Garis Route</label>
                  <input
                    type="text"
                    value={routeColor}
                    onChange={(e) => setRouteColor(e.target.value)}
                    placeholder="Contoh: Orange, Biru, Putih"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold"
                  />
                </div>
              </div>

              {/* Event Logo Upload Section */}
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block font-bold text-[#14191F]">
                    Upload Logo Event / Komunitas <span className="text-[#7A8B99] font-normal">(Opsional)</span>
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EDF3F7] text-[#3E5161]">
                    Fitur Baru
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-white border border-[#E5DFD4] text-[11px] text-[#44505C] space-y-1">
                  <p className="font-bold text-[#14191F]">Petunjuk Upload Logo Event:</p>
                  <ul className="space-y-0.5 leading-relaxed">
                    <li>• Gunakan file <strong>PNG transparan / SVG</strong> atau <strong>JPG resolusi tinggi</strong> agar logo tidak pecah.</li>
                    <li>• Pilih logo yang simpel &amp; kontras (logo event marathon, race, atau komunitas lari).</li>
                    <li>• Bisa langsung klik, drag-and-drop, atau tekan <strong>Ctrl+V</strong> dari clipboard.</li>
                  </ul>
                </div>
                <ImageUploadWithCompress
                  value={eventLogoUrl}
                  onChange={(url) => setEventLogoUrl(url)}
                  label=""
                  helperText="Format PNG (transparan disarankan), JPG, WebP, atau SVG — maks. 10MB"
                  disableCrop
                  enableGlobalPaste
                />
              </div>

              <div>
                <label className="block font-bold text-[#44505C] mb-1">Alamat Pengiriman Lengkap</label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#44505C] mb-1">
                  Catatan Tambahan untuk Tim Desain (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Misal: sudah saya ubah ke publik ya min, tolong lanjut proses"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#5C7489] hover:text-[#14191F]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Dashboard</span>
                </Link>

                <button
                  type="submit"
                  disabled={saving}
                  className="h-12 px-7 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{saving ? 'Menyimpan...' : 'Simpan & Kirim Perbaikan'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function ReviseOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center text-xs text-[#7A8B99]">
          Memuat halaman revisi...
        </div>
      }
    >
      <ReviseOrderContent />
    </Suspense>
  );
}
