import React, { useState } from 'react';
import {
  BRAND_CREATOR_INFO,
  PILLAR_METADATA,
  PillarGroup,
  ROLE_METADATA,
  RoleCode,
} from '@obec/shared';
import { Globe, Lock, LogIn, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const QUICK_ACCOUNTS: Array<{ username: string; role: RoleCode; name: string }> = [
  { username: 'admin', role: 'SUPER_ADMIN', name: 'นายปิยะพันธุ์ ขันไร่ (ครูป๊อก)' },
  { username: 'executive', role: 'EXECUTIVE', name: 'ผู้บริหารสถานศึกษา (รอกรอกชื่อ)' },
  { username: 'lead', role: 'MODULE_LEAD', name: 'นางสาวเสาวนีย์ เทพคำ' },
  { username: 'teacher', role: 'TEACHER_STAFF', name: 'นางสาวอนุสรา อนันต์' },
  { username: 'student', role: 'VIEWER_STUDENT', name: 'ตัวแทนนักเรียน (น้องลิ้นจี่)' },
];

export const LoginPage: React.FC<{ onOpenShowcase: () => void }> = ({ onOpenShowcase }) => {
  const { login, theme, toggleTheme } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('1234');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (u = username, p = password) => {
    setError('');
    setLoading(true);
    try {
      await login(u, p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black flex items-center justify-center text-sm shadow-sm">
            KP
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight">
              {BRAND_CREATOR_INFO.brandName}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {BRAND_CREATOR_INFO.schoolName} · {BRAND_CREATOR_INFO.schoolAffiliation}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenShowcase}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-1.5 hover:border-violet-400 transition cursor-pointer"
          >
            <Globe className="w-4 h-4 text-violet-600" />
            <span>ชม Public Showcase น้องลิ้นจี่</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer"
            title="สลับโหมดสว่าง / มืด"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 my-8 items-stretch">
        {/* Left Bento Overview */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" /> แพลตฟอร์มบริหารงานครู สพฐ. ครบ 4 เสาหลัก
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug">
              เว็บไซต์บริหารจัดการ <span className="text-indigo-600 dark:text-indigo-400">KRUPOCK.COM</span>
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              ศูนย์รวมระบบปฏิบัติงานที่รับผิดชอบทั้งหมดในบัญชีเดียว — ออกแบบตามมาตรฐาน สพฐ. รองรับสิทธิ์ 5 ระดับ, เมนูไดนามิกที่แก้ไข/ลากสลับได้เอง และรายงานราชการ A4 (PDF/Excel)
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL'] as PillarGroup[]).map((pg) => {
              const m = PILLAR_METADATA[pg];
              return (
                <div
                  key={pg}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-950/60"
                >
                  <div className={`inline-block px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${m.badgeClass}`}>
                    เสาหลักที่ {m.order}
                  </div>
                  <div className="text-sm font-extrabold mt-2">{m.titleTh}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {m.integratedNote}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              จัดทำโดย <strong className="text-slate-900 dark:text-white">{BRAND_CREATOR_INFO.creatorName}</strong> ({BRAND_CREATOR_INFO.creatorEmail})
            </span>
            <span>เฉพาะงานในความรับผิดชอบ (ไม่รวมเว็บโรงเรียน &amp; หอพัก)</span>
          </div>
        </div>

        {/* Right Bento Login & 5-Role Quick Switch */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs flex flex-col justify-between space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleLogin();
            }}
            className="space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold">ลงชื่อเข้าใช้งานระบบ</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  JWT Auth + RBAC Middleware 5 ระดับ
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">ชื่อผู้ใช้ (Username)</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">รหัสผ่าน (Password)</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ KRUPOCK.COM'}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              เข้าทดสอบด่วนทั้ง 5 ระดับสิทธิ์ (รหัสผ่าน: 1234)
            </div>
            <div className="space-y-1.5">
              {QUICK_ACCOUNTS.map((acc) => {
                const rm = ROLE_METADATA[acc.role];
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword('1234');
                      void handleLogin(acc.username, '1234');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{acc.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        Lv.{rm.level} {rm.labelTh} (@{acc.username})
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${rm.pillClass}`}>
                      {rm.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <footer className="max-w-6xl w-full mx-auto text-center text-[11px] text-slate-500 dark:text-slate-400">
        © {new Date().getFullYear()} {BRAND_CREATOR_INFO.brandName} · จัดทำโดย {BRAND_CREATOR_INFO.creatorName}
      </footer>
    </div>
  );
};
