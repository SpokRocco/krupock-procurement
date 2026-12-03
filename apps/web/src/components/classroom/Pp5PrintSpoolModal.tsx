import React, { useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest, getStoredSession } from '../../lib/apiClient';

export type Pp5ExportMode = 'FULL_PP5' | 'RANKING' | 'INDIVIDUAL_PP6';

interface Pp5PrintSpoolModalProps {
  open: boolean;
  documentId: string;
  documentTitle: string;
  initialMode?: Pp5ExportMode;
  onClose: () => void;
}

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export async function downloadAuthenticatedAcademicFile(
  urlPath: string,
  fallbackFilename: string
): Promise<void> {
  const session = getStoredSession();
  const headers = new Headers();
  if (session.accessToken) headers.set('Authorization', `Bearer ${session.accessToken}`);
  if (session.previewRole) headers.set('X-Preview-Role', session.previewRole);

  const res = await fetch(`${API_BASE}${urlPath}`, { headers });
  if (!res.ok) throw new Error('ดาวน์โหลดเอกสารไม่สำเร็จ');
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
}

export const Pp5PrintSpoolModal: React.FC<Pp5PrintSpoolModalProps> = ({
  open,
  documentId,
  documentTitle,
  initialMode = 'FULL_PP5',
  onClose,
}) => {
  const [mode, setMode] = useState<Pp5ExportMode>(initialMode);
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState('');
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!open || !documentId) return;
    let active = true;
    setLoading(true);
    apiRequest<{ ok: boolean; html: string }>(
      `/academic-docs/${documentId}/export/html?mode=${mode}`
    )
      .then((res) => {
        if (active) setHtml(res.html || '');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, documentId, mode]);

  if (!open) return null;

  const handlePrintSpool = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const handleWordDownload = async () => {
    setDownloading('word');
    try {
      await downloadAuthenticatedAcademicFile(
        `/academic-docs/${documentId}/export/word?mode=${mode}`,
        `${documentTitle}.doc`
      );
    } finally {
      setDownloading('');
    }
  };

  const handleExcelDownload = async () => {
    setDownloading('excel');
    try {
      await downloadAuthenticatedAcademicFile(
        `/academic-docs/${documentId}/export/excel`,
        `${documentTitle}.xlsx`
      );
    } finally {
      setDownloading('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col animate-popup-spring"
      >
        {/* Top Action Bar */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-700 via-violet-700 to-purple-700 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-[10.5px] font-extrabold text-amber-200 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> A4 Page-Locked Layout · TH Sarabun · Direct OS Print Spooling &amp; Google Docs
            </div>
            <h3 className="text-sm sm:text-base font-black truncate">{documentTitle}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handlePrintSpool}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-4 h-4" /> สั่งพิมพ์ทันที (Spooling / PDF A4)
            </button>
            <button
              type="button"
              disabled={downloading === 'word'}
              onClick={() => void handleWordDownload()}
              className="px-3.5 py-2 rounded-full bg-white text-indigo-800 hover:bg-indigo-50 font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              {downloading === 'word' ? 'กำลังสร้าง...' : 'Word / Google Docs (.doc)'}
            </button>
            <button
              type="button"
              disabled={downloading === 'excel'}
              onClick={() => void handleExcelDownload()}
              className="px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {downloading === 'excel' ? 'กำลังสร้าง...' : 'Excel (.xlsx)'}
            </button>
            <button
              type="button"
              aria-label="ปิดหน้าต่างตัวอย่างพิมพ์"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Report Type Switcher */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs shrink-0">
          {(
            [
              { id: 'FULL_PP5', label: 'เล่ม ปพ.5 เต็มรูปแบบ (A4 แนวนอน · ปก/คำชี้แจง/ตัวชี้วัด/เวลาเรียน/เกรด/อนุมัติ)' },
              { id: 'RANKING', label: 'แบบสรุปคะแนนรายชั้น เรียงอันดับ (A4 แนวตั้ง)' },
              { id: 'INDIVIDUAL_PP6', label: 'ใบแจ้งผลรายบุคคล ปพ.6 แจกผู้ปกครอง (A4 แนวตั้ง)' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-3.5 py-1.5 rounded-full font-extrabold cursor-pointer transition ${
                mode === m.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Exact A4 Preview Iframe */}
        <div className="flex-1 bg-slate-200 dark:bg-slate-950 overflow-hidden relative">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm font-bold text-slate-600">
              กำลังจัดหน้ากระดาษ A4 ฟอนต์ TH Sarabun...
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              title="A4 Print Spool Preview"
              srcDoc={html}
              className="w-full h-full border-0 bg-slate-200"
            />
          )}
        </div>
      </div>
    </div>
  );
};
