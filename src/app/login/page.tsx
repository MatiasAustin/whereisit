'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import { supabase } from '@/lib/supabase';
import {
  Mail,
  KeyRound,
  User,
  Phone,
  Loader2,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';

export default function CustomerLoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const oauthHandledRef = useRef(false);

  const getSafeNextPath = (): string | null => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const qNext = params.get('next') || sessionStorage.getItem('whereisit_login_next') || '';
    if (qNext && qNext.startsWith('/') && !qNext.startsWith('//')) {
      return qNext;
    }
    return null;
  };

  // Persist ?next=... so Google OAuth redirect keeps the destination
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qNext = params.get('next');
    if (qNext && qNext.startsWith('/') && !qNext.startsWith('//')) {
      sessionStorage.setItem('whereisit_login_next', qNext);
    }
  }, []);

  // If already logged in, redirect to next or /account
  useEffect(() => {
    fetch('/api/account/session', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated && d.user) {
          const nextPath = getSafeNextPath();
          if (nextPath) sessionStorage.removeItem('whereisit_login_next');
          router.replace(d.user.isAdmin ? '/admin' : nextPath || '/account');
        }
      })
      .catch(() => {});
  }, [router]);

  // Handle Google OAuth callback from Supabase
  useEffect(() => {
    if (!supabase) return;

    const exchangeToken = async (accessToken: string) => {
      if (oauthHandledRef.current) return;
      oauthHandledRef.current = true;
      setGoogleLoading(true);
      setError('');
      try {
        const res = await fetch('/api/account/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'supabase_oauth', accessToken }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error || 'Login Google gagal.');
          await supabase?.auth.signOut().catch(() => {});
          oauthHandledRef.current = false;
        } else {
          const nextPath = getSafeNextPath();
          if (nextPath) sessionStorage.removeItem('whereisit_login_next');
          router.replace(data.user?.isAdmin ? '/admin' : nextPath || data.redirectTo || '/account');
        }
      } catch {
        setError('Terjadi kesalahan jaringan saat memverifikasi akun Google.');
        oauthHandledRef.current = false;
      } finally {
        setGoogleLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.access_token) {
        exchangeToken(data.session.access_token);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.access_token) {
        exchangeToken(session.access_token);
      }
    });

    return () => {
      sub?.subscription?.unsubscribe();
    };
  }, [router]);

  const handleGoogleLogin = async () => {
    if (!supabase) {
      setError('Login Google belum terkonfigurasi.');
      return;
    }
    setGoogleLoading(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/login`,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (err) {
        setError(
          err.message.includes('provider is not enabled')
            ? 'Provider Google belum diaktifkan di Supabase Dashboard.'
            : err.message
        );
        setGoogleLoading(false);
      }
    } catch (e: any) {
      setError(e?.message || 'Gagal memulai login Google.');
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const res = await fetch('/api/account/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          tab === 'REGISTER'
            ? { mode: 'register', name, email, phone, password }
            : { mode: 'login', email, password }
        ),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Gagal masuk.');
      } else {
        setSuccess('Berhasil masuk! Mengarahkan ke dashboard...');
        const nextPath = getSafeNextPath();
        if (nextPath) sessionStorage.removeItem('whereisit_login_next');
        router.replace(data.user?.isAdmin ? '/admin' : nextPath || data.redirectTo || '/account');
      }
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#14191F]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#E5DFD4] shadow-lg p-7 sm:p-9 space-y-6">
          <div className="text-center space-y-1.5">
            <span className="text-[11px] uppercase tracking-widest font-bold text-[#5C7489]">
              Akun Pelanggan &amp; Tim
            </span>
            <h1 className="text-2xl font-black text-[#14191F] tracking-tight">
              {tab === 'LOGIN' ? 'Masuk ke WhereIsIt' : 'Buat Akun Baru'}
            </h1>
            <p className="text-xs text-[#6C7E8E]">
              {tab === 'LOGIN'
                ? 'Pantau semua pesanan, status cetak 3D, dan nomor resi kamu secara realtime.'
                : 'Daftar dengan email yang sama saat checkout agar pesananmu otomatis muncul.'}
            </p>
          </div>

          {/* Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#FAF8F5] border border-[#ECE6DC]">
            <button
              type="button"
              onClick={() => {
                setTab('LOGIN');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${
                tab === 'LOGIN' ? 'bg-[#14191F] text-white shadow-xs' : 'text-[#556473]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('REGISTER');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${
                tab === 'REGISTER' ? 'bg-[#14191F] text-white shadow-xs' : 'text-[#556473]'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 text-center font-medium">
              {error}
            </div>
          )}

          {success && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 text-center font-medium flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Google Login Button */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || loading}
            className="w-full h-12 rounded-full bg-white hover:bg-[#FAF8F5] text-[#14191F] text-sm font-semibold border border-[#DDD5C7] transition-all flex items-center justify-center gap-2.5 shadow-2xs disabled:opacity-50"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#5C7489]" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
            )}
            <span>
              {googleLoading
                ? 'Menghubungkan ke Google...'
                : tab === 'LOGIN'
                ? 'Lanjutkan dengan Google'
                : 'Daftar Cepat dengan Google'}
            </span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-[#ECE6DC]" />
            <span className="px-3 text-[11px] font-semibold text-[#7A8B99] uppercase">
              atau pakai email
            </span>
            <div className="flex-grow border-t border-[#ECE6DC]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'REGISTER' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1">
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#7A8B99] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama kamu"
                      className="w-full h-11 pl-10 pr-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1">
                    No. WhatsApp (Opsional — untuk sinkron pesanan)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#7A8B99] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full h-11 pl-10 pr-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#44505C] mb-1">
                Email {tab === 'LOGIN' ? 'atau Username Admin' : ''}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#7A8B99] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={tab === 'REGISTER' ? 'email' : 'text'}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@gmail.com"
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#44505C] mb-1">Password</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#7A8B99] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-11 pl-10 pr-11 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A8B99] hover:text-[#14191F] p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full h-12 rounded-full bg-[#14191F] hover:bg-[#5C7489] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>{tab === 'LOGIN' ? 'Masuk ke Dashboard' : 'Daftar & Masuk'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-[#ECE6DC] flex items-center justify-between text-xs text-[#6C7E8E]">
            <Link href="/track" className="hover:text-[#14191F] font-medium">
              Lacak tanpa login →
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 font-semibold text-[#5C7489] hover:text-[#14191F]"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Portal Admin</span>
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
