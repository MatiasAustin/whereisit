'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Logo from '@/components/brand/Logo';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Users,
  FileText,
  Settings,
  BarChart3,
  Megaphone,
  ChevronDown,
  ExternalLink,
  Layers,
  Lightbulb,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/authContext';

interface NavSubItem {
  name: string;
  href: string;
}

interface NavItem {
  name: string;
  icon: React.ElementType;
  href?: string;
  subItems?: NavSubItem[];
}

interface AdminSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function AdminSidebar({ isOpen = false, onClose }: AdminSidebarProps) {
  const pathname = usePathname();
  const { logout } = useAuth();

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    Penjualan: true,
    Produk: true,
    Konten: true,
    Pengaturan: true,
  });

  const toggleSection = (name: string) => {
    setOpenSections((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const [logoUrl, setLogoUrl] = React.useState<string | undefined>(undefined);
  React.useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          setLogoUrl(d.data.footerLogoUrl || d.data.logoUrl || undefined);
        }
      })
      .catch(() => {});

    const handleBrandUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ logoUrl?: string; footerLogoUrl?: string }>).detail;
      if (detail) {
        setLogoUrl(detail.footerLogoUrl || detail.logoUrl || undefined);
      }
    };
    window.addEventListener('whereisit:brand-updated', handleBrandUpdated);
    return () => window.removeEventListener('whereisit:brand-updated', handleBrandUpdated);
  }, []);

  const navItems: NavItem[] = [
    { name: 'Ringkasan', href: '/admin', icon: LayoutDashboard },
    { name: 'Produksi & Batch', href: '/admin/production', icon: Layers },
    {
      name: 'Penjualan',
      icon: ShoppingBag,
      subItems: [
        { name: 'Pesanan & Pre-Order', href: '/admin/orders' },
        { name: 'Draft Order', href: '/admin/orders/draft' },
      ],
    },
    {
      name: 'Produk',
      icon: Package,
      subItems: [
        { name: 'Semua Produk', href: '/admin/products' },
        { name: 'Media & Varian', href: '/admin/products/media' },
        { name: 'Stok & Inventori', href: '/admin/products/inventory' },
        { name: 'Koleksi', href: '/admin/products/collections' },
        { name: 'Ulasan', href: '/admin/products/reviews' },
      ],
    },
    { name: 'Pelanggan', href: '/admin/customers', icon: Users },
    { name: 'INSPO Board', href: '/admin/inspo', icon: Lightbulb },
    {
      name: 'Konten',
      icon: FileText,
      subItems: [
        { name: 'Editor Beranda', href: '/admin/content/homepage' },
        { name: 'Pengumuman', href: '/admin/content/announcements' },
        { name: 'Diskon & Promo', href: '/admin/marketing/discounts' },
      ],
    },
    { name: 'Analitik', href: '/admin/analytics', icon: BarChart3 },
    {
      name: 'Pengaturan',
      icon: Settings,
      subItems: [
        { name: 'Payment Gateways', href: '/admin/settings/payments' },
        { name: 'Profil Toko', href: '/admin/settings/store' },
        { name: 'Tim & Akses Admin', href: '/admin/settings/team' },
        { name: 'Email Notifikasi', href: '/admin/marketing/email' },
        { name: 'Kurir & Ongkir', href: '/admin/settings/shipping' },
        { name: 'Database Supabase', href: '/admin/settings/database' },
        { name: 'MCP / Integrasi', href: '/admin/settings/mcp' },
      ],
    },
  ];

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'w-64 bg-[#14191F] text-[#8E9FAA] h-screen flex flex-col z-50 transition-transform duration-200 select-none shrink-0 overflow-hidden',
          'fixed inset-y-0 left-0 lg:static lg:translate-x-0 border-r border-[#232D37]',
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Header */}
        <div className="p-6 border-b border-[#232D37] flex items-center justify-between shrink-0">
          <Logo customLogoUrl={logoUrl} variant="full" theme="dark" size="sm" href="/admin" />

          <div className="flex items-center gap-1">
            <Link
              href="/"
              target="_blank"
              className="p-2 rounded-xl text-[#8E9FAA] hover:text-white hover:bg-[#1E2630] transition-colors"
              title="Buka Website"
            >
              <ExternalLink className="w-4 h-4" />
            </Link>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="lg:hidden p-2 rounded-xl text-[#8E9FAA] hover:text-white hover:bg-[#1E2630] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tree */}
        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain sidebar-scroll px-3.5 py-5 space-y-1.5">
          {navItems.map((item) => {
            const isActive =
              item.href === pathname ||
              (item.subItems &&
                item.subItems.some((sub) => pathname === sub.href || pathname.startsWith(sub.href)));

            if (item.subItems) {
              const isOpenSec = openSections[item.name];
              return (
                <div key={item.name} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleSection(item.name)}
                    className={cn(
                      'w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all',
                      isActive
                        ? 'text-white bg-[#1E2630]'
                        : 'text-[#8E9FAA] hover:text-white hover:bg-[#1A222A]'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive ? 'text-[#8BA1B4]' : 'text-[#6C7E8E]'
                        )}
                      />
                      <span>{item.name}</span>
                    </div>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 transition-transform duration-200 text-[#6C7E8E]',
                        isOpenSec ? 'rotate-180' : ''
                      )}
                    />
                  </button>

                  {isOpenSec && (
                    <div className="space-y-1 pl-9 pr-1 py-0.5">
                      {item.subItems.map((subItem) => {
                        const isSubActive = pathname === subItem.href;
                        return (
                          <Link
                            key={subItem.name}
                            href={subItem.href}
                            onClick={() => onClose?.()}
                            className={cn(
                              'block px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap',
                              isSubActive
                                ? 'bg-[#5C7489] text-white font-semibold'
                                : 'text-[#8E9FAA] hover:text-white hover:bg-[#1E2630]'
                            )}
                          >
                            {subItem.name}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.name}
                href={item.href!}
                onClick={() => onClose?.()}
                className={cn(
                  'flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all',
                  isActive
                    ? 'bg-[#5C7489] text-white font-semibold'
                    : 'text-[#8E9FAA] hover:text-white hover:bg-[#1A222A]'
                )}
              >
                <item.icon
                  className={cn('h-4 w-4 shrink-0', isActive ? 'text-white' : 'text-[#6C7E8E]')}
                />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-[#232D37] flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#5C7489] text-white flex items-center justify-center font-bold text-xs shrink-0">
              W
            </div>
            <div className="min-w-0">
              <p className="text-white font-semibold truncate">Admin Studio</p>
              <p className="text-[11px] text-[#6C7E8E] truncate">whereisit26@gmail.com</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
