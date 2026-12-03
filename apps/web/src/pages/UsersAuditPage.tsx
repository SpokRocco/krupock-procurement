import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ROLE_METADATA, RoleCode } from '@obec/shared';
import { History, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';

export const UsersAuditPage: React.FC = () => {
  const { user, settings, refreshMe } = useAuth();
  const qc = useQueryClient();

  const [directorInput, setDirectorInput] = useState(settings?.directorName || '');
  const [newUser, setNewUser] = useState({ username: '', fullName: '', position: '', role: 'TEACHER_STAFF' as RoleCode });

  const { data: usersData } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        users: Array<{ id: string; username: string; fullName: string; position: string; role: RoleCode; isActive: boolean }>;
      }>('/users'),
  });

  const { data: logsData } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        logs: Array<{ id: string; userName: string; userRole: RoleCode; action: string; module: string; summary: string; createdAt: string }>;
      }>('/audit-logs'),
  });

  const updateDirectorMutation = useMutation({
    mutationFn: () =>
      apiRequest('/settings', {
        method: 'PATCH',
        body: JSON.stringify({ directorName: directorInput }),
      }),
    onSuccess: async () => {
      await refreshMe();
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      }),
    onSuccess: () => {
      setNewUser({ username: '', fullName: '', position: '', role: 'TEACHER_STAFF' });
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  return (
    <div className="space-y-5">
      {/* Deferred Director Name Setting */}
      {user?.role === 'SUPER_ADMIN' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <h2 className="text-sm font-extrabold">กำหนดชื่อผู้อำนวยการสถานศึกษา (กรอกภายหลังได้)</h2>
            <p className="text-slate-500">ระบบเว้นว่างเริ่มต้นไว้ให้คุณมากรอกเมื่อพร้อม ชื่อนี้จะซิงค์ไปยังรายงาน สพฐ. อัตโนมัติ</p>
          </div>
          <div className="flex gap-2">
            <input
              value={directorInput}
              onChange={(e) => setDirectorInput(e.target.value)}
              placeholder="กรอกชื่อผู้อำนวยการ (หรือเว้นว่าง)..."
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 w-64"
            />
            <button
              type="button"
              onClick={() => updateDirectorMutation.mutate()}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-bold cursor-pointer"
            >
              บันทึก
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-extrabold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600" /> บัญชีผู้ใช้งาน 5 ระดับ (RBAC)
          </h2>
          <div className="space-y-2">
            {(usersData?.users || []).map((u) => (
              <div key={u.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold">{u.fullName}</div>
                  <div className="text-[11px] text-slate-500">@{u.username} · {u.position}</div>
                </div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ROLE_METADATA[u.role].pillClass}`}>
                  Lv.{ROLE_METADATA[u.role].level} {u.role}
                </span>
              </div>
            ))}
          </div>

          {user?.role === 'SUPER_ADMIN' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createUserMutation.mutate();
              }}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs"
            >
              <div className="font-bold flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" /> เพิ่มผู้ใช้ใหม่ (รหัสเริ่มต้น 1234)</div>
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
                <input required placeholder="ชื่อ-นามสกุล" value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
                <input placeholder="ตำแหน่ง" value={newUser.position} onChange={(e) => setNewUser({ ...newUser, position: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
                <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as RoleCode })} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold">
                  {(Object.keys(ROLE_METADATA) as RoleCode[]).map((r) => (
                    <option key={r} value={r}>{ROLE_METADATA[r].labelTh}</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer">เพิ่มบัญชี</button>
            </form>
          )}
        </div>

        <div className="xl:col-span-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" /> บันทึกกิจกรรมตรวจสอบ (Audit Logs)
          </h2>
          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {(logsData?.logs || []).map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{log.action} · {log.module}</span>
                  <span className="text-[10.5px] text-slate-400 tabular-nums">{new Date(log.createdAt).toLocaleString('th-TH')}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300">{log.summary}</div>
                <div className="text-[10.5px] text-slate-400">โดย: {log.userName} ({log.userRole})</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
