import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  CalendarDays,
  Camera,
  CheckCircle2,
  Coins,
  Edit3,
  Grid3X3,
  Lock,
  PiggyBank,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import {
  formatThaiMonthKey,
  getDefaultObecMonthKey,
  HomeroomSetupBar,
  ThaiMonthYearPicker,
} from '../components/classroom/HomeroomSetupBar';
import {
  SavingsCalendarDayDto,
  SavingsMonthlyRowDto,
} from '../components/classroom/SavingsMonthlyA4Modal';
import {
  SavingsReportStudioModal,
  type StudioTemplateKind,
} from '../components/classroom/SavingsReportStudioModal';
import { SavingsAnalyticsDashboard } from '../components/classroom/SavingsAnalyticsDashboard';
import { NotebookImageAnalyzerModal } from '../components/classroom/NotebookImageAnalyzerModal';
import { ExecutiveAnalyticsReportStudioModal } from '../components/ExecutiveAnalyticsReportStudioModal';

interface SavingsMonthlyConfirmationDto {
  key: string;
  grade_level: string;
  room_number: string;
  month_key: string;
  confirmed_by: string;
  confirmed_at: string;
  class_carry_forward: number;
  class_month_total: number;
  class_cumulative_total: number;
  note?: string;
}

interface SavingsMonthlyResponse {
  ok: boolean;
  month_key: string;
  beYear: number;
  adYear: number;
  month: number;
  daysInMonth: number;
  calendarDays: SavingsCalendarDayDto[];
  grade_level: string;
  room_number: string;
  homeroomTeachers?: Array<{ id: string; fullName: string; position: string; isPrimary: boolean }>;
  monthConfirmation?: SavingsMonthlyConfirmationDto | null;
  availableClasses: Array<{ grade_level: string; room_number: string; student_count: number }>;
  summary: {
    studentCount: number;
    classCarryForward: number;
    classMonthTotal: number;
    classCumulativeTotal: number;
    schoolMonthTotal: number;
    schoolCumulativeTotal: number;
  };
  dailyTotals: Record<number, number>;
  topSavers: SavingsMonthlyRowDto[];
  rows: SavingsMonthlyRowDto[];
}

export const ClassroomSavingsPage: React.FC = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { showRoomNumber, formatGrade } = useSiteSettings();

  const [selectedClassKey, setSelectedClassKey] = useState(
    `${user?.homeroomGradeLevel || 'ม.1'}__${user?.homeroomRoomNumber || '1'}`
  );
  const [monthKey, setMonthKey] = useState(() => getDefaultObecMonthKey());
  const [viewMode, setViewMode] = useState<'dashboard' | 'daily' | 'matrix'>('dashboard');
  const [activeDay, setActiveDay] = useState(4);
  const [dayDraft, setDayDraft] = useState<Record<string, string>>({});
  // Inline Spreadsheet Monthly Matrix Draft State (NO POPUPS — Tab/Enter editable!)
  const [carryDraft, setCarryDraft] = useState<Record<string, string>>({});
  const [matrixDraft, setMatrixDraft] = useState<Record<string, string>>({}); // key: `${student_id}::${day}`
  const [enterDirection, setEnterDirection] = useState<'down' | 'right'>('down');
  const [matrixUnlocked, setMatrixUnlocked] = useState<boolean>(true);
  const matrixTableRef = useRef<HTMLTableElement | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfInitialTemplate, setPdfInitialTemplate] = useState<StudioTemplateKind>('hadket_book');
  const [aiScanOpen, setAiScanOpen] = useState(false);
  const [execReportOpen, setExecReportOpen] = useState(false);
  const [toast, setToast] = useState('');

  const [gradeLevel, roomNumber] = selectedClassKey.split('__');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  // Sync default class once user profile loads homeroom config
  useEffect(() => {
    if (user?.homeroomGradeLevel) {
      setSelectedClassKey(`${user.homeroomGradeLevel}__${user.homeroomRoomNumber || '1'}`);
    }
  }, [user?.homeroomGradeLevel, user?.homeroomRoomNumber]);

  const monthlyQuery = useQuery({
    queryKey: ['school-savings-monthly', monthKey, gradeLevel, roomNumber],
    queryFn: () =>
      apiRequest<SavingsMonthlyResponse>(
        `/school-savings/monthly?month_key=${encodeURIComponent(
          monthKey
        )}&grade_level=${encodeURIComponent(gradeLevel)}&room_number=${encodeURIComponent(
          roomNumber
        )}`
      ),
  });

  const data = monthlyQuery.data;

  // Pick a valid weekday inside the selected month when month changes
  useEffect(() => {
    if (!data?.calendarDays?.length) return;
    const found = data.calendarDays.find((d) => d.day === activeDay && !d.isWeekend);
    if (!found) {
      const firstWeekday = data.calendarDays.find((d) => !d.isWeekend);
      if (firstWeekday) setActiveDay(firstWeekday.day);
    }
  }, [data?.month_key]);

  // Populate daily draft whenever activeDay or rows change
  useEffect(() => {
    if (!data?.rows) return;
    const next: Record<string, string> = {};
    for (const r of data.rows) {
      const v = r.daily[activeDay];
      next[r.student_id] = v ? String(v) : '';
    }
    setDayDraft(next);
  }, [data?.rows, activeDay]);

  // Populate inline monthly matrix & editable brought-forward ("ยอดยกมา") draft whenever class/month reloads
  useEffect(() => {
    if (!data?.rows) return;
    const nextCarry: Record<string, string> = {};
    const nextCells: Record<string, string> = {};
    for (const r of data.rows) {
      nextCarry[r.student_id] = r.carry_forward ? String(r.carry_forward) : '';
      for (const d of data.calendarDays || []) {
        if (d.isWeekend) continue;
        const v = r.daily[d.day];
        nextCells[`${r.student_id}::${d.day}`] = v ? String(v) : '';
      }
    }
    setCarryDraft(nextCarry);
    setMatrixDraft(nextCells);
    // Unlock automatically when not yet confirmed; when already confirmed, keep locked until teacher clicks "แก้ไขยอดเดือนนี้"
    setMatrixUnlocked(!data.monthConfirmation);
  }, [data?.rows, data?.month_key, data?.grade_level, data?.room_number, data?.monthConfirmation]);

  const weekdayList = useMemo(
    () => (data?.calendarDays || []).filter((d) => !d.isWeekend),
    [data?.calendarDays]
  );

  // Track which carry-forward & daily cells differ from saved DB state
  const matrixChanges = useMemo(() => {
    const changedCarries: Array<{ student_id: string; amount: number }> = [];
    const changedEntries: Array<{ student_id: string; day: number; amount: number }> = [];
    if (!data?.rows) return { changedCarries, changedEntries, totalChanged: 0 };

    for (const r of data.rows) {
      const rawC = (carryDraft[r.student_id] ?? '').trim();
      const numC = rawC === '' ? 0 : Number(rawC);
      if (Number.isFinite(numC) && Math.abs(numC - (r.carry_forward || 0)) > 0.001) {
        changedCarries.push({ student_id: r.student_id, amount: numC });
      }
      for (const d of weekdayList) {
        const key = `${r.student_id}::${d.day}`;
        const rawV = (matrixDraft[key] ?? '').trim();
        const numV = rawV === '' ? 0 : Number(rawV);
        const origV = r.daily[d.day] || 0;
        if (Number.isFinite(numV) && Math.abs(numV - origV) > 0.001) {
          changedEntries.push({ student_id: r.student_id, day: d.day, amount: numV });
        }
      }
    }
    return {
      changedCarries,
      changedEntries,
      totalChanged: changedCarries.length + changedEntries.length,
    };
  }, [data?.rows, carryDraft, matrixDraft, weekdayList]);

  // Live totals recalculated directly from inline drafts
  const liveMatrixTotals = useMemo(() => {
    const perStudent: Record<string, { carry: number; month: number; cum: number }> = {};
    const perDay: Record<number, number> = {};
    let totalCarry = 0;
    let totalMonth = 0;
    let totalCum = 0;

    for (const d of weekdayList) perDay[d.day] = 0;
    for (const r of data?.rows || []) {
      const cRaw = (carryDraft[r.student_id] ?? '').trim();
      const carry = cRaw === '' ? 0 : Number(cRaw) || 0;
      let mSum = 0;
      for (const d of weekdayList) {
        const vRaw = (matrixDraft[`${r.student_id}::${d.day}`] ?? '').trim();
        const v = vRaw === '' ? 0 : Number(vRaw) || 0;
        mSum += v;
        perDay[d.day] = (perDay[d.day] || 0) + v;
      }
      const cum = carry + mSum;
      perStudent[r.student_id] = { carry, month: mSum, cum };
      totalCarry += carry;
      totalMonth += mSum;
      totalCum += cum;
    }
    return { perStudent, perDay, totalCarry, totalMonth, totalCum };
  }, [data?.rows, carryDraft, matrixDraft, weekdayList]);

  const focusMatrixCell = (rowIdx: number, colIdx: number) => {
    if (!matrixTableRef.current) return;
    const totalRows = data?.rows.length || 0;
    const totalCols = weekdayList.length + 1; // col 0 = ยอดยกมา, 1..N = weekdays
    if (totalRows === 0 || totalCols === 0) return;

    let r = rowIdx;
    let c = colIdx;
    if (c >= totalCols) {
      c = 0;
      r += 1;
    } else if (c < 0) {
      c = totalCols - 1;
      r -= 1;
    }
    if (r >= totalRows) {
      r = 0;
      if (enterDirection === 'down' && colIdx === c) {
        c = (c + 1) % totalCols;
      }
    } else if (r < 0) {
      r = totalRows - 1;
    }
    const target = matrixTableRef.current.querySelector<HTMLInputElement>(
      `input[data-sav-row="${r}"][data-sav-col="${c}"]`
    );
    if (target) {
      target.focus();
      target.select();
    }
  };

  const handleMatrixKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      focusMatrixCell(rowIdx, e.shiftKey ? colIdx - 1 : colIdx + 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (enterDirection === 'right') {
        focusMatrixCell(rowIdx, colIdx + 1);
      } else {
        const totalRows = data?.rows.length || 0;
        if (rowIdx + 1 < totalRows) {
          focusMatrixCell(rowIdx + 1, colIdx);
        } else {
          focusMatrixCell(0, colIdx + 1);
        }
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusMatrixCell(rowIdx + 1, colIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusMatrixCell(rowIdx - 1, colIdx);
    } else if (e.key === 'ArrowRight' && e.currentTarget.selectionStart === e.currentTarget.value.length) {
      e.preventDefault();
      focusMatrixCell(rowIdx, colIdx + 1);
    } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
      e.preventDefault();
      focusMatrixCell(rowIdx, colIdx - 1);
    }
  };

  const saveMonthlyGridMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        savedCount: number;
        carryUpdatedCount: number;
      }>('/school-savings/batch-month', {
        method: 'POST',
        body: JSON.stringify({
          grade_level: gradeLevel,
          room_number: roomNumber,
          month_key: monthKey,
          entries: matrixChanges.changedEntries,
          carry_forwards: matrixChanges.changedCarries,
          mark_confirmed: true,
        }),
      }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['school-savings-monthly'] });
      await qc.invalidateQueries({ queryKey: ['school-savings-dashboard'] });
      setMatrixUnlocked(false);
      showToast(
        `บันทึกยืนยันยอดออมเงินประจำเดือน ${formatThaiMonthKey(monthKey)} เรียบร้อย! (อัปเดตรายวัน ${res.savedCount} ช่อง · ยอดยกมา ${res.carryUpdatedCount} คน)`
      );
    },
    onError: (err) =>
      showToast(err instanceof Error ? err.message : 'บันทึกยืนยันยอดประจำเดือนไม่สำเร็จ'),
  });

  const resetMatrixDraft = () => {
    if (!data?.rows) return;
    const nextCarry: Record<string, string> = {};
    const nextCells: Record<string, string> = {};
    for (const r of data.rows) {
      nextCarry[r.student_id] = r.carry_forward ? String(r.carry_forward) : '';
      for (const d of weekdayList) {
        const v = r.daily[d.day];
        nextCells[`${r.student_id}::${d.day}`] = v ? String(v) : '';
      }
    }
    setCarryDraft(nextCarry);
    setMatrixDraft(nextCells);
    showToast('คืนค่าตารางกลับเป็นข้อมูลล่าสุดในฐานข้อมูลแล้ว');
  };

  const activeDayObj = useMemo(
    () => data?.calendarDays.find((d) => d.day === activeDay) || null,
    [data?.calendarDays, activeDay]
  );

  const saveDayMutation = useMutation({
    mutationFn: () => {
      if (!activeDayObj) throw new Error('กรุณาเลือกวันที่');
      const records: Record<string, number> = {};
      for (const [stuId, raw] of Object.entries(dayDraft)) {
        const num = raw.trim() === '' ? 0 : Number(raw);
        if (Number.isFinite(num)) records[stuId] = num;
      }
      return apiRequest<{ ok: boolean; savedCount: number }>('/school-savings/batch-day', {
        method: 'POST',
        body: JSON.stringify({
          grade_level: gradeLevel,
          room_number: roomNumber,
          date: activeDayObj.isoDate,
          records,
        }),
      });
    },
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['school-savings-monthly'] });
      await qc.invalidateQueries({ queryKey: ['school-savings-dashboard'] });
      showToast(
        `บันทึกการออมเงินวันที่ ${activeDay} ${formatThaiMonthKey(monthKey)} (${res.savedCount} รายการ) เรียบร้อย!`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกการออมไม่สำเร็จ'),
  });

  const dayDraftSum = useMemo(
    () =>
      Object.values(dayDraft).reduce((acc, v) => {
        const n = Number(v);
        return acc + (Number.isFinite(n) ? n : 0);
      }, 0),
    [dayDraft]
  );

  return (
    <div className="space-y-4 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* First-time / Persistent Homeroom Teacher Assignment Bar */}
      <HomeroomSetupBar
        onApplied={(g, r) => setSelectedClassKey(`${g}__${r}`)}
        onToast={showToast}
      />

      {/* Colorful Swiggy-Style Hero Header */}
      <div className="rounded-[28px] bg-gradient-to-br from-amber-500 via-[#FF5200] to-rose-600 text-white p-5 sm:p-6 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              งานธุรการชั้นเรียน · โครงการธนาคารโรงเรียน สพฐ. / ออมสิน · เชื่อมรายชื่อนักเรียนทั้งโรงเรียน
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
              <PiggyBank className="w-6 h-6 text-amber-200 shrink-0" />
              บันทึกการออมเงินนักเรียนประจำวัน &amp; รายงานรายเดือน (1 เดือน · A4 แนวนอน PDF)
            </h1>
            <p className="text-xs text-white/90">
              บันทึกยอดฝาก-ถอนรายวัน คำนวณยอดยกมาจากเดือนก่อนหน้าและยอดสะสมสุทธิอัตโนมัติ ส่งออกเป็นแบบบันทึก สพฐ. ครบวันที่ 1–31 ใน 1 แผ่นกระดาษ A4 แนวนอน
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAiScanOpen(true)}
              className="px-4 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-amber-300 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Camera className="w-4 h-4" /> สแกนภาพสมุดออมเงินรายเดือน (AI)
            </button>
            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              className="px-4 py-2.5 rounded-full bg-white text-orange-700 hover:bg-amber-50 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-4 h-4" /> ส่งออกตารางออมเงิน 1 เดือน (PDF A4 แนวนอน)
            </button>
            <button
              type="button"
              onClick={() => setExecReportOpen(true)}
              className="px-4 py-2.5 rounded-full bg-indigo-900 hover:bg-indigo-800 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-amber-300" /> รายงานสถิติ / เล่มรวมทั้งหมด
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => setViewMode('dashboard')}
            className={`px-4 py-2 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              viewMode === 'dashboard'
                ? 'bg-white text-slate-900 shadow-md'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4" /> แดชบอร์ดการออม &amp; สุ่มรางวัล Top 3
          </button>
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`px-4 py-2 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              viewMode === 'daily'
                ? 'bg-white text-slate-900 shadow-md'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
          >
            <Coins className="w-4 h-4" /> บันทึกออมเงินประจำวัน (จิ้มเหรียญเร็ว)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            className={`px-4 py-2 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              viewMode === 'matrix'
                ? 'bg-white text-slate-900 shadow-md'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
          >
            <Grid3X3 className="w-4 h-4" /> ตารางรายเดือนเต็ม (วันที่ 1–{data?.daysInMonth || 31})
          </button>
        </div>
      </div>

      {/* Controls Bar: Class Selector + Flexible Month/Year Picker */}
      <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600 dark:text-slate-300">ชั้นเรียน:</span>
            <select
              value={selectedClassKey}
              onChange={(e) => setSelectedClassKey(e.target.value)}
              className="rounded-xl border-2 border-orange-200 dark:border-orange-800 bg-orange-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-orange-800 dark:text-orange-200"
            >
              {(data?.availableClasses || []).map((c) => (
                <option
                  key={`${c.grade_level}__${c.room_number}`}
                  value={`${c.grade_level}__${c.room_number}`}
                >
                  ชั้น {formatGrade(c.grade_level, c.room_number)} ({c.student_count} คน)
                </option>
              ))}
            </select>
          </div>

          <ThaiMonthYearPicker monthKey={monthKey} onChange={setMonthKey} />
        </div>

        {/* Top 3 Savers Podium Strip */}
        {(data?.topSavers.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-700 dark:text-amber-300">
              <Award className="w-3.5 h-3.5" /> นักออมดีเด่น:
            </span>
            {data!.topSavers.map((s, idx) => (
              <span
                key={s.student_id}
                className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold text-[11px]"
              >
                {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'} {s.full_name.replace(/^เด็ก(ชาย|หญิง)/, '')} (
                {s.cumulative_total.toLocaleString('th-TH')}฿)
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 4 Colorful KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">ยอดออมเดือนนี้ (ชั้น {formatGrade(gradeLevel, roomNumber)})</div>
          <div className="text-2xl font-black mt-1">
            {(data?.summary.classMonthTotal ?? 0).toLocaleString('th-TH')} ฿
          </div>
          <div className="text-[11px] opacity-90 mt-0.5">{formatThaiMonthKey(monthKey)}</div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">ยอดสะสมสุทธิ (ชั้น {formatGrade(gradeLevel, roomNumber)})</div>
          <div className="text-2xl font-black mt-1">
            {(data?.summary.classCumulativeTotal ?? 0).toLocaleString('th-TH')} ฿
          </div>
          <div className="text-[11px] opacity-90 mt-0.5">
            ยอดยกมา {(data?.summary.classCarryForward ?? 0).toLocaleString('th-TH')} ฿
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">ยอดออมเดือนนี้ทั้งโรงเรียน</div>
          <div className="text-2xl font-black mt-1">
            {(data?.summary.schoolMonthTotal ?? 0).toLocaleString('th-TH')} ฿
          </div>
          <div className="text-[11px] opacity-90 mt-0.5">รวมทุกชั้น (อ.3–ม.3)</div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-pink-500 to-rose-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">ยอดเงินธนาคารโรงเรียนสะสมรวม</div>
          <div className="text-2xl font-black mt-1 flex items-center gap-1.5">
            <Wallet className="w-5 h-5" />
            {(data?.summary.schoolCumulativeTotal ?? 0).toLocaleString('th-TH')} ฿
          </div>
          <div className="text-[11px] opacity-90 mt-0.5">เริ่มสะสมตั้งแต่ พ.ย. 2569</div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* MODE 0: COLORFUL SAVINGS DASHBOARD + TOP 3 + LUCKY DRAW              */}
      {/* =================================================================== */}
      {viewMode === 'dashboard' && (
        <SavingsAnalyticsDashboard
          monthKey={monthKey}
          selectedGrade={gradeLevel}
          selectedRoom={roomNumber}
          availableClasses={data?.availableClasses || []}
          onSelectClass={(g, r) => setSelectedClassKey(`${g}__${r}`)}
          onOpenInfographicReport={(tpl) => {
            setPdfInitialTemplate(tpl || 'hadket_book');
            setPdfModalOpen(true);
          }}
          onToast={showToast}
        />
      )}

      {/* =================================================================== */}
      {/* MODE 1: FAST DAILY SAVINGS ENTRY (จิ้มเหรียญเร็วรายวัน)              */}
      {/* =================================================================== */}
      {viewMode === 'daily' && (
        <div className="space-y-3">
          {/* Day Picker Strip (1..daysInMonth, weekends disabled/grayed) */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-orange-600" />
                เลือกวันที่ออมเงินประจำเดือน {formatThaiMonthKey(monthKey)} (สีเทา = เสาร์-อาทิตย์):
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiScanOpen(true)}
                  className="px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Camera className="w-3.5 h-3.5" /> วิเคราะห์ภาพสมุดออมเงิน (AI)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, string> = {};
                    for (const r of data?.rows || []) next[r.student_id] = '10';
                    setDayDraft(next);
                  }}
                  className="px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 font-black cursor-pointer"
                >
                  + ออมทั้งห้องคนละ 10฿
                </button>
                <button
                  type="button"
                  disabled={saveDayMutation.isPending}
                  onClick={() => saveDayMutation.mutate()}
                  className="px-5 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {saveDayMutation.isPending
                      ? 'กำลังบันทึก...'
                      : `บันทึกวันที่ ${activeDay} (รวม ${dayDraftSum.toLocaleString('th-TH')}฿)`}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(data?.calendarDays || []).map((d) => {
                const hasMoney = (data?.dailyTotals?.[d.day] || 0) > 0;
                const isSelected = d.day === activeDay;
                return (
                  <button
                    key={d.day}
                    type="button"
                    disabled={d.isWeekend}
                    onClick={() => setActiveDay(d.day)}
                    className={`w-9 h-9 rounded-xl font-black text-xs flex flex-col items-center justify-center border transition ${
                      d.isWeekend
                        ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 border-slate-200 cursor-not-allowed'
                        : isSelected
                        ? 'bg-[#FF5200] text-white border-[#FF5200] shadow-md scale-105 cursor-pointer'
                        : hasMoney
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 cursor-pointer'
                        : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 hover:border-orange-400 cursor-pointer'
                    }`}
                  >
                    <span>{d.day}</span>
                    {hasMoney && !isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Student Coin-Chip Entry Rows */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 shadow-xs overflow-hidden">
            {(data?.rows || []).map((stu) => {
              const curVal = dayDraft[stu.student_id] ?? '';
              return (
                <div
                  key={stu.student_id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-orange-50/30 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-center gap-3 min-w-[220px]">
                    <span className="w-7 h-7 rounded-full bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-200 font-black flex items-center justify-center">
                      {stu.student_number}
                    </span>
                    <div>
                      <div className="font-black text-slate-900 dark:text-white">{stu.full_name}</div>
                      <div className="text-[10.5px] text-slate-500">
                        ยกมา {stu.carry_forward.toLocaleString('th-TH')}฿ · เดือนนี้{' '}
                        <b className="text-emerald-700">{stu.month_total.toLocaleString('th-TH')}฿</b> · สะสม{' '}
                        <b className="text-orange-700">{stu.cumulative_total.toLocaleString('th-TH')}฿</b>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[5, 10, 20, 50].map((coin) => (
                      <button
                        key={coin}
                        type="button"
                        onClick={() =>
                          setDayDraft((prev) => ({
                            ...prev,
                            [stu.student_id]: String((Number(prev[stu.student_id]) || 0) + coin),
                          }))
                        }
                        className="px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-[11px] cursor-pointer"
                      >
                        +{coin}฿
                      </button>
                    ))}
                    <input
                      type="number"
                      step="1"
                      value={curVal}
                      onChange={(e) =>
                        setDayDraft((prev) => ({ ...prev, [stu.student_id]: e.target.value }))
                      }
                      placeholder="0"
                      className="w-20 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-center font-mono font-black text-emerald-700 dark:text-emerald-300"
                    />
                    {curVal && (
                      <button
                        type="button"
                        onClick={() =>
                          setDayDraft((prev) => ({ ...prev, [stu.student_id]: '' }))
                        }
                        className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        ล้าง
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE 2: INLINE SPREADSHEET MONTHLY GRID (Tab/Enter · ยอดยกมาแก้ไขได้) */}
      {/* =================================================================== */}
      {viewMode === 'matrix' && (
        <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
          {/* Monthly Confirmation & Keyboard Navigation Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-black text-sm text-slate-900 dark:text-white">
                  ตารางบันทึกการออมเงินรายเดือนแบบกรอกตรง (ไม่ต้องเปิดป๊อปอัป) · ชั้น{' '}
                  {formatGrade(gradeLevel, roomNumber)} · {formatThaiMonthKey(monthKey)}
                </span>
                {data?.monthConfirmation ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[10.5px] font-black">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    ยืนยันยอดประจำเดือนแล้วโดย {data.monthConfirmation.confirmed_by}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10.5px] font-black">
                    รอการกดยืนยันยอดประจำเดือน
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                พิมพ์ตัวเลขในช่อง <b>“ยอดยกมา”</b> และวันที่ <b>1–{data?.daysInMonth || 31}</b> ได้โดยตรง · กด{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-700 dark:text-slate-200">
                  Tab
                </kbd>{' '}
                เพื่อไปช่องขวา · กด{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-700 dark:text-slate-200">
                  Enter
                </kbd>{' '}
                เพื่อเลื่อนอัตโนมัติ (ใส่ 0 หรือลบว่างเพื่อล้าง · ติดลบ = ถอนเงิน)
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Enter Key Direction Selector */}
              <div className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 p-0.5 text-[10.5px] font-black">
                <button
                  type="button"
                  onClick={() => setEnterDirection('down')}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                    enterDirection === 'down'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Enter ↓ คนถัดไป
                </button>
                <button
                  type="button"
                  onClick={() => setEnterDirection('right')}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                    enterDirection === 'right'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Enter → วันถัดไป
                </button>
              </div>

              <button
                type="button"
                onClick={() => setAiScanOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" /> สแกนสมุดเติมอัตโนมัติ (AI)
              </button>

              {!matrixUnlocked ? (
                <button
                  type="button"
                  onClick={() => setMatrixUnlocked(true)}
                  className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> แก้ไขยอดประจำเดือน {formatThaiMonthKey(monthKey)}
                </button>
              ) : (
                <>
                  {matrixChanges.totalChanged > 0 && (
                    <button
                      type="button"
                      onClick={resetMatrixDraft}
                      className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> คืนค่า
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saveMonthlyGridMutation.isPending}
                    onClick={() => saveMonthlyGridMutation.mutate()}
                    className="px-4 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {saveMonthlyGridMutation.isPending
                        ? 'กำลังบันทึก...'
                        : data?.monthConfirmation
                        ? `บันทึกยืนยันการแก้ไข${matrixChanges.totalChanged > 0 ? ` (${matrixChanges.totalChanged} ช่อง)` : ''}`
                        : `บันทึกยืนยันยอดประจำเดือน${matrixChanges.totalChanged > 0 ? ` (${matrixChanges.totalChanged} ช่อง)` : ''}`}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {!matrixUnlocked && (
            <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900 dark:text-emerald-200">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                เดือน {formatThaiMonthKey(monthKey)} ยืนยันยอดแล้ว (ป้องกันการเผลอพิมพ์ทับ) — หากต้องการแก้ไขยอดยกมาหรือยอดรายวัน ให้กดปุ่ม “แก้ไขยอดประจำเดือน” ด้านบน
              </span>
              <button
                type="button"
                onClick={() => setMatrixUnlocked(true)}
                className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
              >
                ปลดล็อกแก้ไข
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table
              ref={matrixTableRef}
              className="w-full min-w-[1180px] border-collapse text-[11px]"
            >
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-1 w-8 text-center">
                    ที่
                  </th>
                  <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-2 min-w-[175px] text-left sticky left-0 bg-slate-100 dark:bg-slate-800 z-10">
                    ชื่อ - สกุล
                  </th>
                  <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-1 text-center w-20 bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200">
                    ยอดยกมา
                    <div className="text-[9px] font-bold opacity-80">(แก้ไขได้)</div>
                  </th>
                  {(data?.calendarDays || []).map((d) => (
                    <th
                      key={d.day}
                      className={`border border-slate-300 dark:border-slate-700 py-1 text-center ${
                        d.isWeekend
                          ? 'w-5 bg-slate-200 dark:bg-slate-700 text-slate-400 text-[10px]'
                          : 'w-11'
                      }`}
                    >
                      {d.day}
                    </th>
                  ))}
                  <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-1.5 text-right w-16 bg-amber-50 dark:bg-amber-950/40">
                    เดือนนี้
                  </th>
                  <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-1.5 text-right w-20 bg-emerald-50 dark:bg-emerald-950/40">
                    สะสมสุทธิ
                  </th>
                </tr>
              </thead>
              <tbody>
                {(data?.rows || []).map((stu, rowIdx) => {
                  const carryVal = carryDraft[stu.student_id] ?? '';
                  const carryNum = carryVal.trim() === '' ? 0 : Number(carryVal) || 0;
                  const carryDirty = Math.abs(carryNum - (stu.carry_forward || 0)) > 0.001;
                  const rowLive = liveMatrixTotals.perStudent[stu.student_id] || {
                    carry: stu.carry_forward,
                    month: stu.month_total,
                    cum: stu.cumulative_total,
                  };
                  let weekdayColCounter = 0;

                  return (
                    <tr
                      key={stu.student_id}
                      className="hover:bg-orange-50/25 dark:hover:bg-slate-800/40"
                    >
                      <td className="border border-slate-200 dark:border-slate-800 text-center font-bold">
                        {stu.student_number}
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-2 py-1 font-bold whitespace-nowrap sticky left-0 bg-white dark:bg-slate-900 z-10">
                        <div className="flex items-center gap-1.5">
                          {stu.photo_url ? (
                            <img
                              src={stu.photo_url}
                              alt={stu.full_name}
                              className="w-5 h-5 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : null}
                          <span className="truncate max-w-[155px]">{stu.full_name}</span>
                        </div>
                      </td>

                      {/* Editable Brought-Forward ("ยอดยกมา") Inline Input (colIdx = 0) */}
                      <td
                        className={`border border-slate-200 dark:border-slate-800 p-0.5 ${
                          carryDirty
                            ? 'bg-amber-100/80 dark:bg-amber-950/50'
                            : 'bg-sky-50/40 dark:bg-sky-950/20'
                        }`}
                      >
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!matrixUnlocked}
                          data-sav-row={rowIdx}
                          data-sav-col={0}
                          aria-label={`ยอดยกมา ${stu.full_name}`}
                          value={carryVal}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[^0-9.-]/g, '');
                            setCarryDraft((prev) => ({ ...prev, [stu.student_id]: cleaned }));
                          }}
                          onKeyDown={(e) => handleMatrixKeyDown(e, rowIdx, 0)}
                          placeholder="0"
                          className={`w-full px-1 py-1 text-right font-mono font-black text-[11px] rounded bg-transparent focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-950 disabled:cursor-not-allowed ${
                            carryDirty
                              ? 'text-amber-900 dark:text-amber-200'
                              : 'text-sky-800 dark:text-sky-200'
                          }`}
                        />
                      </td>

                      {(data?.calendarDays || []).map((d) => {
                        if (d.isWeekend) {
                          return (
                            <td
                              key={d.day}
                              className="border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70"
                            />
                          );
                        }
                        weekdayColCounter += 1;
                        const thisColIdx = weekdayColCounter;
                        const cellKey = `${stu.student_id}::${d.day}`;
                        const rawVal = matrixDraft[cellKey] ?? '';
                        const numVal = rawVal.trim() === '' ? 0 : Number(rawVal) || 0;
                        const origVal = stu.daily[d.day] || 0;
                        const isDirty = Math.abs(numVal - origVal) > 0.001;

                        return (
                          <td
                            key={d.day}
                            className={`border border-slate-200 dark:border-slate-800 p-0.5 ${
                              isDirty
                                ? 'bg-amber-100/90 dark:bg-amber-950/50'
                                : numVal > 0
                                ? 'bg-emerald-50/45 dark:bg-emerald-950/20'
                                : numVal < 0
                                ? 'bg-rose-50/50 dark:bg-rose-950/20'
                                : ''
                            }`}
                          >
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={!matrixUnlocked}
                              data-sav-row={rowIdx}
                              data-sav-col={thisColIdx}
                              aria-label={`${stu.full_name} วันที่ ${d.day}`}
                              value={rawVal}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[^0-9.-]/g, '');
                                setMatrixDraft((prev) => ({ ...prev, [cellKey]: cleaned }));
                              }}
                              onKeyDown={(e) => handleMatrixKeyDown(e, rowIdx, thisColIdx)}
                              placeholder=""
                              className={`w-full px-0.5 py-1 text-center font-mono text-[11px] rounded bg-transparent focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white dark:focus:bg-slate-950 disabled:cursor-not-allowed ${
                                numVal > 0
                                  ? 'text-emerald-700 dark:text-emerald-300 font-black'
                                  : numVal < 0
                                  ? 'text-rose-700 dark:text-rose-300 font-black'
                                  : 'text-slate-700 dark:text-slate-200'
                              }`}
                            />
                          </td>
                        );
                      })}

                      <td className="border border-slate-200 dark:border-slate-800 px-1.5 text-right font-mono font-black bg-amber-50/50 dark:bg-amber-950/20">
                        {rowLive.month.toLocaleString('th-TH')}
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-1.5 text-right font-mono font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20">
                        {rowLive.cum.toLocaleString('th-TH')}
                      </td>
                    </tr>
                  );
                })}

                {/* Live Summary Footer Row */}
                <tr className="bg-slate-100 dark:bg-slate-800/90 font-black">
                  <td
                    colSpan={2}
                    className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-right sticky left-0 bg-slate-100 dark:bg-slate-800 z-10"
                  >
                    รวมทั้งชั้น ({data?.rows.length || 0} คน)
                  </td>
                  <td className="border border-slate-300 dark:border-slate-700 px-1.5 py-1.5 text-right font-mono text-sky-800 dark:text-sky-200">
                    {liveMatrixTotals.totalCarry.toLocaleString('th-TH')}
                  </td>
                  {(data?.calendarDays || []).map((d) =>
                    d.isWeekend ? (
                      <td
                        key={`ft-${d.day}`}
                        className="border border-slate-300 dark:border-slate-700 bg-slate-200 dark:bg-slate-700"
                      />
                    ) : (
                      <td
                        key={`ft-${d.day}`}
                        className="border border-slate-300 dark:border-slate-700 px-0.5 py-1.5 text-center font-mono text-[10px] text-slate-700 dark:text-slate-200"
                      >
                        {liveMatrixTotals.perDay[d.day] ? liveMatrixTotals.perDay[d.day] : ''}
                      </td>
                    )
                  )}
                  <td className="border border-slate-300 dark:border-slate-700 px-1.5 py-1.5 text-right font-mono text-amber-800 dark:text-amber-200 bg-amber-100/60 dark:bg-amber-950/40">
                    {liveMatrixTotals.totalMonth.toLocaleString('th-TH')}
                  </td>
                  <td className="border border-slate-300 dark:border-slate-700 px-1.5 py-1.5 text-right font-mono text-emerald-800 dark:text-emerald-200 bg-emerald-100/60 dark:bg-emerald-950/40">
                    {liveMatrixTotals.totalCum.toLocaleString('th-TH')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Bottom Sticky Confirm Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              ยอดรวมในตารางปัจจุบัน: ยกมา{' '}
              <b className="text-sky-700">{liveMatrixTotals.totalCarry.toLocaleString('th-TH')} ฿</b> · ฝากเดือนนี้{' '}
              <b className="text-amber-700">{liveMatrixTotals.totalMonth.toLocaleString('th-TH')} ฿</b> · สะสมสุทธิ{' '}
              <b className="text-emerald-700">{liveMatrixTotals.totalCum.toLocaleString('th-TH')} ฿</b>
            </div>
            {matrixUnlocked && (
              <button
                type="button"
                disabled={saveMonthlyGridMutation.isPending}
                onClick={() => saveMonthlyGridMutation.mutate()}
                className="px-5 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saveMonthlyGridMutation.isPending
                    ? 'กำลังบันทึก...'
                    : `บันทึกยืนยันยอดประจำเดือน ${formatThaiMonthKey(monthKey)}`}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 5-Template A4 Savings Report & Bound Book Studio Modal (Monthly / Full Book+Cover / Comparison / Portrait Infographic + QR Share) */}
      <SavingsReportStudioModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        initialTemplate={pdfInitialTemplate}
        monthKey={monthKey}
        gradeLevel={gradeLevel}
        roomNumber={showRoomNumber ? roomNumber : ''}
        teacherName={
          (data?.homeroomTeachers || [])
            .map((t) => t.fullName.trim())
            .filter(Boolean)
            .join(', ') ||
          user?.fullName ||
          'ครูประจำชั้น'
        }
        homeroomTeachers={data?.homeroomTeachers}
        schoolName="โรงเรียนบ้านหาดเค็ด"
        affiliation="สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1"
        calendarDays={data?.calendarDays || []}
        rows={data?.rows || []}
        dailyTotals={data?.dailyTotals || {}}
        classCarryForward={data?.summary.classCarryForward || 0}
        classMonthTotal={data?.summary.classMonthTotal || 0}
        classCumulativeTotal={data?.summary.classCumulativeTotal || 0}
        onToast={showToast}
      />

      <NotebookImageAnalyzerModal
        open={aiScanOpen}
        onClose={() => setAiScanOpen(false)}
        mode="savings"
        monthKey={monthKey}
        gradeLevel={gradeLevel}
        roomNumber={roomNumber}
        gradeLabel={formatGrade(gradeLevel, roomNumber)}
        defaultDay={activeDay}
        availableClasses={data?.availableClasses}
        onMonthChange={setMonthKey}
        onGradeChange={(nextG, nextR) => setSelectedClassKey(`${nextG}__${nextR || '1'}`)}
        onSaved={(msg) => {
          showToast(msg);
          void qc.invalidateQueries({ queryKey: ['school-savings-monthly'] });
          void qc.invalidateQueries({ queryKey: ['school-savings-dashboard'] });
        }}
      />

      <ExecutiveAnalyticsReportStudioModal
        open={execReportOpen}
        onClose={() => setExecReportOpen(false)}
        initialMode="WITH_MONTHLY"
        initialFocusSection="savings"
        initialMonthKey={monthKey}
        onToast={showToast}
      />
    </div>
  );
};
