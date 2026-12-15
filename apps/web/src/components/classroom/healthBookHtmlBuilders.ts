import { resolveObecAcademicYearFromMonthKey } from '@obec/shared';
import { OFFICIAL_TH_SARABUN_FONT_CSS } from '../../lib/pdfGenerator';
import {
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

export type HealthBookActivity = 'milk' | 'brushing';
export type HealthStudioBookKind = 'milk' | 'brushing' | 'unified';
export type HealthCoverThemeKey =
  | 'obec_pp5'
  | 'emerald_school'
  | 'sky_dental'
  | 'royal_gold'
  | 'indigo_obec';

export interface UnifiedHealthBookSections {
  includeCover: boolean;
  includeMilk: boolean;
  includeBrushing: boolean;
  includeGrowthBmi: boolean;
  includeHealthAnalysis: boolean;
  includeIndividualAnalysis: boolean;
}

export interface UnifiedGrowthStudentRowDto {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  gender: 'M' | 'F';
  measured_month_key: string;
  weight_kg: number | null;
  height_cm: number | null;
  bmi: number | null;
  wfh_status: string;
  hfa_status: string;
  meets_moph_standard: boolean | null;
  weight_delta_kg: number | null;
  height_delta_cm: number | null;
  milk_pct: number;
  brushing_pct: number;
  note: string;
}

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

const COLOR_HEALTH_THEMES: Record<
  Exclude<HealthCoverThemeKey, 'obec_pp5'>,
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

interface HealthIndividualStudentAnalysisRow {
  student_id: string;
  student_number: number;
  full_name: string;
  doneDays: number;
  recordedDays: number;
  pct: number;
  levelTh: string;
  healthStatusText: string;
  guidanceTh: string;
}

function computeHealthIndividualStudentAnalysis(
  activity: HealthBookActivity,
  months: HealthBookMonthSliceDto[],
  healthAnalysis?: HealthCriteriaAnalysisDto | null
): {
  rows: HealthIndividualStudentAnalysisRow[];
  excellentCount: number;
  passCount: number;
  supportCount: number;
} {
  const isMilk = activity === 'milk';
  const attentionMap = new Map(
    (healthAnalysis?.attentionStudents || []).map((a) => [a.student_id, a])
  );
  const byStu = new Map<
    string,
    {
      student_id: string;
      student_number: number;
      full_name: string;
      doneDays: number;
      recordedDays: number;
    }
  >();

  for (const mo of months) {
    for (const r of mo.rows || []) {
      const cur = byStu.get(r.student_id) || {
        student_id: r.student_id,
        student_number: r.student_number,
        full_name: r.full_name,
        doneDays: 0,
        recordedDays: 0,
      };
      cur.doneDays += Number(r.doneDays || 0);
      cur.recordedDays += Number(r.recordedDays || 0);
      byStu.set(r.student_id, cur);
    }
  }

  const list = Array.from(byStu.values()).sort((a, b) => a.student_number - b.student_number);
  let excellentCount = 0;
  let passCount = 0;
  let supportCount = 0;

  const rows: HealthIndividualStudentAnalysisRow[] = list.map((s) => {
    const pct = s.recordedDays > 0 ? Math.round((s.doneDays / s.recordedDays) * 100) : 0;
    const att = attentionMap.get(s.student_id);
    const healthStatusText = att
      ? `${att.wfh_status} / ${att.hfa_status}${att.bmi ? ` (BMI ${att.bmi})` : ''}`
      : 'เกณฑ์ปกติ / สมส่วน';

    let levelTh = '';
    let guidanceTh = '';
    if (s.recordedDays === 0) {
      levelTh = 'รอข้อมูลบันทึก';
      supportCount += 1;
      guidanceTh = isMilk
        ? 'เริ่มบันทึกการดื่มนมรายวันและตรวจติดตามภาวะโภชนาการตามเกณฑ์กรมอนามัย'
        : 'เริ่มบันทึกการแปรงฟันหลังอาหารกลางวันและตรวจความพร้อมอุปกรณ์แปรงฟัน';
    } else if (pct >= 90 && !att) {
      levelTh = 'ดีเยี่ยม (≥90%)';
      excellentCount += 1;
      guidanceTh = isMilk
        ? 'มีวินัยการดื่มนมดีเยี่ยม ชื่นชมเสริมแรงและรักษาพฤติกรรมโภชนาการสมวัยต่อเนื่อง'
        : 'มีวินัยการแปรงฟันดีเยี่ยม เป็นแบบอย่างสุขอนามัยช่องปากประจำชั้นเรียน';
    } else if (pct >= 80 && !att) {
      levelTh = 'ผ่านเกณฑ์ (80–89%)';
      passCount += 1;
      guidanceTh = isMilk
        ? 'ส่งเสริมให้ดื่มนมหมดกล่องครบทุกวันเรียนเพื่อเพิ่มความสูงสมวัย'
        : 'กระตุ้นให้แปรงฟันหลังอาหารกลางวันอย่างสม่ำเสมอครบทุกวันเรียน';
    } else {
      levelTh = pct < 80 ? 'ต้องติดตาม (<80%)' : 'เฝ้าระวังโภชนาการ';
      supportCount += 1;
      guidanceTh =
        att?.recommendation ||
        (isMilk
          ? 'ตรวจสอบสาเหตุการไม่ดื่มนม/แพ้นม และประสานผู้ปกครองดูแลโภชนาการรายบุคคล'
          : 'ตรวจสอบอุปกรณ์แปรงสีฟัน-ยาสีฟัน และฝึกทักษะการแปรงฟันที่ถูกวิธีรายบุคคล');
    }

    return {
      ...s,
      pct,
      levelTh,
      healthStatusText,
      guidanceTh,
    };
  });

  return { rows, excellentCount, passCount, supportCount };
}

function buildHealthCriteriaAnalysisPageHtml(params: {
  activity: HealthBookActivity;
  gradeLabel: string;
  termRangeLabel: string;
  analysis: HealthCriteriaAnalysisDto;
  tpl: ReportTemplateConfig;
  homeroomTeachers: Array<{ fullName: string; position: string }>;
  pageNumberLabel: string;
  showSignatures: boolean;
}): string {
  const {
    activity,
    gradeLabel,
    termRangeLabel,
    analysis,
    tpl,
    homeroomTeachers,
    pageNumberLabel,
    showSignatures,
  } = params;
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
          .slice(0, 6)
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
      <div class="lhdr" style="margin-bottom:4pt;">
        <div class="lh1">ภาคผนวก ๑: รายงานการวิเคราะห์ผู้เรียนและเกณฑ์สุขภาพด้าน${esc(actLabel)} (กรมอนามัย / สพฐ.)</div>
        <div class="lh2">${esc(tpl.schoolName)} สังกัด${esc(tpl.affiliation)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>
      </div>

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
      ${showSignatures ? buildSignatoriesRowHtml(tpl, homeroomTeachers) : ''}
      <div class="page-footer-bar">
        <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · ระบบบริหารจัดการงานอนามัยโรงเรียน KRUPOCK.COM`)}</span>
        <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)}` : ''} · ${esc(pageNumberLabel)}</span>
      </div>
    </div>
  </div>`;
}

/**
 * Unified Official A4 Landscape Book Builder — MODELED ON OFFICIAL OBEC ปพ.5 BOOK ARCHITECTURE
 * Separate books for BOTH School Milk Drinking & Toothbrushing, with optional Student Analysis Appendix!
 */
export function buildHealthActivityBookA4Html(params: {
  activity: HealthBookActivity;
  mode: 'monthly' | 'full_bound_book';
  gradeLabel: string;
  termRangeLabel: string;
  academicYearLabel: string;
  coverTheme: HealthCoverThemeKey;
  logoUrl?: string;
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
    logoUrl = '',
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
  const isPp5Official = coverTheme === 'obec_pp5';
  const defaultTitle = isMilk
    ? 'แบบบันทึกการดื่มนมโรงเรียน'
    : 'แบบบันทึกการแปรงฟันหลังอาหารกลางวัน';
  const defaultCoverTitle = isMilk
    ? 'แบบบันทึกการดื่มนมโรงเรียน'
    : 'แบบบันทึกการแปรงฟันนักเรียน';
  const defaultCoverSub = isMilk
    ? 'เอกสารธุรการชั้นเรียน · โครงการอาหารเสริม (นม) โรงเรียน สพฐ.'
    : 'เอกสารธุรการชั้นเรียน · โครงการส่งเสริมทันตสุขภาพในโรงเรียน สพฐ.';

  const coverTitle = tpl.coverTitle.trim() || defaultCoverTitle;
  const coverSub = tpl.coverSubtitle.trim() || defaultCoverSub;
  const pageHeading = tpl.headerText.trim() || defaultTitle;
  const effectiveDate = resolveEffectiveReportDateThai(tpl);
  const colorTh =
    coverTheme !== 'obec_pp5'
      ? COLOR_HEALTH_THEMES[coverTheme] ||
        (isMilk ? COLOR_HEALTH_THEMES.emerald_school : COLOR_HEALTH_THEMES.sky_dental)
      : isMilk
      ? COLOR_HEALTH_THEMES.emerald_school
      : COLOR_HEALTH_THEMES.sky_dental;

  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const days31 = Array.from({ length: 31 }, (_, i) => i + 1);

  // Individual student analysis chunks (14 students per landscape A4 page)
  const indAnalysis = computeHealthIndividualStudentAnalysis(activity, months, healthAnalysis);
  const indChunkSize = 14;
  const indChunks: HealthIndividualStudentAnalysisRow[][] = [];
  if (includeHealthAnalysis) {
    if (indAnalysis.rows.length > 0) {
      for (let i = 0; i < indAnalysis.rows.length; i += indChunkSize) {
        indChunks.push(indAnalysis.rows.slice(i, i + indChunkSize));
      }
    }
  }

  const frontPagesCount = mode === 'full_bound_book' ? 2 : 0; // Cover + Guide/Summary (Pp.5 style)
  const criteriaPagesCount = includeHealthAnalysis && healthAnalysis ? 1 : 0;
  const totalPages = frontPagesCount + months.length + criteriaPagesCount + indChunks.length;

  const teacherDisplay =
    tpl.teacherName.trim() ||
    homeroomTeachers
      .map((t) => t.fullName.trim())
      .filter(Boolean)
      .join(' · ') ||
    '(...................................................)';

  // PAGE 1: OFFICIAL ปพ.5 COVER OR COLOR COVER
  const coverHtml =
    mode === 'full_bound_book'
      ? isPp5Official
        ? `<div class="a4-page pp5-cover-page" data-orientation="landscape">
            <div class="pp5-cover-box">
              <div>
                <p class="c" style="font-size:13.5pt;margin:0;">ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑ · งานธุรการชั้นเรียนและอนามัยโรงเรียน</p>
                <div class="pp5-logo-box">
                  ${
                    logoUrl
                      ? `<img src="${esc(logoUrl)}" crossorigin="anonymous" alt="ตราสถานศึกษา" style="max-width:68pt;max-height:68pt;object-fit:contain;" />`
                      : 'ตราสถานศึกษา<br/>(ประทับ/วางโลโก้)'
                  }
                </div>
                <p class="c b" style="font-size:24pt;margin:4pt 0 1pt;line-height:1.15;">${esc(coverTitle)}</p>
                <p class="c b" style="font-size:15.5pt;margin:0 0 8pt;">(${esc(coverSub)})</p>
                <p class="c" style="font-size:16pt;margin:3pt 0;">ระดับชั้น <b>${esc(gradeLabel)}</b> &nbsp;&nbsp;ช่วงเวลา <b>${esc(termRangeLabel)}</b></p>
                <p class="c" style="font-size:16pt;margin:3pt 0;"><b>${esc(academicYearLabel)}</b> (นับปีการศึกษาตามหลักสูตรแกนกลาง สพฐ. พ.ค. – เม.ย.)</p>
                <p class="c" style="font-size:15.5pt;margin:3pt 0;">ครูประจำชั้น <b>${esc(teacherDisplay)}</b>${tpl.directorName.trim() ? ` &nbsp;·&nbsp; ${esc(tpl.directorPosition || 'ผู้อำนวยการสถานศึกษา')} <b>${esc(tpl.directorName.trim())}</b>` : ''}</p>
                <p class="c b" style="font-size:16.5pt;margin:8pt 0 1pt;">${esc(tpl.schoolName)}</p>
                <p class="c" style="font-size:14pt;margin:0 0 8pt;">สำนักงานเขตพื้นที่การศึกษา/สังกัด ${esc(tpl.affiliation)}</p>

                <table class="pp5-summary-tbl" style="width:84%;margin:4pt auto 0;">
                  <thead>
                    <tr>
                      <th>นักเรียนทั้งหมด</th>
                      <th>${isMilk ? 'อัตราการดื่มนมครบ' : 'อัตราการแปรงฟันครบ'}</th>
                      <th>ปฏิบัติครบ 100%</th>
                      <th>วันทำการที่บันทึก</th>
                      <th>จำนวนเดือน / หน้า</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td class="c b">${studentCount} คน</td>
                      <td class="c b">${overallCompliancePct}%</td>
                      <td class="c b">${perfect100StudentsCount} คน</td>
                      <td class="c b">${totalActiveDays} วัน</td>
                      <td class="c b">${months.length} เดือน (${totalPages} หน้า)</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:flex-end;border-top:0.8pt solid #94a3b8;padding-top:5pt;margin-top:6pt;font-size:12pt;color:#334155;">
                <span>เอกสารงานธุรการชั้นเรียนรูปแบบมาตรฐาน ปพ.5 · ${esc(tpl.schoolName)}</span>
                <span>${tpl.showReportDate ? `วันที่จัดทำรูปเล่ม: ${esc(effectiveDate)}` : ''}</span>
              </div>
            </div>
          </div>`
        : `<div class="a4-page cover-page" data-orientation="landscape">
            <div class="cover-frame">
              <div class="cover-top">
                <span class="badge">${isMilk ? '🥛 โครงการอาหารเสริม (นม) โรงเรียน · มาตรฐาน ปพ.5 สพฐ.' : '🪥 โครงการส่งเสริมทันตสุขภาพ · มาตรฐาน ปพ.5 สพฐ.'}</span>
                <span class="badge">ระบบฐานข้อมูล KRUPOCK.COM · ${esc(academicYearLabel)}</span>
              </div>
              <div class="cover-center">
                <div class="cover-school">${esc(tpl.schoolName)} · ${esc(tpl.affiliation)}</div>
                <div class="cover-title">${esc(coverTitle)}</div>
                <div class="cover-sub">${esc(coverSub)}</div>
                <div class="cover-meta-pill">ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>
                <div class="kpi-grid">
                  <div class="kpi"><div class="kpi-l">นักเรียนทั้งหมด</div><div class="kpi-v">${studentCount} คน</div></div>
                  <div class="kpi"><div class="kpi-l">${isMilk ? 'อัตราการดื่มนมครบ' : 'อัตราการแปรงฟันครบ'}</div><div class="kpi-v">${overallCompliancePct}%</div></div>
                  <div class="kpi"><div class="kpi-l">ปฏิบัติครบ 100%</div><div class="kpi-v">${perfect100StudentsCount} คน</div></div>
                  <div class="kpi"><div class="kpi-l">รวมจำนวนเดือนในเล่ม</div><div class="kpi-v">${months.length} เดือน (${totalActiveDays} วัน)</div></div>
                </div>
                ${
                  showAutoStrengths && healthAnalysis?.autoStrengths?.length
                    ? `<div class="strength-box">
                        <div class="strength-title" style="color:${colorTh.headingColor};">จุดเด่นผลการดำเนินงานจากฐานข้อมูลจริง</div>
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
                  ${tpl.directorName.trim() ? `<div><b>ผู้อำนวยการสถานศึกษา:</b> ${esc(tpl.directorName.trim())}</div>` : ''}
                </div>
                <div style="text-align:right;">
                  ${tpl.showReportDate ? `<div><b>วันที่จัดทำรูปเล่ม:</b> ${esc(effectiveDate)}</div>` : ''}
                  <div>${esc(tpl.footerText.trim() || `เอกสารงานอนามัยและโภชนาการ · ${tpl.schoolName}`)}</div>
                </div>
              </div>
            </div>
          </div>`
      : '';

  // PAGE 2: คำชี้แจง & เกณฑ์ประเมิน + สรุปรายเดือน (สไตล์ ปพ.5 หน้า 2)
  const monthSummaryRowsHtml = months
    .map((mo, i) => {
      const ob = resolveObecAcademicYearFromMonthKey(mo.month_key);
      const full100 = (mo.rows || []).filter((r) => r.recordedDays > 0 && r.pct >= 99.9).length;
      return `<tr>
        <td class="c">${i + 1}</td>
        <td class="l" style="padding-left:6pt;">${esc(ob.monthName)} พ.ศ. ${esc(ob.calendarBeYear)}</td>
        <td class="c">ภาคเรียนที่ ${esc(ob.semester)} / ${esc(ob.academicYear)}</td>
        <td class="c">${mo.savedDaysCount} วัน</td>
        <td class="c b">${mo.compliancePct}%</td>
        <td class="c">${full100}/${mo.rows.length} คน</td>
        <td class="c">${mo.compliancePct >= 90 ? 'ดีเยี่ยม' : mo.compliancePct >= 80 ? 'ผ่านเกณฑ์' : mo.savedDaysCount > 0 ? 'ควรส่งเสริม' : 'รอบันทึก'}</td>
      </tr>`;
    })
    .join('');

  const guidePageHtml =
    mode === 'full_bound_book'
      ? `<div class="a4-page ledger-page" data-orientation="landscape">
          <div>
            <div class="lhdr" style="margin-bottom:6pt;">
              <div class="lh1">คำชี้แจงการใช้เอกสาร และสรุปผล${isMilk ? 'การดื่มนมโรงเรียน' : 'การแปรงฟันนักเรียน'}ประจำเดือน</div>
              <div class="lh2">${esc(tpl.schoolName)} สังกัด${esc(tpl.affiliation)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>
            </div>
            <div style="font-size:14.5pt;line-height:1.35;margin-bottom:7pt;">
              <div><b>๑. วัตถุประสงค์ของเอกสาร:</b> ${
                isMilk
                  ? 'ใช้บันทึกการดื่มนมโรงเรียนรายวันของนักเรียนทุกคน เพื่อส่งเสริมภาวะโภชนาการ สูงดีสมวัย และติดตามสุขภาพนักเรียนตามเกณฑ์กรมอนามัยและ สพฐ.'
                  : 'ใช้บันทึกการแปรงฟันหลังรับประทานอาหารกลางวันของนักเรียนทุกคน เพื่อปลูกฝังสุขนิสัยทันตสุขภาพ ป้องกันฟันผุ ตามมาตรฐานโรงเรียนส่งเสริมสุขภาพ สพฐ.'
              }</div>
              <div><b>๒. การนับปีการศึกษา (ตามระเบียบ สพฐ.):</b> ภาคเรียนที่ ๑ (พฤษภาคม – ตุลาคม) และภาคเรียนที่ ๒ (พฤศจิกายน – เมษายน ของปี พ.ศ. ถัดไป โดยเดือนมกราคม – เมษายน ยังนับอยู่ในปีการศึกษาเดิม)</div>
              <div><b>๓. สัญลักษณ์ที่ใช้บันทึก:</b> ${
                isMilk
                  ? '<b>✓</b> = ดื่มหมดกล่อง · <b>½</b> = ดื่มบางส่วน · <b>✗</b> = ไม่ดื่ม/แพ้นม · <b>ข</b> = ขาดเรียน'
                  : '<b>✓</b> = แปรงฟันครบถ้วน · <b>✗</b> = ไม่ได้แปรงฟัน · <b>ข</b> = ขาดเรียน'
              }</div>
            </div>

            <table class="pp5-summary-tbl" style="margin-bottom:8pt;">
              <thead>
                <tr>
                  <th style="width:20%;">ระดับผลการปฏิบัติ</th>
                  <th style="width:26%;">เกณฑ์ร้อยละการปฏิบัติ</th>
                  <th style="width:54%;">แนวทางการส่งเสริมและดูแลช่วยเหลือผู้เรียน</th>
                </tr>
              </thead>
              <tbody>
                <tr><td class="c b">ดีเยี่ยม</td><td class="c">ร้อยละ ๙๐ – ๑๐๐</td><td class="l" style="padding-left:6pt;">ชื่นชมยกย่องเป็นแบบอย่างด้านสุขภาพและวินัยในชั้นเรียนอย่างต่อเนื่อง</td></tr>
                <tr><td class="c b">ผ่านเกณฑ์มาตรฐาน</td><td class="c">ร้อยละ ๘๐ – ๘๙</td><td class="l" style="padding-left:6pt;">กระตุ้นเตือนให้ปฏิบัติสม่ำเสมอครบทุกวันทำการเรียน</td></tr>
                <tr><td class="c b">ต้องติดตามดูแล</td><td class="c">ต่ำกว่าร้อยละ ๘๐</td><td class="l" style="padding-left:6pt;">ติดตามสาเหตุรายบุคคล (เช่น แพ้นม/ไม่มีอุปกรณ์) และประสานผู้ปกครองร่วมดูแล</td></tr>
              </tbody>
            </table>

            <div style="font-size:15pt;font-weight:700;margin-bottom:3pt;">๔. ตารางสรุปผลการปฏิบัติกิจกรรมรายเดือนตลอดช่วงเวลาในรูปเล่ม (${months.length} เดือน)</div>
            <table class="pp5-summary-tbl">
              <thead>
                <tr>
                  <th style="width:6%;">ที่</th>
                  <th style="width:22%;">ประจำเดือน</th>
                  <th style="width:19%;">ภาคเรียน / ปีการศึกษา สพฐ.</th>
                  <th style="width:12%;">วันทำการ</th>
                  <th style="width:13%;">อัตราปฏิบัติเฉลี่ย</th>
                  <th style="width:14%;">ครบ 100%</th>
                  <th style="width:14%;">ระดับผลประเมิน</th>
                </tr>
              </thead>
              <tbody>${monthSummaryRowsHtml}</tbody>
            </table>
          </div>
          <div class="page-footer-bar">
            <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · รูปเล่มมาตรฐาน ปพ.5 งานอนามัยโรงเรียน สพฐ.`)}</span>
            <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)} · ` : ''}หน้า 2/${totalPages}</span>
          </div>
        </div>`
      : '';

  // MONTHLY LEDGER PAGES (WITH TRUE OBEC ACADEMIC YEAR!)
  const monthPagesHtml = months
    .map((mo, idx) => {
      const ob = resolveObecAcademicYearFromMonthKey(mo.month_key);
      const pageNum = frontPagesCount + 1 + idx;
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
              <b>ภาคเรียนที่</b><span class="dot" style="min-width:28pt;">${esc(ob.semester)}</span>
              &nbsp;<b>ปีการศึกษา</b><span class="dot">${esc(ob.academicYear)}</span>
              &nbsp;&nbsp;<b>ชั้น</b><span class="dot" style="min-width:95pt;">${esc(gradeLabel)}</span>
              &nbsp;&nbsp;<b>ผลปฏิบัติเฉลี่ย</b><span class="dot" style="min-width:56pt;">${mo.compliancePct}%</span>
              <span style="float:right;font-size:11.5pt;color:#475569;">หน้า ${pageNum}/${totalPages}</span>
            </div>
          </div>

          <table class="grid" style="font-size:${bodyPt}pt;">
            <thead>
              <tr>
                <th rowspan="2" style="width:3%;">ที่</th>
                <th rowspan="2" style="width:18.5%;">ชื่อ - สกุล</th>
                <th colspan="31" style="font-size:14pt;">
                  ประจำเดือน<span class="dot" style="min-width:140pt;">${esc(ob.monthName)} พ.ศ. ${esc(ob.calendarBeYear)}</span>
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

  // OPTIONAL APPENDIX 1: MOPH HEALTH CRITERIA OVERVIEW PAGE
  const criteriaPageHtml =
    includeHealthAnalysis && healthAnalysis
      ? buildHealthCriteriaAnalysisPageHtml({
          activity,
          gradeLabel,
          termRangeLabel,
          analysis: healthAnalysis,
          tpl,
          homeroomTeachers,
          pageNumberLabel: `หน้า ${frontPagesCount + months.length + 1}/${totalPages}`,
          showSignatures: indChunks.length === 0,
        })
      : '';

  // OPTIONAL APPENDIX 2+: INDIVIDUAL STUDENT ANALYSIS TABLE PAGES (ALL STUDENTS IN CLASS!)
  const indAnalysisPagesHtml = indChunks
    .map((chunk, cIdx) => {
      const pageNum = frontPagesCount + months.length + criteriaPagesCount + 1 + cIdx;
      const isFirst = cIdx === 0;
      const isLast = cIdx === indChunks.length - 1;
      const totalStu = Math.max(1, indAnalysis.rows.length);

      const rowsHtml = chunk
        .map(
          (st) => `<tr>
            <td class="c">${st.student_number}</td>
            <td class="l nm">${esc(st.full_name)}</td>
            <td class="c">${st.doneDays}/${st.recordedDays} วัน</td>
            <td class="c b">${st.pct}%</td>
            <td class="c b">${esc(st.levelTh)}</td>
            <td class="c" style="font-size:11.8pt;">${esc(st.healthStatusText)}</td>
            <td class="l" style="padding-left:5pt;font-size:12pt;">${esc(st.guidanceTh)}</td>
          </tr>`
        )
        .join('');

      return `<div class="a4-page ledger-page" data-orientation="landscape">
        <div>
          <div class="lhdr" style="margin-bottom:4pt;">
            <div class="lh1">ภาคผนวก ๒: แบบวิเคราะห์ผู้เรียนรายบุคคลด้าน${isMilk ? 'การดื่มนมโรงเรียน' : 'การแปรงฟันนักเรียน'}${indChunks.length > 1 ? ` (แผ่นที่ ${cIdx + 1}/${indChunks.length})` : ''}</div>
            <div class="lh2">${esc(tpl.schoolName)} สังกัด${esc(tpl.affiliation)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}</div>
          </div>

          ${
            isFirst
              ? `<div class="ana-kpi-row" style="margin-bottom:4pt;">
                  <div class="ana-kpi"><div class="ana-kpi-l">นักเรียนทั้งหมด</div><div class="ana-kpi-v">${indAnalysis.rows.length} คน</div><div class="ana-kpi-s">อัตราปฏิบัติเฉลี่ย ${overallCompliancePct}%</div></div>
                  <div class="ana-kpi"><div class="ana-kpi-l">กลุ่มดีเยี่ยม (≥90%)</div><div class="ana-kpi-v" style="color:#065f46;">${indAnalysis.excellentCount} คน (${Math.round((indAnalysis.excellentCount / totalStu) * 100)}%)</div><div class="ana-kpi-s">วินัยและสุขภาพดีเยี่ยม</div></div>
                  <div class="ana-kpi"><div class="ana-kpi-l">กลุ่มผ่านเกณฑ์ (80–89%)</div><div class="ana-kpi-v" style="color:#0369a1;">${indAnalysis.passCount} คน (${Math.round((indAnalysis.passCount / totalStu) * 100)}%)</div><div class="ana-kpi-s">ส่งเสริมความสม่ำเสมอต่อเนื่อง</div></div>
                  <div class="ana-kpi"><div class="ana-kpi-l">กลุ่มต้องติดตามดูแล</div><div class="ana-kpi-v" style="color:#b45309;">${indAnalysis.supportCount} คน (${Math.round((indAnalysis.supportCount / totalStu) * 100)}%)</div><div class="ana-kpi-s">วางแผนดูแลช่วยเหลือนักเรียน</div></div>
                </div>`
              : ''
          }

          <table class="pp5-summary-tbl" style="margin-top:3pt;">
            <thead>
              <tr>
                <th style="width:4.5%;">ที่</th>
                <th style="width:19%;">ชื่อ - สกุล</th>
                <th style="width:9.5%;">ปฏิบัติ/วัน</th>
                <th style="width:7%;">ร้อยละ</th>
                <th style="width:13.5%;">กลุ่มการวิเคราะห์</th>
                <th style="width:16.5%;">เกณฑ์สุขภาพ (สธ.)</th>
                <th style="width:30%;">แนวทางส่งเสริมและดูแลช่วยเหลือผู้เรียนรายบุคคล</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div>
          ${isLast ? buildSignatoriesRowHtml(tpl, homeroomTeachers) : ''}
          <div class="page-footer-bar">
            <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · แบบวิเคราะห์ผู้เรียน (มาตรฐาน ปพ.5 สพฐ.)`)}</span>
            <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)} · ` : ''}หน้า ${pageNum}/${totalPages}</span>
          </div>
        </div>
      </div>`;
    })
    .join('');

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
      background: ${colorTh.bg}; color: #ffffff; padding: 13mm 15mm;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .cover-frame {
      border: 2.5pt solid ${colorTh.accent}; border-radius: 14pt; padding: 11mm 14mm;
      height: 100%; display: flex; flex-direction: column; justify-content: space-between;
      background: rgba(0,0,0,0.12);
    }
    .cover-top { display: flex; justify-content: space-between; align-items: center; }
    .badge {
      background: ${colorTh.pill}; border: 1pt solid rgba(255,255,255,0.35);
      border-radius: 999px; padding: 3pt 12pt; font-size: 14pt; font-weight: 700;
    }
    .cover-center { text-align: center; }
    .cover-school { font-size: 20pt; font-weight: 700; color: ${colorTh.accent}; }
    .cover-title { font-size: 36pt; font-weight: 800; line-height: 1.1; margin: 4pt 0; text-shadow: 0 3px 12px rgba(0,0,0,0.3); }
    .cover-sub { font-size: 17.5pt; opacity: 0.94; margin: 2pt 0 8pt; }
    .cover-meta-pill {
      display: inline-block; background: #ffffff; color: #0f172a; font-weight: 800;
      font-size: 18pt; padding: 4pt 22pt; border-radius: 999px; box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin-top: 10pt; }
    .kpi { background: rgba(255,255,255,0.14); border: 1pt solid rgba(255,255,255,0.28); border-radius: 10pt; padding: 6pt 8pt; text-align: center; }
    .kpi-l { font-size: 12.5pt; opacity: 0.9; }
    .kpi-v { font-size: 20pt; font-weight: 800; color: ${colorTh.accent}; line-height: 1.1; }
    .strength-box { background: rgba(255,255,255,0.95); color: #0f172a; border-radius: 10pt; padding: 7pt 12pt; margin-top: 8pt; text-align: left; }
    .strength-title { font-size: 13.5pt; font-weight: 800; margin-bottom: 2pt; }
    .strength-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 14pt; font-size: 12.5pt; font-weight: 600; }
    .cover-bottom { display: flex; justify-content: space-between; align-items: flex-end; font-size: 14.5pt; border-top: 1pt solid rgba(255,255,255,0.3); padding-top: 7pt; }
    /* Monthly Ledger & Analysis Pages */
    .ledger-page, .analysis-page {
      padding: 7.5mm 10mm 6.5mm 10mm;
      display: flex; flex-direction: column; justify-content: space-between; color: #000000;
    }
    .lhdr { text-align: center; line-height: 1.22; margin-bottom: 4pt; }
    .lh1 { font-size: 18pt; font-weight: 700; }
    .lh2 { font-size: 16pt; font-weight: 700; }
    .lh3 { font-size: 15pt; }
    .dot { display: inline-block; border-bottom: 1px dotted #000; padding: 0 10pt; font-weight: 700; }
    table.grid { width: 100%; border-collapse: collapse; table-layout: fixed; border: 1.1pt solid #000; }
    table.grid th, table.grid td { border: 0.7pt solid #000; padding: 1pt; font-size: 13pt; line-height: 1.08; vertical-align: middle; }
    table.grid thead th { font-weight: 700; text-align: center; background: #f8fafc; }
    .dth { width: 2.15%; font-size: 11.5pt !important; font-weight: 700; text-align: center; }
    .dtd { font-size: 12pt !important; font-weight: 700; }
    .sym-ok { color: #047857; } .sym-half { color: #b45309; } .sym-no { color: #be123c; } .sym-abs { color: #64748b; }
    .nm { padding-left: 4pt !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nt { font-size: 10.5pt !important; font-weight: 700; white-space: nowrap; }
    .legend-strip { display: flex; justify-content: space-between; font-size: 12pt; color: #334155; margin-top: 3pt; font-weight: 600; }
    .ana-kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7pt; margin-bottom: 5pt; }
    .ana-kpi { border: 0.9pt solid #334155; border-radius: 6pt; padding: 4.5pt 7pt; text-align: center; background: #f8fafc; }
    .ana-kpi-l { font-size: 12pt; font-weight: 700; color: #334155; }
    .ana-kpi-v { font-size: 17.5pt; font-weight: 700; line-height: 1.08; margin: 1pt 0; }
    .ana-kpi-s { font-size: 11pt; color: #475569; }
    .verdict-pill { border-radius: 8pt; padding: 4pt 10pt; font-size: 14pt; font-weight: 700; text-align: center; margin-bottom: 5pt; }
    .ana-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; margin-bottom: 5pt; }
    .ana-grid-bottom { display: grid; grid-template-columns: 1.45fr 1fr; gap: 8pt; }
    .ana-card { border: 0.8pt solid #94a3b8; border-radius: 8pt; padding: 6pt 8pt; background: #fff; }
    .ana-card-title { font-size: 13.5pt; font-weight: 800; color: #0f172a; margin-bottom: 3pt; }
    .bar-list { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 10pt; }
    .bar-item { font-size: 11.5pt; }
    .bar-lbl { display: flex; justify-content: space-between; margin-bottom: 1pt; }
    .bar-track { height: 6pt; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; }
    .rec-list { margin: 2pt 0 0 14pt; padding: 0; font-size: 12.5pt; line-height: 1.28; }
    .rec-list li { margin-bottom: 2pt; }
    .sig-row { margin-top: 8pt; display: flex; gap: 22pt; padding: 0 18mm 2mm 18mm; }
    .sig-box { text-align: center; font-size: 14pt; line-height: 1.3; min-width: 185pt; }
    .sig-name { font-weight: 700; }
    .sig-date { font-size: 12.5pt; color: #334155; }
    .page-footer-bar { display: flex; justify-content: space-between; font-size: 11pt; color: #64748b; border-top: 0.5pt solid #cbd5e1; padding-top: 2pt; margin-top: 3pt; }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { margin: 0 !important; box-shadow: none !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : ''}">
    ${coverHtml}
    ${guidePageHtml}
    ${monthPagesHtml}
    ${criteriaPageHtml}
    ${indAnalysisPagesHtml}
  </div>
</body>
</html>`;
}

/**
 * Generates a Modular All-in-One Classroom Health & Wellness Book (A4 Landscape, TH Sarabun New 16/18/20pt)
 * Combines Milk + Brushing + Weight/Height/BMI MOPH Calculation + Health Analysis + Individual Analysis
 * strictly according to the teacher's checked sections (Monthly OR Full Academic Year).
 */
export function buildUnifiedHealthBookA4Html(params: {
  mode: 'monthly' | 'full_bound_book';
  gradeLabel: string;
  termRangeLabel: string;
  academicYearLabel: string;
  coverTheme: HealthCoverThemeKey;
  logoUrl?: string;
  showAutoStrengths: boolean;
  sections: UnifiedHealthBookSections;
  tpl: ReportTemplateConfig;
  homeroomTeachers?: Array<{ fullName: string; position: string }>;
  milkSummary: { overallCompliancePct: number; totalActiveDays: number; perfect100Count: number };
  brushingSummary: { overallCompliancePct: number; totalActiveDays: number; perfect100Count: number };
  milkMonths: HealthBookMonthSliceDto[];
  brushingMonths: HealthBookMonthSliceDto[];
  growthRows: UnifiedGrowthStudentRowDto[];
  healthAnalysis: HealthCriteriaAnalysisDto;
  forWord?: boolean;
}): string {
  const {
    mode,
    gradeLabel,
    termRangeLabel,
    academicYearLabel,
    coverTheme,
    logoUrl = '',
    showAutoStrengths,
    sections,
    tpl,
    homeroomTeachers = [],
    milkSummary,
    brushingSummary,
    milkMonths,
    brushingMonths,
    growthRows,
    healthAnalysis,
    forWord = false,
  } = params;

  const isPp5Official = coverTheme === 'obec_pp5';
  const colorTh =
    coverTheme === 'obec_pp5'
      ? COLOR_HEALTH_THEMES.emerald_school
      : COLOR_HEALTH_THEMES[coverTheme] || COLOR_HEALTH_THEMES.emerald_school;
  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const schoolName = tpl.schoolName.trim() || 'โรงเรียนบ้านหาดเค็ด';
  const affiliation = tpl.affiliation.trim() || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1';
  const effectiveDate = resolveEffectiveReportDateThai(tpl);
  const coverTitle = tpl.coverTitle.trim() || 'แบบรายงานสุขภาพอนามัยและโภชนาการนักเรียนแบบครบวงจร';
  const coverSubtitle =
    tpl.coverSubtitle.trim() ||
    'รวมบันทึกการดื่มนมโรงเรียน การแปรงฟัน การชั่งน้ำหนัก-วัดส่วนสูง (BMI) และการวิเคราะห์ตามเกณฑ์กรมอนามัย สพฐ.';
  const teacherNamesText =
    tpl.teacherName.trim() ||
    homeroomTeachers.map((t) => t.fullName).filter(Boolean).join(', ') ||
    'ครูประจำชั้น';
  const sigBlock = buildSignatoriesRowHtml(tpl, homeroomTeachers);
  const footerLine = tpl.footerText.trim() || `${schoolName} · ${affiliation}`;

  const selectedChapters: string[] = [];
  if (sections.includeMilk) selectedChapters.push('ตอนที่ 1 แบบบันทึกการดื่มนมโรงเรียน');
  if (sections.includeBrushing) selectedChapters.push('ตอนที่ 2 แบบบันทึกการแปรงฟันนักเรียน');
  if (sections.includeGrowthBmi) selectedChapters.push('ตอนที่ 3 ทะเบียนชั่งน้ำหนัก-วัดส่วนสูง และคำนวณค่า BMI (เกณฑ์ สธ.)');
  if (sections.includeHealthAnalysis) selectedChapters.push('ตอนที่ 4 สรุปวิเคราะห์สุขภาพตามเกณฑ์กรมอนามัยและกลุ่มเฝ้าระวัง');
  if (sections.includeIndividualAnalysis) selectedChapters.push('ตอนที่ 5 แบบวิเคราะห์ผู้เรียนรายบุคคล (ดื่มนม · แปรงฟัน · โภชนาการ)');

  const pages: string[] = [];

  // 1. COVER PAGE (Optional)
  if (sections.includeCover) {
    if (isPp5Official) {
      pages.push(`<section class="a4-page pp5-cover-page">
        <div class="pp5-cover-box">
          <div>
            <div class="c" style="font-size:15pt;font-weight:700;color:#1e293b;">แบบบันทึกงานธุรการชั้นเรียนและส่งเสริมสุขภาพผู้เรียน สพฐ. (เล่มรวมทุกส่วน)</div>
            ${
              logoUrl
                ? `<div style="margin:6pt auto 4pt;"><img src="${esc(logoUrl)}" crossorigin="anonymous" style="width:68pt;height:68pt;object-fit:contain;" /></div>`
                : `<div class="pp5-logo-box">ตราโรงเรียน</div>`
            }
            <div style="font-size:24pt;font-weight:700;line-height:1.15;margin-top:2pt;">${esc(coverTitle)}</div>
            <div style="font-size:16pt;font-weight:700;color:#1e293b;margin-top:2pt;">${esc(schoolName)} · ${esc(affiliation)}</div>
            <div style="font-size:16pt;font-weight:700;margin-top:3pt;">ชั้น ${esc(gradeLabel)} · ช่วงเวลา: ${esc(termRangeLabel)} · ${esc(academicYearLabel)}</div>
          </div>

          <div style="margin:6pt auto;width:90%;text-align:left;">
            <table class="pp5-summary-tbl">
              <thead>
                <tr>
                  <th style="width:20%;">นักเรียนในชั้น</th>
                  <th style="width:20%;">ดื่มนมเฉลี่ย</th>
                  <th style="width:20%;">แปรงฟันเฉลี่ย</th>
                  <th style="width:20%;">ชั่ง-วัดครบ</th>
                  <th style="width:20%;">ผ่านเกณฑ์ สธ.</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="c b">${growthRows.length} คน</td>
                  <td class="c b">${milkSummary.overallCompliancePct}%</td>
                  <td class="c b">${brushingSummary.overallCompliancePct}%</td>
                  <td class="c b">${healthAnalysis.measuredCount}/${healthAnalysis.totalStudents} คน</td>
                  <td class="c b">${healthAnalysis.meetsMophPct}%</td>
                </tr>
              </tbody>
            </table>

            <div style="border:0.9pt solid #334155;border-radius:4pt;padding:6pt 10pt;margin-top:7pt;background:#f8fafc;">
              <div style="font-size:14pt;font-weight:700;margin-bottom:2pt;">สารบัญหัวข้อที่เลือกจัดทำในเล่มนี้ (${selectedChapters.length} ส่วน):</div>
              <div style="font-size:13pt;line-height:1.35;">
                ${selectedChapters.map((c, idx) => `<div>${idx + 1}. ${esc(c)}</div>`).join('')}
              </div>
            </div>
          </div>

          <div style="font-size:14.5pt;line-height:1.4;border-top:1pt solid #334155;padding-top:6pt;display:flex;justify-content:space-between;text-align:left;">
            <div>
              <div><b>ครูประจำชั้น / ผู้รับผิดชอบ:</b> ${esc(teacherNamesText)}</div>
              <div><b>ผู้อำนวยการสถานศึกษา:</b> ${esc(tpl.directorName.trim() || '........................................')}</div>
            </div>
            <div style="text-align:right;">
              <div><b>รูปแบบรายงาน:</b> ${mode === 'monthly' ? 'รายงานประจำเดือน' : 'รูปเล่มประจำภาคเรียน / ปีการศึกษา'}</div>
              ${tpl.showReportDate ? `<div><b>วันที่จัดทำเอกสาร:</b> ${esc(effectiveDate)}</div>` : ''}
            </div>
          </div>
        </div>
      </section>`);
    } else {
      pages.push(`<section class="a4-page cover-page">
        <div class="cover-frame">
          <div class="cover-top">
            <span class="badge">เล่มรวมสุขภาพครบวงจร สพฐ. · ชั้น ${esc(gradeLabel)}</span>
            <span class="badge">${esc(academicYearLabel)}</span>
          </div>
          <div class="cover-center">
            <div class="cover-school">${esc(schoolName)} · ${esc(affiliation)}</div>
            <div class="cover-title">${esc(coverTitle)}</div>
            <div class="cover-sub">${esc(coverSubtitle)}</div>
            <div class="cover-meta-pill">${esc(termRangeLabel)}</div>
            <div class="kpi-grid">
              <div class="kpi"><div class="kpi-l">ดื่มนมโรงเรียนเฉลี่ย</div><div class="kpi-v">${milkSummary.overallCompliancePct}%</div></div>
              <div class="kpi"><div class="kpi-l">แปรงฟันหลังอาหาร</div><div class="kpi-v">${brushingSummary.overallCompliancePct}%</div></div>
              <div class="kpi"><div class="kpi-l">ผ่านเกณฑ์ สธ. (BMI/ส่วนสูง)</div><div class="kpi-v">${healthAnalysis.meetsMophPct}%</div></div>
              <div class="kpi"><div class="kpi-l">BMI เฉลี่ยชั้นเรียน</div><div class="kpi-v">${healthAnalysis.avgBmi}</div></div>
            </div>
            ${
              showAutoStrengths
                ? `<div class="strength-box">
                    <div class="strength-title">หัวข้อที่รวมอยู่ในเล่มนี้ (${selectedChapters.length} ส่วน)</div>
                    <div class="strength-grid">
                      ${selectedChapters.map((c) => `<div>✓ ${esc(c)}</div>`).join('')}
                    </div>
                  </div>`
                : ''
            }
          </div>
          <div class="cover-bottom">
            <div>ครูประจำชั้น: <b>${esc(teacherNamesText)}</b></div>
            <div>วันที่จัดทำ: ${esc(effectiveDate)}</div>
          </div>
        </div>
      </section>`);
    }
  }

  // Helper to build monthly daily grid pages (Milk OR Brushing)
  const appendMonthlyActivityPages = (
    act: HealthBookActivity,
    slices: HealthBookMonthSliceDto[],
    sectionPrefix: string
  ) => {
    const isMilk = act === 'milk';
    const actTitle = isMilk ? 'แบบบันทึกการดื่มนมโรงเรียน' : 'แบบบันทึกการแปรงฟันหลังอาหารกลางวัน';
    for (const mo of slices) {
      const mNames = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
      const mLabel = `${mNames[mo.month] || mo.month} พ.ศ. ${mo.beYear}`;
      const days = Array.from({ length: mo.daysInMonth }, (_, i) => i + 1);
      const stuChunks: Array<typeof mo.rows> = [];
      const perPage = 20;
      for (let i = 0; i < Math.max(1, mo.rows.length); i += perPage) {
        stuChunks.push(mo.rows.slice(i, i + perPage));
      }
      stuChunks.forEach((chunk, cIdx) => {
        const rowsHtml = chunk
          .map((r) => {
            const cells = days
              .map((d) => {
                const sym = symbolForActivityCell(act, r.daily[d] || '');
                return `<td class="c dtd ${sym.cls}">${sym.text}</td>`;
              })
              .join('');
            return `<tr>
              <td class="c">${r.student_number}</td>
              <td class="nm">${esc(r.full_name)}</td>
              ${cells}
              <td class="c b">${r.doneDays}/${r.recordedDays}</td>
              <td class="c b">${r.pct}%</td>
            </tr>`;
          })
          .join('');
        pages.push(`<section class="a4-page ledger-page">
          <div>
            <div class="lhdr">
              <div class="lh1">${esc(sectionPrefix)} ${esc(actTitle)}</div>
              <div class="lh2">${esc(schoolName)} · ชั้น ${esc(gradeLabel)} · ประจำเดือน ${esc(mLabel)} (ร้อยละการปฏิบัติ ${mo.compliancePct}%)${stuChunks.length > 1 ? ` · แผ่น ${cIdx + 1}/${stuChunks.length}` : ''}</div>
            </div>
            <table class="grid">
              <thead>
                <tr>
                  <th style="width:3.4%;">เลขที่</th>
                  <th style="width:18%;">ชื่อ - สกุล</th>
                  ${days.map((d) => `<th class="dth">${d}</th>`).join('')}
                  <th style="width:5.4%;">รวมวัน</th>
                  <th style="width:5.4%;">ร้อยละ</th>
                </tr>
              </thead>
              <tbody>${rowsHtml || `<tr><td colspan="${days.length + 4}" class="c">ไม่มีข้อมูลนักเรียน</td></tr>`}</tbody>
            </table>
            <div class="legend-strip">
              <span>สัญลักษณ์: ${isMilk ? '✓ = ดื่มหมดกล่อง · ½ = ดื่มบางส่วน · ✗ = ไม่ดื่ม · ข = ขาดเรียน' : '✓ = แปรงฟันแล้ว · ✗ = ไม่ได้แปรง · ข = ขาดเรียน'}</span>
              <span>วันบันทึกจริงในเดือนนี้: ${mo.savedDaysCount} วัน</span>
            </div>
          </div>
          <div>
            ${cIdx === stuChunks.length - 1 ? sigBlock : ''}
            <div class="page-footer-bar"><span>${esc(footerLine)}</span><span>${esc(actTitle)} · ${esc(mLabel)}</span></div>
          </div>
        </section>`);
      });
    }
  };

  // 2. MILK LEDGER PAGES
  if (sections.includeMilk) {
    appendMonthlyActivityPages('milk', milkMonths, 'ส่วนที่ 1:');
  }

  // 3. BRUSHING LEDGER PAGES
  if (sections.includeBrushing) {
    appendMonthlyActivityPages('brushing', brushingMonths, 'ส่วนที่ 2:');
  }

  // 4. WEIGHT, HEIGHT & BMI CALCULATION PAGES (MOPH STANDARD)
  if (sections.includeGrowthBmi) {
    const perPage = 18;
    const chunks: UnifiedGrowthStudentRowDto[][] = [];
    for (let i = 0; i < Math.max(1, growthRows.length); i += perPage) {
      chunks.push(growthRows.slice(i, i + perPage));
    }
    const measuredOnly = growthRows.filter((r) => r.weight_kg !== null && r.height_cm !== null);
    const avgWeight =
      measuredOnly.length > 0
        ? (measuredOnly.reduce((s, r) => s + (r.weight_kg || 0), 0) / measuredOnly.length).toFixed(1)
        : '-';
    const avgHeight =
      measuredOnly.length > 0
        ? (measuredOnly.reduce((s, r) => s + (r.height_cm || 0), 0) / measuredOnly.length).toFixed(1)
        : '-';
    const avgBmiVal =
      measuredOnly.length > 0
        ? (measuredOnly.reduce((s, r) => s + (r.bmi || 0), 0) / measuredOnly.length).toFixed(2)
        : '-';

    chunks.forEach((chunk, cIdx) => {
      const rowsHtml = chunk
        .map((r) => {
          const wDiff =
            r.weight_delta_kg !== null
              ? `${r.weight_delta_kg >= 0 ? '+' : ''}${r.weight_delta_kg}`
              : '-';
          const hDiff =
            r.height_delta_cm !== null
              ? `${r.height_delta_cm >= 0 ? '+' : ''}${r.height_delta_cm}`
              : '-';
          const passCls =
            r.meets_moph_standard === true
              ? 'sym-ok'
              : r.meets_moph_standard === false
              ? 'sym-no'
              : 'sym-abs';
          return `<tr>
            <td class="c">${r.student_number}</td>
            <td class="c" style="font-size:11.5pt;">${esc(r.student_code)}</td>
            <td class="nm">${esc(r.full_name)}</td>
            <td class="c">${r.gender === 'M' ? 'ชาย' : 'หญิง'}</td>
            <td class="c b">${r.weight_kg !== null ? r.weight_kg.toFixed(1) : '-'}</td>
            <td class="c b">${r.height_cm !== null ? r.height_cm.toFixed(1) : '-'}</td>
            <td class="c b">${r.bmi !== null ? r.bmi.toFixed(2) : '-'}</td>
            <td class="c" style="font-size:11.5pt;">${esc(wDiff)} / ${esc(hDiff)}</td>
            <td class="c b">${esc(r.wfh_status)}</td>
            <td class="c">${esc(r.hfa_status)}</td>
            <td class="c b ${passCls}">${r.meets_moph_standard === true ? 'ผ่านเกณฑ์ สธ.' : r.meets_moph_standard === false ? 'ควรดูแลติดตาม' : 'รอชั่ง-วัด'}</td>
          </tr>`;
        })
        .join('');

      pages.push(`<section class="a4-page ledger-page">
        <div>
          <div class="lhdr">
            <div class="lh1">ส่วนที่ 3: ทะเบียนบันทึกและคำนวณน้ำหนัก ส่วนสูง ค่า BMI และเกณฑ์กรมอนามัย (สธ.)</div>
            <div class="lh2">${esc(schoolName)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)} (${esc(academicYearLabel)})${chunks.length > 1 ? ` · แผ่น ${cIdx + 1}/${chunks.length}` : ''}</div>
            <div class="lh3">สูตรคำนวณ: BMI = น้ำหนัก (กก.) ÷ [ส่วนสูง (ม.)]² · ชั่ง-วัดแล้ว <b>${measuredOnly.length}/${growthRows.length} คน</b> · เฉลี่ย นน. <b>${avgWeight} กก.</b> · สส. <b>${avgHeight} ซม.</b> · BMI เฉลี่ย <b>${avgBmiVal}</b></div>
          </div>
          <table class="grid">
            <thead>
              <tr>
                <th style="width:4.5%;">เลขที่</th>
                <th style="width:8.5%;">รหัส นร.</th>
                <th style="width:20%;">ชื่อ - สกุล</th>
                <th style="width:5%;">เพศ</th>
                <th style="width:7.5%;">น้ำหนัก (กก.)</th>
                <th style="width:7.5%;">ส่วนสูง (ซม.)</th>
                <th style="width:7.5%;">ค่า BMI</th>
                <th style="width:9.5%;">เพิ่ม/ลด (กก./ซม.)</th>
                <th style="width:10%;">เกณฑ์ นน./สส.</th>
                <th style="width:10%;">เกณฑ์ สส./อายุ</th>
                <th style="width:10%;">ผลประเมิน สธ.</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div>
          ${cIdx === chunks.length - 1 ? sigBlock : ''}
          <div class="page-footer-bar"><span>${esc(footerLine)}</span><span>ทะเบียนน้ำหนัก-ส่วนสูงและ BMI มาตรฐาน สธ.</span></div>
        </div>
      </section>`);
    });
  }

  // 5. COMBINED MOPH HEALTH CRITERIA ANALYSIS PAGE
  if (sections.includeHealthAnalysis) {
    const attnRows = (healthAnalysis.attentionStudents || [])
      .slice(0, 10)
      .map(
        (a) => `<tr>
          <td class="c">${a.student_number}</td>
          <td class="nm">${esc(a.full_name)}</td>
          <td class="c">${a.bmi !== null ? a.bmi : '-'}</td>
          <td class="c">${esc(a.wfh_status)} / ${esc(a.hfa_status)}</td>
          <td class="l" style="padding-left:4pt;font-size:11.5pt;">${esc(a.recommendation)}</td>
        </tr>`
      )
      .join('');

    pages.push(`<section class="a4-page analysis-page">
      <div>
        <div class="lhdr">
          <div class="lh1">ส่วนที่ 4: สรุปวิเคราะห์ภาวะสุขภาพ โภชนาการ การดื่มนม และการแปรงฟัน (เกณฑ์กรมอนามัย สธ.)</div>
          <div class="lh2">${esc(schoolName)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)} (${esc(academicYearLabel)})</div>
        </div>

        <div class="ana-kpi-row">
          <div class="ana-kpi"><div class="ana-kpi-l">ดื่มนมโรงเรียน</div><div class="ana-kpi-v" style="color:#047857;">${milkSummary.overallCompliancePct}%</div><div class="ana-kpi-s">ครบ 100% จำนวน ${milkSummary.perfect100Count} คน</div></div>
          <div class="ana-kpi"><div class="ana-kpi-l">แปรงฟันหลังอาหาร</div><div class="ana-kpi-v" style="color:#0369a1;">${brushingSummary.overallCompliancePct}%</div><div class="ana-kpi-s">ครบ 100% จำนวน ${brushingSummary.perfect100Count} คน</div></div>
          <div class="ana-kpi"><div class="ana-kpi-l">ผ่านเกณฑ์ สธ.</div><div class="ana-kpi-v" style="color:#4338ca;">${healthAnalysis.meetsMophPct}%</div><div class="ana-kpi-s">สมส่วน ${healthAnalysis.bmiNormalPct}% · สูงดีสมวัย ${healthAnalysis.heightGoodPct}%</div></div>
          <div class="ana-kpi"><div class="ana-kpi-l">BMI เฉลี่ย / เฝ้าระวัง</div><div class="ana-kpi-v" style="color:#b45309;">${healthAnalysis.avgBmi}</div><div class="ana-kpi-s">ผอม ${healthAnalysis.thinCount} · อ้วน ${healthAnalysis.obeseCount} · เตี้ย ${healthAnalysis.shortCount}</div></div>
        </div>

        <div class="ana-grid-2">
          <div class="ana-card">
            <div class="ana-card-title">การกระจายภาวะโภชนาการ น้ำหนักตามเกณฑ์ส่วนสูง (6 ระดับ กรมอนามัย)</div>
            <div class="bar-list">
              ${(healthAnalysis.wfhDistribution || [])
                .map(
                  (w) => `<div class="bar-item">
                    <div class="bar-lbl"><span>${esc(w.label)}</span><b>${w.count} คน (${w.pct}%)</b></div>
                    <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, w.pct)}%;background:${w.label === 'สมส่วน' ? '#10b981' : w.label === 'ผอม' || w.label === 'อ้วน' ? '#e11d48' : '#f59e0b'};"></div></div>
                  </div>`
                )
                .join('')}
            </div>
          </div>
          <div class="ana-card">
            <div class="ana-card-title">การกระจายส่วนสูงตามเกณฑ์อายุ (5 ระดับ กรมอนามัย)</div>
            <div class="bar-list">
              ${(healthAnalysis.hfaDistribution || [])
                .map(
                  (h) => `<div class="bar-item">
                    <div class="bar-lbl"><span>${esc(h.label)}</span><b>${h.count} คน (${h.pct}%)</b></div>
                    <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, h.pct)}%;background:${h.label.includes('สูง') ? '#0284c7' : h.label === 'เตี้ย' ? '#e11d48' : '#f59e0b'};"></div></div>
                  </div>`
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="ana-grid-bottom">
          <div class="ana-card">
            <div class="ana-card-title">รายชื่อนักเรียนกลุ่มเฝ้าระวังด้านสุขภาพและโภชนาการ (${healthAnalysis.attentionStudents.length} คน)</div>
            <table class="grid">
              <thead>
                <tr>
                  <th style="width:7%;">ที่</th>
                  <th style="width:27%;">ชื่อ - สกุล</th>
                  <th style="width:10%;">BMI</th>
                  <th style="width:22%;">เกณฑ์ นน./สส.</th>
                  <th style="width:34%;">แนวทางส่งเสริมและดูแลช่วยเหลือ</th>
                </tr>
              </thead>
              <tbody>
                ${attnRows || '<tr><td colspan="5" class="c sym-ok b" style="padding:6pt;">นักเรียนทุกคนผ่านเกณฑ์มาตรฐานกรมอนามัยดีเยี่ยม</td></tr>'}
              </tbody>
            </table>
          </div>
          <div class="ana-card">
            <div class="ana-card-title">ข้อเสนอแนะเชิงนโยบายและแผนดูแลชั้นเรียน</div>
            <ul class="rec-list">
              ${(healthAnalysis.recommendationsTh || []).map((rec) => `<li>${esc(rec)}</li>`).join('')}
            </ul>
          </div>
        </div>
      </div>
      <div>
        ${sigBlock}
        <div class="page-footer-bar"><span>${esc(footerLine)}</span><span>วิเคราะห์สุขภาพรวมตามเกณฑ์กรมอนามัย (สธ.)</span></div>
      </div>
    </section>`);
  }

  // 6. INDIVIDUAL STUDENT INTEGRATED ANALYSIS PAGES
  if (sections.includeIndividualAnalysis) {
    const perPage = 16;
    const chunks: UnifiedGrowthStudentRowDto[][] = [];
    for (let i = 0; i < Math.max(1, growthRows.length); i += perPage) {
      chunks.push(growthRows.slice(i, i + perPage));
    }
    chunks.forEach((chunk, cIdx) => {
      const rowsHtml = chunk
        .map((r) => {
          const scoreAvg = Math.round((r.milk_pct + r.brushing_pct) / 2);
          let guidance = 'มีวินัยสุขภาพดีมาก สมควรยกย่องเป็นแบบอย่างในชั้นเรียน';
          if (r.wfh_status === 'ผอม' || r.wfh_status === 'ค่อนข้างผอม') {
            guidance = 'เสริมนมโรงเรียนครบทุกวันและเพิ่มอาหารกลางวันโปรตีนสูง';
          } else if (r.wfh_status === 'เริ่มอ้วน' || r.wfh_status === 'อ้วน') {
            guidance = 'ส่งเสริมการออกกำลังกายและควบคุมอาหารหวานมันเค็ม';
          } else if (scoreAvg < 80) {
            guidance = 'กระตุ้นวินัยการดื่มนมและแปรงฟันหลังอาหารกลางวันอย่างต่อเนื่อง';
          }
          return `<tr>
            <td class="c">${r.student_number}</td>
            <td class="nm">${esc(r.full_name)}</td>
            <td class="c b">${r.milk_pct}%</td>
            <td class="c b">${r.brushing_pct}%</td>
            <td class="c">${r.weight_kg !== null ? `${r.weight_kg}/${r.height_cm}` : '-'}</td>
            <td class="c b">${r.bmi !== null ? r.bmi.toFixed(1) : '-'}</td>
            <td class="c">${esc(r.wfh_status)}</td>
            <td class="l" style="padding-left:4pt;font-size:11.5pt;">${esc(guidance)}</td>
          </tr>`;
        })
        .join('');
      pages.push(`<section class="a4-page ledger-page">
        <div>
          <div class="lhdr">
            <div class="lh1">ส่วนที่ 5: แบบวิเคราะห์ผู้เรียนรายบุคคลแบบบูรณาการ (ดื่มนม · แปรงฟัน · โภชนาการ BMI)</div>
            <div class="lh2">${esc(schoolName)} · ชั้น ${esc(gradeLabel)} · ${esc(termRangeLabel)}${chunks.length > 1 ? ` · แผ่น ${cIdx + 1}/${chunks.length}` : ''}</div>
          </div>
          <table class="grid">
            <thead>
              <tr>
                <th style="width:4.5%;">ที่</th>
                <th style="width:20%;">ชื่อ - สกุล</th>
                <th style="width:8%;">ดื่มนม (%)</th>
                <th style="width:8.5%;">แปรงฟัน (%)</th>
                <th style="width:11%;">นน./สส.</th>
                <th style="width:7%;">BMI</th>
                <th style="width:10.5%;">ภาวะโภชนาการ</th>
                <th style="width:30.5%;">สรุปผลและแนวทางส่งเสริมรายบุคคล</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div>
          ${cIdx === chunks.length - 1 ? sigBlock : ''}
          <div class="page-footer-bar"><span>${esc(footerLine)}</span><span>วิเคราะห์ผู้เรียนรายบุคคล · ชั้น ${esc(gradeLabel)}</span></div>
        </div>
      </section>`);
    });
  }

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>${esc(coverTitle)} ชั้น ${esc(gradeLabel)}</title>
  <style>
    ${OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0;
      background: ${forWord ? '#ffffff' : '#334155'};
      font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", sans-serif;
      font-size: 16pt; color: #000000;
      -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
    }
    .a4-page {
      width: 297mm; height: 210mm;
      margin: ${forWord ? '0' : '8px auto'};
      background: #ffffff;
      box-shadow: ${forWord ? 'none' : '0 10px 30px rgba(15,23,42,0.22)'};
      page-break-after: always; overflow: hidden;
    }
    .a4-page:last-child { page-break-after: auto; }
    .b { font-weight: 700; } .c { text-align: center; } .l { text-align: left; } .r { text-align: right; }
    .pp5-cover-page { padding: 10mm 12mm; color: #111; }
    .pp5-cover-box { border: 2.4pt double #222; padding: 12pt 22pt; height: 100%; display: flex; flex-direction: column; justify-content: space-between; text-align: center; }
    .pp5-logo-box { border: 1.1pt dashed #64748b; width: 68pt; height: 68pt; margin: 5pt auto 6pt; display: flex; align-items: center; justify-content: center; font-size: 11pt; color: #64748b; }
    table.pp5-summary-tbl { width: 100%; border-collapse: collapse; }
    table.pp5-summary-tbl th, table.pp5-summary-tbl td { border: 0.8pt solid #222; padding: 2.5pt 4pt; font-size: 13pt; line-height: 1.18; vertical-align: middle; }
    table.pp5-summary-tbl thead th { background: #efefef; font-weight: 700; text-align: center; }
    .cover-page { background: ${colorTh.bg}; color: #ffffff; padding: 13mm 15mm; display: flex; flex-direction: column; justify-content: space-between; }
    .cover-frame { border: 2.5pt solid ${colorTh.accent}; border-radius: 14pt; padding: 11mm 14mm; height: 100%; display: flex; flex-direction: column; justify-content: space-between; background: rgba(0,0,0,0.12); }
    .cover-top { display: flex; justify-content: space-between; align-items: center; }
    .badge { background: ${colorTh.pill}; border: 1pt solid rgba(255,255,255,0.35); border-radius: 999px; padding: 3pt 12pt; font-size: 14pt; font-weight: 700; }
    .cover-center { text-align: center; }
    .cover-school { font-size: 19pt; font-weight: 700; color: ${colorTh.accent}; }
    .cover-title { font-size: 32pt; font-weight: 800; line-height: 1.12; margin: 4pt 0; text-shadow: 0 3px 12px rgba(0,0,0,0.3); }
    .cover-sub { font-size: 16pt; opacity: 0.94; margin: 2pt 0 8pt; }
    .cover-meta-pill { display: inline-block; background: #ffffff; color: #0f172a; font-weight: 800; font-size: 17pt; padding: 4pt 22pt; border-radius: 999px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin-top: 10pt; }
    .kpi { background: rgba(255,255,255,0.14); border: 1pt solid rgba(255,255,255,0.28); border-radius: 10pt; padding: 6pt 8pt; text-align: center; }
    .kpi-l { font-size: 12pt; opacity: 0.9; }
    .kpi-v { font-size: 19pt; font-weight: 800; color: ${colorTh.accent}; line-height: 1.1; }
    .strength-box { background: rgba(255,255,255,0.95); color: #0f172a; border-radius: 10pt; padding: 7pt 12pt; margin-top: 8pt; text-align: left; }
    .strength-title { font-size: 13.5pt; font-weight: 800; margin-bottom: 2pt; }
    .strength-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 14pt; font-size: 12pt; font-weight: 600; }
    .cover-bottom { display: flex; justify-content: space-between; align-items: flex-end; font-size: 14pt; border-top: 1pt solid rgba(255,255,255,0.3); padding-top: 7pt; }
    .ledger-page, .analysis-page { padding: 7.5mm 10mm 6.5mm 10mm; display: flex; flex-direction: column; justify-content: space-between; color: #000000; }
    .lhdr { text-align: center; line-height: 1.22; margin-bottom: 4pt; }
    .lh1 { font-size: 17.5pt; font-weight: 700; }
    .lh2 { font-size: 15pt; font-weight: 700; }
    .lh3 { font-size: 13.5pt; color: #1e293b; }
    table.grid { width: 100%; border-collapse: collapse; table-layout: fixed; border: 1.1pt solid #000; }
    table.grid th, table.grid td { border: 0.7pt solid #000; padding: 1.2pt 2pt; font-size: 12.5pt; line-height: 1.1; vertical-align: middle; }
    table.grid thead th { font-weight: 700; text-align: center; background: #f8fafc; }
    .dth { width: 2.1%; font-size: 11pt !important; font-weight: 700; text-align: center; }
    .dtd { font-size: 11.5pt !important; font-weight: 700; }
    .sym-ok { color: #047857; } .sym-half { color: #b45309; } .sym-no { color: #be123c; } .sym-abs { color: #64748b; }
    .nm { padding-left: 4pt !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .legend-strip { display: flex; justify-content: space-between; font-size: 11.5pt; color: #334155; margin-top: 3pt; font-weight: 600; }
    .ana-kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7pt; margin-bottom: 5pt; }
    .ana-kpi { border: 0.9pt solid #334155; border-radius: 6pt; padding: 4.5pt 7pt; text-align: center; background: #f8fafc; }
    .ana-kpi-l { font-size: 12pt; font-weight: 700; color: #334155; }
    .ana-kpi-v { font-size: 17pt; font-weight: 700; line-height: 1.08; margin: 1pt 0; }
    .ana-kpi-s { font-size: 10.5pt; color: #475569; }
    .ana-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; margin-bottom: 5pt; }
    .ana-grid-bottom { display: grid; grid-template-columns: 1.45fr 1fr; gap: 8pt; }
    .ana-card { border: 0.8pt solid #94a3b8; border-radius: 8pt; padding: 6pt 8pt; background: #fff; }
    .ana-card-title { font-size: 13pt; font-weight: 800; color: #0f172a; margin-bottom: 3pt; }
    .bar-list { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 10pt; }
    .bar-item { font-size: 11.5pt; }
    .bar-lbl { display: flex; justify-content: space-between; margin-bottom: 1pt; }
    .bar-track { height: 6pt; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; }
    .rec-list { margin: 2pt 0 0 14pt; padding: 0; font-size: 12pt; line-height: 1.28; }
    .sig-row { margin-top: 6pt; display: flex; gap: 22pt; padding: 0 18mm 2mm 18mm; }
    .sig-box { text-align: center; font-size: 13.5pt; line-height: 1.28; min-width: 185pt; }
    .sig-name { font-weight: 700; }
    .sig-date { font-size: 12pt; color: #334155; }
    .page-footer-bar { display: flex; justify-content: space-between; font-size: 10.5pt; color: #64748b; border-top: 0.5pt solid #cbd5e1; padding-top: 2pt; margin-top: 3pt; }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { margin: 0 !important; box-shadow: none !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : ''}">
    ${pages.join('\n') || '<section class="a4-page ledger-page"><div class="c b" style="margin:auto;">กรุณาเลือกอย่างน้อย 1 หัวข้อเพื่อออกรายงาน</div></section>'}
  </div>
</body>
</html>`;
}
