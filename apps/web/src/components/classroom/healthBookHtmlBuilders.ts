import { THAI_MONTHS } from './HomeroomSetupBar';
import { OFFICIAL_TH_SARABUN_FONT_CSS } from '../../lib/pdfGenerator';
import {
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

export type HealthBookActivity = 'milk' | 'brushing';
export type HealthCoverThemeKey = 'emerald_school' | 'sky_dental' | 'royal_gold' | 'indigo_obec';

export interface HealthBookMonthSliceDto {
  month_key: string;
  beYear: number;
  month: number;
  daysInMonth: number;
  savedDaysCount: number;
  compliancePct: number;
  rows: Array<{
    student_id: string;
    student_number: number;
    student_code: string;
    full_name: string;
    daily: Record<number, string>;
    doneDays: number;
    recordedDays: number;
    pct: number;
  }>;
}

export interface HealthCriteriaAnalysisDto {
  activity: HealthBookActivity;
  gradeLevel: string;
  roomNumber: string;
  totalStudents: number;
  totalActiveDays: number;
  overallCompliancePct: number;
  activityTargetPct: number;
  activityEvaluationCode: 'EXCELLENT' | 'PASS' | 'IMPROVE';
  activityEvaluationLevelTh: string;
  perfect100StudentsCount: number;
  measuredCount: number;
  meetsMophCount: number;
  meetsMophPct: number;
  bmiNormalPct: number;
  heightGoodPct: number;
  avgBmi: number;
  thinCount: number;
  obeseCount: number;
  shortCount: number;
  wfhDistribution: Array<{ label: string; count: number; pct: number }>;
  hfaDistribution: Array<{ label: string; count: number; pct: number }>;
  attentionStudents: Array<{
    student_id: string;
    student_number: number;
    full_name: string;
    activity_pct: number;
    wfh_status: string;
    hfa_status: string;
    bmi: number | null;
    reason: string;
    recommendation: string;
  }>;
  autoStrengths: string[];
  recommendationsTh: string[];
}

const HEALTH_COVER_THEMES: Record<
  HealthCoverThemeKey,
  { bg: string; accent: string; pill: string; headingColor: string }
> = {
  emerald_school: {
    bg: 'linear-gradient(135deg, #064e3b 0%, #047857 48%, #0f766e 100%)',
    accent: '#fde68a',
    pill: 'rgba(255,255,255,0.16)',
    headingColor: '#065f46',
  },
  sky_dental: {
    bg: 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 50%, #0891b2 100%)',
    accent: '#fef08a',
    pill: 'rgba(255,255,255,0.18)',
    headingColor: '#075985',
  },
  royal_gold: {
    bg: 'linear-gradient(135deg, #451a03 0%, #92400e 50%, #b45309 100%)',
    accent: '#fef08a',
    pill: 'rgba(255,255,255,0.16)',
    headingColor: '#92400e',
  },
  indigo_obec: {
    bg: 'linear-gradient(135deg, #1e1b4b 0%, #3730a3 50%, #1d4ed8 100%)',
    accent: '#fde047',
    pill: 'rgba(255,255,255,0.16)',
    headingColor: '#3730a3',
  },
};

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function monthNameOf(mk: string): { monthName: string; beYear: string } {
  const m = /^(\d{4})-(\d{2})$/.exec((mk || '').trim());
  const beYear = m ? m[1] : '2569';
  const found = m ? THAI_MONTHS.find((x) => x.num === m[2]) : null;
  return { monthName: found?.label || mk, beYear };
}

function symbolForActivityCell(activity: HealthBookActivity, status: string): { text: string; cls: string } {
  if (!status) return { text: '', cls: '' };
  if (activity === 'milk') {
    if (status === 'DRANK_FULL') return { text: '✓', cls: 'sym-ok' };
    if (status === 'DRANK_PARTIAL') return { text: '½', cls: 'sym-half' };
    if (status === 'NOT_DRANK') return { text: '✗', cls: 'sym-no' };
    if (status === 'ABSENT') return { text: 'ข', cls: 'sym-abs' };
    return { text: '', cls: '' };
  }
  if (status === 'BRUSHED') return { text: '✓', cls: 'sym-ok' };
  if (status === 'NOT_BRUSHED') return { text: '✗', cls: 'sym-no' };
  if (status === 'ABSENT') return { text: 'ข', cls: 'sym-abs' };
  return { text: '', cls: '' };
}

function buildSignatoriesRowHtml(tpl: ReportTemplateConfig, extraCoTeachers: Array<{ fullName: string; position: string }>) {
  const effectiveDate = resolveEffectiveReportDateThai(tpl);
  const teacherList =
    tpl.teacherName.trim()
      ? [{ fullName: tpl.teacherName.trim(), position: tpl.teacherPosition.trim() || 'ครูประจำชั้น' }]
      : extraCoTeachers.length > 0
      ? extraCoTeachers
      : [{ fullName: '', position: tpl.teacherPosition.trim() || 'ครูประจำชั้น' }];

  const teacherBlocks = teacherList.map(
    (t) => `<div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="sig-name">${t.fullName ? `(${esc(t.fullName)})` : '(...................................................)'}</div>
      <div class="sig-role">${esc(t.position || 'ครูประจำชั้น')}</div>
      ${tpl.showReportDate ? `<div class="sig-date">วันที่ ${esc(effectiveDate)}</div>` : ''}
    </div>`
  );

  if (tpl.showDirectorSign) {
    teacherBlocks.push(`<div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="sig-name">${tpl.directorName.trim() ? `(${esc(tpl.directorName.trim())})` : '(...................................................)'}</div>
      <div class="sig-role">${esc(tpl.directorPosition.trim() || 'ผู้อำนวยการสถานศึกษา')}</div>
      ${tpl.showReportDate ? `<div class="sig-date">วันที่ ${esc(effectiveDate)}</div>` : ''}
    </div>`);
  }

  return `<div class="sig-row" style="justify-content:${teacherBlocks.length > 1 ? 'space-around' : 'flex-end'};">${teacherBlocks.join('')}</div>`;
}

function buildHealthCriteriaAnalysisPageHtml(params: {
  activity: HealthBookActivity;
  gradeLabel: string;
  termRangeLabel: string;
  analysis: HealthCriteriaAnalysisDto;
  tpl: ReportTemplateConfig;
  homeroomTeachers: Array<{ fullName: string; position: string }>;
  pageNumberLabel: string;
}): string {
  const { activity, gradeLabel, termRangeLabel, analysis, tpl, homeroomTeachers, pageNumberLabel } = params;
  const actLabel = activity === 'milk' ? 'การดื่มนมโรงเรียน' : 'การแปรงฟันหลังอาหารกลางวัน';
  const effectiveDate = resolveEffectiveReportDateThai(tpl);
  const badgeColor =
    analysis.activityEvaluationCode === 'EXCELLENT'
      ? '#065f46'
      : analysis.activityEvaluationCode === 'PASS'
      ? '#0369a1'
      : '#b45309';
  const badgeBg =
    analysis.activityEvaluationCode === 'EXCELLENT'
      ? '#d1fae5'
      : analysis.activityEvaluationCode === 'PASS'
      ? '#e0f2fe'
      : '#fef3c7';

  const wfhRows = analysis.wfhDistribution
    .map(
      (item) => `<div class="bar-item">
        <div class="bar-lbl"><span>${esc(item.label)}</span><b>${item.count} คน (${item.pct}%)</b></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, item.pct)}%;background:${
          item.label === 'สมส่วน' ? '#10b981' : item.label === 'ผอม' || item.label === 'อ้วน' ? '#e11d48' : '#f59e0b'
        };"></div></div>
      </div>`
    )
    .join('');

  const hfaRows = analysis.hfaDistribution
    .map(
      (item) => `<div class="bar-item">
        <div class="bar-lbl"><span>${esc(item.label)}</span><b>${item.count} คน (${item.pct}%)</b></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, item.pct)}%;background:${
          item.label === 'สูงตามเกณฑ์' || item.label === 'ค่อนข้างสูง' || item.label === 'สูง'
            ? '#0284c7'
            : item.label === 'เตี้ย'
            ? '#e11d48'
            : '#f59e0b'
        };"></div></div>
      </div>`
    )
    .join('');

  const attentionRows =
    analysis.attentionStudents.length === 0
      ? `<tr><td colspan="5" class="c" style="padding:8pt;color:#065f46;font-weight:700;">✓ นักเรียนทุกคนในชั้น ${esc(gradeLabel)} ผ่านเกณฑ์มาตรฐานสุขภาพและวินัย${esc(actLabel)}อย่างครบถ้วน</td></tr>`
      : analysis.attentionStudents
          .slice(0, 7)
          .map(
            (st, idx) => `<tr>
              <td class="c">${idx + 1}</td>
              <td class="l nm">${esc(st.full_name)}</td>
              <td class="c"><b>${st.activity_pct}%</b></td>
              <td class="c">${esc(st.wfh_status)} / ${esc(st.hfa_status)}</td>
              <td class="l" style="padding-left:4pt;">${esc(st.recommendation)}</td>
            </tr>`
          )
          .join('');

  return `<div class="a4-page analysis-page" data-orientation="landscape">
    <div>
      ${
        tpl.headerText.trim()
          ? `<div class="custom-hdr-strip"><span>${esc(tpl.headerText.trim())}</span><span>${esc(pageNumberLabel)}</span></div>`
          : ''
      }
      <div class="lhdr" style="margin-bottom:4pt;">
        <div class="lh1">รายงานการวิเคราะห์ผลการปฏิบัติกิจกรรม${esc(actLabel)}ตามเกณฑ์สุขภาพ (กรมอนามัย / สพฐ.)</div>
        <div class="lh2">${esc(tpl.schoolName)} สังกัด${esc(tpl.affiliation)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>
      </div>

      <!-- Summary Verdict Strip -->
      <div class="ana-kpi-row">
        <div class="ana-kpi">
          <div class="ana-kpi-l">อัตราปฏิบัติ${esc(actLabel)}</div>
          <div class="ana-kpi-v" style="color:${badgeColor};">${analysis.overallCompliancePct}%</div>
          <div class="ana-kpi-s">เกณฑ์เป้าหมาย สธ. ≥ ${analysis.activityTargetPct}%</div>
        </div>
        <div class="ana-kpi">
          <div class="ana-kpi-l">ปฏิบัติครบ 100%</div>
          <div class="ana-kpi-v" style="color:#047857;">${analysis.perfect100StudentsCount}/${analysis.totalStudents} คน</div>
          <div class="ana-kpi-s">บันทึกสะสม ${analysis.totalActiveDays} วันทำการ</div>
        </div>
        <div class="ana-kpi">
          <div class="ana-kpi-l">โภชนาการสมส่วน (BMI)</div>
          <div class="ana-kpi-v" style="color:#0369a1;">${analysis.bmiNormalPct}%</div>
          <div class="ana-kpi-s">ชั่ง-วัดแล้ว ${analysis.measuredCount}/${analysis.totalStudents} คน (BMI ${analysis.avgBmi || '-'})</div>
        </div>
        <div class="ana-kpi">
          <div class="ana-kpi-l">ผ่านเกณฑ์ สธ. (สูงดีสมวัย)</div>
          <div class="ana-kpi-v" style="color:#4338ca;">${analysis.meetsMophPct}%</div>
          <div class="ana-kpi-s">สูงตามเกณฑ์ ${analysis.heightGoodPct}% · เฝ้าระวัง ${analysis.attentionStudents.length} คน</div>
        </div>
      </div>

      <div class="verdict-pill" style="background:${badgeBg};color:${badgeColor};border:1pt solid ${badgeColor};">
        ผลการประเมินตามเกณฑ์โรงเรียนส่งเสริมสุขภาพ (กรมอนามัย กระทรวงสาธารณสุข): ${esc(analysis.activityEvaluationLevelTh)}
      </div>

      <!-- 2-Column Criteria Charts + Recommendations -->
      <div class="ana-grid-2">
        <div class="ana-card">
          <div class="ana-card-title">1. เกณฑ์น้ำหนักตามเกณฑ์ส่วนสูง (กรมอนามัย 6 ระดับ)</div>
          <div class="bar-list">${wfhRows}</div>
        </div>
        <div class="ana-card">
          <div class="ana-card-title">2. เกณฑ์ส่วนสูงตามเกณฑ์อายุ (กรมอนามัย 5 ระดับ)</div>
          <div class="bar-list">${hfaRows}</div>
        </div>
      </div>

      <div class="ana-grid-bottom">
        <div class="ana-card">
          <div class="ana-card-title">3. รายชื่อนักเรียนกลุ่มเฝ้าระวังและแผนดูแลรายบุคคล (${analysis.attentionStudents.length} คน)</div>
          <table class="grid" style="margin-top:2pt;">
            <thead>
              <tr>
                <th style="width:6%;">ที่</th>
                <th style="width:24%;">ชื่อ - สกุล</th>
                <th style="width:11%;">กิจกรรม</th>
                <th style="width:21%;">เกณฑ์ สธ. (นน./สส.)</th>
                <th style="width:38%;">แนวทางส่งเสริมและดูแลเชิงรุก</th>
              </tr>
            </thead>
            <tbody>${attentionRows}</tbody>
          </table>
        </div>
        <div class="ana-card">
          <div class="ana-card-title">4. ข้อเสนอแนะเชิงนโยบายตามเกณฑ์สุขภาพ</div>
          <ul class="rec-list">
            ${analysis.recommendationsTh.map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
        </div>
      </div>
    </div>

    <div>
      ${buildSignatoriesRowHtml(tpl, homeroomTeachers)}
      <div class="page-footer-bar">
        <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · ระบบบริหารจัดการงานอนามัยโรงเรียน KRUPOCK.COM`)}</span>
        <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)}` : ''} · ${esc(pageNumberLabel)}</span>
      </div>
    </div>
  </div>`;
}

/**
 * Unified Official A4 Landscape Report & Full Bound Book Builder
 * for BOTH School Milk Drinking & Toothbrushing (using exact same template architecture as Savings Book!)
 */
export function buildHealthActivityBookA4Html(params: {
  activity: HealthBookActivity;
  mode: 'monthly' | 'full_bound_book';
  gradeLabel: string;
  termRangeLabel: string;
  academicYearLabel: string;
  coverTheme: HealthCoverThemeKey;
  showAutoStrengths: boolean;
  includeHealthAnalysis: boolean;
  tpl: ReportTemplateConfig;
  homeroomTeachers: Array<{ fullName: string; position: string }>;
  months: HealthBookMonthSliceDto[];
  overallCompliancePct: number;
  totalActiveDays: number;
  perfect100StudentsCount: number;
  studentCount: number;
  healthAnalysis?: HealthCriteriaAnalysisDto | null;
  forWord?: boolean;
}): string {
  const {
    activity,
    mode,
    gradeLabel,
    termRangeLabel,
    academicYearLabel,
    coverTheme,
    showAutoStrengths,
    includeHealthAnalysis,
    tpl,
    homeroomTeachers,
    months,
    overallCompliancePct,
    totalActiveDays,
    perfect100StudentsCount,
    studentCount,
    healthAnalysis,
    forWord = false,
  } = params;

  const isMilk = activity === 'milk';
  const defaultTitle = isMilk
    ? 'แบบบันทึกการดื่มนมโรงเรียน'
    : 'แบบบันทึกการแปรงฟันหลังอาหารกลางวัน';
  const defaultCoverTitle = isMilk
    ? 'สมุดบันทึกการดื่มนมโรงเรียน'
    : 'สมุดบันทึกการแปรงฟันนักเรียน';
  const defaultCoverSub = isMilk
    ? 'โครงการอาหารเสริม (นม) โรงเรียน · ส่งเสริมภาวะโภชนาการสูงดีสมวัย สพฐ.'
    : 'โครงการส่งเสริมทันตสุขภาพในโรงเรียน · ฝึกวินัยแปรงฟันหลังอาหารกลางวัน สพฐ.';

  const coverTitle = tpl.coverTitle.trim() || defaultCoverTitle;
  const coverSub = tpl.coverSubtitle.trim() || defaultCoverSub;
  const pageHeading = tpl.headerText.trim() || defaultTitle;
  const effectiveDate = resolveEffectiveReportDateThai(tpl);
  const th = HEALTH_COVER_THEMES[coverTheme] || (isMilk ? HEALTH_COVER_THEMES.emerald_school : HEALTH_COVER_THEMES.sky_dental);
  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const days31 = Array.from({ length: 31 }, (_, i) => i + 1);
  const totalPages =
    (mode === 'full_bound_book' ? 1 : 0) +
    months.length +
    (includeHealthAnalysis && healthAnalysis ? 1 : 0);

  const teacherDisplay =
    tpl.teacherName.trim() ||
    homeroomTeachers
      .map((t) => t.fullName.trim())
      .filter(Boolean)
      .join(' · ') ||
    '(...................................................)';

  const coverHtml =
    mode === 'full_bound_book'
      ? `<div class="a4-page cover-page" data-orientation="landscape">
          <div class="cover-frame">
            <div class="cover-top">
              <span class="badge">${isMilk ? '🥛 โครงการอาหารเสริม (นม) โรงเรียน · มาตรฐาน สพฐ.' : '🪥 โครงการส่งเสริมทันตสุขภาพ · มาตรฐานกรมอนามัย / สพฐ.'}</span>
              <span class="badge">ระบบฐานข้อมูล KRUPOCK.COM · ${esc(academicYearLabel)}</span>
            </div>

            <div class="cover-center">
              <div class="cover-school">${esc(tpl.schoolName)} · ${esc(tpl.affiliation)}</div>
              <div class="cover-title">${esc(coverTitle)}</div>
              <div class="cover-sub">${esc(coverSub)}</div>
              <div class="cover-meta-pill">ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>

              <div class="kpi-grid">
                <div class="kpi">
                  <div class="kpi-l">นักเรียนทั้งหมด</div>
                  <div class="kpi-v">${studentCount} คน</div>
                </div>
                <div class="kpi">
                  <div class="kpi-l">${isMilk ? 'อัตราการดื่มนมครบ' : 'อัตราการแปรงฟันครบ'}</div>
                  <div class="kpi-v">${overallCompliancePct}%</div>
                </div>
                <div class="kpi">
                  <div class="kpi-l">ปฏิบัติครบ 100%</div>
                  <div class="kpi-v">${perfect100StudentsCount} คน</div>
                </div>
                <div class="kpi">
                  <div class="kpi-l">รวมจำนวนเดือนในเล่ม</div>
                  <div class="kpi-v">${months.length} เดือน (${totalActiveDays} วัน)</div>
                </div>
              </div>

              ${
                showAutoStrengths && healthAnalysis?.autoStrengths?.length
                  ? `<div class="strength-box">
                      <div class="strength-title" style="color:${th.headingColor};">จุดเด่นผลการดำเนินงานจากฐานข้อมูลจริง</div>
                      <div class="strength-grid">
                        ${healthAnalysis.autoStrengths.map((s) => `<div>• ${esc(s)}</div>`).join('')}
                      </div>
                    </div>`
                  : ''
              }
            </div>

            <div class="cover-bottom">
              <div>
                <div><b>ครูประจำชั้น / ผู้รับผิดชอบ:</b> ${esc(teacherDisplay)}</div>
                ${
                  tpl.directorName.trim()
                    ? `<div><b>ผู้อำนวยการสถานศึกษา:</b> ${esc(tpl.directorName.trim())}</div>`
                    : ''
                }
              </div>
              <div style="text-align:right;">
                ${tpl.showReportDate ? `<div><b>วันที่จัดทำรูปเล่ม:</b> ${esc(effectiveDate)}</div>` : ''}
                <div>${esc(tpl.footerText.trim() || `เอกสารงานอนามัยและโภชนาการ · ${tpl.schoolName}`)}</div>
              </div>
            </div>
          </div>
        </div>`
      : '';

  const monthPagesHtml = months
    .map((mo, idx) => {
      const { monthName, beYear } = monthNameOf(mo.month_key);
      const pageNum = (mode === 'full_bound_book' ? 2 : 1) + idx;
      const targetRows = Math.max(16, mo.rows.length);
      const rowH = targetRows <= 16 ? 23 : targetRows <= 22 ? 19.5 : 16.5;
      const bodyPt = targetRows <= 18 ? 13.5 : 11.5;

      const rowsHtml = Array.from({ length: targetRows }, (_, rIdx) => {
        const st = mo.rows[rIdx];
        if (!st) {
          return `<tr style="height:${rowH}px;">
            <td class="c"></td>
            <td class="l nm"></td>
            ${days31.map(() => `<td class="c dtd"></td>`).join('')}
            <td class="c"></td>
          </tr>`;
        }
        const cells = days31
          .map((d) => {
            const sym = symbolForActivityCell(activity, st.daily[d] || '');
            return `<td class="c dtd ${sym.cls}">${sym.text}</td>`;
          })
          .join('');
        const sumLabel =
          st.recordedDays > 0
            ? `${st.doneDays}/${st.recordedDays} (${Math.round(st.pct)}%)`
            : '';
        return `<tr style="height:${rowH}px;">
          <td class="c">${st.student_number}</td>
          <td class="l nm">${esc(st.full_name)}</td>
          ${cells}
          <td class="c nt">${esc(sumLabel)}</td>
        </tr>`;
      }).join('');

      const legendText = isMilk
        ? 'สัญลักษณ์: ✓ = ดื่มหมด · ½ = ดื่มบางส่วน · ✗ = ไม่ดื่ม/แพ้นม · ข = ขาดเรียน'
        : 'สัญลักษณ์: ✓ = แปรงฟันครบ · ✗ = ไม่ได้แปรงฟัน · ข = ขาดเรียน';

      return `<div class="a4-page ledger-page" data-orientation="landscape">
        <div>
          <div class="lhdr">
            <div class="lh1">${esc(pageHeading)}</div>
            <div class="lh2">${esc(tpl.schoolName)} สังกัด${esc(tpl.affiliation)}</div>
            <div class="lh3">
              <b>ปีการศึกษา</b><span class="dot">${esc(beYear)}</span>
              &nbsp;&nbsp;<b>ชั้น</b><span class="dot" style="min-width:95pt;">${esc(gradeLabel)}</span>
              &nbsp;&nbsp;<b>ผลปฏิบัติเฉลี่ย</b><span class="dot" style="min-width:60pt;">${mo.compliancePct}%</span>
              <span style="float:right;font-size:11.5pt;color:#475569;">หน้า ${pageNum}/${totalPages}</span>
            </div>
          </div>

          <table class="grid" style="font-size:${bodyPt}pt;">
            <thead>
              <tr>
                <th rowspan="2" style="width:3%;">ที่</th>
                <th rowspan="2" style="width:18.5%;">ชื่อ - สกุล</th>
                <th colspan="31" style="font-size:14pt;">
                  ประจำเดือน<span class="dot" style="min-width:130pt;">${esc(monthName)}</span>
                </th>
                <th rowspan="2" style="width:11.8%;">สรุป (วัน / %)</th>
              </tr>
              <tr>${days31.map((d) => `<th class="dth">${d}</th>`).join('')}</tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="legend-strip">
            <span>${legendText}</span>
            <span>บันทึกแล้ว ${mo.savedDaysCount} วันทำการ · ${mo.compliancePct >= 99.9 && mo.savedDaysCount > 0 ? '★ ปฏิบัติครบทุกคน 100%' : `ผ่านเกณฑ์เฉลี่ย ${mo.compliancePct}%`}</span>
          </div>
        </div>

        <div>
          ${buildSignatoriesRowHtml(tpl, homeroomTeachers)}
          <div class="page-footer-bar">
            <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · งานธุรการชั้นเรียนและอนามัยโรงเรียน`)}</span>
            <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)}` : ''} · หน้า ${pageNum}/${totalPages}</span>
          </div>
        </div>
      </div>`;
    })
    .join('');

  const analysisPageHtml =
    includeHealthAnalysis && healthAnalysis
      ? buildHealthCriteriaAnalysisPageHtml({
          activity,
          gradeLabel,
          termRangeLabel,
          analysis: healthAnalysis,
          tpl,
          homeroomTeachers,
          pageNumberLabel: `หน้า ${totalPages}/${totalPages}`,
        })
      : '';

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>${esc(coverTitle)} ชั้น ${esc(gradeLabel)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 0; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.8cm 1cm 0.8cm 1cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
      font-size: 16pt;
      margin: 0;
      padding: ${forWord ? '0' : '12px'};
      background: ${forWord ? '#fff' : '#cbd5e1'};
      color: #0f172a;
    }
    .a4-page {
      width: ${forWord ? '100%' : '297mm'};
      height: ${forWord ? 'auto' : '210mm'};
      margin: 0 auto 14px;
      background: #ffffff;
      box-shadow: ${forWord ? 'none' : '0 10px 30px rgba(15,23,42,0.22)'};
      page-break-after: always;
      overflow: hidden;
    }
    .a4-page:last-child { page-break-after: auto; }
    /* Cover Page */
    .cover-page {
      background: ${th.bg};
      color: #ffffff;
      padding: 13mm 15mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .cover-frame {
      border: 2.5pt solid ${th.accent};
      border-radius: 14pt;
      padding: 11mm 14mm;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: rgba(0,0,0,0.12);
    }
    .cover-top { display: flex; justify-content: space-between; align-items: center; }
    .badge {
      background: ${th.pill};
      border: 1pt solid rgba(255,255,255,0.35);
      border-radius: 999px;
      padding: 3pt 12pt;
      font-size: 14pt;
      font-weight: 700;
    }
    .cover-center { text-align: center; }
    .cover-school { font-size: 20pt; font-weight: 700; color: ${th.accent}; }
    .cover-title { font-size: 36pt; font-weight: 800; line-height: 1.1; margin: 4pt 0; text-shadow: 0 3px 12px rgba(0,0,0,0.3); }
    .cover-sub { font-size: 17.5pt; opacity: 0.94; margin: 2pt 0 8pt; }
    .cover-meta-pill {
      display: inline-block;
      background: #ffffff;
      color: #0f172a;
      font-weight: 800;
      font-size: 18pt;
      padding: 4pt 22pt;
      border-radius: 999px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin-top: 10pt; }
    .kpi {
      background: rgba(255,255,255,0.14);
      border: 1pt solid rgba(255,255,255,0.28);
      border-radius: 10pt;
      padding: 6pt 8pt;
      text-align: center;
    }
    .kpi-l { font-size: 12.5pt; opacity: 0.9; }
    .kpi-v { font-size: 20pt; font-weight: 800; color: ${th.accent}; line-height: 1.1; }
    .strength-box {
      background: rgba(255,255,255,0.95);
      color: #0f172a;
      border-radius: 10pt;
      padding: 7pt 12pt;
      margin-top: 8pt;
      text-align: left;
    }
    .strength-title { font-size: 13.5pt; font-weight: 800; margin-bottom: 2pt; }
    .strength-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 14pt; font-size: 12.5pt; font-weight: 600; }
    .cover-bottom {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      font-size: 14.5pt;
      border-top: 1pt solid rgba(255,255,255,0.3);
      padding-top: 7pt;
    }
    /* Monthly Ledger Pages */
    .ledger-page, .analysis-page {
      padding: 7.5mm 10mm 6.5mm 10mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      color: #000000;
    }
    .lhdr { text-align: center; line-height: 1.22; margin-bottom: 4pt; }
    .lh1 { font-size: 18pt; font-weight: 700; }
    .lh2 { font-size: 16pt; font-weight: 700; }
    .lh3 { font-size: 15pt; }
    .dot { display: inline-block; border-bottom: 1px dotted #000; padding: 0 10pt; font-weight: 700; }
    table.grid { width: 100%; border-collapse: collapse; table-layout: fixed; border: 1.1pt solid #000; }
    table.grid th, table.grid td {
      border: 0.7pt solid #000;
      padding: 1pt;
      font-size: 13pt;
      line-height: 1.08;
      vertical-align: middle;
    }
    table.grid thead th { font-weight: 700; text-align: center; background: #f8fafc; }
    .dth { width: 2.15%; font-size: 11.5pt !important; font-weight: 700; text-align: center; }
    .dtd { font-size: 12pt !important; font-weight: 700; }
    .sym-ok { color: #047857; }
    .sym-half { color: #b45309; }
    .sym-no { color: #be123c; }
    .sym-abs { color: #64748b; }
    .c { text-align: center; } .l { text-align: left; } .r { text-align: right; }
    .nm { padding-left: 4pt !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nt { font-size: 10.5pt !important; font-weight: 700; white-space: nowrap; }
    .legend-strip {
      display: flex;
      justify-content: space-between;
      font-size: 12pt;
      color: #334155;
      margin-top: 3pt;
      font-weight: 600;
    }
    /* Analysis Page */
    .custom-hdr-strip {
      display: flex;
      justify-content: space-between;
      font-size: 11pt;
      color: #475569;
      border-bottom: 0.5pt solid #cbd5e1;
      padding-bottom: 2pt;
      margin-bottom: 3pt;
    }
    .ana-kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7pt; margin-bottom: 5pt; }
    .ana-kpi {
      border: 1pt solid #cbd5e1;
      border-radius: 8pt;
      padding: 5pt 8pt;
      text-align: center;
      background: #f8fafc;
    }
    .ana-kpi-l { font-size: 12pt; font-weight: 700; color: #475569; }
    .ana-kpi-v { font-size: 20pt; font-weight: 800; line-height: 1.05; margin: 1pt 0; }
    .ana-kpi-s { font-size: 11pt; color: #64748b; }
    .verdict-pill {
      border-radius: 8pt;
      padding: 4pt 10pt;
      font-size: 14pt;
      font-weight: 700;
      text-align: center;
      margin-bottom: 6pt;
    }
    .ana-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; margin-bottom: 6pt; }
    .ana-grid-bottom { display: grid; grid-template-columns: 1.45fr 1fr; gap: 8pt; }
    .ana-card { border: 0.8pt solid #94a3b8; border-radius: 8pt; padding: 6pt 8pt; background: #fff; }
    .ana-card-title { font-size: 13.5pt; font-weight: 800; color: #0f172a; margin-bottom: 3pt; }
    .bar-list { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 10pt; }
    .bar-item { font-size: 11.5pt; }
    .bar-lbl { display: flex; justify-content: space-between; margin-bottom: 1pt; }
    .bar-track { height: 6pt; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; }
    .rec-list { margin: 2pt 0 0 14pt; padding: 0; font-size: 12.5pt; line-height: 1.3; }
    .rec-list li { margin-bottom: 2.5pt; }
    /* Signatures & Footer */
    .sig-row { margin-top: 8pt; display: flex; gap: 22pt; padding: 0 18mm 2mm 18mm; }
    .sig-box { text-align: center; font-size: 14pt; line-height: 1.3; min-width: 185pt; }
    .sig-name { font-weight: 700; }
    .sig-date { font-size: 12.5pt; color: #334155; }
    .page-footer-bar {
      display: flex;
      justify-content: space-between;
      font-size: 11pt;
      color: #64748b;
      border-top: 0.5pt solid #cbd5e1;
      padding-top: 2pt;
      margin-top: 3pt;
    }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { margin: 0 !important; box-shadow: none !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : ''}">
    ${coverHtml}
    ${monthPagesHtml}
    ${analysisPageHtml}
  </div>
</body>
</html>`;
}
