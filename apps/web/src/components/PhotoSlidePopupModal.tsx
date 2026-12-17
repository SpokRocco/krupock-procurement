import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { type PhotoSlidePopupRule } from '@obec/shared';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Images,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getDismissStorageKey(ruleId: string): string {
  return `krupock_photo_slide_popup_dismissed_${ruleId}`;
}

export function isPhotoSlideDismissedToday(ruleId: string): boolean {
  try {
    return localStorage.getItem(getDismissStorageKey(ruleId)) === getTodayKey();
  } catch {
    return false;
  }
}

export function matchPhotoSlideRuleForRoute(
  rules: PhotoSlidePopupRule[] | undefined,
  rawRoute: string
): PhotoSlidePopupRule | null {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  const cleanRoute = (rawRoute || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const normalizedRoute = cleanRoute === '/login' ? '/' : cleanRoute;

  for (const rule of rules) {
    if (!rule || rule.enabled === false) continue;
    const validSlides = Array.isArray(rule.slides)
      ? rule.slides.filter((s) => Boolean(s?.imageUrl?.trim()))
      : [];
    if (validSlides.length === 0) continue;

    const cleanTarget = (rule.targetRoute || '/').split('?')[0].replace(/\/+$/, '') || '/';
    const normalizedTarget = cleanTarget === '/login' ? '/' : cleanTarget;

    if (rule.matchMode === 'PREFIX') {
      if (
        normalizedTarget === '/' ||
        normalizedRoute === normalizedTarget ||
        normalizedRoute.startsWith(`${normalizedTarget}/`)
      ) {
        return { ...rule, slides: validSlides };
      }
    } else if (normalizedRoute === normalizedTarget) {
      return { ...rule, slides: validSlides };
    }
  }
  return null;
}

export const PhotoSlidePopupModal: React.FC<{
  open: boolean;
  rule: PhotoSlidePopupRule | null;
  onClose: () => void;
  onNavigate?: (url: string, openInNewTab?: boolean) => void;
  previewMode?: boolean;
}> = ({ open, rule, onClose, onNavigate, previewMode = false }) => {
  const slides = useMemo(
    () => (Array.isArray(rule?.slides) ? rule!.slides.filter((s) => Boolean(s?.imageUrl?.trim())) : []),
    [rule?.slides]
  );
  const autoSlide = rule?.autoSlide ?? true;
  const intervalSec = Math.max(2, Math.min(60, Number(rule?.slideIntervalSec) || 5));

  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [dontShowToday, setDontShowToday] = useState(false);

  useEffect(() => {
    setSlideIdx(0);
    setPaused(false);
    setDontShowToday(false);
  }, [rule?.id, open]);

  useEffect(() => {
    if (!open || !autoSlide || paused || hovering || slides.length <= 1) return;
    const t = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, intervalSec * 1000);
    return () => window.clearInterval(t);
  }, [open, autoSlide, paused, hovering, slides.length, intervalSec]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
      else if (slides.length > 1 && e.key === 'ArrowRight') {
        setSlideIdx((prev) => (prev + 1) % slides.length);
      } else if (slides.length > 1 && e.key === 'ArrowLeft') {
        setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, slides.length, dontShowToday, rule?.id]);

  const handleClose = () => {
    if (!previewMode && rule && dontShowToday && rule.dismissMode === 'ONCE_PER_DAY') {
      try {
        localStorage.setItem(getDismissStorageKey(rule.id), getTodayKey());
      } catch {
        // ignore storage quota errors
      }
    }
    onClose();
  };

  const handleOpenLink = (rawUrl: string, openInNewTab = false) => {
    const clean = (rawUrl || '').trim();
    if (!clean) return;
    if (openInNewTab || /^https?:\/\//i.test(clean)) {
      const target = /^https?:\/\//i.test(clean)
        ? clean
        : `${window.location.origin}${clean.startsWith('/') ? clean : `/${clean}`}`;
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    handleClose();
    if (onNavigate) {
      onNavigate(clean.startsWith('/') ? clean : `/${clean}`, false);
    } else {
      window.location.assign(clean.startsWith('/') ? clean : `/${clean}`);
    }
  };

  const activeSlide = slides[slideIdx % Math.max(1, slides.length)] || null;

  return (
    <AnimatePresence>
      {open && rule && activeSlide && (
        <motion.div
          key="photo-slide-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[105] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
          onClick={handleClose}
        >
          <motion.div
            key="photo-slide-card"
            data-testid="photo-slide-popup-modal"
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
            className="relative w-full max-w-3xl rounded-[30px] bg-white dark:bg-slate-900 border border-white/40 dark:border-slate-700 shadow-2xl overflow-hidden my-auto"
          >
            {/* Header Strip */}
            <div className="relative bg-gradient-to-r from-[#007AFF] via-[#5856D6] to-[#AF52DE] px-5 py-4 text-white flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur text-[10px] font-black">
                    <Sparkles className="w-3 h-3 text-amber-200" />
                    {rule.badgeText || 'PHOTO SLIDE · หน้าต่างที่ 2'}
                  </span>
                  {previewMode && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                      ตัวอย่าง (Preview)
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-black/20 text-[10px] font-mono font-bold">
                    {(slideIdx % slides.length) + 1} / {slides.length}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black leading-snug truncate">
                  {rule.titleTh}
                </h3>
                {rule.subtitleTh && (
                  <p className="text-[11px] text-white/85 truncate">{rule.subtitleTh}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 relative z-20">
                {slides.length > 1 && autoSlide && (
                  <button
                    type="button"
                    aria-label={paused ? 'เล่นสไลด์อัตโนมัติ' : 'หยุดสไลด์ชั่วคราว'}
                    onClick={() => setPaused((p) => !p)}
                    className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center cursor-pointer transition"
                  >
                    {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="ปิดหน้าต่างสไลด์ภาพ"
                  data-testid="photo-slide-popup-close-x"
                  onClick={handleClose}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Full-Bleed Photo Stage */}
            <div className="relative bg-slate-950 aspect-[16/10] max-h-[58vh] w-full overflow-hidden flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.img
                  key={activeSlide.id}
                  src={activeSlide.imageUrl}
                  alt={activeSlide.titleTh || rule.titleTh}
                  initial={{ opacity: 0, scale: 1.03 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.35 }}
                  className={`w-full h-full object-contain bg-slate-950 ${
                    activeSlide.linkUrl ? 'cursor-pointer' : ''
                  }`}
                  onClick={() => {
                    if (activeSlide.linkUrl) {
                      handleOpenLink(activeSlide.linkUrl, activeSlide.openInNewTab);
                    }
                  }}
                />
              </AnimatePresence>

              {/* Prev / Next Floating Glass Arrows */}
              {slides.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="ภาพก่อนหน้า"
                    data-testid="photo-slide-prev-btn"
                    onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/60 hover:bg-slate-950/85 text-white backdrop-blur-md border border-white/25 flex items-center justify-center cursor-pointer transition"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="ภาพถัดไป"
                    data-testid="photo-slide-next-btn"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/60 hover:bg-slate-950/85 text-white backdrop-blur-md border border-white/25 flex items-center justify-center cursor-pointer transition"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {/* Bottom Caption & CTA Overlay */}
              {(activeSlide.titleTh || activeSlide.captionTh || activeSlide.linkUrl) && (
                <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent px-5 pt-10 pb-4 text-white flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    {activeSlide.titleTh && (
                      <div className="text-sm sm:text-base font-black leading-snug">
                        {activeSlide.titleTh}
                      </div>
                    )}
                    {activeSlide.captionTh && (
                      <p className="text-xs text-white/85 leading-relaxed line-clamp-2">
                        {activeSlide.captionTh}
                      </p>
                    )}
                  </div>
                  {activeSlide.linkUrl && (
                    <button
                      type="button"
                      onClick={() => handleOpenLink(activeSlide.linkUrl!, activeSlide.openInNewTab)}
                      className="px-4 py-2 rounded-full bg-white text-indigo-700 hover:bg-indigo-50 font-black text-xs inline-flex items-center gap-1.5 shadow-lg cursor-pointer shrink-0 transition"
                    >
                      เปิดดูเพิ่มเติม <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Thumbnail Strip (when multiple slides) */}
            {slides.length > 1 && (
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-center gap-2 overflow-x-auto">
                {slides.map((sl, idx) => (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    className={`relative w-14 h-10 rounded-xl overflow-hidden border-2 transition cursor-pointer shrink-0 ${
                      idx === slideIdx % slides.length
                        ? 'border-indigo-600 scale-105 shadow-md'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={sl.imageUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Footer Controls */}
            <div className="px-5 py-3 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                {!previewMode && rule.dismissMode === 'ONCE_PER_DAY' ? (
                  <label className="inline-flex items-center gap-2 font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dontShowToday}
                      onChange={(e) => setDontShowToday(e.target.checked)}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    ไม่ต้องแสดงสไลด์ภาพนี้ในเมนูนี้อีกวันนี้
                  </label>
                ) : (
                  <span className="text-[11px] font-bold text-slate-400">
                    {autoSlide
                      ? `เลื่อนภาพอัตโนมัติทุก ${intervalSec} วินาที · ใช้ปุ่ม ← / → ได้`
                      : 'กดปุ่มซ้าย/ขวาเพื่อดูภาพถัดไป'}
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="photo-slide-popup-close-btn"
                onClick={handleClose}
                className="px-5 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black text-xs hover:opacity-90 cursor-pointer transition"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Automatically checks whether Super Admin configured a 2nd Photo Slide Popup
 * for the active route/menu and presents it cleanly (waiting for Popup #1 if on landing).
 */
export const RoutePhotoSlideManager: React.FC<{
  currentRoute: string;
  waitForWelcomeClose?: boolean;
  onNavigate?: (url: string, openInNewTab?: boolean) => void;
}> = ({ currentRoute, waitForWelcomeClose = false, onNavigate }) => {
  const { siteSettings } = useSiteSettings();
  const [openRuleId, setOpenRuleId] = useState<string | null>(null);
  const [closedInSession, setClosedInSession] = useState<Record<string, boolean>>({});

  const matchedRule = useMemo(
    () => matchPhotoSlideRuleForRoute(siteSettings.welcome_popup?.photoSlidePopups, currentRoute),
    [siteSettings.welcome_popup?.photoSlidePopups, currentRoute]
  );

  useEffect(() => {
    if (!matchedRule) {
      setOpenRuleId(null);
      return;
    }
    if (waitForWelcomeClose && matchedRule.showAfterWelcome !== false) {
      return;
    }
    if (closedInSession[matchedRule.id]) return;
    if (matchedRule.dismissMode === 'ONCE_PER_DAY' && isPhotoSlideDismissedToday(matchedRule.id)) {
      return;
    }
    setOpenRuleId(matchedRule.id);
  }, [matchedRule, waitForWelcomeClose, closedInSession]);

  if (!matchedRule) return null;

  const isOpen = openRuleId === matchedRule.id;

  return (
    <>
      <PhotoSlidePopupModal
        open={isOpen}
        rule={matchedRule}
        onClose={() => {
          setClosedInSession((prev) => ({ ...prev, [matchedRule.id]: true }));
          setOpenRuleId(null);
        }}
        onNavigate={onNavigate}
      />

      {!isOpen && !waitForWelcomeClose && (
        <button
          type="button"
          data-testid="photo-slide-reopen-pill"
          onClick={() => setOpenRuleId(matchedRule.id)}
          className="fixed bottom-4 left-4 z-40 px-3.5 py-2 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-indigo-200 dark:border-indigo-800 shadow-lg text-indigo-700 dark:text-sky-300 font-black text-[11px] inline-flex items-center gap-1.5 hover:scale-105 cursor-pointer transition"
          title={`เปิดสไลด์ภาพ: ${matchedRule.titleTh}`}
        >
          <Images className="w-3.5 h-3.5 text-indigo-600" />
          <span className="max-w-[160px] truncate">{matchedRule.titleTh}</span>
        </button>
      )}
    </>
  );
};
