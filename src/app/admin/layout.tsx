'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/authContext';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { ToastProvider } from '@/lib/toastContext';
import { Lock, KeyRound, User, ArrowLeft } from 'lucide-react';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { isAdmin, isLoading: authLoading, login } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');

    const res = await login(password, username);
    if (!res.success) {
      setLoginError(res.error || 'Username atau password salah');
    }
    setLoggingIn(false);
  };

  return (
    <ToastProvider>
      {authLoading ? (
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center">
          <div className="text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#5C7489] border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="text-sm text-[#7A8B99] font-medium">Memuat sesi admin...</p>
          </div>
        </div>
      ) : !isAdmin ? (
        <div className="min-h-screen bg-[#F8F6F1] flex flex-col justify-center items-center px-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-8 sm:p-10 border border-[#E5DFD4] shadow-lg space-y-6">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#EDF3F7] text-[#5C7489] flex items-center justify-center mx-auto mb-2">
                <Lock className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-black tracking-tight text-[#14191F]">
                where<span className="text-[#5C7489]">is</span>it
              </h1>
              <p className="text-xs uppercase tracking-widest text-[#7A8B99] font-semibold">
                Studio Admin Portal
              </p>
            </div>

            {loginError && (
              <div className="p-3.5 bg-red-50 text-red-700 text-xs rounded-2xl border border-red-200 text-center font-medium">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#7A8B99] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full h-11 pl-11 pr-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#7A8B99] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password admin"
                    className="w-full h-11 pl-11 pr-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loggingIn || !password}
                className="w-full h-12 rounded-full bg-[#14191F] text-white text-sm font-semibold hover:bg-[#5C7489] transition-colors shadow-sm disabled:opacity-50"
              >
                {loggingIn ? 'Memverifikasi...' : 'Masuk Dashboard'}
              </button>
            </form>

            <div className="pt-4 border-t border-[#ECE6DC] flex justify-center">
              <Link
                href="/"
                className="text-xs font-semibold text-[#5C7489] hover:text-[#14191F] flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Website</span>
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div data-lenis-prevent className="h-screen overflow-hidden bg-[#F7F6F2] flex text-[#14191F]">
          <AdminSidebar
            isOpen={mobileSidebarOpen}
            onClose={() => setMobileSidebarOpen(false)}
          />
          <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
            <AdminHeader
              onToggleSidebar={() => setMobileSidebarOpen((prev) => !prev)}
            />
            <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 lg:p-10">
              {children}
            </main>
          </div>
        </div>
      )}
    </ToastProvider>
  );
}
