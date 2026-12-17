import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BRAND_CREATOR_INFO,
  DEFAULT_HEADER_NAV_MENUS,
  type HeaderNavMenuItem,
} from '@obec/shared';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Lightbulb,
  Megaphone,
  Newspaper,
  Pin,
  Plus,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useAuth } from '../context/AuthContext';
import { SiteFooter } from '../components/SiteFooter';
import { DynamicLucideIcon } from '../components/DynamicIcon';
import { IosInnovationAppShelf } from '../components/innovation/IosInnovationAppShelf';

interface InnovationDto {
  id: string;
  code: string;
  title: string;
  category: 'STEM' | 'AI' | 'TEACHING_MEDIA' | 'LOCAL_WISDOM' | 'NONG_LYCHEE';
  projectGroup: string;
  summary: string;
  pdcaProgress: number;
  pdcaJson: { plan: string; do: string; check: string; act: string };
  obecStandardsTags: string[];
  vpaIndicator: string;
  isPublicShowcase: boolean;
  awardsJson: Array<{ level: string; title: string; year: string }>;
}

export const InnovationShowcasePage: React.FC<{
  showcaseMode?: boolean;
  onExitShowcase?: () => void;
  onNavigate?: (route: string) => void;
}> = ({ showcaseMode = false, onExitShowcase, onNavigate }) => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { siteSettings, publicMenus, grouped, contents } = useSiteSettings();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<InnovationDto['category']>('NONG_LYCHEE');
  const [summary, setSummary] = useState('');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const canManageCmsApps =
    Boolean(user) && (user?.role === 'SUPER_ADMIN' || user?.role === 'MODULE_LEAD');

  const { data, isLoading } = useQuery({
    queryKey: [showcaseMode ? 'public-showcase' : 'innovations-list'],
    queryFn: () =>
      apiRequest<{ ok: boolean; items: InnovationDto[] }>(
        showcaseMode ? '/public/showcase' : '/innovations'
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/innovations', {
        method: 'POST',
        body: JSON.stringify({
          code: `INNO-${Date.now().toString().slice(-4)}`,
          title,
          category,
          projectGroup: 'KRUPOCK.COM Innovation',
          summary: summary || 'นวัตกรรมส่งเสริมการเรียนรู้ตามมาตรฐาน สพฐ.',
          pdcaProgress: 75,
          pdcaJson: { plan: 'วางแผน', do: 'ปฏิบัติ', check: 'ตรวจสอบ', act: 'พัฒนาต่อเนื่อง' },
          obecStandardsTags: ['มาตรฐานที่ 1 คุณภาพของผู้เรียน'],
          isPublicShowcase: true,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setSummary('');
      void qc.invalidateQueries({ queryKey: ['innovations-list'] });
      void qc.invalidateQueries({ queryKey: ['public-showcase'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (item: InnovationDto) =>
      apiRequest(`/innovations/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublicShowcase: !item.isPublicShowcase }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['innovations-list'] });
      void qc.invalidateQueries({ queryKey: ['public-showcase'] });
    },
  });

  // Compute Super Admin controlled header menus (header_config.headerMenus)
  const resolvedHeaderMenus = useMemo<HeaderNavMenuItem[]>(() => {
    const raw = Array.isArray(siteSettings.header_config?.headerMenus)
      ? siteSettings.header_config.headerMenus
      : DEFAULT_HEADER_NAV_MENUS;
    const enabledCustom = raw.filter((m) => m && m.enabled !== false && m.labelTh?.trim());

    if (!siteSettings.header_config?.showSystemPublicMenus) {
      return enabledCustom;
    }

    const existingUrls = new Set(enabledCustom.map((m) => m.url.trim().toLowerCase()));
    const mergedFromSystem: HeaderNavMenuItem[] = publicMenus
      .map((pm) => ({
        id: pm.id,
        labelTh: pm.title_th,
        url: pm.config_json?.externalUrl || pm.route_path,
        iconName: pm.icon_name || 'Globe',
        badgeText: '',
        colorTheme: 'indigo' as const,
        openInNewTab: pm.menu_type === 'EXTERNAL_LINK' || pm.route_path.startsWith('http'),
        enabled: true,
      }))
      .filter((pm) => !existingUrls.has(pm.url.trim().toLowerCase()));

    return [...enabledCustom, ...mergedFromSystem];
  }, [siteSettings.header_config, publicMenus]);

  // All CMS Innovation Apps & Quick Links (e.g. โปรแกรมฝึกพิมพ์ ป.1 + external links)
  const cmsAppItems = useMemo(() => {
    if (Array.isArray(grouped.innovationApps) && grouped.innovationApps.length > 0) {
      return grouped.innovationApps;
    }
    return contents.filter(
      (c) =>
        c.is_published !== false &&
        (c.content_type === 'INNOVATION_APP' || c.content_type === 'QUICK_LINK')
    );
  }, [grouped.innovationApps, contents]);

  const handleHeaderLinkClick = (
    url: string,
    openInNewTab: boolean,
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
    const clean = (url || '').trim();
    if (!clean) return;
    const isExternal = /^https?:\/\//i.test(clean);
    if (isExternal || openInNewTab) {
      e.preventDefault();
      const target = isExternal
        ? clean
        : `${window.location.origin}${clean.startsWith('/') ? clean : `/${clean}`}`;
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    if (clean.startsWith('#')) return;
    if (onNavigate) {
      e.preventDefault();
      onNavigate(clean.startsWith('/') ? clean : `/${clean}`);
    }
  };

  if (isLoading || !data) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  const slides = grouped.heroSlides;
  const currentSlide = slides.length > 0 ? slides[activeSlideIdx % slides.length] : null;
  const headerStyle = siteSettings.theme_config?.headerStyle || 'glass';
  const headerClass =
    headerStyle === 'gradient'
      ? 'text-white border-white/20 shadow-lg'
      : headerStyle === 'solid'
      ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm'
      : 'bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl border-white/70 dark:border-slate-800 shadow-sm';

  return (
    <div className="space-y-6">
      {/* CMS Top Announcement Bar (header_config.showTopBar) */}
      {showcaseMode &&
        siteSettings.header_config?.showTopBar &&
        siteSettings.header_config?.announcementText && (
          <div
            data-testid="public-top-announcement-bar"
            className="rounded-2xl px-4 py-2 text-xs text-white font-bold flex flex-wrap items-center justify-between gap-2 shadow-sm"
            style={{
              background: `linear-gradient(90deg, ${siteSettings.theme_config.primaryColor || '#4F46E5'}, ${siteSettings.theme_config.accentColor || '#FF5200'})`,
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-3.5 h-3.5 shrink-0 text-amber-200" />
              <span className="truncate">{siteSettings.header_config.announcementText}</span>
            </div>
            {siteSettings.header_config.announcementLink && (
              <a
                href={siteSettings.header_config.announcementLink}
                onClick={(e) =>
                  handleHeaderLinkClick(
                    siteSettings.header_config.announcementLink,
                    /^https?:\/\//i.test(siteSettings.header_config.announcementLink),
                    e
                  )
                }
                className="px-2.5 py-0.5 rounded-full bg-white/20 hover:bg-white/30 text-[10.5px] font-black shrink-0 transition"
              >
                ดูรายละเอียด →
              </a>
            )}
          </div>
        )}

      {/* CMS Public Navigation Header (Super Admin configurable header_config.headerMenus) */}
      {showcaseMode && (
        <header
          data-testid="public-showcase-header"
          className={`rounded-[26px] border px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 transition ${headerClass}`}
          style={
            headerStyle === 'gradient'
              ? {
                  background: `linear-gradient(120deg, ${siteSettings.theme_config.primaryColor || '#4F46E5'}, ${siteSettings.theme_config.accentColor || '#FF5200'})`,
                }
              : undefined
          }
        >
          <div className="flex items-center gap-3 min-w-0">
            {siteSettings.logo_light_url ? (
              <img
                src={siteSettings.logo_light_url}
                alt={siteSettings.site_name_th}
                className="w-10 h-10 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div
                className="w-10 h-10 rounded-2xl text-white flex items-center justify-center font-black text-sm shrink-0 shadow-xs"
                style={{
                  background: `linear-gradient(135deg, ${siteSettings.theme_config.primaryColor || '#4F46E5'}, ${siteSettings.theme_config.accentColor || '#FF5200'})`,
                }}
              >
                KP
              </div>
            )}
            <div className="min-w-0">
              <div
                className={`text-sm sm:text-base font-black truncate ${
                  headerStyle === 'gradient' ? 'text-white' : 'text-slate-900 dark:text-white'
                }`}
              >
                {siteSettings.site_name_th}
              </div>
              <div
                className={`text-[11px] truncate ${
                  headerStyle === 'gradient'
                    ? 'text-white/80'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {siteSettings.organization_name_th}
              </div>
            </div>
          </div>

          <nav
            aria-label="เมนูหัวเว็บสาธารณะ"
            data-testid="public-header-menus-nav"
            className="flex flex-wrap items-center gap-2 text-xs"
          >
            {resolvedHeaderMenus.map((hm) => {
              const isExternal = /^https?:\/\//i.test(hm.url);
              return (
                <a
                  key={hm.id}
                  href={hm.url}
                  target={isExternal || hm.openInNewTab ? '_blank' : undefined}
                  rel={isExternal || hm.openInNewTab ? 'noopener noreferrer' : undefined}
                  onClick={(e) => handleHeaderLinkClick(hm.url, hm.openInNewTab, e)}
                  className={`px-3 py-1.5 rounded-full font-bold inline-flex items-center gap-1.5 transition ${
                    headerStyle === 'gradient'
                      ? 'bg-white/20 hover:bg-white/30 text-white'
                      : 'bg-slate-100/90 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <DynamicLucideIcon
                    name={hm.iconName}
                    className={`w-3.5 h-3.5 ${
                      headerStyle === 'gradient' ? 'text-amber-200' : 'text-indigo-600'
                    }`}
                  />
                  <span>{hm.labelTh}</span>
                  {hm.badgeText && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black">
                      {hm.badgeText}
                    </span>
                  )}
                  {(isExternal || hm.openInNewTab) && (
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  )}
                </a>
              );
            })}

            {onExitShowcase && (
              <button
                type="button"
                onClick={onExitShowcase}
                className="px-4 py-1.5 rounded-full text-white font-extrabold cursor-pointer shadow-xs hover:brightness-105 transition"
                style={{
                  background: `linear-gradient(90deg, ${siteSettings.theme_config.primaryColor || '#4F46E5'}, ${siteSettings.theme_config.accentColor || '#FF5200'})`,
                }}
              >
                {siteSettings.header_config.loginButtonLabel || 'เข้าสู่ระบบบุคลากร'}
              </button>
            )}
          </nav>
        </header>
      )}

      {/* CMS Pinned Announcements Strip (Synced in BOTH Public Showcase & Internal Innovation Hub) */}
      {grouped.announcements.length > 0 && (
        <div
          data-testid="cms-announcements-strip"
          className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 dark:from-amber-950/50 dark:to-orange-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-0.5 rounded-full bg-[#FF5200] text-white font-extrabold text-[10px] inline-flex items-center gap-1 shrink-0">
              <Megaphone className="w-3 h-3" /> ประกาศสำคัญ
            </span>
            <span className="font-extrabold text-amber-950 dark:text-amber-100 truncate">
              {grouped.announcements[0].title_th}
            </span>
            {grouped.announcements[0].summary_th && (
              <span className="hidden md:inline text-amber-800/80 dark:text-amber-200/80 truncate">
                — {grouped.announcements[0].summary_th}
              </span>
            )}
          </div>
          {grouped.announcements[0].action_url && (
            <a
              href={grouped.announcements[0].action_url}
              target={/^https?:\/\//i.test(grouped.announcements[0].action_url) ? '_blank' : undefined}
              rel="noopener noreferrer"
              className="text-[11px] font-black text-orange-700 dark:text-amber-300 underline shrink-0"
            >
              เปิดดู →
            </a>
          )}
        </div>
      )}

      {/* CMS Hero Slide Banner (when slides exist) OR Innovation Showcase Banner */}
      {currentSlide ? (
        <div
          className="rounded-[28px] text-white p-6 sm:p-8 shadow-lg relative overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${siteSettings.theme_config.primaryColor || '#4F46E5'} 0%, #7C3AED 55%, ${siteSettings.theme_config.accentColor || '#FF5200'} 100%)`,
          }}
        >
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-8 space-y-3">
              <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur text-xs font-extrabold inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                {siteSettings.tagline_th || 'Public Portfolio & School CMS Portal'}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-snug">
                {currentSlide.title_th}
              </h1>
              {currentSlide.summary_th && (
                <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-2xl">
                  {currentSlide.summary_th}
                </p>
              )}
            </div>

            {slides.length > 1 && (
              <div className="lg:col-span-4 flex lg:flex-col items-end justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="สไลด์ก่อนหน้า"
                    onClick={() =>
                      setActiveSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
                    }
                    className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="สไลด์ถัดไป"
                    onClick={() => setActiveSlideIdx((prev) => (prev + 1) % slides.length)}
                    className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {slides.map((sl, idx) => (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => setActiveSlideIdx(idx)}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === activeSlideIdx % slides.length ? 'w-6 bg-white' : 'w-2 bg-white/40'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          className="rounded-[28px] border border-violet-200/80 dark:border-violet-900 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-md"
          style={{
            background: `linear-gradient(135deg, ${siteSettings.theme_config.primaryColor || '#4F46E5'} 0%, #7C3AED 55%, ${siteSettings.theme_config.accentColor || '#FF5200'} 100%)`,
          }}
        >
          <div>
            <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur text-xs font-bold inline-flex items-center gap-1.5">
              {showcaseMode ? <Globe className="w-3.5 h-3.5" /> : <Lightbulb className="w-3.5 h-3.5" />}
              {showcaseMode
                ? 'คลังนวัตกรรมสาธารณะ · เข้าใช้งานได้ทันทีโดยไม่ต้องเข้าสู่ระบบ'
                : 'เสาหลักที่ 2 · งานนวัตกรรมสถานศึกษา น้องลิ้นจี่ & เนื้อหาหน้าบ้าน CMS'}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-2">
              คลังผลงานนวัตกรรม {BRAND_CREATOR_INFO.brandName} ({BRAND_CREATOR_INFO.schoolName})
            </h1>
            <p className="text-xs text-white/90 mt-1">
              รวบรวมแอปนวัตกรรม สื่อการเรียนรู้ ลิงก์ภายนอก โครงงาน STEM/AI และโปรเจกต์ &ldquo;น้องลิ้นจี่&rdquo; เชื่อมเกณฑ์ วPA และ สพฐ. · จัดทำโดย {BRAND_CREATOR_INFO.creatorName}
            </p>
          </div>

          {!showcaseMode && (
            <button
              type="button"
              onClick={() => window.open('/showcase', '_blank', 'noopener,noreferrer')}
              className="px-4 py-2 rounded-full bg-white text-indigo-700 hover:bg-indigo-50 text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> เปิดดูหน้าสาธารณะ (/showcase)
            </button>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* APPLE iOS APP LAUNCHER & FLAT CARD SHOWCASE (SYNCED WITH CMS!)    */}
      {/* Works WITHOUT login on /showcase AND synced live on /innovation!  */}
      {/* ================================================================= */}
      <IosInnovationAppShelf
        cmsItems={cmsAppItems}
        defaultView={siteSettings.header_config?.showcaseDefaultView || 'IOS_ICONS'}
        canManage={canManageCmsApps}
        isSuperAdmin={user?.role === 'SUPER_ADMIN'}
        onNavigateInternal={onNavigate}
      />

      {/* CMS Public News Section (Synced in BOTH Public & Internal Views) */}
      {grouped.news.length > 0 && (
        <section id="news" data-testid="cms-news-section" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
              <Newspaper className="w-5 h-5 text-emerald-600" /> ข่าวประชาสัมพันธ์และกิจกรรมโรงเรียนขยายโอกาส (ป.1–ม.3)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {grouped.news.map((news) => (
              <div
                key={news.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 shadow-2xs hover:shadow-md transition"
              >
                {news.cover_image_url && (
                  <img
                    src={news.cover_image_url}
                    alt={news.title_th}
                    className="w-full h-40 object-cover rounded-xl mb-2"
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 text-[10.5px] font-extrabold">
                    ข่าวประชาสัมพันธ์
                  </span>
                  {news.is_pinned && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-600">
                      <Pin className="w-3 h-3" /> ปักหมุด
                    </span>
                  )}
                </div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                  {news.title_th}
                </h3>
                {news.summary_th && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {news.summary_th}
                  </p>
                )}
                {news.action_url && (
                  <a
                    href={news.action_url}
                    target={/^https?:\/\//i.test(news.action_url) ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-black text-indigo-600 hover:underline pt-1"
                  >
                    อ่านเพิ่มเติม <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div id="innovations" className="space-y-4">
        <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
          <Lightbulb className="w-5 h-5 text-violet-600" /> คลังผลงานนวัตกรรมนักเรียน &amp; &ldquo;น้องลิ้นจี่&rdquo; (PDCA / วPA)
        </h2>

        {/* Add Form when in internal management mode */}
        {!showcaseMode && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim()) createMutation.mutate();
            }}
            className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end"
          >
            <div className="md:col-span-4">
              <label className="block font-bold mb-1">ชื่อโครงงาน / นวัตกรรม</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น นวัตกรรม น้องลิ้นจี่ ระยะที่ 2..."
                required
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block font-bold mb-1">หมวดหมู่</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InnovationDto['category'])}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
              >
                <option value="NONG_LYCHEE">น้องลิ้นจี่ (NONG_LYCHEE)</option>
                <option value="AI">ปัญญาประดิษฐ์ (AI)</option>
                <option value="STEM">โครงงาน STEM</option>
                <option value="TEACHING_MEDIA">สื่อการสอน</option>
                <option value="LOCAL_WISDOM">ภูมิปัญญาท้องถิ่น</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block font-bold mb-1">สรุปแนวคิด PDCA</label>
              <input
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="รายละเอียดโดยย่อ..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="md:col-span-2 py-2 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> เพิ่มผลงาน
            </button>
          </form>
        )}

        {/* Cards Grid */}
        {data.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 p-6 text-center text-xs text-slate-500">
            ยังไม่มีโครงงาน PDCA ในรายการ — สามารถเพิ่มผลงานด้านบน หรือเพิ่มแอป/ลิงก์ภายนอกในคลังไอคอน iOS ด้านบนได้ทันที
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {data.items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 text-[11px] font-bold">
                      {item.category}
                    </span>
                    <span className="text-xs font-mono text-slate-400">{item.code}</span>
                  </div>
                  <h2 className="text-base font-extrabold leading-snug">{item.title}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.summary}
                  </p>
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span>PDCA Progress</span>
                      <span className="tabular-nums">{item.pdcaProgress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
                        style={{ width: `${item.pdcaProgress}%` }}
                      />
                    </div>
                  </div>
                  {item.awardsJson.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.awardsJson.map((aw, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[10.5px] font-bold"
                        >
                          <Award className="w-3 h-3" /> {aw.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {!showcaseMode && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-violet-500" /> {item.vpaIndicator || 'สพฐ. 3 ด้าน'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleMutation.mutate(item)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                        item.isPublicShowcase
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {item.isPublicShowcase ? 'Public Showcase: เปิด' : 'ปิดสาธารณะ'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CMS Configurable Footer & Author Credit in Public Showcase Mode */}
      {showcaseMode && <SiteFooter />}
    </div>
  );
};
