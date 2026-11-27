'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { StoreSettings } from '@/types';
import { STRAVA_PRODUCT_CONFIG } from '@/data/stravaKeychainConfig';
import { BlurText, MagneticCta } from '@/components/motion/MotionPrimitives';

interface HeroProps {
  onGoToLineup: () => void;
  storeSettings?: StoreSettings;
}

export default function Hero({ onGoToLineup, storeSettings }: HeroProps) {
  const content = storeSettings?.homepageContent;
  const rawStatement = content?.heroStatement || '';
  const brandTagline =
    rawStatement && rawStatement.length <= 120
      ? rawStatement
      : 'Mengubah data lari dan pencapaian personal menjadi objek fisik 3D presisi untuk keseharianmu.';
  const headlineTag = content?.heroHeadlineTag || '3D Objects Studio';
  const headlineTitle = content?.heroHeadlineTitle || 'whereisit';
  const heroMainImage = content?.heroMainImage || '/images/strava-keychain/keychain-04.jpg';
  const heroMainLabel = STRAVA_PRODUCT_CONFIG.shortName;
  const heroMainPrice = 'Mulai Rp119.000';
  const heroMainLink = content?.heroMainLink || '/preorder/keychain-strava';
  const shortcut1Image = content?.heroShortcut1Image || '/images/strava-keychain/keychain-05.jpg';
  const shortcut2Image = content?.heroShortcut2Image || '/images/strava-keychain/keychain-06.jpg';

  return (
    <section className="relative pt-10 pb-20 md:pt-14 md:pb-28 overflow-hidden">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-6 border-b border-[#ECE6DC]">
          <h1 className="text-[14vw] sm:text-[11vw] md:text-[9.5vw] font-black tracking-[-0.05em] leading-[0.9] text-[#14191F] select-none lowercase">
            {headlineTitle.includes('is') ? (
              <>
                {headlineTitle.split('is')[0]}
                <span className="text-[#5C7489]">is</span>
                {headlineTitle.split('is')[1]}
              </>
            ) : (
              <BlurText text={headlineTitle} />
            )}
          </h1>
          <span className="text-xs sm:text-sm font-semibold text-[#5C7489] tracking-widest uppercase">
            {headlineTag}
          </span>
        </div>

        <div className="mt-10 md:mt-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-4 flex flex-col justify-center space-y-7">
            <div className="space-y-3">
              <span className="inline-flex items-center px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#EDF3F7] text-[#3E5161]">
                Batch 2 • Pre-Order Dibuka
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight leading-snug">
                {STRAVA_PRODUCT_CONFIG.hook}
              </h2>
              <p className="text-sm sm:text-base text-[#556473] leading-relaxed">
                {brandTagline}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <MagneticCta>
                <Link
                  href="/preorder/keychain-strava"
                  className="h-12 inline-flex items-center justify-center gap-2 px-7 rounded-full bg-[#14191F] text-white font-semibold text-sm hover:bg-[#5C7489] transition-all whitespace-nowrap shadow-sm"
                >
                  <span>Pre-Order Keychain</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </MagneticCta>

              <Link
                href="/track"
                className="h-12 inline-flex items-center justify-center gap-2 px-6 rounded-full bg-white border border-[#DDD5C7] text-[#14191F] font-semibold text-sm hover:bg-[#ECE6DC]/60 transition-colors whitespace-nowrap"
              >
                <Search className="w-4 h-4 text-[#5C7489]" />
                <span>Lacak Pesanan</span>
              </Link>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3 text-xs font-medium text-[#556473]">
              <span className="px-3 py-1.5 rounded-xl bg-white border border-[#ECE6DC]">
                0.12mm Relief 3D
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-white border border-[#ECE6DC]">
                Opsi E-Money &amp; Flazz
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 relative flex items-center justify-center">
            <Link
              href={heroMainLink}
              className="relative w-full max-w-md aspect-square group block"
              aria-label={`Lihat ${heroMainLabel}`}
            >
              <div className="relative w-full h-full rounded-3xl overflow-hidden shadow-xl transition-transform duration-500 group-hover:scale-[1.01] bg-[#14191F]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroMainImage}
                  alt={heroMainLabel}
                  width={1024}
                  height={1024}
                  fetchPriority="high"
                  className="w-full h-full object-cover object-center"
                />

                <div className="absolute bottom-5 left-5 right-5 bg-[#14191F]/90 backdrop-blur-md text-white px-5 py-3.5 rounded-2xl flex items-center justify-between gap-4 border border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                    <span className="text-sm font-semibold truncate">{heroMainLabel}</span>
                  </div>
                  <span className="text-sm text-[#8BA1B4] font-mono font-semibold shrink-0">
                    {heroMainPrice}
                  </span>
                </div>
              </div>
            </Link>
          </div>

          <div className="lg:col-span-3 flex flex-row lg:flex-col gap-4 justify-center">
            <Link
              href="/preorder/keychain-strava#variations"
              className="flex-1 group block bg-white rounded-3xl overflow-hidden p-3.5 transition-all hover:-translate-y-0.5 shadow-xs border border-[#E8E2D7]"
            >
              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden mb-3 bg-[#14191F]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shortcut1Image}
                  alt="Pilih Varian Keychain"
                  width={1024}
                  height={1024}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="flex items-center justify-between px-1">
                <span className="text-sm font-semibold text-[#14191F]">3 Varian Keychain</span>
                <span className="text-sm text-[#5C7489] group-hover:translate-x-0.5 transition-transform">
                  →
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={onGoToLineup}
              className="flex-1 group block text-left bg-white rounded-3xl overflow-hidden p-3.5 transition-all hover:-translate-y-0.5 shadow-xs border border-[#E8E2D7]"
            >
              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden mb-3 bg-[#14191F]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shortcut2Image}
                  alt="Eksplorasi Produk Baru"
                  width={1023}
                  height={1023}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="flex items-center justify-between px-1">
                <span className="text-sm font-semibold text-[#14191F]">Segera Hadir</span>
                <span className="text-sm text-[#5C7489] group-hover:translate-x-0.5 transition-transform">
                  →
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
