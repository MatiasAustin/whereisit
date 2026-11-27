'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

interface AuthContextType {
  isAdmin: boolean;
  isLoading: boolean;
  login: (passwordOrPasscode: string, username?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const checkSession = async () => {
    try {
      const res = await fetch('/api/admin/session');
      const data = await res.json();
      setIsAdmin(Boolean(data.authenticated));
    } catch {
      setIsAdmin(false);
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
        return { success: true };
      }
      return { success: false, error: data.error || 'Autentikasi gagal' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Kesalahan jaringan' };
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/admin/session', { method: 'DELETE' });
    } catch (e) {
      console.error(e);
    } finally {
      setIsAdmin(false);
    }
  };

  return (
    <AuthContext.Provider value={{ isAdmin, isLoading, login, logout, checkSession }}>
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
