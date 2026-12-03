import React, { createContext, useContext, useEffect, useState } from 'react';
import { RoleCode } from '@obec/shared';
import {
  apiRequest,
  AuthUser,
  clearStoredSession,
  getStoredSession,
  saveStoredSession,
  SchoolSettingsDto,
  setStoredPreviewRole,
} from '../lib/apiClient';

interface AuthContextValue {
  user: AuthUser | null;
  settings: SchoolSettingsDto | null;
  previewRole: RoleCode | null;
  effectiveRole: RoleCode;
  academicTerm: string;
  setAcademicTerm: (term: string) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  login: (username: string, password: string) => Promise<void>;
  registerTeacher: (payload: {
    username: string;
    password: string;
    fullName: string;
    email?: string;
    position?: string;
    academicStanding?: string;
    inviteCode: string;
  }) => Promise<void>;
  logout: () => void;
  setPreviewRole: (role: RoleCode | null) => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = getStoredSession();
  const [user, setUser] = useState<AuthUser | null>(initial.user);
  const [settings, setSettings] = useState<SchoolSettingsDto | null>(null);
  const [previewRole, setPreviewRoleState] = useState<RoleCode | null>(initial.previewRole);
  const [academicTerm, setAcademicTerm] = useState('ภาคเรียนที่ 2/2569');
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('krupock_theme') === 'dark' ? 'dark' : 'light'
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('krupock_theme', theme);
  }, [theme]);

  const refreshMe = async () => {
    if (!getStoredSession().accessToken) return;
    try {
      const res = await apiRequest<{
        ok: boolean;
        user: AuthUser;
        settings: SchoolSettingsDto;
      }>('/auth/me');
      if (res.ok) {
        setUser(res.user);
        setSettings(res.settings);
      }
    } catch {
      clearStoredSession();
      setUser(null);
      setPreviewRoleState(null);
    }
  };

  useEffect(() => {
    void refreshMe();
  }, []);

  const login = async (username: string, password: string) => {
    const res = await apiRequest<{
      ok: boolean;
      accessToken: string;
      refreshToken: string;
      user: AuthUser;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    saveStoredSession(res.accessToken, res.refreshToken, res.user);
    setStoredPreviewRole(null);
    setPreviewRoleState(null);
    setUser(res.user);
    await refreshMe();
  };

  const registerTeacher = async (payload: {
    username: string;
    password: string;
    fullName: string;
    email?: string;
    position?: string;
    academicStanding?: string;
    inviteCode: string;
  }) => {
    const res = await apiRequest<{
      ok: boolean;
      accessToken: string;
      refreshToken: string;
      user: AuthUser;
    }>('/auth/register-teacher', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    saveStoredSession(res.accessToken, res.refreshToken, res.user);
    setStoredPreviewRole(null);
    setPreviewRoleState(null);
    setUser(res.user);
    await refreshMe();
  };

  const logout = () => {
    const rt = getStoredSession().refreshToken;
    if (rt) {
      void apiRequest('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: rt }),
      }).catch(() => {});
    }
    clearStoredSession();
    setUser(null);
    setPreviewRoleState(null);
  };

  const setPreviewRole = (role: RoleCode | null) => {
    if (user?.role !== 'SUPER_ADMIN') return;
    setStoredPreviewRole(role);
    setPreviewRoleState(role);
  };

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const effectiveRole: RoleCode =
    user?.role === 'SUPER_ADMIN' && previewRole
      ? previewRole
      : user?.role || 'VIEWER_STUDENT';

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        previewRole,
        effectiveRole,
        academicTerm,
        setAcademicTerm,
        theme,
        toggleTheme,
        login,
        registerTeacher,
        logout,
        setPreviewRole,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
