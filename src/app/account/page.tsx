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
  if (['Dibayar — Data Belum Lengkap', 'Data Diterima — Menunggu Konfirmasi Desain', 'Desain Dikonfirmasi', 'PROCESSING'].includes(orderStatus)) return 1;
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

  const loadDashboard = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const sessRes = await fetch('/api/account/session', { cache: 'no-store' });
      const sessJson = await sessRes.json();
      if (!sessJson.authenticated || !sessJson.user) {
        router.replace('/login');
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
        setOrders(ordJson.data.orders || []);
        setSummary(ordJson.data.summary || summary);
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
                          <Link
                            href={`/track?orderId=${encodeURIComponent(o.orderNumber)}`}
                            className="px-4 py-2 rounded-full bg-[#FAF8F5] hover:bg-[#14191F] hover:text-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] transition-colors"
                          >
                            Lacak Detail
                          </Link>
                        </div>
                      </div>
                    </div>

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
                {['Salah pilih varian', 'Salah alamat / kurir', 'Ingin ubah pesanan', 'Berubah pikiran'].map((preset) => (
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

      <Footer />
    </div>
  );
}
