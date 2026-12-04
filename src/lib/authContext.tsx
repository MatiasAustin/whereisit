'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export interface AdminUserInfo {
  name: string;
  email: string;
  role: string;
}

interface AuthContextType {
  isAdmin: boolean;
  adminUser: AdminUserInfo | null;
  isLoading: boolean;
  login: (passwordOrPasscode: string, username?: string) => Promise<{ success: boolean; error?: string }>;
  loginWithSupabaseToken: (accessToken: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminUserInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const checkSession = async () => {
    try {
      const res = await fetch('/api/admin/session', { cache: 'no-store' });
      const data = await res.json();
      const authed = Boolean(data.authenticated);
      setIsAdmin(authed);
      if (authed) {
        setAdminUser({
          name: data.username || 'admin',
          email: data.email || 'whereisit26@gmail.com',
          role: data.role || 'OWNER',
        });
      } else {
        setAdminUser(null);
      }
    } catch {
      setIsAdmin(false);
      setAdminUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkSession();
  }, []);

  const login = async (passwordOrPasscode: string, username: string = 'admin') => {
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password: passwordOrPasscode,
          passcode: passwordOrPasscode,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsAdmin(true);
        setAdminUser({
          name: data.username || username,
          email: data.email || '',
          role: data.role || 'ADMIN',
        });
        return { success: true };
      }
      return { success: false, error: data.error || 'Autentikasi gagal' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Kesalahan jaringan' };
    }
  };

  const loginWithSupabaseToken = async (accessToken: string) => {
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'supabase_oauth',
          accessToken,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsAdmin(true);
        setAdminUser({
          name: data.username || 'Admin',
          email: data.email || '',
          role: data.role || 'ADMIN',
        });
        return { success: true };
      }
      return { success: false, error: data.error || 'Login Google tidak diizinkan' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Kesalahan jaringan' };
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/admin/session', { method: 'DELETE' });
      if (supabase) {
        await supabase.auth.signOut().catch(() => {});
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsAdmin(false);
      setAdminUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isAdmin,
        adminUser,
        isLoading,
        login,
        loginWithSupabaseToken,
        logout,
        checkSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
