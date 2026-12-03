'use client';

import React, { useEffect, useState } from 'react';
import { X, Save, Clock, Sliders, Tag, Eye, EyeOff, Loader2 } from 'lucide-react';
import { QueueSettings, StravaOrderStatus } from '@/types';
import { DEFAULT_QUEUE_SETTINGS, DEFAULT_STAGE_LABELS } from '@/lib/studioDefaults';
import { useToast } from '@/lib/toastContext';

interface QueueSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (settings: QueueSettings) => void;
}

const STRAVA_STATUS_LIST: StravaOrderStatus[] = [
  'Baru',
  'Menunggu Pembayaran',
  'Dibayar — Data Belum Lengkap',
  'Data Diterima — Menunggu Konfirmasi Desain',
  'Desain Dikonfirmasi',
  'Antri Produksi',
  'Produksi',
  'QC / Finishing',
  'Packing',
  'Siap Kirim',
  'Dikirim',
  'Selesai',
  'Batal',
];

export function QueueSettingsModal({ isOpen, onClose, onSaved }: QueueSettingsModalProps) {
  const { showSuccess, showError } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'GENERAL' | 'CARDS' | 'STAGES'>('GENERAL');

  const [enabled, setEnabled] = useState(true);
  const [defaultLeadDays, setDefaultLeadDays] = useState(7);
  const [customLeadNote, setCustomLeadNote] = useState(DEFAULT_QUEUE_SETTINGS.customLeadNote);
  const [queueTitle, setQueueTitle] = useState(DEFAULT_QUEUE_SETTINGS.queueTitle || '');
  const [queueSubtitle, setQueueSubtitle] = useState(DEFAULT_QUEUE_SETTINGS.queueSubtitle || '');

  const [card1Title, setCard1Title] = useState(DEFAULT_QUEUE_SETTINGS.card1Title || '');
  const [card1Subtitle, setCard1Subtitle] = useState(DEFAULT_QUEUE_SETTINGS.card1Subtitle || '');
  const [card2Title, setCard2Title] = useState(DEFAULT_QUEUE_SETTINGS.card2Title || '');
  const [card2Subtitle, setCard2Subtitle] = useState(DEFAULT_QUEUE_SETTINGS.card2Subtitle || '');
  const [card3Title, setCard3Title] = useState(DEFAULT_QUEUE_SETTINGS.card3Title || '');
  const [card3Subtitle, setCard3Subtitle] = useState(DEFAULT_QUEUE_SETTINGS.card3Subtitle || '');
  const [card4Title, setCard4Title] = useState(DEFAULT_QUEUE_SETTINGS.card4Title || '');
  const [card4Subtitle, setCard4Subtitle] = useState(DEFAULT_QUEUE_SETTINGS.card4Subtitle || '');
  const [card4Value, setCard4Value] = useState(DEFAULT_QUEUE_SETTINGS.card4Value || '');

  const [stageLabels, setStageLabels] = useState<Record<string, string>>({ ...DEFAULT_STAGE_LABELS });

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    fetch(`/api/strava-orders/queue?_t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const s: QueueSettings | undefined = json?.data?.stats?.settings;
        if (s) {
          setEnabled(s.enabled !== false);
          setDefaultLeadDays(Number(s.defaultLeadDays || 7));
          setCustomLeadNote(s.customLeadNote || '');
          setQueueTitle(s.queueTitle || DEFAULT_QUEUE_SETTINGS.queueTitle || '');
          setQueueSubtitle(s.queueSubtitle || DEFAULT_QUEUE_SETTINGS.queueSubtitle || '');
          setCard1Title(s.card1Title || DEFAULT_QUEUE_SETTINGS.card1Title || '');
          setCard1Subtitle(s.card1Subtitle || DEFAULT_QUEUE_SETTINGS.card1Subtitle || '');
          setCard2Title(s.card2Title || DEFAULT_QUEUE_SETTINGS.card2Title || '');
          setCard2Subtitle(s.card2Subtitle || DEFAULT_QUEUE_SETTINGS.card2Subtitle || '');
          setCard3Title(s.card3Title || DEFAULT_QUEUE_SETTINGS.card3Title || '');
          setCard3Subtitle(s.card3Subtitle || DEFAULT_QUEUE_SETTINGS.card3Subtitle || '');
          setCard4Title(s.card4Title || DEFAULT_QUEUE_SETTINGS.card4Title || '');
          setCard4Subtitle(s.card4Subtitle || DEFAULT_QUEUE_SETTINGS.card4Subtitle || '');
          setCard4Value(s.card4Value || DEFAULT_QUEUE_SETTINGS.card4Value || '');
          setStageLabels({
            ...DEFAULT_STAGE_LABELS,
            ...(s.stageLabels || {}),
          });
        }
      })
      .catch(() => {
        if (active) showError('Gagal memuat pengaturan Live PO.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, showError]);

  if (!isOpen) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/strava-orders/queue', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          defaultLeadDays: Math.max(1, Number(defaultLeadDays) || 7),
          customLeadNote,
          queueTitle,
          queueSubtitle,
          card1Title,
          card1Subtitle,
          card2Title,
          card2Subtitle,
          card3Title,
          card3Subtitle,
          card4Title,
          card4Subtitle,
          card4Value,
          stageLabels,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyimpan pengaturan Live PO');
      }
      showSuccess('Pengaturan Live PO & Estimasi berhasil diperbarui!');
      if (onSaved && json.data?.stats?.settings) {
        onSaved(json.data.stats.settings);
      }
      onClose();
    } catch (err: any) {
      showError(err?.message || 'Gagal menyimpan pengaturan Live PO.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-white rounded-3xl p-5 sm:p-7 border border-[#E8E2D7] shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#ECE6DC]">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#5C7489]">
              Live Studio Queue &amp; Pre-Order
            </span>
            <h3 className="text-lg font-black text-[#14191F]">
              Atur Estimasi Produksi &amp; Live PO
            </h3>
            <p className="text-xs text-[#6C7E8E] mt-0.5">
              Perubahan langsung tampil realtime di halaman Pre-Order &amp; Lacak Pesanan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[#FAF8F5] text-[#7A8B99] hover:text-[#14191F]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 py-3 border-b border-[#F0EBE3]">
          <button
            type="button"
            onClick={() => setActiveTab('GENERAL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === 'GENERAL'
                ? 'bg-[#14191F] text-white'
                : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#EFE9DF]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Estimasi &amp; Umum</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('CARDS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === 'CARDS'
                ? 'bg-[#14191F] text-white'
                : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#EFE9DF]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>4 Kartu KPI</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('STAGES')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === 'STAGES'
                ? 'bg-[#14191F] text-white'
                : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#EFE9DF]'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Label Tahap</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-4 space-y-4 text-xs">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-[#5C7489]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memuat pengaturan...</span>
            </div>
          ) : activeTab === 'GENERAL' ? (
            <div className="space-y-4">
              {/* Toggle visibility */}
              <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC]">
                <div className="flex items-center gap-2.5">
                  {enabled ? (
                    <Eye className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-[#7A8B99] shrink-0" />
                  )}
                  <div>
                    <div className="font-bold text-[#14191F]">Tampilkan Widget Live PO di Web</div>
                    <div className="text-[11px] text-[#6C7E8E]">
                      Matikan jika ingin menyembunyikan section Antrian Produksi dari pengunjung.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEnabled((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors shrink-0 ${
                    enabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#E5DFD4] text-[#556473]'
                  }`}
                >
                  {enabled ? 'TAMPIL' : 'TERSEMBUNYI'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">
                    Estimasi Produksi (Hari Kerja)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={defaultLeadDays}
                    onChange={(e) => setDefaultLeadDays(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-bold focus:outline-none focus:border-[#5C7489]"
                  />
                  <span className="text-[10px] text-[#7A8B99] mt-1 block">
                    Otomatis menghitung tanggal selesai &amp; tampil di Hero + Kartu Estimasi.
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-[#556473] mb-1">
                    Pengiriman PO (Teks Kartu 4)
                  </label>
                  <input
                    type="text"
                    value={card4Value}
                    onChange={(e) => setCard4Value(e.target.value)}
                    placeholder="Contoh: Dikirim dalam 10 hari"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-bold focus:outline-none focus:border-[#5C7489]"
                  />
                  <span className="text-[10px] text-[#7A8B99] mt-1 block">
                    Tampil di kartu &quot;{card4Title || 'Pengiriman PO'}&quot;.
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#556473] mb-1">
                  Catatan Studio (Banner Info PO)
                </label>
                <textarea
                  rows={2}
                  value={customLeadNote}
                  onChange={(e) => setCustomLeadNote(e.target.value)}
                  placeholder="Contoh: Pre-order, dikirim dalam 10 hari (estimasi produksi 5-7 hari kerja sejak konfirmasi desain)"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
                />
                <span className="text-[10px] text-[#7A8B99] mt-1 block">
                  Kosongkan jika tidak ingin menampilkan kotak Catatan Studio.
                </span>
              </div>

              <div>
                <label className="block font-semibold text-[#556473] mb-1">
                  Judul Section Antrian
                </label>
                <input
                  type="text"
                  value={queueTitle}
                  onChange={(e) => setQueueTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-bold focus:outline-none focus:border-[#5C7489]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#556473] mb-1">
                  Subjudul / Lokasi Workshop
                </label>
                <textarea
                  rows={2}
                  value={queueSubtitle}
                  onChange={(e) => setQueueSubtitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
                />
              </div>
            </div>
          ) : activeTab === 'CARDS' ? (
            <div className="space-y-3">
              <p className="text-[11px] text-[#7A8B99]">
                Kustomisasi judul dan subtext 4 kartu ringkasan di bagian atas Live PO.
              </p>

              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 1: Judul</label>
                  <input
                    type="text"
                    value={card1Title}
                    onChange={(e) => setCard1Title(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 1: Subtext</label>
                  <input
                    type="text"
                    value={card1Subtitle}
                    onChange={(e) => setCard1Subtitle(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 2: Judul</label>
                  <input
                    type="text"
                    value={card2Title}
                    onChange={(e) => setCard2Title(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 2: Subtext</label>
                  <input
                    type="text"
                    value={card2Subtitle}
                    onChange={(e) => setCard2Subtitle(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 3: Judul</label>
                  <input
                    type="text"
                    value={card3Title}
                    onChange={(e) => setCard3Title(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 3: Subtext</label>
                  <input
                    type="text"
                    value={card3Subtitle}
                    onChange={(e) => setCard3Subtitle(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 4: Judul</label>
                  <input
                    type="text"
                    value={card4Title}
                    onChange={(e) => setCard4Title(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 4: Nilai Teks</label>
                  <input
                    type="text"
                    value={card4Value}
                    onChange={(e) => setCard4Value(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#556473] mb-1">Kartu 4: Subtext</label>
                  <input
                    type="text"
                    value={card4Subtitle}
                    onChange={(e) => setCard4Subtitle(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-[#7A8B99]">
                  Sesuaikan teks badge status yang ditampilkan ke publik:
                </p>
                <button
                  type="button"
                  onClick={() => setStageLabels({ ...DEFAULT_STAGE_LABELS })}
                  className="text-[10px] font-bold text-[#5C7489] hover:underline"
                >
                  Reset Default
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STRAVA_STATUS_LIST.map((st) => (
                  <div key={st} className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] space-y-1">
                    <span className="text-[10px] font-bold text-[#7A8B99] block truncate" title={st}>
                      {st}
                    </span>
                    <input
                      type="text"
                      value={stageLabels[st] ?? st}
                      onChange={(e) =>
                        setStageLabels((prev) => ({
                          ...prev,
                          [st]: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold focus:outline-none focus:border-[#5C7489]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#ECE6DC]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#556473] hover:bg-[#FAF8F5]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="px-5 py-2.5 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Menyimpan...' : 'Simpan & Terapkan ke Web'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
