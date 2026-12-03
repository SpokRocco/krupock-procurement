import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CustomFormFieldInput } from '@obec/shared';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { apiRequest, MenuNodeDto } from '../lib/apiClient';
import { DynamicLucideIcon } from '../components/DynamicIcon';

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

  const fields: CustomFormFieldInput[] = data.menu.config_json?.fields || [];

  const captureGps = (fieldKey: string) => {
    if (!navigator.geolocation) {
      setFormValues((prev) => ({ ...prev, [fieldKey]: '18.8124, 100.8152' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormValues((prev) => ({
          ...prev,
          [fieldKey]: `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`,
        }));
      },
      () => setFormValues((prev) => ({ ...prev, [fieldKey]: '18.8124, 100.8152' }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-fuchsia-100 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300 flex items-center justify-center">
            <DynamicLucideIcon name={data.menu.icon_name} className="w-5 h-5" />
          </div>
          <div>
            <span className="px-2 py-0.5 rounded bg-fuchsia-100 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-300 text-[10.5px] font-bold">
              CUSTOM_PAGE · Dynamic Config
            </span>
            <h1 className="text-lg font-extrabold mt-0.5">{data.menu.title_th}</h1>
          </div>
        </div>
        <span className="text-xs font-mono text-slate-400">{data.menu.route_path}</span>
      </div>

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
    </div>
  );
};
