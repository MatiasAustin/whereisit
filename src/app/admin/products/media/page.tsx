'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Product,
  StravaGalleryMediaItem,
  StravaMediaConfig,
  StravaVariation,
  VideoFormatOption,
  VideoRatioOption,
} from '@/types';
import { STRAVA_PRODUCT_CONFIG } from '@/data/stravaKeychainConfig';
import ImageUploadWithCompress from '@/components/ui/ImageUploadWithCompress';
import { StravaVariationModal } from '@/components/admin/strava/StravaVariationModal';
import TransactionFormBuilder from '@/components/admin/strava/TransactionFormBuilder';
import { resolveTransactionFormConfig } from '@/lib/transactionFormDefaults';
import {
  parseYouTubeUrl,
  resolveEffectiveAspectRatio,
  getGalleryStageContainerClass,
} from '@/lib/youtube';
import { useToast } from '@/lib/toastContext';
import { formatRupiah } from '@/lib/utils';
import { isProductPreorder, getProductPreorderUrl } from '@/lib/preorderHelper';
import {
  Save,
  Eye,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Video,
  Image as ImageIcon,
  Wand2,
  RotateCcw,
  PlayCircle,
  ExternalLink,
  Edit2,
  Package,
  Layers,
  Star,
  Upload,
  RefreshCw,
} from 'lucide-react';

function isPreorderKeychainProduct(product?: Product | null): boolean {
  if (!product) return false;
  return (
    product.id === 'prod-strava-keychain' ||
    product.slug === 'keychain-strava' ||
    product.slug.includes('keychain-strava')
  );
}

function ProductMediaManagerContent() {
  const searchParams = useSearchParams();
  const initialProductId = searchParams.get('productId') || '';
  const { showSuccess, showError } = useToast();

  // All WhereIsIt brand products
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Pre-order multi-variant + video gallery state
  const [preorderConfig, setPreorderConfig] = useState<StravaMediaConfig | null>(null);
  const [detectingId, setDetectingId] = useState<string | null>(null);
  const [uploadingVideoId, setUploadingVideoId] = useState<string | null>(null);
  const [isVarModalOpen, setIsVarModalOpen] = useState(false);
  const [editingVar, setEditingVar] = useState<StravaVariation | null>(null);

  // General catalog product media & options editor state
  const [editImages, setEditImages] = useState<string[]>([]);
  const [editOptions, setEditOptions] = useState<string[]>([]);
  const [newOptionInput, setNewOptionInput] = useState('');
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editStock, setEditStock] = useState<number>(0);

  const [saving, setSaving] = useState(false);

  const loadAllData = async () => {
    setLoadingProducts(true);
    try {
      const [prodRes, mediaRes] = await Promise.all([
        fetch(`/api/products?_t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch(`/api/strava-media?_t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()),
      ]);

      if (prodRes.success && Array.isArray(prodRes.data)) {
        setProducts(prodRes.data);
        const defaultId =
          initialProductId && prodRes.data.some((p: Product) => p.id === initialProductId)
            ? initialProductId
            : prodRes.data[0]?.id || '';
        setSelectedProductId((prev) =>
          prev && prodRes.data.some((p: Product) => p.id === prev) ? prev : defaultId
        );
      }

      if (mediaRes.success && mediaRes.data) {
        setPreorderConfig(mediaRes.data);
      }
    } catch {
      showError('Gagal memuat data produk & media.');
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedProductId) || products[0] || null;
  const isAdvancedPreorder = isPreorderKeychainProduct(selectedProduct);

  // Sync general product editor fields when selected product changes
  useEffect(() => {
    if (selectedProduct && !isAdvancedPreorder) {
      setEditImages(Array.isArray(selectedProduct.images) ? selectedProduct.images : []);
      setEditOptions(
        Array.isArray(selectedProduct.colorOptions) ? selectedProduct.colorOptions : []
      );
      setEditPrice(Number(selectedProduct.price || 0));
      setEditStock(Number(selectedProduct.stock || 0));
    }
  }, [selectedProduct, isAdvancedPreorder]);

  // =========================================================================
  // GENERAL PRODUCT HANDLERS (ANY WHEREISIT PRODUCT)
  // =========================================================================

  const handleSaveGeneralProduct = async () => {
    if (!selectedProduct) return;
    setSaving(true);
    try {
      const cleanImages = editImages.filter((u) => u && u.trim() !== '');
      const res = await fetch(`/api/products/${selectedProduct.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: cleanImages,
          colorOptions: editOptions,
          price: Number(editPrice),
          stock: Number(editStock),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal menyimpan perubahan produk');
      }
      setProducts((prev) =>
        prev.map((p) =>
          p.id === selectedProduct.id
            ? {
                ...p,
                images: cleanImages,
                colorOptions: editOptions,
                price: Number(editPrice),
                stock: Number(editStock),
              }
            : p
        )
      );
      showSuccess(`Media & varian "${selectedProduct.name}" berhasil disimpan!`);
    } catch (err: any) {
      showError(err.message || 'Gagal menyimpan perubahan produk.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddGeneralImage = () => {
    setEditImages([...editImages, '']);
  };

  const handleUpdateGeneralImage = (idx: number, url: string) => {
    const copy = [...editImages];
    copy[idx] = url;
    setEditImages(copy);
  };

  const handleRemoveGeneralImage = (idx: number) => {
    setEditImages(editImages.filter((_, i) => i !== idx));
  };

  const handleSetGeneralCover = (idx: number) => {
    if (idx === 0) return;
    const target = editImages[idx];
    const rest = editImages.filter((_, i) => i !== idx);
    setEditImages([target, ...rest]);
  };

  const handleAddGeneralOption = () => {
    const val = newOptionInput.trim();
    if (!val || editOptions.includes(val)) return;
    setEditOptions([...editOptions, val]);
    setNewOptionInput('');
  };

  const handleRemoveGeneralOption = (opt: string) => {
    setEditOptions(editOptions.filter((o) => o !== opt));
  };

  // =========================================================================
  // ADVANCED PRE-ORDER VARIANT & YOUTUBE MEDIA HANDLERS
  // =========================================================================

  const activeVariations: StravaVariation[] =
    preorderConfig?.customVariations && preorderConfig.customVariations.length > 0
      ? preorderConfig.customVariations
      : STRAVA_PRODUCT_CONFIG.variations;

  const autoPersistPreorder = async (confToSave: StravaMediaConfig, message: string) => {
    setSaving(true);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('whereisit_strava_media_override', JSON.stringify(confToSave));
      }
      const res = await fetch('/api/strava-media', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(confToSave),
      });
      const data = await res.json();
      if (data.success) {
        showSuccess(message);
      } else {
        throw new Error(data.error);
      }
    } catch (err: any) {
      showError(err.message || 'Gagal sinkronisasi varian');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePreorder = async () => {
    if (!preorderConfig) return;
    setSaving(true);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('whereisit_strava_media_override', JSON.stringify(preorderConfig));
      }
      const res = await fetch('/api/strava-media', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preorderConfig),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal menyimpan');
      }
      setPreorderConfig(data.data);
      showSuccess('Media gambar, varian & video berhasil disimpan!');
    } catch (err: any) {
      showError(err.message || 'Gagal menyimpan perubahan media.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPreorderDefault = async () => {
    if (!confirm('Kembalikan galeri & foto varian ke konfigurasi standar?')) return;
    setSaving(true);
    try {
      const res = await fetch('/api/strava-media', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetToDefault: true }),
      });
      const data = await res.json();
      if (data.success) {
        setPreorderConfig(data.data);
        showSuccess('Konfigurasi media dikembalikan ke standar.');
      }
    } catch {
      showError('Gagal mereset media.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVariationModal = async (savedVar: StravaVariation) => {
    if (!preorderConfig) return;
    const currentList = [...activeVariations];
    const existingIdx = currentList.findIndex((v) => v.id === savedVar.id);
    if (existingIdx >= 0) {
      currentList[existingIdx] = savedVar;
    } else {
      currentList.push(savedVar);
    }

    const updatedConfig: StravaMediaConfig = {
      ...preorderConfig,
      customVariations: currentList,
      variationPrices: {
        ...(preorderConfig.variationPrices || {}),
        [savedVar.id]: savedVar.price,
      },
      variationImages: {
        ...(preorderConfig.variationImages || {}),
        [savedVar.id]: savedVar.image || preorderConfig.variationImages?.[savedVar.id] || '',
      },
    };
    setPreorderConfig(updatedConfig);
    await autoPersistPreorder(updatedConfig, `Varian "${savedVar.name}" berhasil disimpan!`);
  };

  const handleDeleteVariation = async (varId: string) => {
    if (!preorderConfig) return;
    if (activeVariations.length <= 1) {
      showError('Minimal harus ada 1 varian aktif');
      return;
    }
    const target = activeVariations.find((v) => v.id === varId);
    if (!confirm(`Hapus varian "${target?.name || varId}"?`)) return;
    const updatedConfig: StravaMediaConfig = {
      ...preorderConfig,
      customVariations: activeVariations.filter((v) => v.id !== varId),
    };
    setPreorderConfig(updatedConfig);
    await autoPersistPreorder(updatedConfig, 'Varian berhasil dihapus');
  };

  const updateGalleryItem = (id: string, patch: Partial<StravaGalleryMediaItem>) => {
    if (!preorderConfig) return;
    setPreorderConfig({
      ...preorderConfig,
      gallery: preorderConfig.gallery.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const moveGalleryItem = (index: number, direction: -1 | 1) => {
    if (!preorderConfig) return;
    const target = index + direction;
    if (target < 0 || target >= preorderConfig.gallery.length) return;
    const copy = [...preorderConfig.gallery];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    setPreorderConfig({ ...preorderConfig, gallery: copy });
  };

  const removeGalleryItem = (id: string) => {
    if (!preorderConfig) return;
    if (!confirm('Hapus item ini dari galeri?')) return;
    setPreorderConfig({
      ...preorderConfig,
      gallery: preorderConfig.gallery.filter((i) => i.id !== id),
    });
  };

  const addImageSlot = () => {
    if (!preorderConfig) return;
    const newId = `img-${Date.now()}`;
    setPreorderConfig({
      ...preorderConfig,
      gallery: [
        {
          id: newId,
          type: 'image',
          title: `Foto ${selectedProduct?.name || 'Produk'}`,
          caption: 'Foto studio resmi WhereIsIt',
          src: '',
          badge: 'Foto Studio',
          aspectRatio: '1:1',
        },
        ...preorderConfig.gallery,
      ],
    });
    showSuccess('Slot foto baru ditambahkan di urutan #1.');
    setTimeout(() => {
      document.getElementById(`gallery-item-${newId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
  };

  const addVideoSlot = () => {
    if (!preorderConfig) return;
    const newId = `vid-${Date.now()}`;
    setPreorderConfig({
      ...preorderConfig,
      gallery: [
        {
          id: newId,
          type: 'video',
          title: `Video ${selectedProduct?.name || 'Produk'}`,
          caption: 'Video detail produk WhereIsIt.',
          src: '',
          highlightBadge: 'Video Produk',
          videoFormat: 'auto',
          aspectRatio: 'auto',
          isTodo: false,
        },
        ...preorderConfig.gallery,
      ],
    });
    showSuccess('Slot video baru ditambahkan di urutan #1. Silakan upload file video atau tempel URL.');
    setTimeout(() => {
      document.getElementById(`gallery-item-${newId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
  };

  const detectLocalVideoRatio = (file: File): Promise<{ ratio: VideoRatioOption; format: VideoFormatOption }> => {
    return new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.preload = 'metadata';
        const objUrl = URL.createObjectURL(file);
        video.onloadedmetadata = () => {
          URL.revokeObjectURL(objUrl);
          const w = video.videoWidth || 0;
          const h = video.videoHeight || 0;
          if (!w || !h) {
            resolve({ ratio: '9:16', format: 'short' });
            return;
          }
          const r = w / h;
          if (r < 0.7) resolve({ ratio: '9:16', format: 'short' });
          else if (r < 0.92) resolve({ ratio: '4:5', format: 'short' });
          else if (r <= 1.15) resolve({ ratio: '1:1', format: 'auto' });
          else resolve({ ratio: '16:9', format: 'full' });
        };
        video.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve({ ratio: 'auto', format: 'auto' });
        };
        video.src = objUrl;
      } catch {
        resolve({ ratio: 'auto', format: 'auto' });
      }
    });
  };

  const handleDirectVideoUpload = async (itemId: string, file: File) => {
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      showError('Format file harus video (MP4, WebM, atau MOV).');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      showError('Ukuran video maksimal 50MB.');
      return;
    }

    setUploadingVideoId(itemId);
    try {
      const detected = await detectLocalVideoRatio(file);
      const signRes = await fetch('/api/upload/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || 'video/mp4',
          fileSize: file.size,
        }),
      });
      const signJson = await signRes.json();
      if (!signRes.ok || !signJson.success || !signJson.signedUrl) {
        throw new Error(signJson.error || 'Gagal menyiapkan upload video ke Supabase.');
      }

      const putRes = await fetch(signJson.signedUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type || 'video/mp4',
        },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error(`Upload ke storage gagal (HTTP ${putRes.status}).`);
      }

      updateGalleryItem(itemId, {
        src: signJson.publicUrl,
        isTodo: false,
        todoLabel: undefined,
        aspectRatio: detected.ratio,
        videoFormat: detected.format,
      });
      showSuccess(`Video berhasil diunggah! (${(file.size / (1024 * 1024)).toFixed(1)} MB • ${detected.ratio}) — jangan lupa klik Simpan Perubahan.`);
    } catch (err: any) {
      showError(err?.message || 'Gagal mengunggah video.');
    } finally {
      setUploadingVideoId(null);
    }
  };

  const detectYouTubeMeta = async (item: StravaGalleryMediaItem) => {
    const rawUrl = item.src.trim();
    if (!rawUrl) return;
    const quick = parseYouTubeUrl(rawUrl);
    if (!quick.isYouTube) {
      updateGalleryItem(item.id, { src: rawUrl, isTodo: false });
      return;
    }

    setDetectingId(item.id);
    try {
      const res = await fetch(`/api/media/youtube-meta?url=${encodeURIComponent(rawUrl)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const meta = json.data;
        updateGalleryItem(item.id, {
          src: rawUrl,
          title: item.isTodo ? meta.title || item.title : item.title,
          thumbnailUrl: meta.thumbnailUrl,
          videoFormat: meta.detectedFormat,
          aspectRatio: meta.detectedRatio,
          isTodo: false,
          todoLabel: undefined,
        });
        showSuccess(`YouTube terdeteksi (${meta.detectedRatio})`);
      }
    } catch {
      updateGalleryItem(item.id, {
        src: rawUrl,
        thumbnailUrl: quick.thumbnailUrl || undefined,
        videoFormat: quick.detectedFormat,
        aspectRatio: quick.detectedRatio,
        isTodo: false,
      });
    } finally {
      setDetectingId(null);
    }
  };

  if (loadingProducts) {
    return (
      <div className="py-24 text-center">
        <div className="w-8 h-8 border-2 border-[#5C7489] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-[#7A8B99] font-medium">Memuat katalog produk &amp; media...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#ECE6DC]">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
            Katalog Brand WhereIsIt
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14191F] mt-0.5">
            Media &amp; Varian Produk
          </h1>
          <p className="text-sm text-[#556473] mt-1">
            Kelola foto utama, varian harga, dan galeri video untuk setiap produk WhereIsIt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedProduct && isProductPreorder(selectedProduct) && (
            <Link
              href={getProductPreorderUrl(selectedProduct)}
              target="_blank"
              className="h-10 px-4 rounded-full bg-[#EDF3F7] border border-[#C5D5E2] text-xs font-semibold text-[#3E5161] hover:bg-[#5C7489] hover:text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Buka Halaman PO</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}

          <Link
            href="/admin/products"
            className="h-10 px-4 rounded-full bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] inline-flex items-center gap-1.5"
          >
            <Package className="w-3.5 h-3.5 text-[#5C7489]" />
            <span>Semua Produk</span>
          </Link>

          <button
            type="button"
            onClick={isAdvancedPreorder ? handleSavePreorder : handleSaveGeneralProduct}
            disabled={saving || !selectedProduct}
            className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs disabled:opacity-40"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
          </button>
        </div>
      </div>

      {/* Product Switcher Bar (Brand-wide Multi-Product Selector) */}
      <div className="bg-white rounded-3xl border border-[#ECE6DC] p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#5C7489]" />
            <h2 className="text-sm font-bold text-[#14191F]">
              Pilih Produk yang Ingin Dikelola ({products.length} Produk)
            </h2>
          </div>

          <Link
            href="/admin/products"
            className="text-xs font-semibold text-[#5C7489] hover:text-[#14191F] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Produk Baru di Katalog</span>
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          {products.map((p) => {
            const isSelected = p.id === selectedProduct?.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProductId(p.id)}
                className={`px-4 py-2.5 rounded-2xl border text-left transition-all flex items-center gap-2.5 ${
                  isSelected
                    ? 'bg-[#14191F] text-white border-[#14191F] shadow-xs'
                    : 'bg-[#FAF8F5] text-[#14191F] border-[#E8E2D7] hover:border-[#8BA1B4]'
                }`}
              >
                <span className="text-xs font-semibold">{p.name}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    isSelected
                      ? 'bg-white/15 text-[#D5E1E9]'
                      : 'bg-white text-[#556473] border border-[#E8E2D7]'
                  }`}
                >
                  {p.category}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* MODE A: MULTI-VARIANT PRE-ORDER PRODUCT (Hero + Variants + Video) */}
      {/* ================================================================= */}
      {isAdvancedPreorder && preorderConfig ? (
        <div className="space-y-8">
          {/* Section 1: Hero & Variants */}
          <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0EBE3] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#14191F]">
                  1. Foto Utama &amp; Varian — {selectedProduct?.name || 'Keychain Strava 3D'} (
                  {activeVariations.length} Varian)
                </h2>
                <p className="text-xs text-[#556473] mt-0.5">
                  Atur foto hero, harga, dan varian produk yang tampil di halaman checkout pembeli.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetPreorderDefault}
                  className="h-9 px-3.5 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#556473] hover:bg-[#FAF8F5] inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingVar(null);
                    setIsVarModalOpen(true);
                  }}
                  className="h-9 px-4 rounded-xl bg-[#14191F] text-white text-xs font-semibold hover:bg-[#5C7489] transition-colors inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Varian</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Hero Showcase */}
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D7] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#14191F] text-white mb-2">
                    Foto Utama
                  </span>
                  <p className="text-xs text-[#6C7E8E] mb-2">Visual utama pada halaman produk</p>
                </div>
                <ImageUploadWithCompress
                  label="Foto Utama Hero"
                  value={preorderConfig.heroImage}
                  onChange={(url) => setPreorderConfig({ ...preorderConfig, heroImage: url })}
                  aspectRatio="square"
                  compressionOptions={{
                    maxWidth: 1200,
                    maxHeight: 1200,
                    quality: 0.82,
                    preserveAlpha: false,
                  }}
                />
              </div>

              {/* Variants */}
              {activeVariations.map((v) => (
                <div
                  key={v.id}
                  className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D7] space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EDF3F7] text-[#3E5161]">
                        {v.badge || 'Varian'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVar(v);
                            setIsVarModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-[#556473] hover:text-[#14191F] hover:bg-white transition-colors"
                          title="Edit Detail Varian"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {activeVariations.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteVariation(v.id)}
                            className="p-1.5 rounded-lg text-[#556473] hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Hapus Varian"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <ImageUploadWithCompress
                      label={`Foto: ${v.name}`}
                      value={preorderConfig.variationImages?.[v.id] ?? v.image ?? ''}
                      onChange={(url) => {
                        const updatedConf = {
                          ...preorderConfig,
                          variationImages: {
                            ...(preorderConfig.variationImages || {}),
                            [v.id]: url,
                          },
                        };
                        setPreorderConfig(updatedConf);
                        autoPersistPreorder(updatedConf, `Foto varian "${v.name}" diperbarui`);
                      }}
                      aspectRatio="square"
                      compressionOptions={{
                        maxWidth: 1000,
                        maxHeight: 1000,
                        quality: 0.82,
                        preserveAlpha: false,
                      }}
                    />

                    <div>
                      <h4 className="font-bold text-sm text-[#14191F] line-clamp-1">{v.name}</h4>
                      <p className="text-[11px] text-[#7A8B99] font-mono">{v.id}</p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#ECE6DC] space-y-1">
                    <label className="block text-[11px] font-semibold text-[#556473]">
                      Harga (IDR)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#7A8B99]">
                        Rp
                      </span>
                      <input
                        type="number"
                        value={preorderConfig.variationPrices?.[v.id] ?? v.price}
                        onChange={(e) =>
                          setPreorderConfig({
                            ...preorderConfig,
                            variationPrices: {
                              ...(preorderConfig.variationPrices || {}),
                              [v.id]: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full h-9 pl-9 pr-3 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold text-[#14191F]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Gallery Photos & YouTube Videos */}
          <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0EBE3] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#14191F]">
                  2. Galeri Foto &amp; Video Produk
                </h2>
                <p className="text-xs text-[#556473] mt-0.5">
                  Mendukung upload foto (auto-compress WebP), upload video langsung (MP4/WebM/MOV), atau link YouTube.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={addImageSlot}
                  className="h-9 px-3.5 rounded-xl bg-[#FAF8F5] hover:bg-[#ECE6DC] border border-[#DDD5C7] text-xs font-semibold text-[#14191F] inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Foto</span>
                </button>
                <button
                  type="button"
                  onClick={addVideoSlot}
                  className="h-9 px-3.5 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <PlayCircle className="w-3.5 h-3.5 text-[#8BA1B4]" />
                  <span>Tambah Video</span>
                </button>
              </div>
            </div>

            <div className="space-y-5">
              {preorderConfig.gallery.map((item, idx) => {
                const yt = item.type === 'video' ? parseYouTubeUrl(item.src) : null;
                const effectiveRatio = resolveEffectiveAspectRatio(item);
                const stageClass = getGalleryStageContainerClass(effectiveRatio);

                return (
                  <div
                    key={item.id}
                    id={`gallery-item-${item.id}`}
                    className="p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E2D7] space-y-4 scroll-mt-24"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8E2D7]">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full text-xs font-mono font-semibold bg-[#14191F] text-white">
                          #{idx + 1}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-[#DDD5C7] text-[#3E5161]">
                          {item.type === 'video' ? (
                            <>
                              <Video className="w-3.5 h-3.5 text-[#5C7489]" />
                              <span>Video ({effectiveRatio})</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="w-3.5 h-3.5 text-[#5C7489]" />
                              <span>Foto ({effectiveRatio})</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveGalleryItem(idx, -1)}
                          disabled={idx === 0}
                          className="p-2 rounded-lg bg-white border border-[#DDD5C7] text-[#44505C] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveGalleryItem(idx, 1)}
                          disabled={idx === preorderConfig.gallery.length - 1}
                          className="p-2 rounded-lg bg-white border border-[#DDD5C7] text-[#44505C] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeGalleryItem(item.id)}
                          className="p-2 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      <div className="lg:col-span-7 space-y-4 text-xs">
                        {item.type === 'image' ? (
                          <ImageUploadWithCompress
                            label="Upload Foto Baru (Auto-Compress WebP)"
                            value={item.src}
                            onChange={(url) =>
                              updateGalleryItem(item.id, { src: url, isTodo: false })
                            }
                            aspectRatio="auto"
                            compressionOptions={{
                              maxWidth: 1400,
                              maxHeight: 1400,
                              quality: 0.82,
                              preserveAlpha: false,
                            }}
                          />
                        ) : (
                          <div className="space-y-4 p-4 rounded-2xl bg-white border border-[#DDD5C7]">
                            {/* Direct Video File Upload (MP4 / WebM / MOV - No YouTube needed!) */}
                            <div className="space-y-2">
                              <label className="block font-semibold text-[#14191F]">
                                Upload Video Langsung (MP4 / WebM / MOV — Tanpa YouTube)
                              </label>
                              <label className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-xl border-2 border-dashed border-[#DDD5C7] hover:border-[#5C7489] bg-[#FAF8F5] cursor-pointer transition-colors">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-9 h-9 rounded-xl bg-white border border-[#ECE6DC] flex items-center justify-center text-[#5C7489] shrink-0">
                                    {uploadingVideoId === item.id ? (
                                      <RefreshCw className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Upload className="w-4 h-4" />
                                    )}
                                  </div>
                                  <div className="text-left">
                                    <p className="text-xs font-bold text-[#14191F]">
                                      {uploadingVideoId === item.id
                                        ? 'Mengunggah video ke Supabase Storage...'
                                        : 'Pilih File Video dari Perangkat'}
                                    </p>
                                    <p className="text-[11px] text-[#7A8B99]">
                                      Format MP4, WebM, atau MOV (maks. 50MB • rasio terdeteksi otomatis)
                                    </p>
                                  </div>
                                </div>
                                <span className="px-3.5 py-1.5 rounded-full bg-[#14191F] text-white text-[11px] font-semibold shrink-0">
                                  {uploadingVideoId === item.id ? 'Uploading...' : 'Pilih Video'}
                                </span>
                                <input
                                  type="file"
                                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                                  disabled={uploadingVideoId === item.id}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleDirectVideoUpload(item.id, file);
                                    e.target.value = '';
                                  }}
                                  className="hidden"
                                />
                              </label>
                            </div>

                            <div className="relative flex items-center py-0.5">
                              <div className="flex-grow border-t border-[#ECE6DC]" />
                              <span className="mx-3 text-[10px] font-semibold uppercase tracking-wider text-[#8E9FAA]">
                                atau tempel link YouTube / URL MP4
                              </span>
                              <div className="flex-grow border-t border-[#ECE6DC]" />
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="url"
                                placeholder="https://...mp4 atau https://youtube.com/shorts/..."
                                value={item.isTodo ? '' : item.src}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const parsed = parseYouTubeUrl(val);
                                  updateGalleryItem(item.id, {
                                    src: val,
                                    isTodo: !val.trim(),
                                    ...(parsed.isYouTube
                                      ? {
                                          thumbnailUrl: parsed.thumbnailUrl || undefined,
                                          videoFormat: parsed.detectedFormat,
                                          aspectRatio: parsed.detectedRatio,
                                        }
                                      : {}),
                                  });
                                }}
                                className="w-full sm:flex-1 min-h-10 h-10 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => detectYouTubeMeta(item)}
                                disabled={detectingId === item.id || !item.src}
                                className="h-10 px-4 rounded-xl bg-[#EDF3F7] hover:bg-[#DCE7F0] text-[#3E5161] font-semibold text-xs inline-flex items-center justify-center gap-1.5 border border-[#C5D5E2] disabled:opacity-50"
                              >
                                <Wand2 className="w-3.5 h-3.5" />
                                <span>{detectingId === item.id ? '...' : 'Deteksi'}</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <select
                                value={item.videoFormat || 'auto'}
                                onChange={(e) => {
                                  const fmt = e.target.value as VideoFormatOption;
                                  updateGalleryItem(item.id, {
                                    videoFormat: fmt,
                                    aspectRatio:
                                      fmt === 'short' ? '9:16' : fmt === 'full' ? '16:9' : 'auto',
                                  });
                                }}
                                className="h-9 px-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-medium"
                              >
                                <option value="auto">Auto Deteksi</option>
                                <option value="short">Vertikal / Reels (9:16)</option>
                                <option value="full">Landscape (16:9)</option>
                              </select>

                              <select
                                value={item.aspectRatio || 'auto'}
                                onChange={(e) =>
                                  updateGalleryItem(item.id, {
                                    aspectRatio: e.target.value as VideoRatioOption,
                                  })
                                }
                                className="h-9 px-3 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-medium"
                              >
                                <option value="auto">Rasio Auto</option>
                                <option value="9:16">9:16 Portrait</option>
                                <option value="16:9">16:9 Landscape</option>
                                <option value="4:5">4:5 Vertical</option>
                                <option value="1:1">1:1 Square</option>
                              </select>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            placeholder="Judul tampilan"
                            value={item.title}
                            onChange={(e) => updateGalleryItem(item.id, { title: e.target.value })}
                            className="h-10 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Badge label"
                            value={
                              item.type === 'video' ? item.highlightBadge || '' : item.badge || ''
                            }
                            onChange={(e) =>
                              item.type === 'video'
                                ? updateGalleryItem(item.id, { highlightBadge: e.target.value })
                                : updateGalleryItem(item.id, { badge: e.target.value })
                            }
                            className="h-10 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                          />
                          <textarea
                            rows={2}
                            placeholder="Deskripsi singkat"
                            value={item.caption}
                            onChange={(e) =>
                              updateGalleryItem(item.id, { caption: e.target.value })
                            }
                            className="sm:col-span-2 px-3.5 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-5 bg-[#14191F] rounded-2xl p-4 border border-[#26333E] text-white space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[#8BA1B4] font-mono">
                          <span>PREVIEW</span>
                          <span className="px-2 py-0.5 rounded bg-[#5C7489] text-white font-semibold">
                            {effectiveRatio}
                          </span>
                        </div>
                        <div className="w-full flex items-center justify-center py-2">
                          {item.type === 'image' ? (
                            item.src ? (
                              <div className="relative aspect-square w-full max-w-[240px] rounded-xl overflow-hidden bg-black/40">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.src}
                                  alt={item.title}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="aspect-square w-full max-w-[240px] rounded-xl border border-dashed border-white/20 flex items-center justify-center text-xs text-[#8E9FAA]">
                                Belum ada gambar
                              </div>
                            )
                          ) : yt?.embedUrl && !item.isTodo ? (
                            <div
                              className={`${stageClass} max-h-[300px] rounded-xl overflow-hidden bg-black`}
                            >
                              <iframe
                                src={yt.embedUrl}
                                title={item.title}
                                className="w-full h-full"
                                allowFullScreen
                              />
                            </div>
                          ) : item.src && !item.isTodo ? (
                            <div
                              className={`${stageClass} max-h-[300px] rounded-xl overflow-hidden bg-black`}
                            >
                              <video
                                src={item.src}
                                controls
                                playsInline
                                className="w-full h-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="aspect-video w-full rounded-xl border border-dashed border-white/20 flex flex-col items-center justify-center text-center p-4 text-xs text-[#8E9FAA]">
                              <PlayCircle className="w-7 h-7 text-[#8BA1B4] mb-2" />
                              <span>Upload file video (MP4/WebM) atau tempel URL untuk preview</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Transaction Form Builder */}
          <TransactionFormBuilder
            value={resolveTransactionFormConfig(preorderConfig.transactionForm)}
            onChange={(nextForm) =>
              setPreorderConfig({
                ...preorderConfig,
                transactionForm: nextForm,
              })
            }
          />

          <StravaVariationModal
            isOpen={isVarModalOpen}
            onClose={() => setIsVarModalOpen(false)}
            variation={editingVar}
            onSave={handleSaveVariationModal}
          />
        </div>
      ) : selectedProduct ? (
        /* ================================================================= */
        /* MODE B: GENERAL CATALOG PRODUCT (ANY OTHER WHEREISIT PRODUCT)     */
        /* ================================================================= */
        <div className="space-y-8">
          {/* Price, Stock & Variants/Options */}
          <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0EBE3] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#14191F]">
                  1. Harga, Stok &amp; Varian — {selectedProduct.name}
                </h2>
                <p className="text-xs text-[#556473] mt-0.5">
                  Kategori: {selectedProduct.category} · Slug: /{selectedProduct.slug}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#EDF3F7] text-[#3E5161]">
                {formatRupiah(editPrice)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Harga Produk (IDR)
                </label>
                <input
                  type="number"
                  value={editPrice}
                  onChange={(e) => setEditPrice(Number(e.target.value))}
                  className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Stok Tersedia
                </label>
                <input
                  type="number"
                  value={editStock}
                  onChange={(e) => setEditStock(Number(e.target.value))}
                  className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-bold"
                />
              </div>
            </div>

            {/* Variants / Finish Options */}
            <div className="space-y-3 pt-2 border-t border-[#F0EBE3]">
              <label className="block text-xs font-semibold text-[#44505C]">
                Daftar Varian / Opsi Warna &amp; Ukuran
              </label>

              <div className="flex flex-wrap gap-2">
                {editOptions.map((opt) => (
                  <span
                    key={opt}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-semibold text-[#14191F]"
                  >
                    <span>{opt}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveGeneralOption(opt)}
                      className="text-[#7A8B99] hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex gap-2 max-w-md">
                <input
                  type="text"
                  value={newOptionInput}
                  onChange={(e) => setNewOptionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddGeneralOption();
                    }
                  }}
                  placeholder="Contoh: Matte Black / Ukuran L / Edisi LED..."
                  className="flex-1 h-10 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddGeneralOption}
                  className="h-10 px-4 rounded-xl bg-[#14191F] text-white text-xs font-semibold hover:bg-[#5C7489]"
                >
                  Tambah
                </button>
              </div>
            </div>
          </div>

          {/* General Product Photo Gallery */}
          <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
            <div className="flex items-center justify-between border-b border-[#F0EBE3] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#14191F]">
                  2. Galeri Foto Produk ({editImages.length} Foto)
                </h2>
                <p className="text-xs text-[#556473] mt-0.5">
                  Foto urutan pertama otomatis menjadi foto sampul utama di katalog.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddGeneralImage}
                className="h-9 px-4 rounded-xl bg-[#14191F] text-white text-xs font-semibold hover:bg-[#5C7489] inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Slot Foto</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {editImages.map((imgUrl, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D7] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        idx === 0
                          ? 'bg-[#14191F] text-white'
                          : 'bg-white border border-[#DDD5C7] text-[#556473]'
                      }`}
                    >
                      {idx === 0 ? 'Foto Utama' : `Foto #${idx + 1}`}
                    </span>

                    <div className="flex items-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSetGeneralCover(idx)}
                          className="p-1.5 rounded-lg bg-white border border-[#DDD5C7] text-amber-600 hover:bg-amber-50"
                          title="Jadikan Foto Utama"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveGeneralImage(idx)}
                        className="p-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50"
                        title="Hapus Foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <ImageUploadWithCompress
                    label={`Upload Foto #${idx + 1}`}
                    value={imgUrl}
                    onChange={(url) => handleUpdateGeneralImage(idx, url)}
                    aspectRatio="square"
                    compressionOptions={{
                      maxWidth: 1200,
                      maxHeight: 1200,
                      quality: 0.82,
                      preserveAlpha: false,
                    }}
                  />
                </div>
              ))}

              {editImages.length === 0 && (
                <div className="sm:col-span-2 lg:col-span-3 py-12 text-center text-xs text-[#7A8B99] border border-dashed border-[#DDD5C7] rounded-2xl">
                  Belum ada foto produk. Klik &ldquo;Tambah Slot Foto&rdquo; untuk mengunggah foto baru.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-[#ECE6DC] p-12 text-center shadow-2xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F7F6F2] text-[#5C7489] flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-base font-bold text-[#14191F]">
              Belum Ada Produk di Katalog
            </h3>
            <p className="text-xs text-[#6C7E8E] leading-relaxed">
              Tambahkan produk terlebih dahulu di menu <strong>Semua Produk</strong>. Setelah produk dibuat, Anda bisa mengatur foto, varian, dan galeri medianya di halaman ini.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/admin/products"
              className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Produk Baru</span>
            </Link>
          </div>
        </div>
      )}
      {/* Floating Action Bar (Always accessible while scrolling) */}
      {selectedProduct && (
        <div className="sticky bottom-4 z-30 flex justify-end pointer-events-none">
          <div className="pointer-events-auto inline-flex flex-wrap items-center gap-2 p-2 pl-3 rounded-full bg-white/95 backdrop-blur-md border border-[#DDD5C7] shadow-xl">
            {isProductPreorder(selectedProduct) && (
              <Link
                href={getProductPreorderUrl(selectedProduct)}
                target="_blank"
                className="h-9 px-3.5 rounded-full bg-[#EDF3F7] border border-[#C5D5E2] text-xs font-semibold text-[#3E5161] hover:bg-[#5C7489] hover:text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Buka Halaman PO</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            )}

            <Link
              href="/admin/products"
              className="h-9 px-3.5 rounded-full bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#ECE6DC] inline-flex items-center gap-1.5 transition-colors"
            >
              <Package className="w-3.5 h-3.5 text-[#5C7489]" />
              <span className="hidden sm:inline">Semua Produk</span>
            </Link>

            <button
              type="button"
              onClick={isAdvancedPreorder ? handleSavePreorder : handleSaveGeneralProduct}
              disabled={saving}
              className="h-9 px-5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs transition-colors disabled:opacity-40"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductMediaManagerPage() {
  return (
    <Suspense
      fallback={
        <div className="py-24 text-center text-sm text-[#7A8B99]">
          Memuat pengelola media &amp; varian produk...
        </div>
      }
    >
      <ProductMediaManagerContent />
    </Suspense>
  );
}
