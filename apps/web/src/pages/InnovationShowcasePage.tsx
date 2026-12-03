import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BRAND_CREATOR_INFO } from '@obec/shared';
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
import { SiteFooter } from '../components/SiteFooter';
import { DynamicLucideIcon } from '../components/DynamicIcon';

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
}> = ({ showcaseMode = false, onExitShowcase }) => {
  const qc = useQueryClient();
  const { siteSettings, publicMenus, grouped } = useSiteSettings();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<InnovationDto['category']>('NONG_LYCHEE');
  const [summary, setSummary] = useState('');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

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

  if (isLoading || !data) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  const slides = grouped.heroSlides;
  const currentSlide = slides.length > 0 ? slides[activeSlideIdx % slides.length] : null;

  return (
    <div className="space-y-6">
      {/* CMS Public Navigation Header (when in Public Showcase Portal Mode) */}
      {showcaseMode && (
        <header className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl px-4 sm:px-6 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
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
              <div className="text-sm sm:text-base font-black truncate text-slate-900 dark:text-white">
                {siteSettings.site_name_th}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {siteSettings.organization_name_th}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {publicMenus.map((pm) => {
              const isExternal = pm.menu_type === 'EXTERNAL_LINK' || pm.route_path.startsWith('http');
              const href = pm.config_json?.externalUrl || pm.route_path;
              return (
                <a
                  key={pm.id}
                  href={href}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noreferrer' : undefined}
                  className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition"
                >
                  <DynamicLucideIcon name={pm.icon_name} className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{pm.title_th}</span>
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
          </div>
        </header>
      )}

      {/* CMS Pinned Announcements Strip (Public Portal Mode) */}
      {showcaseMode && grouped.announcements.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 dark:from-amber-950/50 dark:to-orange-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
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
        </div>
      )}

      {/* CMS Hero Slide Banner (Public Mode) OR Standard Innovation Banner */}
      {showcaseMode && currentSlide ? (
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
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {grouped.quickLinks.map((ql) => {
                  const ext = ql.action_url.startsWith('http');
                  return (
                    <a
                      key={ql.id}
                      href={ql.action_url || '#innovations'}
                      target={ext ? '_blank' : undefined}
                      rel={ext ? 'noreferrer' : undefined}
                      className="px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                    >
                      <span>{ql.title_th}</span>
                      {ext && <ExternalLink className="w-3 h-3" />}
                    </a>
                  );
                })}
              </div>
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
        <div className="rounded-2xl border border-violet-200/80 dark:border-violet-900 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div>
            <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-bold inline-flex items-center gap-1.5">
              {showcaseMode ? <Globe className="w-3.5 h-3.5" /> : <Lightbulb className="w-3.5 h-3.5" />}
              {showcaseMode
                ? 'Public Portfolio Showcase Mode'
                : 'เสาหลักที่ 2 · งานนวัตกรรมสถานศึกษา & น้องลิ้นจี่'}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-2">
              คลังผลงานนวัตกรรม {BRAND_CREATOR_INFO.brandName} ({BRAND_CREATOR_INFO.schoolName})
            </h1>
            <p className="text-xs text-violet-100 mt-1">
              รวบรวมโครงงาน STEM, AI, สื่อการสอน และโปรเจกต์ "น้องลิ้นจี่" เชื่อมเกณฑ์ วPA และ สพฐ. 3 ด้าน · จัดทำโดย {BRAND_CREATOR_INFO.creatorName}
            </p>
          </div>

          {showcaseMode && onExitShowcase && (
            <button
              type="button"
              onClick={onExitShowcase}
              className="px-4 py-2 rounded-xl bg-white text-violet-700 text-xs font-extrabold cursor-pointer"
            >
              กลับเข้าสู่ระบบจัดการ
            </button>
          )}
        </div>
      )}

      {/* CMS Public News Section (Public Mode) */}
      {showcaseMode && grouped.news.length > 0 && (
        <section id="news" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
              <Newspaper className="w-5 h-5 text-emerald-600" /> ข่าวประชาสัมพันธ์และกิจกรรมโรงเรียนขยายโอกาส (ป.1–ม.3)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {grouped.news.map((news) => (
              <div
                key={news.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 shadow-2xs"
              >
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
              </div>
            ))}
          </div>
        </section>
      )}

      <div id="innovations" className="space-y-4">
        {showcaseMode && (
          <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
            <Lightbulb className="w-5 h-5 text-violet-600" /> คลังผลงานนวัตกรรมนักเรียน &amp; "น้องลิ้นจี่"
          </h2>
        )}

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
      </div>

      {showcaseMode && <SiteFooter />}
    </div>
  );
};
