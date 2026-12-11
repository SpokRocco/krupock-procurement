import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  GraduationCap,
  Home,
  KeyRound,
  Layers,
  Lightbulb,
  Loader2,
  Mic,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  School,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  BRAND_CREATOR_INFO,
  OBEC_ETHICAL_CAUTION_TH,
  OBEC_MANUAL_CITATION,
  OBEC_TALENT_DOMAIN_MAP,
  OBEC_TALENT_DOMAINS,
  type ObecTalentDomainKey,
} from '@obec/shared';
import { apiRequest } from '../lib/apiClient';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import {
  TalentSpiderWebChart,
  type TalentSpiderOverlaySeries,
} from '../components/talent/TalentSpiderWebChart';
import { StudentInteractiveTalentKiosk } from '../components/talent/StudentInteractiveTalentKiosk';
import { TeacherTalentAssessmentPanel } from '../components/talent/TeacherTalentAssessmentPanel';
import { TalentReportA4Modal } from '../components/talent/TalentReportA4Modal';
import type {
  TalentAnalyticsPayload,
  TalentReportTemplateKind,
} from '../components/talent/talentReportHtmlBuilders';

interface YearlyComparisonRow {
  academic_year: string;
  label_th: string;
  grade_at_year: string;
  is_current: boolean;
  assessed_students: number;
  total_sessions: number;
  strokeColor: string;
  fillColor: string;
  domainPcts: Record<ObecTalentDomainKey, number>;
  passedDomains: ObecTalentDomainKey[];
  overallAvgPct: number;
}

interface LongitudinalDeltaRow {
  domainKey: ObecTalentDomainKey;
  shortTh: string;
  nameTh: string;
  baselineYear: string | null;
  latestYear: string | null;
  startPct: number;
  endPct: number;
  deltaPct: number;
  trend: 'UP' | 'DOWN' | 'FLAT';
}

interface AnalyticsApiResponse extends TalentAnalyticsPayload {
  ok: boolean;
  default_academic_year?: string;
  available_years: string[];
  years_with_data?: string[];
  level_groups: Array<{
    key: string;
    labelTh: string;
    shortTh: string;
    grades: string[];
    colorHex?: string;
    fillHex?: string;
  }>;
  yearlyComparison?: YearlyComparisonRow[];
  longitudinalDeltas?: LongitudinalDeltaRow[];
  allStudentsBrief: Array<{
    student_id: string;
    student_number: number;
    full_name: string;
    grade_level: string;
    room_number: string;
    level_group: string;
    assessed: boolean;
    standout_count: number;
    cleared_domains?: ObecTalentDomainKey[];
  }>;
}

interface AiCoachingPlan {
  mode: 'gemini-ai' | 'obec-expert-engine';
  headline: string;
  strengthNarrative: string;
  fourWeekActionPlan: Array<{
    phase: string;
    focusDomain: string;
    classroomActivity: string;
    enrichmentProject: string;
    homeCollaboration: string;
    expectedEvidence: string;
  }>;
}

const ALL_GRADES = ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];

export const TalentScreeningInnovationPage: React.FC<{
  onNavigate?: (route: string) => void;
}> = ({ onNavigate }) => {
  const qc = useQueryClient();
  const { user, effectiveRole } = useAuth();
  const { siteSettings } = useSiteSettings();

  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'student_mode' | 'teacher_mode' | 'recommendations'
  >('dashboard');

  // 4-level scope filters: School / Level Group / Grade / Individual Student
  const [scope, setScope] = useState<'school' | 'level_group' | 'grade' | 'student'>('school');
  const [levelGroup, setLevelGroup] = useState<string>('UPPER_PRIMARY');
  const [gradeLevel, setGradeLevel] = useState<string>('ป.4');
  const [studentId, setStudentId] = useState<string>('');
  const [academicYear, setAcademicYear] = useState<string>('');
  const [customYears, setCustomYears] = useState<string[]>([]);
  const [compareMode, setCompareMode] = useState<'SINGLE' | 'YEARS' | 'LEVEL_GROUPS'>('SINGLE');
  const [selectedCompareYears, setSelectedCompareYears] = useState<string[]>([]);
  const [respondentFilter, setRespondentFilter] = useState<'ALL' | 'STUDENT_SELF' | 'TEACHER_OBSERVER'>('ALL');

  // Recommendation studio state
  const [selectedGuideDomain, setSelectedGuideDomain] = useState<ObecTalentDomainKey>('linguistic');
  const [guideBand, setGuideBand] = useState<'PRIMARY' | 'SECONDARY'>('PRIMARY');
  const [aiPlan, setAiPlan] = useState<AiCoachingPlan | null>(null);

  // Modals & UI feedback
  const [reportModal, setReportModal] = useState<{
    open: boolean;
    template: TalentReportTemplateKind;
  }>({ open: false, template: 'SCHOOL_A4_L' });
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [kioskQrDataUrl, setKioskQrDataUrl] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 4200);
  };

  const kioskUrl = `${window.location.origin}/talent-kiosk`;

  const handleReturnToMainWindow = () => {
    if (window.opener && !window.opener.closed) {
      try {
        window.opener.focus();
        window.close();
      } catch {
        // fallback below
      }
      window.setTimeout(() => {
        if (!window.closed) {
          if (onNavigate) onNavigate('/dashboard');
          else window.location.href = '/dashboard';
        }
      }, 180);
      return;
    }
    if (onNavigate) onNavigate('/dashboard');
    else window.location.href = '/dashboard';
  };

  useEffect(() => {
    if (!qrModalOpen) return;
    void QRCode.toDataURL(kioskUrl, { width: 280, margin: 2 }).then(setKioskQrDataUrl).catch(() => {});
  }, [qrModalOpen, kioskUrl]);

  const analyticsQuery = useQuery({
    queryKey: [
      'talent-screening-analytics',
      scope,
      levelGroup,
      gradeLevel,
      studentId,
      academicYear,
      selectedCompareYears.join(','),
      respondentFilter,
    ],
    queryFn: () => {
      const qs = new URLSearchParams({
        scope,
        level_group: levelGroup,
        grade_level: gradeLevel,
        respondent_filter: respondentFilter,
      });
      if (academicYear) qs.set('academic_year', academicYear);
      if (studentId) qs.set('student_id', studentId);
      if (selectedCompareYears.length > 0) qs.set('compare_years', selectedCompareYears.join(','));
      return apiRequest<AnalyticsApiResponse>(`/talent-screening/analytics?${qs.toString()}`);
    },
  });

  const data = analyticsQuery.data || null;
  const activeAcademicYear =
    academicYear || data?.default_academic_year || data?.academic_year || '2569';

  // Always default to the school's current active academic year once fetched
  useEffect(() => {
    if (!academicYear && data?.default_academic_year) {
      setAcademicYear(data.default_academic_year);
    }
  }, [academicYear, data?.default_academic_year]);

  const allAvailableYears = useMemo(() => {
    const set = new Set<string>([
      ...(data?.available_years || [activeAcademicYear]),
      ...customYears,
    ]);
    return Array.from(set)
      .filter((y) => /^\d{4}$/.test(y))
      .sort((a, b) => Number(b) - Number(a));
  }, [data?.available_years, customYears, activeAcademicYear]);

  const handleAddCustomYear = () => {
    const raw = window.prompt('กรอกปีการศึกษา พ.ศ. ที่ต้องการเพิ่ม (เช่น 2566, 2570, 2575):', '');
    if (!raw) return;
    const cleaned = raw.trim();
    if (!/^\d{4}$/.test(cleaned)) {
      showToast('กรุณากรอกปีการศึกษาเป็นตัวเลข 4 หลัก เช่น 2570');
      return;
    }
    setCustomYears((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
    setAcademicYear(cleaned);
    showToast(`สลับไปยังปีการศึกษา ${cleaned} แล้ว`);
  };

  const toggleCompareYear = (yr: string) => {
    setCompareMode('YEARS');
    setSelectedCompareYears((prev) => {
      if (prev.includes(yr)) return prev.filter((x) => x !== yr);
      return [...prev, yr].slice(0, 5);
    });
  };

  // Multi-color Spider Web overlay series (for Year-vs-Year OR Level-Group-vs-Level-Group comparison)
  const spiderOverlaySeries = useMemo<TalentSpiderOverlaySeries[] | undefined>(() => {
    if (!data) return undefined;
    if (compareMode === 'LEVEL_GROUPS') {
      const palette: Array<{ stroke: string; fill: string }> = [
        { stroke: '#d97706', fill: 'rgba(217,119,6,0.16)' },
        { stroke: '#059669', fill: 'rgba(5,150,105,0.16)' },
        { stroke: '#4f46e5', fill: 'rgba(79,70,229,0.20)' },
        { stroke: '#e11d48', fill: 'rgba(225,29,72,0.16)' },
      ];
      const series = (data.levelGroupComparison || []).map((lg, idx) => ({
        id: `lg-${lg.key}`,
        label: `${lg.shortTh} (${lg.assessedStudents}/${lg.totalStudents})`,
        strokeColor: palette[idx % palette.length].stroke,
        fillColor: palette[idx % palette.length].fill,
        values: lg.domainAverages as Partial<Record<ObecTalentDomainKey, number>>,
      }));
      return series.length >= 2 ? series : undefined;
    }
    if (compareMode === 'YEARS') {
      const rows = data.yearlyComparison || [];
      if (rows.length >= 2) {
        return rows.map((r) => ({
          id: `yr-${r.academic_year}`,
          label: r.label_th,
          strokeColor: r.strokeColor,
          fillColor: r.fillColor,
          dashed: !r.is_current,
          values: r.domainPcts,
        }));
      }
    }
    return undefined;
  }, [data, compareMode]);

  const quickClearMutation = useMutation({
    mutationFn: (payload: {
      mode: 'STUDENT_ALL' | 'STUDENT_DOMAIN' | 'GRADE_ALL';
      student_id?: string;
      grade_level?: string;
      domain_key?: ObecTalentDomainKey;
    }) =>
      apiRequest<{ ok: boolean; messageTh: string }>('/talent-screening/sessions/clear', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          academic_year: activeAcademicYear === 'ALL' ? data?.default_academic_year || '2569' : activeAcademicYear,
        }),
      }),
    onSuccess: (res) => {
      showToast(res.messageTh || 'เคลียร์ข้อมูลในฐานข้อมูลเรียบร้อยแล้ว');
      refreshAll();
    },
    onError: (e: unknown) => {
      showToast(e instanceof Error ? e.message : 'เคลียร์ข้อมูลไม่สำเร็จ');
    },
  });

  useEffect(() => {
    if (data?.selectedStudentDetail && !studentId) {
      setStudentId(data.selectedStudentDetail.student_id);
    }
  }, [data?.selectedStudentDetail, studentId]);

  const aiCoachingMutation = useMutation({
    mutationFn: (targetStuId: string) =>
      apiRequest<{ ok: boolean; plan: AiCoachingPlan }>('/talent-screening/ai-coaching', {
        method: 'POST',
        body: JSON.stringify({ student_id: targetStuId }),
      }),
    onSuccess: (res) => {
      setAiPlan(res.plan);
      showToast('สร้างแผนพัฒนาศักยภาพรายบุคคลตามความโดดเด่นเรียบร้อย!');
    },
    onError: (e: unknown) => {
      showToast(e instanceof Error ? e.message : 'ไม่สามารถสร้างแผนพัฒนาได้');
    },
  });

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ['talent-screening-analytics'] });
    void qc.invalidateQueries({ queryKey: ['talent-kiosk-roster'] });
    void qc.invalidateQueries({ queryKey: ['talent-student-sessions'] });
  };

  const openStudentProfile = (stuId: string) => {
    setStudentId(stuId);
    setScope('student');
    setActiveTab('dashboard');
    setAiPlan(null);
  };

  const activeGuideMeta = OBEC_TALENT_DOMAIN_MAP[selectedGuideDomain];
  const activeGuideGroup = useMemo(
    () => (data?.talentGroups || []).find((g) => g.domainKey === selectedGuideDomain) || null,
    [data?.talentGroups, selectedGuideDomain]
  );

  const defaultReportTemplateForScope: TalentReportTemplateKind =
    scope === 'student'
      ? 'INDIVIDUAL_A4_P'
      : scope === 'grade'
      ? 'GRADE_A4_L'
      : scope === 'level_group'
      ? 'LEVEL_GROUP_A4_L'
      : 'SCHOOL_A4_L';

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[90] px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* INNOVATION RESEARCH HERO HEADER                                   */}
      {/* ================================================================= */}
      <div className="rounded-[28px] bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-600 text-white p-5 sm:p-6 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-[11px] font-extrabold text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              งานนวัตกรรม &amp; งานวิจัย · แบบสำรวจแววความสามารถพิเศษ สพฐ. พ.ศ. 2564 (ครบทั้ง 18 ฉบับ · 778 ข้อ · 8 ด้าน)
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
              <Award className="w-6 h-6 text-amber-300 shrink-0" />
              ระบบวัดแววความสามารถพิเศษเด็ก 8 ด้าน &amp; แผนผัง Spider Web (สพฐ.)
            </h1>
            <p className="text-xs text-white/90">
              รองรับ 2 รูปแบบ: นักเรียนตอบเองแบบ Interactive พร้อมเสียงอ่านภาษาไทยอัตโนมัติ (สำหรับเด็กที่ยังอ่านไม่คล่อง) และครู/ผู้วิจัยประเมิน · แยกกลุ่มเด็กตามแววเด่น 8 ด้าน พร้อมข้อเสนอแนะพัฒนาศักยภาพและรายงาน A4 TH Sarabun 16pt ตรงตัวอย่าง 100%
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReturnToMainWindow}
              className="px-4 py-2.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/35 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
            >
              <Home className="w-4 h-4" /> กลับไปยังหน้าต่างหลัก
            </button>
            {effectiveRole === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() =>
                  onNavigate
                    ? onNavigate('/system/cms?tab=AI_VOICE')
                    : (window.location.href = '/system/cms?tab=AI_VOICE')
                }
                className="px-4 py-2.5 rounded-full bg-slate-900/75 hover:bg-slate-900 border border-amber-300/60 text-amber-200 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
              >
                <KeyRound className="w-4 h-4" /> ตั้งค่า API Key &amp; เสียงพากย์
              </button>
            )}
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="px-4 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <QrCode className="w-4 h-4" /> QR / ลิงก์ให้เด็กเข้าทำเอง
            </button>
            <button
              type="button"
              onClick={() => window.open(kioskUrl, '_blank')}
              className="px-4 py-2.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Mic className="w-4 h-4" /> เปิดจอเด็กตอบเอง (แท็บใหม่)
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </button>
            <button
              type="button"
              disabled={!data}
              onClick={() =>
                setReportModal({ open: true, template: defaultReportTemplateForScope })
              }
              className="px-4 py-2.5 rounded-full bg-white text-indigo-800 hover:bg-amber-50 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" /> ออกรายงาน A4 สพฐ. (PDF 100%)
            </button>
          </div>
        </div>

        {/* 4 Main Module Tabs */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            {
              id: 'dashboard' as const,
              icon: BarChart3,
              label: '1. แดชบอร์ด Spider Web & แยกกลุ่ม 8 ด้าน (รายคน/ชั้น/ช่วงชั้น/โรงเรียน)',
            },
            {
              id: 'student_mode' as const,
              icon: Mic,
              label: '2. โหมดนักเรียนตอบเอง (Interactive + เสียงอ่านอัตโนมัติ)',
            },
            {
              id: 'teacher_mode' as const,
              icon: ClipboardCheck,
              label: '3. โหมดครู / ผู้วิจัยประเมิน (ครบ 18 ฉบับ สพฐ.)',
            },
            {
              id: 'recommendations' as const,
              icon: Lightbulb,
              label: '4. ข้อเสนอแนะพัฒนาเด็กตามความโดดเด่น 8 ด้าน (เมนูพิเศษ)',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: 4-LEVEL SPIDER WEB ANALYTICS & 8-DOMAIN TALENT GROUPING    */}
      {/* ================================================================= */}
      {activeTab === 'dashboard' && (
        <div className="space-y-4">
          {/* 4-Level Drill-Down Scope Selector Bar */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-slate-700 dark:text-slate-200">มุมมองข้อมูล:</span>
              {(
                [
                  { id: 'school', label: 'ทั้งโรงเรียน', icon: School },
                  { id: 'level_group', label: 'รายช่วงชั้น', icon: Layers },
                  { id: 'grade', label: 'รายชั้นเรียน', icon: GraduationCap },
                  { id: 'student', label: 'รายบุคคล', icon: UserCheck },
                ] as const
              ).map((sc) => {
                const Icon = sc.icon;
                const active = scope === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setScope(sc.id)}
                    className={`px-3.5 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                      active
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{sc.label}</span>
                  </button>
                );
              })}

              {scope === 'level_group' && (
                <select
                  aria-label="เลือกช่วงชั้น"
                  value={levelGroup}
                  onChange={(e) => setLevelGroup(e.target.value)}
                  className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
                >
                  {(data?.level_groups || []).map((lg) => (
                    <option key={lg.key} value={lg.key}>
                      {lg.labelTh}
                    </option>
                  ))}
                </select>
              )}

              {scope === 'grade' && (
                <select
                  aria-label="เลือกระดับชั้น"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
                >
                  {ALL_GRADES.map((g) => (
                    <option key={g} value={g}>
                      ชั้น {g}
                    </option>
                  ))}
                </select>
              )}

              {scope === 'student' && (
                <select
                  aria-label="เลือกรายชื่อนักเรียน"
                  value={studentId}
                  onChange={(e) => {
                    setStudentId(e.target.value);
                    setAiPlan(null);
                  }}
                  className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200 max-w-xs"
                >
                  {(data?.allStudentsBrief || []).map((s) => (
                    <option key={s.student_id} value={s.student_id}>
                      [{s.grade_level}] เลขที่ {s.student_number} · {s.full_name}{' '}
                      {s.assessed ? `(${s.standout_count} ด้าน)` : '(รอประเมิน)'}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="กรองผู้ตอบแบบประเมิน"
                value={respondentFilter}
                onChange={(e) =>
                  setRespondentFilter(
                    e.target.value as 'ALL' | 'STUDENT_SELF' | 'TEACHER_OBSERVER'
                  )
                }
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
              >
                <option value="ALL">ทุกแหล่งข้อมูล (นักเรียน + ครู)</option>
                <option value="STUDENT_SELF">เฉพาะนักเรียนตอบเอง (Interactive)</option>
                <option value="TEACHER_OBSERVER">เฉพาะครู / ผู้วิจัยประเมิน</option>
              </select>

              <div className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                <select
                  aria-label="เลือกปีการศึกษา"
                  value={activeAcademicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="rounded-xl border border-indigo-200 dark:border-slate-700 bg-indigo-50/70 dark:bg-slate-950 px-2.5 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
                >
                  {allAvailableYears.map((y) => (
                    <option key={y} value={y}>
                      ปีการศึกษา {y}
                      {y === data?.default_academic_year ? ' (ปัจจุบัน)' : ''}
                    </option>
                  ))}
                  <option value="ALL">รวมทุกปีการศึกษา</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddCustomYear}
                  title="เพิ่มปีการศึกษาใหม่ (ไม่จำกัดปี)"
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-black inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> ปีใหม่
                </button>
              </div>
            </div>
          </div>

          {analyticsQuery.isLoading ? (
            <div className="rounded-[24px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500 font-bold flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
              กำลังประมวลผลแผนผัง Spider Web และจัดกลุ่มความสามารถพิเศษ 8 ด้าน...
            </div>
          ) : data ? (
            <>
              {/* 4 KPI Research Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-[22px] bg-gradient-to-br from-indigo-600 to-violet-700 text-white p-4 shadow-sm">
                  <div className="text-[11px] font-bold text-indigo-100">
                    ประเมินแล้ว ({data.scope_title})
                  </div>
                  <div className="text-2xl font-black mt-1">
                    {data.summary.assessedStudents} / {data.summary.totalStudents} คน
                  </div>
                  <div className="text-[11px] text-indigo-100 mt-0.5">
                    ความครอบคลุม {data.summary.coveragePct}% · รอประเมิน {data.summary.unassessedStudents} คน
                  </div>
                </div>
                <div className="rounded-[22px] bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-4 shadow-sm">
                  <div className="text-[11px] font-bold text-emerald-100">
                    พบแววความสามารถพิเศษเด่น (≥50%)
                  </div>
                  <div className="text-2xl font-black mt-1">
                    {data.summary.withStandoutTalent} คน
                  </div>
                  <div className="text-[11px] text-emerald-100 mt-0.5">
                    พหุศักยภาพ (โดดเด่น ≥ 2 ด้าน): {data.summary.multiTalentCount} คน
                  </div>
                </div>
                <div className="rounded-[22px] bg-gradient-to-br from-amber-500 to-orange-600 text-white p-4 shadow-sm">
                  <div className="text-[11px] font-bold text-amber-100">
                    ชุดข้อมูลการวิจัยที่เก็บแล้ว
                  </div>
                  <div className="text-2xl font-black mt-1">
                    {data.summary.prelimSessionsCount + data.summary.specificSessionsCount} ฉบับ
                  </div>
                  <div className="text-[11px] text-amber-100 mt-0.5">
                    ขั้นต้น {data.summary.prelimSessionsCount} · เฉพาะด้าน {data.summary.specificSessionsCount}
                  </div>
                </div>
                <div className="rounded-[22px] bg-gradient-to-br from-pink-500 to-rose-600 text-white p-4 shadow-sm">
                  <div className="text-[11px] font-bold text-pink-100">
                    นักเรียนตอบเอง + ใช้เสียงอ่านอัตโนมัติ
                  </div>
                  <div className="text-2xl font-black mt-1">
                    {data.summary.studentSelfCount} ครั้ง
                  </div>
                  <div className="text-[11px] text-pink-100 mt-0.5">
                    เปิดเสียงอ่าน {data.summary.audioAssistedCount} ครั้ง · ครูประเมิน {data.summary.teacherObserverCount} ครั้ง
                  </div>
                </div>
              </div>

              {/* Spider Web + 8-Domain Summary Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 rounded-[24px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                        แผนผังใยแมงมุม (Spider Web) แววความสามารถพิเศษ 8 ด้าน
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        ขอบเขต: {data.scope_title} (เส้นประสีส้ม = เกณฑ์ผ่าน สพฐ. ร้อยละ 50)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReportModal({ open: true, template: defaultReportTemplateForScope })
                      }
                      className="px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
                    </button>
                  </div>

                  {/* Multi-Color Spider Web Comparison Mode Switcher */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                        เปรียบเทียบสีบน Spider Web:
                      </span>
                      {(
                        [
                          { id: 'SINGLE', label: `ปี ${activeAcademicYear} (เดี่ยว)` },
                          { id: 'YEARS', label: 'เทียบย้อนหลังรายปี (แยกสี)' },
                          { id: 'LEVEL_GROUPS', label: 'เทียบ 4 ช่วงชั้น (แยกสี)' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setCompareMode(m.id);
                            if (m.id === 'YEARS' && selectedCompareYears.length === 0) {
                              const others = allAvailableYears
                                .filter((y) => y !== activeAcademicYear)
                                .slice(0, 2);
                              setSelectedCompareYears(others);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-black transition cursor-pointer ${
                            compareMode === m.id
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {compareMode === 'YEARS' && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10.5px] font-bold text-slate-500">
                          เลือกปีเปรียบเทียบกับปี {activeAcademicYear}:
                        </span>
                        {allAvailableYears
                          .filter((y) => y !== activeAcademicYear)
                          .map((y) => {
                            const active = selectedCompareYears.includes(y);
                            const hasData = (data.years_with_data || []).includes(y);
                            return (
                              <button
                                key={`cmp-${y}`}
                                type="button"
                                onClick={() => toggleCompareYear(y)}
                                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black border cursor-pointer transition ${
                                  active
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                                }`}
                              >
                                ปี {y}
                                {hasData ? ' ●' : ''}
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>

                  <TalentSpiderWebChart
                    primaryLabel={data.scope_title}
                    compareLabel="ค่าเฉลี่ยทั้งโรงเรียน"
                    series={spiderOverlaySeries}
                    axes={data.spiderWeb.map((ax) => ({
                      domainKey: ax.domainKey,
                      shortTh: ax.shortTh,
                      colorHex: ax.colorHex,
                      pct: ax.avgPct,
                      comparePct: scope === 'school' ? undefined : ax.schoolAvgPct,
                      passed: ax.avgPct >= 50,
                    }))}
                  />
                </div>

                {/* Right: 8-Domain Breakdown Bars */}
                <div className="lg:col-span-6 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                      สรุปคะแนนเฉลี่ยและจำนวนนักเรียนที่ผ่านเกณฑ์ทั้ง 8 ด้าน
                    </h2>
                    <span className="text-[11px] font-bold text-slate-400">เกณฑ์ สพฐ. ≥ 50%</span>
                  </div>

                  <div className="space-y-2.5">
                    {data.spiderWeb.map((ax) => (
                      <div key={ax.domainKey} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGuideDomain(ax.domainKey);
                              setActiveTab('recommendations');
                            }}
                            className="font-black text-slate-800 dark:text-slate-100 hover:text-indigo-600 cursor-pointer flex items-center gap-1.5"
                          >
                            <span>{ax.emoji}</span>
                            <span>{ax.nameTh}</span>
                          </button>
                          <div className="flex items-center gap-2 font-mono">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-black text-[10.5px]">
                              พบแวว {ax.passedCount} คน
                            </span>
                            <span className="font-black text-slate-900 dark:text-white w-12 text-right">
                              {ax.avgPct.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                          <div
                            className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-amber-400/80 z-10"
                            title="เกณฑ์ผ่าน สพฐ. 50%"
                          />
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.min(100, ax.avgPct)}%`,
                              backgroundColor: ax.colorHex,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* LONGITUDINAL MULTI-YEAR GROWTH TABLE (Shown whenever Years Compare is active or >1 year compared) */}
              {(compareMode === 'YEARS' || (data.yearlyComparison || []).length >= 2) &&
                (data.yearlyComparison || []).length >= 2 && (
                  <div className="rounded-[24px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3 overflow-x-auto">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                          <TrendingUp className="w-4 h-4 text-indigo-600" />
                          ตารางเปรียบเทียบพัฒนาการแววความสามารถพิเศษย้อนหลังรายปีการศึกษา ({data.scope_title})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          เทียบคะแนนร้อยละทั้ง 8 ด้านระหว่างปีการศึกษาที่เลือกด้วยสีเดียวกับแผนผัง Spider Web ด้านบน
                        </p>
                      </div>
                    </div>

                    <table className="w-full min-w-[780px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                          <th className="py-2 px-2">ปีการศึกษา</th>
                          <th className="py-2 px-2 text-center">ประเมินแล้ว</th>
                          {OBEC_TALENT_DOMAINS.map((d) => (
                            <th key={`th-${d.key}`} className="py-2 px-1.5 text-center">
                              {d.emoji} {d.shortTh.replace('ด้าน', '')}
                            </th>
                          ))}
                          <th className="py-2 px-2 text-center">เฉลี่ยรวม</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(data.yearlyComparison || []).map((yr) => (
                          <tr key={`row-${yr.academic_year}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="py-2 px-2 font-black whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="w-3 h-3 rounded-sm inline-block border-2"
                                  style={{ backgroundColor: yr.fillColor, borderColor: yr.strokeColor }}
                                />
                                <span>{yr.label_th}</span>
                                {yr.is_current && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[9.5px]">
                                    ปีที่เลือก
                                  </span>
                                )}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-center font-mono font-bold">
                              {yr.assessed_students} คน
                            </td>
                            {OBEC_TALENT_DOMAINS.map((d) => {
                              const val = Number(yr.domainPcts[d.key] || 0);
                              return (
                                <td key={`${yr.academic_year}-${d.key}`} className="py-2 px-1.5 text-center font-mono">
                                  {yr.assessed_students > 0 ? (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[11px] font-black ${
                                        val >= 50
                                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                                          : 'text-slate-600 dark:text-slate-300'
                                      }`}
                                    >
                                      {val.toFixed(0)}%
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">-</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="py-2 px-2 text-center font-mono font-black text-indigo-700 dark:text-indigo-300">
                              {yr.assessed_students > 0 ? `${yr.overallAvgPct.toFixed(1)}%` : '-'}
                            </td>
                          </tr>
                        ))}

                        {/* Automatic Growth Delta Row when >= 2 years have recorded data */}
                        {(data.longitudinalDeltas || []).some((d) => d.baselineYear && d.latestYear) && (
                          <tr className="bg-indigo-50/50 dark:bg-indigo-950/20 font-black">
                            <td className="py-2 px-2 text-indigo-800 dark:text-indigo-200" colSpan={2}>
                              แนวโน้มพัฒนาการ ({data.longitudinalDeltas?.[0]?.baselineYear} →{' '}
                              {data.longitudinalDeltas?.[0]?.latestYear})
                            </td>
                            {(data.longitudinalDeltas || []).map((dl) => (
                              <td key={`dl-${dl.domainKey}`} className="py-2 px-1.5 text-center font-mono text-[11px]">
                                <span
                                  className={
                                    dl.trend === 'UP'
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : dl.trend === 'DOWN'
                                      ? 'text-rose-600 dark:text-rose-300'
                                      : 'text-slate-500'
                                  }
                                >
                                  {dl.trend === 'UP' ? '↑ +' : dl.trend === 'DOWN' ? '↓ ' : '= '}
                                  {dl.deltaPct}%
                                </span>
                              </td>
                            ))}
                            <td className="py-2 px-2 text-center text-indigo-700">-</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

              {/* INDIVIDUAL STUDENT DEEP PROFILE (Shown when scope === 'student') */}
              {scope === 'student' && data.selectedStudentDetail && (
                <div className="rounded-[24px] border-2 border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white">
                        แฟ้มวิเคราะห์แววความสามารถพิเศษรายบุคคล — {data.selectedStudentDetail.full_name} (ชั้น{' '}
                        {data.selectedStudentDetail.grade_level} เลขที่ {data.selectedStudentDetail.student_number})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        ชุดแบบประเมิน สพฐ.:{' '}
                        {data.selectedStudentDetail.level_band === 'SECONDARY'
                          ? 'ระดับมัธยมศึกษา (ตาราง 3 & 5)'
                          : 'ระดับประถมศึกษา (ตาราง 2 & 4)'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('teacher_mode')}
                        className="px-3.5 py-2 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" /> ประเมินเพิ่ม / เจาะลึกเฉพาะด้าน
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReportModal({ open: true, template: 'INDIVIDUAL_A4_P' })
                        }
                        className="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> ออกรายงาน PDF รายบุคคล (A4 2 หน้า)
                      </button>
                    </div>
                  </div>

                  {data.selectedStudentDetail.consistency && (
                    <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="font-black text-emerald-900 dark:text-emerald-200">
                        การตรวจสอบความสอดคล้องระหว่างครูประเมินกับนักเรียนตอบเอง (ตามหัวข้อ 3.1 คู่มือ สพฐ. ผลต่าง ≤ 10% หรือ ≤ 2 ข้อ):
                      </div>
                      <span className="px-3 py-1 rounded-full bg-emerald-600 text-white font-black">
                        สอดคล้องกัน {data.selectedStudentDetail.consistency.consistentCount} /{' '}
                        {data.selectedStudentDetail.consistency.totalDomains} ด้าน
                      </span>
                    </div>
                  )}

                  {/* Teacher Full-Access Quick Clear Bar right inside Individual Student Profile */}
                  <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-rose-800 dark:text-rose-200 inline-flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5" />
                        เคลียร์ข้อมูลในฐานข้อมูลให้ {data.selectedStudentDetail.full_name} เข้าตอบคำถามใหม่ (ปี {activeAcademicYear}):
                      </span>
                      <button
                        type="button"
                        disabled={quickClearMutation.isPending}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `ยืนยันเคลียร์ผลวัดแววทั้งหมดของ ${data.selectedStudentDetail!.full_name} ปีการศึกษา ${activeAcademicYear} เพื่อให้เด็กตอบใหม่ใช่หรือไม่?`
                            )
                          ) {
                            return;
                          }
                          quickClearMutation.mutate({
                            mode: 'STUDENT_ALL',
                            student_id: data.selectedStudentDetail!.student_id,
                          });
                        }}
                        className="px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" /> เคลียร์ทั้งหมด (ทั้ง 8 ด้าน)
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {OBEC_TALENT_DOMAINS.map((dom) => (
                        <button
                          key={`qclr-${dom.key}`}
                          type="button"
                          disabled={quickClearMutation.isPending}
                          onClick={() => {
                            if (
                              !window.confirm(
                                `ยืนยันเคลียร์เฉพาะ "${dom.nameTh}" ของ ${data.selectedStudentDetail!.full_name} (ปี ${activeAcademicYear}) เพื่อให้เด็กตอบใหม่ใช่หรือไม่?`
                              )
                            ) {
                              return;
                            }
                            quickClearMutation.mutate({
                              mode: 'STUDENT_DOMAIN',
                              student_id: data.selectedStudentDetail!.student_id,
                              domain_key: dom.key,
                            });
                          }}
                          className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 text-rose-800 dark:text-rose-200 font-bold text-[10.5px] cursor-pointer transition disabled:opacity-50"
                        >
                          {dom.emoji} เคลียร์{dom.shortTh}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Per-Student Tailored Development Recommendations Preview */}
                  {data.selectedStudentDetail.recommendations.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {data.selectedStudentDetail.recommendations.map((rec) => (
                        <div
                          key={rec.domainKey}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 space-y-2"
                        >
                          <div className="font-black text-sm text-indigo-800 dark:text-indigo-200 flex items-center justify-between">
                            <span>
                              {OBEC_TALENT_DOMAIN_MAP[rec.domainKey].emoji} ข้อเสนอแนะพัฒนา{rec.nameTh}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
                              {rec.prelimPct.toFixed(1)}%
                            </span>
                          </div>
                          <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-slate-700 dark:text-slate-300">
                            {rec.classroomStrategies.slice(0, 2).map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                            {rec.enrichmentActivities.slice(0, 1).map((s, idx) => (
                              <li key={`e-${idx}`}>
                                <b>กิจกรรมแนะนำ:</b> {s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 8-DOMAIN TALENT CLUSTERING SECTION (แยกกลุ่มเด็กตามความสามารถพิเศษ 8 ด้าน!) */}
              <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Users className="w-5 h-5 text-indigo-600" />
                      การแยกกลุ่มนักเรียนตามแววความสามารถพิเศษทั้ง 8 ด้าน ({data.scope_title})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      ระบบคัดกรองและจัดกลุ่มนักเรียนที่ผ่านเกณฑ์ สพฐ. ≥ 50% (เด็ก 1 คนสามารถอยู่ในกลุ่มความสามารถพิเศษได้มากกว่า 1 ด้านตามคู่มือ สพฐ.) — คลิกชื่อเด็กเพื่อดู Spider Web และแผนพัฒนารายบุคคล
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  {data.talentGroups.map((grp) => (
                    <div
                      key={grp.domainKey}
                      className="rounded-2xl border-2 p-3.5 flex flex-col justify-between gap-3 transition hover:shadow-md bg-white dark:bg-slate-950"
                      style={{ borderColor: `${grp.colorHex}45` }}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                              style={{ backgroundColor: grp.softBgHex }}
                            >
                              {grp.emoji}
                            </span>
                            <div>
                              <div className="font-black text-xs text-slate-900 dark:text-white leading-tight">
                                {grp.shortTh}
                              </div>
                              <div className="text-[10.5px] font-bold text-slate-500">
                                กลุ่มนี้ {grp.memberCount} คน
                                {grp.confirmedCount > 0 ? ` · ยืนยัน ${grp.confirmedCount}` : ''}
                              </div>
                            </div>
                          </div>
                          <span
                            className="px-2.5 py-0.5 rounded-full text-white font-black text-[11px]"
                            style={{ backgroundColor: grp.colorHex }}
                          >
                            {grp.memberCount} คน
                          </span>
                        </div>

                        {grp.members.length === 0 ? (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-center text-[11px] text-slate-400">
                            ยังไม่มีนักเรียนผ่านเกณฑ์ในกลุ่มนี้
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                            {grp.members.map((m) => (
                              <button
                                key={m.student_id}
                                type="button"
                                onClick={() => openStudentProfile(m.student_id)}
                                className="px-2 py-1 rounded-xl bg-slate-50 hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-indigo-950/60 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100 cursor-pointer transition inline-flex items-center gap-1"
                              >
                                <span className="truncate max-w-[125px]">{m.full_name}</span>
                                <span className="text-[10px] font-mono font-black text-emerald-700 dark:text-emerald-400">
                                  ({m.grade_level}·{Math.round(m.prelim_pct)}%)
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGuideDomain(grp.domainKey);
                          setActiveTab('recommendations');
                        }}
                        className="w-full py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Lightbulb className="w-3.5 h-3.5" /> ข้อเสนอแนะพัฒนากลุ่มนี้
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* LEVEL-GROUP & GRADE COMPARISON TABLE */}
              {scope !== 'student' && (
                <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs overflow-x-auto">
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    ตารางเปรียบเทียบแววความสามารถพิเศษ 8 ด้าน แยกระดับช่วงชั้นและระดับชั้น (อ.3 – ม.3)
                  </h2>
                  <table className="w-full min-w-[820px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                        <th className="py-2 px-2">ระดับชั้น</th>
                        <th className="py-2 px-2 text-center">ประเมินแล้ว</th>
                        {OBEC_TALENT_DOMAINS.map((d) => (
                          <th key={d.key} className="py-2 px-1.5 text-center">
                            {d.emoji} {d.shortTh.replace('ด้าน', '')}
                          </th>
                        ))}
                        <th className="py-2 px-2 text-center">แววเด่นสูงสุด</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.gradeComparison.map((row) => (
                        <tr key={row.grade_level} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-2">
                            <button
                              type="button"
                              onClick={() => {
                                setGradeLevel(row.grade_level);
                                setScope('grade');
                              }}
                              className="font-black text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                            >
                              ชั้น {row.grade_level}
                            </button>
                          </td>
                          <td className="py-2 px-2 text-center font-mono font-bold">
                            {row.assessedStudents}/{row.totalStudents}
                          </td>
                          {OBEC_TALENT_DOMAINS.map((d) => {
                            const avg = Number(row.domainAverages[d.key] || 0);
                            const cnt = Number(row.domainPassedCounts[d.key] || 0);
                            return (
                              <td key={d.key} className="py-2 px-1.5 text-center font-mono">
                                {row.assessedStudents > 0 ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-lg text-[11px] font-black ${
                                      avg >= 50
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                                        : 'text-slate-600 dark:text-slate-300'
                                    }`}
                                    title={`ผ่านเกณฑ์ ${cnt} คน`}
                                  >
                                    {avg.toFixed(0)}%
                                  </span>
                                ) : (
                                  <span className="text-slate-300">-</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="py-2 px-2 text-center font-black text-indigo-700 dark:text-indigo-300">
                            {row.topDomainShortTh}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* OBEC Ethical Reminder Footer */}
              <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-4 py-3 text-[11.5px] text-amber-900 dark:text-amber-200">
                <b>หลักจริยธรรมการใช้แบบสำรวจแววความสามารถพิเศษ สพฐ.:</b> {OBEC_ETHICAL_CAUTION_TH}
                <div className="text-[10.5px] opacity-80 mt-0.5">{OBEC_MANUAL_CITATION}</div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: MODE 1 — INTERACTIVE STUDENT SELF-ASSESSMENT (AUTO-TTS!)   */}
      {/* ================================================================= */}
      {activeTab === 'student_mode' && (
        <StudentInteractiveTalentKiosk
          academicYear={activeAcademicYear === 'ALL' ? data?.default_academic_year || '2569' : activeAcademicYear}
          onCompleted={refreshAll}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 3: MODE 2 — TEACHER / RESEARCHER ASSESSMENT (ALL 18 FORMS)    */}
      {/* ================================================================= */}
      {activeTab === 'teacher_mode' && (
        <TeacherTalentAssessmentPanel
          students={data?.allStudentsBrief || []}
          academicYear={activeAcademicYear === 'ALL' ? data?.default_academic_year || '2569' : activeAcademicYear}
          availableYears={allAvailableYears}
          onChangeAcademicYear={(yr) => setAcademicYear(yr)}
          initialStudentId={studentId}
          onSaved={(msg) => {
            showToast(msg);
            refreshAll();
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 4: SPECIAL MENU — DEVELOPMENT RECOMMENDATIONS BY DOMAIN / AI  */}
      {/* ================================================================= */}
      {activeTab === 'recommendations' && (
        <div className="space-y-4">
          {/* Domain Picker Cards */}
          <div className="rounded-[24px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-amber-500" />
                  คลังข้อเสนอแนะและแนวทางการพัฒนาศักยภาพเด็กที่สอดคล้องกับความโดดเด่นทั้ง 8 ด้าน (สพฐ.)
                </h2>
                <p className="text-[11px] text-slate-500">
                  เลือกด้านความสามารถพิเศษเพื่อดูแนวทางการจัดการเรียนรู้ กิจกรรมเสริมศักยภาพ แนวทางผู้ปกครอง และรายชื่อนักเรียนกลุ่มนั้น
                </p>
              </div>
              <div className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setGuideBand('PRIMARY')}
                  className={`px-3.5 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                    guideBand === 'PRIMARY'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ระดับปฐมวัย–ประถมศึกษา (อ.3–ป.6)
                </button>
                <button
                  type="button"
                  onClick={() => setGuideBand('SECONDARY')}
                  className={`px-3.5 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                    guideBand === 'SECONDARY'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ระดับมัธยมศึกษาตอนต้น (ม.1–ม.3)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {OBEC_TALENT_DOMAINS.map((dom) => {
                const active = selectedGuideDomain === dom.key;
                const grpCount =
                  data?.talentGroups.find((g) => g.domainKey === dom.key)?.memberCount ?? 0;
                return (
                  <button
                    key={dom.key}
                    type="button"
                    onClick={() => setSelectedGuideDomain(dom.key)}
                    className={`rounded-2xl border-2 p-2.5 text-center transition cursor-pointer ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-sm scale-[1.02]'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-indigo-300'
                    }`}
                  >
                    <div className="text-2xl">{dom.emoji}</div>
                    <div className="font-black text-[11px] text-slate-900 dark:text-white mt-1 leading-tight">
                      {dom.shortTh.replace('ด้าน', '')}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {grpCount} คน
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rich Domain Recommendation Detail */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <span
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl"
                    style={{ backgroundColor: activeGuideMeta.softBgHex }}
                  >
                    {activeGuideMeta.emoji}
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      {activeGuideMeta.nameTh} ({activeGuideMeta.nameEn})
                    </h3>
                    <p className="text-xs text-slate-500">{activeGuideMeta.definitionTh}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 p-4 space-y-2">
                  <div className="font-black text-sm text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    แนวทางการจัดการเรียนรู้ในห้องเรียน (
                    {guideBand === 'SECONDARY' ? 'ม.1–ม.3' : 'อ.3–ป.6'})
                  </div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {(guideBand === 'SECONDARY'
                      ? activeGuideMeta.guide.classroomStrategiesSecondary
                      : activeGuideMeta.guide.classroomStrategiesPrimary
                    ).map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-4 space-y-2">
                  <div className="font-black text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    กิจกรรมเสริมทักษะ โครงงาน &amp; เวทีแข่งขัน สพฐ.
                  </div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {activeGuideMeta.guide.enrichmentActivities.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-4 space-y-2">
                  <div className="font-black text-sm text-amber-900 dark:text-amber-200">
                    🏠 แนวทางการส่งเสริมร่วมกับผู้ปกครองที่บ้าน
                  </div>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {activeGuideMeta.guide.parentHomeSupport.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl bg-violet-50/60 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900 p-4 space-y-2">
                  <div className="font-black text-sm text-violet-900 dark:text-violet-200">
                    🚀 สื่อ/ชุมนุมแนะนำ &amp; แนวทางอาชีพในอนาคต
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
                    <div>
                      <b>สื่อ/ชมรม:</b> {activeGuideMeta.guide.recommendedToolsAndClubs.join(' · ')}
                    </div>
                    <div>
                      <b>เส้นทางอาชีพ:</b> {activeGuideMeta.guide.careerPathways.join(' · ')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Students in This Talent Group + Individual AI Coaching Builder */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
                <div className="font-black text-sm text-slate-900 dark:text-white flex items-center justify-between">
                  <span>นักเรียนกลุ่ม{activeGuideMeta.shortTh}</span>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-white text-xs font-black"
                    style={{ backgroundColor: activeGuideMeta.colorHex }}
                  >
                    {activeGuideGroup?.memberCount ?? 0} คน
                  </span>
                </div>
                {!activeGuideGroup || activeGuideGroup.members.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-4 text-center text-slate-400">
                    ยังไม่มีนักเรียนที่ผ่านเกณฑ์ในกลุ่มนี้
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {activeGuideGroup.members.map((m) => (
                      <div
                        key={m.student_id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => openStudentProfile(m.student_id)}
                          className="text-left min-w-0 flex-1 cursor-pointer hover:text-indigo-600"
                        >
                          <div className="font-black text-xs truncate">{m.full_name}</div>
                          <div className="text-[10.5px] text-slate-500">
                            ชั้น {m.grade_level} · คะแนน {Math.round(m.prelim_pct)}%
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentId(m.student_id);
                            aiCoachingMutation.mutate(m.student_id);
                          }}
                          className="px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10.5px] cursor-pointer shrink-0"
                        >
                          สร้างแผน AI
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Individualized AI Coaching Generator */}
              <div className="rounded-[24px] border-2 border-indigo-200 dark:border-indigo-900 bg-gradient-to-br from-indigo-50/70 to-fuchsia-50/50 dark:from-slate-900 dark:to-indigo-950/30 p-4 space-y-3 shadow-xs">
                <div className="font-black text-sm text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  ออกแบบแผนพัฒนา 4 สัปดาห์รายบุคคล (OBEC + AI)
                </div>
                <select
                  aria-label="เลือกนักเรียนสร้างแผนพัฒนา"
                  value={studentId}
                  onChange={(e) => {
                    setStudentId(e.target.value);
                    setAiPlan(null);
                  }}
                  className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-black"
                >
                  {(data?.allStudentsBrief || []).map((s) => (
                    <option key={s.student_id} value={s.student_id}>
                      [{s.grade_level}] {s.full_name}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!studentId || aiCoachingMutation.isPending}
                    onClick={() => aiCoachingMutation.mutate(studentId)}
                    className="flex-1 px-4 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {aiCoachingMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>สร้างแผนพัฒนารายบุคคล</span>
                  </button>
                  <button
                    type="button"
                    disabled={!studentId}
                    onClick={() => setReportModal({ open: true, template: 'INDIVIDUAL_A4_P' })}
                    className="px-3.5 py-2 rounded-full bg-white dark:bg-slate-900 border border-indigo-300 text-indigo-800 dark:text-indigo-200 font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>

                {aiPlan && (
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 p-3 space-y-2 text-[11.5px]">
                    <div className="font-black text-indigo-800 dark:text-indigo-300">
                      {aiPlan.headline}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {aiPlan.strengthNarrative}
                    </p>
                    <div className="space-y-1.5">
                      {aiPlan.fourWeekActionPlan.map((step, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-200 dark:border-slate-800 space-y-0.5"
                        >
                          <div className="font-black text-emerald-700 dark:text-emerald-300">
                            {step.phase} ({step.focusDomain})
                          </div>
                          <div>• ห้องเรียน: {step.classroomActivity}</div>
                          <div>• กิจกรรมเสริม: {step.enrichmentProject}</div>
                          <div>• ผู้ปกครอง: {step.homeCollaboration}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* QR CODE MODAL FOR TABLET / STUDENT SELF-ASSESSMENT KIOSK          */}
      {/* ================================================================= */}
      {qrModalOpen && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl p-6 text-center space-y-4 animate-popup-spring"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-indigo-600" />
                QR Code สำหรับนักเรียนเข้าประเมินตนเอง
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              ให้นักเรียนสแกนบนแท็บเล็ต/มือถือ หรือเปิดในห้องคอมพิวเตอร์ — ไม่ต้องล็อกอินครู แค่เลือกระดับชั้น แตะชื่อตนเอง ระบบจะอ่านข้อคำถามภาษาไทยให้อัตโนมัติทันที!
            </p>

            {kioskQrDataUrl && (
              <div className="inline-block p-3 rounded-2xl bg-white border-2 border-indigo-200 shadow-sm">
                <img src={kioskQrDataUrl} alt="QR Code โหมดนักเรียน" className="w-56 h-56 mx-auto" />
              </div>
            )}

            <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 font-mono text-[11px] break-all text-indigo-700 dark:text-indigo-300">
              {kioskUrl}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(kioskUrl);
                  showToast('คัดลอกลิงก์โหมดนักเรียนเรียบร้อย!');
                }}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrModalOpen(false);
                  window.open(kioskUrl, '_blank');
                }}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" /> เปิดหน้าจอเด็ก (แท็บใหม่)
              </button>
            </div>

            {/* Creator Attribution Footer inside Student Kiosk Popup */}
            <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
              <div className="font-black text-indigo-700 dark:text-indigo-300">
                ผู้จัดทำและวิจัยพัฒนาระบบ:{' '}
                {siteSettings.footer_config?.authorCredit?.authorName || BRAND_CREATOR_INFO.creatorName}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {siteSettings.footer_config?.authorCredit?.authorRole || 'ครูชำนาญการ · โรงเรียนบ้านหาดเค็ด'} ·{' '}
                {siteSettings.organization_name_th || 'สพป.น่าน เขต 1 (สพฐ.)'} · {BRAND_CREATOR_INFO.brandName}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official OBEC A4 Report Studio Modal (TH Sarabun 16pt/18pt · 100% Pixel-Exact PDF) */}
      <TalentReportA4Modal
        open={reportModal.open}
        onClose={() => setReportModal((p) => ({ ...p, open: false }))}
        initialTemplate={reportModal.template}
        analytics={data}
        overlaySeries={spiderOverlaySeries}
        isLoadingScope={analyticsQuery.isFetching}
        onTemplateChange={(tpl) => {
          if (tpl === 'INDIVIDUAL_A4_P' && scope !== 'student') setScope('student');
          else if (tpl === 'GRADE_A4_L' && scope !== 'grade') setScope('grade');
          else if (tpl === 'LEVEL_GROUP_A4_L' && scope !== 'level_group') setScope('level_group');
          else if (tpl === 'SCHOOL_A4_L' && scope !== 'school') setScope('school');
        }}
        researcherName={user?.fullName || 'ครูผู้ดำเนินการวิจัย'}
        onToast={showToast}
      />
    </div>
  );
};
