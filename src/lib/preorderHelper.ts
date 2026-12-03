import { Product } from '@/types';

/**
 * Determines whether a product in the WhereIsIt catalog uses the Pre-Order (PO) system.
 * Persisted cleanly via `badge` ("Pre-Order") and `tags` ("pre-order") so it works
 * across Supabase and local JSON without requiring schema alterations.
 */
export function isProductPreorder(product?: Partial<Product> | null): boolean {
  if (!product) return false;
  if (product.isPreorder) return true;
  if (product.slug === 'keychain-strava' || product.id === 'prod-strava-keychain') return true;
  if (String(product.badge || '').toLowerCase().includes('pre-order')) return true;
  if (
    Array.isArray(product.tags) &&
    product.tags.some((t) => {
      const low = String(t).toLowerCase().trim();
      return low === 'pre-order' || low === 'preorder' || low === 'po';
    })
  ) {
    return true;
  }
  return false;
}

/**
 * Returns the public Pre-Order page URL for any PO-enabled product.
 */
export function getProductPreorderUrl(product: Pick<Product, 'slug'>): string {
  const cleanSlug = (product.slug || '').replace(/^\/+/, '');
  return `/preorder/${cleanSlug}`;
}
