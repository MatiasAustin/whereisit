'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import { Product } from '@/types';
import { formatRupiah } from '@/lib/utils';
import { getWhatsAppAdminLink } from '@/data/stravaKeychainConfig';
import {
  ArrowRight,
  ArrowLeft,
  MessageCircle,
  ShieldCheck,
  Clock,
  CheckCircle2,
  X,
  AlertCircle,
} from 'lucide-react';
import CheckoutPaymentNotice from '@/components/checkout/CheckoutPaymentNotice';
import ShippingRateSelector, {
  SelectedShippingRate,
  StructuredAddress,
} from '@/components/checkout/ShippingRateSelector';
import VoucherInput, { AppliedVoucher } from '@/components/checkout/VoucherInput';

export default function DynamicProductPreorderPage() {
  const params = useParams();
  const slug = String(params?.slug || '');

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [quantity, setQuantity] = useState(1);

  // Pre-Order Checkout Modal state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [selectedShipping, setSelectedShipping] = useState<SelectedShippingRate | null>(null);
  const [structuredAddress, setStructuredAddress] = useState<StructuredAddress | null>(null);
  const [appliedVoucher, setAppliedVoucher] = useState<AppliedVoucher | null>(null);
  const [customer, setCustomer] = useState({
    fullName: '',
    email: '',
    phone: '',
    city: 'Jakarta',
    address: '',
    notes: '',
  });

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/products/${encodeURIComponent(slug)}?_t=${Date.now()}`, {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          const loaded = d.data as Product;
          setProduct(loaded);
          if (loaded.colorOptions && loaded.colorOptions.length > 0) {
            setSelectedOption(loaded.colorOptions[0]);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [slug]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmitting(true);
    setCheckoutError('');

    try {
      const subtotal = product.price * quantity;
      const shippingFee = selectedShipping?.price || 0;
      const finalAddress = structuredAddress?.fullAddress || customer.address;
      const finalCity = structuredAddress?.regency || customer.city;
      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'store-order',
          customer: {
            ...customer,
            address: finalAddress,
            city: finalCity,
            postalCode: structuredAddress?.postalCode || selectedShipping?.postalCode || '',
          },
          items: [
            {
              productId: product.id,
              productName: `${product.name} (Pre-Order)`,
              price: product.price,
              quantity,
              selectedColor: selectedOption || 'Standard',
              image: product.images?.[0] || '',
            },
          ],
          subtotal,
          shippingFee,
          voucherCode: appliedVoucher?.code || undefined,
          shippingCarrier: selectedShipping
            ? `${selectedShipping.courierName} ${selectedShipping.serviceName}`
            : 'Ekspedisi Reguler (Pre-Order)',
          paymentMethod: 'Mayar Payment Gateway',
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal membuat link pembayaran.');
      }

      if (data.paymentUrl) {
        window.location.href = data.paymentUrl;
      } else {
        throw new Error('Link pembayaran tidak diterima dari gateway.');
      }
    } catch (err: any) {
      setCheckoutError(err.message || 'Terjadi kesalahan saat checkout.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8F6F1]">
        <Navbar />
        <main className="flex-grow flex items-center justify-center py-24">
          <div className="text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#5C7489] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-[#7A8B99]">Memuat halaman Pre-Order...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8F6F1]">
        <Navbar />
        <main className="flex-grow flex items-center justify-center py-24 px-5">
          <div className="max-w-md text-center space-y-4 bg-white p-8 rounded-3xl border border-[#ECE6DC]">
            <h1 className="text-xl font-bold text-[#14191F]">Produk Pre-Order Tidak Ditemukan</h1>
            <p className="text-sm text-[#556473]">
              Produk yang kamu cari belum tersedia atau sudah tidak aktif.
            </p>
            <Link
              href="/"
              className="h-11 px-6 rounded-full bg-[#14191F] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Beranda</span>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const images =
    product.images && product.images.length > 0
      ? product.images
      : ['/images/strava-keychain/keychain-04.jpg'];
  const total = product.price * quantity;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#14191F]">
      <Navbar />

      <main className="flex-grow py-12 sm:py-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="mb-8">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C7489] hover:text-[#14191F]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Beranda</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Left: Gallery */}
            <div className="lg:col-span-6 space-y-4">
              <div className="aspect-square rounded-3xl overflow-hidden bg-[#14191F] border border-[#E8E2D7] shadow-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={images[activeImgIdx] || images[0]}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {images.length > 1 && (
                <div className="grid grid-cols-4 gap-3">
                  {images.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveImgIdx(idx)}
                      className={`aspect-square rounded-2xl overflow-hidden border-2 transition-all ${
                        activeImgIdx === idx
                          ? 'border-[#5C7489] ring-1 ring-[#5C7489]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Product Info & Pre-Order Controls */}
            <div className="lg:col-span-6 space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#5C7489] text-white">
                  Pre-Order
                </span>
                <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-[#DDD5C7] text-[#556473]">
                  {product.category}
                </span>
              </div>

              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-black text-[#14191F] tracking-tight leading-tight">
                  {product.name}
                </h1>
                {product.shortDescription && (
                  <p className="text-base text-[#556473] leading-relaxed">
                    {product.shortDescription}
                  </p>
                )}
              </div>

              {/* Price */}
              <div className="p-5 rounded-2xl bg-white border border-[#E8E2D7] flex items-baseline gap-3">
                <span className="text-3xl font-black text-[#14191F]">
                  {formatRupiah(product.price)}
                </span>
                {product.compareAtPrice && product.compareAtPrice > product.price && (
                  <span className="text-sm text-[#8E9FAA] line-through">
                    {formatRupiah(product.compareAtPrice)}
                  </span>
                )}
              </div>

              {/* Variant / Finish Selector */}
              {product.colorOptions && product.colorOptions.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#556473] block">
                    Pilih Varian / Finishing
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {product.colorOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSelectedOption(opt)}
                        className={`px-4 py-2.5 rounded-2xl text-xs font-semibold border transition-all ${
                          selectedOption === opt
                            ? 'bg-[#14191F] text-white border-[#14191F]'
                            : 'bg-white text-[#14191F] border-[#DDD5C7] hover:border-[#5C7489]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity */}
              <div className="flex items-center gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#556473]">
                  Jumlah
                </span>
                <div className="inline-flex items-center rounded-full bg-white border border-[#DDD5C7] p-1">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="w-8 h-8 rounded-full hover:bg-[#FAF8F5] font-bold text-sm"
                  >
                    −
                  </button>
                  <span className="w-10 text-center text-sm font-bold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity(quantity + 1)}
                    className="w-8 h-8 rounded-full hover:bg-[#FAF8F5] font-bold text-sm"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(true)}
                  className="w-full sm:w-auto sm:flex-1 min-h-12 h-12 shrink-0 px-8 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-sm"
                >
                  <span>Pre-Order ({formatRupiah(total)})</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <a
                  href={getWhatsAppAdminLink(
                    undefined,
                    `Halo WhereIsIt, saya ingin bertanya tentang Pre-Order ${product.name}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-12 h-12 shrink-0 px-6 rounded-full bg-white hover:bg-[#FAF8F5] border border-[#DDD5C7] text-[#14191F] text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Tanya Admin</span>
                </a>
              </div>

              {/* Specs */}
              <div className="p-5 rounded-2xl bg-white border border-[#ECE6DC] space-y-3 text-sm">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#5C7489]">
                  <Clock className="w-4 h-4" />
                  <span>Sistem Pre-Order WhereIsIt Studio</span>
                </div>
                {product.description && (
                  <p className="text-sm text-[#556473] leading-relaxed">{product.description}</p>
                )}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F0EBE3] text-xs">
                  {product.materials && (
                    <div>
                      <span className="text-[#7A8B99] block">Material</span>
                      <span className="font-semibold text-[#14191F]">{product.materials}</span>
                    </div>
                  )}
                  {product.dimensions && (
                    <div>
                      <span className="text-[#7A8B99] block">Dimensi</span>
                      <span className="font-semibold text-[#14191F]">{product.dimensions}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            data-lenis-prevent
            className="relative w-full max-w-lg bg-[#FAF8F5] rounded-3xl border border-[#E8E2D7] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 bg-white border-b border-[#ECE6DC] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[#5C7489] uppercase tracking-wider">
                  Checkout Pre-Order
                </span>
                <h2 className="text-base sm:text-lg font-bold text-[#14191F] truncate">{product.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-[#FAF8F5] flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCheckout}
              data-lenis-prevent
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4 text-sm"
            >
              <CheckoutPaymentNotice />

              {checkoutError && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{checkoutError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#44505C] mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={customer.fullName}
                    onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44505C] mb-1">
                    No. WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customer.phone}
                    onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44505C] mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={customer.email}
                  onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-sm"
                />
              </div>

              <ShippingRateSelector
                itemName={product.name}
                itemValue={total}
                weightGrams={Math.max(100, quantity * 100)}
                required={true}
                selectedRate={selectedShipping}
                onSelectRate={setSelectedShipping}
                onAddressChange={setStructuredAddress}
              />

              <VoucherInput
                subtotal={total}
                shippingFee={selectedShipping?.price || 0}
                appliedVoucher={appliedVoucher}
                onApplyVoucher={setAppliedVoucher}
              />

              <div className="p-4 rounded-2xl bg-white border border-[#E8E2D7] space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#556473]">
                  <span>
                    {quantity}x {selectedOption || 'Standard'}
                  </span>
                  <span className="font-mono font-semibold">{formatRupiah(total)}</span>
                </div>
                {selectedShipping && (
                  <div className="flex items-center justify-between text-xs text-[#556473]">
                    <span>
                      Ongkir ({selectedShipping.courierName} {selectedShipping.serviceName})
                    </span>
                    <span className="font-mono font-semibold">
                      {formatRupiah(selectedShipping.price)}
                    </span>
                  </div>
                )}
                {appliedVoucher && appliedVoucher.discountAmount > 0 && (
                  <div className="flex items-center justify-between text-xs text-emerald-700 font-semibold">
                    <span>Voucher ({appliedVoucher.code})</span>
                    <span className="font-mono">
                      -{formatRupiah(appliedVoucher.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1.5 border-t border-[#F0EBE3]">
                  <span className="text-xs font-semibold text-[#14191F]">Total</span>
                  <span className="text-base font-black text-[#14191F] font-mono">
                    {formatRupiah(
                      Math.max(
                        1000,
                        total + (selectedShipping?.price || 0) - (appliedVoucher?.discountAmount || 0)
                      )
                    )}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Memproses...'
                    : `Bayar Sekarang (${formatRupiah(
                        Math.max(
                          1000,
                          total +
                            (selectedShipping?.price || 0) -
                            (appliedVoucher?.discountAmount || 0)
                        )
                      )})`}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
