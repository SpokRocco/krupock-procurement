import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { Pp5ExportMode } from '../lib/apiClient';
import {
  buildSocialShareUrls,
  generateA4PdfFromIframe,
  triggerBlobDownload,
} from '../lib/pdfGenerator';
import { PP5_REPORT_MODES } from '../components/classroom/Pp5PrintSpoolModal';

interface PublicSharedPp5PageProps {
  token: string;
  initialMode?: Pp5ExportMode;
}

interface SharedReportPayload {
  ok: boolean;
  mode: Pp5ExportMode;
  title: string;
  file_base_name: string;
  school_name: string;
  affiliation: string;
  subject_name: string;
  subject_code: string;
  grade_level: string;
  room_number: string;
  semester: string;
  academic_year: string;
  teacher_name: string;
  share_views: number;
  html: string;
  error?: string;
}

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export const PublicSharedPp5Page: React.FC<PublicSharedPp5PageProps> = ({
  token,
  initialMode = 'FULL_PP5',
}) => {
  const [mode, setMode] = useState<Pp5ExportMode>(initialMode);
  const [data, setData] = useState<SharedReportPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [pdfBusy, setPdfBusy] = useState('');
  const [copied, setCopied] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`${API_BASE}/academic-docs/shared/${encodeURIComponent(token)}?mode=${mode}`)
      .then(async (res) => {
        const json = (await res.json()) as SharedReportPayload;
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'ไม่พบรายงานที่แชร์หรือลิงก์ถูกปิดแล้ว');
        }
        return json;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'โหลดรายงานไม่สำเร็จ');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, mode]);

  const handleDownloadPdf = async () => {
    if (!iframeRef.current || !data) return;
    setPdfBusy('กำลังสร้าง PDF...');
    try {
      const res = await generateA4PdfFromIframe(
        iframeRef.current,
        `${data.file_base_name || data.title}.pdf`,
        (cur, tot) => setPdfBusy(`สร้าง PDF (${cur}/${tot})`)
      );
      triggerBlobDownload(res.blob, res.file.name);
    } finally {
      setPdfBusy('');
    }
  };

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-[28px] bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900 p-7 text-center space-y-4 shadow-xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white">
            ไม่สามารถเปิดดูรายงานนี้ได้
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{error}</p>
          <a
            href="/"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black"
          >
            กลับหน้าหลัก KRUPOCK.COM
          </a>
        </div>
      </div>
    );
  }

  const shareUrls = buildSocialShareUrls(
    window.location.href,
    data?.title || 'รายงานเอกสาร ปพ.5',
    data ? `${data.school_name} · ${data.subject_name} ${data.grade_level}/${data.room_number}` : ''
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-200 dark:bg-slate-950">
      {/* Top Public Viewer Header */}
      <header className="px-4 sm:px-6 py-3 bg-gradient-to-r from-indigo-800 via-violet-700 to-purple-700 text-white shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10.5px] font-extrabold text-amber-200 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>KRUPOCK.COM · รายงานเอกสารประเมินผลสาธารณะ (โหมดอ่านและดาวน์โหลด)</span>
          </div>
          <h1 className="text-sm sm:text-base font-black truncate">
            {data?.title || 'กำลังโหลดรายงาน...'}
          </h1>
          {data && (
            <p className="text-[11px] text-white/85 truncate">
              {data.school_name} · รายวิชา {data.subject_name} ({data.subject_code}) ชั้น{' '}
              {data.grade_level}/{data.room_number} ภาคเรียนที่ {data.semester}/{data.academic_year}{' '}
              · ครูผู้สอน {data.teacher_name}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={loading || Boolean(pdfBusy)}
            onClick={() => void handleDownloadPdf()}
            className="px-3.5 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
          >
            {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-4 h-4" />}
            <span>{pdfBusy || 'ดาวน์โหลด PDF (.pdf)'}</span>
          </button>

          <a
            href={`${API_BASE}/academic-docs/shared/${encodeURIComponent(token)}/word?mode=${mode}`}
            className="px-3 py-2 rounded-full bg-white text-indigo-800 hover:bg-indigo-50 font-extrabold inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" /> Word 365 (.docx)
          </a>

          <a
            href={`${API_BASE}/academic-docs/shared/${encodeURIComponent(token)}/excel`}
            className="px-3 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
          </a>

          <button
            type="button"
            disabled={loading}
            onClick={handlePrint}
            className="px-3.5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> สั่งพิมพ์ A4
          </button>
        </div>
      </header>

      {/* Mode Tabs + Social Re-Share Bar */}
      <div className="px-4 sm:px-6 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {PP5_REPORT_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-3 py-1.5 rounded-full font-extrabold cursor-pointer transition text-[11.5px] ${
                mode === m.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50'
              }`}
            >
              {m.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <a
            href={shareUrls.line}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1 rounded-full bg-[#06C755] text-white font-extrabold"
          >
            แชร์ LINE
          </a>
          <a
            href={shareUrls.facebook}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1 rounded-full bg-[#1877F2] text-white font-extrabold"
          >
            Facebook
          </a>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="px-2.5 py-1 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</span>
          </button>
        </div>
      </div>

      {/* Live A4 Sheet Container */}
      <main className="flex-1 min-h-[75vh] relative">
        {loading ? (
          <div className="h-[75vh] flex flex-col items-center justify-center gap-2 text-sm font-bold text-slate-600">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
            <span>กำลังโหลดเอกสาร A4 ภาษาไทย...</span>
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            title="Public Shared A4 Report"
            srcDoc={data?.html || ''}
            className="w-full h-[calc(100vh-120px)] border-0 bg-slate-200"
          />
        )}
      </main>
    </div>
  );
};
