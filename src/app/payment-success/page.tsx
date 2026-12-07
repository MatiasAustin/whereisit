'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import { getWhatsAppAdminLink } from '@/data/stravaKeychainConfig';
import { formatRupiah } from '@/lib/utils';
import {
  CheckCircle2,
  MessageCircle,
  Copy,
  Check,
  ArrowLeft,
  RefreshCw,
  Clock,
} from 'lucide-react';

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId') || '';

  const [verifying, setVerifying] = useState(Boolean(orderId));
  const [orderInfo, setOrderInfo] = useState<{
    orderId: string;
    customerName?: string;
    total?: number;
    verified?: boolean;
    paymentMethod?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    setVerifying(true);
    fetch('/api/payments/verify-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setOrderInfo({
            orderId: d.orderId || orderId,
            customerName: d.customerName,
            total: d.total,
            verified: Boolean(d.verified),
            paymentMethod: d.paymentMethod,
          });
        }
      })
      .catch(() => {})
      .finally(() => setVerifying(false));
  }, [orderId]);

  const handleCopy = () => {
    if (!orderId) return;
    try {
      navigator.clipboard.writeText(orderId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const waMessage = orderId
    ? `Halo Admin WhereIsIt, saya sudah melakukan pembayaran untuk pesanan #${orderId}. Mohon info kelanjutan proses pesanannya ya. Terima kasih!`
    : 'Halo Admin WhereIsIt, saya sudah melakukan pembayaran pesanan di website. Mohon info kelanjutannya ya. Terima kasih!';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1]">
      <Navbar />

      <main className="flex-grow flex items-center justify-center px-4 py-14 sm:py-20">
        <div className="w-full max-w-lg bg-white rounded-3xl border border-[#ECE6DC] shadow-sm p-7 sm:p-10 text-center space-y-6">
          {/* Status Icon */}
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            {verifying ? (
              <RefreshCw className="w-7 h-7 animate-spin text-[#5C7489]" />
            ) : (
              <CheckCircle2 className="w-9 h-9" />
            )}
          </div>

          {/* Headline */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {verifying ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>Memverifikasi Pembayaran...</span>
                </>
              ) : (
                <span>Pembayaran Berhasil • Pesanan Diproses</span>
              )}
            </span>

            <h1 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight pt-1">
              Terima Kasih atas Pesananmu!
            </h1>

            <p className="text-sm text-[#556473] leading-relaxed">
              Pembayaran kamu sudah kami terima dan pesananmu saat ini{' '}
              <strong className="text-[#14191F]">sedang dalam proses</strong> di studio WhereIsIt.
              Untuk info lebih lanjut, konfirmasi detail custom, atau update pengiriman, silakan
              hubungi WhatsApp Admin kami.
            </p>
          </div>

          {/* Order Summary Box */}
          {orderId && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D7] text-left space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#6C7E8E]">Nomor Pesanan</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-[#14191F]">#{orderId}</span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="p-1.5 rounded-lg bg-white border border-[#DDD5C7] text-[#5C7489] hover:text-[#14191F] transition-colors"
                    title="Salin Nomor Pesanan"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {orderInfo?.customerName && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#6C7E8E]">Atas Nama</span>
                  <span className="font-semibold text-[#14191F]">{orderInfo.customerName}</span>
                </div>
              )}

              {orderInfo?.total ? (
                <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[#ECE6DC]">
                  <span className="text-[#6C7E8E]">Total Dibayar</span>
                  <span className="font-mono font-bold text-sm text-[#14191F]">
                    {formatRupiah(orderInfo.total)}
                  </span>
                </div>
              ) : null}
            </div>
          )}

          {/* Actions */}
          <div className="space-y-3 pt-2">
            <Link
              href="/login"
              className="w-full h-12 px-6 rounded-full bg-[#5C7489] hover:bg-[#14191F] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <span>Cek Pesanan di Dashboard Saya</span>
            </Link>

            <p className="text-[11px] text-[#6C7E8E] leading-relaxed px-2">
              Email yang kamu isi saat checkout sudah <strong>otomatis terdaftar</strong>. Cukup klik <strong>Masuk dengan Google</strong> di halaman Login pakai email tersebut untuk pantau status cetak &amp; nomor resi kapan saja.
            </p>

            <a
              href={getWhatsAppAdminLink(undefined, waMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-12 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Hubungi WhatsApp Admin</span>
            </a>

            <Link
              href="/"
              className="w-full h-11 px-6 rounded-full bg-white hover:bg-[#FAF8F5] border border-[#DDD5C7] text-[#14191F] text-xs font-semibold transition-colors flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Beranda</span>
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center text-sm text-[#7A8B99]">
          Memuat konfirmasi pembayaran...
        </div>
      }
    >
      <PaymentSuccessContent />
    </Suspense>
  );
}
