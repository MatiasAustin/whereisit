'use client';

import React, { useEffect, useState } from 'react';
import { X, Send, Loader2, Bell, MessageCircle } from 'lucide-react';
import { StravaPreOrder } from '@/types';
import { useToast } from '@/lib/toastContext';

type FollowUpType =
  | 'PAYMENT_REMINDER'
  | 'DESIGN_APPROVAL_REMINDER'
  | 'EVENT_LOGO_INVITE'
  | 'CUSTOM_MESSAGE';

interface FollowUpModalProps {
  isOpen: boolean;
  order: StravaPreOrder | null;
  onClose: () => void;
  onSent?: () => void;
}

const FOLLOWUP_OPTIONS: { id: FollowUpType; label: string; desc: string }[] = [
  {
    id: 'PAYMENT_REMINDER',
    label: 'Pending Bayar',
    desc: 'Kirim pengingat tagihan & tombol link pembayaran Mayar.',
  },
  {
    id: 'DESIGN_APPROVAL_REMINDER',
    label: 'Approve Desain',
    desc: 'Ingatkan customer untuk cek & approve preview desain agar lanjut cetak 3D.',
  },
  {
    id: 'EVENT_LOGO_INVITE',
    label: 'Upload Logo Event',
    desc: 'Kirim link personal untuk upload Logo Event / Komunitas.',
  },
  {
    id: 'CUSTOM_MESSAGE',
    label: 'Pesan Custom',
    desc: 'Tulis subjek & pesan follow-up bebas untuk customer.',
  },
];

export function FollowUpModal({ isOpen, order, onClose, onSent }: FollowUpModalProps) {
  const { showSuccess, showError } = useToast();
  const [type, setType] = useState<FollowUpType>('PAYMENT_REMINDER');
  const [customSubject, setCustomSubject] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [sending, setSending] = useState(false);

  // Auto-pick the smartest default follow-up type whenever a new order is opened
  useEffect(() => {
    if (!order) return;
    const rawPay = String(order.paymentStatus || '').trim();
    const isPaid =
      rawPay === 'Lunas' ||
      rawPay === 'PAID' ||
      rawPay === 'VERIFIED' ||
      Boolean(order.paymentVerified);

    if (!isPaid && order.status !== 'Batal') {
      setType('PAYMENT_REMINDER');
    } else if (order.production?.designApprovalStatus === 'PENDING_APPROVAL') {
      setType('DESIGN_APPROVAL_REMINDER');
    } else if (!order.stravaData?.eventLogoUrl) {
      setType('EVENT_LOGO_INVITE');
    } else {
      setType('CUSTOM_MESSAGE');
    }
    setCustomSubject('');
    setCustomMessage('');
  }, [order]);

  if (!isOpen || !order) return null;

  const orderNum = order.orderNumber || order.id;
  const customerName = order.customer?.fullName || 'Kak';
  const customerEmail = order.customer?.email || '';
  const hasValidEmail =
    Boolean(customerEmail) &&
    customerEmail.includes('@') &&
    !customerEmail.endsWith('@whereisit.studio') &&
    !customerEmail.endsWith('@manual.order');

  const buildWhatsAppDraft = () => {
    if (type === 'PAYMENT_REMINDER') {
      const payLink = order.paymentDetails?.paymentUrl
        ? `\nLink pembayaran: ${order.paymentDetails.paymentUrl}`
        : '\nCek & selesaikan di: https://www.whereisitofc.store/account';
      return `Halo ${customerName}, dari WhereIsIt Studio 👋\nPesanan Keychain Custom Strava kamu (#${orderNum} — ${order.variationName}) masih menunggu pembayaran agar bisa segera kami proses desain 3D-nya.${payLink}\n\nJika ada kendala pembayaran atau ingin batalkan tagihan dobel, kabari kami ya!`;
    }
    if (type === 'DESIGN_APPROVAL_REMINDER') {
      return `Halo ${customerName}, dari WhereIsIt Studio 👋\nPreview desain untuk pesanan Keychain Strava kamu (#${orderNum}) sudah siap dan menunggu approval. Silakan login & cek di https://www.whereisitofc.store/account?approve=${encodeURIComponent(orderNum)} supaya bisa langsung kami cetak 3D ya!`;
    }
    if (type === 'EVENT_LOGO_INVITE') {
      return `Halo ${customerName}, dari WhereIsIt Studio 👋\nAda fitur baru! Kamu sekarang bisa menambahkan Logo Event / Komunitas di Keychain Strava kamu (#${orderNum}). Kalau mau tambah logo event, bisa kirim file PNG transparan / JPG resolusi tinggi di sini atau lewat link email yang kami kirim ya!`;
    }
    return `Halo ${customerName}, dari WhereIsIt Studio 👋\nUpdate pesanan #${orderNum}: ${customMessage || ''}`;
  };

  const waDigits = String(order.customer?.phone || '').replace(/\D/g, '');
  const waFormatted = waDigits
    ? waDigits.startsWith('0')
      ? '62' + waDigits.slice(1)
      : waDigits.startsWith('62')
      ? waDigits
      : '62' + waDigits
    : '';
  const waUrl = waFormatted
    ? `https://wa.me/${waFormatted}?text=${encodeURIComponent(buildWhatsAppDraft())}`
    : '';

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasValidEmail) {
      showError('Pesanan ini tidak memiliki alamat email valid. Gunakan tombol Follow-up via WhatsApp.');
      return;
    }
    if (type === 'CUSTOM_MESSAGE' && !customMessage.trim()) {
      showError('Tulis isi pesan follow-up terlebih dahulu.');
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/admin/orders/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          type,
          customSubject: customSubject.trim() || undefined,
          customMessage: customMessage.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengirim follow-up');
      }
      showSuccess(json.message || 'Follow-up berhasil dikirim!');
      onSent?.();
      onClose();
    } catch (err: any) {
      showError(err?.message || 'Gagal mengirim follow-up');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
    >
      <form
        onSubmit={handleSendEmail}
        className="w-full max-w-lg bg-white rounded-3xl border border-[#ECE6DC] shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="p-5 border-b border-[#ECE6DC] bg-[#FAF8F5] flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-100 text-amber-800">
                <Bell className="w-4 h-4" />
              </span>
              <h3 className="text-sm font-black text-[#14191F]">
                Follow-up Customer — #{orderNum}
              </h3>
            </div>
            <p className="text-xs text-[#6C7E8E] mt-1">
              <strong>{customerName}</strong> • {customerEmail || 'Tanpa email'} •{' '}
              <span className="font-mono">{order.customer?.phone || '-'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white text-[#7A8B99]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="block font-bold text-[#44505C] uppercase tracking-wider text-[10px]">
              Pilih Jenis Follow-up
            </label>
            <div className="grid grid-cols-2 gap-2">
              {FOLLOWUP_OPTIONS.map((opt) => {
                const disabled =
                  opt.id === 'DESIGN_APPROVAL_REMINDER' && !order.production?.designPreviewUrl;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setType(opt.id)}
                    className={`p-3 rounded-2xl border text-left transition-all disabled:opacity-40 ${
                      type === opt.id
                        ? 'bg-[#14191F] text-white border-[#14191F]'
                        : 'bg-[#FAF8F5] text-[#14191F] border-[#ECE6DC] hover:border-[#5C7489]'
                    }`}
                  >
                    <div className="font-bold text-xs">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 leading-snug ${
                        type === opt.id ? 'text-white/80' : 'text-[#6C7E8E]'
                      }`}
                    >
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {type === 'CUSTOM_MESSAGE' && (
            <div>
              <label className="block font-bold text-[#44505C] mb-1">Subject Email</label>
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder={`cth: Info Pesanan #${orderNum} — WhereIsIt Studio`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-[#44505C] mb-1">
              {type === 'CUSTOM_MESSAGE'
                ? 'Isi Pesan Follow-up *'
                : 'Catatan Tambahan (Opsional)'}
            </label>
            <textarea
              rows={3}
              required={type === 'CUSTOM_MESSAGE'}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder={
                type === 'PAYMENT_REMINDER'
                  ? 'Opsional: tambahkan pesan singkat (link bayar Mayar otomatis disertakan di email)...'
                  : 'Tulis pesan follow-up untuk customer...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#ECE6DC] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-2">
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Follow-up via WA</span>
            </a>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#DDD5C7] bg-white text-xs font-semibold text-[#556473]"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={sending || !hasValidEmail}
              className="px-5 py-2.5 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{sending ? 'Mengirim...' : 'Kirim Email Follow-up'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
