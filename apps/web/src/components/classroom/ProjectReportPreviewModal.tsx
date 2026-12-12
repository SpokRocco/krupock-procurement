import React, { useMemo, useRef, useState } from 'react';
import { FileDown, FileText, Loader2, Printer, Save, X } from 'lucide-react';
import { downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../../lib/pdfGenerator';
import { buildProjectReportOfficialA4Html } from './projectReportHtmlBuilder';
import type { ProjectReportPayload } from './projectReportTypes';
import {
  loadSavedReportTemplateConfig,
  ReportTemplateSettingsPanel,
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

interface ProjectReportPreviewModalProps {
  open: boolean;
  onClose: () => void;
  data: ProjectReportPayload;
  teacherSuggestions?: string[];
  onSaveToSupabase?: () => void;
  saving?: boolean;
  onToast?: (msg: string) => void;
}

export const ProjectReportPreviewModal: React.FC<ProjectReportPreviewModalProps> = ({
  open,
  onClose,
  data,
  teacherSuggestions = [],
  onSaveToSupabase,
  saving = false,
  onToast,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const [tpl, setTpl] = useState<ReportTemplateConfig>(() =>
    loadSavedReportTemplateConfig('project_implementation_report', {
      schoolName: data.schoolName || 'โรงเรียนบ้านหาดเค็ด',
      affiliation: data.educationArea || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      teacherName: data.responsibleName || '',
      teacherPosition: 'ผู้รับผิดชอบโครงการ',
      directorName: data.directorName || '',
      directorPosition: 'ผู้อำนวยการสถานศึกษา',
      showDirectorSign: true,
      showReportDate: true,
    })
  );

  // Sync when modal opens with latest project form values
  React.useEffect(() => {
    if (!open) return;
    setTpl((prev) => ({
      ...prev,
      schoolName: data.schoolName || prev.schoolName,
      affiliation: data.educationArea || prev.affiliation,
      teacherName: data.responsibleName || prev.teacherName,
      directorName: data.directorName || prev.directorName,
    }));
  }, [open, data.schoolName, data.educationArea, data.responsibleName, data.directorName]);

  const effectiveData = useMemo<ProjectReportPayload>(
    () => ({
      ...data,
      schoolName: tpl.schoolName.trim() || data.schoolName,
      educationArea: tpl.affiliation.trim() || data.educationArea,
      responsibleName: tpl.teacherName.trim() || data.responsibleName,
      directorName: tpl.directorName.trim() || data.directorName,
    }),
    [data, tpl]
  );

  const effDateThai = tpl.showReportDate ? resolveEffectiveReportDateThai(tpl) : undefined;

  const previewHtml = useMemo(
    () =>
      buildProjectReportOfficialA4Html(effectiveData, {
        forWord: false,
        customFooterText: tpl.footerText.trim() || undefined,
        reportDateOverrideThai: tpl.reportDateMode === 'custom' ? effDateThai : undefined,
      }),
    [effectiveData, tpl.footerText, tpl.reportDateMode, effDateThai]
  );

  if (!open) return null;

  const safeTitle = (data.projectName || 'รายงานผลการดำเนินงานโครงการ')
    .replace(/[\\/:*?"<>|]/g, '')
    .slice(0, 48);
  const baseName = `รายงานโครงการ_${data.projectCode || '01'}_${safeTitle}_${data.academicYear || '2569'}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${baseName}.pdf`);
      triggerBlobDownload(res.blob, `${baseName}.pdf`);
      onToast?.(
        `ดาวน์โหลด PDF รายงานผลการดำเนินงานโครงการ (${res.pageCount} หน้า A4 · ฟอนต์ TH Sarabun New ตรงตัวอย่าง 100%) สำเร็จ!`
      );
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadWord = async () => {
    try {
      const html = buildProjectReportOfficialA4Html(effectiveData, {
        forWord: true,
        customFooterText: tpl.footerText.trim() || undefined,
        reportDateOverrideThai: tpl.reportDateMode === 'custom' ? effDateThai : undefined,
      });
      await downloadGenuineDocxFromHtml(html, baseName, 'portrait');
      onToast?.('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx) เรียบร้อย!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word (.docx) ไม่สำเร็จ');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[94vh] rounded-[28px] bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Top Action Bar */}
        <div className="px-5 py-3 bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-black">
              พรีวิวเอกสารรายงานผลการดำเนินงานโครงการ (ฉบับสมบูรณ์มาตรฐาน สพฐ. · A4 แนวตั้ง)
            </h3>
            <p className="text-[11px] text-white/90">
              {data.projectName || 'ยังไม่ได้ระบุชื่อโครงการ'} · ครบทั้งปก คำนำ สารบัญ บันทึกข้อความ แบบรายงาน 13 ข้อ ประเมินผล ภาคผนวก แบบสรุป นิเทศ ความก้าวหน้า และประเมินโครงการ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onSaveToSupabase && (
              <button
                type="button"
                disabled={saving}
                onClick={onSaveToSupabase}
                className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer shadow disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                บันทึกลง Supabase
              </button>
            )}
            <button
              type="button"
              data-testid="project-report-download-pdf-btn"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="px-3.5 py-1.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow disabled:opacity-60"
            >
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              {pdfBusy ? 'กำลังสร้าง PDF...' : 'PDF (.pdf)'}
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadWord()}
              className="px-3.5 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow"
            >
              <FileText className="w-3.5 h-3.5" /> Word 365 (.docx)
            </button>
            <button
              type="button"
              onClick={() => {
                iframeRef.current?.contentWindow?.focus();
                iframeRef.current?.contentWindow?.print();
              }}
              className="px-3.5 py-1.5 rounded-full bg-white text-blue-800 hover:bg-blue-50 font-black inline-flex items-center gap-1 cursor-pointer shadow"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ A4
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

        {/* Universal Pre-Print Report Template Settings Bar */}
        <ReportTemplateSettingsPanel
          value={tpl}
          onChange={setTpl}
          storageKey="project_implementation_report"
          teacherSuggestions={teacherSuggestions}
          showCoverFields={false}
          onSavedToast={onToast}
        />

        {/* Live A4 Portrait Preview */}
        <div className="flex-1 bg-slate-200 dark:bg-slate-950 p-3 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="พรีวิวเอกสารรายงานผลการดำเนินงานโครงการ A4"
            srcDoc={previewHtml}
            className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
          />
        </div>
      </div>
    </div>
  );
};
