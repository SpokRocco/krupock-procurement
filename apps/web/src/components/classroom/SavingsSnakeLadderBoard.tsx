import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crown,
  FileDown,
  Image as ImageIcon,
  Loader2,
  Palette,
  Printer,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  exportInfographicPngFromIframe,
  generateA4PdfFromIframe,
  triggerBlobDownload,
} from '../../lib/pdfGenerator';
import { formatThaiMonthKey } from './HomeroomSetupBar';

export interface SnakeLadderStudentItem {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  photo_url?: string;
  grade_level: string;
  room_number: string;
  carry_forward: number;
  month_total: number;
  cumulative_total: number;
  saving_days: number;
}

interface BgPreset {
  id: string;
  labelTh: string;
  cssBg: string;
  darkText: boolean;
  accentHex: string;
  swatchCss: string;
}

const BG_PRESETS: readonly BgPreset[] = [
  {
    id: 'pastel_adventure',
    labelTh: 'พาสเทลสวนสนุก',
    cssBg:
      'radial-gradient(circle at 12% 18%, rgba(254,240,138,0.85), transparent 42%), radial-gradient(circle at 88% 16%, rgba(167,243,208,0.85), transparent 44%), radial-gradient(circle at 75% 86%, rgba(251,207,232,0.8), transparent 48%), linear-gradient(135deg, #e0f2fe 0%, #f0fdf4 50%, #fef9c3 100%)',
    darkText: true,
    accentHex: '#0284c7',
    swatchCss: 'linear-gradient(135deg, #bae6fd, #bbf7d0, #fef08a)',
  },
  {
    id: 'golden_treasure',
    labelTh: 'เกาะมหาสมบัติทองคำ',
    cssBg:
      'radial-gradient(circle at 15% 15%, rgba(253,224,71,0.7), transparent 45%), radial-gradient(circle at 85% 80%, rgba(251,146,60,0.45), transparent 48%), linear-gradient(135deg, #fffbeb 0%, #fef3c7 52%, #ffedd5 100%)',
    darkText: true,
    accentHex: '#d97706',
    swatchCss: 'linear-gradient(135deg, #fde68a, #f59e0b)',
  },
  {
    id: 'nan_valley',
    labelTh: 'ธรรมชาติเมืองน่าน',
    cssBg:
      'radial-gradient(circle at 85% 15%, rgba(186,230,253,0.9), transparent 45%), radial-gradient(circle at 20% 90%, rgba(110,231,183,0.75), transparent 50%), linear-gradient(150deg, #ecfdf5 0%, #d1fae5 48%, #e0f2fe 100%)',
    darkText: true,
    accentHex: '#059669',
    swatchCss: 'linear-gradient(135deg, #6ee7b7, #38bdf8)',
  },
  {
    id: 'space_rocket',
    labelTh: 'พิชิตอวกาศดวงดาว',
    cssBg:
      'radial-gradient(circle at 20% 25%, rgba(139,92,246,0.45), transparent 45%), radial-gradient(circle at 80% 75%, rgba(14,165,233,0.4), transparent 48%), linear-gradient(135deg, #0f172a 0%, #1e1b4b 52%, #312e81 100%)',
    darkText: false,
    accentHex: '#f59e0b',
    swatchCss: 'linear-gradient(135deg, #1e1b4b, #6366f1)',
  },
  {
    id: 'sakura_cute',
    labelTh: 'ซากุระชมพูพาสเทล',
    cssBg:
      'radial-gradient(circle at 18% 20%, rgba(251,207,232,0.85), transparent 46%), radial-gradient(circle at 86% 80%, rgba(254,215,170,0.8), transparent 46%), linear-gradient(135deg, #fff1f2 0%, #fce7f3 50%, #fff7ed 100%)',
    darkText: true,
    accentHex: '#db2777',
    swatchCss: 'linear-gradient(135deg, #fbcfe8, #fed7aa)',
  },
  {
    id: 'obec_clean',
    labelTh: 'ทางการ สพฐ. (ประหยัดหมึก)',
    cssBg: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
    darkText: true,
    accentHex: '#1e3a8a',
    swatchCss: 'linear-gradient(135deg, #ffffff, #e2e8f0)',
  },
];

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg,#f59e0b,#ef4444)',
  'linear-gradient(135deg,#10b981,#0ea5e9)',
  'linear-gradient(135deg,#6366f1,#a855f7)',
  'linear-gradient(135deg,#ec4899,#f97316)',
  'linear-gradient(135deg,#14b8a6,#2563eb)',
  'linear-gradient(135deg,#8b5cf6,#ec4899)',
];

function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getInitials(fullName: string): string {
  const clean = fullName.replace(/^เด็ก(ชาย|หญิง)\s*|^นาย\s*|^นางสาว\s*/, '').trim();
  return clean.slice(0, 2) || 'นร';
}

function compressUploadedBg(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1600;
        const maxH = 1130;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(String(reader.result || ''));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปพื้นหลังได้'));
    reader.readAsDataURL(file);
  });
}

/**
 * Builds the serpentine (Snake & Ladder / บันไดงู) rows with Rank #1 at the VERY TOP.
 * Row 0: left -> right (#1, #2, #3, #4...)
 * Row 1: right -> left (...#8, #7, #6, #5)
 * Row 2: left -> right (#9, #10...)
 */
function buildSerpentineRows<T>(
  ranked: Array<T & { rank: number }>,
  colsPerRow: number
): Array<{ rowIndex: number; reversed: boolean; cells: Array<T & { rank: number }> }> {
  const rows: Array<{ rowIndex: number; reversed: boolean; cells: Array<T & { rank: number }> }> = [];
  for (let i = 0; i < ranked.length; i += colsPerRow) {
    const rowIndex = Math.floor(i / colsPerRow);
    const slice = ranked.slice(i, i + colsPerRow);
    const reversed = rowIndex % 2 === 1;
    rows.push({
      rowIndex,
      reversed,
      cells: reversed ? [...slice].reverse() : slice,
    });
  }
  return rows;
}

export function buildSnakeLadderA4LandscapeHtml(params: {
  schoolName: string;
  affiliation: string;
  gradeLabel: string;
  monthLabel: string;
  posterTitle: string;
  posterSubtitle: string;
  teacherNames: string;
  sortBy: 'cumulative' | 'month';
  ranked: Array<SnakeLadderStudentItem & { rank: number }>;
  preset: BgPreset;
  customBgDataUrl: string;
  bgOverlayOpacity: number; // 0..0.85
}): string {
  const {
    schoolName,
    affiliation,
    gradeLabel,
    monthLabel,
    posterTitle,
    posterSubtitle,
    teacherNames,
    sortBy,
    ranked,
    preset,
    customBgDataUrl,
    bgOverlayOpacity,
  } = params;

  const totalCount = ranked.length;
  const colsPerRow = totalCount <= 8 ? 4 : totalCount <= 15 ? 5 : totalCount <= 24 ? 6 : 7;
  const rows = buildSerpentineRows(ranked, colsPerRow);
  const compactMode = rows.length >= 4;
  const isDarkTheme = !customBgDataUrl && !preset.darkText;

  const totalMonth = ranked.reduce((a, s) => a + s.month_total, 0);
  const totalCum = ranked.reduce((a, s) => a + s.cumulative_total, 0);
  const activeCount = ranked.filter((s) =>
    sortBy === 'cumulative' ? s.cumulative_total > 0 : s.month_total > 0
  ).length;

  const bgLayerStyle = customBgDataUrl
    ? `background: #ffffff;`
    : `background: ${preset.cssBg};`;

  const customBgNodesHtml = customBgDataUrl
    ? `<img src="${customBgDataUrl}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;pointer-events:none;" />
       <div style="position:absolute;inset:0;background:rgba(255,255,255,${bgOverlayOpacity.toFixed(
         2
       )});z-index:0;pointer-events:none;"></div>`
    : '';

  const headerTextColor = isDarkTheme ? '#ffffff' : '#0f172a';
  const subTextColor = isDarkTheme ? '#e2e8f0' : '#334155';

  const rowsHtml = rows
    .map((row, rIdx) => {
      const cellsHtml = row.cells
        .map((stu, cIdx) => {
          const isTop1 = stu.rank === 1;
          const isTop2 = stu.rank === 2;
          const isTop3 = stu.rank === 3;
          const medalIcon = isTop1 ? '👑' : isTop2 ? '🥈' : isTop3 ? '🥉' : '🪜';
          const badgeBg = isTop1
            ? 'background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;'
            : isTop2
            ? 'background:linear-gradient(135deg,#64748b,#334155);color:#fff;'
            : isTop3
            ? 'background:linear-gradient(135deg,#d97706,#b45309);color:#fff;'
            : `background:${preset.accentHex};color:#fff;`;
          const cardBorder = isTop1
            ? 'border:2.2pt solid #f59e0b;background:linear-gradient(180deg,#fffbeb,#ffffff);box-shadow:0 4px 12px rgba(245,158,11,0.28);'
            : isTop2
            ? 'border:1.8pt solid #94a3b8;background:rgba(255,255,255,0.95);'
            : isTop3
            ? 'border:1.8pt solid #d97706;background:rgba(255,251,235,0.95);'
            : 'border:1.1pt solid rgba(148,163,184,0.65);background:rgba(255,255,255,0.93);';

          const avatarHtml = stu.photo_url
            ? `<img src="${stu.photo_url}" style="width:${compactMode ? '40px' : '54px'};height:${
                compactMode ? '40px' : '54px'
              };border-radius:999px;object-fit:cover;border:2.2px solid ${
                isTop1 ? '#f59e0b' : preset.accentHex
              };display:block;margin:0 auto;" />`
            : `<div style="width:${compactMode ? '40px' : '54px'};height:${
                compactMode ? '40px' : '54px'
              };border-radius:999px;background:${
                AVATAR_GRADIENTS[stu.student_number % AVATAR_GRADIENTS.length]
              };color:#ffffff;font-weight:700;font-size:${
                compactMode ? '14pt' : '18pt'
              };display:flex;align-items:center;justify-content:center;margin:0 auto;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.16);">${escHtml(
                getInitials(stu.full_name)
              )}</div>`;

          const primaryAmt = sortBy === 'cumulative' ? stu.cumulative_total : stu.month_total;
          const secondaryLabel =
            sortBy === 'cumulative'
              ? `เดือนนี้ ${stu.month_total.toLocaleString('th-TH')}฿`
              : `สะสม ${stu.cumulative_total.toLocaleString('th-TH')}฿`;

          // Horizontal path connector showing climb direction toward Rank #1
          const showHorizArrow = cIdx < row.cells.length - 1;
          const arrowChar = row.reversed ? '→' : '←';

          return `
            <div style="position:relative;display:flex;align-items:center;flex:1;min-width:0;">
              <div style="flex:1;min-width:0;border-radius:12px;padding:${
                compactMode ? '4pt 5pt' : '6pt 7pt'
              };text-align:center;${cardBorder}">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2pt;">
                  <span style="display:inline-block;padding:0 6pt;border-radius:999px;font-size:${
                    compactMode ? '11pt' : '12.5pt'
                  };font-weight:700;line-height:1.25;${badgeBg}">${medalIcon} อันดับ ${
            stu.rank
          }</span>
                  <span style="font-size:11pt;color:#64748b;font-weight:700;">เลขที่ ${
                    stu.student_number
                  }</span>
                </div>
                ${avatarHtml}
                <div style="font-size:${
                  compactMode ? '12.5pt' : '14pt'
                };font-weight:700;color:#0f172a;line-height:1.15;margin-top:2pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escHtml(stu.full_name)}
                </div>
                <div style="margin-top:2pt;display:inline-block;padding:0.5pt 7pt;border-radius:999px;background:${
                  isTop1 ? '#fef3c7' : '#ecfdf5'
                };color:${isTop1 ? '#92400e' : '#065f46'};font-size:${
            compactMode ? '13pt' : '15pt'
          };font-weight:700;line-height:1.2;">
                  ${primaryAmt.toLocaleString('th-TH')} บาท
                </div>
                <div style="font-size:10.5pt;color:#475569;line-height:1.15;margin-top:1pt;">
                  ${escHtml(secondaryLabel)}
                </div>
              </div>
              ${
                showHorizArrow
                  ? `<div style="width:16px;text-align:center;font-size:14pt;font-weight:700;color:${
                      isDarkTheme ? '#fde047' : preset.accentHex
                    };flex-shrink:0;">${arrowChar}</div>`
                  : ''
              }
            </div>
          `;
        })
        .join('');

      // Pad partial serpentine rows with empty grid slots so every card keeps uniform width
      // and Rank #(N+1) sits directly underneath Rank #N right along the climbing ladder!
      const missingSlots = Math.max(0, colsPerRow - row.cells.length);
      const emptySpacersHtml = Array.from({ length: missingSlots })
        .map(() => `<div style="min-width:0;"></div>`)
        .join('');
      const paddedRowHtml = row.reversed
        ? `${emptySpacersHtml}${cellsHtml}`
        : `${cellsHtml}${emptySpacersHtml}`;

      // Vertical ladder climb connector between rows (on alternating right / left ends)
      const ladderAlign = row.reversed
        ? 'justify-content:flex-start;padding-left:60px;'
        : 'justify-content:flex-end;padding-right:60px;';
      const ladderRowHtml =
        rIdx < rows.length - 1
          ? `<div style="display:flex;${ladderAlign}height:${
              compactMode ? '15px' : '20px'
            };align-items:center;">
               <span style="display:inline-flex;align-items:center;gap:4px;padding:1px 10px;border-radius:999px;background:rgba(245,158,11,0.95);color:#fff;font-size:11pt;font-weight:700;line-height:1.15;box-shadow:0 2px 6px rgba(245,158,11,0.3);">🪜 ไต่บันไดขึ้นอันดับบน ▲</span>
             </div>`
          : '';

      return `
        <div style="display:grid;grid-template-columns:repeat(${colsPerRow}, minmax(0, 1fr));gap:6px;align-items:stretch;">
          ${paddedRowHtml}
        </div>
        ${ladderRowHtml}
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>กระดานบันไดงูนักออม_${escHtml(gradeLabel)}_${escHtml(monthLabel)}</title>
  <style>
    @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; }
    @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "Sarabun", sans-serif;
      font-size: 16pt;
      margin: 0;
      padding: 12px;
      background: #cbd5e1;
    }
    .a4-page {
      width: 297mm;
      height: 210mm;
      padding: 7mm 9mm;
      margin: 0 auto;
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: 0 12px 32px rgba(15,23,42,0.28);
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      ${bgLayerStyle}
    }
    .a4-layer {
      position: relative;
      z-index: 1;
    }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { margin: 0 !important; box-shadow: none !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="a4-page" data-orientation="landscape" data-preserve-bg="true">
    ${customBgNodesHtml}
    <!-- TOP HEADER BANNER -->
    <div class="a4-layer" style="display:flex;align-items:center;justify-content:space-between;gap:12px;background:${
      isDarkTheme ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.88)'
    };border:1.5pt solid ${preset.accentHex};border-radius:14px;padding:6pt 12pt;">
      <div>
        <div style="font-size:20pt;font-weight:700;line-height:1.1;color:${headerTextColor};">
          🏆 ${escHtml(posterTitle)}
        </div>
        <div style="font-size:14.5pt;font-weight:700;color:${subTextColor};line-height:1.2;">
          ${escHtml(posterSubtitle)} · ${escHtml(schoolName)} (${escHtml(affiliation)})
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-shrink:0;">
        <div style="background:#ecfdf5;border:1pt solid #10b981;border-radius:10px;padding:3pt 9pt;text-align:center;">
          <div style="font-size:11pt;color:#065f46;font-weight:700;line-height:1.1;">ยอดสะสมทั้งห้อง</div>
          <div style="font-size:17pt;color:#047857;font-weight:700;line-height:1.1;">${totalCum.toLocaleString('th-TH')} ฿</div>
        </div>
        <div style="background:#fffbeb;border:1pt solid #f59e0b;border-radius:10px;padding:3pt 9pt;text-align:center;">
          <div style="font-size:11pt;color:#92400e;font-weight:700;line-height:1.1;">ออมเดือนนี้ (${escHtml(monthLabel)})</div>
          <div style="font-size:17pt;color:#b45309;font-weight:700;line-height:1.1;">${totalMonth.toLocaleString('th-TH')} ฿</div>
        </div>
        <div style="background:#eef2ff;border:1pt solid #6366f1;border-radius:10px;padding:3pt 9pt;text-align:center;">
          <div style="font-size:11pt;color:#3730a3;font-weight:700;line-height:1.1;">นักเรียนร่วมออม</div>
          <div style="font-size:17pt;color:#4338ca;font-weight:700;line-height:1.1;">${activeCount}/${totalCount} คน</div>
        </div>
      </div>
    </div>

    <!-- SNAKE & LADDER SERPENTINE BOARD (RANK #1 AT TOP!) -->
    <div class="a4-layer" style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:6px;margin:6pt 0;">
      ${rowsHtml}
    </div>

    <!-- FOOTER SIGNATURE STRIP -->
    <div class="a4-layer" style="display:flex;align-items:center;justify-content:space-between;background:${
      isDarkTheme ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.88)'
    };border-radius:10px;padding:3.5pt 10pt;font-size:13pt;font-weight:700;color:${headerTextColor};border:0.9pt solid rgba(148,163,184,0.6);">
      <span>🐷 โครงการธนาคารโรงเรียน สพฐ. · จัดอันดับแบบบันไดงู (ยอดสูงสุดอยู่อันดับ 1 บนสุด)</span>
      <span>ครูประจำชั้น: ${escHtml(teacherNames || 'ครูประจำชั้น')} · ${escHtml(gradeLabel)} · KRUPOCK.COM</span>
    </div>
  </div>
</body>
</html>`;
}

interface SavingsSnakeLadderBoardProps {
  students: SnakeLadderStudentItem[];
  monthKey: string;
  selectedGrade: string;
  selectedRoom: string;
  gradeLabel: string;
  availableClasses: Array<{ grade_level: string; room_number: string; student_count: number }>;
  onSelectClass: (grade: string, room: string) => void;
  teacherNames?: string;
  onInspectStudent?: (studentId: string) => void;
  onToast?: (msg: string) => void;
}

export const SavingsSnakeLadderBoard: React.FC<SavingsSnakeLadderBoardProps> = ({
  students,
  monthKey,
  selectedGrade,
  selectedRoom,
  gradeLabel,
  availableClasses,
  onSelectClass,
  teacherNames = '',
  onInspectStudent,
  onToast,
}) => {
  const [sortBy, setSortBy] = useState<'cumulative' | 'month'>('cumulative');
  const [presetId, setPresetId] = useState<string>('pastel_adventure');
  const [customBgDataUrl, setCustomBgDataUrl] = useState<string>('');
  const [bgOverlayOpacity, setBgOverlayOpacity] = useState<number>(0.25);
  const [posterTitle, setPosterTitle] = useState<string>('');
  const [posterSubtitle, setPosterSubtitle] = useState<string>('');
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);
  const [pdfBusy, setPdfBusy] = useState<string>('');
  const [pngBusy, setPngBusy] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const hiddenIframeRef = useRef<HTMLIFrameElement | null>(null);

  const monthLabel = formatThaiMonthKey(monthKey);
  const effectiveTitle =
    posterTitle.trim() || `กระดานบันไดงูนักออมเงินดีเด่น ชั้น ${gradeLabel}`;
  const effectiveSubtitle =
    posterSubtitle.trim() ||
    `ประจำเดือน ${monthLabel} · เรียงอันดับ${
      sortBy === 'cumulative' ? 'ยอดออมสะสมสุทธิสูงสุด' : 'ยอดฝากประจำเดือนสูงสุด'
    }ไว้ด้านบนสุด`;

  const preset = useMemo(
    () => BG_PRESETS.find((p) => p.id === presetId) || BG_PRESETS[0],
    [presetId]
  );

  const ranked = useMemo(() => {
    const sorted = [...students].sort((a, b) =>
      sortBy === 'cumulative'
        ? b.cumulative_total - a.cumulative_total ||
          b.month_total - a.month_total ||
          a.student_number - b.student_number
        : b.month_total - a.month_total ||
          b.cumulative_total - a.cumulative_total ||
          a.student_number - b.student_number
    );
    return sorted.map((stu, idx) => ({ ...stu, rank: idx + 1 }));
  }, [students, sortBy]);

  const colsPerRow = ranked.length <= 8 ? 4 : ranked.length <= 15 ? 5 : 6;
  const serpentineRows = useMemo(
    () => buildSerpentineRows(ranked, colsPerRow),
    [ranked, colsPerRow]
  );

  const a4Html = useMemo(
    () =>
      buildSnakeLadderA4LandscapeHtml({
        schoolName: 'โรงเรียนบ้านหาดเค็ด',
        affiliation: 'สพป.น่าน เขต 1',
        gradeLabel: `ชั้น ${gradeLabel}`,
        monthLabel,
        posterTitle: effectiveTitle,
        posterSubtitle: effectiveSubtitle,
        teacherNames,
        sortBy,
        ranked,
        preset,
        customBgDataUrl,
        bgOverlayOpacity,
      }),
    [
      gradeLabel,
      monthLabel,
      effectiveTitle,
      effectiveSubtitle,
      teacherNames,
      sortBy,
      ranked,
      preset,
      customBgDataUrl,
      bgOverlayOpacity,
    ]
  );

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressUploadedBg(file);
      setCustomBgDataUrl(dataUrl);
      onToast?.(`อัปโหลดรูปพื้นหลัง "${file.name}" เรียบร้อยแล้ว!`);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'อัปโหลดรูปพื้นหลังไม่สำเร็จ');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadPng = async (targetIframe: HTMLIFrameElement | null) => {
    if (!targetIframe) return;
    setPngBusy(true);
    try {
      const fileName = `อินโฟกราฟิกบันไดงูการออม_${gradeLabel}_${monthKey}.png`.replace(
        /[/\\?%*:|"<> ]/g,
        '_'
      );
      const res = await exportInfographicPngFromIframe(targetIframe, '.a4-page', 2);
      triggerBlobDownload(res.blob, fileName);
      onToast?.(
        `บันทึกรูปภาพอินโฟกราฟิก A4 แนวนอน (${res.width}×${res.height}px) เรียบร้อย!`
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'สร้างไฟล์รูปภาพ PNG ไม่สำเร็จ');
    } finally {
      setPngBusy(false);
    }
  };

  const handleDownloadPdf = async (targetIframe: HTMLIFrameElement | null) => {
    if (!targetIframe) return;
    setPdfBusy('กำลังสร้าง PDF A4 แนวนอน...');
    try {
      const fileName = `อินโฟกราฟิกบันไดงูการออม_${gradeLabel}_${monthKey}.pdf`.replace(
        /[/\\?%*:|"<> ]/g,
        '_'
      );
      const res = await generateA4PdfFromIframe(targetIframe, fileName, (c, t) =>
        setPdfBusy(`สร้าง PDF (${c}/${t})`)
      );
      triggerBlobDownload(res.blob, res.file.name);
      onToast?.('ดาวน์โหลดอินโฟกราฟิกบันไดงู (PDF A4 แนวนอน 100%) เรียบร้อย!');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy('');
    }
  };

  const isDarkTheme = !customBgDataUrl && !preset.darkText;
  const boardBgStyle: React.CSSProperties = customBgDataUrl
    ? {
        backgroundImage: `linear-gradient(rgba(255,255,255,${bgOverlayOpacity}), rgba(255,255,255,${bgOverlayOpacity})), url("${customBgDataUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : { background: preset.cssBg };

  return (
    <div className="space-y-4 text-xs">
      {/* Studio Controls & Background Customizer */}
      <div className="rounded-[24px] border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 text-[10.5px] font-black">
              <Sparkles className="w-3.5 h-3.5" />
              กระดานจัดอันดับบันไดงูทั้งห้องเรียน (ดึงรูปนักเรียนจากฐานข้อมูล + ออกอินโฟกราฟิก A4 แนวนอน)
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              บอร์ดบันไดงูนักออมเงินทั้งห้อง — ชั้น {gradeLabel} ({ranked.length} คน)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" /> ตัวอย่าง &amp; พิมพ์ A4 แนวนอน
            </button>
            <button
              type="button"
              disabled={pngBusy}
              onClick={() => void handleDownloadPng(hiddenIframeRef.current)}
              className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {pngBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
              <span>{pngBusy ? 'กำลังสร้างรูป PNG...' : 'ดาวน์โหลดรูป PNG (A4 แนวนอน)'}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(pdfBusy)}
              onClick={() => void handleDownloadPdf(hiddenIframeRef.current)}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-rose-600 to-orange-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              {pdfBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              <span>{pdfBusy || 'ดาวน์โหลด PDF อินโฟกราฟิก (A4 แนวนอน)'}</span>
            </button>
          </div>
        </div>

        {/* Class Picker + Sort Mode + Custom Title */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="md:col-span-3 space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-orange-600" /> เลือกชั้นเรียน (แสดงทั้งห้อง)
            </span>
            <select
              value={`${selectedGrade}__${selectedRoom}`}
              onChange={(e) => {
                const [g, r] = e.target.value.split('__');
                onSelectClass(g, r);
              }}
              className="w-full rounded-xl border-2 border-orange-200 dark:border-orange-800 bg-orange-50/50 dark:bg-slate-950 px-3 py-1.5 font-black text-orange-900 dark:text-orange-200"
            >
              {availableClasses.map((c) => (
                <option
                  key={`${c.grade_level}__${c.room_number}`}
                  value={`${c.grade_level}__${c.room_number}`}
                >
                  ชั้น {c.grade_level} ({c.student_count} คน)
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-3 space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200 block">
              เกณฑ์จัดอันดับบันไดงู
            </span>
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setSortBy('cumulative')}
                className={`py-1.5 rounded-lg font-black text-[11px] cursor-pointer transition ${
                  sortBy === 'cumulative'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ยอดสะสมสูงสุด
              </button>
              <button
                type="button"
                onClick={() => setSortBy('month')}
                className={`py-1.5 rounded-lg font-black text-[11px] cursor-pointer transition ${
                  sortBy === 'month'
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ฝากเดือนนี้สูงสุด
              </button>
            </div>
          </div>

          <label className="md:col-span-3 space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200">
              หัวข้อบนโปสเตอร์อินโฟกราฟิก
            </span>
            <input
              type="text"
              value={posterTitle}
              onChange={(e) => setPosterTitle(e.target.value)}
              placeholder={`กระดานบันไดงูนักออมเงินดีเด่น ชั้น ${gradeLabel}`}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
            />
          </label>

          <label className="md:col-span-3 space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200">
              ข้อความสร้างแรงบันดาลใจใต้หัวข้อ
            </span>
            <input
              type="text"
              value={posterSubtitle}
              onChange={(e) => setPosterSubtitle(e.target.value)}
              placeholder={`ประจำเดือน ${monthLabel} · ออมวันละนิด พิชิตยอดสูงสุด!`}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
            />
          </label>
        </div>

        {/* Background Theme Presets + Teacher Custom Photo Uploader */}
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-violet-600" />
              เลือกรูปพื้นหลังสำเร็จรูป หรืออัปโหลดรูปพื้นหลังของครูเองสำหรับอินโฟกราฟิก A4 แนวนอน:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3.5 py-1.5 rounded-full bg-violet-600 hover:bg-violet-700 text-white font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>อัปโหลดรูปพื้นหลัง (.JPG / .PNG)</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadBg}
                />
              </label>
              {customBgDataUrl && (
                <button
                  type="button"
                  onClick={() => setCustomBgDataUrl('')}
                  className="px-3 py-1.5 rounded-full bg-rose-100 hover:bg-rose-200 text-rose-800 font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> ลบรูปพื้นหลังที่อัปโหลด
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {BG_PRESETS.map((p) => {
              const active = !customBgDataUrl && presetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setCustomBgDataUrl('');
                    setPresetId(p.id);
                  }}
                  className={`px-3 py-1.5 rounded-xl border-2 font-black text-[11px] inline-flex items-center gap-2 cursor-pointer transition ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-md border border-slate-300 shrink-0"
                    style={{ background: p.swatchCss }}
                  />
                  <span>{p.labelTh}</span>
                </button>
              );
            })}

            {customBgDataUrl && (
              <div className="flex items-center gap-2 ml-auto bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800 rounded-xl px-3 py-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-violet-600" />
                <span className="font-bold text-[11px]">ความโปร่งแสงพื้นหลัง:</span>
                <input
                  type="range"
                  min={0}
                  max={80}
                  value={Math.round(bgOverlayOpacity * 100)}
                  onChange={(e) => setBgOverlayOpacity(Number(e.target.value) / 100)}
                  className="w-24 accent-violet-600"
                />
                <span className="font-mono font-black text-[11px]">
                  {Math.round(bgOverlayOpacity * 100)}%
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* LIVE INTERACTIVE SNAKE & LADDER CLASSROOM BOARD (HIGHEST SAVER ON TOP!) */}
      <div
        className="rounded-[28px] border-2 border-amber-300/90 shadow-lg p-5 sm:p-6 space-y-4 overflow-hidden transition-all"
        style={boardBgStyle}
      >
        {/* Board Poster Header */}
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 backdrop-blur-sm ${
            isDarkTheme
              ? 'bg-slate-900/70 border-indigo-400/50 text-white'
              : 'bg-white/90 border-amber-300 text-slate-900'
          }`}
        >
          <div>
            <div className="text-lg sm:text-xl font-black flex items-center gap-2">
              <Crown className="w-6 h-6 text-amber-500 shrink-0" />
              <span>{effectiveTitle}</span>
            </div>
            <p className={`text-xs font-bold mt-0.5 ${isDarkTheme ? 'text-indigo-200' : 'text-slate-600'}`}>
              {effectiveSubtitle} · โรงเรียนบ้านหาดเค็ด
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-[10px] font-black text-emerald-700">ยอดสะสมทั้งห้อง</div>
              <div className="text-base font-black text-emerald-800">
                {ranked.reduce((a, s) => a + s.cumulative_total, 0).toLocaleString('th-TH')} ฿
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-center">
              <div className="text-[10px] font-black text-amber-700">ฝากเดือนนี้</div>
              <div className="text-base font-black text-amber-800">
                {ranked.reduce((a, s) => a + s.month_total, 0).toLocaleString('th-TH')} ฿
              </div>
            </div>
          </div>
        </div>

        {/* Serpentine Zig-Zag Snake & Ladder Rows */}
        {ranked.length === 0 ? (
          <div className="rounded-2xl bg-white/90 p-10 text-center font-bold text-slate-500">
            ไม่พบรายชื่อนักเรียนในชั้น {gradeLabel}
          </div>
        ) : (
          <div className="space-y-2">
            {serpentineRows.map((row, rIdx) => (
              <div key={row.rowIndex} className="space-y-2">
                <div
                  className="grid gap-3 items-stretch"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(colsPerRow, Math.max(1, ranked.length))}, minmax(0, 1fr))`,
                  }}
                >
                  {row.reversed &&
                    row.cells.length < Math.min(colsPerRow, ranked.length) &&
                    Array.from({
                      length: Math.min(colsPerRow, ranked.length) - row.cells.length,
                    }).map((_, padIdx) => (
                      <div key={`pad-left-${row.rowIndex}-${padIdx}`} aria-hidden="true" />
                    ))}
                  {row.cells.map((stu, cIdx) => {
                    const isTop1 = stu.rank === 1;
                    const isTop2 = stu.rank === 2;
                    const isTop3 = stu.rank === 3;
                    const primaryAmt = sortBy === 'cumulative' ? stu.cumulative_total : stu.month_total;
                    const showArrow = cIdx < row.cells.length - 1;

                    return (
                      <div key={stu.student_id} className="relative flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectStudent?.(stu.student_id)}
                          className={`flex-1 h-full rounded-2xl p-3 text-center transition hover:scale-[1.03] cursor-pointer flex flex-col justify-between gap-2 shadow-md ${
                            isTop1
                              ? 'bg-gradient-to-b from-amber-50 via-white to-orange-50 border-3 border-amber-400 ring-2 ring-amber-300/70'
                              : isTop2
                              ? 'bg-white/95 border-2 border-slate-400'
                              : isTop3
                              ? 'bg-amber-50/95 border-2 border-amber-500'
                              : 'bg-white/92 border border-slate-200 hover:border-indigo-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-black inline-flex items-center gap-1 ${
                                isTop1
                                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'
                                  : isTop2
                                  ? 'bg-slate-600 text-white'
                                  : isTop3
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-indigo-600 text-white'
                              }`}
                            >
                              {isTop1 ? '👑' : isTop2 ? '🥈' : isTop3 ? '🥉' : '🪜'} อันดับ {stu.rank}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              เลขที่ {stu.student_number}
                            </span>
                          </div>

                          <div className="flex flex-col items-center gap-1.5">
                            {stu.photo_url ? (
                              <img
                                src={stu.photo_url}
                                alt={stu.full_name}
                                className={`w-16 h-16 rounded-full object-cover shadow-sm ${
                                  isTop1
                                    ? 'ring-4 ring-amber-400'
                                    : isTop2
                                    ? 'ring-3 ring-slate-400'
                                    : isTop3
                                    ? 'ring-3 ring-amber-500'
                                    : 'ring-2 ring-indigo-300'
                                }`}
                              />
                            ) : (
                              <div
                                className={`w-16 h-16 rounded-full text-white font-black text-lg flex items-center justify-center shadow-sm ${
                                  isTop1 ? 'ring-4 ring-amber-300' : 'ring-2 ring-white'
                                }`}
                                style={{
                                  background:
                                    AVATAR_GRADIENTS[stu.student_number % AVATAR_GRADIENTS.length],
                                }}
                              >
                                {getInitials(stu.full_name)}
                              </div>
                            )}

                            <div className="font-black text-xs text-slate-900 leading-tight line-clamp-2">
                              {stu.full_name}
                            </div>
                          </div>

                          <div className="space-y-0.5">
                            <div
                              className={`inline-block px-3 py-0.5 rounded-full font-black text-sm ${
                                isTop1
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {primaryAmt.toLocaleString('th-TH')} ฿
                            </div>
                            <div className="text-[10px] font-bold text-slate-500">
                              {sortBy === 'cumulative'
                                ? `เดือนนี้ ${stu.month_total.toLocaleString('th-TH')}฿ · ${stu.saving_days} วัน`
                                : `สะสม ${stu.cumulative_total.toLocaleString('th-TH')}฿`}
                            </div>
                          </div>
                        </button>

                        {showArrow && (
                          <div
                            className={`hidden sm:flex w-6 h-6 rounded-full items-center justify-center shrink-0 shadow-xs ${
                              isDarkTheme
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/90 text-indigo-700 border border-indigo-200'
                            }`}
                            title="เส้นทางไต่บันไดงูสู่ยอดอันดับ 1"
                          >
                            {row.reversed ? (
                              <ArrowRight className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowLeft className="w-3.5 h-3.5" />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Climbing Ladder Connector between Rows */}
                {rIdx < serpentineRows.length - 1 && (
                  <div
                    className={`flex ${row.reversed ? 'justify-start pl-10' : 'justify-end pr-10'}`}
                  >
                    <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-500 text-white font-black text-[10.5px] shadow-sm">
                      <ArrowUp className="w-3.5 h-3.5" /> 🪜 ไต่บันไดขึ้นสู่อันดับบน
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Off-screen hidden iframe for instant 1-click PDF A4 Landscape download */}
      <iframe
        ref={hiddenIframeRef}
        title="Hidden Snake Ladder A4 PDF Builder"
        srcDoc={a4Html}
        className="fixed -left-[9999px] top-0 w-[1123px] h-[794px] border-0 pointer-events-none"
      />

      {/* Full-Screen A4 Landscape Infographic Preview & Print Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-7xl h-[93vh] rounded-[28px] bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-amber-500 via-orange-600 to-rose-600 text-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div>
                <div className="text-[11px] font-black text-amber-100">
                  อินโฟกราฟิกบันไดงูนักออมทั้งห้อง · ขนาดกระดาษ A4 แนวนอน (297×210mm) · TH Sarabun New 100%
                </div>
                <h3 className="text-sm sm:text-base font-black">{effectiveTitle}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={pngBusy}
                  onClick={() => void handleDownloadPng(iframeRef.current)}
                  className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {pngBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                  <span>{pngBusy ? 'กำลังสร้างรูป...' : 'ดาวน์โหลดรูป PNG'}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(pdfBusy)}
                  onClick={() => void handleDownloadPdf(iframeRef.current)}
                  className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-amber-300 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                >
                  {pdfBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4" />
                  )}
                  <span>{pdfBusy || 'ดาวน์โหลด PDF (A4 แนวนอน 100%)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const win = iframeRef.current?.contentWindow;
                    if (win) {
                      win.focus();
                      win.print();
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-white text-orange-700 hover:bg-amber-50 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> สั่งพิมพ์ A4 แนวนอน
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-300 dark:bg-slate-950 overflow-hidden">
              <iframe
                ref={iframeRef}
                title="Snake Ladder Savings A4 Landscape Preview"
                srcDoc={a4Html}
                className="w-full h-full border-0 bg-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
