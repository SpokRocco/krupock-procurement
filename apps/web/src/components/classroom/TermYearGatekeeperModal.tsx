import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  FolderOpen,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';

export interface TermOptionSummary {
  academic_year: string;
  semester: string;
  count: number;
  countUnit: string; // e.g. 'เล่ม' or 'คาบ'
  subtitle?: string;
}

interface TermYearGatekeeperModalProps {
  open: boolean;
  section: 'pp5' | 'timetable';
  currentYear: string;
  currentSemester: string;
  terms: TermOptionSummary[];
  /** Allows closing without changing if already selected once */
  canDismiss?: boolean;
  /** Optional button to allow viewing all years combined (for archive search) */
  allowViewAll?: boolean;
  totalAllCount?: number;
  onSelectTerm: (year: string, semester: string) => void;
  onSelectAll?: () => void;
  onSwitchSection?: () => void;
  onClose?: () => void;
}

const DEFAULT_YEARS = ['2569', '2570', '2568'];

export const TermYearGatekeeperModal: React.FC<TermYearGatekeeperModalProps> = ({
  open,
  section,
  currentYear,
  currentSemester,
  terms,
  canDismiss = false,
  allowViewAll = false,
  totalAllCount = 0,
  onSelectTerm,
  onSelectAll,
  onSwitchSection,
  onClose,
}) => {
  const [customYear, setCustomYear] = useState(
    currentYear && currentYear !== 'ALL' ? currentYear : '2569'
  );
  const [customSem, setCustomSem] = useState<'1' | '2'>(
    currentSemester === '2' ? '2' : '1'
  );

  const groupedYears = useMemo(() => {
    const yearSet = new Set<string>(DEFAULT_YEARS);
    for (const t of terms) {
      if (t.academic_year) yearSet.add(t.academic_year);
    }
    const years = Array.from(yearSet).sort((a, b) => b.localeCompare(a));
    return years.map((yr) => {
      const sem1 = terms.find((t) => t.academic_year === yr && t.semester === '1');
      const sem2 = terms.find((t) => t.academic_year === yr && t.semester === '2');
      return {
        year: yr,
        sem1: sem1 || {
          academic_year: yr,
          semester: '1',
          count: 0,
          countUnit: section === 'pp5' ? 'เล่ม' : 'คาบ',
        },
        sem2: sem2 || {
          academic_year: yr,
          semester: '2',
          count: 0,
          countUnit: section === 'pp5' ? 'เล่ม' : 'คาบ',
        },
        total: (sem1?.count || 0) + (sem2?.count || 0),
      };
    });
  }, [terms, section]);

  if (!open) return null;

  const isPp5 = section === 'pp5';

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={() => {
        if (canDismiss && onClose) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col animate-popup-spring text-xs"
      >
        {/* Header */}
        <div
          className={`px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0 ${
            isPp5
              ? 'bg-gradient-to-r from-indigo-700 via-violet-700 to-blue-700'
              : 'bg-gradient-to-r from-teal-700 via-emerald-600 to-indigo-700'
          }`}
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-black text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isPp5
                  ? 'แยกส่วนงาน ปพ. / อบ. รายปีการศึกษาและรายภาคเรียน'
                  : 'แยกส่วนงานตารางสอนครู รายปีการศึกษาและรายภาคเรียน'}
              </span>
            </div>
            <h2 className="text-base sm:text-xl font-black flex items-center gap-2">
              {isPp5 ? (
                <BookOpenCheck className="w-5 h-5 text-amber-300 shrink-0" />
              ) : (
                <CalendarDays className="w-5 h-5 text-amber-300 shrink-0" />
              )}
              <span>
                {isPp5
                  ? 'เลือกปีการศึกษา & ภาคเรียน ก่อนเข้าสู่คลังเอกสาร ปพ. / อบ.'
                  : 'เลือกปีการศึกษา & ภาคเรียน ก่อนเข้าสู่ตารางสอนสีสัน'}
              </span>
            </h2>
            <p className="text-[11.5px] text-white/90">
              {isPp5
                ? 'แสดงผลเฉพาะเอกสาร ปพ.5 / อบ.1 ของภาคเรียนที่เลือก เพื่อความเป็นระเบียบ ไม่ปะปนกันหลายเทอม'
                : 'แยกข้อมูลตารางสอนและภาระงานสอนของแต่ละภาคเรียนอย่างชัดเจน สามารถสลับดูย้อนหลังได้ทุกปีการศึกษา'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onSwitchSection && (
              <button
                type="button"
                onClick={onSwitchSection}
                className="px-3 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                {isPp5 ? (
                  <>
                    <CalendarDays className="w-3.5 h-3.5" /> สลับไปตารางสอน
                  </>
                ) : (
                  <>
                    <BookOpenCheck className="w-3.5 h-3.5" /> สลับไปคลัง ปพ.5
                  </>
                )}
              </button>
            )}
            {canDismiss && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Body: Academic Years & Semesters Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {groupedYears.map((yg) => (
            <div
              key={yg.year}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-xs">
                    ปีการศึกษา {yg.year}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">
                    รวมทั้งปี {yg.total} {isPp5 ? 'เล่ม' : 'คาบ'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {([yg.sem1, yg.sem2] as const).map((semItem) => {
                  const isCurrent =
                    currentYear === semItem.academic_year &&
                    currentSemester === semItem.semester;
                  const hasData = semItem.count > 0;
                  return (
                    <button
                      key={`${semItem.academic_year}-${semItem.semester}`}
                      type="button"
                      onClick={() => onSelectTerm(semItem.academic_year, semItem.semester)}
                      className={`group rounded-2xl border-2 p-3.5 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                        isCurrent
                          ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 shadow-sm'
                          : hasData
                          ? 'border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 hover:border-indigo-400 hover:shadow-md'
                          : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 hover:border-indigo-400'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-sm text-slate-900 dark:text-white">
                            ภาคเรียนที่ {semItem.semester} / {semItem.academic_year}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black">
                              กำลังเปิดอยู่
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] font-bold text-slate-500">
                          {hasData ? (
                            <span className="text-emerald-700 dark:text-emerald-300 font-black">
                              มีข้อมูลแล้ว {semItem.count} {semItem.countUnit}
                            </span>
                          ) : (
                            <span>ยังไม่มีข้อมูล (คลิกเพื่อเริ่มต้นภาคเรียนนี้)</span>
                          )}
                        </div>
                      </div>

                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition ${
                          hasData
                            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white group-hover:scale-105'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-indigo-600 group-hover:text-white'
                        }`}
                      >
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Custom Academic Year / Semester Picker */}
          <div className="rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4 text-indigo-600" />
              <span>เลือกปีการศึกษาอื่น (พ.ศ. 2566–2575):</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={customYear}
                onChange={(e) => setCustomYear(e.target.value)}
                className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-black"
              >
                {['2566', '2567', '2568', '2569', '2570', '2571', '2572', '2573', '2574', '2575'].map(
                  (y) => (
                    <option key={y} value={y}>
                      ปีการศึกษา {y}
                    </option>
                  )
                )}
              </select>
              <select
                value={customSem}
                onChange={(e) => setCustomSem(e.target.value as '1' | '2')}
                className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-black"
              >
                <option value="1">ภาคเรียนที่ 1</option>
                <option value="2">ภาคเรียนที่ 2</option>
              </select>
              <button
                type="button"
                onClick={() => onSelectTerm(customYear, customSem)}
                className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <span>เข้าใช้งาน</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        {allowViewAll && onSelectAll && (
          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-slate-500">
              แนะนำให้เลือกเฉพาะภาคเรียนที่ต้องการ เพื่อให้แสดงเฉพาะเล่มในเทอมนั้นอย่างเป็นระเบียบ
            </span>
            <button
              type="button"
              onClick={onSelectAll}
              className="px-3.5 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" /> ดูคลังรวมทุกปีการศึกษา ({totalAllCount} เล่ม)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
