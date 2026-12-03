'use client';

import React, { useState, useEffect } from 'react';
import { StoreSettings } from '@/types';
import { Megaphone, Save, Eye, EyeOff, Trash2, Info, CreditCard } from 'lucide-react';
import { useToast } from '@/lib/toastContext';

const DEFAULT_CHECKOUT_TITLE = 'Info Pembayaran Sementara (Mayar)';
const DEFAULT_CHECKOUT_TEXT =
  'Saat ini pembayaran diproses sementara melalui akun Mayar "Kalana Space & Roastery" (satu grup & kepemilikan resmi dengan WhereIsIt) karena akun Mayar WhereIsIt sedang dalam proses verifikasi dan pembaruan nama brand. Transaksi Anda 100% aman dan tercatat resmi di sistem WhereIsIt.';

export default function AnnouncementsPage() {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    fetch(`/api/settings?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          setSettings(d.data);
        }
      })
      .catch(() => {
        showError('Gagal memuat pengaturan pengumuman.');
      });
  }, [showError]);

  const persistAnnouncements = async (
    payload: Partial<StoreSettings>,
    successMsg: string
  ) => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const updated = data.data || { ...settings, ...payload };
        setSettings(updated);
        try {
          if (typeof window !== 'undefined') {
            localStorage.setItem('whereisit_store_settings_override', JSON.stringify(updated));
          }
        } catch {}
        showSuccess(successMsg);
      } else {
        showError(data.error || 'Gagal menyimpan perubahan pengumuman.');
      }
    } catch (err: any) {
      showError(err?.message || 'Terjadi kesalahan jaringan.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    await persistAnnouncements(
      {
        announcementActive: Boolean(settings.announcementActive),
        announcementText: settings.announcementText || '',
        checkoutNoticeActive: Boolean(settings.checkoutNoticeActive),
        checkoutNoticeTitle: settings.checkoutNoticeTitle || '',
        checkoutNoticeText: settings.checkoutNoticeText || '',
      },
      'Pengaturan pengumuman berhasil disimpan!'
    );
  };

  const handleToggleCheckoutNotice = async () => {
    if (!settings) return;
    const nextActive = !settings.checkoutNoticeActive;
    setSettings({ ...settings, checkoutNoticeActive: nextActive });
    await persistAnnouncements(
      {
        checkoutNoticeActive: nextActive,
        checkoutNoticeTitle: settings.checkoutNoticeTitle || DEFAULT_CHECKOUT_TITLE,
        checkoutNoticeText: settings.checkoutNoticeText || DEFAULT_CHECKOUT_TEXT,
      },
      nextActive
        ? 'Pengumuman pembayaran ditampilkan di halaman checkout.'
        : 'Pengumuman pembayaran disembunyikan.'
    );
  };

  const handleDeleteCheckoutNotice = async () => {
    if (!settings) return;
    if (!window.confirm('Hapus pengumuman pembayaran sementara ini?')) return;
    setSettings({
      ...settings,
      checkoutNoticeActive: false,
      checkoutNoticeTitle: '',
      checkoutNoticeText: '',
    });
    await persistAnnouncements(
      {
        checkoutNoticeActive: false,
        checkoutNoticeTitle: '',
        checkoutNoticeText: '',
      },
      'Pengumuman pembayaran berhasil dihapus.'
    );
  };

  const handleRestoreDefaultCheckoutNotice = () => {
    if (!settings) return;
    setSettings({
      ...settings,
      checkoutNoticeActive: true,
      checkoutNoticeTitle: DEFAULT_CHECKOUT_TITLE,
      checkoutNoticeText: DEFAULT_CHECKOUT_TEXT,
    });
  };

  const handleDeleteTopBanner = async () => {
    if (!settings) return;
    if (!window.confirm('Hapus teks banner pengumuman atas?')) return;
    setSettings({
      ...settings,
      announcementActive: false,
      announcementText: '',
    });
    await persistAnnouncements(
      {
        announcementActive: false,
        announcementText: '',
      },
      'Banner pengumuman atas berhasil dihapus.'
    );
  };

  if (!settings) {
    return (
      <div className="py-20 text-center text-xs text-[#7A8B99]">
        Memuat pengaturan pengumuman...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#ECE6DC]">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
            Komunikasi Pelanggan
          </span>
          <h1 className="text-2xl font-bold text-[#14191F] mt-0.5">
            Pengumuman &amp; Info Pembayaran
          </h1>
          <p className="text-xs text-[#6C7E8E] mt-1">
            Atur banner pengumuman di atas website serta info sementara saat customer akan membayar.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving}
          className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50 shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Semua'}</span>
        </button>
      </div>

      <form onSubmit={handleSaveAll} className="space-y-8">
        {/* 1. CHECKOUT / PAYMENT ANNOUNCEMENT */}
        <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0EBE3]">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-[#14191F]">
                    Pengumuman Saat Checkout / Pembayaran
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      settings.checkoutNoticeActive && settings.checkoutNoticeText?.trim()
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-[#F2EDE4] text-[#6C7E8E]'
                    }`}
                  >
                    {settings.checkoutNoticeActive && settings.checkoutNoticeText?.trim()
                      ? 'Aktif Tampil'
                      : 'Disembunyikan'}
                  </span>
                </div>
                <p className="text-xs text-[#6C7E8E] mt-0.5">
                  Muncul otomatis di modal checkout (Pre-Order &amp; Keranjang) sebelum customer lanjut bayar.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleCheckoutNotice}
                disabled={saving}
                className="h-9 px-3.5 rounded-xl border border-[#DDD5C7] bg-[#FAF8F5] hover:bg-[#ECE6DC] text-xs font-semibold text-[#14191F] inline-flex items-center gap-1.5 transition-colors"
              >
                {settings.checkoutNoticeActive ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-[#5C7489]" />
                    <span>Sembunyikan</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Tampilkan</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDeleteCheckoutNotice}
                disabled={saving}
                className="h-9 px-3.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#44505C]">
                  Judul Info Pembayaran
                </label>
                {!settings.checkoutNoticeText?.trim() && (
                  <button
                    type="button"
                    onClick={handleRestoreDefaultCheckoutNotice}
                    className="text-[11px] font-semibold text-[#5C7489] hover:text-[#14191F]"
                  >
                    + Pakai Template Info Mayar Kalana
                  </button>
                )}
              </div>
              <input
                type="text"
                value={settings.checkoutNoticeTitle || ''}
                onChange={(e) =>
                  setSettings({ ...settings, checkoutNoticeTitle: e.target.value })
                }
                placeholder="Contoh: Info Pembayaran Sementara (Mayar)"
                className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                Isi Pesan untuk Customer
              </label>
              <textarea
                rows={4}
                value={settings.checkoutNoticeText || ''}
                onChange={(e) =>
                  setSettings({ ...settings, checkoutNoticeText: e.target.value })
                }
                placeholder="Tulis pemberitahuan sementara untuk customer sebelum melakukan pembayaran..."
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs leading-relaxed focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            {/* Live Preview */}
            {settings.checkoutNoticeText?.trim() && (
              <div className="space-y-2 pt-2">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-[#7A8B99]">
                  Preview di Layar Pembayaran Customer
                </span>
                <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 text-amber-950 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    {settings.checkoutNoticeTitle?.trim() && (
                      <p className="text-xs font-bold text-amber-950">
                        {settings.checkoutNoticeTitle}
                      </p>
                    )}
                    <p className="text-xs text-amber-900/90 leading-relaxed whitespace-pre-line">
                      {settings.checkoutNoticeText}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2. TOP STOREFRONT BANNER */}
        <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0EBE3]">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#EDF3F7] border border-[#D5E1E9] text-[#5C7489] flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#14191F]">
                  Banner Pengumuman Atas (Top Bar)
                </h2>
                <p className="text-xs text-[#6C7E8E] mt-0.5">
                  Bar tipis di bagian paling atas website untuk info promo, rilis batch, atau ongkir.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDeleteTopBanner}
              disabled={saving}
              className="h-9 px-3.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 inline-flex items-center gap-1.5 transition-colors self-start sm:self-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Banner</span>
            </button>
          </div>

          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.announcementActive)}
              onChange={(e) =>
                setSettings({ ...settings, announcementActive: e.target.checked })
              }
              className="w-4 h-4 rounded border-[#DDD5C7] text-[#5C7489] focus:ring-0"
            />
            <span className="text-xs font-semibold text-[#14191F]">
              Tampilkan Banner Pengumuman di Atas Website
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
              Teks Banner
            </label>
            <textarea
              rows={2}
              value={settings.announcementText || ''}
              onChange={(e) =>
                setSettings({ ...settings, announcementText: e.target.value })
              }
              placeholder="Contoh: Pre-Order Batch 2 dibuka • Gratis ongkir untuk pembelian di atas Rp300.000"
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
          </div>
        </div>
      </form>
    </div>
  );
}
