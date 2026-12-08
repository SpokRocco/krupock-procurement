import React, { useEffect, useState } from 'react';
import {
  BRAND_CREATOR_INFO,
  PILLAR_METADATA,
  PillarGroup,
} from '@obec/shared';
import {
  BookOpen,
  CheckCircle2,
  Globe,
  GraduationCap,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { SCHOOL_GRADES_LIST, useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { apiRequest } from '../lib/apiClient';
import { FloatingOutlinedInput } from '../components/TeacherPopupHub';
import { SiteFooter } from '../components/SiteFooter';

export const LoginPage: React.FC<{ onOpenShowcase: () => void }> = ({ onOpenShowcase }) => {
  const { login, registerTeacher, theme, toggleTheme } = useAuth();
  const { siteSettings } = useSiteSettings();
  const [authTab, setAuthTab] = useState<'login' | 'signup'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'signup' ? 'signup' : 'login';
  });
  const [allowSignup, setAllowSignup] = useState(true);
  const [loginMode, setLoginMode] = useState<'SUPER_ADMIN' | 'TEACHER_STAFF'>('SUPER_ADMIN');
  const [homeroomGrade, setHomeroomGrade] = useState<string>('ป.4');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('1234');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPosition, setRegPosition] = useState('ครูประจำชั้น');
  const [regInviteCode, setRegInviteCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite') || '';
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ ok: boolean; allowTeacherSelfSignup: boolean }>('/auth/signup-config')
      .then((res) => {
        if (typeof res.allowTeacherSelfSignup === 'boolean') {
          setAllowSignup(res.allowTeacherSelfSignup);
        }
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (
    u = username,
    p = password,
    modeOverride: 'SUPER_ADMIN' | 'TEACHER_STAFF' = loginMode,
    gradeOverride = homeroomGrade
  ) => {
    setError('');
    setLoading(true);
    try {
      await login(u, p, {
        mode: modeOverride,
        homeroomGrade: modeOverride === 'TEACHER_STAFF' ? gradeOverride : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    setError('');
    setLoading(true);
    try {
      await registerTeacher({
        username: regUsername,
        password: regPassword,
        fullName: regFullName,
        position: regPosition,
        inviteCode: regInviteCode,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สมัครสมาชิกครูไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF7F3] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Vivid Gradient Hero Banner */}
      <div className="bg-gradient-to-br from-[#FF5200] via-amber-500 to-indigo-700 text-white pt-5 pb-14 px-4 sm:px-8 relative overflow-hidden">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            {siteSettings.logo_light_url ? (
              <img
                src={siteSettings.logo_light_url}
                alt={siteSettings.site_name_th}
                className="w-11 h-11 rounded-2xl object-cover bg-white/90 p-1 shadow-sm"
              />
            ) : (
              <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 text-white font-black flex items-center justify-center text-sm shadow-sm">
                KP
              </div>
            )}
            <div>
              <div className="text-base sm:text-lg font-extrabold tracking-tight">
                {BRAND_CREATOR_INFO.brandName} · {siteSettings.site_name_th}
              </div>
              <div className="text-[11px] sm:text-xs text-white/90">
                {siteSettings.organization_name_th} · โรงเรียนขยายโอกาส (อ.3 – ป.6 &amp; ม.1–ม.3)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenShowcase}
              className="px-3.5 py-2 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>ชม Showcase</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
              title="สลับโหมดสว่าง / มืด"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto mt-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-extrabold">
              <GraduationCap className="w-3.5 h-3.5" /> แพลตฟอร์มครู สพฐ. · Supabase Postgres 17 · โหมด 2 บทบาท
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug">
              ครบทุกงานครูประถมและมัธยมขยายโอกาส ในหน้าจอเดียว
            </h1>
            {siteSettings.header_config.showTopBar && siteSettings.header_config.announcementText && (
              <p className="text-xs text-white/90 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                <span>{siteSettings.header_config.announcementText}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-extrabold">
            <span className="px-3 py-1 rounded-full bg-white text-indigo-700 shadow-xs">ปพ.5 + วิทยาการคำนวณ ป.1–ม.3</span>
            <span className="px-3 py-1 rounded-full bg-white text-emerald-700 shadow-xs">เยี่ยมบ้าน GIS 2.5D</span>
            <span className="px-3 py-1 rounded-full bg-white text-orange-600 shadow-xs">Word Office 365 &amp; PDF TH Sarabun</span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="-mt-8 flex-1 bg-[#F8F7FA] dark:bg-slate-950 rounded-t-[32px] pt-7 pb-8 px-4 sm:px-8 relative z-20">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: 4-Pillar Overview */}
          <div className="lg:col-span-7 rounded-[28px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-sm flex flex-col justify-between space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-extrabold">ภาพรวมระบบงานสถานศึกษา</div>
                  <div className="text-[11px] text-slate-500">2 โหมดหลัก (Super Admin / ครูประจำชั้น) · เมนู LMS/CMS · .DOCX &amp; PDF</div>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 text-[11px] font-bold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> สพป.น่าน เขต 1
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL'] as PillarGroup[]).map((pg) => {
                const m = PILLAR_METADATA[pg];
                return (
                  <div
                    key={pg}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-950/60 hover:border-amber-400 transition"
                  >
                    <div className="flex items-center justify-between">
                      <span className={`inline-block px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${m.badgeClass}`}>
                        เสาหลักที่ {m.order}
                      </span>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.accentHex }} />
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
              <span>ฐานข้อมูลกลาง Supabase Postgres 17</span>
            </div>
          </div>

          {/* Right: 2-Mode Login & Teacher Signup */}
          <div className="lg:col-span-5 rounded-[28px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-sm flex flex-col justify-between space-y-4">
            {allowSignup && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setError('');
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                    authTab === 'login'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  เข้าสู่ระบบ (2 โหมด)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setError('');
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition inline-flex items-center justify-center gap-1 ${
                    authTab === 'signup'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" /> สมัครใช้งานสำหรับครู
                </button>
              </div>
            )}

            {authTab === 'signup' && allowSignup ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRegister();
                }}
                className="space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-xs">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold">สมัครใช้งานสำหรับครูประจำชั้น</h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      สร้างตารางสอน เช็คชื่อ และออกเอกสาร ปพ.5 ด้วยบัญชีครูของท่านเอง
                    </p>
                  </div>
                </div>

                <FloatingOutlinedInput
                  label="ชื่อ - นามสกุลครูผู้สอน *"
                  value={regFullName}
                  onChange={setRegFullName}
                  placeholder="เช่น นางสาวสมใจ รักการสอน"
                />
                <FloatingOutlinedInput
                  label="ตำแหน่ง / กลุ่มสาระที่สอน"
                  value={regPosition}
                  onChange={setRegPosition}
                  placeholder="เช่น ครูประจำชั้น ป.4"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <FloatingOutlinedInput
                    label="ชื่อผู้ใช้ (Username) *"
                    value={regUsername}
                    onChange={setRegUsername}
                    placeholder="เช่น kru.somjai"
                  />
                  <FloatingOutlinedInput
                    label="รหัสผ่าน *"
                    type="password"
                    value={regPassword}
                    onChange={setRegPassword}
                    placeholder="อย่างน้อย 4 ตัว"
                  />
                </div>
                <FloatingOutlinedInput
                  label="รหัสเชิญครูประจำโรงเรียน (Invite Code)"
                  value={regInviteCode}
                  onChange={setRegInviteCode}
                  placeholder="เช่น HADKET2569"
                />

                {error && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-md disabled:opacity-60"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{loading ? 'กำลังสร้างบัญชีครู...' : 'ยืนยันสมัครและเข้าใช้งานทันที'}</span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLogin();
                }}
                className="space-y-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF5200] to-amber-500 text-white flex items-center justify-center shadow-xs">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold">เลือกโหมด &amp; เข้าสู่ระบบ</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      สลับได้ทันทีระหว่าง Super Admin และครูประจำชั้น
                    </p>
                  </div>
                </div>

                {/* 2-Mode Operational Role Selector */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('SUPER_ADMIN');
                      setUsername('admin');
                    }}
                    className={`text-left p-3 rounded-2xl border-2 transition cursor-pointer ${
                      loginMode === 'SUPER_ADMIN'
                        ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-7 h-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4" />
                      </span>
                      {loginMode === 'SUPER_ADMIN' && (
                        <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                      )}
                    </div>
                    <div className="text-xs font-black mt-2">Super Admin</div>
                    <div className="text-[10.5px] text-slate-500 leading-snug">
                      เพิ่ม/จัดการทุกข้อมูล ทุกชั้น &amp; เมนู LMS/CMS
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLoginMode('TEACHER_STAFF')}
                    className={`text-left p-3 rounded-2xl border-2 transition cursor-pointer ${
                      loginMode === 'TEACHER_STAFF'
                        ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/50 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-emerald-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                        <UserCheck className="w-4 h-4" />
                      </span>
                      {loginMode === 'TEACHER_STAFF' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      )}
                    </div>
                    <div className="text-xs font-black mt-2">ครูประจำชั้น</div>
                    <div className="text-[10.5px] text-slate-500 leading-snug">
                      แสดงผลเฉพาะชั้นเรียนที่รับผิดชอบ
                    </div>
                  </button>
                </div>

                {/* Homeroom Grade Picker when in Teacher Mode */}
                {loginMode === 'TEACHER_STAFF' && (
                  <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-1.5 text-xs">
                    <label className="font-black text-emerald-900 dark:text-emerald-200 block">
                      เลือกระดับชั้นที่รับผิดชอบ (แสดงเฉพาะชั้นนี้ในทุกเมนู)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {SCHOOL_GRADES_LIST.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setHomeroomGrade(g)}
                          className={`px-2.5 py-1 rounded-full font-extrabold text-[11px] cursor-pointer transition ${
                            homeroomGrade === g
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-emerald-200 dark:border-slate-700'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <FloatingOutlinedInput
                  label="ชื่อผู้ใช้ (Username)"
                  value={username}
                  onChange={setUsername}
                  placeholder="เช่น admin หรือ teacher"
                />

                <FloatingOutlinedInput
                  label="รหัสผ่าน (Password)"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  placeholder="••••"
                />

                {error && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full py-3 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-md disabled:opacity-60 ${
                    loginMode === 'SUPER_ADMIN'
                      ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 hover:brightness-105'
                      : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:brightness-105'
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {loading
                      ? 'กำลังตรวจสอบสิทธิ์...'
                      : loginMode === 'SUPER_ADMIN'
                      ? 'เข้าสู่ระบบโหมด Super Admin (ทุกสิทธิ์)'
                      : `เข้าสู่ระบบโหมดครูประจำชั้น (${homeroomGrade})`}
                  </span>
                </button>
              </form>
            )}

            {/* Quick 2-Mode Access Buttons */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                เข้าใช้งานด่วน 2 โหมดหลัก (สามารถสลับโหมดบนแถบด้านบนได้ตลอดเวลา)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('SUPER_ADMIN');
                    setUsername('admin');
                    setPassword('1234');
                    void handleLogin('admin', '1234', 'SUPER_ADMIN');
                  }}
                  className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 text-left cursor-pointer transition"
                >
                  <div className="text-xs font-black text-indigo-800 dark:text-indigo-200">Super Admin</div>
                  <div className="text-[10px] text-slate-500 truncate">นายปิยะพันธุ์ ขันไร่</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('TEACHER_STAFF');
                    setUsername('admin');
                    setPassword('1234');
                    void handleLogin('admin', '1234', 'TEACHER_STAFF', homeroomGrade);
                  }}
                  className="px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 text-left cursor-pointer transition"
                >
                  <div className="text-xs font-black text-emerald-800 dark:text-emerald-200">
                    ครูประจำชั้น ({homeroomGrade})
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">แสดงเฉพาะชั้น {homeroomGrade}</div>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto">
          <SiteFooter compact />
        </div>
      </div>
    </div>
  );
};
