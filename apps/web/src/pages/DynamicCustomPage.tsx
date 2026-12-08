import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CustomFormFieldInput } from '@obec/shared';
import {
  BookOpen,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiRequest, MenuNodeDto } from '../lib/apiClient';
import { DynamicLucideIcon } from '../components/DynamicIcon';

interface LmsUnit {
  id: string;
  title: string;
  gradeLevel: string;
  description: string;
  resourceType: 'LESSON' | 'WORKSHEET' | 'VIDEO' | 'QUIZ' | 'ASSIGNMENT' | 'LINK';
  resourceUrl: string;
  hours: number;
}

const RESOURCE_LABEL: Record<LmsUnit['resourceType'], { label: string; cls: string }> = {
  LESSON: { label: 'บทเรียน', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200' },
  WORKSHEET: { label: 'ใบงาน', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' },
  VIDEO: { label: 'วิดีโอ', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200' },
  QUIZ: { label: 'แบบทดสอบ', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' },
  ASSIGNMENT: { label: 'งานมอบหมาย', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200' },
  LINK: { label: 'สื่อเสริม', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200' },
};

export const DynamicCustomPage: React.FC<{ slug: string }> = ({ slug }) => {
  const qc = useQueryClient();
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [titleVal, setTitleVal] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['custom-page', slug],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        menu: MenuNodeDto;
        records: Array<{
          id: string;
          code: string;
          title: string;
          customFields: Record<string, unknown>;
          createdAt: string;
        }>;
      }>(`/custom-pages/${encodeURIComponent(slug)}/records`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/custom-pages/${encodeURIComponent(slug)}/records`, {
        method: 'POST',
        body: JSON.stringify({
          title: titleVal || `${data?.menu.title_th} (${new Date().toLocaleDateString('th-TH')})`,
          customFields: formValues,
        }),
      }),
    onSuccess: () => {
      setTitleVal('');
      setFormValues({});
      void qc.invalidateQueries({ queryKey: ['custom-page', slug] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/custom-pages/${encodeURIComponent(slug)}/records/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['custom-page', slug] }),
  });

  if (isLoading) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 p-6 text-sm text-rose-600 font-bold">
        ไม่พบหน้ากำหนดเอง (Custom Page: {slug}) หรือสิทธิ์ของคุณไม่เพียงพอ
      </div>
    );
  }

  const cfg = (data.menu.config_json || {}) as Record<string, unknown>;
  const pageTemplate = (cfg.pageTemplate as string) || 'FORM_CRUD';
  const fields: CustomFormFieldInput[] = data.menu.config_json?.fields || [];
  const lmsUnits: LmsUnit[] = Array.isArray(cfg.lmsUnits) ? (cfg.lmsUnits as LmsUnit[]) : [];
  const cmsHtmlContent = typeof cfg.cmsHtmlContent === 'string' ? cfg.cmsHtmlContent : '';
  const embedUrl = typeof cfg.embedUrl === 'string' ? cfg.embedUrl : '';

  const captureGps = (fieldKey: string) => {
    if (!navigator.geolocation) {
      setFormValues((prev) => ({ ...prev, [fieldKey]: '18.8214, 100.8352' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormValues((prev) => ({
          ...prev,
          [fieldKey]: `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`,
        }));
      },
      () => setFormValues((prev) => ({ ...prev, [fieldKey]: '18.8214, 100.8352' }))
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shadow-sm">
            <DynamicLucideIcon name={data.menu.icon_name} className="w-6 h-6" />
          </div>
          <div>
            <span className="px-2 py-0.5 rounded-full bg-fuchsia-100 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-300 text-[10.5px] font-black">
              {pageTemplate === 'LMS_COURSE'
                ? 'LMS · ห้องเรียนออนไลน์'
                : pageTemplate === 'CMS_ARTICLE'
                ? 'CMS · หน้าเนื้อหาสถานศึกษา'
                : pageTemplate === 'IFRAME_EMBED'
                ? 'EMBED · แอปพลิเคชันฝังหน้า'
                : 'CUSTOM FORM · บันทึกฐานข้อมูล'}
            </span>
            <h1 className="text-lg font-black mt-0.5">{data.menu.title_th}</h1>
          </div>
        </div>
        <span className="text-xs font-mono text-slate-400">{data.menu.route_path}</span>
      </div>

      {/* TEMPLATE 1: LMS COURSE HUB */}
      {pageTemplate === 'LMS_COURSE' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {lmsUnits.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 rounded-2xl border border-dashed border-violet-300 dark:border-violet-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
                ยังไม่มีหน่วยการเรียนรู้ — ผู้ดูแลระบบสามารถเพิ่มบทเรียน/ใบงาน/วิดีโอ/แบบทดสอบได้ในหน้า <strong>จัดการเมนู LMS &amp; CMS</strong>
              </div>
            ) : (
              lmsUnits.map((unit, idx) => {
                const badge = RESOURCE_LABEL[unit.resourceType] || RESOURCE_LABEL.LESSON;
                return (
                  <div
                    key={unit.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3 hover:border-violet-400 transition shadow-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-[11px] font-bold text-slate-400">
                          หน่วยที่ {idx + 1} · {unit.gradeLevel} · {unit.hours} ชม.
                        </span>
                      </div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-start gap-1.5">
                        <BookOpen className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                        <span>{unit.title}</span>
                      </h3>
                      {unit.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {unit.description}
                        </p>
                      )}
                    </div>
                    {unit.resourceUrl && (
                      <a
                        href={unit.resourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-105 text-white text-xs font-black inline-flex items-center justify-center gap-1.5"
                      >
                        <PlayCircle className="w-4 h-4" /> เปิดสื่อ / บทเรียน
                      </a>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TEMPLATE 2: CMS ARTICLE / CONTENT PAGE */}
      {pageTemplate === 'CMS_ARTICLE' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-black text-sm">
            <FileText className="w-4 h-4" /> เนื้อหา / ประชาสัมพันธ์ CMS
          </div>
          <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
            {cmsHtmlContent || 'ยังไม่มีเนื้อหาในหน้านี้ — แก้ไขได้จากหน้าจัดการเมนู (CMS / LMS)'}
          </div>
        </div>
      )}

      {/* TEMPLATE 3: EMBEDDED APP / GOOGLE FORM / LOOKER */}
      {pageTemplate === 'IFRAME_EMBED' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-sky-600" /> {embedUrl || 'ยังไม่ได้ระบุลิงก์ฝังหน้าเว็บ'}
            </span>
            {embedUrl && (
              <a
                href={embedUrl}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-sky-600 text-white font-bold inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" /> เปิดเต็มจอ
              </a>
            )}
          </div>
          {embedUrl ? (
            <iframe
              src={embedUrl}
              title={data.menu.title_th}
              className="w-full h-[680px] border-0"
              loading="lazy"
            />
          ) : (
            <div className="p-10 text-center text-xs text-slate-400">
              กรุณากำหนด Embed URL ในหน้าจัดการเมนู LMS / CMS
            </div>
          )}
        </div>
      )}

      {/* TEMPLATE 4 (or supplementary log): CUSTOM FORM CRUD */}
      {(pageTemplate === 'FORM_CRUD' || fields.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
          >
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-indigo-600" /> บันทึกรายการใหม่
            </h2>
            <div>
              <label className="block font-bold mb-1">หัวข้อรายการ</label>
              <input
                type="text"
                value={titleVal}
                onChange={(e) => setTitleVal(e.target.value)}
                placeholder={`ชื่อเรื่องใน ${data.menu.title_th}`}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            {fields.map((f) => (
              <div key={f.field_key}>
                <label className="block font-bold mb-1">
                  {f.label_th} {f.required && <span className="text-rose-500">*</span>}
                </label>
                {f.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    required={f.required}
                    value={formValues[f.field_key] || ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [f.field_key]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                ) : f.type === 'select' ? (
                  <select
                    required={f.required}
                    value={formValues[f.field_key] || ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [f.field_key]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="">-- เลือก --</option>
                    {(f.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : f.type === 'gps' ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required={f.required}
                      value={formValues[f.field_key] || ''}
                      onChange={(e) =>
                        setFormValues((prev) => ({ ...prev, [f.field_key]: e.target.value }))
                      }
                      placeholder="Lat, Lng"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => captureGps(f.field_key)}
                      className="px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" /> พิกัด
                    </button>
                  </div>
                ) : (
                  <input
                    type={f.type === 'file' ? 'text' : f.type}
                    required={f.required}
                    value={formValues[f.field_key] || ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [f.field_key]: e.target.value }))
                    }
                    placeholder={f.type === 'file' ? 'ระบุ URL หรือชื่อเอกสาร' : ''}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white font-bold cursor-pointer"
            >
              บันทึกข้อมูลลงฐานข้อมูลกลาง
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-x-auto">
            <h2 className="text-sm font-extrabold mb-3">
              ข้อมูลที่บันทึกไว้ ({data.records.length} รายการ)
            </h2>
            {data.records.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-400">
                ยังไม่มีข้อมูลในหน้านี้ — เพิ่มรายการแรกทางด้านซ้ายได้เลย
              </div>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-2">หัวข้อ</th>
                    {fields.map((f) => (
                      <th key={f.field_key} className="py-2 px-2">
                        {f.label_th}
                      </th>
                    ))}
                    <th className="py-2 px-2 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.records.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-2.5 px-2 font-bold">{rec.title}</td>
                      {fields.map((f) => (
                        <td key={f.field_key} className="py-2.5 px-2">
                          {String(rec.customFields?.[f.field_key] ?? '-')}
                        </td>
                      ))}
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(rec.id)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
