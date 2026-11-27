'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, Star } from 'lucide-react';
import { STRAVA_PRODUCT_CONFIG } from '@/data/stravaKeychainConfig';
import { BlurFade } from '@/components/motion/MotionPrimitives';
import { formatRupiah } from '@/lib/utils';
import { StravaMediaConfig } from '@/types';

export default function StravaFeaturedBanner() {
  const [mediaConfig, setMediaConfig] = useState<StravaMediaConfig | null>(null);

  useEffect(() => {
    fetch(`/api/strava-media?_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          setMediaConfig(d.data);
        }
      })
      .catch(() => {});
  }, []);

  const dynamicVariations = (
    mediaConfig?.customVariations && mediaConfig.customVariations.length > 0
      ? mediaConfig.customVariations
      : STRAVA_PRODUCT_CONFIG.variations
  ).map((v) => ({
    ...v,
    price: mediaConfig?.variationPrices?.[v.id] ?? v.price,
  }));

  return (
    <section className="py-8 bg-[#F8F6F1]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <BlurFade>
          <div className="rounded-3xl bg-[#14191F] text-white p-8 sm:p-12 border border-[#26333E] shadow-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="space-y-5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#5C7489] text-white">
                    Pre-Order Batch 2
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/10 text-[#D5E1E9]">
                    88.2K Views di Threads
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/10 text-amber-300 inline-flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>5.0 Studio Rating</span>
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight">
                    Keychain Custom Strava 3D
                  </h2>
                  <p className="text-sm sm:text-base text-[#B8C8D4] leading-relaxed">
                    {STRAVA_PRODUCT_CONFIG.descriptionId}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {dynamicVariations.map((v) => (
                    <span
                      key={v.id}
                      className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs sm:text-sm font-medium text-white"
                    >
                      {v.name} ·{' '}
                      <strong className="text-[#8BA1B4]">{formatRupiah(v.price)}</strong>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                <Link
                  href="/preorder/keychain-strava"
                  className="h-12 px-8 rounded-full bg-white text-[#14191F] hover:bg-[#EDF3F7] text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span>Detail &amp; Pre-Order</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/track"
                  className="h-12 px-7 rounded-full bg-white/10 hover:bg-white/15 text-white text-sm font-medium border border-white/15 transition-colors flex items-center justify-center whitespace-nowrap"
                >
                  <span>Lacak Pesanan</span>
                </Link>
              </div>
            </div>
          </div>
        </BlurFade>
      </div>
    </section>
  );
}
