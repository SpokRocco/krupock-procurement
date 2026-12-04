import React, { useMemo, useRef, useState } from 'react';
import { FileDown, FileText, Loader2, Printer, X } from 'lucide-react';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../../lib/pdfGenerator';
import { formatThaiMonthKey } from './HomeroomSetupBar';

export interface SavingsMonthlyRowDto {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  carry_forward: number;
  daily: Record<number, number>;
  month_total: number;
  cumulative_total: number;
  saving_days_count: number;
}

export interface SavingsCalendarDayDto {
  day: number;
  isoDate: string;
  dayOfWeek: number;
  isWeekend: boolean;
}

interface SavingsMonthlyA4ModalProps {
  open: boolean;
  onClose: () => void;
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  teacherName: string;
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
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtMoney(n: number): string {
  if (!n) return '-';
  return Number.isInteger(n) ? n.toLocaleString('th-TH') : n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function buildSavingsMonthlyA4LandscapeHtml(params: {
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  teacherName: string;
  schoolName: string;
  affiliation: string;
  directorName?: string;
  calendarDays: SavingsCalendarDayDto[];
  rows: SavingsMonthlyRowDto[];
  dailyTotals: Record<number, number>;
  classCarryForward: number;
  classMonthTotal: number;
  classCumulativeTotal: number;
  forWord?: boolean;
}): string {
  const {
    monthKey,
    gradeLevel,
    roomNumber,
    teacherName,
    schoolName,
    affiliation,
    directorName,
    calendarDays,
    rows,
    dailyTotals,
    classCarryForward,
    classMonthTotal,
    classCumulativeTotal,
    forWord = false,
  } = params;

  const thaiMonthLabel = formatThaiMonthKey(monthKey);
  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const dayHeaders = calendarDays
    .map(
      (d) =>
        `<th class="day-th ${d.isWeekend ? 'wknd' : ''}">${d.day}</th>`
    )
    .join('');

  const bodyRows = rows
    .map((r) => {
      const cells = calendarDays
        .map((d) => {
          const v = r.daily[d.day] || 0;
          if (d.isWeekend) return `<td class="wknd-cell"></td>`;
          return `<td class="day-td ${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}">${v ? fmtMoney(v) : ''}</td>`;
        })
        .join('');
      return `<tr>
        <td class="c">${r.student_number}</td>
        <td class="l name-col">${esc(r.full_name)}</td>
        <td class="r">${fmtMoney(r.carry_forward)}</td>
        ${cells}
        <td class="r b">${fmtMoney(r.month_total)}</td>
        <td class="r b sum-col">${fmtMoney(r.cumulative_total)}</td>
      </tr>`;
    })
    .join('');

  const totalDayCells = calendarDays
    .map((d) => {
      if (d.isWeekend) return `<td class="wknd-cell"></td>`;
      const t = dailyTotals[d.day] || 0;
      return `<td class="day-td b">${t ? fmtMoney(t) : ''}</td>`;
    })
    .join('');

  const directorLine = directorName?.trim()
    ? `(${esc(directorName.trim())})`
    : '(...........................................)';

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>ทะเบียนบันทึกการออมเงินนักเรียน ${esc(gradeLevel)}/${esc(roomNumber)} ${esc(thaiMonthLabel)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap');
    @page { size: A4 landscape; margin: 6mm 7mm; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.6cm 0.7cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH SarabunPSK", "TH Sarabun New", "Sarabun", sans-serif;
      font-size: 14pt;
      color: #111827;
      margin: 0;
      padding: ${forWord ? '0' : '10px'};
      background: ${forWord ? '#fff' : '#e2e8f0'};
    }
    .a4-page {
      background: #ffffff;
      ${
        forWord
          ? 'width: 100%;'
          : 'width: 297mm; min-height: 210mm; margin: 0 auto; padding: 6mm 7mm; box-shadow: 0 8px 28px rgba(15,23,42,0.16); border-radius: 2px;'
      }
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .hdr { text-align: center; margin-bottom: 4pt; }
    .hdr-title { font-size: 18pt; font-weight: 700; line-height: 1.15; margin: 0; }
    .hdr-sub { font-size: 14.5pt; font-weight: 700; margin: 1pt 0 0; color: #1e293b; }
    .hdr-meta {
      margin-top: 3pt;
      display: flex;
      justify-content: space-between;
      font-size: 13.5pt;
      padding: 2pt 6pt;
      background: #f8fafc;
      border: 0.7pt solid #cbd5e1;
      border-radius: 3pt;
    }
    table.sav-grid {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin-top: 4pt;
    }
    table.sav-grid th, table.sav-grid td {
      border: 0.7pt solid #334155;
      padding: 1.5pt 1.5pt;
      font-size: 11.5pt;
      line-height: 1.12;
      vertical-align: middle;
    }
    table.sav-grid thead th {
      background: #e2e8f0;
      font-weight: 700;
      text-align: center;
    }
    .c { text-align: center; }
    .l { text-align: left; }
    .r { text-align: right; padding-right: 3pt !important; }
    .b { font-weight: 700; }
    .name-col { padding-left: 3pt !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .day-th { width: 2.05%; font-size: 10.5pt !important; }
    .day-td { text-align: center; font-size: 10pt !important; }
    .wknd { background: #cbd5e1 !important; color: #475569; }
    .wknd-cell { background: #e2e8f0; }
    .pos { color: #065f46; font-weight: 600; }
    .neg { color: #be123c; font-weight: 700; }
    .sum-col { background: #ecfdf5; color: #065f46; }
    .tot-row td { background: #fef3c7; font-weight: 700; }
    table.sig-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8pt;
    }
    table.sig-table td {
      border: none;
      text-align: center;
      vertical-align: top;
      font-size: 13.5pt;
      line-height: 1.25;
      width: 33.33%;
    }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { box-shadow: none !important; margin: 0 !important; padding: 0 !important; min-height: auto !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : 'a4-page savings-a4-landscape'}" data-orientation="landscape">
    <div>
      <div class="hdr">
        <div class="hdr-title">แบบบันทึกการออมเงินนักเรียนประจำวัน · โครงการธนาคารโรงเรียน (สพฐ.)</div>
        <div class="hdr-sub">${esc(schoolName)} ${affiliation ? `(${esc(affiliation)})` : ''} · ประจำเดือน ${esc(thaiMonthLabel)}</div>
        <div class="hdr-meta">
          <span><b>ระดับชั้น:</b> ${esc(gradeLevel)}/${esc(roomNumber)} (${rows.length} คน)</span>
          <span><b>ครูประจำชั้น:</b> ${esc(teacherName)}</span>
          <span><b>ยอดฝากเดือนนี้:</b> ${fmtMoney(classMonthTotal)} บาท · <b>ยอดสะสมรวม:</b> ${fmtMoney(classCumulativeTotal)} บาท</span>
        </div>
      </div>

      <table class="sav-grid">
        <thead>
          <tr>
            <th rowspan="2" style="width:3.2%;">ที่</th>
            <th rowspan="2" style="width:15%;">ชื่อ - นามสกุล</th>
            <th rowspan="2" style="width:6%;">ยอดยกมา</th>
            <th colspan="${calendarDays.length}">วันที่ออมทรัพย์ประจำเดือน ${esc(thaiMonthLabel)} (แถบสีเทา = วันเสาร์-อาทิตย์)</th>
            <th rowspan="2" style="width:6%;">รวมเดือนนี้</th>
            <th rowspan="2" style="width:6.5%;">สะสมสุทธิ</th>
          </tr>
          <tr>${dayHeaders}</tr>
        </thead>
        <tbody>
          ${bodyRows}
          <tr class="tot-row">
            <td colspan="2" class="c">รวมยอดเงินออมทั้งห้อง (บาท)</td>
            <td class="r">${fmtMoney(classCarryForward)}</td>
            ${totalDayCells}
            <td class="r">${fmtMoney(classMonthTotal)}</td>
            <td class="r">${fmtMoney(classCumulativeTotal)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <table class="sig-table">
      <tr>
        <td>
          ลงชื่อ ...........................................<br/>
          (${esc(teacherName)})<br/>
          ครูประจำชั้น ${esc(gradeLevel)}/${esc(roomNumber)}
        </td>
        <td>
          ลงชื่อ ...........................................<br/>
          (...........................................)<br/>
          เจ้าหน้าที่ธนาคารโรงเรียน / งานการเงิน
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

export const SavingsMonthlyA4Modal: React.FC<SavingsMonthlyA4ModalProps> = ({
  open,
  onClose,
  monthKey,
  gradeLevel,
  roomNumber,
  teacherName,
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
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const previewHtml = useMemo(
    () =>
      buildSavingsMonthlyA4LandscapeHtml({
        monthKey,
        gradeLevel,
        roomNumber,
        teacherName,
        schoolName,
        affiliation,
        directorName,
        calendarDays,
        rows,
        dailyTotals,
        classCarryForward,
        classMonthTotal,
        classCumulativeTotal,
        forWord: false,
      }),
    [
      monthKey,
      gradeLevel,
      roomNumber,
      teacherName,
      schoolName,
      affiliation,
      directorName,
      calendarDays,
      rows,
      dailyTotals,
      classCarryForward,
      classMonthTotal,
      classCumulativeTotal,
    ]
  );

  if (!open) return null;

  const baseName = `บันทึกการออมเงิน_${gradeLevel}_${roomNumber}_${monthKey}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${baseName}.pdf`);
      triggerBlobDownload(res.blob, `${baseName}.pdf`);
      onToast?.('ดาวน์โหลดแบบบันทึกการออมเงิน PDF (1 เดือน · A4 แนวนอน) สำเร็จ!');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadWord = () => {
    const html = buildSavingsMonthlyA4LandscapeHtml({
      monthKey,
      gradeLevel,
      roomNumber,
      teacherName,
      schoolName,
      affiliation,
      directorName,
      calendarDays,
      rows,
      dailyTotals,
      classCarryForward,
      classMonthTotal,
      classCumulativeTotal,
      forWord: true,
    });
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}_A4Landscape.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    onToast?.('ดาวน์โหลดไฟล์ Word / Google Docs (.doc · A4 แนวนอน) เรียบร้อย!');
  };

  const handlePrint = () => {
    const w = iframeRef.current?.contentWindow;
    if (w) {
      w.focus();
      w.print();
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
        <div className="px-5 py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black">
              แบบบันทึกการออมเงินนักเรียน 1 เดือน (รูปแบบ สพฐ. · A4 แนวนอน)
            </h3>
            <p className="text-[11px] text-white/90">
              ชั้น {gradeLevel}/{roomNumber} · ประจำเดือน {formatThaiMonthKey(monthKey)} · ครบวันที่ 1–{calendarDays.length} ใน 1 แผ่น A4 แนวนอน
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              <span>{pdfBusy ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF (.pdf)'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              className="px-4 py-2 rounded-full bg-sky-600 hover:bg-sky-500 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Word / Google Docs (.doc)
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-full bg-white text-orange-700 hover:bg-amber-50 font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ A4 แนวนอน
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-3 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="ตัวอย่างแบบบันทึกการออมเงิน A4 แนวนอน"
            srcDoc={previewHtml}
            className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
          />
        </div>
      </div>
    </div>
  );
};
