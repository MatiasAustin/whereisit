'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Collection, Product } from '@/types';
import {
  Layers,
  Plus,
  Edit2,
  Trash2,
  X,
  Save,
  Package,
  Eye,
  EyeOff,
  Search,
  Check,
} from 'lucide-react';
import ImageUploadWithCompress from '@/components/ui/ImageUploadWithCompress';
import { useToast } from '@/lib/toastContext';

const TAG_PREFIX = 'col:';

function hasCollectionTag(product: Product, slug: string): boolean {
  const tag = `${TAG_PREFIX}${slug}`.toLowerCase();
  return Array.isArray(product.tags) && product.tags.some((t) => String(t).toLowerCase() === tag);
}

export default function CollectionsPage() {
  const { showSuccess, showError } = useToast();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Create / edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Collection | null>(null);
  const [formName, setFormName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formStatus, setFormStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');

  // Manage products modal
  const [manageTarget, setManageTarget] = useState<Collection | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [productSearch, setProductSearch] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [colRes, prodRes] = await Promise.all([
        fetch(`/api/collections?_t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch(`/api/products?_t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()),
      ]);
      if (colRes.success) setCollections(colRes.data);
      if (prodRes.success) setProducts(prodRes.data);
    } catch {
      showError('Gagal memuat koleksi & produk.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditing(null);
    setFormName('');
    setFormSlug('');
    setFormDesc('');
    setFormImage('');
    setFormStatus('ACTIVE');
    setFormOpen(true);
  };

  const openEdit = (col: Collection) => {
    setEditing(col);
    setFormName(col.name);
    setFormSlug(col.slug);
    setFormDesc(col.description || '');
    setFormImage(col.image || '');
    setFormStatus(col.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE');
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      let res: Response;
      if (editing) {
        // If slug changes, move product membership tags to the new slug
        res = await fetch('/api/collections', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editing.id,
            name: formName.trim(),
            slug: formSlug.trim() || editing.slug,
            description: formDesc,
            image: formImage,
            status: formStatus,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Gagal menyimpan koleksi');

        const newSlug = (formSlug.trim() || editing.slug).toLowerCase();
        if (newSlug !== editing.slug.toLowerCase()) {
          const oldTag = `${TAG_PREFIX}${editing.slug}`.toLowerCase();
          const newTag = `${TAG_PREFIX}${newSlug}`;
          for (const p of products) {
            if (hasCollectionTag(p, editing.slug)) {
              const nextTags = [
                ...p.tags.filter((t) => String(t).toLowerCase() !== oldTag),
                newTag,
              ];
              await fetch(`/api/products/${p.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tags: nextTags }),
              });
            }
          }
        }
        showSuccess(`Koleksi "${formName}" berhasil diperbarui.`);
      } else {
        res = await fetch('/api/collections', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formName.trim(),
            slug: formSlug.trim() || undefined,
            description: formDesc,
            image: formImage,
            status: formStatus,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Gagal membuat koleksi');
        showSuccess(`Koleksi "${formName}" berhasil dibuat.`);
      }
      setFormOpen(false);
      await loadAll();
    } catch (err: any) {
      showError(err?.message || 'Gagal menyimpan koleksi.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (col: Collection) => {
    const next = col.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
    try {
      const res = await fetch('/api/collections', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: col.id, status: next }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      showSuccess(next === 'ACTIVE' ? 'Koleksi ditampilkan.' : 'Koleksi diarsipkan (disembunyikan).');
      await loadAll();
    } catch (err: any) {
      showError(err?.message || 'Gagal mengubah status koleksi.');
    }
  };

  const handleDelete = async (col: Collection) => {
    if (!window.confirm(`Hapus koleksi "${col.name}"? Produk di dalamnya tidak ikut terhapus.`)) return;
    try {
      const res = await fetch(`/api/collections?id=${encodeURIComponent(col.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      showSuccess(`Koleksi "${col.name}" dihapus.`);
      await loadAll();
    } catch (err: any) {
      showError(err?.message || 'Gagal menghapus koleksi.');
    }
  };

  const openManage = (col: Collection) => {
    setManageTarget(col);
    setProductSearch('');
    setSelectedIds(new Set(products.filter((p) => hasCollectionTag(p, col.slug)).map((p) => p.id)));
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveMembers = async () => {
    if (!manageTarget) return;
    setSaving(true);
    try {
      const tag = `${TAG_PREFIX}${manageTarget.slug}`;
      const tagLower = tag.toLowerCase();
      for (const p of products) {
        const was = hasCollectionTag(p, manageTarget.slug);
        const now = selectedIds.has(p.id);
        if (was === now) continue;
        const nextTags = now
          ? [...(p.tags || []), tag]
          : (p.tags || []).filter((t) => String(t).toLowerCase() !== tagLower);
        const res = await fetch(`/api/products/${p.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tags: nextTags }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || `Gagal update ${p.name}`);
      }
      showSuccess(`Produk di koleksi "${manageTarget.name}" berhasil diperbarui.`);
      setManageTarget(null);
      await loadAll();
    } catch (err: any) {
      showError(err?.message || 'Gagal menyimpan produk koleksi.');
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(productSearch.trim().toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#ECE6DC]">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
            Pengelompokan Produk
          </span>
          <h1 className="text-2xl font-bold text-[#14191F] mt-0.5">Koleksi Produk</h1>
          <p className="text-xs text-[#6C7E8E] mt-1">
            Buat kelompok produk (misal: Keychain, Lampu, Edisi Lari) dan atur produk di dalamnya. Jumlah item dihitung otomatis dari database.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/admin/products"
            className="h-10 px-4 rounded-full bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] inline-flex items-center gap-1.5"
          >
            <Package className="w-3.5 h-3.5 text-[#5C7489]" />
            <span>Semua Produk</span>
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="h-10 px-5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Koleksi Baru</span>
          </button>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="py-20 text-center text-xs text-[#7A8B99]">Memuat koleksi...</div>
      ) : collections.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#ECE6DC] p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F7F6F2] text-[#5C7489] flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#14191F]">Belum Ada Koleksi</h3>
            <p className="text-xs text-[#6C7E8E]">
              Buat koleksi pertama lalu pilih produk yang masuk ke dalamnya.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Koleksi</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {collections.map((col) => (
            <div
              key={col.id}
              className="bg-white rounded-3xl border border-[#ECE6DC] p-5 shadow-2xs flex flex-col sm:flex-row gap-5"
            >
              <div className="relative w-full sm:w-32 aspect-square rounded-2xl overflow-hidden bg-[#F2EDE4] shrink-0 border border-[#E5DFD4] flex items-center justify-center">
                {col.image ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={col.image} alt={col.name} className="w-full h-full object-cover" />
                ) : (
                  <Layers className="w-8 h-8 text-[#8BA1B4]" />
                )}
                <span className="absolute top-2 left-2 text-[10px] font-bold bg-[#14191F]/85 text-white px-2 py-0.5 rounded-full">
                  {col.productCount} Produk
                </span>
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-[#14191F] leading-snug">{col.name}</h3>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        col.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {col.status === 'ACTIVE' ? 'AKTIF' : 'DIARSIPKAN'}
                    </span>
                  </div>
                  {col.description && (
                    <p className="text-xs text-[#556473] mt-1.5 leading-relaxed line-clamp-3">
                      {col.description}
                    </p>
                  )}
                  <p className="text-[11px] text-[#7A8B99] font-mono mt-1.5">/{col.slug}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#F0EBE3]">
                  <button
                    type="button"
                    onClick={() => openManage(col)}
                    className="h-8 px-3 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Atur Produk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(col)}
                    className="h-8 px-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-[11px] font-semibold text-[#14191F] hover:bg-[#ECE6DC] inline-flex items-center gap-1.5"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(col)}
                    className="h-8 px-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-[11px] font-semibold text-[#556473] hover:bg-[#ECE6DC] inline-flex items-center gap-1.5"
                    title={col.status === 'ACTIVE' ? 'Sembunyikan' : 'Tampilkan'}
                  >
                    {col.status === 'ACTIVE' ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(col)}
                    className="h-8 px-2.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-600 inline-flex items-center"
                    title="Hapus koleksi"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setFormOpen(false)}
        >
          <div
            data-lenis-prevent
            className="w-full max-w-lg bg-white rounded-3xl border border-[#ECE6DC] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#ECE6DC] flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-[#14191F]">
                {editing ? 'Edit Koleksi' : 'Koleksi Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-[#FAF8F5] flex items-center justify-center text-[#6C7E8E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveForm}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Nama Koleksi *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (!editing) {
                      setFormSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-+|-+$/g, '')
                      );
                    }
                  }}
                  placeholder="cth: Keychain Edisi Lari"
                  className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">Slug (URL)</label>
                <input
                  type="text"
                  value={formSlug}
                  onChange={(e) => setFormSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                  placeholder="keychain-edisi-lari"
                  className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono focus:outline-none focus:border-[#5C7489]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">Deskripsi</label>
                <textarea
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Deskripsi singkat koleksi"
                  className="w-full px-4 py-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                />
              </div>

              <ImageUploadWithCompress
                label="Gambar Sampul Koleksi"
                value={formImage}
                onChange={setFormImage}
                aspectRatio="square"
                compressionOptions={{ maxWidth: 800, maxHeight: 800, quality: 0.85, preserveAlpha: false }}
              />

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formStatus === 'ACTIVE'}
                  onChange={(e) => setFormStatus(e.target.checked ? 'ACTIVE' : 'ARCHIVED')}
                  className="w-4 h-4 rounded border-[#DDD5C7] text-[#5C7489] focus:ring-0"
                />
                <span className="text-xs font-semibold text-[#14191F]">Tampilkan koleksi (aktif)</span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-10 px-4 rounded-full text-xs font-semibold text-[#556473] hover:bg-[#FAF8F5]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Koleksi'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Products Modal */}
      {manageTarget && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setManageTarget(null)}
        >
          <div
            data-lenis-prevent
            className="w-full max-w-lg bg-white rounded-3xl border border-[#ECE6DC] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#ECE6DC] flex items-center justify-between shrink-0">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#5C7489]">
                  Atur Produk
                </span>
                <h3 className="text-base font-bold text-[#14191F]">{manageTarget.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setManageTarget(null)}
                className="w-9 h-9 rounded-full hover:bg-[#FAF8F5] flex items-center justify-center text-[#6C7E8E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-4 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E9FAA] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Cari produk..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
                />
              </div>
              <p className="text-[11px] text-[#7A8B99] mt-2">
                {selectedIds.size} produk dipilih dari {products.length} produk di katalog.
              </p>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-3 space-y-2">
              {products.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#7A8B99]">
                  Belum ada produk di katalog.{' '}
                  <Link href="/admin/products" className="font-semibold text-[#5C7489] underline">
                    Tambah produk
                  </Link>
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const checked = selectedIds.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleSelected(p.id)}
                      className={`w-full p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                        checked
                          ? 'bg-[#EDF3F7] border-[#5C7489]'
                          : 'bg-white border-[#E8E2D7] hover:border-[#8BA1B4]'
                      }`}
                    >
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#F2EDE4] shrink-0 flex items-center justify-center">
                        {p.images?.[0] ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={p.images[0]} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-5 h-5 text-[#8BA1B4]" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-[#14191F] truncate">{p.name}</p>
                        <p className="text-[11px] text-[#7A8B99]">{p.category}</p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#14191F] border-[#14191F] text-white'
                            : 'bg-white border-[#DDD5C7]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#ECE6DC] bg-[#FAF8F5] flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setManageTarget(null)}
                className="h-10 px-4 rounded-full text-xs font-semibold text-[#556473] hover:bg-white"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveMembers}
                disabled={saving}
                className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Produk Koleksi'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
