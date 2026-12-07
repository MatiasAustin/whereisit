'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Logo from '@/components/brand/Logo';
import { Menu, X, ArrowUpRight, User } from 'lucide-react';
import { Product, StoreSettings } from '@/types';
import { getProductPreorderUrl } from '@/lib/preorderHelper';

interface NavbarProps {
  storeSettings?: StoreSettings;
  featuredPreorder?: Product | null;
}

export default function Navbar({ storeSettings, featuredPreorder }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadedSettings, setLoadedSettings] = useState<StoreSettings | undefined>(storeSettings);
  const [accountUser, setAccountUser] = useState<{ name: string; isAdmin?: boolean } | null>(null);

  useEffect(() => {
    fetch('/api/account/session', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.authenticated && data?.user) {
          setAccountUser(data.user);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (storeSettings) {
      setLoadedSettings(storeSettings);
      return;
    }
    try {
      const cached = localStorage.getItem('whereisit_store_settings_override');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') setLoadedSettings(parsed);
      }
    } catch {}

    fetch(`/api/settings?_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          setLoadedSettings(d.data);
          try {
            localStorage.setItem('whereisit_store_settings_override', JSON.stringify(d.data));
          } catch {}
        }
      })
      .catch(() => {});
  }, [storeSettings]);

  const activeSettings = storeSettings || loadedSettings;
  const poHref = featuredPreorder ? getProductPreorderUrl(featuredPreorder) : '/#katalog';
  const poLabel = featuredPreorder ? 'Pre-Order' : 'Katalog';

  return (
    <header className="sticky top-0 z-40 bg-[#F8F6F1]/95 backdrop-blur-md border-b border-[#ECE6DC]">
      {activeSettings?.announcementActive && activeSettings?.announcementText && (
        <div className="bg-[#14191F] text-[#D5E1E9] text-xs py-2 px-4 text-center font-medium tracking-wide border-b border-[#24303C]">
          <span className="line-clamp-1">{activeSettings.announcementText}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-6">
        <div className="shrink-0">
          <Logo customLogoUrl={activeSettings?.logoUrl} variant="full" size="sm" />
        </div>

        <nav
          aria-label="Navigasi Utama"
          className="hidden lg:flex items-center gap-8 text-sm font-medium text-[#556473]"
        >
          <Link
            href="/#katalog"
            className="inline-flex items-center gap-2 font-semibold text-[#14191F] hover:text-[#5C7489] transition-colors whitespace-nowrap"
          >
            <span>Katalog</span>
          </Link>

          <Link
            href="/#lineup"
            className="hover:text-[#14191F] transition-colors whitespace-nowrap"
          >
            Segera Hadir
          </Link>

          <Link
            href="/track"
            className="hover:text-[#14191F] transition-colors whitespace-nowrap"
          >
            Lacak Pesanan
          </Link>

          <Link
            href="/faq"
            className="hover:text-[#14191F] transition-colors whitespace-nowrap"
          >
            FAQ
          </Link>

          <Link
            href="/kontak"
            className="hover:text-[#14191F] transition-colors whitespace-nowrap"
          >
            Kontak
          </Link>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href={accountUser ? '/account' : '/login'}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-full bg-white hover:bg-[#FAF8F5] text-[#14191F] text-sm font-semibold border border-[#DDD5C7] transition-all whitespace-nowrap"
          >
            <User className="w-4 h-4 text-[#5C7489]" />
            <span>{accountUser ? 'Akun Saya' : 'Masuk'}</span>
          </Link>

          <Link
            href={poHref}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 h-11 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-all whitespace-nowrap shadow-xs"
          >
            <span>{poLabel}</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle Menu Navigasi"
            className="lg:hidden w-11 h-11 rounded-xl text-[#14191F] hover:bg-[#ECE6DC] transition-colors flex items-center justify-center"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Menu Mobile"
          className="lg:hidden bg-[#F8F6F1] border-b border-[#ECE6DC] px-6 py-6"
        >
          <div className="flex flex-col space-y-2 text-sm font-medium text-[#14191F]">
            <Link
              href={poHref}
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 px-3 rounded-xl bg-white border border-[#ECE6DC] font-semibold text-[#14191F] flex items-center justify-between"
            >
              <span>{featuredPreorder ? featuredPreorder.name : 'Katalog Produk'}</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-[#5C7489] text-white font-semibold">
                {poLabel}
              </span>
            </Link>
            <Link
              href="/#lineup"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 px-3 rounded-xl hover:bg-[#ECE6DC]/50 transition-colors"
            >
              Segera Hadir
            </Link>
            <Link
              href="/track"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 px-3 rounded-xl hover:bg-[#ECE6DC]/50 transition-colors"
            >
              Lacak Pesanan
            </Link>
            <Link
              href={accountUser ? '/account' : '/login'}
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 px-3 rounded-xl hover:bg-[#ECE6DC]/50 transition-colors font-semibold text-[#5C7489]"
            >
              {accountUser ? 'Dashboard Akun Saya' : 'Masuk / Daftar Akun'}
            </Link>
            <Link
              href="/faq"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 px-3 rounded-xl hover:bg-[#ECE6DC]/50 transition-colors"
            >
              FAQ
            </Link>
            <Link
              href="/kontak"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 px-3 rounded-xl hover:bg-[#ECE6DC]/50 transition-colors"
            >
              Kontak
            </Link>
            <div className="pt-2">
              <Link
                href="/preorder/keychain-strava"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full h-11 rounded-full bg-[#14191F] text-white text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <span>Pre-Order Sekarang</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
