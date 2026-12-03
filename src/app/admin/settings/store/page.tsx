'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { StoreSettings } from '@/types';
import { Save, Check, Sparkles, AlertCircle, Database, RefreshCw, Globe } from 'lucide-react';
import ImageUploadWithCompress from '@/components/ui/ImageUploadWithCompress';
import Logo from '@/components/brand/Logo';
import { useToast } from '@/lib/toastContext';

export default function StoreSettingsPage() {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean | null>(null);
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
          setSupabaseConnected(Boolean(d.supabaseConnected));
          try {
            if (typeof window !== 'undefined') {
              localStorage.setItem('whereisit_store_settings_override', JSON.stringify(d.data));
            }
          } catch {}
        }
      })
      .catch(() => {
        showError('Gagal memuat profil studio.');
      });
  }, [showError]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || saving) return;

    setSaving(true);
    setSaved(false);
    setSaveError(null);

    try {
      // Send only store profile & brand identity fields so we never re-upload multi-MB homepageContent payloads
      const payload: Partial<StoreSettings> = {
        storeName: settings.storeName,
        tagline: settings.tagline,
        contactEmail: settings.contactEmail,
        contactPhone: settings.contactPhone,
        studioAddress: settings.studioAddress,
        logoUrl: settings.logoUrl || '',
        footerLogoUrl: settings.footerLogoUrl || '',
        faviconUrl: settings.faviconUrl || '',
      };

      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 413) {
        const msg = 'Ukuran file logo terlalu besar untuk batas server (413). Silakan unggah ulang logo agar dikompresi otomatis ke Supabase Storage.';
        setSaveError(msg);
        showError(msg);
        return;
      }
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        const updated = data.data || settings;
        setSettings(updated);
        setSupabaseConnected(Boolean(data.supabaseSaved));
        try {
          if (typeof window !== 'undefined') {
            localStorage.setItem('whereisit_store_settings_override', JSON.stringify(updated));
            window.dispatchEvent(
              new CustomEvent('whereisit:brand-updated', {
                detail: {
                  logoUrl: updated.logoUrl,
                  footerLogoUrl: updated.footerLogoUrl,
                  faviconUrl: updated.faviconUrl,
                },
              })
            );
          }
        } catch {}

        setSaved(true);
        if (data.supabaseSaved) {
          showSuccess('Profil studio dan perubahan berhasil disimpan ke Supabase!');
        } else {
          showSuccess('Perubahan disimpan lokal. Hubungkan Supabase di Settings > Database untuk menyimpan ke cloud.');
        }
        setTimeout(() => setSaved(false), 3500);
      } else {
        const errMsg = data.error || 'Gagal menyimpan pengaturan ke Supabase.';
        setSaveError(errMsg);
        showError(errMsg);
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Terjadi kesalahan jaringan saat menyimpan.';
      setSaveError(errMsg);
      showError(errMsg);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <div className="py-20 text-center text-xs text-[#7A8B99]">Loading...</div>;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      
      {/* Header */}
      <div>
        <span className="text-xs uppercase tracking-widest text-[#5C7489] font-bold">Identitas Brand &amp; Profil</span>
        <h1 className="text-2xl font-black text-[#14191F]">Profil Toko, Logo &amp; Favicon</h1>
        <p className="text-xs text-[#6C7E8E] mt-0.5">
          Ganti logo header, logo footer/sidebar, favicon tab browser (semua media otomatis terkompresi), dan detail kontak toko.
        </p>
      </div>

      {supabaseConnected === false && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Supabase Belum Terhubung</p>
              <p className="text-[11px] opacity-90 mt-0.5">
                Perubahan saat ini hanya tersimpan di penyimpanan lokal server. Isi Project URL &amp; Service Role Key agar data tersimpan permanen ke Supabase.
              </p>
            </div>
          </div>
          <Link
            href="/admin/settings/database"
            className="px-3.5 py-2 rounded-xl bg-amber-900 text-white text-xs font-bold hover:bg-amber-800 transition-colors shrink-0 inline-flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Hubungkan Supabase</span>
          </Link>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-sm space-y-6">
        {saved && (
          <div className="p-3 bg-emerald-50 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-200 text-center flex items-center justify-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>
              {supabaseConnected
                ? 'Store profile & custom logo berhasil disimpan ke Supabase!'
                : 'Store profile berhasil disimpan (lokal)!'}
            </span>
          </div>
        )}

        {saveError && (
          <div className="p-3.5 bg-red-50 text-red-800 text-xs rounded-xl border border-red-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Gagal Menyimpan Perubahan</p>
              <p className="text-[11px] leading-relaxed">{saveError}</p>
            </div>
          </div>
        )}

        {/* Brand Logos (Header & Footer Separate Sources) */}
        <div className="space-y-6">
          {/* 1. Header / Navbar Logo (Light Background) */}
          <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E5DFD4] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#14191F]">1. Navbar & Header Logo (Light Background)</h3>
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#5C7489] font-semibold bg-[#EDF3F7] px-2 py-0.5 rounded-full border border-[#D5E1E9]">
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-Compress</span>
                  </span>
                </div>
                <p className="text-[11px] text-[#7A8B99] mt-0.5">
                  Digunakan pada Navbar Storefront & Admin Header (latar terang / putih / krem). Unggah versi teks gelap atau berwarna.
                </p>
              </div>
              {settings.logoUrl && (
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                  Active
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <ImageUploadWithCompress
                value={settings.logoUrl || ''}
                onChange={(url) => setSettings({ ...settings, logoUrl: url })}
                label="Upload Navbar Logo (PNG/WebP)"
                helperText="Transparan PNG/WebP (Auto-compressed, rasio utuh tidak terpotong)"
                cropPreset="original"
                fitByDefault={true}
                compressionOptions={{ maxWidth: 800, maxHeight: 400, quality: 0.9, preserveAlpha: true }}
              />

              <div className="p-4 rounded-xl border border-[#ECE6DC] bg-white flex flex-col items-center justify-center space-y-3">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#8E9FAA]">Live Preview on Navbar (Light)</span>
                <div className="p-4 bg-[#F8F6F1] rounded-xl border border-[#ECE6DC] w-full flex items-center justify-center min-h-[80px]">
                  <Logo customLogoUrl={settings.logoUrl} variant="full" size="md" showStudioTag />
                </div>
                <p className="text-[11px] text-[#8E9FAA] text-center">
                  {settings.logoUrl ? 'Custom header logo aktif' : 'Menggunakan 3D isometric monogram bawaan'}
                </p>
              </div>
            </div>
          </div>

          {/* 2. Footer Logo (Dark Background) */}
          <div className="p-5 rounded-2xl bg-[#14191F] border border-[#232D37] text-white space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-white">2. Footer Logo (Dark Background)</h3>
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#A6C0D4] font-semibold bg-[#1F2B36] px-2 py-0.5 rounded-full border border-[#2D3F50]">
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-Compress</span>
                  </span>
                </div>
                <p className="text-[11px] text-[#8E9FAA] mt-0.5">
                  Digunakan khusus untuk Footer (latar gelap #14191F). Unggah file PNG transparan versi putih / inverted / monokrom terang.
                </p>
              </div>
              {settings.footerLogoUrl ? (
                <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-950/80 border border-emerald-800 px-2.5 py-0.5 rounded-full">
                  Footer Logo Active
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[#8E9FAA] bg-[#1E252D] px-2.5 py-0.5 rounded-full">
                  Using Default White Monogram
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="bg-[#1A222B] p-3 rounded-2xl border border-[#2B3743]">
                <ImageUploadWithCompress
                  value={settings.footerLogoUrl || ''}
                  onChange={(url) => setSettings({ ...settings, footerLogoUrl: url })}
                  label="Upload Footer Logo (PNG/WebP Putih)"
                  helperText="Transparan PNG/WebP (Auto-compressed, rasio utuh tidak terpotong)"
                  cropPreset="original"
                  fitByDefault={true}
                  compressionOptions={{ maxWidth: 800, maxHeight: 400, quality: 0.9, preserveAlpha: true }}
                />
              </div>

              <div className="p-4 rounded-xl border border-[#24303C] bg-[#0E1318] flex flex-col items-center justify-center space-y-3">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#6D8090]">Live Preview on Footer (Dark)</span>
                <div className="p-4 bg-[#14191F] rounded-xl border border-[#24303C] w-full flex items-center justify-center min-h-[80px]">
                  <Logo customLogoUrl={settings.footerLogoUrl} variant="full" theme="dark" size="lg" showStudioTag />
                </div>
                <p className="text-[11px] text-[#6D8090] text-center">
                  {settings.footerLogoUrl ? 'Custom footer logo (putih/terang) aktif' : 'Menggunakan logo bawaan tema gelap (putih & slate)'}
                </p>
              </div>
            </div>
          </div>

          {/* 3. Favicon Website (Browser Tab Icon) */}
          <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E5DFD4] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-[#14191F]">3. Favicon Website (Ikon Tab Browser)</h3>
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#5C7489] font-semibold bg-[#EDF3F7] px-2 py-0.5 rounded-full border border-[#D5E1E9]">
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-Compress 256×256</span>
                  </span>
                </div>
                <p className="text-[11px] text-[#7A8B99] mt-0.5">
                  Tampil di tab browser, bookmark, dan ikon shortcut HP. Disarankan gambar persegi (1:1) format PNG, WebP, SVG, atau ICO.
                </p>
              </div>
              {settings.faviconUrl ? (
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full shrink-0">
                  Favicon Active
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[#6C7E8E] bg-[#ECE6DC] px-2.5 py-0.5 rounded-full shrink-0">
                  Default
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <ImageUploadWithCompress
                value={settings.faviconUrl || ''}
                onChange={(url) => setSettings({ ...settings, faviconUrl: url })}
                label="Upload Favicon (PNG/WebP/SVG/ICO)"
                helperText="Otomatis dikompres ke 256×256px transparan (mode Muat Utuh agar tidak terpotong)"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,.ico"
                aspectRatio="square"
                cropPreset="1:1"
                fitByDefault={true}
                compressionOptions={{
                  maxWidth: 256,
                  maxHeight: 256,
                  quality: 0.9,
                  preserveAlpha: true,
                  outputFormat: 'image/png',
                }}
              />

              <div className="p-4 rounded-xl border border-[#ECE6DC] bg-white flex flex-col items-center justify-center space-y-3">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#8E9FAA]">
                  Live Preview Tab Browser
                </span>

                {/* Simulated browser tab */}
                <div className="w-full rounded-xl bg-[#E8ECEF] p-2 pb-0 border border-[#D5DCE2]">
                  <div className="inline-flex items-center gap-2 bg-white px-3.5 py-2 rounded-t-lg border border-b-0 border-[#D5DCE2] max-w-full shadow-2xs">
                    {settings.faviconUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={settings.faviconUrl}
                        alt="Favicon Preview"
                        className="w-4 h-4 rounded-xs object-contain shrink-0"
                      />
                    ) : (
                      <Globe className="w-4 h-4 text-[#8E9FAA] shrink-0" />
                    )}
                    <span className="text-xs font-medium text-[#14191F] truncate max-w-[160px]">
                      {settings.storeName || 'WhereIsIt?'} — Studio
                    </span>
                  </div>
                </div>

                {/* App icon / bookmark preview */}
                <div className="flex items-center gap-3 pt-1">
                  <div className="w-10 h-10 rounded-xl bg-[#F8F6F1] border border-[#E5DFD4] flex items-center justify-center p-1.5">
                    {settings.faviconUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={settings.faviconUrl}
                        alt="App Icon Preview"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Globe className="w-5 h-5 text-[#8E9FAA]" />
                    )}
                  </div>
                  <div className="text-left">
                    <p className="text-xs font-semibold text-[#14191F] flex items-center gap-1">
                      <Globe className="w-3 h-3 text-[#5C7489]" />
                      <span>Ikon Tab &amp; Shortcut</span>
                    </p>
                    <p className="text-[11px] text-[#8E9FAA]">
                      {settings.faviconUrl ? 'Custom favicon aktif' : 'Belum ada favicon diunggah'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#44505C] mb-1">Store / Studio Name</label>
          <input
            type="text"
            value={settings.storeName}
            onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#44505C] mb-1">Studio Motto / Tagline</label>
          <input
            type="text"
            value={settings.tagline}
            onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-[#44505C] mb-1">Official Email</label>
            <input
              type="email"
              value={settings.contactEmail}
              onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#44505C] mb-1">WhatsApp / Phone</label>
            <input
              type="text"
              value={settings.contactPhone}
              onChange={(e) => setSettings({ ...settings, contactPhone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#44505C] mb-1">Studio Showroom Physical Address</label>
          <textarea
            rows={2}
            value={settings.studioAddress}
            onChange={(e) => setSettings({ ...settings, studioAddress: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
          />
        </div>

        <div className="pt-3 border-t border-[#ECE6DC] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-full bg-[#14191F] text-white text-xs font-bold hover:bg-[#5C7489] transition-colors flex items-center gap-1.5 shadow-md disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{saving ? 'Menyimpan...' : 'Save Store Profile'}</span>
          </button>
        </div>
      </form>

    </div>
  );
}
