import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import type { TeacherTimetableSlotDto, TimetableColorKey } from '../../lib/apiClient';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../../lib/pdfGenerator';

interface TimetableA4ExportModalProps {
  open: boolean;
  onClose: () => void;
  slots: TeacherTimetableSlotDto[];
  teacherName: string;
  teacherPosition?: string;
  schoolName: string;
  affiliation: string;
  semester: string;
  academicYear: string;
  termLabel: string;
  academicHeadName?: string;
  directorName?: string;
  onToast?: (msg: string) => void;
}

const DAYS_LIST: Array<{ id: 1 | 2 | 3 | 4 | 5; full: string; accent: string }> = [
  { id: 1, full: 'วันจันทร์', accent: '#f59e0b' },
  { id: 2, full: 'วันอังคาร', accent: '#ec4899' },
  { id: 3, full: 'วันพุธ', accent: '#10b981' },
  { id: 4, full: 'วันพฤหัสบดี', accent: '#f97316' },
  { id: 5, full: 'วันศุกร์', accent: '#0ea5e9' },
];

const COLOR_HEX: Record<TimetableColorKey, { bg: string; border: string; text: string }> = {
  emerald: { bg: '#ecfdf5', border: '#10b981', text: '#065f46' },
  sky: { bg: '#f0f9ff', border: '#0ea5e9', text: '#075985' },
  rose: { bg: '#fff1f2', border: '#f43f5e', text: '#9f1239' },
  amber: { bg: '#fffbeb', border: '#f59e0b', text: '#92400e' },
  violet: { bg: '#f5f3ff', border: '#8b5cf6', text: '#5b21b6' },
  orange: { bg: '#fff7ed', border: '#ff5200', text: '#9a3412' },
  teal: { bg: '#f0fdfa', border: '#14b8a6', text: '#115e59' },
  indigo: { bg: '#eef2ff', border: '#4f46e5', text: '#3730a3' },
};

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildTimetableA4LandscapeHtml(params: {
  slots: TeacherTimetableSlotDto[];
  docTitle: string;
  teacherName: string;
  teacherPosition?: string;
  schoolName: string;
  affiliation: string;
  termText: string;
  academicHeadName?: string;
  directorName?: string;
  forWord?: boolean;
}): string {
  const {
    slots,
    docTitle,
    teacherName,
    teacherPosition,
    schoolName,
    affiliation,
    termText,
    academicHeadName,
    directorName,
    forWord = false,
  } = params;

  const slotMap = new Map<string, TeacherTimetableSlotDto>();
  const coveredSet = new Set<string>();
  let totalPeriods = 0;

  for (const s of slots) {
    const span = s.period_span === 2 && s.period_no !== 3 && s.period_no !== 7 ? 2 : 1;
    slotMap.set(`${s.day_of_week}-${s.period_no}`, s);
    totalPeriods += span;
    if (span === 2) {
      coveredSet.add(`${s.day_of_week}-${s.period_no + 1}`);
    }
  }

  const renderCells = (dayId: 1 | 2 | 3 | 4 | 5, periods: number[]) => {
    const htmlParts: string[] = [];
    for (const p of periods) {
      if (coveredSet.has(`${dayId}-${p}`)) continue;
      const s = slotMap.get(`${dayId}-${p}`);
      if (!s) {
        htmlParts.push('<td class="empty-cell">-</td>');
        continue;
      }
      const span = s.period_span === 2 && p !== 3 && p !== 7 ? 2 : 1;
      const palette = COLOR_HEX[s.color_key] || COLOR_HEX.emerald;
      const spanBadge =
        span === 2
          ? `<div class="span-tag">2 ชม.ติดกัน (${esc(s.start_time)}–${esc(s.end_time)})</div>`
          : '';
      htmlParts.push(
        `<td ${span === 2 ? 'colspan="2"' : ''} class="slot-cell" style="background:${palette.bg};border-left:3.5pt solid ${palette.border};">` +
          `<div class="subj-name" style="color:${palette.text};">${esc(s.subject_name)}</div>` +
          `<div class="subj-meta">${esc(s.subject_code || '-')} · ชั้น ${esc(s.grade_level)}/${esc(s.room_number)}</div>` +
          (s.classroom_location
            ? `<div class="subj-room">${esc(s.classroom_location)}</div>`
            : '') +
          spanBadge +
          `</td>`
      );
    }
    return htmlParts.join('');
  };

  const rowsHtml = DAYS_LIST.map((d, idx) => {
    const morning = renderCells(d.id, [1, 2, 3]);
    const lunch =
      idx === 0
        ? `<td rowspan="5" class="lunch-col"><div class="lunch-text">พัก<br/>กลาง<br/>วัน<br/><span style="font-size:11pt;font-weight:400;">11:30<br/>–<br/>12:30</span></div></td>`
        : '';
    const afternoon = renderCells(d.id, [4, 5, 6, 7]);
    return `<tr><th class="day-col" style="border-left:4pt solid ${d.accent};">${esc(d.full)}</th>${morning}${lunch}${afternoon}</tr>`;
  }).join('');

  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const directorLine = directorName?.trim()
    ? `(${esc(directorName.trim())})`
    : '(...........................................)';
  const headLine = academicHeadName?.trim()
    ? `(${esc(academicHeadName.trim())})`
    : '(...........................................)';

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)} — ${esc(teacherName)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap');
    @page { size: A4 landscape; margin: 7mm 9mm; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.7cm 0.9cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH SarabunPSK", "TH Sarabun New", "Sarabun", sans-serif;
      font-size: 16pt;
      color: #111827;
      margin: 0;
      padding: ${forWord ? '0' : '12px'};
      background: ${forWord ? '#ffffff' : '#e2e8f0'};
    }
    .a4-page {
      background: #ffffff;
      ${
        forWord
          ? 'width: 100%;'
          : 'width: 297mm; min-height: 210mm; margin: 0 auto; padding: 7mm 9mm; box-shadow: 0 8px 28px rgba(15,23,42,0.16); border-radius: 2px;'
      }
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .doc-header { text-align: center; margin-bottom: 6pt; }
    .doc-title { font-size: 20pt; font-weight: 700; line-height: 1.15; margin: 0; color: #0f172a; }
    .doc-school { font-size: 16pt; font-weight: 700; line-height: 1.2; margin: 1pt 0 0; color: #1e293b; }
    .doc-meta {
      margin-top: 4pt;
      padding: 4pt 10pt;
      background: #f8fafc;
      border: 0.8pt solid #cbd5e1;
      border-radius: 4pt;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 15pt;
    }
    table.tt-grid {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin-top: 4pt;
    }
    table.tt-grid th, table.tt-grid td {
      border: 0.9pt solid #334155;
      padding: 4pt 3pt;
      vertical-align: middle;
      text-align: center;
    }
    table.tt-grid thead th {
      background: #e2e8f0;
      font-weight: 700;
      font-size: 14pt;
      line-height: 1.15;
    }
    .time-sub { font-size: 11.5pt; font-weight: 400; color: #475569; }
    .day-col {
      background: #f1f5f9;
      font-weight: 700;
      font-size: 14.5pt;
      width: 9%;
    }
    .lunch-col {
      background: #fef3c7;
      color: #92400e;
      font-weight: 700;
      font-size: 13pt;
      line-height: 1.2;
      width: 6.5%;
    }
    .empty-cell { color: #cbd5e1; font-size: 14pt; height: 54pt; }
    .slot-cell { height: 54pt; line-height: 1.15; padding: 3pt 4pt !important; }
    .subj-name { font-size: 14pt; font-weight: 700; }
    .subj-meta { font-size: 12.5pt; font-weight: 600; color: #334155; margin-top: 1pt; }
    .subj-room { font-size: 11.5pt; color: #475569; }
    .span-tag {
      display: inline-block;
      margin-top: 2pt;
      padding: 0.5pt 5pt;
      background: #ffffff;
      border: 0.6pt solid #94a3b8;
      border-radius: 99px;
      font-size: 10.5pt;
      font-weight: 700;
      color: #0f172a;
    }
    table.sig-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10pt;
    }
    table.sig-table td {
      border: none;
      text-align: center;
      vertical-align: top;
      font-size: 14.5pt;
      line-height: 1.3;
      width: 33.33%;
      padding: 2pt 6pt;
    }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { box-shadow: none !important; margin: 0 !important; padding: 0 !important; min-height: auto !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : 'a4-page timetable-a4-landscape'}" data-orientation="landscape">
    <div>
      <div class="doc-header">
        <div class="doc-title">${esc(docTitle)} · ${esc(termText)}</div>
        <div class="doc-school">${esc(schoolName)} ${affiliation ? `(${esc(affiliation)})` : ''}</div>
        <div class="doc-meta">
          <span><b>ครูผู้สอน:</b> ${esc(teacherName)}${teacherPosition ? ` (${esc(teacherPosition)})` : ''}</span>
          <span><b>จำนวนภาระงานสอนรวม:</b> ${totalPeriods} คาบ/สัปดาห์</span>
        </div>
      </div>

      <table class="tt-grid">
        <thead>
          <tr>
            <th style="width:9%;">วัน / คาบ</th>
            <th>คาบที่ 1<br/><span class="time-sub">08:30–09:30</span></th>
            <th>คาบที่ 2<br/><span class="time-sub">09:30–10:30</span></th>
            <th>คาบที่ 3<br/><span class="time-sub">10:30–11:30</span></th>
            <th style="width:6.5%;background:#fde68a;">พักกลางวัน<br/><span class="time-sub">11:30–12:30</span></th>
            <th>คาบที่ 4<br/><span class="time-sub">12:30–13:30</span></th>
            <th>คาบที่ 5<br/><span class="time-sub">13:30–14:30</span></th>
            <th>คาบที่ 6<br/><span class="time-sub">14:30–15:30</span></th>
            <th>คาบที่ 7<br/><span class="time-sub">15:30–16:15</span></th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>

    <table class="sig-table">
      <tr>
        <td>
          ลงชื่อ ...........................................<br/>
          (${esc(teacherName)})<br/>
          ครูผู้สอน
        </td>
        <td>
          ลงชื่อ ...........................................<br/>
          ${headLine}<br/>
          หัวหน้าฝ่ายวิชาการ
        </td>
        <td>
          ลงชื่อ ...........................................<br/>
          ${directorLine}<br/>
          ผู้อำนวยการ${esc(schoolName)}
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}

export const TimetableA4ExportModal: React.FC<TimetableA4ExportModalProps> = ({
  open,
  onClose,
  slots,
  teacherName,
  teacherPosition,
  schoolName,
  affiliation,
  semester,
  academicYear,
  termLabel,
  academicHeadName,
  directorName,
  onToast,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [docTitle, setDocTitle] = useState('ตารางสอนประจำสัปดาห์');
  const [customTermText, setCustomTermText] = useState(
    termLabel?.trim() || `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`
  );
  const [pdfBusy, setPdfBusy] = useState(false);
  const [gdocsReady, setGdocsReady] = useState(false);

  // Sync customTermText when modal opens with updated termLabel / semester / year
  React.useEffect(() => {
    if (open) {
      setCustomTermText(termLabel?.trim() || `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`);
      setGdocsReady(false);
    }
  }, [open, termLabel, semester, academicYear]);

  const previewHtml = useMemo(
    () =>
      buildTimetableA4LandscapeHtml({
        slots,
        docTitle,
        teacherName,
        teacherPosition,
        schoolName,
        affiliation,
        termText: customTermText,
        academicHeadName,
        directorName,
        forWord: false,
      }),
    [
      slots,
      docTitle,
      teacherName,
      teacherPosition,
      schoolName,
      affiliation,
      customTermText,
      academicHeadName,
      directorName,
    ]
  );

  if (!open) return null;

  const safeTeacher = teacherName.replace(/\s+/g, '_');
  const baseFilename = `ตารางสอน_${safeTeacher}_${semester}_${academicYear}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${baseFilename}.pdf`);
      triggerBlobDownload(res.blob, `${baseFilename}.pdf`);
      onToast?.('ดาวน์โหลดตารางสอน PDF (A4 แนวนอน 1 แผ่น) สำเร็จ!');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadGoogleDocs = () => {
    const wordHtml = buildTimetableA4LandscapeHtml({
      slots,
      docTitle,
      teacherName,
      teacherPosition,
      schoolName,
      affiliation,
      termText: customTermText,
      academicHeadName,
      directorName,
      forWord: true,
    });
    const blob = new Blob(['\ufeff', wordHtml], {
      type: 'application/msword;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseFilename}_GoogleDocs_A4Landscape.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setGdocsReady(true);
    onToast?.(
      'ดาวน์โหลดไฟล์สำหรับ Google Docs (.doc · A4 แนวนอน) เรียบร้อย! อัปโหลดเข้า Google Docs เพื่อแก้ไขต่อได้ทันที'
    );
  };

  const handlePrintA4 = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring"
      >
        {/* Top Action Bar */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-700 via-violet-700 to-purple-700 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
              <Printer className="w-4 h-4 text-amber-300" />
              พิมพ์ &amp; ส่งออกตารางสอน A4 แนวนอน (PDF · Google Docs)
            </h3>
            <p className="text-[11px] text-white/85">
              ขนาดกระดาษ A4 แนวนอน (297 × 210 มม.) · รองรับวิชาสอน 2 ชม.ติดกัน · ฟอนต์ TH Sarabun 16pt
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              {pdfBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>{pdfBusy ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF (.pdf)'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadGoogleDocs}
              className="px-4 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>ส่งออก Google Docs (.doc)</span>
            </button>

            <button
              type="button"
              onClick={handlePrintA4}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>สั่งพิมพ์ A4 แนวนอน</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Editable Header Bar + Google Docs Quick Open Banner */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600 dark:text-slate-300">หัวเรื่อง:</span>
            <input
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-bold w-48"
            />
          </label>
          <label className="flex items-center gap-1.5 flex-1 min-w-[240px]">
            <span className="font-bold text-slate-600 dark:text-slate-300">ข้อความภาคเรียน:</span>
            <input
              value={customTermText}
              onChange={(e) => setCustomTermText(e.target.value)}
              placeholder="เช่น ภาคเรียนที่ 2 ปีการศึกษา 2569"
              className="flex-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-bold text-indigo-800 dark:text-indigo-200"
            />
          </label>

          {gdocsReady && (
            <a
              href="https://docs.google.com/document/u/0/create"
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-black inline-flex items-center gap-1.5 hover:bg-emerald-200"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>เปิด Google Docs (ไฟล์ → เปิด → อัปโหลด)</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* Live A4 Landscape Iframe Preview */}
        <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-3 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="ตัวอย่างตารางสอน A4 แนวนอน"
            srcDoc={previewHtml}
            className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
          />
        </div>
      </div>
    </div>
  );
};
