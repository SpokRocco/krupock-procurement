import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Radar as RadarIcon,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { apiRequest } from '../../lib/apiClient';

export interface SpiderStudentPreviewDto {
  student_id: string;
  student_number: number;
  full_name: string;
  grade_level: string;
  room_number: string;
  month_total: number;
  consistency_pct: number;
  metric_label: string;
}

export interface SpiderWebAnalysisDto {
  highGroupCount: number;
  lowRiskGroupCount: number;
  highGroupStudents?: SpiderStudentPreviewDto[];
  lowRiskGroupStudents?: SpiderStudentPreviewDto[];
  cohortAxes: Array<{
    axis: string;
    highGroup: number;
    averageAll: number;
    lowRiskGroup: number;
  }>;
  problemAxes: Array<{
    key?: string;
    axis: string;
    severityPct: number;
    count: number;
    students?: SpiderStudentPreviewDto[];
  }>;
}

export interface SavingsArchiveItemDto {
  id: string;
  share_token: string;
  report_code: string;
  report_kind:
    | 'MONTHLY_BOOK'
    | 'FULL_BOUND_BOOK'
    | 'COMPARISON_OVERVIEW_A4_L'
    | 'INFOGRAPHIC_PORTRAIT_A4_P';
  title_th: string;
  grade_level: string;
  start_month_key: string;
  end_month_key: string;
  term_range_label: string;
  summary_snapshot: {
    scopeTitle: string;
    totalStudents: number;
    activeSavers: number;
    participationPct: number;
    totalDeposit: number;
    cumulativeTotal: number;
    isBalanced: boolean;
    autoStrengths: string[];
  };
  created_by: string;
  created_at: string;
}

const KIND_LABELS: Record<string, { label: string; cls: string }> = {
  MONTHLY_BOOK: { label: 'รายเดือน A4 แนวนอน', cls: 'bg-emerald-100 text-emerald-800' },
  FULL_BOUND_BOOK: { label: 'รูปเล่ม + ปก A4', cls: 'bg-amber-100 text-amber-900' },
  COMPARISON_OVERVIEW_A4_L: { label: 'เปรียบเทียบภาพรวม A4 แนวนอน', cls: 'bg-indigo-100 text-indigo-800' },
  INFOGRAPHIC_PORTRAIT_A4_P: { label: 'อินโฟกราฟิก A4 แนวตั้ง', cls: 'bg-fuchsia-100 text-fuchsia-800' },
};

// Reusable QR + Social Share Modal for any archived savings report/infographic
export const SavingsQrShareModal: React.FC<{
  open: boolean;
  onClose: () => void;
  shareToken: string;
  titleTh: string;
  reportCode: string;
  onToast?: (msg: string) => void;
}> = ({ open, onClose, shareToken, titleTh, reportCode, onToast }) => {
  const [qrUrl, setQrUrl] = useState('');
  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/share/savings/${shareToken}`
      : `https://krupock-procurement.vercel.app/share/savings/${shareToken}`;

  useEffect(() => {
    if (!open || !shareToken) return;
    QRCode.toDataURL(publicUrl, { width: 280, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [open, shareToken, publicUrl]);

  if (!open) return null;

  const shareText = `${titleTh} (${reportCode}) · โรงเรียนบ้านหาดเค็ด`;
  const lineUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(publicUrl)}&text=${encodeURIComponent(shareText)}`;
  const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicUrl)}`;
  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(publicUrl)}`;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-2xl text-center text-xs"
      >
        <div className="flex items-center justify-between text-left">
          <div>
            <span className="px-2 py-0.5 rounded-full bg-fuchsia-100 text-fuchsia-800 font-black text-[10px]">
              {reportCode}
            </span>
            <h3 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
              แชร์อินโฟกราฟิกผ่าน QR Code &amp; โซเชียลมีเดีย
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-fuchsia-50 border-2 border-dashed border-indigo-200 p-4 flex flex-col items-center gap-2">
          {qrUrl && (
            <img
              src={qrUrl}
              alt="QR Code อินโฟกราฟิกออมเงิน"
              className="w-48 h-48 rounded-2xl bg-white p-2 shadow-md border border-slate-200"
            />
          )}
          <div className="font-bold text-slate-800">{titleTh}</div>
          <div className="text-[10.5px] font-mono bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 break-all w-full text-slate-600">
            {publicUrl}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(publicUrl);
              onToast?.('คัดลอกลิงก์แชร์อินโฟกราฟิกเรียบร้อย!');
            }}
            className="py-2 rounded-xl bg-slate-900 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์
          </button>
          <button
            type="button"
            onClick={() => {
              if (!qrUrl) return;
              const a = document.createElement('a');
              a.href = qrUrl;
              a.download = `QR_Savings_${reportCode}.png`;
              a.click();
              onToast?.('ดาวน์โหลดรูป QR Code (.PNG) แล้ว!');
            }}
            className="py-2 rounded-xl bg-emerald-600 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> โหลด QR (.PNG)
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10.5px] font-bold text-slate-500">แชร์ไปยังโซเชียลมีเดียอัตโนมัติ</div>
          <div className="grid grid-cols-3 gap-2">
            <a
              href={lineUrl}
              target="_blank"
              rel="noreferrer"
              className="py-2 rounded-xl bg-[#06C755] hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1"
            >
              LINE
            </a>
            <a
              href={fbUrl}
              target="_blank"
              rel="noreferrer"
              className="py-2 rounded-xl bg-[#1877F2] hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1"
            >
              Facebook
            </a>
            <a
              href={xUrl}
              target="_blank"
              rel="noreferrer"
              className="py-2 rounded-xl bg-slate-800 hover:brightness-110 text-white font-black inline-flex items-center justify-center gap-1"
            >
              X / Share
            </a>
          </div>
          <div className="flex gap-2 pt-1">
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                onClick={() => {
                  void navigator.share({ title: titleTh, text: shareText, url: publicUrl }).catch(() => {});
                }}
                className="flex-1 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-800 font-black inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" /> แชร์ผ่านแอปในเครื่อง
              </button>
            )}
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white font-black inline-flex items-center justify-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" /> เปิดดูหน้าสาธารณะ
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

// 1. SPIDER WEB (RADAR CHART) ANALYSIS PANEL
export const SavingsSpiderWebView: React.FC<{
  spider: SpiderWebAnalysisDto;
  autoStrengths: string[];
  scopeTitle: string;
  onOpenPortraitInfographic: () => void;
  onQuickShareInfographic: () => void;
  isSharingBusy?: boolean;
}> = ({
  spider,
  autoStrengths,
  scopeTitle,
  onOpenPortraitInfographic,
  onQuickShareInfographic,
  isSharingBusy,
}) => {
  const [selectedCohortGroup, setSelectedCohortGroup] = useState<'high' | 'low' | null>(null);
  const [selectedProblemKey, setSelectedProblemKey] = useState<string | null>(null);
  const highStudents = spider.highGroupStudents || [];
  const lowStudents = spider.lowRiskGroupStudents || [];
  const activeProblemAxis = spider.problemAxes.find(
    (p) => (p.key || p.axis) === selectedProblemKey
  );

  return (
    <div className="space-y-4">
      <div className="rounded-[24px] bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-700 text-white p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
            <RadarIcon className="w-5 h-5 text-amber-300" />
            Spider Web วิเคราะห์พฤติกรรมการออมเงิน &amp; ปัญหาออดิท ({scopeTitle})
          </h3>
          <p className="text-[11px] text-white/90">
            เปรียบเทียบเห็นภาพทันทีระหว่าง <b>กลุ่มฝากเยอะ ({spider.highGroupCount} คน)</b> · <b>ค่าเฉลี่ยรวม</b> · <b>กลุ่มฝากน้อย/เสี่ยงขาดฝาก ({spider.lowRiskGroupCount} คน)</b> และมิติปัญหาทั้ง 6 ด้าน
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenPortraitInfographic}
            className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow"
          >
            <Sparkles className="w-3.5 h-3.5" /> พิมพ์อินโฟกราฟิก A4 แนวตั้ง
          </button>
          <button
            type="button"
            disabled={isSharingBusy}
            onClick={onQuickShareInfographic}
            className="px-3.5 py-1.5 rounded-full bg-white text-emerald-800 hover:bg-emerald-50 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow disabled:opacity-60"
          >
            <QrCode className="w-3.5 h-3.5" /> {isSharingBusy ? 'กำลังสร้างลิงก์...' : 'แชร์ QR / LINE / FB'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Radar 1: High vs Average vs Low/Risk Cohort Comparison */}
        <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2">
          <div className="font-black text-sm text-slate-900 dark:text-white">
            1. เปรียบเทียบกลุ่มฝากเยอะ vs ค่าเฉลี่ย vs กลุ่มฝากน้อย/เสี่ยง (คะแนน 0–100)
          </div>
          <div className="text-[11px] text-slate-500">
            ยิ่งพื้นที่ใยแมงมุมกว้างและสมดุล แสดงถึงวินัยการออมและความมั่นคงทางการเงินสูง
          </div>
          <div className="w-full h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={spider.cohortAxes}>
                <PolarGrid stroke="#cbd5e1" />
                <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fontWeight: 700, fill: '#334155' }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9.5 }} />
                <Radar
                  name={`กลุ่มฝากเยอะ (${spider.highGroupCount} คน)`}
                  dataKey="highGroup"
                  stroke="#059669"
                  fill="#10b981"
                  fillOpacity={0.35}
                  strokeWidth={2.5}
                />
                <Radar
                  name="ค่าเฉลี่ยรวม"
                  dataKey="averageAll"
                  stroke="#d97706"
                  fill="#f59e0b"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
                <Radar
                  name={`กลุ่มฝากน้อย/เสี่ยง (${spider.lowRiskGroupCount} คน)`}
                  dataKey="lowRiskGroup"
                  stroke="#e11d48"
                  fill="#f43f5e"
                  fillOpacity={0.28}
                  strokeWidth={2.2}
                />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload as SpiderWebAnalysisDto['cohortAxes'][number] | undefined;
                    if (!row) return null;
                    return (
                      <div className="rounded-2xl bg-white/98 dark:bg-slate-900/98 border-2 border-emerald-200 dark:border-emerald-800 shadow-xl p-3 max-w-[290px] text-[11px] space-y-1.5">
                        <div className="font-black text-slate-900 dark:text-white border-b border-slate-100 pb-1">
                          🕸️ มิติ: {row.axis}
                        </div>
                        <div className="text-emerald-700 font-black">
                          • กลุ่มฝากเยอะ: {row.highGroup} คะแนน ({highStudents.length} คน)
                        </div>
                        {highStudents.slice(0, 3).map((s) => (
                          <div key={s.student_id} className="text-[10.5px] text-slate-600 truncate pl-2">
                            - {s.full_name} ({s.grade_level}) · {s.month_total.toLocaleString('th-TH')} บ.
                          </div>
                        ))}
                        <div className="text-rose-700 font-black pt-0.5">
                          • กลุ่มฝากน้อย/เสี่ยง: {row.lowRiskGroup} คะแนน ({lowStudents.length} คน)
                        </div>
                        {lowStudents.slice(0, 3).map((s) => (
                          <div key={s.student_id} className="text-[10.5px] text-slate-600 truncate pl-2">
                            - {s.full_name} ({s.grade_level}) · {s.month_total.toLocaleString('th-TH')} บ.
                          </div>
                        ))}
                        <div className="text-[10px] font-bold text-indigo-600 pt-1 border-t border-slate-100">
                          คลิกปุ่มกลุ่มด้านล่างเพื่อดูรายชื่อนักเรียนทั้งหมด
                        </div>
                      </div>
                    );
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          {/* Clickable Cohort Group Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              data-testid="savings-spider-cohort-high-btn"
              onClick={() => setSelectedCohortGroup(selectedCohortGroup === 'high' ? null : 'high')}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black cursor-pointer transition ${
                selectedCohortGroup === 'high'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              ดูรายชื่อกลุ่มฝากเยอะ ({highStudents.length} คน)
            </button>
            <button
              type="button"
              data-testid="savings-spider-cohort-low-btn"
              onClick={() => setSelectedCohortGroup(selectedCohortGroup === 'low' ? null : 'low')}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black cursor-pointer transition ${
                selectedCohortGroup === 'low'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
              }`}
            >
              ดูรายชื่อกลุ่มฝากน้อย/เสี่ยง ({lowStudents.length} คน)
            </button>
          </div>
          {selectedCohortGroup && (
            <div
              data-testid="savings-spider-cohort-list"
              className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5 max-h-44 overflow-y-auto"
            >
              <div className="font-black text-[11px] text-slate-800 dark:text-slate-200">
                {selectedCohortGroup === 'high'
                  ? `รายชื่อนักเรียนกลุ่มฝากเยอะ (${highStudents.length} คน)`
                  : `รายชื่อนักเรียนกลุ่มฝากน้อย / เสี่ยงขาดฝาก (${lowStudents.length} คน)`}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {(selectedCohortGroup === 'high' ? highStudents : lowStudents).map((s) => (
                  <div
                    key={s.student_id}
                    className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-[10.5px] flex items-center justify-between gap-2"
                  >
                    <span className="font-bold truncate">
                      {s.full_name} ({s.grade_level})
                    </span>
                    <span className="font-black text-emerald-700 shrink-0">
                      {s.month_total.toLocaleString('th-TH')} บ.
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Radar 2: Financial Anomaly / Problem Dimensions */}
        <div className="rounded-[24px] border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2">
          <div className="font-black text-sm text-rose-800 dark:text-rose-300">
            2. แผนภูมิใยแมงมุมวิเคราะห์มิติปัญหา &amp; ความผิดปกติในการฝากเงิน
          </div>
          <div className="text-[11px] text-slate-500">
            ชี้จุดที่ครูควรเข้าไปดูแลเป็นลำดับแรก — ชี้เมาส์หรือคลิกแต่ละด้านเพื่อดูรายชื่อนักเรียนในกลุ่มปัญหาได้ทันที
          </div>
          <div className="w-full h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart
                data={spider.problemAxes}
                onClick={(state: unknown) => {
                  const s = state as { activeLabel?: string } | null;
                  if (s?.activeLabel) {
                    const hit = spider.problemAxes.find((p) => p.axis === s.activeLabel);
                    if (hit) setSelectedProblemKey(hit.key || hit.axis);
                  }
                }}
              >
                <PolarGrid stroke="#fecdd3" />
                <PolarAngleAxis dataKey="axis" tick={{ fontSize: 10.5, fontWeight: 700, fill: '#881337' }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9.5 }} />
                <Radar
                  name="ดัชนีปัญหา/ความเสี่ยง (%)"
                  dataKey="severityPct"
                  stroke="#7c3aed"
                  fill="#a855f7"
                  fillOpacity={0.38}
                  strokeWidth={2.5}
                />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload as SpiderWebAnalysisDto['problemAxes'][number] | undefined;
                    if (!row) return null;
                    const stus = row.students || [];
                    return (
                      <div className="rounded-2xl bg-white/98 dark:bg-slate-900/98 border-2 border-rose-200 dark:border-rose-800 shadow-xl p-3 max-w-[290px] text-[11px] space-y-1">
                        <div className="font-black text-rose-800 dark:text-rose-200">
                          ⚠️ {row.axis}: {row.severityPct}% ({row.count} รายการ)
                        </div>
                        {stus.length === 0 ? (
                          <div className="text-emerald-700 font-bold">ไม่พบนักเรียนในกลุ่มปัญหานี้</div>
                        ) : (
                          <>
                            {stus.slice(0, 5).map((s) => (
                              <div key={s.student_id} className="text-[10.5px] text-slate-700 truncate">
                                • {s.full_name} ({s.grade_level}) · {s.metric_label}
                              </div>
                            ))}
                            {stus.length > 5 && (
                              <div className="text-[10px] font-bold text-violet-700">
                                + อีก {stus.length - 5} คน (คลิกด้านล่างเพื่อดูครบ)
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          {/* Clickable Problem Dimension Pills */}
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-rose-100 dark:border-slate-800">
            {spider.problemAxes.map((p) => {
              const k = p.key || p.axis;
              const active = selectedProblemKey === k;
              const cnt = p.students?.length ?? p.count;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSelectedProblemKey(active ? null : k)}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-black cursor-pointer transition ${
                    active
                      ? 'bg-violet-700 text-white shadow-xs'
                      : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                  }`}
                >
                  {p.axis} ({cnt})
                </button>
              );
            })}
          </div>
          {activeProblemAxis && (
            <div className="rounded-xl bg-rose-50/60 dark:bg-slate-950 border border-rose-200 dark:border-rose-900 p-2.5 space-y-1.5 max-h-44 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="font-black text-[11px] text-rose-900 dark:text-rose-200">
                  รายชื่อนักเรียนในด้าน “{activeProblemAxis.axis}” ({activeProblemAxis.students?.length || 0} คน)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedProblemKey(null)}
                  className="text-[10.5px] font-bold text-slate-500 hover:text-rose-700 cursor-pointer"
                >
                  ปิด
                </button>
              </div>
              {(activeProblemAxis.students || []).length === 0 ? (
                <div className="text-[11px] text-emerald-700 font-bold py-2 text-center">
                  ไม่พบนักเรียนในกลุ่มปัญหานี้
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {(activeProblemAxis.students || []).map((s) => (
                    <div
                      key={s.student_id}
                      className="rounded-lg bg-white dark:bg-slate-900 border border-rose-200/70 px-2.5 py-1.5 text-[10.5px] flex items-center justify-between gap-2"
                    >
                      <span className="font-bold truncate">
                        {s.full_name} ({s.grade_level})
                      </span>
                      <span className="font-black text-rose-700 shrink-0">{s.metric_label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Auto-Synthesized Cover Strengths */}
      {autoStrengths.length > 0 && (
        <div className="rounded-[24px] border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 space-y-2">
          <div className="font-black text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            จุดเด่นจากการวิเคราะห์ฐานข้อมูล (พร้อมดึงขึ้นหน้าปกสมุดออมเงิน A4 และอินโฟกราฟิกอัตโนมัติ)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {autoStrengths.map((txt, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-emerald-200/80 dark:border-emerald-800 px-3 py-2 text-[11.5px] font-bold text-slate-800 dark:text-slate-100"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{txt}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// 2. SAVED REPORT ARCHIVES DB PANEL
export const SavingsReportArchivesView: React.FC<{
  onOpenStudio: () => void;
  onToast?: (msg: string) => void;
}> = ({ onOpenStudio, onToast }) => {
  const qc = useQueryClient();
  const [shareItem, setShareItem] = useState<SavingsArchiveItemDto | null>(null);

  const archQuery = useQuery({
    queryKey: ['school-savings-archives'],
    queryFn: () => apiRequest<{ ok: boolean; items: SavingsArchiveItemDto[] }>('/school-savings/archives'),
  });

  const delMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/school-savings/archives/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['school-savings-archives'] });
      onToast?.('ลบรีพอร์ตออกจากฐานข้อมูลแล้ว');
    },
  });

  const items = archQuery.data?.items || [];

  return (
    <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-600" />
            คลังรีพอร์ตและรูปเล่มการออมเงินที่บันทึกในฐานข้อมูล ({items.length} ฉบับ)
          </h3>
          <p className="text-[11px] text-slate-500">
            เก็บประวัติทั้งแบบรายเดือน, รูปเล่มพร้อมปก, รายงานเปรียบเทียบภาพรวม และอินโฟกราฟิก A4 แนวตั้ง พร้อมลิงก์ QR Code แชร์โซเชียลได้ตลอดเวลา
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Sparkles className="w-3.5 h-3.5" /> + สร้างและบันทึกรูปเล่ม / อินโฟกราฟิกใหม่
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-slate-500 space-y-2">
          <BookOpen className="w-8 h-8 mx-auto text-slate-300" />
          <div className="font-bold">ยังไม่มีรูปเล่มหรือรีพอร์ตที่บันทึกไว้ในฐานข้อมูล</div>
          <div className="text-[11px]">
            กดปุ่ม "สร้างและบันทึกรูปเล่ม / อินโฟกราฟิกใหม่" เพื่อออกแบบปกและจัดเก็บลงฐานข้อมูลพร้อมรับ QR Code แชร์ทันที
          </div>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((a) => {
            const meta = KIND_LABELS[a.report_kind] || KIND_LABELS.INFOGRAPHIC_PORTRAIT_A4_P;
            return (
              <div key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 font-mono text-[10.5px] font-black">
                      {a.report_code}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${meta.cls}`}>
                      {meta.label}
                    </span>
                    <span className="font-black text-slate-900 dark:text-white">{a.title_th}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    ช่วง: {a.term_range_label} ({a.start_month_key} – {a.end_month_key}) · ยอดสะสม{' '}
                    <b>{a.summary_snapshot.cumulativeTotal.toLocaleString('th-TH')} ฿</b> · จัดทำโดย {a.created_by} ·{' '}
                    {new Date(a.created_at).toLocaleDateString('th-TH')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShareItem(a)}
                    className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> QR &amp; แชร์โซเชียล
                  </button>
                  <a
                    href={`/share/savings/${a.share_token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 font-bold text-[11px] inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" /> เปิดดู
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`ลบรีพอร์ต ${a.report_code}?`)) delMutation.mutate(a.id);
                    }}
                    className="p-1.5 rounded-full text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {shareItem && (
        <SavingsQrShareModal
          open={Boolean(shareItem)}
          onClose={() => setShareItem(null)}
          shareToken={shareItem.share_token}
          titleTh={shareItem.title_th}
          reportCode={shareItem.report_code}
          onToast={onToast}
        />
      )}
    </div>
  );
};
