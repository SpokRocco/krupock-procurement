import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ROLE_METADATA, RoleCode } from '@obec/shared';
import {
  CheckCircle2,
  Database,
  History,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';

interface DbStatusDto {
  ok: boolean;
  storageMode: string;
  supabase: {
    configured: boolean;
    connected: boolean;
    projectUrl?: string;
    hasState?: boolean;
    updatedAt?: string | null;
    latencyMs?: number;
    error?: string;
  };
  demoDataPurgedAt: string | null;
  counts: Record<string, number>;
  timestamp: string;
}

export const UsersAuditPage: React.FC = () => {
  const { user, settings, refreshMe } = useAuth();
  const qc = useQueryClient();

  const [directorInput, setDirectorInput] = useState(settings?.directorName || '');
  const [newUser, setNewUser] = useState({
    username: '',
    fullName: '',
    position: '',
    role: 'TEACHER_STAFF' as RoleCode,
  });
  const [statusBanner, setStatusBanner] = useState('');

  const showBanner = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner(''), 5000);
  };

  const { data: dbStatus, isFetching: dbFetching, refetch: refetchDbStatus } = useQuery({
    queryKey: ['system-db-status'],
    queryFn: () => apiRequest<DbStatusDto>('/system/db-status'),
  });

  const { data: usersData } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        users: Array<{
          id: string;
          username: string;
          fullName: string;
          position: string;
          role: RoleCode;
          isActive: boolean;
        }>;
      }>('/users'),
  });

  const { data: logsData } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        logs: Array<{
          id: string;
          userName: string;
          userRole: RoleCode;
          action: string;
          module: string;
          summary: string;
          createdAt: string;
        }>;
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
      showBanner('บันทึกชื่อผู้อำนวยการเรียบร้อยแล้ว');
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
      showBanner('เพิ่มบัญชีผู้ใช้งานใหม่เรียบร้อยแล้ว');
    },
  });

  const syncNowMutation = useMutation({
    mutationFn: () => apiRequest<{ ok: boolean; syncedAt: string }>('/system/sync-now', { method: 'POST' }),
    onSuccess: () => {
      void refetchDbStatus();
      showBanner('ซิงค์ฐานข้อมูลไปยัง Supabase Postgres 17 เรียบร้อยแล้ว');
    },
    onError: (e) => showBanner(`ซิงค์ไม่สำเร็จ: ${e instanceof Error ? e.message : 'Error'}`),
  });

  const purgeMutation = useMutation({
    mutationFn: (mode: 'PURGE_DEMO_ONLY' | 'CLEAN_SLATE_ALL') =>
      apiRequest<{
        ok: boolean;
        mode: string;
        clearedTables: string[];
        keptAuthentic: string[];
      }>('/system/purge-demo-data', {
        method: 'POST',
        body: JSON.stringify({ mode }),
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries();
      showBanner(
        res.mode === 'CLEAN_SLATE_ALL'
          ? 'ล้างข้อมูลทุกตารางเรียบร้อย พร้อมนำเข้าข้อมูลจริงของสถานศึกษาใหม่ทั้งหมด!'
          : 'ล้างข้อมูลต้นแบบ/ตัวอย่างทั้งหมดออกจากฐานข้อมูลเรียบร้อย (คงข้อมูลจริงโรงเรียนบ้านหาดเค็ดไว้ครบถ้วน)'
      );
    },
    onError: (e) => showBanner(`ผิดพลาด: ${e instanceof Error ? e.message : 'Error'}`),
  });

  const c = dbStatus?.counts || {};
  const isSupaOk = dbStatus?.supabase?.connected;

  return (
    <div className="space-y-5">
      {statusBanner && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Supabase Postgres 17 Live Connection & Demo-Data Purge Center */}
      <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200">
              <Database className="w-3.5 h-3.5" />
              {isSupaOk
                ? `เชื่อมต่อฐานข้อมูลจริง Supabase Postgres 17 แล้ว (${dbStatus?.supabase?.latencyMs ?? '-'} ms)`
                : `โหมดจัดเก็บ: ${dbStatus?.storageMode || 'กำลังตรวจสอบ...'}`}
            </div>
            <h2 className="text-base font-black text-slate-900 dark:text-white mt-1.5">
              ศูนย์ตรวจสอบการเชื่อมต่อฐานข้อมูล &amp; ล้างข้อมูลต้นแบบ (Production Data Center)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ตรวจสอบสถานะตารางจริงทั้งหมดในฐานข้อมูลกลาง และล้างข้อมูลตัวอย่างออกได้ในคลิกเดียวเพื่อนำเข้าข้อมูลจริงของสถานศึกษา
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refetchDbStatus()}
              disabled={dbFetching}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dbFetching ? 'animate-spin' : ''}`} />
              ตรวจสถานะ
            </button>
            {user?.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() => syncNowMutation.mutate()}
                disabled={syncNowMutation.isPending}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {syncNowMutation.isPending ? 'กำลังซิงค์...' : 'ซิงค์ลง Supabase ทันที'}
              </button>
            )}
          </div>
        </div>

        {/* Live Table Counts Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs">
          {[
            { label: 'นักเรียนจริง (อ.3–ม.3)', val: c.schoolMasterStudents ?? 0, tone: 'text-indigo-700 dark:text-indigo-300' },
            { label: 'โครงสร้างรายวิชา สพฐ.', val: c.schoolCurriculumSubjects ?? 0, tone: 'text-violet-700 dark:text-violet-300' },
            { label: 'วิทยาการคำนวณ/ออกแบบฯ', val: c.computingAndDesignSubjects ?? 0, tone: 'text-teal-700 dark:text-teal-300' },
            { label: 'ตารางสอนที่บันทึก', val: c.teacherTimetableSlots ?? 0, tone: 'text-sky-700 dark:text-sky-300' },
            { label: 'เล่ม ปพ.5 ในระบบ', val: c.academicDocuments ?? 0, tone: 'text-emerald-700 dark:text-emerald-300' },
            { label: 'ครุภัณฑ์โรงเรียน', val: c.assetRegistryItems ?? 0, tone: 'text-amber-700 dark:text-amber-300' },
            { label: 'รายการออมเงิน', val: c.studentSavingEntries ?? 0, tone: 'text-pink-700 dark:text-pink-300' },
            { label: 'พิกัดเยี่ยมบ้าน GIS', val: c.studentHomeVisitGis ?? 0, tone: 'text-cyan-700 dark:text-cyan-300' },
            { label: 'งานจัดซื้อจัดจ้าง', val: c.procurements ?? 0, tone: 'text-orange-700 dark:text-orange-300' },
            { label: 'โครงการนวัตกรรม', val: c.innovations ?? 0, tone: 'text-fuchsia-700 dark:text-fuchsia-300' },
            { label: 'บันทึกนม/สุขภาพ', val: (c.dailyMilkLogs ?? 0) + (c.monthlyGrowthRecords ?? 0), tone: 'text-rose-700 dark:text-rose-300' },
            { label: 'เมนู LMS / CMS', val: c.navigationMenus ?? 0, tone: 'text-slate-700 dark:text-slate-200' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-2.5"
            >
              <div className="text-[10.5px] text-slate-500 truncate">{item.label}</div>
              <div className={`text-lg font-black tabular-nums ${item.tone}`}>{item.val}</div>
            </div>
          ))}
        </div>

        {/* Super Admin Demo-Data Purge Controls */}
        {user?.role === 'SUPER_ADMIN' && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                ล้างข้อมูลตัวอย่าง/ต้นแบบ เพื่อใช้งานข้อมูลจริงของสถานศึกษา
              </div>
              <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                {dbStatus?.demoDataPurgedAt
                  ? `ล้างข้อมูลตัวอย่างล่าสุดเมื่อ: ${new Date(dbStatus.demoDataPurgedAt).toLocaleString('th-TH')} (ระบบจะไม่สร้างข้อมูลตัวอย่างซ้ำอีก)`
                  : 'กดปุ่มด้านขวาเพื่อล้างข้อมูลตัวอย่างทั้งหมดในทุกโมดูลและซิงค์ลงฐานข้อมูล Supabase'}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={purgeMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      'ยืนยันล้างข้อมูลตัวอย่างทั้งหมด (จัดซื้อตัวอย่าง, นวัตกรรมตัวอย่าง, ปพ.5 ตัวอย่าง, ตารางสอนตัวอย่าง, นม/น้ำหนักตัวอย่าง) โดยคงรายชื่อนักเรียนจริง 74 คน + ครุภัณฑ์จริง 41 รายการ + หลักสูตร สพฐ. ไว้?'
                    )
                  ) {
                    purgeMutation.mutate('PURGE_DEMO_ONLY');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                ล้างข้อมูลตัวอย่าง (คงข้อมูลจริงโรงเรียน)
              </button>
              <button
                type="button"
                disabled={purgeMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      'คำเตือน! การล้างข้อมูลทั้งหมด 100% จะลบทั้งรายชื่อนักเรียน ครุภัณฑ์ ออมเงิน และตารางสอนทั้งหมด เพื่อนำเข้าใหม่ตั้งแต่ต้น (คงเฉพาะบัญชี Super Admin เมนู และโครงสร้างหลักสูตร สพฐ.) ยืนยันหรือไม่?'
                    )
                  ) {
                    purgeMutation.mutate('CLEAN_SLATE_ALL');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                ล้างข้อมูลทุกตาราง 100% (เริ่มนำเข้าใหม่)
              </button>
            </div>
          </div>
        )}
      </div>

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
            <ShieldCheck className="w-4 h-4 text-indigo-600" /> บัญชีผู้ใช้งาน (2 บทบาทหลัก: Super Admin &amp; ครูประจำชั้น)
          </h2>
          <div className="space-y-2">
            {(usersData?.users || []).map((u) => (
              <div key={u.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold">{u.fullName}</div>
                  <div className="text-[11px] text-slate-500">@{u.username} · {u.position}</div>
                </div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ROLE_METADATA[u.role].pillClass}`}>
                  {u.role === 'SUPER_ADMIN' ? 'Super Admin' : 'ครูประจำชั้น'} ({u.role})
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
              <div className="font-bold flex items-center gap-1">
                <UserPlus className="w-3.5 h-3.5" /> เพิ่มผู้ใช้ใหม่ (รหัสเริ่มต้น 1234)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Username"
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
                />
                <input
                  required
                  placeholder="ชื่อ-นามสกุล"
                  value={newUser.fullName}
                  onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
                />
                <input
                  placeholder="ตำแหน่ง"
                  value={newUser.position}
                  onChange={(e) => setNewUser({ ...newUser, position: e.target.value })}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value as RoleCode })}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold"
                >
                  <option value="TEACHER_STAFF">ครูประจำชั้น (TEACHER_STAFF)</option>
                  <option value="SUPER_ADMIN">ผู้ดูแลระบบสูงสุด (SUPER_ADMIN)</option>
                </select>
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer">
                เพิ่มบัญชี
              </button>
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
                  <span className="font-bold">
                    {log.action} · {log.module}
                  </span>
                  <span className="text-[10.5px] text-slate-400 tabular-nums">
                    {new Date(log.createdAt).toLocaleString('th-TH')}
                  </span>
                </div>
                <div className="text-slate-600 dark:text-slate-300">{log.summary}</div>
                <div className="text-[10.5px] text-slate-400">
                  โดย: {log.userName} ({log.userRole})
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
