import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  resolveObecAcademicInfoFromDate,
  resolveObecAcademicYearFromMonthKey,
} from '@obec/shared';
import { Check, Edit3, GraduationCap, Sparkles } from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';

export const THAI_MONTHS = [
  { num: '01', label: 'มกราคม', short: 'ม.ค.' },
  { num: '02', label: 'กุมภาพันธ์', short: 'ก.พ.' },
  { num: '03', label: 'มีนาคม', short: 'มี.ค.' },
  { num: '04', label: 'เมษายน', short: 'เม.ย.' },
  { num: '05', label: 'พฤษภาคม', short: 'พ.ค.' },
  { num: '06', label: 'มิถุนายน', short: 'มิ.ย.' },
  { num: '07', label: 'กรกฎาคม', short: 'ก.ค.' },
  { num: '08', label: 'สิงหาคม', short: 'ส.ค.' },
  { num: '09', label: 'กันยายน', short: 'ก.ย.' },
  { num: '10', label: 'ตุลาคม', short: 'ต.ค.' },
  { num: '11', label: 'พฤศจิกายน', short: 'พ.ย.' },
  { num: '12', label: 'ธันวาคม', short: 'ธ.ค.' },
];

export const ALL_GRADES = [
  'อ.3',
  'ป.1',
  'ป.2',
  'ป.3',
  'ป.4',
  'ป.5',
  'ป.6',
  'ม.1',
  'ม.2',
  'ม.3',
];

export const LEVEL_GROUP_LABEL: Record<string, string> = {
  EARLY_CHILDHOOD: 'ปฐมวัย (อ.3)',
  LOWER_PRIMARY: 'ประถมศึกษาตอนต้น (ป.1–ป.3)',
  UPPER_PRIMARY: 'ประถมศึกษาตอนปลาย (ป.4–ป.6)',
  LOWER_SECONDARY: 'มัธยมศึกษาตอนต้น (ม.1–ม.3)',
};

export function gradeToLevelGroup(grade: string): string {
  if (grade === 'อ.2' || grade === 'อ.3') return 'EARLY_CHILDHOOD';
  if (['ป.1', 'ป.2', 'ป.3'].includes(grade)) return 'LOWER_PRIMARY';
  if (['ป.4', 'ป.5', 'ป.6'].includes(grade)) return 'UPPER_PRIMARY';
  return 'LOWER_SECONDARY';
}

export function formatThaiMonthKey(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  const found = THAI_MONTHS.find((x) => x.num === m[2]);
  return `${found?.label || m[2]} พ.ศ. ${m[1]}`;
}

export function formatThaiMonthWithObecYear(monthKey: string): string {
  return resolveObecAcademicYearFromMonthKey(monthKey).monthWithAcademicLabel;
}

export function getDefaultObecMonthKey(): string {
  return resolveObecAcademicInfoFromDate().monthKey;
}

interface ThaiMonthYearPickerProps {
  monthKey: string; // e.g. '2569-12'
  onChange: (nextMonthKey: string) => void;
  label?: string;
}

export const ThaiMonthYearPicker: React.FC<ThaiMonthYearPickerProps> = ({
  monthKey,
  onChange,
  label = 'เดือน / ปี พ.ศ.:',
}) => {
  const parts = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const obecMeta = resolveObecAcademicYearFromMonthKey(monthKey);
  const curYearNum = Number(parts ? parts[1] : obecMeta.calendarBeYear) || Number(obecMeta.calendarBeYear);
  const curYear = String(curYearNum);
  const curMonth = parts ? parts[2] : obecMeta.monthNum;
  const minYear = Math.min(2565, curYearNum - 3);
  const maxYear = Math.max(2585, curYearNum + 10);
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => String(minYear + i));

  const stepMonth = (delta: number) => {
    let y = curYearNum;
    let m = (Number(curMonth) || 12) + delta;
    if (m < 1) {
      m = 12;
      y = Math.max(2500, y - 1);
    } else if (m > 12) {
      m = 1;
      y = Math.min(2999, y + 1);
    }
    onChange(`${y}-${String(m).padStart(2, '0')}`);
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {label && <span className="font-bold text-slate-600 dark:text-slate-300">{label}</span>}
      <button
        type="button"
        onClick={() => stepMonth(-1)}
        title="ย้อนดู/แก้ไขเดือนก่อนหน้า"
        className="w-7 h-7 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-indigo-50 dark:hover:bg-slate-800 font-black text-xs flex items-center justify-center cursor-pointer"
      >
        ◀
      </button>
      <select
        aria-label="เลือกเดือน"
        value={curMonth}
        onChange={(e) => onChange(`${curYear}-${e.target.value}`)}
        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-black text-xs"
      >
        {THAI_MONTHS.map((m) => (
          <option key={m.num} value={m.num}>
            {m.label}
          </option>
        ))}
      </select>
      <select
        aria-label="เลือกปี พ.ศ."
        value={years.includes(curYear) ? curYear : '2569'}
        onChange={(e) => onChange(`${e.target.value}-${curMonth}`)}
        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-black text-xs"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            พ.ศ. {y}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => stepMonth(1)}
        title="ไปเดือนถัดไป"
        className="w-7 h-7 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-indigo-50 dark:hover:bg-slate-800 font-black text-xs flex items-center justify-center cursor-pointer"
      >
        ▶
      </button>
      <span
        title="นับปีการศึกษาตามหลักสูตร สพฐ. (เทอม 1: พ.ค.–ต.ค. · เทอม 2: พ.ย.–เม.ย.)"
        className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[10.5px] font-black whitespace-nowrap"
      >
        {obecMeta.termFullLabel}
      </span>
    </div>
  );
};

interface HomeroomSetupBarProps {
  onApplied?: (grade: string, room: string, levelGroup: string) => void;
  onToast?: (msg: string) => void;
}

export const HomeroomSetupBar: React.FC<HomeroomSetupBarProps> = ({ onApplied, onToast }) => {
  const { user, refreshMe } = useAuth();
  const { showRoomNumber, formatGrade } = useSiteSettings();
  const [editing, setEditing] = useState(false);
  const [grade, setGrade] = useState(user?.homeroomGradeLevel || 'ม.1');
  const [room, setRoom] = useState(user?.homeroomRoomNumber || '1');

  const saveHomeroomMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        homeroom: {
          homeroomGradeLevel: string;
          homeroomRoomNumber: string;
          homeroomLevelGroup: string;
        };
      }>('/school-academic/my-homeroom', {
        method: 'PUT',
        body: JSON.stringify({
          homeroomGradeLevel: grade,
          homeroomRoomNumber: room,
          homeroomLevelGroup: gradeToLevelGroup(grade),
        }),
      }),
    onSuccess: async (res) => {
      setEditing(false);
      await refreshMe();
      onApplied?.(
        res.homeroom.homeroomGradeLevel,
        res.homeroom.homeroomRoomNumber,
        res.homeroom.homeroomLevelGroup
      );
      onToast?.(
        `ตั้งค่าชั้นประจำชั้นเป็น ${res.homeroom.homeroomGradeLevel}/${res.homeroom.homeroomRoomNumber} (${
          LEVEL_GROUP_LABEL[res.homeroom.homeroomLevelGroup] || res.homeroom.homeroomLevelGroup
        }) เรียบร้อย!`
      );
    },
    onError: (err) => onToast?.(err instanceof Error ? err.message : 'บันทึกชั้นประจำชั้นไม่สำเร็จ'),
  });

  const curGrade = user?.homeroomGradeLevel || 'ม.1';
  const curRoom = user?.homeroomRoomNumber || '1';
  const curLevel = user?.homeroomLevelGroup || gradeToLevelGroup(curGrade);

  return (
    <div
      className={`rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
        !user?.homeroomConfigured
          ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800'
          : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
        <span className="font-black text-slate-800 dark:text-slate-100">
          ครูประจำชั้นที่รับผิดชอบ:
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white font-black">
          ชั้น {formatGrade(curGrade, curRoom)}
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 font-bold">
          ช่วงชั้น: {LEVEL_GROUP_LABEL[curLevel] || curLevel}
        </span>
        {!user?.homeroomConfigured && (
          <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-bold">
            <Sparkles className="w-3.5 h-3.5" /> ตั้งค่าครั้งแรกเพื่อให้ทุกหน้าธุรการชั้นเรียนดึงชั้นของคุณอัตโนมัติ
          </span>
        )}
      </div>

      {!editing ? (
        <button
          type="button"
          onClick={() => {
            setGrade(curGrade);
            setRoom(curRoom);
            setEditing(true);
          }}
          className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 hover:bg-indigo-100 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-black inline-flex items-center gap-1 cursor-pointer"
        >
          <Edit3 className="w-3 h-3" /> ตั้งค่าชั้นประจำชั้น / ช่วงชั้น
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="rounded-lg border border-indigo-300 bg-white dark:bg-slate-900 px-2 py-1 font-black"
          >
            {ALL_GRADES.map((g) => (
              <option key={g} value={g}>
                ชั้น {g}
              </option>
            ))}
          </select>
          {showRoomNumber && (
            <>
              <span className="font-bold">ห้อง</span>
              <input
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="w-12 rounded-lg border border-indigo-300 bg-white dark:bg-slate-900 px-2 py-1 text-center font-black"
              />
            </>
          )}
          <button
            type="button"
            disabled={saveHomeroomMutation.isPending}
            onClick={() => saveHomeroomMutation.mutate()}
            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" /> บันทึก
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
          >
            ยกเลิก
          </button>
        </div>
      )}
    </div>
  );
};
