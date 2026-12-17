import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BRAND_CREATOR_INFO,
  PILLAR_METADATA,
  PillarGroup,
} from '@obec/shared';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  KeyRound,
  Loader2,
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
import { uploadImageToGoogleDrive } from '../services/googleDriveUpload';
import { SiteFooter } from '../components/SiteFooter';
import {
  isWelcomeDismissedToday,
  WelcomeIntroModal,
} from '../components/WelcomeIntroModal';
import { RoutePhotoSlideManager } from '../components/PhotoSlidePopupModal';

const LEARNING_AREAS = [
  'ภาษาไทย',
  'คณิตศาสตร์',
  'วิทยาศาสตร์และเทคโนโลยี',
  'สังคมศึกษา ศาสนา และวัฒนธรรม',
  'สุขศึกษาและพลศึกษา',
  'ศิลปะ',
  'การงานอาชีพ',
  'ภาษาต่างประเทศ',
  'ปฐมวัย / กิจกรรมพัฒนาผู้เรียน',
];

const ACADEMIC_STANDINGS = [
  'ครูผู้ช่วย',
  'ครู',
  'ครูชำนาญการ',
  'ครูชำนาญการพิเศษ',
  'ครูเชี่ยวชาญ',
  'พนักงานราชการ',
  'ครูอัตราจ้าง',
];

interface VerifiedInviteDto {
  code: string;
  label: string;
  defaultRole: string;
  maxUses: number;
  usedCount: number;
  remainingUses: number;
  expiresAt: string | null;
}

export const LoginPage: React.FC<{
  onOpenShowcase: () => void;
  onNavigatePublic?: (url: string, openInNewTab?: boolean) => void;
}> = ({ onOpenShowcase, onNavigatePublic }) => {
  const { login, registerTeacher, theme, toggleTheme } = useAuth();
  const { siteSettings } = useSiteSettings();
  const loginCardRef = useRef<HTMLDivElement | null>(null);
  const usernameInputRef = useRef<HTMLInputElement | null>(null);

  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'signup' || params.get('invite')) return false;
    return !isWelcomeDismissedToday();
  });

  const [authTab, setAuthTab] = useState<'login' | 'signup'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'signup' || params.get('invite') ? 'signup' : 'login';
  });
  const [allowSignup, setAllowSignup] = useState(true);

  // Login state — NEVER pre-fill default admin credentials on any device
  const [loginMode, setLoginMode] = useState<'SUPER_ADMIN' | 'TEACHER_STAFF' | 'VIEWER_STUDENT'>('SUPER_ADMIN');
  const [homeroomGrade, setHomeroomGrade] = useState<string>('ป.4');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // 2-Step Invite-Only Register state
  const [registerStep, setRegisterStep] = useState<1 | 2>(1);
  const [inviteInput, setInviteInput] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('invite') || '').toUpperCase();
  });
  const [verifiedInvite, setVerifiedInvite] = useState<VerifiedInviteDto | null>(null);
  const [verifyingInvite, setVerifyingInvite] = useState(false);

  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPosition, setRegPosition] = useState('ครูประจำชั้น');
  const [regAcademicStanding, setRegAcademicStanding] = useState('ครู');
  const [regLearningArea, setRegLearningArea] = useState('วิทยาศาสตร์และเทคโนโลยี');
  const [regHomeroomGrade, setRegHomeroomGrade] = useState('ป.4');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regAvatarUrl, setRegAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ ok: boolean; allowTeacherSelfSignup: boolean }>('/auth/signup-config')
      .then((res) => {
        if (typeof res.allowTeacherSelfSignup === 'boolean') {
          setAllowSignup(res.allowTeacherSelfSignup);
        }
      })
      .catch(() => {});
  }, []);

  // Respect CMS admin welcome_popup.enabled flag once siteSettings loads
  useEffect(() => {
    if (siteSettings.welcome_popup && siteSettings.welcome_popup.enabled === false) {
      setWelcomeOpen(false);
    }
  }, [siteSettings.welcome_popup?.enabled]);

  // Auto-verify invite code if opened via shared invite URL (?invite=CODE)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlCode = (params.get('invite') || '').trim();
    if (urlCode) {
      void handleVerifyInvite(urlCode);
    }
  }, []);

  const handleLogin = async (
    u = username,
    p = password,
    modeOverride: 'SUPER_ADMIN' | 'TEACHER_STAFF' | 'VIEWER_STUDENT' = loginMode,
    gradeOverride = homeroomGrade
  ) => {
    setError('');
    setLoading(true);
    try {
      await login(u, p, {
        mode: modeOverride === 'TEACHER_STAFF' ? 'TEACHER_STAFF' : 'SUPER_ADMIN',
        homeroomGrade: modeOverride === 'TEACHER_STAFF' ? gradeOverride : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInvite = async (codeOverride?: string) => {
    const codeToCheck = (codeOverride ?? inviteInput).trim().toUpperCase();
    if (!codeToCheck) {
      setError('กรุณากรอกรหัสคำเชิญ (Invite Code) ที่ได้รับจากผู้ดูแลระบบก่อน');
      return;
    }
    setError('');
    setVerifyingInvite(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        invite: VerifiedInviteDto;
      }>('/auth/verify-invite', {
        method: 'POST',
        body: JSON.stringify({ code: codeToCheck }),
      });
      setVerifiedInvite(res.invite);
      setInviteInput(res.invite.code);
      setRegisterStep(2);
    } catch (e) {
      setVerifiedInvite(null);
      setRegisterStep(1);
      setError(e instanceof Error ? e.message : 'รหัสคำเชิญไม่ถูกต้องหรือหมดอายุแล้ว');
    } finally {
      setVerifyingInvite(false);
    }
  };

  const handleUploadTeacherAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !verifiedInvite) return;
    setUploadingAvatar(true);
    setError('');
    try {
      const uploaded = await uploadImageToGoogleDrive(file, {
        subFolder: 'teachers',
        maxWidth: 600,
        maxHeight: 750,
        quality: 0.8,
        inviteCode: verifiedInvite.code,
      });
      setRegAvatarUrl(uploaded.directUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดรูปโปรไฟล์ไม่สำเร็จ');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleRegister = async () => {
    setError('');
    if (!verifiedInvite) {
      setRegisterStep(1);
      setError('กรุณายืนยันรหัสคำเชิญก่อนสมัครสมาชิก');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง');
      return;
    }
    setLoading(true);
    try {
      await registerTeacher({
        username: regUsername.trim(),
        password: regPassword,
        fullName: regFullName.trim(),
        email: regEmail.trim() || undefined,
        position: regPosition.trim() || 'ครูประจำชั้น',
        academicStanding: regAcademicStanding.trim() || 'ครู',
        learningArea: regLearningArea.trim(),
        phone: regPhone.trim(),
        homeroomGradeLevel: regHomeroomGrade,
        avatarUrl: regAvatarUrl || undefined,
        inviteCode: verifiedInvite.code,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สมัครสมาชิกครูไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const focusLoginForm = () => {
    setWelcomeOpen(false);
    setAuthTab('login');
    window.setTimeout(() => {
      loginCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      usernameInputRef.current?.focus();
    }, 180);
  };

  const inputShell = (key: string) =>
    `relative rounded-2xl border-2 transition-all duration-200 bg-white/85 dark:bg-slate-950/85 ${
      focusedField === key
        ? 'border-indigo-500 ring-4 ring-indigo-500/15 shadow-sm'
        : 'border-slate-200/90 dark:border-slate-700/90 hover:border-indigo-300 dark:hover:border-indigo-700'
    }`;

  return (
    <div className="min-h-screen relative overflow-x-hidden bg-gradient-to-br from-slate-50 via-indigo-50/60 to-orange-50/70 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Welcome Intro Popup Modal (Popup Window #1) */}
      <WelcomeIntroModal
        open={welcomeOpen}
        onClose={() => setWelcomeOpen(false)}
        onEnterWebsite={() => {
          setWelcomeOpen(false);
          onOpenShowcase();
        }}
        onGoToTeacherLogin={focusLoginForm}
        onNavigatePublic={onNavigatePublic}
      />

      {/* 2nd Popup Window: Photo Slide Spotlight (auto-opens after Popup #1 closes when configured for "/") */}
      <RoutePhotoSlideManager
        currentRoute="/"
        waitForWelcomeClose={welcomeOpen}
        onNavigate={onNavigatePublic}
      />

      {/* Floating Ambient Gradient Orbs (Framer Motion) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <motion.div
          animate={{ x: [0, 35, 0], y: [0, -25, 0], scale: [1, 1.08, 1] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-indigo-400/20 dark:bg-indigo-600/20 blur-3xl"
        />
        <motion.div
          animate={{ x: [0, -40, 0], y: [0, 30, 0], scale: [1, 1.12, 1] }}
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/3 -right-24 w-[420px] h-[420px] rounded-full bg-orange-400/20 dark:bg-orange-500/15 blur-3xl"
        />
        <motion.div
          animate={{ x: [0, 20, 0], y: [0, 20, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-0 left-1/3 w-80 h-80 rounded-full bg-violet-400/15 dark:bg-fuchsia-600/15 blur-3xl"
        />
      </div>

      {/* Top Glass Header Bar */}
      <header className="relative z-20 px-4 sm:px-8 pt-4 pb-2">
        <div className="max-w-6xl mx-auto rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800 px-4 sm:px-6 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {siteSettings.logo_light_url ? (
              <img
                src={siteSettings.logo_light_url}
                alt={siteSettings.site_name_th}
                className="w-10 h-10 rounded-2xl object-cover bg-white p-0.5 border border-indigo-200 shadow-xs"
              />
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-orange-500 text-white font-black flex items-center justify-center text-sm shadow-md">
                KP
              </div>
            )}
            <div>
              <div className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white">
                {BRAND_CREATOR_INFO.brandName} · {siteSettings.site_name_th}
              </div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {siteSettings.organization_name_th} · โรงเรียนขยายโอกาส (อ.3 – ม.3)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWelcomeOpen(true)}
              className="px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">แนะนำเว็บ</span>
            </button>
            <button
              type="button"
              onClick={onOpenShowcase}
              className="px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>ผลงานสาธารณะ</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="สลับโหมดสี"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer transition"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Split: Brand Hero + Interactive Glassmorphism Auth Card */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Platform Highlights & 4 Pillars */}
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="lg:col-span-6 space-y-5 pt-2"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-black shadow-2xs">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            ระบบสิทธิ์เข้าใช้งานปลอดภัยแบบ Invite-Only &amp; Dynamic RBAC
          </div>

          <h1 className="text-3xl sm:text-4xl font-black leading-tight tracking-tight text-slate-900 dark:text-white">
            บริหารงานโรงเรียนครบวงจร{' '}
            <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-orange-500 bg-clip-text text-transparent">
              KRUPOCK.COM
            </span>
          </h1>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            ศูนย์รวมงานธุรการชั้นเรียน ปพ.5 ออมเงินนักเรียน เยี่ยมบ้าน GIS นวัตกรรมวัดแววความสามารถพิเศษ สพฐ. น้องลิ้นจี่ AI และระบบจัดซื้อจัดจ้าง e-GP พร้อมสิทธิ์เข้าถึงเมนูตามบทบาทหน้าที่ของครูแต่ละท่านแบบ Real-time
          </p>

          {/* 4 Pillar Glass Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL'] as PillarGroup[]).map(
              (key, idx) => {
                const meta = PILLAR_METADATA[key];
                return (
                  <motion.div
                    key={key}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + idx * 0.07 }}
                    whileHover={{ y: -3 }}
                    className="rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-md border border-white/80 dark:border-slate-800 p-4 shadow-sm space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black border ${meta.badgeClass}`}
                      >
                        เสาหลักที่ {meta.order}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">สพฐ.</span>
                    </div>
                    <div className="font-black text-sm text-slate-900 dark:text-white">
                      {meta.titleTh}
                    </div>
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">
                      {meta.subtitleTh}
                    </p>
                  </motion.div>
                );
              }
            )}
          </div>

          <div className="rounded-2xl bg-gradient-to-r from-indigo-600/10 via-violet-600/10 to-orange-500/10 border border-indigo-200/60 dark:border-indigo-900/60 p-4 flex items-center gap-3 text-xs">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="font-black text-slate-800 dark:text-white">
                คุณครูโรงเรียนบ้านหาดเค็ดเข้าใช้งานได้ทันทีด้วยรหัสคำเชิญ
              </div>
              <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                สมัครครั้งแรกได้รับสิทธิ์ <b>งานธุรการชั้นเรียนครบทุกเมนู</b> และแอดมินสามารถเปิดสิทธิ์งานพัสดุ/นวัตกรรมเพิ่มเติมให้รายบุคคลได้ทันที
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right Column: Interactive Glassmorphism Login & 2-Step Invite Register Card */}
        <motion.div
          ref={loginCardRef}
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="lg:col-span-6"
        >
          <div className="rounded-[32px] bg-white/88 dark:bg-slate-900/88 backdrop-blur-2xl border border-white/80 dark:border-slate-700/80 shadow-2xl shadow-indigo-950/10 p-6 sm:p-7 space-y-5">
            {/* Animated Segmented Pill Tab Switcher */}
            <div className="relative grid grid-cols-2 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setError('');
                }}
                className={`relative z-10 py-2.5 rounded-xl text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  authTab === 'login'
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {authTab === 'login' && (
                  <motion.span
                    layoutId="auth-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 shadow-md -z-10"
                  />
                )}
                <LogIn className="w-4 h-4" />
                <span>เข้าสู่ระบบ</span>
              </button>

              <button
                type="button"
                disabled={!allowSignup}
                onClick={() => {
                  setAuthTab('signup');
                  setError('');
                }}
                className={`relative z-10 py-2.5 rounded-xl text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-45 ${
                  authTab === 'signup'
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {authTab === 'signup' && (
                  <motion.span
                    layoutId="auth-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 shadow-md -z-10"
                  />
                )}
                <UserPlus className="w-4 h-4" />
                <span>สมัครสมาชิกครู (รหัสเชิญ)</span>
              </button>
            </div>

            {/* Animated Error Banner */}
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  key="auth-error"
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-bold text-rose-700 dark:text-rose-200"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Animated Form Body Transition */}
            <AnimatePresence mode="wait">
              {authTab === 'login' ? (
                <motion.form
                  key="tab-login"
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 18 }}
                  transition={{ duration: 0.24 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleLogin();
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h2 className="text-lg font-black text-slate-900 dark:text-white">
                      ลงชื่อเข้าใช้งานระบบโรงเรียน
                    </h2>
                    <p className="text-xs text-slate-500">
                      กรอกชื่อผู้ใช้ (Username) และรหัสผ่าน เพื่อเปิดแดชบอร์ดตามสิทธิ์ของคุณ
                    </p>
                  </div>

                  {/* Interactive Mode Switcher (Admin / Homeroom Teacher / Student Smart Farm) */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setLoginMode('SUPER_ADMIN')}
                      className={`rounded-2xl border-2 p-2.5 text-left transition cursor-pointer ${
                        loginMode === 'SUPER_ADMIN'
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                      }`}
                    >
                      <div className="font-black flex items-center gap-1 text-indigo-800 dark:text-indigo-200 text-[11px]">
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>ผู้ดูแล / ครู</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        สิทธิ์เต็มตามบัญชี
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLoginMode('TEACHER_STAFF')}
                      className={`rounded-2xl border-2 p-2.5 text-left transition cursor-pointer ${
                        loginMode === 'TEACHER_STAFF'
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300'
                      }`}
                    >
                      <div className="font-black flex items-center gap-1 text-emerald-800 dark:text-emerald-200 text-[11px]">
                        <GraduationCap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ครูประจำชั้น</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        เลือกชั้นที่รับผิดชอบ
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="login-mode-student-btn"
                      onClick={() => setLoginMode('VIEWER_STUDENT')}
                      className={`rounded-2xl border-2 p-2.5 text-left transition cursor-pointer ${
                        loginMode === 'VIEWER_STUDENT'
                          ? 'border-teal-500 bg-teal-50/80 dark:bg-teal-950/40 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-teal-300'
                      }`}
                    >
                      <div className="font-black flex items-center gap-1 text-teal-800 dark:text-teal-200 text-[11px]">
                        <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>นักเรียน ม.3</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        สั่งรดน้ำ Smart Farm
                      </div>
                    </button>
                  </div>

                  {loginMode === 'VIEWER_STUDENT' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="rounded-2xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 px-3.5 py-2.5 text-[11px] text-teal-900 dark:text-teal-200"
                    >
                      🌱 <b>โหมดนักเรียนควบคุม Smart Farm IoT:</b> กรอกชื่อผู้ใช้ <code>student</code> และรหัสผ่านที่ครูแจ้ง เมื่อเข้าสู่ระบบจะเปิดหน้าควบคุมโซลินอยด์วาล์วรดน้ำทันที
                    </motion.div>
                  )}

                  {loginMode === 'TEACHER_STAFF' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="font-black text-emerald-900 dark:text-emerald-200">
                        เลือกระดับชั้นประจำชั้น:
                      </span>
                      <select
                        value={homeroomGrade}
                        onChange={(e) => setHomeroomGrade(e.target.value)}
                        className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-black text-emerald-800 dark:text-emerald-200"
                      >
                        {SCHOOL_GRADES_LIST.map((g) => (
                          <option key={g} value={g}>
                            ชั้น {g}
                          </option>
                        ))}
                      </select>
                    </motion.div>
                  )}

                  {/* Username Input */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
                      ชื่อผู้ใช้งาน (Username)
                    </label>
                    <div className={inputShell('login_user')}>
                      <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        ref={usernameInputRef}
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onFocus={() => setFocusedField('login_user')}
                        onBlur={() => setFocusedField(null)}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="กรอกชื่อผู้ใช้งาน (Username)"
                        className="w-full bg-transparent pl-10 pr-4 py-3 text-sm font-bold outline-none"
                      />
                    </div>
                  </div>

                  {/* Password Input */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
                      รหัสผ่าน (Password)
                    </label>
                    <div className={inputShell('login_pass')}>
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onFocus={() => setFocusedField('login_pass')}
                        onBlur={() => setFocusedField(null)}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านของคุณ"
                        className="w-full bg-transparent pl-10 pr-11 py-3 text-sm font-bold outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="แสดงหรือซ่อนรหัสผ่าน"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-orange-500 text-white font-black text-sm shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    <span>{loading ? 'กำลังตรวจสอบสิทธิ์เข้าสู่ระบบ...' : 'เข้าสู่ระบบ KRUPOCK.COM'}</span>
                  </motion.button>

                  {allowSignup && (
                    <div className="text-center pt-1 text-xs text-slate-500">
                      ยังไม่มีบัญชีครูประจำโรงเรียน?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthTab('signup');
                          setError('');
                        }}
                        className="font-black text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        สมัครสมาชิกด้วยรหัสคำเชิญ (Invite Code)
                      </button>
                    </div>
                  )}
                </motion.form>
              ) : (
                <motion.div
                  key="tab-signup"
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -18 }}
                  transition={{ duration: 0.24 }}
                  className="space-y-4"
                >
                  {/* 2-Step Progress Indicator */}
                  <div className="flex items-center gap-2 text-xs">
                    <div
                      className={`flex-1 rounded-xl px-3 py-2 border font-black flex items-center gap-2 ${
                        registerStep === 1
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                          : 'border-emerald-200 bg-emerald-50/40 text-emerald-700'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center">
                        {registerStep === 2 ? '✓' : '1'}
                      </span>
                      <span>ยืนยันรหัสคำเชิญ</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    <div
                      className={`flex-1 rounded-xl px-3 py-2 border font-black flex items-center gap-2 ${
                        registerStep === 2
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[10px] flex items-center justify-center ${
                          registerStep === 2
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        2
                      </span>
                      <span>กรอกข้อมูลครู</span>
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    {registerStep === 1 ? (
                      <motion.form
                        key="reg-step-1"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleVerifyInvite();
                        }}
                        className="space-y-4"
                      >
                        <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                          <div className="font-black flex items-center gap-1.5">
                            <KeyRound className="w-4 h-4 text-amber-600" />
                            ระบบสมัครสมาชิกเฉพาะบุคลากรโรงเรียน (Invite-Only)
                          </div>
                          <p className="text-[11px] opacity-90">
                            กรุณากรอกรหัสคำเชิญ (Invite Code) ที่ได้รับจากผู้ดูแลระบบโรงเรียนเพื่อปลดล็อกแบบฟอร์มลงทะเบียนครู
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
                            รหัสคำเชิญจากผู้ดูแลระบบ (Invite Code) *
                          </label>
                          <div className={inputShell('invite_code')}>
                            <KeyRound className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={inviteInput}
                              onFocus={() => setFocusedField('invite_code')}
                              onBlur={() => setFocusedField(null)}
                              onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                              placeholder="กรอกรหัสคำเชิญ เช่น HADKET2570 หรือ KP-XXXXXX"
                              className="w-full bg-transparent pl-10 pr-4 py-3.5 text-base font-mono font-black tracking-widest uppercase outline-none"
                            />
                          </div>
                        </div>

                        <motion.button
                          whileHover={{ scale: 1.015 }}
                          whileTap={{ scale: 0.985 }}
                          type="submit"
                          disabled={verifyingInvite}
                          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {verifyingInvite ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-4 h-4" />
                          )}
                          <span>
                            {verifyingInvite ? 'กำลังตรวจสอบรหัสคำเชิญ...' : 'ตรวจสอบรหัสคำเชิญและไปขั้นต่อไป'}
                          </span>
                          <ArrowRight className="w-4 h-4" />
                        </motion.button>
                      </motion.form>
                    ) : (
                      <motion.form
                        key="reg-step-2"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRegister();
                        }}
                        className="space-y-3.5 text-xs"
                      >
                        {/* Verified Invite Pill */}
                        {verifiedInvite && (
                          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <div className="truncate">
                                <span className="font-black text-emerald-900 dark:text-emerald-200">
                                  รหัส {verifiedInvite.code} ผ่านการยืนยัน
                                </span>
                                <span className="text-[11px] text-emerald-700 dark:text-emerald-300 ml-1.5">
                                  (เหลือ {verifiedInvite.remainingUses} สิทธิ์)
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setRegisterStep(1);
                                setVerifiedInvite(null);
                              }}
                              className="text-[11px] font-bold text-slate-500 hover:text-indigo-600 inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                            >
                              <ArrowLeft className="w-3 h-3" /> เปลี่ยนรหัส
                            </button>
                          </div>
                        )}

                        {/* Optional Teacher Profile Photo (uploads to Google Drive) */}
                        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                          {regAvatarUrl ? (
                            <img
                              src={regAvatarUrl}
                              alt="รูปโปรไฟล์ครู"
                              className="w-14 h-14 rounded-2xl object-cover border-2 border-indigo-300 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0">
                              <Camera className="w-6 h-6" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="font-black text-slate-800 dark:text-slate-100">
                              รูปโปรไฟล์คุณครู (ไม่บังคับ)
                            </div>
                            <div className="text-[10.5px] text-slate-500">
                              ย่อขนาดอัตโนมัติและส่งเก็บใน Google Drive โฟลเดอร์ teachers
                            </div>
                          </div>
                          <label className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0">
                            {uploadingAvatar ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Camera className="w-3.5 h-3.5" />
                            )}
                            <span>{uploadingAvatar ? 'กำลังอัป...' : 'เลือกรูป'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleUploadTeacherAvatar(e)}
                            />
                          </label>
                        </div>

                        {/* Teacher Profile Fields (synced to School Teacher Roster) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="space-y-1 sm:col-span-2">
                            <span className="font-black text-slate-700 dark:text-slate-200">
                              ชื่อ-นามสกุลครู *
                            </span>
                            <input
                              required
                              value={regFullName}
                              onChange={(e) => setRegFullName(e.target.value)}
                              placeholder="เช่น นางสาวสมศรี ใจดี"
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="font-black text-slate-700 dark:text-slate-200">ตำแหน่ง</span>
                            <input
                              value={regPosition}
                              onChange={(e) => setRegPosition(e.target.value)}
                              placeholder="ครูประจำชั้น / ครูผู้สอน"
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="font-black text-slate-700 dark:text-slate-200">วิทยฐานะ</span>
                            <select
                              value={regAcademicStanding}
                              onChange={(e) => setRegAcademicStanding(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
                            >
                              {ACADEMIC_STANDINGS.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-1">
                            <span className="font-black text-slate-700 dark:text-slate-200">
                              กลุ่มสาระการเรียนรู้
                            </span>
                            <select
                              value={regLearningArea}
                              onChange={(e) => setRegLearningArea(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
                            >
                              {LEARNING_AREAS.map((la) => (
                                <option key={la} value={la}>
                                  {la}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-1">
                            <span className="font-black text-slate-700 dark:text-slate-200">
                              ชั้นประจำชั้นที่รับผิดชอบ
                            </span>
                            <select
                              value={regHomeroomGrade}
                              onChange={(e) => setRegHomeroomGrade(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                            >
                              {SCHOOL_GRADES_LIST.map((g) => (
                                <option key={g} value={g}>
                                  ชั้น {g}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-1">
                            <span className="font-black text-slate-700 dark:text-slate-200">เบอร์โทรศัพท์</span>
                            <input
                              value={regPhone}
                              onChange={(e) => setRegPhone(e.target.value)}
                              placeholder="08X-XXX-XXXX"
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="font-black text-slate-700 dark:text-slate-200">อีเมล (ไม่บังคับ)</span>
                            <input
                              type="email"
                              value={regEmail}
                              onChange={(e) => setRegEmail(e.target.value)}
                              placeholder="teacher@hadket.ac.th"
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                            />
                          </label>
                        </div>

                        {/* Account Credentials */}
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <label className="space-y-1">
                            <span className="font-black text-indigo-700 dark:text-indigo-300">
                              Username *
                            </span>
                            <input
                              required
                              minLength={3}
                              value={regUsername}
                              onChange={(e) => setRegUsername(e.target.value)}
                              placeholder="kru.somsri"
                              className="w-full rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 px-3 py-2 font-mono font-bold"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-black text-indigo-700 dark:text-indigo-300">
                              รหัสผ่าน *
                            </span>
                            <input
                              type="password"
                              required
                              minLength={4}
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              placeholder="อย่างน้อย 4 ตัว"
                              className="w-full rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-black text-indigo-700 dark:text-indigo-300">
                              ยืนยันรหัสผ่าน *
                            </span>
                            <input
                              type="password"
                              required
                              minLength={4}
                              value={regConfirmPassword}
                              onChange={(e) => setRegConfirmPassword(e.target.value)}
                              placeholder="พิมพ์รหัสซ้ำ"
                              className="w-full rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                            />
                          </label>
                        </div>

                        <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900 px-3 py-2 text-[11px] text-indigo-900 dark:text-indigo-200">
                          <b>สิทธิ์เริ่มต้น:</b> โหมดครู (ใช้งานกลุ่มงาน <b>ธุรการชั้นเรียนทั้งหมด</b> ได้ทันที) — แอดมินสามารถเปิดสิทธิ์งานพัสดุ/นวัตกรรมเพิ่มเติมให้รายบุคคลได้ภายหลัง
                        </div>

                        <motion.button
                          whileHover={{ scale: 1.015 }}
                          whileTap={{ scale: 0.985 }}
                          type="submit"
                          disabled={loading}
                          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {loading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <UserPlus className="w-4 h-4" />
                          )}
                          <span>{loading ? 'กำลังสร้างบัญชีครู...' : 'ยืนยันสมัครสมาชิกและเข้าสู่ระบบ'}</span>
                        </motion.button>
                      </motion.form>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </main>

      <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-8 pb-6">
        <SiteFooter compact />
      </div>
    </div>
  );
};
