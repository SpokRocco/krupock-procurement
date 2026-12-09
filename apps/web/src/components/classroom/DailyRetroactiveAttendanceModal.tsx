import React, { useEffect, useMemo, useState } from 'react';
import type { AttendancePenCode } from '@obec/shared';
import {
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  History,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { AcademicDocumentDto } from '../../lib/apiClient';

interface DailyRetroactiveAttendanceModalProps {
  open: boolean;
  doc: AcademicDocumentDto | null;
  isSaving?: boolean;
  defaultDaysOfWeek?: number[];
  initialDate?: string | null;
  onClose: () => void;
  onSaveDay: (date: string, hours: number, marks: Record<string, AttendancePenCode>) => void;
  onDeleteDay?: (date: string) => void;
  onAutoGenerate?: (payload: {
    startDate: string;
    endDate: string;
    daysOfWeek: number[];
    hoursPerSession: number;
  }) => void;
  onOpenWeeklyPen?: () => void;
}

const STATUS_OPTIONS: Array<{
  code: AttendancePenCode;
  symbol: string;
  label: string;
  activeCls: string;
  idleCls: string;
}> = [
  {
    code: 'PRESENT',
    symbol: '✓',
    label: 'มา',
    activeCls: 'bg-emerald-600 text-white border-emerald-700 shadow-xs',
    idleCls: 'bg-white dark:bg-slate-900 text-emerald-700 border-emerald-200 hover:bg-emerald-50',
  },
  {
    code: 'LATE',
    symbol: 'ส',
    label: 'สาย',
    activeCls: 'bg-amber-500 text-white border-amber-600 shadow-xs',
    idleCls: 'bg-white dark:bg-slate-900 text-amber-700 border-amber-200 hover:bg-amber-50',
  },
  {
    code: 'SICK',
    symbol: 'ป',
    label: 'ป่วย',
    activeCls: 'bg-purple-600 text-white border-purple-700 shadow-xs',
    idleCls: 'bg-white dark:bg-slate-900 text-purple-700 border-purple-200 hover:bg-purple-50',
  },
  {
    code: 'PERSONAL',
    symbol: 'ล',
    label: 'ลากิจ',
    activeCls: 'bg-orange-500 text-white border-orange-600 shadow-xs',
    idleCls: 'bg-white dark:bg-slate-900 text-orange-700 border-orange-200 hover:bg-orange-50',
  },
  {
    code: 'ABSENT',
    symbol: 'ข',
    label: 'ขาด',
    activeCls: 'bg-rose-600 text-white border-rose-700 shadow-xs',
    idleCls: 'bg-white dark:bg-slate-900 text-rose-700 border-rose-200 hover:bg-rose-50',
  },
];

function formatThaiShortDate(iso: string): string {
  const months = [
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
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${months[d.getMonth()]} ${(d.getFullYear() + 543) % 100}`;
}

export const DailyRetroactiveAttendanceModal: React.FC<DailyRetroactiveAttendanceModalProps> = ({
  open,
  doc,
  isSaving,
  defaultDaysOfWeek,
  initialDate,
  onClose,
  onSaveDay,
  onDeleteDay,
  onAutoGenerate,
  onOpenWeeklyPen,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [hours, setHours] = useState(1);
  const [marks, setMarks] = useState<Record<string, AttendancePenCode>>({});

  // Auto-generate from timetable panel state
  const [autoOpen, setAutoOpen] = useState(false);
  const [autoStartDate, setAutoStartDate] = useState('2026-05-18');
  const [autoEndDate, setAutoEndDate] = useState('2026-09-30');
  const [autoDays, setAutoDays] = useState<number[]>([3]);
  const [autoHours, setAutoHours] = useState(1);

  useEffect(() => {
    if (open && defaultDaysOfWeek && defaultDaysOfWeek.length > 0) {
      setAutoDays(defaultDaysOfWeek);
    }
  }, [open, defaultDaysOfWeek]);

  useEffect(() => {
    if (open && initialDate) {
      setSelectedDate(initialDate);
    } else if (open && !initialDate) {
      setSelectedDate(todayIso);
    }
  }, [open, initialDate, todayIso]);

  // Load saved marks whenever selectedDate or doc changes (supports retroactive editing!)
  useEffect(() => {
    if (!open || !doc) return;
    const existing = doc.attendance_sessions.find((s) => s.date === selectedDate);
    if (existing) {
      setHours(existing.hours || 1);
      const next: Record<string, AttendancePenCode> = {};
      for (const stu of doc.students) {
        next[stu.id] = existing.marks[stu.id] || 'PRESENT';
      }
      setMarks(next);
    } else {
      setHours(1);
      const next: Record<string, AttendancePenCode> = {};
      for (const stu of doc.students) {
        next[stu.id] = 'PRESENT';
      }
      setMarks(next);
    }
  }, [open, doc, selectedDate]);

  if (!open || !doc) return null;

  const existingSession = doc.attendance_sessions.find((s) => s.date === selectedDate);
  const sortedSessions = [...doc.attendance_sessions].sort((a, b) => b.date.localeCompare(a.date));

  const counts = {
    PRESENT: 0,
    LATE: 0,
    SICK: 0,
    PERSONAL: 0,
    ABSENT: 0,
  };
  for (const stu of doc.students) {
    const code = marks[stu.id] || 'PRESENT';
    counts[code] += 1;
  }

  const setAllMarks = (code: AttendancePenCode) => {
    const next: Record<string, AttendancePenCode> = {};
    for (const stu of doc.students) next[stu.id] = code;
    setMarks(next);
  };

  const shiftDate = (deltaDays: number) => {
    const d = new Date(`${todayIso}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col animate-popup-spring text-xs"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-emerald-100 flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>เช็คชื่อรายวัน &amp; เช็คชื่อย้อนหลัง · เชื่อมเล่ม ปพ.5 อัตโนมัติ</span>
            </div>
            <h3 className="text-sm sm:text-base font-black truncate">
              {doc.subject_name} ({doc.subject_code || 'รายวิชา'}) · ชั้น {doc.grade_level}/{doc.room_number}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onAutoGenerate && (
              <button
                type="button"
                onClick={() => setAutoOpen((v) => !v)}
                className={`px-3 py-1.5 rounded-full font-extrabold inline-flex items-center gap-1 cursor-pointer transition ${
                  autoOpen
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" /> เช็คชื่ออัตโนมัติตามตารางสอน
              </button>
            )}
            {onOpenWeeklyPen && (
              <button
                type="button"
                onClick={onOpenWeeklyPen}
                className="px-3 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white font-extrabold cursor-pointer"
              >
                ปากการายสัปดาห์
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Auto-Generate Attendance Sessions Matching Timetable Drawer */}
        {autoOpen && onAutoGenerate && (
          <div className="px-5 py-3 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900 space-y-2.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600" />
                สร้างวันเช็คชื่ออัตโนมัติตามตารางสอนลงสมุด ปพ.5 (ไม่ทับวันที่เคยแก้ไขย้อนหลังไว้)
              </div>
              <div className="flex items-center gap-1">
                {[
                  { d: 1, lbl: 'จ' },
                  { d: 2, lbl: 'อ' },
                  { d: 3, lbl: 'พ' },
                  { d: 4, lbl: 'พฤ' },
                  { d: 5, lbl: 'ศ' },
                ].map((dayObj) => {
                  const active = autoDays.includes(dayObj.d);
                  return (
                    <button
                      key={dayObj.d}
                      type="button"
                      onClick={() =>
                        setAutoDays((prev) =>
                          prev.includes(dayObj.d)
                            ? prev.filter((x) => x !== dayObj.d)
                            : [...prev, dayObj.d].sort()
                        )
                      }
                      className={`w-7 h-7 rounded-full font-black cursor-pointer transition ${
                        active
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 border border-amber-300 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {dayObj.lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-amber-300 rounded-xl px-2.5 py-1 font-bold">
                  <span>เริ่ม:</span>
                  <input
                    type="date"
                    value={autoStartDate}
                    onChange={(e) => setAutoStartDate(e.target.value)}
                    className="bg-transparent font-mono outline-none"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-amber-300 rounded-xl px-2.5 py-1 font-bold">
                  <span>ถึง:</span>
                  <input
                    type="date"
                    value={autoEndDate}
                    onChange={(e) => setAutoEndDate(e.target.value)}
                    className="bg-transparent font-mono outline-none"
                  />
                </label>
                <select
                  value={autoHours}
                  onChange={(e) => setAutoHours(Number(e.target.value) || 1)}
                  className="rounded-xl border border-amber-300 bg-white dark:bg-slate-900 px-2.5 py-1 font-bold"
                >
                  <option value={1}>1 ชม./คาบ</option>
                  <option value={2}>2 ชม./คาบ</option>
                </select>
              </div>

              <button
                type="button"
                disabled={isSaving || autoDays.length === 0}
                onClick={() =>
                  onAutoGenerate({
                    startDate: autoStartDate,
                    endDate: autoEndDate,
                    daysOfWeek: autoDays,
                    hoursPerSession: autoHours,
                  })
                }
                className="px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 text-white font-black shadow-sm cursor-pointer disabled:opacity-50"
              >
                ⚡ สร้างวันเช็คชื่ออัตโนมัติลง ปพ.5
              </button>
            </div>
          </div>
        )}

        {/* Date Picker + Retroactive Quick Selectors */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border-2 border-emerald-400 rounded-xl px-3 py-1.5 font-extrabold">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <span>วันที่สอน:</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent font-mono font-bold outline-none cursor-pointer"
                />
              </label>

              <label className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 font-bold">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>จำนวนชม.:</span>
                <select
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value) || 1)}
                  className="bg-transparent font-extrabold outline-none"
                >
                  <option value={1}>1 ชม.</option>
                  <option value={2}>2 ชม.</option>
                  <option value={3}>3 ชม.</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() => shiftDate(0)}
                className="px-2.5 py-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-bold cursor-pointer"
              >
                วันนี้
              </button>
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                className="px-2.5 py-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                เมื่อวาน
              </button>
              <button
                type="button"
                onClick={() => shiftDate(-7)}
                className="px-2.5 py-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                สัปดาห์ที่แล้ว
              </button>
            </div>

            <div className="flex items-center gap-2">
              {existingSession ? (
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-extrabold text-[11px]">
                  กำลังแก้ไขข้อมูลย้อนหลัง ({formatThaiShortDate(selectedDate)})
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">
                  เปิดคาบเช็คชื่อใหม่ ({formatThaiShortDate(selectedDate)})
                </span>
              )}
              {existingSession && onDeleteDay && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`ลบประวัติเช็คชื่อวันที่ ${formatThaiShortDate(selectedDate)} หรือไม่?`)) {
                      onDeleteDay(selectedDate);
                    }
                  }}
                  className="p-1.5 rounded-full border border-rose-300 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="ลบวันเช็คชื่อนี้"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Recorded Sessions History Chips (Click any date to jump & edit retroactively!) */}
          {sortedSessions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0">
                <History className="w-3.5 h-3.5" /> ประวัติที่บันทึกแล้ว ({sortedSessions.length} คาบ):
              </span>
              {sortedSessions.slice(0, 14).map((sess) => (
                <button
                  key={sess.date}
                  type="button"
                  onClick={() => setSelectedDate(sess.date)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 cursor-pointer transition ${
                    sess.date === selectedDate
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
                  }`}
                >
                  {formatThaiShortDate(sess.date)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Live Count & Mark All Present Bar */}
        <div className="px-5 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-bold">
            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <Users className="w-3.5 h-3.5" /> ทั้งหมด {doc.students.length} คน:
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              ✓ มา {counts.PRESENT}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
              ส สาย {counts.LATE}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
              ป ป่วย {counts.SICK}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
              ล ลา {counts.PERSONAL}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
              ข ขาด {counts.ABSENT}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setAllMarks('PRESENT')}
            className="px-3.5 py-1.5 rounded-full border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-emerald-100"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> ✓ มาครบทุกคน
          </button>
        </div>

        {/* Student Checklist */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {doc.students.length === 0 ? (
            <div className="py-10 text-center text-slate-500 font-bold">
              ยังไม่มีรายชื่อนักเรียนในวิชานี้ — กรุณานำเข้านักเรียนที่แท็บ &quot;ฐานข้อมูลนักเรียนทั้งโรงเรียน&quot; แล้วกดซิงค์เข้า ปพ.5
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {doc.students.map((stu) => {
                const current = marks[stu.id] || 'PRESENT';
                return (
                  <div
                    key={stu.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 rounded-xl"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black flex items-center justify-center shrink-0">
                        {stu.no}
                      </span>
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900 dark:text-white truncate">
                          {stu.fullName}
                        </div>
                        <div className="text-[10.5px] text-slate-400 font-mono">
                          รหัส {stu.studentCode || '-'} · สะสม {stu.attendedHours}/{doc.total_hours} ชม.
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {STATUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setMarks((prev) => ({ ...prev, [stu.id]: opt.code }))}
                          className={`px-2.5 py-1.5 rounded-full border font-extrabold cursor-pointer transition ${
                            current === opt.code ? opt.activeCls : opt.idleCls
                          }`}
                        >
                          {opt.symbol} {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Save Bar */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500">
            บันทึกแล้วระบบจะคำนวณชั่วโมงเรียนรวม ร้อยละเวลาเรียน และสถานะ มส (&lt;80%) ใน ปพ.5 ให้อัตโนมัติ
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
            <button
              type="button"
              disabled={isSaving || doc.students.length === 0}
              onClick={() => onSaveDay(selectedDate, hours, marks)}
              className="px-5 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSaving
                  ? 'กำลังบันทึก...'
                  : `บันทึกเช็คชื่อ (${formatThaiShortDate(selectedDate)})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
