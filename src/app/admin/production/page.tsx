'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { 
  Layers, 
  Plus, 
  FileSpreadsheet, 
  Settings, 
  Calendar, 
  Search, 
  RefreshCw, 
  ExternalLink, 
  Copy, 
  Check, 
  ArrowRight, 
  ArrowLeft, 
  CheckCircle2, 
  Clock, 
  Printer, 
  MessageCircle, 
  Filter,
  Inbox,
  AlertCircle,
  X
} from 'lucide-react';
import { StravaPreOrder, ProductionBatch, StravaOrderStatus } from '@/types';
import { SheetImportModal } from '@/components/admin/production/SheetImportModal';
import { ManualOrderModal } from '@/components/admin/production/ManualOrderModal';
import { BatchManagerModal } from '@/components/admin/production/BatchManagerModal';
import { EditProductionCardModal } from '@/components/admin/production/EditProductionCardModal';
import { QueueSettingsModal } from '@/components/admin/production/QueueSettingsModal';
import { useToast } from '@/lib/toastContext';

type KanbanStageKey =
  | 'NEW_ORDER'
  | 'WAITING_APPROVAL'
  | 'SCHEDULED'
  | 'PRINTING'
  | 'QC'
  | 'COMPLETED';

interface ColumnConfig {
  key: KanbanStageKey;
  title: string;
  subtitle: string;
  badgeColor: string;
  borderColor: string;
  nextStatus?: StravaOrderStatus;
  nextLabel?: string;
  prevStatus?: StravaOrderStatus;
}

const COLUMNS: ColumnConfig[] = [
  {
    key: 'NEW_ORDER',
    title: 'Pesanan Baru / Belum Desain',
    subtitle: 'Belum dibuatkan / upload preview 2D',
    badgeColor: 'bg-amber-100 text-amber-800',
    borderColor: 'border-amber-200',
    nextStatus: 'Data Diterima — Menunggu Konfirmasi Desain',
    nextLabel: 'Siap Review →',
  },
  {
    key: 'WAITING_APPROVAL',
    title: 'Menunggu Approval',
    subtitle: 'Preview terkirim, tunggu ACC customer',
    badgeColor: 'bg-sky-100 text-sky-800',
    borderColor: 'border-sky-200',
    nextStatus: 'Desain Dikonfirmasi',
    nextLabel: 'Siap Cetak →',
    prevStatus: 'Proses Desain',
  },
  {
    key: 'SCHEDULED',
    title: 'Terjadwal & Siap Cetak',
    subtitle: 'Desain fix, masuk batch',
    badgeColor: 'bg-blue-100 text-blue-800',
    borderColor: 'border-blue-200',
    nextStatus: 'Produksi',
    nextLabel: 'Mulai Cetak →',
    prevStatus: 'Data Diterima — Menunggu Konfirmasi Desain',
  },
  {
    key: 'PRINTING',
    title: 'Sedang Dicetak',
    subtitle: 'Di mesin 3D printer',
    badgeColor: 'bg-purple-100 text-purple-800',
    borderColor: 'border-purple-200',
    nextStatus: 'QC / Finishing',
    nextLabel: 'Ke QC & Finish →',
    prevStatus: 'Desain Dikonfirmasi',
  },
  {
    key: 'QC',
    title: 'QC & Finishing',
    subtitle: 'Support remove & rakit ring',
    badgeColor: 'bg-indigo-100 text-indigo-800',
    borderColor: 'border-indigo-200',
    nextStatus: 'Selesai',
    nextLabel: 'Selesai & Pack ✓',
    prevStatus: 'Produksi',
  },
  {
    key: 'COMPLETED',
    title: 'Selesai & Siap Kirim',
    subtitle: 'Siap dispatch / pickup',
    badgeColor: 'bg-emerald-100 text-emerald-800',
    borderColor: 'border-emerald-200',
    prevStatus: 'QC / Finishing',
  },
];

function isOrderNeedsDesign(order: StravaPreOrder): boolean {
  return (
    [
      'Baru',
      'Dibayar — Data Belum Lengkap',
      'Proses Desain',
      'Data Diterima — Menunggu Konfirmasi Desain',
    ].includes(order.status) && !order.production?.designPreviewUrl
  );
}

function getStageForOrder(order: StravaPreOrder): KanbanStageKey {
  const status = order.status;
  if (['Baru', 'Dibayar — Data Belum Lengkap', 'Proses Desain'].includes(status)) {
    return 'NEW_ORDER';
  }
  if (status === 'Data Diterima — Menunggu Konfirmasi Desain') {
    return order.production?.designPreviewUrl ? 'WAITING_APPROVAL' : 'NEW_ORDER';
  }
  if (status === 'Desain Dikonfirmasi') {
    return 'SCHEDULED';
  }
  if (status === 'Produksi') {
    return 'PRINTING';
  }
  if (status === 'QC / Finishing') {
    return 'QC';
  }
  return 'COMPLETED';
}

type CategoryFilterKey =
  | 'ALL'
  | 'NEEDS_DESIGN'
  | 'INCOMPLETE'
  | 'DESIGN_SENT'
  | 'NEEDS_REVISION'
  | 'DESIGN_APPROVED'
  | 'HAS_CUSTOM_REQUEST'
  | 'SLA_ALERT';

interface PhaseSlaInfo {
  phaseName: string;
  targetHours: number;
  remainingMs: number;
  level: 'OK' | 'WARNING' | 'OVERDUE';
  label: string;
}

function getPhaseSlaInfo(order: StravaPreOrder): PhaseSlaInfo | null {
  const st = order.status;
  if (['Dikirim', 'Selesai', 'Batal', 'Menunggu Pembayaran', 'Baru'].includes(st)) return null;

  let phaseName = 'Desain';
  let targetHours = 24;
  if (st === 'Dibayar — Data Belum Lengkap' || st === 'Proses Desain') {
    phaseName = 'Desain';
    targetHours = 24;
  } else if (st === 'Data Diterima — Menunggu Konfirmasi Desain') {
    phaseName = 'Approval';
    targetHours = 24;
  } else if (st === 'Desain Dikonfirmasi' || st === 'Antri Produksi') {
    phaseName = 'Jadwal Cetak';
    targetHours = 24;
  } else if (st === 'Produksi') {
    phaseName = 'Cetak 3D';
    targetHours = 48;
  } else if (st === 'QC / Finishing' || st === 'Packing' || st === 'Siap Kirim') {
    phaseName = 'QC & Kirim';
    targetHours = 24;
  }

  const startIso = order.production?.stageEnteredAt || order.updatedAt || order.createdAt;
  const startMs = new Date(startIso).getTime();
  if (!Number.isFinite(startMs)) return null;

  const deadlineMs = startMs + targetHours * 3600 * 1000;
  const remainingMs = deadlineMs - Date.now();
  const absMinutes = Math.round(Math.abs(remainingMs) / 60000);
  const days = Math.floor(absMinutes / (60 * 24));
  const hours = Math.floor((absMinutes % (60 * 24)) / 60);
  const mins = absMinutes % 60;

  const fmt =
    days > 0
      ? `${days}h ${hours}j`
      : hours > 0
      ? `${hours}j ${mins}m`
      : `${Math.max(1, mins)}m`;

  if (remainingMs < 0) {
    return {
      phaseName,
      targetHours,
      remainingMs,
      level: 'OVERDUE',
      label: `Lewat ${fmt}`,
    };
  }
  if (remainingMs < 6 * 3600 * 1000) {
    return {
      phaseName,
      targetHours,
      remainingMs,
      level: 'WARNING',
      label: `Sisa ${fmt}`,
    };
  }
  return {
    phaseName,
    targetHours,
    remainingMs,
    level: 'OK',
    label: `Sisa ${fmt}`,
  };
}

function isOrderInfoIncomplete(order: StravaPreOrder): boolean {
  return (
    order.status === 'Dibayar — Data Belum Lengkap' ||
    !String(order.stravaData?.stravaUrl || '').trim()
  );
}

function getEditRequestCount(order: StravaPreOrder): number {
  const stored = Number(order.production?.editRequestCount || 0);
  const notes = `${order.production?.adminNotes || ''}\n${order.production?.internalAdminNotes || ''}`;
  const noteLines = notes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^\[Request Edit/i.test(l));
  const uniqueNoteCount = new Set(noteLines).size;
  return Math.max(stored, uniqueNoteCount);
}

export default function ProductionPage() {
  const { showSuccess, showError } = useToast();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<StravaPreOrder[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterKey>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Mobile active column selector
  const [mobileActiveColumn, setMobileActiveColumn] = useState<KanbanStageKey>('SCHEDULED');

  // Modals state
  const [showImportModal, setShowImportModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showQueueSettingsModal, setShowQueueSettingsModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState<StravaPreOrder | null>(null);

  // Copy tracking state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const columnRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/production');
      const json = await res.json();
      if (json.success && json.data) {
        setOrders(json.data.stravaOrders || []);
        setBatches(json.data.batches || []);
      }
    } catch (e) {
      console.error(e);
      showError('Gagal memuat data antrian produksi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Category counts (within selected batch)
  const categoryCounts = useMemo(() => {
    const batchOrders =
      selectedBatchFilter === 'ALL'
        ? orders
        : orders.filter(
            (o) => (o.production?.batchName || 'Batch 3 — Reguler') === selectedBatchFilter
          );
    return {
      ALL: batchOrders.length,
      NEEDS_DESIGN: batchOrders.filter(isOrderNeedsDesign).length,
      INCOMPLETE: batchOrders.filter(isOrderInfoIncomplete).length,
      DESIGN_SENT: batchOrders.filter(
        (o) => o.production?.designApprovalStatus === 'PENDING_APPROVAL'
      ).length,
      NEEDS_REVISION: batchOrders.filter(
        (o) => o.production?.designApprovalStatus === 'REVISION_REQUESTED'
      ).length,
      DESIGN_APPROVED: batchOrders.filter(
        (o) => o.production?.designApprovalStatus === 'APPROVED'
      ).length,
      HAS_CUSTOM_REQUEST: batchOrders.filter(
        (o) => (o.production?.customRequests?.length || 0) > 0
      ).length,
      SLA_ALERT: batchOrders.filter((o) => {
        const sla = getPhaseSlaInfo(o);
        return sla && (sla.level === 'WARNING' || sla.level === 'OVERDUE');
      }).length,
    };
  }, [orders, selectedBatchFilter]);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // Batch filter
      if (selectedBatchFilter !== 'ALL') {
        const orderBatch = order.production?.batchName || 'Batch 3 — Reguler';
        if (orderBatch !== selectedBatchFilter) return false;
      }

      // Category filter
      if (categoryFilter === 'NEEDS_DESIGN' && !isOrderNeedsDesign(order)) return false;
      if (categoryFilter === 'INCOMPLETE' && !isOrderInfoIncomplete(order)) return false;
      if (
        categoryFilter === 'DESIGN_SENT' &&
        order.production?.designApprovalStatus !== 'PENDING_APPROVAL'
      )
        return false;
      if (
        categoryFilter === 'NEEDS_REVISION' &&
        order.production?.designApprovalStatus !== 'REVISION_REQUESTED'
      )
        return false;
      if (
        categoryFilter === 'DESIGN_APPROVED' &&
        order.production?.designApprovalStatus !== 'APPROVED'
      )
        return false;
      if (
        categoryFilter === 'HAS_CUSTOM_REQUEST' &&
        (order.production?.customRequests?.length || 0) === 0
      )
        return false;
      if (categoryFilter === 'SLA_ALERT') {
        const sla = getPhaseSlaInfo(order);
        if (!sla || (sla.level !== 'WARNING' && sla.level !== 'OVERDUE')) return false;
      }

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.trim().replace(/^#/, '').toLowerCase();
        if (q) {
          const name = (order.customer?.fullName || '').toLowerCase();
          const email = (order.customer?.email || '').toLowerCase();
          const phone = (order.customer?.phone || '').toLowerCase();
          const id = (order.id || '').toLowerCase();
          const orderNum = (order.orderNumber || '').toLowerCase();
          const invoice = (order.paymentDetails?.invoiceId || '').toLowerCase();
          const pace = (order.stravaData?.pace || '').toLowerCase();
          const keychainName = (order.stravaData?.keychainName || '').toLowerCase();
          const eventName = (order.stravaData?.eventName || '').toLowerCase();
          const engravedText = (order.stravaData?.engravedText || '').toLowerCase();
          const customReqText = (order.production?.customRequests || [])
            .map((r) => r.text)
            .join(' ')
            .toLowerCase();
          return (
            name.includes(q) ||
            email.includes(q) ||
            phone.includes(q) ||
            id.includes(q) ||
            orderNum.includes(q) ||
            invoice.includes(q) ||
            pace.includes(q) ||
            keychainName.includes(q) ||
            eventName.includes(q) ||
            engravedText.includes(q) ||
            customReqText.includes(q)
          );
        }
      }

      return true;
    });
  }, [orders, selectedBatchFilter, categoryFilter, searchQuery]);

  // Group by Stage
  const groupedOrders = useMemo(() => {
    const map: Record<KanbanStageKey, StravaPreOrder[]> = {
      NEW_ORDER: [],
      WAITING_APPROVAL: [],
      SCHEDULED: [],
      PRINTING: [],
      QC: [],
      COMPLETED: [],
    };

    filteredOrders.forEach((o) => {
      const stage = getStageForOrder(o);
      map[stage].push(o);
    });

    return map;
  }, [filteredOrders]);

  // Counts by batch
  const orderCountsByBatch = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const bName = o.production?.batchName || 'Batch 3 — Reguler';
      counts[bName] = (counts[bName] || 0) + 1;
    });
    return counts;
  }, [orders]);

  // Quick 1-click status advance or back
  const handleMoveStatus = async (order: StravaPreOrder, targetStatus: StravaOrderStatus) => {
    setUpdatingId(order.id);
    try {
      const res = await fetch('/api/production', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: order.id,
          status: targetStatus,
          productionUpdates: {
            assignedMachine: order.production?.assignedMachine || 'Bambu Lab X1C',
          },
        }),
      });

      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || 'Gagal mengubah status');
      }

      // Optimistic local update
      setOrders((prev) =>
        prev.map((item) => (item.id === order.id ? { ...item, status: targetStatus } : item))
      );
      showSuccess(`Status ${order.customer.fullName} diupdate ke: ${targetStatus}`);
    } catch (err: any) {
      console.error(err);
      showError(err.message || 'Gagal mengubah status pesanan');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const scrollToColumn = (key: KanbanStageKey) => {
    setMobileActiveColumn(key);
    const el = columnRefs.current[key];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
    }
  };

  return (
    <div className="space-y-6 max-w-full">
      {/* Top Header & Fast Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs uppercase tracking-widest text-[#5C7489] font-bold">Workshop Management</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Orders Sync Active
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#14191F] tracking-tight">
            3D Production Board
          </h1>
          <p className="text-xs text-[#6C7E8E] mt-0.5">
            Atur antrian cetak 3D Keychain Strava, atur batch & jadwal produksi, serta update status pesanan.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowQueueSettingsModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[#EDF3F7] border border-[#C5D5E2] text-xs font-bold text-[#14191F] hover:bg-[#DCE7EF] transition-colors shadow-xs flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5 text-[#5C7489]" />
            <span>Atur Live PO &amp; Estimasi</span>
          </button>

          <button
            onClick={() => setShowBatchModal(true)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors shadow-xs flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5 text-[#5C7489]" />
            <span>Atur Batch & Jadwal</span>
          </button>

          <button
            onClick={() => setShowImportModal(true)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-xs flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import Sheet</span>
          </button>

          <button
            onClick={() => setShowManualModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[#14191F] text-white text-xs font-bold hover:bg-[#5C7489] transition-colors shadow-xs flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Tambah Manual</span>
          </button>

          <button
            onClick={fetchData}
            className="p-2 rounded-xl bg-white border border-[#DDD5C7] text-[#7A8B99] hover:text-[#14191F] transition-colors shadow-xs"
            title="Refresh Antrian"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter & Batch Selector Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#ECE6DC] shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          
          {/* Batch Selector Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
            <span className="text-[11px] font-bold text-[#7A8B99] uppercase tracking-wider mr-1 shrink-0 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-[#5C7489]" />
              <span>Batch:</span>
            </span>

            <button
              onClick={() => setSelectedBatchFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 ${
                selectedBatchFilter === 'ALL'
                  ? 'bg-[#14191F] text-white shadow-xs'
                  : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#EFE9DF]'
              }`}
            >
              Semua Batch ({orders.length})
            </button>

            {batches.map((batch) => {
              const count = orderCountsByBatch[batch.name] || 0;
              const isSelected = selectedBatchFilter === batch.name;
              return (
                <button
                  key={batch.id}
                  onClick={() => setSelectedBatchFilter(batch.name)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#5C7489] text-white shadow-xs'
                      : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#EFE9DF]'
                  }`}
                >
                  <span>{batch.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-[#E5DFD4] text-[#14191F]'
                  }`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative min-w-[260px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#7A8B99] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama pemesan, #Order ID, WA, keychain..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-8 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8B99] hover:text-[#14191F]"
                aria-label="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category / Grouping Filter Bar */}
        <div className="pt-2.5 border-t border-[#F0EBE3] flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px]">
          <span className="text-[10px] font-bold text-[#7A8B99] uppercase tracking-wider shrink-0 mr-1">
            Kategori:
          </span>
          {(
            [
              { key: 'ALL', label: 'Semua', activeCls: 'bg-[#14191F] text-white' },
              { key: 'NEEDS_DESIGN', label: 'Belum Upload Desain', activeCls: 'bg-amber-700 text-white' },
              { key: 'INCOMPLETE', label: 'Info Belum Lengkap', activeCls: 'bg-amber-600 text-white' },
              { key: 'DESIGN_SENT', label: 'Desain Terkirim', activeCls: 'bg-blue-600 text-white' },
              { key: 'NEEDS_REVISION', label: 'Perlu Revisi', activeCls: 'bg-red-600 text-white' },
              { key: 'DESIGN_APPROVED', label: 'Desain Disetujui', activeCls: 'bg-emerald-600 text-white' },
              { key: 'HAS_CUSTOM_REQUEST', label: 'Ada Custom Request', activeCls: 'bg-purple-600 text-white' },
              { key: 'SLA_ALERT', label: 'Alert SLA Waktu', activeCls: 'bg-rose-600 text-white' },
            ] as const
          ).map((cat) => {
            const count = categoryCounts[cat.key];
            const isActive = categoryFilter === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategoryFilter(cat.key)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 inline-flex items-center gap-1.5 ${
                  isActive
                    ? `${cat.activeCls} shadow-xs`
                    : count > 0 && (cat.key === 'NEEDS_REVISION' || cat.key === 'SLA_ALERT' || cat.key === 'INCOMPLETE')
                    ? 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                    : 'bg-[#FAF8F5] text-[#556473] hover:bg-[#EFE9DF]'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-[#14191F]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Column Quick Switcher */}
      <div className="flex md:hidden overflow-x-auto no-scrollbar gap-1.5 p-1 bg-white rounded-2xl border border-[#ECE6DC] sticky top-16 z-10 shadow-xs">
        {COLUMNS.map((col) => {
          const count = groupedOrders[col.key]?.length || 0;
          const isActive = mobileActiveColumn === col.key;
          return (
            <button
              key={col.key}
              onClick={() => scrollToColumn(col.key)}
              className={`flex-1 min-w-[100px] py-1.5 px-2 rounded-xl text-[11px] font-bold text-center transition-all flex items-center justify-center gap-1 ${
                isActive
                  ? 'bg-[#14191F] text-white shadow-xs'
                  : 'text-[#6C7E8E] hover:bg-[#FAF8F5]'
              }`}
            >
              <span className="truncate">{col.title.split('&')[0]}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                isActive ? 'bg-white/20 text-white' : 'bg-[#FAF8F5] text-[#14191F]'
              }`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Kanban Board Canvas */}
      <div className="overflow-x-auto pb-6 -mx-3 sm:mx-0 px-3 sm:px-0">
        <div className="flex gap-4 min-w-[1200px] snap-x snap-mandatory">
          {COLUMNS.map((col) => {
            const items = groupedOrders[col.key];

            return (
              <div
                key={col.key}
                ref={(el) => {
                  columnRefs.current[col.key] = el;
                }}
                className="flex-1 min-w-[280px] max-w-[340px] flex flex-col bg-[#F8F6F1] rounded-3xl border border-[#ECE6DC] shadow-xs snap-start"
              >
                {/* Column Header */}
                <div className="p-4 border-b border-[#ECE6DC] bg-white rounded-t-3xl flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-sm text-[#14191F] tracking-tight">{col.title}</h3>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${col.badgeColor}`}>
                        {items.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7A8B99]">{col.subtitle}</p>
                  </div>
                </div>

                {/* Column Body / Cards List */}
                <div className="p-3 space-y-3 flex-1 overflow-y-auto max-h-[72vh] min-h-[200px]">
                  {items.length === 0 ? (
                    <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-[#DDD5C7] text-xs text-[#7A8B99] flex flex-col items-center justify-center space-y-1">
                      <Inbox className="w-5 h-5 text-[#DDD5C7]" />
                      <span>Tidak ada pesanan di tahap ini</span>
                    </div>
                  ) : (
                    items.map((order) => {
                      const isUpdating = updatingId === order.id;
                      const waDigits = order.customer.phone.replace(/\D/g, '');
                      const waFormatted = waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits.startsWith('62') ? waDigits : '62' + waDigits;
                      const waUrl = `https://wa.me/${waFormatted}?text=Halo%20${encodeURIComponent(order.customer.fullName)},%20update%20pesanan%20whereisit%20kamu%20(${order.orderNumber}):%20`;
                      const stravaUrl = order.stravaData?.stravaUrl;
                      const sla = getPhaseSlaInfo(order);
                      const customReqs = order.production?.customRequests || [];
                      const revCount = order.production?.designRevisionHistory?.length || 0;
                      const incompleteInfo = isOrderInfoIncomplete(order);

                      return (
                        <div
                          key={order.id}
                          className={`bg-white rounded-2xl p-3.5 border shadow-xs hover:shadow-md transition-all space-y-2.5 relative group ${
                            sla?.level === 'OVERDUE'
                              ? 'border-red-300 ring-1 ring-red-100'
                              : sla?.level === 'WARNING'
                              ? 'border-amber-300'
                              : 'border-[#ECE6DC]'
                          }`}
                        >
                          {/* Card Header: Order ID, SLA Alert & Batch Tag */}
                          <div className="flex items-center justify-between gap-1 text-xs">
                            <button
                              onClick={() => handleCopyText(order.orderNumber || order.id, order.id)}
                              className="font-mono font-bold text-[11px] text-[#5C7489] hover:underline flex items-center gap-1"
                              title="Klik untuk salin Order ID"
                            >
                              <span>#{order.orderNumber}</span>
                              {copiedId === order.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3 text-[#7A8B99]" />
                              )}
                            </button>

                            <div className="flex items-center gap-1">
                              {sla && (
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                    sla.level === 'OVERDUE'
                                      ? 'bg-red-100 text-red-800 border border-red-200'
                                      : sla.level === 'WARNING'
                                      ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  }`}
                                  title={`Target SLA fase ${sla.phaseName}: ${sla.targetHours} jam`}
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  <span>{sla.label}</span>
                                </span>
                              )}
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#ECE6DC] text-[#44505C]">
                                {order.production?.batchName || 'Batch 3'}
                              </span>
                            </div>
                          </div>

                          {/* Customer Name & WhatsApp */}
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="font-extrabold text-sm text-[#14191F] line-clamp-1 leading-snug">
                                {order.customer.fullName}
                              </h4>
                              {order.customer.phone && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-emerald-600 hover:text-emerald-700 p-1 rounded-lg hover:bg-emerald-50 shrink-0"
                                  title="Chat via WhatsApp"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                            <p className="text-[11px] text-[#7A8B99] line-clamp-1">
                              {order.customer.city || order.customer.address || 'Indonesia'}
                            </p>
                          </div>

                          {/* Strava Route & Metric Specs */}
                          <div className="p-2 rounded-xl bg-[#FAF8F5] border border-[#ECE6DC] text-[11px] space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#556473]">
                                {order.stravaData?.pace || 'Pace'}
                              </span>
                              {stravaUrl ? (
                                <div className="flex items-center gap-1.5 font-semibold text-[#5C7489]">
                                  <a
                                    href={stravaUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="hover:underline flex items-center gap-0.5"
                                  >
                                    <span>Strava Link</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              ) : (
                                <span className="text-[10px] text-amber-600">No Link</span>
                              )}
                            </div>

                            {order.stravaData?.engravedText && (
                              <p className="text-[10px] text-[#7A8B99] font-mono truncate">
                                Grafir: &quot;{order.stravaData.engravedText}&quot;
                              </p>
                            )}

                            {order.paymentDetails?.invoiceId && (
                              <p className="text-[10px] text-[#7A8B99] font-mono truncate">
                                Inv: {order.paymentDetails.invoiceId}
                              </p>
                            )}

                            {order.stravaData?.eventLogoUrl && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                                <span>✓ Logo Event Terupload</span>
                              </div>
                            )}

                            {incompleteInfo && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                                <span>⚠ Info Belum Lengkap</span>
                              </div>
                            )}

                            {revCount > 0 && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-bold ml-1">
                                <span>Riwayat Revisi ({revCount}x)</span>
                              </div>
                            )}

                            {getEditRequestCount(order) > 0 && (
                              <div
                                className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-950 text-[10px] font-bold ml-1"
                                title={
                                  order.production?.lastEditRequestTitle
                                    ? `Request Edit terakhir: ${order.production.lastEditRequestTitle}`
                                    : 'Email Request Edit Data sudah dikirim'
                                }
                              >
                                <span>✉ Req Edit ({getEditRequestCount(order)}x)</span>
                              </div>
                            )}

                            {Number(order.production?.followUpCount || 0) > 0 && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-800 text-[10px] font-bold ml-1">
                                <span>🔔 Follow-up ({order.production?.followUpCount}x)</span>
                              </div>
                            )}

                            {(() => {
                              const lastTouch = Math.max(
                                order.production?.designEmailSentAt
                                  ? new Date(order.production.designEmailSentAt).getTime()
                                  : 0,
                                order.production?.lastFollowUpAt
                                  ? new Date(order.production.lastFollowUpAt).getTime()
                                  : 0,
                                order.production?.lastEditRequestAt
                                  ? new Date(order.production.lastEditRequestAt).getTime()
                                  : 0
                              );
                              const hrs = lastTouch > 0 ? Math.floor((Date.now() - lastTouch) / 3600000) : 0;
                              const waitingCustomer =
                                order.production?.designApprovalStatus === 'PENDING_APPROVAL' ||
                                order.status === 'Dibayar — Data Belum Lengkap';
                              if (!waitingCustomer || hrs < 24) return null;
                              return (
                                <div
                                  className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-bold ml-1"
                                  title={`Sudah ${hrs} jam menunggu respon customer — klik card untuk Follow-up Ulang`}
                                >
                                  <span>⏰ Follow-up ({hrs}j)</span>
                                </div>
                              );
                            })()}

                            {customReqs.length > 0 && (
                              <div className="mt-1.5 p-2 rounded-lg bg-purple-50 border border-purple-200 text-purple-950 text-[10px] space-y-0.5">
                                <div className="flex items-center justify-between gap-1 font-bold text-purple-800">
                                  <span>
                                    Custom Request ({customReqs.length})
                                  </span>
                                  <span className="px-1.5 py-0.2 rounded bg-white text-[9px] border border-purple-200">
                                    {customReqs[0].source === 'WHATSAPP_MCP'
                                      ? 'WA / MCP'
                                      : customReqs[0].source === 'CUSTOMER'
                                      ? 'Customer'
                                      : 'Admin'}
                                  </span>
                                </div>
                                <p className="line-clamp-2 text-[10px] leading-snug">
                                  {customReqs[0].text}
                                </p>
                              </div>
                            )}

                            {order.production?.designApprovalStatus === 'PENDING_APPROVAL' && (
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                                  Menunggu Approve
                                </span>
                                {order.production?.designEmailSentAt ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    ✓ Email Terkirim ({Math.max(1, Number(order.production?.designEmailSentCount || 1))}x)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    Email Belum Terkirim
                                  </span>
                                )}
                              </div>
                            )}
                            {order.production?.designApprovalStatus === 'REVISION_REQUESTED' && (
                              <div className="mt-1 p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10px]">
                                <span className="font-bold text-amber-800 block">Revisi Diminta:</span>
                                <span className="line-clamp-2">{order.production.designRevisionNote}</span>
                              </div>
                            )}
                            {order.production?.designApprovalStatus === 'APPROVED' && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                <span>Desain Disetujui</span>
                              </div>
                            )}
                          </div>

                          {/* Machine & Schedule Badge */}
                          <div className="flex items-center justify-between text-[10px] text-[#7A8B99] pt-1">
                            <span className="flex items-center gap-1 font-mono">
                              <Calendar className="w-3 h-3 text-[#5C7489]" />
                              <span>{order.production?.scheduledDate || 'Jadwal -'}</span>
                            </span>
                            <span className="flex items-center gap-1 font-medium text-[#44505C]">
                              <Printer className="w-3 h-3 text-[#5C7489]" />
                              <span className="truncate max-w-[100px]">
                                {order.production?.assignedMachine || 'Bambu Lab'}
                              </span>
                            </span>
                          </div>

                          {/* Card Footer Actions */}
                          <div className="pt-2 border-t border-[#F0EBE3] flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingOrder(order)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                (col.key === 'NEW_ORDER' || col.key === 'WAITING_APPROVAL') && order.production?.designApprovalStatus !== 'APPROVED'
                                  ? 'bg-[#EDF3F7] text-[#3E5161] hover:bg-[#5C7489] hover:text-white border border-[#C5D5E2]'
                                  : 'text-[#5C7489] hover:bg-[#FAF8F5]'
                              }`}
                            >
                              {(col.key === 'NEW_ORDER' || col.key === 'WAITING_APPROVAL') && order.production?.designApprovalStatus !== 'APPROVED'
                                ? order.production?.designApprovalStatus === 'REVISION_REQUESTED'
                                  ? 'Upload Revisi'
                                  : 'Upload Desain'
                                : 'Edit Detail'}
                            </button>

                            <div className="flex items-center gap-1">
                              {/* Move Back button */}
                              {col.prevStatus && (
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => handleMoveStatus(order, col.prevStatus!)}
                                  className="p-1 rounded-lg text-[#7A8B99] hover:text-[#14191F] hover:bg-[#FAF8F5] transition-colors disabled:opacity-50"
                                  title="Pindahkan ke kolom sebelumnya"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Advance Next button */}
                              {col.nextStatus && (
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => handleMoveStatus(order, col.nextStatus!)}
                                  className="px-3 py-1 rounded-lg bg-[#14191F] text-white text-[11px] font-bold hover:bg-[#5C7489] transition-colors flex items-center gap-1 shadow-xs disabled:opacity-50"
                                >
                                  {isUpdating ? (
                                    <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                  ) : (
                                    <span>{col.nextLabel}</span>
                                  )}
                                </button>
                              )}

                              {col.key === 'COMPLETED' && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Selesai</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-modals */}
      <SheetImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        batches={batches}
        onImportSuccess={() => {
          showSuccess('Pesanan dari spreadsheet berhasil diimport ke antrian!');
          fetchData();
        }}
      />

      <ManualOrderModal
        isOpen={showManualModal}
        onClose={() => setShowManualModal(false)}
        batches={batches}
        onOrderCreated={() => {
          showSuccess('Pesanan manual berhasil ditambahkan ke antrian!');
          fetchData();
        }}
      />

      <BatchManagerModal
        isOpen={showBatchModal}
        onClose={() => setShowBatchModal(false)}
        batches={batches}
        orderCountsByBatch={orderCountsByBatch}
        onBatchUpdated={() => {
          showSuccess('Batch produksi berhasil diperbarui!');
          fetchData();
        }}
      />

      <EditProductionCardModal
        order={editingOrder}
        isOpen={Boolean(editingOrder)}
        onClose={() => setEditingOrder(null)}
        batches={batches}
        onSaved={() => {
          showSuccess('Detail produksi berhasil disimpan!');
          fetchData();
        }}
      />

      <QueueSettingsModal
        isOpen={showQueueSettingsModal}
        onClose={() => setShowQueueSettingsModal(false)}
      />
    </div>
  );
}
