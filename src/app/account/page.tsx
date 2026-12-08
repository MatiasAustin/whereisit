'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import { formatRupiah } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import {
  Package,
  Clock,
  CheckCircle2,
  CreditCard,
  LogOut,
  ShieldCheck,
  ExternalLink,
  Truck,
  User,
  RefreshCw,
  ArrowRight,
  Loader2,
  Save,
  XCircle,
  X,
  Eye,
  EyeOff,
  Bell,
  Star,
  Sparkles,
  MessageSquare,
  Image as ImageIcon,
  PackageCheck,
  Send,
} from 'lucide-react';

interface AccountUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  isAdmin: boolean;
  role: string;
}

interface CustomerOrderItem {
  id: string;
  orderNumber: string;
  type: 'PREORDER' | 'STORE';
  title: string;
  variationName: string;
  qty: number;
  total: number;
  paymentStatus: 'LUNAS' | 'PENDING' | 'BATAL';
  orderStatus: string;
  paymentUrl: string;
  trackingNumber: string;
  courier: string;
  estimatedDate: string;
  stravaUrl: string;
  keychainName: string;
  designPreviewUrl?: string;
  designPreviewNote?: string;
  designUploadedAt?: string;
  designApprovalStatus?: 'NONE' | 'PENDING_APPROVAL' | 'APPROVED' | 'REVISION_REQUESTED';
  designApprovedAt?: string;
  designRevisionNote?: string;
  designRevisionHistory?: { note: string; requestedAt: string; by?: string }[];
  customerConfirmedDeliveryAt?: string;
  customerReviewedAt?: string;
  createdAt: string;
}

interface OrdersSummary {
  totalOrders: number;
  pendingPayment: number;
  inProgress: number;
  completed: number;
  totalSpent: number;
}

interface AccountNotification {
  id: string;
  orderNumber: string;
  status: string;
  title: string;
  message: string;
  trackingNumber?: string;
  courier?: string;
  read: boolean;
  createdAt: string;
}

const PROGRESS_STEPS = [
  { key: 'BAYAR', label: 'Bayar' },
  { key: 'DESAIN', label: 'Desain 3D' },
  { key: 'CETAK', label: 'Cetak 3D' },
  { key: 'QC', label: 'QC & Pack' },
  { key: 'KIRIM', label: 'Dikirim' },
  { key: 'SELESAI', label: 'Selesai' },
];

function getOrderStepIndex(orderStatus: string, paymentStatus: string): number {
  if (paymentStatus === 'BATAL' || orderStatus === 'Batal' || orderStatus === 'CANCELLED') return -1;
  if (paymentStatus === 'PENDING' || orderStatus === 'Menunggu Pembayaran' || orderStatus === 'Baru') return 0;
  if (['Dibayar — Data Belum Lengkap', 'Proses Desain', 'Data Diterima — Menunggu Konfirmasi Desain', 'Desain Dikonfirmasi', 'PROCESSING'].includes(orderStatus)) return 1;
  if (['Antri Produksi', 'Produksi', 'PRINTING'].includes(orderStatus)) return 2;
  if (['QC / Finishing', 'Packing', 'Siap Kirim'].includes(orderStatus)) return 3;
  if (['Dikirim', 'SHIPPED'].includes(orderStatus)) return 4;
  if (['Selesai', 'DELIVERED'].includes(orderStatus)) return 5;
  return 1;
}

export default function CustomerAccountDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [orders, setOrders] = useState<CustomerOrderItem[]>([]);
  const [summary, setSummary] = useState<OrdersSummary>({
    totalOrders: 0,
    pendingPayment: 0,
    inProgress: 0,
    completed: 0,
    totalSpent: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'ORDERS' | 'PROFILE'>('ORDERS');
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'PENDING' | 'PROGRESS' | 'DONE'>('ALL');
  const [notifications, setNotifications] = useState<AccountNotification[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  // Profile edit form
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Cancel order modal state
  const [cancelTarget, setCancelTarget] = useState<CustomerOrderItem | null>(null);
  const [cancelReason, setCancelReason] = useState('Salah pilih varian');
  const [cancelling, setCancelling] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Design Approval & Revision modal state
  const [designModalOrder, setDesignModalOrder] = useState<CustomerOrderItem | null>(null);
  const [showRevisionBox, setShowRevisionBox] = useState(false);
  const [revisionComment, setRevisionComment] = useState('');
  const [submittingDesignAction, setSubmittingDesignAction] = useState(false);

  // Delivery confirmation loading state
  const [confirmingDeliveryId, setConfirmingDeliveryId] = useState<string | null>(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<CustomerOrderItem | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewContent, setReviewContent] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadDashboard = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const sessRes = await fetch('/api/account/session', { cache: 'no-store' });
      const sessJson = await sessRes.json();
      if (!sessJson.authenticated || !sessJson.user) {
        const nextUrl =
          typeof window !== 'undefined'
            ? `${window.location.pathname}${window.location.search}`
            : '/account';
        router.replace(`/login?next=${encodeURIComponent(nextUrl)}`);
        return;
      }

      setUser(sessJson.user);
      setEditName(sessJson.user.name || '');
      setEditPhone(sessJson.user.phone || '');

      const [ordRes, notifRes] = await Promise.all([
        fetch('/api/account/orders', { cache: 'no-store' }),
        fetch('/api/account/notifications', { cache: 'no-store' }),
      ]);
      const ordJson = await ordRes.json();
      if (ordJson.success && ordJson.data) {
        const loadedOrders: CustomerOrderItem[] = ordJson.data.orders || [];
        setOrders(loadedOrders);
        setSummary(ordJson.data.summary || summary);

        // Auto-open design approval modal if coming from email link ?approve=<orderNumber>
        if (!silent && typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const approveParam = params.get('approve');
          if (approveParam) {
            const matched = loadedOrders.find(
              (o) =>
                o.orderNumber.toLowerCase() === approveParam.toLowerCase() ||
                o.id.toLowerCase() === approveParam.toLowerCase()
            );
            if (matched && matched.designPreviewUrl) {
              setDesignModalOrder(matched);
              setShowRevisionBox(false);
              setRevisionComment('');
            }
          }
        }
      }
      const notifJson = await notifRes.json().catch(() => ({}));
      if (notifJson.success && notifJson.data) {
        setNotifications(notifJson.data.items || []);
        setUnreadNotifs(Number(notifJson.data.unreadCount || 0));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter === 'PENDING') return o.paymentStatus === 'PENDING';
      if (orderFilter === 'PROGRESS')
        return (
          o.paymentStatus === 'LUNAS' &&
          !['Selesai', 'DELIVERED', 'Dikirim', 'SHIPPED', 'Batal'].includes(o.orderStatus)
        );
      if (orderFilter === 'DONE')
        return ['Selesai', 'DELIVERED', 'Dikirim', 'SHIPPED'].includes(o.orderStatus);
      return true;
    });
  }, [orders, orderFilter]);

  const handleLogout = async () => {
    await fetch('/api/account/session', { method: 'DELETE' }).catch(() => {});
    if (supabase) await supabase.auth.signOut().catch(() => {});
    router.replace('/login');
  };

  const handleMarkAllRead = async () => {
    try {
      await fetch('/api/account/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadNotifs(0);
    } catch {}
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/account/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancel',
          orderId: cancelTarget.id,
          orderType: cancelTarget.type,
          reason: cancelReason.trim() || 'Dibatalkan oleh pembeli',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionBanner({ type: 'err', text: json.error || 'Gagal membatalkan pesanan.' });
      } else {
        setActionBanner({
          type: 'ok',
          text: json.message || `Pesanan #${cancelTarget.orderNumber} berhasil dibatalkan.`,
        });
        setCancelTarget(null);
        await loadDashboard(true);
      }
    } catch {
      setActionBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setCancelling(false);
    }
  };

  const handleApproveDesign = async () => {
    if (!designModalOrder) return;
    setSubmittingDesignAction(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/account/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve_design',
          orderId: designModalOrder.id,
          orderType: designModalOrder.type,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionBanner({ type: 'err', text: json.error || 'Gagal menyetujui desain.' });
      } else {
        setActionBanner({
          type: 'ok',
          text: json.message || 'Desain disetujui! Pesanan otomatis masuk tahap Produksi / Cetak 3D.',
        });
        setDesignModalOrder(null);
        await loadDashboard(true);
      }
    } catch {
      setActionBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSubmittingDesignAction(false);
    }
  };

  const handleSubmitRevision = async () => {
    if (!designModalOrder) return;
    if (!revisionComment.trim()) {
      setActionBanner({ type: 'err', text: 'Mohon tulis detail revisi yang diinginkan.' });
      return;
    }
    setSubmittingDesignAction(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/account/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_revision',
          orderId: designModalOrder.id,
          orderType: designModalOrder.type,
          revisionNote: revisionComment.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionBanner({ type: 'err', text: json.error || 'Gagal mengirim permintaan revisi.' });
      } else {
        setActionBanner({
          type: 'ok',
          text: json.message || 'Catatan revisi berhasil dikirim ke tim desain!',
        });
        setDesignModalOrder(null);
        setShowRevisionBox(false);
        setRevisionComment('');
        await loadDashboard(true);
      }
    } catch {
      setActionBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSubmittingDesignAction(false);
    }
  };

  const handleConfirmDelivery = async (order: CustomerOrderItem) => {
    setConfirmingDeliveryId(order.id);
    setActionBanner(null);
    try {
      const res = await fetch('/api/account/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm_delivery',
          orderId: order.id,
          orderType: order.type,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionBanner({ type: 'err', text: json.error || 'Gagal mengonfirmasi penerimaan pesanan.' });
      } else {
        setActionBanner({
          type: 'ok',
          text: json.message || 'Pesanan dikonfirmasi diterima! Yuk tulis review kamu.',
        });
        await loadDashboard(true);
        // Automatically open review modal right after confirming delivery
        setReviewTarget({ ...order, orderStatus: 'Selesai' });
        setReviewRating(5);
        setReviewTitle('');
        setReviewContent('');
      }
    } catch {
      setActionBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setConfirmingDeliveryId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    if (!reviewContent.trim()) {
      setActionBanner({ type: 'err', text: 'Mohon tulis ulasan kamu terlebih dahulu.' });
      return;
    }
    setSubmittingReview(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/account/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_review',
          orderId: reviewTarget.id,
          orderType: reviewTarget.type,
          rating: reviewRating,
          title: reviewTitle.trim() || 'Keychain Strava Custom Keren!',
          content: reviewContent.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionBanner({ type: 'err', text: json.error || 'Gagal mengirim review.' });
      } else {
        setActionBanner({
          type: 'ok',
          text: json.message || 'Terima kasih banyak! Review kamu berhasil dipublikasikan.',
        });
        setReviewTarget(null);
        setReviewTitle('');
        setReviewContent('');
        await loadDashboard(true);
      }
    } catch {
      setActionBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    try {
      const res = await fetch('/api/account/session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName,
          phone: editPhone,
          ...(editNewPassword.trim() ? { newPassword: editNewPassword.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setProfileMsg(json.error || 'Gagal menyimpan profil.');
      } else {
        setProfileMsg('Profil berhasil diperbarui! Menyinkronkan pesanan kamu...');
        setEditNewPassword('');
        await loadDashboard(true);
      }
    } catch {
      setProfileMsg('Gagal terhubung ke server.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8F6F1]">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#5C7489] mx-auto" />
            <p className="text-xs text-[#6C7E8E] font-medium">Memuat dashboard akun kamu...</p>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#14191F]">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-10 space-y-8">
        {/* Top User Banner */}
        <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] uppercase tracking-widest font-bold text-[#5C7489]">
                Dashboard Pelanggan
              </span>
              {user.isAdmin && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#14191F] text-white">
                  {user.role}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#14191F] tracking-tight">
              Halo, {user.name}
            </h1>
            <p className="text-xs text-[#6C7E8E]">
              {user.email} {user.phone ? `• ${user.phone}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user.isAdmin && (
              <Link
                href="/admin"
                className="px-4 py-2.5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Kelola Toko (Admin)</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              className="px-3.5 py-2.5 rounded-full bg-[#FAF8F5] hover:bg-[#EFE9DF] border border-[#DDD5C7] text-xs font-semibold text-[#14191F] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2.5 rounded-full bg-white hover:bg-red-50 border border-red-200 text-xs font-semibold text-red-600 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#ECE6DC] shadow-2xs">
            <div className="flex items-center justify-between text-[#7A8B99] mb-1">
              <span className="text-xs font-semibold">Total Pesanan</span>
              <Package className="w-4 h-4 text-[#5C7489]" />
            </div>
            <div className="text-2xl font-black text-[#14191F] font-mono">
              {summary.totalOrders}
            </div>
            <span className="text-[11px] text-[#7A8B99]">PO &amp; Pesanan Toko</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#ECE6DC] shadow-2xs">
            <div className="flex items-center justify-between text-[#7A8B99] mb-1">
              <span className="text-xs font-semibold">Diproses / Cetak</span>
              <Clock className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-[#14191F] font-mono">
              {summary.inProgress}
            </div>
            <span className="text-[11px] text-[#5C7489]">Sedang dikerjakan studio</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-amber-200/80 shadow-2xs">
            <div className="flex items-center justify-between text-amber-800 mb-1">
              <span className="text-xs font-semibold">Menunggu Bayar</span>
              <CreditCard className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black text-amber-700 font-mono">
              {summary.pendingPayment}
            </div>
            <span className="text-[11px] text-amber-700">Segera selesaikan tagihan</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-2xs">
            <div className="flex items-center justify-between text-emerald-800 mb-1">
              <span className="text-xs font-semibold">Total Belanja (Lunas)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl sm:text-2xl font-black text-emerald-800 font-mono">
              {formatRupiah(summary.totalSpent)}
            </div>
            <span className="text-[11px] text-emerald-700">{summary.completed} pesanan selesai</span>
          </div>
        </div>

        {/* In-App Status Notifications Banner */}
        {notifications.length > 0 && (
          <div className="bg-white rounded-3xl border border-[#C5D5E2] p-5 sm:p-6 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#EDF3F7] text-[#5C7489] flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-black text-[#14191F]">Notifikasi Status Pesanan</h2>
                    {unreadNotifs > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#5C7489] text-white">
                        {unreadNotifs} Baru
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6C7E8E]">
                    Update realtime setiap kali tim studio memperbarui tahap produksi atau pengiriman kamu.
                  </p>
                </div>
              </div>
              {unreadNotifs > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-bold text-[#5C7489] hover:text-[#14191F] hover:underline shrink-0"
                >
                  Tandai semua dibaca
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {notifications.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    n.read
                      ? 'bg-[#FAF8F5] border-[#ECE6DC]'
                      : 'bg-[#EDF3F7]/70 border-[#C5D5E2]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      {!n.read && <span className="w-2 h-2 rounded-full bg-[#5C7489] shrink-0" />}
                      <span className="font-bold text-[#14191F]">{n.title}</span>
                      <span className="font-mono text-[10px] text-[#5C7489] font-semibold">
                        #{n.orderNumber}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#44505C]">{n.message}</p>
                  </div>
                  <span className="text-[10px] text-[#7A8B99] whitespace-nowrap shrink-0">
                    {new Date(n.createdAt).toLocaleString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#ECE6DC] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('ORDERS')}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'ORDERS'
                ? 'bg-[#14191F] text-white'
                : 'bg-white text-[#556473] border border-[#ECE6DC] hover:bg-[#FAF8F5]'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Pesanan Saya ({orders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PROFILE')}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'PROFILE'
                ? 'bg-[#14191F] text-white'
                : 'bg-white text-[#556473] border border-[#ECE6DC] hover:bg-[#FAF8F5]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profil &amp; Sinkron WA</span>
          </button>
        </div>

        {/* TAB 1: ORDERS LIST */}
        {activeTab === 'ORDERS' && (
          <div className="space-y-4">
            {actionBanner && (
              <div
                className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                  actionBanner.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <span>{actionBanner.text}</span>
                <button type="button" onClick={() => setActionBanner(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'ALL', label: 'Semua' },
                  { key: 'PENDING', label: 'Menunggu Bayar' },
                  { key: 'PROGRESS', label: 'Diproses / Cetak' },
                  { key: 'DONE', label: 'Dikirim / Selesai' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setOrderFilter(f.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    orderFilter === f.key
                      ? 'bg-[#5C7489] text-white'
                      : 'bg-white border border-[#ECE6DC] text-[#556473] hover:bg-[#FAF8F5]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#ECE6DC] p-10 text-center space-y-4">
                <Package className="w-10 h-10 text-[#C5D5E2] mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#14191F]">
                    Belum ada pesanan di kategori ini
                  </h3>
                  <p className="text-xs text-[#6C7E8E] max-w-md mx-auto">
                    Pesanan otomatis muncul jika kamu checkout dengan email <strong>{user.email}</strong>.
                    Jika sebelumnya pesan pakai email lain, tambahkan nomor WhatsApp kamu di tab{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('PROFILE')}
                      className="text-[#5C7489] font-bold underline"
                    >
                      Profil &amp; Sinkron WA
                    </button>
                    .
                  </p>
                </div>
                <Link
                  href="/preorder/keychain-strava"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold transition-colors"
                >
                  <span>Pesan Keychain Custom 3D</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredOrders.map((o) => (
                  <div
                    key={o.id}
                    className="bg-white rounded-3xl border border-[#ECE6DC] p-5 sm:p-6 shadow-2xs space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F0EBE3]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-black text-[#14191F]">
                          #{o.orderNumber}
                        </span>
                        <span className="text-[11px] text-[#7A8B99]">
                          {new Date(o.createdAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDF3F7] text-[#3E5161]">
                          {o.type === 'PREORDER' ? 'Pre-Order 3D' : 'Pesanan Toko'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            o.paymentStatus === 'LUNAS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : o.paymentStatus === 'BATAL'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {o.paymentStatus === 'LUNAS'
                            ? 'Lunas'
                            : o.paymentStatus === 'BATAL'
                            ? 'Dibatalkan'
                            : 'Menunggu Pembayaran'}
                        </span>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[#FAF8F5] border border-[#DDD5C7] text-[#14191F]">
                          {o.orderStatus}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h3 className="text-sm sm:text-base font-bold text-[#14191F]">{o.title}</h3>
                        <p className="text-xs text-[#6C7E8E]">
                          Qty: <strong>{o.qty}</strong>
                          {o.keychainName ? ` • Nama cetak: ${o.keychainName}` : ''}
                        </p>
                        {(o.trackingNumber || o.courier) && (
                          <div className="inline-flex items-center gap-1.5 text-xs text-[#5C7489] font-medium pt-1">
                            <Truck className="w-3.5 h-3.5" />
                            <span>
                              {o.courier || 'Ekspedisi'}
                              {o.trackingNumber ? ` — Resi: ${o.trackingNumber}` : ''}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="text-lg font-black text-[#14191F] font-mono">
                          {formatRupiah(o.total)}
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {o.paymentStatus === 'PENDING' && o.paymentUrl && (
                            <a
                              href={o.paymentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <span>Bayar Sekarang</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {o.paymentStatus === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(o);
                                setCancelReason('Salah pilih varian');
                              }}
                              className="px-3.5 py-2 rounded-full bg-white hover:bg-red-50 border border-red-200 text-xs font-semibold text-red-600 inline-flex items-center gap-1.5 transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Batalkan</span>
                            </button>
                          )}
                          {(o.orderStatus === 'Dikirim' || o.orderStatus === 'SHIPPED') && (
                            <button
                              type="button"
                              disabled={confirmingDeliveryId === o.id}
                              onClick={() => handleConfirmDelivery(o)}
                              className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-50"
                            >
                              {confirmingDeliveryId === o.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <PackageCheck className="w-3.5 h-3.5" />
                              )}
                              <span>Pesanan Diterima</span>
                            </button>
                          )}
                          {(o.orderStatus === 'Selesai' || o.orderStatus === 'DELIVERED') &&
                            !o.customerReviewedAt && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget(o);
                                  setReviewRating(5);
                                  setReviewTitle('');
                                  setReviewContent('');
                                }}
                                className="px-4 py-2 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                              >
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                <span>Tulis Review</span>
                              </button>
                            )}
                          {o.customerReviewedAt && (
                            <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1">
                              <Star className="w-3 h-3 fill-emerald-600 text-emerald-600" />
                              <span>Sudah Diulas</span>
                            </span>
                          )}
                          <Link
                            href={`/track?orderId=${encodeURIComponent(o.orderNumber)}`}
                            className="px-4 py-2 rounded-full bg-[#FAF8F5] hover:bg-[#14191F] hover:text-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] transition-colors"
                          >
                            Lacak Detail
                          </Link>
                        </div>
                      </div>
                    </div>

                    {/* Pending / Failed Payment Helper Banner */}
                    {o.paymentStatus === 'PENDING' && (
                      <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-amber-900">
                            Menunggu Pembayaran / Gagal Bayar?
                          </p>
                          <p className="text-[11px] text-amber-800">
                            Jika pembayaran gagal, kedaluwarsa, atau kamu sudah checkout ulang di pesanan lain, kamu bisa langsung membatalkan tagihan ini.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(o);
                            setCancelReason('Pembayaran gagal / kedaluwarsa');
                          }}
                          className="px-4 py-2 rounded-full bg-white hover:bg-red-600 hover:text-white border border-red-200 text-red-600 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Batalkan Tagihan Ini</span>
                        </button>
                      </div>
                    )}

                    {/* Design Preview & Customer Approval Banner */}
                    {o.designPreviewUrl && o.designApprovalStatus === 'PENDING_APPROVAL' && (
                      <div className="p-4 rounded-2xl bg-[#EDF3F7] border border-[#C5D5E2] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={o.designPreviewUrl}
                            alt={`Preview Desain #${o.orderNumber}`}
                            className="w-14 h-14 rounded-xl object-cover border border-white shadow-xs bg-white shrink-0"
                          />
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#14191F]">
                              <Sparkles className="w-3.5 h-3.5 text-[#5C7489]" />
                              <span>Preview Desain Siap Di-Approve!</span>
                            </div>
                            <p className="text-[11px] text-[#44505C]">
                              Cek hasil desain kamu lalu klik Setujui agar langsung masuk proses cetak 3D, atau kirim catatan revisi.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDesignModalOrder(o);
                            setShowRevisionBox(false);
                            setRevisionComment('');
                          }}
                          className="px-4 py-2.5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Lihat &amp; Approve Desain</span>
                        </button>
                      </div>
                    )}

                    {o.designApprovalStatus === 'REVISION_REQUESTED' && (
                      <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                            <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                            <span>Revisi Desain Sedang Dikerjakan Studio</span>
                          </div>
                          {o.designRevisionNote && (
                            <p className="text-[11px] text-amber-800">
                              Catatan kamu: &ldquo;{o.designRevisionNote}&rdquo;
                            </p>
                          )}
                        </div>
                        {o.designPreviewUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setDesignModalOrder(o);
                              setShowRevisionBox(false);
                              setRevisionComment('');
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-white border border-amber-300 text-amber-900 text-[11px] font-bold hover:bg-amber-100 shrink-0"
                          >
                            Lihat Preview
                          </button>
                        )}
                      </div>
                    )}

                    {o.designPreviewUrl && o.designApprovalStatus === 'APPROVED' && (
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-[11px] text-emerald-900">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Desain sudah kamu setujui &amp; masuk produksi.</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDesignModalOrder(o);
                            setShowRevisionBox(false);
                            setRevisionComment('');
                          }}
                          className="font-bold text-emerald-800 hover:underline shrink-0"
                        >
                          Lihat Desain
                        </button>
                      </div>
                    )}

                    {/* Visual Order Progress Stepper */}
                    {(() => {
                      const stepIdx = getOrderStepIndex(o.orderStatus, o.paymentStatus);
                      if (stepIdx < 0) return null;
                      return (
                        <div className="pt-3 border-t border-[#F0EBE3]">
                          <div className="grid grid-cols-6 gap-1.5">
                            {PROGRESS_STEPS.map((st, idx) => {
                              const done = idx <= stepIdx;
                              const current = idx === stepIdx;
                              return (
                                <div key={st.key} className="space-y-1">
                                  <div
                                    className={`h-1.5 rounded-full transition-colors ${
                                      done ? 'bg-[#5C7489]' : 'bg-[#ECE6DC]'
                                    }`}
                                  />
                                  <div
                                    className={`text-[10px] truncate ${
                                      current
                                        ? 'font-black text-[#14191F]'
                                        : done
                                        ? 'font-semibold text-[#5C7489]'
                                        : 'text-[#9AA7B2]'
                                    }`}
                                  >
                                    {st.label}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PROFILE & WHATSAPP SYNC */}
        {activeTab === 'PROFILE' && (
          <form
            onSubmit={handleSaveProfile}
            className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-xs max-w-xl space-y-4"
          >
            <div>
              <h2 className="text-base font-black text-[#14191F]">Profil Akun &amp; Sinkronisasi</h2>
              <p className="text-xs text-[#6C7E8E] mt-0.5">
                Simpan nomor WhatsApp kamu di sini agar pesanan lama yang menggunakan nomor WA tersebut ikut tampil di dashboard.
              </p>
            </div>

            {profileMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                {profileMsg}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#556473] mb-1">Email Akun</label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1EA] border border-[#ECE6DC] text-[#7A8B99]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#556473] mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#556473] mb-1">Nomor WhatsApp</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#556473] mb-1">
                  Password Baru (Opsional — kosongkan jika tidak diubah)
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    minLength={6}
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Sembunyikan password' : 'Lihat password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8B99] hover:text-[#14191F] p-1"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {savingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Simpan Perubahan</span>
            </button>
          </form>
        )}
      </main>

      {/* Cancel Order Confirmation Modal */}
      {cancelTarget && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-white rounded-3xl p-6 border border-[#E5DFD4] shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-[#14191F]">Batalkan Pesanan?</h3>
                <p className="text-xs text-[#6C7E8E] mt-0.5">
                  Pesanan <strong className="font-mono">#{cancelTarget.orderNumber}</strong> ({cancelTarget.title}) akan dibatalkan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1.5 rounded-xl hover:bg-[#FAF8F5] text-[#7A8B99]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-semibold text-[#556473]">Alasan Pembatalan</label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Pembayaran gagal / kedaluwarsa',
                  'Checkout dobel (sudah bayar di pesanan lain)',
                  'Salah pilih varian',
                  'Salah alamat / kurir',
                  'Ingin ubah pesanan',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCancelReason(preset)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      cancelReason === preset
                        ? 'bg-[#14191F] text-white border-[#14191F]'
                        : 'bg-[#FAF8F5] text-[#556473] border-[#DDD5C7]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Tulis alasan singkat..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#556473]"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleConfirmCancel}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {cancelling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{cancelling ? 'Membatalkan...' : 'Ya, Batalkan Pesanan'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Design Preview Approval & Revision Modal */}
      {designModalOrder && designModalOrder.designPreviewUrl && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs overflow-y-auto"
        >
          <div className="w-full max-w-xl bg-white rounded-3xl border border-[#E5DFD4] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="p-5 sm:p-6 border-b border-[#ECE6DC] bg-[#FAF8F5] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-black text-[#14191F]">
                    #{designModalOrder.orderNumber}
                  </span>
                  {designModalOrder.designApprovalStatus === 'APPROVED' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Desain Disetujui
                    </span>
                  )}
                  {designModalOrder.designApprovalStatus === 'PENDING_APPROVAL' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                      Menunggu Approval Kamu
                    </span>
                  )}
                  {designModalOrder.designApprovalStatus === 'REVISION_REQUESTED' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                      Revisi Sedang Diproses
                    </span>
                  )}
                </div>
                <h3 className="text-base font-black text-[#14191F] mt-1">
                  Preview Desain Keychain Custom
                </h3>
                <p className="text-xs text-[#6C7E8E]">{designModalOrder.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setDesignModalOrder(null)}
                className="p-1.5 rounded-xl hover:bg-white text-[#7A8B99]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              <div className="rounded-2xl overflow-hidden border border-[#ECE6DC] bg-[#FAF8F5] flex items-center justify-center">
                <a
                  href={designModalOrder.designPreviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Klik untuk lihat ukuran penuh"
                  className="block w-full"
                >
                  <img
                    src={designModalOrder.designPreviewUrl}
                    alt={`Preview Desain #${designModalOrder.orderNumber}`}
                    className="w-full max-h-[380px] object-contain mx-auto"
                  />
                </a>
              </div>
              <p className="text-[11px] text-[#7A8B99] text-center">
                Klik gambar di atas untuk memperbesar di tab baru.
              </p>

              {/* Proactive 3D Filament Spec Info so customers understand 2D preview vs 3D physical print */}
              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC] text-[11px] text-[#44505C] space-y-1.5">
                <p className="font-bold text-[#14191F]">
                  Info Hasil Cetak 3D Fisik (Multi-Warna Filament PLA+):
                </p>
                <p className="leading-relaxed">
                  Gambar di atas adalah <strong>preview 2D</strong> untuk pengecekan jalur rute &amp; penulisan data. Hasil fisik keychain dicetak 3D timbul menggunakan filament solid:
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-0.5 text-[11px]">
                  <li>• <strong>Base Card:</strong> Filament Hitam</li>
                  <li>• <strong>Base Map 3D:</strong> Filament Abu-abu (relief)</li>
                  <li>• <strong>Garis Rute Timbul:</strong> Orange / Biru (kontras)</li>
                  <li>• <strong>Dot Start &amp; Finish:</strong> Hijau &amp; Hitam–Putih</li>
                </ul>
                <div className="pt-1.5">
                  <a
                    href="/preorder/keychain-strava"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#14191F] hover:text-white border border-[#DDD5C7] text-[11px] font-bold text-[#14191F] transition-colors"
                  >
                    <span>Lihat Contoh Hasil Fisik 3D di Website</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {designModalOrder.designPreviewNote && (
                <div className="p-3.5 rounded-2xl bg-[#EDF3F7]/70 border border-[#C5D5E2] text-xs text-[#14191F]">
                  <span className="font-bold block text-[11px] text-[#3E5161] mb-0.5">
                    Catatan Desainer Studio:
                  </span>
                  <p>{designModalOrder.designPreviewNote}</p>
                </div>
              )}

              {designModalOrder.designRevisionHistory &&
                designModalOrder.designRevisionHistory.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs space-y-1.5">
                    <span className="font-bold text-[11px] text-amber-900 block">
                      Riwayat Catatan Revisi Kamu:
                    </span>
                    {designModalOrder.designRevisionHistory.map((rev, i) => (
                      <div key={i} className="text-[11px] text-amber-900">
                        <span className="font-mono text-[10px] text-amber-700">
                          {new Date(rev.requestedAt).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          :
                        </span>{' '}
                        {rev.note}
                      </div>
                    ))}
                  </div>
                )}

              {designModalOrder.designApprovalStatus !== 'APPROVED' && (
                <div className="space-y-3 pt-2 border-t border-[#F0EBE3]">
                  {!showRevisionBox ? (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <button
                        type="button"
                        disabled={submittingDesignAction}
                        onClick={handleApproveDesign}
                        className="flex-1 py-3 px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                      >
                        {submittingDesignAction ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>Setujui Desain &amp; Lanjut Cetak 3D</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingDesignAction}
                        onClick={() => setShowRevisionBox(true)}
                        className="py-3 px-5 rounded-full bg-white hover:bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Minta Revisi</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE6DC]">
                      <label className="block text-xs font-bold text-[#14191F]">
                        Tulis Komentar / Detail Revisi Desain
                      </label>
                      <textarea
                        rows={3}
                        value={revisionComment}
                        onChange={(e) => setRevisionComment(e.target.value)}
                        placeholder="Contoh: Tolong ejaan nama di bawah diganti jadi 'BUDI S.', dan jaraknya dibulatkan 10.5 km ya..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowRevisionBox(false)}
                          className="px-4 py-2 rounded-full border border-[#DDD5C7] text-xs font-semibold text-[#556473] bg-white"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={submittingDesignAction || !revisionComment.trim()}
                          onClick={handleSubmitRevision}
                          className="px-5 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {submittingDesignAction ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>Kirim Permintaan Revisi</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Write Product Review Modal */}
      {reviewTarget && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md bg-white rounded-3xl p-6 border border-[#E5DFD4] shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-[#14191F]">Tulis Review &amp; Rating</h3>
                <p className="text-xs text-[#6C7E8E] mt-0.5">
                  Pesanan <strong className="font-mono">#{reviewTarget.orderNumber}</strong> • {reviewTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 rounded-xl hover:bg-[#FAF8F5] text-[#7A8B99]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-center py-2 bg-[#FAF8F5] rounded-2xl border border-[#ECE6DC]">
              <p className="text-[11px] font-bold text-[#556473]">Bagaimana hasil Keychain Custom kamu?</p>
              <div className="flex items-center justify-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-1 transition-transform hover:scale-110"
                    aria-label={`Bintang ${star}`}
                  >
                    <Star
                      className={`w-7 h-7 ${
                        star <= reviewRating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-[#D6CEC2]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <p className="text-[11px] font-semibold text-[#5C7489]">
                {reviewRating === 5
                  ? 'Sangat Puas!'
                  : reviewRating === 4
                  ? 'Puas'
                  : reviewRating === 3
                  ? 'Cukup Baik'
                  : reviewRating === 2
                  ? 'Kurang Puas'
                  : 'Perlu Perbaikan'}
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#556473] mb-1">
                  Judul Singkat (Opsional)
                </label>
                <input
                  type="text"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="cth: Detail rute 3D-nya rapi banget!"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#556473] mb-1">
                  Ulasan Kamu *
                </label>
                <textarea
                  rows={3}
                  required
                  value={reviewContent}
                  onChange={(e) => setReviewContent(e.target.value)}
                  placeholder="Ceritakan pengalaman pesan, hasil cetak 3D, dan pengiriman..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 rounded-full border border-[#DDD5C7] text-xs font-semibold text-[#556473]"
              >
                Nanti Saja
              </button>
              <button
                type="submit"
                disabled={submittingReview || !reviewContent.trim()}
                className="px-5 py-2 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {submittingReview ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                )}
                <span>{submittingReview ? 'Mengirim...' : 'Kirim Review'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <Footer />
    </div>
  );
}
