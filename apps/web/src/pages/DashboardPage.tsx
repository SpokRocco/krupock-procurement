import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BRAND_CREATOR_INFO, PILLAR_METADATA, ROLE_METADATA } from '@obec/shared';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  History,
  Lightbulb,
  PackageCheck,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import { TeacherWelcomePopupModal } from '../components/TeacherPopupHub';
import { ExecutiveAnalyticsReportStudioModal } from '../components/ExecutiveAnalyticsReportStudioModal';

interface DashboardSummaryDto {
  ok: boolean;
  academicYearId: string;
  settings: {
    brandName: string;
    schoolName: string;
    creatorName: string;
    directorName: string;
  };
  kpis: {
    classroom: {
      attendancePct: number;
      presentCount: number;
      totalStudents: number;
      atRiskStudents: number;
    };
    innovation: {
      activeProjects: number;
      publishedShowcaseCount: number;
      totalAwards: number;
    };
    procurement: {
      pendingApprovals: number;
      totalAssets: number;
      totalAssetValue: number;
      overdueBorrows: number;
    };
    general: {
      totalProjects: number;
      completionPct: number;
      budgetAllocated: number;
      budgetSpent: number;
    };
  };
  charts: {
    attendanceTrend: Array<{ day: string; presentPct: number; latePct: number }>;
    budgetChart: Array<{ name: string; allocated: number; spent: number }>;
    assetConditionChart: Array<{ name: string; value: number; fill: string }>;
  };
  pendingApprovals: Array<{
    id: string;
    poNumber: string;
    title: string;
    vendorName: string;
    totalAmount: number;
    egpProjectNo: string;
  }>;
  upcomingDuties: Array<{
    id: string;
    code: string;
    pillarTag: string;
    title: string;
    kanbanStatus: string;
    dueDate?: string;
    orderNumber?: string;
  }>;
  latestInnovations: Array<{
    id: string;
    code: string;
    title: string;
    category: string;
    pdcaProgress: number;
    isPublicShowcase: boolean;
    awardsJson: Array<{ title: string }>;
  }>;
  recentAuditLogs: Array<{
    id: string;
    userName: string;
    action: string;
    module: string;
    summary: string;
    createdAt: string;
  }>;
}

export const DashboardPage: React.FC<{ onNavigate: (route: string) => void }> = ({
  onNavigate,
}) => {
  const { user, effectiveRole, academicTerm } = useAuth();
  const qc = useQueryClient();
  const [chartTab, setChartTab] = useState<'attendance' | 'budget' | 'assets'>('attendance');
  const [schoolBand, setSchoolBand] = useState<'ALL' | 'PRIMARY' | 'JUNIOR_HIGH'>('ALL');
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [execReportOpen, setExecReportOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard-summary', academicTerm, effectiveRole],
    queryFn: () =>
      apiRequest<DashboardSummaryDto>(
        `/dashboard/summary?academicYearId=${encodeURIComponent(academicTerm)}`
      ),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/procurement/requests/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'APPROVED',
          comment: 'อนุมัติจากแดชบอร์ด KRUPOCK.COM',
        }),
      }),
    onSuccess: () => {
      setToastMsg('อนุมัติคำขอจัดซื้อเรียบร้อยแล้ว');
      setTimeout(() => setToastMsg(''), 3000);
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const toggleShowcaseMutation = useMutation({
    mutationFn: ({ id, current }: { id: string; current: boolean }) =>
      apiRequest(`/innovations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublicShowcase: !current }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-5">
        <div className="col-span-full h-32 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="xl:col-span-3 md:col-span-3 h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse"
          />
        ))}
        <div className="xl:col-span-8 h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        <div className="xl:col-span-4 h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
        <p className="text-sm font-bold text-rose-600">ไม่สามารถโหลดข้อมูล Dashboard ได้ในขณะนี้</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          ลองโหลดใหม่
        </button>
      </div>
    );
  }

  const isExecutiveOrAdmin =
    effectiveRole === 'EXECUTIVE' || effectiveRole === 'SUPER_ADMIN';
  const budgetPct =
    data.kpis.general.budgetAllocated > 0
      ? Math.min(
          100,
          Math.round((data.kpis.general.budgetSpent / data.kpis.general.budgetAllocated) * 100)
        )
      : 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-5">
      {toastMsg && (
        <div className="col-span-full rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Row 1 — Swiggy-Inspired Vibrant Hero Banner + Folder Tabs (col-span-full) */}
      <section className="col-span-full rounded-[28px] overflow-hidden shadow-md border border-violet-500/20 bg-gradient-to-br from-[#2B064D] via-indigo-900 to-[#581C87] text-white">
        <div className="p-5 sm:p-6 space-y-5">
          {/* Header Greeting + Extended-School Level Switcher */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#FF5200] to-amber-500 text-white text-[11px] font-extrabold shadow-xs">
                  {BRAND_CREATOR_INFO.brandName} · ขยายโอกาส ป.1–ป.6 &amp; ม.1–ม.3
                </span>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${ROLE_METADATA[effectiveRole].pillClass}`}>
                  {ROLE_METADATA[effectiveRole].labelTh}
                </span>
                {!data.settings.directorName && (
                  <span className="px-2.5 py-1 rounded-full bg-white/15 text-white/90 text-[11px] font-medium">
                    ชื่อผู้อำนวยการ: เว้นว่างไว้กรอกภายหลัง
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                สวัสดีค่ะ/ครับ, {user?.fullName || BRAND_CREATOR_INFO.creatorName}
              </h1>
              <p className="text-xs sm:text-sm text-white/80">
                {user?.position || BRAND_CREATOR_INFO.creatorPosition} · {data.settings.schoolName} ({academicTerm})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex bg-white/10 p-1 rounded-full text-[11px] font-bold backdrop-blur-xs">
                {[
                  { id: 'ALL' as const, label: 'ทั้งโรงเรียน (ป.1–ม.3)' },
                  { id: 'PRIMARY' as const, label: 'ประถม ป.1–ป.6' },
                  { id: 'JUNIOR_HIGH' as const, label: 'มัธยม ม.1–ม.3' },
                ].map((lv) => (
                  <button
                    key={lv.id}
                    type="button"
                    onClick={() => setSchoolBand(lv.id)}
                    className={`px-3 py-1.5 rounded-full transition cursor-pointer ${
                      schoolBand === lv.id
                        ? 'bg-white text-slate-950 font-extrabold shadow-2xs'
                        : 'text-white/85 hover:text-white'
                    }`}
                  >
                    {lv.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setExecReportOpen(true)}
                className="px-3.5 py-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> ออกรายงานสถิติ Dashboard / เล่มรวม (A4)
              </button>

              <button
                type="button"
                onClick={() => setGuideModalOpen(true)}
                className="px-3.5 py-2 rounded-full bg-gradient-to-r from-[#FF5200] to-amber-500 hover:brightness-105 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer animate-float-soft"
              >
                <Sparkles className="w-3.5 h-3.5" /> เมนูลัดครู (ป๊อปอัพ)
              </button>
            </div>
          </div>

          {/* 4 Swiggy Folder-Tab Navigation Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                title: 'ธุรการชั้นเรียน ปพ.5',
                badge: schoolBand === 'JUNIOR_HIGH' ? 'ม.1–ม.3' : schoolBand === 'PRIMARY' ? 'ป.1–ป.6' : 'เช็กชื่อวันนี้',
                badgeColor: 'bg-indigo-500 text-white',
                icon: GraduationCap,
                route: '/classroom/attendance',
                activeBorder: 'border-indigo-300/60',
              },
              {
                title: 'นวัตกรรม & น้องลิ้นจี่',
                badge: 'AI & STEM',
                badgeColor: 'bg-violet-500 text-white',
                icon: Lightbulb,
                route: '/innovation/projects',
                activeBorder: 'border-violet-300/60',
              },
              {
                title: 'พัสดุ e-GP & ครุภัณฑ์ หค.',
                badge: '3 ส่วน + Scan',
                badgeColor: 'bg-[#FF5200] text-white',
                icon: PackageCheck,
                route: '/procurement/requests',
                activeBorder: 'border-amber-300/60',
              },
              {
                title: 'งานอื่นๆ & Sony TFP',
                badge: 'สพฐ. 3 ด้าน',
                badgeColor: 'bg-emerald-500 text-white',
                icon: Briefcase,
                route: '/general/projects',
                activeBorder: 'border-emerald-300/60',
              },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.title}
                  type="button"
                  onClick={() => onNavigate(tab.route)}
                  className={`swiggy-folder-tab rounded-b-2xl bg-white/12 hover:bg-white/20 backdrop-blur-md border ${tab.activeBorder} p-3 text-left transition cursor-pointer flex items-center justify-between gap-2 group`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${tab.badgeColor}`}>
                        {tab.badge}
                      </span>
                      <div className="text-xs font-extrabold truncate mt-0.5">{tab.title}</div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-white/70 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* 4 Vibrant Spotlight Pop Cards (Swiggy Deal Strip Style) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {[
              {
                tag: 'ป.1–ป.6 · ม.1–ม.3',
                title: 'เช็กชื่อ & ประเมิน ปพ.5',
                desc: `วันนี้มาเรียน ${data.kpis.classroom.attendancePct}%`,
                icon: CheckSquare,
                gradient: 'from-indigo-500/90 to-blue-600/90',
                route: '/classroom/attendance',
              },
              {
                tag: 'ส่วนที่ 1–2',
                title: 'สแกนสมุดเลข & ใบส่งของ',
                desc: 'TH Sarabun เลขไทย แบ่ง 2 หน้า',
                icon: ScanLine,
                gradient: 'from-[#FF5200]/90 to-amber-500/90',
                route: '/procurement/requests',
              },
              {
                tag: 'ส่วนที่ 3 e-GP',
                title: 'ใบสั่งซื้อ สพฐ. 100%',
                desc: 'วางข้อความเว็บ ปรับเข้าฟอร์มเป๊ะ',
                icon: Wand2,
                gradient: 'from-violet-600/90 to-fuchsia-600/90',
                route: '/procurement/requests',
              },
              {
                tag: 'พร้อมพิมพ์',
                title: 'รายงาน สพฐ. (.DOCX / PDF)',
                desc: 'ครุภัณฑ์ หค. · รายงานเลขรหัส',
                icon: BookOpen,
                gradient: 'from-emerald-500/90 to-teal-600/90',
                route: '/reports',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => onNavigate(card.route)}
                  className={`rounded-2xl bg-gradient-to-br ${card.gradient} p-3.5 text-left border border-white/20 hover:scale-[1.02] transition cursor-pointer shadow-sm`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-white/25 text-white text-[10px] font-extrabold">
                      {card.tag}
                    </span>
                    <Icon className="w-4 h-4 text-white/90" />
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold mt-2">{card.title}</div>
                  <div className="text-[11px] text-white/85 mt-0.5">{card.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <TeacherWelcomePopupModal
        open={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
        onNavigate={onNavigate}
      />

      {/* Row 2 — 4-Pillar KPI Bento Row (4 x xl:col-span-3 md:col-span-3) */}
      {/* 1. Classroom Admin (Indigo) */}
      <button
        type="button"
        onClick={() => onNavigate('/classroom/attendance')}
        className="md:col-span-3 xl:col-span-3 text-left rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs hover:border-indigo-400 transition group cursor-pointer"
      >
        <div className="flex items-center justify-between">
          <span className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </span>
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 transition" />
        </div>
        <div className="mt-3 text-xs font-bold text-indigo-600 dark:text-indigo-400">
          {PILLAR_METADATA.CLASSROOM.titleTh}
        </div>
        <div className="mt-1 flex items-baseline gap-2 tabular-nums">
          <span className="text-3xl font-extrabold">{data.kpis.classroom.attendancePct}%</span>
          <span className="text-xs text-slate-500">
            มาเรียน ({data.kpis.classroom.presentCount}/{data.kpis.classroom.totalStudents})
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px]">
          <span className="text-slate-500">ปพ.5 + เยี่ยมบ้าน SDQ</span>
          {data.kpis.classroom.atRiskStudents > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold tabular-nums">
              เสี่ยง SDQ {data.kpis.classroom.atRiskStudents} คน
            </span>
          )}
        </div>
      </button>

      {/* 2. School Innovation (Violet) */}
      <button
        type="button"
        onClick={() => onNavigate('/innovation/projects')}
        className="md:col-span-3 xl:col-span-3 text-left rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs hover:border-violet-400 transition group cursor-pointer"
      >
        <div className="flex items-center justify-between">
          <span className="w-10 h-10 rounded-xl bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 flex items-center justify-center">
            <Lightbulb className="w-5 h-5" />
          </span>
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-violet-500 transition" />
        </div>
        <div className="mt-3 text-xs font-bold text-violet-600 dark:text-violet-400">
          {PILLAR_METADATA.INNOVATION.titleTh}
        </div>
        <div className="mt-1 flex items-baseline gap-2 tabular-nums">
          <span className="text-3xl font-extrabold">{data.kpis.innovation.activeProjects}</span>
          <span className="text-xs text-slate-500">โครงงาน (รวมน้องลิ้นจี่)</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px]">
          <span className="px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 font-bold tabular-nums">
            Showcase {data.kpis.innovation.publishedShowcaseCount}
          </span>
          <span className="text-slate-500 font-semibold tabular-nums">
            🏆 {data.kpis.innovation.totalAwards} รางวัล
          </span>
        </div>
      </button>

      {/* 3. Procurement & Assets (Amber) */}
      <button
        type="button"
        onClick={() => onNavigate('/procurement/requests')}
        className="md:col-span-3 xl:col-span-3 text-left rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs hover:border-amber-400 transition group cursor-pointer"
      >
        <div className="flex items-center justify-between">
          <span className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center">
            <PackageCheck className="w-5 h-5" />
          </span>
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-amber-500 transition" />
        </div>
        <div className="mt-3 text-xs font-bold text-amber-600 dark:text-amber-400">
          {PILLAR_METADATA.PROCUREMENT.titleTh}
        </div>
        <div className="mt-1 flex items-baseline gap-2 tabular-nums">
          <span className="text-3xl font-extrabold">{data.kpis.procurement.pendingApprovals}</span>
          <span className="text-xs text-slate-500">คำขอรออนุมัติ</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px]">
          <span className="text-slate-500 tabular-nums">
            ครุภัณฑ์ หค. {data.kpis.procurement.totalAssets} รายการ
          </span>
          {data.kpis.procurement.overdueBorrows > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 font-bold tabular-nums">
              ค้างคืน {data.kpis.procurement.overdueBorrows}
            </span>
          )}
        </div>
      </button>

      {/* 4. General Duties & Sony TFP (Emerald) */}
      <button
        type="button"
        onClick={() => onNavigate('/general/projects')}
        className="md:col-span-3 xl:col-span-3 text-left rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs hover:border-emerald-400 transition group cursor-pointer"
      >
        <div className="flex items-center justify-between">
          <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </span>
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-500 transition" />
        </div>
        <div className="mt-3 text-xs font-bold text-emerald-600 dark:text-emerald-400">
          {PILLAR_METADATA.GENERAL.titleTh}
        </div>
        <div className="mt-1 flex items-baseline gap-2 tabular-nums">
          <span className="text-3xl font-extrabold">{data.kpis.general.completionPct}%</span>
          <span className="text-xs text-slate-500">
            โครงการ &amp; Sony TFP ({data.kpis.general.totalProjects})
          </span>
        </div>
        <div className="mt-3 space-y-1">
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            ใช้จ่าย {data.kpis.general.budgetSpent.toLocaleString()} / {data.kpis.general.budgetAllocated.toLocaleString()} ฿
          </div>
        </div>
      </button>

      {/* Row 3 — Analytics (xl:col-span-8) & Role-Aware Action Queue (xl:col-span-4) */}
      <section className="md:col-span-6 xl:col-span-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-extrabold">วิเคราะห์ข้อมูล 4 เสาหลัก</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              แสดงผลแบบเรียลไทม์ตามสิทธิ์และปีการศึกษา
            </p>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
            {[
              { id: 'attendance' as const, label: 'สถิติการมาเรียน' },
              { id: 'budget' as const, label: 'งบประมาณโครงการ' },
              { id: 'assets' as const, label: 'สถานะครุภัณฑ์' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChartTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  chartTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          {chartTab === 'attendance' && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.attendanceTrend}>
                <defs>
                  <linearGradient id="attFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(v: number) => [`${v}%`, 'ร้อยละการมาเรียน']}
                  labelFormatter={(l) => `วัน: ${l}`}
                />
                <Area
                  type="monotone"
                  dataKey="presentPct"
                  stroke="#4F46E5"
                  strokeWidth={2.5}
                  fill="url(#attFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}

          {chartTab === 'budget' && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.budgetChart}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => [`${v.toLocaleString()} บาท`]} />
                <Bar dataKey="allocated" name="งบประมาณจัดสรร" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="spent" name="เบิกจ่ายจริง" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {chartTab === 'assets' && (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.assetConditionChart}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={4}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {data.charts.assetConditionChart.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => [`${v} รายการ`]} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <section className="md:col-span-6 xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs flex flex-col justify-between space-y-4">
        <div>
          <h2 className="text-base font-extrabold flex items-center gap-2">
            {isExecutiveOrAdmin ? (
              <>
                <ShieldCheck className="w-4 h-4 text-amber-600" /> คิวรออนุมัติ (ผู้บริหาร/แอดมิน)
              </>
            ) : (
              <>
                <Clock className="w-4 h-4 text-emerald-600" /> ตารางเวร &amp; งานที่ต้องทำ
              </>
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isExecutiveOrAdmin
              ? 'คำขอจัดซื้อจัดจ้างและโครงการรอพิจารณา'
              : 'รายการปฏิบัติหน้าที่และงานโครงการล่าสุด'}
          </p>
        </div>

        <div className="space-y-2.5 flex-1 overflow-y-auto max-h-64">
          {isExecutiveOrAdmin ? (
            data.pendingApprovals.length > 0 ? (
              data.pendingApprovals.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10.5px] font-mono font-bold text-amber-700 dark:text-amber-300">
                        PO {p.poNumber} · e-GP {p.egpProjectNo}
                      </span>
                      <div className="text-xs font-bold truncate mt-0.5">{p.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{p.vendorName}</div>
                    </div>
                    <div className="text-xs font-extrabold tabular-nums shrink-0">
                      {p.totalAmount.toLocaleString()} ฿
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={approveMutation.isPending}
                      onClick={() => approveMutation.mutate(p.id)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      อนุมัติ
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/procurement/requests')}
                      className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      ดูรายละเอียด
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                ไม่มีคำขอค้างอนุมัติในขณะนี้
              </div>
            )
          ) : (
            data.upcomingDuties.map((d) => (
              <div
                key={d.id}
                onClick={() => onNavigate('/general/projects')}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2 cursor-pointer hover:border-emerald-400 transition"
              >
                <div className="min-w-0">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200">
                    {d.pillarTag}
                  </span>
                  <div className="text-xs font-bold truncate mt-1">{d.title}</div>
                  <div className="text-[11px] text-slate-500">{d.orderNumber || d.dueDate || 'กำลังดำเนินการ'}</div>
                </div>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                  {d.kanbanStatus}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Row 4 — Innovation Highlights (xl:col-span-6) & OBEC Reports + Audit Feed (xl:col-span-6) */}
      <section className="md:col-span-6 xl:col-span-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-600" /> นวัตกรรมล่าสุด (รวม “น้องลิ้นจี่”)
            </h2>
            <p className="text-xs text-slate-500">ติดตามความคืบหน้า PDCA และเปิด Public Showcase</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/showcase')}
            className="text-xs font-bold text-violet-600 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" /> เปิดหน้า Showcase
          </button>
        </div>

        <div className="space-y-3">
          {data.latestInnovations.map((inno) => (
            <div
              key={inno.id}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 hover:border-violet-300 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                  {inno.category === 'NONG_LYCHEE' ? 'ลิ้นจี่' : inno.category}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300">
                      {inno.category}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      PDCA {inno.pdcaProgress}%
                    </span>
                  </div>
                  <div className="text-xs font-extrabold truncate mt-1">{inno.title}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  toggleShowcaseMutation.mutate({
                    id: inno.id,
                    current: inno.isPublicShowcase,
                  })
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 cursor-pointer transition ${
                  inno.isPublicShowcase
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {inno.isPublicShowcase ? 'Showcase: เปิด' : 'Showcase: ปิด'}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="md:col-span-6 xl:col-span-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <Award className="w-4 h-4 text-indigo-600" /> รายงานราชการ สพฐ. &amp; Audit Feed
            </h2>
            <p className="text-xs text-slate-500">เปิดพรีวิว A4 Sarabun หรือส่งออก PDF/Excel ใน 1 คลิก</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/reports')}
            className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
          >
            ศูนย์รายงาน →
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {[
            { code: 'OBEC_MEMO', label: 'บันทึกข้อความ สพฐ.', icon: FileText },
            { code: 'PP5_SUMMARY', label: 'สรุป ปพ.5 รายวิชา', icon: FileSpreadsheet },
            { code: 'ASSET_REGISTER', label: 'ทะเบียนคุมทรัพย์สิน', icon: PackageCheck },
            { code: 'PROJECT_EVAL_3STD', label: 'รายงานโครงการ 3 ด้าน', icon: Award },
          ].map((r) => {
            const Icon = r.icon;
            return (
              <button
                key={r.code}
                type="button"
                onClick={() => onNavigate(`/reports?template=${r.code}`)}
                className="text-left rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 hover:border-indigo-400 bg-slate-50/70 dark:bg-slate-950/50 flex items-center gap-2.5 cursor-pointer transition"
              >
                <Icon className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="text-xs font-bold truncate">{r.label}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Recent Audit Logs Feed */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <History className="w-3.5 h-3.5" /> กิจกรรมล่าสุดในระบบ (Audit Trail)
          </div>
          {data.recentAuditLogs.length === 0 ? (
            <div className="text-xs text-slate-400 py-2">ยังไม่มีประวัติการทำรายการ</div>
          ) : (
            <div className="space-y-1.5 max-h-28 overflow-y-auto">
              {data.recentAuditLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="text-[11px] flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300"
                >
                  <span className="truncate">
                    <strong className="text-slate-900 dark:text-white">{log.action}</strong> · {log.summary}
                  </span>
                  <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                    {new Date(log.createdAt).toLocaleTimeString('th-TH', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <ExecutiveAnalyticsReportStudioModal
        open={execReportOpen}
        onClose={() => setExecReportOpen(false)}
        initialMode="FULL_BOUND_BOOK"
        onToast={(msg) => {
          setToastMsg(msg);
          setTimeout(() => setToastMsg(''), 3500);
        }}
      />
    </div>
  );
};
