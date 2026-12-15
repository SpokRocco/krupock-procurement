import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  CalendarDays,
  Camera,
  CheckCircle2,
  Droplets,
  Edit3,
  Grid3X3,
  HeartPulse,
  Layers,
  Lock,
  Milk,
  Printer,
  Ruler,
  Save,
  Scale,
  School,
  Sparkles,
  Users,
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
import { HealthMilkInfographicModal } from '../components/classroom/HealthMilkInfographicModal';
import { HealthActivityBookStudioModal } from '../components/classroom/HealthActivityBookStudioModal';
import {
  NotebookImageAnalyzerModal,
  type NotebookScanMode,
} from '../components/classroom/NotebookImageAnalyzerModal';
import { ExecutiveAnalyticsReportStudioModal } from '../components/ExecutiveAnalyticsReportStudioModal';

type MilkIntakeStatus = 'DRANK_FULL' | 'DRANK_PARTIAL' | 'NOT_DRANK' | 'ABSENT';
type BrushingStatus = 'BRUSHED' | 'NOT_BRUSHED' | 'ABSENT';
type HealthScope = 'class' | 'level' | 'division' | 'school';

interface DashboardResponse {
  ok: boolean;
  accessScope?: {
    isAdmin: boolean;
    homeroomGrade: string;
    homeroomRoom: string;
    homeroomLevelGroup: string;
    homeroomLevelLabel: string;
    allowedGrades: string[];
  };
  scope: HealthScope;
  scopeTitle: string;
  monthKey: string;
  divisions?: Array<{ key: string; labelTh: string; grades: string[] }>;
  divisionComparison?: Array<{
    key: string;
    labelTh: string;
    student_count: number;
    measured_count: number;
    normal_pct: number;
    meets_moph_pct: number;
    milk_pct: number;
  }>;
  levelGroups: Array<{ key: string; labelTh: string; grades: string[] }>;
  availableClasses: Array<{ grade_level: string; room_number: string; student_count: number }>;
  summary: {
    totalStudents: number;
    measuredCount: number;
    meetsMophCount: number;
    meetsMophPct: number;
    avgBmi: number;
    bmiNormalPct: number;
    heightGoodPct: number;
    milkCompliancePct: number;
    milkDaysRecorded: number;
    milkFullEntries: number;
    milkNotDrankEntries: number;
  };
  spiderWeb: Array<{
    key?: string;
    axis: string;
    actual: number;
    mophTarget: number;
    fullMark: number;
    positiveLabel?: string;
    attentionLabel?: string;
    positiveStudents?: Array<{
      student_id: string;
      student_code: string;
      student_number: number;
      full_name: string;
      grade_level: string;
      room_number: string;
      metric_label: string;
    }>;
    attentionStudents?: Array<{
      student_id: string;
      student_code: string;
      student_number: number;
      full_name: string;
      grade_level: string;
      room_number: string;
      metric_label: string;
    }>;
  }>;
  wfhDistribution: Array<{ label: string; count: number; pct: number }>;
  hfaDistribution: Array<{ label: string; count: number; pct: number }>;
  gradeBreakdown: Array<{
    grade_level: string;
    room_number: string;
    level_group: string;
    student_count: number;
    measured_count: number;
    normal_pct: number;
    meets_moph_pct: number;
    thin_count: number;
    obese_count: number;
    milk_pct: number;
  }>;
  riskWatchlist: Array<{
    student_id: string;
    student_code: string;
    full_name: string;
    grade_level: string;
    room_number: string;
    weight_kg: number;
    height_cm: number;
    bmi: number;
    wfh_status: string;
    hfa_status: string;
    recommendation: string;
  }>;
}

interface MilkLogResponse {
  ok: boolean;
  date: string;
  grade_level: string;
  room_number: string;
  milk_type: 'UHT' | 'PASTEURIZED';
  note: string;
  hasSavedLog: boolean;
  students: Array<{
    id: string;
    student_number: number;
    student_code: string;
    full_name: string;
    gender: 'M' | 'F';
    status: MilkIntakeStatus;
    brushing_status?: BrushingStatus;
  }>;
  recentDates: Array<{
    date: string;
    milk_type: 'UHT' | 'PASTEURIZED';
    drank_full: number;
    brushed_count?: number;
    total: number;
  }>;
}

interface HealthMonthConfirmationDto {
  key: string;
  activity: 'milk' | 'brushing';
  grade_level: string;
  room_number: string;
  month_key: string;
  confirmed_by: string;
  confirmed_at: string;
  active_days_count: number;
  compliance_pct: number;
  full_100_students_count: number;
  total_students_count: number;
  note?: string;
}

interface MilkMonthlyMatrixResponse {
  ok: boolean;
  month_key: string;
  beYear: number;
  adYear: number;
  month: number;
  daysInMonth: number;
  weekdayCount?: number;
  grade_level: string;
  room_number: string;
  schoolName?: string;
  affiliation?: string;
  directorName?: string;
  homeroomTeachers?: Array<{ id: string; fullName: string; position: string; isPrimary: boolean }>;
  monthConfirmationMilk?: HealthMonthConfirmationDto | null;
  monthConfirmationBrushing?: HealthMonthConfirmationDto | null;
  milkCompliancePct?: number;
  brushingCompliancePct?: number;
  savedDaysCount: number;
  calendarDays: Array<{ day: number; isoDate: string; dayOfWeek: number; isWeekend: boolean }>;
  rows: Array<{
    student_id: string;
    student_number: number;
    student_code: string;
    full_name: string;
    dailyMilk: Record<number, MilkIntakeStatus | ''>;
    dailyBrushing: Record<number, BrushingStatus | ''>;
    milkFullDays: number;
    brushedDays: number;
    recordedDays: number;
  }>;
}

const BRUSHING_STATUS_META: Record<
  BrushingStatus,
  { label: string; short: string; activeCls: string; idleCls: string }
> = {
  BRUSHED: {
    label: '🪥 แปรงฟัน',
    short: '🪥',
    activeCls: 'bg-sky-600 text-white border-sky-600 shadow-xs',
    idleCls: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100',
  },
  NOT_BRUSHED: {
    label: 'ไม่แปรง',
    short: '✗',
    activeCls: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    idleCls: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100',
  },
  ABSENT: {
    label: 'ขาด',
    short: 'ข',
    activeCls: 'bg-slate-700 text-white border-slate-700 shadow-xs',
    idleCls: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200',
  },
};

const MILK_CELL_SHORT: Record<MilkIntakeStatus, { sym: string; cls: string }> = {
  DRANK_FULL: { sym: '✓', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  DRANK_PARTIAL: { sym: '½', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  NOT_DRANK: { sym: '✗', cls: 'bg-rose-100 text-rose-800 border-rose-300' },
  ABSENT: { sym: 'ข', cls: 'bg-slate-200 text-slate-700 border-slate-300' },
};

interface GrowthMonthResponse {
  ok: boolean;
  month_key: string;
  grade_level: string;
  room_number: string;
  students: Array<{
    student_id: string;
    student_number: number;
    student_code: string;
    full_name: string;
    gender: 'M' | 'F';
    weight_kg: number | null;
    height_cm: number | null;
    bmi: number | null;
    wfh_status: string | null;
    hfa_status: string | null;
    meets_moph_standard: boolean | null;
    note: string;
    prev_weight_kg: number | null;
    prev_height_cm: number | null;
  }>;
}

const MILK_STATUS_META: Record<
  MilkIntakeStatus,
  { label: string; activeCls: string; idleCls: string }
> = {
  DRANK_FULL: {
    label: 'ดื่มหมด',
    activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
    idleCls: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
  },
  DRANK_PARTIAL: {
    label: 'ดื่มบางส่วน',
    activeCls: 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs',
    idleCls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
  },
  NOT_DRANK: {
    label: 'ไม่ดื่ม/แพ้นม',
    activeCls: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    idleCls: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100',
  },
  ABSENT: {
    label: 'ขาดเรียน',
    activeCls: 'bg-slate-700 text-white border-slate-700 shadow-xs',
    idleCls: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200',
  },
};

function wfhBadgeClass(status: string | null): string {
  if (!status) return 'bg-slate-100 text-slate-500';
  if (status === 'สมส่วน') return 'bg-emerald-100 text-emerald-800 border border-emerald-300';
  if (status === 'ผอม' || status === 'อ้วน')
    return 'bg-rose-100 text-rose-800 border border-rose-300';
  return 'bg-amber-100 text-amber-900 border border-amber-300';
}

function hfaBadgeClass(status: string | null): string {
  if (!status) return 'bg-slate-100 text-slate-500';
  if (status === 'สูงตามเกณฑ์' || status === 'ค่อนข้างสูง' || status === 'สูง')
    return 'bg-sky-100 text-sky-800 border border-sky-300';
  if (status === 'เตี้ย') return 'bg-rose-100 text-rose-800 border border-rose-300';
  return 'bg-amber-100 text-amber-900 border border-amber-300';
}

export const ClassroomHealthMilkPage: React.FC = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { formatGrade } = useSiteSettings();
  const [activeTab, setActiveTab] = useState<'spider' | 'milk' | 'growth'>('spider');
  const [toast, setToast] = useState('');

  // Dashboard Scope State (auto-syncs with teacher's homeroom assignment!)
  const [scope, setScope] = useState<HealthScope>('school');
  const [selectedClassKey, setSelectedClassKey] = useState(
    `${user?.homeroomGradeLevel || 'ม.1'}__${user?.homeroomRoomNumber || '1'}`
  );
  const [selectedLevelGroup, setSelectedLevelGroup] = useState(
    user?.homeroomLevelGroup || 'LOWER_SECONDARY'
  );
  const [selectedDivision, setSelectedDivision] = useState<'EARLY_CHILDHOOD' | 'PRIMARY' | 'SECONDARY'>('PRIMARY');
  const [monthKey, setMonthKey] = useState(() => getDefaultObecMonthKey());
  const [infographicOpen, setInfographicOpen] = useState(false);
  const [bookStudioOpen, setBookStudioOpen] = useState(false);
  const [bookStudioActivity, setBookStudioActivity] = useState<'milk' | 'brushing' | 'unified'>('milk');
  const [selectedSpiderAxisKey, setSelectedSpiderAxisKey] = useState<string | null>(null);
  const [spiderGroupTab, setSpiderGroupTab] = useState<'attention' | 'positive'>('attention');
  const [bookStudioMode, setBookStudioMode] = useState<'monthly' | 'full_bound_book'>('full_bound_book');
  const [aiScanOpen, setAiScanOpen] = useState(false);
  const [aiScanMode, setAiScanMode] = useState<NotebookScanMode>('growth');
  const [execReportOpen, setExecReportOpen] = useState(false);

  useEffect(() => {
    if (user?.homeroomGradeLevel) {
      setSelectedClassKey(`${user.homeroomGradeLevel}__${user.homeroomRoomNumber || '1'}`);
    }
    if (user?.homeroomLevelGroup) {
      setSelectedLevelGroup(user.homeroomLevelGroup);
    }
  }, [user?.homeroomGradeLevel, user?.homeroomRoomNumber, user?.homeroomLevelGroup]);

  // Daily & Monthly Retroactive Milk + Brushing State (Defaults to Savings-style Monthly Grid!)
  const [milkSubMode, setMilkSubMode] = useState<'daily' | 'monthly'>('monthly');
  const [matrixLayer, setMatrixLayer] = useState<'milk' | 'brushing'>('milk');
  const [matrixUnlocked, setMatrixUnlocked] = useState<boolean>(true);
  const matrixTableRef = useRef<HTMLTableElement | null>(null);
  const [milkDate, setMilkDate] = useState(new Date().toISOString().slice(0, 10));
  const [milkType, setMilkType] = useState<'UHT' | 'PASTEURIZED'>('PASTEURIZED');
  const [milkNote, setMilkNote] = useState('');
  const [milkDraft, setMilkDraft] = useState<Record<string, MilkIntakeStatus>>({});
  const [brushingDraft, setBrushingDraft] = useState<Record<string, BrushingStatus>>({});
  const [monthlyMatrixDraft, setMonthlyMatrixDraft] = useState<
    Record<number, { milk: Record<string, MilkIntakeStatus>; brushing: Record<string, BrushingStatus> }>
  >({});
  const [dirtyMatrixDays, setDirtyMatrixDays] = useState<number[]>([]);

  // Monthly Growth Batch Draft State
  const [growthDraft, setGrowthDraft] = useState<
    Record<string, { weight_kg: string; height_cm: string; note: string }>
  >({});

  const [gradeLevel, roomNumber] = selectedClassKey.split('__');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  // =========================================================================
  // QUERIES
  // =========================================================================
  const dashboardQuery = useQuery({
    queryKey: [
      'school-health-dashboard',
      scope,
      gradeLevel,
      roomNumber,
      selectedLevelGroup,
      selectedDivision,
      monthKey,
    ],
    queryFn: () =>
      apiRequest<DashboardResponse>(
        `/school-health/dashboard?scope=${scope}&division=${selectedDivision}&grade_level=${encodeURIComponent(
          gradeLevel
        )}&room_number=${encodeURIComponent(roomNumber)}&level_group=${encodeURIComponent(
          selectedLevelGroup
        )}&month_key=${encodeURIComponent(monthKey)}`
      ),
  });

  const milkQuery = useQuery({
    queryKey: ['school-health-milk', milkDate, gradeLevel, roomNumber],
    queryFn: () =>
      apiRequest<MilkLogResponse>(
        `/school-health/milk?date=${encodeURIComponent(milkDate)}&grade_level=${encodeURIComponent(
          gradeLevel
        )}&room_number=${encodeURIComponent(roomNumber)}`
      ),
  });

  const milkMonthlyQuery = useQuery({
    queryKey: ['school-health-milk-monthly', monthKey, gradeLevel, roomNumber],
    queryFn: () =>
      apiRequest<MilkMonthlyMatrixResponse>(
        `/school-health/milk/monthly?month_key=${encodeURIComponent(
          monthKey
        )}&grade_level=${encodeURIComponent(gradeLevel)}&room_number=${encodeURIComponent(
          roomNumber
        )}`
      ),
  });

  const growthQuery = useQuery({
    queryKey: ['school-health-growth', monthKey, gradeLevel, roomNumber],
    queryFn: () =>
      apiRequest<GrowthMonthResponse>(
        `/school-health/growth?month_key=${encodeURIComponent(
          monthKey
        )}&grade_level=${encodeURIComponent(gradeLevel)}&room_number=${encodeURIComponent(
          roomNumber
        )}`
      ),
  });

  useEffect(() => {
    if (milkQuery.data) {
      const next: Record<string, MilkIntakeStatus> = {};
      const nextBrush: Record<string, BrushingStatus> = {};
      for (const s of milkQuery.data.students) {
        next[s.id] = s.status;
        nextBrush[s.id] = s.brushing_status || (s.status === 'ABSENT' ? 'ABSENT' : 'BRUSHED');
      }
      setMilkDraft(next);
      setBrushingDraft(nextBrush);
      setMilkType(milkQuery.data.milk_type);
      setMilkNote(milkQuery.data.note || '');
    }
  }, [milkQuery.data]);

  useEffect(() => {
    if (milkMonthlyQuery.data) {
      const next: Record<
        number,
        { milk: Record<string, MilkIntakeStatus>; brushing: Record<string, BrushingStatus> }
      > = {};
      for (const cd of milkMonthlyQuery.data.calendarDays) {
        const mRec: Record<string, MilkIntakeStatus> = {};
        const bRec: Record<string, BrushingStatus> = {};
        for (const r of milkMonthlyQuery.data.rows) {
          if (r.dailyMilk[cd.day]) mRec[r.student_id] = r.dailyMilk[cd.day] as MilkIntakeStatus;
          if (r.dailyBrushing[cd.day])
            bRec[r.student_id] = r.dailyBrushing[cd.day] as BrushingStatus;
        }
        if (Object.keys(mRec).length > 0 || Object.keys(bRec).length > 0) {
          next[cd.day] = { milk: mRec, brushing: bRec };
        }
      }
      setMonthlyMatrixDraft(next);
      setDirtyMatrixDays([]);
      const conf =
        matrixLayer === 'milk'
          ? milkMonthlyQuery.data.monthConfirmationMilk
          : milkMonthlyQuery.data.monthConfirmationBrushing;
      setMatrixUnlocked(!conf);
    }
  }, [milkMonthlyQuery.data, matrixLayer]);

  useEffect(() => {
    if (growthQuery.data) {
      const next: Record<string, { weight_kg: string; height_cm: string; note: string }> = {};
      for (const s of growthQuery.data.students) {
        next[s.student_id] = {
          weight_kg: s.weight_kg !== null ? String(s.weight_kg) : '',
          height_cm: s.height_cm !== null ? String(s.height_cm) : '',
          note: s.note || '',
        };
      }
      setGrowthDraft(next);
    }
  }, [growthQuery.data]);

  // =========================================================================
  // MUTATIONS
  // =========================================================================
  const saveMilkMutation = useMutation({
    mutationFn: () =>
      apiRequest('/school-health/milk', {
        method: 'POST',
        body: JSON.stringify({
          date: milkDate,
          grade_level: gradeLevel,
          room_number: roomNumber,
          milk_type: milkType,
          note: milkNote,
          records: milkDraft,
          brushing_records: brushingDraft,
        }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['school-health-milk'] });
      await qc.invalidateQueries({ queryKey: ['school-health-milk-monthly'] });
      await qc.invalidateQueries({ queryKey: ['school-health-dashboard'] });
      showToast(
        `บันทึกดื่มนม & แปรงฟัน ชั้น ${formatGrade(gradeLevel, roomNumber)} วันที่ ${milkDate} เรียบร้อย!`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ'),
  });

  const saveMonthlyMatrixMutation = useMutation({
    mutationFn: () => {
      const targetDays =
        dirtyMatrixDays.length > 0
          ? dirtyMatrixDays
          : Object.keys(monthlyMatrixDraft).map(Number);
      const daysPayload = targetDays
        .map((day) => {
          const entry = monthlyMatrixDraft[day];
          if (!entry) return null;
          return {
            day,
            milk_type: milkType,
            records: entry.milk,
            brushing_records: entry.brushing,
          };
        })
        .filter(Boolean);
      return apiRequest<{ ok: boolean; savedDays: number }>('/school-health/milk/batch-month', {
        method: 'POST',
        body: JSON.stringify({
          month_key: monthKey,
          grade_level: gradeLevel,
          room_number: roomNumber,
          milk_type: milkType,
          days: daysPayload,
        }),
      });
    },
    onSuccess: async (res) => {
      setDirtyMatrixDays([]);
      await qc.invalidateQueries({ queryKey: ['school-health-milk'] });
      await qc.invalidateQueries({ queryKey: ['school-health-milk-monthly'] });
      await qc.invalidateQueries({ queryKey: ['school-health-dashboard'] });
      showToast(
        `บันทึกแก้ไขย้อนหลังดื่มนม & แปรงฟัน ประจำเดือน ${formatThaiMonthKey(monthKey)} (${res.savedDays} วัน) เรียบร้อย!`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกทั้งเดือนไม่สำเร็จ'),
  });

  // One-click 100% ALL STUDENTS FULL MONTH (ดื่มนมครบ 100% หรือ แปรงฟันครบ 100% ทั้งเดือน!)
  const mark100PercentMutation = useMutation({
    mutationFn: (activity: 'milk' | 'brushing') =>
      apiRequest<{
        ok: boolean;
        activity: 'milk' | 'brushing';
        savedDays: number;
        studentCount: number;
        markedCells: number;
      }>('/school-health/milk/mark-100-percent', {
        method: 'POST',
        body: JSON.stringify({
          activity,
          month_key: monthKey,
          grade_level: gradeLevel,
          room_number: roomNumber,
          milk_type: milkType,
        }),
      }),
    onSuccess: async (res) => {
      setDirtyMatrixDays([]);
      await qc.invalidateQueries({ queryKey: ['school-health-milk'] });
      await qc.invalidateQueries({ queryKey: ['school-health-milk-monthly'] });
      await qc.invalidateQueries({ queryKey: ['school-health-dashboard'] });
      await qc.invalidateQueries({ queryKey: ['health-book-data'] });
      showToast(
        `บันทึก${res.activity === 'milk' ? 'ดื่มนมครบทุกคน 100%' : 'แปรงฟันครบทุกคน 100%'} ประจำเดือน ${formatThaiMonthKey(monthKey)} (${res.studentCount} คน × ${res.savedDays} วันเรียน) เรียบร้อยแล้ว!`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึก 100% ทั้งเดือนไม่สำเร็จ'),
  });

  // Monthly Confirmation (Lock / Unlock) separately for Milk and Brushing
  const confirmMonthMutation = useMutation({
    mutationFn: ({ activity, unlock }: { activity: 'milk' | 'brushing'; unlock?: boolean }) =>
      apiRequest<{ ok: boolean; confirmation: HealthMonthConfirmationDto | null }>(
        '/school-health/milk/confirm-month',
        {
          method: 'POST',
          body: JSON.stringify({
            activity,
            month_key: monthKey,
            grade_level: gradeLevel,
            room_number: roomNumber,
            unlock: Boolean(unlock),
          }),
        }
      ),
    onSuccess: async (res, vars) => {
      await qc.invalidateQueries({ queryKey: ['school-health-milk-monthly'] });
      await qc.invalidateQueries({ queryKey: ['health-book-data'] });
      if (vars.unlock) {
        setMatrixUnlocked(true);
        showToast('ปลดล็อกตารางรายเดือนแล้ว — สามารถแก้ไขข้อมูลได้ทันที');
      } else {
        setMatrixUnlocked(false);
        showToast(
          `ยืนยันผลบันทึก${vars.activity === 'milk' ? 'การดื่มนม' : 'การแปรงฟัน'}ประจำเดือน ${formatThaiMonthKey(monthKey)} (${res.confirmation?.compliance_pct ?? 100}%) เรียบร้อย!`
        );
      }
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ยืนยันรายเดือนไม่สำเร็จ'),
  });

  const saveGrowthMutation = useMutation({
    mutationFn: () => {
      const entries = Object.entries(growthDraft)
        .filter(([, v]) => Number(v.weight_kg) > 0 && Number(v.height_cm) > 0)
        .map(([student_id, v]) => ({
          student_id,
          weight_kg: Number(v.weight_kg),
          height_cm: Number(v.height_cm),
          note: v.note,
        }));
      return apiRequest<{ ok: boolean; savedCount: number }>('/school-health/growth/batch', {
        method: 'POST',
        body: JSON.stringify({
          month_key: monthKey,
          grade_level: gradeLevel,
          room_number: roomNumber,
          entries,
        }),
      });
    },
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['school-health-growth'] });
      await qc.invalidateQueries({ queryKey: ['school-health-dashboard'] });
      showToast(
        `บันทึกน้ำหนัก-ส่วนสูงรายเดือน (${monthKey}) ชั้น ${formatGrade(gradeLevel, roomNumber)} สำเร็จ ${res.savedCount} คน!`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกน้ำหนัก-ส่วนสูงไม่สำเร็จ'),
  });

  const dash = dashboardQuery.data;
  const availableClasses = dash?.availableClasses || [
    { grade_level: 'ป.6', room_number: '1', student_count: 5 },
    { grade_level: 'ม.1', room_number: '1', student_count: 10 },
    { grade_level: 'ม.2', room_number: '1', student_count: 4 },
    { grade_level: 'ม.3', room_number: '1', student_count: 4 },
  ];

  const milkSummary = useMemo(() => {
    const vals = Object.values(milkDraft);
    const full = vals.filter((v) => v === 'DRANK_FULL').length;
    const partial = vals.filter((v) => v === 'DRANK_PARTIAL').length;
    const notDrank = vals.filter((v) => v === 'NOT_DRANK').length;
    const absent = vals.filter((v) => v === 'ABSENT').length;
    return { total: vals.length, full, partial, notDrank, absent };
  }, [milkDraft]);

  const handlePrintHealthReport = () => {
    setInfographicOpen(true);
  };

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Homeroom Teacher Assignment Bar */}
      <HomeroomSetupBar
        onApplied={(g, r, lvl) => {
          setSelectedClassKey(`${g}__${r}`);
          setSelectedLevelGroup(lvl);
        }}
        onToast={showToast}
      />

      {/* Hero Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-700 text-white p-5 sm:p-6 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              งานธุรการชั้นเรียน · KidDiary + Thai School Lunch + มาตรฐานกรมอนามัย กระทรวงสาธารณสุข
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
              <HeartPulse className="w-6 h-6 text-amber-300 shrink-0" />
              บันทึกการดื่มนมรายวัน · น้ำหนัก-ส่วนสูงรายเดือน &amp; Spider Web วิเคราะห์สุขภาพ
            </h1>
            <p className="text-xs text-white/90">
              ดึงรายชื่อนักเรียนจากฐานข้อมูลทั้งโรงเรียนอัตโนมัติ วิเคราะห์ค่า BMI และเกณฑ์กรมอนามัย (สมส่วน/สูงดีสมวัย) พร้อมกราฟ Spider Web รายชั้น รายช่วงชั้น และภาพรวมทั้งโรงเรียน
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('milk');
                setAiScanMode('milk_brushing');
                setAiScanOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-sky-400 hover:bg-sky-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Camera className="w-4 h-4" /> สแกนเอกสารดื่มนม &amp; แปรงฟัน (AI)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('growth');
                setAiScanMode('growth');
                setAiScanOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Camera className="w-4 h-4" /> สแกนภาพสมุด นน.–สส. (AI)
            </button>
            <button
              type="button"
              data-testid="open-unified-health-book-btn"
              onClick={() => {
                setBookStudioActivity('unified');
                setBookStudioMode('full_bound_book');
                setBookStudioOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-amber-300" /> ออกเล่มรวมสุขภาพ (เลือกหัวข้อ / ปีการศึกษา)
            </button>
            <button
              type="button"
              onClick={() => {
                setBookStudioActivity('milk');
                setBookStudioMode('full_bound_book');
                setBookStudioOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-white text-emerald-800 hover:bg-emerald-50 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <BookOpen className="w-4 h-4" /> ออกรูปเล่มดื่มนม (A4)
            </button>
            <button
              type="button"
              onClick={() => {
                setBookStudioActivity('brushing');
                setBookStudioMode('full_bound_book');
                setBookStudioOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-sky-100 text-sky-900 hover:bg-sky-200 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <BookOpen className="w-4 h-4" /> ออกรูปเล่มแปรงฟัน (A4)
            </button>
            <button
              type="button"
              onClick={handlePrintHealthReport}
              className="px-4 py-2 rounded-full bg-white/95 text-teal-800 hover:bg-amber-50 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-4 h-4" /> พิมพ์อินโฟกราฟิกสุขภาพ (A4)
            </button>
            <button
              type="button"
              onClick={() => setExecReportOpen(true)}
              className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-emerald-300 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Layers className="w-4 h-4" /> รายงานสถิติ / เล่มรวมทั้งหมด
            </button>
          </div>
        </div>

        {/* 3 Main Tabs */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            {
              id: 'spider' as const,
              icon: Activity,
              label: 'แดชบอร์ด Spider Web วิเคราะห์สุขภาพ (สธ.)',
            },
            {
              id: 'milk' as const,
              icon: Milk,
              label: 'บันทึกดื่มนม & แปรงฟัน (รายวัน / ย้อนหลังทั้งเดือน)',
            },
            {
              id: 'growth' as const,
              icon: Scale,
              label: 'บันทึกน้ำหนัก-ส่วนสูงรายเดือน (คำนวณ BMI)',
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2.5 rounded-full font-black inline-flex items-center gap-2 cursor-pointer transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: SPIDER WEB HEALTH & MOPH ANALYTICS DASHBOARD                 */}
      {/* =================================================================== */}
      {activeTab === 'spider' && (
        <div className="space-y-4">
          {/* 3-Level Scope Selector Strip */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-slate-700 dark:text-slate-200">มุมมองวิเคราะห์:</span>
              {dash?.accessScope?.isAdmin !== false ? (
                <>
                  {(
                    [
                      { id: 'school', label: 'ทั้งโรงเรียน', icon: School },
                      { id: 'division', label: 'ประถม vs มัธยม', icon: Activity },
                      { id: 'level', label: 'รายช่วงชั้น', icon: Layers },
                      { id: 'class', label: 'รายชั้น / ห้อง', icon: Users },
                    ] as const
                  ).map((s) => {
                    const Icon = s.icon;
                    const active = scope === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setScope(s.id)}
                        className={`px-3.5 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                          active
                            ? 'bg-gradient-to-r from-[#FF5200] to-rose-500 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{s.label}</span>
                      </button>
                    );
                  })}

                  {scope === 'division' && (
                    <select
                      value={selectedDivision}
                      onChange={(e) =>
                        setSelectedDivision(
                          e.target.value as 'EARLY_CHILDHOOD' | 'PRIMARY' | 'SECONDARY'
                        )
                      }
                      className="rounded-xl border-2 border-teal-300 bg-teal-50/70 dark:bg-slate-950 px-3 py-1.5 font-black text-teal-900 dark:text-teal-200"
                    >
                      {(dash?.divisions || []).map((div) => (
                        <option key={div.key} value={div.key}>
                          {div.labelTh}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              ) : (
                <>
                  <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-black">
                    สิทธิ์ครูประจำชั้น: {dash?.accessScope?.homeroomLevelLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setScope('level')}
                    className={`px-3 py-1.5 rounded-full font-black cursor-pointer ${
                      scope === 'level' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    ทั้งช่วงชั้นของฉัน
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('class')}
                    className={`px-3 py-1.5 rounded-full font-black cursor-pointer ${
                      scope === 'class' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    รายชั้นในกลุ่ม
                  </button>
                </>
              )}

              {scope === 'level' && (
                <select
                  value={selectedLevelGroup}
                  onChange={(e) => setSelectedLevelGroup(e.target.value)}
                  className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
                >
                  {(dash?.levelGroups || []).map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.labelTh}
                    </option>
                  ))}
                </select>
              )}

              {scope === 'class' && (
                <select
                  value={selectedClassKey}
                  onChange={(e) => setSelectedClassKey(e.target.value)}
                  className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
                >
                  {availableClasses.map((c) => (
                    <option
                      key={`${c.grade_level}__${c.room_number}`}
                      value={`${c.grade_level}__${c.room_number}`}
                    >
                      ชั้น {formatGrade(c.grade_level, c.room_number)} ({c.student_count} คน)
                    </option>
                  ))}
                </select>
              )}
            </div>

            <ThaiMonthYearPicker
              monthKey={monthKey}
              onChange={setMonthKey}
              label="เดือนอ้างอิง:"
            />
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-4 shadow-sm">
              <div className="text-[11px] font-bold opacity-90">ผ่านเกณฑ์กรมอนามัย (สมส่วน+สูงดี)</div>
              <div className="text-2xl font-black mt-1">{dash?.summary.meetsMophPct ?? 0}%</div>
              <div className="text-[11px] opacity-90 mt-0.5">
                {dash?.summary.meetsMophCount ?? 0} จาก {dash?.summary.measuredCount ?? 0} คนที่ชั่ง-วัด
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white p-4 shadow-sm">
              <div className="text-[11px] font-bold opacity-90">สมส่วนตามเกณฑ์ BMI สาธารณสุข</div>
              <div className="text-2xl font-black mt-1">{dash?.summary.bmiNormalPct ?? 0}%</div>
              <div className="text-[11px] opacity-90 mt-0.5">
                ค่า BMI เฉลี่ย {dash?.summary.avgBmi ?? 0} kg/m²
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#FF5200] to-amber-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-bold opacity-90">วินัยการดื่มนมโรงเรียนรายวัน</div>
              <div className="text-2xl font-black mt-1">{dash?.summary.milkCompliancePct ?? 0}%</div>
              <div className="text-[11px] opacity-90 mt-0.5">
                บันทึกแล้ว {dash?.summary.milkDaysRecorded ?? 0} วันเรียน
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-white p-4 shadow-sm">
              <div className="text-[11px] font-bold opacity-90">นักเรียนกลุ่มเฝ้าระวังโภชนาการ</div>
              <div className="text-2xl font-black mt-1">{dash?.riskWatchlist.length ?? 0} คน</div>
              <div className="text-[11px] opacity-90 mt-0.5">
                ผอม / เตี้ย / ท้วม-เริ่มอ้วน-อ้วน
              </div>
            </div>
          </div>

          {/* Main Spider Web (Radar Chart) + Nutrition Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left 7 cols: Spider Web Radar Chart */}
            <div className="lg:col-span-7 rounded-[26px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#FF5200]" />
                    กราฟ Spider Web วิเคราะห์สุขภาพเทียบเกณฑ์สาธารณสุข (กรมอนามัย)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    ขอบเขต: <b className="text-indigo-700 dark:text-indigo-300">{dash?.scopeTitle || '-'}</b> ·
                    เปรียบเทียบผลจริง (สีส้ม) กับเกณฑ์เป้าหมายกระทรวงสาธารณสุข (สีเขียว)
                  </p>
                </div>
              </div>

              <div className="w-full h-[340px]">
                {dash?.spiderWeb && dash.spiderWeb.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart
                    cx="50%"
                    cy="50%"
                    outerRadius="72%"
                    data={dash.spiderWeb}
                    onClick={(state: unknown) => {
                      const s = state as { activeLabel?: string } | null;
                      if (s?.activeLabel) {
                        const hit = dash.spiderWeb.find((x) => x.axis === s.activeLabel);
                        if (hit) setSelectedSpiderAxisKey(hit.key || hit.axis);
                      }
                    }}
                  >
                    <PolarGrid stroke="#cbd5e1" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }}
                    />
                    <PolarRadiusAxis
                      angle={30}
                      domain={[0, 100]}
                      tick={{ fill: '#64748b', fontSize: 10 }}
                    />
                    <Radar
                      name="เกณฑ์เป้าหมายสาธารณสุข (%)"
                      dataKey="mophTarget"
                      stroke="#10b981"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      fill="#10b981"
                      fillOpacity={0.14}
                    />
                    <Radar
                      name={`ผลจริง · ${dash?.scopeTitle || 'โรงเรียน'}`}
                      dataKey="actual"
                      stroke="#FF5200"
                      strokeWidth={2.5}
                      fill="#FF5200"
                      fillOpacity={0.34}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0]?.payload as DashboardResponse['spiderWeb'][number] | undefined;
                        if (!row) return null;
                        const posList = row.positiveStudents || [];
                        const attnList = row.attentionStudents || [];
                        return (
                          <div className="rounded-2xl bg-white/98 dark:bg-slate-900/98 border-2 border-indigo-200 dark:border-indigo-800 shadow-2xl p-3 max-w-[300px] text-[11px] space-y-1.5">
                            <div className="font-black text-slate-900 dark:text-white text-xs border-b border-slate-100 pb-1">
                              🕸️ {row.axis} — ผลจริง {row.actual}% (เกณฑ์ {row.mophTarget}%)
                            </div>
                            <div>
                              <div className="font-black text-emerald-700">
                                ✓ {row.positiveLabel || 'ผ่านเกณฑ์'}: {posList.length} คน
                              </div>
                              {posList.slice(0, 4).map((st) => (
                                <div key={st.student_id} className="text-[10.5px] text-slate-600 truncate">
                                  • {st.full_name} ({st.grade_level}) · {st.metric_label}
                                </div>
                              ))}
                              {posList.length > 4 && (
                                <div className="text-[10px] text-emerald-600 font-bold">
                                  + อีก {posList.length - 4} คน
                                </div>
                              )}
                            </div>
                            <div>
                              <div className="font-black text-rose-700">
                                ⚠ {row.attentionLabel || 'ควรดูแล'}: {attnList.length} คน
                              </div>
                              {attnList.slice(0, 4).map((st) => (
                                <div key={st.student_id} className="text-[10.5px] text-slate-600 truncate">
                                  • {st.full_name} ({st.grade_level}) · {st.metric_label}
                                </div>
                              ))}
                              {attnList.length > 4 && (
                                <div className="text-[10px] text-rose-600 font-bold">
                                  + อีก {attnList.length - 4} คน
                                </div>
                              )}
                            </div>
                            <div className="text-[10px] font-black text-indigo-600 pt-1 border-t border-slate-100">
                              💡 คลิกที่กราฟหรือปุ่มด้านล่างเพื่อเปิดดูและแยกกลุ่มรายชื่อครบทุกคน
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700 }} />
                  </RadarChart>
                </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold">
                    กำลังประมวลผลข้อมูลสุขภาพ Spider Web...
                  </div>
                )}
              </div>

              {/* Interactive Axis Drill-Down Buttons & Grouped Student Roster Panel */}
              {dash?.spiderWeb && dash.spiderWeb.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="text-[11px] font-black text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                    <span>คลิกเลือกมิติเพื่อแสดงและแยกกลุ่มรายชื่อนักเรียนในแต่ละด้าน:</span>
                    {selectedSpiderAxisKey && (
                      <button
                        type="button"
                        onClick={() => setSelectedSpiderAxisKey(null)}
                        className="text-rose-600 hover:underline font-bold cursor-pointer"
                      >
                        ปิดรายชื่อ
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {dash.spiderWeb.map((ax) => {
                      const k = ax.key || ax.axis;
                      const active = selectedSpiderAxisKey === k;
                      const attnCnt = ax.attentionStudents?.length || 0;
                      const posCnt = ax.positiveStudents?.length || 0;
                      return (
                        <button
                          key={k}
                          type="button"
                          data-testid={`health-spider-axis-${k}`}
                          onClick={() => setSelectedSpiderAxisKey(active ? null : k)}
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-black cursor-pointer transition inline-flex items-center gap-1.5 ${
                            active
                              ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-indigo-400 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span>{ax.axis}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                              active
                                ? 'bg-white/25 text-white'
                                : attnCnt > 0
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            ✓{posCnt} / ⚠{attnCnt}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedSpiderAxisKey &&
                    (() => {
                      const activeAx = dash.spiderWeb.find(
                        (x) => (x.key || x.axis) === selectedSpiderAxisKey
                      );
                      if (!activeAx) return null;
                      const posList = activeAx.positiveStudents || [];
                      const attnList = activeAx.attentionStudents || [];
                      const showingList = spiderGroupTab === 'attention' ? attnList : posList;
                      return (
                        <div
                          data-testid="health-spider-student-drawer"
                          className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-slate-950 p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-black text-xs text-indigo-950 dark:text-indigo-200">
                              รายชื่อนักเรียนแยกกลุ่มด้าน “{activeAx.axis}” ({activeAx.actual}% · เกณฑ์ {activeAx.mophTarget}%)
                            </div>
                            <div className="inline-flex rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => setSpiderGroupTab('attention')}
                                className={`px-2.5 py-1 rounded-full font-black cursor-pointer ${
                                  spiderGroupTab === 'attention'
                                    ? 'bg-rose-600 text-white'
                                    : 'text-slate-600'
                                }`}
                              >
                                ⚠ {activeAx.attentionLabel || 'กลุ่มควรดูแล'} ({attnList.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setSpiderGroupTab('positive')}
                                className={`px-2.5 py-1 rounded-full font-black cursor-pointer ${
                                  spiderGroupTab === 'positive'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-600'
                                }`}
                              >
                                ✓ {activeAx.positiveLabel || 'กลุ่มผ่านเกณฑ์'} ({posList.length})
                              </button>
                            </div>
                          </div>

                          {showingList.length === 0 ? (
                            <div className="py-4 text-center text-xs font-bold text-slate-500">
                              ไม่มีนักเรียนในกลุ่มนี้
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[210px] overflow-y-auto pr-1">
                              {showingList.map((st) => (
                                <button
                                  key={st.student_id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedClassKey(`${st.grade_level}__${st.room_number}`);
                                    setScope('class');
                                  }}
                                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition"
                                >
                                  <div className="min-w-0">
                                    <div className="font-black text-[11.5px] text-slate-900 dark:text-white truncate">
                                      {st.full_name}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 truncate">
                                      ชั้น {formatGrade(st.grade_level, st.room_number)} เลขที่ {st.student_number} · {st.metric_label}
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-black text-indigo-600 shrink-0">
                                    เจาะดูชั้น →
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                </div>
              )}
            </div>

            {/* Right 5 cols: 6-Level WfH & 5-Level HfA Distributions */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2.5">
                <h3 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-indigo-600" />
                  1. น้ำหนักตามเกณฑ์ส่วนสูง / BMI (6 ระดับ กรมอนามัย)
                </h3>
                <div className="space-y-2">
                  {(dash?.wfhDistribution || []).map((row) => {
                    const barColor =
                      row.label === 'สมส่วน'
                        ? 'bg-emerald-500'
                        : row.label === 'ผอม' || row.label === 'อ้วน'
                        ? 'bg-rose-500'
                        : 'bg-amber-400';
                    return (
                      <div key={row.label} className="space-y-0.5">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span>{row.label}</span>
                          <span>
                            {row.count} คน ({row.pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.min(100, row.pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2.5">
                <h3 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Ruler className="w-4 h-4 text-sky-600" />
                  2. ส่วนสูงตามเกณฑ์อายุ (5 ระดับ กรมอนามัย)
                </h3>
                <div className="space-y-2">
                  {(dash?.hfaDistribution || []).map((row) => {
                    const barColor =
                      row.label === 'สูงตามเกณฑ์' ||
                      row.label === 'ค่อนข้างสูง' ||
                      row.label === 'สูง'
                        ? 'bg-sky-500'
                        : row.label === 'เตี้ย'
                        ? 'bg-rose-500'
                        : 'bg-amber-400';
                    return (
                      <div key={row.label} className="space-y-0.5">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span>{row.label}</span>
                          <span>
                            {row.count} คน ({row.pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.min(100, row.pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Grade-by-Grade Comparison Table */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3 overflow-x-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <School className="w-4 h-4 text-teal-600" />
                ตารางเปรียบเทียบสุขภาพและการดื่มนมรายระดับชั้น (คลิกชั้นเพื่อเจาะดู Spider Web)
              </h3>
            </div>
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-[11px]">
                  <th className="py-2 px-2">ชั้นเรียน</th>
                  <th className="py-2 px-2 text-center">นักเรียน</th>
                  <th className="py-2 px-2 text-center">ชั่ง-วัดแล้ว</th>
                  <th className="py-2 px-2 text-center">สมส่วน (%)</th>
                  <th className="py-2 px-2 text-center">ผ่านเกณฑ์ สธ. (%)</th>
                  <th className="py-2 px-2 text-center">ผอม/ค่อนข้างผอม</th>
                  <th className="py-2 px-2 text-center">เริ่มอ้วน/อ้วน</th>
                  <th className="py-2 px-2 text-center">ดื่มนมครบ (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(dash?.gradeBreakdown || []).map((g) => (
                  <tr
                    key={`${g.grade_level}-${g.room_number}`}
                    onClick={() => {
                      setSelectedClassKey(`${g.grade_level}__${g.room_number}`);
                      setScope('class');
                    }}
                    className="hover:bg-indigo-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition"
                  >
                    <td className="py-2.5 px-2 font-black text-indigo-700 dark:text-indigo-300">
                      ชั้น {formatGrade(g.grade_level, g.room_number)}
                    </td>
                    <td className="py-2.5 px-2 text-center font-bold">{g.student_count} คน</td>
                    <td className="py-2.5 px-2 text-center font-bold">{g.measured_count} คน</td>
                    <td className="py-2.5 px-2 text-center font-black text-emerald-700">
                      {g.normal_pct}%
                    </td>
                    <td className="py-2.5 px-2 text-center font-black text-sky-700">
                      {g.meets_moph_pct}%
                    </td>
                    <td className="py-2.5 px-2 text-center font-bold text-amber-700">
                      {g.thin_count} คน
                    </td>
                    <td className="py-2.5 px-2 text-center font-bold text-rose-700">
                      {g.obese_count} คน
                    </td>
                    <td className="py-2.5 px-2 text-center font-black text-[#FF5200]">
                      {g.milk_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Risk Watchlist */}
          {(dash?.riskWatchlist.length ?? 0) > 0 && (
            <div className="rounded-[24px] border-2 border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3 overflow-x-auto">
              <h3 className="text-sm font-black text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                รายชื่อนักเรียนกลุ่มเฝ้าระวังภาวะโภชนาการ ({dash?.riskWatchlist.length} คน) · แนวทางดูแลตามกรมอนามัย
              </h3>
              <table className="w-full min-w-[720px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-rose-100 dark:border-slate-800 text-slate-500 text-[11px]">
                    <th className="py-2 px-2">ชื่อ-สกุล</th>
                    <th className="py-2 px-2 text-center">ชั้น</th>
                    <th className="py-2 px-2 text-center">นน./สส.</th>
                    <th className="py-2 px-2 text-center">BMI</th>
                    <th className="py-2 px-2 text-center">น้ำหนัก/ส่วนสูง</th>
                    <th className="py-2 px-2 text-center">ส่วนสูง/อายุ</th>
                    <th className="py-2 px-2">ข้อเสนอแนะเชิงรุก (สาธารณสุข)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(dash?.riskWatchlist || []).map((w) => (
                    <tr key={w.student_id}>
                      <td className="py-2 px-2 font-bold text-slate-900 dark:text-white">
                        {w.full_name}
                      </td>
                      <td className="py-2 px-2 text-center font-bold">
                        {formatGrade(w.grade_level, w.room_number)}
                      </td>
                      <td className="py-2 px-2 text-center font-mono">
                        {w.weight_kg} กก. / {w.height_cm} ซม.
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-black">{w.bmi}</td>
                      <td className="py-2 px-2 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${wfhBadgeClass(
                            w.wfh_status
                          )}`}
                        >
                          {w.wfh_status}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${hfaBadgeClass(
                            w.hfa_status
                          )}`}
                        >
                          {w.hfa_status}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-[11px] text-slate-600 dark:text-slate-300">
                        {w.recommendation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: DAILY & FULL-MONTH RETROACTIVE MILK + BRUSHING TEETH LOG     */}
      {/* =================================================================== */}
      {activeTab === 'milk' && (
        <div className="space-y-4">
          {/* Sub-mode Switcher: Daily vs Full-Month Retroactive Matrix + AI Paper Scanner */}
          <div className="rounded-[24px] border border-teal-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-full">
              <button
                type="button"
                onClick={() => setMilkSubMode('daily')}
                className={`px-3.5 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  milkSubMode === 'daily'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" /> บันทึกทีละวัน (รายวัน / ย้อนหลัง)
              </button>
              <button
                type="button"
                onClick={() => setMilkSubMode('monthly')}
                className={`px-3.5 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  milkSubMode === 'monthly'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" /> ตารางรายเดือนทั้งเล่ม (วันที่ 1–31 · แก้ไขย้อนหลัง)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAiScanMode('milk_brushing');
                  setAiScanOpen(true);
                }}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Camera className="w-4 h-4" /> สแกนเอกสารเปเปอร์ดื่มนม &amp; แปรงฟันรายเดือน (AI)
              </button>
            </div>
          </div>

          {milkSubMode === 'daily' ? (
            <>
              <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-teal-600" />
                    <span className="font-bold">วันที่บันทึก (เลือกย้อนหลังได้):</span>
                    <input
                      type="date"
                      value={milkDate}
                      onChange={(e) => setMilkDate(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
                    />
                  </label>

                  <select
                    value={selectedClassKey}
                    onChange={(e) => setSelectedClassKey(e.target.value)}
                    className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
                  >
                    {availableClasses.map((c) => (
                      <option
                        key={`${c.grade_level}__${c.room_number}`}
                        value={`${c.grade_level}__${c.room_number}`}
                      >
                        ชั้น {formatGrade(c.grade_level, c.room_number)} ({c.student_count} คน)
                      </option>
                    ))}
                  </select>

                  <select
                    value={milkType}
                    onChange={(e) => setMilkType(e.target.value as 'UHT' | 'PASTEURIZED')}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-bold"
                  >
                    <option value="PASTEURIZED">นมพาสเจอร์ไรส์ (ถุง)</option>
                    <option value="UHT">นม UHT (กล่อง)</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, MilkIntakeStatus> = {};
                      for (const s of milkQuery.data?.students || []) {
                        next[s.id] = 'DRANK_FULL';
                      }
                      setMilkDraft(next);
                    }}
                    className="px-3 py-2 rounded-full bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Droplets className="w-3.5 h-3.5" /> ทุกคนดื่มหมด
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, BrushingStatus> = {};
                      for (const s of milkQuery.data?.students || []) {
                        next[s.id] = 'BRUSHED';
                      }
                      setBrushingDraft(next);
                    }}
                    className="px-3 py-2 rounded-full bg-sky-100 hover:bg-sky-200 text-sky-900 font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    🪥 ทุกคนแปรงฟันครบ
                  </button>

                  <button
                    type="button"
                    disabled={saveMilkMutation.isPending}
                    onClick={() => saveMilkMutation.mutate()}
                    className="px-5 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saveMilkMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกดื่มนม & แปรงฟัน'}</span>
                  </button>
                </div>
              </div>

              {/* Summary Pills + Recent Recorded Dates */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex flex-wrap gap-2 text-[11px] font-black">
                  <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    ดื่มหมด {milkSummary.full} คน
                  </span>
                  <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800">
                    บางส่วน {milkSummary.partial} คน
                  </span>
                  <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-800">
                    ไม่ดื่ม {milkSummary.notDrank} คน
                  </span>
                  <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-800">
                    🪥 แปรงฟัน {Object.values(brushingDraft).filter((v) => v === 'BRUSHED').length} คน
                  </span>
                </div>

                {(milkQuery.data?.recentDates.length ?? 0) > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500">วันที่บันทึกแล้ว (คลิกแก้ย้อนหลัง):</span>
                    {milkQuery.data!.recentDates.slice(0, 8).map((d) => (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => setMilkDate(d.date)}
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer border ${
                          d.date === milkDate
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 hover:border-teal-400'
                        }`}
                      >
                        {d.date} (นม {d.drank_full}/{d.total})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Daily Milk & Brushing Student Rows */}
              <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 shadow-xs overflow-hidden">
                {(milkQuery.data?.students || []).map((stu) => {
                  const curStatus = milkDraft[stu.id] || 'DRANK_FULL';
                  const curBrush = brushingDraft[stu.id] || 'BRUSHED';
                  return (
                    <div
                      key={stu.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <span className="w-7 h-7 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-200 font-black flex items-center justify-center">
                          {stu.student_number}
                        </span>
                        <div>
                          <div className="font-black text-slate-900 dark:text-white">{stu.full_name}</div>
                          <div className="text-[10.5px] text-slate-500">
                            รหัส {stu.student_code || '-'} · ชั้น {formatGrade(gradeLevel, roomNumber)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {/* Milk buttons */}
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[10px] font-black text-slate-400 mr-0.5">🥛</span>
                          {(['DRANK_FULL', 'DRANK_PARTIAL', 'NOT_DRANK', 'ABSENT'] as const).map((st) => {
                            const meta = MILK_STATUS_META[st];
                            const active = curStatus === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => {
                                  setMilkDraft((prev) => ({ ...prev, [stu.id]: st }));
                                  if (st === 'ABSENT') {
                                    setBrushingDraft((prev) => ({ ...prev, [stu.id]: 'ABSENT' }));
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-full border font-black text-[11px] cursor-pointer transition ${
                                  active ? meta.activeCls : meta.idleCls
                                }`}
                              >
                                {meta.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Brushing Teeth buttons */}
                        <div className="flex flex-wrap items-center gap-1 pl-2 border-l border-slate-200 dark:border-slate-700">
                          {(['BRUSHED', 'NOT_BRUSHED', 'ABSENT'] as const).map((bst) => {
                            const bMeta = BRUSHING_STATUS_META[bst];
                            const active = curBrush === bst;
                            return (
                              <button
                                key={bst}
                                type="button"
                                onClick={() => setBrushingDraft((prev) => ({ ...prev, [stu.id]: bst }))}
                                className={`px-2.5 py-1 rounded-full border font-black text-[11px] cursor-pointer transition ${
                                  active ? bMeta.activeCls : bMeta.idleCls
                                }`}
                              >
                                {bMeta.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* FULL-MONTH SAVINGS-STYLE INLINE MATRIX (แยกดื่มนม & แปรงฟัน · ปุ่ม 100% ทั้งเดือน · ยืนยันรายเดือน · ออกรูปเล่ม A4) */
            (() => {
              const activeConfirmation =
                matrixLayer === 'milk'
                  ? milkMonthlyQuery.data?.monthConfirmationMilk
                  : milkMonthlyQuery.data?.monthConfirmationBrushing;
              const weekdayDays = (milkMonthlyQuery.data?.calendarDays || []).filter((c) => !c.isWeekend);
              const isMilkLayer = matrixLayer === 'milk';

              const toggleCellAt = (stuId: string, day: number) => {
                if (!matrixUnlocked) return;
                const milkSeq: MilkIntakeStatus[] = [
                  'DRANK_FULL',
                  'DRANK_PARTIAL',
                  'NOT_DRANK',
                  'ABSENT',
                ];
                const brushSeq: BrushingStatus[] = ['BRUSHED', 'NOT_BRUSHED', 'ABSENT'];
                setMonthlyMatrixDraft((prev) => {
                  const cur = prev[day] || { milk: {}, brushing: {} };
                  if (isMilkLayer) {
                    const curM = cur.milk[stuId];
                    const nextM = curM
                      ? milkSeq[(milkSeq.indexOf(curM) + 1) % milkSeq.length]
                      : 'DRANK_FULL';
                    return {
                      ...prev,
                      [day]: {
                        milk: { ...cur.milk, [stuId]: nextM },
                        brushing: { ...cur.brushing },
                      },
                    };
                  }
                  const curB = cur.brushing[stuId];
                  const nextB = curB
                    ? brushSeq[(brushSeq.indexOf(curB) + 1) % brushSeq.length]
                    : 'BRUSHED';
                  return {
                    ...prev,
                    [day]: {
                      milk: { ...cur.milk },
                      brushing: { ...cur.brushing, [stuId]: nextB },
                    },
                  };
                });
                setDirtyMatrixDays((prev) => (prev.includes(day) ? prev : [...prev, day]));
              };

              const focusHealthCell = (rIdx: number, cIdx: number) => {
                if (!matrixTableRef.current) return;
                const totalR = milkMonthlyQuery.data?.rows.length || 0;
                const totalC = weekdayDays.length;
                if (!totalR || !totalC) return;
                let r = rIdx;
                let c = cIdx;
                if (c >= totalC) {
                  c = 0;
                  r = (r + 1) % totalR;
                } else if (c < 0) {
                  c = totalC - 1;
                  r = (r - 1 + totalR) % totalR;
                }
                if (r >= totalR) r = 0;
                if (r < 0) r = totalR - 1;
                const el = matrixTableRef.current.querySelector<HTMLButtonElement>(
                  `button[data-hl-row="${r}"][data-hl-col="${c}"]`
                );
                el?.focus();
              };

              return (
                <div className="space-y-3">
                  {/* Top Activity Switcher & Savings-Style Monthly Controls */}
                  <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {/* Separate Milk vs Brushing Monthly Book Switcher */}
                        <div className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
                          <button
                            type="button"
                            data-testid="health-matrix-tab-milk"
                            onClick={() => setMatrixLayer('milk')}
                            className={`px-3.5 py-1.5 rounded-full font-black cursor-pointer transition ${
                              isMilkLayer
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            🥛 บันทึกการดื่มนม (รายเดือน)
                          </button>
                          <button
                            type="button"
                            data-testid="health-matrix-tab-brushing"
                            onClick={() => setMatrixLayer('brushing')}
                            className={`px-3.5 py-1.5 rounded-full font-black cursor-pointer transition ${
                              !isMilkLayer
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            🪥 บันทึกการแปรงฟัน (รายเดือน)
                          </button>
                        </div>

                        <ThaiMonthYearPicker
                          monthKey={monthKey}
                          onChange={setMonthKey}
                          label="ประจำเดือน:"
                        />

                        <select
                          value={selectedClassKey}
                          onChange={(e) => setSelectedClassKey(e.target.value)}
                          className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
                        >
                          {availableClasses.map((c) => (
                            <option
                              key={`${c.grade_level}__${c.room_number}`}
                              value={`${c.grade_level}__${c.room_number}`}
                            >
                              ชั้น {formatGrade(c.grade_level, c.room_number)} ({c.student_count} คน)
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Separate A4 Book Studio Launchers */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid="open-health-book-studio-btn"
                          onClick={() => {
                            setBookStudioActivity(matrixLayer);
                            setBookStudioMode('full_bound_book');
                            setBookStudioOpen(true);
                          }}
                          className={`px-4 py-2 rounded-full text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer ${
                            isMilkLayer
                              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105'
                              : 'bg-gradient-to-r from-sky-600 to-indigo-600 hover:brightness-105'
                          }`}
                        >
                          <BookOpen className="w-4 h-4" />
                          <span>
                            ออกรูปเล่ม{isMilkLayer ? 'การดื่มนม' : 'การแปรงฟัน'} (A4 + เกณฑ์สุขภาพ)
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* 100% Full-Month Action + Save + Monthly Confirmation Bar (Matching Savings UX!) */}
                    <div
                      className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2.5 ${
                        activeConfirmation && !matrixUnlocked
                          ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
                          : isMilkLayer
                          ? 'border-teal-200 bg-teal-50/50 dark:bg-slate-950/60'
                          : 'border-sky-200 bg-sky-50/50 dark:bg-slate-950/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {/* ONE-CLICK 100% FULL MONTH BUTTON */}
                        <button
                          type="button"
                          data-testid="mark-100-percent-month-btn"
                          disabled={mark100PercentMutation.isPending || !matrixUnlocked}
                          onClick={() => mark100PercentMutation.mutate(matrixLayer)}
                          className={`px-4 py-2 rounded-full font-black text-white inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-45 transition ${
                            isMilkLayer
                              ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-green-600 hover:brightness-105'
                              : 'bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 hover:brightness-105'
                          }`}
                        >
                          <Award className="w-4 h-4 text-amber-200" />
                          <span>
                            {mark100PercentMutation.isPending
                              ? 'กำลังบันทึก 100% ทั้งเดือน...'
                              : isMilkLayer
                              ? '✓ ดื่มนมครบทุกคน 100% ทั้งเดือน'
                              : '✓ แปรงฟันครบทุกคน 100% ทั้งเดือน'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            saveMonthlyMatrixMutation.isPending ||
                            dirtyMatrixDays.length === 0 ||
                            !matrixUnlocked
                          }
                          onClick={() => saveMonthlyMatrixMutation.mutate()}
                          className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                            {saveMonthlyMatrixMutation.isPending
                              ? 'กำลังบันทึก...'
                              : dirtyMatrixDays.length > 0
                              ? `บันทึกที่แก้ไข (${dirtyMatrixDays.length} วัน)`
                              : 'บันทึกตารางรายเดือน'}
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {activeConfirmation && !matrixUnlocked ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black">
                              <Lock className="w-3 h-3" />
                              ยืนยันประจำเดือนแล้ว ({activeConfirmation.compliance_pct}% · โดย{' '}
                              {activeConfirmation.confirmed_by})
                            </span>
                            <button
                              type="button"
                              disabled={confirmMonthMutation.isPending}
                              onClick={() =>
                                confirmMonthMutation.mutate({ activity: matrixLayer, unlock: true })
                              }
                              className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer shadow-xs"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> แก้ไขข้อมูลเดือนนี้
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={confirmMonthMutation.isPending}
                            onClick={async () => {
                              if (dirtyMatrixDays.length > 0) {
                                await saveMonthlyMatrixMutation.mutateAsync();
                              }
                              confirmMonthMutation.mutate({ activity: matrixLayer, unlock: false });
                            }}
                            className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              ยืนยันผล{isMilkLayer ? 'การดื่มนม' : 'การแปรงฟัน'}ประจำเดือนนี้
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Savings-Style Spreadsheet Monthly Matrix (Tab / Enter / Space keyboard navigable!) */}
                  <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs overflow-x-auto">
                    <div className="text-[11px] text-slate-500 mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        รูปแบบตารางรายเดือนมาตรฐานเดียวกับสมุดออมเงิน · ใช้ปุ่ม <b>Tab / Enter / Space</b> หรือคลิกช่องเพื่อสลับสถานะ · คลิกเลขวันที่ด้านบนเพื่อติ๊กทั้งห้องครบ 100% ในวันนั้น
                      </span>
                      <span className="font-black text-indigo-700 dark:text-indigo-300">
                        บันทึกแล้ว {milkMonthlyQuery.data?.savedDaysCount ?? 0} วัน · เฉลี่ย{' '}
                        {isMilkLayer
                          ? milkMonthlyQuery.data?.milkCompliancePct ?? 0
                          : milkMonthlyQuery.data?.brushingCompliancePct ?? 0}
                        %
                      </span>
                    </div>

                    <table
                      ref={matrixTableRef}
                      className="w-full min-w-[1040px] border-collapse text-[11px]"
                    >
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800">
                          <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-1 w-9 text-center">
                            ที่
                          </th>
                          <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-2 min-w-[175px] text-left">
                            ชื่อ - สกุลนักเรียน
                          </th>
                          {weekdayDays.map((cd) => (
                            <th
                              key={cd.day}
                              onClick={() => {
                                if (!matrixUnlocked || !milkMonthlyQuery.data) return;
                                setMonthlyMatrixDraft((prev) => {
                                  const cur = prev[cd.day] || { milk: {}, brushing: {} };
                                  const nextM = { ...cur.milk };
                                  const nextB = { ...cur.brushing };
                                  for (const r of milkMonthlyQuery.data!.rows) {
                                    if (isMilkLayer) nextM[r.student_id] = 'DRANK_FULL';
                                    else nextB[r.student_id] = 'BRUSHED';
                                  }
                                  return { ...prev, [cd.day]: { milk: nextM, brushing: nextB } };
                                });
                                setDirtyMatrixDays((prev) =>
                                  prev.includes(cd.day) ? prev : [...prev, cd.day]
                                );
                              }}
                              title={`คลิกเพื่อเติมทั้งห้องครบ 100% วันที่ ${cd.day}`}
                              className="border border-slate-300 dark:border-slate-700 py-1.5 text-center w-9 cursor-pointer hover:bg-emerald-100 text-indigo-900 dark:text-indigo-200 font-black"
                            >
                              {cd.day}
                            </th>
                          ))}
                          <th className="border border-slate-300 dark:border-slate-700 py-1.5 px-1.5 text-center w-24 bg-emerald-50 dark:bg-emerald-950/40">
                            รวม / ร้อยละ
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {(milkMonthlyQuery.data?.rows || []).map((stu, rIdx) => {
                          let doneCnt = 0;
                          let recCnt = 0;
                          for (const cd of weekdayDays) {
                            const dObj = monthlyMatrixDraft[cd.day];
                            if (isMilkLayer) {
                              const v = dObj?.milk[stu.student_id];
                              if (v && v !== 'ABSENT') {
                                recCnt += 1;
                                if (v === 'DRANK_FULL') doneCnt += 1;
                              }
                            } else {
                              const v = dObj?.brushing[stu.student_id];
                              if (v && v !== 'ABSENT') {
                                recCnt += 1;
                                if (v === 'BRUSHED') doneCnt += 1;
                              }
                            }
                          }
                          const stuPct = recCnt > 0 ? Math.round((doneCnt / recCnt) * 100) : 0;
                          return (
                            <tr
                              key={stu.student_id}
                              className="hover:bg-teal-50/30 dark:hover:bg-slate-800/40"
                            >
                              <td className="border border-slate-200 dark:border-slate-800 text-center font-bold">
                                {stu.student_number}
                              </td>
                              <td className="border border-slate-200 dark:border-slate-800 px-2 py-1 font-bold whitespace-nowrap">
                                {stu.full_name}
                              </td>
                              {weekdayDays.map((cd, cIdx) => {
                                const dObj = monthlyMatrixDraft[cd.day];
                                const mVal = dObj?.milk[stu.student_id];
                                const bVal = dObj?.brushing[stu.student_id];
                                const badge = isMilkLayer
                                  ? mVal
                                    ? MILK_CELL_SHORT[mVal]
                                    : null
                                  : bVal
                                  ? {
                                      sym: bVal === 'BRUSHED' ? '✓' : BRUSHING_STATUS_META[bVal].short,
                                      cls: BRUSHING_STATUS_META[bVal].idleCls,
                                    }
                                  : null;
                                return (
                                  <td
                                    key={cd.day}
                                    className="border border-slate-200 dark:border-slate-800 p-0 text-center"
                                  >
                                    <button
                                      type="button"
                                      data-hl-row={rIdx}
                                      data-hl-col={cIdx}
                                      disabled={!matrixUnlocked}
                                      onClick={() => toggleCellAt(stu.student_id, cd.day)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Tab') {
                                          e.preventDefault();
                                          focusHealthCell(rIdx, e.shiftKey ? cIdx - 1 : cIdx + 1);
                                        } else if (e.key === 'Enter') {
                                          e.preventDefault();
                                          focusHealthCell(rIdx + 1, cIdx);
                                        } else if (e.key === 'ArrowRight') {
                                          e.preventDefault();
                                          focusHealthCell(rIdx, cIdx + 1);
                                        } else if (e.key === 'ArrowLeft') {
                                          e.preventDefault();
                                          focusHealthCell(rIdx, cIdx - 1);
                                        } else if (e.key === 'ArrowDown') {
                                          e.preventDefault();
                                          focusHealthCell(rIdx + 1, cIdx);
                                        } else if (e.key === 'ArrowUp') {
                                          e.preventDefault();
                                          focusHealthCell(rIdx - 1, cIdx);
                                        } else if (e.key === ' ') {
                                          e.preventDefault();
                                          toggleCellAt(stu.student_id, cd.day);
                                        }
                                      }}
                                      className={`w-full h-8 font-black text-xs transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                        matrixUnlocked ? 'cursor-pointer hover:brightness-95' : 'cursor-not-allowed opacity-80'
                                      } ${badge ? badge.cls : 'text-slate-300 bg-transparent'}`}
                                    >
                                      {badge ? badge.sym : '·'}
                                    </button>
                                  </td>
                                );
                              })}
                              <td className="border border-slate-200 dark:border-slate-800 text-center font-black text-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/30 whitespace-nowrap px-1">
                                {doneCnt}/{recCnt} ({stuPct}%)
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: MONTHLY WEIGHT & HEIGHT RECORDS (รายเดือน + BMI สธ.)          */}
      {/* =================================================================== */}
      {activeTab === 'growth' && (
        <div className="space-y-4">
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <ThaiMonthYearPicker
                monthKey={monthKey}
                onChange={setMonthKey}
                label="ประจำเดือน:"
              />

              <select
                value={selectedClassKey}
                onChange={(e) => setSelectedClassKey(e.target.value)}
                className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
              >
                {availableClasses.map((c) => (
                  <option
                    key={`${c.grade_level}__${c.room_number}`}
                    value={`${c.grade_level}__${c.room_number}`}
                  >
                    ชั้น {formatGrade(c.grade_level, c.room_number)} ({c.student_count} คน)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAiScanMode('growth');
                  setAiScanOpen(true);
                }}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Camera className="w-4 h-4" /> ถ่าย/อัปโหลดภาพสมุดบันทึก (AI วิเคราะห์อัตโนมัติ)
              </button>
              <button
                type="button"
                disabled={saveGrowthMutation.isPending}
                onClick={() => saveGrowthMutation.mutate()}
                className="px-5 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saveGrowthMutation.isPending
                    ? 'กำลังคำนวณ & บันทึก...'
                    : 'บันทึกน้ำหนัก-ส่วนสูงทั้งห้อง (คำนวณ BMI สธ.)'}
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-[11px]">
                  <th className="py-2 px-2 w-12 text-center">เลขที่</th>
                  <th className="py-2 px-2">ชื่อ-สกุล (ดึงจากฐานข้อมูล)</th>
                  <th className="py-2 px-2 w-28 text-center">น้ำหนัก (กก.)</th>
                  <th className="py-2 px-2 w-28 text-center">ส่วนสูง (ซม.)</th>
                  <th className="py-2 px-2 w-20 text-center">BMI สด</th>
                  <th className="py-2 px-2 text-center">เทียบเดือนก่อน</th>
                  <th className="py-2 px-2 text-center">น้ำหนัก/ส่วนสูง (สธ.)</th>
                  <th className="py-2 px-2 text-center">ส่วนสูง/อายุ (สธ.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(growthQuery.data?.students || []).map((stu) => {
                  const row = growthDraft[stu.student_id] || {
                    weight_kg: '',
                    height_cm: '',
                    note: '',
                  };
                  const wNum = Number(row.weight_kg);
                  const hNum = Number(row.height_cm);
                  const liveBmi =
                    wNum > 0 && hNum > 50 ? (wNum / ((hNum / 100) * (hNum / 100))).toFixed(2) : '-';
                  const dw =
                    wNum > 0 && stu.prev_weight_kg !== null
                      ? Number((wNum - stu.prev_weight_kg).toFixed(1))
                      : null;
                  const dh =
                    hNum > 0 && stu.prev_height_cm !== null
                      ? Number((hNum - stu.prev_height_cm).toFixed(1))
                      : null;

                  return (
                    <tr key={stu.student_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-2 text-center font-black text-slate-600">
                        {stu.student_number}
                      </td>
                      <td className="py-2 px-2">
                        <div className="font-black text-slate-900 dark:text-white">
                          {stu.full_name}
                        </div>
                        <div className="text-[10px] text-slate-400">รหัส {stu.student_code || '-'}</div>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          step="0.1"
                          min="5"
                          max="150"
                          value={row.weight_kg}
                          onChange={(e) =>
                            setGrowthDraft((prev) => ({
                              ...prev,
                              [stu.student_id]: { ...row, weight_kg: e.target.value },
                            }))
                          }
                          placeholder="กก."
                          className="w-24 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-center font-mono font-bold"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          step="0.1"
                          min="60"
                          max="220"
                          value={row.height_cm}
                          onChange={(e) =>
                            setGrowthDraft((prev) => ({
                              ...prev,
                              [stu.student_id]: { ...row, height_cm: e.target.value },
                            }))
                          }
                          placeholder="ซม."
                          className="w-24 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-center font-mono font-bold"
                        />
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-black text-indigo-700 dark:text-indigo-300">
                        {liveBmi}
                      </td>
                      <td className="py-2 px-2 text-center text-[10.5px] font-mono">
                        {dw !== null || dh !== null ? (
                          <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                            {dw !== null ? `${dw >= 0 ? '+' : ''}${dw} กก.` : ''}
                            {dw !== null && dh !== null ? ' / ' : ''}
                            {dh !== null ? `${dh >= 0 ? '+' : ''}${dh} ซม.` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black ${wfhBadgeClass(
                            stu.wfh_status
                          )}`}
                        >
                          {stu.wfh_status || 'รอบันทึก'}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black ${hfaBadgeClass(
                            stu.hfa_status
                          )}`}
                        >
                          {stu.hfa_status || 'รอบันทึก'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <HealthActivityBookStudioModal
        open={bookStudioOpen}
        onClose={() => setBookStudioOpen(false)}
        initialActivity={bookStudioActivity}
        initialMode={bookStudioMode}
        monthKey={monthKey}
        gradeLevel={gradeLevel}
        roomNumber={roomNumber}
        schoolName={milkMonthlyQuery.data?.schoolName || 'โรงเรียนบ้านหาดเค็ด'}
        affiliation={
          milkMonthlyQuery.data?.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1'
        }
        directorName={milkMonthlyQuery.data?.directorName || ''}
        teacherName={user?.fullName || ''}
        homeroomTeachers={milkMonthlyQuery.data?.homeroomTeachers || []}
        onToast={showToast}
      />

      <HealthMilkInfographicModal
        open={infographicOpen}
        onClose={() => setInfographicOpen(false)}
        data={
          dash
            ? {
                scopeTitle: dash.scopeTitle,
                monthKey: dash.monthKey,
                summary: dash.summary,
                spiderWeb: dash.spiderWeb,
                wfhDistribution: dash.wfhDistribution,
                hfaDistribution: dash.hfaDistribution,
                divisionComparison: dash.divisionComparison,
                riskCount: dash.riskWatchlist.length,
              }
            : null
        }
        schoolName="โรงเรียนบ้านหาดเค็ด"
        affiliation="สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1"
        teacherName={user?.fullName || 'ครูประจำชั้น'}
        onToast={showToast}
      />

      <NotebookImageAnalyzerModal
        open={aiScanOpen}
        onClose={() => setAiScanOpen(false)}
        mode={aiScanMode}
        monthKey={monthKey}
        gradeLevel={gradeLevel}
        roomNumber={roomNumber}
        gradeLabel={formatGrade(gradeLevel, roomNumber)}
        onMonthChange={setMonthKey}
        onGradeChange={(nextG, nextR) => setSelectedClassKey(`${nextG}__${nextR || '1'}`)}
        onSaved={(msg) => {
          showToast(msg);
          void qc.invalidateQueries({ queryKey: ['school-health-growth'] });
          void qc.invalidateQueries({ queryKey: ['school-health-milk'] });
          void qc.invalidateQueries({ queryKey: ['school-health-milk-monthly'] });
          void qc.invalidateQueries({ queryKey: ['school-health-dashboard'] });
        }}
      />

      <ExecutiveAnalyticsReportStudioModal
        open={execReportOpen}
        onClose={() => setExecReportOpen(false)}
        initialMode="WITH_MONTHLY"
        initialFocusSection="healthMilk"
        initialMonthKey={monthKey}
        onToast={showToast}
      />
    </div>
  );
};
