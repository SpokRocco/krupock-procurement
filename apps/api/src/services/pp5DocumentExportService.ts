import ExcelJS from 'exceljs';
import {
  calculatePp5Grade,
  formatQualityLevelTh,
  OBEC_5_COMPETENCIES_LABELS,
  OBEC_8_TRAITS_LABELS,
} from '@obec/shared';
import type { AcademicDocumentEntity } from '../types/storeTypes.js';

export type Pp5ExportMode = 'FULL_PP5' | 'RANKING' | 'INDIVIDUAL_PP6';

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

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function markToSymbol(mark: string): string {
  if (mark === 'PRESENT') return '/';
  if (mark === 'LATE') return 'ส';
  if (mark === 'SICK') return 'ป';
  if (mark === 'PERSONAL') return 'ล';
  if (mark === 'ABSENT') return 'ข';
  return '/';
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
    const avgTrait =
      stu.traitsScores.length > 0
        ? Math.round(stu.traitsScores.reduce((a, b) => a + b, 0) / stu.traitsScores.length)
        : 3;
    return {
      ...stu,
      attPct,
      totalScore,
      grade,
      traitSummaryLevel: avgTrait,
      traitSummaryTh: formatQualityLevelTh(avgTrait),
      rtwSummaryTh: formatQualityLevelTh(stu.rtwLevel),
    };
  });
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
 * Generates exact A4 page-locked HTML matching Ban Hat Khet School's official ปพ.5 report.
 * Works seamlessly for:
 *  - Microsoft Word & Google Docs (.doc with Word XML headers)
 *  - Browser OS Print Spooler & Save-as-PDF (exact @page A4 size, zero page shift!)
 */
export function buildPp5A4HtmlDocument(
  doc: AcademicDocumentEntity,
  mode: Pp5ExportMode = 'FULL_PP5',
  options?: { forWord?: boolean; logoUrl?: string }
): string {
  const isLandscape = mode === 'FULL_PP5';
  const rows = computeStudentStats(doc);
  const monthlyGroups = groupSessionsByMonth(doc);
  const indTotalMax = doc.indicators.reduce((s, i) => s + (i.maxScore || 0), 0) || doc.score_ratio.formative;
  const passHours = Math.ceil((doc.total_hours || 20) * 0.8);

  const gradeBuckets = ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0', 'ร', 'มส', 'มผ'];
  const gradeCounts: Record<string, number> = Object.fromEntries(gradeBuckets.map((g) => [g, 0]));
  for (const r of rows) {
    if (gradeCounts[r.grade] !== undefined) gradeCounts[r.grade] += 1;
  }

  const wordNs = options?.forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const pageSizeCss = isLandscape
    ? '@page { size: A4 landscape; margin: 12mm 12mm; } @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 1.2cm 1.2cm; }'
    : '@page { size: A4 portrait; margin: 12mm 14mm; } @page WordSection1 { size: 595.3pt 841.9pt; mso-page-orientation: portrait; margin: 1.2cm 1.4cm; }';

  const sheetDims = isLandscape
    ? 'width: 273mm; min-height: 185mm;'
    : 'width: 182mm; min-height: 271mm;';

  const styles = `
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap');
      ${pageSizeCss}
      div.WordSection1 { page: WordSection1; }
      * { box-sizing: border-box; }
      body {
        font-family: "TH SarabunPSK", "TH Sarabun New", "Sarabun", sans-serif;
        font-size: 13.5pt;
        line-height: 1.38;
        color: #111;
        margin: 0;
        padding: ${options?.forWord ? '0' : '12px'};
        background: ${options?.forWord ? '#fff' : '#e2e8f0'};
      }
      .a4-page {
        background: #fff;
        ${options?.forWord ? 'width: 100%;' : `${sheetDims} margin: 0 auto 14px auto; padding: 10mm 11mm; box-shadow: 0 4px 18px rgba(15,23,42,0.14);`}
        page-break-after: always;
        break-after: page;
        position: relative;
      }
      .a4-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .pagebreak { page-break-before: always; break-before: page; }
      p { margin: 0 0 3.5pt; }
      h2 { font-size: 14.5pt; font-weight: bold; margin: 4pt 0 5pt; }
      .c { text-align: center; }
      .r { text-align: right; }
      .b { font-weight: bold; }
      .small { font-size: 12pt; }
      .tiny { font-size: 10.5pt; }
      table { border-collapse: collapse; width: 100%; table-layout: auto; }
      th, td { border: 0.85pt solid #222; padding: 2.2pt 4pt; font-size: 11.5pt; vertical-align: middle; }
      th { background: #efefef; text-align: center; font-weight: bold; }
      tr { page-break-inside: avoid; break-inside: avoid; }
      .noline, .noline td { border: none !important; padding: 2pt 4pt; }
      .cover-box {
        border: 2.4pt double #222;
        padding: 18pt 26pt;
        text-align: center;
        ${options?.forWord ? '' : 'min-height: 165mm; display: flex; flex-direction: column; justify-content: space-between;'}
      }
      .logo-box {
        border: 1.1pt dashed #888;
        width: 84pt;
        height: 84pt;
        margin: 4pt auto 8pt;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 10pt;
        color: #666;
      }
      .pp6-card {
        border: 1.5pt solid #222;
        padding: 12pt 16pt;
        margin-bottom: 10pt;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      @media print {
        body { background: #fff !important; padding: 0 !important; margin: 0 !important; }
        .a4-page {
          width: 100% !important;
          min-height: auto !important;
          margin: 0 !important;
          padding: 0 !important;
          box-shadow: none !important;
        }
      }
    </style>
  `;

  const wrapPage = (innerHtml: string, idx: number) =>
    options?.forWord
      ? `${idx > 0 ? '<div class="pagebreak"></div>' : ''}${innerHtml}`
      : `<section class="a4-page">${innerHtml}</section>`;

  const pages: string[] = [];

  if (mode === 'RANKING') {
    const ranked = [...rows].sort((a, b) => b.totalScore - a.totalScore || a.no - b.no);
    const scores = ranked.map((r) => r.totalScore);
    const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '0.00';
    const maxS = scores.length ? Math.max(...scores) : 0;
    const minS = scores.length ? Math.min(...scores) : 0;
    const variance = scores.length
      ? scores.reduce((s, v) => s + Math.pow(v - Number(avg), 2), 0) / scores.length
      : 0;
    const sd = Math.sqrt(variance).toFixed(2);

    pages.push(`
      <p class="c b" style="font-size:17pt;">แบบสรุปคะแนนผลการเรียนรายชั้น (เรียงลำดับคะแนนสูงสุด – ต่ำสุด)</p>
      <p class="c" style="font-size:13.5pt;">${esc(doc.school_name)} · ${esc(doc.affiliation)}</p>
      <p class="c small">รายวิชา <b>${esc(doc.subject_name)}</b> (${esc(doc.subject_code)}) · ชั้น <b>${esc(doc.grade_level)}/${esc(doc.room_number)}</b> · ภาคเรียนที่ ${esc(doc.semester)} ปีการศึกษา ${esc(doc.academic_year)} · ครูผู้สอน ${esc(doc.teacher_name)}</p>
      <table style="margin-top:8pt;">
        <thead>
          <tr>
            <th style="width:45pt;">อันดับ</th>
            <th style="width:40pt;">เลขที่</th>
            <th style="width:65pt;">เลขประจำตัว</th>
            <th>ชื่อ - สกุล</th>
            <th style="width:45pt;">เวลา (%)</th>
            <th style="width:45pt;">เก็บ (${doc.score_ratio.formative})</th>
            <th style="width:45pt;">กลาง (${doc.score_ratio.midterm})</th>
            <th style="width:45pt;">ปลาย (${doc.score_ratio.final})</th>
            <th style="width:50pt;">รวม (100)</th>
            <th style="width:45pt;">เกรด</th>
          </tr>
        </thead>
        <tbody>
          ${ranked
            .map(
              (r, idx) => `
            <tr>
              <td class="c b">${idx + 1}</td>
              <td class="c">${r.no}</td>
              <td class="c">${esc(r.studentCode || '-')}</td>
              <td>${esc(r.fullName)}</td>
              <td class="c">${r.attPct}%</td>
              <td class="c">${r.formativeScore}</td>
              <td class="c">${r.midtermScore}</td>
              <td class="c">${r.finalScore}</td>
              <td class="c b">${r.totalScore}</td>
              <td class="c b">${esc(r.grade)}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
      <table style="margin-top:10pt;">
        <tr>
          <th style="width:25%;">จำนวนนักเรียนทั้งหมด</th>
          <th style="width:25%;">คะแนนเฉลี่ย (Mean)</th>
          <th style="width:25%;">ส่วนเบี่ยงเบนมาตรฐาน (S.D.)</th>
          <th style="width:25%;">คะแนนสูงสุด / ต่ำสุด</th>
        </tr>
        <tr>
          <td class="c b">${ranked.length} คน</td>
          <td class="c b">${avg} คะแนน</td>
          <td class="c b">${sd}</td>
          <td class="c b">${maxS} / ${minS} คะแนน</td>
        </tr>
      </table>
      <table class="noline" style="margin-top:24pt;">
        <tr>
          <td class="c" style="width:50%;">ลงชื่อ ....................................................<br>(${esc(doc.teacher_name || '....................................................')})<br>ครูประจำวิชา</td>
          <td class="c" style="width:50%;">ลงชื่อ ....................................................<br>(${esc(doc.director_name || '....................................................')})<br>ผู้อำนวยการ${esc(doc.school_name)}</td>
        </tr>
      </table>
    `);
  } else if (mode === 'INDIVIDUAL_PP6') {
    // 2 individual cut-ready student cards per A4 Portrait page — locked cleanly!
    for (let i = 0; i < rows.length; i += 2) {
      const pair = rows.slice(i, i + 2);
      const htmlPair = pair
        .map(
          (r) => `
        <div class="pp6-card">
          <p class="c b" style="font-size:15.5pt;">ใบแจ้งผลการเรียนรายบุคคล (ปพ.6) · ${esc(doc.school_name)}</p>
          <p class="c tiny">${esc(doc.affiliation)} · ภาคเรียนที่ ${esc(doc.semester)} ปีการศึกษา ${esc(doc.academic_year)}</p>
          <table class="noline" style="margin:6pt 0 4pt;">
            <tr>
              <td><b>ชื่อ - สกุล:</b> ${esc(r.fullName)}</td>
              <td><b>ชั้น:</b> ${esc(doc.grade_level)}/${esc(doc.room_number)} · <b>เลขที่:</b> ${r.no} · <b>รหัส:</b> ${esc(r.studentCode || '-')}</td>
            </tr>
            <tr>
              <td><b>รายวิชา:</b> ${esc(doc.subject_name)} (${esc(doc.subject_code)})</td>
              <td><b>หน่วยกิต:</b> ${doc.credits} · <b>เวลาเรียน:</b> ${r.attendedHours}/${doc.total_hours} ชม. (${r.attPct}%)</td>
            </tr>
          </table>
          <table>
            <thead>
              <tr>
                <th>ระหว่างเรียน (${doc.score_ratio.formative})</th>
                <th>กลางภาค (${doc.score_ratio.midterm})</th>
                <th>ปลายภาค (${doc.score_ratio.final})</th>
                <th>คะแนนรวม (100)</th>
                <th>ระดับผลการเรียน</th>
                <th>คุณลักษณะอันพึงประสงค์</th>
                <th>การอ่าน คิดวิเคราะห์ เขียน</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="c">${r.formativeScore}</td>
                <td class="c">${r.midtermScore}</td>
                <td class="c">${r.finalScore}</td>
                <td class="c b">${r.totalScore}</td>
                <td class="c b" style="font-size:14pt;">${esc(r.grade)}</td>
                <td class="c b">${esc(r.traitSummaryTh)} (${r.traitSummaryLevel})</td>
                <td class="c b">${esc(r.rtwSummaryTh)} (${r.rtwLevel})</td>
              </tr>
            </tbody>
          </table>
          <p class="small" style="margin-top:6pt;"><b>ความเห็นครูผู้สอน:</b> ${esc(r.note || 'ตั้งใจเรียนและมีพัฒนาการที่ดี ขอให้รักษาความสม่ำเสมอในการเรียนรู้ต่อไป')}</p>
          <table class="noline" style="margin-top:10pt;">
            <tr>
              <td class="c small" style="width:50%;">ลงชื่อ ....................................... ครูประจำวิชา<br>(${esc(doc.teacher_name)})</td>
              <td class="c small" style="width:50%;">ลงชื่อ ....................................... ผู้ปกครองรับทราบ<br>(.......................................)</td>
            </tr>
          </table>
        </div>
      `
        )
        .join('');
      pages.push(htmlPair);
    }
  } else {
    // =========================================================================
    // FULL OFFICIAL ปพ.5 (Exact A4 Landscape Pages matching uploaded .doc!)
    // =========================================================================

    // PAGE 1: Official Cover Page (ปก ปพ.5 ขอบคู่)
    pages.push(`
      <div class="cover-box">
        <div>
          <p class="c" style="font-size:13pt;">ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑</p>
          <div class="logo-box">
            ${
              options?.logoUrl
                ? `<img src="${esc(options.logoUrl)}" alt="โลโก้" style="max-width:78pt;max-height:78pt;object-fit:contain;" />`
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
        <p class="tiny" style="margin-top:14pt;text-align:left;color:#444;">
          เอกสารหลักฐานการศึกษาที่สถานศึกษากำหนด ตามแนวปฏิบัติการวัดและประเมินผลการเรียนรู้ ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑ — สถานศึกษาออกแบบและปรับได้ตามบริบท · นโยบายปัดคะแนน: ${doc.rounding_policy === 'ROUND_HALF_UP' ? 'ปัดเศษตั้งแต่ 0.5 ขึ้น' : 'ไม่ปัดเศษ (79.5 = 3.5)'}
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
      <p class="small">๓. เงื่อนไขผลการเรียน: <b>ร</b> = รอการตัดสิน/ยังไม่สมบูรณ์ · <b>มส</b> = ไม่มีสิทธิ์เข้ารับการประเมินปลายภาค (เวลาเรียนไม่ถึงร้อยละ 80 ของเวลาเรียนเต็มรายภาค) · <b>มผ</b> = ไม่ผ่านกิจกรรมพัฒนาผู้เรียน</p>
      <p class="small">๔. คุณลักษณะอันพึงประสงค์ 8 ข้อ และการอ่าน คิดวิเคราะห์ และเขียน ประเมินเป็น 4 ระดับ: <b>3</b> = ดีเยี่ยม · <b>2</b> = ดี · <b>1</b> = ผ่าน · <b>0</b> = ไม่ผ่าน</p>
      <p class="small">๕. สมรรถนะสำคัญของผู้เรียน 5 ด้าน (สื่อสาร · คิด · แก้ปัญหา · ทักษะชีวิต · เทคโนโลยี) ประเมินตามแบบที่สถานศึกษากำหนด</p>
      <p class="small">๖. เมื่อสิ้นภาคเรียน ครูผู้สอนเสนอผลการเรียนผ่านหัวหน้ากลุ่มสาระการเรียนรู้ และฝ่ายวิชาการ เพื่อเสนอผู้อำนวยการสถานศึกษาอนุมัติผลการเรียน</p>
    `);

    // PAGE 3: ๑. ตัวชี้วัด & ๑.๑ แบบประเมินผลการเรียนรู้ตามตัวชี้วัดรายบุคคล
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
      <table>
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
      <table>
        <thead>
          <tr>
            <th rowspan="2" style="width:35pt;">เลขที่</th>
            <th rowspan="2">ชื่อ - สกุล</th>
            <th colspan="${Math.max(1, doc.indicators.length)}">คะแนนประเมินตามตัวชี้วัดที่ (คะแนนเต็ม)</th>
            <th rowspan="2" style="width:55pt;">รวม (${indTotalMax})</th>
            <th rowspan="2" style="width:45pt;">ผล</th>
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
              const passed = indTotalMax > 0 ? (indSum / indTotalMax) * 100 >= (doc.score_ratio.passIndicatorPct || 50) : true;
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
        </tbody>
      </table>
    `);

    // PAGE 4+: ๒. บันทึกเวลาเรียนรายเดือน + สรุปเวลาเรียน
    if (monthlyGroups.length > 0) {
      for (const mg of monthlyGroups) {
        pages.push(`
          <h2>๒. บันทึกเวลาเรียน ประจำเดือน ${esc(mg.monthFull)} พ.ศ. ${mg.yearBe} · ${mg.totalHours} ชั่วโมง</h2>
          <p class="tiny">รายวิชา ${esc(doc.subject_name)} (${esc(doc.subject_code)}) · ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)} · ภาคเรียนที่ ${esc(doc.semester)}/${esc(doc.academic_year)} · สัญลักษณ์: / = มา, ส = สาย, ป = ป่วย, ล = ลากิจ, ข = ขาด</p>
          <table>
            <thead>
              <tr>
                <th rowspan="2" style="width:32pt;">เลขที่</th>
                <th rowspan="2" style="width:55pt;">เลขประจำตัว</th>
                <th rowspan="2">ชื่อ - สกุล</th>
                <th colspan="${mg.sessions.length}">วันที่สอน</th>
                <th colspan="4">สรุปประจำเดือน</th>
              </tr>
              <tr>
                ${mg.sessions
                  .map((s) => {
                    const dt = new Date(`${s.date}T00:00:00`);
                    return `<th style="width:28pt;">${dt.getDate()}<br/><span class="tiny">${THAI_DAYS_SHORT[dt.getDay()]}</span></th>`;
                  })
                  .join('')}
                <th style="width:38pt;">มา(ชม.)</th>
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
                      <td class="c">${sick}</td>
                      <td class="c">${personal}</td>
                      <td class="c">${absent}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        `);
      }

      // Monthly Summary Table
      pages.push(`
        <h2>สรุปเวลาเรียนตลอดภาคเรียน (เวลาเรียนเต็ม ${doc.total_hours} ชม. · เกณฑ์ร้อยละ 80 = ${passHours} ชม.)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:35pt;">เลขที่</th>
              <th>ชื่อ - สกุล</th>
              ${monthlyGroups.map((mg) => `<th style="width:48pt;">${esc(mg.monthShort)} (${mg.totalHours})</th>`).join('')}
              <th style="width:65pt;">รวมมาเรียน (ชม.)</th>
              <th style="width:52pt;">ร้อยละ</th>
              <th style="width:75pt;">สิทธิ์สอบ</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((r) => {
                const mCells = monthlyGroups
                  .map((mg) => {
                    let come = 0;
                    for (const s of mg.sessions) {
                      const mk = s.marks[r.id] || 'PRESENT';
                      if (mk === 'PRESENT' || mk === 'LATE') come += s.hours || 1;
                    }
                    return `<td class="c">${come}</td>`;
                  })
                  .join('');
                return `
                  <tr>
                    <td class="c">${r.no}</td>
                    <td>${esc(r.fullName)}</td>
                    ${mCells}
                    <td class="c b">${r.attendedHours}</td>
                    <td class="c b">${r.attPct}%</td>
                    <td class="c b">${r.attPct >= 80 ? 'มีสิทธิ์สอบ' : 'มส (<80%)'}</td>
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
      <p class="tiny">รายวิชา ${esc(doc.subject_name)} (${esc(doc.subject_code)}) · ชั้น ${esc(doc.grade_level)}/${esc(doc.room_number)} · ภาคเรียนที่ ${esc(doc.semester)} ปีการศึกษา ${esc(doc.academic_year)}</p>
      <table>
        <thead>
          <tr>
            <th style="width:32pt;">เลขที่</th>
            <th style="width:52pt;">เลขประจำตัว</th>
            <th>ชื่อ - สกุล</th>
            <th style="width:48pt;">เวลาเรียน<br/>(${doc.total_hours} ชม.)</th>
            <th style="width:40pt;">ร้อยละ</th>
            <th style="width:50pt;">ระหว่างเรียน<br/>(${doc.score_ratio.formative})</th>
            <th style="width:46pt;">กลางภาค<br/>(${doc.score_ratio.midterm})</th>
            <th style="width:46pt;">ปลายภาค<br/>(${doc.score_ratio.final})</th>
            <th style="width:48pt;">รวม<br/>(100)</th>
            <th style="width:48pt;">ผลการเรียน</th>
            <th style="width:45pt;">แก้ตัว 1</th>
            <th style="width:45pt;">แก้ตัว 2</th>
            <th style="width:48pt;">ผลหลังแก้ตัว</th>
            <th style="width:65pt;">หมายเหตุ</th>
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
              <td class="c">${r.attPct}%</td>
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

    // PAGE: ๔. คุณลักษณะอันพึงประสงค์ 8 ข้อ + อ่านคิดฯ + สมรรถนะ 5 ด้าน
    pages.push(`
      <h2>๔. ผลการประเมินคุณลักษณะอันพึงประสงค์ 8 ข้อ และการอ่าน คิดวิเคราะห์ และเขียน</h2>
      <p class="tiny">${OBEC_8_TRAITS_LABELS.join(' · ')}</p>
      <table>
        <thead>
          <tr>
            <th style="width:32pt;">เลขที่</th>
            <th>ชื่อ - สกุล</th>
            ${Array.from({ length: 8 }, (_, idx) => `<th style="width:34pt;">ข้อ ${idx + 1}</th>`).join('')}
            <th style="width:68pt;">สรุปคุณลักษณะฯ</th>
            <th style="width:68pt;">อ่าน คิดฯ</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              <td class="c">${r.no}</td>
              <td>${esc(r.fullName)}</td>
              ${Array.from({ length: 8 }, (_, idx) => `<td class="c">${r.traitsScores[idx] ?? 3}</td>`).join('')}
              <td class="c b">${esc(r.traitSummaryTh)} (${r.traitSummaryLevel})</td>
              <td class="c b">${esc(r.rtwSummaryTh)} (${r.rtwLevel})</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>

      <h2 style="margin-top:10pt;">ผลการประเมินสมรรถนะสำคัญของผู้เรียน 5 ด้าน (ระดับชั้นเรียน)</h2>
      <table>
        <thead>
          <tr><th style="width:36pt;">ที่</th><th>สมรรถนะสำคัญของผู้เรียน</th><th style="width:70pt;">ดีเยี่ยม</th><th style="width:70pt;">ดี</th><th style="width:70pt;">พอใช้</th><th style="width:70pt;">ปรับปรุง</th></tr>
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
            ${gradeBuckets.map((g) => `<th style="width:42pt;">${g}</th>`).join('')}
            <th style="width:52pt;">รวม</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="b">จำนวนนักเรียน (คน)</td>
            ${gradeBuckets.map((g) => `<td class="c b">${gradeCounts[g]}</td>`).join('')}
            <td class="c b">${rows.length}</td>
          </tr>
          <tr>
            <td class="b">คิดเป็นร้อยละ (%)</td>
            ${gradeBuckets
              .map((g) => `<td class="c">${((gradeCounts[g] / totalStudents) * 100).toFixed(1)}</td>`)
              .join('')}
            <td class="c b">100.0</td>
          </tr>
        </tbody>
      </table>

      <h2 style="margin-top:16pt;">๖. การเสนอและอนุมัติผลการเรียน</h2>
      <table class="noline" style="margin-top:16pt;">
        <tr>
          <td class="c" style="width:33%;vertical-align:top;">
            ลงชื่อ ....................................................<br/>
            (${esc(doc.teacher_name || '....................................................')})<br/>
            ครูประจำวิชา (ผู้เสนอผล)<br/>
            วันที่ ........ / .................... / ............
          </td>
          <td class="c" style="width:33%;vertical-align:top;">
            ลงชื่อ ....................................................<br/>
            (${esc(doc.head_dept_name || '....................................................')})<br/>
            หัวหน้ากลุ่มสาระการเรียนรู้<br/>
            วันที่ ........ / .................... / ............
          </td>
          <td class="c" style="width:34%;vertical-align:top;">
            ลงชื่อ ....................................................<br/>
            (....................................................)<br/>
            หัวหน้างานวัดผลและประเมินผล / วิชาการ<br/>
            วันที่ ........ / .................... / ............
          </td>
        </tr>
      </table>

      <table class="noline" style="margin-top:26pt;">
        <tr>
          <td class="c">
            <b>การอนุมัติผลการเรียน</b><br/>
            ☐ อนุมัติ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ☐ ไม่อนุมัติ<br/><br/>
            ลงชื่อ ..................................................................<br/>
            (${esc(doc.director_name || '..................................................................')})<br/>
            ผู้อำนวยการ${esc(doc.school_name)}<br/>
            วันที่ ........ / .................... / ............
          </td>
        </tr>
      </table>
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
<body>
  <div class="WordSection1">
    ${pages.map((p, i) => wrapPage(p, i)).join('\n')}
  </div>
</body>
</html>`;
}

export async function buildPp5ExcelBuffer(doc: AcademicDocumentEntity): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = doc.teacher_name || 'KRUPOCK.COM';
  wb.created = new Date();

  const rows = computeStudentStats(doc);

  // Sheet 1: ข้อมูลรายวิชา
  const s1 = wb.addWorksheet('ข้อมูลรายวิชา');
  s1.columns = [
    { header: 'รายการ', key: 'k', width: 28 },
    { header: 'ข้อมูล', key: 'v', width: 55 },
  ];
  s1.addRows([
    { k: 'ชื่อเอกสาร', v: doc.title_th },
    { k: 'โรงเรียน', v: doc.school_name },
    { k: 'สังกัด', v: doc.affiliation },
    { k: 'รายวิชา / รหัสวิชา', v: `${doc.subject_name} (${doc.subject_code})` },
    { k: 'กลุ่มสาระการเรียนรู้', v: doc.learning_area },
    { k: 'ชั้น / ห้อง', v: `${doc.grade_level}/${doc.room_number}` },
    { k: 'ภาคเรียน / ปีการศึกษา', v: `${doc.semester}/${doc.academic_year}` },
    { k: 'หน่วยกิต / เวลาเรียนเต็ม', v: `${doc.credits} หน่วยกิต · ${doc.total_hours} ชั่วโมง` },
    {
      k: 'สัดส่วนคะแนน',
      v: `ระหว่างเรียน ${doc.score_ratio.formative} : กลางภาค ${doc.score_ratio.midterm} : ปลายภาค ${doc.score_ratio.final}`,
    },
    { k: 'ครูผู้สอน', v: doc.teacher_name },
    { k: 'ผู้อำนวยการสถานศึกษา', v: doc.director_name || '-' },
  ]);
  s1.getRow(1).font = { bold: true };

  // Sheet 2: ตัวชี้วัด 1.1
  const s2 = wb.addWorksheet('1.1 ตัวชี้วัดรายบุคคล');
  s2.columns = [
    { header: 'เลขที่', key: 'no', width: 8 },
    { header: 'เลขประจำตัว', key: 'code', width: 14 },
    { header: 'ชื่อ - สกุล', key: 'name', width: 28 },
    ...doc.indicators.map((ind, idx) => ({
      header: `${idx + 1}. ${ind.code} (${ind.maxScore})`,
      key: ind.id,
      width: 16,
    })),
    { header: 'รวมตัวชี้วัด', key: 'sum', width: 14 },
  ];
  s2.getRow(1).font = { bold: true };
  for (const r of rows) {
    const rec: Record<string, unknown> = {
      no: r.no,
      code: r.studentCode,
      name: r.fullName,
    };
    let sum = 0;
    for (const ind of doc.indicators) {
      const sc = Number(r.indicatorScores?.[ind.id] || 0);
      rec[ind.id] = sc;
      sum += sc;
    }
    rec.sum = sum;
    s2.addRow(rec);
  }

  // Sheet 3: คะแนนและผลการเรียน ปพ.5
  const s3 = wb.addWorksheet('3. คะแนนและเกรด ปพ.5');
  s3.columns = [
    { header: 'เลขที่', key: 'no', width: 8 },
    { header: 'เลขประจำตัว', key: 'code', width: 14 },
    { header: 'ชื่อ - สกุล', key: 'name', width: 28 },
    { header: 'เวลาเรียน (ชม.)', key: 'hrs', width: 14 },
    { header: 'ร้อยละ (%)', key: 'pct', width: 12 },
    { header: `เก็บ (${doc.score_ratio.formative})`, key: 'form', width: 12 },
    { header: `กลางภาค (${doc.score_ratio.midterm})`, key: 'mid', width: 12 },
    { header: `ปลายภาค (${doc.score_ratio.final})`, key: 'fin', width: 12 },
    { header: 'รวม (100)', key: 'tot', width: 12 },
    { header: 'เกรด', key: 'grade', width: 10 },
    { header: 'คุณลักษณะฯ', key: 'traits', width: 14 },
    { header: 'อ่านคิดฯ', key: 'rtw', width: 14 },
  ];
  s3.getRow(1).font = { bold: true };
  for (const r of rows) {
    s3.addRow({
      no: r.no,
      code: r.studentCode,
      name: r.fullName,
      hrs: r.attendedHours,
      pct: r.attPct,
      form: r.formativeScore,
      mid: r.midtermScore,
      fin: r.finalScore,
      tot: r.totalScore,
      grade: r.grade,
      traits: `${r.traitSummaryTh} (${r.traitSummaryLevel})`,
      rtw: `${r.rtwSummaryTh} (${r.rtwLevel})`,
    });
  }

  const arrBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}
