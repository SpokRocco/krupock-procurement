import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BRAND_CREATOR_INFO } from '@obec/shared';
import { Award, Globe, Lightbulb, Plus, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';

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
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<InnovationDto['category']>('NONG_LYCHEE');
  const [summary, setSummary] = useState('');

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

  return (
    <div className="space-y-5">
      {/* Banner */}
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
  );
};
