import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getObecTermMonthRange } from '@obec/shared';
import {
  Activity,
  BookOpen,
  Database,
  FileDown,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import { apiRequest, downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../../lib/pdfGenerator';
import { formatThaiMonthKey, ThaiMonthYearPicker } from './HomeroomSetupBar';
import {
  buildHealthActivityBookA4Html,
  buildUnifiedHealthBookA4Html,
  type HealthBookActivity,
  type HealthBookMonthSliceDto,
  type HealthCoverThemeKey,
  type HealthCriteriaAnalysisDto,
  type HealthStudioBookKind,
  type UnifiedGrowthStudentRowDto,
  type UnifiedHealthBookSections,
} from './healthBookHtmlBuilders';
import {
  loadSavedReportTemplateConfig,
  ReportTemplateSettingsPanel,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

interface HealthBookDataResponse {
  ok: boolean;
  activity: HealthBookActivity;
  grade_level: string;
  room_number: string;
  start_month: string;
  end_month: string;
  monthCount: number;
  studentCount: number;
  totalActiveDays: number;
  overallCompliancePct: number;
  perfect100StudentsCount: number;
  schoolName: string;
  affiliation: string;
  directorName: string;
  homeroomTeachers: Array<{ id: string; fullName: string; position: string; isPrimary: boolean }>;
  months: HealthBookMonthSliceDto[];
  healthAnalysis: HealthCriteriaAnalysisDto;
}

interface UnifiedHealthBookDataResponse {
  ok: boolean;
  grade_level: string;
  room_number: string;
  start_month: string;
  end_month: string;
  monthCount: number;
  studentCount: number;
  schoolName: string;
  affiliation: string;
  directorName: string;
  homeroomTeachers: Array<{ id: string; fullName: string; position: string; isPrimary: boolean }>;
  milkSummary: { overallCompliancePct: number; totalActiveDays: number; perfect100Count: number };
  brushingSummary: { overallCompliancePct: number; totalActiveDays: number; perfect100Count: number };
  milkMonths: HealthBookMonthSliceDto[];
  brushingMonths: HealthBookMonthSliceDto[];
  growthRows: UnifiedGrowthStudentRowDto[];
  healthAnalysis: HealthCriteriaAnalysisDto;
}

interface HealthActivityBookStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialActivity: HealthStudioBookKind;
  initialMode?: 'monthly' | 'full_bound_book';
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  schoolName: string;
  affiliation: string;
  directorName?: string;
  teacherName?: string;
  homeroomTeachers?: Array<{ id: string; fullName: string; position: string; isPrimary: boolean }>;
  onToast?: (msg: string) => void;
}

export const HealthActivityBookStudioModal: React.FC<HealthActivityBookStudioModalProps> = ({
  open,
  onClose,
  initialActivity,
  initialMode = 'full_bound_book',
  monthKey,
  gradeLevel,
  roomNumber,
  schoolName,
  affiliation,
  directorName = '',
  teacherName = '',
  homeroomTeachers = [],
  onToast,
}) => {
  const qc = useQueryClient();
  const { siteSettings, activeAcademicYear, activeSemester } = useSiteSettings();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [activity, setActivity] = useState<HealthStudioBookKind>(initialActivity);
  const [mode, setMode] = useState<'monthly' | 'full_bound_book'>(initialMode);
  const [pdfBusy, setPdfBusy] = useState(false);

  // Modular section selector for Unified All-In-One Health Book
  const [unifiedSections, setUnifiedSections] = useState<UnifiedHealthBookSections>({
    includeCover: true,
    includeMilk: true,
    includeBrushing: true,
    includeGrowthBmi: true,
    includeHealthAnalysis: true,
    includeIndividualAnalysis: true,
  });

  const initPreset = getObecTermMonthRange(
    activeAcademicYear,
    activeSemester === '1' ? 'TERM_1' : 'TERM_2'
  );
  // Term / Month Range for Full Bound Book (strictly OBEC Academic Year!)
  const [startMonth, setStartMonth] = useState(initPreset.startMonth);
  const [endMonth, setEndMonth] = useState(initPreset.endMonth);
  const [termRangeLabel, setTermRangeLabel] = useState(initPreset.termRangeLabel);
  const [academicYearLabel, setAcademicYearLabel] = useState(initPreset.academicYearLabel);

  // Cover (Default: Official ปพ.5 Double-Border Standard!) & Optional Student Analysis Toggle
  const [coverTheme, setCoverTheme] = useState<HealthCoverThemeKey>('obec_pp5');
  const [showAutoStrengths, setShowAutoStrengths] = useState(true);
  const [includeHealthAnalysis, setIncludeHealthAnalysis] = useState(true);

  const storageKey = `health_book_${activity}`;
  const primaryTeacherName =
    homeroomTeachers.find((t) => t.fullName.trim())?.fullName || teacherName || '';

  const [tpl, setTpl] = useState<ReportTemplateConfig>(() =>
    loadSavedReportTemplateConfig(storageKey, {
      schoolName,
      affiliation,
      teacherName: primaryTeacherName,
      teacherPosition: 'ครูประจำชั้น',
      directorName,
      directorPosition: 'ผู้อำนวยการสถานศึกษา',
      coverTitle:
        initialActivity === 'brushing'
          ? 'สมุดบันทึกการแปรงฟันนักเรียน'
          : 'สมุดบันทึกการดื่มนมโรงเรียน',
      coverSubtitle:
        initialActivity === 'brushing'
          ? 'โครงการส่งเสริมทันตสุขภาพในโรงเรียน · ฝึกวินัยแปรงฟันหลังอาหารกลางวัน สพฐ.'
          : 'โครงการอาหารเสริม (นม) โรงเรียน · ส่งเสริมภาวะโภชนาการสูงดีสมวัย สพฐ.',
    })
  );

  useEffect(() => {
    if (!open) return;
    setActivity(initialActivity);
    setMode(initialMode);
  }, [open, initialActivity, initialMode]);

  // Update cover defaults smoothly when switching between Milk, Brushing, and Unified books
  useEffect(() => {
    setTpl((prev) => ({
      ...prev,
      coverTitle:
        activity === 'unified'
          ? 'แบบรายงานสุขภาพอนามัยและโภชนาการนักเรียนแบบครบวงจร'
          : activity === 'brushing'
          ? 'แบบบันทึกการแปรงฟันนักเรียน'
          : 'แบบบันทึกการดื่มนมโรงเรียน',
      coverSubtitle:
        activity === 'unified'
          ? 'เอกสารธุรการชั้นเรียน · รวมการดื่มนม แปรงฟัน น้ำหนัก-ส่วนสูง (BMI) และวิเคราะห์เกณฑ์ สธ.'
          : activity === 'brushing'
          ? 'เอกสารธุรการชั้นเรียน · โครงการส่งเสริมทันตสุขภาพในโรงเรียน สพฐ.'
          : 'เอกสารธุรการชั้นเรียน · โครงการอาหารเสริม (นม) โรงเรียน สพฐ.',
    }));
  }, [activity]);

  const effectiveStart = mode === 'full_bound_book' ? startMonth : monthKey;
  const effectiveEnd = mode === 'full_bound_book' ? endMonth : monthKey;

  const bookQuery = useQuery({
    queryKey: ['health-book-data', activity, gradeLevel, roomNumber, effectiveStart, effectiveEnd],
    queryFn: () =>
      apiRequest<HealthBookDataResponse>(
        `/school-health/book-data?activity=${activity === 'brushing' ? 'brushing' : 'milk'}&grade_level=${encodeURIComponent(
          gradeLevel
        )}&room_number=${encodeURIComponent(roomNumber)}&start_month=${encodeURIComponent(
          effectiveStart
        )}&end_month=${encodeURIComponent(effectiveEnd)}`
      ),
    enabled: open && activity !== 'unified',
  });

  const unifiedQuery = useQuery({
    queryKey: ['health-unified-book-data', gradeLevel, roomNumber, effectiveStart, effectiveEnd],
    queryFn: () =>
      apiRequest<UnifiedHealthBookDataResponse>(
        `/school-health/unified-book?grade_level=${encodeURIComponent(
          gradeLevel
        )}&room_number=${encodeURIComponent(roomNumber)}&start_month=${encodeURIComponent(
          effectiveStart
        )}&end_month=${encodeURIComponent(effectiveEnd)}`
      ),
    enabled: open && activity === 'unified',
  });

  // Auto-fill school / director / homeroom teacher from DB if empty
  useEffect(() => {
    const bSrc = activity === 'unified' ? unifiedQuery.data : bookQuery.data;
    if (!bSrc) return;
    setTpl((prev) => ({
      ...prev,
      schoolName: prev.schoolName || bSrc.schoolName,
      affiliation: prev.affiliation || bSrc.affiliation,
      directorName: prev.directorName || bSrc.directorName || directorName,
      teacherName:
        prev.teacherName ||
        bSrc.homeroomTeachers?.find((t) => t.fullName.trim())?.fullName ||
        primaryTeacherName,
    }));
  }, [bookQuery.data, unifiedQuery.data, activity]);

  const saveArchiveMutation = useMutation({
    mutationFn: () => {
      const bSrc = activity === 'unified' ? unifiedQuery.data : bookQuery.data;
      const pctVal =
        activity === 'unified'
          ? unifiedQuery.data?.milkSummary?.overallCompliancePct ?? 0
          : bookQuery.data?.overallCompliancePct ?? 0;
      return apiRequest<{ ok: boolean; item: { report_code: string; title_th: string } }>(
        '/school-health/archives',
        {
          method: 'POST',
          body: JSON.stringify({
            activity: activity === 'brushing' ? 'brushing' : 'milk',
            report_kind: mode === 'full_bound_book' ? 'FULL_BOUND_BOOK' : 'MONTHLY_BOOK',
            title_th: `${
              tpl.coverTitle ||
              (activity === 'unified'
                ? 'เล่มรวมสุขภาพครบวงจร'
                : activity === 'milk'
                ? 'สมุดบันทึกการดื่มนม'
                : 'สมุดบันทึกการแปรงฟัน')
            } ชั้น ${gradeLevel} (${
              mode === 'full_bound_book' ? termRangeLabel : formatThaiMonthKey(monthKey)
            })`,
            grade_level: gradeLevel,
            room_number: roomNumber,
            start_month_key: effectiveStart,
            end_month_key: effectiveEnd,
            term_range_label:
              mode === 'full_bound_book' ? termRangeLabel : formatThaiMonthKey(monthKey),
            include_health_analysis:
              activity === 'unified' ? unifiedSections.includeHealthAnalysis : includeHealthAnalysis,
            summary_snapshot: {
              schoolName: tpl.schoolName,
              affiliation: tpl.affiliation,
              studentCount: bSrc?.studentCount ?? 0,
              monthCount: bSrc?.monthCount ?? 1,
              compliancePct: pctVal,
              meetsMophPct: bSrc?.healthAnalysis?.meetsMophPct ?? 0,
            },
          }),
        }
      );
    },
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['health-book-archives'] });
      onToast?.(`บันทึกรูปเล่ม ${res.item.report_code} ลงฐานข้อมูลเรียบร้อย!`);
    },
    onError: (e) => onToast?.(e instanceof Error ? e.message : 'บันทึกรูปเล่มไม่สำเร็จ'),
  });

  const b = bookQuery.data;
  const u = unifiedQuery.data;

  const previewHtml = useMemo(() => {
    if (activity === 'unified') {
      if (!u) return '';
      return buildUnifiedHealthBookA4Html({
        mode,
        gradeLabel: gradeLevel,
        termRangeLabel: mode === 'full_bound_book' ? termRangeLabel : formatThaiMonthKey(monthKey),
        academicYearLabel,
        coverTheme,
        logoUrl: siteSettings.logo_light_url || '',
        showAutoStrengths,
        sections: unifiedSections,
        tpl,
        homeroomTeachers: u.homeroomTeachers || homeroomTeachers,
        milkSummary: u.milkSummary,
        brushingSummary: u.brushingSummary,
        milkMonths: u.milkMonths || [],
        brushingMonths: u.brushingMonths || [],
        growthRows: u.growthRows || [],
        healthAnalysis: u.healthAnalysis,
        forWord: false,
      });
    }
    if (!b) return '';
    return buildHealthActivityBookA4Html({
      activity,
      mode,
      gradeLabel: gradeLevel,
      termRangeLabel: mode === 'full_bound_book' ? termRangeLabel : formatThaiMonthKey(monthKey),
      academicYearLabel,
      coverTheme,
      logoUrl: siteSettings.logo_light_url || '',
      showAutoStrengths,
      includeHealthAnalysis,
      tpl,
      homeroomTeachers: b.homeroomTeachers || homeroomTeachers,
      months: b.months || [],
      overallCompliancePct: b.overallCompliancePct ?? 0,
      totalActiveDays: b.totalActiveDays ?? 0,
      perfect100StudentsCount: b.perfect100StudentsCount ?? 0,
      studentCount: b.studentCount ?? 0,
      healthAnalysis: b.healthAnalysis,
      forWord: false,
    });
  }, [
    b,
    u,
    activity,
    mode,
    gradeLevel,
    termRangeLabel,
    academicYearLabel,
    monthKey,
    coverTheme,
    showAutoStrengths,
    includeHealthAnalysis,
    unifiedSections,
    tpl,
    homeroomTeachers,
    siteSettings.logo_light_url,
  ]);

  if (!open) return null;

  const isLoadingData = activity === 'unified' ? unifiedQuery.isLoading : bookQuery.isLoading;
  const hasData = activity === 'unified' ? Boolean(u) : Boolean(b);
  const indPagesCount =
    includeHealthAnalysis && (b?.studentCount || 0) > 0
      ? Math.ceil((b?.studentCount || 0) / 14)
      : 0;
  const totalPages =
    activity === 'unified'
      ? (unifiedSections.includeCover ? 1 : 0) +
        (unifiedSections.includeMilk ? u?.milkMonths?.length || 1 : 0) +
        (unifiedSections.includeBrushing ? u?.brushingMonths?.length || 1 : 0) +
        (unifiedSections.includeGrowthBmi ? Math.max(1, Math.ceil((u?.growthRows?.length || 1) / 18)) : 0) +
        (unifiedSections.includeHealthAnalysis ? 1 : 0) +
        (unifiedSections.includeIndividualAnalysis
          ? Math.max(1, Math.ceil((u?.growthRows?.length || 1) / 16))
          : 0)
      : (mode === 'full_bound_book' ? 2 : 0) +
        (b?.months?.length || 1) +
        (includeHealthAnalysis ? 1 + indPagesCount : 0);

  const actTag =
    activity === 'unified'
      ? 'รวมสุขภาพครบวงจร'
      : activity === 'milk'
      ? 'ดื่มนมโรงเรียน'
      : 'แปรงฟันนักเรียน';
  const baseName = `${actTag}_${mode === 'full_bound_book' ? 'ปีการศึกษา' : 'รายเดือน'}_${gradeLevel}_${effectiveStart}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${baseName}.pdf`);
      triggerBlobDownload(res.blob, `${baseName}.pdf`);
      onToast?.(`ดาวน์โหลด PDF รูปเล่ม${actTag} (${res.pageCount} หน้า A4 แนวนอน · ฟอนต์ตรงตัวอย่าง 100%) สำเร็จ!`);
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadWord = async () => {
    if (!previewHtml) return;
    try {
      await downloadGenuineDocxFromHtml(previewHtml, baseName, 'landscape');
      onToast?.('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx) เรียบร้อย!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word (.docx) ไม่สำเร็จ');
    }
  };

  const teacherSuggestions = Array.from(
    new Set(
      [
        ...(b?.homeroomTeachers || []).map((t) => t.fullName),
        ...homeroomTeachers.map((t) => t.fullName),
        teacherName,
      ]
        .map((x) => (x || '').trim())
        .filter(Boolean)
    )
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-7xl h-[94vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Top Action Bar */}
        <div
          className={`px-5 py-3 text-white flex flex-wrap items-center justify-between gap-2 ${
            activity === 'unified'
              ? 'bg-gradient-to-r from-indigo-700 via-violet-700 to-teal-700'
              : activity === 'milk'
              ? 'bg-gradient-to-r from-emerald-700 via-teal-600 to-cyan-700'
              : 'bg-gradient-to-r from-sky-700 via-blue-600 to-indigo-700'
          }`}
        >
          <div>
            <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-300" />
              สตูดิโอออกรายงาน &amp; รูปเล่ม{actTag} (ต้นแบบ ปพ.5 สพฐ. · A4 แนวนอน)
            </h3>
            <p className="text-[11px] text-white/90">
              ชั้น {gradeLevel} · รวม {totalPages} หน้า A4 แนวนอน · ฟอนต์ TH Sarabun New ตรงตัวอย่างก่อนพิมพ์ 100%
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={saveArchiveMutation.isPending || !hasData}
              onClick={() => saveArchiveMutation.mutate()}
              className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer shadow disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5" /> บันทึกลงฐานข้อมูล
            </button>
            <button
              type="button"
              disabled={pdfBusy || !previewHtml}
              onClick={() => void handleDownloadPdf()}
              className="px-3.5 py-1.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow disabled:opacity-60"
            >
              {pdfBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              {pdfBusy ? 'กำลังสร้าง...' : 'PDF (.pdf)'}
            </button>
            <button
              type="button"
              disabled={!previewHtml}
              onClick={() => void handleDownloadWord()}
              className="px-3.5 py-1.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Word 365 (.docx)
            </button>
            <button
              type="button"
              disabled={!previewHtml}
              onClick={() => {
                iframeRef.current?.contentWindow?.focus();
                iframeRef.current?.contentWindow?.print();
              }}
              className="px-3 py-1.5 rounded-full bg-white text-emerald-800 font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/40 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Activity Switcher (Separate Milk vs Brushing Books) + Mode + Optional Health Criteria Toggle */}
        <div className="px-4 py-2 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex flex-wrap rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5">
              <button
                type="button"
                onClick={() => setActivity('unified')}
                data-testid="health-book-tab-unified"
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer transition ${
                  activity === 'unified'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                📚 เล่มรวมทุกส่วนสุขภาพ (เลือกหัวข้อ)
              </button>
              <button
                type="button"
                onClick={() => setActivity('milk')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer transition ${
                  activity === 'milk' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                🥛 เล่มการดื่มนม
              </button>
              <button
                type="button"
                onClick={() => setActivity('brushing')}
                className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer transition ${
                  activity === 'brushing' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                🪥 เล่มการแปรงฟัน
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMode('monthly')}
              className={`px-3 py-1.5 rounded-full font-black text-[11px] cursor-pointer transition ${
                mode === 'monthly'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              1. แบบรายเดือน ({formatThaiMonthKey(monthKey)})
            </button>
            <button
              type="button"
              onClick={() => setMode('full_bound_book')}
              className={`px-3 py-1.5 rounded-full font-black text-[11px] cursor-pointer transition ${
                mode === 'full_bound_book'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              2. แบบภาคเรียน / ทั้งปีการศึกษา สพฐ.
            </button>
          </div>

          {activity !== 'unified' && (
            <label
              data-testid="toggle-health-criteria-analysis"
              className={`px-3.5 py-1.5 rounded-full border-2 font-black text-[11px] inline-flex items-center gap-2 cursor-pointer transition ${
                includeHealthAnalysis
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 shadow-xs'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600'
              }`}
            >
              <input
                type="checkbox"
                checked={includeHealthAnalysis}
                onChange={(e) => setIncludeHealthAnalysis(e.target.checked)}
                className="accent-emerald-600 w-3.5 h-3.5"
              />
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              <span>แนบหน้าวิเคราะห์ผู้เรียน &amp; เกณฑ์สุขภาพ (กรมอนามัย / สพฐ.) ท้ายเล่ม</span>
            </label>
          )}
        </div>

        {/* Modular Section Checkboxes (When Unified All-In-One Book is active) */}
        {activity === 'unified' && (
          <div
            data-testid="unified-health-sections-bar"
            className="px-4 py-2 bg-indigo-50/80 dark:bg-indigo-950/30 border-b border-indigo-200 dark:border-indigo-900 flex flex-wrap items-center gap-2 text-[11px]"
          >
            <span className="font-black text-indigo-900 dark:text-indigo-200 mr-1">
              เลือกติ๊กหัวข้อที่จะรวมในเล่มเดียว:
            </span>
            {(
              [
                { k: 'includeCover', label: 'ปกหน้า + สารบัญ สพฐ.' },
                { k: 'includeMilk', label: '🥛 บันทึกการดื่มนม' },
                { k: 'includeBrushing', label: '🪥 บันทึกการแปรงฟัน' },
                { k: 'includeGrowthBmi', label: '⚖️ น้ำหนัก-ส่วนสูง & คำนวณ BMI' },
                { k: 'includeHealthAnalysis', label: '📊 วิเคราะห์สุขภาพ สธ. + กลุ่มเฝ้าระวัง' },
                { k: 'includeIndividualAnalysis', label: '👤 วิเคราะห์ผู้เรียนรายบุคคล' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.k}
                className={`px-2.5 py-1 rounded-full border font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  unifiedSections[opt.k]
                    ? 'border-indigo-500 bg-white dark:bg-slate-900 text-indigo-900 dark:text-indigo-200 shadow-2xs'
                    : 'border-slate-300 bg-slate-100/70 dark:bg-slate-900/50 text-slate-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={unifiedSections[opt.k]}
                  onChange={(e) =>
                    setUnifiedSections((prev) => ({ ...prev, [opt.k]: e.target.checked }))
                  }
                  className="accent-indigo-600"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        )}

        {/* Universal Pre-Print Template Settings Panel (Teacher, Director, Thai Calendar Date, Cover/Header/Footer) */}
        <ReportTemplateSettingsPanel
          value={tpl}
          onChange={setTpl}
          storageKey={storageKey}
          teacherSuggestions={teacherSuggestions}
          showCoverFields={true}
          onSavedToast={onToast}
        />

        {/* Cover & Term-Range Designer Strip (Full Bound Book Mode) */}
        {mode === 'full_bound_book' && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-slate-900 border-b border-amber-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-black text-amber-900 dark:text-amber-200">ช่วงรูปเล่ม (ปีการศึกษา สพฐ.):</span>
              {(['TERM_1', 'TERM_2', 'FULL_YEAR'] as const).map((presetKey) => {
                const rng = getObecTermMonthRange(activeAcademicYear, presetKey);
                const lbl =
                  presetKey === 'TERM_1'
                    ? `เทอม 1/${activeAcademicYear}`
                    : presetKey === 'TERM_2'
                    ? `เทอม 2/${activeAcademicYear}`
                    : `ทั้งปี ${activeAcademicYear}`;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => {
                      setStartMonth(rng.startMonth);
                      setEndMonth(rng.endMonth);
                      setTermRangeLabel(rng.termRangeLabel);
                      setAcademicYearLabel(rng.academicYearLabel);
                    }}
                    className="px-2 py-0.5 rounded-full bg-white border border-amber-300 font-bold cursor-pointer hover:bg-amber-100"
                  >
                    {lbl}
                  </button>
                );
              })}
              <ThaiMonthYearPicker monthKey={startMonth} onChange={setStartMonth} label="ตั้งแต่" />
              <ThaiMonthYearPicker monthKey={endMonth} onChange={setEndMonth} label="ถึง" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={coverTheme}
                onChange={(e) => setCoverTheme(e.target.value as HealthCoverThemeKey)}
                className="rounded-lg border border-amber-300 bg-white px-2 py-1 font-bold"
              >
                <option value="obec_pp5">ปกมาตรฐาน ปพ.5 สพฐ. (กรอบคู่ราชการ · แนะนำ)</option>
                <option value="emerald_school">ปกสีเขียวมรกต (นมโรงเรียน)</option>
                <option value="sky_dental">ปกสีฟ้าสดใส (ทันตสุขภาพ)</option>
                <option value="royal_gold">ปกสีทองราชการ</option>
                <option value="indigo_obec">ปกสีน้ำเงิน สพฐ.</option>
              </select>
              <input
                value={academicYearLabel}
                onChange={(e) => setAcademicYearLabel(e.target.value)}
                className="w-32 rounded-lg border border-amber-300 bg-white px-2 py-1 font-bold"
                placeholder="ปีการศึกษา"
              />
              <label className="inline-flex items-center gap-1 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAutoStrengths}
                  onChange={(e) => setShowAutoStrengths(e.target.checked)}
                />
                ดึงจุดเด่นสุขภาพขึ้นปก
              </label>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-black">
                รวม {totalPages} หน้า A4
              </span>
            </div>
          </div>
        )}

        {/* Live A4 Preview Iframe */}
        <div className="flex-1 bg-slate-200 dark:bg-slate-950 p-2.5 overflow-hidden relative">
          {isLoadingData ? (
            <div className="w-full h-full flex items-center justify-center gap-2 text-slate-600 font-black">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
              กำลังจัดหน้าเอกสารและวิเคราะห์เกณฑ์สุขภาพจากฐานข้อมูล...
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              title={`พรีวิวรูปเล่ม${actTag} A4`}
              srcDoc={previewHtml}
              className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
            />
          )}
        </div>
      </div>
    </div>
  );
};
