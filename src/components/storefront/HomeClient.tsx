'use client';

import React, { useState } from 'react';
import Navbar from '@/components/storefront/Navbar';
import Hero from '@/components/storefront/Hero';
import CatalogSection from '@/components/storefront/CatalogSection';
import StravaFeaturedBanner from '@/components/storefront/StravaFeaturedBanner';
import ComingSoonLineupSection from '@/components/storefront/ComingSoonLineupSection';
import Footer from '@/components/storefront/Footer';
import { Product, StoreSettings } from '@/types';
import { isProductPreorder } from '@/lib/preorderHelper';

interface HomeClientProps {
  initialSettings: StoreSettings;
  initialProducts: Product[];
}

export default function HomeClient({
  initialSettings,
  initialProducts,
}: HomeClientProps) {
  const [settings] = useState<StoreSettings>(initialSettings);
  const [products] = useState<Product[]>(initialProducts);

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
        <Hero
          onGoToLineup={scrollToLineup}
          storeSettings={settings}
          featuredProduct={featuredProduct}
        />

        <CatalogSection products={products} loading={false} />

        {hasStravaKeychain && <StravaFeaturedBanner />}

        <ComingSoonLineupSection />
      </main>

      <Footer storeSettings={settings} />
    </div>
  );
}
