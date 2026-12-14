import React, { useMemo, useRef, useState } from 'react';
import { resolveObecAcademicYearFromMonthKey } from '@obec/shared';
import { FileDown, FileText, Loader2, Printer, X } from 'lucide-react';
import { generateA4PdfFromIframe, OFFICIAL_TH_SARABUN_FONT_CSS, triggerBlobDownload } from '../../lib/pdfGenerator';
import { downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { formatThaiMonthKey, THAI_MONTHS } from './HomeroomSetupBar';

export interface HomeroomTeacherSignDto {
  id: string;
  fullName: string;
  position: string;
  isPrimary: boolean;
}

export interface SavingsMonthlyRowDto {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  photo_url?: string;
  carry_forward: number;
  has_carry_override?: boolean;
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

function parseThaiMonthAndYear(monthKey: string): {
  monthName: string;
  beYear: string;
  academicYear: string;
  semester: '1' | '2';
} {
  const info = resolveObecAcademicYearFromMonthKey(monthKey);
  return {
    monthName: info.monthName,
    beYear: info.calendarBeYear,
    academicYear: info.academicYear,
    semester: info.semester,
  };
}

/**
 * 100% Authentic Ban Hat Khet School Physical Ledger Book Replica
 * ("แบบบันทึกการออมทรัพย์" - A4 แนวนอน 1 เดือนต่อ 1 หน้า · วันที่ 1-31 + หมายเหตุ)
 * Supports 1 or MULTIPLE co-homeroom teacher signatures from database.
 */
export function buildHadketBookFormA4LandscapeHtml(params: {
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  homeroomTeachers?: HomeroomTeacherSignDto[];
  schoolName: string;
  affiliation: string;
  directorName?: string;
  directorPosition?: string;
  showDirectorSign?: boolean;
  reportDateThai?: string;
  showReportDate?: boolean;
  customHeaderText?: string;
  customFooterText?: string;
  rows: SavingsMonthlyRowDto[];
  forWord?: boolean;
}): string {
  const {
    monthKey,
    gradeLevel,
    homeroomTeachers,
    schoolName,
    affiliation,
    directorName = '',
    directorPosition = 'ผู้อำนวยการสถานศึกษา',
    showDirectorSign = false,
    reportDateThai = '',
    showReportDate = false,
    customHeaderText = '',
    customFooterText = '',
    rows,
    forWord = false,
  } = params;

  const { monthName, beYear, academicYear, semester } = parseThaiMonthAndYear(monthKey);
  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const days31 = Array.from({ length: 31 }, (_, i) => i + 1);
  const dayHeaderCells = days31.map((d) => `<th class="day-th">${d}</th>`).join('');

  // Authentic book displays at least 16 rows (matching uploaded physical sheet of 7 students + 9 blank rows)
  const targetRows = Math.max(16, rows.length);
  const rowHeightPx = targetRows <= 16 ? 25 : targetRows <= 22 ? 21 : 17.5;
  const bodyFontPt = targetRows <= 18 ? 14 : 12;

  const tableRowsHtml = Array.from({ length: targetRows }, (_, idx) => {
    const stu = rows[idx];
    if (!stu) {
      return `<tr style="height:${rowHeightPx}px;">
        <td class="c"></td>
        <td class="l name-col"></td>
        ${days31.map(() => `<td class="day-td"></td>`).join('')}
        <td class="c"></td>
      </tr>`;
    }
    const dayCells = days31
      .map((d) => {
        const val = stu.daily[d] || 0;
        return `<td class="day-td">${val ? fmtMoney(val) : ''}</td>`;
      })
      .join('');
    return `<tr style="height:${rowHeightPx}px;">
      <td class="c">${stu.student_number}</td>
      <td class="l name-col">${esc(stu.full_name)}</td>
      ${dayCells}
      <td class="r note-col">${stu.month_total > 0 ? `รวม ${fmtMoney(stu.month_total)}` : ''}</td>
    </tr>`;
  }).join('');

  // Multi-homeroom teacher signature blocks (1, 2, or 3+ teachers per class!)
  const teachers =
    homeroomTeachers && homeroomTeachers.length > 0
      ? homeroomTeachers
      : [{ id: 'default', fullName: '', position: 'ครูประจำชั้น', isPrimary: true }];

  const sigParts = teachers.map((t) => {
    const nameParen = t.fullName.trim()
      ? `(${esc(t.fullName.trim())})`
      : '(...................................................)';
    const posLabel = esc(t.position?.trim() || 'ครูประจำชั้น');
    return `<div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="sig-name">${nameParen}</div>
      <div class="sig-role">${posLabel}</div>
      ${showReportDate && reportDateThai ? `<div style="font-size:12.5pt;color:#334155;">วันที่ ${esc(reportDateThai)}</div>` : ''}
    </div>`;
  });

  if (showDirectorSign) {
    sigParts.push(`<div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="sig-name">${directorName.trim() ? `(${esc(directorName.trim())})` : '(...................................................)'}</div>
      <div class="sig-role">${esc(directorPosition || 'ผู้อำนวยการสถานศึกษา')}</div>
      ${showReportDate && reportDateThai ? `<div style="font-size:12.5pt;color:#334155;">วันที่ ${esc(reportDateThai)}</div>` : ''}
    </div>`);
  }

  const sigBlocksHtml = sigParts.join('');

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>แบบบันทึกการออมทรัพย์ ${esc(gradeLevel)} ประจำเดือน${esc(monthName)} ${esc(beYear)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 9mm 10mm 8mm 10mm; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.9cm 1cm 0.8cm 1cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
      font-size: 16pt;
      color: #000000;
      margin: 0;
      padding: ${forWord ? '0' : '12px'};
      background: ${forWord ? '#fff' : '#e2e8f0'};
    }
    .a4-page {
      background: #ffffff;
      ${
        forWord
          ? 'width: 100%;'
          : 'width: 297mm; height: 210mm; margin: 0 auto; padding: 9mm 10mm 8mm 10mm; box-shadow: 0 8px 28px rgba(15,23,42,0.18);'
      }
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .hdr {
      text-align: center;
      line-height: 1.28;
      margin-bottom: 6pt;
    }
    .hdr-line1 { font-size: 18pt; font-weight: 700; }
    .hdr-line2 { font-size: 16pt; font-weight: 700; }
    .hdr-line3 { font-size: 16pt; font-weight: 400; margin-top: 1pt; }
    .dot-val {
      display: inline-block;
      border-bottom: 1px dotted #000;
      padding: 0 12pt;
      font-weight: 600;
      line-height: 1.05;
    }
    table.book-grid {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      border: 1.1pt solid #000000;
    }
    table.book-grid th, table.book-grid td {
      border: 0.75pt solid #000000;
      padding: 1pt 1.5pt;
      font-size: ${bodyFontPt}pt;
      line-height: 1.1;
      vertical-align: middle;
      color: #000000;
    }
    table.book-grid thead th {
      font-weight: 700;
      text-align: center;
      background: #ffffff;
      padding: 2.5pt 1pt;
    }
    .month-hdr {
      font-size: 14.5pt !important;
      padding: 3pt 4pt !important;
    }
    .month-fill {
      display: inline-block;
      border-bottom: 1px dotted #000;
      min-width: 130pt;
      padding: 0 10pt;
      font-weight: 700;
    }
    .day-th {
      width: 2.15%;
      font-size: 12pt !important;
      font-weight: 600 !important;
    }
    .day-td {
      text-align: center;
      font-size: 12pt !important;
      font-weight: 600;
    }
    .c { text-align: center; }
    .l { text-align: left; }
    .r { text-align: right; }
    .name-col {
      padding-left: 4pt !important;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: ${bodyFontPt}pt !important;
    }
    .note-col {
      padding-right: 4pt !important;
      font-size: 11pt !important;
      color: #1f2937 !important;
      white-space: nowrap;
    }
    .sig-row {
      margin-top: 12pt;
      display: flex;
      justify-content: ${sigParts.length === 1 ? 'flex-end' : 'space-around'};
      gap: 24pt;
      padding: ${sigParts.length === 1 ? '0 32mm 2mm 0' : '0 10mm 2mm 10mm'};
    }
    .sig-box {
      text-align: center;
      font-size: 15pt;
      line-height: 1.4;
      min-width: 195pt;
    }
    .sig-name { margin-top: 1pt; }
    .sig-role { margin-top: 1pt; }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { box-shadow: none !important; margin: 0 !important; padding: 0 !important; height: auto !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : 'a4-page savings-a4-landscape'}" data-orientation="landscape">
    <div>
      <div class="hdr">
        <div class="hdr-line1">${esc(customHeaderText.trim() || 'แบบบันทึกการออมทรัพย์')}</div>
        <div class="hdr-line2">${esc(schoolName)} สังกัด${esc(affiliation)}</div>
        <div class="hdr-line3">
          <b>ภาคเรียนที่</b><span class="dot-val" style="min-width:34pt;">${esc(semester)}</span>
          &nbsp;&nbsp;<b>ปีการศึกษา</b><span class="dot-val">${esc(academicYear)}</span>
          &nbsp;&nbsp;<b>ชั้น</b><span class="dot-val" style="min-width:110pt;">${esc(gradeLevel)}</span>
        </div>
      </div>

      <table class="book-grid">
        <thead>
          <tr>
            <th rowspan="2" style="width:3%;">ที่</th>
            <th rowspan="2" style="width:18.5%;">ชื่อ - สกุล</th>
            <th colspan="31" class="month-hdr">
              ประจำเดือน<span class="month-fill">${esc(monthName)}</span>
            </th>
            <th rowspan="2" style="width:11.85%;">หมายเหตุ</th>
          </tr>
          <tr>${dayHeaderCells}</tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
    </div>

    <div>
      <div class="sig-row">
        ${sigBlocksHtml}
      </div>
      ${
        customFooterText.trim() || (showReportDate && reportDateThai)
          ? `<div style="display:flex;justify-content:space-between;font-size:11pt;color:#64748b;border-top:0.5pt solid #cbd5e1;padding-top:2pt;margin-top:4pt;">
              <span>${esc(customFooterText.trim() || `${schoolName} · โครงการธนาคารโรงเรียน`)}</span>
              <span>${showReportDate && reportDateThai ? `วันที่ออกรายงาน: ${esc(reportDateThai)}` : ''}</span>
            </div>`
          : ''
      }
    </div>
  </div>
</body>
</html>`;
}

export function buildSavingsMonthlyA4LandscapeHtml(params: {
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
  const gradeDisp = roomNumber ? `${gradeLevel}/${roomNumber}` : gradeLevel;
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
  <title>ทะเบียนบันทึกการออมเงินนักเรียน ${esc(gradeDisp)} ${esc(thaiMonthLabel)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 6mm 7mm; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.6cm 0.7cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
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
          <span><b>ระดับชั้น:</b> ${esc(gradeDisp)} (${rows.length} คน)</span>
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
          ครูประจำชั้น ${esc(gradeDisp)}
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

export function buildSavingsInfographicA4Html(params: {
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  teacherName: string;
  homeroomTeachers?: HomeroomTeacherSignDto[];
  schoolName: string;
  affiliation: string;
  directorName?: string;
  rows: SavingsMonthlyRowDto[];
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
    rows,
    classCarryForward,
    classMonthTotal,
    classCumulativeTotal,
    forWord = false,
  } = params;

  const thaiMonth = formatThaiMonthKey(monthKey);
  const ranked = [...rows].sort(
    (a, b) => b.month_total - a.month_total || b.cumulative_total - a.cumulative_total
  );
  const top3 = ranked.slice(0, 3);
  const maxMonth = Math.max(1, ...ranked.map((r) => r.month_total));
  const avgPerStudent = rows.length > 0 ? Math.round(classMonthTotal / rows.length) : 0;

  const medals = [
    { icon: '🥇 อันดับ 1', bg: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#fff' },
    { icon: '🥈 อันดับ 2', bg: 'linear-gradient(135deg,#64748b,#475569)', color: '#fff' },
    { icon: '🥉 อันดับ 3', bg: 'linear-gradient(135deg,#ea580c,#c2410c)', color: '#fff' },
  ];

  const podiumHtml = top3
    .map((s, i) => {
      const m = medals[i];
      return `<div class="podium-card" style="background:${m.bg};color:${m.color};">
        <div class="pod-rank">${m.icon}</div>
        <div class="pod-name">${esc(s.full_name)}</div>
        <div class="pod-amt">ออมเดือนนี้ ${fmtMoney(s.month_total)} ฿ · สะสม ${fmtMoney(s.cumulative_total)} ฿</div>
      </div>`;
    })
    .join('');

  const barRowsHtml = ranked
    .slice(0, 12)
    .map((s, idx) => {
      const pct = Math.max(4, Math.round((s.month_total / maxMonth) * 100));
      const barCol = idx === 0 ? '#f59e0b' : idx === 1 ? '#0ea5e9' : idx === 2 ? '#10b981' : '#6366f1';
      return `<div class="stu-bar-row">
        <div class="stu-lbl"><b>${idx + 1}. ${esc(s.full_name)}</b><span>เดือนนี้ ${fmtMoney(s.month_total)} ฿ (สะสม ${fmtMoney(s.cumulative_total)} ฿)</span></div>
        <div class="stu-track"><div class="stu-fill" style="width:${pct}%;background:${barCol};"></div></div>
      </div>`;
    })
    .join('');

  const directorLine = directorName?.trim()
    ? `(${esc(directorName.trim())})`
    : '(...........................................)';

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>รายงานอินโฟกราฟิกการออมเงินนักเรียน ${esc(gradeLevel)}/${esc(roomNumber)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 6mm 8mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
      font-size: 14pt;
      color: #0f172a;
      margin: 0;
      padding: ${forWord ? '0' : '10px'};
      background: ${forWord ? '#fff' : '#e2e8f0'};
    }
    .a4-page {
      background: #ffffff;
      ${
        forWord
          ? 'width: 100%;'
          : 'width: 297mm; min-height: 210mm; margin: 0 auto; padding: 6mm 8mm; box-shadow: 0 8px 28px rgba(15,23,42,0.16); border-radius: 3px;'
      }
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .hero {
      background: linear-gradient(135deg, #f59e0b 0%, #ff5200 55%, #e11d48 100%);
      color: #fff;
      border-radius: 12px;
      padding: 8pt 14pt;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .hero-t { font-size: 18pt; font-weight: 700; line-height: 1.15; }
    .hero-s { font-size: 12.5pt; opacity: 0.94; }
    .hero-tag { background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.5); border-radius: 99px; padding: 3pt 10pt; font-size: 12pt; font-weight: 700; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin-top: 8pt; }
    .kpi { border-radius: 10px; padding: 6pt 10pt; color: #fff; }
    .kpi-l { font-size: 11pt; opacity: 0.92; }
    .kpi-v { font-size: 19pt; font-weight: 700; line-height: 1.1; }
    .podium { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8pt; margin-top: 8pt; }
    .podium-card { border-radius: 10px; padding: 7pt 10pt; text-align: center; }
    .pod-rank { font-size: 12pt; font-weight: 700; opacity: 0.95; }
    .pod-name { font-size: 14pt; font-weight: 700; margin-top: 2pt; }
    .pod-amt { font-size: 11.5pt; opacity: 0.95; }
    .bars-box { margin-top: 8pt; border: 1pt solid #e2e8f0; border-radius: 10px; padding: 7pt 10pt; background: #f8fafc; }
    .bars-title { font-size: 13pt; font-weight: 700; margin-bottom: 4pt; }
    .bars-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4pt 14pt; }
    .stu-bar-row { margin-bottom: 2pt; }
    .stu-lbl { display: flex; justify-content: space-between; font-size: 10.5pt; }
    .stu-track { height: 6pt; background: #e2e8f0; border-radius: 99px; overflow: hidden; margin-top: 1pt; }
    .stu-fill { height: 100%; border-radius: 99px; }
    table.sig-table { width: 100%; border-collapse: collapse; margin-top: 8pt; }
    table.sig-table td { border: none; text-align: center; font-size: 12.5pt; line-height: 1.25; width: 33.33%; }
  </style>
</head>
<body data-orientation="landscape">
  <div class="a4-page timetable-a4-landscape" data-orientation="landscape">
    <div>
      <div class="hero">
        <div>
          <div class="hero-t">รายงานอินโฟกราฟิกธนาคารโรงเรียน &amp; ประกาศผลนักออมดีเด่น Top 3</div>
          <div class="hero-s">${esc(schoolName)} (${esc(affiliation)}) · ชั้น ${esc(gradeLevel)}/${esc(roomNumber)} · ครูประจำชั้น: ${esc(teacherName)}</div>
        </div>
        <div class="hero-tag">ประจำเดือน ${esc(thaiMonth)}</div>
      </div>

      <div class="kpis">
        <div class="kpi" style="background:linear-gradient(135deg,#059669,#10b981);">
          <div class="kpi-l">ยอดออมประจำเดือนนี้</div>
          <div class="kpi-v">${fmtMoney(classMonthTotal)} ฿</div>
        </div>
        <div class="kpi" style="background:linear-gradient(135deg,#f59e0b,#ea580c);">
          <div class="kpi-l">ยอดสะสมสุทธิทั้งห้อง</div>
          <div class="kpi-v">${fmtMoney(classCumulativeTotal)} ฿</div>
        </div>
        <div class="kpi" style="background:linear-gradient(135deg,#4f46e5,#7c3aed);">
          <div class="kpi-l">ยอดยกมาจากเดือนก่อน</div>
          <div class="kpi-v">${fmtMoney(classCarryForward)} ฿</div>
        </div>
        <div class="kpi" style="background:linear-gradient(135deg,#0284c7,#0ea5e9);">
          <div class="kpi-l">เฉลี่ยต่อนักเรียน (${rows.length} คน)</div>
          <div class="kpi-v">${fmtMoney(avgPerStudent)} ฿</div>
        </div>
      </div>

      <div class="podium">${podiumHtml}</div>

      <div class="bars-box">
        <div class="bars-title">กราฟจัดลำดับยอดออมทรัพย์รายบุคคล ประจำเดือน ${esc(thaiMonth)}</div>
        <div class="bars-grid">${barRowsHtml}</div>
      </div>
    </div>

    <table class="sig-table">
      <tr>
        <td>ลงชื่อ ...........................................<br/>(${esc(teacherName)})<br/>ครูประจำชั้น ${esc(roomNumber ? `${gradeLevel}/${roomNumber}` : gradeLevel)}</td>
        <td>ลงชื่อ ...........................................<br/>(...........................................)<br/>เจ้าหน้าที่ธนาคารโรงเรียน / การเงิน</td>
        <td>ลงชื่อ ...........................................<br/>${directorLine}<br/>ผู้อำนวยการ${esc(schoolName)}</td>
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
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [reportTemplate, setReportTemplate] = useState<'hadket_book' | 'obec_grid' | 'infographic'>(
    'hadket_book'
  );

  const previewHtml = useMemo(
    () =>
      reportTemplate === 'hadket_book'
        ? buildHadketBookFormA4LandscapeHtml({
            monthKey,
            gradeLevel,
            roomNumber,
            homeroomTeachers,
            schoolName,
            affiliation,
            rows,
            forWord: false,
          })
        : reportTemplate === 'infographic'
        ? buildSavingsInfographicA4Html({
            monthKey,
            gradeLevel,
            roomNumber,
            teacherName,
            schoolName,
            affiliation,
            directorName,
            rows,
            classCarryForward,
            classMonthTotal,
            classCumulativeTotal,
            forWord: false,
          })
        : buildSavingsMonthlyA4LandscapeHtml({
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
      reportTemplate,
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

  const handleDownloadWord = async () => {
    const html =
      reportTemplate === 'hadket_book'
        ? buildHadketBookFormA4LandscapeHtml({
            monthKey,
            gradeLevel,
            roomNumber,
            homeroomTeachers,
            schoolName,
            affiliation,
            rows,
            forWord: true,
          })
        : buildSavingsMonthlyA4LandscapeHtml({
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
    try {
      await downloadGenuineDocxFromHtml(html, `${baseName}_A4Landscape`, 'landscape');
      onToast?.('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx · A4 แนวนอน) เรียบร้อย!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word (.docx) ไม่สำเร็จ');
    }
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
              ชั้น {roomNumber ? `${gradeLevel}/${roomNumber}` : gradeLevel} · ประจำเดือน {formatThaiMonthKey(monthKey)} · ครบวันที่ 1–{calendarDays.length} ใน 1 แผ่น A4 แนวนอน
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
              onClick={() => void handleDownloadWord()}
              className="px-4 py-2 rounded-full bg-sky-600 hover:bg-sky-500 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Word 365 / Docs (.docx)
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

        <div className="px-5 py-2 bg-amber-50 dark:bg-slate-950 border-b border-amber-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-black text-amber-900 dark:text-amber-200">เลือกรูปแบบรายงาน:</span>
          <button
            type="button"
            onClick={() => setReportTemplate('hadket_book')}
            className={`px-3.5 py-1 rounded-full font-black cursor-pointer transition ${
              reportTemplate === 'hadket_book'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-emerald-300 text-slate-700 dark:text-slate-200'
            }`}
          >
            1. ตรงรูปเล่ม ร.ร.บ้านหาดเค็ด 100% (1–31 + หมายเหตุ)
          </button>
          <button
            type="button"
            onClick={() => setReportTemplate('obec_grid')}
            className={`px-3.5 py-1 rounded-full font-black cursor-pointer transition ${
              reportTemplate === 'obec_grid'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-amber-300 text-slate-700 dark:text-slate-200'
            }`}
          >
            2. แบบบัญชีรวมยอด (ยอดยกมา/รวมเดือน/สะสม)
          </button>
          <button
            type="button"
            onClick={() => setReportTemplate('infographic')}
            className={`px-3.5 py-1 rounded-full font-black cursor-pointer transition ${
              reportTemplate === 'infographic'
                ? 'bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-amber-300 text-slate-700 dark:text-slate-200'
            }`}
          >
            3. อินโฟกราฟิกประกาศ Top 3 (สีสันสวยงาม)
          </button>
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
