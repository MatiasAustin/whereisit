'use client';

import React, { useState, useEffect } from 'react';
import { Subscriber } from '@/types';
import {
  Mail,
  Download,
  Search,
  Send,
  Save,
  Loader2,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  RefreshCw,
  History,
} from 'lucide-react';
import { useToast } from '@/lib/toastContext';

interface EmailLogView {
  id: string;
  type:
    | 'ORDER_CONFIRMATION'
    | 'STATUS_UPDATE'
    | 'ADMIN_ALERT'
    | 'EDIT_REQUEST'
    | 'DESIGN_APPROVAL'
    | 'FEATURE_UPDATE'
    | 'TEST';
  to: string;
  subject: string;
  orderNumber?: string;
  provider: string;
  status: 'SENT' | 'FAILED';
  messageId?: string;
  error?: string;
  createdAt: string;
}

const LOG_TYPE_LABEL: Record<string, { text: string; cls: string }> = {
  ORDER_CONFIRMATION: { text: 'Konfirmasi Order', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  STATUS_UPDATE: { text: 'Update Status', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  ADMIN_ALERT: { text: 'Alert Admin', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  EDIT_REQUEST: { text: 'Request Edit', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  DESIGN_APPROVAL: { text: 'Approval Desain', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  FEATURE_UPDATE: { text: 'Update Fitur', cls: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  TEST: { text: 'Tes Email', cls: 'bg-[#FAF8F5] text-[#556473] border-[#DDD5C7]' },
};

interface SystemUpdateItem {
  id: string;
  date: string;
  title: string;
  bullet: string;
  defaultAudience?: 'MISSING_EVENT_LOGO' | 'ACTIVE_STRAVA' | 'ALL_BUYERS';
  defaultCtaMode?: 'REVISE_LOGO' | 'ACCOUNT_DASHBOARD';
  defaultCtaLabel?: string;
}

const SYSTEM_UPDATE_CATALOG: SystemUpdateItem[] = [
  {
    id: 'event_logo',
    date: '7 Des 2026',
    title: 'Upload Logo Event / Komunitas',
    bullet:
      '• Upload Logo Event / Komunitas (Baru!): Kamu sekarang bisa menambahkan logo event marathon atau komunitas lari ke desain keychain kamu (gunakan PNG transparan / SVG atau JPG resolusi tinggi).',
    defaultAudience: 'MISSING_EVENT_LOGO',
    defaultCtaMode: 'REVISE_LOGO',
    defaultCtaLabel: 'Upload Logo Event Sekarang',
  },
  {
    id: 'design_approval',
    date: '7 Des 2026',
    title: 'Approval & Revisi Desain Online',
    bullet:
      '• Approval & Revisi Desain Online: Begitu desain selesai, kamu akan dapat email preview desain untuk klik Setujui agar langsung masuk cetak 3D, atau tulis komentar revisi langsung di dashboard.',
    defaultAudience: 'ACTIVE_STRAVA',
    defaultCtaMode: 'ACCOUNT_DASHBOARD',
    defaultCtaLabel: 'Buka Dashboard Pesanan Saya',
  },
  {
    id: 'delivery_review',
    date: '7 Des 2026',
    title: 'Konfirmasi Pesanan Diterima & Review',
    bullet:
      '• Pantau Progres Real-Time, Resi & Review: Lacak setiap tahap cetak 3D, nomor resi otomatis, konfirmasi Pesanan Diterima, dan bagikan rating/ulasan langsung dari /account.',
    defaultAudience: 'ALL_BUYERS',
    defaultCtaMode: 'ACCOUNT_DASHBOARD',
    defaultCtaLabel: 'Pantau Pesanan di Dashboard',
  },
  {
    id: 'filament_3d_info',
    date: '7 Des 2026',
    title: 'Panduan Spesifikasi Cetak 3D Multi-Warna',
    bullet:
      '• Info Hasil Fisik 3D Print: Keychain dicetak 3D timbul memakai filament solid multi-warna (Base Card Hitam, Base Map 3D Abu-abu, Rute Orange/Biru kontras, Dot Start Hijau, Dot Finish Hitam–Putih).',
    defaultAudience: 'ACTIVE_STRAVA',
    defaultCtaMode: 'ACCOUNT_DASHBOARD',
    defaultCtaLabel: 'Lihat Progres & Contoh Produk',
  },
];

export default function EmailPage() {
  const { showSuccess, showError } = useToast();
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Order Notification Email Settings
  const [enabled, setEnabled] = useState(true);
  const [provider, setProvider] = useState<'brevo' | 'resend' | 'gmail'>('brevo');
  const [apiKey, setApiKey] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [apiKeyPreview, setApiKeyPreview] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [fromName, setFromName] = useState('WhereIsIt Studio');
  const [fromEmail, setFromEmail] = useState('whereisit26@gmail.com');
  const [ccAdminOnAllEmails, setCcAdminOnAllEmails] = useState(false);
  const [adminCcEmail, setAdminCcEmail] = useState('');
  const [eligibleCount, setEligibleCount] = useState(0);
  const [activeStravaCount, setActiveStravaCount] = useState(0);
  const [missingLogoCount, setMissingLogoCount] = useState(0);

  // Feature Update Broadcast state
  const [selectedUpdateIds, setSelectedUpdateIds] = useState<string[]>(['event_logo', 'design_approval']);
  const [fuAudience, setFuAudience] = useState<'MISSING_EVENT_LOGO' | 'ACTIVE_STRAVA' | 'ALL_BUYERS'>('MISSING_EVENT_LOGO');
  const [fuCtaMode, setFuCtaMode] = useState<'REVISE_LOGO' | 'ACCOUNT_DASHBOARD'>('REVISE_LOGO');
  const [fuSubject, setFuSubject] = useState(
    'Pembaruan Fitur Baru WhereIsIt Studio: Upload Logo Event & Approval Desain'
  );
  const [fuHeadline, setFuHeadline] = useState(
    'Pembaruan Fitur Terbaru untuk Pesanan Keychain Strava Kamu!'
  );
  const [fuCtaLabel, setFuCtaLabel] = useState('Upload Logo Event Sekarang');
  const [fuSummaryText, setFuSummaryText] = useState(
    SYSTEM_UPDATE_CATALOG.filter((u) => ['event_logo', 'design_approval'].includes(u.id))
      .map((u) => u.bullet)
      .join('\n')
  );
  const [sendingFeatureUpdate, setSendingFeatureUpdate] = useState(false);
  const [fuResult, setFuResult] = useState('');

  const [saving, setSaving] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [bulkResult, setBulkResult] = useState<string>('');
  const [logs, setLogs] = useState<EmailLogView[]>([]);
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  const loadEmailConfig = async () => {
    setRefreshingLogs(true);
    try {
      const res = await fetch('/api/admin/email-notifications', { cache: 'no-store' });
      const json = await res.json();
      if (json.success && json.data) {
        setEnabled(Boolean(json.data.enabled));
        setProvider(
          json.data.provider === 'resend'
            ? 'resend'
            : json.data.provider === 'gmail'
            ? 'gmail'
            : 'brevo'
        );
        setHasApiKey(Boolean(json.data.hasApiKey));
        setApiKeyPreview(json.data.apiKeyPreview || '');
        setFromName(json.data.fromName || 'WhereIsIt Studio');
        setFromEmail(json.data.fromEmail || 'whereisit26@gmail.com');
        setCcAdminOnAllEmails(Boolean(json.data.ccAdminOnAllEmails));
        setAdminCcEmail(json.data.adminCcEmail || '');
        setEligibleCount(Number(json.data.eligibleOrdersCount || 0));
        setActiveStravaCount(Number(json.data.activeStravaCount || 0));
        setMissingLogoCount(Number(json.data.missingLogoCount || 0));
        setLogs(Array.isArray(json.data.logs) ? json.data.logs : []);
      }
    } catch {} finally {
      setRefreshingLogs(false);
    }
  };

  useEffect(() => {
    loadEmailConfig();
    fetch('/api/subscribers')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setSubscribers(d.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/email-notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_config',
          enabled,
          provider,
          apiKey: apiKey.trim() || undefined,
          fromName,
          fromEmail,
          ccAdminOnAllEmails,
          adminCcEmail: adminCcEmail.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal menyimpan');
      showSuccess(json.message || 'Pengaturan email berhasil disimpan!');
      setApiKey('');
      await loadEmailConfig();
    } catch (err: any) {
      showError(err?.message || 'Gagal menyimpan pengaturan email');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testEmail.trim()) {
      showError('Masukkan email tujuan tes terlebih dahulu.');
      return;
    }
    setSendingTest(true);
    try {
      const res = await fetch('/api/admin/email-notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_test', testEmail: testEmail.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal mengirim email tes');
      showSuccess(json.message);
      await loadEmailConfig();
    } catch (err: any) {
      showError(err?.message || 'Gagal mengirim email tes');
      await loadEmailConfig();
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendPastOrders = async () => {
    if (
      !confirm(
        `Kirim email konfirmasi pesanan + link login dashboard ke semua ${eligibleCount} pesanan aktif sebelumnya?`
      )
    ) {
      return;
    }
    setSendingBulk(true);
    setBulkResult('');
    try {
      const res = await fetch('/api/admin/email-notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_past_orders' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal mengirim email massal');
      setBulkResult(json.message);
      showSuccess(json.message);
      await loadEmailConfig();
    } catch (err: any) {
      showError(err?.message || 'Gagal mengirim email ke pembeli sebelumnya');
      await loadEmailConfig();
    } finally {
      setSendingBulk(false);
    }
  };

  const toggleUpdateSelection = (id: string) => {
    setSelectedUpdateIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerateSummaryFromSelected = () => {
    const picked = SYSTEM_UPDATE_CATALOG.filter((u) => selectedUpdateIds.includes(u.id));
    if (picked.length === 0) {
      showError('Pilih minimal 1 pembaruan fitur yang ingin di-share terlebih dahulu.');
      return;
    }
    const primary = picked[0];
    const titlesJoined = picked.map((u) => u.title).slice(0, 2).join(' & ');
    setFuSubject(`Pembaruan Fitur Baru: ${titlesJoined} — WhereIsIt Studio`);
    setFuHeadline(
      picked.length === 1
        ? `Fitur Baru: ${primary.title}!`
        : `Pembaruan Fitur Terbaru di WhereIsIt Studio!`
    );
    setFuSummaryText(picked.map((u) => u.bullet).join('\n'));
    if (primary.defaultAudience) setFuAudience(primary.defaultAudience);
    if (primary.defaultCtaMode) setFuCtaMode(primary.defaultCtaMode);
    if (primary.defaultCtaLabel) setFuCtaLabel(primary.defaultCtaLabel);
    showSuccess(`Ringkasan di-generate dari ${picked.length} update terpilih! Silakan cek atau edit sebelum kirim.`);
  };

  const handleSendFeatureUpdate = async (isTest = false) => {
    if (!fuSummaryText.trim()) {
      showError('Ringkasan update fitur wajib diisi.');
      return;
    }
    if (isTest) {
      if (!testEmail.trim()) {
        showError('Isi kolom Email Tes di kanan atas dulu untuk kirim preview.');
        return;
      }
    } else {
      const targetCount =
        fuAudience === 'MISSING_EVENT_LOGO'
          ? missingLogoCount
          : fuAudience === 'ACTIVE_STRAVA'
          ? activeStravaCount
          : eligibleCount;
      if (
        !confirm(
          `Kirim email ringkasan update sistem ini ke ${targetCount} pelanggan (${fuAudience === 'MISSING_EVENT_LOGO' ? 'Belum Upload Logo Event' : fuAudience === 'ACTIVE_STRAVA' ? 'Pembeli Aktif' : 'Semua Pembeli'})?`
        )
      ) {
        return;
      }
    }

    setSendingFeatureUpdate(true);
    setFuResult('');
    try {
      const res = await fetch('/api/admin/email-notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_feature_update',
          targetAudience: isTest ? 'TEST' : fuAudience,
          testEmail: isTest ? testEmail.trim() : undefined,
          subject: fuSubject.trim(),
          headline: fuHeadline.trim(),
          summaryText: fuSummaryText.trim(),
          ctaLabel: fuCtaLabel.trim(),
          ctaMode: fuCtaMode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal mengirim email update fitur');
      setFuResult(json.message);
      showSuccess(json.message);
      await loadEmailConfig();
    } catch (err: any) {
      showError(err?.message || 'Gagal mengirim email update fitur');
    } finally {
      setSendingFeatureUpdate(false);
    }
  };

  const handleExportCSV = () => {
    if (subscribers.length === 0) return alert('No subscribers to export.');
    const headers = ['Email', 'Source', 'Date Subscribed'];
    const rows = subscribers.map((s) => [s.email, s.source, s.createdAt]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `whereisit-subscribers-${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filtered = subscribers.filter((s) =>
    s.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-bold">
            Order Notifications &amp; Email
          </span>
          <h1 className="text-2xl font-black text-[#14191F]">Email Notifikasi Pesanan</h1>
          <p className="text-xs text-[#6C7E8E] mt-0.5">
            Kirim email otomatis berisi ringkasan pesanan, ongkir, &amp; link login dashboard setiap customer checkout atau lunas.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="px-4 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors flex items-center gap-1.5 self-start sm:self-auto shadow-xs"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Subscribers CSV</span>
        </button>
      </div>

      {/* Order Email Config + Bulk Send Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSaveConfig}
          className="lg:col-span-7 bg-white rounded-3xl border border-[#ECE6DC] p-6 shadow-xs space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#5C7489]" />
              <h2 className="text-sm font-black text-[#14191F]">Pengaturan Pengirim Email (Gratis)</h2>
            </div>
            <button
              type="button"
              onClick={() => setEnabled((p) => !p)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                enabled ? 'bg-emerald-600 text-white' : 'bg-[#E5DFD4] text-[#556473]'
              }`}
            >
              {enabled ? 'AKTIF' : 'NONAKTIF'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#556473] mb-1">Provider Email</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'brevo' | 'resend' | 'gmail')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold"
              >
                <option value="gmail">Gmail SMTP (Gratis ~500/hari — App Password)</option>
                <option value="brevo">Brevo (Gratis 300/hari — bisa pakai Gmail)</option>
                <option value="resend">Resend (Gratis 3.000/bulan — domain custom)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#556473] mb-1">Nama Pengirim</label>
              <input
                type="text"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#556473] mb-1">Email Pengirim</label>
              <input
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="whereisit26@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#556473] mb-1">
                {provider === 'gmail' ? 'Gmail App Password (16 huruf)' : 'API Key'}{' '}
                {hasApiKey ? `(${apiKeyPreview})` : ''}
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    hasApiKey
                      ? 'Kosongkan jika tidak ganti'
                      : provider === 'gmail'
                      ? 'Tempel 16-digit App Password Google'
                      : 'Tempel API Key Brevo / Resend'
                  }
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8B99] hover:text-[#14191F] p-1"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {provider === 'gmail' && (
                <p className="text-[11px] text-[#5C7489] mt-1.5 leading-relaxed">
                  Cara buat App Password: aktifkan 2-Step Verification di akun Google{' '}
                  <strong>{fromEmail || 'whereisit26@gmail.com'}</strong>, lalu buka{' '}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-bold"
                  >
                    myaccount.google.com/apppasswords
                  </a>{' '}
                  → buat app bernama <em>WhereIsIt</em> → tempel 16 huruf sandi di atas.
                </p>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-[#14191F]">Kirim Salinan (BCC/CC) Semua Email ke Admin</p>
                <p className="text-[11px] text-[#6C7E8E]">
                  Setiap email ke customer (konfirmasi order, update status, preview desain, request edit) otomatis ikut terkirim salinannya ke email admin tanpa terlihat oleh customer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCcAdminOnAllEmails((p) => !p)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 transition-colors ${
                  ccAdminOnAllEmails ? 'bg-emerald-600 text-white' : 'bg-[#E5DFD4] text-[#556473]'
                }`}
              >
                {ccAdminOnAllEmails ? 'ON' : 'OFF'}
              </button>
            </div>

            {ccAdminOnAllEmails && (
              <div>
                <label className="block text-[11px] font-semibold text-[#556473] mb-1">
                  Email Admin Tujuan Salinan (Opsional — pisahkan koma jika lebih dari 1)
                </label>
                <input
                  type="text"
                  value={adminCcEmail}
                  onChange={(e) => setAdminCcEmail(e.target.value)}
                  placeholder="Kosongkan untuk otomatis kirim ke semua Admin Tim aktif"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-[#7A8B99]">
              Rekomendasi termudah: daftar gratis di <strong>brevo.com</strong> → SMTP &amp; API → Generate API Key → tempel di atas.
            </p>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </form>

        {/* Right Column: Test Send & Bulk Send to Past Buyers */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 shadow-xs space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#5C7489]" />
              <h2 className="text-sm font-black text-[#14191F]">
                Kirim ke Semua Pembeli Sebelumnya ({eligibleCount} Pesanan)
              </h2>
            </div>
            <p className="text-[11px] text-[#6C7E8E] leading-relaxed">
              Mengirim email konfirmasi pesanan + tombol <strong>Login &amp; Cek Pesanan Saya</strong> (<code>/login</code>) ke seluruh pembeli yang sudah pernah order sebelumnya.
            </p>
            {bulkResult && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{bulkResult}</span>
              </div>
            )}
            <button
              type="button"
              disabled={sendingBulk || !hasApiKey}
              onClick={handleSendPastOrders}
              className="w-full py-2.5 px-4 rounded-xl bg-[#5C7489] hover:bg-[#14191F] text-white font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {sendingBulk ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {sendingBulk
                  ? 'Mengirim email ke semua pembeli...'
                  : `Kirim Email ke ${eligibleCount} Pesanan Sebelumnya`}
              </span>
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 shadow-xs space-y-3 text-xs">
            <h3 className="text-sm font-black text-[#14191F]">Tes Kirim Email</h3>
            <div className="flex gap-2">
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="emailkamu@gmail.com"
                className="flex-1 px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7]"
              />
              <button
                type="button"
                disabled={sendingTest || !hasApiKey}
                onClick={handleSendTest}
                className="px-4 py-2 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white font-bold disabled:opacity-50"
              >
                {sendingTest ? '...' : 'Kirim Tes'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Feature Update Summary Generator & Broadcast to Customers */}
      <div className="bg-white rounded-3xl border border-[#C5D5E2] p-6 shadow-xs space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F0EBE3]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#5C7489]" />
              <h2 className="text-sm font-black text-[#14191F]">
                Generate Ringkasan Update Sistem &amp; Kirim ke Pelanggan
              </h2>
            </div>
            <p className="text-[11px] text-[#6C7E8E]">
              Setiap ada pembaruan fitur penting (misal: Upload Logo Event, Approval Desain Online), generate ringkasannya di sini lalu kirim langsung ke pelanggan beserta link aksi personal per pesanan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateSummaryFromSelected}
              className="px-4 py-2 rounded-xl bg-[#EDF3F7] hover:bg-[#5C7489] hover:text-white text-[#3E5161] border border-[#C5D5E2] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Ringkasan ({selectedUpdateIds.length} Dipilih)</span>
            </button>
          </div>
        </div>

        {/* Selectable System Updates Picker */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold text-[#44505C]">
            Pilih Update Sistem yang Ingin Di-Share ke Pelanggan:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SYSTEM_UPDATE_CATALOG.map((u) => {
              const checked = selectedUpdateIds.includes(u.id);
              return (
                <label
                  key={u.id}
                  className={`flex items-start gap-2.5 p-3 rounded-2xl border cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EDF3F7]/70 border-[#5C7489]'
                      : 'bg-[#FAF8F5] border-[#ECE6DC] hover:border-[#C5D5E2]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleUpdateSelection(u.id)}
                    className="mt-0.5 rounded border-[#DDD5C7]"
                  />
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[#14191F]">{u.title}</span>
                      <span className="text-[10px] font-mono text-[#7A8B99]">{u.date}</span>
                    </div>
                    <p className="text-[11px] text-[#556473] line-clamp-2">
                      {u.bullet.replace(/^•\s*/, '')}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div>
              <label className="block font-bold text-[#44505C] mb-1">Target Penerima</label>
              <select
                value={fuAudience}
                onChange={(e) => setFuAudience(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold"
              >
                <option value="MISSING_EVENT_LOGO">
                  Pembeli Aktif Belum Upload Logo Event ({missingLogoCount} pesanan)
                </option>
                <option value="ACTIVE_STRAVA">
                  Semua Pembeli Keychain Aktif Belum Selesai ({activeStravaCount} pesanan)
                </option>
                <option value="ALL_BUYERS">
                  Semua Pembeli Sebelumnya ({eligibleCount} pesanan)
                </option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#44505C] mb-1">Link Tujuan Tombol CTA</label>
              <select
                value={fuCtaMode}
                onChange={(e) => setFuCtaMode(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold"
              >
                <option value="REVISE_LOGO">
                  Link Langsung Upload Logo Event / Revisi Data (Unik per Pesanan)
                </option>
                <option value="ACCOUNT_DASHBOARD">
                  Link Dashboard Akun Customer (/account)
                </option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#44505C] mb-1">Subject Email</label>
              <input
                type="text"
                value={fuSubject}
                onChange={(e) => setFuSubject(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#44505C] mb-1">Judul Utama di Email</label>
                <input
                  type="text"
                  value={fuHeadline}
                  onChange={(e) => setFuHeadline(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#44505C] mb-1">Teks Tombol CTA</label>
                <input
                  type="text"
                  value={fuCtaLabel}
                  onChange={(e) => setFuCtaLabel(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 flex flex-col">
            <div className="flex-1 flex flex-col">
              <label className="block font-bold text-[#44505C] mb-1">
                Ringkasan Poin Update Fitur (1 poin per baris)
              </label>
              <textarea
                rows={7}
                value={fuSummaryText}
                onChange={(e) => setFuSummaryText(e.target.value)}
                className="w-full flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs leading-relaxed"
              />
            </div>

            {fuResult && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{fuResult}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={sendingFeatureUpdate || !hasApiKey}
                onClick={() => handleSendFeatureUpdate(true)}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#FAF8F5] border border-[#DDD5C7] text-[#14191F] font-bold disabled:opacity-50"
              >
                Kirim Preview ke Email Tes
              </button>
              <button
                type="button"
                disabled={sendingFeatureUpdate || !hasApiKey}
                onClick={() => handleSendFeatureUpdate(false)}
                className="px-5 py-2.5 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white font-bold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {sendingFeatureUpdate ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>
                  {sendingFeatureUpdate
                    ? 'Mengirim Broadcast...'
                    : `Kirim Update ke ${
                        fuAudience === 'MISSING_EVENT_LOGO'
                          ? missingLogoCount
                          : fuAudience === 'ACTIVE_STRAVA'
                          ? activeStravaCount
                          : eligibleCount
                      } Pelanggan`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Email Delivery Logs Card */}
      <div className="bg-white rounded-3xl border border-[#ECE6DC] shadow-xs overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-[#ECE6DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#5C7489]" />
            <div>
              <h3 className="text-sm font-black text-[#14191F]">
                Log Pengiriman Email ({logs.length})
              </h3>
              <p className="text-[11px] text-[#7A8B99]">
                Riwayat realtime setiap email yang dikirim sistem (termasuk Message ID dari Brevo/Resend &amp; alasan jika gagal).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadEmailConfig}
            disabled={refreshingLogs}
            className="px-3.5 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#EFE9DF] border border-[#DDD5C7] text-xs font-semibold text-[#14191F] inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingLogs ? 'animate-spin' : ''}`} />
            <span>Refresh Log</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F5] text-[#7A8B99] font-bold uppercase tracking-wider text-[10px] border-b border-[#ECE6DC]">
              <tr>
                <th className="px-5 py-3">Waktu</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Penerima</th>
                <th className="px-4 py-3">Subject &amp; Order</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE3]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#7A8B99]">
                    Belum ada log pengiriman email. Coba klik <strong>Kirim Tes</strong> di atas untuk melihat riwayat log.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const badge = LOG_TYPE_LABEL[log.type] || LOG_TYPE_LABEL.TEST;
                  return (
                    <tr key={log.id} className="hover:bg-[#FAF8F5]">
                      <td className="px-5 py-3.5 text-[#7A8B99] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.text}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-[#14191F] max-w-[200px] truncate" title={log.to}>
                        {log.to}
                      </td>
                      <td className="px-4 py-3.5 max-w-[280px]">
                        <div className="font-semibold text-[#14191F] truncate" title={log.subject}>
                          {log.subject}
                        </div>
                        {log.messageId && (
                          <div className="text-[10px] font-mono text-[#7A8B99] truncate">
                            ID: {log.messageId}
                          </div>
                        )}
                        {log.error && (
                          <div className="text-[10px] text-red-600 truncate" title={log.error}>
                            {log.error}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            log.status === 'SENT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {log.status === 'SENT' ? 'TERKIRIM' : 'GAGAL'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subscribers Table Card */}
      <div className="bg-white rounded-3xl border border-[#ECE6DC] shadow-xs overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-[#ECE6DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-black text-[#14191F]">
            Newsletter Subscribers ({subscribers.length})
          </h3>
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-[#7A8B99] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search subscriber email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F5] text-[#7A8B99] font-bold uppercase tracking-wider text-[10px] border-b border-[#ECE6DC]">
              <tr>
                <th className="px-6 py-3.5">Subscriber Email</th>
                <th className="px-6 py-3.5">Capture Channel</th>
                <th className="px-6 py-3.5">Subscribed Date</th>
                <th className="px-6 py-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE3]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-[#7A8B99]">
                    Memuat subscribers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-[#7A8B99]">
                    Belum ada subscriber newsletter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAF8F5] transition-colors">
                    <td className="px-6 py-4 font-bold text-[#14191F]">{s.email}</td>
                    <td className="px-6 py-4 font-medium text-[#44505C]">{s.source}</td>
                    <td className="px-6 py-4 text-[#7A8B99]">
                      {new Date(s.createdAt).toLocaleDateString('id-ID')}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                        Subscribed
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
