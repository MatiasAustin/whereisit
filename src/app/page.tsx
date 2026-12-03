'use client';

import React, { useState, useEffect } from 'react';
import Navbar from '@/components/storefront/Navbar';
import Hero from '@/components/storefront/Hero';
import CatalogSection from '@/components/storefront/CatalogSection';
import StravaFeaturedBanner from '@/components/storefront/StravaFeaturedBanner';
import ComingSoonLineupSection from '@/components/storefront/ComingSoonLineupSection';
import Footer from '@/components/storefront/Footer';
import { Product, StoreSettings } from '@/types';
import { INITIAL_SETTINGS, DEFAULT_HOMEPAGE_CONTENT } from '@/lib/studioDefaults';
import { isProductPreorder } from '@/lib/preorderHelper';

export default function HomePage() {
  const [settings, setSettings] = useState<StoreSettings>(INITIAL_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  useEffect(() => {
    // 1. Instant hydration from client storage to prevent image flicker on refresh
    try {
      if (typeof window !== 'undefined') {
        const cachedSettings = localStorage.getItem('whereisit_store_settings_override');
        if (cachedSettings) {
          const parsed = JSON.parse(cachedSettings);
          if (parsed && typeof parsed === 'object') {
            setSettings({
              ...INITIAL_SETTINGS,
              ...parsed,
              homepageContent: {
                ...DEFAULT_HOMEPAGE_CONTENT,
                ...(parsed.homepageContent || {}),
              },
            });
          }
        }
      }
    } catch (e) {
      console.warn('Could not read cached settings override:', e);
    }

    // 2. Fetch fresh settings and active products dynamically from Admin / Supabase
    Promise.all([
      fetch(`/api/settings?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' },
      })
        .then((res) => res.json())
        .catch(() => null),
      fetch(`/api/products?status=ACTIVE&_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' },
      })
        .then((res) => res.json())
        .catch(() => null),
    ])
      .then(([settingsRes, productsRes]) => {
        if (settingsRes?.success && settingsRes.data) {
          const freshSettings: StoreSettings = {
            ...settingsRes.data,
            homepageContent: {
              ...DEFAULT_HOMEPAGE_CONTENT,
              ...(settingsRes.data.homepageContent || {}),
            },
          };
          setSettings(freshSettings);
          try {
            if (typeof window !== 'undefined') {
              localStorage.setItem(
                'whereisit_store_settings_override',
                JSON.stringify(freshSettings)
              );
            }
          } catch {}
        }

        if (productsRes?.success && Array.isArray(productsRes.data)) {
          setProducts(productsRes.data);
        }
      })
      .finally(() => {
        setLoadingProducts(false);
      });
  }, []);

  const featuredProduct =
    products.find((p) => p.featured) || products[0] || null;
  const featuredPreorder =
    products.find((p) => isProductPreorder(p)) || null;
  const hasStravaKeychain = products.some(
    (p) =>
      p.id === 'prod-strava-keychain' ||
      p.slug === 'keychain-strava' ||
      p.slug.includes('keychain-strava')
  );

  const scrollToLineup = () => {
    const el = document.getElementById('lineup');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1]">
      <Navbar storeSettings={settings} featuredPreorder={featuredPreorder} />

      <main className="flex-grow">
        {/* Dynamic Hero managed via Admin > Editor Beranda & Featured Product */}
        <Hero
          onGoToLineup={scrollToLineup}
          storeSettings={settings}
          featuredProduct={featuredProduct}
        />

        {/* Dynamic Active Products & Pre-Order Catalog from Admin > Semua Produk */}
        <CatalogSection products={products} loading={loadingProducts} />

        {/* Detailed Strava Pre-Order Spotlight (shown only when product exists in catalog) */}
        {hasStravaKeychain && <StravaFeaturedBanner />}

        {/* Coming Soon Highlights & Lineup */}
        <ComingSoonLineupSection />
      </main>

      <Footer storeSettings={settings} />
    </div>
  );
}
