import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Camera,
  CheckCircle2,
  Coins,
  Eye,
  Loader2,
  RotateCcw,
  Save,
  Scale,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { resizeImageFileToDataUrl } from '../../lib/imageResizeHelper';
import { formatThaiMonthKey } from './HomeroomSetupBar';

interface GrowthAnalyzedRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  weight_kg: number | null;
  height_cm: number | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

interface SavingsAnalyzedRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  daily_entries: Array<{ day: number; amount: number }>;
  monthly_total: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

interface NotebookImageAnalyzerModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'growth' | 'savings';
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  gradeLabel: string;
  defaultDay?: number;
  onSaved: (msg: string) => void;
}

export const NotebookImageAnalyzerModal: React.FC<NotebookImageAnalyzerModalProps> = ({
  open,
  onClose,
  mode,
  monthKey,
  gradeLevel,
  roomNumber,
  gradeLabel,
  defaultDay = 5,
  onSaved,
}) => {
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [rawText, setRawText] = useState('');
  const [targetDay, setTargetDay] = useState<number>(defaultDay);
  const [analysisMode, setAnalysisMode] = useState<string>('');
  const [analysisNote, setAnalysisNote] = useState<string>('');
  const [growthRows, setGrowthRows] = useState<GrowthAnalyzedRow[]>([]);
  const [savingsRows, setSavingsRows] = useState<SavingsAnalyzedRow[]>([]);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [teacherVerified, setTeacherVerified] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleImagePick = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await resizeImageFileToDataUrl(file, 1400, 1400, 0.86);
      setImageDataUrl(compressed);
      setFileName(file.name);
    } catch {
      setErrorMsg('ไม่สามารถอ่านไฟล์รูปภาพได้ กรุณาลองเลือกไฟล์ใหม่ (.jpg / .png / .webp)');
    }
  };

  const analyzeMutation = useMutation({
    mutationFn: async () => {
      const savedKey = window.localStorage.getItem('krupock_gemini_api_key') || undefined;
      if (mode === 'growth') {
        return apiRequest<{
          ok: boolean;
          mode: string;
          detectedMonthKey: string;
          rows: GrowthAnalyzedRow[];
          matchedCount: number;
          note: string;
        }>('/school-health/growth/ai-analyze-image', {
          method: 'POST',
          body: JSON.stringify({
            month_key: monthKey,
            grade_level: gradeLevel,
            room_number: roomNumber,
            imageBase64: imageDataUrl || undefined,
            rawText: rawText.trim() || undefined,
            apiKey: savedKey,
          }),
        });
      }
      return apiRequest<{
        ok: boolean;
        mode: string;
        detectedMonthKey: string;
        rows: SavingsAnalyzedRow[];
        matchedCount: number;
        totalDetectedBaht: number;
        note: string;
      }>('/school-savings/ai-analyze-image', {
        method: 'POST',
        body: JSON.stringify({
          month_key: monthKey,
          grade_level: gradeLevel,
          room_number: roomNumber,
          default_day: targetDay,
          imageBase64: imageDataUrl || undefined,
          rawText: rawText.trim() || undefined,
          apiKey: savedKey,
        }),
      });
    },
    onSuccess: (res) => {
      setErrorMsg('');
      setAnalysisMode(res.mode);
      setAnalysisNote(res.note);
      setTeacherVerified(false);
      setHasAnalyzed(true);
      if (mode === 'growth') {
        setGrowthRows((res as { rows: GrowthAnalyzedRow[] }).rows || []);
      } else {
        setSavingsRows((res as { rows: SavingsAnalyzedRow[] }).rows || []);
      }
    },
    onError: (e: unknown) => {
      setErrorMsg(e instanceof Error ? e.message : 'วิเคราะห์รูปภาพไม่สำเร็จ');
    },
  });

  const confirmSaveMutation = useMutation({
    mutationFn: async () => {
      if (mode === 'growth') {
        const entries = growthRows
          .filter((r) => r.selected && r.weight_kg && r.height_cm)
          .map((r) => ({
            student_id: r.student_id,
            weight_kg: Number(r.weight_kg),
            height_cm: Number(r.height_cm),
            note: r.note || 'บันทึกจากการวิเคราะห์ภาพถ่ายสมุดรายเดือน (ยืนยันแล้ว)',
          }));
        if (entries.length === 0) throw new Error('กรุณาเลือกอย่างน้อย 1 รายการที่มีค่าน้ำหนักและส่วนสูงครบ');
        return apiRequest<{ ok: boolean; savedCount: number }>('/school-health/growth/batch', {
          method: 'POST',
          body: JSON.stringify({
            month_key: monthKey,
            grade_level: gradeLevel,
            room_number: roomNumber,
            entries,
          }),
        });
      }
      const flatEntries: Array<{ student_id: string; day: number; amount: number; note: string }> = [];
      for (const r of savingsRows.filter((x) => x.selected)) {
        if (r.daily_entries && r.daily_entries.length > 0) {
          for (const d of r.daily_entries) {
            if (Number(d.amount) !== 0) {
              flatEntries.push({
                student_id: r.student_id,
                day: d.day,
                amount: Number(d.amount),
                note: r.note || 'บันทึกจากการสแกนสมุดออมเงินรายเดือน (ยืนยันแล้ว)',
              });
            }
          }
        } else if (Number(r.monthly_total) !== 0) {
          flatEntries.push({
            student_id: r.student_id,
            day: targetDay,
            amount: Number(r.monthly_total),
            note: r.note || 'บันทึกจากการสแกนสมุดออมเงินรายเดือน (ยืนยันแล้ว)',
          });
        }
      }
      if (flatEntries.length === 0) throw new Error('กรุณาเลือกอย่างน้อย 1 รายการที่มียอดเงินออม');
      return apiRequest<{ ok: boolean; savedCount: number }>('/school-savings/batch-month', {
        method: 'POST',
        body: JSON.stringify({
          month_key: monthKey,
          grade_level: gradeLevel,
          room_number: roomNumber,
          entries: flatEntries,
        }),
      });
    },
    onSuccess: (res) => {
      onSaved(
        mode === 'growth'
          ? `ยืนยันและบันทึกน้ำหนัก–ส่วนสูงจากภาพสมุดประจำเดือน ${formatThaiMonthKey(monthKey)} (${res.savedCount} คน) ลงฐานข้อมูลเรียบร้อย!`
          : `ยืนยันและบันทึกยอดออมเงินจากภาพสมุดประจำเดือน ${formatThaiMonthKey(monthKey)} (${res.savedCount} รายการ) ลงฐานข้อมูลเรียบร้อย!`
      );
      setHasAnalyzed(false);
      setTeacherVerified(false);
      onClose();
    },
    onError: (e: unknown) => {
      setErrorMsg(e instanceof Error ? e.message : 'บันทึกลงฐานข้อมูลไม่สำเร็จ');
    },
  });

  const selectedGrowthCount = useMemo(
    () => growthRows.filter((r) => r.selected && r.weight_kg && r.height_cm).length,
    [growthRows]
  );
  const selectedSavingsStats = useMemo(() => {
    const picked = savingsRows.filter((r) => r.selected && Number(r.monthly_total) !== 0);
    return {
      count: picked.length,
      sumBaht: picked.reduce((s, r) => s + (Number(r.monthly_total) || 0), 0),
    };
  }, [savingsRows]);

  if (!open) return null;

  const isGrowth = mode === 'growth';

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring text-xs"
      >
        {/* Header */}
        <div
          className={`shrink-0 px-5 py-4 text-white flex items-center justify-between gap-3 ${
            isGrowth
              ? 'bg-gradient-to-r from-teal-700 via-emerald-600 to-indigo-700'
              : 'bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600'
          }`}
        >
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              AI วิเคราะห์รูปภาพหน้าสมุดจดบันทึก (Gemini Vision · ตรวจสอบก่อนบันทึกลงฐานข้อมูล)
            </div>
            <h3 className="text-base sm:text-lg font-black mt-0.5 flex items-center gap-2">
              {isGrowth ? <Scale className="w-5 h-5" /> : <Coins className="w-5 h-5" />}
              {isGrowth
                ? `สแกนภาพสมุดบันทึกน้ำหนัก–ส่วนสูง ชั้น ${gradeLabel} (${formatThaiMonthKey(monthKey)})`
                : `สแกนภาพสมุดบันทึกการออมเงิน ชั้น ${gradeLabel} (${formatThaiMonthKey(monthKey)})`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-rose-700 dark:text-rose-200 font-bold">
              {errorMsg}
            </div>
          )}

          {!hasAnalyzed ? (
            /* STEP 1: Upload Notebook Image / Optional Helper Text */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 space-y-3">
                <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-indigo-600" />
                  ขั้นตอนที่ 1: ถ่ายรูปหรืออัปโหลดภาพถ่ายหน้าสมุดจดบันทึกประจำเดือน
                </div>
                <label className="block rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-slate-950/60 p-5 text-center cursor-pointer hover:bg-indigo-50 transition">
                  {imageDataUrl ? (
                    <div className="space-y-2">
                      <img
                        src={imageDataUrl}
                        alt="ภาพสมุดบันทึก"
                        className="max-h-64 mx-auto rounded-xl object-contain border border-slate-200 shadow-sm"
                      />
                      <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                        ไฟล์ที่เลือก: {fileName} (คลิกเพื่อเปลี่ยนรูป)
                      </div>
                    </div>
                  ) : (
                    <div className="py-8 space-y-2">
                      <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 flex items-center justify-center">
                        <Upload className="w-7 h-7" />
                      </div>
                      <div className="font-black text-sm text-slate-800 dark:text-slate-100">
                        คลิกเพื่อถ่ายภาพ หรือเลือกไฟล์รูปหน้าสมุดจดบันทึก (.jpg / .png / .webp)
                      </div>
                      <p className="text-[11px] text-slate-500">
                        รองรับทั้งลายมือเขียนและตารางพิมพ์ ระบบจะจับคู่ชื่อ/เลขที่นักเรียนชั้น {gradeLabel} และแปลงเลขไทยอัตโนมัติ
                      </p>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handleImagePick(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="lg:col-span-6 space-y-3 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="font-black text-sm text-slate-900 dark:text-white">
                    ตัวเลือกเสริม &amp; คำแนะนำการถ่ายภาพให้ AI อ่านแม่นยำ 100%
                  </div>
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5 text-[11.5px] text-slate-600 dark:text-slate-300">
                    <div>• วางสมุดบนพื้นเรียบ แสงสว่างชัดเจน เห็นเลขที่ ชื่อนักเรียน และคอลัมน์ตัวเลขครบถ้วน</div>
                    <div>• หลัง AI วิเคราะห์เสร็จ ระบบจะเปิดหน้าจอ <b>เปรียบเทียบคู่กับภาพสมุด</b> ให้ครูตรวจแก้ทุกช่องก่อนกดยืนยัน</div>
                    <div>• ยังไม่บันทึกลงฐานข้อมูลจนกว่าครูจะติ๊กตรวจสอบความถูกต้องและกดปุ่มยืนยัน</div>
                  </div>

                  {!isGrowth && (
                    <label className="block space-y-1">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        วันที่ลงบัญชีตั้งต้น (กรณีในภาพเป็นยอดรวมประจำเดือนไม่ระบุวันที่)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={targetDay}
                        onChange={(e) => setTargetDay(Math.max(1, Math.min(31, Number(e.target.value) || 5)))}
                        className="w-32 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono font-black text-center"
                      />
                    </label>
                  )}

                  <label className="block space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      ข้อความช่วยเสริม / วางรายการจากสมุด (ไม่บังคับ — ใช้ทดสอบหรือเสริมคู่กับรูปได้)
                    </span>
                    <textarea
                      rows={4}
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      placeholder={
                        isGrowth
                          ? 'ตัวอย่าง (ไม่บังคับ):\n1 32.5 138\n2 29.0 134.5\n3 35.2 141'
                          : 'ตัวอย่าง (ไม่บังคับ):\n1 50\n2 วันที่ 4: 20, วันที่ 11: 30\n3 100'
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 font-mono text-[11.5px]"
                    />
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={(!imageDataUrl && !rawText.trim()) || analyzeMutation.isPending}
                    onClick={() => analyzeMutation.mutate()}
                    className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-105 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {analyzeMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {analyzeMutation.isPending
                        ? 'AI กำลังวิเคราะห์ตัวเลขจากภาพ...'
                        : 'วิเคราะห์รูปภาพด้วย AI (Gemini Vision)'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* STEP 2: Side-by-Side Teacher Verification & Confirmation Table */
            <div className="space-y-3">
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  <div>
                    <div className="font-black text-emerald-900 dark:text-emerald-200">
                      ขั้นตอนที่ 2: ตรวจสอบความถูกต้องของข้อมูลและตัวเลขก่อนยืนยันบันทึก ({analysisMode === 'gemini-vision' ? 'Gemini Vision AI' : 'Smart Parser'})
                    </div>
                    <div className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85">
                      {analysisNote}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHasAnalyzed(false);
                    setTeacherVerified(false);
                  }}
                  className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-emerald-300 text-emerald-800 dark:text-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> อัปโหลดรูปใหม่
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {imageDataUrl && (
                  <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2.5 space-y-1.5 lg:sticky lg:top-0">
                    <div className="text-[11px] font-black text-slate-600 dark:text-slate-300">
                      ภาพถ่ายสมุดบันทึกต้นฉบับ (เทียบตรวจทาน)
                    </div>
                    <img
                      src={imageDataUrl}
                      alt="ภาพสมุดบันทึกต้นฉบับ"
                      className="w-full max-h-[420px] object-contain rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                )}

                <div className={imageDataUrl ? 'lg:col-span-8' : 'lg:col-span-12'}>
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                    {isGrowth ? (
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                          <tr>
                            <th className="p-2 text-center w-10">
                              <input
                                type="checkbox"
                                checked={growthRows.length > 0 && growthRows.every((r) => r.selected)}
                                onChange={(e) =>
                                  setGrowthRows((prev) =>
                                    prev.map((r) => ({ ...r, selected: e.target.checked }))
                                  )
                                }
                              />
                            </th>
                            <th className="p-2 text-center w-12">ที่</th>
                            <th className="p-2 text-left">ชื่อ-สกุลนักเรียน</th>
                            <th className="p-2 text-center w-24">น้ำหนัก (กก.)</th>
                            <th className="p-2 text-center w-24">ส่วนสูง (ซม.)</th>
                            <th className="p-2 text-center w-16">BMI สด</th>
                            <th className="p-2 text-center w-24">ความมั่นใจ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {growthRows.map((row, idx) => {
                            const w = Number(row.weight_kg);
                            const h = Number(row.height_cm);
                            const bmi = w > 0 && h > 50 ? (w / ((h / 100) * (h / 100))).toFixed(1) : '-';
                            return (
                              <tr
                                key={row.student_id}
                                className={row.selected ? 'bg-emerald-50/30 dark:bg-emerald-950/15' : 'opacity-65'}
                              >
                                <td className="p-2 text-center">
                                  <input
                                    type="checkbox"
                                    checked={row.selected}
                                    onChange={(e) => {
                                      const next = [...growthRows];
                                      next[idx] = { ...next[idx], selected: e.target.checked };
                                      setGrowthRows(next);
                                    }}
                                  />
                                </td>
                                <td className="p-2 text-center font-mono font-bold">{row.student_number}</td>
                                <td className="p-2">
                                  <div className="font-black text-slate-900 dark:text-white">{row.full_name}</div>
                                  <div className="text-[10px] text-slate-500">{row.matched_from}</div>
                                </td>
                                <td className="p-1.5 text-center">
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={row.weight_kg ?? ''}
                                    onChange={(e) => {
                                      const v = e.target.value === '' ? null : Number(e.target.value);
                                      const next = [...growthRows];
                                      next[idx] = {
                                        ...next[idx],
                                        weight_kg: v,
                                        selected: Boolean(v && next[idx].height_cm),
                                      };
                                      setGrowthRows(next);
                                    }}
                                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-mono font-bold"
                                  />
                                </td>
                                <td className="p-1.5 text-center">
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={row.height_cm ?? ''}
                                    onChange={(e) => {
                                      const v = e.target.value === '' ? null : Number(e.target.value);
                                      const next = [...growthRows];
                                      next[idx] = {
                                        ...next[idx],
                                        height_cm: v,
                                        selected: Boolean(next[idx].weight_kg && v),
                                      };
                                      setGrowthRows(next);
                                    }}
                                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-mono font-bold"
                                  />
                                </td>
                                <td className="p-2 text-center font-mono font-black text-indigo-700 dark:text-indigo-300">
                                  {bmi}
                                </td>
                                <td className="p-2 text-center">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                      row.confidence === 'HIGH'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : row.confidence === 'MEDIUM'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {row.confidence === 'HIGH'
                                      ? 'AI ชัดเจน'
                                      : row.confidence === 'MEDIUM'
                                      ? 'ตรวจทาน'
                                      : 'ตรวจสอบ'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                          <tr>
                            <th className="p-2 text-center w-10">
                              <input
                                type="checkbox"
                                checked={savingsRows.length > 0 && savingsRows.every((r) => r.selected)}
                                onChange={(e) =>
                                  setSavingsRows((prev) =>
                                    prev.map((r) => ({ ...r, selected: e.target.checked }))
                                  )
                                }
                              />
                            </th>
                            <th className="p-2 text-center w-12">ที่</th>
                            <th className="p-2 text-left">ชื่อ-สกุลนักเรียน</th>
                            <th className="p-2 text-left">รายการรายวันที่สกัดได้</th>
                            <th className="p-2 text-center w-28">ยอดเดือนนี้ (฿)</th>
                            <th className="p-2 text-center w-24">ความมั่นใจ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {savingsRows.map((row, idx) => (
                            <tr
                              key={row.student_id}
                              className={row.selected ? 'bg-amber-50/40 dark:bg-amber-950/15' : 'opacity-65'}
                            >
                              <td className="p-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={row.selected}
                                  onChange={(e) => {
                                    const next = [...savingsRows];
                                    next[idx] = { ...next[idx], selected: e.target.checked };
                                    setSavingsRows(next);
                                  }}
                                />
                              </td>
                              <td className="p-2 text-center font-mono font-bold">{row.student_number}</td>
                              <td className="p-2">
                                <div className="font-black text-slate-900 dark:text-white">{row.full_name}</div>
                                <div className="text-[10px] text-slate-500">{row.matched_from}</div>
                              </td>
                              <td className="p-2">
                                <div className="flex flex-wrap gap-1">
                                  {row.daily_entries.length > 0 ? (
                                    row.daily_entries.map((d, dIdx) => (
                                      <span
                                        key={dIdx}
                                        className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-200 font-mono text-[10px] font-bold"
                                      >
                                        ว.{d.day}: {d.amount}฿
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-[10.5px] text-slate-400">
                                      ลงบัญชีวันที่ {targetDay}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-1.5 text-center">
                                <input
                                  type="number"
                                  step="1"
                                  value={row.monthly_total || ''}
                                  onChange={(e) => {
                                    const amt = Number(e.target.value) || 0;
                                    const next = [...savingsRows];
                                    next[idx] = {
                                      ...next[idx],
                                      monthly_total: amt,
                                      daily_entries: amt !== 0 ? [{ day: targetDay, amount: amt }] : [],
                                      selected: amt !== 0,
                                    };
                                    setSavingsRows(next);
                                  }}
                                  placeholder="0"
                                  className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-mono font-black text-emerald-700"
                                />
                              </td>
                              <td className="p-2 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                    row.confidence === 'HIGH'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : row.confidence === 'MEDIUM'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {row.confidence === 'HIGH'
                                    ? 'AI ชัดเจน'
                                    : row.confidence === 'MEDIUM'
                                    ? 'ตรวจทาน'
                                    : 'กรอก/ตรวจ'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Verification & Confirm Footer (Step 2) */}
        {hasAnalyzed && (
          <div className="shrink-0 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 font-black text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={teacherVerified}
                onChange={(e) => setTeacherVerified(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-600"
              />
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                ครูประจำชั้นตรวจสอบความถูกต้องของข้อมูลและตัวเลขเทียบกับสมุดบันทึกเรียบร้อยแล้ว
              </span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-slate-200 dark:bg-slate-800 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={
                  !teacherVerified ||
                  confirmSaveMutation.isPending ||
                  (isGrowth ? selectedGrowthCount === 0 : selectedSavingsStats.count === 0)
                }
                onClick={() => confirmSaveMutation.mutate()}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-40"
              >
                {confirmSaveMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>
                  {isGrowth
                    ? `ยืนยัน & บันทึกน้ำหนัก–ส่วนสูง (${selectedGrowthCount} คน)`
                    : `ยืนยัน & บันทึกยอดออม (${selectedSavingsStats.count} คน · ${selectedSavingsStats.sumBaht.toLocaleString('th-TH')}฿)`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
