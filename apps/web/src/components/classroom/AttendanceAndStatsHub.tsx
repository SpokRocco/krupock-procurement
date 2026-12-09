import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AttendancePenCode } from '@obec/shared';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Cpu,
  Dumbbell,
  FlaskConical,
  Globe,
  History,
  Landmark,
  Loader2,
  Palette,
  Printer,
  Search,
  ShieldAlert,
  Sparkles,
  Sprout,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { apiRequest, type AcademicDocumentDto } from '../../lib/apiClient';
import { DailyRetroactiveAttendanceModal } from './DailyRetroactiveAttendanceModal';
import {
  MultipleIntelligencesModal,
  type StudentMiAnalysisDto,
} from './MultipleIntelligencesModal';
import {
  AttendanceReportA4Modal,
  type AttendanceHubPayloadDto,
  type AttendanceHubSubjectCardDto,
  type AttendanceReportMode,
} from './AttendanceReportA4Modal';

const COLOR_STYLES: Record<
  string,
  {
    iconBg: string;
    cardBorder: string;
    softBg: string;
    badgeCls: string;
    barGrad: string;
  }
> = {
  emerald: {
    iconBg: 'from-emerald-500 to-teal-600 shadow-emerald-500/30',
    cardBorder: 'border-emerald-200/90 hover:border-emerald-400 dark:border-emerald-900',
    softBg: 'from-emerald-50/70 via-white to-white dark:from-emerald-950/30 dark:to-slate-900',
    badgeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
    barGrad: 'from-emerald-500 to-teal-500',
  },
  sky: {
    iconBg: 'from-sky-500 to-blue-600 shadow-sky-500/30',
    cardBorder: 'border-sky-200/90 hover:border-sky-400 dark:border-sky-900',
    softBg: 'from-sky-50/70 via-white to-white dark:from-sky-950/30 dark:to-slate-900',
    badgeCls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200',
    barGrad: 'from-sky-500 to-blue-600',
  },
  rose: {
    iconBg: 'from-rose-500 to-pink-600 shadow-rose-500/30',
    cardBorder: 'border-rose-200/90 hover:border-rose-400 dark:border-rose-900',
    softBg: 'from-rose-50/70 via-white to-white dark:from-rose-950/30 dark:to-slate-900',
    badgeCls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
    barGrad: 'from-rose-500 to-pink-500',
  },
  amber: {
    iconBg: 'from-amber-400 to-orange-500 shadow-amber-500/30',
    cardBorder: 'border-amber-200/90 hover:border-amber-400 dark:border-amber-900',
    softBg: 'from-amber-50/70 via-white to-white dark:from-amber-950/30 dark:to-slate-900',
    badgeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
    barGrad: 'from-amber-400 to-orange-500',
  },
  violet: {
    iconBg: 'from-violet-500 to-purple-600 shadow-violet-500/30',
    cardBorder: 'border-violet-200/90 hover:border-violet-400 dark:border-violet-900',
    softBg: 'from-violet-50/70 via-white to-white dark:from-violet-950/30 dark:to-slate-900',
    badgeCls: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200',
    barGrad: 'from-violet-500 to-purple-600',
  },
  orange: {
    iconBg: 'from-[#FF5200] to-amber-500 shadow-orange-500/30',
    cardBorder: 'border-orange-200/90 hover:border-orange-400 dark:border-orange-900',
    softBg: 'from-orange-50/70 via-white to-white dark:from-orange-950/30 dark:to-slate-900',
    badgeCls: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200',
    barGrad: 'from-orange-500 to-amber-500',
  },
  teal: {
    iconBg: 'from-teal-500 to-cyan-600 shadow-teal-500/30',
    cardBorder: 'border-teal-200/90 hover:border-teal-400 dark:border-teal-900',
    softBg: 'from-teal-50/70 via-white to-white dark:from-teal-950/30 dark:to-slate-900',
    badgeCls: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200',
    barGrad: 'from-teal-500 to-cyan-500',
  },
  indigo: {
    iconBg: 'from-indigo-500 to-blue-700 shadow-indigo-500/30',
    cardBorder: 'border-indigo-200/90 hover:border-indigo-400 dark:border-indigo-900',
    softBg: 'from-indigo-50/70 via-white to-white dark:from-indigo-950/30 dark:to-slate-900',
    badgeCls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200',
    barGrad: 'from-indigo-500 to-blue-600',
  },
};

function renderSubjectIcon(category: string, className = 'w-6 h-6 text-white') {
  switch (category) {
    case 'COMPUTING':
      return <Cpu className={className} />;
    case 'MATH':
      return <Calculator className={className} />;
    case 'THAI':
      return <BookOpen className={className} />;
    case 'ENGLISH':
      return <Globe className={className} />;
    case 'SCIENCE':
      return <FlaskConical className={className} />;
    case 'ART':
      return <Palette className={className} />;
    case 'PE':
      return <Dumbbell className={className} />;
    case 'SOCIAL':
      return <Landmark className={className} />;
    case 'CAREER':
      return <Wrench className={className} />;
    case 'KINDERGARTEN':
      return <Sparkles className={className} />;
    default:
      return <Sprout className={className} />;
  }
}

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

export const AttendanceAndStatsHub: React.FC<{ onNavigate?: (path: string) => void }> = ({
  onNavigate,
}) => {
  const qc = useQueryClient();
  const [selectedTerm, setSelectedTerm] = useState<{ year: string; semester: string } | null>(null);
  const [teacherFilter, setTeacherFilter] = useState<string>('');
  const [alertFilter, setAlertFilter] = useState<'CRITICAL' | 'WARNING' | 'ALL'>('CRITICAL');
  const [studentSearch, setStudentSearch] = useState('');
  const [toast, setToast] = useState('');

  // Retroactive attendance modal state
  const [attModal, setAttModal] = useState<{
    open: boolean;
    doc: AcademicDocumentDto | null;
    scheduleDays: number[];
    initialDate: string | null;
  }>({ open: false, doc: null, scheduleDays: [], initialDate: null });
  const [openingSubjectKey, setOpeningSubjectKey] = useState<string | null>(null);

  // Multiple Intelligences modal state
  const [miModalStudent, setMiModalStudent] = useState<StudentMiAnalysisDto | null>(null);

  // A4 Report Studio modal state
  const [reportModal, setReportModal] = useState<{
    open: boolean;
    mode: AttendanceReportMode;
    subjectKey?: string;
    studentKey?: string;
  }>({ open: false, mode: 'SUMMARY_AND_ALERTS' });

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };

  const hubQuery = useQuery({
    queryKey: [
      'classroom-attendance-hub',
      selectedTerm?.year || 'AUTO',
      selectedTerm?.semester || 'AUTO',
      teacherFilter || 'DEFAULT',
    ],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (selectedTerm?.year) sp.set('academic_year', selectedTerm.year);
      if (selectedTerm?.semester) sp.set('semester', selectedTerm.semester);
      if (teacherFilter) sp.set('teacher_user_id', teacherFilter);
      const qs = sp.toString();
      return apiRequest<AttendanceHubPayloadDto>(
        `/classroom-attendance/hub${qs ? `?${qs}` : ''}`
      );
    },
  });

  const openSubjectForCheckin = async (
    sub: AttendanceHubSubjectCardDto,
    targetDate: string | null = null
  ) => {
    setOpeningSubjectKey(sub.canonical_key);
    try {
      const res = await apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        '/classroom-attendance/ensure-subject-doc',
        {
          method: 'POST',
          body: JSON.stringify({
            slot_id: sub.primary_slot_id,
            linked_academic_doc_id: sub.linked_academic_doc_id,
          }),
        }
      );
      setAttModal({
        open: true,
        doc: res.item,
        scheduleDays: sub.schedule_days,
        initialDate: targetDate,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ไม่สามารถเปิดหน้าเช็คชื่อวิชานี้ได้');
    } finally {
      setOpeningSubjectKey(null);
    }
  };

  const saveDayMutation = useMutation({
    mutationFn: (payload: {
      docId: string;
      date: string;
      hours: number;
      marks: Record<string, AttendancePenCode>;
    }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        `/academic-docs/${payload.docId}/attendance-day`,
        {
          method: 'POST',
          body: JSON.stringify({
            date: payload.date,
            hours: payload.hours,
            marks: payload.marks,
          }),
        }
      ),
    onSuccess: (res, vars) => {
      setAttModal((prev) => ({ ...prev, doc: res.item }));
      showToast(`บันทึกเช็คชื่อวันที่ ${formatThaiShortDate(vars.date)} และอัปเดตสถิติเรียบร้อย!`);
      void qc.invalidateQueries({ queryKey: ['classroom-attendance-hub'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'บันทึกเช็คชื่อไม่สำเร็จ'),
  });

  const deleteDayMutation = useMutation({
    mutationFn: (payload: { docId: string; date: string }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        `/academic-docs/${payload.docId}/attendance-day/${encodeURIComponent(payload.date)}`,
        { method: 'DELETE' }
      ),
    onSuccess: (res) => {
      setAttModal((prev) => ({ ...prev, doc: res.item }));
      showToast('ลบข้อมูลวันที่เช็คชื่อเรียบร้อย');
      void qc.invalidateQueries({ queryKey: ['classroom-attendance-hub'] });
    },
  });

  const autoGenMutation = useMutation({
    mutationFn: (payload: {
      docId: string;
      startDate: string;
      endDate: string;
      daysOfWeek: number[];
      hoursPerSession: number;
    }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto; addedSessions: number }>(
        `/academic-docs/${payload.docId}/auto-generate-attendance`,
        {
          method: 'POST',
          body: JSON.stringify({
            startDate: payload.startDate,
            endDate: payload.endDate,
            daysOfWeek: payload.daysOfWeek,
            hoursPerSession: payload.hoursPerSession,
          }),
        }
      ),
    onSuccess: (res) => {
      setAttModal((prev) => ({ ...prev, doc: res.item }));
      showToast(`สร้างวันเช็คชื่ออัตโนมัติตามตารางสอน (+${res.addedSessions} คาบ) เรียบร้อย!`);
      void qc.invalidateQueries({ queryKey: ['classroom-attendance-hub'] });
    },
  });

  const hub = hubQuery.data;

  // Smart default student list filter (if 0 critical alerts exist, show ALL or WARNING gracefully when user switches)
  const displayedStudents = useMemo(() => {
    if (!hub) return [];
    const base =
      alertFilter === 'CRITICAL'
        ? hub.alerts
        : alertFilter === 'WARNING'
        ? hub.watchlist
        : hub.allStudentStats;
    const q = studentSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.gradeLevel.toLowerCase().includes(q)
    );
  }, [hub, alertFilter, studentSearch]);

  // SVG Trend polyline calculation
  const trendChart = useMemo(() => {
    const pts = hub?.dashboard.dailyTrend || [];
    if (pts.length === 0) return null;
    const w = 520;
    const h = 155;
    const padL = 34;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const usableW = w - padL - padR;
    const usableH = h - padT - padB;
    const coords = pts.map((p, idx) => {
      const x =
        pts.length === 1 ? padL + usableW / 2 : padL + (idx / (pts.length - 1)) * usableW;
      const y = padT + ((100 - Math.max(0, Math.min(100, p.presentPct))) / 100) * usableH;
      return { ...p, x, y };
    });
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(h - padB).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(h - padB).toFixed(1)} Z`
        : '';
    return { w, h, padL, padB, padT, coords, linePath, areaPath };
  }, [hub]);

  if (hubQuery.isLoading || !hub) {
    return (
      <div className="space-y-4">
        <div className="h-28 rounded-[26px] bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-44 rounded-[24px] bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-44 rounded-[24px] bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-44 rounded-[24px] bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  const { kpis } = hub.dashboard;

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 px-4 py-2.5 font-black text-emerald-800 dark:text-emerald-200 flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Hero Header & Term / Teacher Controls */}
      <div className="rounded-[26px] bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-700 text-white p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 text-[11px] font-black text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              เช็คชื่อรายวิชาจากตารางสอน · ย้อนหลังได้ทุกคาบ · แดชบอร์ดสถิติ &amp; วิเคราะห์พหุปัญญา 8 ด้าน
            </div>
            <h2 className="text-lg sm:text-2xl font-black mt-1">
              ศูนย์เช็คชื่อและสถิติเวลาเรียน ภาคเรียนที่ {hub.activeTerm.semester}/{hub.activeTerm.academic_year}
            </h2>
            <p className="text-[12px] text-white/85 mt-0.5">
              ผู้สอน / ขอบเขต: <b>{hub.selectedTeacherName}</b> · ดึงรายวิชาจากตารางสอนอัตโนมัติ ({hub.subjects.length} วิชา) พร้อมแจ้งเตือนนักเรียนขาดเรียนเกิน {hub.threshold} ครั้ง
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReportModal({ open: true, mode: 'SUMMARY_AND_ALERTS' })}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-4 h-4" /> ออกรายงานสถิติ &amp; พหุปัญญา (A4)
            </button>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/classroom/timetable')}
                className="px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Calendar className="w-4 h-4" /> จัดตารางสอนของฉัน
              </button>
            )}
          </div>
        </div>

        {/* Filter Bar: Semester / Academic Year + Teacher Scope */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-white/15">
          <div className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-3 py-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-amber-200" />
            <span className="font-bold text-white/90">ภาคเรียน:</span>
            <select
              value={`${hub.activeTerm.academic_year}-${hub.activeTerm.semester}`}
              onChange={(e) => {
                const [y, s] = e.target.value.split('-');
                setSelectedTerm({ year: y, semester: s });
              }}
              className="bg-transparent font-black text-white outline-none cursor-pointer [&>option]:text-slate-900"
            >
              {hub.availableTerms.map((t) => (
                <option
                  key={`${t.academic_year}-${t.semester}`}
                  value={`${t.academic_year}-${t.semester}`}
                >
                  ภาคเรียนที่ {t.semester}/{t.academic_year} ({t.slot_count} คาบในตาราง)
                </option>
              ))}
            </select>
          </div>

          {hub.isAdmin && (
            <div className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-3 py-1.5">
              <Users className="w-3.5 h-3.5 text-amber-200" />
              <span className="font-bold text-white/90">ครูผู้สอน:</span>
              <select
                value={teacherFilter || hub.selectedTeacherId}
                onChange={(e) => setTeacherFilter(e.target.value)}
                className="bg-transparent font-black text-white outline-none cursor-pointer [&>option]:text-slate-900"
              >
                <option value="ALL">ทุกครูผู้สอนในโรงเรียน (รวมทั้งหมด)</option>
                {hub.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} ({t.slotCount} คาบ)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Automatic > 4 Absences Alert Banner */}
      {kpis.criticalAbsentCount > 0 ? (
        <div className="rounded-[24px] bg-gradient-to-r from-rose-600 via-red-600 to-orange-600 text-white p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 animate-pulse">
              <ShieldAlert className="w-6 h-6 text-amber-200" />
            </div>
            <div>
              <div className="font-black text-sm sm:text-base flex items-center gap-2">
                แจ้งเตือนอัตโนมัติ: พบนักเรียนขาดเรียนเกิน {hub.threshold} ครั้ง จำนวน{' '}
                {kpis.criticalAbsentCount} คน!
              </div>
              <p className="text-white/90 text-[12px] mt-0.5">
                ระบบได้วิเคราะห์ข้อมูลเชื่อมโยง ปพ.5 · เยี่ยมบ้าน GIS · SDQ · สุขภาพ และจัดทำโปรไฟล์พหุปัญญา 8 ด้านพร้อมแนวทางดูแลช่วยเหลือให้ครูแล้ว
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAlertFilter('CRITICAL');
                document
                  .getElementById('mi-alert-section')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="px-4 py-2 rounded-full bg-white text-rose-700 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer hover:bg-rose-50"
            >
              <Brain className="w-4 h-4" /> ดูผลวิเคราะห์พหุปัญญาทั้ง {kpis.criticalAbsentCount} คน
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <span className="font-black">
                ระบบแจ้งเตือนอัตโนมัติ (เกณฑ์ขาดเกิน {hub.threshold} ครั้ง): ปกติ 0 คน
              </span>
              <span className="ml-2 text-emerald-700/90 dark:text-emerald-300">
                (เฝ้าระวัง 2–{hub.threshold} ครั้ง: {kpis.warningAbsentCount} คน · ครูสามารถคลิกวิเคราะห์พหุปัญญา 8 ด้านของนักเรียนทุกคนได้ด้านล่าง)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setAlertFilter('ALL');
              document
                .getElementById('mi-alert-section')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Brain className="w-3.5 h-3.5" /> วิเคราะห์พหุปัญญารายบุคคล
          </button>
        </div>
      )}

      {/* SECTION 1: Colorful Subject Icon Menu List from Teacher's Timetable */}
      <div className="rounded-[26px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-indigo-600" />
              ลิสต์เมนูเช็คชื่อรายวิชาจากตารางสอน (คลิกไอคอนวิชาเพื่อเช็คชื่อวันนี้ / เช็คชื่อย้อนหลัง)
            </h3>
            <p className="text-[11.5px] text-slate-500">
              สร้างไอคอนสีสันสดใสอัตโนมัติตามรายวิชาที่ครูออกแบบไว้ในตารางสอนภาคเรียนที่{' '}
              {hub.activeTerm.semester}/{hub.activeTerm.academic_year} (ไม่ซ้ำซ้อน · เชื่อมเล่ม ปพ.5 อัตโนมัติ)
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 font-black">
            {hub.subjects.length} รายวิชาพร้อมเช็คชื่อ
          </span>
        </div>

        {hub.subjects.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-indigo-200 dark:border-slate-700 bg-indigo-50/40 dark:bg-slate-950/40 p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 flex items-center justify-center">
              <Calendar className="w-7 h-7" />
            </div>
            <div className="font-black text-sm text-slate-800 dark:text-slate-100">
              ยังไม่มีรายวิชาในตารางสอนของภาคเรียนที่ {hub.activeTerm.semester}/{hub.activeTerm.academic_year}
            </div>
            <p className="text-slate-500 max-w-md mx-auto">
              เมื่อครูเพิ่มรายวิชาลงในหน้าตารางสอน ระบบจะดึงรายวิชาพร้อมสีสันและวันเวลาสอนมาสร้างเป็นเมนูไอคอนเช็คชื่อที่นี่โดยอัตโนมัติ
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/classroom/timetable')}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer"
              >
                <Calendar className="w-4 h-4" /> ไปออกแบบตารางสอนของฉัน
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {hub.subjects.map((sub) => {
              const style = COLOR_STYLES[sub.color_key] || COLOR_STYLES.emerald;
              const isOpening = openingSubjectKey === sub.canonical_key;
              return (
                <div
                  key={sub.canonical_key}
                  className={`rounded-[24px] border-2 bg-gradient-to-br p-4 flex flex-col justify-between gap-3 transition shadow-xs hover:shadow-md ${style.cardBorder} ${style.softBg}`}
                >
                  {/* Top Row: Vibrant Icon + Subject Title + Grade */}
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      disabled={isOpening}
                      onClick={() => void openSubjectForCheckin(sub, null)}
                      title="คลิกเพื่อเปิดเช็คชื่อวันนี้หรือย้อนหลัง"
                      className={`w-14 h-14 rounded-2xl bg-gradient-to-br flex items-center justify-center shrink-0 shadow-lg hover:scale-105 transition cursor-pointer ${style.iconBg}`}
                    >
                      {isOpening ? (
                        <Loader2 className="w-6 h-6 text-white animate-spin" />
                      ) : (
                        renderSubjectIcon(sub.icon_category)
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${style.badgeCls}`}>
                          ชั้น {sub.grade_level}
                        </span>
                        {sub.subject_code && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px] font-bold">
                            {sub.subject_code}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                          {sub.hours_per_week} ชม./สัปดาห์
                        </span>
                      </div>
                      <h4 className="font-black text-sm text-slate-900 dark:text-white leading-snug mt-1 line-clamp-2">
                        {sub.subject_name}
                      </h4>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>{sub.schedule_labels.join(' · ') || 'ตามตารางสอน'}</span>
                        <span>·</span>
                        <span>นักเรียน {sub.student_count} คน</span>
                      </div>
                    </div>
                  </div>

                  {/* Attendance Progress Bar & Counters */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-black">
                      <span className="text-slate-600 dark:text-slate-300">
                        เช็คชื่อแล้ว {sub.sessions_count} คาบ · มาเรียน {sub.attendance_rate_pct}%
                      </span>
                      {sub.alert_students_count > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black animate-pulse">
                          ⚠️ ขาด &gt;{hub.threshold} ครั้ง: {sub.alert_students_count} คน
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-300">
                          ขาดสะสม {sub.absent_count} ครั้ง
                        </span>
                      )}
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${style.barGrad}`}
                        style={{ width: `${Math.max(4, sub.attendance_rate_pct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Retroactive Past Sessions Quick Chips */}
                  {sub.recent_sessions.length > 0 && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      <span className="text-[10px] font-bold text-slate-400 shrink-0 inline-flex items-center gap-0.5">
                        <History className="w-3 h-3" /> ย้อนหลัง:
                      </span>
                      {sub.recent_sessions.slice(0, 4).map((rs) => (
                        <button
                          key={rs.date}
                          type="button"
                          onClick={() => void openSubjectForCheckin(sub, rs.date)}
                          title={`คลิกเพื่อแก้ไขเช็คชื่อย้อนหลังวันที่ ${formatThaiShortDate(rs.date)} (มา ${rs.present}, ขาด ${rs.absent})`}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 cursor-pointer border transition ${
                            rs.absent > 0
                              ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                          }`}
                        >
                          {formatThaiShortDate(rs.date)}
                          {rs.absent > 0 ? ` (ข ${rs.absent})` : ''}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isOpening}
                      onClick={() => void openSubjectForCheckin(sub, null)}
                      className={`flex-1 py-2 px-3 rounded-full bg-gradient-to-r text-white font-black inline-flex items-center justify-center gap-1.5 shadow-sm hover:brightness-105 cursor-pointer disabled:opacity-60 ${style.iconBg}`}
                    >
                      {isOpening ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CalendarCheck className="w-3.5 h-3.5" />
                      )}
                      <span>เช็คชื่อวันนี้ / ย้อนหลัง</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReportModal({
                          open: true,
                          mode: 'SUBJECT_LEDGER',
                          subjectKey: sub.canonical_key,
                        })
                      }
                      title="ออกรายงานทะเบียนเวลาเรียนวิชานี้ (A4)"
                      className="p-2 rounded-full bg-slate-100 hover:bg-indigo-100 dark:bg-slate-800 dark:hover:bg-indigo-950 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: Attendance Statistics Dashboard */}
      <div className="space-y-4">
        {/* 5 Colorful KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-[22px] bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-4 shadow-md">
            <div className="text-[11px] font-bold text-emerald-100 flex items-center justify-between">
              <span>อัตราการมาเรียนรวม</span>
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {kpis.overallAttendancePct}%
            </div>
            <div className="text-[11px] text-emerald-100 mt-0.5">
              นักเรียนในความดูแล {kpis.totalStudentsTracked} คน
            </div>
          </div>

          <div className="rounded-[22px] bg-gradient-to-br from-indigo-500 to-blue-600 text-white p-4 shadow-md">
            <div className="text-[11px] font-bold text-indigo-100 flex items-center justify-between">
              <span>คาบที่เช็คชื่อแล้ว</span>
              <CalendarCheck className="w-4 h-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {kpis.totalSessionsRecorded}
            </div>
            <div className="text-[11px] text-indigo-100 mt-0.5">
              จากทั้งหมด {kpis.totalSubjects} รายวิชา
            </div>
          </div>

          <div className="rounded-[22px] bg-gradient-to-br from-sky-500 to-cyan-600 text-white p-4 shadow-md">
            <div className="text-[11px] font-bold text-sky-100 flex items-center justify-between">
              <span>มาเรียน / มาสาย</span>
              <Clock className="w-4 h-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {kpis.presentCount + kpis.lateCount}
            </div>
            <div className="text-[11px] text-sky-100 mt-0.5">
              มาตรงเวลา {kpis.presentCount} · สาย {kpis.lateCount}
            </div>
          </div>

          <div className="rounded-[22px] bg-gradient-to-br from-amber-500 to-orange-500 text-white p-4 shadow-md">
            <div className="text-[11px] font-bold text-amber-100 flex items-center justify-between">
              <span>ลาป่วย / ลากิจ</span>
              <History className="w-4 h-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {kpis.sickCount + kpis.personalCount}
            </div>
            <div className="text-[11px] text-amber-100 mt-0.5">
              ป่วย {kpis.sickCount} · ลากิจ {kpis.personalCount}
            </div>
          </div>

          <div className="rounded-[22px] bg-gradient-to-br from-rose-500 to-pink-600 text-white p-4 shadow-md col-span-2 lg:col-span-1">
            <div className="text-[11px] font-bold text-rose-100 flex items-center justify-between">
              <span>แจ้งเตือนขาด &gt; {hub.threshold} ครั้ง</span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {kpis.criticalAbsentCount} คน
            </div>
            <div className="text-[11px] text-rose-100 mt-0.5">
              ขาดรวม {kpis.absentCount} ครั้ง · เสี่ยง มส {kpis.msRiskCount} คน
            </div>
          </div>
        </div>

        {/* Charts Row: Subject Bar Comparison + Daily Attendance Trend */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Per-Subject Attendance Bar Chart */}
          <div className="lg:col-span-7 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600" />
                แดชบอร์ดเปรียบเทียบสถิติการมาเรียนรายวิชา
              </div>
              <span className="text-[11px] text-slate-400">เรียงตามตารางสอน</span>
            </div>

            {hub.dashboard.bySubject.length === 0 ? (
              <div className="py-8 text-center text-slate-400">ยังไม่มีสถิติรายวิชา</div>
            ) : (
              <div className="space-y-2.5">
                {hub.dashboard.bySubject.map((sub) => {
                  const style = COLOR_STYLES[sub.color_key] || COLOR_STYLES.emerald;
                  return (
                    <div key={sub.canonical_key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
                          {sub.subject_name}{' '}
                          <span className="text-slate-400 font-normal">
                            ({sub.grade_level} · {sub.sessions_count} คาบ)
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-black">
                          {sub.absent_count > 0 && (
                            <span className="text-rose-600">ขาด {sub.absent_count}</span>
                          )}
                          <span
                            className={
                              sub.attendance_rate_pct >= 90
                                ? 'text-emerald-600'
                                : sub.attendance_rate_pct >= 80
                                ? 'text-amber-600'
                                : 'text-rose-600'
                            }
                          >
                            {sub.attendance_rate_pct}%
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${style.barGrad}`}
                          style={{ width: `${Math.max(3, sub.attendance_rate_pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Daily Trend SVG + Grade Chips */}
          <div className="lg:col-span-5 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
            <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              แนวโน้มการมาเรียนรายวัน (ล่าสุด 14 คาบ)
            </div>

            {trendChart ? (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-2">
                <svg
                  viewBox={`0 0 ${trendChart.w} ${trendChart.h}`}
                  className="w-full h-40 overflow-visible"
                >
                  <defs>
                    <linearGradient id="attAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[100, 80, 50].map((v) => {
                    const y =
                      trendChart.padT +
                      ((100 - v) / 100) * (trendChart.h - trendChart.padT - trendChart.padB);
                    return (
                      <g key={v}>
                        <line
                          x1={trendChart.padL}
                          y1={y}
                          x2={trendChart.w - 10}
                          y2={y}
                          stroke={v === 80 ? '#f59e0b' : '#cbd5e1'}
                          strokeDasharray={v === 80 ? '4,3' : '2,3'}
                          strokeWidth="1"
                        />
                        <text
                          x={trendChart.padL - 5}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9.5"
                          fill="#64748b"
                        >
                          {v}%
                        </text>
                      </g>
                    );
                  })}
                  <path d={trendChart.areaPath} fill="url(#attAreaGrad)" />
                  <path
                    d={trendChart.linePath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {trendChart.coords.map((c) => (
                    <g key={c.date}>
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r="4"
                        fill={c.presentPct < 80 ? '#dc2626' : '#10b981'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      <text
                        x={c.x}
                        y={trendChart.h - 6}
                        textAnchor="middle"
                        fontSize="8.5"
                        fill="#64748b"
                      >
                        {formatThaiShortDate(c.date).slice(0, 6)}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-slate-400">
                เริ่มคลิกเช็คชื่อที่ไอคอนรายวิชาด้านบน กราฟแนวโน้มรายวันจะปรากฏอัตโนมัติ
              </div>
            )}

            {/* Per-grade compact summary */}
            {hub.dashboard.byGrade.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {hub.dashboard.byGrade.map((g) => (
                  <div
                    key={g.grade_level}
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                      g.alert_count > 0
                        ? 'bg-rose-50 border-rose-300 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
                        : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>{g.grade_level}</span>
                    <span className="font-black text-emerald-700 dark:text-emerald-300">
                      {g.attendance_rate_pct}%
                    </span>
                    {g.alert_count > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[9.5px]">
                        !{g.alert_count}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 3: Automatic >4 Absences Alert & Multiple Intelligences (8 Axes) Student Analyzer */}
      <div
        id="mi-alert-section"
        className="rounded-[26px] border-2 border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-indigo-600 dark:text-indigo-300 uppercase">
              <Brain className="w-4 h-4" />
              ระบบแจ้งเตือนอัตโนมัติ (ขาดเกิน {hub.threshold} ครั้ง) &amp; วิเคราะห์ผู้เรียนตามแนวคิดพหุปัญญา 8 ด้าน (Howard Gardner)
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
              วิเคราะห์รายบุคคลจากข้อมูลเชื่อมโยงจริงในระบบ (ปพ.5 · เยี่ยมบ้าน GIS · SDQ · สุขภาพ · ออมเงิน)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="ค้นหาชื่อ / รหัส / ชั้น..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-xs w-48"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-full font-black">
              <button
                type="button"
                onClick={() => setAlertFilter('CRITICAL')}
                className={`px-3 py-1 rounded-full cursor-pointer transition ${
                  alertFilter === 'CRITICAL'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ⚠️ ขาดเกิน {hub.threshold} ครั้ง ({hub.alerts.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertFilter('WARNING')}
                className={`px-3 py-1 rounded-full cursor-pointer transition ${
                  alertFilter === 'WARNING'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                เฝ้าระวัง 2–{hub.threshold} ({hub.watchlist.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertFilter('ALL')}
                className={`px-3 py-1 rounded-full cursor-pointer transition ${
                  alertFilter === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                นักเรียนทั้งหมด ({hub.allStudentStats.length})
              </button>
            </div>
          </div>
        </div>

        {displayedStudents.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-dashed border-slate-200 dark:border-slate-800 p-7 text-center space-y-2">
            <div className="font-black text-slate-700 dark:text-slate-200">
              {alertFilter === 'CRITICAL'
                ? `ยอดเยี่ยม! ยังไม่มีนักเรียนที่ขาดเรียนเกิน ${hub.threshold} ครั้งในภาคเรียนนี้`
                : 'ไม่พบรายชื่อนักเรียนในกลุ่มที่เลือก'}
            </div>
            {alertFilter !== 'ALL' && hub.allStudentStats.length > 0 && (
              <button
                type="button"
                onClick={() => setAlertFilter('ALL')}
                className="px-4 py-1.5 rounded-full bg-indigo-600 text-white font-black cursor-pointer"
              >
                ดูรายชื่อนักเรียนทั้งหมด ({hub.allStudentStats.length} คน) เพื่อวิเคราะห์พหุปัญญา 8 ด้าน
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {displayedStudents.slice(0, 24).map((stu) => (
              <div
                key={stu.studentKey}
                className={`rounded-2xl border-2 p-3.5 flex flex-col justify-between gap-2.5 transition ${
                  stu.attendance.isCriticalAlert
                    ? 'border-rose-300 bg-rose-50/40 dark:border-rose-900 dark:bg-rose-950/20'
                    : stu.attendance.isWarning
                    ? 'border-amber-200 bg-amber-50/30 dark:border-amber-900 dark:bg-amber-950/15'
                    : 'border-slate-200/80 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {stu.photoUrl ? (
                      <img
                        src={stu.photoUrl}
                        alt={stu.fullName}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black flex items-center justify-center shrink-0">
                        {stu.studentNumber}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-black text-slate-900 dark:text-white truncate">
                        {stu.fullName}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        ชั้น {stu.gradeLevel} · รหัส {stu.studentCode} · SDQ:{' '}
                        <b>{stu.signals.homeVisit.sdqRiskLevel}</b>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${
                        stu.attendance.isCriticalAlert
                          ? 'bg-rose-600 text-white'
                          : stu.attendance.isWarning
                          ? 'bg-amber-500 text-white'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      ขาด {stu.attendance.absentCount} ครั้ง
                    </span>
                    <div className="text-[10.5px] font-bold text-slate-500 mt-0.5">
                      มาเรียน {stu.attendance.attendancePct}%
                    </div>
                  </div>
                </div>

                {/* Top 3 Multiple Intelligences Pills */}
                <div className="flex flex-wrap gap-1">
                  {stu.topIntelligences.map((mi) => (
                    <span
                      key={mi.key}
                      className="px-2 py-0.5 rounded-full text-[10px] font-black text-white"
                      style={{ backgroundColor: mi.colorHex }}
                    >
                      {mi.shortTh} {mi.score}%
                    </span>
                  ))}
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                  <b>แนวทางแนะนำ:</b> {stu.miActionPlan[0]?.concreteActivity}
                </p>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setMiModalStudent(stu)}
                    className="flex-1 py-1.5 px-3 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Brain className="w-3.5 h-3.5" /> วิเคราะห์พหุปัญญา 8 ด้าน
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setReportModal({
                        open: true,
                        mode: 'INDIVIDUAL_MI',
                        studentKey: stu.studentKey,
                      })
                    }
                    title="ออกรายงานวิเคราะห์รายบุคคล A4"
                    className="p-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modals */}
      <DailyRetroactiveAttendanceModal
        open={attModal.open}
        doc={attModal.doc}
        defaultDaysOfWeek={attModal.scheduleDays}
        initialDate={attModal.initialDate}
        isSaving={
          saveDayMutation.isPending ||
          deleteDayMutation.isPending ||
          autoGenMutation.isPending
        }
        onClose={() => setAttModal({ open: false, doc: null, scheduleDays: [], initialDate: null })}
        onSaveDay={(date, hours, marks) => {
          if (!attModal.doc) return;
          saveDayMutation.mutate({ docId: attModal.doc.id, date, hours, marks });
        }}
        onDeleteDay={(date) => {
          if (!attModal.doc) return;
          deleteDayMutation.mutate({ docId: attModal.doc.id, date });
        }}
        onAutoGenerate={(payload) => {
          if (!attModal.doc) return;
          autoGenMutation.mutate({ docId: attModal.doc.id, ...payload });
        }}
      />

      <MultipleIntelligencesModal
        open={Boolean(miModalStudent)}
        student={miModalStudent}
        academicYear={hub.activeTerm.academic_year}
        semester={hub.activeTerm.semester}
        threshold={hub.threshold}
        onClose={() => setMiModalStudent(null)}
        onPrintIndividualA4={(stu) => {
          setMiModalStudent(null);
          setReportModal({
            open: true,
            mode: 'INDIVIDUAL_MI',
            studentKey: stu.studentKey,
          });
        }}
      />

      <AttendanceReportA4Modal
        open={reportModal.open}
        hub={hub}
        initialMode={reportModal.mode}
        initialSubjectKey={reportModal.subjectKey}
        initialStudentKey={reportModal.studentKey}
        onClose={() => setReportModal((p) => ({ ...p, open: false }))}
        onToast={showToast}
      />
    </div>
  );
};
