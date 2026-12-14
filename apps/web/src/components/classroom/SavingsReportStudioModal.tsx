import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getObecTermMonthRange, resolveObecAcademicYearFromMonthKey } from '@obec/shared';
import QRCode from 'qrcode';
import {
  Activity,
  BookOpen,
  Database,
  FileDown,
  FileText,
  Loader2,
  Printer,
  QrCode,
  X,
} from 'lucide-react';
import { apiRequest, downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../../lib/pdfGenerator';
import { formatThaiMonthKey, ThaiMonthYearPicker } from './HomeroomSetupBar';
import {
  BookCoverOptions,
  BookMonthSliceDto,
  buildSavingsComparisonOverviewA4LandscapeHtml,
  buildSavingsFullBoundBookA4Html,
  buildSavingsPortraitInfographicA4Html,
} from './savingsBookHtmlBuilders';
import {
  buildHadketBookFormA4LandscapeHtml,
  buildSavingsMonthlyA4LandscapeHtml,
  type HomeroomTeacherSignDto,
  type SavingsMonthlyRowDto,
  type SavingsCalendarDayDto,
} from './SavingsMonthlyA4Modal';
import { SavingsQrShareModal } from './SavingsSpiderAndArchivePanel';
import {
  loadSavedReportTemplateConfig,
  ReportTemplateSettingsPanel,
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

export type StudioTemplateKind =
  | 'hadket_book'
  | 'full_bound_book'
  | 'comparison_a4_l'
  | 'infographic_a4_p'
  | 'obec_grid';

interface BookDataResponse {
  ok: boolean;
  grade_level: string;
  start_month: string;
  end_month: string;
  monthCount: number;
  studentCount: number;
  activeSaversInRange: number;
  participationPct: number;
  grandRangeDeposit: number;
  cumulativeEndTotal: number;
  homeroomTeachers: HomeroomTeacherSignDto[];
  months: BookMonthSliceDto[];
}

interface DashboardSnapshotForReport {
  scopeTitle: string;
  summary: {
    studentCount: number;
    activeSaversCount: number;
    participationPct?: number;
    monthTotal: number;
    cumulativeTotal: number;
    avgPerStudent: number;
  };
  autoStrengths?: string[];
  top3Savers: Array<{
    full_name: string;
    grade_level: string;
    month_total: number;
    cumulative_total: number;
  }>;
  levelGroupLeaderboards?: Array<{
    labelTh: string;
    student_count: number;
    active_savers: number;
    month_total: number;
    cumulative_total: number;
    avg_per_student: number;
  }>;
  gradeComparison: Array<{
    grade_level: string;
    student_count: number;
    month_total: number;
    cumulative_total: number;
    participation_pct: number;
  }>;
  financialAudit?: {
    reconciliation: { isBalanced: boolean };
    stats: {
      meanMonthly: number;
      stdMonthly: number;
      medianMonthly: number;
      missingAllCount: number;
      highSpikeCount: number;
      lowFreqCount: number;
      normalCount: number;
    };
  };
  spiderWebAnalysis?: {
    cohortAxes: Array<{
      axis: string;
      highGroup: number;
      averageAll: number;
      lowRiskGroup: number;
    }>;
  };
}

export const SavingsReportStudioModal: React.FC<{
  open: boolean;
  onClose: () => void;
  initialTemplate?: StudioTemplateKind;
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  teacherName: string;
  homeroomTeachers?: HomeroomTeacherSignDto[];
  schoolName: string;
  affiliation: string;
  directorName?: string;
  calendarDays: SavingsCalendarDayDto[];
  rows: SavingsMonthlyRowDto[];
  dailyTotals: Record<number, number>;
  classCarryForward: number;
  classMonthTotal: number;
  classCumulativeTotal: number;
  onToast?: (msg: string) => void;
}> = ({
  open,
  onClose,
  initialTemplate = 'hadket_book',
  monthKey,
  gradeLevel,
  roomNumber,
  teacherName,
  homeroomTeachers,
  schoolName,
  affiliation,
  directorName,
  calendarDays,
  rows,
  dailyTotals,
  classCarryForward,
  classMonthTotal,
  classCumulativeTotal,
  onToast,
}) => {
  const qc = useQueryClient();
  const { siteSettings, activeAcademicYear, activeSemester } = useSiteSettings();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [template, setTemplate] = useState<StudioTemplateKind>(initialTemplate);
  const [pdfBusy, setPdfBusy] = useState(false);

  const initPreset = getObecTermMonthRange(
    activeAcademicYear,
    activeSemester === '1' ? 'TERM_1' : 'TERM_2'
  );
  // Term / Month Range for Full Bound Book (strictly OBEC Academic Year!)
  const [startMonth, setStartMonth] = useState(initPreset.startMonth);
  const [endMonth, setEndMonth] = useState(initPreset.endMonth);
  const [termRangeLabel, setTermRangeLabel] = useState(initPreset.termRangeLabel);
  const [includeStudentAnalysis, setIncludeStudentAnalysis] = useState(true);

  // Book Cover Designer config (Default: Official ปพ.5 Double-Border Standard!)
  const [cover, setCover] = useState<BookCoverOptions>({
    theme: 'obec_pp5',
    titleTh: 'แบบบันทึกการออมทรัพย์นักเรียน',
    subtitleTh: 'เอกสารธุรการชั้นเรียน · โครงการธนาคารโรงเรียน สพฐ.',
    academicYearLabel: initPreset.academicYearLabel,
    showAutoStrengths: true,
    showKpiBadges: true,
    advisorNote: '',
  });

  // Universal Pre-Print Report Template Config (Homeroom Teacher, Director, Calendar Date, Cover/Header/Footer)
  const [tpl, setTpl] = useState<ReportTemplateConfig>(() =>
    loadSavedReportTemplateConfig('savings_book', {
      schoolName,
      affiliation,
      teacherName:
        homeroomTeachers?.find((t) => t.fullName.trim())?.fullName || teacherName || '',
      teacherPosition: 'ครูประจำชั้น',
      directorName: directorName || '',
      directorPosition: 'ผู้อำนวยการสถานศึกษา',
      coverTitle: 'สมุดบันทึกการออมทรัพย์นักเรียน',
      coverSubtitle: 'โครงการธนาคารโรงเรียน · เสริมสร้างวินัยทางการเงิน',
      showDirectorSign: true,
      showReportDate: true,
    })
  );

  // Keep cover title/subtitle synchronized with template settings
  const handleTplChange = (next: ReportTemplateConfig) => {
    setTpl(next);
    setCover((prev) => ({
      ...prev,
      titleTh: next.coverTitle.trim() || prev.titleTh,
      subtitleTh: next.coverSubtitle.trim() || prev.subtitleTh,
    }));
  };

  // Saved archive + QR Share state
  const [savedShare, setSavedShare] = useState<{
    share_token: string;
    report_code: string;
    title_th: string;
  } | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [embeddedQrUrl, setEmbeddedQrUrl] = useState('');

  useEffect(() => {
    if (open) setTemplate(initialTemplate);
  }, [open, initialTemplate]);

  const gradeDisp = roomNumber ? `${gradeLevel}/${roomNumber}` : gradeLevel;

  // Fetch multi-month book data when in full_bound_book mode
  const bookQuery = useQuery({
    queryKey: ['savings-book-data', gradeLevel, startMonth, endMonth],
    queryFn: () =>
      apiRequest<BookDataResponse>(
        `/school-savings/book-data?grade_level=${encodeURIComponent(
          gradeLevel
        )}&start_month=${encodeURIComponent(startMonth)}&end_month=${encodeURIComponent(endMonth)}`
      ),
    enabled: open && template === 'full_bound_book',
  });

  // Fetch overview dashboard snapshot for comparison / portrait infographic / auto strengths
  const dashSnapQuery = useQuery({
    queryKey: ['savings-report-dash-snap', monthKey],
    queryFn: () =>
      apiRequest<DashboardSnapshotForReport>(
        `/school-savings/dashboard?scope=school&month_key=${encodeURIComponent(monthKey)}`
      ),
    enabled: open,
  });

  const ds = dashSnapQuery.data;

  // Generate embedded QR code for cover & portrait infographic
  useEffect(() => {
    if (!open) return;
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://krupock-procurement.vercel.app';
    const targetUrl = savedShare
      ? `${origin}/share/savings/${savedShare.share_token}`
      : `${origin}/classroom/savings`;
    QRCode.toDataURL(targetUrl, { width: 160, margin: 1 })
      .then(setEmbeddedQrUrl)
      .catch(() => setEmbeddedQrUrl(''));
  }, [open, savedShare]);

  const reportKindCode =
    template === 'full_bound_book'
      ? 'FULL_BOUND_BOOK'
      : template === 'comparison_a4_l'
      ? 'COMPARISON_OVERVIEW_A4_L'
      : template === 'infographic_a4_p'
      ? 'INFOGRAPHIC_PORTRAIT_A4_P'
      : 'MONTHLY_BOOK';

  const saveArchiveMutation = useMutation({
    mutationFn: (openShareAfter: boolean) =>
      apiRequest<{
        ok: boolean;
        item: { share_token: string; report_code: string; title_th: string };
      }>('/school-savings/archives', {
        method: 'POST',
        body: JSON.stringify({
          report_kind: reportKindCode,
          title_th:
            template === 'full_bound_book'
              ? `${cover.titleTh} ชั้น ${gradeDisp} (${termRangeLabel})`
              : template === 'comparison_a4_l'
              ? `รายงานเปรียบเทียบการออมเงินภาพรวม (${formatThaiMonthKey(monthKey)})`
              : template === 'infographic_a4_p'
              ? `อินโฟกราฟิกสรุปการออมเงิน ${ds?.scopeTitle || schoolName} (${formatThaiMonthKey(monthKey)})`
              : `แบบบันทึกการออมทรัพย์ ชั้น ${gradeDisp} ${formatThaiMonthKey(monthKey)}`,
          grade_level:
            template === 'comparison_a4_l' || template === 'infographic_a4_p'
              ? 'ALL'
              : gradeLevel,
          start_month_key: template === 'full_bound_book' ? startMonth : monthKey,
          end_month_key: template === 'full_bound_book' ? endMonth : monthKey,
          term_range_label:
            template === 'full_bound_book' ? termRangeLabel : formatThaiMonthKey(monthKey),
          cover_config: cover,
          summary_snapshot: {
            schoolName,
            affiliation,
            scopeTitle:
              template === 'comparison_a4_l' || template === 'infographic_a4_p'
                ? ds?.scopeTitle || 'ภาพรวมทั้งโรงเรียน'
                : `ชั้น ${gradeDisp}`,
            totalStudents: ds?.summary.studentCount ?? rows.length,
            activeSavers: ds?.summary.activeSaversCount ?? rows.filter((r) => r.month_total > 0).length,
            participationPct: ds?.summary.participationPct ?? 0,
            totalDeposit:
              template === 'full_bound_book'
                ? bookQuery.data?.grandRangeDeposit ?? classMonthTotal
                : ds?.summary.monthTotal ?? classMonthTotal,
            cumulativeTotal:
              template === 'full_bound_book'
                ? bookQuery.data?.cumulativeEndTotal ?? classCumulativeTotal
                : ds?.summary.cumulativeTotal ?? classCumulativeTotal,
            avgPerStudent: ds?.summary.avgPerStudent ?? 0,
            isBalanced: ds?.financialAudit?.reconciliation.isBalanced ?? true,
            missingAllCount: ds?.financialAudit?.stats.missingAllCount ?? 0,
            highSpikeCount: ds?.financialAudit?.stats.highSpikeCount ?? 0,
            lowFreqCount: ds?.financialAudit?.stats.lowFreqCount ?? 0,
            autoStrengths: ds?.autoStrengths || [],
            top3: (ds?.top3Savers || []).slice(0, 3),
            levelComparison: ds?.levelGroupLeaderboards || [],
            spiderAxes: ds?.spiderWebAnalysis?.cohortAxes || [],
          },
        }),
      }).then((res) => ({ ...res, openShareAfter })),
    onSuccess: async (res) => {
      setSavedShare(res.item);
      await qc.invalidateQueries({ queryKey: ['school-savings-archives'] });
      onToast?.(`บันทึกรีพอร์ต ${res.item.report_code} ลงฐานข้อมูล + สร้าง QR Code เรียบร้อย!`);
      if (res.openShareAfter) setShareModalOpen(true);
    },
    onError: (e) => onToast?.(e instanceof Error ? e.message : 'บันทึกรีพอร์ตไม่สำเร็จ'),
  });

  const previewHtml = useMemo(() => {
    const obMonth = resolveObecAcademicYearFromMonthKey(monthKey);
    const repCode = savedShare?.report_code || `หค.ออม/${obMonth.academicYear}`;
    const effDate = resolveEffectiveReportDateThai(tpl);
    const effSchool = tpl.schoolName.trim() || schoolName;
    const effAffil = tpl.affiliation.trim() || affiliation;
    const effTeacher = tpl.teacherName.trim() || teacherName;
    const effDirector = tpl.directorName.trim() || directorName || '';
    const effectiveHomerooms = tpl.teacherName.trim()
      ? [
          {
            id: 'tpl-teacher',
            fullName: tpl.teacherName.trim(),
            position: tpl.teacherPosition.trim() || 'ครูประจำชั้น',
            isPrimary: true,
          },
        ]
      : bookQuery.data?.homeroomTeachers || homeroomTeachers || [];
    const effCover: BookCoverOptions = {
      ...cover,
      titleTh: tpl.coverTitle.trim() || cover.titleTh,
      subtitleTh: tpl.coverSubtitle.trim() || cover.subtitleTh,
    };

    if (template === 'full_bound_book') {
      const b = bookQuery.data;
      return buildSavingsFullBoundBookA4Html({
        schoolName: effSchool,
        affiliation: effAffil,
        gradeLabel: gradeDisp,
        termRangeLabel,
        cover: effCover,
        logoUrl: siteSettings.logo_light_url || '',
        includeStudentAnalysis,
        homeroomTeachers: effectiveHomerooms,
        directorName: effDirector,
        directorPosition: tpl.directorPosition,
        showDirectorSign: tpl.showDirectorSign,
        reportDateThai: effDate,
        showReportDate: tpl.showReportDate,
        customHeaderText: tpl.headerText,
        customFooterText: tpl.footerText,
        months:
          b?.months || [
            {
              month_key: monthKey,
              beYear: Number(obMonth.calendarBeYear),
              month: obMonth.monthInt,
              daysInMonth: calendarDays.length || 31,
              classCarryForward,
              classMonthTotal,
              classCumulativeTotal,
              rows,
            },
          ],
        studentCount: b?.studentCount ?? rows.length,
        participationPct: b?.participationPct ?? ds?.summary.participationPct ?? 0,
        grandRangeDeposit: b?.grandRangeDeposit ?? classMonthTotal,
        cumulativeEndTotal: b?.cumulativeEndTotal ?? classCumulativeTotal,
        autoStrengths: ds?.autoStrengths || [],
        qrDataUrl: embeddedQrUrl,
      });
    }
    if (template === 'comparison_a4_l') {
      return buildSavingsComparisonOverviewA4LandscapeHtml({
        schoolName: effSchool,
        affiliation: effAffil,
        termRangeLabel: `${formatThaiMonthKey(monthKey)}${tpl.showReportDate ? ` · วันที่ ${effDate}` : ''}`,
        reportCode: repCode,
        officerName: effTeacher,
        directorName: effDirector,
        summary: {
          studentCount: ds?.summary.studentCount ?? rows.length,
          activeSaversCount: ds?.summary.activeSaversCount ?? 0,
          participationPct: ds?.summary.participationPct ?? 0,
          monthTotal: ds?.summary.monthTotal ?? classMonthTotal,
          cumulativeTotal: ds?.summary.cumulativeTotal ?? classCumulativeTotal,
          avgPerStudent: ds?.summary.avgPerStudent ?? 0,
        },
        auditStats: {
          isBalanced: ds?.financialAudit?.reconciliation.isBalanced ?? true,
          meanMonthly: ds?.financialAudit?.stats.meanMonthly ?? 0,
          stdMonthly: ds?.financialAudit?.stats.stdMonthly ?? 0,
          medianMonthly: ds?.financialAudit?.stats.medianMonthly ?? 0,
          missingAllCount: ds?.financialAudit?.stats.missingAllCount ?? 0,
          highSpikeCount: ds?.financialAudit?.stats.highSpikeCount ?? 0,
          lowFreqCount: ds?.financialAudit?.stats.lowFreqCount ?? 0,
          normalCount: ds?.financialAudit?.stats.normalCount ?? 0,
        },
        levelLeaderboards: ds?.levelGroupLeaderboards || [],
        gradeComparison: ds?.gradeComparison || [],
        spiderAxes: ds?.spiderWebAnalysis?.cohortAxes || [],
      });
    }
    if (template === 'infographic_a4_p') {
      return buildSavingsPortraitInfographicA4Html({
        schoolName: effSchool,
        affiliation: effAffil,
        scopeTitle: ds?.scopeTitle || 'ภาพรวมทั้งโรงเรียน',
        termRangeLabel: `${formatThaiMonthKey(monthKey)}${tpl.showReportDate ? ` · วันที่ ${effDate}` : ''}`,
        reportCode: repCode,
        officerName: effTeacher,
        summary: {
          studentCount: ds?.summary.studentCount ?? rows.length,
          activeSaversCount: ds?.summary.activeSaversCount ?? 0,
          participationPct: ds?.summary.participationPct ?? 0,
          monthTotal: ds?.summary.monthTotal ?? classMonthTotal,
          cumulativeTotal: ds?.summary.cumulativeTotal ?? classCumulativeTotal,
          avgPerStudent: ds?.summary.avgPerStudent ?? 0,
        },
        isBalanced: ds?.financialAudit?.reconciliation.isBalanced ?? true,
        missingAllCount: ds?.financialAudit?.stats.missingAllCount ?? 0,
        highSpikeCount: ds?.financialAudit?.stats.highSpikeCount ?? 0,
        lowFreqCount: ds?.financialAudit?.stats.lowFreqCount ?? 0,
        top3: ds?.top3Savers || [],
        levelComparison: ds?.levelGroupLeaderboards || [],
        spiderAxes: ds?.spiderWebAnalysis?.cohortAxes || [],
        autoStrengths: ds?.autoStrengths || [],
        qrDataUrl: embeddedQrUrl,
      });
    }
    if (template === 'obec_grid') {
      return buildSavingsMonthlyA4LandscapeHtml({
        monthKey,
        gradeLevel,
        roomNumber,
        teacherName: effTeacher,
        schoolName: effSchool,
        affiliation: effAffil,
        directorName: effDirector,
        calendarDays,
        rows,
        dailyTotals,
        classCarryForward,
        classMonthTotal,
        classCumulativeTotal,
        forWord: false,
      });
    }
    return buildHadketBookFormA4LandscapeHtml({
      monthKey,
      gradeLevel,
      roomNumber,
      homeroomTeachers: effectiveHomerooms,
      schoolName: effSchool,
      affiliation: effAffil,
      directorName: effDirector,
      directorPosition: tpl.directorPosition,
      showDirectorSign: tpl.showDirectorSign,
      reportDateThai: effDate,
      showReportDate: tpl.showReportDate,
      customHeaderText: tpl.headerText,
      customFooterText: tpl.footerText,
      rows,
      forWord: false,
    });
  }, [
    template,
    savedShare,
    bookQuery.data,
    ds,
    cover,
    tpl,
    termRangeLabel,
    monthKey,
    gradeLevel,
    roomNumber,
    gradeDisp,
    teacherName,
    homeroomTeachers,
    schoolName,
    affiliation,
    directorName,
    calendarDays,
    rows,
    dailyTotals,
    classCarryForward,
    classMonthTotal,
    classCumulativeTotal,
    embeddedQrUrl,
    includeStudentAnalysis,
    siteSettings.logo_light_url,
  ]);

  if (!open) return null;

  const isPortrait = template === 'infographic_a4_p';
  const baseName = `ออมทรัพย์_${template}_${gradeLevel}_${monthKey}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${baseName}.pdf`);
      triggerBlobDownload(res.blob, `${baseName}.pdf`);
      onToast?.(
        `ดาวน์โหลด PDF (${res.pageCount} หน้า A4 ${isPortrait ? 'แนวตั้ง' : 'แนวนอน'}) สำเร็จ!`
      );
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadWord = async () => {
    try {
      await downloadGenuineDocxFromHtml(
        previewHtml,
        baseName,
        isPortrait ? 'portrait' : 'landscape'
      );
      onToast?.('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx) เรียบร้อย!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word (.docx) ไม่สำเร็จ');
    }
  };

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
        <div className="px-5 py-3 bg-gradient-to-r from-emerald-700 via-teal-600 to-indigo-700 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-300" />
              สตูดิโอออกรายงาน &amp; รูปเล่มการออมทรัพย์ (A4 แนวนอน / แนวตั้ง · QR Share)
            </h3>
            <p className="text-[11px] text-white/90">
              ชั้น {gradeDisp} · {isPortrait ? 'ขนาด A4 แนวตั้ง (210×297mm)' : 'ขนาด A4 แนวนอน (297×210mm)'}
              {savedShare ? ` · บันทึกแล้ว: ${savedShare.report_code}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={saveArchiveMutation.isPending}
              onClick={() => saveArchiveMutation.mutate(false)}
              className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer shadow disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5" /> บันทึกลงฐานข้อมูล
            </button>
            <button
              type="button"
              disabled={saveArchiveMutation.isPending}
              onClick={() => {
                if (savedShare) setShareModalOpen(true);
                else saveArchiveMutation.mutate(true);
              }}
              className="px-3.5 py-1.5 rounded-full bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow disabled:opacity-60"
            >
              <QrCode className="w-3.5 h-3.5" /> แชร์ QR / โซเชียล
            </button>
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="px-3.5 py-1.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow disabled:opacity-60"
            >
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              {pdfBusy ? 'กำลังสร้าง...' : 'PDF (.pdf)'}
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadWord()}
              className="px-3 py-1.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Word 365 (.docx)
            </button>
            <button
              type="button"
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

        {/* 5 Report Templates Switcher + Optional Student Analysis Toggle */}
        <div className="px-4 py-2 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'hadket_book' as const, label: '1. รายเดือน ตรงรูปเล่ม 100% (A4 แนวนอน)' },
              { id: 'full_bound_book' as const, label: '2. รูปเล่มออมเงิน (ต้นแบบ ปพ.5 · A4 แนวนอน)' },
              { id: 'comparison_a4_l' as const, label: '3. เปรียบเทียบช่วงชั้น & โรงเรียน (A4 แนวนอน)' },
              { id: 'infographic_a4_p' as const, label: '4. อินโฟกราฟิกแดชบอร์ด (A4 แนวตั้ง · QR)' },
              { id: 'obec_grid' as const, label: '5. แบบบัญชีรวมยอด (ยอดยกมา/สะสม)' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTemplate(t.id)}
                className={`px-3 py-1.5 rounded-full font-black text-[11px] cursor-pointer transition ${
                  template === t.id
                    ? t.id === 'infographic_a4_p'
                      ? 'bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white shadow'
                      : 'bg-emerald-600 text-white shadow'
                    : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {template === 'full_bound_book' && (
            <label
              data-testid="toggle-savings-student-analysis"
              className={`px-3.5 py-1.5 rounded-full border-2 font-black text-[11px] inline-flex items-center gap-2 cursor-pointer transition ${
                includeStudentAnalysis
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 shadow-xs'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600'
              }`}
            >
              <input
                type="checkbox"
                checked={includeStudentAnalysis}
                onChange={(e) => setIncludeStudentAnalysis(e.target.checked)}
                className="accent-emerald-600 w-3.5 h-3.5"
              />
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              <span>แนบหน้าวิเคราะห์ผู้เรียนด้านการออมเงินท้ายเล่ม (A4 แนวนอน)</span>
            </label>
          )}
        </div>

        {/* Universal Pre-Print Report Template Settings Panel (Teacher, Director, Thai Calendar Date, Cover/Header/Footer) */}
        <ReportTemplateSettingsPanel
          value={tpl}
          onChange={handleTplChange}
          storageKey="savings_book"
          teacherSuggestions={Array.from(
            new Set(
              [...(homeroomTeachers || []).map((t) => t.fullName), teacherName]
                .map((x) => (x || '').trim())
                .filter(Boolean)
            )
          )}
          showCoverFields={true}
          onSavedToast={onToast}
        />

        {/* Cover & Term-Range Designer Strip (shown when template === 'full_bound_book') */}
        {template === 'full_bound_book' && (
          <div className="px-4 py-2.5 bg-amber-50 dark:bg-slate-900 border-b border-amber-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-[11px]">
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
                      setCover((c) => ({ ...c, academicYearLabel: rng.academicYearLabel }));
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
                value={cover.theme}
                onChange={(e) =>
                  setCover({ ...cover, theme: e.target.value as BookCoverOptions['theme'] })
                }
                className="rounded-lg border border-amber-300 bg-white px-2 py-1 font-bold"
              >
                <option value="obec_pp5">ปกมาตรฐาน ปพ.5 สพฐ. (กรอบคู่ราชการ · แนะนำ)</option>
                <option value="emerald_school">ปกสีเขียวมรกต</option>
                <option value="royal_gold">ปกสีทองราชการ</option>
                <option value="indigo_obec">ปกสีน้ำเงินอินดิโก้</option>
                <option value="sunset_modern">ปกสีส้มซันเซ็ต</option>
              </select>
              <input
                value={cover.titleTh}
                onChange={(e) => setCover({ ...cover, titleTh: e.target.value })}
                placeholder="ชื่อปกสมุด"
                className="w-48 rounded-lg border border-amber-300 bg-white px-2 py-1 font-bold"
              />
              <label className="inline-flex items-center gap-1 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={cover.showAutoStrengths}
                  onChange={(e) => setCover({ ...cover, showAutoStrengths: e.target.checked })}
                />
                ดึงจุดเด่นจาก DB ขึ้นปก
              </label>
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-black">
                รวม {(bookQuery.data?.monthCount || 1) + 2 + (includeStudentAnalysis ? Math.max(1, Math.ceil((bookQuery.data?.studentCount || rows.length || 1) / 14)) : 0)} หน้า A4
              </span>
            </div>
          </div>
        )}

        {/* Live A4 Preview Iframe */}
        <div className="flex-1 bg-slate-200 dark:bg-slate-950 p-2.5 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="พรีวิวรายงานและรูปเล่มการออมทรัพย์ A4"
            srcDoc={previewHtml}
            className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
          />
        </div>
      </div>

      {savedShare && (
        <SavingsQrShareModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          shareToken={savedShare.share_token}
          titleTh={savedShare.title_th}
          reportCode={savedShare.report_code}
          onToast={onToast}
        />
      )}
    </div>
  );
};
