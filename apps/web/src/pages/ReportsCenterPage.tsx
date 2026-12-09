import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { apiRequest, buildReportDownloadUrl } from '../lib/apiClient';
import { ExecutiveAnalyticsReportStudioModal } from '../components/ExecutiveAnalyticsReportStudioModal';

const TEMPLATES = [
  { code: 'OBEC_MEMO', title: '1. บันทึกข้อความขออนุมัติ (OBEC_MEMO)', desc: 'ตราครุฑ 1.5 ซม. ตามระเบียบสารบรรณ' },
  { code: 'PP5_SUMMARY', title: '2. แบบสรุปผลสัมฤทธิ์ ปพ.5 (PP5_SUMMARY)', desc: 'สรุปคะแนนตัวชี้วัดและระดับเกรด 8 ระดับ' },
  { code: 'ASSET_REGISTER', title: '3. ทะเบียนคุมทรัพย์สิน หค. (ASSET_REGISTER)', desc: 'บัญชีครุภัณฑ์และรายงานตรวจนับประจำปี' },
  { code: 'PROJECT_EVAL_3STD', title: '4. รายงานโครงการ 3 มาตรฐาน (PROJECT_EVAL_3STD)', desc: 'รวมโครงการ Sony TFP และนวัตกรรมน้องลิ้นจี่' },
];

export const ReportsCenterPage: React.FC<{ initialTemplate?: string }> = ({
  initialTemplate = 'OBEC_MEMO',
}) => {
  const [templateCode, setTemplateCode] = useState(initialTemplate);
  const [numeralStyle, setNumeralStyle] = useState<'arabic' | 'thai'>('arabic');
  const [includeGaruda, setIncludeGaruda] = useState(true);
  const [execStudioOpen, setExecStudioOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['report-preview', templateCode, numeralStyle, includeGaruda],
    queryFn: () =>
      apiRequest<{ ok: boolean; html: string }>(
        `/reports/preview?templateCode=${templateCode}&numeralStyle=${numeralStyle}&includeGaruda=${includeGaruda}`
      ),
  });

  const handlePrintPdf = () => {
    const url = buildReportDownloadUrl(templateCode, 'html', numeralStyle, includeGaruda);
    const win = window.open(url, '_blank', 'width=960,height=850');
    win?.addEventListener('load', () => {
      setTimeout(() => win.print(), 350);
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
              <Award className="w-5 h-5 text-indigo-600" />
              ศูนย์รายงานทางราชการ สพฐ. (PDF A4 Sarabun &amp; ExcelJS)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ระยะขอบมาตรฐานราชการ (บน 2.5 ซม. · ซ้าย 3 ซม. · ขวา 2 ซม. · ล่าง 2 ซม.) พร้อม QR Code รับรอง
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setExecStudioOpen(true)}
              className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-105 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" /> รายงานสถิติ Dashboard (แยก / ร่วมรายเดือน / เล่มรวม A4)
            </button>
            <button
              type="button"
              onClick={() => setNumeralStyle((s) => (s === 'arabic' ? 'thai' : 'arabic'))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              {numeralStyle === 'thai' ? 'เลขไทย (๐-๙)' : 'เลขอารบิก (0-9)'}
            </button>
            <button
              type="button"
              onClick={() => setIncludeGaruda((g) => !g)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              {includeGaruda ? 'แสดงตราครุฑ' : 'ไม่แสดงตราครุฑ'}
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ A4 / Save PDF
            </button>
            <a
              href={buildReportDownloadUrl(templateCode, 'excel', numeralStyle, includeGaruda)}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> ส่งออก Excel (.xlsx)
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {TEMPLATES.map((t) => (
            <button
              key={t.code}
              type="button"
              onClick={() => setTemplateCode(t.code)}
              className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                templateCode === t.code
                  ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50'
                  : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-extrabold flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                {t.title}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">{t.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-900 p-4 overflow-x-auto">
        {isLoading ? (
          <div className="h-96 bg-white/70 rounded-xl animate-pulse" />
        ) : (
          <div className="max-w-[210mm] mx-auto bg-white text-black shadow-xl rounded-sm overflow-hidden obec-report-paper">
            <iframe
              title="OBEC Report Preview"
              srcDoc={data?.html || ''}
              className="w-full min-h-[950px] border-0"
            />
          </div>
        )}
      </div>

      <ExecutiveAnalyticsReportStudioModal
        open={execStudioOpen}
        onClose={() => setExecStudioOpen(false)}
        initialMode="FULL_BOUND_BOOK"
      />
    </div>
  );
};
