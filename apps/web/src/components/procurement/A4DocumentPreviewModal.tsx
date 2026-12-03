import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Printer, X } from 'lucide-react';
import {
  apiRequest,
  downloadAuthorizedFile,
  openAuthorizedPrintWindow,
} from '../../lib/apiClient';
import type { A4PageDto } from './procurementTypes';

interface A4DocumentPreviewModalProps {
  projectId: string | null;
  projectTitle?: string;
  mode?: 'FULL_EGP_BUNDLE' | 'SPEC_AND_ITEMS_DOC' | 'PO_OBEC_TEMPLATE' | 'USED_CODES_REPORT';
  initialUseThai?: boolean;
  initialItemsPerPage?: number;
  onClose: () => void;
}

export const A4DocumentPreviewModal: React.FC<A4DocumentPreviewModalProps> = ({
  projectId,
  projectTitle,
  mode = 'FULL_EGP_BUNDLE',
  initialUseThai = true,
  initialItemsPerPage = 8,
  onClose,
}) => {
  const [activeMode, setActiveMode] = useState(mode);
  const [useThai, setUseThai] = useState(initialUseThai);
  const [itemsPerPage, setItemsPerPage] = useState(initialItemsPerPage);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [exportErr, setExportErr] = useState('');

  const isCodeReport = activeMode === 'USED_CODES_REPORT';
  const previewPath = isCodeReport
    ? `/procurement/codes/report/preview?useThai=${useThai}`
    : `/procurement/projects/${projectId}/preview?mode=${activeMode}&useThai=${useThai}&itemsPerPage=${itemsPerPage}`;

  const { data, isLoading } = useQuery({
    queryKey: ['proc-doc-preview', previewPath],
    enabled: Boolean(projectId || isCodeReport),
    queryFn: () =>
      apiRequest<{ ok: boolean; pages: A4PageDto[]; fullHtml: string }>(previewPath),
  });

  if (!projectId && !isCodeReport) return null;

  const pages = data?.pages || [];
  const safeIdx = Math.min(activePageIdx, Math.max(0, pages.length - 1));
  const currentPage = pages[safeIdx];

  const docxPath = isCodeReport
    ? `/procurement/codes/report/docx?useThai=${useThai}`
    : `/procurement/projects/${projectId}/export/docx?mode=${activeMode}&useThai=${useThai}&itemsPerPage=${itemsPerPage}`;
  const pdfPath = isCodeReport
    ? `/procurement/codes/report/pdf-html?useThai=${useThai}`
    : `/procurement/projects/${projectId}/export/pdf-html?mode=${activeMode}&useThai=${useThai}&itemsPerPage=${itemsPerPage}`;

  const wrapSinglePageHtml = (innerHtml: string) => `
    <!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet"/>
    <style>
      body{font-family:'TH SarabunIT๙','TH SarabunPSK','Sarabun',serif;font-size:16pt;line-height:1.45;color:#000;margin:0;padding:18mm 18mm 18mm 22mm;background:#fff;}
      .ref-strip{display:flex;justify-content:space-between;font-size:11.5pt;border-bottom:1px solid #94a3b8;padding-bottom:4px;margin-bottom:10px;color:#334155;}
      .doc-heading{font-size:18pt;font-weight:700;text-align:center;margin:6px 0 10px 0;}
      .obec-table{width:100%;border-collapse:collapse;margin:8px 0;font-size:14pt;}
      .obec-table th,.obec-table td{border:1px solid #000;padding:4px 6px;vertical-align:top;}
      .obec-table th{background:#f8fafc;font-weight:700;}
      p{margin:4px 0;}
    </style></head><body>${innerHtml}</body></html>`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header Bar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-amber-600">
              TH SarabunIT๙ / TH SarabunPSK · แบ่งหน้า A4 คงตำแหน่งหัวเรื่อง 100%
            </div>
            <h3 className="text-sm sm:text-base font-extrabold">
              {projectTitle || 'รายงานเอกสารราชการ A4'} ({pages.length} หน้า)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {!isCodeReport && (
              <select
                value={activeMode}
                onChange={(e) => {
                  setActiveMode(e.target.value as typeof activeMode);
                  setActivePageIdx(0);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold"
              >
                <option value="FULL_EGP_BUNDLE">ชุดเอกสารจัดซื้อครบชุด (e-GP)</option>
                <option value="SPEC_AND_ITEMS_DOC">เฉพาะตารางรายการ/สเปก (แยก 2 หน้า)</option>
                <option value="PO_OBEC_TEMPLATE">เฉพาะใบสั่งซื้อ (แบบ สพฐ.)</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setUseThai((t) => !t)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
            >
              {useThai ? 'เลขไทยทั้งหมด (๐-๙)' : 'เลขอารบิก (0-9)'}
            </button>

            {!isCodeReport && (
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                แถว/หน้าแรก:
                <input
                  type="number"
                  min={4}
                  max={20}
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value) || 8);
                    setActivePageIdx(0);
                  }}
                  className="w-12 rounded-lg border border-slate-200 dark:border-slate-700 px-1.5 py-1 text-center"
                />
              </label>
            )}

            <button
              type="button"
              onClick={async () => {
                setExportErr('');
                try {
                  await downloadAuthorizedFile(docxPath, 'KRUPOCK_eGP_Doc.docx');
                } catch (err) {
                  setExportErr(err instanceof Error ? err.message : 'Error');
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> ส่งออก .DOCX (Word/Docs)
            </button>

            <button
              type="button"
              onClick={async () => {
                setExportErr('');
                try {
                  await openAuthorizedPrintWindow(pdfPath);
                } catch (err) {
                  setExportErr(err instanceof Error ? err.message : 'Error');
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ / บันทึก PDF A4
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {exportErr && (
          <div className="px-4 py-2 bg-rose-50 text-rose-700 text-xs font-bold">{exportErr}</div>
        )}

        {/* Discrete Page Tabs + A4 Canvas */}
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          <div className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-3 space-y-1.5 overflow-y-auto bg-slate-50 dark:bg-slate-950/40 shrink-0">
            <div className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wide px-1">
              สารบัญหน้า A4 (Fixed Break)
            </div>
            {pages.map((p, idx) => (
              <button
                key={`${p.sectionCode}-${p.pageNumber}`}
                type="button"
                onClick={() => setActivePageIdx(idx)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs transition cursor-pointer flex items-start gap-2 ${
                  safeIdx === idx
                    ? 'bg-slate-900 text-white dark:bg-indigo-600 font-bold'
                    : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <div>
                  <div>หน้า {p.pageNumber}</div>
                  <div className="text-[11px] opacity-85 line-clamp-2">{p.title}</div>
                  {p.isContinuationTablePage && (
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                      ตารางต่อหน้า 2 (แยกหัวเรื่อง)
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>

          <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-4 overflow-auto">
            {isLoading ? (
              <div className="h-[780px] max-w-[210mm] mx-auto bg-white/80 rounded-lg animate-pulse" />
            ) : currentPage ? (
              <div className="max-w-[210mm] mx-auto bg-white shadow-2xl rounded-xs overflow-hidden">
                <iframe
                  title={`A4 Page ${currentPage.pageNumber}`}
                  srcDoc={wrapSinglePageHtml(currentPage.html)}
                  className="w-full min-h-[1060px] border-0"
                />
              </div>
            ) : (
              <div className="text-center text-xs text-slate-500 py-16">ไม่พบหน้าเอกสาร</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
