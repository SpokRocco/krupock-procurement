import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Layers,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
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
import { apiRequest } from '../../lib/apiClient';
import { useSiteSettings } from '../../context/SiteSettingsContext';

export interface HomeroomTeacherDto {
  id: string;
  fullName: string;
  position: string;
  isPrimary: boolean;
  userId?: string;
}

export interface ClassHomeroomAssignmentDto {
  grade_level: string;
  room_number: string;
  teachers: HomeroomTeacherDto[];
  updated_at: string;
}

export interface LevelGroupLeaderboardDto {
  key: string;
  labelTh: string;
  grades: string[];
  student_count: number;
  active_savers: number;
  month_total: number;
  cumulative_total: number;
  avg_per_student: number;
  rankings: Array<{
    student_id: string;
    student_number: number;
    full_name: string;
    grade_level: string;
    room_number: string;
    month_total: number;
    cumulative_total: number;
    saving_days: number;
  }>;
}

export interface IndividualSavingsProfileDto {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  grade_level: string;
  room_number: string;
  level_group_label: string;
  carry_forward: number;
  prev_month_total: number;
  month_total: number;
  cumulative_total: number;
  saving_days: number;
  expected_days: number;
  consistency_pct: number;
  max_single_deposit: number;
  avg_per_deposit_day: number;
  class_avg_monthly: number;
  class_avg_single: number;
  mom_change_pct: number;
  z_score: number;
  auditFlag: 'MISSING_ALL' | 'HIGH_SPIKE_OUTLIER' | 'LOW_FREQUENCY' | 'MOM_DROP' | 'NORMAL_CONSISTENT';
  auditSeverity: 'HIGH' | 'MEDIUM' | 'LOW' | 'OK';
  auditBadge: string;
  auditHeadline: string;
  auditDetail: string;
  teacherAction: string;
  allFlags: Array<{
    flagType: string;
    severity: string;
    badgeTh: string;
    headline: string;
  }>;
  dailySeries: Array<{ day: number; label: string; amount: number }>;
  weeklySeries: Array<{ week: string; amount: number }>;
  monthlySeries: Array<{ month_key: string; label: string; amount: number }>;
}

export interface FinancialAuditDto {
  reconciliation: {
    sumByStudents: number;
    sumByDays: number;
    variance: number;
    isBalanced: boolean;
  };
  stats: {
    meanMonthly: number;
    stdMonthly: number;
    medianMonthly: number;
    meanSingleDeposit: number;
    stdSingleDeposit: number;
    totalFlagged: number;
    missingAllCount: number;
    highSpikeCount: number;
    lowFreqCount: number;
    momDropCount: number;
    normalCount: number;
  };
  anomalies: Array<{
    student_id: string;
    student_number: number;
    full_name: string;
    grade_level: string;
    room_number: string;
    level_group_label: string;
    flagType: string;
    severity: 'HIGH' | 'MEDIUM' | 'LOW' | 'OK';
    badgeTh: string;
    headline: string;
    detail: string;
    teacherAction: string;
    month_total: number;
    prev_month_total: number;
    max_single_deposit: number;
    class_avg_monthly: number;
    class_avg_single: number;
    zScore: number;
    ratioToClassAvg: number;
    saving_days: number;
    expected_days: number;
    consistency_pct: number;
  }>;
}

const FLAG_STYLE: Record<string, { bg: string; border: string; badge: string }> = {
  MISSING_ALL: {
    bg: 'bg-rose-50/90 dark:bg-rose-950/30',
    border: 'border-rose-200 dark:border-rose-800',
    badge: 'bg-rose-600 text-white',
  },
  HIGH_SPIKE_OUTLIER: {
    bg: 'bg-violet-50/90 dark:bg-violet-950/30',
    border: 'border-violet-200 dark:border-violet-800',
    badge: 'bg-violet-600 text-white',
  },
  LOW_FREQUENCY: {
    bg: 'bg-amber-50/90 dark:bg-amber-950/30',
    border: 'border-amber-200 dark:border-amber-800',
    badge: 'bg-amber-600 text-white',
  },
  MOM_DROP: {
    bg: 'bg-sky-50/90 dark:bg-sky-950/30',
    border: 'border-sky-200 dark:border-sky-800',
    badge: 'bg-sky-600 text-white',
  },
  NORMAL_CONSISTENT: {
    bg: 'bg-emerald-50/90 dark:bg-emerald-950/30',
    border: 'border-emerald-200 dark:border-emerald-800',
    badge: 'bg-emerald-600 text-white',
  },
};

const GROUP_GRADIENTS: Record<string, string> = {
  EARLY_CHILDHOOD: 'from-pink-500 to-rose-500',
  LOWER_PRIMARY: 'from-amber-500 to-orange-500',
  UPPER_PRIMARY: 'from-emerald-500 to-teal-600',
  LOWER_SECONDARY: 'from-indigo-600 to-violet-600',
};

// 1. LEVEL-GROUP LEADERBOARDS (แดชบอร์ดลำดับการฝากแยกในแต่ละช่วงชั้น)
export const LevelGroupLeaderboardsView: React.FC<{
  leaderboards: LevelGroupLeaderboardDto[];
  onInspectStudent: (studentId: string) => void;
}> = ({ leaderboards, onInspectStudent }) => {
  const { formatGrade } = useSiteSettings();
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white p-4 shadow-md flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-300" />
            แดชบอร์ดลำดับการฝากเงินแยกตามแต่ละช่วงชั้น ({leaderboards.length} ช่วงชั้น)
          </h3>
          <p className="text-[11px] text-white/85">
            แสดงอันดับการฝากครบทุกคนในแต่ละช่วงชั้น · คลิกชื่อนักเรียนเพื่อเปิดหน้าวิเคราะห์รายบุคคล + ผลออดิททางการเงิน
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {leaderboards.map((lg) => {
          const grad = GROUP_GRADIENTS[lg.key] || 'from-slate-600 to-slate-700';
          return (
            <div
              key={lg.key}
              className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs"
            >
              <div className={`bg-gradient-to-r ${grad} text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2`}>
                <div>
                  <div className="font-black text-sm flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-amber-200" /> {lg.labelTh}
                  </div>
                  <div className="text-[10.5px] text-white/90">
                    ฝากแล้ว {lg.active_savers}/{lg.student_count} คน · เฉลี่ย {lg.avg_per_student.toLocaleString('th-TH')} ฿/คน
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-black">{lg.month_total.toLocaleString('th-TH')} ฿</div>
                  <div className="text-[10px] text-white/85">
                    สะสม {lg.cumulative_total.toLocaleString('th-TH')} ฿
                  </div>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {lg.rankings.map((stu, idx) => {
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`;
                  return (
                    <button
                      key={stu.student_id}
                      type="button"
                      onClick={() => onInspectStudent(stu.student_id)}
                      className="w-full px-4 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 text-center font-black shrink-0">{medal}</span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {stu.full_name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            ชั้น {formatGrade(stu.grade_level, stu.room_number)} · ฝาก {stu.saving_days} วันในเดือนนี้
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono font-black ${
                            stu.month_total === 0
                              ? 'text-rose-600'
                              : idx < 3
                              ? 'text-emerald-600'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {stu.month_total.toLocaleString('th-TH')} ฿
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          สะสม {stu.cumulative_total.toLocaleString('th-TH')} ฿
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// 2. FINANCIAL ANOMALY AUDIT PANEL (ออดิททางการเงินตรวจสอบความผิดปกติ)
export const FinancialAuditView: React.FC<{
  audit: FinancialAuditDto;
  scopeTitle: string;
  onInspectStudent: (studentId: string) => void;
}> = ({ audit, scopeTitle, onInspectStudent }) => {
  const { formatGrade } = useSiteSettings();
  const [filterFlag, setFilterFlag] = useState<string>('ALL');

  const filtered = useMemo(() => {
    if (filterFlag === 'ALL') return audit.anomalies;
    return audit.anomalies.filter((a) => a.flagType === filterFlag);
  }, [audit.anomalies, filterFlag]);

  const { reconciliation, stats } = audit;

  return (
    <div className="space-y-4">
      {/* Reconciliation & Header */}
      <div
        className={`rounded-[24px] p-4 border-2 flex flex-wrap items-center justify-between gap-3 ${
          reconciliation.isBalanced
            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow ${
              reconciliation.isBalanced ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
          >
            {reconciliation.isBalanced ? (
              <ShieldCheck className="w-6 h-6" />
            ) : (
              <ShieldAlert className="w-6 h-6" />
            )}
          </div>
          <div>
            <div className="font-black text-sm text-slate-900 dark:text-white">
              ออดิททางการเงิน (Financial Anomaly Audit) · {scopeTitle}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              {reconciliation.isBalanced
                ? `ตรวจกระทบยอดบัญชีลงตัว 100%: ผลรวมรายคน (${reconciliation.sumByStudents.toLocaleString('th-TH')} ฿) = ผลรวมรายวัน (${reconciliation.sumByDays.toLocaleString('th-TH')} ฿) · ผลต่าง 0.00 ฿`
                : `พบผลต่างกระทบยอด ${reconciliation.variance.toLocaleString('th-TH')} ฿ กรุณาตรวจสอบรายการ`}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-mono font-bold">
          <span className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            Mean เดือน: {stats.meanMonthly}฿ (SD ±{stats.stdMonthly})
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            Median: {stats.medianMonthly}฿ · เฉลี่ย/ครั้ง: {stats.meanSingleDeposit}฿
          </span>
        </div>
      </div>

      {/* Audit KPI Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {[
          {
            key: 'ALL',
            label: 'รายการผิดปกติทั้งหมด',
            count: audit.anomalies.length,
            cls: 'from-slate-700 to-slate-900',
          },
          {
            key: 'MISSING_ALL',
            label: 'ขาดฝากตลอดเดือน (0฿)',
            count: stats.missingAllCount,
            cls: 'from-rose-500 to-red-600',
          },
          {
            key: 'HIGH_SPIKE_OUTLIER',
            label: 'ฝากสูงผิดปกติ (Outlier)',
            count: stats.highSpikeCount,
            cls: 'from-violet-600 to-purple-700',
          },
          {
            key: 'LOW_FREQUENCY',
            label: 'ขาดฝากบ่อย (<50%)',
            count: stats.lowFreqCount,
            cls: 'from-amber-500 to-orange-600',
          },
          {
            key: 'MOM_DROP',
            label: 'ลดลงเทียบเดือนก่อน',
            count: stats.momDropCount,
            cls: 'from-sky-500 to-blue-600',
          },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setFilterFlag(card.key)}
            className={`rounded-2xl p-3.5 text-left text-white bg-gradient-to-br ${card.cls} shadow-sm transition cursor-pointer ${
              filterFlag === card.key ? 'ring-4 ring-amber-300 scale-[1.01]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="text-[10.5px] font-bold opacity-90">{card.label}</div>
            <div className="text-2xl font-black mt-0.5">{card.count}</div>
            <div className="text-[10px] opacity-75">คลิกเพื่อกรอง</div>
          </button>
        ))}
      </div>

      {/* Flagged Student Cards */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-emerald-800 font-bold">
            <CheckCircle2 className="w-7 h-7 mx-auto mb-1 text-emerald-600" />
            ไม่พบความผิดปกติในหมวดหมู่นี้ (นักเรียนออมเงินปกติสม่ำเสมอ {stats.normalCount} คน)
          </div>
        ) : (
          filtered.map((item, idx) => {
            const st = FLAG_STYLE[item.flagType] || FLAG_STYLE.NORMAL_CONSISTENT;
            return (
              <div
                key={`${item.student_id}-${item.flagType}-${idx}`}
                className={`rounded-2xl border ${st.border} ${st.bg} p-4 flex flex-wrap items-start justify-between gap-3`}
              >
                <div className="space-y-1 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black ${st.badge}`}>
                      {item.badgeTh}
                    </span>
                    <span className="font-black text-sm text-slate-900 dark:text-white">
                      {item.full_name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      ชั้น {formatGrade(item.grade_level, item.room_number)} · เลขที่ {item.student_number}
                    </span>
                    <span className="font-mono text-[10.5px] font-bold text-slate-500">
                      Z={item.zScore}
                    </span>
                  </div>
                  <div className="font-bold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    {item.headline}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{item.detail}</div>
                  <div className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 bg-white/70 dark:bg-slate-900/70 rounded-xl px-3 py-1.5 mt-1 border border-indigo-100 dark:border-indigo-900">
                    💡 แนวทางวิเคราะห์/ติดตามรายบุคคล: {item.teacherAction}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectStudent(item.student_id)}
                  className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-black text-xs cursor-pointer shrink-0"
                >
                  วิเคราะห์รายคน →
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// 3. INDIVIDUAL STUDENT DEEP-DIVE PROFILE (วิเคราะห์เด็กรายบุคคล รายวัน/รายสัปดาห์/รายเดือน)
export const IndividualStudentAnalysisView: React.FC<{
  profiles: IndividualSavingsProfileDto[];
  selectedStudentId: string;
  onSelectStudent: (id: string) => void;
}> = ({ profiles, selectedStudentId, onSelectStudent }) => {
  const { formatGrade } = useSiteSettings();
  const [search, setSearch] = useState('');
  const [periodTab, setPeriodTab] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.grade_level.toLowerCase().includes(q) ||
        p.auditBadge.toLowerCase().includes(q)
    );
  }, [profiles, search]);

  const active = useMemo(
    () => profiles.find((p) => p.student_id === selectedStudentId) || filteredList[0] || null,
    [profiles, selectedStudentId, filteredList]
  );

  if (!active) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-slate-500 font-bold">
        ไม่พบข้อมูลนักเรียนในขอบเขตนี้
      </div>
    );
  }

  const st = FLAG_STYLE[active.auditFlag] || FLAG_STYLE.NORMAL_CONSISTENT;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Student Selector List */}
      <div className="lg:col-span-4 rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5 shadow-xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อเด็ก / ชั้น / สถานะออดิท..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs font-bold"
          />
        </div>
        <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filteredList.map((p) => {
            const pSt = FLAG_STYLE[p.auditFlag] || FLAG_STYLE.NORMAL_CONSISTENT;
            const isSel = p.student_id === active.student_id;
            return (
              <button
                key={p.student_id}
                type="button"
                onClick={() => onSelectStudent(p.student_id)}
                className={`w-full py-2 px-2.5 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                  isSel ? 'bg-indigo-50 dark:bg-indigo-950/50 ring-2 ring-indigo-500' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                    {p.full_name}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] text-slate-500 font-bold">
                      {formatGrade(p.grade_level, p.room_number)}
                    </span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${pSt.badge}`}>
                      {p.auditBadge}
                    </span>
                  </div>
                </div>
                <div className="font-mono font-black text-xs text-right shrink-0">
                  {p.month_total.toLocaleString('th-TH')}฿
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Individual Student Profile & Charts */}
      <div className="lg:col-span-8 space-y-4">
        <div className={`rounded-[24px] border-2 ${st.border} ${st.bg} p-4 space-y-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black ${st.badge}`}>
                ผลออดิท: {active.auditBadge}
              </span>
              <h3 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                {active.full_name}
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                ชั้น {formatGrade(active.grade_level, active.room_number)} · เลขที่ {active.student_number} · รหัส {active.student_code} · {active.level_group_label}
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                {active.cumulative_total.toLocaleString('th-TH')} ฿
              </div>
              <div className="text-[10.5px] font-bold text-slate-500">
                ยอดเงินออมสะสมสุทธิ (ยกมา {active.carry_forward.toLocaleString('th-TH')} ฿)
              </div>
            </div>
          </div>
          <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{active.auditHeadline}</div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300">{active.auditDetail}</div>
          <div className="text-[11px] font-bold text-indigo-800 dark:text-indigo-200 bg-white/80 dark:bg-slate-900/80 rounded-xl px-3 py-2 border border-indigo-100 dark:border-indigo-900">
            🧭 คำแนะนำสำหรับครูประจำชั้น: {active.teacherAction}
          </div>
        </div>

        {/* Individual KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-[10px] font-bold text-slate-500">ยอดเดือนนี้</div>
            <div className="text-lg font-black text-indigo-700 dark:text-indigo-300">
              {active.month_total.toLocaleString('th-TH')} ฿
            </div>
            <div className="text-[10px] text-slate-400">เฉลี่ยห้อง {active.class_avg_monthly} ฿</div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-[10px] font-bold text-slate-500">ความสม่ำเสมอ</div>
            <div className="text-lg font-black text-emerald-600">{active.consistency_pct}%</div>
            <div className="text-[10px] text-slate-400">
              ฝาก {active.saving_days}/{active.expected_days} วัน
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-[10px] font-bold text-slate-500">ฝากสูงสุดต่อวัน</div>
            <div className="text-lg font-black text-violet-600">
              {active.max_single_deposit.toLocaleString('th-TH')} ฿
            </div>
            <div className="text-[10px] text-slate-400">เฉลี่ยห้อง {active.class_avg_single} ฿/ครั้ง</div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-[10px] font-bold text-slate-500">เทียบเดือนก่อน</div>
            <div
              className={`text-lg font-black inline-flex items-center gap-1 ${
                active.mom_change_pct >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {active.mom_change_pct >= 0 ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <TrendingDown className="w-4 h-4" />
              )}
              {active.mom_change_pct > 0 ? `+${active.mom_change_pct}%` : `${active.mom_change_pct}%`}
            </div>
            <div className="text-[10px] text-slate-400">
              เดือนก่อน {active.prev_month_total.toLocaleString('th-TH')} ฿
            </div>
          </div>
        </div>

        {/* Individual Chart (Daily / Weekly / Monthly) */}
        <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="font-black text-xs text-slate-800 dark:text-white">
              กราฟพฤติกรรมการออมเงินของ {active.full_name}
            </div>
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'daily', label: 'รายวัน (1–31)' },
                  { id: 'weekly', label: 'รายสัปดาห์' },
                  { id: 'monthly', label: 'รายเดือน' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPeriodTab(t.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-black cursor-pointer ${
                    periodTab === t.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={
                  periodTab === 'daily'
                    ? active.dailySeries
                    : periodTab === 'weekly'
                    ? active.weeklySeries
                    : active.monthlySeries
                }
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey={periodTab === 'weekly' ? 'week' : 'label'}
                  tick={{ fontSize: 10 }}
                />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => [`${v.toLocaleString('th-TH')} บาท`, 'ยอดฝาก']} />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                  {(periodTab === 'daily'
                    ? active.dailySeries
                    : periodTab === 'weekly'
                    ? active.weeklySeries
                    : active.monthlySeries
                  ).map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        periodTab === 'daily' &&
                        active.class_avg_single > 0 &&
                        entry.amount >= active.class_avg_single * 2
                          ? '#7c3aed'
                          : '#10b981'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

// 4. MULTI-HOMEROOM TEACHER MANAGER (ตั้งค่าครูประจำชั้น รองรับครูหลายคน/ชั้น)
export const MultiHomeroomTeachersPanel: React.FC<{
  assignments: ClassHomeroomAssignmentDto[];
  isSuperAdmin: boolean;
  onSaved?: (msg: string) => void;
}> = ({ assignments, isSuperAdmin, onSaved }) => {
  const qc = useQueryClient();
  const { formatGrade } = useSiteSettings();
  const [selectedKey, setSelectedKey] = useState(
    assignments[0] ? `${assignments[0].grade_level}__${assignments[0].room_number}` : 'ป.4__1'
  );
  const current = useMemo(() => {
    const [g, r] = selectedKey.split('__');
    return (
      assignments.find((a) => a.grade_level === g && a.room_number === r) || {
        grade_level: g || 'ป.4',
        room_number: r || '1',
        teachers: [{ id: 'hrt-1', fullName: '', position: 'ครูประจำชั้น', isPrimary: true }],
        updated_at: '',
      }
    );
  }, [assignments, selectedKey]);

  const [draftTeachers, setDraftTeachers] = useState<HomeroomTeacherDto[]>(current.teachers);

  React.useEffect(() => {
    setDraftTeachers(current.teachers.length > 0 ? current.teachers : [
      { id: `hrt-${Date.now()}`, fullName: '', position: 'ครูประจำชั้น', isPrimary: true },
    ]);
  }, [selectedKey, current.updated_at]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest('/school-savings/homerooms', {
        method: 'PUT',
        body: JSON.stringify({
          grade_level: current.grade_level,
          room_number: current.room_number,
          teachers: draftTeachers,
        }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['school-savings-dashboard'] });
      await qc.invalidateQueries({ queryKey: ['school-savings-monthly'] });
      onSaved?.(`บันทึกรายชื่อครูประจำชั้น ${formatGrade(current.grade_level, current.room_number)} เรียบร้อย (ซิงค์เข้าแบบฟอร์ม A4 แล้ว)`);
    },
  });

  return (
    <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            จัดการครูประจำชั้นตามรายชั้น (รองรับครูประจำชั้นหลายคนต่อ 1 ชั้น)
          </h3>
          <p className="text-[11px] text-slate-500">
            {isSuperAdmin
              ? 'สิทธิ์ Super Admin: กำหนดครูประจำชั้นได้ครบทุกชั้น (อ.2–ม.3) · ชื่อครูทุกคนจะแสดงอัตโนมัติในช่องลงชื่อท้ายแบบฟอร์ม A4 แนวนอน'
              : 'สิทธิ์ครูประจำชั้น: จัดการได้เฉพาะช่วงชั้นที่รับผิดชอบเท่านั้น'}
          </p>
        </div>
        <select
          value={selectedKey}
          onChange={(e) => setSelectedKey(e.target.value)}
          className="rounded-xl border-2 border-emerald-300 bg-emerald-50 dark:bg-slate-950 px-3 py-1.5 font-black text-xs"
        >
          {assignments.map((a) => (
            <option key={`${a.grade_level}__${a.room_number}`} value={`${a.grade_level}__${a.room_number}`}>
              ชั้น {formatGrade(a.grade_level, a.room_number)} ({a.teachers.filter((t) => t.fullName.trim()).length} ท่าน)
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        {draftTeachers.map((t, idx) => (
          <div
            key={t.id}
            className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
          >
            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-black text-[10px]">
              คนที่ {idx + 1}
            </span>
            <input
              value={t.fullName}
              onChange={(e) => {
                const next = [...draftTeachers];
                next[idx] = { ...next[idx], fullName: e.target.value };
                setDraftTeachers(next);
              }}
              placeholder="เว้นว่างหากต้องการให้พิมพ์เส้นประ (........................)"
              className="flex-1 min-w-[220px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold text-xs"
            />
            <input
              value={t.position}
              onChange={(e) => {
                const next = [...draftTeachers];
                next[idx] = { ...next[idx], position: e.target.value };
                setDraftTeachers(next);
              }}
              placeholder="ตำแหน่ง เช่น ครูประจำชั้น / ครูประจำชั้นร่วม"
              className="w-44 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            {draftTeachers.length > 1 && (
              <button
                type="button"
                onClick={() => setDraftTeachers(draftTeachers.filter((_, i) => i !== idx))}
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                title="ลบครูท่านนี้"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() =>
            setDraftTeachers([
              ...draftTeachers,
              {
                id: `hrt-${Date.now().toString(36)}`,
                fullName: '',
                position: 'ครูประจำชั้นร่วม',
                isPrimary: false,
              },
            ])
          }
          className="px-3.5 py-2 rounded-full border border-indigo-300 bg-indigo-50 text-indigo-800 font-black text-xs inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> เพิ่มครูประจำชั้นร่วม (อีก 1 ท่าน)
        </button>
        <button
          type="button"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
          className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
        >
          <Save className="w-3.5 h-3.5" /> บันทึกครูประจำชั้น {formatGrade(current.grade_level, current.room_number)}
        </button>
      </div>

      {/* Quick overview grid of all allowed classes */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        {assignments.map((a) => {
          const named = a.teachers.filter((t) => t.fullName.trim());
          return (
            <button
              key={`${a.grade_level}-${a.room_number}`}
              type="button"
              onClick={() => setSelectedKey(`${a.grade_level}__${a.room_number}`)}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-400 transition cursor-pointer"
            >
              <div className="font-black text-xs text-slate-900 dark:text-white flex items-center gap-1">
                <Users className="w-3 h-3 text-emerald-600" /> ชั้น {formatGrade(a.grade_level, a.room_number)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                {named.length > 0 ? named.map((t) => t.fullName).join(', ') : '(ยังไม่ระบุชื่อ — พิมพ์เส้นประ)'}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
