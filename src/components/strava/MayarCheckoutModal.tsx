'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { formatRupiah } from '@/lib/utils';
import { STRAVA_PRODUCT_CONFIG } from '@/data/stravaKeychainConfig';
import { StravaVariation, PaymentGatewayId, TransactionFormConfig } from '@/types';
import {
  DEFAULT_STRAVA_TRANSACTION_FORM,
  resolveTransactionFormConfig,
} from '@/lib/transactionFormDefaults';
import {
  ClickyShippingRegion,
  CLICKY_SHIPPING_RATES,
} from '@/lib/clicky';
import {
  X,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import CheckoutPaymentNotice from '@/components/checkout/CheckoutPaymentNotice';
import ShippingRateSelector, {
  SelectedShippingRate,
  StructuredAddress,
} from '@/components/checkout/ShippingRateSelector';
import VoucherInput, { AppliedVoucher } from '@/components/checkout/VoucherInput';
import ImageUploadWithCompress from '@/components/ui/ImageUploadWithCompress';

interface MayarCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialVariationId?: string;
  variationPrices?: Record<string, number>;
  variations?: StravaVariation[];
}

export default function MayarCheckoutModal({
  isOpen,
  onClose,
  initialVariationId,
  variationPrices,
  variations,
}: MayarCheckoutModalProps) {
  const [activeGateway, setActiveGateway] = useState<PaymentGatewayId>('mayar');
  const [gatewayLabel, setGatewayLabel] = useState<string>('Mayar Payment Gateway');

  const availableVariations =
    variations && variations.length > 0 ? variations : STRAVA_PRODUCT_CONFIG.variations;

  const [selectedVarId, setSelectedVarId] = useState(
    initialVariationId || availableVariations[0]?.id || 'var-57x94'
  );
  const [shippingRegion, setShippingRegion] = useState<ClickyShippingRegion>('Jabodetabek');
  const [mediaPrices, setMediaPrices] = useState<Record<string, number>>(variationPrices || {});
  const [txForm, setTxForm] = useState<TransactionFormConfig>(DEFAULT_STRAVA_TRANSACTION_FORM);
  const [txAnswers, setTxAnswers] = useState<Record<string, string>>({});
  const [eventLogoUrl, setEventLogoUrl] = useState<string>('');
  const [customRequestNote, setCustomRequestNote] = useState<string>('');
  const [selectedShipping, setSelectedShipping] = useState<SelectedShippingRate | null>(null);
  const [structuredAddress, setStructuredAddress] = useState<StructuredAddress | null>(null);
  const [appliedVoucher, setAppliedVoucher] = useState<AppliedVoucher | null>(null);

  const [createdOrder, setCreatedOrder] = useState<{
    orderId: string;
    paymentUrl: string;
    total: number;
    shippingFee: number;
    price: number;
    variationName: string;
    shippingRegion: string;
    provider: PaymentGatewayId;
  } | null>(null);

  const [copiedOrderId, setCopiedOrderId] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/payments/checkout')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.activeGateway) {
          setActiveGateway(d.activeGateway);
          setGatewayLabel(d.gatewayName || 'Mayar Payment Gateway');
        }
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (variationPrices && Object.keys(variationPrices).length > 0) {
      setMediaPrices(variationPrices);
    }
    fetch(`/api/strava-media?_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          if (d.data.variationPrices && !(variationPrices && Object.keys(variationPrices).length > 0)) {
            setMediaPrices(d.data.variationPrices);
          }
          const resolved = resolveTransactionFormConfig(d.data.transactionForm);
          setTxForm(resolved);
          setTxAnswers((prev) => {
            const next = { ...prev };
            for (const f of resolved.fields) {
              if (
                next[f.id] === undefined &&
                (f.type === 'dropdown' || f.type === 'multiple_choice') &&
                f.options &&
                f.options.length > 0
              ) {
                next[f.id] = f.options[0];
              }
            }
            return next;
          });
        }
      })
      .catch(() => {});
  }, [variationPrices, isOpen]);

  useEffect(() => {
    if (initialVariationId) {
      setSelectedVarId(initialVariationId);
    }
  }, [initialVariationId]);

  useEffect(() => {
    if (!isOpen) {
      setCreatedOrder(null);
      setError('');
      setCopiedOrderId(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const [customer, setCustomer] = useState({
    fullName: '',
    email: '',
    phone: '',
    address: '',
    city: 'Jakarta',
    postalCode: '',
    notes: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const currentVariation =
    availableVariations.find((v) => v.id === selectedVarId) || availableVariations[0];
  const currentPrice = mediaPrices[currentVariation.id] ?? currentVariation.price;
  const currentShippingFee = selectedShipping?.price || 0;
  const currentDiscount = appliedVoucher?.discountAmount || 0;
  const currentTotal = Math.max(1000, currentPrice + currentShippingFee - currentDiscount);

  const handleCopyOrderId = (idToCopy: string) => {
    try {
      navigator.clipboard.writeText(idToCopy);
      setCopiedOrderId(true);
      setTimeout(() => setCopiedOrderId(false), 2500);
    } catch {}
  };

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const isAddressQuestion = (label: string) => {
        const low = label.toLowerCase();
        return low === 'address' || low === 'alamat' || low.includes('alamat pengiriman');
      };

      // Validate Transaction Form if required (address is validated via cascading dropdown section)
      if (txForm.required) {
        for (const f of txForm.fields) {
          if (isAddressQuestion(f.label)) continue;
          const val = (txAnswers[f.id] || '').trim();
          if (!val) {
            throw new Error(`Mohon lengkapi "${f.label}" terlebih dahulu.`);
          }
        }
      }

      if (!structuredAddress?.fullAddress || !structuredAddress.detail) {
        throw new Error('Mohon lengkapi alamat pengiriman (Provinsi, Kab/Kota, Kecamatan, Desa, dan Detail No. Rumah).');
      }

      // Extract standard customer contact fields smartly from Transaction Form answers
      const findAnswer = (keywords: string[]) => {
        const match = txForm.fields.find((f) => {
          const low = f.label.toLowerCase();
          return keywords.some((k) => low.includes(k));
        });
        return match ? (txAnswers[match.id] || '').trim() : '';
      };

      const resolvedName =
        findAnswer(['nama', 'name']) || customer.fullName || 'Customer WhereIsIt';
      const resolvedEmail =
        findAnswer(['email', 'e-mail']) || customer.email || '';
      const resolvedPhone =
        findAnswer(['whatsapp', 'wa', 'hp', 'phone', 'telepon']) || customer.phone || '';
      const resolvedAddress = structuredAddress.fullAddress;

      const formattedFormNotes = txForm.fields
        .map((f) => {
          const val = isAddressQuestion(f.label)
            ? resolvedAddress
            : (txAnswers[f.id] || '-').trim();
          return `${f.label}: ${val}`;
        })
        .join('\n');

      const endpoint =
        activeGateway === 'clicky' ? '/api/checkout/clicky' : '/api/payments/checkout';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'strava-preorder',
          customer: {
            ...customer,
            fullName: resolvedName,
            email: resolvedEmail,
            phone: resolvedPhone,
            address: resolvedAddress,
            city: structuredAddress.regency || shippingRegion,
            postalCode: structuredAddress.postalCode || selectedShipping?.postalCode || '',
            notes: formattedFormNotes,
          },
          transactionFormAnswers: txForm.fields.map((f) => ({
            id: f.id,
            label: f.label,
            value: isAddressQuestion(f.label)
              ? resolvedAddress
              : (txAnswers[f.id] || '').trim(),
          })),
          variationId: selectedVarId,
          shippingRegion,
          shippingFee: currentShippingFee,
          shippingCourier: selectedShipping
            ? `${selectedShipping.courierName} ${selectedShipping.serviceName}`.trim()
            : undefined,
          eventLogoUrl: eventLogoUrl.trim() || undefined,
          customRequestNote: customRequestNote.trim() || undefined,
          voucherCode: appliedVoucher?.code || undefined,
          existingOrderId: createdOrder?.orderId,
          gateway: activeGateway,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(
          data.error || 'Gagal memproses checkout. Silakan periksa kembali formulir.'
        );
      }

      if (activeGateway !== 'clicky' && data.paymentUrl) {
        window.location.href = data.paymentUrl;
        return;
      }

      setCreatedOrder({
        orderId: data.orderId,
        paymentUrl: data.paymentUrl,
        total: data.total ?? currentTotal,
        shippingFee: data.shippingFee ?? currentShippingFee,
        price: data.price ?? currentPrice,
        variationName: data.variationName || currentVariation.name,
        shippingRegion: data.shippingRegion || shippingRegion,
        provider: data.provider || activeGateway,
      });
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        data-lenis-prevent
        className="relative w-full max-w-2xl bg-[#FAF8F5] text-[#14191F] rounded-3xl overflow-hidden shadow-2xl border border-[#E8E2D7] max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-6 bg-white border-b border-[#ECE6DC] flex items-center justify-between gap-4">
          <div>
            <span className="text-xs uppercase font-semibold tracking-widest text-[#5C7489] block">
              Pre-Order via {gatewayLabel}
            </span>
            <h2
              id="checkout-modal-title"
              className="text-lg font-bold text-[#14191F] leading-snug mt-0.5"
            >
              {STRAVA_PRODUCT_CONFIG.shortName || STRAVA_PRODUCT_CONFIG.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-[#FAF8F5] text-[#556473] hover:text-[#14191F] transition-colors flex items-center justify-center shrink-0"
            aria-label="Tutup form checkout"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        {createdOrder ? (
          <div className="p-6 sm:p-8 overflow-y-auto space-y-6 flex-1 text-sm">
            <CheckoutPaymentNotice />
            <div className="p-6 rounded-3xl bg-[#14191F] text-white border border-[#26333E] shadow-lg space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase font-mono font-semibold tracking-wider text-[#8BA1B4]">
                  Pesanan Terdaftar
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Menunggu Pembayaran
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-2xl font-black font-mono tracking-wider text-white">
                  #{createdOrder.orderId}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyOrderId(createdOrder.orderId)}
                  className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition-all flex items-center gap-1.5 text-[#D5E1E9]"
                >
                  {copiedOrderId ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin ID</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-xs text-[#A2B7C7]">
                Simpan Order ID ini untuk mengisi form data rute Strava setelah pembayaran.
              </p>
            </div>

            {/* Order Summary */}
            <div className="p-5 rounded-2xl bg-white border border-[#E8E2D7] space-y-2.5 text-sm">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#F0EBE3]">
                <span className="font-semibold text-[#14191F]">Varian</span>
                <span className="text-[#5C7489] font-semibold">{createdOrder.variationName}</span>
              </div>
              <div className="flex justify-between text-[#556473]">
                <span>Harga Produk</span>
                <span className="font-medium text-[#14191F]">{formatRupiah(createdOrder.price)}</span>
              </div>
              <div className="flex justify-between text-[#556473]">
                <span>Ongkir ({createdOrder.shippingRegion})</span>
                <span className="font-medium text-[#14191F]">
                  {formatRupiah(createdOrder.shippingFee)}
                </span>
              </div>
              <div className="pt-2.5 border-t border-[#F0EBE3] flex justify-between items-center text-base">
                <span className="font-bold text-[#14191F]">Total Bayar</span>
                <span className="font-black text-[#14191F]">
                  {formatRupiah(createdOrder.total)}
                </span>
              </div>
            </div>

            {/* Payment CTA */}
            <div className="space-y-3">
              <a
                href={createdOrder.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-12 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <span>Bayar Sekarang ({formatRupiah(createdOrder.total)})</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2">
                <Link
                  href={`/preorder/keychain-strava/data?orderId=${encodeURIComponent(
                    createdOrder.orderId
                  )}`}
                  className="w-full sm:w-auto h-11 px-5 rounded-full bg-white border border-[#DDD5C7] text-[#14191F] font-semibold text-xs hover:bg-[#FAF8F5] transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>Sudah Bayar? Isi Form Data Strava</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>

                <button
                  type="button"
                  onClick={handleSubmitCheckout}
                  disabled={loading}
                  className="text-xs text-[#5C7489] hover:text-[#14191F] font-semibold flex items-center gap-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Muat Ulang Link</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmitCheckout}
            className="p-6 overflow-y-auto space-y-6 flex-1 text-sm"
          >
            <CheckoutPaymentNotice />

            {error && (
              <div className="p-4 bg-red-50 text-red-700 text-xs rounded-2xl border border-red-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Pilih Variasi */}
            <div className="space-y-3">
              <span className="block text-xs font-semibold uppercase tracking-wider text-[#556473]">
                1. Pilih Varian
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {availableVariations.map((v) => {
                  const isSelected = selectedVarId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVarId(v.id)}
                      aria-pressed={isSelected}
                      className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'border-[#5C7489] bg-[#EDF3F7] ring-1 ring-[#5C7489]'
                          : 'border-[#E8E2D7] bg-white hover:border-[#8BA1B4]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-[#14191F]">{v.name}</span>
                          {v.isPopular && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#5C7489] text-white font-semibold">
                              Populer
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#556473] line-clamp-2">{v.shortDesc}</p>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-[#E8E2D7]/70">
                        <span className="text-sm font-black text-[#14191F]">
                          {formatRupiah(mediaPrices[v.id] ?? v.price)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Transaction Form (Dynamic from Admin) */}
            <div className="space-y-4 pt-2 border-t border-[#ECE6DC]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#556473]">
                    2. Transaction Form — Data Custom &amp; Pengiriman
                  </h3>
                  <p className="text-xs text-[#7A8B99] mt-0.5">
                    Isi detail kustomisasi keychain Strava &amp; data pengiriman kamu di bawah ini.
                  </p>
                </div>
                {txForm.required && (
                  <span className="text-[11px] font-semibold text-[#5C7489] shrink-0">
                    * Wajib diisi
                  </span>
                )}
              </div>

              <div className="space-y-3.5">
                {txForm.fields
                  .filter((field) => {
                    const low = field.label.toLowerCase();
                    return !(
                      low === 'address' ||
                      low === 'alamat' ||
                      low.includes('alamat pengiriman')
                    );
                  })
                  .map((field) => {
                  const val = txAnswers[field.id] || '';
                  const isEmail = field.label.toLowerCase().includes('email');
                  const isPhone =
                    field.label.toLowerCase().includes('whatsapp') ||
                    field.label.toLowerCase().includes('hp') ||
                    field.label.toLowerCase().includes('phone');

                  return (
                    <div key={field.id} className="space-y-1.5">
                      <label
                        htmlFor={`tx-${field.id}`}
                        className="block text-xs font-semibold text-[#44505C]"
                      >
                        {field.label} {txForm.required ? '*' : ''}
                      </label>

                      {field.type === 'short_text' && (
                        <input
                          id={`tx-${field.id}`}
                          type={isEmail ? 'email' : isPhone ? 'tel' : 'text'}
                          required={txForm.required}
                          placeholder={field.placeholder || `Isi ${field.label}`}
                          value={val}
                          onChange={(e) =>
                            setTxAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                          }
                          className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                        />
                      )}

                      {field.type === 'long_text' && (
                        <textarea
                          id={`tx-${field.id}`}
                          rows={2}
                          required={txForm.required}
                          placeholder={field.placeholder || `Isi ${field.label}`}
                          value={val}
                          onChange={(e) =>
                            setTxAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                        />
                      )}

                      {field.type === 'dropdown' && (
                        <select
                          id={`tx-${field.id}`}
                          required={txForm.required}
                          value={val}
                          onChange={(e) =>
                            setTxAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                          }
                          className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                        >
                          {(field.options || []).map((opt, i) => (
                            <option key={i} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      )}

                      {field.type === 'multiple_choice' && (
                        <div className="flex flex-wrap gap-2">
                          {(field.options || []).map((opt, i) => {
                            const selected = val === opt;
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() =>
                                  setTxAnswers((prev) => ({ ...prev, [field.id]: opt }))
                                }
                                className={`h-10 px-4 rounded-xl border text-xs font-semibold transition-all ${
                                  selected
                                    ? 'bg-[#14191F] text-white border-[#14191F]'
                                    : 'bg-white text-[#14191F] border-[#DDD5C7] hover:border-[#5C7489]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Optional Event Logo Upload with Clear Guidelines */}
                <div className="pt-2 border-t border-[#ECE6DC] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-[#14191F]">
                      Upload Logo Event / Komunitas <span className="text-[#7A8B99] font-normal">(Opsional)</span>
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EDF3F7] text-[#3E5161]">
                      Fitur Baru
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E5DFD4] text-[11px] text-[#44505C] space-y-1">
                    <p className="font-bold text-[#14191F]">Petunjuk Upload Logo Event:</p>
                    <ul className="space-y-0.5 text-[11px] leading-relaxed">
                      <li>• Gunakan file <strong>PNG transparan / SVG</strong> atau <strong>JPG resolusi tinggi</strong> (bukan screenshot buram/pecah).</li>
                      <li>• Pilih logo yang <strong>simpel &amp; jelas</strong> (logo race marathon, komunitas lari, atau klub) agar hasil cetak tajam di plat keychain.</li>
                      <li>• Kosongkan jika tidak ingin menambahkan logo event.</li>
                    </ul>
                  </div>
                  <ImageUploadWithCompress
                    value={eventLogoUrl}
                    onChange={(url) => setEventLogoUrl(url)}
                    label=""
                    helperText="Format PNG (transparan disarankan), JPG, WebP, atau SVG — maks. 10MB"
                    disableCrop
                  />
                </div>

                {/* Optional Customer Custom Request / Notes */}
                <div className="pt-2 border-t border-[#ECE6DC] space-y-1.5">
                  <label
                    htmlFor="tx-custom-request"
                    className="block text-xs font-bold text-[#14191F]"
                  >
                    Catatan / Custom Request <span className="text-[#7A8B99] font-normal">(Opsional)</span>
                  </label>
                  <textarea
                    id="tx-custom-request"
                    rows={2}
                    value={customRequestNote}
                    onChange={(e) => setCustomRequestNote(e.target.value)}
                    placeholder="Contoh: Tambah tanggal race, request posisi logo, warna ring, atau catatan khusus untuk tim desain..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                  />
                </div>
              </div>
            </div>

            {/* 3. Dynamic Cascading Address & Auto Shipping Calculator */}
            <ShippingRateSelector
              itemName={currentVariation.name}
              itemValue={currentPrice}
              weightGrams={100}
              required={true}
              selectedRate={selectedShipping}
              onSelectRate={setSelectedShipping}
              onAddressChange={setStructuredAddress}
            />

            {/* 4. Kode Voucher / Promo */}
            <VoucherInput
              subtotal={currentPrice}
              shippingFee={currentShippingFee}
              appliedVoucher={appliedVoucher}
              onApplyVoucher={setAppliedVoucher}
            />

            {/* Total Summary */}
            <div className="space-y-2 pt-2 border-t border-[#ECE6DC]">
              <div className="p-4 rounded-2xl bg-white border border-[#E8E2D7] text-sm space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs text-[#556473]">
                  <span>{currentVariation.name}</span>
                  <span className="font-mono font-semibold">{formatRupiah(currentPrice)}</span>
                </div>
                {selectedShipping && (
                  <div className="flex items-center justify-between gap-3 text-xs text-[#556473]">
                    <span>
                      Ongkir ({selectedShipping.courierName} {selectedShipping.serviceName})
                    </span>
                    <span className="font-mono font-semibold">
                      {formatRupiah(selectedShipping.price)}
                    </span>
                  </div>
                )}
                {appliedVoucher && currentDiscount > 0 && (
                  <div className="flex items-center justify-between gap-3 text-xs text-emerald-700 font-semibold">
                    <span>Voucher ({appliedVoucher.code})</span>
                    <span className="font-mono">-{formatRupiah(currentDiscount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-[#F0EBE3]">
                  <span className="font-semibold text-[#14191F]">Total Pembayaran</span>
                  <span className="font-black text-base text-[#14191F] font-mono">
                    {formatRupiah(currentTotal)}
                  </span>
                </div>
              </div>
              {!selectedShipping && (
                <p className="text-[11px] text-[#7A8B99] px-1">
                  * Masukkan 5 digit kode pos di atas untuk cek &amp; tambahkan ongkir otomatis, atau lanjut checkout dan ongkir dikonfirmasi via WhatsApp.
                </p>
              )}
            </div>

            {/* Submit */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <span>Menghubungkan ke {gatewayLabel}...</span>
                ) : (
                  <>
                    <span>Lanjut Pembayaran ({formatRupiah(currentTotal)})</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              <div className="flex items-center justify-center gap-2 mt-2.5 text-xs text-[#556473]">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>QRIS, Virtual Account, E-Wallet &amp; Kartu via {gatewayLabel}</span>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
