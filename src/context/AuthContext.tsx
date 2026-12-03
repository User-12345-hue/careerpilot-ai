import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, setAccessToken } from '../services/apiClient';
import { User } from '../types/api';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'candidate' | 'recruiter';
    companyName?: string;
    jobTitle?: string;
  }) => Promise<{ user: User; verificationTokenPreview?: string }>;
  bootstrapAdmin: (payload: { email: string; fullName: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const restoreSession = async () => {
    try {
      const data = await apiFetch<{ accessToken: string; user: User }>('/auth/refresh', { method: 'POST' }, false);
      setAccessToken(data.accessToken);
      setUser(data.user);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    restoreSession();
  }, []);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ accessToken: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'candidate' | 'recruiter';
    companyName?: string;
    jobTitle?: string;
  }) => {
    const data = await apiFetch<{ accessToken: string; user: User; verificationTokenPreview?: string }>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    setAccessToken(data.accessToken);
    setUser(data.user);
    return { user: data.user, verificationTokenPreview: data.verificationTokenPreview };
  };

  const bootstrapAdmin = async (payload: { email: string; fullName: string; password: string }) => {
    const data = await apiFetch<{ accessToken: string; user: User }>('/auth/admin-bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' }, false);
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  const refreshUser = async () => {
    const me = await apiFetch<User>('/auth/me');
    setUser(me);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, bootstrapAdmin, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
