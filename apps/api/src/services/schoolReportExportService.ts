import type {
  SchoolReportSubjectScoreRow,
  SchoolStudentReportCardEntity,
} from '../types/storeTypes.js';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function scoreToGradeNumeric(score: number | null | undefined): number | null {
  if (score === null || score === undefined || Number.isNaN(Number(score))) return null;
  const s = Number(score);
  if (s >= 80) return 4;
  if (s >= 75) return 3.5;
  if (s >= 70) return 3;
  if (s >= 65) return 2.5;
  if (s >= 60) return 2;
  if (s >= 55) return 1.5;
  if (s >= 50) return 1;
  return 0;
}

export function formatGradeDisplay(g: number | null): string {
  if (g === null) return '-';
  return Number.isInteger(g) ? String(g) : g.toFixed(1);
}

export function computeSchoolReportMetrics(
  scores: SchoolReportSubjectScoreRow[],
  gradeLevel: string
) {
  const isSecondary = gradeLevel.startsWith('ม.');
  let sumWeightT1 = 0;
  let sumWeightedGradeT1 = 0;
  let sumWeightYear = 0;
  let sumWeightedGradeYear = 0;
  let totalHoursSem = 0;
  let totalHoursYear = 0;
  let totalCredits = 0;

  const computedRows = scores.map((row) => {
    const t1 = row.term1_score !== null && row.term1_score !== undefined ? Number(row.term1_score) : null;
    const t2 = row.term2_score !== null && row.term2_score !== undefined ? Number(row.term2_score) : null;
    const g1 = scoreToGradeNumeric(t1);
    const g2 = scoreToGradeNumeric(t2);

    // Yearly average: if both terms entered -> average; if only term 1 entered -> use term 1 (matching school Excel formula!)
    const yearScore =
      t1 !== null && t2 !== null
        ? Math.round(((t1 + t2) / 2) * 10) / 10
        : t1 !== null
        ? t1
        : t2 !== null
        ? t2
        : null;
    const gYear = scoreToGradeNumeric(yearScore);

    const w1 = isSecondary ? Number(row.credits || 0.5) : Number(row.hours_per_semester || 20);
    const wY = isSecondary ? Number(row.credits || 0.5) : Number(row.hours_per_year || 40);

    totalHoursSem += Number(row.hours_per_semester || 0);
    totalHoursYear += Number(row.hours_per_year || 0);
    totalCredits += Number(row.credits || 0);

    if (g1 !== null && w1 > 0) {
      sumWeightT1 += w1;
      sumWeightedGradeT1 += g1 * w1;
    }
    if (gYear !== null && wY > 0) {
      sumWeightYear += wY;
      sumWeightedGradeYear += gYear * wY;
    }

    return {
      ...row,
      g1,
      g2,
      yearScore,
      gYear,
    };
  });

  const gpaTerm1 = sumWeightT1 > 0 ? Number((sumWeightedGradeT1 / sumWeightT1).toFixed(2)) : 0;
  const gpaYearly = sumWeightYear > 0 ? Number((sumWeightedGradeYear / sumWeightYear).toFixed(2)) : 0;

  return {
    rows: computedRows,
    gpaTerm1,
    gpaYearly,
    totalHoursSem,
    totalHoursYear,
    totalCredits: Number(totalCredits.toFixed(1)),
  };
}

/**
 * Generates exact 1-Student = 1-Page A4 Portrait (210mm x 297mm) HTML matching
 * "รายงานผลการเรียน โรงเรียนบ้านหาดเค็ด" in official TH Sarabun 16pt typography:
 *  - Titles & Section Headings: Bold
 *  - Details & Student Data: Normal (400)
 *  - Editable Header & Footer before printing
 *  - Zero overflow onto Page 2!
 */
export function buildSchoolReportCardsA4Html(
  cards: SchoolStudentReportCardEntity[],
  options?: { forWord?: boolean; logoUrl?: string }
): string {
  const firstHf = cards[0]?.header_footer;
  const basePt = firstHf?.font_size_pt || 16;

  const wordNs = options?.forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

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
      @page { size: A4 portrait; margin: 0; }
      @page WordSection1 { size: 595.3pt 841.9pt; mso-page-orientation: portrait; margin: 0.9cm 1.1cm; }
      div.WordSection1 { page: WordSection1; }
      * { box-sizing: border-box; }
      body {
        font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", sans-serif;
        font-size: ${basePt}pt;
        font-weight: 400;
        line-height: 1.32;
        color: #111;
        margin: 0;
        padding: ${options?.forWord ? '0' : '14px'};
        background: ${options?.forWord ? '#fff' : '#cbd5e1'};
      }
      .a4-page {
        background: #fff;
        font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", sans-serif;
        font-size: ${basePt}pt;
        line-height: 1.3;
        color: #111;
        ${
          options?.forWord
            ? 'width: 100%;'
            : 'width: 210mm; min-height: 297mm; margin: 0 auto 14px auto; padding: 7.5mm 10mm 8mm 10mm; box-shadow: 0 10px 30px rgba(15,23,42,0.22);'
        }
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        page-break-after: always;
        break-after: page;
        position: relative;
      }
      .a4-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .pagebreak { page-break-before: always; break-before: page; }
      p { margin: 0 0 2pt; font-weight: 400; line-height: 1.28; }
      .doc-title { font-size: ${basePt + 4}pt; font-weight: 700; line-height: 1.18; margin: 0 0 1.5pt; color: #0f172a; }
      .sec-heading { font-size: ${basePt}pt; font-weight: 700; margin: 4pt 0 2pt; }
      .c { text-align: center; }
      .r { text-align: right; }
      .l { text-align: left; }
      .b { font-weight: 700; }
      .small { font-size: ${Math.max(13.5, basePt - 2)}pt; font-weight: 400; line-height: 1.26; }
      .tiny { font-size: ${Math.max(12, basePt - 4)}pt; font-weight: 400; line-height: 1.22; }
      table { border-collapse: collapse; width: 100%; table-layout: fixed; }
      th, td {
        border: 0.75pt solid #1e293b;
        padding: 2pt 3.5pt;
        font-size: ${Math.max(13, basePt - 2.5)}pt;
        vertical-align: middle;
        line-height: 1.26;
      }
      th { background: #f1f5f9; text-align: center; font-weight: 700; color: #0f172a; }
      td { font-weight: 400; color: #0f172a; }
      .noline, .noline td { border: none !important; padding: 1.5pt 3pt; }
      .student-bar {
        border: 1pt solid #334155;
        background: #f8fafc;
        border-radius: 4pt;
        padding: 3pt 8pt;
        margin: 4pt 0 5pt;
        font-size: ${Math.max(14.5, basePt - 1)}pt;
      }
      .comment-box {
        border: 0.8pt dashed #64748b;
        border-radius: 4pt;
        padding: 3.5pt 8pt;
        margin-top: 4pt;
        font-size: ${Math.max(13, basePt - 2.5)}pt;
        line-height: 1.28;
      }
      .sig-table td {
        border: none !important;
        text-align: center;
        vertical-align: top;
        padding: 2.5pt 4pt;
        font-size: ${Math.max(13.5, basePt - 2)}pt;
        line-height: 1.28;
      }
      @media print {
        body { background: #fff !important; padding: 0 !important; margin: 0 !important; }
        .a4-page {
          width: 210mm !important;
          height: 297mm !important;
          margin: 0 !important;
          padding: 8mm 10mm !important;
          box-shadow: none !important;
          border-radius: 0 !important;
        }
      }
    </style>
  `;

  const pagesHtml = cards.map((card, idx) => {
    const hf = card.header_footer;
    const metrics = computeSchoolReportMetrics(card.scores, card.grade_level);
    const totalDays = Math.max(1, Number(card.total_school_days || 100));
    const attDays = Math.max(0, Number(card.attended_days || 0));
    const attPct = Math.min(100, (attDays / totalDays) * 100).toFixed(2);
    const isSecondary = card.grade_level.startsWith('ม.');
    const logoSrc = hf.show_logo && options?.logoUrl ? options.logoUrl : '';

    // Build reporters columns (1 or 2 homeroom teachers + optional registrar + certifier director)
    const hasReporter2 = Boolean(hf.reporter2_name?.trim());
    const hasRegistrar = Boolean(hf.registrar_name?.trim());

    const inner = `
      <div>
        <!-- HEADER SECTION (Editable before printing) -->
        <div class="c" style="position:relative;">
          ${
            logoSrc
              ? `<img src="${esc(logoSrc)}" crossorigin="anonymous" alt="ตราโรงเรียน" style="height:44pt;max-width:48pt;object-fit:contain;margin-bottom:2pt;" />`
              : ''
          }
          <p class="doc-title c">${esc(hf.header_title)}</p>
          <p class="small c">${esc(hf.header_subtitle)}</p>
          <p class="c" style="font-size:${basePt}pt;">${esc(hf.header_term_line)}</p>
        </div>

        <!-- STUDENT INFO STRIP -->
        <div class="student-bar">
          <table class="noline" style="width:100%;">
            <tr>
              <td style="width:52%;font-size:${basePt}pt;"><span class="b">ชื่อ-สกุล:</span> ${esc(card.student_full_name)}</td>
              <td style="width:16%;font-size:${basePt}pt;"><span class="b">ชั้น:</span> ${esc(card.grade_level)}/${esc(card.room_number)}</td>
              <td style="width:12%;font-size:${basePt}pt;"><span class="b">เลขที่:</span> ${card.student_number}</td>
              <td style="width:20%;font-size:${basePt}pt;"><span class="b">รหัส:</span> ${esc(card.student_code || '-')}</td>
            </tr>
          </table>
        </div>

        <!-- 1. SUBJECT SCORES & WEIGHTED GPA TABLE -->
        <table>
          <thead>
            <tr>
              <th rowspan="2" style="width:11%;">รหัสวิชา</th>
              <th rowspan="2" style="width:27%;">กลุ่มสาระการเรียนรู้ / รายวิชา</th>
              <th colspan="3" style="width:17%;">ภาคเรียนที่ 1</th>
              <th colspan="3" style="width:17%;">ภาคเรียนที่ 2</th>
              <th colspan="3" style="width:18%;">สรุปผลทั้งปี</th>
              <th rowspan="2" style="width:10%;">${isSecondary ? 'หน่วยกิต' : 'ชม./ปี'}</th>
            </tr>
            <tr>
              <th>เต็ม</th>
              <th>ได้</th>
              <th>ระดับ</th>
              <th>เต็ม</th>
              <th>ได้</th>
              <th>ระดับ</th>
              <th>เต็ม</th>
              <th>ได้</th>
              <th>ระดับ</th>
            </tr>
          </thead>
          <tbody>
            ${metrics.rows
              .map(
                (r) => `
              <tr>
                <td class="c">${esc(r.subject_code)}</td>
                <td class="l" style="padding-left:4pt;word-break:break-word;">${esc(r.subject_name)}</td>
                <td class="c">${r.full_score || 100}</td>
                <td class="c">${r.term1_score !== null && r.term1_score !== undefined ? r.term1_score : '-'}</td>
                <td class="c">${formatGradeDisplay(r.g1)}</td>
                <td class="c">${r.full_score || 100}</td>
                <td class="c">${r.term2_score !== null && r.term2_score !== undefined ? r.term2_score : '-'}</td>
                <td class="c">${formatGradeDisplay(r.g2)}</td>
                <td class="c">${r.full_score || 100}</td>
                <td class="c">${r.yearScore !== null ? r.yearScore : '-'}</td>
                <td class="c">${formatGradeDisplay(r.gYear)}</td>
                <td class="c">${isSecondary ? r.credits : r.hours_per_year}</td>
              </tr>
            `
              )
              .join('')}
            <tr style="background:#f8fafc;">
              <td colspan="2" class="r b">เกรดเฉลี่ย ภาคเรียนที่ 1</td>
              <td colspan="3" class="c b" style="font-size:${basePt}pt;">${metrics.gpaTerm1.toFixed(2)}</td>
              <td colspan="3" class="r b">เกรดเฉลี่ยทั้งปี</td>
              <td colspan="3" class="c b" style="font-size:${basePt}pt;">${metrics.gpaYearly.toFixed(2)}</td>
              <td class="c b">${isSecondary ? metrics.totalCredits : metrics.totalHoursYear}</td>
            </tr>
          </tbody>
        </table>

        <!-- 2. ATTENDANCE SUMMARY -->
        <table style="margin-top:5pt;">
          <tr>
            <th style="width:24%;">เวลาเรียนภาคเรียนที่ ${esc(card.semester)}</th>
            <td class="c" style="width:14%;">${totalDays} วัน</td>
            <th style="width:24%;">นักเรียนมาเรียนรวม</th>
            <td class="c" style="width:14%;">${attDays} วัน</td>
            <th style="width:14%;">คิดเป็นร้อยละ</th>
            <td class="c" style="width:10%;">${attPct}%</td>
          </tr>
        </table>

        <!-- 3. READING/THINKING/WRITING & DESIRABLE CHARACTERISTICS -->
        <table style="margin-top:5pt;">
          <thead>
            <tr>
              <th style="width:43%;">รายการประเมินตามหลักสูตรแกนกลางฯ</th>
              <th style="width:19%;">ผลประเมิน ภาคเรียนที่ 1</th>
              <th style="width:19%;">ผลประเมิน ภาคเรียนที่ 2</th>
              <th style="width:19%;">สรุปผลการประเมิน</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>ผลประเมินการอ่าน คิดวิเคราะห์ และเขียนสื่อความ</td>
              <td class="c">${esc(card.rtw_term1)}</td>
              <td class="c">${esc(card.rtw_term2)}</td>
              <td class="c">${esc(card.rtw_summary)}</td>
            </tr>
            <tr>
              <td>ผลประเมินคุณลักษณะอันพึงประสงค์ 8 ประการ</td>
              <td class="c">${esc(card.traits_term1)}</td>
              <td class="c">${esc(card.traits_term2)}</td>
              <td class="c">${esc(card.traits_summary)}</td>
            </tr>
          </tbody>
        </table>

        <!-- 4. LEARNER DEVELOPMENT ACTIVITIES (Exact 3 OBEC Activities) -->
        <table style="margin-top:5pt;">
          <thead>
            <tr>
              <th rowspan="2" style="width:52%;">กิจกรรมพัฒนาผู้เรียน</th>
              <th colspan="2" style="width:24%;">ผลการประเมิน ภาคเรียนที่ 1</th>
              <th colspan="2" style="width:24%;">ผลการประเมิน ภาคเรียนที่ 2</th>
            </tr>
            <tr>
              <th>ผ่าน</th>
              <th>ไม่ผ่าน</th>
              <th>ผ่าน</th>
              <th>ไม่ผ่าน</th>
            </tr>
          </thead>
          <tbody>
            ${card.activities
              .map(
                (act) => `
              <tr>
                <td>${esc(act.title)} (${esc(act.hours_label)})</td>
                <td class="c">${act.term1_pass ? '✓' : ''}</td>
                <td class="c">${!act.term1_pass ? '✓' : ''}</td>
                <td class="c">${act.term2_pass ? '✓' : ''}</td>
                <td class="c">${!act.term2_pass ? '✓' : ''}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>

        <!-- OPTIONAL TEACHER COMMENT -->
        ${
          hf.teacher_comment?.trim()
            ? `<div class="comment-box"><span class="b">ความเห็นและข้อเสนอแนะครูประจำชั้น:</span> ${esc(hf.teacher_comment)}</div>`
            : ''
        }
      </div>

      <!-- FOOTER & OFFICIAL SIGNATURES (Editable before printing) -->
      <div style="margin-top:4pt;">
        <table class="sig-table">
          <tr>
            <td style="width:${hasReporter2 || hasRegistrar ? '25%' : '48%'};">
              <span class="b">ผู้รายงานข้อมูล</span><br/>
              ลงชื่อ ......................................<br/>
              (${esc(hf.reporter1_name || '......................................')})<br/>
              ${esc(hf.reporter1_title || 'ครูประจำชั้น')}
            </td>
            ${
              hasReporter2
                ? `
              <td style="width:25%;">
                <span class="b">ผู้รายงานข้อมูลร่วม</span><br/>
                ลงชื่อ ......................................<br/>
                (${esc(hf.reporter2_name)})<br/>
                ${esc(hf.reporter2_title || 'ครูประจำชั้น')}
              </td>
            `
                : ''
            }
            ${
              hasRegistrar
                ? `
              <td style="width:25%;">
                <span class="b">ผู้ตรวจสอบข้อมูล</span><br/>
                ลงชื่อ ......................................<br/>
                (${esc(hf.registrar_name)})<br/>
                ${esc(hf.registrar_title || 'นายทะเบียน')}
              </td>
            `
                : ''
            }
            <td style="width:${hasReporter2 || hasRegistrar ? '25%' : '52%'};">
              <span class="b">ผู้รับรองข้อมูล</span><br/>
              ลงชื่อ ......................................<br/>
              (${esc(hf.certifier_name || '......................................')})<br/>
              ${esc(hf.certifier_title || 'ผู้อำนวยการโรงเรียนบ้านหาดเค็ด')}
            </td>
          </tr>
        </table>

        ${
          hf.show_parent_ack
            ? `
          <div style="border-top:0.8pt dashed #666;margin-top:4pt;padding-top:3pt;font-size:${Math.max(12.5, basePt - 2.5)}pt;">
            <span class="b">ส่วนรับทราบของผู้ปกครอง:</span> ข้าพเจ้าได้รับทราบผลการเรียนของนักเรียนเรียบร้อยแล้ว &nbsp; ลงชื่อ .............................................. ผู้ปกครอง &nbsp; วันที่ ......../............/..........
          </div>
        `
            : ''
        }

        ${
          hf.footer_note?.trim()
            ? `<p class="tiny c" style="color:#555;margin-top:2pt;">${esc(hf.footer_note)}</p>`
            : ''
        }
      </div>
    `;

    return options?.forWord
      ? `${idx > 0 ? '<div class="pagebreak"></div>' : ''}${inner}`
      : `<section class="a4-page school-report-a4" data-orientation="portrait" data-page-index="${idx + 1}">${inner}</section>`;
  });

  const docTitle =
    cards.length === 1
      ? `รายงานผลการเรียน_${cards[0].student_full_name}_${cards[0].grade_level}`
      : `รายงานผลการเรียนทั้งชั้น_${cards[0]?.grade_level || ''}_${cards[0]?.room_number || ''}`;

  return `<!DOCTYPE html>
<html ${wordNs} lang="th">
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)}</title>
  ${
    options?.forWord
      ? '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->'
      : ''
  }
  ${styles}
</head>
<body data-orientation="portrait" data-page-count="${cards.length}">
  <div class="WordSection1">
    ${pagesHtml.join('\n')}
  </div>
</body>
</html>`;
}
