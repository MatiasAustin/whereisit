'use client';

import React, { useState, useEffect } from 'react';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import StravaGallery from '@/components/strava/StravaGallery';
import ProductionQueueWidget from '@/components/strava/ProductionQueueWidget';
import MayarCheckoutModal from '@/components/strava/MayarCheckoutModal';
import { STRAVA_PRODUCT_CONFIG, getWhatsAppAdminLink } from '@/data/stravaKeychainConfig';
import { StravaMediaConfig } from '@/types';
import { formatRupiah } from '@/lib/utils';
import { BlurFade } from '@/components/motion/MotionPrimitives';
import {
  ArrowRight,
  MessageCircle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  ShieldCheck,
  Star,
} from 'lucide-react';

export default function StravaKeychainLandingPage() {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedVariationId, setSelectedVariationId] = useState<string | undefined>(undefined);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [mediaConfig, setMediaConfig] = useState<StravaMediaConfig | null>(null);
  const [queueLeadDays, setQueueLeadDays] = useState<number | null>(null);
  const [queueEnabled, setQueueEnabled] = useState<boolean>(true);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem('whereisit_strava_media_override');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === 'object') {
            setMediaConfig(parsed);
          }
        }
      }
    } catch {}

    fetch(`/api/strava-media?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.data) {
          setMediaConfig(data.data);
          try {
            if (typeof window !== 'undefined') {
              localStorage.setItem('whereisit_strava_media_override', JSON.stringify(data.data));
            }
          } catch {}
        }
      })
      .catch(() => {});

    fetch(`/api/strava-orders/queue?_t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        const s = data?.data?.stats?.settings;
        if (s) {
          if (typeof s.defaultLeadDays === 'number') setQueueLeadDays(s.defaultLeadDays);
          if (s.enabled === false) setQueueEnabled(false);
        }
      })
      .catch(() => {});
  }, []);

  const handleOpenCheckout = (varId?: string) => {
    setSelectedVariationId(varId);
    setCheckoutOpen(true);
  };

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  const dynamicVariations = (
    mediaConfig?.customVariations && mediaConfig.customVariations.length > 0
      ? mediaConfig.customVariations
      : STRAVA_PRODUCT_CONFIG.variations
  ).map((v) => ({
    ...v,
    price: mediaConfig?.variationPrices?.[v.id] ?? v.price,
    image: mediaConfig?.variationImages?.[v.id] ?? v.image,
  }));

  const minDynamicPrice =
    dynamicVariations.length > 0 ? Math.min(...dynamicVariations.map((v) => v.price)) : 119000;
  const maxDynamicPrice =
    dynamicVariations.length > 0 ? Math.max(...dynamicVariations.map((v) => v.price)) : 220000;
  const dynamicPriceRange = `${formatRupiah(minDynamicPrice)} – ${formatRupiah(maxDynamicPrice)}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#14191F] pb-20 sm:pb-0">
      <Navbar />

      <main className="flex-grow">
        {/* SECTION A: MINIMALIST HERO */}
        <section className="py-12 sm:py-20 border-b border-[#ECE6DC]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#5C7489] text-white">
                    Pre-Order Batch 2
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#EDF3F7] text-[#3E5161]">
                    88.2K Views di Threads
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white text-[#14191F] border border-[#DDD5C7] inline-flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>5.0 Rating</span>
                  </span>
                </div>

                <div className="space-y-3">
                  <h1 className="text-3xl sm:text-5xl font-black text-[#14191F] tracking-tight leading-[1.1]">
                    {STRAVA_PRODUCT_CONFIG.hook}
                  </h1>
                  <p className="text-base text-[#556473] leading-relaxed max-w-xl">
                    {STRAVA_PRODUCT_CONFIG.descriptionId}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white border border-[#E8E2D7] inline-flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
                  <div>
                    <span className="text-xs font-medium text-[#556473] block">
                      Harga Pre-Order
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-[#14191F] mt-0.5">
                      {dynamicPriceRange}
                    </div>
                  </div>
                  <div className="sm:border-l sm:border-[#ECE6DC] sm:pl-6 text-xs text-[#556473] space-y-1">
                    <div className="font-semibold text-[#14191F]">
                      {dynamicVariations.length} Pilihan Varian Resmi
                    </div>
                    <div>
                      Estimasi produksi {queueLeadDays ? `${queueLeadDays} hari kerja` : '5–7 hari kerja'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenCheckout()}
                    className="h-12 px-8 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white font-semibold text-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap shadow-sm"
                  >
                    <span>Pesan Sekarang</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <a
                    href={getWhatsAppAdminLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 px-6 rounded-full bg-white hover:bg-[#FAF8F5] text-[#14191F] font-semibold text-sm border border-[#DDD5C7] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>Tanya via WhatsApp</span>
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#556473]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#5C7489]" />
                    <span>Pembayaran Otomatis via Mayar</span>
                  </span>
                  <span>•</span>
                  <span>Preview 3D Sebelum Cetak</span>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="p-5 rounded-3xl bg-[#14191F] text-white border border-[#26333E] shadow-xl space-y-4">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#8BA1B4]">
                      WhereIsIt Custom 3D
                    </span>
                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#5C7489] text-white">
                      60mm x 110mm
                    </span>
                  </div>

                  <div className="aspect-square rounded-2xl overflow-hidden bg-[#182027]">
                    {mediaConfig?.heroImage ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={mediaConfig.heroImage}
                        alt={STRAVA_PRODUCT_CONFIG.name}
                        width={1024}
                        height={1024}
                        fetchPriority="high"
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#1C242C] animate-pulse" />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION B: VARIATIONS */}
        <section id="variations" className="py-16 sm:py-24 border-b border-[#ECE6DC]">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
            <BlurFade>
              <div className="text-center space-y-2 max-w-xl mx-auto">
                <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
                  Pilih Varian
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight">
                  Pilihan Varian Keychain
                </h2>
                <p className="text-sm text-[#556473]">
                  Dicetak sesuai rute Strava pribadimu dengan pilihan tanpa kartu, E-Money, atau BCA Flazz.
                </p>
              </div>

              <div className="max-w-3xl mx-auto space-y-4 mt-8">
                {dynamicVariations.map((v) => (
                  <div
                    key={v.id}
                    className={`p-5 sm:p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-5 transition-all hover:border-[#8BA1B4] ${
                      v.isPopular
                        ? 'bg-white border-[#5C7489] shadow-sm'
                        : 'bg-white border-[#E8E2D7] shadow-2xs'
                    }`}
                  >
                    <div className="space-y-2.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-[#14191F]">{v.name}</h3>
                        {v.badge && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                              v.isPopular
                                ? 'bg-[#5C7489] text-white'
                                : 'bg-[#EDF3F7] text-[#3E5161]'
                            }`}
                          >
                            {v.badge}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#556473] leading-relaxed">{v.shortDesc}</p>

                      {v.features && v.features.length > 0 && (
                        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#556473] pt-1">
                          {v.features.slice(0, 3).map((f, i) => (
                            <li key={i} className="inline-flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>{f}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 pt-4 sm:pt-0 border-t sm:border-t-0 border-[#F0EBE3] shrink-0">
                      <div className="text-xl sm:text-2xl font-black text-[#14191F] font-mono">
                        {formatRupiah(v.price)}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenCheckout(v.id)}
                        className={`h-10 px-5 rounded-full font-semibold text-xs transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                          v.isPopular
                            ? 'bg-[#14191F] hover:bg-[#5C7489] text-white'
                            : 'bg-[#FAF8F5] hover:bg-[#14191F] text-[#14191F] hover:text-white border border-[#DDD5C7]'
                        }`}
                      >
                        <span>Pilih Varian</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </BlurFade>
          </div>
        </section>

        {/* SECTION C: 4 SIMPLE STEPS */}
        <section className="py-16 sm:py-24 bg-white border-b border-[#ECE6DC]">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
            <BlurFade>
              <div className="text-center space-y-2 max-w-xl mx-auto">
                <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
                  Alur Pre-Order
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight">
                  4 Langkah Mudah
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-8">
                {STRAVA_PRODUCT_CONFIG.howItWorks.map((step) => (
                  <div
                    key={step.step}
                    className="p-6 rounded-3xl bg-[#FAF8F5] border border-[#E8E2D7] space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <span className="w-10 h-10 rounded-2xl bg-[#14191F] text-white font-mono font-bold text-sm flex items-center justify-center">
                        {step.step}
                      </span>
                      <h3 className="text-base font-bold text-[#14191F]">{step.title}</h3>
                      <p className="text-sm text-[#556473] leading-relaxed">{step.desc}</p>
                    </div>

                    <div className="pt-3 border-t border-[#E8E2D7]">
                      <span className="text-xs font-semibold text-[#5C7489]">
                        {step.highlight}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </BlurFade>
          </div>
        </section>

        {/* SECTION D: PHOTO & VIDEO GALLERY */}
        <section className="py-16 sm:py-24 border-b border-[#ECE6DC]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-8">
            <BlurFade>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
                    Galeri Studio
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight">
                    Detail Cetak &amp; Uji Tap MRT
                  </h2>
                </div>
                <a
                  href={STRAVA_PRODUCT_CONFIG.sourceOfTruth.threadsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5C7489] hover:text-[#14191F]"
                >
                  <span>Lihat Postingan Threads (88.2K Views)</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              <div className="mt-6">
                <StravaGallery items={mediaConfig?.gallery} />
              </div>
            </BlurFade>
          </div>
        </section>

        {/* SECTION E: LIVE PRODUCTION QUEUE */}
        {queueEnabled && (
          <section id="queue" className="py-16 sm:py-24 bg-white border-b border-[#ECE6DC]">
            <div className="max-w-5xl mx-auto px-5 sm:px-8">
              <BlurFade>
                <ProductionQueueWidget />
              </BlurFade>
            </div>
          </section>
        )}

        {/* SECTION F: MINIMALIST FAQ */}
        <section id="faq" className="py-16 sm:py-24">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 space-y-8">
            <BlurFade>
              <div className="text-center space-y-2 mb-8">
                <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
                  Tanya Jawab
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight">
                  Pertanyaan Umum
                </h2>
              </div>

              <div className="space-y-3">
                {STRAVA_PRODUCT_CONFIG.faqs.map((faq, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[#ECE6DC] bg-white overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleFaq(idx)}
                        aria-expanded={isOpen}
                        className="w-full p-5 text-left text-sm sm:text-base font-semibold text-[#14191F] flex items-center justify-between gap-4"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#556473] shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="px-5 pb-5 text-sm text-[#556473] leading-relaxed border-t border-[#F0EBE3] pt-3">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </BlurFade>
          </div>
        </section>
      </main>

      {/* Mobile Sticky CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-40 sm:hidden bg-white/95 backdrop-blur-md border-t border-[#ECE6DC] p-3 flex items-center gap-2.5">
        <a
          href={getWhatsAppAdminLink()}
          target="_blank"
          rel="noopener noreferrer"
          className="w-11 h-11 rounded-2xl bg-[#FAF8F5] text-[#14191F] border border-[#DDD5C7] flex items-center justify-center shrink-0"
          aria-label="WhatsApp Admin"
        >
          <MessageCircle className="w-5 h-5 text-emerald-600" />
        </a>

        <button
          type="button"
          onClick={() => handleOpenCheckout()}
          className="flex-1 h-11 px-5 rounded-2xl bg-[#14191F] text-white text-sm font-semibold flex items-center justify-center gap-2"
        >
          <span>Pre-Order ({formatRupiah(minDynamicPrice)})</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <MayarCheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        initialVariationId={selectedVariationId}
        variationPrices={mediaConfig?.variationPrices}
        variations={dynamicVariations}
      />

      <Footer />
    </div>
  );
}
