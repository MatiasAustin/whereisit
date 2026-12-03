'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Logo from '@/components/brand/Logo';
import { CheckCircle } from 'lucide-react';
import { StoreSettings } from '@/types';
import { getWhatsAppAdminLink } from '@/data/stravaKeychainConfig';

interface FooterProps {
  storeSettings?: StoreSettings;
}

export default function Footer({ storeSettings }: FooterProps) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [loadedSettings, setLoadedSettings] = useState<StoreSettings | undefined>(storeSettings);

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
        }
      })
      .catch(() => {});
  }, [storeSettings]);

  const activeSettings = storeSettings || loadedSettings;

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setStatus('loading');
    try {
      const res = await fetch('/api/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'Storefront Footer' }),
      });
      if (res.ok) {
        setStatus('success');
        setEmail('');
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    }
  };

  const contactEmail = activeSettings?.contactEmail || 'whereisit26@gmail.com';
  const studioAddress = activeSettings?.studioAddress || 'Kab. Karawang & Jakarta';

  return (
    <footer className="bg-[#14191F] text-white pt-16 pb-12 border-t border-[#232D37]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-12 border-b border-[#24303C]">
          <div className="lg:col-span-6 space-y-4">
            <Logo customLogoUrl={activeSettings?.footerLogoUrl || activeSettings?.logoUrl} variant="full" theme="dark" size="md" />
            <p className="text-sm text-[#8E9FAA] max-w-sm leading-relaxed">
              Studio objek 3D yang mengubah data lari dan pencapaian personal menjadi produk fisik fungsional.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#8E9FAA]">
              <span>{studioAddress}</span>
              <span>•</span>
              <span>Rating 5.0 ★</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between">
            <div>
              <span className="text-xs uppercase tracking-widest text-[#8BA1B4] font-semibold">
                Update Rilis
              </span>
              <h4 className="text-base font-bold text-white mt-1">
                Info Batch &amp; Produk Baru
              </h4>
            </div>

            <form onSubmit={handleSubscribe} className="mt-4 flex max-w-md gap-2">
              <label htmlFor="footer-email" className="sr-only">
                Alamat Email
              </label>
              <input
                id="footer-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Alamat email kamu"
                required
                className="flex-1 h-11 px-4 rounded-full bg-[#1A222A] border border-[#2B3846] text-sm text-white placeholder-[#8E9FAA] focus:outline-none focus:border-[#8BA1B4]"
              />
              <button
                type="submit"
                disabled={status === 'loading'}
                className="h-11 px-6 rounded-full bg-[#5C7489] hover:bg-[#6D879E] text-white text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {status === 'loading' ? '...' : 'Gabung'}
              </button>
            </form>
            {status === 'success' && (
              <p className="text-xs text-emerald-400 mt-2 flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Email tercatat.</span>
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 py-12 text-sm text-[#8E9FAA] border-b border-[#24303C]">
          <div className="space-y-3">
            <h5 className="font-semibold text-white uppercase tracking-wider text-xs">Produk</h5>
            <ul className="space-y-2.5">
              <li>
                <Link href="/preorder/keychain-strava" className="text-white hover:text-[#8BA1B4] transition-colors font-medium">
                  Keychain Strava (PO)
                </Link>
              </li>
              <li>
                <Link href="/strava-route-lamp" className="hover:text-white transition-colors">
                  Strava Route Lamp
                </Link>
              </li>
              <li>
                <Link href="/smart-cube" className="hover:text-white transition-colors">
                  Smart Cube
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h5 className="font-semibold text-white uppercase tracking-wider text-xs">Pesanan</h5>
            <ul className="space-y-2.5">
              <li>
                <Link href="/track" className="hover:text-white transition-colors">
                  Lacak Pesanan
                </Link>
              </li>
              <li>
                <Link href="/preorder/keychain-strava/data" className="hover:text-white transition-colors">
                  Form Data Strava
                </Link>
              </li>
              <li>
                <Link href="/preorder/keychain-strava#queue" className="hover:text-white transition-colors">
                  Antrian Produksi
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h5 className="font-semibold text-white uppercase tracking-wider text-xs">Informasi</h5>
            <ul className="space-y-2.5">
              <li>
                <Link href="/faq" className="hover:text-white transition-colors">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="hover:text-white transition-colors">
                  Kebijakan Refund
                </Link>
              </li>
              <li>
                <Link href="/terms-and-conditions" className="hover:text-white transition-colors">
                  Syarat &amp; Ketentuan
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h5 className="font-semibold text-white uppercase tracking-wider text-xs">Kontak</h5>
            <ul className="space-y-2.5">
              <li>
                <a
                  href={getWhatsAppAdminLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#8BA1B4] hover:text-white transition-colors font-medium"
                >
                  WhatsApp Admin
                </a>
              </li>
              <li>
                <a href={`mailto:${contactEmail}`} className="hover:text-white transition-colors">
                  {contactEmail}
                </a>
              </li>
              <li>
                <a
                  href="https://www.threads.com/@whereisit.ofc"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  @whereisit.ofc
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8E9FAA]">
          <p>© {new Date().getFullYear()} WhereIsIt Studio.</p>
          <div className="flex items-center gap-6">
            <Link href="/faq" className="hover:text-white transition-colors">
              FAQ
            </Link>
            <Link href="/kontak" className="hover:text-white transition-colors">
              Kontak
            </Link>
            <Link href="/admin" className="hover:text-white transition-colors">
              Admin Portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
