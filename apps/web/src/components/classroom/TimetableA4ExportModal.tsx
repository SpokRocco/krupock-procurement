import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Palette,
  Printer,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { TeacherTimetableSlotDto, TimetableColorKey } from '../../lib/apiClient';
import {
  exportInfographicPngFromIframe,
  generateA4PdfFromIframe,
  generateSingleSheetInfographicPdfFromIframe,
  triggerBlobDownload,
} from '../../lib/pdfGenerator';
import { downloadGenuineDocxFromHtml } from '../../lib/apiClient';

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

export type TimetableExportVersion = 'INFOGRAPHIC_COLORFUL' | 'OFFICIAL_A4';

interface InfographicBgPreset {
  id: string;
  label: string;
  previewCss: string;
  posterBgCss: string;
  darkBackdrop?: boolean;
}

const BG_PRESETS: InfographicBgPreset[] = [
  {
    id: 'pastel_aurora',
    label: 'พาสเทลสายรุ้งละมุน',
    previewCss: 'linear-gradient(135deg, #e0e7ff 0%, #fce7f3 48%, #dcfce7 100%)',
    posterBgCss:
      'radial-gradient(circle at 12% 16%, rgba(167,139,250,0.34), transparent 36%), radial-gradient(circle at 86% 18%, rgba(244,114,182,0.30), transparent 38%), radial-gradient(circle at 76% 86%, rgba(52,211,153,0.30), transparent 40%), linear-gradient(135deg, #eef2ff 0%, #fdf2f8 48%, #ecfdf5 100%)',
  },
  {
    id: 'sky_classroom',
    label: 'ท้องฟ้าสดใส & ก้อนเมฆ',
    previewCss: 'linear-gradient(135deg, #bae6fd 0%, #e0f2fe 52%, #fef9c3 100%)',
    posterBgCss:
      'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.92), transparent 30%), radial-gradient(circle at 82% 20%, rgba(254,240,138,0.55), transparent 34%), radial-gradient(circle at 50% 95%, rgba(125,211,252,0.45), transparent 42%), linear-gradient(160deg, #bae6fd 0%, #e0f2fe 54%, #fefce8 100%)',
  },
  {
    id: 'nan_nature',
    label: 'ขุนเขาน่าน & ใบไม้สด',
    previewCss: 'linear-gradient(135deg, #bbf7d0 0%, #d1fae5 50%, #fef3c7 100%)',
    posterBgCss:
      'radial-gradient(circle at 10% 85%, rgba(16,185,129,0.28), transparent 42%), radial-gradient(circle at 88% 15%, rgba(251,191,36,0.28), transparent 36%), linear-gradient(135deg, #dcfce7 0%, #ecfdf5 50%, #fef9c3 100%)',
  },
  {
    id: 'cute_grid',
    label: 'สมุดกริดพาสเทลน่ารัก',
    previewCss: 'linear-gradient(135deg, #fdf4ff 0%, #fff1f2 100%)',
    posterBgCss:
      'linear-gradient(rgba(129,140,248,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(129,140,248,0.12) 1px, transparent 1px), linear-gradient(135deg, #faf5ff 0%, #fff1f2 55%, #eff6ff 100%)',
  },
  {
    id: 'cyber_violet',
    label: 'อวกาศม่วงคราม (Dark)',
    previewCss: 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 55%, #0f172a 100%)',
    posterBgCss:
      'radial-gradient(circle at 15% 20%, rgba(139,92,246,0.45), transparent 38%), radial-gradient(circle at 85% 80%, rgba(14,165,233,0.38), transparent 40%), linear-gradient(135deg, #0f172a 0%, #312e81 52%, #1e1b4b 100%)',
    darkBackdrop: true,
  },
  {
    id: 'warm_cream',
    label: 'ครีมทองอบอุ่นมินิมอล',
    previewCss: 'linear-gradient(135deg, #fef3c7 0%, #ffedd5 55%, #fef2f2 100%)',
    posterBgCss:
      'radial-gradient(circle at 16% 18%, rgba(251,146,60,0.22), transparent 36%), radial-gradient(circle at 86% 84%, rgba(244,63,94,0.18), transparent 38%), linear-gradient(135deg, #fffbeb 0%, #ffedd5 50%, #fff1f2 100%)',
  },
  {
    id: 'clean_white',
    label: 'พื้นขาวคลีนสดใส',
    previewCss: '#ffffff',
    posterBgCss: '#f8fafc',
  },
];

const DAYS_LIST: Array<{
  id: 1 | 2 | 3 | 4 | 5;
  short: string;
  full: string;
  accent: string;
  pillBg: string;
  pillText: string;
}> = [
  { id: 1, short: 'จันทร์', full: 'วันจันทร์', accent: '#f59e0b', pillBg: 'linear-gradient(135deg,#facc15,#f59e0b)', pillText: '#0f172a' },
  { id: 2, short: 'อังคาร', full: 'วันอังคาร', accent: '#ec4899', pillBg: 'linear-gradient(135deg,#f472b6,#db2777)', pillText: '#ffffff' },
  { id: 3, short: 'พุธ', full: 'วันพุธ', accent: '#10b981', pillBg: 'linear-gradient(135deg,#34d399,#059669)', pillText: '#ffffff' },
  { id: 4, short: 'พฤหัสบดี', full: 'วันพฤหัสบดี', accent: '#f97316', pillBg: 'linear-gradient(135deg,#fb923c,#ea580c)', pillText: '#ffffff' },
  { id: 5, short: 'ศุกร์', full: 'วันศุกร์', accent: '#0ea5e9', pillBg: 'linear-gradient(135deg,#38bdf8,#0284c7)', pillText: '#ffffff' },
];

const COLOR_HEX: Record<
  TimetableColorKey,
  {
    bg: string;
    border: string;
    text: string;
    webGradient: string;
    webText: string;
    webBorder: string;
    webShadow: string;
  }
> = {
  emerald: {
    bg: '#ecfdf5',
    border: '#10b981',
    text: '#065f46',
    webGradient: 'linear-gradient(135deg, #10b981 0%, #0d9488 100%)',
    webText: '#ffffff',
    webBorder: '#34d399',
    webShadow: '0 8px 18px rgba(16,185,129,0.26)',
  },
  sky: {
    bg: '#f0f9ff',
    border: '#0ea5e9',
    text: '#075985',
    webGradient: 'linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)',
    webText: '#ffffff',
    webBorder: '#38bdf8',
    webShadow: '0 8px 18px rgba(14,165,233,0.26)',
  },
  rose: {
    bg: '#fff1f2',
    border: '#f43f5e',
    text: '#9f1239',
    webGradient: 'linear-gradient(135deg, #f43f5e 0%, #db2777 100%)',
    webText: '#ffffff',
    webBorder: '#fb7185',
    webShadow: '0 8px 18px rgba(244,63,94,0.26)',
  },
  amber: {
    bg: '#fffbeb',
    border: '#f59e0b',
    text: '#92400e',
    webGradient: 'linear-gradient(135deg, #fbbf24 0%, #f97316 100%)',
    webText: '#0f172a',
    webBorder: '#fcd34d',
    webShadow: '0 8px 18px rgba(245,158,11,0.28)',
  },
  violet: {
    bg: '#f5f3ff',
    border: '#8b5cf6',
    text: '#5b21b6',
    webGradient: 'linear-gradient(135deg, #8b5cf6 0%, #9333ea 100%)',
    webText: '#ffffff',
    webBorder: '#a78bfa',
    webShadow: '0 8px 18px rgba(139,92,246,0.26)',
  },
  orange: {
    bg: '#fff7ed',
    border: '#ff5200',
    text: '#9a3412',
    webGradient: 'linear-gradient(135deg, #ff5200 0%, #f59e0b 100%)',
    webText: '#ffffff',
    webBorder: '#fb923c',
    webShadow: '0 8px 18px rgba(255,82,0,0.26)',
  },
  teal: {
    bg: '#f0fdfa',
    border: '#14b8a6',
    text: '#115e59',
    webGradient: 'linear-gradient(135deg, #14b8a6 0%, #0891b2 100%)',
    webText: '#ffffff',
    webBorder: '#2dd4bf',
    webShadow: '0 8px 18px rgba(20,184,166,0.26)',
  },
  indigo: {
    bg: '#eef2ff',
    border: '#4f46e5',
    text: '#3730a3',
    webGradient: 'linear-gradient(135deg, #6366f1 0%, #1d4ed8 100%)',
    webText: '#ffffff',
    webBorder: '#818cf8',
    webShadow: '0 8px 18px rgba(79,70,229,0.26)',
  },
};

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function readImageFileToDataUrl(file: File, maxDim = 2000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth || maxDim;
        let h = img.naturalHeight || maxDim;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ภาพพื้นหลังได้'));
    reader.readAsDataURL(file);
  });
}

/**
 * VERSION 1: Vibrant Colorful Web-Window Infographic Poster (No forced A4 slicing + Custom Background Image!)
 */
export function buildTimetableInfographicHtml(params: {
  slots: TeacherTimetableSlotDto[];
  docTitle: string;
  teacherName: string;
  teacherPosition?: string;
  schoolName: string;
  affiliation: string;
  termText: string;
  academicHeadName?: string;
  directorName?: string;
  bgPresetId: string;
  customBgDataUrl: string | null;
  bgOverlayOpacity: number; // 0..0.75
  cardGlassOpacity: number; // 0.68..1
  showSignatures: boolean;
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
    bgPresetId,
    customBgDataUrl,
    bgOverlayOpacity,
    cardGlassOpacity,
    showSignatures,
  } = params;

  const preset = BG_PRESETS.find((p) => p.id === bgPresetId) || BG_PRESETS[0];
  const isDark = !customBgDataUrl && Boolean(preset.darkBackdrop);

  const slotMap = new Map<string, TeacherTimetableSlotDto>();
  const coveredSet = new Set<string>();
  let totalPeriods = 0;
  const uniqueSubjSet = new Set<string>();

  for (const s of slots) {
    const span = s.period_span === 2 && s.period_no !== 3 && s.period_no !== 7 ? 2 : 1;
    slotMap.set(`${s.day_of_week}-${s.period_no}`, s);
    totalPeriods += span;
    uniqueSubjSet.add(`${s.grade_level}::${s.subject_code || s.subject_name}`);
    if (span === 2) coveredSet.add(`${s.day_of_week}-${s.period_no + 1}`);
  }

  const renderCells = (dayId: 1 | 2 | 3 | 4 | 5, periods: number[]) => {
    const parts: string[] = [];
    for (const p of periods) {
      if (coveredSet.has(`${dayId}-${p}`)) continue;
      const s = slotMap.get(`${dayId}-${p}`);
      if (!s) {
        parts.push(`<td class="empty-td"><div class="empty-card">—</div></td>`);
        continue;
      }
      const span = s.period_span === 2 && p !== 3 && p !== 7 ? 2 : 1;
      const palette = COLOR_HEX[s.color_key] || COLOR_HEX.emerald;
      const gradePill = `ชั้น ${esc(s.grade_level)}`;
      const spanBadge =
        span === 2
          ? `<span class="span-pill">2 ชม.ติดกัน (${esc(s.start_time)}–${esc(s.end_time)})</span>`
          : '';
      parts.push(`
        <td ${span === 2 ? 'colspan="2"' : ''} class="slot-td">
          <div class="slot-card" style="background:${palette.webGradient};color:${palette.webText};border:1.5px solid ${palette.webBorder};box-shadow:${palette.webShadow};">
            <div>
              <div class="slot-top">
                <span class="grade-pill">${gradePill}</span>
                ${spanBadge}
                <span class="code-pill">${esc(s.subject_code || '')}</span>
              </div>
              <div class="subj-title">${esc(s.subject_name)}</div>
            </div>
            <div class="slot-bottom">
              <span class="loc-txt">${esc(s.classroom_location || 'ห้องเรียน')}</span>
              <span class="time-pill">${esc(s.start_time)}–${esc(s.end_time)}</span>
            </div>
          </div>
        </td>
      `);
    }
    return parts.join('');
  };

  const rowsHtml = DAYS_LIST.map((d, idx) => {
    const morning = renderCells(d.id, [1, 2, 3]);
    const lunch =
      idx === 0
        ? `<td rowspan="5" class="lunch-td"><div class="lunch-card"><div class="lunch-icon">🍽️</div><div class="lunch-vert">พักรับประทานอาหารกลางวัน</div><div class="lunch-time">11:30–12:30</div></div></td>`
        : '';
    const afternoon = renderCells(d.id, [4, 5, 6, 7]);
    return `
      <tr>
        <td class="day-td">
          <div class="day-pill" style="background:${d.pillBg};color:${d.pillText};">${esc(d.short)}</div>
        </td>
        ${morning}
        ${lunch}
        ${afternoon}
      </tr>
    `;
  }).join('');

  const boardBg = isDark
    ? `rgba(15, 23, 42, ${Math.min(0.95, cardGlassOpacity)})`
    : `rgba(255, 255, 255, ${cardGlassOpacity})`;
  const boardBorder = isDark ? 'rgba(148,163,184,0.28)' : 'rgba(255,255,255,0.85)';
  const emptyBg = isDark ? 'rgba(30,41,59,0.5)' : 'rgba(248,250,252,0.72)';
  const emptyBorder = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(203,213,225,0.85)';

  const directorLine = directorName?.trim()
    ? `(${esc(directorName.trim())})`
    : '(...........................................)';
  const headLine = academicHeadName?.trim()
    ? `(${esc(academicHeadName.trim())})`
    : '(...........................................)';

  const posterBgStyle = customBgDataUrl
    ? `background-image: url('${customBgDataUrl}'); background-size: cover; background-position: center; background-repeat: no-repeat;`
    : `background: ${preset.posterBgCss};${preset.id === 'cute_grid' ? ' background-size: 28px 28px, 28px 28px, 100% 100%;' : ''}`;

  const overlayColor = isDark
    ? `rgba(15, 23, 42, ${bgOverlayOpacity})`
    : `rgba(255, 255, 255, ${bgOverlayOpacity})`;

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)} (อินโฟกราฟิกสีสัน) — ${esc(teacherName)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap');
    @page { size: landscape; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0;
      padding: 12px;
      background: #0f172a;
      font-family: "Sarabun", "TH Sarabun New", "TH SarabunPSK", sans-serif;
    }
    .infographic-poster {
      position: relative;
      width: 100%;
      min-width: 1120px;
      max-width: 1440px;
      margin: 0 auto;
      padding: 24px 28px 22px;
      border-radius: 28px;
      overflow: hidden;
      ${posterBgStyle}
      box-shadow: 0 22px 60px rgba(0,0,0,0.35);
    }
    .bg-overlay {
      position: absolute;
      inset: 0;
      background: ${overlayColor};
      pointer-events: none;
    }
    .poster-inner {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .hero-banner {
      border-radius: 24px;
      padding: 18px 24px;
      background: linear-gradient(120deg, #4338ca 0%, #6d28d9 52%, #db2777 100%);
      color: #ffffff;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 18px;
      box-shadow: 0 12px 28px rgba(67, 56, 202, 0.34);
    }
    .hero-tag {
      display: inline-block;
      padding: 3px 12px;
      border-radius: 999px;
      background: rgba(255,255,255,0.18);
      color: #fde68a;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.2px;
    }
    .hero-title {
      font-size: 28px;
      font-weight: 800;
      line-height: 1.15;
      margin: 5px 0 2px;
    }
    .hero-sub {
      font-size: 15px;
      color: rgba(255,255,255,0.9);
      font-weight: 600;
    }
    .teacher-badge {
      background: rgba(255,255,255,0.16);
      border: 1.5px solid rgba(255,255,255,0.34);
      border-radius: 20px;
      padding: 12px 18px;
      text-align: right;
      min-width: 280px;
    }
    .teacher-name {
      font-size: 19px;
      font-weight: 800;
      color: #ffffff;
    }
    .teacher-pos {
      font-size: 13.5px;
      color: #fde68a;
      font-weight: 700;
      margin-top: 2px;
    }
    .stat-pills {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 8px;
    }
    .stat-pill {
      padding: 3px 11px;
      border-radius: 999px;
      background: rgba(15,23,42,0.32);
      color: #ffffff;
      font-size: 12.5px;
      font-weight: 800;
    }
    .board-glass {
      border-radius: 26px;
      background: ${boardBg};
      border: 2px solid ${boardBorder};
      padding: 16px;
      box-shadow: 0 12px 34px rgba(15,23,42,0.14);
    }
    table.tt-board {
      width: 100%;
      border-collapse: separate;
      border-spacing: 8px;
      table-layout: fixed;
    }
    th.corner-th {
      width: 96px;
      padding: 12px 6px;
      border-radius: 16px;
      background: #0f172a;
      color: #ffffff;
      font-size: 14px;
      font-weight: 800;
      text-align: center;
    }
    th.morning-th {
      padding: 10px 6px;
      border-radius: 16px;
      background: linear-gradient(135deg, #e0e7ff, #eef2ff);
      color: #312e81;
      text-align: center;
      border: 1px solid #c7d2fe;
    }
    th.afternoon-th {
      padding: 10px 6px;
      border-radius: 16px;
      background: linear-gradient(135deg, #ede9fe, #f5f3ff);
      color: #4c1d95;
      text-align: center;
      border: 1px solid #ddd6fe;
    }
    th.lunch-th {
      width: 78px;
      padding: 10px 4px;
      border-radius: 16px;
      background: linear-gradient(135deg, #fef08a, #fde68a);
      color: #92400e;
      text-align: center;
      border: 1px solid #fcd34d;
    }
    .th-lbl { font-size: 14px; font-weight: 800; }
    .th-time { font-size: 11.5px; font-weight: 600; opacity: 0.78; margin-top: 2px; }
    td.day-td { vertical-align: middle; }
    .day-pill {
      height: 106px;
      border-radius: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 17px;
      font-weight: 800;
      box-shadow: 0 6px 14px rgba(15,23,42,0.14);
    }
    td.empty-td { vertical-align: top; }
    .empty-card {
      height: 106px;
      border-radius: 18px;
      border: 2px dashed ${emptyBorder};
      background: ${emptyBg};
      color: #94a3b8;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 700;
    }
    td.slot-td { vertical-align: top; }
    .slot-card {
      min-height: 106px;
      height: 100%;
      border-radius: 18px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .slot-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }
    .grade-pill {
      padding: 2px 8px;
      border-radius: 8px;
      background: rgba(0,0,0,0.22);
      font-size: 11.5px;
      font-weight: 800;
    }
    .span-pill {
      padding: 2px 8px;
      border-radius: 999px;
      background: #ffffff;
      color: #0f172a;
      font-size: 10.5px;
      font-weight: 800;
    }
    .code-pill {
      font-size: 11px;
      font-weight: 700;
      opacity: 0.92;
    }
    .subj-title {
      font-size: 15px;
      font-weight: 800;
      line-height: 1.22;
      margin-top: 6px;
    }
    .slot-bottom {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      margin-top: 6px;
      font-size: 11px;
      font-weight: 700;
      opacity: 0.95;
    }
    .loc-txt { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .time-pill {
      padding: 1px 7px;
      border-radius: 999px;
      background: rgba(0,0,0,0.2);
      font-size: 10.5px;
      white-space: nowrap;
    }
    td.lunch-td { vertical-align: middle; height: 1px; }
    .lunch-card {
      height: 100%;
      min-height: 540px;
      border-radius: 18px;
      background: linear-gradient(180deg, #fef9c3 0%, #ffedd5 100%);
      border: 1.5px solid #fcd34d;
      color: #92400e;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 14px 4px;
    }
    .lunch-icon { font-size: 22px; }
    .lunch-vert {
      writing-mode: vertical-rl;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 2px;
    }
    .lunch-time { font-size: 11px; font-weight: 800; }
    .poster-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 18px;
      border-radius: 16px;
      background: ${boardBg};
      border: 1px solid ${boardBorder};
      font-size: 13px;
      font-weight: 700;
      color: ${isDark ? '#e2e8f0' : '#334155'};
    }
    table.sig-box {
      width: 100%;
      border-collapse: collapse;
      border-radius: 18px;
      background: ${boardBg};
      border: 1.5px solid ${boardBorder};
      overflow: hidden;
    }
    table.sig-box td {
      width: 33.33%;
      text-align: center;
      padding: 12px 10px;
      font-size: 14px;
      font-weight: 600;
      color: ${isDark ? '#f1f5f9' : '#1e293b'};
      line-height: 1.45;
    }
    @media print {
      html, body { background: transparent !important; padding: 0 !important; margin: 0 !important; }
      .infographic-poster {
        width: 100% !important;
        max-width: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        margin: 0 !important;
        zoom: 0.72;
      }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="infographic-poster">
    <div class="bg-overlay"></div>
    <div class="poster-inner">
      <div class="hero-banner">
        <div>
          <span class="hero-tag">✨ ${esc(schoolName)} · ${esc(affiliation)}</span>
          <div class="hero-title">${esc(docTitle)} · ${esc(termText)}</div>
          <div class="hero-sub">ระบบบริหารงานวิชาการอัจฉริยะ KRUPOCK.COM · อินโฟกราฟิกตารางสอนสีสันสดใส</div>
        </div>
        <div class="teacher-badge">
          <div class="teacher-name">${esc(teacherName)}</div>
          ${teacherPosition ? `<div class="teacher-pos">${esc(teacherPosition)}</div>` : ''}
          <div class="stat-pills">
            <span class="stat-pill">📚 ${uniqueSubjSet.size} รายวิชา</span>
            <span class="stat-pill">⏱️ รวม ${totalPeriods} คาบ/สัปดาห์</span>
          </div>
        </div>
      </div>

      <div class="board-glass">
        <table class="tt-board">
          <thead>
            <tr>
              <th class="corner-th">วัน / คาบ</th>
              <th class="morning-th"><div class="th-lbl">คาบที่ 1</div><div class="th-time">08:30–09:30</div></th>
              <th class="morning-th"><div class="th-lbl">คาบที่ 2</div><div class="th-time">09:30–10:30</div></th>
              <th class="morning-th"><div class="th-lbl">คาบที่ 3</div><div class="th-time">10:30–11:30</div></th>
              <th class="lunch-th"><div class="th-lbl">พักกลางวัน</div><div class="th-time">11:30–12:30</div></th>
              <th class="afternoon-th"><div class="th-lbl">คาบที่ 4</div><div class="th-time">12:30–13:30</div></th>
              <th class="afternoon-th"><div class="th-lbl">คาบที่ 5</div><div class="th-time">13:30–14:30</div></th>
              <th class="afternoon-th"><div class="th-lbl">คาบที่ 6</div><div class="th-time">14:30–15:30</div></th>
              <th class="afternoon-th"><div class="th-lbl">คาบที่ 7</div><div class="th-time">15:30–16:15</div></th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>

      ${
        showSignatures
          ? `<table class="sig-box">
              <tr>
                <td>ลงชื่อ ...........................................<br/>(${esc(teacherName)})<br/>ครูผู้สอน</td>
                <td>ลงชื่อ ...........................................<br/>${headLine}<br/>หัวหน้าฝ่ายวิชาการ</td>
                <td>ลงชื่อ ...........................................<br/>${directorLine}<br/>ผู้อำนวยการ${esc(schoolName)}</td>
              </tr>
            </table>`
          : `<div class="poster-footer">
              <span>🏫 ${esc(schoolName)} · ${esc(termText)}</span>
              <span>✨ ออกแบบและพิมพ์จากระบบ KRUPOCK.COM Smart Teacher Platform</span>
            </div>`
      }
    </div>
  </div>
</body>
</html>`;
}

/**
 * VERSION 2: Formal Thai Government A4 Landscape Timetable (TH Sarabun 16pt)
 */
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
          `<div class="subj-meta">${esc(s.subject_code || '-')} · ชั้น ${esc(s.grade_level)}</div>` +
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
  const [exportVersion, setExportVersion] = useState<TimetableExportVersion>('INFOGRAPHIC_COLORFUL');
  const [docTitle, setDocTitle] = useState('ตารางสอนประจำสัปดาห์');
  const [customTermText, setCustomTermText] = useState(
    termLabel?.trim() || `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`
  );

  // Infographic Background Studio state
  const [bgPresetId, setBgPresetId] = useState<string>('pastel_aurora');
  const [customBgDataUrl, setCustomBgDataUrl] = useState<string | null>(null);
  const [customBgName, setCustomBgName] = useState<string>('');
  const [bgOverlayOpacity, setBgOverlayOpacity] = useState<number>(0.12);
  const [cardGlassOpacity, setCardGlassOpacity] = useState<number>(0.88);
  const [showSignaturesInInfographic, setShowSignaturesInInfographic] = useState<boolean>(false);

  const [pdfBusy, setPdfBusy] = useState(false);
  const [pngBusy, setPngBusy] = useState(false);
  const [gdocsReady, setGdocsReady] = useState(false);

  React.useEffect(() => {
    if (open) {
      setCustomTermText(termLabel?.trim() || `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`);
      setGdocsReady(false);
    }
  }, [open, termLabel, semester, academicYear]);

  const previewHtml = useMemo(() => {
    if (exportVersion === 'INFOGRAPHIC_COLORFUL') {
      return buildTimetableInfographicHtml({
        slots,
        docTitle,
        teacherName,
        teacherPosition,
        schoolName,
        affiliation,
        termText: customTermText,
        academicHeadName,
        directorName,
        bgPresetId,
        customBgDataUrl,
        bgOverlayOpacity,
        cardGlassOpacity,
        showSignatures: showSignaturesInInfographic,
      });
    }
    return buildTimetableA4LandscapeHtml({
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
    });
  }, [
    exportVersion,
    slots,
    docTitle,
    teacherName,
    teacherPosition,
    schoolName,
    affiliation,
    customTermText,
    academicHeadName,
    directorName,
    bgPresetId,
    customBgDataUrl,
    bgOverlayOpacity,
    cardGlassOpacity,
    showSignaturesInInfographic,
  ]);

  if (!open) return null;

  const safeTeacher = teacherName.replace(/\s+/g, '_');
  const baseFilename = `ตารางสอน_${safeTeacher}_${semester}_${academicYear}`;

  const handleUploadBgImage = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await readImageFileToDataUrl(file, 2000);
      setCustomBgDataUrl(dataUrl);
      setCustomBgName(file.name);
      onToast?.(`ใส่ภาพพื้นหลัง "${file.name}" ลงในโปสเตอร์อินโฟกราฟิกเรียบร้อย!`);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'ไม่สามารถโหลดภาพพื้นหลังได้');
    }
  };

  const handleDownloadInfographicPng = async () => {
    if (!iframeRef.current) return;
    setPngBusy(true);
    try {
      const res = await exportInfographicPngFromIframe(iframeRef.current, '.infographic-poster', 2);
      triggerBlobDownload(res.blob, `${baseFilename}_อินโฟกราฟิก.png`);
      onToast?.(
        `ดาวน์โหลดภาพตารางสอนอินโฟกราฟิก (.PNG คมชัด ${res.width}×${res.height}px) สำเร็จ!`
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'ส่งออกภาพ PNG ไม่สำเร็จ');
    } finally {
      setPngBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      if (exportVersion === 'INFOGRAPHIC_COLORFUL') {
        const res = await generateSingleSheetInfographicPdfFromIframe(
          iframeRef.current,
          `${baseFilename}_อินโฟกราฟิกสีสัน.pdf`,
          '.infographic-poster'
        );
        triggerBlobDownload(res.blob, `${baseFilename}_อินโฟกราฟิกสีสัน.pdf`);
        onToast?.('ดาวน์โหลด PDF ตารางสอนอินโฟกราฟิกสีสัน 1 แผ่นเต็ม (ไม่ตัดหน้า A4) สำเร็จ!');
      } else {
        const res = await generateA4PdfFromIframe(iframeRef.current, `${baseFilename}_A4.pdf`);
        triggerBlobDownload(res.blob, `${baseFilename}_A4.pdf`);
        onToast?.('ดาวน์โหลดตารางสอนราชการ PDF (A4 แนวนอน 1 แผ่น) สำเร็จ!');
      }
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadGoogleDocs = async () => {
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
    try {
      await downloadGenuineDocxFromHtml(wordHtml, `${baseFilename}_A4Landscape`, 'landscape');
      setGdocsReady(true);
      onToast?.(
        'ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx · A4 แนวนอน · TH Sarabun New) เรียบร้อย!'
      );
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word (.docx) ไม่สำเร็จ');
    }
  };

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[96vw] xl:max-w-7xl h-[94vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring text-xs"
      >
        {/* Top Action Bar */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-700 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              <span>สตูดิโอพิมพ์ &amp; ส่งออกตารางสอน 2 เวอร์ชัน (อินโฟกราฟิกสีสันใส่พื้นหลังได้ · เอกสารราชการ A4)</span>
            </div>
            <h3 className="text-sm sm:text-base font-black mt-0.5">
              {exportVersion === 'INFOGRAPHIC_COLORFUL'
                ? 'เวอร์ชัน 1: โปสเตอร์อินโฟกราฟิกสีสันสดใสเหมือนหน้าเว็บ (ไม่ตัดกรอบ A4)'
                : 'เวอร์ชัน 2: ตารางสอนแบบราชการ A4 แนวนอน (TH Sarabun 16pt · Word/PDF)'}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {exportVersion === 'INFOGRAPHIC_COLORFUL' && (
              <button
                type="button"
                disabled={pngBusy}
                onClick={() => void handleDownloadInfographicPng()}
                className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
              >
                {pngBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{pngBusy ? 'กำลังสร้างภาพ PNG...' : 'ดาวน์โหลดอินโฟกราฟิก (.PNG คมชัด)'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              {pdfBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>
                {pdfBusy
                  ? 'กำลังสร้าง PDF...'
                  : exportVersion === 'INFOGRAPHIC_COLORFUL'
                  ? 'PDF สีสันเต็มแผ่น (ไม่ตัด A4)'
                  : 'ดาวน์โหลด PDF (A4 แนวนอน)'}
              </span>
            </button>

            {exportVersion === 'OFFICIAL_A4' && (
              <button
                type="button"
                onClick={() => void handleDownloadGoogleDocs()}
                className="px-4 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Word 365 / Google Docs (.docx)</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>
                {exportVersion === 'INFOGRAPHIC_COLORFUL' ? 'สั่งพิมพ์สีสันเต็มแผ่น' : 'สั่งพิมพ์ A4 แนวนอน'}
              </span>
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

        {/* Version Switcher + Editable Title Bar */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* 2-Version Segmented Switcher */}
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-200/80 dark:bg-slate-800 p-1 rounded-full">
              <button
                type="button"
                onClick={() => setExportVersion('INFOGRAPHIC_COLORFUL')}
                className={`px-4 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  exportVersion === 'INFOGRAPHIC_COLORFUL'
                    ? 'bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                เวอร์ชัน 1: อินโฟกราฟิกสีสันเหมือนหน้าเว็บ (ใส่ภาพพื้นหลังได้)
              </button>
              <button
                type="button"
                onClick={() => setExportVersion('OFFICIAL_A4')}
                className={`px-4 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  exportVersion === 'OFFICIAL_A4'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                เวอร์ชัน 2: แบบราชการ A4 แนวนอน (TH Sarabun)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[260px]">
              <input
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-bold w-44"
                placeholder="หัวเรื่องตารางสอน"
              />
              <input
                value={customTermText}
                onChange={(e) => setCustomTermText(e.target.value)}
                placeholder="เช่น ภาคเรียนที่ 2 ปีการศึกษา 2569"
                className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-bold text-indigo-800 dark:text-indigo-200 w-56"
              />
            </div>
          </div>

          {/* Infographic Background Studio Bar (Only in Version 1!) */}
          {exportVersion === 'INFOGRAPHIC_COLORFUL' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
              {/* Upload Custom Background Image */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{customBgDataUrl ? 'เปลี่ยนภาพพื้นหลัง' : 'ใส่ภาพพื้นหลังเอง (.JPG/.PNG)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleUploadBgImage(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>

                {customBgDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomBgDataUrl(null);
                      setCustomBgName('');
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-rose-100"
                  >
                    <Trash2 className="w-3 h-3" /> ลบภาพ ({customBgName.slice(0, 14) || 'พื้นหลัง'})
                  </button>
                )}

                {/* Preset Swatches */}
                <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1">
                    <ImageIcon className="w-3.5 h-3.5" /> ธีมสำเร็จรูป:
                  </span>
                  {BG_PRESETS.map((p) => {
                    const active = !customBgDataUrl && bgPresetId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        title={p.label}
                        onClick={() => {
                          setCustomBgDataUrl(null);
                          setCustomBgName('');
                          setBgPresetId(p.id);
                        }}
                        className={`px-2 py-1 rounded-full text-[10.5px] font-black border cursor-pointer transition flex items-center gap-1 ${
                          active
                            ? 'border-indigo-600 ring-2 ring-indigo-300 bg-indigo-50 text-indigo-900'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                          style={{ background: p.previewCss }}
                        />
                        <span className="hidden xl:inline">{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opacity Sliders & Signature Toggle */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5">
                  <span>คลุมพื้นหลัง:</span>
                  <input
                    type="range"
                    min={0}
                    max={75}
                    value={Math.round(bgOverlayOpacity * 100)}
                    onChange={(e) => setBgOverlayOpacity(Number(e.target.value) / 100)}
                    className="w-16 accent-indigo-600 cursor-pointer"
                  />
                  <span className="w-7 text-right font-mono">{Math.round(bgOverlayOpacity * 100)}%</span>
                </label>

                <label className="inline-flex items-center gap-1.5">
                  <span>กรอบตาราง:</span>
                  <input
                    type="range"
                    min={65}
                    max={100}
                    value={Math.round(cardGlassOpacity * 100)}
                    onChange={(e) => setCardGlassOpacity(Number(e.target.value) / 100)}
                    className="w-16 accent-indigo-600 cursor-pointer"
                  />
                  <span className="w-8 text-right font-mono">{Math.round(cardGlassOpacity * 100)}%</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSignaturesInInfographic}
                    onChange={(e) => setShowSignaturesInInfographic(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  <span>แนบช่องลงนาม</span>
                </label>
              </div>
            </div>
          )}

          {gdocsReady && exportVersion === 'OFFICIAL_A4' && (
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

        {/* Live Iframe Preview */}
        <div className="flex-1 bg-slate-900/90 p-3 overflow-hidden">
          <iframe
            ref={iframeRef}
            title={
              exportVersion === 'INFOGRAPHIC_COLORFUL'
                ? 'ตัวอย่างโปสเตอร์ตารางสอนอินโฟกราฟิกสีสัน'
                : 'ตัวอย่างตารางสอน A4 แนวนอน'
            }
            srcDoc={previewHtml}
            className="w-full h-full rounded-2xl bg-slate-900 shadow-inner border border-slate-700"
          />
        </div>
      </div>
    </div>
  );
};
