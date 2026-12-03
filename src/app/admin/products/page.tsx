'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Product, ProductCategory } from '@/types';
import { formatRupiah } from '@/lib/utils';
import ProductFormModal from '@/components/admin/ProductFormModal';
import { useToast } from '@/lib/toastContext';
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  Star,
  Image as ImageIcon,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { isProductPreorder, getProductPreorderUrl } from '@/lib/preorderHelper';

const CATEGORIES: ('Semua' | ProductCategory)[] = [
  'Semua',
  'Studio Custom 3D',
  'Accessories & Keychains',
  'Desk Objects',
  'Lighting & Lamps',
  'Smart Displays',
  'Home & Decor',
  'Character & Collectibles',
];

type StatusFilter = 'ALL' | 'ACTIVE' | 'DRAFT' | 'PREORDER';

export default function AdminProductsPage() {
  const { showSuccess, showError } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<'Semua' | ProductCategory>('Semua');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/products?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setProducts(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Hapus "${name}" dari katalog WhereIsIt?`)) return;
    try {
      const res = await fetch(`/api/products/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) => prev.filter((p) => p.id !== id));
        showSuccess(`Produk "${name}" berhasil dihapus.`);
      } else {
        showError('Gagal menghapus produk.');
      }
    } catch {
      showError('Gagal menghapus produk.');
    }
  };

  const handleToggleStatus = async (product: Product) => {
    const nextStatus = product.status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE';
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        showSuccess(`Status "${product.name}" diubah ke ${nextStatus}.`);
        fetchProducts();
      } else {
        showError('Gagal mengubah status.');
      }
    } catch {
      showError('Gagal mengubah status.');
    }
  };

  const handleToggleFeatured = async (product: Product) => {
    const nextFeatured = !product.featured;
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ featured: nextFeatured }),
      });
      if (res.ok) {
        showSuccess(
          nextFeatured
            ? `"${product.name}" dijadikan produk utama.`
            : `"${product.name}" dilepas dari produk utama.`
        );
        fetchProducts();
      }
    } catch {
      showError('Gagal memperbarui status.');
    }
  };

  const totalCount = products.length;
  const activeCount = products.filter((p) => p.status === 'ACTIVE').length;
  const draftCount = products.filter((p) => p.status !== 'ACTIVE').length;
  const preorderCount = products.filter((p) => isProductPreorder(p)).length;

  const filtered = products.filter((p) => {
    const matchesCat = selectedCat === 'Semua' || p.category === selectedCat;
    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && p.status === 'ACTIVE') ||
      (statusFilter === 'DRAFT' && p.status !== 'ACTIVE') ||
      (statusFilter === 'PREORDER' && isProductPreorder(p));
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    return matchesCat && matchesStatus && matchesSearch;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
            Katalog Brand WhereIsIt
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14191F] mt-0.5">
            Semua Produk ({totalCount})
          </h1>
          <p className="text-sm text-[#556473] mt-0.5">
            Kelola seluruh lini produk, kategori, harga, stok, dan media dalam satu tempat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/products/media"
            className="h-11 px-5 rounded-full bg-white border border-[#DDD5C7] text-sm font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4 text-[#5C7489]" />
            <span>Media &amp; Varian</span>
          </Link>

          <button
            onClick={() => {
              setEditingProduct(null);
              setIsModalOpen(true);
            }}
            className="h-11 px-6 rounded-full bg-[#14191F] text-white text-sm font-semibold hover:bg-[#5C7489] transition-colors inline-flex items-center gap-2 shadow-xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Produk</span>
          </button>
        </div>
      </div>

      {/* Main Catalog Card */}
      <div className="bg-white rounded-3xl border border-[#ECE6DC] shadow-2xs overflow-hidden">
        {/* Toolbar */}
        <div className="p-5 border-b border-[#ECE6DC] space-y-3.5">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => setStatusFilter('ALL')}
                className={`h-9 px-4 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  statusFilter === 'ALL'
                    ? 'bg-[#14191F] text-white'
                    : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#ECE6DC]'
                }`}
              >
                Semua ({totalCount})
              </button>
              <button
                onClick={() => setStatusFilter('ACTIVE')}
                className={`h-9 px-4 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  statusFilter === 'ACTIVE'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[#FAF8F5] text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                Aktif ({activeCount})
              </button>
              <button
                onClick={() => setStatusFilter('DRAFT')}
                className={`h-9 px-4 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  statusFilter === 'DRAFT'
                    ? 'bg-amber-600 text-white'
                    : 'bg-[#FAF8F5] text-amber-800 hover:bg-amber-50'
                }`}
              >
                Draft ({draftCount})
              </button>
              <button
                onClick={() => setStatusFilter('PREORDER')}
                className={`h-9 px-4 rounded-full text-xs font-semibold transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${
                  statusFilter === 'PREORDER'
                    ? 'bg-[#5C7489] text-white'
                    : 'bg-[#EDF3F7] text-[#3E5161] hover:bg-[#DCE7F0]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Sistem PO ({preorderCount})</span>
              </button>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#7A8B99] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nama produk atau kategori..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 pl-10 pr-4 rounded-full bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
              />
            </div>
          </div>

          {/* Categories Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-[#F0EBE3]">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCat(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedCat === cat
                    ? 'bg-[#5C7489] text-white'
                    : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#ECE6DC]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAF8F5] text-[#556473] font-semibold text-xs border-b border-[#ECE6DC]">
              <tr>
                <th className="px-6 py-4">Produk</th>
                <th className="px-6 py-4">Kategori</th>
                <th className="px-6 py-4">Harga</th>
                <th className="px-6 py-4">Stok</th>
                <th className="px-6 py-4 text-center">Utama</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE3]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-sm text-[#7A8B99]">
                    Memuat katalog produk...
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF8F5]/80 transition-colors">
                    <td className="px-6 py-4 flex items-center gap-3.5">
                      <div className="relative w-12 h-12 rounded-2xl overflow-hidden bg-[#F2EDE4] shrink-0 border border-[#E5DFD4]">
                        <Image
                          src={p.images?.[0] || '/images/strava-keychain/keychain-04.jpg'}
                          alt={p.name}
                          fill
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 max-w-xs">
                        <p className="font-semibold text-[#14191F] truncate">{p.name}</p>
                        <p className="text-xs text-[#7A8B99] truncate font-mono">/{p.slug}</p>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <span className="px-3 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E2D7] text-[#14191F] text-xs font-medium whitespace-nowrap">
                        {p.category}
                      </span>
                    </td>

                    <td className="px-6 py-4 font-bold text-[#14191F] whitespace-nowrap">
                      {formatRupiah(p.price)}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm font-medium text-[#44505C]">{p.stock} unit</span>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(p)}
                        className={`p-2 rounded-xl transition-all ${
                          p.featured
                            ? 'bg-amber-100 text-amber-600'
                            : 'text-[#C4BDB0] hover:text-amber-500 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            p.featured ? 'fill-amber-500 text-amber-500' : ''
                          }`}
                        />
                      </button>
                    </td>

                    <td className="px-6 py-4">
                      <button
                        onClick={() => handleToggleStatus(p)}
                        className={`text-xs font-semibold px-3.5 py-1.5 rounded-full transition-all border whitespace-nowrap ${
                          p.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        }`}
                      >
                        {p.status === 'ACTIVE' ? 'Aktif' : 'Draft'}
                      </button>
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {isProductPreorder(p) && (
                          <Link
                            href={getProductPreorderUrl(p)}
                            target="_blank"
                            className="h-9 px-3 rounded-xl bg-[#EDF3F7] border border-[#C5D5E2] text-xs font-semibold text-[#3E5161] hover:bg-[#5C7489] hover:text-white inline-flex items-center gap-1 transition-colors"
                            title={`Buka Halaman Pre-Order ${p.name}`}
                          >
                            <span>Link PO</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}

                        <Link
                          href={`/admin/products/media?productId=${encodeURIComponent(p.id)}`}
                          className="h-9 px-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#EDF3F7] hover:text-[#3E5161] inline-flex items-center gap-1.5 transition-colors"
                          title="Kelola Media & Varian"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Media</span>
                        </Link>

                        <button
                          onClick={() => {
                            setEditingProduct(p);
                            setIsModalOpen(true);
                          }}
                          className="p-2 rounded-xl text-[#5C7489] hover:bg-[#EDF3F7] transition-colors"
                          title="Edit Produk"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleDelete(p.id, p.name)}
                          className="p-2 rounded-xl text-red-600 hover:bg-red-50 transition-colors"
                          title="Hapus Produk"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {!loading && filtered.length === 0 && (
            <div className="py-16 text-center text-[#7A8B99] space-y-2">
              <Package className="w-8 h-8 text-[#DDD5C7] mx-auto mb-1" />
              <p className="font-semibold text-sm text-[#14191F]">Produk tidak ditemukan</p>
            </div>
          )}
        </div>
      </div>

      <ProductFormModal
        isOpen={isModalOpen}
        product={editingProduct}
        onClose={() => setIsModalOpen(false)}
        onSaved={fetchProducts}
      />
    </div>
  );
}
