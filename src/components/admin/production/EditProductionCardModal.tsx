'use client';

import React, { useState } from 'react';
import {
  X,
  Save,
  AlertCircle,
  ExternalLink,
  MessageCircle,
  Copy,
  Check,
  Send,
  CheckCircle2,
  Clock,
  MessageSquareWarning,
  Image as ImageIcon,
  MailCheck,
  MailWarning,
  Plus,
  Trash2,
  History,
  Sparkles,
  Bell,
} from 'lucide-react';
import { StravaPreOrder, ProductionBatch, StravaOrderStatus } from '@/types';
import ImageUploadWithCompress from '@/components/ui/ImageUploadWithCompress';
import { RequestEditModal } from '@/components/admin/orders/RequestEditModal';

interface EditProductionCardModalProps {
  order: StravaPreOrder | null;
  isOpen: boolean;
  onClose: () => void;
  batches: ProductionBatch[];
  onSaved: () => void;
}

const ALL_STATUSES: StravaOrderStatus[] = [
  'Menunggu Pembayaran',
  'Dibayar — Data Belum Lengkap',
  'Proses Desain',
  'Data Diterima — Menunggu Konfirmasi Desain',
  'Desain Dikonfirmasi',
  'Produksi',
  'QC / Finishing',
  'Packing',
  'Dikirim',
  'Selesai',
];

const DESIGNER_NOTE_PRESETS = [
  {
    id: 'filament_spec',
    label: 'Spek Warna Filament 3D',
    text: 'Halo! Sebagai info, gambar di atas adalah preview 2D untuk pengecekan jalur rute & teks. Untuk hasil fisik 3D print-nya tidak dicetak warna 2D, melainkan memakai filament multi-warna timbul: Base Card Hitam, Base Map 3D Abu-abu (relief), Garis Rute Orange/Biru timbul (sangat kontras), Dot Start Hijau, dan Dot Finish Hitam bercorak Putih. Kamu bisa lihat contoh hasil fisik 3D-nya di website: https://www.whereisitofc.store/preorder/keychain-strava — Jika bentuk rute & datanya sudah sesuai, silakan klik Setujui Desain ya!',
  },
  {
    id: 'check_spelling',
    label: 'Cek Rute & Ejaan',
    text: 'Rute & statistik sudah disesuaikan dengan link Strava kamu. Mohon cek kembali bentuk jalur rute, posisi Start/Finish, serta ejaan nama/event ya. Jika sudah oke, klik Setujui Desain agar langsung masuk proses cetak 3D!',
  },
  {
    id: 'revision_done',
    label: 'Revisi Sudah Selesai',
    text: 'Halo! Revisi desain sesuai catatan kamu sudah selesai kami perbarui. Silakan cek kembali preview terbaru di atas, lalu klik Setujui Desain jika sudah pas agar langsung kami cetak 3D.',
  },
];

export function EditProductionCardModal({
  order,
  isOpen,
  onClose,
  batches,
  onSaved,
}: EditProductionCardModalProps) {
  if (!isOpen || !order) return null;

  const [customerName, setCustomerName] = useState(order.customer.fullName);
  const [phone, setPhone] = useState(order.customer.phone);
  const [address, setAddress] = useState(order.customer.address);
  const [stravaUrl, setStravaUrl] = useState(order.stravaData?.stravaUrl || '');
  const [pace, setPace] = useState(order.stravaData?.pace || '');
  const [engravedText, setEngravedText] = useState(order.stravaData?.engravedText || '');
  const [eventName, setEventName] = useState(order.stravaData?.eventName || '');
  const [batchName, setBatchName] = useState(order.production?.batchName || batches[0]?.name || 'Batch 3 — Reguler');
  const [scheduledDate, setScheduledDate] = useState(order.production?.scheduledDate || new Date().toISOString().split('T')[0]);
  const [assignedMachine, setAssignedMachine] = useState(order.production?.assignedMachine || 'Bambu Lab X1C');
  const cleanInitialNotes = (order.production?.internalAdminNotes || '')
    .split(/\r?\n/)
    .filter((l) => !/^\[Request Edit/i.test(l.trim()))
    .join('\n')
    .trim();
  const [notes, setNotes] = useState(cleanInitialNotes);
  const [status, setStatus] = useState<StravaOrderStatus>(order.status);
  const [resiNumber, setResiNumber] = useState(order.production?.resiNumber || '');
  const [designPreviewUrl, setDesignPreviewUrl] = useState(order.production?.designPreviewUrl || '');
  const [designPreviewNote, setDesignPreviewNote] = useState('');
  const [commentThread, setCommentThread] = useState(
    order.production?.designCommentThread || []
  );
  const [followUpHistory, setFollowUpHistory] = useState(
    order.production?.followUpHistory || []
  );
  const [sendingFollowUp, setSendingFollowUp] = useState(false);
  const [followUpBanner, setFollowUpBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [emailSentAt, setEmailSentAt] = useState(order.production?.designEmailSentAt || '');
  const [emailSentTo, setEmailSentTo] = useState(order.production?.designEmailSentTo || '');
  const [emailSentCount, setEmailSentCount] = useState(Number(order.production?.designEmailSentCount || 0));
  const [sendingDesign, setSendingDesign] = useState(false);
  const [designBanner, setDesignBanner] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showRequestEditModal, setShowRequestEditModal] = useState(false);
  const [customRequests, setCustomRequests] = useState(order.production?.customRequests || []);
  const [newReqText, setNewReqText] = useState('');
  const [newReqSource, setNewReqSource] = useState<'ADMIN' | 'CUSTOMER' | 'WHATSAPP_MCP'>('ADMIN');
  const [addingReq, setAddingReq] = useState(false);

  const handleAddCustomRequest = async () => {
    if (!newReqText.trim()) return;
    setAddingReq(true);
    try {
      const res = await fetch('/api/production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_custom_request',
          id: order.id,
          text: newReqText.trim(),
          source: newReqSource,
          author:
            newReqSource === 'WHATSAPP_MCP'
              ? 'WhatsApp'
              : newReqSource === 'CUSTOMER'
              ? order.customer.fullName
              : 'Admin Studio',
        }),
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.customRequests)) {
        setCustomRequests(json.customRequests);
        setNewReqText('');
        onSaved();
      }
    } finally {
      setAddingReq(false);
    }
  };

  const handleDeleteCustomRequest = async (requestId: string) => {
    const res = await fetch('/api/production', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete_custom_request',
        id: order.id,
        requestId,
      }),
    });
    const json = await res.json();
    if (json.success && Array.isArray(json.customRequests)) {
      setCustomRequests(json.customRequests);
      onSaved();
    }
  };

  const approvalStatus = order.production?.designApprovalStatus || 'NONE';
  const revisionHistory = order.production?.designRevisionHistory || [];
  const legacyEditLines = `${order.production?.adminNotes || ''}\n${order.production?.internalAdminNotes || ''}`
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^\[Request Edit/i.test(l));
  const structuredEditHistory = Array.isArray(order.production?.editRequestHistory)
    ? order.production.editRequestHistory
    : [];
  const mergedEditHistory =
    structuredEditHistory.length >= legacyEditLines.length
      ? structuredEditHistory
      : [
          ...structuredEditHistory,
          ...legacyEditLines.slice(structuredEditHistory.length).map((line) => ({
            title: line.replace(/^\[Request Edit[^\]]*\]\s*/i, '').trim() || line,
            note: '',
            sentAt: order.updatedAt || order.createdAt || '',
            to: order.customer.email || '',
          })),
        ];
  const editReqCount = Math.max(
    Number(order.production?.editRequestCount || 0),
    mergedEditHistory.length
  );

  // Follow-up reminder calculation (> 24h waiting without customer action)
  const lastTouchMs = Math.max(
    emailSentAt ? new Date(emailSentAt).getTime() : 0,
    order.production?.lastFollowUpAt ? new Date(order.production.lastFollowUpAt).getTime() : 0,
    order.production?.lastEditRequestAt ? new Date(order.production.lastEditRequestAt).getTime() : 0
  );
  const hoursSinceLastTouch = lastTouchMs > 0 ? Math.floor((Date.now() - lastTouchMs) / 3600000) : 0;
  const needsApprovalFollowUp = approvalStatus === 'PENDING_APPROVAL' && hoursSinceLastTouch >= 24;
  const needsEditDataFollowUp =
    status === 'Dibayar — Data Belum Lengkap' && hoursSinceLastTouch >= 24;

  const handleQuickFollowUpApproval = async () => {
    setSendingFollowUp(true);
    setFollowUpBanner(null);
    try {
      const res = await fetch('/api/admin/orders/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          type: 'DESIGN_APPROVAL_REMINDER',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFollowUpBanner({ type: 'err', text: json.error || 'Gagal kirim follow-up.' });
      } else {
        setFollowUpBanner({ type: 'ok', text: json.message || 'Follow-up approval terkirim!' });
        setFollowUpHistory((prev) => [
          ...prev,
          {
            type: 'DESIGN_APPROVAL_REMINDER',
            label: 'Follow-up Approval Desain',
            sentAt: new Date().toISOString(),
            to: order.customer.email,
          },
        ]);
        onSaved();
      }
    } catch {
      setFollowUpBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSendingFollowUp(false);
    }
  };

  const handleSendDesignPreview = async () => {
    if (!designPreviewUrl.trim()) {
      setDesignBanner({ type: 'err', text: 'Upload gambar preview desain terlebih dahulu.' });
      return;
    }
    setSendingDesign(true);
    setDesignBanner(null);
    try {
      const res = await fetch('/api/production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upload_design_preview',
          id: order.id,
          designPreviewUrl: designPreviewUrl.trim(),
          designPreviewNote: designPreviewNote.trim(),
          sendEmail: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setDesignBanner({ type: 'err', text: json.error || 'Gagal mengirim preview desain.' });
      } else {
        setStatus('Data Diterima — Menunggu Konfirmasi Desain');
        if (Array.isArray(json.designCommentThread)) {
          setCommentThread(json.designCommentThread);
        }
        setDesignPreviewNote('');
        if (json.emailSent) {
          setEmailSentAt(json.designEmailSentAt || new Date().toISOString());
          setEmailSentTo(json.designEmailSentTo || order.customer.email || '');
          setEmailSentCount(Number(json.designEmailSentCount || emailSentCount + 1));
          setDesignBanner({
            type: 'ok',
            text: json.message || 'Preview desain berhasil diupload & email terkirim!',
          });
        } else {
          setDesignBanner({
            type: 'warn',
            text: json.message || 'Preview desain tersimpan, namun email belum terkirim.',
          });
        }
        onSaved();
      }
    } catch {
      setDesignBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSendingDesign(false);
    }
  };

  const handleCopyLink = () => {
    if (stravaUrl) {
      navigator.clipboard.writeText(stravaUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/production', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: order.id,
          status,
          batchName,
          scheduledDate,
          assignedMachine,
          internalAdminNotes: notes,
          productionUpdates: {
            resiNumber: resiNumber.trim(),
          },
          customer: {
            fullName: customerName.trim(),
            phone: phone.trim(),
            address: address.trim(),
          },
          stravaData: {
            stravaUrl: stravaUrl.trim(),
            pace: pace.trim(),
            engravedText: engravedText.trim(),
            eventName: eventName.trim(),
          },
        }),
      });

      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || 'Gagal menyimpan detail');
      }

      onSaved();
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Terjadi kesalahan');
    } finally {
      setLoading(false);
    }
  };

  const waDigits = phone.replace(/\D/g, '');
  const waFormatted = waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits.startsWith('62') ? waDigits : '62' + waDigits;
  const waUrl = `https://wa.me/${waFormatted}?text=Halo%20${encodeURIComponent(customerName)},%20update%20pesanan%20Keychain%20Strava%20WhereIsIt%20kamu%20(${order.orderNumber}):%20`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-2xl border border-[#ECE6DC] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[#ECE6DC] flex items-center justify-between bg-[#FAF8F5]">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black text-[#14191F]">#{order.orderNumber}</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EDF3F7] text-[#5C7489]">
                {batchName}
              </span>
            </div>
            <p className="text-xs text-[#6C7E8E] mt-0.5">Detail Produksi &amp; Status Workshop</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRequestEditModal(true)}
              className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title={
                order.production?.lastEditRequestAt
                  ? `Terakhir dikirim: ${order.production.lastEditRequestTitle || 'Request Edit'} (${new Date(order.production.lastEditRequestAt).toLocaleString('id-ID')})`
                  : 'Kirim email permintaan perbaikan data ke customer (Link Strava privat, WA tidak aktif, dll)'
              }
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>
                {editReqCount > 0 ? `Request Edit (${editReqCount}x)` : 'Request Edit Data'}
              </span>
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-[#7A8B99] hover:text-[#14191F] hover:bg-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Status selector */}
          <div className="bg-[#FAF8F5] p-3.5 rounded-2xl border border-[#ECE6DC]">
            <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1.5">
              Status Alur Produksi &amp; Order
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StravaOrderStatus)}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold text-[#14191F] focus:outline-none focus:border-[#5C7489]"
            >
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Design Preview & Customer Approval Section */}
          <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#C5D5E2] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#5C7489]" />
                <span className="text-[11px] font-black text-[#14191F] uppercase tracking-wider">
                  Upload Preview Desain &amp; Approval Customer
                </span>
              </div>

              {approvalStatus === 'APPROVED' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Disetujui Customer</span>
                </span>
              )}
              {approvalStatus === 'PENDING_APPROVAL' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                  <Clock className="w-3 h-3" />
                  <span>Menunggu Approve</span>
                </span>
              )}
              {approvalStatus === 'REVISION_REQUESTED' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  <MessageSquareWarning className="w-3 h-3" />
                  <span>Revisi Diminta</span>
                </span>
              )}
            </div>

            {order.production?.designRevisionNote && approvalStatus === 'REVISION_REQUESTED' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                  Catatan Revisi Terbaru dari Customer:
                </p>
                <p className="text-xs font-medium leading-relaxed">
                  &ldquo;{order.production.designRevisionNote}&rdquo;
                </p>
              </div>
            )}

            {(() => {
              const displayThread =
                commentThread.length > 0
                  ? commentThread
                  : [
                      ...(order.production?.designPreviewNote
                        ? [
                            {
                              id: 'legacy-admin-note',
                              sender: 'ADMIN' as const,
                              author: 'Admin / Desainer',
                              message: order.production.designPreviewNote,
                              sentAt:
                                order.production.designEmailSentAt ||
                                order.production.designUploadedAt ||
                                order.updatedAt ||
                                new Date().toISOString(),
                              emailSent: Boolean(order.production.designEmailSentAt),
                            },
                          ]
                        : []),
                      ...revisionHistory.map((rev, idx) => ({
                        id: `legacy-rev-${idx}`,
                        sender: 'CUSTOMER' as const,
                        author: rev.by || order.customer.fullName || 'Customer',
                        message: rev.note,
                        sentAt: rev.requestedAt,
                      })),
                    ].sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());

              if (displayThread.length === 0) return null;
              return (
                <div className="p-3 rounded-2xl bg-white border border-[#ECE6DC] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#3E5161]">
                      <History className="w-3.5 h-3.5 text-[#5C7489]" />
                      <span>Diskusi &amp; Riwayat Revisi ({displayThread.length})</span>
                    </span>
                  </div>
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {displayThread.map((item) => {
                      const isAdmin = item.sender === 'ADMIN';
                      const initial = (item.author || (isAdmin ? 'W' : 'C'))
                        .trim()
                        .charAt(0)
                        .toUpperCase();
                      return (
                        <div key={item.id} className="flex items-start gap-2.5">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5 ${
                              isAdmin
                                ? 'bg-[#14191F] text-white'
                                : 'bg-amber-100 text-amber-800 border border-amber-300'
                            }`}
                          >
                            {isAdmin ? 'W' : initial}
                          </div>
                          <div
                            className={`flex-1 min-w-0 rounded-2xl px-3 py-2 text-[11px] border ${
                              isAdmin
                                ? 'bg-[#FAF8F5] border-[#ECE6DC]'
                                : 'bg-amber-50/80 border-amber-200'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-bold text-[#14191F] truncate">
                                  {item.author}
                                </span>
                                {isAdmin ? (
                                  item.emailSent ? (
                                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                                      ✓ Terkirim
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-semibold">
                                      Tersimpan
                                    </span>
                                  )
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded-full bg-amber-200/80 text-amber-900 text-[9px] font-bold">
                                    Revisi Customer
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[10px] text-[#7A8B99] shrink-0">
                                {new Date(item.sentAt).toLocaleString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="text-[#14191F] leading-relaxed whitespace-pre-wrap break-words">
                              {item.message}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <ImageUploadWithCompress
              value={designPreviewUrl}
              onChange={(url) => setDesignPreviewUrl(url)}
              label="Gambar Preview Desain (2D / Render 3D)"
              helperText="Upload atau langsung Ctrl+V (Copy as PNG dari Figma / screenshot). Customer akan menerima preview ini via email & dashboard."
              disableCrop
              enableGlobalPaste
            />

            <div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                <label className="block text-[10px] font-bold text-[#44505C] uppercase tracking-wider">
                  Catatan Desainer untuk Customer (Opsional)
                </label>
                {designPreviewNote.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(designPreviewNote.trim());
                    }}
                    className="text-[10px] font-bold text-[#5C7489] hover:text-[#14191F] hover:underline inline-flex items-center gap-1"
                    title="Salin teks catatan untuk dikirim lewat WhatsApp"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Salin utk WA</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {DESIGNER_NOTE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDesignPreviewNote(preset.text)}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-[#14191F] hover:text-white border border-[#DDD5C7] text-[10px] font-bold text-[#3E5161] transition-colors"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={designPreviewNote}
                onChange={(e) => setDesignPreviewNote(e.target.value)}
                placeholder="cth: Rute & pace sudah sesuai screenshot, mohon cek ejaan nama ya! (Atau klik preset draft di atas)"
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            {emailSentAt ? (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <MailCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Email Approval Terkirim{emailSentCount > 1 ? ` (${emailSentCount}x)` : ''}
                    {emailSentTo ? ` ke ${emailSentTo}` : ''}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-emerald-700">
                  {new Date(emailSentAt).toLocaleString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ) : order.production?.designPreviewUrl ? (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <MailWarning className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Preview tersimpan, tapi email approval belum terkirim.</span>
                </span>
                <a
                  href="/admin/marketing/email"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-amber-800 underline hover:text-amber-950"
                >
                  Cek Pengaturan Email →
                </a>
              </div>
            ) : null}

            {designBanner && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2 ${
                  designBanner.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : designBanner.type === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <span>{designBanner.text}</span>
                {designBanner.type === 'warn' && (
                  <a
                    href="/admin/marketing/email"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-bold text-amber-800"
                  >
                    Aktifkan Email →
                  </a>
                )}
              </div>
            )}

            {(needsApprovalFollowUp || needsEditDataFollowUp) && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-[11px] text-rose-900 space-y-0.5">
                  <p className="font-black flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-rose-600" />
                    <span>
                      Pengingat Follow-up Ulang ({hoursSinceLastTouch} jam tanpa respon)
                    </span>
                  </p>
                  <p className="text-rose-700">
                    {needsApprovalFollowUp
                      ? 'Preview desain sudah dikirim, tapi customer belum klik Setujui / Minta Revisi.'
                      : 'Request Edit Data sudah dikirim, tapi customer belum melengkapi datanya.'}
                  </p>
                </div>
                {needsApprovalFollowUp ? (
                  <button
                    type="button"
                    onClick={handleQuickFollowUpApproval}
                    disabled={sendingFollowUp}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" />
                    <span>{sendingFollowUp ? 'Mengirim...' : 'Follow-up Approval'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowRequestEditModal(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3 h-3" />
                    <span>Follow-up Ulang Data</span>
                  </button>
                )}
              </div>
            )}

            {followUpBanner && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] font-semibold ${
                  followUpBanner.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {followUpBanner.text}
              </div>
            )}

            <button
              type="button"
              onClick={handleSendDesignPreview}
              disabled={sendingDesign || !designPreviewUrl}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                emailSentAt && approvalStatus !== 'REVISION_REQUESTED'
                  ? 'bg-white hover:bg-[#FAF8F5] text-[#3E5161] border border-[#C5D5E2]'
                  : 'bg-[#5C7489] hover:bg-[#14191F] text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sendingDesign
                  ? 'Mengirim Preview & Email...'
                  : approvalStatus === 'REVISION_REQUESTED'
                  ? 'Upload Revisi & Kirim Email Approval Ulang'
                  : emailSentAt
                  ? `Kirim Ulang Email Approval (Sudah Terkirim ${emailSentCount || 1}x)`
                  : 'Kirim Preview Desain & Email Approval ke Customer'}
              </span>
            </button>
          </div>

          {/* Batch & Schedule */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF8F5] p-3.5 rounded-2xl border border-[#ECE6DC]">
            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Batch
              </label>
              <select
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold focus:outline-none focus:border-[#5C7489]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Jadwal Cetak
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Mesin 3D Printer
              </label>
              <select
                value={assignedMachine}
                onChange={(e) => setAssignedMachine(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold focus:outline-none focus:border-[#5C7489]"
              >
                <option value="Bambu Lab X1C">Bambu Lab X1C</option>
                <option value="Bambu Lab P1S">Bambu Lab P1S</option>
                <option value="Bambu Lab A1 Mini">Bambu Lab A1 Mini</option>
                <option value="Creality K1 Max">Creality K1 Max</option>
                <option value="Workshop Shared">Workshop Shared</option>
              </select>
            </div>
          </div>

          {/* Strava Link & Route Info */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-[#44505C] uppercase tracking-wider">
                Strava Route Link
              </label>
              {stravaUrl && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="text-[11px] text-[#5C7489] hover:underline flex items-center gap-1"
                  >
                    {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedLink ? 'Tersalin' : 'Salin Link'}</span>
                  </button>
                  <a
                    href={stravaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-[#5C7489] hover:underline flex items-center gap-1"
                  >
                    <span>Buka Strava</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
            <input
              type="text"
              value={stravaUrl}
              onChange={(e) => setStravaUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none focus:border-[#5C7489]"
              placeholder="https://strava.app.link/..."
            />

            {order.stravaData?.eventLogoUrl && (
              <div className="mt-2 p-3 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={order.stravaData.eventLogoUrl}
                    alt="Logo Event Customer"
                    className="w-12 h-12 rounded-xl object-contain bg-white border border-[#DDD5C7] p-1 shrink-0"
                  />
                  <div>
                    <p className="text-[11px] font-bold text-[#14191F]">Logo Event dari Customer</p>
                    <p className="text-[10px] text-[#6C7E8E]">Siap dipakai untuk desain keychain</p>
                  </div>
                </div>
                <a
                  href={order.stravaData.eventLogoUrl}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#14191F] hover:text-white border border-[#DDD5C7] text-[11px] font-bold text-[#14191F] inline-flex items-center gap-1 transition-colors shrink-0"
                >
                  <span>Buka / Unduh</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>

          {/* Customer & Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Nama Pemesan / Alias
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-semibold focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                WhatsApp
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none focus:border-[#5C7489]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Pace / EG / Metrik
              </label>
              <input
                type="text"
                value={pace}
                onChange={(e) => setPace(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Teks Grafir / Nama
              </label>
              <input
                type="text"
                value={engravedText}
                onChange={(e) => setEngravedText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Nama Event
              </label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="cth: Jakarta Marathon 2026"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Nomor Resi Pengiriman
              </label>
              <input
                type="text"
                placeholder="cth: JP123456789"
                value={resiNumber}
                onChange={(e) => setResiNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
                Alamat Kirim
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
            </div>
          </div>

          {/* Custom Requests & Special Notes (Admin Manual / Customer / WhatsApp MCP) */}
          <div className="bg-purple-50/50 p-4 rounded-2xl border border-purple-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span className="text-[11px] font-black text-[#14191F] uppercase tracking-wider">
                  Custom Request &amp; Catatan Khusus ({customRequests.length})
                </span>
              </div>
              <span className="text-[10px] text-purple-700 font-semibold">
                Manual / Customer / WA MCP
              </span>
            </div>

            {customRequests.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {customRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-2.5 rounded-xl bg-white border border-purple-200/80 flex items-start justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            req.source === 'WHATSAPP_MCP'
                              ? 'bg-emerald-100 text-emerald-800'
                              : req.source === 'CUSTOMER'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-purple-100 text-purple-800'
                          }`}
                        >
                          {req.source === 'WHATSAPP_MCP'
                            ? 'WA / MCP Muse'
                            : req.source === 'CUSTOMER'
                            ? 'Customer'
                            : 'Admin Manual'}
                        </span>
                        {req.author && (
                          <span className="text-[10px] font-semibold text-[#556473]">
                            {req.author}
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-[#7A8B99]">
                          {new Date(req.createdAt).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-[#14191F] leading-snug">{req.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomRequest(req.id)}
                      className="p-1 rounded-lg text-[#9AA7B2] hover:text-red-600 hover:bg-red-50 shrink-0"
                      title="Hapus catatan ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={newReqSource}
                onChange={(e) => setNewReqSource(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-white border border-[#DDD5C7] text-[11px] font-semibold sm:w-36"
              >
                <option value="ADMIN">Admin Manual</option>
                <option value="CUSTOMER">Dari Customer</option>
                <option value="WHATSAPP_MCP">Chat WhatsApp</option>
              </select>
              <input
                type="text"
                value={newReqText}
                onChange={(e) => setNewReqText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomRequest();
                  }
                }}
                placeholder="cth: Minta tambah nama pacar di belakang / ring warna hitam..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs focus:outline-none focus:border-purple-500"
              />
              <button
                type="button"
                disabled={addingReq || !newReqText.trim()}
                onClick={handleAddCustomRequest}
                className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-50 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{addingReq ? '...' : 'Tambah'}</span>
              </button>
            </div>
          </div>

          {/* Chat-style Riwayat Request Edit & Follow-up */}
          {(mergedEditHistory.length > 0 || followUpHistory.length > 0) && (
            <div className="bg-amber-50/40 p-4 rounded-2xl border border-amber-200/80 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-amber-600" />
                  <span className="text-[11px] font-black text-[#14191F] uppercase tracking-wider">
                    Riwayat Request Edit &amp; Follow-up
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                  {editReqCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                      ✉ Req Edit ({editReqCount}x)
                    </span>
                  )}
                  {followUpHistory.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">
                      🔔 Follow-up ({followUpHistory.length}x)
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {[
                  ...mergedEditHistory.map((h, i) => ({
                    id: `req-${i}`,
                    kind: 'EDIT_REQUEST' as const,
                    badge: `Req Edit #${i + 1}`,
                    title: h.title,
                    note: h.note || '',
                    to: h.to || order.customer.email,
                    sentAt: h.sentAt,
                  })),
                  ...followUpHistory.map((f, i) => ({
                    id: `fu-${i}`,
                    kind: 'FOLLOWUP' as const,
                    badge: `Follow-up #${i + 1}`,
                    title: f.label || f.type,
                    note: '',
                    to: f.to || order.customer.email,
                    sentAt: f.sentAt,
                  })),
                ]
                  .sort(
                    (a, b) =>
                      new Date(a.sentAt || 0).getTime() - new Date(b.sentAt || 0).getTime()
                  )
                  .map((item) => {
                    const isEdit = item.kind === 'EDIT_REQUEST';
                    return (
                      <div key={item.id} className="flex items-start gap-2.5">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5 ${
                            isEdit
                              ? 'bg-amber-500 text-white'
                              : 'bg-indigo-600 text-white'
                          }`}
                        >
                          {isEdit ? '✉' : '🔔'}
                        </div>
                        <div
                          className={`flex-1 min-w-0 rounded-2xl px-3 py-2 text-[11px] border bg-white ${
                            isEdit ? 'border-amber-200' : 'border-indigo-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-0.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                                  isEdit
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-indigo-100 text-indigo-800'
                                }`}
                              >
                                {item.badge}
                              </span>
                              {item.to && (
                                <span className="text-[10px] text-[#7A8B99] truncate">
                                  → {item.to}
                                </span>
                              )}
                            </div>
                            {item.sentAt && (
                              <span className="font-mono text-[10px] text-[#7A8B99] shrink-0">
                                {new Date(item.sentAt).toLocaleString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>
                          <p className="font-semibold text-[#14191F] leading-snug">
                            {item.title}
                          </p>
                          {item.note && (
                            <p className="text-[#556473] mt-0.5 leading-snug">{item.note}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-[#44505C] uppercase tracking-wider mb-1">
              Catatan Internal Produksi
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
          </div>

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-[#ECE6DC] flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#556473] hover:bg-[#FAF8F5] transition-colors"
            >
              Tutup
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-xl bg-[#14191F] text-white text-xs font-bold hover:bg-[#5C7489] transition-colors flex items-center gap-1.5 shadow-md disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{loading ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Request Edit Data Modal (Strava private, WA unreachable, etc.) */}
      <RequestEditModal
        isOpen={showRequestEditModal}
        order={order}
        onClose={() => setShowRequestEditModal(false)}
        onSent={() => {
          setShowRequestEditModal(false);
          onSaved();
        }}
      />
    </div>
  );
}
