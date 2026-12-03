'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, Crop, Check, Move, Maximize } from 'lucide-react';
import { CompressionOptions } from '@/lib/imageCompression';

export type CropRatioPreset = '1:1' | '4:3' | '16:9' | '4:5' | '3:1' | 'original';

interface ImageCropModalProps {
  isOpen: boolean;
  imageSrc: string;
  fileName?: string;
  initialPreset?: CropRatioPreset;
  /** Start with the whole image visible (no cutting) — ideal for logos & favicons */
  initialFit?: boolean;
  compressionOptions?: CompressionOptions;
  onCancel: () => void;
  onSkipCrop?: () => void;
  onConfirm: (croppedFile: File) => void;
}

const RATIO_PRESETS: { id: CropRatioPreset; label: string }[] = [
  { id: 'original', label: 'Asli (Utuh)' },
  { id: '1:1', label: '1:1 Kotak' },
  { id: '4:3', label: '4:3 Kartu' },
  { id: '16:9', label: '16:9 Banner' },
  { id: '3:1', label: '3:1 Logo Lebar' },
  { id: '4:5', label: '4:5 Potret' },
];

function getStageDimensions(preset: CropRatioPreset, imgW: number, imgH: number) {
  switch (preset) {
    case '1:1':
      return { boxW: 300, boxH: 300 };
    case '4:3':
      return { boxW: 340, boxH: 255 };
    case '16:9':
      return { boxW: 368, boxH: 207 };
    case '3:1':
      return { boxW: 372, boxH: 124 };
    case '4:5':
      return { boxW: 264, boxH: 330 };
    case 'original':
    default: {
      if (!imgW || !imgH) return { boxW: 320, boxH: 240 };
      const maxW = 372;
      const maxH = 300;
      const scale = Math.min(maxW / imgW, maxH / imgH);
      return {
        boxW: Math.max(60, Math.round(imgW * scale)),
        boxH: Math.max(60, Math.round(imgH * scale)),
      };
    }
  }
}

export default function ImageCropModal({
  isOpen,
  imageSrc,
  fileName = 'image.webp',
  initialPreset = '1:1',
  initialFit = false,
  compressionOptions,
  onCancel,
  onSkipCrop,
  onConfirm,
}: ImageCropModalProps) {
  const [preset, setPreset] = useState<CropRatioPreset>(initialPreset);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const fitAppliedRef = useRef(false);

  const dragStartRef = useRef({ pointerX: 0, pointerY: 0, startX: 0, startY: 0 });

  useEffect(() => {
    if (!isOpen) return;
    setPreset(initialPreset);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setError('');
    setNaturalSize({ w: 0, h: 0 });
    fitAppliedRef.current = false;
  }, [isOpen, imageSrc, initialPreset]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  const { boxW, boxH } = getStageDimensions(preset, naturalSize.w, naturalSize.h);
  // "cover" scale: image fills the whole frame (may cut edges)
  const baseScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(boxW / naturalSize.w, boxH / naturalSize.h)
      : 1;
  // "contain" scale: whole image visible inside frame (no cutting, may add empty margins)
  const containScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.min(boxW / naturalSize.w, boxH / naturalSize.h)
      : 1;
  const containZoom = baseScale > 0 ? containScale / baseScale : 1;
  const minZoom = Math.min(1, containZoom);

  // Apply "fit whole image" automatically once the image is measured
  useEffect(() => {
    if (!isOpen || !initialFit || fitAppliedRef.current) return;
    if (naturalSize.w > 0 && naturalSize.h > 0) {
      fitAppliedRef.current = true;
      setZoom(containZoom);
      setOffset({ x: 0, y: 0 });
    }
  }, [isOpen, initialFit, naturalSize, containZoom]);

  if (!isOpen || !imageSrc) return null;

  const dispW = naturalSize.w * baseScale * zoom;
  const dispH = naturalSize.h * baseScale * zoom;
  const maxOffsetX = Math.max(0, (dispW - boxW) / 2);
  const maxOffsetY = Math.max(0, (dispH - boxH) / 2);

  const clampOffset = (x: number, y: number, nextZoom = zoom) => {
    const nextDispW = naturalSize.w * baseScale * nextZoom;
    const nextDispH = naturalSize.h * baseScale * nextZoom;
    const maxX = Math.max(0, (nextDispW - boxW) / 2);
    const maxY = Math.max(0, (nextDispH - boxH) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offset.x));
  const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offset.y));

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: clampedX,
      startY: clampedY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleZoomChange = (nextZoom: number) => {
    const safeZoom = Math.max(minZoom, Math.min(3, Number(nextZoom.toFixed(3))));
    setZoom(safeZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, safeZoom));
  };

  const handlePresetChange = (nextPreset: CropRatioPreset) => {
    setPreset(nextPreset);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleFitWhole = () => {
    setZoom(containZoom);
    setOffset({ x: 0, y: 0 });
  };

  const handleApplyCrop = async () => {
    if (!naturalSize.w || !naturalSize.h) return;
    setProcessing(true);
    setError('');

    try {
      const img = new Image();
      if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Gagal memuat gambar untuk dipotong.'));
        img.src = imageSrc;
      });

      const effectiveScale = baseScale * zoom; // on-screen px per natural px
      const targetMaxW = compressionOptions?.maxWidth || 1200;
      const targetMaxH = compressionOptions?.maxHeight || 1200;

      // Output scale factor relative to the on-screen frame; keep original detail but respect max size
      const k = Math.min(1 / effectiveScale, targetMaxW / boxW, targetMaxH / boxH);
      const outW = Math.max(16, Math.round(boxW * k));
      const outH = Math.max(16, Math.round(boxH * k));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia.');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const preserveAlpha = compressionOptions?.preserveAlpha !== false;
      if (preserveAlpha) {
        ctx.clearRect(0, 0, outW, outH);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, outW, outH);
      }

      // Draw the full image at its on-screen position (works for both cropped and "fit whole image" modes)
      const destLeft = ((boxW - dispW) / 2 + clampedX) * k;
      const destTop = ((boxH - dispH) / 2 + clampedY) * k;
      ctx.drawImage(
        img,
        0,
        0,
        naturalSize.w,
        naturalSize.h,
        destLeft,
        destTop,
        dispW * k,
        dispH * k
      );

      const outputMime = compressionOptions?.outputFormat || 'image/webp';
      const outputExt = outputMime === 'image/png' ? '.png' : '.webp';
      const quality = compressionOptions?.quality ?? 0.85;

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), outputMime, quality)
      );

      if (!blob) {
        throw new Error('Gagal menghasilkan gambar hasil crop.');
      }

      const cleanBase = fileName.replace(/\.[^/.]+$/, '') || 'cropped-image';
      const croppedFile = new File([blob], `${cleanBase}${outputExt}`, {
        type: blob.type || outputMime,
        lastModified: Date.now(),
      });

      onConfirm(croppedFile);
    } catch (err: any) {
      setError(
        err?.message?.includes('Tainted') || err?.name === 'SecurityError'
          ? 'Gambar dari domain eksternal tidak bisa di-crop ulang langsung. Silakan klik "Ganti" dan pilih file dari perangkat.'
          : err?.message || 'Gagal memproses crop gambar.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const isFitting = Math.abs(zoom - containZoom) < 0.01 && containZoom < 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop & Reposisi Gambar"
      data-lenis-prevent
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xl bg-white rounded-3xl border border-[#E5DFD4] shadow-2xl overflow-hidden my-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#ECE6DC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EDF3F7] text-[#5C7489] flex items-center justify-center">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#14191F]">Atur Posisi &amp; Crop Gambar</h3>
              <p className="text-[11px] text-[#6C7E8E]">
                Geser gambar, atur zoom &amp; rasio bingkai, atau pilih &ldquo;Muat Utuh&rdquo; agar tidak terpotong.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="w-9 h-9 rounded-full hover:bg-[#FAF8F5] text-[#6C7E8E] hover:text-[#14191F] flex items-center justify-center transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {/* Ratio Selector */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {RATIO_PRESETS.map((r) => {
              const active = preset === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handlePresetChange(r.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    active
                      ? 'bg-[#14191F] text-white shadow-xs'
                      : 'bg-[#FAF8F5] text-[#556473] border border-[#E5DFD4] hover:border-[#8BA1B4]'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          {/* Interactive Stage */}
          <div className="bg-[#14191F] rounded-2xl p-5 flex flex-col items-center justify-center select-none">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                width: boxW,
                height: boxH,
                backgroundImage:
                  'linear-gradient(45deg,#1b222a 25%,transparent 25%),linear-gradient(-45deg,#1b222a 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#1b222a 75%),linear-gradient(-45deg,transparent 75%,#1b222a 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                backgroundColor: '#0D1116',
              }}
              className={`relative overflow-hidden rounded-xl border-2 border-white/80 shadow-lg touch-none ${
                dragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setNaturalSize({
                    w: target.naturalWidth,
                    h: target.naturalHeight,
                  });
                }}
                style={{
                  position: 'absolute',
                  width: dispW || '100%',
                  height: dispH || '100%',
                  left: naturalSize.w ? (boxW - dispW) / 2 + clampedX : 0,
                  top: naturalSize.h ? (boxH - dispH) / 2 + clampedY : 0,
                  maxWidth: 'none',
                  pointerEvents: 'none',
                }}
              />

              {/* Rule-of-thirds subtle guide grid */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
                <div className="border-r border-b border-white/40" />
                <div className="border-r border-b border-white/40" />
                <div className="border-b border-white/40" />
                <div className="border-r border-b border-white/40" />
                <div className="border-r border-b border-white/40" />
                <div className="border-b border-white/40" />
                <div className="border-r border-white/40" />
                <div className="border-r border-white/40" />
                <div />
              </div>
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#8E9FAA]">
              <Move className="w-3.5 h-3.5" />
              <span>Geser gambar di dalam bingkai untuk atur posisi</span>
            </div>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-3 px-1">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.1)}
              className="p-2 rounded-xl bg-[#FAF8F5] border border-[#E5DFD4] text-[#44505C] hover:bg-[#ECE6DC]"
              title="Perkecil"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              min={minZoom}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              className="flex-1 accent-[#5C7489] cursor-pointer"
            />

            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.1)}
              className="p-2 rounded-xl bg-[#FAF8F5] border border-[#E5DFD4] text-[#44505C] hover:bg-[#ECE6DC]"
              title="Perbesar"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <span className="text-xs font-mono font-semibold text-[#44505C] w-12 text-right">
              {Math.round(zoom * 100)}%
            </span>

            <button
              type="button"
              onClick={handleFitWhole}
              className={`p-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                isFitting
                  ? 'bg-[#14191F] text-white border-[#14191F]'
                  : 'bg-[#EDF3F7] border-[#C5D5E2] text-[#3E5161] hover:bg-[#DCE7F0]'
              }`}
              title="Muat gambar utuh (tidak terpotong)"
            >
              <Maximize className="w-4 h-4" />
              <span className="hidden sm:inline">Muat Utuh</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="p-2 rounded-xl bg-[#FAF8F5] border border-[#E5DFD4] text-[#556473] hover:text-[#14191F]"
              title="Reset posisi & zoom"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#FAF8F5] border-t border-[#ECE6DC] flex flex-wrap items-center justify-between gap-2">
          <div>
            {onSkipCrop && (
              <button
                type="button"
                onClick={onSkipCrop}
                disabled={processing}
                className="text-xs font-semibold text-[#5C7489] hover:text-[#14191F] transition-colors"
              >
                Lewati Crop (Gunakan Asli)
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={processing}
              className="h-10 px-4 rounded-full bg-white border border-[#DDD5C7] text-xs font-semibold text-[#556473] hover:bg-[#ECE6DC]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApplyCrop}
              disabled={processing || !naturalSize.w}
              className="h-10 px-6 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{processing ? 'Memproses...' : 'Terapkan & Kompres'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
