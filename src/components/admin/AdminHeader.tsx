'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, LogOut, Menu, RefreshCw, Package, ShoppingBag, CreditCard, Layers } from 'lucide-react';
import { useAuth } from '@/lib/authContext';

interface AdminHeaderProps {
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onToggleSidebar?: () => void;
}

export function AdminHeader({ onRefresh, isRefreshing, onToggleSidebar }: AdminHeaderProps) {
  const { logout } = useAuth();

  return (
    <header className="bg-white border-b border-[#ECE6DC] h-16 flex items-center justify-between px-4 sm:px-6 lg:px-10 sticky top-0 z-20 gap-3">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden h-9 w-9 rounded-xl text-[#14191F] hover:bg-[#FAF8F5] border border-[#DDD5C7] transition-colors flex items-center justify-center shrink-0"
            title="Buka Menu"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <Link
          href="/admin/orders"
          className="h-9 px-3.5 rounded-xl bg-[#FAF8F5] hover:bg-[#ECE6DC] text-xs font-semibold text-[#14191F] inline-flex items-center gap-1.5 border border-[#E8E2D7] transition-colors whitespace-nowrap"
        >
          <ShoppingBag className="w-3.5 h-3.5 text-[#5C7489]" />
          <span>Pantau Penjualan</span>
        </Link>

        <Link
          href="/admin/production"
          className="h-9 px-3.5 rounded-xl bg-[#FAF8F5] hover:bg-[#ECE6DC] text-xs font-semibold text-[#14191F] inline-flex items-center gap-1.5 border border-[#E8E2D7] transition-colors whitespace-nowrap"
        >
          <Layers className="w-3.5 h-3.5 text-[#5C7489]" />
          <span>Produksi</span>
        </Link>

        <Link
          href="/admin/products"
          className="h-9 px-3.5 rounded-xl bg-[#FAF8F5] hover:bg-[#ECE6DC] text-xs font-semibold text-[#14191F] inline-flex items-center gap-1.5 border border-[#E8E2D7] transition-colors whitespace-nowrap"
        >
          <Package className="w-3.5 h-3.5 text-[#5C7489]" />
          <span>Kelola Produk</span>
        </Link>

        <Link
          href="/admin/settings/payments"
          className="hidden sm:inline-flex h-9 px-3.5 rounded-xl bg-[#FAF8F5] hover:bg-[#ECE6DC] text-xs font-semibold text-[#14191F] items-center gap-1.5 border border-[#E8E2D7] transition-colors whitespace-nowrap"
        >
          <CreditCard className="w-3.5 h-3.5 text-[#5C7489]" />
          <span>Payment Gateway</span>
        </Link>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="h-9 px-3 rounded-xl text-[#556473] hover:text-[#14191F] hover:bg-[#FAF8F5] transition-colors inline-flex items-center gap-1.5 text-xs font-medium"
            title="Segarkan Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>
        )}

        <Link
          href="/"
          target="_blank"
          className="h-9 px-3.5 rounded-xl text-xs font-semibold text-[#5C7489] hover:text-[#14191F] hover:bg-[#FAF8F5] transition-colors inline-flex items-center gap-1.5 border border-[#E8E2D7] whitespace-nowrap"
        >
          <span className="hidden sm:inline">Lihat Website</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>

        <button
          onClick={() => logout()}
          className="h-9 px-3.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl transition-colors border border-red-200 inline-flex items-center gap-1.5 whitespace-nowrap"
          title="Keluar dari Admin"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Keluar</span>
        </button>
      </div>
    </header>
  );
}
