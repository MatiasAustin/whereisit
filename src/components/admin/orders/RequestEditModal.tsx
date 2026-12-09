'use client';

import React, { useState } from 'react';
import { X, Send, Loader2, AlertTriangle, MessageCircle, CheckCircle2, History } from 'lucide-react';
import { StravaPreOrder } from '@/types';
import { useToast } from '@/lib/toastContext';

export interface EditCasePreset {
  id: string;
  label: string;
  caseTitle: string;
  caseInstruction: string;
}

export const EDIT_CASE_PRESETS: EditCasePreset[] = [
  {
    id: 'strava_private',
    label: 'Link Strava Privat',
    caseTitle: 'Link Strava Masih Privat — Mohon Ubah ke Publik',
    caseInstruction:
      'Link aktivitas Strava yang kamu kirimkan saat ini masih berstatus Privat / Hanya Pengikut sehingga tim desain kami belum bisa membuka peta rute dan statistiknya. Mohon buka aplikasi Strava → pilih aktivitas tersebut → klik titik tiga (•••) → Edit Activity → ubah Privacy Controls / Who Can See menjadi Everyone, lalu klik tombol Revisi Detail di bawah untuk konfirmasi.',
  },
  {
    id: 'strava_invalid',
    label: 'Link Strava Salah / Error',
    caseTitle: 'Link Aktivitas Strava Tidak Valid — Mohon Kirim Ulang',
    caseInstruction:
      'Link Strava yang kamu masukkan belum mengarah ke halaman aktivitas lari (atau halaman tidak ditemukan). Mohon buka aktivitas lari di aplikasi Strava → Bagikan (Share) → Salin Tautan, lalu perbarui lewat tombol Revisi Detail di bawah.',
  },
  {
    id: 'keychain_name',
    label: 'Nama / Teks di Keychain',
    caseTitle: 'Konfirmasi Nama / Event yang Dicetak di Keychain',
    caseInstruction:
      'Mohon konfirmasi atau perbaiki penulisan Nama / Event yang ingin dicetak di plat keychain kamu agar hasil cetak 3D terlihat rapi, proporsional, dan mudah dibaca.',
  },
  {
    id: 'pace_eg',
    label: 'Pilihan Pace / EG',
    caseTitle: 'Konfirmasi Pilihan Statistik (Pace / Elevation Gain)',
    caseInstruction:
      'Mohon konfirmasi apakah statistik yang ingin ditampilkan pada plat keychain kamu adalah Pace atau Elevation Gain (EG).',
  },
  {
    id: 'route_color',
    label: 'Warna Garis Route',
    caseTitle: 'Konfirmasi Pilihan Warna Garis Rute 3D',
    caseInstruction:
      'Mohon konfirmasi ulang pilihan warna garis rute 3D yang kamu inginkan (contoh: Orange khas Strava, Biru, Putih, dll.) melalui tombol Revisi Detail di bawah.',
  },
  {
    id: 'address_incomplete',
    label: 'Alamat Kurang Lengkap',
    caseTitle: 'Alamat Pengiriman Perlu Dilengkapi',
    caseInstruction:
      'Detail alamat pengiriman kamu (nomor rumah / RT-RW / patokan / kode pos) masih kurang lengkap untuk cetak resi ekspedisi. Mohon lengkapi alamat pengiriman kamu lewat tombol Revisi Detail di bawah.',
  },
  {
    id: 'event_logo',
    label: 'Upload Logo Event',
    caseTitle: 'Fitur Baru: Upload Logo Event untuk Keychain Kamu',
    caseInstruction:
      'Sekarang kamu bisa menambahkan Logo Event / Komunitas di keychain Strava custom kamu! Gunakan file PNG transparan / SVG atau JPG resolusi tinggi (bukan screenshot buram), lalu upload langsung lewat tombol Revisi Detail di bawah.',
  },
  {
    id: 'wa_unreachable',
    label: 'No. WA Tidak Bisa Dihubungi',
    caseTitle: 'Nomor WhatsApp Tidak Aktif / Tidak Dapat Dihubungi',
    caseInstruction:
      'Tim kami mencoba menghubungi nomor WhatsApp yang kamu daftarkan namun belum berhasil terhubung. Mohon perbarui nomor WhatsApp aktif kamu (serta cek kembali detail pesananmu) lewat tombol Revisi Detail di bawah agar koordinasi desain & pengiriman berjalan lancar.',
  },
  {
    id: 'custom',
    label: 'Kendala Lain (Custom)',
    caseTitle: 'Perlu Konfirmasi & Perbaikan Data Pesanan',
    caseInstruction:
      'Ada detail data pada formulir pre-order kamu yang perlu dikonfirmasi ulang sebelum kami lanjutkan ke tahap desain 3D. Silakan baca catatan admin di bawah lalu perbarui lewat tombol Revisi Detail.',
  },
];

interface RequestEditModalProps {
  isOpen: boolean;
  order: StravaPreOrder | null;
  onClose: () => void;
  onSent?: () => void;
}

export function RequestEditModal({ isOpen, order, onClose, onSent }: RequestEditModalProps) {
  const { showSuccess, showError } = useToast();
  const [selectedId, setSelectedId] = useState<string>('strava_private');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');
  const [markIncomplete, setMarkIncomplete] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);

  if (!isOpen || !order) return null;

  const activePreset =
    EDIT_CASE_PRESETS.find((c) => c.id === selectedId) || EDIT_CASE_PRESETS[0];
  const parsedLegacyEditLines = Array.from(
    new Set(
      `${order.production?.adminNotes || ''}\n${order.production?.internalAdminNotes || ''}`
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /^\[Request Edit/i.test(l))
    )
  ).map((line) => ({
    title: line.replace(/^\[Request Edit[^\]]*\]\s*/i, '').trim() || line,
    note: undefined as string | undefined,
    sentAt: '',
    via: 'Riwayat Sebelumnya',
  }));
  const storedHistory = order.production?.editRequestHistory || [];
  const editRequestHistory = storedHistory.length > 0 ? storedHistory : parsedLegacyEditLines;
  const editRequestCount = Math.max(
    Number(order.production?.editRequestCount || 0),
    editRequestHistory.length
  );
  const lastEditRequestAt = order.production?.lastEditRequestAt || '';
  const finalTitle =
    selectedId === 'custom' && customTitle.trim() ? customTitle.trim() : activePreset.caseTitle;

  const handleSend = async () => {
    setSending(true);
    try {
      const res = await fetch('/api/admin/orders/request-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          caseTitle: finalTitle,
          caseInstruction: activePreset.caseInstruction,
          customNote: customNote.trim(),
          markDataIncomplete: markIncomplete,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengirim email Request Edit');
      }
      showSuccess(json.message || 'Email Request Edit berhasil dikirim ke customer!');
      setCustomNote('');
      if (onSent) onSent();
      onClose();
    } catch (err: any) {
      showError(err?.message || 'Gagal mengirim email Request Edit');
    } finally {
      setSending(false);
    }
  };

  const waDigits = String(order.customer?.phone || '').replace(/\D/g, '');
  const waFormatted = waDigits
    ? waDigits.startsWith('0')
      ? '62' + waDigits.slice(1)
      : waDigits.startsWith('62')
      ? waDigits
      : '62' + waDigits
    : '';
  const waText = `Halo kak ${order.customer?.fullName || ''}, kami dari WhereIsIt Studio mau konfirmasi pesanan #${order.orderNumber || order.id}. ${finalTitle}. ${activePreset.caseInstruction}${customNote.trim() ? `\n\nCatatan: ${customNote.trim()}` : ''}`;
  const waUrl = waFormatted ? `https://wa.me/${waFormatted}?text=${encodeURIComponent(waText)}` : '';

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-xl bg-white rounded-3xl p-6 border border-[#E5DFD4] shadow-2xl space-y-5 max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ECE6DC]">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-widest text-amber-700 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Request Perbaikan Data Customer</span>
            </span>
            <h3 className="text-lg font-black text-[#14191F] mt-0.5">
              Kirim Link Revisi ke {order.customer?.fullName}
            </h3>
            <p className="text-[11px] text-[#6C7E8E]">
              Order <strong className="font-mono">#{order.orderNumber || order.id}</strong> • Email:{' '}
              <strong>{order.customer?.email || '-'}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[#FAF8F5] text-[#7A8B99]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 text-xs">
          {/* Request Edit History & Sent Badge */}
          {editRequestCount > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-950">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Request Edit Sudah Terkirim {editRequestCount}x</span>
                </span>
                {lastEditRequestAt && (
                  <span className="font-mono text-[10px] text-amber-800">
                    Terakhir:{' '}
                    {new Date(lastEditRequestAt).toLocaleString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                )}
              </div>

              {editRequestHistory.length > 0 && (
                <div className="space-y-1.5 pl-2.5 border-l-2 border-amber-300 max-h-32 overflow-y-auto">
                  {editRequestHistory.map((h, i) => (
                    <div key={i} className="text-[11px] bg-white/80 p-2 rounded-lg">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[#7A8B99]">
                        <span className="font-bold text-amber-900 inline-flex items-center gap-1">
                          <History className="w-3 h-3" />
                          <span>#{i + 1} {h.via ? `(${h.via})` : ''}</span>
                        </span>
                        <span className="font-mono">
                          {h.sentAt
                            ? new Date(h.sentAt).toLocaleString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </span>
                      </div>
                      <p className="font-semibold text-[#14191F] mt-0.5">{h.title}</p>
                      {h.note && <p className="text-[10px] text-[#556473] mt-0.5">Catatan: {h.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Case Selector Pills */}
          <div className="space-y-2">
            <label className="block font-bold text-[#44505C]">
              1. Pilih Case / Kendala Form PO:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EDIT_CASE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedId(preset.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    selectedId === preset.id
                      ? 'bg-[#14191F] text-white border-[#14191F]'
                      : 'bg-[#FAF8F5] text-[#556473] border-[#DDD5C7] hover:bg-[#EFE9DF]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {selectedId === 'custom' && (
            <div>
              <label className="block font-bold text-[#44505C] mb-1">Judul Kendala (Subject Email)</label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Contoh: Mohon Konfirmasi Ukuran / Varian"
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-semibold"
              />
            </div>
          )}

          {/* Preview of Email Instruction */}
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
              Preview Pesan Email (Otomatis menyertakan tombol &quot;Revisi Detail Pesanan&quot;)
            </div>
            <div className="font-bold text-amber-950">{finalTitle}</div>
            <p className="text-[11px] text-amber-900 leading-relaxed">{activePreset.caseInstruction}</p>
          </div>

          {/* Optional extra admin note */}
          <div>
            <label className="block font-bold text-[#44505C] mb-1">
              2. Catatan Tambahan untuk Customer (Opsional)
            </label>
            <textarea
              rows={2}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Contoh: Link yang dikirim kemarin masih terkunci followers-only ya kak..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
          </div>

          {/* Status checkbox */}
          <label className="flex items-center gap-2 p-3 rounded-xl bg-[#FAF8F5] border border-[#ECE6DC] cursor-pointer">
            <input
              type="checkbox"
              checked={markIncomplete}
              onChange={(e) => setMarkIncomplete(e.target.checked)}
              className="rounded"
            />
            <span className="text-[11px] font-semibold text-[#14191F]">
              Ubah status sementara ke <strong>Dibayar — Data Belum Lengkap</strong> (otomatis kembali ke Review Desain begitu customer submit revisi)
            </span>
          </label>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#ECE6DC]">
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Follow-up via WA</span>
            </a>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#556473]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={handleSend}
              className="px-5 py-2 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{sending ? 'Mengirim Email...' : 'Kirim Email Request Edit'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
