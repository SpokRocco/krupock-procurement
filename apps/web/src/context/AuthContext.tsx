import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { resolveObecAcademicInfoFromDate, RoleCode } from '@obec/shared';
import {
  apiRequest,
  AuthUser,
  clearStoredSession,
  getStoredSession,
  saveStoredSession,
  SchoolSettingsDto,
  setStoredPreviewGrade,
  setStoredPreviewRole,
} from '../lib/apiClient';

export const SCHOOL_GRADES_LIST = [
  'อ.3',
  'ป.1',
  'ป.2',
  'ป.3',
  'ป.4',
  'ป.5',
  'ป.6',
  'ม.1',
  'ม.2',
  'ม.3',
] as const;

interface LoginOptions {
  mode?: 'SUPER_ADMIN' | 'TEACHER_STAFF';
  homeroomGrade?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  settings: SchoolSettingsDto | null;
  previewRole: RoleCode | null;
  previewGrade: string | null;
  effectiveRole: RoleCode;
  activeHomeroomGrade: string | null;
  academicTerm: string;
  setAcademicTerm: (term: string) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  login: (username: string, password: string, opts?: LoginOptions) => Promise<void>;
  registerTeacher: (payload: {
    username: string;
    password: string;
    fullName: string;
    email?: string;
    position?: string;
    academicStanding?: string;
    learningArea?: string;
    phone?: string;
    homeroomGradeLevel?: string;
    avatarUrl?: string;
    inviteCode: string;
  }) => Promise<void>;
  logout: () => void;
  setPreviewRole: (role: RoleCode | null) => void;
  setPreviewGrade: (grade: string | null) => void;
  switchToSuperAdminMode: () => void;
  switchToHomeroomMode: (grade: string) => void;
  applyUpdatedSession: (accessToken: string, refreshToken: string, nextUser: AuthUser) => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const qc = useQueryClient();
  const initial = getStoredSession();
  const [user, setUser] = useState<AuthUser | null>(initial.user);
  const [settings, setSettings] = useState<SchoolSettingsDto | null>(null);
  const [previewRole, setPreviewRoleState] = useState<RoleCode | null>(initial.previewRole);
  const [previewGrade, setPreviewGradeState] = useState<string | null>(initial.previewGrade);
  const [academicTerm, setAcademicTerm] = useState(
    () => resolveObecAcademicInfoFromDate().termShortLabel
  );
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
        if (res.settings?.academicYear && res.settings?.semester) {
          setAcademicTerm(`ภาคเรียนที่ ${res.settings.semester}/${res.settings.academicYear}`);
        }
      }
    } catch {
      clearStoredSession();
      setUser(null);
      setPreviewRoleState(null);
      setPreviewGradeState(null);
    }
  };

  useEffect(() => {
    void refreshMe();
  }, []);

  const login = async (username: string, password: string, opts?: LoginOptions) => {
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

    if (res.user.role === 'SUPER_ADMIN' && opts?.mode === 'TEACHER_STAFF') {
      const targetGrade = opts.homeroomGrade || res.user.homeroomGradeLevel || 'ป.4';
      setStoredPreviewRole('TEACHER_STAFF');
      setStoredPreviewGrade(targetGrade);
      setPreviewRoleState('TEACHER_STAFF');
      setPreviewGradeState(targetGrade);
    } else if (res.user.role !== 'SUPER_ADMIN' && opts?.homeroomGrade) {
      setStoredPreviewRole(null);
      setStoredPreviewGrade(opts.homeroomGrade);
      setPreviewRoleState(null);
      setPreviewGradeState(opts.homeroomGrade);
    } else {
      setStoredPreviewRole(null);
      setStoredPreviewGrade(null);
      setPreviewRoleState(null);
      setPreviewGradeState(null);
    }

    setUser(res.user);
    void qc.invalidateQueries();
    await refreshMe();
  };

  const registerTeacher = async (payload: {
    username: string;
    password: string;
    fullName: string;
    email?: string;
    position?: string;
    academicStanding?: string;
    learningArea?: string;
    phone?: string;
    homeroomGradeLevel?: string;
    avatarUrl?: string;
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
    setStoredPreviewGrade(null);
    setPreviewRoleState(null);
    setPreviewGradeState(null);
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
    setPreviewGradeState(null);
    qc.clear();
  };

  const setPreviewRole = (role: RoleCode | null) => {
    if (user?.role !== 'SUPER_ADMIN') return;
    setStoredPreviewRole(role);
    setPreviewRoleState(role);
    if (!role || role === 'SUPER_ADMIN') {
      setStoredPreviewGrade(null);
      setPreviewGradeState(null);
    }
    void qc.invalidateQueries();
  };

  const setPreviewGrade = (grade: string | null) => {
    setStoredPreviewGrade(grade);
    setPreviewGradeState(grade);
    void qc.invalidateQueries();
  };

  const switchToSuperAdminMode = () => {
    if (user?.role !== 'SUPER_ADMIN') return;
    setStoredPreviewRole(null);
    setStoredPreviewGrade(null);
    setPreviewRoleState(null);
    setPreviewGradeState(null);
    void qc.invalidateQueries();
  };

  const switchToHomeroomMode = (grade: string) => {
    if (!user) return;
    if (user.role === 'SUPER_ADMIN') {
      setStoredPreviewRole('TEACHER_STAFF');
      setPreviewRoleState('TEACHER_STAFF');
    }
    setStoredPreviewGrade(grade);
    setPreviewGradeState(grade);
    void qc.invalidateQueries();
  };

  const applyUpdatedSession = (accessToken: string, refreshToken: string, nextUser: AuthUser) => {
    saveStoredSession(accessToken, refreshToken, nextUser);
    setUser(nextUser);
    void qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
  };

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const effectiveRole: RoleCode =
    user?.role === 'SUPER_ADMIN' && previewRole
      ? previewRole
      : user?.role || 'VIEWER_STUDENT';

  const activeHomeroomGrade =
    effectiveRole === 'SUPER_ADMIN'
      ? null
      : previewGrade || user?.homeroomGradeLevel || 'ป.4';

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        previewRole,
        previewGrade,
        effectiveRole,
        activeHomeroomGrade,
        academicTerm,
        setAcademicTerm,
        theme,
        toggleTheme,
        login,
        registerTeacher,
        logout,
        setPreviewRole,
        setPreviewGrade,
        switchToSuperAdminMode,
        switchToHomeroomMode,
        applyUpdatedSession,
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
