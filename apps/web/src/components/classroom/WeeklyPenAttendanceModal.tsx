import React, { useMemo, useState } from 'react';
import type { AttendancePenCode } from '@obec/shared';
import { Check, ChevronLeft, ChevronRight, PenLine } from 'lucide-react';
import type { AcademicDocumentDto } from '../../lib/apiClient';

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const WEEKDAY_NAMES = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์'];

const PEN_TOOLS: Array<{
  code: AttendancePenCode;
  label: string;
  shortMark: string;
  activeCls: string;
  outlineCls: string;
  cellCls: string;
}> = [
  {
    code: 'ABSENT',
    label: 'ขาด',
    shortMark: 'ขาด',
    activeCls: 'bg-rose-600 text-white border-rose-600 shadow-sm',
    outlineCls: 'border-rose-400 text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30',
    cellCls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200 font-extrabold',
  },
  {
    code: 'PERSONAL',
    label: 'ลากิจ',
    shortMark: 'ลา',
    activeCls: 'bg-orange-500 text-white border-orange-500 shadow-sm',
    outlineCls: 'border-orange-400 text-orange-700 dark:text-orange-300 bg-orange-50/70 dark:bg-orange-950/30',
    cellCls: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-200 font-extrabold',
  },
  {
    code: 'SICK',
    label: 'ป่วย',
    shortMark: 'ป่วย',
    activeCls: 'bg-purple-600 text-white border-purple-600 shadow-sm',
    outlineCls: 'border-purple-400 text-purple-700 dark:text-purple-300 bg-purple-50/70 dark:bg-purple-950/30',
    cellCls: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-200 font-extrabold',
  },
  {
    code: 'LATE',
    label: 'สาย',
    shortMark: 'สาย',
    activeCls: 'bg-amber-500 text-white border-amber-500 shadow-sm',
    outlineCls: 'border-amber-400 text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30',
    cellCls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 font-extrabold',
  },
  {
    code: 'PRESENT',
    label: '✓ มา (ยางลบ)',
    shortMark: '✓',
    activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    outlineCls: 'border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30',
    cellCls: 'text-emerald-600 dark:text-emerald-400 font-bold',
  },
];

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface WeeklyPenAttendanceModalProps {
  open: boolean;
  doc: AcademicDocumentDto;
  isSaving?: boolean;
  onClose: () => void;
  onMarkCell: (date: string, studentId: string, mark: AttendancePenCode) => void;
  onMarkAllPresent: (date: string) => void;
}

export const WeeklyPenAttendanceModal: React.FC<WeeklyPenAttendanceModalProps> = ({
  open,
  doc,
  isSaving = false,
  onClose,
  onMarkCell,
  onMarkAllPresent,
}) => {
  const initialMonday = useMemo(() => {
    const latest = doc.attendance_sessions?.[doc.attendance_sessions.length - 1]?.date;
    if (latest) {
      const parsed = new Date(`${latest}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) return getMondayOfWeek(parsed);
    }
    return getMondayOfWeek(new Date());
  }, [doc.attendance_sessions]);

  const [weekStart, setWeekStart] = useState<Date>(initialMonday);
  const [selectedPen, setSelectedPen] = useState<AttendancePenCode>('ABSENT');

  const weekDays = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      return {
        iso: toIsoDate(d),
        dayName: WEEKDAY_NAMES[i],
        shortDate: `${d.getDate()} ${THAI_MONTHS_SHORT[d.getMonth()]}`,
        yearBe: d.getFullYear() + 543,
      };
    });
  }, [weekStart]);

  const sessionMap = useMemo(() => {
    const map = new Map<string, Record<string, AttendancePenCode>>();
    for (const s of doc.attendance_sessions || []) {
      map.set(s.date, s.marks || {});
    }
    return map;
  }, [doc.attendance_sessions]);

  if (!open) return null;

  const shiftWeek = (deltaDays: number) => {
    const next = new Date(weekStart);
    next.setDate(weekStart.getDate() + deltaDays);
    setWeekStart(next);
  };

  const rangeLabel = `${weekDays[0].shortDate} - ${weekDays[4].shortDate} ${weekDays[4].yearBe}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring my-auto"
      >
        {/* Top Week Navigation Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              ตารางเช็คชื่อรายสัปดาห์
            </h2>

            <button
              type="button"
              onClick={() => shiftWeek(-7)}
              className="px-3 py-1.5 rounded-full border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold inline-flex items-center gap-1 hover:bg-indigo-50 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> สัปดาห์ก่อน
            </button>

            <span className="px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 text-xs font-black tabular-nums">
              {rangeLabel}
            </span>

            <button
              type="button"
              onClick={() => shiftWeek(7)}
              className="px-3 py-1.5 rounded-full border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold inline-flex items-center gap-1 hover:bg-indigo-50 cursor-pointer"
            >
              สัปดาห์ถัดไป <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {isSaving && (
              <span className="text-[11px] font-bold text-emerald-600 animate-pulse">
                กำลังบันทึกอัตโนมัติ...
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Check className="w-4 h-4" /> เสร็จสิ้น
          </button>
        </div>

        {/* Pen Tool Palette */}
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-700 dark:text-slate-200 mr-1">
            <PenLine className="w-4 h-4 text-indigo-600" /> เลือกปากกา แล้วจิ้มช่อง:
          </span>

          {PEN_TOOLS.map((pen) => {
            const active = selectedPen === pen.code;
            return (
              <button
                key={pen.code}
                type="button"
                onClick={() => setSelectedPen(pen.code)}
                className={`px-3.5 py-1.5 rounded-full border-2 text-xs font-extrabold cursor-pointer transition ${
                  active ? pen.activeCls : pen.outlineCls
                }`}
              >
                {pen.label}
              </button>
            );
          })}

          <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-auto">
            บันทึกอัตโนมัติทุกจิ้ม · จิ้มช่องของวันที่ยังไม่เปิด ระบบเปิดวันให้เอง (ทุกคนมา)
          </span>
        </div>

        {/* Weekly Mon-Fri Student Grid */}
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-extrabold text-slate-700 dark:text-slate-200 min-w-[200px]">
                  ชื่อ - สกุล ({doc.students.length} คน)
                </th>
                {weekDays.map((day) => {
                  const isOpened = sessionMap.has(day.iso);
                  return (
                    <th key={day.iso} className="px-2 py-2.5 text-center min-w-[115px]">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {day.dayName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-semibold mb-1.5">
                        {day.shortDate}
                      </div>
                      <button
                        type="button"
                        onClick={() => onMarkAllPresent(day.iso)}
                        className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold cursor-pointer transition ${
                          isOpened
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-900 hover:bg-emerald-50'
                        }`}
                      >
                        ✓ มาครบ
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {doc.students.map((stu) => (
                <tr key={stu.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    <span className="text-slate-400 font-mono mr-2">{stu.no}.</span>
                    {stu.fullName}
                  </td>
                  {weekDays.map((day) => {
                    const dayMarks = sessionMap.get(day.iso);
                    const mark = dayMarks ? dayMarks[stu.id] || 'PRESENT' : null;
                    const penMeta = mark ? PEN_TOOLS.find((p) => p.code === mark) : null;
                    return (
                      <td key={`${stu.id}-${day.iso}`} className="p-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => onMarkCell(day.iso, stu.id, selectedPen)}
                          className={`w-full h-9 rounded-xl border border-transparent hover:border-indigo-300 transition flex items-center justify-center cursor-pointer ${
                            penMeta
                              ? penMeta.cellCls
                              : 'text-slate-300 dark:text-slate-700 hover:bg-indigo-50/60 dark:hover:bg-slate-800'
                          }`}
                          title={`จิ้มเพื่อบันทึก "${PEN_TOOLS.find((p) => p.code === selectedPen)?.label}" ให้ ${stu.fullName} วันที่ ${day.shortDate}`}
                        >
                          {penMeta ? penMeta.shortMark : '·'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
