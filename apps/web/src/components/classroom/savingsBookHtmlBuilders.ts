import { resolveObecAcademicYearFromMonthKey } from '@obec/shared';
import {
  buildA4AutoFitScript,
  OFFICIAL_TH_SARABUN_FONT_CSS,
} from '../../lib/pdfGenerator';
import { renderInlineSpiderSvg } from '../../pages/PublicSharedSavingsInfographicPage';

export interface BookCoverOptions {
  theme: 'obec_pp5' | 'royal_gold' | 'emerald_school' | 'sunset_modern' | 'indigo_obec';
  titleTh: string;
  subtitleTh: string;
  academicYearLabel: string;
  showAutoStrengths: boolean;
  showKpiBadges: boolean;
  advisorNote: string;
}

export interface BookMonthSliceDto {
  month_key: string;
  beYear: number;
  month: number;
  daysInMonth: number;
  classCarryForward: number;
  classMonthTotal: number;
  classCumulativeTotal: number;
  rows: Array<{
    student_id: string;
    student_number: number;
    student_code: string;
    full_name: string;
    daily: Record<number, number>;
    month_total: number;
    cumulative_total: number;
  }>;
}

const COLOR_COVER_THEMES: Record<
  Exclude<BookCoverOptions['theme'], 'obec_pp5'>,
  { bg: string; accent: string; border: string; pill: string }
> = {
  emerald_school: {
    bg: 'linear-gradient(135deg, #064e3b 0%, #047857 48%, #0f766e 100%)',
    accent: '#fde68a',
    border: '#10b981',
    pill: 'rgba(255,255,255,0.16)',
  },
  royal_gold: {
    bg: 'linear-gradient(135deg, #451a03 0%, #92400e 50%, #b45309 100%)',
    accent: '#fef08a',
    border: '#f59e0b',
    pill: 'rgba(255,255,255,0.16)',
  },
  indigo_obec: {
    bg: 'linear-gradient(135deg, #1e1b4b 0%, #3730a3 50%, #1d4ed8 100%)',
    accent: '#fde047',
    border: '#6366f1',
    pill: 'rgba(255,255,255,0.16)',
  },
  sunset_modern: {
    bg: 'linear-gradient(135deg, #9a3412 0%, #ea580c 48%, #e11d48 100%)',
    accent: '#fef9c3',
    border: '#fb923c',
    pill: 'rgba(255,255,255,0.18)',
  },
};

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n: number): string {
  if (!n) return '-';
  return Number.isInteger(n)
    ? n.toLocaleString('th-TH')
    : n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtZero(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString('th-TH')
    : n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function monthObecMeta(mk: string) {
  return resolveObecAcademicYearFromMonthKey(mk);
}

interface SavingsStudentAnalysisRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  depositDays: number;
  monthsActive: number;
  rangeDeposit: number;
  cumulativeTotal: number;
  consistencyPct: number;
  tier: 'EXCELLENT' | 'GOOD' | 'SUPPORT';
  tierLabelTh: string;
  vsMeanText: string;
  guidanceTh: string;
}

function computeSavingsStudentAnalysis(months: BookMonthSliceDto[]): {
  rows: SavingsStudentAnalysisRow[];
  meanRangeDeposit: number;
  excellentCount: number;
  goodCount: number;
  supportCount: number;
  totalActiveSavingDays: number;
} {
  const byStudent = new Map<
    string,
    {
      student_id: string;
      student_number: number;
      student_code: string;
      full_name: string;
      depositDays: number;
      monthsActive: number;
      rangeDeposit: number;
      cumulativeTotal: number;
    }
  >();

  let totalClassActiveDays = 0;
  for (const mo of months) {
    const daysWithAnyDeposit = new Set<number>();
    for (const st of mo.rows || []) {
      const prev = byStudent.get(st.student_id) || {
        student_id: st.student_id,
        student_number: st.student_number,
        student_code: st.student_code || '',
        full_name: st.full_name,
        depositDays: 0,
        monthsActive: 0,
        rangeDeposit: 0,
        cumulativeTotal: 0,
      };
      let stuMonthDays = 0;
      for (const [dKey, val] of Object.entries(st.daily || {})) {
        if (Number(val) > 0) {
          stuMonthDays += 1;
          daysWithAnyDeposit.add(Number(dKey));
        }
      }
      prev.depositDays += stuMonthDays;
      if (st.month_total > 0) prev.monthsActive += 1;
      prev.rangeDeposit += Number(st.month_total || 0);
      prev.cumulativeTotal = Math.max(prev.cumulativeTotal, Number(st.cumulative_total || 0));
      byStudent.set(st.student_id, prev);
    }
    totalClassActiveDays += daysWithAnyDeposit.size;
  }

  const list = Array.from(byStudent.values()).sort((a, b) => a.student_number - b.student_number);
  const count = list.length;
  const meanRangeDeposit =
    count > 0 ? list.reduce((acc, r) => acc + r.rangeDeposit, 0) / count : 0;
  const denomDays = Math.max(1, totalClassActiveDays);

  let excellentCount = 0;
  let goodCount = 0;
  let supportCount = 0;

  const analyzed: SavingsStudentAnalysisRow[] = list.map((s) => {
    const consistencyPct =
      totalClassActiveDays > 0
        ? Math.min(100, Math.round((s.depositDays / denomDays) * 100))
        : s.rangeDeposit > 0
        ? 100
        : 0;
    const diff = s.rangeDeposit - meanRangeDeposit;
    const vsMeanText =
      meanRangeDeposit === 0
        ? 'รอเริ่มบันทึก'
        : diff > 0.5
        ? `สูงกว่าเฉลี่ย (+${fmtZero(Math.round(diff))})`
        : diff < -0.5
        ? `ต่ำกว่าเฉลี่ย (${fmtZero(Math.round(diff))})`
        : 'เท่ากับค่าเฉลี่ย';

    let tier: 'EXCELLENT' | 'GOOD' | 'SUPPORT';
    let tierLabelTh: string;
    let guidanceTh: string;

    if (s.rangeDeposit > 0 && (consistencyPct >= 60 || s.rangeDeposit >= meanRangeDeposit)) {
      tier = 'EXCELLENT';
      tierLabelTh = 'ดีเยี่ยม (วินัยเด่น)';
      excellentCount += 1;
      guidanceTh = 'ชื่นชมเสริมแรง ยกย่องเป็นแบบอย่างนักออมประจำชั้น และส่งเสริมการตั้งเป้าหมายการออมระยะยาว';
    } else if (s.rangeDeposit > 0) {
      tier = 'GOOD';
      tierLabelTh = 'ดี / ปานกลาง';
      goodCount += 1;
      guidanceTh = 'กระตุ้นให้ออมอย่างสม่ำเสมอทุกสัปดาห์ตามกำลังทรัพย์ และบันทึกบัญชีรายรับ-รายจ่ายอย่างต่อเนื่อง';
    } else {
      tier = 'SUPPORT';
      tierLabelTh = 'ควรส่งเสริม';
      supportCount += 1;
      guidanceTh = 'พูดคุยสร้างแรงจูงใจรายบุคคล ประสานผู้ปกครองส่งเสริมการออมวันละเล็กน้อยตามหลักเศรษฐกิจพอเพียง';
    }

    return {
      ...s,
      consistencyPct,
      tier,
      tierLabelTh,
      vsMeanText,
      guidanceTh,
    };
  });

  return {
    rows: analyzed,
    meanRangeDeposit,
    excellentCount,
    goodCount,
    supportCount,
    totalActiveSavingDays: totalClassActiveDays,
  };
}

/**
 * 1. FULL BOUND BOOK A4 LANDSCAPE — MODELED ON OFFICIAL OBEC ปพ.5 BOOK ARCHITECTURE
 *  - Page 1: ปกแบบ ปพ.5 มาตรฐานราชการ (Default: กรอบเส้นคู่ + ตราสถานศึกษา + ตารางสรุป) หรือปกสี
 *  - Page 2: คำชี้แจงการใช้เอกสาร เกณฑ์วิเคราะห์วินัยการออม และตารางสรุปรายเดือน (ตามปีการศึกษา สพฐ.)
 *  - Pages 3..N: ตารางบันทึกการออมรายเดือน 1–31 (หัวกระดาษยึดปีการศึกษา สพฐ. 100%)
 *  - Optional Final Page(s): แบบวิเคราะห์ผู้เรียนด้านการออมทรัพย์รายบุคคลและภาพรวมชั้นเรียน (A4 แนวนอน)
 */
export function buildSavingsFullBoundBookA4Html(params: {
  schoolName: string;
  affiliation: string;
  gradeLabel: string;
  termRangeLabel: string;
  cover: BookCoverOptions;
  logoUrl?: string;
  includeStudentAnalysis?: boolean;
  homeroomTeachers: Array<{ fullName: string; position: string }>;
  directorName?: string;
  directorPosition?: string;
  showDirectorSign?: boolean;
  reportDateThai?: string;
  showReportDate?: boolean;
  customHeaderText?: string;
  customFooterText?: string;
  months: BookMonthSliceDto[];
  studentCount: number;
  participationPct: number;
  grandRangeDeposit: number;
  cumulativeEndTotal: number;
  autoStrengths: string[];
  qrDataUrl?: string;
  forWord?: boolean;
}): string {
  const {
    schoolName,
    affiliation,
    gradeLabel,
    termRangeLabel,
    cover,
    logoUrl = '',
    includeStudentAnalysis = true,
    homeroomTeachers,
    directorName = '',
    directorPosition = 'ผู้อำนวยการสถานศึกษา',
    showDirectorSign = true,
    reportDateThai = '',
    showReportDate = true,
    customHeaderText = '',
    customFooterText = '',
    months,
    studentCount,
    participationPct,
    grandRangeDeposit,
    cumulativeEndTotal,
    autoStrengths,
    qrDataUrl,
    forWord = false,
  } = params;

  const isPp5Official = cover.theme === 'obec_pp5';
  const colorTh =
    cover.theme !== 'obec_pp5'
      ? COLOR_COVER_THEMES[cover.theme] || COLOR_COVER_THEMES.emerald_school
      : COLOR_COVER_THEMES.emerald_school;

  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const teacherNames =
    homeroomTeachers
      .map((t) => t.fullName.trim())
      .filter(Boolean)
      .join(' · ') || '(...................................................)';

  const days31 = Array.from({ length: 31 }, (_, i) => i + 1);
  const sigParts = (
    homeroomTeachers.length > 0
      ? homeroomTeachers
      : [{ fullName: '', position: 'ครูประจำชั้น' }]
  ).map(
    (t) => `<div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="b">${t.fullName.trim() ? `(${esc(t.fullName.trim())})` : '(...................................................)'}</div>
      <div>${esc(t.position || 'ครูประจำชั้น')}</div>
      ${showReportDate && reportDateThai ? `<div style="font-size:12pt;color:#334155;">วันที่ ${esc(reportDateThai)}</div>` : ''}
    </div>`
  );
  if (showDirectorSign) {
    sigParts.push(`<div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="b">${directorName.trim() ? `(${esc(directorName.trim())})` : '(...................................................)'}</div>
      <div>${esc(directorPosition || 'ผู้อำนวยการสถานศึกษา')}</div>
      ${showReportDate && reportDateThai ? `<div style="font-size:12pt;color:#334155;">วันที่ ${esc(reportDateThai)}</div>` : ''}
    </div>`);
  }
  const sigBlocksHtml = sigParts.join('');

  // Pre-compute Student Analysis chunks so totalPages is exact
  const analysis = computeSavingsStudentAnalysis(months);
  const analysisChunkSize = 14;
  const analysisChunks: SavingsStudentAnalysisRow[][] = [];
  if (includeStudentAnalysis) {
    if (analysis.rows.length === 0) {
      analysisChunks.push([]);
    } else {
      for (let i = 0; i < analysis.rows.length; i += analysisChunkSize) {
        analysisChunks.push(analysis.rows.slice(i, i + analysisChunkSize));
      }
    }
  }

  const totalPages = 2 + months.length + analysisChunks.length; // Cover + Guide/Summary + Monthly Ledgers + Analysis

  // PAGE 1: COVER (OFFICIAL ปพ.5 DOUBLE-BORDER STYLE OR COLOR THEME)
  const coverPageHtml = isPp5Official
    ? `<div class="a4-page pp5-cover-page" data-orientation="landscape">
        <div class="pp5-cover-box">
          <div>
            <p class="c" style="font-size:13.5pt;margin:0;">ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑ · งานธุรการชั้นเรียนและระบบดูแลช่วยเหลือนักเรียน</p>
            <div class="pp5-logo-box">
              ${
                logoUrl
                  ? `<img src="${esc(logoUrl)}" crossorigin="anonymous" alt="ตราสถานศึกษา" style="max-width:68pt;max-height:68pt;object-fit:contain;" />`
                  : 'ตราสถานศึกษา<br/>(ประทับ/วางโลโก้)'
              }
            </div>
            <p class="c b" style="font-size:24pt;margin:4pt 0 1pt;line-height:1.15;">${esc(cover.titleTh || 'แบบบันทึกการออมทรัพย์นักเรียน')}</p>
            <p class="c b" style="font-size:15.5pt;margin:0 0 8pt;">(${esc(cover.subtitleTh || 'เอกสารธุรการชั้นเรียน · โครงการธนาคารโรงเรียน สพฐ.')})</p>
            <p class="c" style="font-size:16pt;margin:3pt 0;">ระดับชั้น <b>${esc(gradeLabel)}</b> &nbsp;&nbsp;ช่วงเวลา <b>${esc(termRangeLabel)}</b></p>
            <p class="c" style="font-size:16pt;margin:3pt 0;"><b>${esc(cover.academicYearLabel)}</b> (นับปีการศึกษาตามหลักสูตรแกนกลาง สพฐ. พ.ค. – เม.ย.)</p>
            <p class="c" style="font-size:15.5pt;margin:3pt 0;">ครูประจำชั้น <b>${esc(teacherNames)}</b>${directorName.trim() ? ` &nbsp;·&nbsp; ${esc(directorPosition || 'ผู้อำนวยการสถานศึกษา')} <b>${esc(directorName.trim())}</b>` : ''}</p>
            <p class="c b" style="font-size:16.5pt;margin:8pt 0 1pt;">${esc(schoolName)}</p>
            <p class="c" style="font-size:14pt;margin:0 0 8pt;">สำนักงานเขตพื้นที่การศึกษา/สังกัด ${esc(affiliation)}</p>

            ${
              cover.showKpiBadges
                ? `<table class="pp5-summary-tbl" style="width:84%;margin:4pt auto 0;">
                    <thead>
                      <tr>
                        <th>จำนวนนักเรียนทั้งหมด</th>
                        <th>อัตราการมีส่วนร่วมออม</th>
                        <th>ยอดฝากรวมช่วงนี้</th>
                        <th>ยอดเงินออมสะสมสุทธิ</th>
                        <th>จำนวนเดือน / หน้า</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td class="c b">${studentCount} คน</td>
                        <td class="c b">${participationPct}%</td>
                        <td class="c b">${fmtZero(grandRangeDeposit)} บาท</td>
                        <td class="c b">${fmtZero(cumulativeEndTotal)} บาท</td>
                        <td class="c b">${months.length} เดือน (${totalPages} หน้า)</td>
                      </tr>
                    </tbody>
                  </table>`
                : ''
            }
          </div>

          <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12pt;border-top:0.8pt solid #94a3b8;padding-top:5pt;margin-top:6pt;">
            <div style="text-align:left;font-size:12pt;color:#334155;line-height:1.3;">
              <div>เอกสารงานธุรการชั้นเรียนรูปแบบมาตรฐาน ปพ.5 · จัดทำด้วยระบบสารสนเทศ KRUPOCK.COM ${esc(schoolName)}</div>
              ${cover.advisorNote ? `<div>หมายเหตุ: ${esc(cover.advisorNote)}</div>` : ''}
              ${showReportDate && reportDateThai ? `<div>วันที่จัดทำรูปเล่ม: <b>${esc(reportDateThai)}</b></div>` : ''}
            </div>
            ${qrDataUrl ? `<img src="${qrDataUrl}" style="width:44pt;height:44pt;border:0.6pt solid #cbd5e1;padding:2pt;background:#fff;" />` : ''}
          </div>
        </div>
      </div>`
    : `<div class="a4-page cover-page" data-orientation="landscape">
        <div class="cover-frame">
          <div class="cover-top">
            <span class="badge">🏦 โครงการธนาคารโรงเรียน · รูปเล่มมาตรฐาน ปพ.5 สพฐ.</span>
            <span class="badge">${esc(cover.academicYearLabel)} · รวม ${totalPages} หน้า</span>
          </div>
          <div class="cover-center">
            <div class="cover-school">${esc(schoolName)} · สังกัด${esc(affiliation)}</div>
            <div class="cover-title">${esc(cover.titleTh)}</div>
            <div class="cover-sub">${esc(cover.subtitleTh)}</div>
            <div class="cover-meta-pill">ระดับชั้น ${esc(gradeLabel)} &nbsp;|&nbsp; ${esc(termRangeLabel)} (${months.length} เดือน)</div>
            ${
              cover.showKpiBadges
                ? `<div class="kpi-grid">
                    <div class="kpi"><div class="kpi-l">จำนวนนักเรียน</div><div class="kpi-v">${studentCount} คน</div></div>
                    <div class="kpi"><div class="kpi-l">การมีส่วนร่วมออม</div><div class="kpi-v">${participationPct}%</div></div>
                    <div class="kpi"><div class="kpi-l">ยอดฝากรวมช่วงนี้</div><div class="kpi-v">${fmtZero(grandRangeDeposit)} ฿</div></div>
                    <div class="kpi"><div class="kpi-l">ยอดสะสมสุทธิ</div><div class="kpi-v">${fmtZero(cumulativeEndTotal)} ฿</div></div>
                  </div>`
                : ''
            }
            ${
              cover.showAutoStrengths && autoStrengths.length > 0
                ? `<div class="strength-box">
                    <div class="strength-title">★ จุดเด่นจากการวิเคราะห์ฐานข้อมูลออมทรัพย์</div>
                    <div class="strength-grid">
                      ${autoStrengths.slice(0, 4).map((s) => `<div>✓ ${esc(s)}</div>`).join('')}
                    </div>
                  </div>`
                : ''
            }
          </div>
          <div class="cover-bottom">
            <div>
              <div><b>ครูประจำชั้น:</b> ${esc(teacherNames)}</div>
              ${directorName.trim() ? `<div><b>${esc(directorPosition || 'ผู้อำนวยการสถานศึกษา')}:</b> ${esc(directorName.trim())}</div>` : ''}
              <div style="font-size:13pt;opacity:0.9;">${esc(cover.academicYearLabel)} ${cover.advisorNote ? `· ${esc(cover.advisorNote)}` : ''}</div>
            </div>
            <div style="display:flex;align-items:center;gap:10pt;">
              <div style="text-align:right;font-size:12.5pt;opacity:0.9;">
                ${showReportDate && reportDateThai ? `<div><b>วันที่ออกรายงาน:</b> ${esc(reportDateThai)}</div>` : ''}
                <div>${esc(customFooterText.trim() || `เอกสารอิเล็กทรอนิกส์พร้อมพิมพ์ · รวม ${totalPages} หน้า`)}</div>
              </div>
              ${qrDataUrl ? `<img src="${qrDataUrl}" style="width:52pt;height:52pt;background:#fff;padding:2.5pt;border-radius:6pt;" />` : ''}
            </div>
          </div>
        </div>
      </div>`;

  // PAGE 2: คำชี้แจงการใช้เอกสาร & สรุปยอดรายเดือน (สไตล์ ปพ.5 หน้า 2)
  const monthSummaryRowsHtml = months
    .map((mo, i) => {
      const ob = monthObecMeta(mo.month_key);
      const activeCnt = (mo.rows || []).filter((r) => r.month_total > 0).length;
      const pct = mo.rows.length > 0 ? Math.round((activeCnt / mo.rows.length) * 100) : 0;
      return `<tr>
        <td class="c">${i + 1}</td>
        <td class="l" style="padding-left:6pt;">${esc(ob.monthName)} พ.ศ. ${esc(ob.calendarBeYear)}</td>
        <td class="c">ภาคเรียนที่ ${esc(ob.semester)} / ${esc(ob.academicYear)}</td>
        <td class="c">${activeCnt}/${mo.rows.length} คน (${pct}%)</td>
        <td class="r" style="padding-right:6pt;">${fmtZero(mo.classCarryForward)}</td>
        <td class="r b" style="padding-right:6pt;">${fmtZero(mo.classMonthTotal)}</td>
        <td class="r b" style="padding-right:6pt;">${fmtZero(mo.classCumulativeTotal)}</td>
      </tr>`;
    })
    .join('');

  const guidePageHtml = `<div class="a4-page ledger-page" data-orientation="landscape">
    <div>
      <div class="lhdr" style="margin-bottom:6pt;">
        <div class="lh1">คำชี้แจงการใช้เอกสาร และสรุปผลการออมทรัพย์ประจำเดือน</div>
        <div class="lh2">${esc(schoolName)} สังกัด${esc(affiliation)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>
      </div>

      <div style="font-size:14.5pt;line-height:1.35;margin-bottom:7pt;">
        <div><b>๑. วัตถุประสงค์ของเอกสาร:</b> ใช้บันทึกการออมทรัพย์รายวันของนักเรียนเป็นรายบุคคล เพื่อปลูกฝังนิสัยรักการออม วินัยทางการเงิน และการดำรงชีวิตตามหลักปรัชญาของเศรษฐกิจพอเพียง ตามมาตรฐานงานธุรการชั้นเรียน สพฐ.</div>
        <div><b>๒. การนับปีการศึกษา (ตามระเบียบ สพฐ.):</b> ภาคเรียนที่ ๑ (พฤษภาคม – ตุลาคม) และภาคเรียนที่ ๒ (พฤศจิกายน – เมษายน ของปี พ.ศ. ถัดไป โดยเดือนมกราคม – เมษายน ยังนับอยู่ในปีการศึกษาเดิม)</div>
        <div><b>๓. เกณฑ์การวิเคราะห์ผู้เรียนด้านวินัยการออม (3 ระดับ):</b></div>
      </div>

      <table class="pp5-summary-tbl" style="margin-bottom:8pt;">
        <thead>
          <tr>
            <th style="width:20%;">ระดับวินัยการออม</th>
            <th style="width:32%;">เกณฑ์การจำแนกกลุ่มผู้เรียน</th>
            <th style="width:48%;">แนวทางการส่งเสริมและพัฒนาผู้เรียน</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="c b">ดีเยี่ยม (วินัยเด่น)</td>
            <td class="l" style="padding-left:6pt;">ออมสม่ำเสมอ ≥ ร้อยละ ๖๐ ของวันรับฝาก หรือมียอดฝาก ≥ ค่าเฉลี่ยห้อง</td>
            <td class="l" style="padding-left:6pt;">ยกย่องชมเชย เป็นแบบอย่างนักออมประจำชั้น และส่งเสริมการตั้งเป้าหมายออมระยะยาว</td>
          </tr>
          <tr>
            <td class="c b">ดี / ปานกลาง</td>
            <td class="l" style="padding-left:6pt;">มีส่วนร่วมออมเงินอย่างต่อเนื่องแต่น้อยกว่าเกณฑ์ดีเยี่ยม</td>
            <td class="l" style="padding-left:6pt;">กระตุ้นเตือนอย่างสร้างสรรค์ ฝึกทำบัญชีรายรับ-รายจ่าย และเพิ่มความสม่ำเสมอ</td>
          </tr>
          <tr>
            <td class="c b">ควรส่งเสริม</td>
            <td class="l" style="padding-left:6pt;">ยังไม่มียอดฝากในช่วงเวลาที่ประเมิน หรือขาดฝากต่อเนื่อง</td>
            <td class="l" style="padding-left:6pt;">พูดคุยให้กำลังใจรายบุคคล และประสานผู้ปกครองร่วมส่งเสริมการออมตามกำลังทรัพย์</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size:15pt;font-weight:700;margin-bottom:3pt;">๔. ตารางสรุปยอดการออมทรัพย์รายเดือนตลอดช่วงเวลาในรูปเล่ม (${months.length} เดือน)</div>
      <table class="pp5-summary-tbl">
        <thead>
          <tr>
            <th style="width:6%;">ที่</th>
            <th style="width:21%;">ประจำเดือน</th>
            <th style="width:18%;">ภาคเรียน / ปีการศึกษา สพฐ.</th>
            <th style="width:16%;">นักเรียนร่วมออม</th>
            <th style="width:13%;">ยอดยกมา (บาท)</th>
            <th style="width:13%;">ยอดฝากเดือนนี้ (บาท)</th>
            <th style="width:13%;">ยอดสะสมสุทธิ (บาท)</th>
          </tr>
        </thead>
        <tbody>${monthSummaryRowsHtml}</tbody>
      </table>
    </div>

    <div class="page-footer-bar">
      <span>${esc(customFooterText.trim() || `${schoolName} · รูปเล่มมาตรฐาน ปพ.5 งานธนาคารโรงเรียน สพฐ.`)}</span>
      <span>${showReportDate && reportDateThai ? `วันที่ออกรายงาน: ${esc(reportDateThai)} · ` : ''}หน้า 2/${totalPages}</span>
    </div>
  </div>`;

  // PAGES 3..N: MONTHLY 1-31 LEDGER SHEETS (WITH TRUE OBEC ACADEMIC YEAR!)
  const monthPagesHtml = months
    .map((mo, pIdx) => {
      const ob = monthObecMeta(mo.month_key);
      const pageNum = 3 + pIdx;
      const targetRows = Math.max(16, mo.rows.length);
      const rowH = targetRows <= 16 ? 23 : targetRows <= 22 ? 19.5 : 16.5;
      const bodyPt = targetRows <= 18 ? 13.5 : 11.5;
      const rowsHtml = Array.from({ length: targetRows }, (_, i) => {
        const st = mo.rows[i];
        if (!st) {
          return `<tr style="height:${rowH}px;"><td></td><td></td>${days31.map(() => '<td></td>').join('')}<td></td></tr>`;
        }
        return `<tr style="height:${rowH}px;">
          <td class="c">${st.student_number}</td>
          <td class="l nm">${esc(st.full_name)}</td>
          ${days31.map((d) => `<td class="c dtd">${st.daily[d] ? fmt(st.daily[d]) : ''}</td>`).join('')}
          <td class="r nt">${st.month_total > 0 ? `รวม ${fmt(st.month_total)}` : ''}</td>
        </tr>`;
      }).join('');

      return `<div class="a4-page ledger-page" data-orientation="landscape">
        <div>
          <div class="lhdr">
            <div class="lh1">${esc(customHeaderText.trim() || 'แบบบันทึกการออมทรัพย์')}</div>
            <div class="lh2">${esc(schoolName)} สังกัด${esc(affiliation)}</div>
            <div class="lh3">
              <b>ภาคเรียนที่</b><span class="dot" style="min-width:28pt;">${esc(ob.semester)}</span>
              &nbsp;<b>ปีการศึกษา</b><span class="dot">${esc(ob.academicYear)}</span>
              &nbsp;&nbsp;<b>ชั้น</b><span class="dot" style="min-width:95pt;">${esc(gradeLabel)}</span>
              <span style="float:right;font-size:11.5pt;color:#475569;">หน้า ${pageNum}/${totalPages}</span>
            </div>
          </div>
          <table class="grid" style="font-size:${bodyPt}pt;">
            <thead>
              <tr>
                <th rowspan="2" style="width:3%;">ที่</th>
                <th rowspan="2" style="width:18.5%;">ชื่อ - สกุล</th>
                <th colspan="31" style="font-size:14pt;">ประจำเดือน<span class="dot" style="min-width:140pt;">${esc(ob.monthName)} พ.ศ. ${esc(ob.calendarBeYear)}</span></th>
                <th rowspan="2" style="width:11.8%;">หมายเหตุ</th>
              </tr>
              <tr>${days31.map((d) => `<th class="dth">${d}</th>`).join('')}</tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div>
          <div class="sig-row" style="justify-content:${sigParts.length > 1 ? 'space-around' : 'flex-end'};">${sigBlocksHtml}</div>
          <div class="page-footer-bar">
            <span>${esc(customFooterText.trim() || `${schoolName} · โครงการธนาคารโรงเรียน`)}</span>
            <span>${showReportDate && reportDateThai ? `วันที่ออกรายงาน: ${esc(reportDateThai)} · ` : ''}หน้า ${pageNum}/${totalPages}</span>
          </div>
        </div>
      </div>`;
    })
    .join('');

  // OPTIONAL FINAL PAGE(S): STUDENT ANALYSIS APPENDIX (A4 LANDSCAPE TH SARABUN NEW)
  const analysisPagesHtml = analysisChunks
    .map((chunk, cIdx) => {
      const pageNum = 3 + months.length + cIdx;
      const isFirst = cIdx === 0;
      const isLast = cIdx === analysisChunks.length - 1;
      const totalAnalyzed = Math.max(1, analysis.rows.length);

      const rowsHtml =
        chunk.length === 0
          ? `<tr><td colspan="7" class="c" style="padding:10pt;">ยังไม่มีรายชื่อนักเรียนในระดับชั้นนี้</td></tr>`
          : chunk
              .map(
                (st) => `<tr>
                  <td class="c">${st.student_number}</td>
                  <td class="l nm">${esc(st.full_name)}</td>
                  <td class="c">${st.depositDays} วัน (${st.consistencyPct}%)</td>
                  <td class="r" style="padding-right:5pt;">${fmtZero(st.rangeDeposit)}</td>
                  <td class="r b" style="padding-right:5pt;">${fmtZero(st.cumulativeTotal)}</td>
                  <td class="c b">${esc(st.tierLabelTh)}<div style="font-size:10.5pt;font-weight:400;color:#475569;">${esc(st.vsMeanText)}</div></td>
                  <td class="l" style="padding-left:5pt;font-size:12pt;">${esc(st.guidanceTh)}</td>
                </tr>`
              )
              .join('');

      return `<div class="a4-page ledger-page" data-orientation="landscape">
        <div>
          <div class="lhdr" style="margin-bottom:4pt;">
            <div class="lh1">ภาคผนวก: แบบวิเคราะห์ผู้เรียนด้านการออมทรัพย์รายบุคคลและภาพรวมชั้นเรียน${analysisChunks.length > 1 ? ` (แผ่นที่ ${cIdx + 1}/${analysisChunks.length})` : ''}</div>
            <div class="lh2">${esc(schoolName)} สังกัด${esc(affiliation)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>
          </div>

          ${
            isFirst
              ? `<div class="ana-kpi-grid">
                  <div class="ana-kpi"><div class="ana-kpi-l">นักเรียนที่วิเคราะห์</div><div class="ana-kpi-v">${analysis.rows.length} คน</div><div class="ana-kpi-s">เฉลี่ย ${fmtZero(Math.round(analysis.meanRangeDeposit))} บาท/คน</div></div>
                  <div class="ana-kpi"><div class="ana-kpi-l">กลุ่มดีเยี่ยม (วินัยเด่น)</div><div class="ana-kpi-v" style="color:#065f46;">${analysis.excellentCount} คน (${Math.round((analysis.excellentCount / totalAnalyzed) * 100)}%)</div><div class="ana-kpi-s">ออมสม่ำเสมอ / สูงกว่าเกณฑ์</div></div>
                  <div class="ana-kpi"><div class="ana-kpi-l">กลุ่มดี / ปานกลาง</div><div class="ana-kpi-v" style="color:#0369a1;">${analysis.goodCount} คน (${Math.round((analysis.goodCount / totalAnalyzed) * 100)}%)</div><div class="ana-kpi-s">พัฒนาความสม่ำเสมอต่อเนื่อง</div></div>
                  <div class="ana-kpi"><div class="ana-kpi-l">กลุ่มควรส่งเสริม</div><div class="ana-kpi-v" style="color:#b45309;">${analysis.supportCount} คน (${Math.round((analysis.supportCount / totalAnalyzed) * 100)}%)</div><div class="ana-kpi-s">ติดตามสร้างแรงจูงใจรายบุคคล</div></div>
                </div>`
              : ''
          }

          <table class="pp5-summary-tbl" style="margin-top:4pt;">
            <thead>
              <tr>
                <th style="width:4.5%;">ที่</th>
                <th style="width:19%;">ชื่อ - สกุล</th>
                <th style="width:11%;">ความสม่ำเสมอ</th>
                <th style="width:9.5%;">ฝากช่วงนี้ (฿)</th>
                <th style="width:10.5%;">สะสมสุทธิ (฿)</th>
                <th style="width:15.5%;">ผลการวิเคราะห์กลุ่ม</th>
                <th style="width:30%;">แนวทางพัฒนาและส่งเสริมผู้เรียนรายบุคคล</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div>
          ${
            isLast
              ? `<div class="sig-row" style="justify-content:${sigParts.length > 1 ? 'space-around' : 'flex-end'};">${sigBlocksHtml}</div>`
              : ''
          }
          <div class="page-footer-bar">
            <span>${esc(customFooterText.trim() || `${schoolName} · แบบวิเคราะห์ผู้เรียนด้านการออมทรัพย์ (มาตรฐาน ปพ.5 สพฐ.)`)}</span>
            <span>${showReportDate && reportDateThai ? `วันที่ออกรายงาน: ${esc(reportDateThai)} · ` : ''}หน้า ${pageNum}/${totalPages}</span>
          </div>
        </div>
      </div>`;
    })
    .join('');

  return `<!DOCTYPE html><html lang="th" ${wordNs}><head><meta charset="utf-8"/>
  <title>${esc(cover.titleTh)} ชั้น ${esc(gradeLabel)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 0; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.9cm 1cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body { font-family: "TH Sarabun New","TH SarabunPSK",sans-serif; font-size: 16pt; margin: 0; padding: ${forWord ? '0' : '12px'}; background: ${forWord ? '#fff' : '#cbd5e1'}; color: #0f172a; }
    .a4-page {
      width: ${forWord ? '100%' : '297mm'}; height: ${forWord ? 'auto' : '210mm'}; margin: 0 auto 14px; background: #fff;
      box-shadow: ${forWord ? 'none' : '0 10px 30px rgba(15,23,42,0.22)'}; page-break-after: always; overflow: hidden;
    }
    .a4-page:last-child { page-break-after: auto; }
    .b { font-weight: 700; } .c { text-align: center; } .l { text-align: left; } .r { text-align: right; }
    /* Official Pp.5 Double-Border Cover */
    .pp5-cover-page { padding: 10mm 12mm; color: #111; }
    .pp5-cover-box {
      border: 2.4pt double #222; padding: 12pt 22pt; height: 100%;
      display: flex; flex-direction: column; justify-content: space-between; text-align: center;
    }
    .pp5-logo-box {
      border: 1.1pt dashed #64748b; width: 72pt; height: 72pt; margin: 5pt auto 6pt;
      display: flex; align-items: center; justify-content: center; font-size: 11pt; color: #64748b;
    }
    table.pp5-summary-tbl { width: 100%; border-collapse: collapse; }
    table.pp5-summary-tbl th, table.pp5-summary-tbl td {
      border: 0.8pt solid #222; padding: 2.5pt 4pt; font-size: 13pt; line-height: 1.18; vertical-align: middle;
    }
    table.pp5-summary-tbl thead th { background: #efefef; font-weight: 700; text-align: center; }
    /* Optional Color Cover Page */
    .cover-page {
      background: ${colorTh.bg}; color: #fff; padding: 13mm 15mm;
      display: flex; flex-direction: column; justify-content: space-between; position: relative;
    }
    .cover-frame {
      border: 2.5pt solid ${colorTh.accent}; border-radius: 14pt; padding: 11mm 14mm;
      height: 100%; display: flex; flex-direction: column; justify-content: space-between;
      background: rgba(0,0,0,0.12);
    }
    .cover-top { display: flex; justify-content: space-between; align-items: center; }
    .badge { background: ${colorTh.pill}; border: 1pt solid rgba(255,255,255,0.35); border-radius: 999px; padding: 3pt 12pt; font-size: 14pt; font-weight: 700; }
    .cover-center { text-align: center; }
    .cover-school { font-size: 20pt; font-weight: 700; color: ${colorTh.accent}; letter-spacing: 0.3pt; }
    .cover-title { font-size: 36pt; font-weight: 800; line-height: 1.1; margin: 4pt 0; text-shadow: 0 3px 12px rgba(0,0,0,0.3); }
    .cover-sub { font-size: 18pt; opacity: 0.94; margin: 2pt 0 8pt; }
    .cover-meta-pill {
      display: inline-block; background: #fff; color: #0f172a; font-weight: 800;
      font-size: 18pt; padding: 4pt 22pt; border-radius: 999px; box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin-top: 10pt; }
    .kpi { background: rgba(255,255,255,0.14); border: 1pt solid rgba(255,255,255,0.28); border-radius: 10pt; padding: 6pt 8pt; text-align: center; }
    .kpi-l { font-size: 12.5pt; opacity: 0.9; }
    .kpi-v { font-size: 21pt; font-weight: 800; color: ${colorTh.accent}; line-height: 1.1; }
    .strength-box {
      background: rgba(255,255,255,0.94); color: #0f172a; border-radius: 10pt;
      padding: 7pt 12pt; margin-top: 8pt; text-align: left;
    }
    .strength-title { font-size: 13.5pt; font-weight: 800; color: #065f46; margin-bottom: 2pt; }
    .strength-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 14pt; font-size: 12.5pt; font-weight: 600; }
    .cover-bottom { display: flex; justify-content: space-between; align-items: flex-end; font-size: 14.5pt; border-top: 1pt solid rgba(255,255,255,0.3); padding-top: 7pt; }
    /* Ledger & Analysis Pages */
    .ledger-page { padding: 7.5mm 10mm 6.5mm 10mm; display: flex; flex-direction: column; justify-content: space-between; color: #000; }
    .lhdr { text-align: center; line-height: 1.22; margin-bottom: 4pt; }
    .lh1 { font-size: 18pt; font-weight: 700; }
    .lh2 { font-size: 16pt; font-weight: 700; }
    .lh3 { font-size: 15pt; }
    .dot { display: inline-block; border-bottom: 1px dotted #000; padding: 0 10pt; font-weight: 700; }
    table.grid { width: 100%; border-collapse: collapse; table-layout: fixed; border: 1.1pt solid #000; }
    table.grid th, table.grid td { border: 0.7pt solid #000; padding: 1pt; font-size: 13.5pt; line-height: 1.08; vertical-align: middle; }
    table.grid thead th { background: #f8fafc; font-weight: 700; text-align: center; }
    .dth { width: 2.15%; font-size: 11.5pt !important; font-weight: 600; text-align: center; }
    .dtd { font-size: 11.5pt !important; font-weight: 600; }
    .nm { padding-left: 4pt !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nt { padding-right: 4pt !important; font-size: 10.5pt !important; white-space: nowrap; }
    .ana-kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7pt; margin-bottom: 4pt; }
    .ana-kpi { border: 0.9pt solid #334155; border-radius: 6pt; padding: 4pt 7pt; text-align: center; background: #f8fafc; }
    .ana-kpi-l { font-size: 12pt; font-weight: 700; color: #334155; }
    .ana-kpi-v { font-size: 17pt; font-weight: 700; line-height: 1.1; }
    .ana-kpi-s { font-size: 11pt; color: #475569; }
    .sig-row { margin-top: 8pt; display: flex; gap: 22pt; padding: 0 18mm 2mm 18mm; }
    .sig-box { text-align: center; font-size: 14pt; line-height: 1.3; min-width: 185pt; }
    .page-footer-bar {
      display: flex; justify-content: space-between; font-size: 11pt; color: #64748b;
      border-top: 0.5pt solid #cbd5e1; padding-top: 2pt; margin-top: 3pt;
    }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { margin: 0 !important; box-shadow: none !important; }
    }
  </style></head>
  <body data-orientation="landscape">
    <div class="${forWord ? 'WordSection1' : ''}">
      ${coverPageHtml}
      ${guidePageHtml}
      ${monthPagesHtml}
      ${analysisPagesHtml}
    </div>
  </body></html>`;
}

/**
 * 2. SCHOOL & LEVEL-GROUP COMPARISON OVERVIEW REPORT (A4 LANDSCAPE 297×210mm · AUTO-FIT)
 */
export function buildSavingsComparisonOverviewA4LandscapeHtml(params: {
  schoolName: string;
  affiliation: string;
  termRangeLabel: string;
  reportCode: string;
  officerName: string;
  directorName?: string;
  summary: {
    studentCount: number;
    activeSaversCount: number;
    participationPct: number;
    monthTotal: number;
    cumulativeTotal: number;
    avgPerStudent: number;
  };
  auditStats: {
    isBalanced: boolean;
    meanMonthly: number;
    stdMonthly: number;
    medianMonthly: number;
    missingAllCount: number;
    highSpikeCount: number;
    lowFreqCount: number;
    normalCount: number;
  };
  levelLeaderboards: Array<{
    labelTh: string;
    student_count: number;
    active_savers: number;
    month_total: number;
    cumulative_total: number;
    avg_per_student: number;
  }>;
  gradeComparison: Array<{
    grade_level: string;
    student_count: number;
    month_total: number;
    cumulative_total: number;
    participation_pct: number;
  }>;
  spiderAxes: Array<{ axis: string; highGroup: number; averageAll: number; lowRiskGroup: number }>;
}): string {
  const {
    schoolName,
    affiliation,
    termRangeLabel,
    reportCode,
    officerName,
    directorName,
    summary,
    auditStats,
    levelLeaderboards,
    gradeComparison,
    spiderAxes,
  } = params;

  const dirLine = directorName?.trim()
    ? `(${esc(directorName.trim())})`
    : '(...........................................)';

  return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>
  <title>รายงานเปรียบเทียบการออมเงินภาพรวม ${esc(termRangeLabel)}</title>
  <style>
    ${OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    body { font-family: "TH Sarabun New","TH SarabunPSK",sans-serif; margin: 0; padding: 10px; background: #cbd5e1; color: #0f172a; font-size: 14pt; }
    .a4-page { width: 297mm; height: 210mm; margin: 0 auto; background: #fff; padding: 6.5mm 8.5mm; box-shadow: 0 8px 28px rgba(0,0,0,0.18); overflow: hidden; }
    .a4-fit-content { min-height: 100%; display: flex; flex-direction: column; justify-content: space-between; }
    .hdr { text-align: center; border-bottom: 1.5pt solid #0f172a; padding-bottom: 3pt; }
    .h1 { font-size: 17.5pt; font-weight: 800; line-height: 1.15; }
    .h2 { font-size: 14pt; font-weight: 700; color: #334155; }
    .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6pt; margin: 5pt 0; }
    .kpi { border: 0.8pt solid #cbd5e1; border-radius: 6pt; padding: 3.5pt 6pt; text-align: center; background: #f8fafc; }
    .kpi-v { font-size: 16pt; font-weight: 800; color: #065f46; line-height: 1.05; }
    .kpi-l { font-size: 11pt; color: #475569; font-weight: 700; }
    .cols { display: grid; grid-template-columns: 1.15fr 1.25fr 0.85fr; gap: 8pt; align-items: start; }
    h3 { font-size: 13.5pt; font-weight: 800; margin: 0 0 3pt; color: #1e293b; background: #e2e8f0; padding: 2pt 6pt; border-radius: 4pt; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 0.7pt solid #334155; padding: 1.8pt 4pt; font-size: 11.5pt; line-height: 1.1; }
    th { background: #f1f5f9; font-weight: 700; text-align: center; }
    .c { text-align: center; } .r { text-align: right; } .b { font-weight: 700; }
    .audit-box { border: 0.9pt solid #059669; background: #ecfdf5; border-radius: 6pt; padding: 4.5pt 7pt; font-size: 11.2pt; margin-top: 5pt; line-height: 1.22; }
    .sigs { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; font-size: 12.8pt; margin-top: 5pt; }
    @media print { body { background: #fff !important; padding: 0 !important; } .a4-page { box-shadow: none !important; margin: 0 !important; } }
  </style></head>
  <body data-orientation="landscape">
    <div class="a4-page" data-orientation="landscape" data-auto-fit="true">
      <div class="a4-fit-content">
        <div>
          <div class="hdr">
            <div class="h1">รายงานเปรียบเทียบผลการออมทรัพย์นักเรียน ระดับช่วงชั้น ระดับชั้น และภาพรวมทั้งโรงเรียน</div>
            <div class="h2">${esc(schoolName)} · สังกัด${esc(affiliation)} · ${esc(termRangeLabel)} · เลขที่เอกสาร ${esc(reportCode)}</div>
          </div>

          <div class="kpis">
            <div class="kpi"><div class="kpi-l">นักเรียนทั้งหมด</div><div class="kpi-v">${summary.studentCount} คน</div></div>
            <div class="kpi"><div class="kpi-l">มีส่วนร่วมออมเงิน</div><div class="kpi-v">${summary.participationPct}% (${summary.activeSaversCount} คน)</div></div>
            <div class="kpi"><div class="kpi-l">ยอดฝากประจำเดือน</div><div class="kpi-v">${fmtZero(summary.monthTotal)} ฿</div></div>
            <div class="kpi"><div class="kpi-l">ยอดสะสมสุทธิรวม</div><div class="kpi-v">${fmtZero(summary.cumulativeTotal)} ฿</div></div>
            <div class="kpi"><div class="kpi-l">เฉลี่ยต่อคน / กระทบยอด</div><div class="kpi-v">${summary.avgPerStudent} ฿ · ${auditStats.isBalanced ? '✓ 100%' : '!'}</div></div>
          </div>

          <div class="cols">
            <div>
              <h3>1. เปรียบเทียบระดับช่วงชั้น (4 ช่วงชั้น)</h3>
              <table>
                <thead><tr><th>ช่วงชั้น</th><th>นร.</th><th>ฝาก</th><th>เดือนนี้ (฿)</th><th>สะสม (฿)</th><th>เฉลี่ย</th></tr></thead>
                <tbody>
                  ${levelLeaderboards
                    .map(
                      (l) => `<tr>
                      <td class="b">${esc(l.labelTh)}</td>
                      <td class="c">${l.student_count}</td>
                      <td class="c">${l.active_savers}</td>
                      <td class="r b">${fmt(l.month_total)}</td>
                      <td class="r">${fmt(l.cumulative_total)}</td>
                      <td class="r">${l.avg_per_student}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>

              <div class="audit-box">
                <div class="b" style="color:#065f46;font-size:12pt;">สรุปผลออดิททางการเงิน (Financial Audit)</div>
                <div>• กระทบยอดรายคน = รายวัน: <b>${auditStats.isBalanced ? 'ลงตัว 100% (ผลต่าง 0.00 ฿)' : 'พบผลต่าง'}</b></div>
                <div>• ค่าเฉลี่ยห้อง (Mean): <b>${auditStats.meanMonthly} ฿</b> (SD ±${auditStats.stdMonthly}) · Median: <b>${auditStats.medianMonthly} ฿</b></div>
                <div>• ออมปกติสม่ำเสมอ: <b>${auditStats.normalCount} คน</b></div>
                <div>• ขาดฝากตลอดเดือน: <b style="color:#be123c;">${auditStats.missingAllCount} คน</b> · ขาดฝากบ่อย: <b style="color:#b45309;">${auditStats.lowFreqCount} คน</b></div>
                <div>• ฝากสูงผิดปกติ (Outlier): <b style="color:#6d28d9;">${auditStats.highSpikeCount} รายการ</b></div>
              </div>
            </div>

            <div>
              <h3>2. เปรียบเทียบรายชั้นทั้งโรงเรียน (อ.3 – ม.3)</h3>
              <table>
                <thead><tr><th>ชั้น</th><th>นร.</th><th>ร่วมออม (%)</th><th>ยอดเดือนนี้ (฿)</th><th>ยอดสะสมสุทธิ (฿)</th><th>เฉลี่ย/คน</th></tr></thead>
                <tbody>
                  ${gradeComparison
                    .map(
                      (g) => `<tr>
                      <td class="c b">${esc(g.grade_level)}</td>
                      <td class="c">${g.student_count}</td>
                      <td class="c">${g.participation_pct}%</td>
                      <td class="r b">${fmt(g.month_total)}</td>
                      <td class="r">${fmt(g.cumulative_total)}</td>
                      <td class="r">${g.student_count > 0 ? (g.month_total / g.student_count).toFixed(1) : '0'}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>

            <div style="text-align:center;">
              <h3>3. Spider Web 6 มิติ</h3>
              <div style="border:0.7pt solid #cbd5e1;border-radius:6pt;padding:4pt;">
                ${renderInlineSpiderSvg(spiderAxes, 195)}
                <div style="font-size:10pt;font-weight:700;">
                  <span style="color:#059669;">● ฝากเยอะ</span> &nbsp;
                  <span style="color:#d97706;">● เฉลี่ย</span> &nbsp;
                  <span style="color:#e11d48;">● ฝากน้อย/เสี่ยง</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="sigs">
          <div>ลงชื่อ ...........................................<br/>(${esc(officerName)})<br/>ผู้จัดทำรายงาน / ครูผู้รับผิดชอบ</div>
          <div>ลงชื่อ ...........................................<br/>(...........................................)<br/>เจ้าหน้าที่การเงิน / ธนาคารโรงเรียน</div>
          <div>ลงชื่อ ...........................................<br/>${dirLine}<br/>ผู้อำนวยการ${esc(schoolName)}</div>
        </div>
      </div>
    </div>
    ${buildA4AutoFitScript()}
  </body></html>`;
}

/**
 * 3. INFOGRAPHIC OVERVIEW REPORT — A4 PORTRAIT (210×297mm) + SPIDER WEB + QR CODE + AUTO-FIT
 */
export function buildSavingsPortraitInfographicA4Html(params: {
  schoolName: string;
  affiliation: string;
  scopeTitle: string;
  termRangeLabel: string;
  reportCode: string;
  officerName: string;
  summary: {
    studentCount: number;
    activeSaversCount: number;
    participationPct: number;
    monthTotal: number;
    cumulativeTotal: number;
    avgPerStudent: number;
  };
  isBalanced: boolean;
  missingAllCount: number;
  highSpikeCount: number;
  lowFreqCount: number;
  top3: Array<{ full_name: string; grade_level: string; month_total: number; cumulative_total: number }>;
  levelComparison: Array<{ labelTh: string; student_count: number; month_total: number; cumulative_total: number; avg_per_student: number }>;
  spiderAxes: Array<{ axis: string; highGroup: number; averageAll: number; lowRiskGroup: number }>;
  autoStrengths: string[];
  qrDataUrl?: string;
}): string {
  const {
    schoolName,
    affiliation,
    scopeTitle,
    termRangeLabel,
    reportCode,
    officerName,
    summary,
    isBalanced,
    missingAllCount,
    highSpikeCount,
    lowFreqCount,
    top3,
    levelComparison,
    spiderAxes,
    autoStrengths,
    qrDataUrl,
  } = params;

  const maxLvl = Math.max(1, ...levelComparison.map((l) => l.month_total));

  return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>
  <title>อินโฟกราฟิกสรุปการออมเงิน A4 แนวตั้ง (${esc(reportCode)})</title>
  <style>
    ${OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; }
    body { font-family: "TH Sarabun New","TH SarabunPSK",sans-serif; font-size: 15pt; margin: 0; padding: 12px; background: #cbd5e1; color: #0f172a; }
    .a4-page {
      width: 210mm; height: 297mm; margin: 0 auto; background: #ffffff;
      box-shadow: 0 12px 34px rgba(15,23,42,0.22); overflow: hidden;
    }
    .a4-fit-content {
      min-height: 297mm;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .hero {
      background: linear-gradient(135deg, #059669 0%, #0d9488 45%, #4f46e5 100%);
      color: #fff; padding: 8mm 10mm 7mm;
    }
    .hero-top { display: flex; justify-content: space-between; font-size: 12.5pt; font-weight: 700; opacity: 0.92; }
    .hero h1 { font-size: 23pt; font-weight: 800; margin: 2pt 0 1pt; line-height: 1.1; }
    .hero p { font-size: 13.5pt; margin: 0; opacity: 0.94; }
    .body { padding: 5.5mm 9.5mm; flex: 1; display: flex; flex-direction: column; gap: 4mm; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6pt; }
    .kpi { border-radius: 10pt; padding: 5pt 6pt; text-align: center; color: #fff; }
    .kpi-v { font-size: 18.5pt; font-weight: 800; line-height: 1.05; }
    .kpi-l { font-size: 11pt; font-weight: 700; opacity: 0.92; }
    .mid { display: grid; grid-template-columns: 1fr 1fr; gap: 7pt; align-items: stretch; }
    .card { border: 1pt solid #e2e8f0; border-radius: 11pt; padding: 6.5pt 9pt; background: #f8fafc; }
    .ctitle { font-size: 13.5pt; font-weight: 800; color: #0f172a; margin-bottom: 3pt; }
    .podium-row { display: flex; justify-content: space-between; align-items: center; background: #fff; border: 0.9pt solid #fcd34d; border-radius: 8pt; padding: 4pt 7pt; margin-bottom: 4pt; }
    .bar-track { height: 8pt; background: #e2e8f0; border-radius: 99px; overflow: hidden; margin-top: 1.5pt; }
    .bar-fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, #10b981, #4f46e5); }
    .audit-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5pt; text-align: center; }
    .apill { border-radius: 8pt; padding: 4pt; font-size: 11.5pt; font-weight: 700; }
    .ftr {
      background: #0f172a; color: #fff; padding: 6mm 10mm;
      display: flex; justify-content: space-between; align-items: center; gap: 10pt;
    }
    @media print { body { background: #fff !important; padding: 0 !important; } .a4-page { margin: 0 !important; box-shadow: none !important; } }
  </style></head>
  <body data-orientation="portrait">
    <div class="a4-page" data-orientation="portrait" data-auto-fit="true">
      <div class="a4-fit-content">
        <div class="hero">
          <div class="hero-top">
            <span>🏦 โครงการธนาคารโรงเรียน · KRUPOCK.COM</span>
            <span style="background:rgba(255,255,255,0.2);padding:1pt 9pt;border-radius:99px;">${esc(reportCode)}</span>
          </div>
          <h1>อินโฟกราฟิกสรุปผลการออมทรัพย์นักเรียน</h1>
          <p>${esc(schoolName)} · ${esc(affiliation)} · ขอบเขต: <b>${esc(scopeTitle)}</b> · ${esc(termRangeLabel)}</p>
        </div>

        <div class="body">
          <div class="kpis">
            <div class="kpi" style="background:linear-gradient(135deg,#059669,#10b981);"><div class="kpi-l">ยอดสะสมสุทธิ</div><div class="kpi-v">${fmtZero(summary.cumulativeTotal)} ฿</div></div>
            <div class="kpi" style="background:linear-gradient(135deg,#d97706,#f59e0b);"><div class="kpi-l">ยอดฝากประจำงวด</div><div class="kpi-v">${fmtZero(summary.monthTotal)} ฿</div></div>
            <div class="kpi" style="background:linear-gradient(135deg,#4f46e5,#7c3aed);"><div class="kpi-l">การมีส่วนร่วม</div><div class="kpi-v">${summary.participationPct}%</div></div>
            <div class="kpi" style="background:linear-gradient(135deg,#0284c7,#0ea5e9);"><div class="kpi-l">เฉลี่ยต่อคน</div><div class="kpi-v">${summary.avgPerStudent} ฿</div></div>
          </div>

          <div class="mid">
            <div class="card" style="text-align:center;">
              <div class="ctitle">🕸️ Spider Web พฤติกรรมการออม 6 มิติ</div>
              ${renderInlineSpiderSvg(spiderAxes, 200)}
              <div style="font-size:10pt;font-weight:700;">
                <span style="color:#059669;">● กลุ่มฝากเยอะ</span> &nbsp;
                <span style="color:#d97706;">● ค่าเฉลี่ย</span> &nbsp;
                <span style="color:#e11d48;">● กลุ่มฝากน้อย/เสี่ยง</span>
              </div>
            </div>

            <div class="card" style="background:#fffbeb;border-color:#fde68a;">
              <div class="ctitle" style="color:#92400e;">🏆 3 อันดับนักออมดีเด่น</div>
              ${top3
                .slice(0, 3)
                .map(
                  (t, i) => `<div class="podium-row">
                    <div>
                      <div style="font-weight:800;font-size:13pt;">${i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} ${esc(t.full_name)}</div>
                      <div style="font-size:10.5pt;color:#64748b;">ชั้น ${esc(t.grade_level)}</div>
                    </div>
                    <div style="text-align:right;">
                      <div style="font-weight:800;font-size:14.5pt;color:#047857;">${fmtZero(t.month_total)} ฿</div>
                      <div style="font-size:9.8pt;color:#64748b;">สะสม ${fmtZero(t.cumulative_total)} ฿</div>
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div class="card">
            <div class="ctitle">📊 เปรียบเทียบยอดเงินออมแยกตามระดับช่วงชั้น</div>
            ${levelComparison
              .map(
                (l) => `<div style="margin-bottom:4pt;">
                  <div style="display:flex;justify-content:space-between;font-size:12pt;font-weight:700;">
                    <span>${esc(l.labelTh)} (${l.student_count} คน · เฉลี่ย ${l.avg_per_student} ฿/คน)</span>
                    <span style="color:#047857;">${fmtZero(l.month_total)} ฿ (สะสม ${fmtZero(l.cumulative_total)} ฿)</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8, Math.round((l.month_total / maxLvl) * 100))}%;"></div></div>
                </div>`
              )
              .join('')}
          </div>

          <div class="audit-strip">
            <div class="apill" style="background:#ecfdf5;color:#065f46;border:1pt solid #6ee7b7;">กระทบยอดบัญชี<br/><span style="font-size:14pt;">${isBalanced ? '✓ ลงตัว 100%' : 'รอตรวจ'}</span></div>
            <div class="apill" style="background:#fff1f2;color:#9f1239;border:1pt solid #fda4af;">ขาดฝากตลอดเดือน<br/><span style="font-size:14pt;">${missingAllCount} คน</span></div>
            <div class="apill" style="background:#f5f3ff;color:#5b21b6;border:1pt solid #c4b5fd;">ฝากสูงผิดปกติ (Outlier)<br/><span style="font-size:14pt;">${highSpikeCount} รายการ</span></div>
            <div class="apill" style="background:#fffbeb;color:#92400e;border:1pt solid #fcd34d;">ขาดฝากบ่อย (&lt;50%)<br/><span style="font-size:14pt;">${lowFreqCount} คน</span></div>
          </div>

          <div class="card" style="background:#ecfdf5;border-color:#a7f3d0;">
            <div class="ctitle" style="color:#065f46;">✨ จุดเด่นและข้อสรุปจากการวิเคราะห์ฐานข้อมูล</div>
            ${autoStrengths
              .slice(0, 4)
              .map((s) => `<div style="font-size:12pt;font-weight:700;color:#064e3b;margin-bottom:1.5pt;">✓ ${esc(s)}</div>`)
              .join('')}
          </div>
        </div>

        <div class="ftr">
          <div style="font-size:12pt;line-height:1.3;">
            <div style="font-weight:800;font-size:13.5pt;color:#fde047;">${esc(schoolName)} · Smart School Bank</div>
            <div>จัดทำโดย: ${esc(officerName)} · ข้อมูล ณ ${new Date().toLocaleDateString('th-TH')}</div>
            <div style="font-size:10.5pt;opacity:0.82;">สแกน QR Code ด้านขวาเพื่อดูรายงานออนไลน์และแชร์ผ่าน LINE / Facebook ได้ทันที</div>
          </div>
          ${
            qrDataUrl
              ? `<div style="text-align:center;background:#fff;padding:3.5pt;border-radius:8pt;">
                  <img src="${qrDataUrl}" style="width:56pt;height:56pt;display:block;" />
                  <div style="font-size:8pt;font-weight:800;color:#0f172a;">SCAN TO SHARE</div>
                </div>`
              : ''
          }
        </div>
      </div>
    </div>
    ${buildA4AutoFitScript()}
  </body></html>`;
}
