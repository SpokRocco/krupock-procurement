import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
  Crown,
  Gift,
  Layers,
  Lock,
  School,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { formatThaiMonthKey } from './HomeroomSetupBar';

interface SavingsDashboardDto {
  ok: boolean;
  accessScope: {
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
  divisions: Array<{ key: string; labelTh: string; grades: string[] }>;
  levelGroups: Array<{ key: string; labelTh: string; grades: string[] }>;
  summary: {
    studentCount: number;
    activeSaversCount: number;
    monthTotal: number;
    cumulativeTotal: number;
    avgPerStudent: number;
  };
  dailySeries: Array<{ day: number; label: string; amount: number; savers: number }>;
  weeklySeries: Array<{ week: string; amount: number; count: number }>;
  top3Savers: Array<{
    student_id: string;
    full_name: string;
    grade_level: string;
    room_number: string;
    month_total: number;
    cumulative_total: number;
    saving_days: number;
  }>;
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
  onOpenInfographicReport: () => void;
}

const BAR_COLORS = ['#FF5200', '#f59e0b', '#10b981', '#0ea5e9', '#6366f1', '#ec4899', '#14b8a6'];

export const SavingsAnalyticsDashboard: React.FC<SavingsAnalyticsDashboardProps> = ({
  monthKey,
  selectedGrade,
  selectedRoom,
  availableClasses,
  onSelectClass,
  onOpenInfographicReport,
}) => {
  const [scope, setScope] = useState<'school' | 'division' | 'level' | 'class'>('school');
  const [division, setDivision] = useState<'EARLY_CHILDHOOD' | 'PRIMARY' | 'SECONDARY'>('PRIMARY');
  const [levelGroup, setLevelGroup] = useState('LOWER_SECONDARY');
  const [chartMode, setChartMode] = useState<'daily' | 'weekly'>('daily');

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
      setSpinHighlightName(`${rand.full_name} (${rand.grade_level}/${rand.room_number})`);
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
                เฉพาะห้อง {selectedGrade}/{selectedRoom}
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
                  ชั้น {c.grade_level}/{c.room_number} ({c.student_count} คน)
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenInfographicReport}
          className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" /> รีพอร์ตอินโฟกราฟิก Top 3 (PDF)
        </button>
      </div>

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
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              จัดอันดับ 3 นักออมดีเด่น ({d?.scopeTitle || '-'}) · {formatThaiMonthKey(monthKey)}
            </h3>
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
                  className={`rounded-2xl bg-gradient-to-br ${styles} p-4 shadow-md flex flex-col justify-between`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black">{medal}</span>
                    <Crown className="w-4 h-4 opacity-80" />
                  </div>
                  <div className="my-2">
                    <div className="font-black text-sm leading-snug">{stu.full_name}</div>
                    <div className="text-[11px] font-bold opacity-85">
                      ชั้น {stu.grade_level}/{stu.room_number} · ออม {stu.saving_days} วัน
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
                    {d.highestSaver.full_name} ({d.highestSaver.grade_level}/{d.highestSaver.room_number})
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
                    {d.lowestSaver.full_name} ({d.lowestSaver.grade_level}/{d.lowestSaver.room_number})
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
                    ชั้น {winner.grade_level}/{winner.room_number} · ออมเดือนนี้{' '}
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
              กราฟเปรียบเทียบยอดฝากเงิน ({chartMode === 'daily' ? 'รายวัน' : 'รายสัปดาห์'})
            </h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setChartMode('daily')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                  chartMode === 'daily'
                    ? 'bg-[#FF5200] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                }`}
              >
                เปรียบเทียบรายวัน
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
                เปรียบเทียบรายสัปดาห์
              </button>
            </div>
          </div>

          <div className="w-full h-[250px]">
            {d && (chartMode === 'daily' ? d.dailySeries.length > 0 : d.weeklySeries.length > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartMode === 'daily' ? d.dailySeries : d.weeklySeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey={chartMode === 'daily' ? 'label' : 'week'}
                    tick={{ fontSize: 10.5, fontWeight: 700, fill: '#475569' }}
                  />
                  <YAxis tick={{ fontSize: 10.5, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val: unknown) => [`${Number(val).toLocaleString('th-TH')} บาท`, 'ยอดฝาก']}
                    contentStyle={{ borderRadius: 12, fontSize: 12, fontWeight: 700 }}
                  />
                  <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
                    {(chartMode === 'daily' ? d.dailySeries : d.weeklySeries).map((_, i) => (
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
    </div>
  );
};
