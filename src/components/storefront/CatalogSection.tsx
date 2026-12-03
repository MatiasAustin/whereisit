'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, ShoppingBag, Clock, Package } from 'lucide-react';
import { Product } from '@/types';
import { formatRupiah } from '@/lib/utils';
import {
  isProductPreorder,
  getProductPreorderDays,
  getProductPreorderUrl,
} from '@/lib/preorderHelper';
import { useCart } from '@/lib/cartContext';

interface CatalogSectionProps {
  products: Product[];
  loading?: boolean;
}

export default function CatalogSection({ products, loading }: CatalogSectionProps) {
  const { addToCart } = useCart();

  if (!loading && products.length === 0) {
    return null;
  }

  return (
    <section id="katalog" className="py-16 md:py-24 border-t border-[#ECE6DC]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
              Katalog WhereIsIt
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#14191F] tracking-tight">
              Produk &amp; Pre-Order Aktif
            </h2>
          </div>
          <p className="text-sm text-[#556473] max-w-md">
            Seluruh produk di bawah ini dikelola langsung dari katalog studio WhereIsIt.
          </p>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-3xl bg-white border border-[#ECE6DC] p-5 space-y-4 animate-pulse"
              >
                <div className="aspect-square rounded-2xl bg-[#ECE6DC]" />
                <div className="h-5 w-2/3 rounded-lg bg-[#ECE6DC]" />
                <div className="h-4 w-1/2 rounded-lg bg-[#ECE6DC]" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => {
              const isPO = isProductPreorder(product);
              const poDays = getProductPreorderDays(product);
              const poUrl = getProductPreorderUrl(product);
              const coverImage = product.images?.[0] || '';

              return (
                <div
                  key={product.id}
                  className="group bg-white rounded-3xl border border-[#ECE6DC] p-4 sm:p-5 flex flex-col justify-between transition-all hover:shadow-md hover:-translate-y-0.5"
                >
                  <div className="space-y-4">
                    <div className="relative aspect-square rounded-2xl overflow-hidden bg-[#14191F] flex items-center justify-center">
                      {coverImage ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={coverImage}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <Package className="w-10 h-10 text-[#5C7489]/60" />
                      )}
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        {isPO ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#14191F]/90 text-white backdrop-blur-sm">
                            <Clock className="w-3 h-3 text-[#8BA1B4]" />
                            <span>Pre-Order • {poDays} Hari</span>
                          </span>
                        ) : product.badge ? (
                          <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[#14191F]/90 text-white backdrop-blur-sm">
                            {product.badge}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="space-y-1.5 px-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5C7489]">
                        {product.category}
                      </span>
                      <h3 className="text-base font-bold text-[#14191F] leading-snug line-clamp-2">
                        {product.name}
                      </h3>
                      {product.shortDescription && (
                        <p className="text-xs text-[#556473] leading-relaxed line-clamp-2">
                          {product.shortDescription}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-5 mt-4 border-t border-[#F0EBE3] flex items-center justify-between gap-3 px-1">
                    <div>
                      <p className="text-[11px] text-[#7A8B99]">Mulai dari</p>
                      <p className="text-base font-bold text-[#14191F] font-mono">
                        {formatRupiah(product.price)}
                      </p>
                    </div>

                    {isPO ? (
                      <Link
                        href={poUrl}
                        className="h-10 px-5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <span>Pre-Order</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          addToCart(product, 1, product.colorOptions?.[0] || 'Standard')
                        }
                        disabled={product.stock <= 0}
                        className="h-10 px-5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
                      >
                        {product.stock > 0 ? (
                          <>
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Beli</span>
                          </>
                        ) : (
                          <>
                            <Package className="w-3.5 h-3.5" />
                            <span>Habis</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
