import React from 'react';
import HomeClient from '@/components/storefront/HomeClient';
import { getStoreSettings, getProducts } from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function HomePage() {
  const [settings, allProducts] = await Promise.all([
    getStoreSettings(),
    getProducts(),
  ]);

  const activeProducts = allProducts.filter((p) => p.status === 'ACTIVE');

  return (
    <HomeClient
      initialSettings={settings}
      initialProducts={activeProducts}
    />
  );
}
