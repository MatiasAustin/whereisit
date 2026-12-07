'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/authContext';
import { supabase } from '@/lib/supabase';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { ToastProvider } from '@/lib/toastContext';
import { Lock, KeyRound, User, ArrowLeft, Mail, CheckCircle2, Loader2, Eye, EyeOff } from 'lucide-react';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { isAdmin, isLoading: authLoading, login, loginWithSupabaseToken } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccess, setLoginSuccess] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Reset password mode
  const [authView, setAuthView] = useState<'LOGIN' | 'FORGOT' | 'COMPLETE_RESET'>('LOGIN');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const oauthProcessedRef = useRef(false);

  // Handle Google OAuth callback & Supabase password recovery callback
  useEffect(() => {
    if (!supabase || isAdmin) return;

    const handleSession = async (accessToken: string, isRecovery: boolean) => {
      if (isRecovery) {
        setRecoveryToken(accessToken);
        setAuthView('COMPLETE_RESET');
        setLoginError('');
        return;
      }

      if (oauthProcessedRef.current) return;
      oauthProcessedRef.current = true;
      setGoogleLoading(true);
      setLoginError('');

      const res = await loginWithSupabaseToken(accessToken);
      if (!res.success) {
        setLoginError(res.error || 'Login Google gagal.');
        await supabase?.auth.signOut().catch(() => {});
        oauthProcessedRef.current = false;
      }
      setGoogleLoading(false);
    };

    const urlParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const hashParams =
      typeof window !== 'undefined' && window.location.hash
        ? new URLSearchParams(window.location.hash.replace(/^#/, ''))
        : null;
    const isRecoveryUrl =
      urlParams?.get('reset') === '1' || hashParams?.get('type') === 'recovery';

    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.access_token) {
        handleSession(data.session.access_token, isRecoveryUrl);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session?.access_token) {
        handleSession(session.access_token, true);
      } else if (event === 'SIGNED_IN' && session?.access_token) {
        handleSession(session.access_token, isRecoveryUrl);
      }
    });

    return () => {
      sub?.subscription?.unsubscribe();
    };
  }, [isAdmin, loginWithSupabaseToken]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    setLoginSuccess('');

    const res = await login(password, username.trim() || 'admin');
    if (!res.success) {
      setLoginError(res.error || 'Username / email atau password salah');
    }
    setLoggingIn(false);
  };

  const handleGoogleLogin = async () => {
    if (!supabase) {
      setLoginError('Supabase belum terkonfigurasi untuk Login Google.');
      return;
    }
    setGoogleLoading(true);
    setLoginError('');
    setLoginSuccess('');

    try {
      const redirectTo = `${window.location.origin}/admin`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        setLoginError(
          error.message.includes('provider is not enabled')
            ? 'Provider Google belum diaktifkan di Supabase Dashboard (Authentication → Providers → Google).'
            : error.message
        );
        setGoogleLoading(false);
      }
    } catch (err: any) {
      setLoginError(err?.message || 'Gagal memulai login Google.');
      setGoogleLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    setLoginSuccess('');

    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request_reset', email: resetEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(data.error || 'Gagal mengirim email reset password.');
      } else {
        setLoginSuccess(data.message);
      }
    } catch {
      setLoginError('Gagal terhubung ke server.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setLoginError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLoginError('Konfirmasi password tidak cocok.');
      return;
    }
    setLoggingIn(true);
    setLoginError('');
    setLoginSuccess('');

    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete_reset',
          accessToken: recoveryToken,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(data.error || 'Gagal mereset password.');
      } else {
        setLoginSuccess(data.message || 'Password berhasil diperbarui! Silakan login.');
        await supabase?.auth.signOut().catch(() => {});
        setNewPassword('');
        setConfirmPassword('');
        setAuthView('LOGIN');
      }
    } catch {
      setLoginError('Gagal terhubung ke server.');
    } finally {
      setLoggingIn(false);
    }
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
        <div className="min-h-screen bg-[#F8F6F1] flex flex-col justify-center items-center px-4 py-8">
          <div className="w-full max-w-md bg-white rounded-3xl p-7 sm:p-9 border border-[#E5DFD4] shadow-lg space-y-5">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#EDF3F7] text-[#5C7489] flex items-center justify-center mx-auto mb-2">
                <Lock className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-black tracking-tight text-[#14191F]">
                where<span className="text-[#5C7489]">is</span>it
              </h1>
              <p className="text-xs uppercase tracking-widest text-[#7A8B99] font-semibold">
                {authView === 'LOGIN'
                  ? 'Studio Admin Portal'
                  : authView === 'FORGOT'
                  ? 'Reset Password Admin'
                  : 'Buat Password Baru'}
              </p>
            </div>

            {loginError && (
              <div className="p-3.5 bg-red-50 text-red-700 text-xs rounded-2xl border border-red-200 text-center font-medium">
                {loginError}
              </div>
            )}

            {loginSuccess && (
              <div className="p-3.5 bg-emerald-50 text-emerald-800 text-xs rounded-2xl border border-emerald-200 text-center font-medium flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{loginSuccess}</span>
              </div>
            )}

            {authView === 'LOGIN' && (
              <>
                {/* Free Google OAuth Button via Supabase Auth */}
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={googleLoading || loggingIn}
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
                  <span>{googleLoading ? 'Memverifikasi akun Google...' : 'Masuk dengan Google'}</span>
                </button>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[#ECE6DC]" />
                  <span className="px-3 text-[11px] font-semibold text-[#7A8B99] uppercase">
                    atau login password
                  </span>
                  <div className="flex-grow border-t border-[#ECE6DC]" />
                </div>

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                      Username / Email Tim
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#7A8B99] absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="admin atau email@gmail.com"
                        className="w-full h-11 pl-11 pr-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-[#44505C]">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthView('FORGOT');
                          setLoginError('');
                          setLoginSuccess('');
                        }}
                        className="text-[11px] font-semibold text-[#5C7489] hover:text-[#14191F] hover:underline"
                      >
                        Lupa password?
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#7A8B99] absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan password admin"
                        className="w-full h-11 pl-11 pr-11 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#7A8B99] hover:text-[#14191F] p-1"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loggingIn || googleLoading || !password}
                    className="w-full h-12 rounded-full bg-[#14191F] text-white text-sm font-semibold hover:bg-[#5C7489] transition-colors shadow-sm disabled:opacity-50"
                  >
                    {loggingIn ? 'Memverifikasi...' : 'Masuk Dashboard'}
                  </button>
                </form>
              </>
            )}

            {authView === 'FORGOT' && (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <p className="text-xs text-[#556473] text-center leading-relaxed">
                  Masukkan email admin/tim yang terdaftar. Kami akan mengirim tautan reset password ke email kamu.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Email Terdaftar
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#7A8B99] absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="whereisit26@gmail.com"
                      className="w-full h-11 pl-11 pr-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loggingIn || !resetEmail}
                  className="w-full h-12 rounded-full bg-[#14191F] text-white text-sm font-semibold hover:bg-[#5C7489] transition-colors shadow-sm disabled:opacity-50"
                >
                  {loggingIn ? 'Mengirim link reset...' : 'Kirim Link Reset Password'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthView('LOGIN');
                    setLoginError('');
                    setLoginSuccess('');
                  }}
                  className="w-full text-xs font-semibold text-[#5C7489] hover:text-[#14191F]"
                >
                  ← Kembali ke Login
                </button>
              </form>
            )}

            {authView === 'COMPLETE_RESET' && (
              <form onSubmit={handleCompleteReset} className="space-y-4">
                <p className="text-xs text-[#556473] text-center">
                  Masukkan password baru untuk akun admin kamu (minimal 6 karakter).
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Password Baru
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full h-11 px-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Ulangi Password Baru
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang password baru"
                    className="w-full h-11 px-4 rounded-2xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#5C7489]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full h-12 rounded-full bg-[#14191F] text-white text-sm font-semibold hover:bg-[#5C7489] transition-colors shadow-sm disabled:opacity-50"
                >
                  {loggingIn ? 'Menyimpan...' : 'Simpan Password Baru'}
                </button>
              </form>
            )}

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
