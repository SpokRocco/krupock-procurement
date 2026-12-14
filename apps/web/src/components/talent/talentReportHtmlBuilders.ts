import {
  OBEC_ETHICAL_CAUTION_TH,
  OBEC_MANUAL_CITATION,
  OBEC_TALENT_DOMAIN_MAP,
  OBEC_TALENT_DOMAINS,
  type ObecTalentDomainKey,
  type ObecTalentLevelBand,
  type SpecificScoringResult,
} from '@obec/shared';
import {
  renderTalentSpiderSvg,
  type TalentSpiderOverlaySeries,
} from './TalentSpiderWebChart';
import { buildA4AutoFitScript } from '../../lib/pdfGenerator';

export type TalentReportTemplateKind =
  | 'INDIVIDUAL_A4_P'
  | 'GRADE_A4_L'
  | 'LEVEL_GROUP_A4_L'
  | 'SCHOOL_A4_L';

export interface TalentAnalyticsPayload {
  school_name: string;
  affiliation: string;
  director_name: string;
  academic_year: string;
  scope: 'school' | 'level_group' | 'grade' | 'student';
  scope_title: string;
  summary: {
    totalStudents: number;
    assessedStudents: number;
    unassessedStudents: number;
    coveragePct: number;
    withStandoutTalent: number;
    multiTalentCount: number;
    prelimSessionsCount: number;
    specificSessionsCount: number;
    studentSelfCount: number;
    teacherObserverCount: number;
    audioAssistedCount: number;
  };
  spiderWeb: Array<{
    domainKey: ObecTalentDomainKey;
    nameTh: string;
    shortTh: string;
    colorHex: string;
    emoji: string;
    avgPct: number;
    schoolAvgPct: number;
    passedCount: number;
    confirmedCount: number;
  }>;
  talentGroups: Array<{
    domainKey: ObecTalentDomainKey;
    nameTh: string;
    shortTh: string;
    groupLabelTh: string;
    colorHex: string;
    softBgHex: string;
    emoji: string;
    memberCount: number;
    confirmedCount: number;
    members: Array<{
      student_id: string;
      student_number: number;
      student_code: string;
      full_name: string;
      grade_level: string;
      room_number: string;
      prelim_score: number;
      prelim_max: number;
      prelim_pct: number;
      specific_verdict: string | null;
      specific_verdict_th: string | null;
      specific_pct: number | null;
      tier: 'CONFIRMED' | 'HIGH_PRELIM' | 'PASSED_PRELIM';
    }>;
  }>;
  levelGroupComparison: Array<{
    key: string;
    labelTh: string;
    shortTh: string;
    grades: string[];
    totalStudents: number;
    assessedStudents: number;
    withStandoutTalent: number;
    topDomainShortTh: string;
    domainAverages: Record<string, number>;
    domainPassedCounts: Record<string, number>;
  }>;
  gradeComparison: Array<{
    grade_level: string;
    level_group: string;
    level_band: ObecTalentLevelBand;
    totalStudents: number;
    assessedStudents: number;
    withStandoutTalent: number;
    topDomainShortTh: string;
    domainAverages: Record<string, number>;
    domainPassedCounts: Record<string, number>;
  }>;
  students: Array<{
    student_id: string;
    student_code: string;
    student_number: number;
    full_name: string;
    grade_level: string;
    room_number: string;
    level_group: string;
    level_band: ObecTalentLevelBand;
    assessed: boolean;
    has_prelim: boolean;
    used_audio_reader: boolean;
    prelim_scores: Record<
      ObecTalentDomainKey,
      { score: number; maxScore: number; passScore: number; pct: number; passed: boolean }
    >;
    passed_domains: ObecTalentDomainKey[];
    confirmed_specific_domains: ObecTalentDomainKey[];
    standout_domains: ObecTalentDomainKey[];
    specific_by_domain: Partial<Record<ObecTalentDomainKey, SpecificScoringResult>>;
  }>;
  selectedStudentDetail: {
    student_id: string;
    student_code: string;
    student_number: number;
    full_name: string;
    grade_level: string;
    room_number: string;
    level_band: ObecTalentLevelBand;
    assessed: boolean;
    has_prelim: boolean;
    used_audio_reader: boolean;
    prelim_scores: Record<
      ObecTalentDomainKey,
      { score: number; maxScore: number; passScore: number; pct: number; passed: boolean }
    >;
    passed_domains: ObecTalentDomainKey[];
    confirmed_specific_domains: ObecTalentDomainKey[];
    standout_domains: ObecTalentDomainKey[];
    specific_by_domain: Partial<Record<ObecTalentDomainKey, SpecificScoringResult>>;
    consistency: {
      consistentCount: number;
      totalDomains: number;
      overallConsistent: boolean;
    } | null;
    recommendations: Array<{
      domainKey: ObecTalentDomainKey;
      nameTh: string;
      shortTh: string;
      prelimPct: number;
      specificVerdictTh: string | null;
      classroomStrategies: string[];
      enrichmentActivities: string[];
      parentHomeSupport: string[];
      recommendedToolsAndClubs: string[];
      careerPathways: string[];
    }>;
  } | null;
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSharedObecA4Styles(orientation: 'portrait' | 'landscape'): string {
  const dims =
    orientation === 'landscape'
      ? 'width: 297mm; height: 210mm; padding: 8mm 10mm; overflow: hidden;'
      : 'width: 210mm; height: 297mm; padding: 9mm 11mm; overflow: hidden;';
  return `
    <style>
      @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; }
      @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
      @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; }
      @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
      @page { size: A4 ${orientation}; margin: 0; }
      * { box-sizing: border-box; }
      body {
        font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", sans-serif;
        font-size: 16pt;
        font-weight: 400;
        line-height: 1.32;
        color: #111827;
        margin: 0;
        padding: 14px;
        background: #cbd5e1;
      }
      .a4-page {
        background: #ffffff;
        font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", sans-serif;
        font-size: 16pt;
        font-weight: 400;
        line-height: 1.32;
        color: #111827;
        ${dims}
        margin: 0 auto 14px auto;
        box-shadow: 0 10px 30px rgba(15,23,42,0.22);
        page-break-after: always;
        break-after: page;
        position: relative;
      }
      .a4-fit-content {
        min-height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .a4-page:last-child { page-break-after: auto; break-after: auto; }
      .doc-title { font-size: 18pt; font-weight: 700; text-align: center; line-height: 1.2; margin: 0 0 2pt; color: #0f172a; }
      .doc-sub { font-size: 16pt; font-weight: 700; text-align: center; line-height: 1.24; margin: 0 0 2pt; color: #1e293b; }
      .doc-meta { font-size: 15pt; font-weight: 400; text-align: center; line-height: 1.24; margin: 0 0 6pt; color: #334155; }
      .sec-h { font-size: 16pt; font-weight: 700; margin: 6pt 0 3pt; color: #0f172a; border-left: 3pt solid #312e81; padding-left: 6pt; line-height: 1.24; }
      .info-box {
        border: 0.9pt solid #334155;
        background: #f8fafc;
        border-radius: 4pt;
        padding: 4pt 8pt;
        margin: 4pt 0 6pt;
        font-size: 16pt;
        line-height: 1.3;
      }
      .caution-box {
        border: 0.8pt dashed #b45309;
        background: #fffbeb;
        border-radius: 4pt;
        padding: 4pt 8pt;
        margin-top: 6pt;
        font-size: 13.5pt;
        line-height: 1.28;
        color: #78350f;
      }
      table { width: 100%; border-collapse: collapse; table-layout: auto; }
      th, td {
        border: 0.75pt solid #1e293b;
        padding: 2pt 4pt;
        font-size: 14pt;
        line-height: 1.24;
        vertical-align: middle;
      }
      th { background: #eef2ff; font-weight: 700; text-align: center; color: #0f172a; }
      td { font-weight: 400; }
      .t-compact th, .t-compact td { font-size: 12.5pt; padding: 1.8pt 2.8pt; line-height: 1.2; }
      .c { text-align: center; }
      .l { text-align: left; }
      .r { text-align: right; }
      .b { font-weight: 700; }
      .pass-tag { display: inline-block; padding: 0 5pt; border-radius: 999px; background: #dcfce7; color: #166534; font-weight: 700; font-size: 12.5pt; }
      .normal-tag { color: #64748b; font-size: 12.5pt; }
      .spider-wrap { text-align: center; border: 0.8pt solid #cbd5e1; border-radius: 6pt; padding: 4pt 6pt; background: #ffffff; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; align-items: start; }
      .rec-card {
        border: 0.8pt solid #cbd5e1;
        border-radius: 5pt;
        padding: 5pt 8pt;
        margin-bottom: 5pt;
        background: #ffffff;
        page-break-inside: avoid;
      }
      .rec-title { font-size: 16pt; font-weight: 700; color: #1e1b4b; margin: 0 0 2pt; }
      .rec-list { margin: 1pt 0 2pt 14pt; padding: 0; font-size: 14.5pt; line-height: 1.28; }
      .sig-table { width: 100%; border: none; margin-top: 8pt; }
      .sig-table td { border: none !important; text-align: center; vertical-align: top; font-size: 15pt; line-height: 1.3; padding: 2pt 4pt; }
      .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6pt; margin: 4pt 0 6pt; }
      .kpi-box { border: 0.8pt solid #94a3b8; border-radius: 5pt; padding: 4pt 6pt; text-align: center; background: #f8fafc; }
      .kpi-l { font-size: 13pt; color: #475569; }
      .kpi-v { font-size: 18pt; font-weight: 700; color: #1e1b4b; line-height: 1.15; }
      @media print {
        body { background: #fff !important; padding: 0 !important; }
        .a4-page { margin: 0 !important; box-shadow: none !important; }
      }
    </style>
  `;
}

function buildSignatureBlockHtml(params: {
  researcherName: string;
  directorName: string;
  schoolName: string;
  includeParent?: boolean;
}): string {
  const { researcherName, directorName, schoolName, includeParent } = params;
  return `
    <table class="sig-table">
      <tr>
        <td style="width:${includeParent ? '33%' : '50%'};">
          ลงชื่อ ....................................................<br/>
          (${esc(researcherName || '....................................................')})<br/>
          ครูผู้ประเมิน / ผู้ดำเนินการวิจัย
        </td>
        ${
          includeParent
            ? `<td style="width:33%;">
                ลงชื่อ ....................................................<br/>
                (....................................................)<br/>
                ผู้ปกครองนักเรียน (รับทราบ)
              </td>`
            : ''
        }
        <td style="width:${includeParent ? '34%' : '50%'};">
          ลงชื่อ ....................................................<br/>
          (${esc(directorName || '....................................................')})<br/>
          ผู้อำนวยการ${esc(schoolName)}
        </td>
      </tr>
    </table>
  `;
}

export function buildObecTalentA4Html(params: {
  template: TalentReportTemplateKind;
  analytics: TalentAnalyticsPayload;
  researcherName: string;
  dateLabelTh: string;
  overlaySeries?: TalentSpiderOverlaySeries[];
}): string {
  const { template, analytics, researcherName, dateLabelTh, overlaySeries } = params;
  const schoolName = analytics.school_name || 'โรงเรียนบ้านหาดเค็ด';
  const affiliation =
    analytics.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1';
  const directorName = analytics.director_name || '';

  // =========================================================================
  // 1. INDIVIDUAL STUDENT OBEC A4 PORTRAIT REPORT (2 PAGES: SPIDER+SCORES / PLAN)
  // =========================================================================
  if (template === 'INDIVIDUAL_A4_P') {
    const stu = analytics.selectedStudentDetail;
    if (!stu) {
      return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>${buildSharedObecA4Styles('portrait')}</head><body><div class="a4-page" data-orientation="portrait"><p class="doc-title">ยังไม่มีข้อมูลนักเรียนสำหรับออกรายงาน</p></div></body></html>`;
    }

    const schoolAvgByKey = new Map(analytics.spiderWeb.map((x) => [x.domainKey, x.schoolAvgPct]));
    const spiderSvg = renderTalentSpiderSvg(
      OBEC_TALENT_DOMAINS.map((m) => ({
        domainKey: m.key,
        shortTh: m.shortTh,
        colorHex: m.colorHex,
        pct: stu.prelim_scores[m.key]?.pct || 0,
        comparePct: schoolAvgByKey.get(m.key) ?? 0,
        passed: stu.prelim_scores[m.key]?.passed || false,
      })),
      {
        width: 520,
        height: overlaySeries && overlaySeries.length > 3 ? 316 : 298,
        primaryLabel: stu.full_name,
        compareLabel: 'ค่าเฉลี่ยโรงเรียน',
        series: overlaySeries && overlaySeries.length >= 2 ? overlaySeries : undefined,
      }
    );

    const standoutLabels =
      stu.standout_domains.length > 0
        ? stu.standout_domains.map((k) => OBEC_TALENT_DOMAIN_MAP[k].nameTh).join(' · ')
        : 'พัฒนาการสมวัย (ยังไม่ผ่านเกณฑ์เฉพาะด้าน ≥ 50%)';

    const specificEntries = Object.values(stu.specific_by_domain || {}).filter(
      (x): x is SpecificScoringResult => Boolean(x)
    );

    const page1 = `
      <div class="a4-page" data-orientation="portrait">
        <div>
          <div class="doc-title">แบบรายงานผลการสำรวจแววความสามารถพิเศษรายบุคคล (มาตรฐาน สพฐ.)</div>
          <div class="doc-sub">${esc(schoolName)} · สังกัด${esc(affiliation)}</div>
          <div class="doc-meta">ปีการศึกษา ${esc(analytics.academic_year)} · ฉบับ${
            stu.level_band === 'SECONDARY' ? 'ระดับมัธยมศึกษา (58 ข้อ)' : 'ระดับประถมศึกษา (56 ข้อ)'
          } · วันที่ออกรายงาน ${esc(dateLabelTh)}</div>

          <div class="info-box">
            <b>ชื่อ-สกุลนักเรียน:</b> ${esc(stu.full_name)} &nbsp;&nbsp;
            <b>ชั้น:</b> ${esc(stu.grade_level)} &nbsp;&nbsp;
            <b>เลขที่:</b> ${stu.student_number} &nbsp;&nbsp;
            <b>รหัสนักเรียน:</b> ${esc(stu.student_code || '-')}<br/>
            <b>กลุ่มแววความสามารถพิเศษที่โดดเด่น:</b> <span class="b" style="color:#065f46;">${esc(
              standoutLabels
            )}</span>
            ${
              stu.consistency
                ? `<br/><b>ความสอดคล้องครู–นักเรียน (เกณฑ์ข้อ 3.1 สพฐ.):</b> สอดคล้อง ${stu.consistency.consistentCount}/${stu.consistency.totalDomains} ด้าน (${
                    stu.consistency.overallConsistent ? 'สอดคล้องกันดี' : 'ควรสังเกตเพิ่มเติมร่วมกัน'
                  })`
                : ''
            }
          </div>

          <div class="sec-h">1. แผนผังใยแมงมุม (Spider Web) แสดงแววความสามารถพิเศษ 8 ด้าน</div>
          <div class="spider-wrap">${spiderSvg}</div>

          <div class="sec-h">2. ผลการประเมินและเกณฑ์การแปลผลแบบสำรวจขั้นต้น 8 ด้าน (เกณฑ์ผ่าน ≥ ร้อยละ 50)</div>
          <table>
            <thead>
              <tr>
                <th style="width:6%;">ที่</th>
                <th style="width:36%;">องค์ประกอบความสามารถพิเศษ 8 ด้าน สพฐ.</th>
                <th style="width:12%;">คะแนนที่ได้</th>
                <th style="width:11%;">เกณฑ์ผ่าน</th>
                <th style="width:11%;">ร้อยละ</th>
                <th style="width:24%;">ผลการแปลความหมาย</th>
              </tr>
            </thead>
            <tbody>
              ${OBEC_TALENT_DOMAINS.map((m, idx) => {
                const sc = stu.prelim_scores[m.key];
                const sp = stu.specific_by_domain[m.key];
                const statusHtml = sp
                  ? `<span class="pass-tag">${esc(sp.verdictLabelTh)}</span>`
                  : sc?.passed
                  ? `<span class="pass-tag">ผ่านเกณฑ์ (มีแววขั้นต้น)</span>`
                  : `<span class="normal-tag">พัฒนาการตามวัย</span>`;
                return `<tr>
                  <td class="c">${idx + 1}</td>
                  <td class="l b">${esc(m.nameTh)}</td>
                  <td class="c b">${sc?.score ?? 0} / ${sc?.maxScore || '-'}</td>
                  <td class="c">≥ ${sc?.passScore || '-'}</td>
                  <td class="c b">${sc ? `${sc.pct.toFixed(1)}%` : '-'}</td>
                  <td class="c">${statusHtml}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>

          ${
            specificEntries.length > 0
              ? `
            <div class="sec-h">3. ผลการประเมินแบบสำรวจเจาะลึกเฉพาะด้าน (ตาราง ${
              stu.level_band === 'SECONDARY' ? '5' : '4'
            } สพฐ.)</div>
            <table class="t-compact">
              <thead>
                <tr>
                  <th>ด้านที่ประเมินเฉพาะทาง</th>
                  <th>คะแนนรวมทั้งฉบับ</th>
                  <th>ด้านความชอบ/สนใจ</th>
                  <th>ด้านความสามารถเฉพาะด้าน</th>
                  <th>สรุปผลการแปลความหมาย</th>
                </tr>
              </thead>
              <tbody>
                ${specificEntries
                  .map(
                    (sp) => `<tr>
                      <td class="b">${esc(OBEC_TALENT_DOMAIN_MAP[sp.domainKey]?.nameTh)}</td>
                      <td class="c">${sp.totalScore}/${sp.totalMax} (${sp.totalPct}%)</td>
                      <td class="c">${sp.interestScore}/${sp.interestMax} (${sp.interestPct}%)</td>
                      <td class="c">${sp.abilityScore}/${sp.abilityMax} (${sp.abilityPct}%)</td>
                      <td class="c b">${esc(sp.verdictLabelTh)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          `
              : ''
          }
        </div>
        <div style="font-size:12pt;color:#64748b;text-align:right;">แผ่นที่ 1 / 2 · ${esc(
          schoolName
        )} (ระบบงานวิจัยวัดแววความสามารถพิเศษ KRUPOCK.COM)</div>
      </div>
    `;

    const recsToShow = stu.recommendations.slice(0, 3);
    const page2 = `
      <div class="a4-page" data-orientation="portrait">
        <div>
          <div class="doc-title">ข้อเสนอแนะและแนวทางการพัฒนาศักยภาพรายบุคคลตามความโดดเด่น</div>
          <div class="doc-sub">นักเรียน: ${esc(stu.full_name)} · ชั้น ${esc(
      stu.grade_level
    )} · ปีการศึกษา ${esc(analytics.academic_year)}</div>

          ${
            recsToShow.length === 0
              ? `<div class="info-box">ยังไม่มีข้อมูลการประเมินขั้นต้นครบถ้วน แนะนำให้นักเรียนหรือครูผู้สอนดำเนินการประเมินแบบสำรวจแววความสามารถพิเศษขั้นต้น เพื่อให้ระบบวิเคราะห์แนวทางส่งเสริมเฉพาะบุคคลอย่างแม่นยำ</div>`
              : recsToShow
                  .map(
                    (rec, i) => `
                <div class="rec-card">
                  <div class="rec-title">${i + 1}. แนวทางส่งเสริม${esc(rec.nameTh)} (คะแนนร้อยละ ${rec.prelimPct.toFixed(
                      1
                    )}%${rec.specificVerdictTh ? ` · ${esc(rec.specificVerdictTh)}` : ''})</div>
                  <div style="font-size:14.5pt;"><b>แนวทางการจัดการเรียนรู้ในชั้นเรียน:</b></div>
                  <ul class="rec-list">
                    ${rec.classroomStrategies
                      .slice(0, 3)
                      .map((s) => `<li>${esc(s)}</li>`)
                      .join('')}
                  </ul>
                  <div style="font-size:14.5pt;"><b>กิจกรรมเสริมศักยภาพ / โครงงาน / ชุมนุมแนะนำ:</b></div>
                  <ul class="rec-list">
                    ${rec.enrichmentActivities
                      .slice(0, 2)
                      .map((s) => `<li>${esc(s)}</li>`)
                      .join('')}
                  </ul>
                  <div style="font-size:14.5pt;"><b>การส่งเสริมร่วมกับผู้ปกครองที่บ้าน:</b> ${esc(
                    rec.parentHomeSupport.slice(0, 2).join(' · ')
                  )}</div>
                  <div style="font-size:14pt;color:#334155;"><b>แนวทางต่อยอดและอาชีพในอนาคต:</b> ${esc(
                    rec.careerPathways.join(' / ')
                  )}</div>
                </div>
              `
                  )
                  .join('')
          }

          <div class="caution-box">
            <b>ข้อควรระวังตามจริยธรรมการวัดและประเมินผล สพฐ.:</b> ${esc(OBEC_ETHICAL_CAUTION_TH)}
          </div>
        </div>

        <div>
          ${buildSignatureBlockHtml({
            researcherName,
            directorName,
            schoolName,
            includeParent: true,
          })}
          <div style="font-size:11.5pt;color:#64748b;text-align:center;margin-top:6pt;">
            อ้างอิง: ${esc(OBEC_MANUAL_CITATION)} · แผ่นที่ 2 / 2
          </div>
        </div>
      </div>
    `;

    return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/><title>รายงานวัดแววรายบุคคล_${esc(
      stu.full_name
    )}</title>${buildSharedObecA4Styles('portrait')}</head><body data-orientation="portrait">${page1}${page2}</body></html>`;
  }

  // =========================================================================
  // 2. GRADE / LEVEL GROUP / SCHOOL-WIDE A4 LANDSCAPE REPORTS
  // =========================================================================
  const reportTitle =
    template === 'GRADE_A4_L'
      ? `แบบรายงานสรุปผลและแยกกลุ่มแววความสามารถพิเศษ — ${analytics.scope_title}`
      : template === 'LEVEL_GROUP_A4_L'
      ? `แบบรายงานวิเคราะห์เปรียบเทียบแววความสามารถพิเศษระดับช่วงชั้น — ${analytics.scope_title}`
      : `แบบรายงานภาพรวมการสำรวจแววความสามารถพิเศษระดับสถานศึกษา (8 ด้าน สพฐ.)`;

  const legendScopeLabel =
    template === 'SCHOOL_A4_L'
      ? 'ค่าเฉลี่ยทั้งโรงเรียน'
      : template === 'GRADE_A4_L'
      ? analytics.scope_title
      : analytics.scope_title;

  const mainSpiderSvg = renderTalentSpiderSvg(
    analytics.spiderWeb.map((a) => ({
      domainKey: a.domainKey,
      shortTh: a.shortTh,
      colorHex: a.colorHex,
      pct: a.avgPct,
      comparePct: template === 'SCHOOL_A4_L' ? undefined : a.schoolAvgPct,
      passed: a.avgPct >= 50,
    })),
    {
      width: 490,
      height: overlaySeries && overlaySeries.length > 3 ? 298 : 278,
      primaryLabel: legendScopeLabel,
      compareLabel: 'เฉลี่ยทั้งโรงเรียน',
      series: overlaySeries && overlaySeries.length >= 2 ? overlaySeries : undefined,
    }
  );

  // Page 1: KPI + Spider Web + Summary Comparison Table
  const page1TableHtml =
    template === 'GRADE_A4_L'
      ? `
      <div class="sec-h">2. ตารางคะแนนร้อยละ 8 ด้าน และแววความสามารถพิเศษเด่นรายบุคคล (${analytics.students.length} คน)</div>
      <table class="t-compact">
        <thead>
          <tr>
            <th style="width:4%;">ที่</th>
            <th style="width:20%;">ชื่อ - สกุลนักเรียน</th>
            ${OBEC_TALENT_DOMAINS.map((d) => `<th style="width:6.2%;">${esc(d.shortTh.replace('ด้าน', ''))}</th>`).join('')}
            <th style="width:26%;">กลุ่มความสามารถพิเศษเด่น (≥50%)</th>
          </tr>
        </thead>
        <tbody>
          ${analytics.students
            .slice(0, 18)
            .map(
              (s) => `<tr>
                <td class="c">${s.student_number}</td>
                <td class="l b">${esc(s.full_name)}</td>
                ${OBEC_TALENT_DOMAINS.map((d) => {
                  const sc = s.prelim_scores[d.key];
                  const val = s.has_prelim ? `${Math.round(sc?.pct || 0)}%` : '-';
                  return `<td class="c ${sc?.passed ? 'b' : ''}" style="${
                    sc?.passed ? 'background:#dcfce7;color:#166534;' : ''
                  }">${val}</td>`;
                }).join('')}
                <td class="l">${
                  s.standout_domains.length > 0
                    ? esc(s.standout_domains.map((k) => OBEC_TALENT_DOMAIN_MAP[k].shortTh).join(', '))
                    : s.assessed
                    ? 'พัฒนาการตามวัย'
                    : 'รอประเมิน'
                }</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `
      : `
      <div class="sec-h">2. ตารางเปรียบเทียบคะแนนเฉลี่ยร้อยละ 8 ด้าน แยกตาม${
        template === 'LEVEL_GROUP_A4_L' ? 'ระดับชั้นในช่วงชั้น' : 'ช่วงชั้นและระดับชั้นทั้งโรงเรียน'
      }</div>
      <table class="t-compact">
        <thead>
          <tr>
            <th style="width:16%;">${template === 'LEVEL_GROUP_A4_L' ? 'ระดับชั้น' : 'ช่วงชั้น / ระดับชั้น'}</th>
            <th style="width:8%;">ประเมินแล้ว</th>
            ${OBEC_TALENT_DOMAINS.map((d) => `<th style="width:7.5%;">${esc(d.shortTh.replace('ด้าน', ''))}</th>`).join('')}
            <th style="width:16%;">ด้านที่โดดเด่นสูงสุด</th>
          </tr>
        </thead>
        <tbody>
          ${(template === 'LEVEL_GROUP_A4_L'
            ? analytics.gradeComparison.filter((g) =>
                analytics.students.some((s) => s.grade_level === g.grade_level)
              )
            : analytics.gradeComparison
          )
            .map(
              (row) => `<tr>
                <td class="l b">ชั้น ${esc(row.grade_level)}</td>
                <td class="c">${row.assessedStudents}/${row.totalStudents}</td>
                ${OBEC_TALENT_DOMAINS.map((d) => {
                  const v = Number(row.domainAverages[d.key] || 0);
                  return `<td class="c ${v >= 50 ? 'b' : ''}" style="${
                    v >= 50 ? 'background:#dcfce7;color:#166534;' : ''
                  }">${row.assessedStudents > 0 ? `${v.toFixed(0)}%` : '-'}</td>`;
                }).join('')}
                <td class="c b">${esc(row.topDomainShortTh)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;

  const landscapePage1 = `
    <div class="a4-page" data-orientation="landscape" data-auto-fit="true">
      <div class="a4-fit-content">
      <div>
        <div class="doc-title">${esc(reportTitle)}</div>
        <div class="doc-sub">${esc(schoolName)} · สังกัด${esc(affiliation)} · ปีการศึกษา ${esc(
    analytics.academic_year
  )}</div>

        <div class="kpi-row">
          <div class="kpi-box"><div class="kpi-l">นักเรียนทั้งหมดในขอบเขต</div><div class="kpi-v">${analytics.summary.totalStudents} คน</div></div>
          <div class="kpi-box"><div class="kpi-l">ประเมินแล้ว (${analytics.summary.coveragePct}%)</div><div class="kpi-v">${analytics.summary.assessedStudents} คน</div></div>
          <div class="kpi-box"><div class="kpi-l">พบแววเด่น ≥ 1 ด้าน</div><div class="kpi-v">${analytics.summary.withStandoutTalent} คน</div></div>
          <div class="kpi-box"><div class="kpi-l">พหุศักยภาพ (≥ 2 ด้าน)</div><div class="kpi-v">${analytics.summary.multiTalentCount} คน</div></div>
        </div>

        <div class="grid-2">
          <div class="spider-wrap">
            <div style="font-size:15pt;font-weight:700;color:#1e1b4b;margin-bottom:2pt;">แผนผังใยแมงมุม (Spider Web) ค่าเฉลี่ย 8 ด้าน</div>
            ${mainSpiderSvg}
          </div>
          <div>
            <div class="sec-h" style="margin-top:0;">1. สรุปจำนวนนักเรียนที่พบแววความสามารถพิเศษแยกทั้ง 8 ด้าน</div>
            <table class="t-compact">
              <thead>
                <tr>
                  <th style="width:44%;">ด้านความสามารถพิเศษ (สพฐ.)</th>
                  <th style="width:18%;">ค่าเฉลี่ย (%)</th>
                  <th style="width:19%;">ผ่านขั้นต้น (คน)</th>
                  <th style="width:19%;">ยืนยันเฉพาะด้าน</th>
                </tr>
              </thead>
              <tbody>
                ${analytics.spiderWeb
                  .map(
                    (ax) => `<tr>
                      <td class="l b">${esc(ax.nameTh)}</td>
                      <td class="c b">${ax.avgPct.toFixed(1)}%</td>
                      <td class="c b" style="color:#065f46;">${ax.passedCount} คน</td>
                      <td class="c">${ax.confirmedCount} คน</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        ${page1TableHtml}
      </div>
      <div style="font-size:11.5pt;color:#64748b;text-align:right;">แผ่นที่ 1 / 2 · วันที่พิมพ์ ${esc(
        dateLabelTh
      )}</div>
      </div>
    </div>
  `;

  // Page 2: 8-Domain Talent Grouping Directory + Pedagogical Recommendations + Official Signatures
  const landscapePage2 = `
    <div class="a4-page" data-orientation="landscape" data-auto-fit="true">
      <div class="a4-fit-content">
      <div>
        <div class="doc-title">ทะเบียนแยกกลุ่มนักเรียนตามแววความสามารถพิเศษ 8 ด้าน และแนวทางส่งเสริมพัฒนา</div>
        <div class="doc-sub">${esc(analytics.scope_title)} · ${esc(schoolName)} · ปีการศึกษา ${esc(
    analytics.academic_year
  )}</div>

        <table class="t-compact" style="margin-top:4pt;">
          <thead>
            <tr>
              <th style="width:20%;">กลุ่มความสามารถพิเศษ (8 ด้าน)</th>
              <th style="width:7%;">จำนวน</th>
              <th style="width:36%;">รายชื่อนักเรียนที่ผ่านเกณฑ์ความสามารถพิเศษในด้านนี้</th>
              <th style="width:37%;">ข้อเสนอแนะและแนวทางพัฒนาเด็กที่สอดคล้องกับความโดดเด่น</th>
            </tr>
          </thead>
          <tbody>
            ${analytics.talentGroups
              .map((grp) => {
                const domMeta = OBEC_TALENT_DOMAIN_MAP[grp.domainKey];
                const namesStr =
                  grp.members.length > 0
                    ? grp.members
                        .slice(0, 10)
                        .map(
                          (m) =>
                            `${m.full_name} (${m.grade_level} · ${Math.round(m.prelim_pct)}%${
                              m.specific_verdict === 'CONFIRMED_TALENT' ? '★' : ''
                            })`
                        )
                        .join(', ') +
                      (grp.members.length > 10 ? ` และอีก ${grp.members.length - 10} คน` : '')
                    : '— ยังไม่มีนักเรียนที่ผ่านเกณฑ์ในขอบเขตนี้ —';
                return `<tr>
                  <td class="l b">${esc(grp.nameTh)}</td>
                  <td class="c b">${grp.memberCount} คน</td>
                  <td class="l">${esc(namesStr)}</td>
                  <td class="l">${esc(domMeta.guide.summaryTh)} · กิจกรรมแนะนำ: ${esc(
                  domMeta.guide.enrichmentActivities.slice(0, 2).join(' / ')
                )}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>

        <div class="caution-box">
          <b>หมายเหตุจริยธรรมการวัดผล สพฐ.:</b> ${esc(OBEC_ETHICAL_CAUTION_TH)} · อ้างอิง: ${esc(
    OBEC_MANUAL_CITATION
  )}
        </div>
      </div>

      <div>
        ${buildSignatureBlockHtml({
          researcherName,
          directorName,
          schoolName,
          includeParent: false,
        })}
        <div style="font-size:11.5pt;color:#64748b;text-align:right;margin-top:4pt;">แผ่นที่ 2 / 2 · ระบบงานวิจัยวัดแววความสามารถพิเศษ สพฐ. (KRUPOCK.COM)</div>
      </div>
      </div>
    </div>
  `;

  return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/><title>รายงานวัดแววความสามารถพิเศษ_${esc(
    analytics.scope_title
  )}</title>${buildSharedObecA4Styles('landscape')}</head><body data-orientation="landscape">${landscapePage1}${landscapePage2}${buildA4AutoFitScript()}</body></html>`;
}
