import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  Mail,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AcademicDocShareLogDto,
  apiRequest,
  getStoredSession,
  type Pp5ExportMode,
  type SocialSharePlatform,
} from '../../lib/apiClient';
import {
  buildSocialShareUrls,
  generateA4PdfFromIframe,
  triggerBlobDownload,
} from '../../lib/pdfGenerator';

export type { Pp5ExportMode };

interface Pp5PrintSpoolModalProps {
  open: boolean;
  documentId: string;
  documentTitle: string;
  initialMode?: Pp5ExportMode;
  initialOpenShare?: boolean;
  onClose: () => void;
}

interface ShareConfigResponse {
  ok: boolean;
  share_enabled: boolean;
  share_token: string | null;
  share_default_mode: Pp5ExportMode;
  share_views: number;
  share_logs: AcademicDocShareLogDto[];
  share_url_path: string;
  full_share_url: string;
  qr_data_url: string;
}

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export const PP5_REPORT_MODES: Array<{
  id: Pp5ExportMode;
  shortLabel: string;
  label: string;
  orientationTh: string;
}> = [
  {
    id: 'FULL_PP5',
    shortLabel: 'เล่ม ปพ.5 เต็ม',
    label: 'เล่ม ปพ.5 เต็มรูปแบบ (ปก · ตัวชี้วัด ๑.๑ · เวลาเรียน ✓/ป/ล/ข · เกรด · คุณลักษณะฯ)',
    orientationTh: 'A4 แนวนอน',
  },
  {
    id: 'RANKING',
    shortLabel: 'สรุปคะแนนเรียงอันดับ',
    label: 'แบบสรุปคะแนนรายชั้น เรียงอันดับ + เทียบค่าเฉลี่ยห้อง',
    orientationTh: 'A4 แนวตั้ง',
  },
  {
    id: 'INDIVIDUAL_PP6',
    shortLabel: 'ใบแจ้งผลรายบุคคล',
    label: 'ใบแจ้งผลการเรียนรายบุคคล (การ์ดขอบประ ตัดแจกผู้ปกครอง 3 ใบ/หน้า)',
    orientationTh: 'A4 แนวตั้ง',
  },
  {
    id: 'TRAITS_SUMMARY',
    shortLabel: 'สรุปคุณลักษณะฯ 8 ข้อ',
    label: 'สรุปคุณลักษณะฯ 8 ข้อ (3/2/1/0) · อ่านคิดฯ · สมรรถนะ & สถิติ',
    orientationTh: 'A4 แนวนอน',
  },
];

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
  initialOpenShare = false,
  onClose,
}) => {
  const [mode, setMode] = useState<Pp5ExportMode>(initialMode);
  const [html, setHtml] = useState('');
  const [fileBaseName, setFileBaseName] = useState(documentTitle);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [pdfProgress, setPdfProgress] = useState('');
  const [pageCount, setPageCount] = useState<number>(0);

  // Social & File Share Drawer state
  const [shareOpen, setShareOpen] = useState(initialOpenShare);
  const [shareState, setShareState] = useState<ShareConfigResponse | null>(null);
  const [shareLoading, setShareLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareNotice, setShareNotice] = useState('');

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (open) {
      setShareOpen(initialOpenShare);
      setShareNotice('');
    }
  }, [open, initialOpenShare]);

  useEffect(() => {
    if (!open || !documentId) return;
    let active = true;
    setLoading(true);
    apiRequest<{ ok: boolean; html: string; file_base_name?: string }>(
      `/academic-docs/${documentId}/export/html?mode=${mode}`
    )
      .then((res) => {
        if (!active) return;
        setHtml(res.html || '');
        setFileBaseName(res.file_base_name || documentTitle);
        const match = res.html?.match(/data-page-count="(\d+)"/);
        setPageCount(match ? Number(match[1]) : 0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, documentId, mode, documentTitle]);

  // Fetch share config whenever drawer opens or mode changes while open
  useEffect(() => {
    if (!open || !shareOpen || !documentId) return;
    let active = true;
    const origin = encodeURIComponent(window.location.origin);
    apiRequest<ShareConfigResponse>(
      `/academic-docs/${documentId}/share?mode=${mode}&origin=${origin}`
    )
      .then((res) => {
        if (active) setShareState(res);
      })
      .catch(() => {
        // Ignore silent fetch error
      });
    return () => {
      active = false;
    };
  }, [open, shareOpen, documentId, mode]);

  if (!open) return null;

  const notify = (msg: string) => {
    setShareNotice(msg);
    window.setTimeout(() => setShareNotice(''), 4200);
  };

  const handlePrintSpool = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const handlePdfDownload = async () => {
    if (!iframeRef.current || loading) return;
    setDownloading('pdf');
    setPdfProgress('กำลังจัดหน้า PDF...');
    try {
      const result = await generateA4PdfFromIframe(
        iframeRef.current,
        `${fileBaseName || documentTitle}.pdf`,
        (cur, tot) => setPdfProgress(`กำลังสร้าง PDF (${cur}/${tot})`)
      );
      triggerBlobDownload(result.blob, result.file.name);
      notify(`ดาวน์โหลดไฟล์ PDF (${result.pageCount} หน้า A4) เรียบร้อยแล้ว!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ PDF ได้');
    } finally {
      setDownloading('');
      setPdfProgress('');
    }
  };

  const handleWordDownload = async () => {
    setDownloading('word');
    try {
      await downloadAuthenticatedAcademicFile(
        `/academic-docs/${documentId}/export/word?mode=${mode}`,
        `${fileBaseName || documentTitle}.docx`
      );
      notify('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx) เรียบร้อยแล้ว');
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
      notify('ดาวน์โหลดไฟล์ Excel (.xlsx ครบ 5 ชีต) เรียบร้อยแล้ว');
    } finally {
      setDownloading('');
    }
  };

  const updateShareConfig = async (opts: { enabled?: boolean; regenerateToken?: boolean }) => {
    setShareLoading(true);
    try {
      const res = await apiRequest<ShareConfigResponse>(`/academic-docs/${documentId}/share`, {
        method: 'POST',
        body: JSON.stringify({
          enabled: opts.enabled,
          defaultMode: mode,
          regenerateToken: opts.regenerateToken,
          origin: window.location.origin,
        }),
      });
      setShareState(res);
      notify(
        res.share_enabled
          ? 'เปิดลิงก์แชร์รายงาน (พร้อม QR Code) เรียบร้อยแล้ว!'
          : 'ปิดการแชร์สาธารณะแล้ว (คุ้มครองข้อมูล PDPA)'
      );
      return res;
    } finally {
      setShareLoading(false);
    }
  };

  const ensureShareUrlReady = async (): Promise<string> => {
    if (shareState?.share_enabled && shareState.full_share_url) {
      return shareState.full_share_url;
    }
    const updated = await updateShareConfig({ enabled: true });
    return updated.full_share_url;
  };

  const recordShareLog = async (platform: SocialSharePlatform) => {
    try {
      const res = await apiRequest<{ ok: boolean; share_logs: AcademicDocShareLogDto[] }>(
        `/academic-docs/${documentId}/share-log`,
        {
          method: 'POST',
          body: JSON.stringify({ platform, mode }),
        }
      );
      setShareState((prev) => (prev ? { ...prev, share_logs: res.share_logs } : prev));
    } catch {
      // Non-blocking audit log
    }
  };

  const handleSocialShare = async (platform: 'LINE' | 'FACEBOOK' | 'X' | 'EMAIL') => {
    const url = await ensureShareUrlReady();
    if (!url) return;
    const modeInfo = PP5_REPORT_MODES.find((m) => m.id === mode);
    const urls = buildSocialShareUrls(
      url,
      documentTitle,
      `${modeInfo?.shortLabel || 'รายงาน ปพ.5'} · โรงเรียนบ้านหาดเค็ด`
    );
    await recordShareLog(platform);
    const targetUrl =
      platform === 'LINE'
        ? urls.line
        : platform === 'FACEBOOK'
        ? urls.facebook
        : platform === 'X'
        ? urls.x
        : urls.email;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    notify(`เปิดหน้าต่างแชร์ไปยัง ${platform} แล้วค่ะ`);
  };

  const handleCopyShareLink = async () => {
    const url = await ensureShareUrlReady();
    if (!url) return;
    await navigator.clipboard.writeText(url);
    await recordShareLog('COPY_LINK');
    setCopied(true);
    notify('คัดลอกลิงก์แชร์รายงานไปยังคลิปบอร์ดแล้ว!');
    window.setTimeout(() => setCopied(false), 2500);
  };

  const handleNativePdfShare = async () => {
    if (!iframeRef.current || loading) return;
    setDownloading('native-share');
    setPdfProgress('กำลังเตรียมไฟล์ PDF สำหรับแชร์...');
    try {
      const result = await generateA4PdfFromIframe(
        iframeRef.current,
        `${fileBaseName || documentTitle}.pdf`,
        (cur, tot) => setPdfProgress(`เตรียม PDF (${cur}/${tot})`)
      );
      await recordShareLog('NATIVE_PDF');

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && nav.canShare?.({ files: [result.file] })) {
        await nav.share({
          title: documentTitle,
          text: `รายงานเอกสารประเมินผล ${documentTitle} — โรงเรียนบ้านหาดเค็ด`,
          files: [result.file],
        });
        notify('แชร์ไฟล์ PDF ผ่านระบบของเครื่องเรียบร้อยแล้ว!');
      } else {
        // Desktop fallback: download the real PDF immediately & copy public share link if active
        triggerBlobDownload(result.blob, result.file.name);
        notify(
          'เบราว์เซอร์เดสก์ท็อปไม่รองรับการส่งไฟล์ตรง จึงดาวน์โหลดไฟล์ .pdf ให้ทันที — ลากส่งเข้า LINE / Facebook ได้เลยค่ะ'
        );
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        notify(err instanceof Error ? err.message : 'ไม่สามารถแชร์ไฟล์ PDF ได้');
      }
    } finally {
      setDownloading('');
      setPdfProgress('');
    }
  };

  const activeModeMeta = PP5_REPORT_MODES.find((m) => m.id === mode);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1360px] h-[94vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col animate-popup-spring"
      >
        {/* Top Action Bar */}
        <div className="px-4 sm:px-5 py-3 bg-gradient-to-r from-indigo-700 via-violet-700 to-purple-700 text-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0">
            <div className="text-[10.5px] font-extrabold text-amber-200 flex flex-wrap items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>A4 Page-Locked · TH Sarabun</span>
              {activeModeMeta && (
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-white">
                  {activeModeMeta.orientationTh}
                  {pageCount > 0 ? ` · ${pageCount} หน้า` : ''}
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-black truncate">{documentTitle}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
            <button
              type="button"
              disabled={loading || downloading === 'pdf'}
              onClick={() => void handlePdfDownload()}
              className="px-3.5 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              {downloading === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>{downloading === 'pdf' ? pdfProgress || 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF (.pdf)'}</span>
            </button>

            <button
              type="button"
              disabled={downloading === 'word'}
              onClick={() => void handleWordDownload()}
              className="px-3 py-2 rounded-full bg-white text-indigo-800 hover:bg-indigo-50 font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{downloading === 'word' ? 'กำลังสร้าง...' : 'Word 365 (.docx)'}</span>
            </button>

            <button
              type="button"
              disabled={downloading === 'excel'}
              onClick={() => void handleExcelDownload()}
              className="px-3 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{downloading === 'excel' ? 'กำลังสร้าง...' : 'Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handlePrintSpool}
              className="px-3.5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-4 h-4" />
              <span>สั่งพิมพ์ Spooling</span>
            </button>

            <button
              type="button"
              onClick={() => setShareOpen((v) => !v)}
              className={`px-3.5 py-2 rounded-full font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition ${
                shareOpen
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-white/20 hover:bg-white/30 text-white border border-white/30'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>แชร์โซเชียล / QR</span>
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

        {/* Report Mode Switcher */}
        <div className="px-4 sm:px-5 py-2 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {PP5_REPORT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 rounded-full font-extrabold cursor-pointer transition text-[11.5px] ${
                  mode === m.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                }`}
              >
                {m.shortLabel}{' '}
                <span className={mode === m.id ? 'text-indigo-200' : 'text-slate-400'}>
                  ({m.orientationTh})
                </span>
              </button>
            ))}
          </div>

          {shareNotice && (
            <div className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              <span>{shareNotice}</span>
            </div>
          )}
        </div>

        {/* Main Body: A4 Preview + Collapsible Social Share Drawer */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Exact A4 Preview Iframe */}
          <div className="flex-1 bg-slate-200 dark:bg-slate-950 overflow-hidden relative">
            {loading ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                <span>กำลังจัดหน้ากระดาษ A4 ฟอนต์ TH Sarabun...</span>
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

          {/* Interactive Social & File Share Drawer */}
          {shareOpen && (
            <aside className="w-full sm:w-[360px] border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto p-4 space-y-4 shrink-0 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-black text-slate-900 dark:text-white text-sm">
                      ศูนย์แชร์รายงาน &amp; ส่งไฟล์
                    </h4>
                    <p className="text-[10.5px] text-slate-500">
                      LINE · Facebook · X · อีเมล · ส่งไฟล์ PDF ตรง
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShareOpen(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Direct Native PDF File Share */}
              <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 space-y-2">
                <div className="font-black text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5" /> ส่งไฟล์ PDF จริงไปยังแอปแชททันที
                </div>
                <p className="text-[11px] text-rose-800/80 dark:text-rose-200/80 leading-relaxed">
                  สร้างไฟล์ <b>.pdf</b> โหมด <b>{activeModeMeta?.shortLabel}</b> แล้วเรียกแชร์ตรงเข้า LINE / AirDrop / Messenger (หรือดาวน์โหลดไฟล์ทันทีบนเดสก์ท็อป)
                </p>
                <button
                  type="button"
                  disabled={loading || downloading === 'native-share'}
                  onClick={() => void handleNativePdfShare()}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {downloading === 'native-share' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {downloading === 'native-share'
                      ? pdfProgress || 'กำลังเตรียมไฟล์ PDF...'
                      : 'แชร์ / ส่งไฟล์ PDF (.pdf) ทันที'}
                  </span>
                </button>
              </div>

              {/* PDPA Public Link Toggle */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      ลิงก์แชร์รายงานสาธารณะ (PDPA)
                    </div>
                    <p className="text-[10.5px] text-slate-500 leading-relaxed">
                      เปิด/ปิดการเข้าถึงได้ตลอดเวลา ผู้รับเปิดดูหน้า A4 และดาวน์โหลด PDF/Word ได้โดยไม่ต้องล็อกอิน
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(shareState?.share_enabled)}
                    disabled={shareLoading}
                    onClick={() =>
                      void updateShareConfig({ enabled: !Boolean(shareState?.share_enabled) })
                    }
                    className={`relative w-12 h-6 rounded-full transition shrink-0 cursor-pointer ${
                      shareState?.share_enabled
                        ? 'bg-emerald-500'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        shareState?.share_enabled ? 'translate-x-6' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {shareState?.share_enabled && shareState.full_share_url && (
                  <div className="space-y-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <input
                        readOnly
                        value={shareState.full_share_url}
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink()}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                        <Globe className="w-3.5 h-3.5" /> เปิดแชร์อยู่ · เข้าชม {shareState.share_views} ครั้ง
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={shareState.full_share_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 dark:text-indigo-400 font-bold inline-flex items-center gap-0.5 hover:underline"
                        >
                          เปิดดู <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          title="สร้างรหัสลิงก์ใหม่ (ลิงก์เดิมจะใช้งานไม่ได้)"
                          onClick={() =>
                            void updateShareConfig({ enabled: true, regenerateToken: true })
                          }
                          className="text-slate-500 hover:text-indigo-600 inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> รีเซ็ต
                        </button>
                      </div>
                    </div>

                    {shareState.qr_data_url && (
                      <div className="flex flex-col items-center bg-white rounded-2xl border border-slate-200 p-3 gap-1.5">
                        <img
                          src={shareState.qr_data_url}
                          alt="QR Code แชร์รายงาน ปพ.5"
                          className="w-36 h-36 object-contain"
                        />
                        <span className="text-[10.5px] font-bold text-slate-600 inline-flex items-center gap-1">
                          <QrCode className="w-3.5 h-3.5 text-indigo-600" /> สแกน QR Code เพื่อเปิดดูรายงาน A4
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 1-Click Social Platform Share Buttons */}
              <div className="space-y-2">
                <div className="font-black text-slate-800 dark:text-slate-200">
                  แชร์ลิงก์รายงานไปยังโซเชียล (1 คลิก)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={shareLoading}
                    onClick={() => void handleSocialShare('LINE')}
                    className="py-2.5 px-3 rounded-xl bg-[#06C755] hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <span>LINE</span>
                  </button>
                  <button
                    type="button"
                    disabled={shareLoading}
                    onClick={() => void handleSocialShare('FACEBOOK')}
                    className="py-2.5 px-3 rounded-xl bg-[#1877F2] hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <span>Facebook</span>
                  </button>
                  <button
                    type="button"
                    disabled={shareLoading}
                    onClick={() => void handleSocialShare('X')}
                    className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <span>X (Twitter)</span>
                  </button>
                  <button
                    type="button"
                    disabled={shareLoading}
                    onClick={() => void handleSocialShare('EMAIL')}
                    className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>อีเมล</span>
                  </button>
                </div>
              </div>

              {/* Recent Share Audit History */}
              {shareState && shareState.share_logs.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] font-black text-slate-600 dark:text-slate-300">
                    ประวัติการแชร์ล่าสุด ({shareState.share_logs.length})
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {shareState.share_logs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between text-[10.5px] bg-slate-50 dark:bg-slate-950 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {log.platform} · {log.mode}
                        </span>
                        <span className="text-slate-400">
                          {new Date(log.created_at).toLocaleTimeString('th-TH', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};
