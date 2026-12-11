import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Globe,
  LogIn,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { BRAND_CREATOR_INFO } from '@obec/shared';
import { useSiteSettings } from '../context/SiteSettingsContext';

const DISMISS_STORAGE_KEY = 'krupock_welcome_intro_dismissed_date';

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function isWelcomeDismissedToday(): boolean {
  try {
    return localStorage.getItem(DISMISS_STORAGE_KEY) === getTodayKey();
  } catch {
    return false;
  }
}

interface WelcomeIntroModalProps {
  open: boolean;
  onClose: () => void;
  onEnterWebsite: () => void;
  onGoToTeacherLogin: () => void;
}

export const WelcomeIntroModal: React.FC<WelcomeIntroModalProps> = ({
  open,
  onClose,
  onEnterWebsite,
  onGoToTeacherLogin,
}) => {
  const { siteSettings } = useSiteSettings();
  const wp = siteSettings.welcome_popup;
  const [dontShowToday, setDontShowToday] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss(onClose);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dontShowToday]);

  const persistDismissIfChecked = () => {
    if (dontShowToday) {
      try {
        localStorage.setItem(DISMISS_STORAGE_KEY, getTodayKey());
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const handleDismiss = (cb: () => void) => {
    persistDismissIfChecked();
    cb();
  };

  const creatorName =
    wp?.creatorNameTh ||
    siteSettings.footer_config?.authorCredit?.authorName ||
    BRAND_CREATOR_INFO.creatorName;
  const creatorPos =
    wp?.creatorPositionTh ||
    siteSettings.footer_config?.authorCredit?.authorRole ||
    'ครู วิทยฐานะครูชำนาญการ · โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1';
  const creatorPhoto = wp?.creatorPhotoUrl || siteSettings.logo_light_url || '';
  const titleTh = wp?.titleTh || 'ยินดีต้อนรับสู่ KRUPOCK.COM';
  const subtitleTh =
    wp?.subtitleTh ||
    'แพลตฟอร์มบริหารจัดการงานโรงเรียนและนวัตกรรมการศึกษา โรงเรียนบ้านหาดเค็ด (สพฐ.)';
  const descriptionTh =
    wp?.descriptionTh ||
    'บูรณาการงานธุรการชั้นเรียน ปพ.5 บันทึกออมเงิน ดื่มนม-สุขภาพ เยี่ยมบ้าน GIS นวัตกรรมวัดแววความสามารถพิเศษ น้องลิ้นจี่ AI และงานพัสดุ e-GP ครบจบในระบบเดียว';
  const primaryLabel = wp?.primaryCtaLabel || 'เข้าสู่เว็บไซต์';
  const secondaryLabel = wp?.secondaryCtaLabel || 'เข้าสู่ระบบสำหรับคุณครู';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="welcome-intro-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-md"
          onClick={() => handleDismiss(onClose)}
        >
          <motion.div
            key="welcome-intro-card"
            initial={{ opacity: 0, scale: 0.9, y: 28 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 18 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl rounded-[32px] overflow-hidden bg-white dark:bg-slate-900 border border-white/40 dark:border-slate-700 shadow-2xl"
          >
            {/* Animated Vivid Ambient Header Strip */}
            <div className="relative bg-gradient-to-br from-indigo-700 via-violet-600 to-orange-500 px-6 pt-6 pb-16 text-white overflow-hidden">
              <motion.div
                animate={{ x: [0, 24, 0], y: [0, -14, 0] }}
                transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-amber-300/25 blur-2xl"
              />
              <motion.div
                animate={{ x: [0, -18, 0], y: [0, 14, 0] }}
                transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -bottom-12 -left-10 w-48 h-48 rounded-full bg-cyan-300/20 blur-2xl"
              />

              <button
                type="button"
                aria-label="ปิดหน้าต่างต้อนรับ"
                onClick={() => handleDismiss(onClose)}
                className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white flex items-center justify-center cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative z-10 flex flex-col items-center text-center space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/18 backdrop-blur-md border border-white/25 text-[10.5px] font-black tracking-wide text-amber-100">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  {wp?.badgeText || 'KRUPOCK.COM · SMART SCHOOL PLATFORM'}
                </span>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow-xs">
                  {titleTh}
                </h2>
                <p className="text-xs sm:text-sm text-white/90 font-semibold max-w-xl">
                  {subtitleTh}
                </p>
              </div>
            </div>

            {/* Overlapping Framed Creator Portrait */}
            <div className="relative px-6 pb-6 -mt-12 space-y-5">
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-indigo-100 dark:border-slate-800 p-4 shadow-xl">
                <motion.div
                  initial={{ scale: 0.85, rotate: -3 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 20, delay: 0.08 }}
                  className="relative shrink-0"
                >
                  <div className="p-1 rounded-[26px] bg-gradient-to-tr from-indigo-600 via-fuchsia-500 to-amber-400 shadow-lg">
                    {creatorPhoto ? (
                      <img
                        src={creatorPhoto}
                        alt={creatorName}
                        className="w-24 h-24 sm:w-28 sm:h-28 rounded-[22px] object-cover bg-white"
                      />
                    ) : (
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[22px] bg-gradient-to-br from-indigo-700 via-violet-700 to-orange-500 text-white flex flex-col items-center justify-center">
                        <span className="text-3xl font-black tracking-tight">KP</span>
                        <span className="text-[9.5px] font-bold text-amber-200 mt-0.5">
                          KRUPOCK.COM
                        </span>
                      </div>
                    )}
                  </div>
                  <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 text-white flex items-center justify-center shadow-md">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                </motion.div>

                <div className="text-center sm:text-left space-y-1 min-w-0 flex-1">
                  <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10.5px] font-black">
                    <ShieldCheck className="w-3.5 h-3.5" /> ผู้จัดทำและพัฒนาแพลตฟอร์ม
                  </div>
                  <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {creatorName}
                  </div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {creatorPos}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                    {descriptionTh}
                  </p>
                </div>
              </div>

              {/* 3 Platform Pillars Quick Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 p-3 flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <BookOpenCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-slate-900 dark:text-white">ธุรการชั้นเรียน</div>
                    <div className="text-[10.5px] text-slate-500">ปพ.5 · ออมเงิน · เยี่ยมบ้าน</div>
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/60 p-3 flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <PackageCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-slate-900 dark:text-white">พัสดุ &amp; ครุภัณฑ์</div>
                    <div className="text-[10.5px] text-slate-500">e-GP สพฐ. · QR ครุภัณฑ์</div>
                  </div>
                </div>
                <div className="rounded-2xl bg-fuchsia-50/70 dark:bg-fuchsia-950/30 border border-fuchsia-100 dark:border-fuchsia-900/60 p-3 flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-fuchsia-600 text-white flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-slate-900 dark:text-white">นวัตกรรม AI</div>
                    <div className="text-[10.5px] text-slate-500">วัดแวว 8 ด้าน · น้องลิ้นจี่</div>
                  </div>
                </div>
              </div>

              {/* Action Buttons (CTAs) */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => handleDismiss(onGoToTeacherLogin)}
                  className="flex-1 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-orange-500 text-white font-black text-sm shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{secondaryLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => handleDismiss(onEnterWebsite)}
                  className="sm:w-auto py-3.5 px-5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{primaryLabel}</span>
                </motion.button>
              </div>

              {/* Don't show again today checkbox */}
              <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold hover:text-slate-700 dark:hover:text-slate-300">
                  <input
                    type="checkbox"
                    checked={dontShowToday}
                    onChange={(e) => setDontShowToday(e.target.checked)}
                    className="w-4 h-4 rounded accent-indigo-600"
                  />
                  <span>ไม่ต้องแสดงป๊อปอัปนี้อีกในวันนี้</span>
                </label>
                <button
                  type="button"
                  onClick={() => handleDismiss(onClose)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
