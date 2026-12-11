import ExcelJS from 'exceljs';
import {
  calculatePp5Grade,
  formatQualityLevelTh,
  OBEC_5_COMPETENCIES_LABELS,
  OBEC_8_TRAITS_LABELS,
} from '@obec/shared';
import type { AcademicDocumentEntity, Pp5ReportExportMode } from '../types/storeTypes.js';

export type Pp5ExportMode = Pp5ReportExportMode;

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_DAYS_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const OBEC_LEGAL_DISCLAIMER =
  'เอกสารหลักฐานการศึกษาที่สถานศึกษากำหนด ตามแนวปฏิบัติการวัดและประเมินผลการเรียนรู้ ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑ — สถานศึกษาออกแบบและปรับได้ตามบริบท ไม่ใช่แบบพิมพ์ที่กระทรวงศึกษาธิการควบคุมและบังคับแบบ (ได้แก่ ปพ.๑ ปพ.๒ ปพ.๓)';

const GRADE_BUCKETS = ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0', 'ร', 'มส'] as const;

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Exact symbols matching official OBEC ปพ.5 & uploaded Excel report */
function markToSymbol(mark: string): string {
  if (mark === 'PRESENT') return '✓';
  if (mark === 'LATE') return 'ส';
  if (mark === 'SICK') return 'ป';
  if (mark === 'PERSONAL') return 'ล';
  if (mark === 'ABSENT') return 'ข';
  return '✓';
}

/**
 * Exact OBEC 8-traits summarization rule matching uploaded Excel report:
 *  - 8/0/0/0, 7/1/0/0, 6/2/0/0, 5/3/0/0 => ดีเยี่ยม (3)
 *  - 4/4/0/0 => ดี (2)
 */
function summarize8Traits(scores: number[]) {
  const arr = Array.from({ length: 8 }, (_, i) => {
    const v = Number(scores?.[i] ?? 3);
    return v >= 0 && v <= 3 ? Math.round(v) : 3;
  });
  let c3 = 0;
  let c2 = 0;
  let c1 = 0;
  let c0 = 0;
  for (const v of arr) {
    if (v === 3) c3 += 1;
    else if (v === 2) c2 += 1;
    else if (v === 1) c1 += 1;
    else c0 += 1;
  }

  let level = 3;
  if (c0 > 0) level = 0;
  else if (c3 >= 5 && c1 === 0) level = 3;
  else if (c3 + c2 >= 5) level = 2;
  else level = 1;

  return {
    scores: arr,
    c3,
    c2,
    c1,
    c0,
    ratioText: `${c3}/${c2}/${c1}/${c0}`,
    level,
    labelTh: formatQualityLevelTh(level),
  };
}

function computeStudentStats(doc: AcademicDocumentEntity) {
  const totalHours = Math.max(1, doc.total_hours || 20);
  return doc.students.map((stu) => {
    const attPct = Math.min(100, Math.round((stu.attendedHours / totalHours) * 100));
    const totalScore =
      Number(stu.formativeScore || 0) +
      Number(stu.midtermScore || 0) +
      Number(stu.finalScore || 0);
    const grade = calculatePp5Grade({
      totalScore,
      attendancePct: attPct,
      roundingPolicy: doc.rounding_policy,
      specialStatus: stu.specialStatus,
    });
    const traitInfo = summarize8Traits(stu.traitsScores);
    return {
      ...stu,
      attPct,
      totalScore,
      grade,
      traitScores8: traitInfo.scores,
      traitRatioText: traitInfo.ratioText,
      traitSummaryLevel: traitInfo.level,
      traitSummaryTh: traitInfo.labelTh,
      rtwSummaryTh: formatQualityLevelTh(stu.rtwLevel),
    };
  });
}

function computeClassStats(rows: ReturnType<typeof computeStudentStats>) {
  const scores = rows.map((r) => r.totalScore);
  const count = scores.length;
  const mean = count ? scores.reduce((a, b) => a + b, 0) / count : 0;
  const meanRounded1 = Number(mean.toFixed(1));
  const max = count ? Math.max(...scores) : 0;
  const min = count ? Math.min(...scores) : 0;
  const variance = count ? scores.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / count : 0;
  const sd = Math.sqrt(variance);

  // Standard competition ranking (tied totalScore shares identical rank)
  const sorted = [...rows].sort((a, b) => b.totalScore - a.totalScore || a.no - b.no);
  let lastScore: number | null = null;
  let lastRank = 0;
  const ranked = sorted.map((r, idx) => {
    const rank = lastScore !== null && r.totalScore === lastScore ? lastRank : idx + 1;
    lastScore = r.totalScore;
    lastRank = rank;
    const diff = Number((r.totalScore - meanRounded1).toFixed(1));
    return { ...r, rank, diff };
  });

  return {
    count,
    mean,
    meanText: meanRounded1.toFixed(1),
    max,
    min,
    sdText: sd.toFixed(2),
    ranked,
  };
}

function formatDiffBadgeRanking(diff: number): string {
  if (diff > 0) return `สูงกว่า +${diff.toFixed(1)}`;
  if (diff < 0) return `ต่ำกว่า ${diff.toFixed(1)}`;
  return 'เท่าค่าเฉลี่ย 0.0';
}

function formatDiffLineIndividual(score: number, meanText: string): string {
  const meanVal = Number(meanText);
  const diff = Number((score - meanVal).toFixed(1));
  if (diff > 0) {
    return `คะแนนเฉลี่ยของห้อง ${meanText} — นักเรียนสูงกว่าค่าเฉลี่ย ${Math.abs(diff).toFixed(1)} คะแนน`;
  }
  if (diff < 0) {
    return `คะแนนเฉลี่ยของห้อง ${meanText} — นักเรียนต่ำกว่าค่าเฉลี่ย ${Math.abs(diff).toFixed(1)} คะแนน`;
  }
  return `คะแนนเฉลี่ยของห้อง ${meanText} — นักเรียนได้คะแนนเท่าค่าเฉลี่ยของห้อง`;
}

function formatRoundingPolicyNote(policy: string): string {
  return policy === 'ROUND_HALF_UP'
    ? 'ปัดคะแนนรวมครึ่งขึ้นเป็นจำนวนเต็มก่อนเทียบเกณฑ์ (เช่น 79.5 → 80 = ระดับ 4) — ตามที่สถานศึกษากำหนด'
    : 'ไม่ปัดคะแนนรวมก่อนตัดสินระดับผล (เช่น 79.5 = ระดับ 3.5) — ตามที่สถานศึกษากำหนด';
}

function groupSessionsByMonth(doc: AcademicDocumentEntity) {
  const groups = new Map<
    string,
    {
      key: string;
      monthIndex: number;
      yearBe: number;
      monthFull: string;
      monthShort: string;
      sessions: typeof doc.attendance_sessions;
      totalHours: number;
    }
  >();

  const sorted = [...(doc.attendance_sessions || [])].sort((a, b) => a.date.localeCompare(b.date));
  for (const s of sorted) {
    const d = new Date(`${s.date}T00:00:00`);
    if (Number.isNaN(d.getTime())) continue;
    const m = d.getMonth();
    const yBe = d.getFullYear() + 543;
    const key = `${yBe}-${String(m + 1).padStart(2, '0')}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        monthIndex: m,
        yearBe: yBe,
        monthFull: THAI_MONTHS_FULL[m],
        monthShort: THAI_MONTHS_SHORT[m],
        sessions: [],
        totalHours: 0,
      });
    }
    const g = groups.get(key)!;
    g.sessions.push(s);
    g.totalHours += s.hours || 1;
  }

  return Array.from(groups.values());
}

/**
 * Generates exact A4 page-locked HTML matching Ban Hat Khet School's official ปพ.5 reports:
 *  - FULL_PP5: เล่ม ปพ.5 เต็มรูปแบบ (A4 แนวนอน — ปก, คำชี้แจง, ๑.๑ มีค่าเฉลี่ยห้อง, ๒. เวลาเรียน ✓/ป/ล/ข/ส + สรุปรายเดือน 4 ช่อง, ๓. คะแนน, ๔. คุณลักษณะฯ มีจำนวนข้อ 3/2/1/0, ๕-๖ สรุปและอนุมัติ)
 *  - RANKING: แบบสรุปคะแนนรายชั้น เอกสารประกอบ ปพ.5 (A4 แนวตั้ง — ตรงตามไฟล์แนบ 7 คอลัมน์ + เทียบค่าเฉลี่ยห้อง + 3 ช่องลงนาม)
 *  - INDIVIDUAL_PP6: ใบแจ้งผลการเรียนรายบุคคล เอกสารประกอบ ปพ.5 (A4 แนวตั้ง — การ์ดขอบประตัดแจกผู้ปกครอง 3 ใบ/หน้า + เทียบค่าเฉลี่ยห้อง)
 *  - TRAITS_SUMMARY: แบบสรุปคุณลักษณะฯ 8 ข้อ (จำนวนข้อ 3/2/1/0) อ่านคิดเขียน สมรรถนะ 5 ด้าน & สถิติผลการเรียน (A4 แนวนอน)
 */
export function buildPp5A4HtmlDocument(
  doc: AcademicDocumentEntity,
  mode: Pp5ExportMode = 'FULL_PP5',
  options?: {
    forWord?: boolean;
    logoUrl?: string;
    schoolConfig?: {
      registrar_name?: string;
      academic_head_name?: string;
      director_name?: string;
      default_report_font?: string;
      default_report_font_size_pt?: number;
    };
  }
): string {
  const isLandscape = mode === 'FULL_PP5' || mode === 'TRAITS_SUMMARY';
  const orientation = isLandscape ? 'landscape' : 'portrait';
  const rows = computeStudentStats(doc);
  const classStats = computeClassStats(rows);
  const monthlyGroups = groupSessionsByMonth(doc);
  const indTotalMax =
    doc.indicators.reduce((s, i) => s + (i.maxScore || 0), 0) || doc.score_ratio.formative;
  const passHours = Math.ceil((doc.total_hours || 20) * 0.8);

  const registrarName = doc.registrar_name || options?.schoolConfig?.registrar_name || '';
  const academicHeadName =
    doc.academic_head_name ||
    options?.schoolConfig?.academic_head_name ||
    doc.head_dept_name ||
    '';
  const directorName = doc.director_name || options?.schoolConfig?.director_name || '';
  const baseFontPt = options?.schoolConfig?.default_report_font_size_pt || 16;
  const primaryFont = options?.schoolConfig?.default_report_font || 'TH SarabunPSK';

  const gradeCounts: Record<string, number> = Object.fromEntries(GRADE_BUCKETS.map((g) => [g, 0]));
  for (const r of rows) {
    if (gradeCounts[r.grade] !== undefined) gradeCounts[r.grade] += 1;
  }

  // Per-indicator class average (1 decimal place, exact match to uploaded .xls)
  const indicatorAverages = doc.indicators.map((ind) => {
    if (rows.length === 0) return '0.0';
    const sum = rows.reduce((acc, r) => acc + Number(r.indicatorScores?.[ind.id] || 0), 0);
    return (sum / rows.length).toFixed(1);
  });

  const wordNs = options?.forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const pageSizeCss = isLandscape
    ? '@page { size: A4 landscape; margin: 12mm 12mm; } @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 1.4cm 1.2cm; }'
    : '@page { size: A4 portrait; margin: 12mm 13mm; } @page WordSection1 { size: 595.3pt 841.9pt; mso-page-orientation: portrait; margin: 1.2cm 1.3cm; }';

  // Exact A4 dimensions matching savingsBookHtmlBuilders so Preview & PDF render 1:1 with zero distortion
  const sheetDims = isLandscape
    ? 'width: 297mm; min-height: 210mm;'
    : 'width: 210mm; min-height: 297mm;';

  const embeddedWebFonts = options?.forWord
    ? ''
    : `
      @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
      @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
      @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
      @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
      @font-face { font-family: "Sarabun"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
      @font-face { font-family: "Sarabun"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }`;

  const styles = `
    <style>
      ${embeddedWebFonts}
      ${pageSizeCss}
      div.WordSection1 { page: WordSection1; }
      * { box-sizing: border-box; }
      body {
        font-family: "TH Sarabun New", "${primaryFont}", "Sarabun", sans-serif;
        font-size: ${baseFontPt}pt;
        font-weight: 400;
        line-height: 1.36;
        color: #111;
        margin: 0;
        padding: ${options?.forWord ? '0' : '14px'};
        background: ${options?.forWord ? '#fff' : '#cbd5e1'};
      }
      .a4-page {
        background: #fff;
        font-family: "TH Sarabun New", "${primaryFont}", "Sarabun", sans-serif;
        font-size: ${baseFontPt}pt;
        line-height: 1.36;
        color: #111;
        ${
          options?.forWord
            ? 'width: 100%;'
            : `${sheetDims} margin: 0 auto 14px auto; padding: 10mm 11mm; box-shadow: 0 10px 30px rgba(15,23,42,0.22);`
        }
        page-break-after: always;
        break-after: page;
        position: relative;
      }
      .a4-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .pagebreak { page-break-before: always; break-before: page; }
      p { margin: 0 0 3pt; font-weight: 400; }
      h1, .doc-title { font-size: ${baseFontPt + 4}pt; font-weight: 700; margin: 0 0 3pt; }
      h2 { font-size: ${baseFontPt}pt; font-weight: 700; margin: 5pt 0 4pt; }
      .c { text-align: center; }
      .r { text-align: right; }
      .b { font-weight: 700; }
      .small { font-size: ${Math.max(12, baseFontPt - 2)}pt; font-weight: 400; }
      .tiny { font-size: ${Math.max(11, baseFontPt - 4)}pt; font-weight: 400; }
      table { border-collapse: collapse; width: 100%; table-layout: auto; }
      th, td { border: 0.85pt solid #333; padding: 2pt 4pt; font-size: ${Math.max(13, baseFontPt - 1.5)}pt; vertical-align: middle; }
      th { background: #efefef; text-align: center; font-weight: 700; }
      td { font-weight: 400; }
      .c5s th { font-size: ${Math.max(12, baseFontPt - 3)}pt; padding: 1.8pt 2.6pt; font-weight: 700; }
      .c5s td { font-size: ${Math.max(12, baseFontPt - 3)}pt; padding: 1.8pt 2.6pt; font-weight: 400; }
      .c5t th { font-size: ${Math.max(10.5, baseFontPt - 4.5)}pt; padding: 1.3pt 2pt; font-weight: 700; }
      .c5t td { font-size: ${Math.max(10.5, baseFontPt - 4.5)}pt; padding: 1.3pt 2pt; font-weight: 400; }
      tr { page-break-inside: avoid; break-inside: avoid; }
      .noline, .noline td { border: none !important; padding: 2pt 4pt; font-size: ${Math.max(14, baseFontPt - 1)}pt; font-weight: 400; }
      .cover-box {
        border: 2.4pt double #222;
        padding: 16pt 24pt;
        text-align: center;
        ${options?.forWord ? '' : 'min-height: 184mm; display: flex; flex-direction: column; justify-content: space-between;'}
      }
      .logo-box {
        border: 1.1pt dashed #888;
        width: 80pt;
        height: 80pt;
        margin: 4pt auto 8pt;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12pt;
        color: #666;
      }
      .slip-card {
        border: 1.2pt dashed #334155;
        border-radius: 6pt;
        background: #ffffff;
        padding: 8pt 12pt;
        margin-bottom: 10pt;
        font-size: ${Math.max(14.5, baseFontPt - 1)}pt;
        line-height: 1.34;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .slip-card th, .slip-card td {
        padding: 2.5pt 4pt;
        line-height: 1.28;
      }
      .diff-up { color: #047857; font-weight: 400; }
      .diff-down { color: #b91c1c; font-weight: 400; }
      @media print {
        body { background: #fff !important; padding: 0 !important; margin: 0 !important; }
        .a4-page {
          width: 100% !important;
          min-height: auto !important;
          margin: 0 !important;
          padding: 0 !important;
          box-shadow: none !important;
          border-radius: 0 !important;
        }
      }
    </style>
  `;

  const wrapPage = (innerHtml: string, idx: number) =>
    options?.forWord
      ? `${idx > 0 ? '<div class="pagebreak"></div>' : ''}${innerHtml}`
      : `<section class="a4-page" data-orientation="${orientation}" data-page-index="${idx + 1}">${innerHtml}</section>`;

  const legalFooterHtml = `
    <p class="tiny" style="margin-top:10pt;color:#555;">${OBEC_LEGAL_DISCLAIMER}</p>
    <p class="tiny" style="margin-top:3pt;color:#666;">สร้างด้วยระบบศูนย์เอกสารประเมินผล ปพ./อบ. · KRUPOCK.COM โรงเรียนบ้านหาดเค็ด — โปรดตรวจทานกับระเบียบการวัดและประเมินผลของสถานศึกษาก่อนใช้จริง</p>
  `;

  const pages: string[] = [];

  if (mode === 'RANKING') {
    // =========================================================================
    // MODE: RANKING — แบบสรุปคะแนนรายชั้น (เอกสารประกอบ ปพ.5)
    // Verbatim match to uploaded แบบสรุปคะแนนรายชั้น .doc
    // =========================================================================
    const rowsPerPage = 24;
    const totalChunks = Math.max(1, Math.ceil(classStats.ranked.length / rowsPerPage));

    for (let c = 0; c < totalChunks; c += 1) {
      const slice = classStats.ranked.slice(c * rowsPerPage, (c + 1) * rowsPerPage);
      const isFirst = c === 0;
      const isLast = c === totalChunks - 1;

      pages.push(`
        ${
          isFirst
            ? `
          <p class="c b doc-title">แบบสรุปคะแนนรายชั้น</p>
          <p class="c" style="font-size:${baseFontPt}pt;">(เอกสารประกอบ ปพ.5)</p>
          <p class="c">${esc(doc.school_name)} สำนักงานเขตพื้นที่การศึกษา/สังกัด ${esc(doc.affiliation)}</p>
          <p class="c">รายวิชา ${esc(doc.subject_name)} (${esc(doc.subject_code)}) ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)} ภาคเรียนที่ ${esc(doc.semester)} ปีการศึกษา ${esc(doc.academic_year)} · ครูผู้สอน ${esc(doc.teacher_name)}</p>
          <h2>ตารางสรุปคะแนนเรียงตามอันดับ (${classStats.count} คน · คะแนนเฉลี่ยห้อง ${classStats.meanText} · สูงสุด ${classStats.max} · ต่ำสุด ${classStats.min})</h2>
        `
            : `<p class="small b">แบบสรุปคะแนนรายชั้น (ต่อ — หน้า ${c + 1}/${totalChunks}) · รายวิชา ${esc(doc.subject_name)} ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)}</p>`
        }
        <table>
          <thead>
            <tr>
              <th style="width:8%;">อันดับ</th>
              <th style="width:7%;">เลขที่</th>
              <th style="width:13%;">เลขประจำตัว</th>
              <th>ชื่อ - สกุล</th>
              <th style="width:12%;">คะแนน (100)</th>
              <th style="width:10%;">ผลการเรียน</th>
              <th style="width:16%;">เทียบค่าเฉลี่ยห้อง</th>
            </tr>
          </thead>
          <tbody>
            ${slice
              .map(
                (r) => `
              <tr>
                <td class="c">${r.rank}</td>
                <td class="c">${r.no}</td>
                <td class="c">${esc(r.studentCode || '-')}</td>
                <td>${esc(r.fullName)}</td>
                <td class="c">${r.totalScore}</td>
                <td class="c">${esc(r.grade)}</td>
                <td class="c small ${r.diff > 0 ? 'diff-up' : r.diff < 0 ? 'diff-down' : ''}">${formatDiffBadgeRanking(r.diff)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        ${
          isLast
            ? `
          <p class="tiny" style="margin-top:6pt;">อันดับจัดจากคะแนนรวมที่กรอกจริง · คะแนนเท่ากันได้อันดับเดียวกัน · ใช้ประกอบการพัฒนาผู้เรียน ไม่ควรใช้เปรียบเทียบเชิงตัดสิน · ส่วนเบี่ยงเบนมาตรฐาน (S.D.) = ${classStats.sdText}</p>
          <p class="tiny" style="color:#444;">${formatRoundingPolicyNote(doc.rounding_policy)}</p>
          <table class="noline" style="margin-top:16pt;">
            <tr style="page-break-inside:avoid;">
              <td style="width:33%;text-align:center;vertical-align:top;">
                ลงชื่อ ...................................<br/>
                (${esc(doc.teacher_name || '...................................')})<br/>
                ครูประจำวิชา
              </td>
              <td style="width:33%;text-align:center;vertical-align:top;">
                ลงชื่อ ...................................<br/>
                (${esc(academicHeadName || '...................................')})<br/>
                หัวหน้าฝ่ายวิชาการ
              </td>
              <td style="width:33%;text-align:center;vertical-align:top;">
                ลงชื่อ ...................................<br/>
                (${esc(directorName || '...................................')})<br/>
                ผู้อำนวยการโรงเรียน
              </td>
            </tr>
          </table>
          ${legalFooterHtml}
        `
            : ''
        }
      `);
    }
  } else if (mode === 'INDIVIDUAL_PP6') {
    // =========================================================================
    // MODE: INDIVIDUAL_PP6 — ใบแจ้งผลการเรียนรายบุคคล (เอกสารประกอบ ปพ.5)
    // Verbatim match to uploaded ใบแจ้งผลการเรียนรายบุคคล .doc (3 dashed cut-out slips / A4 Portrait)
    // =========================================================================
    const cardsPerPage = 3;
    const totalPages = Math.max(1, Math.ceil(rows.length / cardsPerPage));

    for (let p = 0; p < totalPages; p += 1) {
      const slice = rows.slice(p * cardsPerPage, (p + 1) * cardsPerPage);
      const isFirst = p === 0;
      const isLast = p === totalPages - 1;

      const cardsHtml = slice
        .map(
          (r) => `
          <div class="slip-card">
            <p class="c b" style="font-size:${baseFontPt}pt;">ใบแจ้งผลการเรียน — ${esc(doc.subject_name)} ภาคเรียนที่ ${esc(doc.semester)}/${esc(doc.academic_year)}</p>
            <p class="small c">${esc(doc.school_name)}</p>
            <p style="margin-top:3pt;font-size:${baseFontPt - 1}pt;">นักเรียน ${esc(r.fullName)} เลขที่ ${r.no} ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)}${r.studentCode ? ` · เลขประจำตัว ${esc(r.studentCode)}` : ''}</p>
            <table class="small" style="margin:4pt 0 4pt;">
              <thead>
                <tr>
                  <th>เวลาเรียน</th>
                  <th>ระหว่างเรียน (${doc.score_ratio.formative})</th>
                  <th>กลางภาค (${doc.score_ratio.midterm})</th>
                  <th>ปลายภาค (${doc.score_ratio.final})</th>
                  <th>รวม (100)</th>
                  <th>ผลการเรียน</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="c">${r.attendedHours} ชม. (${r.attPct}%)</td>
                  <td class="c">${r.formativeScore}</td>
                  <td class="c">${r.midtermScore}</td>
                  <td class="c">${r.finalScore}</td>
                  <td class="c" style="font-size:${baseFontPt}pt;">${r.totalScore}</td>
                  <td class="c" style="font-size:${baseFontPt}pt;">${esc(r.grade)}</td>
                </tr>
              </tbody>
            </table>
            <p class="small">${formatDiffLineIndividual(r.totalScore, classStats.meanText)}</p>
            <p class="small" style="margin-top:4pt;">ลงชื่อครูประจำวิชา ...................................... &nbsp;&nbsp; ลงชื่อผู้ปกครอง (รับทราบ) ......................................</p>
          </div>
        `
        )
        .join('');

      pages.push(`
        ${
          isFirst
            ? `
          <p class="c b doc-title">ใบแจ้งผลการเรียนรายบุคคล</p>
          <p class="c" style="font-size:${baseFontPt}pt;">(เอกสารประกอบ ปพ.5)</p>
          <p class="c small" style="margin-bottom:6pt;">${esc(doc.school_name)} สำนักงานเขตพื้นที่การศึกษา/สังกัด ${esc(doc.affiliation)}</p>
        `
            : ''
        }
        ${cardsHtml}
        ${isLast ? legalFooterHtml : ''}
      `);
    }
  } else if (mode === 'TRAITS_SUMMARY') {
    // =========================================================================
    // MODE: TRAITS_SUMMARY — คุณลักษณะฯ 8 ข้อ (จำนวนข้อ 3/2/1/0) อ่านคิดฯ & สถิติ
    // =========================================================================
    const traitDist = { 3: 0, 2: 0, 1: 0, 0: 0 } as Record<number, number>;
    const rtwDist = { 3: 0, 2: 0, 1: 0, 0: 0 } as Record<number, number>;
    for (const r of rows) {
      traitDist[r.traitSummaryLevel] = (traitDist[r.traitSummaryLevel] || 0) + 1;
      rtwDist[r.rtwLevel] = (rtwDist[r.rtwLevel] || 0) + 1;
    }

    pages.push(`
      <p class="c b" style="font-size:16.5pt;">แบบสรุปผลการประเมินคุณลักษณะอันพึงประสงค์ 8 ข้อ และการอ่าน คิดวิเคราะห์ และเขียน</p>
      <p class="c small">${esc(doc.school_name)} · สังกัด ${esc(doc.affiliation)} · รายวิชา ${esc(doc.subject_name)} (${esc(doc.subject_code)}) ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)} ภาคเรียนที่ ${esc(doc.semester)}/${esc(doc.academic_year)}</p>
      <p class="tiny c" style="margin-bottom:6pt;">${OBEC_8_TRAITS_LABELS.join(' · ')} · (3 ดีเยี่ยม · 2 ดี · 1 ผ่าน · 0 ไม่ผ่าน)</p>
      <table class="c5s">
        <thead>
          <tr>
            <th style="width:30pt;">เลขที่</th>
            <th>ชื่อ - สกุล</th>
            ${Array.from({ length: 8 }, (_, idx) => `<th style="width:32pt;">ข้อ ${idx + 1}</th>`).join('')}
            <th style="width:68pt;">จำนวนข้อ 3/2/1/0</th>
            <th style="width:64pt;">สรุปคุณลักษณะฯ</th>
            <th style="width:60pt;">อ่านคิดฯ</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              <td class="c">${r.no}</td>
              <td>${esc(r.fullName)}</td>
              ${r.traitScores8.map((v) => `<td class="c">${v}</td>`).join('')}
              <td class="c">${r.traitRatioText}</td>
              <td class="c b">${esc(r.traitSummaryTh)}</td>
              <td class="c b">${esc(r.rtwSummaryTh)}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
      <table style="margin-top:8pt;" class="c5s">
        <tr>
          <th style="width:32%;">สรุปผลการประเมินรวมระดับชั้น (${rows.length} คน)</th>
          <th>ดีเยี่ยม (3)</th>
          <th>ดี (2)</th>
          <th>ผ่าน (1)</th>
          <th>ไม่ผ่าน (0)</th>
        </tr>
        <tr>
          <td class="b">คุณลักษณะอันพึงประสงค์ 8 ข้อ</td>
          <td class="c b">${traitDist[3]} คน</td>
          <td class="c">${traitDist[2]} คน</td>
          <td class="c">${traitDist[1]} คน</td>
          <td class="c">${traitDist[0]} คน</td>
        </tr>
        <tr>
          <td class="b">การอ่าน คิดวิเคราะห์ และเขียน</td>
          <td class="c b">${rtwDist[3]} คน</td>
          <td class="c">${rtwDist[2]} คน</td>
          <td class="c">${rtwDist[1]} คน</td>
          <td class="c">${rtwDist[0]} คน</td>
        </tr>
      </table>
    `);

    const totalStudents = rows.length || 1;
    pages.push(`
      <h2>สรุปสถิติผลการเรียนรายวิชา (${esc(doc.subject_name)} · ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)})</h2>
      <table>
        <thead>
          <tr>
            <th>ผลการเรียน</th>
            ${GRADE_BUCKETS.map((g) => `<th style="width:42pt;">${g}</th>`).join('')}
            <th style="width:52pt;">รวม</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="c b">จำนวน (คน)</td>
            ${GRADE_BUCKETS.map((g) => `<td class="c b">${gradeCounts[g]}</td>`).join('')}
            <td class="c b">${rows.length}</td>
          </tr>
          <tr>
            <td class="c b">ร้อยละ</td>
            ${GRADE_BUCKETS.map((g) => `<td class="c">${Math.round((gradeCounts[g] / totalStudents) * 1000) / 10}</td>`).join('')}
            <td class="c b">100</td>
          </tr>
        </tbody>
      </table>
      <p class="tiny" style="margin-top:5pt;">เกณฑ์ 8 ระดับ: 4 (80-100) · 3.5 (75-79) · 3 (70-74) · 2.5 (65-69) · 2 (60-64) · 1.5 (55-59) · 1 (50-54) · 0 (0-49) · ร = รอการตัดสิน · มส = เวลาเรียนไม่ถึงร้อยละ 80</p>
      <p class="tiny">${formatRoundingPolicyNote(doc.rounding_policy)}</p>

      <h2 style="margin-top:10pt;">ผลการประเมินสมรรถนะสำคัญของผู้เรียน 5 ด้าน</h2>
      <table class="c5s">
        <thead>
          <tr><th style="width:36pt;">ที่</th><th>สมรรถนะสำคัญของผู้เรียน</th><th style="width:65pt;">ดีเยี่ยม</th><th style="width:65pt;">ดี</th><th style="width:65pt;">พอใช้</th><th style="width:65pt;">ปรับปรุง</th></tr>
        </thead>
        <tbody>
          ${OBEC_5_COMPETENCIES_LABELS.map(
            (lbl, idx) => `
            <tr>
              <td class="c">${idx + 1}</td>
              <td>${esc(lbl)}</td>
              <td class="c"></td>
              <td class="c"></td>
              <td class="c"></td>
              <td class="c"></td>
            </tr>
          `
          ).join('')}
        </tbody>
      </table>

      <table class="noline" style="margin-top:14pt;">
        <tr>
          <td class="c" style="width:25%;">ลงชื่อ ............................<br/>(${esc(doc.teacher_name || '............................')})<br/>ครูประจำวิชา</td>
          <td class="c" style="width:25%;">ลงชื่อ ............................<br/>(${esc(registrarName || '............................')})<br/>นายทะเบียน</td>
          <td class="c" style="width:25%;">ลงชื่อ ............................<br/>(${esc(academicHeadName || '............................')})<br/>หัวหน้าฝ่ายวิชาการ</td>
          <td class="c" style="width:25%;">ลงชื่อ ............................<br/>(${esc(directorName || '............................')})<br/>ผู้อำนวยการโรงเรียน</td>
        </tr>
      </table>
      ${legalFooterHtml}
    `);
  } else {
    // =========================================================================
    // MODE: FULL_PP5 — เล่ม ปพ.5 เต็มรูปแบบ (A4 แนวนอน ครบ 100% ตามต้นแบบ .doc + .xls!)
    // =========================================================================

    // PAGE 1: ปก ปพ.5 ขอบคู่
    pages.push(`
      <div class="cover-box">
        <div>
          <p class="c" style="font-size:13pt;">ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑</p>
          <div class="logo-box">
            ${
              options?.logoUrl
                ? `<img src="${esc(options.logoUrl)}" crossorigin="anonymous" alt="โลโก้" style="max-width:76pt;max-height:76pt;object-fit:contain;" />`
                : 'ตราสถานศึกษา<br/>(ประทับ/วางโลโก้)'
            }
          </div>
          <p class="c b" style="font-size:24pt;margin:6pt 0 2pt;">แบบบันทึกผลการเรียนประจำรายวิชา</p>
          <p class="c b" style="font-size:16pt;margin:0 0 10pt;">(ปพ.5)</p>
          <p style="font-size:15pt;margin:4pt 0;">รายวิชา <b>${esc(doc.subject_name)}</b></p>
          <p style="font-size:15pt;margin:4pt 0;">รหัสวิชา <b>${esc(doc.subject_code)}</b></p>
          <p style="font-size:15pt;margin:4pt 0;">กลุ่มสาระการเรียนรู้ <b>${esc(doc.learning_area)}</b></p>
          <p style="font-size:15pt;margin:4pt 0;">หน่วยกิต <b>${doc.credits}</b> · เวลาเรียน <b>${doc.total_hours}</b> ชั่วโมง</p>
          <p style="font-size:15pt;margin:4pt 0;">ชั้น <b>${esc(doc.grade_level)} / ${esc(doc.room_number)}</b> ภาคเรียนที่ <b>${esc(doc.semester)}</b> ปีการศึกษา <b>${esc(doc.academic_year)}</b></p>
          <p style="font-size:15pt;margin:4pt 0;">ครูผู้สอน <b>${esc(doc.teacher_name)}</b></p>
          <p style="font-size:16pt;margin-top:14pt;" class="b">${esc(doc.school_name)}</p>
          <p style="font-size:13pt;">สำนักงานเขตพื้นที่การศึกษา/สังกัด ${esc(doc.affiliation)}</p>
        </div>
        <p class="tiny" style="margin-top:12pt;text-align:left;color:#444;">
          ${OBEC_LEGAL_DISCLAIMER} · ${formatRoundingPolicyNote(doc.rounding_policy)}
        </p>
      </div>
    `);

    // PAGE 2: คำชี้แจงการใช้เอกสาร + เกณฑ์ 8 ระดับ
    pages.push(`
      <p class="c b" style="font-size:16pt;margin-bottom:8pt;">คำชี้แจงการใช้เอกสาร</p>
      <p class="small">๑. เอกสารฉบับนี้ใช้บันทึกเวลาเรียน ผลการประเมินตามตัวชี้วัด/ผลการเรียนรู้ คะแนนระหว่างเรียน กลางภาค ปลายภาค คุณลักษณะอันพึงประสงค์ และการอ่าน คิดวิเคราะห์ และเขียน ของนักเรียนเป็นรายบุคคลตลอดภาคเรียน</p>
      <p class="small">๒. เกณฑ์การตัดสินผลการเรียน 8 ระดับ (คะแนนเต็ม 100):</p>
      <table style="margin:6pt 0 10pt;">
        <tr><th>ช่วงคะแนน</th><th>80-100</th><th>75-79</th><th>70-74</th><th>65-69</th><th>60-64</th><th>55-59</th><th>50-54</th><th>0-49</th></tr>
        <tr><td class="c b">ระดับผลการเรียน</td><td class="c b">4</td><td class="c b">3.5</td><td class="c b">3</td><td class="c b">2.5</td><td class="c b">2</td><td class="c b">1.5</td><td class="c b">1</td><td class="c b">0</td></tr>
        <tr><td class="c b">ความหมาย</td><td class="c">ดีเยี่ยม</td><td class="c">ดีมาก</td><td class="c">ดี</td><td class="c">ค่อนข้างดี</td><td class="c">ปานกลาง</td><td class="c">พอใช้</td><td class="c">ผ่านเกณฑ์ขั้นต่ำ</td><td class="c">ต่ำกว่าเกณฑ์</td></tr>
      </table>
      <p class="small">๓. สัญลักษณ์การบันทึกเวลาเรียน: <b>✓</b> = มาเรียน · <b>ป</b> = ลาป่วย · <b>ล</b> = ลากิจ · <b>ข</b> = ขาดเรียน · <b>ส</b> = มาสาย (นับเป็นเวลาเรียน) · เกณฑ์มีสิทธิ์สอบ ร้อยละ 80 ของเวลาเรียนเต็ม (${passHours}/${doc.total_hours} ชม.)</p>
      <p class="small">๔. เงื่อนไขผลการเรียน: <b>ร</b> = รอการตัดสิน/ยังไม่สมบูรณ์ · <b>มส</b> = ไม่มีสิทธิ์เข้ารับการประเมินปลายภาค (เวลาเรียนไม่ถึงร้อยละ 80) · <b>มผ</b> = ไม่ผ่านกิจกรรมพัฒนาผู้เรียน</p>
      <p class="small">๕. คุณลักษณะอันพึงประสงค์ 8 ข้อ และการอ่าน คิดวิเคราะห์ และเขียน ประเมินเป็น 4 ระดับ: <b>3</b> = ดีเยี่ยม · <b>2</b> = ดี · <b>1</b> = ผ่าน · <b>0</b> = ไม่ผ่าน</p>
      <p class="small">๖. เมื่อสิ้นภาคเรียน ครูผู้สอนเสนอผลการเรียนผ่านหัวหน้ากลุ่มสาระการเรียนรู้ และฝ่ายวิชาการ เพื่อเสนอผู้อำนวยการสถานศึกษาอนุมัติผลการเรียน</p>
    `);

    // PAGE 3: ๑. ตัวชี้วัด & ๑.๑ แบบประเมินตามตัวชี้วัดรายบุคคล (พร้อมแถว คะแนนเฉลี่ยของห้อง!)
    const avgIndTotal =
      rows.length > 0
        ? (
            rows.reduce(
              (acc, r) =>
                acc +
                doc.indicators.reduce((s, ind) => s + Number(r.indicatorScores?.[ind.id] || 0), 0),
              0
            ) / rows.length
          ).toFixed(1)
        : '0.0';

    pages.push(`
      <p class="c b" style="font-size:15pt;">ปพ.5 · แบบบันทึกผลการเรียนประจำรายวิชา</p>
      <p class="c small">${esc(doc.school_name)} · สังกัด ${esc(doc.affiliation)}</p>
      <p class="tiny c">
        รายวิชา <b>${esc(doc.subject_name)}</b> รหัสวิชา <b>${esc(doc.subject_code)}</b> · กลุ่มสาระฯ <b>${esc(doc.learning_area)}</b> ·
        ประเภท ${doc.subject_kind === 'CORE' ? '☑ พื้นฐาน ☐ เพิ่มเติม' : '☐ พื้นฐาน ☑ เพิ่มเติม'} ·
        ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)} ภาคเรียนที่ ${esc(doc.semester)} ปีการศึกษา ${esc(doc.academic_year)} ·
        สัดส่วน ${doc.score_ratio.formative}:${doc.score_ratio.midterm}:${doc.score_ratio.final} · ครูผู้สอน ${esc(doc.teacher_name)}
      </p>
      <h2>๑. ตัวชี้วัด/ผลการเรียนรู้ที่ใช้ประเมินในรายวิชานี้ (${doc.indicators.length} ตัวชี้วัด)</h2>
      <table class="c5s">
        <thead>
          <tr><th style="width:36pt;">ที่</th><th>ตัวชี้วัด/ผลการเรียนรู้</th><th style="width:65pt;">คะแนนเต็ม</th></tr>
        </thead>
        <tbody>
          ${doc.indicators
            .map(
              (ind, i) => `
            <tr>
              <td class="c">${i + 1}</td>
              <td><b>${esc(ind.code)}</b> ${esc(ind.description)}</td>
              <td class="c">${ind.maxScore}</td>
            </tr>
          `
            )
            .join('')}
          <tr>
            <td colspan="2" class="r b">รวมคะแนนระหว่างเรียน (${indTotalMax} คะแนน)</td>
            <td class="c b">${indTotalMax}</td>
          </tr>
        </tbody>
      </table>

      <h2 style="margin-top:8pt;">๑.๑ แบบประเมินผลการเรียนรู้ตามตัวชี้วัด/ผลการเรียนรู้ (รายบุคคล)</h2>
      <table class="c5s">
        <thead>
          <tr>
            <th rowspan="2" style="width:34pt;">เลขที่</th>
            <th rowspan="2">ชื่อ - สกุล</th>
            <th colspan="${Math.max(1, doc.indicators.length)}">คะแนนประเมินตามตัวชี้วัดที่ (คะแนนเต็ม)</th>
            <th rowspan="2" style="width:52pt;">รวม (${indTotalMax})</th>
            <th rowspan="2" style="width:40pt;">ผล</th>
          </tr>
          <tr>
            ${
              doc.indicators.length > 0
                ? doc.indicators
                    .map((ind, i) => `<th style="width:45pt;">${i + 1} (${ind.maxScore})</th>`)
                    .join('')
                : '<th>-</th>'
            }
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => {
              const indSum = doc.indicators.reduce(
                (acc, ind) => acc + Number(r.indicatorScores?.[ind.id] || 0),
                0
              );
              const passed =
                indTotalMax > 0
                  ? (indSum / indTotalMax) * 100 >= (doc.score_ratio.passIndicatorPct || 50)
                  : true;
              return `
                <tr>
                  <td class="c">${r.no}</td>
                  <td>${esc(r.fullName)}</td>
                  ${
                    doc.indicators.length > 0
                      ? doc.indicators
                          .map((ind) => `<td class="c">${r.indicatorScores?.[ind.id] ?? 0}</td>`)
                          .join('')
                      : '<td class="c">-</td>'
                  }
                  <td class="c b">${indSum}</td>
                  <td class="c b">${passed ? 'ผ' : 'มผ'}</td>
                </tr>
              `;
            })
            .join('')}
          <tr style="background:#f8fafc;">
            <td colspan="2" class="b">คะแนนเฉลี่ยของห้อง</td>
            ${
              doc.indicators.length > 0
                ? indicatorAverages.map((avg) => `<td class="c b">${avg}</td>`).join('')
                : '<td class="c">-</td>'
            }
            <td class="c b">${avgIndTotal}</td>
            <td class="c"></td>
          </tr>
        </tbody>
      </table>
    `);

    // PAGE 4+: ๒. บันทึกเวลาเรียนรายเดือน (ใช้สัญลักษณ์ ✓ ป ล ข ส) + สรุปเวลาเรียน 4 ช่อง/เดือน!
    if (monthlyGroups.length > 0) {
      for (const mg of monthlyGroups) {
        pages.push(`
          <h2>๒. บันทึกเวลาเรียน ประจำเดือน ${esc(mg.monthFull)} พ.ศ. ${mg.yearBe} · ${mg.totalHours} ชั่วโมง</h2>
          <p class="tiny">รายวิชา ${esc(doc.subject_name)} (${esc(doc.subject_code)}) · ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)} · ภาคเรียนที่ ${esc(doc.semester)}/${esc(doc.academic_year)} · (✓ มา · ป ลาป่วย · ล ลากิจ · ข ขาด · ส มาสาย นับเป็นเวลาเรียน)</p>
          <table class="c5s">
            <thead>
              <tr>
                <th rowspan="2" style="width:30pt;">เลขที่</th>
                <th rowspan="2" style="width:52pt;">เลขประจำตัว</th>
                <th rowspan="2">ชื่อ - สกุล</th>
                <th colspan="${mg.sessions.length}">วันที่</th>
                <th colspan="4">สรุปประจำเดือน</th>
              </tr>
              <tr>
                ${mg.sessions
                  .map((s) => {
                    const dt = new Date(`${s.date}T00:00:00`);
                    return `<th style="width:28pt;">${dt.getDate()}<br/><span class="tiny">${THAI_DAYS_SHORT[dt.getDay()]}</span></th>`;
                  })
                  .join('')}
                <th style="width:42pt;">รวม (ชม.)</th>
                <th style="width:28pt;">ป่วย</th>
                <th style="width:28pt;">ลา</th>
                <th style="width:28pt;">ขาด</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map((r) => {
                  let come = 0;
                  let sick = 0;
                  let personal = 0;
                  let absent = 0;
                  const cells = mg.sessions
                    .map((s) => {
                      const mk = s.marks[r.id] || 'PRESENT';
                      if (mk === 'PRESENT' || mk === 'LATE') come += s.hours || 1;
                      else if (mk === 'SICK') sick += s.hours || 1;
                      else if (mk === 'PERSONAL') personal += s.hours || 1;
                      else if (mk === 'ABSENT') absent += s.hours || 1;
                      return `<td class="c">${markToSymbol(mk)}</td>`;
                    })
                    .join('');
                  return `
                    <tr>
                      <td class="c">${r.no}</td>
                      <td class="c">${esc(r.studentCode || '-')}</td>
                      <td>${esc(r.fullName)}</td>
                      ${cells}
                      <td class="c b">${come}</td>
                      <td class="c">${sick || ''}</td>
                      <td class="c">${personal || ''}</td>
                      <td class="c">${absent || ''}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        `);
      }

      // Monthly Summary Table with 4 sub-columns per month (มา/ป่วย/ลา/ขาด) verbatim like uploaded .xls!
      pages.push(`
        <h2>สรุปเวลาเรียน (เต็ม ${doc.total_hours} ชม. · เกณฑ์ร้อยละ 80 = ${passHours} ชม.)</h2>
        <table class="c5t">
          <thead>
            <tr>
              <th rowspan="2" style="width:26pt;">เลขที่</th>
              <th rowspan="2">ชื่อ - สกุล</th>
              ${monthlyGroups.map((mg) => `<th colspan="4">${esc(mg.monthShort)}</th>`).join('')}
              <th rowspan="2" style="width:48pt;">รวมเวลามาเรียน (ชม.)</th>
              <th rowspan="2" style="width:34pt;">ร้อยละ</th>
              <th rowspan="2" style="width:52pt;">หมายเหตุ</th>
            </tr>
            <tr>
              ${monthlyGroups.map(() => '<th>มา</th><th>ป่วย</th><th>ลา</th><th>ขาด</th>').join('')}
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((r) => {
                const mCells = monthlyGroups
                  .map((mg) => {
                    let come = 0;
                    let sick = 0;
                    let personal = 0;
                    let absent = 0;
                    for (const s of mg.sessions) {
                      const mk = s.marks[r.id] || 'PRESENT';
                      if (mk === 'PRESENT' || mk === 'LATE') come += s.hours || 1;
                      else if (mk === 'SICK') sick += s.hours || 1;
                      else if (mk === 'PERSONAL') personal += s.hours || 1;
                      else if (mk === 'ABSENT') absent += s.hours || 1;
                    }
                    return `<td class="c">${come || ''}</td><td class="c">${sick || ''}</td><td class="c">${personal || ''}</td><td class="c">${absent || ''}</td>`;
                  })
                  .join('');
                return `
                  <tr>
                    <td class="c">${r.no}</td>
                    <td>${esc(r.fullName)}</td>
                    ${mCells}
                    <td class="c b">${r.attendedHours}</td>
                    <td class="c">${r.attPct}</td>
                    <td class="c b">${r.attPct < 80 ? 'มส' : ''}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      `);
    }

    // PAGE: ๓. บันทึกเวลาเรียนรวม คะแนน และผลการเรียน
    pages.push(`
      <h2>๓. บันทึกเวลาเรียนรวม คะแนน และผลการเรียน</h2>
      <p class="tiny">รายวิชา ${esc(doc.subject_name)} (${esc(doc.subject_code)}) · ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)} · ภาคเรียนที่ ${esc(doc.semester)} ปีการศึกษา ${esc(doc.academic_year)} · คะแนนเฉลี่ยห้อง ${classStats.meanText} (สูงสุด ${classStats.max} · ต่ำสุด ${classStats.min})</p>
      <table class="c5s">
        <thead>
          <tr>
            <th style="width:30pt;">เลขที่</th>
            <th style="width:50pt;">เลขประจำตัว</th>
            <th>ชื่อ - สกุล</th>
            <th style="width:46pt;">เวลาเรียน<br/>(${doc.total_hours} ชม.)</th>
            <th style="width:38pt;">ร้อยละ</th>
            <th style="width:48pt;">ระหว่างเรียน<br/>(${doc.score_ratio.formative})</th>
            <th style="width:44pt;">กลางภาค<br/>(${doc.score_ratio.midterm})</th>
            <th style="width:44pt;">ปลายภาค<br/>(${doc.score_ratio.final})</th>
            <th style="width:46pt;">รวม<br/>(100)</th>
            <th style="width:46pt;">ผลการเรียน</th>
            <th style="width:42pt;">แก้ตัว 1</th>
            <th style="width:42pt;">แก้ตัว 2</th>
            <th style="width:46pt;">ผลหลังแก้ตัว</th>
            <th style="width:60pt;">หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              <td class="c">${r.no}</td>
              <td class="c">${esc(r.studentCode || '-')}</td>
              <td>${esc(r.fullName)}</td>
              <td class="c">${r.attendedHours}</td>
              <td class="c">${r.attPct}</td>
              <td class="c">${r.formativeScore}</td>
              <td class="c">${r.midtermScore}</td>
              <td class="c">${r.finalScore}</td>
              <td class="c b">${r.totalScore}</td>
              <td class="c b">${esc(r.grade)}</td>
              <td class="c">${esc(r.retest1)}</td>
              <td class="c">${esc(r.retest2)}</td>
              <td class="c">${esc(r.finalAfterRetest)}</td>
              <td class="tiny">${esc(r.note)}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `);

    // PAGE: ๔. คุณลักษณะอันพึงประสงค์ 8 ข้อ (พร้อมคอลัมน์ จำนวนข้อ 3/2/1/0) + อ่านคิดฯ + สมรรถนะ 5 ด้าน
    pages.push(`
      <h2>๔. ผลการประเมินคุณลักษณะอันพึงประสงค์ 8 ข้อ และการอ่าน คิดวิเคราะห์ และเขียน</h2>
      <p class="tiny">${OBEC_8_TRAITS_LABELS.join(' · ')} (3 ดีเยี่ยม · 2 ดี · 1 ผ่าน · 0 ไม่ผ่าน)</p>
      <table class="c5s">
        <thead>
          <tr>
            <th style="width:30pt;">เลขที่</th>
            <th>ชื่อ - สกุล</th>
            ${Array.from({ length: 8 }, (_, idx) => `<th style="width:30pt;">ข้อ ${idx + 1}</th>`).join('')}
            <th style="width:66pt;">จำนวนข้อ 3/2/1/0</th>
            <th style="width:64pt;">สรุปคุณลักษณะฯ</th>
            <th style="width:58pt;">อ่านคิดฯ</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              <td class="c">${r.no}</td>
              <td>${esc(r.fullName)}</td>
              ${r.traitScores8.map((v) => `<td class="c">${v}</td>`).join('')}
              <td class="c">${r.traitRatioText}</td>
              <td class="c b">${esc(r.traitSummaryTh)}</td>
              <td class="c b">${esc(r.rtwSummaryTh)}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>

      <h2 style="margin-top:8pt;">ผลการประเมินสมรรถนะสำคัญของผู้เรียน 5 ด้าน (ระดับชั้นเรียน)</h2>
      <table class="c5s">
        <thead>
          <tr><th style="width:34pt;">ที่</th><th>สมรรถนะสำคัญของผู้เรียน</th><th style="width:68pt;">ดีเยี่ยม</th><th style="width:68pt;">ดี</th><th style="width:68pt;">พอใช้</th><th style="width:68pt;">ปรับปรุง</th></tr>
        </thead>
        <tbody>
          ${OBEC_5_COMPETENCIES_LABELS.map(
            (lbl, idx) => `
            <tr>
              <td class="c">${idx + 1}</td>
              <td>${esc(lbl)}</td>
              <td class="c"></td>
              <td class="c"></td>
              <td class="c"></td>
              <td class="c"></td>
            </tr>
          `
          ).join('')}
        </tbody>
      </table>
    `);

    // FINAL PAGE: ๕. สรุปผลการเรียนรายวิชา + ๖. การเสนอและอนุมัติผลการเรียน
    const totalStudents = rows.length || 1;
    pages.push(`
      <h2>๕. สรุปผลการเรียนรายวิชา (${esc(doc.subject_name)} · ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)})</h2>
      <table>
        <thead>
          <tr>
            <th>ผลการเรียน</th>
            ${GRADE_BUCKETS.map((g) => `<th style="width:42pt;">${g}</th>`).join('')}
            <th style="width:52pt;">รวม</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="b">จำนวน (คน)</td>
            ${GRADE_BUCKETS.map((g) => `<td class="c b">${gradeCounts[g]}</td>`).join('')}
            <td class="c b">${rows.length}</td>
          </tr>
          <tr>
            <td class="b">ร้อยละ (%)</td>
            ${GRADE_BUCKETS.map((g) => `<td class="c">${Math.round((gradeCounts[g] / totalStudents) * 1000) / 10}</td>`).join('')}
            <td class="c b">100</td>
          </tr>
        </tbody>
      </table>
      <p class="tiny" style="margin-top:4pt;">เกณฑ์ 8 ระดับ: 4 (80-100) · 3.5 (75-79) · 3 (70-74) · 2.5 (65-69) · 2 (60-64) · 1.5 (55-59) · 1 (50-54) · 0 (0-49) · ร = รอการตัดสิน · มส = เวลาเรียนไม่ถึงร้อยละ 80</p>
      <p class="tiny">${formatRoundingPolicyNote(doc.rounding_policy)}</p>

      <h2 style="margin-top:12pt;">๖. การเสนอและอนุมัติผลการเรียน</h2>
      <table class="noline" style="margin-top:12pt;">
        <tr>
          <td class="c" style="width:33%;vertical-align:top;">
            ลงชื่อ ................................................<br/>
            (${esc(doc.teacher_name || '................................................')})<br/>
            ครูประจำวิชา (ผู้เสนอผล)<br/>
            วันที่ ........ / .................. / ..........
          </td>
          <td class="c" style="width:33%;vertical-align:top;">
            ลงชื่อ ................................................<br/>
            (${esc(registrarName || '................................................')})<br/>
            นายทะเบียน / หัวหน้างานวัดผล<br/>
            วันที่ ........ / .................. / ..........
          </td>
          <td class="c" style="width:34%;vertical-align:top;">
            ลงชื่อ ................................................<br/>
            (${esc(academicHeadName || '................................................')})<br/>
            หัวหน้าฝ่ายวิชาการ<br/>
            วันที่ ........ / .................. / ..........
          </td>
        </tr>
      </table>

      <table class="noline" style="margin-top:16pt;">
        <tr>
          <td class="c">
            <span class="b">การอนุมัติผลการเรียน</span><br/>
            ☐ อนุมัติ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ☐ ไม่อนุมัติ<br/><br/>
            ลงชื่อ ..................................................................<br/>
            (${esc(directorName || '..................................................................')})<br/>
            ผู้อำนวยการ${esc(doc.school_name)}<br/>
            วันที่ ........ / .................. / ..........
          </td>
        </tr>
      </table>
      ${legalFooterHtml}
    `);
  }

  return `<!DOCTYPE html>
<html ${wordNs} lang="th">
<head>
  <meta charset="utf-8" />
  <title>${esc(doc.title_th)}</title>
  ${
    options?.forWord
      ? '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->'
      : ''
  }
  ${styles}
</head>
<body data-orientation="${orientation}" data-page-count="${pages.length}">
  <div class="WordSection1">
    ${pages.map((p, i) => wrapPage(p, i)).join('\n')}
  </div>
</body>
</html>`;
}

/**
 * Generates full 5-sheet Excel Workbook (.xlsx) matching uploaded ปพ.5 .xls verbatim:
 *  Sheet 1: คะแนนและเกรด ปพ.5
 *  Sheet 2: 2. เวลาเรียนรายเดือน (✓/ป/ล/ข/ส + สรุปเวลาเรียน 4 ช่อง/เดือน)
 *  Sheet 3: 1.1 ตัวชี้วัดรายบุคคล (พร้อมแถว คะแนนเฉลี่ยของห้อง)
 *  Sheet 4: 4. คุณลักษณะฯ 8 ข้อ & อ่านคิดฯ (พร้อมคอลัมน์ จำนวนข้อ 3/2/1/0)
 *  Sheet 5: 5. สรุปสถิติ & เรียงอันดับ (เกรด 8 ระดับ + เทียบค่าเฉลี่ยห้อง)
 */
export async function buildPp5ExcelBuffer(doc: AcademicDocumentEntity): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = doc.teacher_name || 'KRUPOCK.COM';
  wb.created = new Date();

  const rows = computeStudentStats(doc);
  const classStats = computeClassStats(rows);
  const monthlyGroups = groupSessionsByMonth(doc);
  const passHours = Math.ceil((doc.total_hours || 20) * 0.8);

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF999999' } },
    left: { style: 'thin', color: { argb: 'FF999999' } },
    bottom: { style: 'thin', color: { argb: 'FF999999' } },
    right: { style: 'thin', color: { argb: 'FF999999' } },
  };
  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFEEEEEE' },
  };

  // =========================================================================
  // SHEET 1: คะแนนและเกรด ปพ.5
  // =========================================================================
  const s1 = wb.addWorksheet('คะแนนและเกรด ปพ.5');
  s1.addRow([OBEC_LEGAL_DISCLAIMER]);
  s1.mergeCells('A1:K1');
  s1.getRow(1).font = { size: 10, italic: true };

  s1.addRow([`${doc.school_name} · สังกัด ${doc.affiliation}`]);
  s1.mergeCells('A2:K2');
  s1.getRow(2).font = { bold: true, size: 13 };
  s1.getRow(2).alignment = { horizontal: 'center' };

  s1.addRow([
    `ปพ.5 ${doc.subject_name} (${doc.subject_code}) ชั้น ${doc.grade_level}/${doc.room_number} ภาคเรียนที่ ${doc.semester} ปีการศึกษา ${doc.academic_year} · ครู ${doc.teacher_name} · หน่วยกิต ${doc.credits} เวลาเรียนเต็ม ${doc.total_hours} ชม.`,
  ]);
  s1.mergeCells('A3:K3');
  s1.getRow(3).font = { bold: true, size: 11 };
  s1.getRow(3).alignment = { horizontal: 'center' };

  const s1Head = s1.addRow([
    'เลขที่',
    'เลขประจำตัว',
    'ชื่อ - สกุล',
    'เวลาเรียน (ชม.)',
    'ร้อยละเวลาเรียน',
    `ระหว่างเรียน (${doc.score_ratio.formative})`,
    `กลางภาค (${doc.score_ratio.midterm})`,
    `ปลายภาค (${doc.score_ratio.final})`,
    'รวม (100)',
    'ผลการเรียน',
    'หมายเหตุ',
  ]);
  s1Head.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = headerFill;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  for (const r of rows) {
    const row = s1.addRow([
      r.no,
      String(r.studentCode || ''),
      r.fullName,
      r.attendedHours,
      r.attPct,
      r.formativeScore,
      r.midtermScore,
      r.finalScore,
      r.totalScore,
      r.grade,
      r.note || '',
    ]);
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      if (colNumber !== 3 && colNumber !== 11) {
        cell.alignment = { horizontal: 'center' };
      }
      if (colNumber === 9 || colNumber === 10) {
        cell.font = { bold: true };
      }
    });
  }
  s1.columns = [
    { width: 8 },
    { width: 14 },
    { width: 28 },
    { width: 15 },
    { width: 15 },
    { width: 16 },
    { width: 14 },
    { width: 14 },
    { width: 12 },
    { width: 12 },
    { width: 18 },
  ];

  // =========================================================================
  // SHEET 2: 2. เวลาเรียนรายเดือน (✓/ป/ล/ข/ส + สรุปเวลาเรียน 4 ช่อง/เดือน)
  // =========================================================================
  const s2 = wb.addWorksheet('2. เวลาเรียนรายเดือน');
  s2.addRow([
    `๒. บันทึกเวลาเรียน (✓ มา · ป ลาป่วย · ล ลากิจ · ข ขาด · ส มาสาย นับเป็นเวลาเรียน) · เวลาเรียนเต็ม ${doc.total_hours} ชม. · เกณฑ์มีสิทธิ์สอบ ร้อยละ 80`,
  ]);
  s2.getRow(1).font = { bold: true };

  for (const mg of monthlyGroups) {
    s2.addRow([]);
    const titleRow = s2.addRow([
      `บันทึกเวลาเรียน ประจำเดือน ${mg.monthFull} พ.ศ. ${mg.yearBe} · ${mg.totalHours} ชั่วโมง`,
    ]);
    titleRow.font = { bold: true };

    const dateNums = mg.sessions.map((s) => {
      const dt = new Date(`${s.date}T00:00:00`);
      return `${dt.getDate()} (${THAI_DAYS_SHORT[dt.getDay()]})`;
    });
    const hdr = s2.addRow([
      'เลขที่',
      'เลขประจำตัว',
      'ชื่อ - สกุล',
      ...dateNums,
      'รวม (ชม.)',
      'ป่วย',
      'ลา',
      'ขาด',
    ]);
    hdr.eachCell((cell) => {
      cell.font = { bold: true };
      cell.fill = headerFill;
      cell.border = thinBorder;
      cell.alignment = { horizontal: 'center' };
    });

    for (const r of rows) {
      let come = 0;
      let sick = 0;
      let personal = 0;
      let absent = 0;
      const marks = mg.sessions.map((s) => {
        const mk = s.marks[r.id] || 'PRESENT';
        if (mk === 'PRESENT' || mk === 'LATE') come += s.hours || 1;
        else if (mk === 'SICK') sick += s.hours || 1;
        else if (mk === 'PERSONAL') personal += s.hours || 1;
        else if (mk === 'ABSENT') absent += s.hours || 1;
        return markToSymbol(mk);
      });
      const rRow = s2.addRow([
        r.no,
        String(r.studentCode || ''),
        r.fullName,
        ...marks,
        come,
        sick || '',
        personal || '',
        absent || '',
      ]);
      rRow.eachCell((cell, colNumber) => {
        cell.border = thinBorder;
        if (colNumber !== 3) cell.alignment = { horizontal: 'center' };
      });
    }
  }

  // Monthly Summary Matrix (4 sub-columns per month: มา/ป่วย/ลา/ขาด)
  s2.addRow([]);
  const sumTitle = s2.addRow([
    `สรุปเวลาเรียน (เต็ม ${doc.total_hours} ชม. · เกณฑ์ร้อยละ 80 = ${passHours} ชม.)`,
  ]);
  sumTitle.font = { bold: true };
  const sumHdr = s2.addRow([
    'เลขที่',
    'ชื่อ - สกุล',
    ...monthlyGroups.flatMap((mg) => [
      `${mg.monthShort}-มา`,
      `${mg.monthShort}-ป่วย`,
      `${mg.monthShort}-ลา`,
      `${mg.monthShort}-ขาด`,
    ]),
    'รวมเวลามาเรียน (ชม.)',
    'ร้อยละ',
    'หมายเหตุ',
  ]);
  sumHdr.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = headerFill;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center' };
  });
  for (const r of rows) {
    const mVals = monthlyGroups.flatMap((mg) => {
      let come = 0;
      let sick = 0;
      let personal = 0;
      let absent = 0;
      for (const s of mg.sessions) {
        const mk = s.marks[r.id] || 'PRESENT';
        if (mk === 'PRESENT' || mk === 'LATE') come += s.hours || 1;
        else if (mk === 'SICK') sick += s.hours || 1;
        else if (mk === 'PERSONAL') personal += s.hours || 1;
        else if (mk === 'ABSENT') absent += s.hours || 1;
      }
      return [come || '', sick || '', personal || '', absent || ''];
    });
    const row = s2.addRow([
      r.no,
      r.fullName,
      ...mVals,
      r.attendedHours,
      r.attPct,
      r.attPct < 80 ? 'มส' : '',
    ]);
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      if (colNumber !== 2) cell.alignment = { horizontal: 'center' };
    });
  }
  s2.getColumn(1).width = 8;
  s2.getColumn(2).width = 14;
  s2.getColumn(3).width = 28;

  // =========================================================================
  // SHEET 3: 1.1 ตัวชี้วัดรายบุคคล (พร้อมแถว คะแนนเฉลี่ยของห้อง!)
  // =========================================================================
  const s3 = wb.addWorksheet('1.1 ตัวชี้วัดรายบุคคล');
  s3.addRow([
    '๑.๑ แบบประเมินผลการเรียนรู้ตามตัวชี้วัด/ผลการเรียนรู้ (รายบุคคล) — คะแนนรายตัวชี้วัด · รวม = คะแนนระหว่างเรียน',
  ]);
  s3.getRow(1).font = { bold: true };

  const s3Hdr = s3.addRow([
    'เลขที่',
    'ชื่อ - สกุล',
    ...doc.indicators.map((ind, idx) => `${idx + 1}. ${ind.code} (${ind.maxScore})`),
    'รวม',
  ]);
  s3Hdr.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = headerFill;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center' };
  });

  for (const r of rows) {
    let sum = 0;
    const vals = doc.indicators.map((ind) => {
      const sc = Number(r.indicatorScores?.[ind.id] || 0);
      sum += sc;
      return sc;
    });
    const row = s3.addRow([r.no, r.fullName, ...vals, sum]);
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      if (colNumber !== 2) cell.alignment = { horizontal: 'center' };
    });
  }

  // Exact bottom average row matching uploaded .xls!
  const avgRowVals = doc.indicators.map((ind) => {
    if (rows.length === 0) return 0;
    const tot = rows.reduce((acc, r) => acc + Number(r.indicatorScores?.[ind.id] || 0), 0);
    return Number((tot / rows.length).toFixed(1));
  });
  const s3AvgRow = s3.addRow(['', 'คะแนนเฉลี่ยของห้อง', ...avgRowVals, '']);
  s3AvgRow.eachCell((cell, colNumber) => {
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    cell.border = thinBorder;
    if (colNumber !== 2) cell.alignment = { horizontal: 'center' };
  });
  s3.getColumn(1).width = 8;
  s3.getColumn(2).width = 28;
  for (let i = 0; i < doc.indicators.length; i += 1) {
    s3.getColumn(3 + i).width = 16;
  }

  // =========================================================================
  // SHEET 4: 4. คุณลักษณะฯ 8 ข้อ & อ่านคิดฯ (พร้อมคอลัมน์ จำนวนข้อ 3/2/1/0)
  // =========================================================================
  const s4 = wb.addWorksheet('4. คุณลักษณะฯ 8 ข้อ');
  s4.addRow([
    'คุณลักษณะอันพึงประสงค์ 8 ข้อ และการอ่าน คิดวิเคราะห์ และเขียน (3 ดีเยี่ยม · 2 ดี · 1 ผ่าน · 0 ไม่ผ่าน)',
  ]);
  s4.getRow(1).font = { bold: true };
  const s4Hdr = s4.addRow([
    'เลขที่',
    'ชื่อ - สกุล',
    'ข้อ 1',
    'ข้อ 2',
    'ข้อ 3',
    'ข้อ 4',
    'ข้อ 5',
    'ข้อ 6',
    'ข้อ 7',
    'ข้อ 8',
    'จำนวนข้อ 3/2/1/0',
    'สรุปคุณลักษณะฯ',
    'อ่านคิดฯ',
  ]);
  s4Hdr.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = headerFill;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center' };
  });

  for (const r of rows) {
    const row = s4.addRow([
      r.no,
      r.fullName,
      ...r.traitScores8,
      r.traitRatioText,
      r.traitSummaryTh,
      r.rtwSummaryTh,
    ]);
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      if (colNumber !== 2) cell.alignment = { horizontal: 'center' };
      if (colNumber === 12 || colNumber === 13) cell.font = { bold: true };
    });
  }
  s4.columns = [
    { width: 8 },
    { width: 28 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 18 },
    { width: 16 },
    { width: 14 },
  ];

  // =========================================================================
  // SHEET 5: 5. สรุปสถิติ & เรียงอันดับ (เกรด 8 ระดับ + เทียบค่าเฉลี่ยห้อง)
  // =========================================================================
  const s5 = wb.addWorksheet('5. สรุปสถิติ & เรียงอันดับ');
  const gradeCounts: Record<string, number> = Object.fromEntries(GRADE_BUCKETS.map((g) => [g, 0]));
  for (const r of rows) {
    if (gradeCounts[r.grade] !== undefined) gradeCounts[r.grade] += 1;
  }
  const denom = rows.length || 1;

  const s5Hdr = s5.addRow(['ผลการเรียน', ...GRADE_BUCKETS, 'รวม']);
  s5Hdr.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = headerFill;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center' };
  });
  const cntRow = s5.addRow(['จำนวน (คน)', ...GRADE_BUCKETS.map((g) => gradeCounts[g]), rows.length]);
  cntRow.eachCell((cell) => {
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center' };
  });
  const pctRow = s5.addRow([
    'ร้อยละ',
    ...GRADE_BUCKETS.map((g) => Math.round((gradeCounts[g] / denom) * 1000) / 10),
    100,
  ]);
  pctRow.eachCell((cell) => {
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center' };
  });

  s5.addRow([
    'เกณฑ์ 8 ระดับ: 4 (80-100) · 3.5 (75-79) · 3 (70-74) · 2.5 (65-69) · 2 (60-64) · 1.5 (55-59) · 1 (50-54) · 0 (0-49) · ร = รอการตัดสิน · มส = เวลาเรียนไม่ถึงร้อยละ 80',
  ]);
  s5.addRow([formatRoundingPolicyNote(doc.rounding_policy)]);
  s5.addRow([]);

  const rankTitle = s5.addRow([
    `ตารางสรุปคะแนนเรียงตามอันดับ (${classStats.count} คน · คะแนนเฉลี่ยห้อง ${classStats.meanText} · สูงสุด ${classStats.max} · ต่ำสุด ${classStats.min})`,
  ]);
  rankTitle.font = { bold: true };
  const rankHdr = s5.addRow([
    'อันดับ',
    'เลขที่',
    'เลขประจำตัว',
    'ชื่อ - สกุล',
    'คะแนน (100)',
    'ผลการเรียน',
    'เทียบค่าเฉลี่ยห้อง',
  ]);
  rankHdr.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = headerFill;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center' };
  });
  for (const r of classStats.ranked) {
    const row = s5.addRow([
      r.rank,
      r.no,
      String(r.studentCode || ''),
      r.fullName,
      r.totalScore,
      r.grade,
      formatDiffBadgeRanking(r.diff),
    ]);
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      if (colNumber !== 4) cell.alignment = { horizontal: 'center' };
    });
  }
  s5.getColumn(1).width = 14;
  s5.getColumn(2).width = 10;
  s5.getColumn(3).width = 14;
  s5.getColumn(4).width = 28;
  s5.getColumn(5).width = 14;
  s5.getColumn(6).width = 14;
  s5.getColumn(7).width = 18;

  const arrBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}
