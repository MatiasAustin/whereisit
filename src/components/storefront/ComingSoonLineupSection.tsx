'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { COMING_SOON_HIGHLIGHTS, COMING_SOON_LINEUP } from '@/data/stravaKeychainConfig';
import ComingSoonNotifyForm from '@/components/strava/ComingSoonNotifyForm';
import { BlurFade } from '@/components/motion/MotionPrimitives';
import { ArrowRight, Bell, X } from 'lucide-react';

export default function ComingSoonLineupSection() {
  const [notifyTargetProduct, setNotifyTargetProduct] = useState<string | null>(null);

  return (
    <section id="lineup" className="py-20 md:py-28 bg-[#FAF8F5] border-t border-[#ECE6DC]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-16">
        <BlurFade>
          <div className="space-y-8">
            <div className="space-y-2 max-w-xl">
              <span className="text-xs uppercase tracking-widest font-semibold text-[#5C7489]">
                Segera Hadir
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight">
                Rilis Berikutnya dalam Pengembangan
              </h2>
              <p className="text-sm text-[#556473] leading-relaxed">
                Daftarkan kontakmu untuk mendapatkan notifikasi saat batch pertama dibuka.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {COMING_SOON_HIGHLIGHTS.map((item) => (
                <div
                  key={item.id}
                  className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8E2D7] shadow-xs flex flex-col justify-between space-y-6"
                >
                  <div className="space-y-5">
                    {item.image && (
                      <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-[#14191F] group">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                        <div className="absolute top-3.5 left-3.5">
                          <span className="px-3.5 py-1 rounded-full text-xs font-semibold bg-[#14191F]/85 backdrop-blur-md text-white">
                            {item.badge}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <h3 className="text-xl sm:text-2xl font-bold text-[#14191F] tracking-tight">
                        {item.name}
                      </h3>
                      <p className="text-sm text-[#556473] leading-relaxed">{item.hook}</p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setNotifyTargetProduct(item.notifyProductKey)}
                      className="w-full sm:w-auto sm:flex-1 min-h-11 h-11 shrink-0 px-5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <Bell className="w-4 h-4 shrink-0" />
                      <span>Kabari Saat Rilis</span>
                    </button>

                    <Link
                      href={item.slug}
                      className="w-full sm:w-auto min-h-11 h-11 shrink-0 px-6 rounded-full bg-[#FAF8F5] hover:bg-[#ECE6DC] text-[#14191F] border border-[#DDD5C7] text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Lihat Konsep</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </BlurFade>

        <BlurFade delay={0.08}>
          <div className="space-y-6 pt-10 border-t border-[#ECE6DC]">
            <div>
              <span className="text-xs uppercase tracking-widest font-semibold text-[#5C7489]">
                Eksplorasi Konsep
              </span>
              <h3 className="text-xl font-bold text-[#14191F] tracking-tight mt-0.5">
                Lini Produk Mendatang
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {COMING_SOON_LINEUP.map((prod) => (
                <div
                  key={prod.id}
                  className="p-6 rounded-2xl bg-white border border-[#E8E2D7] flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <h4 className="text-base font-bold text-[#14191F]">{prod.name}</h4>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
                          prod.isExperimental
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-[#EDF3F7] text-[#3E5161]'
                        }`}
                      >
                        {prod.badge}
                      </span>
                    </div>

                    <p className="text-sm text-[#556473] leading-relaxed">{prod.concept}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setNotifyTargetProduct(prod.notifyProductKey)}
                    className="h-10 w-full px-4 rounded-xl bg-[#FAF8F5] hover:bg-[#14191F] text-[#14191F] hover:text-white border border-[#DDD5C7] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Ikuti Update</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </BlurFade>
      </div>

      {notifyTargetProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setNotifyTargetProduct(null)}
        >
          <div className="relative w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setNotifyTargetProduct(null)}
              aria-label="Tutup Form Notifikasi"
              className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-[#FAF8F5] hover:bg-[#ECE6DC] text-[#14191F] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            <ComingSoonNotifyForm
              defaultProduct={notifyTargetProduct}
              showSecondaryKeychainCta
            />
          </div>
        </div>
      )}
    </section>
  );
}
