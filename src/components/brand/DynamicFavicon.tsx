'use client';

import { useEffect } from 'react';

function applyFaviconToHead(faviconUrl?: string) {
  if (typeof document === 'undefined') return;
  const href = faviconUrl && faviconUrl.trim() ? faviconUrl.trim() : '';

  const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
  rels.forEach((rel) => {
    const existing = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!href) {
      if (existing) existing.remove();
      return;
    }
    let link = existing;
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    if (link.href !== href) {
      link.href = href;
    }
  });
}

export default function DynamicFavicon({ initialFaviconUrl }: { initialFaviconUrl?: string }) {
  useEffect(() => {
    if (initialFaviconUrl) {
      applyFaviconToHead(initialFaviconUrl);
    }

    const handleBrandUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ faviconUrl?: string }>).detail;
      if (detail && 'faviconUrl' in detail) {
        applyFaviconToHead(detail.faviconUrl);
      }
    };

    window.addEventListener('whereisit:brand-updated', handleBrandUpdated);
    return () => {
      window.removeEventListener('whereisit:brand-updated', handleBrandUpdated);
    };
  }, [initialFaviconUrl]);

  return null;
}
