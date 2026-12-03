import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatThaiMoney, hasPermission, toThaiDigits } from '@obec/shared';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  apiRequest,
  downloadAuthorizedFile,
  openAuthorizedPrintWindow,
} from '../../lib/apiClient';
import {
  getSavedGeminiKey,
  type ProcurementCodeDto,
  readFileAsDataUrl,
  setSavedGeminiKey,
} from './procurementTypes';

interface BookCodeScannerPanelProps {
  codes: ProcurementCodeDto[];
  onOpenCodeReportPreview: () => void;
}

export const BookCodeScannerPanel: React.FC<BookCodeScannerPanelProps> = ({
  codes,
  onOpenCodeReportPreview,
}) => {
  const { effectiveRole } = useAuth();
  const qc = useQueryClient();

  const canCreate = hasPermission(effectiveRole, 'PROCUREMENT', 'create');
  const canDelete = hasPermission(effectiveRole, 'PROCUREMENT', 'delete');

  const [geminiKey, setGeminiKey] = useState(getSavedGeminiKey);
  const [imageData, setImageData] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [rawText, setRawText] = useState('');
  const [fiscalYear, setFiscalYear] = useState('2570');
  const [scanModeNote, setScanModeNote] = useState('');
  const [draftEntries, setDraftEntries] = useState<Array<Omit<ProcurementCodeDto, 'id' | 'createdAt' | 'status' | 'sourceType'>>>([]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['procurement-projects'] });
    void qc.invalidateQueries({ queryKey: ['procurement-overview'] });
  };

  const scanBookMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        mode: string;
        note: string;
        entries: Array<Omit<ProcurementCodeDto, 'id' | 'createdAt' | 'status' | 'sourceType'>>;
      }>('/procurement/ai/scan-book-codes', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: imageData || undefined,
          mimeType,
          rawText,
          fiscalYear,
          apiKey: geminiKey || undefined,
        }),
      }),
    onSuccess: (res) => {
      setDraftEntries(res.entries || []);
      setScanModeNote(`${res.mode === 'gemini-vision' ? 'Gemini Vision' : 'โหมดวิเคราะห์ข้อความ'}: ${res.note}`);
    },
  });

  const saveCodesMutation = useMutation({
    mutationFn: (alsoCreateProjects: boolean) =>
      Promise.all([
        apiRequest('/procurement/codes', {
          method: 'POST',
          body: JSON.stringify({
            entries: draftEntries.map((e) => ({
              ...e,
              status: 'USED',
              sourceType: imageData ? 'AI_BOOK_SCAN' : 'MANUAL',
            })),
          }),
        }),
        ...(alsoCreateProjects
          ? draftEntries.map((e) =>
              apiRequest('/procurement/projects', {
                method: 'POST',
                body: JSON.stringify({
                  sequenceNo: e.sequenceNo,
                  fiscalYear: e.fiscalYear,
                  poNumber: e.poNumber || '4/2570',
                  memoSeries: e.memoSeries,
                  orderSeries: e.orderSeries,
                  bookVolume: e.bookVolume || '01/2570',
                  pageRange: e.pageRange || '31-40',
                  egpProjectNo: e.egpProjectNo,
                  egpContractControlNo: e.egpContractControlNo,
                  egpInspectControlNo: e.egpInspectControlNo,
                  title: e.projectTitle || 'โครงการจากสมุดคุมเลข',
                  method: 'SPECIFIC',
                  budgetSource: 'เงินอุดหนุนรายหัว',
                  vendorName: 'รอระบุร้านค้า',
                  docDateTh: e.docDateTh || '3 ธันวาคม 2569',
                  egpStep: e.egpProjectNo ? 'EGP_RECORDED' : 'DRAFT',
                  itemsJson: [
                    {
                      itemName: e.projectTitle || 'รายการพัสดุ',
                      specification: '',
                      qty: 1,
                      unit: 'ชุด',
                      unitPrice: e.amount || 0,
                    },
                  ],
                  committeeJson: {
                    specMaker: 'นางสาวเสาวนีย์ เทพคำ',
                    inspectorChair: 'นางสาวอนุสรา อนันต์',
                    inspectors: ['นางสาวอนุสรา อนันต์'],
                  },
                }),
              })
            )
          : []),
      ]),
    onSuccess: () => {
      setDraftEntries([]);
      refresh();
    },
  });

  const deleteCodeMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/procurement/codes/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <div className="space-y-5">
      {/* ส่วนที่ 1: AI สแกนสมุดทะเบียนเลข */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-amber-600" />
              ส่วนที่ 1 · ถ่าย/อัปโหลดภาพสมุดจดเลขให้ AI วิเคราะห์
            </h2>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10.5px]">
              Book Code OCR
            </span>
          </div>

          <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 text-center cursor-pointer hover:border-amber-500 transition">
            {imageData ? (
              <img src={imageData} alt="Book scan" className="max-h-44 mx-auto rounded-lg object-contain" />
            ) : (
              <div className="space-y-1 text-slate-500">
                <Camera className="w-7 h-7 mx-auto text-amber-600" />
                <div className="font-bold">เลือกรูปถ่ายหน้าสมุดทะเบียนเลข / Capture</div>
                <div className="text-[11px]">รองรับ JPG, PNG, WebP</div>
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const res = await readFileAsDataUrl(file);
                setImageData(res.dataUrl);
                setMimeType(res.mimeType);
              }}
            />
          </label>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={3}
            placeholder="หรือพิมพ์/วางโน้ตเลขจากสมุด เช่น PO 4/2570 บันทึก 31-34 คำสั่ง 198-199 e-GP 69123456789 จัดซื้อวัสดุคอมฯ 4,500.00"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              value={fiscalYear}
              onChange={(e) => setFiscalYear(e.target.value)}
              placeholder="ปีงบประมาณ เช่น 2570"
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
            />
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => {
                setGeminiKey(e.target.value);
                setSavedGeminiKey(e.target.value);
              }}
              placeholder="Gemini API Key (ถ้ามี)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
            />
          </div>

          <button
            type="button"
            disabled={scanBookMutation.isPending || (!imageData && !rawText.trim())}
            onClick={() => scanBookMutation.mutate()}
            className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {scanBookMutation.isPending ? 'AI กำลังถอดเลขจากสมุด...' : 'ให้ AI วิเคราะห์เลขเข้าตารางรหัส'}
          </button>

          {scanModeNote && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold">
              {scanModeNote}
            </div>
          )}
        </div>

        {/* Review Extracted Codes */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">ตรวจสอบผลที่ AI สกัดได้ ก่อนบันทึกลงตารางรหัส</h3>
            {draftEntries.length > 0 && canCreate && (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={saveCodesMutation.isPending}
                  onClick={() => saveCodesMutation.mutate(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
                >
                  บันทึกเฉพาะตารางเลขรหัส
                </button>
                <button
                  type="button"
                  disabled={saveCodesMutation.isPending}
                  onClick={() => saveCodesMutation.mutate(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> บันทึก + สร้างโครงการทันที
                </button>
              </div>
            )}
          </div>

          {draftEntries.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <BookOpen className="w-8 h-8 mb-2 opacity-50" />
              <div>อัปโหลดรูปหน้าสมุดหรือวางข้อความทางซ้าย เพื่อให้ AI สกัดเลขลงตาราง</div>
            </div>
          ) : (
            <div className="space-y-3">
              {draftEntries.map((entry, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500">ลำดับ</span>
                    <input type="number" value={entry.sequenceNo} onChange={(e) => {
                      const next = [...draftEntries];
                      next[idx] = { ...next[idx], sequenceNo: Number(e.target.value) };
                      setDraftEntries(next);
                    }} className="w-full rounded-lg border px-2 py-1" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500">ใบสั่งซื้อ (PO)</span>
                    <input value={entry.poNumber} onChange={(e) => {
                      const next = [...draftEntries];
                      next[idx] = { ...next[idx], poNumber: e.target.value };
                      setDraftEntries(next);
                    }} className="w-full rounded-lg border px-2 py-1" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500">บันทึก 4 ฉบับ</span>
                    <input value={entry.memoSeries} onChange={(e) => {
                      const next = [...draftEntries];
                      next[idx] = { ...next[idx], memoSeries: e.target.value };
                      setDraftEntries(next);
                    }} className="w-full rounded-lg border px-2 py-1" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500">คำสั่ง 2 ฉบับ</span>
                    <input value={entry.orderSeries} onChange={(e) => {
                      const next = [...draftEntries];
                      next[idx] = { ...next[idx], orderSeries: e.target.value };
                      setDraftEntries(next);
                    }} className="w-full rounded-lg border px-2 py-1" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500">เล่ม / หน้า</span>
                    <input value={`${entry.bookVolume} | ${entry.pageRange}`} onChange={(e) => {
                      const [vol, pg] = e.target.value.split('|').map((s) => s.trim());
                      const next = [...draftEntries];
                      next[idx] = { ...next[idx], bookVolume: vol || '', pageRange: pg || '' };
                      setDraftEntries(next);
                    }} className="w-full rounded-lg border px-2 py-1" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500">เลขโครงการ e-GP</span>
                    <input value={entry.egpProjectNo} onChange={(e) => {
                      const next = [...draftEntries];
                      next[idx] = { ...next[idx], egpProjectNo: e.target.value };
                      setDraftEntries(next);
                    }} className="w-full rounded-lg border px-2 py-1" />
                  </label>
                  <label className="space-y-0.5 col-span-2">
                    <span className="text-[10px] font-bold text-slate-500">ชื่อโครงการ</span>
                    <input value={entry.projectTitle} onChange={(e) => {
                      const next = [...draftEntries];
                      next[idx] = { ...next[idx], projectTitle: e.target.value };
                      setDraftEntries(next);
                    }} className="w-full rounded-lg border px-2 py-1" />
                  </label>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ฟอร์มแยกต่างหาก 1 อัน: รายงานเลขรหัสที่ใช้ไปแล้ว */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-amber-600" />
              ฟอร์มแยกเฉพาะ: รายงานเลขรหัสที่ใช้ไปแล้ว ({codes.length} รายการ)
            </h3>
            <p className="text-xs text-slate-500">
              ทะเบียนกลางแสดงเลขบันทึก คำสั่ง PO เล่ม-หน้า และ e-GP ทั้งหมด พร้อมพิมพ์/ส่งออกแยกเป็น 1 เอกสารต่างหาก
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={onOpenCodeReportPreview}
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-bold cursor-pointer"
            >
              ดูตัวอย่าง A4 (เลขไทย)
            </button>
            <button
              type="button"
              onClick={() => void downloadAuthorizedFile('/procurement/codes/report/docx?useThai=true', 'Used_Codes_Report.docx')}
              className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> ส่งออกรายงานเลข (.docx)
            </button>
            <button
              type="button"
              onClick={() => void openAuthorizedPrintWindow('/procurement/codes/report/pdf-html?useThai=true')}
              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ PDF รายงานเลข
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/70 font-bold">
              <tr>
                <th className="p-2.5 text-center">ลำดับ</th>
                <th className="p-2.5">เล่ม / หน้า</th>
                <th className="p-2.5">บันทึก 4 ฉบับ</th>
                <th className="p-2.5">คำสั่ง 2 ฉบับ</th>
                <th className="p-2.5">ใบสั่งซื้อ (PO)</th>
                <th className="p-2.5">รหัส e-GP</th>
                <th className="p-2.5">โครงการ / รายการ</th>
                <th className="p-2.5 text-right">วงเงิน</th>
                <th className="p-2.5 text-center">สถานะ</th>
                {canDelete && <th className="p-2.5 text-center">จัดการ</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {codes.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="p-2.5 text-center font-bold tabular-nums">{toThaiDigits(c.sequenceNo)}</td>
                  <td className="p-2.5">{toThaiDigits(c.bookVolume)} (น.{toThaiDigits(c.pageRange || '-')})</td>
                  <td className="p-2.5 font-mono">{toThaiDigits(c.memoSeries || '-')}</td>
                  <td className="p-2.5 font-mono">{toThaiDigits(c.orderSeries || '-')}</td>
                  <td className="p-2.5 font-bold">{toThaiDigits(c.poNumber || '-')}</td>
                  <td className="p-2.5 font-mono">{toThaiDigits(c.egpProjectNo || '-')}</td>
                  <td className="p-2.5 font-semibold">{c.projectTitle}</td>
                  <td className="p-2.5 text-right tabular-nums font-bold">{formatThaiMoney(c.amount, true)}</td>
                  <td className="p-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                      c.status === 'USED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {c.status === 'USED' ? 'ใช้แล้ว' : c.status}
                    </span>
                  </td>
                  {canDelete && (
                    <td className="p-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => deleteCodeMutation.mutate(c.id)}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
