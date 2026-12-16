import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  LogIn,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BRAND_CREATOR_INFO,
  DEFAULT_WELCOME_POPUP_QUICK_LINKS,
  type SiteWelcomePopupConfig,
  type WelcomePopupQuickLink,
} from '@obec/shared';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { DynamicLucideIcon } from './DynamicIcon';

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

const QUICK_LINK_THEME_STYLES: Record<
  WelcomePopupQuickLink['colorTheme'],
  { card: string; icon: string; badge: string }
> = {
  indigo: {
    card: 'bg-indigo-50/80 hover:bg-indigo-100/80 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 border-indigo-200/80 dark:border-indigo-800',
    icon: 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white',
    badge: 'text-indigo-700 dark:text-indigo-300',
  },
  violet: {
    card: 'bg-violet-50/80 hover:bg-violet-100/80 dark:bg-violet-950/40 dark:hover:bg-violet-950/70 border-violet-200/80 dark:border-violet-800',
    icon: 'bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white',
    badge: 'text-violet-700 dark:text-violet-300',
  },
  emerald: {
    card: 'bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 border-emerald-200/80 dark:border-emerald-800',
    icon: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
    badge: 'text-emerald-700 dark:text-emerald-300',
  },
  amber: {
    card: 'bg-amber-50/80 hover:bg-amber-100/80 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 border-amber-200/80 dark:border-amber-800',
    icon: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white',
    badge: 'text-amber-700 dark:text-amber-300',
  },
  rose: {
    card: 'bg-rose-50/80 hover:bg-rose-100/80 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 border-rose-200/80 dark:border-rose-800',
    icon: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white',
    badge: 'text-rose-700 dark:text-rose-300',
  },
  sky: {
    card: 'bg-sky-50/80 hover:bg-sky-100/80 dark:bg-sky-950/40 dark:hover:bg-sky-950/70 border-sky-200/80 dark:border-sky-800',
    icon: 'bg-gradient-to-br from-sky-500 to-cyan-600 text-white',
    badge: 'text-sky-700 dark:text-sky-300',
  },
};

interface WelcomeIntroModalProps {
  open: boolean;
  onClose: () => void;
  onEnterWebsite: () => void;
  onGoToTeacherLogin: () => void;
  onNavigatePublic?: (url: string, openInNewTab?: boolean) => void;
  /** Optional preview override used in CMS Settings before/after saving */
  overrideConfig?: Partial<SiteWelcomePopupConfig>;
  /** When true, hides "don't show today" persistence (for Admin Preview mode) */
  previewMode?: boolean;
}

export const WelcomeIntroModal: React.FC<WelcomeIntroModalProps> = ({
  open,
  onClose,
  onEnterWebsite,
  onGoToTeacherLogin,
  onNavigatePublic,
  overrideConfig,
  previewMode = false,
}) => {
  const { siteSettings } = useSiteSettings();
  const wp = overrideConfig ?? siteSettings.welcome_popup;
  const [dontShowToday, setDontShowToday] = useState(false);

  // Slideshow state
  const slides = useMemo(
    () => (Array.isArray(wp?.slides) ? wp.slides.filter((s) => Boolean(s?.imageUrl?.trim())) : []),
    [wp?.slides]
  );
  const autoSlideConfig = wp?.autoSlide ?? true;
  const slideIntervalSec = Math.max(2, Math.min(60, Number(wp?.slideIntervalSec) || 5));

  const [slideIndex, setSlideIndex] = useState(0);
  const [slidePaused, setSlidePaused] = useState(false);
  const [isHoveringSlide, setIsHoveringSlide] = useState(false);

  // Reset slide index if slides shrink
  useEffect(() => {
    if (slideIndex >= slides.length && slides.length > 0) {
      setSlideIndex(0);
    }
  }, [slides.length, slideIndex]);

  // Auto-Slide timer
  useEffect(() => {
    if (!open || !autoSlideConfig || slidePaused || isHoveringSlide || slides.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, slideIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [open, autoSlideConfig, slidePaused, isHoveringSlide, slides.length, slideIntervalSec]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss(onClose);
      else if (slides.length > 1 && e.key === 'ArrowRight') {
        setSlideIndex((prev) => (prev + 1) % slides.length);
      } else if (slides.length > 1 && e.key === 'ArrowLeft') {
        setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dontShowToday, slides.length]);

  const persistDismissIfChecked = () => {
    if (!previewMode && dontShowToday) {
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

  const handleOpenLink = (rawUrl: string, openInNewTab = false) => {
    const clean = (rawUrl || '').trim();
    if (!clean) return;
    persistDismissIfChecked();

    if (/^https?:\/\//i.test(clean)) {
      window.open(clean, '_blank', 'noopener,noreferrer');
      return;
    }

    const normalized = clean.startsWith('/') ? clean : `/${clean}`;
    if (openInNewTab) {
      window.open(`${window.location.origin}${normalized}`, '_blank', 'noopener,noreferrer');
      return;
    }

    if (onNavigatePublic) {
      onClose();
      onNavigatePublic(normalized, false);
      return;
    }

    onClose();
    window.location.assign(normalized);
  };

  const quickLinks = useMemo(() => {
    const raw = Array.isArray(wp?.quickLinks)
      ? wp.quickLinks
      : DEFAULT_WELCOME_POPUP_QUICK_LINKS;
    return raw.filter((l) => l && l.enabled !== false && l.labelTh?.trim() && l.url?.trim());
  }, [wp?.quickLinks]);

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
  const secondaryLabel = wp?.secondaryCtaLabel || 'เข้าสู่ระบบสำหรับคุณครู / นักเรียน';

  const activeSlide = slides[slideIndex] || null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="welcome-intro-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/70 backdrop-blur-md overflow-y-auto"
          onClick={() => handleDismiss(onClose)}
        >
          <motion.div
            key="welcome-intro-card"
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[32px] bg-white dark:bg-slate-900 border border-white/40 dark:border-slate-700 shadow-2xl"
          >
            {/* Animated Vivid Ambient Header Strip */}
            <div className="relative bg-gradient-to-br from-indigo-700 via-violet-600 to-orange-500 px-6 pt-5 pb-14 text-white overflow-hidden">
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

              {previewMode && (
                <span className="absolute top-4 left-4 z-10 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow-xs">
                  โหมดตัวอย่าง (Preview)
                </span>
              )}

              <button
                type="button"
                aria-label="ปิดหน้าต่างต้อนรับ"
                onClick={() => handleDismiss(onClose)}
                className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white flex items-center justify-center cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative z-10 flex flex-col items-center text-center space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/18 backdrop-blur-md border border-white/25 text-[10.5px] font-black tracking-wide text-amber-100">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  {wp?.badgeText || 'KRUPOCK.COM · SMART SCHOOL PLATFORM'}
                </span>
                <h2 className="text-xl sm:text-3xl font-black tracking-tight drop-shadow-xs">
                  {titleTh}
                </h2>
                <p className="text-xs sm:text-sm text-white/90 font-semibold max-w-xl">
                  {subtitleTh}
                </p>
              </div>
            </div>

            {/* Body Container */}
            <div className="relative px-4 sm:px-6 pb-6 -mt-10 space-y-4">
              {/* Optional Image Slideshow / Carousel */}
              {slides.length > 0 && activeSlide && (
                <div
                  data-testid="welcome-popup-slideshow"
                  onMouseEnter={() => setIsHoveringSlide(true)}
                  onMouseLeave={() => setIsHoveringSlide(false)}
                  className="relative rounded-3xl overflow-hidden bg-slate-950 border-2 border-white dark:border-slate-800 shadow-xl"
                >
                  <div className="relative aspect-[16/8.5] sm:aspect-[16/7.5] w-full overflow-hidden bg-slate-900">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeSlide.id || slideIndex}
                        initial={{ opacity: 0, x: 24 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -24 }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                        className="absolute inset-0"
                      >
                        <img
                          src={activeSlide.imageUrl}
                          alt={activeSlide.titleTh || `สไลด์ที่ ${slideIndex + 1}`}
                          onClick={() => {
                            if (activeSlide.linkUrl) {
                              handleOpenLink(activeSlide.linkUrl, activeSlide.openInNewTab);
                            }
                          }}
                          className={`w-full h-full object-cover ${
                            activeSlide.linkUrl ? 'cursor-pointer' : ''
                          }`}
                        />
                        {(activeSlide.titleTh || activeSlide.captionTh || activeSlide.linkUrl) && (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent px-4 pt-8 pb-3.5 text-white flex items-end justify-between gap-3">
                            <div className="min-w-0">
                              {activeSlide.titleTh && (
                                <div className="text-sm sm:text-base font-black truncate">
                                  {activeSlide.titleTh}
                                </div>
                              )}
                              {activeSlide.captionTh && (
                                <div className="text-[11px] sm:text-xs text-white/85 line-clamp-2">
                                  {activeSlide.captionTh}
                                </div>
                              )}
                            </div>
                            {activeSlide.linkUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenLink(activeSlide.linkUrl, activeSlide.openInNewTab)
                                }
                                className="shrink-0 px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-sm"
                              >
                                <span>เปิดดู</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>

                    {/* Top-right Auto-Slide status & counter */}
                    <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                      {slides.length > 1 && autoSlideConfig && (
                        <button
                          type="button"
                          onClick={() => setSlidePaused((p) => !p)}
                          className="px-2.5 py-1 rounded-full bg-slate-950/65 hover:bg-slate-950/85 backdrop-blur-md text-white text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer border border-white/20"
                          title={slidePaused ? 'เล่นสไลด์อัตโนมัติต่อ' : 'หยุดสไลด์ชั่วคราว'}
                        >
                          {slidePaused ? (
                            <>
                              <Play className="w-3 h-3 text-emerald-300" />
                              <span>หยุดชั่วคราว</span>
                            </>
                          ) : (
                            <>
                              <Pause className="w-3 h-3 text-amber-300" />
                              <span>Auto {slideIntervalSec} วิ</span>
                            </>
                          )}
                        </button>
                      )}
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md text-white text-[10.5px] font-black border border-white/20">
                        {slideIndex + 1} / {slides.length}
                      </span>
                    </div>

                    {/* Prev / Next arrows */}
                    {slides.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="ภาพสไลด์ก่อนหน้า"
                          onClick={() =>
                            setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)
                          }
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-slate-950/55 hover:bg-slate-950/80 backdrop-blur-md text-white flex items-center justify-center border border-white/25 cursor-pointer transition"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          aria-label="ภาพสไลด์ถัดไป"
                          onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-slate-950/55 hover:bg-slate-950/80 backdrop-blur-md text-white flex items-center justify-center border border-white/25 cursor-pointer transition"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Dot indicators */}
                  {slides.length > 1 && (
                    <div className="bg-slate-950/90 px-3 py-2 flex items-center justify-center gap-1.5">
                      {slides.map((s, idx) => (
                        <button
                          key={s.id || idx}
                          type="button"
                          aria-label={`ไปยังสไลด์ที่ ${idx + 1}`}
                          onClick={() => setSlideIndex(idx)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === slideIndex
                              ? 'w-7 bg-amber-400'
                              : 'w-2 bg-white/35 hover:bg-white/65'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Overlapping Framed Creator Portrait & Welcome Message */}
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-indigo-100 dark:border-slate-800 p-4 shadow-lg">
                <motion.div
                  initial={{ scale: 0.85, rotate: -3 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 20, delay: 0.08 }}
                  className="relative shrink-0"
                >
                  <div className="p-1 rounded-[24px] bg-gradient-to-tr from-indigo-600 via-fuchsia-500 to-amber-400 shadow-lg">
                    {creatorPhoto ? (
                      <img
                        src={creatorPhoto}
                        alt={creatorName}
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-[20px] object-cover bg-white"
                      />
                    ) : (
                      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[20px] bg-gradient-to-br from-indigo-700 via-violet-700 to-orange-500 text-white flex flex-col items-center justify-center">
                        <span className="text-2xl font-black tracking-tight">KP</span>
                        <span className="text-[9px] font-bold text-amber-200 mt-0.5">
                          KRUPOCK.COM
                        </span>
                      </div>
                    )}
                  </div>
                  <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 text-white flex items-center justify-center shadow-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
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
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-0.5">
                    {descriptionTh}
                  </p>
                </div>
              </div>

              {/* Public Quick-Access Links (NO LOGIN REQUIRED) */}
              {quickLinks.length > 0 && (
                <div data-testid="welcome-popup-quick-links" className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                      <span>เมนูลัดเข้าใช้งานทันที (ไม่ต้องเข้าสู่ระบบ)</span>
                    </div>
                    <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                      เข้าถึงได้ทันทีสำหรับนักเรียนและผู้ปกครอง
                    </span>
                  </div>
                  <div
                    className={`grid grid-cols-1 ${
                      quickLinks.length === 1
                        ? 'sm:grid-cols-1'
                        : quickLinks.length === 2 || quickLinks.length === 4
                        ? 'sm:grid-cols-2'
                        : 'sm:grid-cols-3'
                    } gap-2.5`}
                  >
                    {quickLinks.map((lnk) => {
                      const themeStyle =
                        QUICK_LINK_THEME_STYLES[lnk.colorTheme] || QUICK_LINK_THEME_STYLES.indigo;
                      const isExternal = /^https?:\/\//i.test(lnk.url) || lnk.openInNewTab;
                      return (
                        <motion.button
                          key={lnk.id}
                          whileHover={{ y: -2, scale: 1.01 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={() => handleOpenLink(lnk.url, lnk.openInNewTab)}
                          className={`group rounded-2xl border p-3 text-left transition cursor-pointer flex items-center gap-2.5 shadow-2xs ${themeStyle.card}`}
                        >
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${themeStyle.icon}`}
                          >
                            <DynamicLucideIcon name={lnk.iconName || 'Sparkles'} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-black text-xs text-slate-900 dark:text-white flex items-center gap-1">
                              <span className="truncate">{lnk.labelTh}</span>
                              {isExternal ? (
                                <ExternalLink className={`w-3 h-3 shrink-0 ${themeStyle.badge}`} />
                              ) : (
                                <ArrowRight
                                  className={`w-3 h-3 shrink-0 group-hover:translate-x-0.5 transition ${themeStyle.badge}`}
                                />
                              )}
                            </div>
                            {lnk.descriptionTh && (
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug mt-0.5">
                                {lnk.descriptionTh}
                              </div>
                            )}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Action Buttons (CTAs) */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <motion.button
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.985 }}
                  type="button"
                  onClick={() => handleDismiss(onGoToTeacherLogin)}
                  className="flex-1 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-orange-500 text-white font-black text-sm shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{secondaryLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.985 }}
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
                {!previewMode ? (
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold hover:text-slate-700 dark:hover:text-slate-300">
                    <input
                      type="checkbox"
                      checked={dontShowToday}
                      onChange={(e) => setDontShowToday(e.target.checked)}
                      className="w-4 h-4 rounded accent-indigo-600"
                    />
                    <span>ไม่ต้องแสดงป๊อปอัปนี้อีกในวันนี้</span>
                  </label>
                ) : (
                  <span className="text-[11px] font-bold text-indigo-600">
                    กำลังแสดงตัวอย่างจากแบบร่างล่าสุด (กดบันทึกการตั้งค่าเพื่อเผยแพร่จริง)
                  </span>
                )}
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
