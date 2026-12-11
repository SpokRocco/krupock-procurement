import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Crown,
  Gift,
  Layers,
  Lock,
  QrCode,
  Radar as RadarIcon,
  School,
  ShieldAlert,
  Shuffle,
  Sparkles,
  Trophy,
  UserCheck,
  UserSearch,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { formatThaiMonthKey } from './HomeroomSetupBar';
import {
  SavingsQrShareModal,
  SavingsReportArchivesView,
  SavingsSpiderWebView,
  type SpiderWebAnalysisDto,
} from './SavingsSpiderAndArchivePanel';
import type { StudioTemplateKind } from './SavingsReportStudioModal';
import {
  SavingsSnakeLadderBoard,
  type SnakeLadderStudentItem,
} from './SavingsSnakeLadderBoard';
import {
  ClassHomeroomAssignmentDto,
  FinancialAuditDto,
  FinancialAuditView,
  HomeroomTeacherDto,
  IndividualSavingsProfileDto,
  IndividualStudentAnalysisView,
  LevelGroupLeaderboardDto,
  LevelGroupLeaderboardsView,
  MultiHomeroomTeachersPanel,
} from './SavingsAuditAndIndividualPanel';

interface SavingsDashboardDto {
  ok: boolean;
  accessScope: {
    isSuperAdmin?: boolean;
    isAdmin: boolean;
    homeroomGrade: string;
    homeroomRoom: string;
    homeroomLevelGroup: string;
    homeroomLevelLabel: string;
    allowedGrades: string[];
  };
  scope: 'school' | 'division' | 'level' | 'class';
  scopeTitle: string;
  month_key: string;
  homeroomTeachers?: HomeroomTeacherDto[];
  homeroomAssignments?: ClassHomeroomAssignmentDto[];
  divisions: Array<{ key: string; labelTh: string; grades: string[] }>;
  levelGroups: Array<{ key: string; labelTh: string; grades: string[] }>;
  summary: {
    studentCount: number;
    activeSaversCount: number;
    participationPct?: number;
    monthTotal: number;
    cumulativeTotal: number;
    avgPerStudent: number;
  };
  autoStrengths?: string[];
  spiderWebAnalysis?: SpiderWebAnalysisDto;
  archivesCount?: number;
  dailySeries: Array<{ day: number; label: string; amount: number; savers: number }>;
  weeklySeries: Array<{ week: string; amount: number; count: number }>;
  monthlySeries?: Array<{ month_key: string; label: string; amount: number; activeSavers: number; avgPerStudent: number }>;
  levelGroupLeaderboards?: LevelGroupLeaderboardDto[];
  individualProfiles?: IndividualSavingsProfileDto[];
  financialAudit?: FinancialAuditDto;
  top3Savers: Array<{
    student_id: string;
    student_number?: number;
    full_name: string;
    photo_url?: string;
    grade_level: string;
    room_number: string;
    month_total: number;
    cumulative_total: number;
    saving_days: number;
  }>;
  selectedClassStudents?: SnakeLadderStudentItem[];
  highestSaver: {
    student_id: string;
    full_name: string;
    grade_level: string;
    room_number: string;
    month_total: number;
    cumulative_total: number;
  } | null;
  lowestSaver: {
    student_id: string;
    full_name: string;
    grade_level: string;
    room_number: string;
    month_total: number;
    cumulative_total: number;
  } | null;
  eligibleForDraw: Array<{
    student_id: string;
    full_name: string;
    grade_level: string;
    room_number: string;
    month_total: number;
    cumulative_total: number;
  }>;
  divisionComparison: Array<{
    key: string;
    labelTh: string;
    student_count: number;
    month_total: number;
    cumulative_total: number;
    avg_per_student: number;
  }>;
  gradeComparison: Array<{
    grade_level: string;
    division: string;
    level_group: string;
    student_count: number;
    month_total: number;
    cumulative_total: number;
    participation_pct: number;
  }>;
}

interface SavingsAnalyticsDashboardProps {
  monthKey: string;
  selectedGrade: string;
  selectedRoom: string;
  availableClasses: Array<{ grade_level: string; room_number: string; student_count: number }>;
  onSelectClass: (grade: string, room: string) => void;
  onOpenInfographicReport: (initialTemplate?: StudioTemplateKind) => void;
  onToast?: (msg: string) => void;
}

const BAR_COLORS = ['#FF5200', '#f59e0b', '#10b981', '#0ea5e9', '#6366f1', '#ec4899', '#14b8a6'];

export const SavingsAnalyticsDashboard: React.FC<SavingsAnalyticsDashboardProps> = ({
  monthKey,
  selectedGrade,
  selectedRoom,
  availableClasses,
  onSelectClass,
  onOpenInfographicReport,
  onToast,
}) => {
  const qc = useQueryClient();
  const { formatGrade } = useSiteSettings();
  const [dashTab, setDashTab] = useState<
    'overview' | 'snake_ladder' | 'spider' | 'leaderboards' | 'audit' | 'individual' | 'archives' | 'homerooms'
  >('overview');
  const [quickShareItem, setQuickShareItem] = useState<{
    share_token: string;
    report_code: string;
    title_th: string;
  } | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [scope, setScope] = useState<'school' | 'division' | 'level' | 'class'>('school');
  const [division, setDivision] = useState<'EARLY_CHILDHOOD' | 'PRIMARY' | 'SECONDARY'>('PRIMARY');
  const [levelGroup, setLevelGroup] = useState('UPPER_PRIMARY');
  const [chartMode, setChartMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const handleInspectStudent = (stuId: string) => {
    setSelectedStudentId(stuId);
    setDashTab('individual');
  };

  // Lucky Draw Spinner state
  const [drawPoolMode, setDrawPoolMode] = useState<'top3' | 'all_active'>('top3');
  const [prizeName, setPrizeName] = useState('ชุดเครื่องเขียนพรีเมียม + เกียรติบัตรนักออมดีเด่น');
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinHighlightName, setSpinHighlightName] = useState('');
  const [winner, setWinner] = useState<{
    full_name: string;
    grade_level: string;
    room_number: string;
    month_total: number;
    cumulative_total: number;
    prize: string;
  } | null>(null);

  const dashQuery = useQuery({
    queryKey: [
      'school-savings-dashboard',
      scope,
      division,
      levelGroup,
      selectedGrade,
      selectedRoom,
      monthKey,
    ],
    queryFn: () =>
      apiRequest<SavingsDashboardDto>(
        `/school-savings/dashboard?scope=${scope}&division=${division}&level_group=${encodeURIComponent(
          levelGroup
        )}&grade_level=${encodeURIComponent(selectedGrade)}&room_number=${encodeURIComponent(
          selectedRoom
        )}&month_key=${encodeURIComponent(monthKey)}`
      ),
  });

  const d = dashQuery.data;
  const isAdmin = d?.accessScope.isAdmin ?? true;

  const quickShareMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        item: { share_token: string; report_code: string; title_th: string };
      }>('/school-savings/archives', {
        method: 'POST',
        body: JSON.stringify({
          report_kind: 'INFOGRAPHIC_PORTRAIT_A4_P',
          title_th: `อินโฟกราฟิกสรุปการออมเงิน ${d?.scopeTitle || 'โรงเรียนบ้านหาดเค็ด'} (${monthKey})`,
          grade_level: scope === 'class' ? selectedGrade : 'ALL',
          start_month_key: monthKey,
          end_month_key: monthKey,
          term_range_label: `ประจำเดือน ${monthKey}`,
          summary_snapshot: {
            schoolName: 'โรงเรียนบ้านหาดเค็ด',
            affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
            scopeTitle: d?.scopeTitle || 'ภาพรวมทั้งโรงเรียน',
            totalStudents: d?.summary.studentCount ?? 74,
            activeSavers: d?.summary.activeSaversCount ?? 0,
            participationPct: d?.summary.participationPct ?? 0,
            totalDeposit: d?.summary.monthTotal ?? 0,
            cumulativeTotal: d?.summary.cumulativeTotal ?? 0,
            avgPerStudent: d?.summary.avgPerStudent ?? 0,
            isBalanced: d?.financialAudit?.reconciliation.isBalanced ?? true,
            missingAllCount: d?.financialAudit?.stats.missingAllCount ?? 0,
            highSpikeCount: d?.financialAudit?.stats.highSpikeCount ?? 0,
            lowFreqCount: d?.financialAudit?.stats.lowFreqCount ?? 0,
            autoStrengths: d?.autoStrengths || [],
            top3: (d?.top3Savers || []).slice(0, 3),
            levelComparison: d?.levelGroupLeaderboards || [],
            spiderAxes: d?.spiderWebAnalysis?.cohortAxes || [],
          },
        }),
      }),
    onSuccess: async (res) => {
      setQuickShareItem(res.item);
      await qc.invalidateQueries({ queryKey: ['school-savings-archives'] });
      onToast?.(`สร้างลิงก์แชร์ QR Code (${res.item.report_code}) และบันทึกลง DB แล้ว!`);
    },
  });

  const drawCandidates = useMemo(() => {
    if (!d) return [];
    return drawPoolMode === 'top3' ? d.top3Savers : d.eligibleForDraw;
  }, [d, drawPoolMode]);

  const handleSpinLuckyDraw = () => {
    if (drawCandidates.length === 0 || isSpinning) return;
    setIsSpinning(true);
    setWinner(null);
    let ticks = 0;
    const maxTicks = 18;
    const timer = window.setInterval(() => {
      const rand = drawCandidates[Math.floor(Math.random() * drawCandidates.length)];
      setSpinHighlightName(`${rand.full_name} (${formatGrade(rand.grade_level, rand.room_number)})`);
      ticks += 1;
      if (ticks >= maxTicks) {
        window.clearInterval(timer);
        const chosen = drawCandidates[Math.floor(Math.random() * drawCandidates.length)];
        setWinner({
          full_name: chosen.full_name,
          grade_level: chosen.grade_level,
          room_number: chosen.room_number,
          month_total: chosen.month_total,
          cumulative_total: chosen.cumulative_total,
          prize: prizeName,
        });
        setIsSpinning(false);
      }
    }, 90);
  };

  return (
    <div className="space-y-4">
      {/* Access Scope & Prathom/Matthayom Division Switcher */}
      <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-black text-slate-700 dark:text-slate-200">ขอบเขตแดชบอร์ด:</span>
          {isAdmin ? (
            <>
              {(
                [
                  { id: 'school', label: 'ทั้งโรงเรียน', icon: School },
                  { id: 'division', label: 'ประถม vs มัธยม', icon: BarChart3 },
                  { id: 'level', label: 'รายช่วงชั้น (4 ช่วงชั้น)', icon: Layers },
                  { id: 'class', label: 'รายชั้น / ห้อง', icon: Users },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = scope === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScope(item.id)}
                    className={`px-3.5 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                      active
                        ? 'bg-gradient-to-r from-[#FF5200] to-rose-500 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {scope === 'division' && (
                <select
                  value={division}
                  onChange={(e) =>
                    setDivision(e.target.value as 'EARLY_CHILDHOOD' | 'PRIMARY' | 'SECONDARY')
                  }
                  className="rounded-xl border-2 border-orange-300 bg-orange-50/70 dark:bg-slate-950 px-3 py-1.5 font-black text-orange-900 dark:text-orange-200"
                >
                  {(d?.divisions || []).map((div) => (
                    <option key={div.key} value={div.key}>
                      {div.labelTh}
                    </option>
                  ))}
                </select>
              )}

              {scope === 'level' && (
                <select
                  value={levelGroup}
                  onChange={(e) => setLevelGroup(e.target.value)}
                  className="rounded-xl border-2 border-indigo-300 bg-indigo-50/70 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-900 dark:text-indigo-200"
                >
                  {(d?.levelGroups || []).map((lg) => (
                    <option key={lg.key} value={lg.key}>
                      {lg.labelTh}
                    </option>
                  ))}
                </select>
              )}
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-black inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                สิทธิ์ครูประจำชั้น: แสดงเฉพาะ {d?.accessScope.homeroomLevelLabel}
              </span>
              <button
                type="button"
                onClick={() => setScope('level')}
                className={`px-3 py-1.5 rounded-full font-black cursor-pointer ${
                  scope === 'level' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                ทั้งช่วงชั้นของฉัน
              </button>
              <button
                type="button"
                onClick={() => setScope('class')}
                className={`px-3 py-1.5 rounded-full font-black cursor-pointer ${
                  scope === 'class' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                เฉพาะชั้น {formatGrade(selectedGrade, selectedRoom)}
              </button>
            </div>
          )}

          {scope === 'class' && (
            <select
              value={`${selectedGrade}__${selectedRoom}`}
              onChange={(e) => {
                const [g, r] = e.target.value.split('__');
                onSelectClass(g, r);
              }}
              className="rounded-xl border-2 border-orange-200 bg-orange-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-orange-800 dark:text-orange-200"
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

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={quickShareMutation.isPending || !d}
            onClick={() => quickShareMutation.mutate()}
            className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 shadow-sm cursor-pointer disabled:opacity-50"
          >
            <QrCode className="w-3.5 h-3.5" /> แชร์ QR / โซเชียล
          </button>
          <button
            type="button"
            onClick={() => onOpenInfographicReport('full_bound_book')}
            className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-black inline-flex items-center gap-1 shadow-sm cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" /> ทำรูปเล่ม + ปก A4
          </button>
          <button
            type="button"
            onClick={() => onOpenInfographicReport('infographic_a4_p')}
            className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> อินโฟกราฟิก A4 แนวตั้ง
          </button>
        </div>
      </div>

      {/* 8 Analytical Dashboard Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'overview' as const, label: '1. ภาพรวม & Top 3', icon: Trophy },
          {
            id: 'snake_ladder' as const,
            label: `2. บันไดงูทั้งห้อง (รูปนักเรียน + A4 แนวนอน)`,
            icon: Crown,
          },
          { id: 'spider' as const, label: '3. Spider Web วิเคราะห์กลุ่ม/ปัญหา', icon: RadarIcon },
          {
            id: 'leaderboards' as const,
            label: `4. ลำดับแยกช่วงชั้น (${d?.levelGroupLeaderboards?.length ?? 0})`,
            icon: Layers,
          },
          {
            id: 'audit' as const,
            label: `5. ออดิททางการเงิน (${d?.financialAudit?.anomalies.length ?? 0})`,
            icon: ShieldAlert,
          },
          {
            id: 'individual' as const,
            label: `6. รายบุคคล (${d?.individualProfiles?.length ?? 0})`,
            icon: UserSearch,
          },
          {
            id: 'archives' as const,
            label: `7. คลังรีพอร์ต/รูปเล่ม (${d?.archivesCount ?? 0})`,
            icon: BookOpen,
          },
          {
            id: 'homerooms' as const,
            label: '8. ครูประจำชั้น',
            icon: UserCheck,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = dashTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDashTab(tab.id)}
              className={`px-3 py-2 rounded-2xl text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer border ${
                active
                  ? tab.id === 'audit'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-md'
                    : tab.id === 'snake_ladder'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-amber-500 shadow-md'
                    : tab.id === 'spider'
                    ? 'bg-teal-600 text-white border-teal-600 shadow-md'
                    : 'bg-slate-900 text-amber-300 border-slate-900 shadow-md'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-Tab 2: Full-Classroom Snake & Ladder Leaderboard + A4 Landscape Infographic Studio */}
      {dashTab === 'snake_ladder' && (
        <SavingsSnakeLadderBoard
          students={d?.selectedClassStudents || []}
          monthKey={monthKey}
          selectedGrade={selectedGrade}
          selectedRoom={selectedRoom}
          gradeLabel={formatGrade(selectedGrade, selectedRoom)}
          availableClasses={availableClasses}
          onSelectClass={onSelectClass}
          teacherNames={(d?.homeroomTeachers || [])
            .map((t) => t.fullName.trim())
            .filter(Boolean)
            .join(', ')}
          onInspectStudent={handleInspectStudent}
          onToast={onToast}
        />
      )}

      {/* Sub-Tab 2: Spider Web Radar Analysis */}
      {dashTab === 'spider' && d?.spiderWebAnalysis && (
        <SavingsSpiderWebView
          spider={d.spiderWebAnalysis}
          autoStrengths={d.autoStrengths || []}
          scopeTitle={d.scopeTitle}
          onOpenPortraitInfographic={() => onOpenInfographicReport('infographic_a4_p')}
          onQuickShareInfographic={() => quickShareMutation.mutate()}
          isSharingBusy={quickShareMutation.isPending}
        />
      )}

      {/* Sub-Tab 6: Saved Report Archives DB */}
      {dashTab === 'archives' && (
        <SavingsReportArchivesView
          onOpenStudio={() => onOpenInfographicReport('full_bound_book')}
          onToast={onToast}
        />
      )}

      {quickShareItem && (
        <SavingsQrShareModal
          open={Boolean(quickShareItem)}
          onClose={() => setQuickShareItem(null)}
          shareToken={quickShareItem.share_token}
          titleTh={quickShareItem.title_th}
          reportCode={quickShareItem.report_code}
          onToast={onToast}
        />
      )}

      {/* Sub-Tab 2: Level-Group Leaderboards */}
      {dashTab === 'leaderboards' && d?.levelGroupLeaderboards && (
        <LevelGroupLeaderboardsView
          leaderboards={d.levelGroupLeaderboards}
          onInspectStudent={handleInspectStudent}
        />
      )}

      {/* Sub-Tab 3: Financial Anomaly Audit */}
      {dashTab === 'audit' && d?.financialAudit && (
        <FinancialAuditView
          audit={d.financialAudit}
          scopeTitle={d.scopeTitle}
          onInspectStudent={handleInspectStudent}
        />
      )}

      {/* Sub-Tab 4: Individual Student Deep-Dive Analysis */}
      {dashTab === 'individual' && d?.individualProfiles && (
        <IndividualStudentAnalysisView
          profiles={d.individualProfiles}
          selectedStudentId={selectedStudentId}
          onSelectStudent={setSelectedStudentId}
        />
      )}

      {/* Sub-Tab 5: Multi-Homeroom Teacher Assignments */}
      {dashTab === 'homerooms' && d?.homeroomAssignments && (
        <MultiHomeroomTeachersPanel
          assignments={d.homeroomAssignments}
          isSuperAdmin={Boolean(d.accessScope.isSuperAdmin ?? d.accessScope.isAdmin)}
          onSaved={onToast}
        />
      )}

      {/* Sub-Tab 1: Colorful Overview, Top 3 Podium, Lucky Draw & Daily/Weekly/Monthly Chart */}
      {dashTab === 'overview' && (
      <>

      {/* Prathom vs Matthayom Division Summary Strip (visible when Admin views multiple divisions) */}
      {(d?.divisionComparison.length ?? 0) > 1 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {d!.divisionComparison.map((div, idx) => {
            const grad =
              idx === 0
                ? 'from-pink-500 to-rose-500'
                : idx === 1
                ? 'from-amber-500 to-orange-600'
                : 'from-indigo-600 to-violet-600';
            return (
              <div
                key={div.key}
                onClick={() => {
                  setDivision(div.key as 'EARLY_CHILDHOOD' | 'PRIMARY' | 'SECONDARY');
                  setScope('division');
                }}
                className={`rounded-2xl bg-gradient-to-br ${grad} text-white p-4 shadow-sm cursor-pointer hover:brightness-105 transition`}
              >
                <div className="text-[11px] font-bold opacity-90">{div.labelTh}</div>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-2xl font-black">
                    {div.month_total.toLocaleString('th-TH')} ฿
                  </span>
                  <span className="text-[11px] font-bold bg-black/20 px-2 py-0.5 rounded-full">
                    สะสม {div.cumulative_total.toLocaleString('th-TH')} ฿
                  </span>
                </div>
                <div className="text-[10.5px] opacity-90 mt-1">
                  นักเรียน {div.student_count} คน · เฉลี่ย {div.avg_per_student} ฿/คน (คลิกเจาะดู)
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Top 3 Podium + Highest / Lowest Highlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Top 3 Podium (7 cols) */}
        <div className="lg:col-span-7 rounded-[26px] border border-amber-200 dark:border-amber-900 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/60 dark:from-slate-900 dark:to-slate-900 p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              จัดอันดับ 3 นักออมดีเด่น ({d?.scopeTitle || '-'}) · {formatThaiMonthKey(monthKey)}
            </h3>
            <button
              type="button"
              onClick={() => setDashTab('snake_ladder')}
              className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 text-white font-black text-[11px] inline-flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" /> ดูบันไดงูทั้งห้อง + อินโฟกราฟิก A4
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(d?.top3Savers || []).map((stu, idx) => {
              const styles = [
                'from-amber-400 via-yellow-500 to-orange-500 text-slate-950 ring-2 ring-amber-300',
                'from-slate-300 via-slate-400 to-slate-500 text-white',
                'from-orange-400 via-amber-600 to-rose-600 text-white',
              ][idx];
              const medal = idx === 0 ? '🥇 อันดับ 1' : idx === 1 ? '🥈 อันดับ 2' : '🥉 อันดับ 3';
              return (
                <div
                  key={stu.student_id}
                  onClick={() => handleInspectStudent(stu.student_id)}
                  className={`rounded-2xl bg-gradient-to-br ${styles} p-4 shadow-md flex flex-col justify-between cursor-pointer hover:scale-[1.02] transition`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black">{medal}</span>
                    <Crown className="w-4 h-4 opacity-80" />
                  </div>
                  <div className="my-2 flex items-center gap-2.5">
                    {stu.photo_url ? (
                      <img
                        src={stu.photo_url}
                        alt={stu.full_name}
                        className="w-11 h-11 rounded-full object-cover border-2 border-white/90 shadow-xs shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-white/25 border-2 border-white/70 font-black text-sm flex items-center justify-center shrink-0">
                        {stu.full_name.replace(/^เด็ก(ชาย|หญิง)\s*/, '').slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-black text-sm leading-snug truncate">{stu.full_name}</div>
                      <div className="text-[11px] font-bold opacity-85">
                        ชั้น {formatGrade(stu.grade_level, stu.room_number)} · ออม {stu.saving_days} วัน
                      </div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-black/10 flex items-baseline justify-between">
                    <span className="text-lg font-black">
                      {stu.month_total.toLocaleString('th-TH')} ฿
                    </span>
                    <span className="text-[10.5px] font-bold opacity-90">
                      สะสม {stu.cumulative_total.toLocaleString('th-TH')}฿
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Highest vs Lowest Savers Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {d?.highestSaver && (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 flex items-center justify-between">
                <div>
                  <div className="text-[10.5px] font-black text-emerald-700 flex items-center gap-1">
                    <ArrowUpRight className="w-3.5 h-3.5" /> ยอดฝากสูงสุดในกลุ่ม
                  </div>
                  <div className="font-black text-slate-900 dark:text-white mt-0.5">
                    {d.highestSaver.full_name} ({formatGrade(d.highestSaver.grade_level, d.highestSaver.room_number)})
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-black text-emerald-700">
                    {d.highestSaver.month_total.toLocaleString('th-TH')} ฿
                  </div>
                  <div className="text-[10px] text-slate-500">เดือนนี้</div>
                </div>
              </div>
            )}

            {d?.lowestSaver && (
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-3 flex items-center justify-between">
                <div>
                  <div className="text-[10.5px] font-black text-rose-700 flex items-center gap-1">
                    <ArrowDownRight className="w-3.5 h-3.5" /> ยอดฝากต่ำสุด / กระตุ้นการออม
                  </div>
                  <div className="font-black text-slate-900 dark:text-white mt-0.5">
                    {d.lowestSaver.full_name} ({formatGrade(d.lowestSaver.grade_level, d.lowestSaver.room_number)})
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-black text-rose-700">
                    {d.lowestSaver.month_total.toLocaleString('th-TH')} ฿
                  </div>
                  <div className="text-[10px] text-slate-500">เดือนนี้</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Lucky Draw & Prize Announcement Widget (5 cols) */}
        <div className="lg:col-span-5 rounded-[26px] border-2 border-fuchsia-200 dark:border-fuchsia-900 bg-gradient-to-br from-fuchsia-50 via-white to-indigo-50 dark:from-slate-900 dark:to-slate-900 p-5 shadow-sm flex flex-col justify-between space-y-3">
          <div className="space-y-2.5">
            <h3 className="text-sm font-black text-fuchsia-900 dark:text-fuchsia-200 flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-fuchsia-600" />
              สุ่มรางวัลนักออมดีเด่น &amp; ประกาศผล (Lucky Draw)
            </h3>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDrawPoolMode('top3')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                  drawPoolMode === 'top3'
                    ? 'bg-fuchsia-600 text-white'
                    : 'bg-white dark:bg-slate-800 border border-fuchsia-200 text-fuchsia-800 dark:text-fuchsia-200'
                }`}
              >
                สุ่มจาก Top 3 ({d?.top3Savers.length ?? 0} คน)
              </button>
              <button
                type="button"
                onClick={() => setDrawPoolMode('all_active')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                  drawPoolMode === 'all_active'
                    ? 'bg-fuchsia-600 text-white'
                    : 'bg-white dark:bg-slate-800 border border-fuchsia-200 text-fuchsia-800 dark:text-fuchsia-200'
                }`}
              >
                สุ่มจากผู้ที่ออมทุกคน ({d?.eligibleForDraw.length ?? 0} คน)
              </button>
            </div>

            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300 text-[11px]">
                ชื่อของรางวัลที่จะประกาศ:
              </span>
              <input
                value={prizeName}
                onChange={(e) => setPrizeName(e.target.value)}
                className="w-full rounded-xl border border-fuchsia-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold text-xs"
              />
            </label>

            {/* Spinning / Winner Display Box */}
            <div className="rounded-2xl bg-white dark:bg-slate-950 border-2 border-dashed border-fuchsia-300 dark:border-fuchsia-800 p-4 text-center min-h-[104px] flex flex-col items-center justify-center">
              {isSpinning ? (
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-fuchsia-600 animate-pulse">
                    กำลังสุ่มรายชื่อผู้โชคดี...
                  </div>
                  <div className="text-base font-black text-slate-900 dark:text-white">
                    {spinHighlightName}
                  </div>
                </div>
              ) : winner ? (
                <div className="space-y-1 animate-popup-spring">
                  <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-black">
                    <Award className="w-3.5 h-3.5 text-amber-600" /> ขอแสดงความยินดี! ผู้โชคดีประจำเดือน
                  </div>
                  <div className="text-lg font-black text-fuchsia-700 dark:text-fuchsia-300">
                    🎉 {winner.full_name}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    ชั้น {formatGrade(winner.grade_level, winner.room_number)} · ออมเดือนนี้{' '}
                    {winner.month_total.toLocaleString('th-TH')}฿ · รางวัล: {winner.prize}
                  </div>
                </div>
              ) : (
                <div className="text-slate-400 text-[11px] font-bold">
                  กดปุ่มด้านล่างเพื่อสุ่มจับรางวัลและประกาศผลนักออมดีเด่นหน้าชั้นเรียน
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={isSpinning || drawCandidates.length === 0}
            onClick={handleSpinLuckyDraw}
            className="w-full py-2.5 rounded-full bg-gradient-to-r from-fuchsia-600 via-pink-600 to-orange-500 hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            <Shuffle className="w-4 h-4" />
            <span>{isSpinning ? 'กำลังสุ่มรางวัล...' : 'สุ่มรางวัลผู้โชคดี & ประกาศผล'}</span>
          </button>
        </div>
      </div>

      {/* Daily vs Weekly Comparison BarChart + Grade Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-[26px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-[#FF5200]" />
              กราฟเปรียบเทียบยอดฝากเงิน (
              {chartMode === 'daily'
                ? 'รายวัน'
                : chartMode === 'weekly'
                ? 'รายสัปดาห์'
                : 'รายเดือน'}
              )
            </h3>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setChartMode('daily')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                  chartMode === 'daily'
                    ? 'bg-[#FF5200] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                }`}
              >
                รายวัน
              </button>
              <button
                type="button"
                onClick={() => setChartMode('weekly')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                  chartMode === 'weekly'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                }`}
              >
                รายสัปดาห์
              </button>
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                  chartMode === 'monthly'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                }`}
              >
                รายเดือน
              </button>
            </div>
          </div>

          <div className="w-full h-[250px]">
            {d &&
            (chartMode === 'daily'
              ? d.dailySeries.length > 0
              : chartMode === 'weekly'
              ? d.weeklySeries.length > 0
              : (d.monthlySeries?.length ?? 0) > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    chartMode === 'daily'
                      ? d.dailySeries
                      : chartMode === 'weekly'
                      ? d.weeklySeries
                      : d.monthlySeries || []
                  }
                  margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey={chartMode === 'weekly' ? 'week' : 'label'}
                    tick={{ fontSize: 10.5, fontWeight: 700, fill: '#475569' }}
                  />
                  <YAxis tick={{ fontSize: 10.5, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val: unknown) => [`${Number(val).toLocaleString('th-TH')} บาท`, 'ยอดฝาก']}
                    contentStyle={{ borderRadius: 12, fontSize: 12, fontWeight: 700 }}
                  />
                  <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
                    {(chartMode === 'daily'
                      ? d.dailySeries
                      : chartMode === 'weekly'
                      ? d.weeklySeries
                      : d.monthlySeries || []
                    ).map((_, i) => (
                      <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold">
                ยังไม่มีรายการออมในเดือนที่เลือก
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-[26px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <School className="w-4 h-4 text-emerald-600" />
            เปรียบเทียบยอดออมรายชั้น ({isAdmin ? 'ประถม · มัธยม ครบทุกชั้น' : 'เฉพาะช่วงชั้นของฉัน'})
          </h3>
          <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
            {(d?.gradeComparison || []).map((g, idx) => {
              const maxG = Math.max(1, ...(d?.gradeComparison || []).map((x) => x.month_total));
              const wPct = Math.max(4, Math.round((g.month_total / maxG) * 100));
              return (
                <div
                  key={g.grade_level}
                  onClick={() => {
                    onSelectClass(g.grade_level, '1');
                    setScope('class');
                  }}
                  className="cursor-pointer group"
                >
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="group-hover:text-orange-600 font-black">
                      ชั้น {g.grade_level} ({g.student_count} คน · ออม {g.participation_pct}%)
                    </span>
                    <span className="font-mono font-black text-emerald-700">
                      {g.month_total.toLocaleString('th-TH')}฿
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-0.5">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${wPct}%`,
                        backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
};
