import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  EGP_WORKFLOW_STEPS,
  type EgpWorkflowStep,
  formatThaiMoney,
  getEgpStepProgress,
  hasPermission,
} from '@obec/shared';
import {
  CheckCircle2,
  Database,
  Edit3,
  FileText,
  Highlighter,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/apiClient';
import {
  getSavedGeminiKey,
  type ProcurementItemLineDto,
  type ProcurementProjectDto,
  readFileAsDataUrl,
  type VariableSlotDto,
} from './procurementTypes';

interface ProjectArchiveAndEditorPanelProps {
  projects: ProcurementProjectDto[];
  variables: VariableSlotDto[];
  onOpenDocPreview: (project: ProcurementProjectDto, mode?: 'FULL_EGP_BUNDLE' | 'SPEC_AND_ITEMS_DOC' | 'PO_OBEC_TEMPLATE') => void;
  onSelectForPart2?: (projectId: string) => void;
  onSelectForPart3?: (projectId: string) => void;
}

const EMPTY_FORM = {
  id: '' as string,
  sequenceNo: 0,
  fiscalYear: '2570',
  poNumber: '4/2570',
  memoSeries: '31-34/2570',
  orderSeries: '198-199/2569',
  bookVolume: '01/2570',
  pageRange: '31-40',
  egpProjectNo: '',
  egpContractControlNo: '',
  egpInspectControlNo: '',
  title: '',
  method: 'SPECIFIC' as const,
  budgetSource: 'เงินอุดหนุนรายหัว',
  vendorName: 'ห้างหุ้นส่วนจำกัด เทพฐานะกิจ กรุ๊ป',
  vendorTaxId: '3559900044380',
  vendorAddress: 'อำเภอเมืองน่าน จังหวัดน่าน',
  vendorPhone: '',
  deliveryDays: 5,
  docDateTh: '3 ธันวาคม 2569',
  egpStep: 'DRAFT' as EgpWorkflowStep,
  isConfirmedSaved: false,
  poCustomBody: '',
  itemsJson: [
    { itemName: '', specification: '', brandModel: '', qty: 1, unit: 'ชุด', unitPrice: 0 },
  ] as ProcurementItemLineDto[],
  specMaker: 'นางสาวเสาวนีย์ เทพคำ',
  inspectorChair: 'นางสาวอนุสรา อนันต์',
};

export const ProjectArchiveAndEditorPanel: React.FC<ProjectArchiveAndEditorPanelProps> = ({
  projects,
  variables,
  onOpenDocPreview,
  onSelectForPart2,
  onSelectForPart3,
}) => {
  const { effectiveRole } = useAuth();
  const qc = useQueryClient();

  const [searchQ, setSearchQ] = useState('');
  const [stepFilter, setStepFilter] = useState<string>('ALL');
  const [showEditor, setShowEditor] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showVariables, setShowVariables] = useState(false);
  const [redScanImg, setRedScanImg] = useState<string>('');
  const [redScanMime, setRedScanMime] = useState<string>('image/png');
  const [redScanNote, setRedScanNote] = useState('');
  const [newVarKey, setNewVarKey] = useState('');
  const [newVarLabel, setNewVarLabel] = useState('');
  const [newVarSection, setNewVarSection] = useState('ใบสั่งซื้อ / บันทึกข้อความ');

  const canCreate = hasPermission(effectiveRole, 'PROCUREMENT', 'create');
  const canUpdate = hasPermission(effectiveRole, 'PROCUREMENT', 'update');
  const canDelete = hasPermission(effectiveRole, 'PROCUREMENT', 'delete');

  const filteredProjects = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return projects
      .filter((p) => (stepFilter === 'ALL' ? true : p.egpStep === stepFilter))
      .filter((p) =>
        !q
          ? true
          : [
              p.sequenceNo,
              p.poNumber,
              p.memoSeries,
              p.orderSeries,
              p.bookVolume,
              p.pageRange,
              p.egpProjectNo,
              p.egpContractControlNo,
              p.title,
              p.vendorName,
            ]
              .join(' ')
              .toLowerCase()
              .includes(q)
      );
  }, [projects, searchQ, stepFilter]);

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['procurement-overview'] });
    void qc.invalidateQueries({ queryKey: ['procurement-projects'] });
    void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const saveProjectMutation = useMutation({
    mutationFn: () => {
      const payload = {
        sequenceNo: form.sequenceNo > 0 ? form.sequenceNo : undefined,
        fiscalYear: form.fiscalYear,
        poNumber: form.poNumber,
        memoSeries: form.memoSeries,
        orderSeries: form.orderSeries,
        bookVolume: form.bookVolume,
        pageRange: form.pageRange,
        egpProjectNo: form.egpProjectNo,
        egpContractControlNo: form.egpContractControlNo,
        egpInspectControlNo: form.egpInspectControlNo,
        title: form.title,
        method: form.method,
        budgetSource: form.budgetSource,
        vendorName: form.vendorName,
        vendorTaxId: form.vendorTaxId,
        vendorAddress: form.vendorAddress,
        vendorPhone: form.vendorPhone,
        deliveryDays: Number(form.deliveryDays) || 5,
        docDateTh: form.docDateTh,
        egpStep: form.egpStep,
        isConfirmedSaved: form.isConfirmedSaved,
        poCustomBody: form.poCustomBody,
        itemsJson: form.itemsJson.filter((it) => it.itemName.trim()),
        committeeJson: {
          specMaker: form.specMaker,
          inspectorChair: form.inspectorChair,
          inspectors: [form.inspectorChair],
        },
      };
      if (form.id) {
        return apiRequest(`/procurement/projects/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest('/procurement/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setShowEditor(false);
      setForm(EMPTY_FORM);
      invalidateAll();
    },
  });

  const confirmProjectMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: boolean; project: ProcurementProjectDto }>(`/procurement/projects/${id}/confirm`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      invalidateAll();
      if (res?.project) {
        onOpenDocPreview(res.project, 'FULL_EGP_BUNDLE');
      }
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/procurement/projects/${id}`, { method: 'DELETE' }),
    onSuccess: invalidateAll,
  });

  const stepChangeMutation = useMutation({
    mutationFn: ({ id, egpStep }: { id: string; egpStep: EgpWorkflowStep }) =>
      apiRequest(`/procurement/projects/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ egpStep }),
      }),
    onSuccess: invalidateAll,
  });

  const addVarMutation = useMutation({
    mutationFn: (payload: {
      variableKey: string;
      labelTh: string;
      sectionName: string;
      pageAnchor?: string;
      sampleValue?: string;
      dbColumnPath?: string;
    }) =>
      apiRequest('/procurement/variables', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          highlightColor: '#EF4444',
          dataType: 'TEXT',
        }),
      }),
    onSuccess: () => {
      setNewVarKey('');
      setNewVarLabel('');
      invalidateAll();
    },
  });

  const scanRedMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        mode: string;
        variables: Array<{
          variableKey: string;
          labelTh: string;
          sectionName: string;
          pageAnchor: string;
          sampleValue: string;
          dbColumnPath: string;
        }>;
      }>('/procurement/ai/scan-red-highlights', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: redScanImg || undefined,
          mimeType: redScanMime,
          rawText: redScanNote,
          apiKey: getSavedGeminiKey() || undefined,
        }),
      }),
    onSuccess: async (res) => {
      for (const v of res.variables || []) {
        await apiRequest('/procurement/variables', {
          method: 'POST',
          body: JSON.stringify({
            ...v,
            highlightColor: '#EF4444',
            dataType: 'TEXT',
          }),
        });
      }
      invalidateAll();
    },
  });

  const openEdit = (p: ProcurementProjectDto) => {
    setForm({
      id: p.id,
      sequenceNo: p.sequenceNo || 1,
      fiscalYear: p.fiscalYear || '2570',
      poNumber: p.poNumber,
      memoSeries: p.memoSeries,
      orderSeries: p.orderSeries,
      bookVolume: p.bookVolume,
      pageRange: p.pageRange,
      egpProjectNo: p.egpProjectNo,
      egpContractControlNo: p.egpContractControlNo,
      egpInspectControlNo: p.egpInspectControlNo,
      title: p.title,
      method: 'SPECIFIC',
      budgetSource: p.budgetSource,
      vendorName: p.vendorName,
      vendorTaxId: p.vendorTaxId,
      vendorAddress: p.vendorAddress || '',
      vendorPhone: p.vendorPhone || '',
      deliveryDays: p.deliveryDays || 5,
      docDateTh: p.docDateTh || '3 ธันวาคม 2569',
      egpStep: (p.egpStep || 'DRAFT') as EgpWorkflowStep,
      isConfirmedSaved: Boolean(p.isConfirmedSaved),
      poCustomBody: p.poCustomBody || '',
      itemsJson:
        p.itemsJson.length > 0
          ? p.itemsJson.map((it) => ({ ...it, brandModel: it.brandModel || '' }))
          : [{ itemName: p.title, specification: '', brandModel: '', qty: 1, unit: 'ชุด', unitPrice: p.totalAmount }],
      specMaker: p.committeeJson.specMaker || '',
      inspectorChair: p.committeeJson.inspectorChair || '',
    });
    setShowEditor(true);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: Search + Filter + Add + Variable Registry Toggle */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="สืบค้นชื่อโครงการ, เลข e-GP, PO, เล่ม-หน้า, ร้านค้า..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs"
            />
          </div>
          <select
            value={stepFilter}
            onChange={(e) => setStepFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
          >
            <option value="ALL">ทุกขั้นตอน ({projects.length})</option>
            {EGP_WORKFLOW_STEPS.map((st) => (
              <option key={st.code} value={st.code}>
                {st.labelTh}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowVariables((s) => !s)}
            className={`px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5 cursor-pointer ${
              showVariables
                ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5 text-rose-500" />
            ตัวแปร &amp; ไฮไลท์แดง ({variables.length})
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setForm({
                  ...EMPTY_FORM,
                  sequenceNo: projects.reduce((m, r) => Math.max(m, r.sequenceNo || 0), 0) + 1,
                });
                setShowEditor(true);
              }}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> เพิ่มโครงการจัดซื้อใหม่
            </button>
          )}
        </div>
      </div>

      {/* Red-Highlight Variable Mapping Drawer */}
      {showVariables && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                <Database className="w-4 h-4" />
                ฐานข้อมูลตำแหน่งตัวแปรเอกสารราชการ (รองรับสแกนจุดไฮไลท์สีแดง)
              </h3>
              <p className="text-xs text-slate-500">
                เก็บคอลัมน์ตัวแปรและตำแหน่งในหน้า A4 เมื่อคุณส่งภาพแบบฟอร์ม Google Docs/PDF ที่ไฮไลท์สีแดงมาสแกน
              </p>
            </div>
            <label className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-rose-600" />
              อัปโหลดรูปไฮไลท์สีแดง
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const { dataUrl, mimeType } = await readFileAsDataUrl(file);
                  setRedScanImg(dataUrl);
                  setRedScanMime(mimeType);
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
            <div className="lg:col-span-5 space-y-2 bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="font-bold">AI สแกนจุดไฮไลท์สีแดง / เพิ่มตัวแปรใหม่</div>
              {redScanImg && (
                <img src={redScanImg} alt="Red highlight preview" className="max-h-28 rounded-lg border object-contain" />
              )}
              <textarea
                value={redScanNote}
                onChange={(e) => setRedScanNote(e.target.value)}
                rows={2}
                placeholder="โน้ตตำแหน่งหรือคำที่ไฮไลท์สีแดง (ถ้ามี)..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2"
              />
              <button
                type="button"
                disabled={scanRedMutation.isPending}
                onClick={() => scanRedMutation.mutate()}
                className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {scanRedMutation.isPending ? 'กำลังวิเคราะห์ไฮไลท์สีแดง...' : 'AI สแกนตัวแปรลงฐานข้อมูล'}
              </button>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-1.5">
                <input
                  value={newVarKey}
                  onChange={(e) => setNewVarKey(e.target.value)}
                  placeholder="ชื่อตัวแปร เช่น taxNo"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5"
                />
                <input
                  value={newVarLabel}
                  onChange={(e) => setNewVarLabel(e.target.value)}
                  placeholder="ความหมายภาษาไทย"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5"
                />
                <input
                  value={newVarSection}
                  onChange={(e) => setNewVarSection(e.target.value)}
                  placeholder="ส่วนของเอกสาร"
                  className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newVarKey.trim() && newVarLabel.trim()) {
                      addVarMutation.mutate({
                        variableKey: newVarKey.trim(),
                        labelTh: newVarLabel.trim(),
                        sectionName: newVarSection.trim() || 'เอกสารทั่วไป',
                      });
                    }
                  }}
                  className="col-span-2 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  + เพิ่มคอลัมน์ตัวแปรด้วยตนเอง
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] font-bold">
                  <tr>
                    <th className="p-2.5">ตัวแปร</th>
                    <th className="p-2.5">คำอธิบาย / คอลัมน์</th>
                    <th className="p-2.5">ตำแหน่งใน A4</th>
                    <th className="p-2.5">ตัวอย่างค่า</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {variables.map((v) => (
                    <tr key={v.id}>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-mono font-bold text-[11px]">
                          {`{{${v.variableKey}}}`}
                        </span>
                      </td>
                      <td className="p-2.5 font-semibold">{v.labelTh}</td>
                      <td className="p-2.5 text-slate-500">{v.pageAnchor} · {v.sectionName}</td>
                      <td className="p-2.5 text-slate-500">{v.sampleValue || v.dbColumnPath}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Project Modal */}
      {showEditor && (
        <div className="rounded-2xl border-2 border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-lg">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">
              {form.id ? `แก้ไขโครงการลำดับที่ ${form.sequenceNo} (${form.poNumber})` : 'เพิ่มโครงการจัดซื้อจัดจ้างเข้าฐานข้อมูล'}
            </h3>
            <button type="button" onClick={() => setShowEditor(false)} className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer">
              ปิดหน้าต่าง
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="font-bold">ลำดับที่โครงการ</span>
              <input type="number" value={form.sequenceNo} onChange={(e) => setForm({ ...form, sequenceNo: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">เลขใบสั่งซื้อ (PO)</span>
              <input value={form.poNumber} onChange={(e) => setForm({ ...form, poNumber: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">เลขบันทึกข้อความ (4 ฉบับ)</span>
              <input value={form.memoSeries} onChange={(e) => setForm({ ...form, memoSeries: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">เลขคำสั่ง (2 ฉบับ)</span>
              <input value={form.orderSeries} onChange={(e) => setForm({ ...form, orderSeries: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">เล่มที่ / หน้าเอกสาร</span>
              <div className="flex gap-1.5">
                <input value={form.bookVolume} onChange={(e) => setForm({ ...form, bookVolume: e.target.value })} placeholder="01/2570" className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2" />
                <input value={form.pageRange} onChange={(e) => setForm({ ...form, pageRange: e.target.value })} placeholder="1-10" className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2" />
              </div>
            </label>
            <label className="space-y-1">
              <span className="font-bold">เลขโครงการ e-GP</span>
              <input value={form.egpProjectNo} onChange={(e) => setForm({ ...form, egpProjectNo: e.target.value })} placeholder="6911..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">เลขคุมสัญญา e-GP</span>
              <input value={form.egpContractControlNo} onChange={(e) => setForm({ ...form, egpContractControlNo: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">สถานะขั้นตอนปัจจุบัน (1–8)</span>
              <select value={form.egpStep} onChange={(e) => setForm({ ...form, egpStep: e.target.value as EgpWorkflowStep })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2">
                {EGP_WORKFLOW_STEPS.map((st) => (
                  <option key={st.code} value={st.code}>{st.labelTh}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold">ชื่อโครงการ / รายการที่จัดซื้อ</span>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">ร้านค้า / ผู้ขาย</span>
              <input value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">เลขผู้เสียภาษี / วันที่ไทย</span>
              <div className="flex gap-1.5">
                <input value={form.vendorTaxId} onChange={(e) => setForm({ ...form, vendorTaxId: e.target.value })} placeholder="เลข 13 หลัก" className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2" />
                <input value={form.docDateTh} onChange={(e) => setForm({ ...form, docDateTh: e.target.value })} placeholder="วันที่ไทย" className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2" />
              </div>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold">รายการสินค้าในโครงการ ({form.itemsJson.length} รายการ)</span>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    itemsJson: [...form.itemsJson, { itemName: '', specification: '', brandModel: '', qty: 1, unit: 'ชิ้น', unitPrice: 0 }],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                + เพิ่มแถวสินค้า
              </button>
            </div>
            {form.itemsJson.map((it, i) => (
              <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                <input value={it.itemName} onChange={(e) => {
                  const next = [...form.itemsJson];
                  next[i] = { ...next[i], itemName: e.target.value };
                  setForm({ ...form, itemsJson: next });
                }} placeholder="ชื่อรายการ" className="col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5" />
                <input value={it.specification} onChange={(e) => {
                  const next = [...form.itemsJson];
                  next[i] = { ...next[i], specification: e.target.value };
                  setForm({ ...form, itemsJson: next });
                }} placeholder="คุณลักษณะ/รุ่น" className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5" />
                <input type="number" value={it.qty} onChange={(e) => {
                  const next = [...form.itemsJson];
                  next[i] = { ...next[i], qty: Number(e.target.value) || 1 };
                  setForm({ ...form, itemsJson: next });
                }} placeholder="จำนวน" className="col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-center" />
                <input value={it.unit} onChange={(e) => {
                  const next = [...form.itemsJson];
                  next[i] = { ...next[i], unit: e.target.value };
                  setForm({ ...form, itemsJson: next });
                }} placeholder="หน่วย" className="col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-center" />
                <input type="number" value={it.unitPrice} onChange={(e) => {
                  const next = [...form.itemsJson];
                  next[i] = { ...next[i], unitPrice: Number(e.target.value) || 0 };
                  setForm({ ...form, itemsJson: next });
                }} placeholder="ราคา/หน่วย" className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-right" />
                <button
                  type="button"
                  onClick={() => {
                    if (form.itemsJson.length <= 1) return;
                    setForm({ ...form, itemsJson: form.itemsJson.filter((_, idx) => idx !== i) });
                  }}
                  className="col-span-1 text-rose-500 font-bold text-center cursor-pointer"
                >
                  ลบ
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowEditor(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={!form.title.trim() || saveProjectMutation.isPending}
              onClick={() => saveProjectMutation.mutate()}
              className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
            >
              {saveProjectMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกข้อมูลโครงการ'}
            </button>
          </div>
        </div>
      )}

      {/* Project List + 8-Step Progress Tracker + Confirm / Doc / PDF */}
      <div className="space-y-3">
        {filteredProjects.map((p) => {
          const prog = p.progress || getEgpStepProgress(p.egpStep);
          return (
            <div
              key={p.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-[260px]">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono font-bold">
                      ลำดับ #{p.sequenceNo || 1} · PO {p.poNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold">
                      e-GP: {p.egpProjectNo || 'รอกรอก'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      เล่ม {p.bookVolume} น.{p.pageRange} · บันทึก {p.memoSeries}
                    </span>
                    {p.isConfirmedSaved && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> ยืนยันลงระบบแล้ว
                      </span>
                    )}
                  </div>
                  <div className="text-sm sm:text-base font-extrabold">{p.title}</div>
                  <div className="text-xs text-slate-500">
                    ผู้ขาย: {p.vendorName} · {p.itemsJson.length} รายการสินค้า · {p.budgetSource}
                  </div>
                </div>

                <div className="text-right tabular-nums">
                  <div className="text-base sm:text-lg font-extrabold text-amber-700 dark:text-amber-400">
                    {formatThaiMoney(p.totalAmount, false)} ฿
                  </div>
                  <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                    ขั้นที่ {prog.stepNumber}/{prog.totalSteps} ({prog.percent}%)
                  </div>
                </div>
              </div>

              {/* 8-Step Interactive Progress Strip */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>{prog.labelTh}</span>
                  {canUpdate && (
                    <select
                      value={p.egpStep || 'DRAFT'}
                      onChange={(e) =>
                        stepChangeMutation.mutate({
                          id: p.id,
                          egpStep: e.target.value as EgpWorkflowStep,
                        })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[11px]"
                    >
                      {EGP_WORKFLOW_STEPS.map((st) => (
                        <option key={st.code} value={st.code}>
                          อัปเดตขั้นที่ {st.stepNumber}: {st.shortLabelTh}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {EGP_WORKFLOW_STEPS.map((st) => {
                    const active = st.stepNumber <= prog.stepNumber;
                    return (
                      <div
                        key={st.code}
                        title={st.labelTh}
                        className={`h-2 rounded-full transition ${
                          active ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenDocPreview(p, 'FULL_EGP_BUNDLE')}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> แสดงผล Doc / PDF (TH Sarabun เลขไทย)
                  </button>
                  {onSelectForPart2 && (
                    <button
                      type="button"
                      onClick={() => onSelectForPart2(p.id)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
                    >
                      สแกนใบส่งของเข้าชุดนี้
                    </button>
                  )}
                  {onSelectForPart3 && (
                    <button
                      type="button"
                      onClick={() => onSelectForPart3(p.id)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
                    >
                      ทำใบสั่งซื้อ (สพฐ.)
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {canUpdate && !p.isConfirmedSaved && (
                    <button
                      type="button"
                      disabled={confirmProjectMutation.isPending}
                      onClick={() => confirmProjectMutation.mutate(p.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> ยืนยันบันทึกลงระบบ &amp; ออก Doc/PDF
                    </button>
                  )}
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`ต้องการลบโครงการ ${p.poNumber} (${p.title}) หรือไม่?`)) {
                          deleteProjectMutation.mutate(p.id);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-rose-200 text-rose-600 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> ลบ
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
