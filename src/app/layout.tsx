import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/authContext';
import { CartProvider } from '@/lib/cartContext';
import CartDrawer from '@/components/cart/CartDrawer';
import CheckoutModal from '@/components/cart/CheckoutModal';
import SmoothScrollProvider from '@/components/motion/SmoothScrollProvider';
import DynamicFavicon from '@/components/brand/DynamicFavicon';
import { getStoreSettings } from '@/lib/storage';

export async function generateMetadata(): Promise<Metadata> {
  let faviconUrl = '';
  let storeName = 'WhereIsIt?';
  let tagline =
    'Transforms personal data, achievements, and everyday routines into meaningful physical products. Personal data. Physical products. Meaningful experiences.';

  try {
    const settings = await getStoreSettings();
    if (settings.faviconUrl && settings.faviconUrl.trim()) {
      faviconUrl = settings.faviconUrl.trim();
    }
    if (settings.storeName && settings.storeName.trim()) {
      storeName = settings.storeName.trim();
    }
    if (settings.tagline && settings.tagline.trim()) {
      tagline = settings.tagline.trim();
    }
  } catch {
    // Fallback to static defaults if storage is unavailable at build time
  }

  return {
    title: `${storeName} — 3D Printed Objects & Custom Studio`,
    description: tagline,
    ...(faviconUrl
      ? {
          icons: {
            icon: faviconUrl,
            shortcut: faviconUrl,
            apple: faviconUrl,
          },
        }
      : {}),
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let initialFaviconUrl: string | undefined;
  try {
    const settings = await getStoreSettings();
    initialFaviconUrl = settings.faviconUrl;
  } catch {
    initialFaviconUrl = undefined;
  }

  return (
    <html lang="id">
      <body className="bg-[#F8F6F1] text-[#14191F] antialiased selection:bg-[#5C7489] selection:text-white">
        <DynamicFavicon initialFaviconUrl={initialFaviconUrl} />
        <AuthProvider>
          <CartProvider>
            <SmoothScrollProvider>
              {children}
              <CartDrawer />
              <CheckoutModal />
            </SmoothScrollProvider>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
