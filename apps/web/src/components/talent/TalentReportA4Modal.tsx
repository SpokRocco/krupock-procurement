import React, { useMemo, useRef, useState } from 'react';
import {
  FileDown,
  FileText,
  Loader2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../../lib/pdfGenerator';
import {
  buildObecTalentA4Html,
  type TalentAnalyticsPayload,
  type TalentReportTemplateKind,
} from './talentReportHtmlBuilders';
import type { TalentSpiderOverlaySeries } from './TalentSpiderWebChart';

interface TalentReportA4ModalProps {
  open: boolean;
  onClose: () => void;
  initialTemplate?: TalentReportTemplateKind;
  analytics: TalentAnalyticsPayload | null;
  overlaySeries?: TalentSpiderOverlaySeries[];
  isLoadingScope?: boolean;
  onTemplateChange?: (tpl: TalentReportTemplateKind) => void;
  researcherName: string;
  onToast?: (msg: string) => void;
}

const TEMPLATE_OPTIONS: Array<{
  id: TalentReportTemplateKind;
  label: string;
  orientation: 'portrait' | 'landscape';
}> = [
  { id: 'INDIVIDUAL_A4_P', label: '1. รายงานรายบุคคล (A4 แนวตั้ง · Spider Web + แผนพัฒนา)', orientation: 'portrait' },
  { id: 'GRADE_A4_L', label: '2. รายงานสรุปและแยกกลุ่มรายชั้น (A4 แนวนอน)', orientation: 'landscape' },
  { id: 'LEVEL_GROUP_A4_L', label: '3. รายงานเปรียบเทียบรายช่วงชั้น (A4 แนวนอน)', orientation: 'landscape' },
  { id: 'SCHOOL_A4_L', label: '4. รายงานภาพรวมทั้งโรงเรียน & กลุ่ม 8 ด้าน (A4 แนวนอน)', orientation: 'landscape' },
];

export const TalentReportA4Modal: React.FC<TalentReportA4ModalProps> = ({
  open,
  onClose,
  initialTemplate = 'SCHOOL_A4_L',
  analytics,
  overlaySeries,
  isLoadingScope = false,
  onTemplateChange,
  researcherName,
  onToast,
}) => {
  const [template, setTemplate] = useState<TalentReportTemplateKind>(initialTemplate);
  const [pdfBusy, setPdfBusy] = useState('');
  const [wordBusy, setWordBusy] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  React.useEffect(() => {
    if (open) {
      setTemplate(initialTemplate);
      onTemplateChange?.(initialTemplate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTemplate]);

  const dateLabelTh = useMemo(
    () =>
      new Date().toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    []
  );

  const previewHtml = useMemo(() => {
    if (!analytics) return '';
    return buildObecTalentA4Html({
      template,
      analytics,
      overlaySeries,
      researcherName,
      dateLabelTh,
    });
  }, [template, analytics, overlaySeries, researcherName, dateLabelTh]);

  if (!open || !analytics) return null;

  const isPortrait = template === 'INDIVIDUAL_A4_P';
  const baseName = `รายงานวัดแววความสามารถพิเศษ_${template}_${
    isPortrait
      ? analytics.selectedStudentDetail?.full_name || 'รายบุคคล'
      : analytics.academic_year
  }`.replace(/[/\\?%*:|"<> ]/g, '_');

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy('กำลังสร้าง PDF...');
    try {
      const res = await generateA4PdfFromIframe(
        iframeRef.current,
        `${baseName}.pdf`,
        (cur, tot) => setPdfBusy(`สร้าง PDF (${cur}/${tot})`)
      );
      triggerBlobDownload(res.blob, res.file.name);
      onToast?.(
        `ดาวน์โหลด PDF มาตรฐาน สพฐ. (${res.pageCount} หน้า A4 · TH Sarabun 16pt ตรงตัวอย่าง 100%) สำเร็จ!`
      );
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy('');
    }
  };

  const handleDownloadWord = async () => {
    setWordBusy(true);
    try {
      await downloadGenuineDocxFromHtml(
        previewHtml,
        baseName,
        isPortrait ? 'portrait' : 'landscape'
      );
      onToast?.('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx) เรียบร้อย!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word (.docx) ไม่สำเร็จ');
    } finally {
      setWordBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-7xl h-[94vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-xs animate-popup-spring"
      >
        {/* Top Action Bar */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-700 text-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              มาตรฐาน สพฐ. · TH Sarabun New 16pt (หัวข้อตัวหนา 16pt/18pt) · PDF ตรงตัวอย่างก่อนพิมพ์ 100%
            </div>
            <h3 className="text-sm sm:text-base font-black">
              สตูดิโอออกรายงานผลวัดแววความสามารถพิเศษ 8 ด้าน ({isPortrait ? 'A4 แนวตั้ง' : 'A4 แนวนอน'})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(pdfBusy)}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-4 h-4" />}
              <span>{pdfBusy || 'ดาวน์โหลด PDF (.pdf) 100%'}</span>
            </button>
            <button
              type="button"
              disabled={wordBusy}
              onClick={() => void handleDownloadWord()}
              className="px-3.5 py-2 rounded-full bg-white text-indigo-800 hover:bg-indigo-50 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{wordBusy ? 'กำลังสร้าง...' : 'Word 365 (.docx)'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const win = iframeRef.current?.contentWindow;
                if (win) {
                  win.focus();
                  win.print();
                }
              }}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" /> สั่งพิมพ์ A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Template Selector Bar */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 shrink-0">
          {TEMPLATE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setTemplate(opt.id);
                onTemplateChange?.(opt.id);
              }}
              className={`px-3.5 py-1.5 rounded-full font-black text-[11px] transition cursor-pointer ${
                template === opt.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
              }`}
            >
              {opt.label}
            </button>
          ))}
          {isLoadingScope && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> กำลังซิงค์ข้อมูลขอบเขตรายงาน...
            </span>
          )}
        </div>

        {/* Exact A4 Live Preview Iframe */}
        <div className="flex-1 bg-slate-300 dark:bg-slate-950 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="OBEC Talent Screening A4 Report Preview"
            srcDoc={previewHtml}
            className="w-full h-full border-0 bg-slate-300"
          />
        </div>
      </div>
    </div>
  );
};
