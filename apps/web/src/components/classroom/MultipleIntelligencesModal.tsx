import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Coins,
  HeartPulse,
  Home,
  Loader2,
  Phone,
  Printer,
  Sparkles,
  Target,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';

export type MiAxisKey =
  | 'linguistic'
  | 'logical'
  | 'spatial'
  | 'musical'
  | 'bodily'
  | 'interpersonal'
  | 'intrapersonal'
  | 'naturalistic';

export interface MiAxisScoreDto {
  key: MiAxisKey;
  labelTh: string;
  labelEn: string;
  shortTh: string;
  score: number;
  levelTh: 'โดดเด่นมาก' | 'จุดแข็งเด่น' | 'พัฒนาได้ดี' | 'ควรส่งเสริมเพิ่ม';
  evidenceTh: string;
  classroomHookTh: string;
  colorHex: string;
}

export interface StudentMiAnalysisDto {
  studentKey: string;
  masterStudentId: string | null;
  studentCode: string;
  fullName: string;
  gradeLevel: string;
  roomNumber: string;
  studentNumber: number;
  gender: 'M' | 'F';
  photoUrl: string | null;
  guardianName: string;
  guardianPhone: string;
  attendance: {
    totalSessions: number;
    presentCount: number;
    lateCount: number;
    sickCount: number;
    personalCount: number;
    absentCount: number;
    maxSubjectAbsentCount: number;
    attendancePct: number;
    msRisk: boolean;
    isCriticalAlert: boolean;
    isWarning: boolean;
    absentDates: string[];
    frequentAbsentWeekdays: string[];
    bySubject: Array<{
      docId: string;
      subjectCode: string;
      subjectName: string;
      gradeLevel: string;
      learningArea: string;
      sessionsCount: number;
      present: number;
      late: number;
      sick: number;
      personal: number;
      absent: number;
      attendancePct: number;
      absentDates: string[];
      scoreTotal: number | null;
    }>;
  };
  signals: {
    academicAvgScore: number | null;
    academicTopSubjects: Array<{ subjectName: string; learningArea: string; score: number }>;
    traitsAvg: number | null;
    rtwLevel: number | null;
    homeVisit: {
      visited: boolean;
      villageName: string;
      livingWith: string;
      travelMode: string;
      incomeBand: string;
      internetAccess: string;
      supportNeeds: string;
      sdqRiskLevel: 'NORMAL' | 'RISK' | 'PROBLEM' | 'UNASSESSED';
      sdqScore: number | null;
      summaryNote: string;
    };
    health: {
      hasRecord: boolean;
      monthKey: string;
      weightKg: number | null;
      heightCm: number | null;
      bmi: number | null;
      wfhStatus: string;
      hfaStatus: string;
      meetsMophStandard: boolean | null;
    };
    savings: {
      depositCount: number;
      totalSavedBaht: number;
    };
  };
  multipleIntelligences: MiAxisScoreDto[];
  topIntelligences: MiAxisScoreDto[];
  riskFactors: string[];
  miActionPlan: Array<{
    intelligenceLabel: string;
    strategyTitle: string;
    concreteActivity: string;
    expectedOutcome: string;
  }>;
  homeroomChecklist: string[];
  executiveSummaryTh: string;
}

/** Pure inline SVG 8-axis Multiple Intelligences Radar Chart (works seamlessly in UI & A4 PDF/Print!) */
export function buildMiRadarSvgMarkup(axes: MiAxisScoreDto[], size = 290): string {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.29;
  const n = axes.length || 8;

  const pointAt = (idx: number, pct: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const rings = [25, 50, 75, 100]
    .map((lvl) => {
      const pts = Array.from({ length: n }, (_, i) => {
        const p = pointAt(i, lvl);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ');
      return `<polygon points="${pts}" fill="${lvl === 100 ? '#f8fafc' : 'none'}" stroke="#cbd5e1" stroke-width="${lvl === 100 ? '1.3' : '0.8'}" stroke-dasharray="${lvl < 100 ? '3,2' : ''}" />`;
    })
    .join('');

  const spokes = axes
    .map((ax, i) => {
      const end = pointAt(i, 100);
      const lbl = pointAt(i, 134);
      const anchor =
        Math.abs(lbl.x - cx) < 12 ? 'middle' : lbl.x > cx ? 'start' : 'end';
      const labelY = lbl.y < cy - maxR * 0.8 ? lbl.y - 6 : lbl.y > cy + maxR * 0.8 ? lbl.y + 4 : lbl.y - 2;
      return (
        `<line x1="${cx}" y1="${cy}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.9" />` +
        `<text x="${lbl.x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${anchor}" font-size="10" font-weight="700" fill="#1e293b">${ax.shortTh}</text>` +
        `<text x="${lbl.x.toFixed(1)}" y="${(labelY + 11).toFixed(1)}" text-anchor="${anchor}" font-size="9.5" font-weight="700" fill="${ax.colorHex}">${ax.score}%</text>`
      );
    })
    .join('');

  const dataPts = axes
    .map((ax, i) => {
      const p = pointAt(i, ax.score);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const dots = axes
    .map((ax, i) => {
      const p = pointAt(i, ax.score);
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="${ax.colorHex}" stroke="#ffffff" stroke-width="1.5" />`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="display:block;margin:0 auto;overflow:visible;">
    ${rings}
    ${spokes}
    <polygon points="${dataPts}" fill="rgba(99, 102, 241, 0.24)" stroke="#4f46e5" stroke-width="2.2" />
    ${dots}
  </svg>`;
}

interface MultipleIntelligencesModalProps {
  open: boolean;
  student: StudentMiAnalysisDto | null;
  academicYear: string;
  semester: string;
  threshold: number;
  onClose: () => void;
  onPrintIndividualA4: (student: StudentMiAnalysisDto) => void;
}

export const MultipleIntelligencesModal: React.FC<MultipleIntelligencesModalProps> = ({
  open,
  student,
  academicYear,
  semester,
  threshold,
  onClose,
  onPrintIndividualA4,
}) => {
  const [aiResult, setAiResult] = useState<{
    studentKey: string;
    mode: 'gemini' | 'rule-based';
    narrativeTh: string;
    weeklyMiniPlan: string[];
  } | null>(null);

  const aiMutation = useMutation({
    mutationFn: (stu: StudentMiAnalysisDto) =>
      apiRequest<{
        ok: boolean;
        mode: 'gemini' | 'rule-based';
        narrativeTh: string;
        weeklyMiniPlan: string[];
      }>('/classroom-attendance/ai-deep-analysis', {
        method: 'POST',
        body: JSON.stringify({
          student_key: stu.studentKey,
          student_code: stu.studentCode,
          full_name: stu.fullName,
          grade_level: stu.gradeLevel,
          academic_year: academicYear,
          semester,
          threshold,
        }),
      }),
    onSuccess: (res, stu) => {
      setAiResult({
        studentKey: stu.studentKey,
        mode: res.mode,
        narrativeTh: res.narrativeTh,
        weeklyMiniPlan: res.weeklyMiniPlan,
      });
    },
  });

  if (!open || !student) return null;

  const activeAi = aiResult && aiResult.studentKey === student.studentKey ? aiResult : null;
  const radarMarkup = buildMiRadarSvgMarkup(student.multipleIntelligences, 300);

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[93vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col animate-popup-spring text-xs"
      >
        {/* Header */}
        <div
          className={`px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            student.attendance.isCriticalAlert
              ? 'bg-gradient-to-r from-rose-600 via-orange-600 to-indigo-700'
              : 'bg-gradient-to-r from-indigo-700 via-violet-700 to-teal-600'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {student.photoUrl ? (
              <img
                src={student.photoUrl}
                alt={student.fullName}
                className="w-12 h-12 rounded-2xl object-cover border-2 border-white/60 shadow-md shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-white/20 border border-white/40 flex items-center justify-center font-black text-lg shrink-0">
                <Brain className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-200">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  วิเคราะห์ผู้เรียนรายบุคคลตามแนวคิดพหุปัญญา 8 ด้าน (Howard Gardner · Multiple Intelligences)
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black truncate">
                {student.fullName} · ชั้น {student.gradeLevel} (เลขที่ {student.studentNumber} · รหัส{' '}
                {student.studentCode})
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPrintIndividualA4(student)}
              className="px-3.5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์รายงาน A4 รายบุคคล
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Alert Banner if > 4 absences */}
          {student.attendance.isCriticalAlert && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black text-sm text-rose-900 dark:text-rose-200">
                    แจ้งเตือนอัตโนมัติ: ขาดเรียนเกิน {threshold} ครั้ง (สะสม{' '}
                    {student.attendance.absentCount} ครั้ง · มาเรียน {student.attendance.attendancePct}%)
                  </div>
                  <p className="text-rose-800/90 dark:text-rose-300 text-[11.5px] mt-0.5">
                    {student.executiveSummaryTh}
                  </p>
                </div>
              </div>
              {student.attendance.msRisk && (
                <span className="px-3 py-1 rounded-full bg-rose-600 text-white font-black text-[11px] shrink-0">
                  เสี่ยงติด มส (&lt;80%)
                </span>
              )}
            </div>
          )}

          {/* Grid: Radar Chart + Cross-Module Reference Signals */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: 8-Axis MI Radar Chart + Top 3 Strengths */}
            <div className="lg:col-span-5 rounded-2xl border border-indigo-200/80 dark:border-slate-700 bg-gradient-to-b from-indigo-50/50 to-white dark:from-slate-800/60 dark:to-slate-900 p-4 space-y-3">
              <div className="font-black text-sm text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                <Brain className="w-4 h-4 text-indigo-600" />
                แผนภูมิใยแมงมุมพหุปัญญา 8 ด้าน
              </div>

              <div
                className="flex items-center justify-center py-1"
                dangerouslySetInnerHTML={{ __html: radarMarkup }}
              />

              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-slate-500 uppercase">
                  จุดแข็งพหุปัญญาเด่น 3 อันดับแรก
                </div>
                {student.topIntelligences.map((mi, idx) => (
                  <div
                    key={mi.key}
                    className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full text-white font-black text-[11px] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: mi.colorHex }}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-black text-slate-900 dark:text-white truncate">
                          {mi.labelTh}
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">{mi.evidenceTh}</div>
                      </div>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded-full text-white font-black text-[11px] shrink-0"
                      style={{ backgroundColor: mi.colorHex }}
                    >
                      {mi.score}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Cross-Module Evidence & Attendance Pattern */}
            <div className="lg:col-span-7 space-y-3">
              {/* Attendance Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-2.5 text-center">
                  <div className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                    มาเรียน
                  </div>
                  <div className="text-lg font-black text-emerald-700 dark:text-emerald-200">
                    {student.attendance.presentCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 p-2.5 text-center">
                  <div className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                    มาสาย
                  </div>
                  <div className="text-lg font-black text-amber-700 dark:text-amber-200">
                    {student.attendance.lateCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900 p-2.5 text-center">
                  <div className="text-[10.5px] font-bold text-purple-700 dark:text-purple-300">
                    ป่วย/ลากิจ
                  </div>
                  <div className="text-lg font-black text-purple-700 dark:text-purple-200">
                    {student.attendance.sickCount + student.attendance.personalCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-2.5 text-center">
                  <div className="text-[10.5px] font-bold text-rose-700 dark:text-rose-300">
                    ขาดเรียน
                  </div>
                  <div className="text-lg font-black text-rose-700 dark:text-rose-200">
                    {student.attendance.absentCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 p-2.5 text-center col-span-2 sm:col-span-1">
                  <div className="text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300">
                    เวลาเรียน
                  </div>
                  <div className="text-lg font-black text-indigo-700 dark:text-indigo-200">
                    {student.attendance.attendancePct}%
                  </div>
                </div>
              </div>

              {/* Real Cross-Module School Context Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1">
                  <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Home className="w-3.5 h-3.5 text-teal-600" /> ข้อมูลเยี่ยมบ้าน &amp; SDQ
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    หมู่บ้าน: <b>{student.signals.homeVisit.villageName}</b>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    SDQ:{' '}
                    <b
                      className={
                        student.signals.homeVisit.sdqRiskLevel === 'PROBLEM'
                          ? 'text-rose-600'
                          : student.signals.homeVisit.sdqRiskLevel === 'RISK'
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }
                    >
                      {student.signals.homeVisit.sdqRiskLevel}
                    </b>
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    พักกับ: {student.signals.homeVisit.livingWith}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1">
                  <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 text-rose-500" /> สุขภาพเกณฑ์ สธ.
                  </div>
                  {student.signals.health.hasRecord ? (
                    <>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        นน. <b>{student.signals.health.weightKg}</b> กก. · สส.{' '}
                        <b>{student.signals.health.heightCm}</b> ซม.
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        BMI <b>{student.signals.health.bmi}</b> ·{' '}
                        {student.signals.health.wfhStatus || 'สมส่วน'}
                      </div>
                    </>
                  ) : (
                    <div className="text-[11px] text-slate-400">ยังไม่มีบันทึกชั่งน้ำหนักล่าสุด</div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1">
                  <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-500" /> วิชาการ &amp; วินัยการออม
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    คะแนนเฉลี่ย ปพ.5:{' '}
                    <b>
                      {student.signals.academicAvgScore !== null
                        ? `${student.signals.academicAvgScore}%`
                        : 'กำลังเก็บข้อมูล'}
                    </b>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    ออมเงิน: <b>{student.signals.savings.totalSavedBaht.toLocaleString()} ฿</b> (
                    {student.signals.savings.depositCount} ครั้ง)
                  </div>
                  {student.guardianPhone && (
                    <div className="text-[10.5px] text-indigo-600 font-bold flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {student.guardianPhone}
                    </div>
                  )}
                </div>
              </div>

              {/* Risk Factors */}
              <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-1.5">
                <div className="font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-amber-600" />
                  ปัจจัยเสี่ยงและข้อสังเกตเชิงระบบ (อ้างอิงข้อมูลจริงในฐานข้อมูล)
                </div>
                <ul className="space-y-1 text-[11.5px] text-amber-950/90 dark:text-amber-200/90 list-disc pl-4">
                  {student.riskFactors.map((rf, i) => (
                    <li key={i}>{rf}</li>
                  ))}
                </ul>
              </div>

              {/* Actionable MI Care Plan */}
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/25 p-3.5 space-y-2">
                <div className="font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  แนวทางพัฒนาเด็กและกระตุ้นการมาเรียนตามจุดแข็งพหุปัญญา
                </div>
                <div className="space-y-2">
                  {student.miActionPlan.map((plan, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/70 dark:border-emerald-900/70 p-2.5"
                    >
                      <div className="font-black text-emerald-800 dark:text-emerald-300 text-[11.5px]">
                        {idx + 1}. {plan.strategyTitle} —{' '}
                        <span className="text-indigo-700 dark:text-indigo-300">
                          {plan.intelligenceLabel}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-slate-700 dark:text-slate-200 mt-0.5">
                        <b>กิจกรรมแนะนำ:</b> {plan.concreteActivity}
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">
                        ผลที่คาดหวัง: {plan.expectedOutcome}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* All 8 Intelligences Table & Homeroom Checklist */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="font-black text-slate-900 dark:text-white">
                รายละเอียดคะแนนพหุปัญญาครบทั้ง 8 ด้าน (Howard Gardner)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {student.multipleIntelligences.map((mi) => (
                  <div
                    key={mi.key}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-[11.5px]" style={{ color: mi.colorHex }}>
                        {mi.labelTh}
                      </span>
                      <span className="font-black text-[11px] text-slate-700 dark:text-slate-200">
                        {mi.score}% ({mi.levelTh})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${mi.score}%`, backgroundColor: mi.colorHex }}
                      />
                    </div>
                    <div className="text-[10.5px] text-slate-500 leading-snug">{mi.evidenceTh}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/25 p-3.5 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  เช็กลิสต์การดูแลช่วยเหลือนักเรียนของครูประจำชั้น
                </div>
                <ul className="space-y-1.5 text-[11.5px] text-slate-700 dark:text-slate-200">
                  {student.homeroomChecklist.map((item, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Optional Gemini AI Deep Synthesis */}
              <div className="pt-2 border-t border-indigo-200/70 dark:border-indigo-900 space-y-2">
                <button
                  type="button"
                  disabled={aiMutation.isPending}
                  onClick={() => aiMutation.mutate(student)}
                  className="w-full py-2 px-4 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {aiMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {aiMutation.isPending
                      ? 'กำลังวิเคราะห์เชิงลึกและสร้างแผน 4 สัปดาห์...'
                      : 'สังเคราะห์แผนดูแล 4 สัปดาห์เชิงลึกด้วย AI (พหุปัญญา)'}
                  </span>
                </button>

                {activeAi && (
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800 p-3 space-y-2">
                    <div className="text-[10.5px] font-black text-violet-700 dark:text-violet-300">
                      ผลสังเคราะห์ ({activeAi.mode === 'gemini' ? 'Gemini AI' : 'Smart MI Engine'})
                    </div>
                    <p className="text-[11.5px] text-slate-700 dark:text-slate-200 whitespace-pre-line">
                      {activeAi.narrativeTh}
                    </p>
                    <div className="space-y-1 pt-1">
                      {activeAi.weeklyMiniPlan.map((w, idx) => (
                        <div
                          key={idx}
                          className="text-[11px] bg-violet-50/70 dark:bg-violet-950/40 rounded-lg px-2.5 py-1.5 text-violet-950 dark:text-violet-200"
                        >
                          {w}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
