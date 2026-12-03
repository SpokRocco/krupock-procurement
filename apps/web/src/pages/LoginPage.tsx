import React, { useEffect, useState } from 'react';
import {
  BRAND_CREATOR_INFO,
  PILLAR_METADATA,
  PillarGroup,
  ROLE_METADATA,
  RoleCode,
} from '@obec/shared';
import {
  BookOpen,
  Globe,
  GraduationCap,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { apiRequest } from '../lib/apiClient';
import { FloatingOutlinedInput } from '../components/TeacherPopupHub';
import { SiteFooter } from '../components/SiteFooter';

const QUICK_ACCOUNTS: Array<{ username: string; role: RoleCode; name: string }> = [
  { username: 'admin', role: 'SUPER_ADMIN', name: 'นายปิยะพันธุ์ ขันไร่ (ครูป๊อก)' },
  { username: 'executive', role: 'EXECUTIVE', name: 'ผู้บริหารสถานศึกษา (รอกรอกชื่อ)' },
  { username: 'lead', role: 'MODULE_LEAD', name: 'นางสาวเสาวนีย์ เทพคำ' },
  { username: 'teacher', role: 'TEACHER_STAFF', name: 'นางสาวอนุสรา อนันต์' },
  { username: 'student', role: 'VIEWER_STUDENT', name: 'ตัวแทนนักเรียน (น้องลิ้นจี่)' },
];

export const LoginPage: React.FC<{ onOpenShowcase: () => void }> = ({ onOpenShowcase }) => {
  const { login, registerTeacher, theme, toggleTheme } = useAuth();
  const { siteSettings } = useSiteSettings();
  const [authTab, setAuthTab] = useState<'login' | 'signup'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'signup' ? 'signup' : 'login';
  });
  const [allowSignup, setAllowSignup] = useState(true);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('1234');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPosition, setRegPosition] = useState('ครูผู้สอน');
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
      {/* Swiggy-Inspired Vivid Gradient Hero Banner + Floating Skip/Theme Bar */}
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
                {siteSettings.organization_name_th} · โรงเรียนขยายโอกาส (ป.1–ป.6 &amp; ม.1–ม.3)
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
              <span>ชม Showcase น้องลิ้นจี่</span>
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
              <GraduationCap className="w-3.5 h-3.5" /> แพลตฟอร์มครู สพฐ. · 4 เสาหลัก + งานพัสดุ e-GP 3 ส่วน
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
            <span className="px-3 py-1 rounded-full bg-white text-indigo-700 shadow-xs">ปพ.5 ป.1–ม.3</span>
            <span className="px-3 py-1 rounded-full bg-white text-violet-700 shadow-xs">นวัตกรรมน้องลิ้นจี่</span>
            <span className="px-3 py-1 rounded-full bg-white text-orange-600 shadow-xs">e-GP 3 ส่วน &amp; ครุภัณฑ์ หค.</span>
            <span className="px-3 py-1 rounded-full bg-white text-emerald-700 shadow-xs">Sony TFP &amp; รายงาน A4</span>
          </div>
        </div>
      </div>

      {/* Curved White Overlapping Sheet Container (Swiggy Curved Sheet Pattern) */}
      <div className="-mt-8 flex-1 bg-[#F8F7FA] dark:bg-slate-950 rounded-t-[32px] pt-7 pb-8 px-4 sm:px-8 relative z-20">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Colorful 4-Pillar & Extended School Bento Overview */}
          <div className="lg:col-span-7 rounded-[28px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-sm flex flex-col justify-between space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-extrabold">ภาพรวมระบบงานที่รับผิดชอบ</div>
                  <div className="text-[11px] text-slate-500">สิทธิ์ 5 ระดับ · เมนูไดนามิก · ส่งออก .DOCX/PDF/Excel</div>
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
              <span>เฉพาะงานในความรับผิดชอบ (ไม่รวมเว็บโรงเรียน &amp; หอพัก)</span>
            </div>
          </div>

          {/* Right: Swiggy Floating-Label Login / Teacher Signup Sheet */}
          <div className="lg:col-span-5 rounded-[28px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-sm flex flex-col justify-between space-y-5">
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
                  เข้าสู่ระบบครู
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
                    <h2 className="text-base font-extrabold">สมัครใช้งานระบบต้นแบบสำหรับครู</h2>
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
                  placeholder="เช่น ครูกลุ่มสาระภาษาไทย"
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
              className="space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF5200] to-amber-500 text-white flex items-center justify-center shadow-xs">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold">ลงชื่อเข้าใช้งานระบบ</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    กรอกบัญชีครูเพื่อเข้าสู่ระบบ KRUPOCK.COM
                  </p>
                </div>
              </div>

              <FloatingOutlinedInput
                label="ชื่อผู้ใช้ (Username)"
                value={username}
                onChange={setUsername}
                placeholder="เช่น admin"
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
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#FF5200] via-amber-500 to-orange-600 hover:brightness-105 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-md disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {loading
                    ? 'กำลังตรวจสอบสิทธิ์...'
                    : `Continue · ${siteSettings.header_config.loginButtonLabel || 'เข้าสู่ระบบ KRUPOCK.COM'}`}
                </span>
              </button>
            </form>
            )}

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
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
                      className="w-full text-left px-3 py-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-amber-400 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-2 transition cursor-pointer"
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

        <div className="max-w-6xl mx-auto">
          <SiteFooter compact />
        </div>
      </div>
    </div>
  );
};
