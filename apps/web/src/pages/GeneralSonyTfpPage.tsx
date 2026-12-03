import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Plus } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';

interface GeneralTaskDto {
  id: string;
  code: string;
  pillarTag: 'GENERAL_DUTY' | 'SCHOOL_PROJECT' | 'SONY_TFP' | 'OFFICIAL_ORDER';
  title: string;
  description: string;
  obecStandard: string;
  budgetAmount: number;
  spentAmount: number;
  kanbanStatus: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
  priority: string;
}

const COLUMNS: Array<{ status: GeneralTaskDto['kanbanStatus']; label: string }> = [
  { status: 'TODO', label: 'รอดำเนินการ (TODO)' },
  { status: 'IN_PROGRESS', label: 'กำลังทำ (IN PROGRESS)' },
  { status: 'REVIEW', label: 'รอตรวจสอบ (REVIEW)' },
  { status: 'DONE', label: 'เสร็จสิ้น (DONE)' },
];

export const GeneralSonyTfpPage: React.FC = () => {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState<GeneralTaskDto['pillarTag']>('SONY_TFP');

  const { data, isLoading } = useQuery({
    queryKey: ['general-tasks'],
    queryFn: () => apiRequest<{ ok: boolean; tasks: GeneralTaskDto[] }>('/general/tasks'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/general/tasks', {
        method: 'POST',
        body: JSON.stringify({
          code: `${tag.slice(0, 4)}-${Date.now().toString().slice(-4)}`,
          pillarTag: tag,
          title,
          description: 'เพิ่มรายการจากบอร์ดบริหาร KRUPOCK.COM',
          obecStandard: 'STD_2_MANAGEMENT',
          kanbanStatus: 'TODO',
        }),
      }),
    onSuccess: () => {
      setTitle('');
      void qc.invalidateQueries({ queryKey: ['general-tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const moveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: GeneralTaskDto['kanbanStatus'] }) =>
      apiRequest(`/general/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ kanbanStatus: status }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['general-tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  if (isLoading || !data) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold">
            เสาหลักที่ 4 · งานอื่นๆ และงานบริหาร (รวม Sony TFP)
          </span>
          <h1 className="text-lg sm:text-xl font-extrabold mt-1 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-600" />
            บอร์ดบริหารโครงการ &amp; พื้นที่งาน Sony TFP (Kanban)
          </h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) createMutation.mutate();
          }}
          className="flex flex-wrap gap-2 text-xs"
        >
          <select
            value={tag}
            onChange={(e) => setTag(e.target.value as GeneralTaskDto['pillarTag'])}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
          >
            <option value="SONY_TFP">Sony TFP</option>
            <option value="SCHOOL_PROJECT">โครงการ 3 มาตรฐาน</option>
            <option value="GENERAL_DUTY">ตารางเวร / งานทั่วไป</option>
            <option value="OFFICIAL_ORDER">คำสั่งโรงเรียน</option>
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ชื่องานใหม่ (เช่น Sony TFP ระยะที่ 2)..."
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 w-60"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> เพิ่มงาน
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {COLUMNS.map((col) => {
          const items = data.tasks.filter((t) => t.kanbanStatus === col.status);
          return (
            <div
              key={col.status}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>{col.label}</span>
                <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800">{items.length}</span>
              </div>
              <div className="space-y-2.5">
                {items.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-2xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          t.pillarTag === 'SONY_TFP'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.pillarTag}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{t.code}</span>
                    </div>
                    <div className="text-xs font-extrabold">{t.title}</div>
                    <div className="text-[11px] text-slate-500">{t.description}</div>
                    <select
                      value={t.kanbanStatus}
                      onChange={(e) =>
                        moveMutation.mutate({
                          id: t.id,
                          status: e.target.value as GeneralTaskDto['kanbanStatus'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      {COLUMNS.map((c) => (
                        <option key={c.status} value={c.status}>
                          ย้ายไป: {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
