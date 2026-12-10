'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Upload, X, Sparkles, RefreshCw, Crop, ClipboardPaste, ZoomIn, ExternalLink } from 'lucide-react';
import { compressImage, CompressionOptions, CompressionResult } from '@/lib/imageCompression';
import ImageCropModal, { CropRatioPreset } from '@/components/ui/ImageCropModal';

interface ImageUploadWithCompressProps {
  value?: string;
  onChange: (url: string) => void;
  label?: string;
  helperText?: string;
  compressionOptions?: CompressionOptions;
  aspectRatio?: 'square' | 'video' | 'wide' | 'auto';
  cropPreset?: CropRatioPreset;
  disableCrop?: boolean;
  /** Open crop editor with the whole image visible (no cutting) – for logos & favicons */
  fitByDefault?: boolean;
  /** Listen to Ctrl+V / Cmd+V globally while mounted (great for modals & single-uploader forms) */
  enableGlobalPaste?: boolean;
  accept?: string;
  className?: string;
}

function resolveDefaultCropPreset(
  aspectRatio: 'square' | 'video' | 'wide' | 'auto',
  explicitPreset?: CropRatioPreset
): CropRatioPreset {
  if (explicitPreset) return explicitPreset;
  if (aspectRatio === 'square') return '1:1';
  if (aspectRatio === 'video' || aspectRatio === 'wide') return '16:9';
  return 'original';
}

export default function ImageUploadWithCompress({
  value,
  onChange,
  label = 'Upload Image',
  helperText = 'PNG, JPG, WebP up to 10MB (auto-compressed & crop on select)',
  compressionOptions,
  aspectRatio = 'auto',
  cropPreset,
  disableCrop = false,
  fitByDefault = false,
  enableGlobalPaste = false,
  accept = 'image/png,image/jpeg,image/webp,image/svg+xml',
  className = '',
}: ImageUploadWithCompressProps) {
  const [compressing, setCompressing] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [stats, setStats] = useState<{
    original: string;
    compressed: string;
    saved: number;
    dimensions: string;
    format: string;
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Crop modal state
  const [cropOpen, setCropOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState('');
  const [pendingRawFile, setPendingRawFile] = useState<File | null>(null);
  const [pendingObjectUrl, setPendingObjectUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!previewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewOpen]);

  useEffect(() => {
    return () => {
      if (pendingObjectUrl) URL.revokeObjectURL(pendingObjectUrl);
    };
  }, [pendingObjectUrl]);

  const closeCropModal = () => {
    setCropOpen(false);
    setCropSrc('');
    setPendingRawFile(null);
    if (pendingObjectUrl) {
      URL.revokeObjectURL(pendingObjectUrl);
      setPendingObjectUrl(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const compressAndUploadFile = async (file: File, originalSizeOverride?: number) => {
    setCompressing(true);
    setStats(null);

    try {
      const result: CompressionResult = await compressImage(file, compressionOptions);
      const origSize = originalSizeOverride || result.originalSize;
      const savedPct = Math.max(
        0,
        Math.round(((origSize - result.compressedSize) / Math.max(1, origSize)) * 100)
      );

      setStats({
        original:
          origSize >= 1024 * 1024
            ? `${(origSize / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.round(origSize / 1024)} KB`,
        compressed: result.compressedSizeFormatted,
        saved: savedPct,
        dimensions: result.width && result.height ? `${result.width}x${result.height}` : 'SVG/ICO',
        format:
          result.file.type === 'image/webp'
            ? 'WebP'
            : result.file.type.replace('image/', '').toUpperCase(),
      });

      let finalUrl = result.dataUrl;
      try {
        const formData = new FormData();
        formData.append('file', result.file);
        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });
        if (uploadRes.ok) {
          const uploadJson = await uploadRes.json();
          if (uploadJson.success && uploadJson.url) {
            finalUrl = uploadJson.url;
          }
        }
      } catch (uploadErr) {
        console.warn('Upload endpoint fallback to compressed dataUrl:', uploadErr);
      }

      onChange(finalUrl);
    } catch (err) {
      console.error('Image compression failed:', err);
      alert('Gagal memproses dan mengompresi gambar');
    } finally {
      setCompressing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSelectedFile = (file: File) => {
    const isIco = file.name.toLowerCase().endsWith('.ico');
    const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

    if (!file.type.startsWith('image/') && !isIco) {
      alert('Silakan pilih file gambar yang valid (PNG, JPG, WebP, SVG, atau ICO)');
      return;
    }

    // SVG & ICO skip raster crop modal and upload directly
    if (disableCrop || isSvg || isIco) {
      compressAndUploadFile(file);
      return;
    }

    if (pendingObjectUrl) URL.revokeObjectURL(pendingObjectUrl);
    const objUrl = URL.createObjectURL(file);
    setPendingObjectUrl(objUrl);
    setPendingRawFile(file);
    setCropSrc(objUrl);
    setCropOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
  };

  const extractImageFromClipboardData = useCallback((clipboardData: DataTransfer | null): File | null => {
    if (!clipboardData) return null;
    const items = Array.from(clipboardData.items || []);
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          const ext = item.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
          return new File([blob], `clipboard-${Date.now()}.${ext}`, { type: item.type });
        }
      }
    }
    const files = Array.from(clipboardData.files || []);
    const imgFile = files.find((f) => f.type.startsWith('image/'));
    return imgFile || null;
  }, []);

  const handleReactPaste = (e: React.ClipboardEvent) => {
    const file = extractImageFromClipboardData(e.clipboardData);
    if (file) {
      e.preventDefault();
      setPasteNotice(null);
      handleSelectedFile(file);
    }
  };

  const handlePasteFromClipboardButton = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setPasteNotice(null);
    if (typeof navigator === 'undefined' || !navigator.clipboard?.read) {
      setPasteNotice('Browser belum mendukung tombol paste otomatis — cukup tekan Ctrl+V / Cmd+V langsung.');
      return;
    }
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
          const file = new File([blob], `clipboard-${Date.now()}.${ext}`, { type: imageType });
          handleSelectedFile(file);
          return;
        }
      }
      setPasteNotice('Tidak ada gambar di clipboard. Copy gambar/screenshot dulu (atau Copy as PNG dari Figma), lalu paste.');
    } catch {
      setPasteNotice('Izin clipboard ditolak browser. Cukup tekan Ctrl+V / Cmd+V langsung di halaman ini.');
    }
  };

  const handleSelectedFileRef = useRef(handleSelectedFile);
  handleSelectedFileRef.current = handleSelectedFile;

  useEffect(() => {
    if (!enableGlobalPaste) return;
    const onWindowPaste = (e: ClipboardEvent) => {
      const file = extractImageFromClipboardData(e.clipboardData);
      if (file) {
        e.preventDefault();
        setPasteNotice(null);
        handleSelectedFileRef.current(file);
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [enableGlobalPaste, extractImageFromClipboardData]);

  const handleOpenRecrop = () => {
    if (!value) return;
    setPendingRawFile(null);
    setCropSrc(value);
    setCropOpen(true);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setStats(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const aspectClass = {
    square: 'aspect-square',
    video: 'aspect-video',
    wide: 'aspect-[16/9]',
    auto: 'min-h-[160px]',
  }[aspectRatio];

  const canRecropCurrent =
    Boolean(value) &&
    !disableCrop &&
    !value!.toLowerCase().endsWith('.svg') &&
    !value!.toLowerCase().endsWith('.ico') &&
    !value!.startsWith('data:image/svg');

  return (
    <div className={`space-y-2 ${className}`} onPaste={handleReactPaste}>
      {label && <label className="block text-xs font-bold text-[#44505C]">{label}</label>}

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept={accept}
        className="hidden"
      />

      {value ? (
        <div className="relative group rounded-2xl overflow-hidden border border-[#DDD5C7] bg-[#FAF8F5] p-2 flex flex-col items-center">
          <div
            onClick={() => !compressing && setPreviewOpen(true)}
            title="Klik untuk memperbesar preview gambar"
            className={`relative group/img cursor-zoom-in w-full ${aspectClass} max-h-56 rounded-xl overflow-hidden bg-[#ECE6DC]/50 flex items-center justify-center`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Uploaded Preview"
              className="w-full h-full object-contain transition-transform duration-200 group-hover/img:scale-[1.01]"
            />
            {!compressing && (
              <div className="pointer-events-none absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold flex items-center gap-1 opacity-85 group-hover/img:opacity-100 transition-opacity shadow-xs">
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Perbesar</span>
              </div>
            )}
            {compressing && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-5 h-5 text-[#5C7489] animate-spin" />
                <span className="text-[11px] font-semibold text-[#14191F]">
                  Mengompresi &amp; mengunggah...
                </span>
              </div>
            )}
          </div>

          {/* Action bar */}
          <div className="mt-2.5 w-full flex flex-wrap items-center justify-between gap-2 text-xs px-1.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[#5C7489] hover:text-[#14191F] font-semibold flex items-center gap-1 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ganti</span>
              </button>

              <button
                type="button"
                onClick={handlePasteFromClipboardButton}
                className="text-[#5C7489] hover:text-[#14191F] font-semibold flex items-center gap-1 transition-colors"
                title="Paste gambar dari clipboard (Ctrl+V)"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste</span>
              </button>

              {canRecropCurrent && (
                <button
                  type="button"
                  onClick={handleOpenRecrop}
                  className="text-[#14191F] hover:text-[#5C7489] font-semibold flex items-center gap-1 transition-colors"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Crop / Posisi</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleClear}
              className="text-red-500 hover:text-red-700 font-semibold flex items-center gap-1 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Hapus</span>
            </button>
          </div>

          {/* Auto-compress info badge */}
          {stats && (
            <div className="mt-2 w-full p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex flex-wrap items-center justify-between gap-2 font-medium">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  Auto-Compressed ({stats.format} • {stats.dimensions})
                </span>
              </span>
              <span>
                {stats.original} → <strong className="font-mono">{stats.compressed}</strong> (
                {stats.saved}% hemat)
              </span>
            </div>
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-200 flex flex-col items-center justify-center ${
            dragOver
              ? 'border-[#5C7489] bg-[#EDF3F7]'
              : 'border-[#DDD5C7] bg-[#FAF8F5] hover:bg-[#F4EFEA] hover:border-[#8BA1B4]'
          }`}
        >
          {compressing ? (
            <div className="py-4 flex flex-col items-center space-y-2">
              <RefreshCw className="w-6 h-6 text-[#5C7489] animate-spin" />
              <p className="text-xs font-semibold text-[#14191F]">
                Mengompresi &amp; mengunggah gambar...
              </p>
            </div>
          ) : (
            <>
              <div className="p-3 rounded-2xl bg-white shadow-xs border border-[#ECE6DC] text-[#5C7489] mb-3">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-[#14191F]">
                Klik, seret, atau tekan <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#DDD5C7] font-mono text-[10px]">Ctrl+V</kbd> untuk upload
              </p>
              <p className="text-[11px] text-[#7A8B99] mt-1">{helperText}</p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteFromClipboardButton}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#14191F] hover:text-white border border-[#DDD5C7] text-[11px] font-bold text-[#14191F] shadow-2xs transition-colors"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste dari Clipboard</span>
                </button>
                <span className="inline-flex items-center gap-1 text-[10px] text-[#5C7489] font-semibold bg-[#EDF3F7] px-2.5 py-1 rounded-full border border-[#D5E1E9]">
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-Compress Aktif</span>
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {pasteNotice && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {pasteNotice}
        </p>
      )}

      {/* Fullscreen Lightbox Preview Modal */}
      {previewOpen && value && (
        <div
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="w-full max-w-5xl flex items-center justify-between gap-3 mb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs sm:text-sm font-semibold text-white/90">
              Preview Gambar
            </span>
            <div className="flex items-center gap-2">
              <a
                href={value}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Tab Baru</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
                aria-label="Tutup preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className="relative max-w-[92vw] max-h-[84vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Preview Penuh"
              className="max-w-full max-h-[84vh] object-contain rounded-2xl shadow-2xl bg-[#14191F]"
            />
          </div>
        </div>
      )}

      {/* Interactive Crop & Reposition Modal */}
      <ImageCropModal
        isOpen={cropOpen}
        imageSrc={cropSrc}
        fileName={pendingRawFile?.name || 'image.webp'}
        initialPreset={resolveDefaultCropPreset(aspectRatio, cropPreset)}
        initialFit={fitByDefault}
        compressionOptions={compressionOptions}
        onCancel={closeCropModal}
        onSkipCrop={
          pendingRawFile
            ? () => {
                const raw = pendingRawFile;
                closeCropModal();
                compressAndUploadFile(raw);
              }
            : undefined
        }
        onConfirm={(croppedFile) => {
          const origSize = pendingRawFile?.size;
          closeCropModal();
          compressAndUploadFile(croppedFile, origSize);
        }}
      />
    </div>
  );
}
