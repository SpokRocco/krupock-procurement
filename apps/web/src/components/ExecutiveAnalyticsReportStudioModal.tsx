import React, { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  resolveObecAcademicInfoFromDate,
  resolveObecAcademicYearFromMonthKey,
} from '@obec/shared';
import {
  BarChart3,
  BookOpen,
  FileDown,
  FileText,
  Layers,
  Loader2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest, downloadGenuineDocxFromHtml } from '../lib/apiClient';
import { generateA4PdfFromIframe, OFFICIAL_TH_SARABUN_FONT_CSS, triggerBlobDownload } from '../lib/pdfGenerator';
import { formatThaiMonthKey, ThaiMonthYearPicker } from './classroom/HomeroomSetupBar';
import {
  loadSavedReportTemplateConfig,
  ReportTemplateSettingsPanel,
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from './common/ReportTemplateSettingsPanel';

export type ExecutiveReportMode = 'SEPARATE' | 'WITH_MONTHLY' | 'FULL_BOUND_BOOK';
export type ExecutiveSectionKey =
  | 'cover'
  | 'classroom'
  | 'healthMilk'
  | 'savings'
  | 'homeVisitsSdq'
  | 'procurementAssets'
  | 'gradeMatrix';

interface ExecutiveAnalyticsBundleDto {
  ok: boolean;
  generatedAt: string;
  monthKey: string;
  gradeFilter: string;
  school: {
    name: string;
    codeObec: string;
    affiliation: string;
    address: string;
    academicYear: string;
    semester: string;
    directorName: string;
    reporterName: string;
  };
  classroom: {
    totalStudents: number;
    maleCount: number;
    femaleCount: number;
    totalTeachers: number;
    pp5DocsCount: number;
    avgPp5CompletionPct: number;
  };
  healthMilk: {
    measuredCount: number;
    meetsMophCount: number;
    meetsMophPct: number;
    bmiNormalPct: number;
    heightGoodPct: number;
    avgBmi: number;
    thinCount: number;
    obeseCount: number;
    milkDaysRecorded: number;
    milkCompliancePct: number;
    milkFull: number;
    milkPartial: number;
    milkNot: number;
    spiderWeb: Array<{ axis: string; actual: number; mophTarget: number }>;
  };
  savings: {
    monthDepositTotal: number;
    cumulativeSavingsTotal: number;
    activeSaversCount: number;
    participationPct: number;
    avgPerStudentMonth: number;
    avgPerStudentCumulative: number;
    topSavers: Array<{
      student_id: string;
      full_name: string;
      grade_level: string;
      month_total: number;
      cumulative_total: number;
    }>;
  };
  homeVisitsSdq: {
    totalMapped: number;
    visitedCount: number;
    followUpCount: number;
    pendingVisitCount: number;
    visitedPct: number;
    sdqNormal: number;
    sdqRisk: number;
    sdqProblem: number;
    byVillage: Array<{ village: string; count: number; visited: number }>;
  };
  procurementAssets: {
    totalProjects: number;
    confirmedProjects: number;
    totalProcurementAmount: number;
    totalAssets: number;
    totalAssetValue: number;
    assetNormalCount: number;
    assetDamagedCount: number;
    assetRepairingCount: number;
    recentProjects: Array<{
      poNumber: string;
      egpProjectNo: string;
      title: string;
      vendorName: string;
      totalAmount: number;
      isConfirmedSaved: boolean;
    }>;
  };
  gradeMatrix: Array<{
    grade_level: string;
    student_count: number;
    male_count: number;
    female_count: number;
    pp5_count: number;
    measured_count: number;
    moph_pass_pct: number;
    month_savings: number;
    cumulative_savings: number;
    visited_count: number;
    visited_pct: number;
    sdq_watch_count: number;
  }>;
}

interface ExecutiveAnalyticsReportStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: ExecutiveReportMode;
  initialFocusSection?: Exclude<ExecutiveSectionKey, 'cover' | 'gradeMatrix'>;
  initialMonthKey?: string;
  onToast?: (msg: string) => void;
}

const SECTION_LABELS: Array<{ key: ExecutiveSectionKey; label: string }> = [
  { key: 'cover', label: 'หน้าปก & สารบัญ (A4)' },
  { key: 'classroom', label: 'บทที่ 1 ธุรการชั้นเรียน & ปพ.5' },
  { key: 'healthMilk', label: 'บทที่ 2 การดื่มนม & น้ำหนัก-ส่วนสูง (Spider-Web สธ.)' },
  { key: 'savings', label: 'บทที่ 3 การออมเงิน (ธนาคารโรงเรียน)' },
  { key: 'homeVisitsSdq', label: 'บทที่ 4 เยี่ยมบ้าน GIS & ประเมิน SDQ' },
  { key: 'procurementAssets', label: 'บทที่ 5 งานพัสดุ e-GP & ครุภัณฑ์ หค.' },
  { key: 'gradeMatrix', label: 'ภาคผนวก: ตารางเปรียบเทียบรายชั้น (อ.3–ม.3)' },
];

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtMoney(n: number): string {
  return (Number(n) || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function buildSpiderWebSvg(axes: Array<{ axis: string; actual: number; mophTarget: number }>): string {
  const cx = 148;
  const cy = 108;
  const maxR = 72;
  const n = Math.max(3, axes.length);
  const pt = (idx: number, val: number) => {
    const ang = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
    return { x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) };
  };
  const rings = [25, 50, 75, 100]
    .map((p) => {
      const pts = Array.from({ length: n }, (_, i) => pt(i, p))
        .map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`)
        .join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#cbd5e1" stroke-width="0.9" />`;
    })
    .join('');
  const spokes = Array.from({ length: n }, (_, i) => {
    const q = pt(i, 100);
    return `<line x1="${cx}" y1="${cy}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.9" />`;
  }).join('');
  const targetPoly = axes.map((a, i) => pt(i, a.mophTarget)).map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
  const actualPoly = axes.map((a, i) => pt(i, a.actual)).map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
  const labels = axes
    .map((a, i) => {
      const q = pt(i, 124);
      const anchor = q.x < cx - 10 ? 'end' : q.x > cx + 10 ? 'start' : 'middle';
      return `<text x="${q.x.toFixed(1)}" y="${q.y.toFixed(1)}" text-anchor="${anchor}" font-size="9.5" font-weight="700" fill="#0f172a">${esc(a.axis)} (${a.actual}%)</text>`;
    })
    .join('');

  return `<svg width="296" height="216" viewBox="0 0 296 216" xmlns="http://www.w3.org/2000/svg">
    ${rings}${spokes}
    <polygon points="${targetPoly}" fill="#10b981" fill-opacity="0.16" stroke="#10b981" stroke-width="1.6" stroke-dasharray="4,3" />
    <polygon points="${actualPoly}" fill="#4f46e5" fill-opacity="0.28" stroke="#4f46e5" stroke-width="2" />
    ${labels}
  </svg>`;
}

function buildHorizontalBarsSvg(
  bars: Array<{ label: string; value: number; display: string; color: string }>
): string {
  const maxVal = Math.max(1, ...bars.map((b) => b.value));
  const rowH = 22;
  const height = Math.max(60, bars.length * rowH + 14);
  const rows = bars
    .map((b, i) => {
      const y = i * rowH + 6;
      const w = Math.max(4, Math.round((b.value / maxVal) * 240));
      return `<g>
        <text x="0" y="${y + 12}" font-size="11" font-weight="700" fill="#1e293b">${esc(b.label)}</text>
        <rect x="78" y="${y + 2}" width="240" height="13" rx="4" fill="#f1f5f9" />
        <rect x="78" y="${y + 2}" width="${w}" height="13" rx="4" fill="${b.color}" />
        <text x="326" y="${y + 12}" font-size="10.5" font-weight="700" fill="#0f172a">${esc(b.display)}</text>
      </g>`;
    })
    .join('');
  return `<svg width="430" height="${height}" viewBox="0 0 430 ${height}" xmlns="http://www.w3.org/2000/svg">${rows}</svg>`;
}

/**
 * Generates official A4 Portrait HTML preserving TH Sarabun 16pt body & 18pt Bold headings.
 */
function buildExecutiveAnalyticsBookHtml(params: {
  data: ExecutiveAnalyticsBundleDto;
  mode: ExecutiveReportMode;
  sections: Record<ExecutiveSectionKey, boolean>;
  forWord?: boolean;
}): string {
  const { data, mode, sections, forWord = false } = params;
  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';
  const monthLabel = formatThaiMonthKey(data.monthKey);
  const scopeLabel =
    data.gradeFilter === 'ALL' ? 'ภาพรวมทั้งโรงเรียน (อ.3 – ม.3)' : `ระดับชั้น ${data.gradeFilter}`;
  const directorLine = data.school.directorName?.trim()
    ? `(${esc(data.school.directorName.trim())})`
    : '(...........................................)';

  const modeTitleTh =
    mode === 'FULL_BOUND_BOOK'
      ? `เล่มรายงานสรุปผลการดำเนินงานและสถิติวิเคราะห์ Dashboard รวมทั้งหมด`
      : mode === 'WITH_MONTHLY'
      ? `รายงานสถิติวิเคราะห์ Dashboard ร่วมกับรายงานประจำเดือน${monthLabel}`
      : `รายงานสถิติการวิเคราะห์และ Dashboard เฉพาะด้าน`;

  const baseCss = `
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 portrait; margin: 12mm 12mm 12mm 14mm; }
    @page WordSection1 { size: 595.3pt 841.9pt; mso-page-orientation: portrait; margin: 1.2cm 1.2cm 1.2cm 1.4cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
      font-size: 16pt;
      font-weight: 400;
      line-height: 1.28;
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
          : 'width: 210mm; min-height: 297mm; margin: 0 auto 14px auto; padding: 12mm 12mm 11mm 14mm; box-shadow: 0 6px 24px rgba(15,23,42,0.16); border-radius: 2px;'
      }
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
    }
    .a4-page:last-child { page-break-after: auto; break-after: auto; }
    .h1-official { font-size: 18pt; font-weight: 700; text-align: center; line-height: 1.22; margin: 0; color: #0f172a; }
    .h2-official { font-size: 18pt; font-weight: 700; line-height: 1.2; margin: 8pt 0 5pt; color: #1e1b4b; border-bottom: 1.4pt solid #312e81; padding-bottom: 2pt; }
    .sub-official { font-size: 16pt; text-align: center; color: #334155; margin: 2pt 0 0; }
    .cover-box {
      border: 2.2pt double #1e3a8a;
      border-radius: 8pt;
      padding: 24pt 20pt;
      min-height: 266mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 35%, #f8fafc 100%);
    }
    .cover-badge { display: inline-block; padding: 4pt 16pt; border-radius: 99px; background: #1e3a8a; color: #ffffff; font-size: 15pt; font-weight: 700; }
    .cover-title { font-size: 24pt; font-weight: 700; color: #0f172a; line-height: 1.28; margin: 14pt 0 8pt; }
    .cover-sub { font-size: 18pt; font-weight: 700; color: #312e81; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6pt; margin-top: 6pt; }
    .kpi-box { border: 0.9pt solid #334155; border-radius: 5pt; padding: 5pt 6pt; text-align: center; background: #f8fafc; }
    .kpi-lbl { font-size: 13pt; color: #475569; }
    .kpi-val { font-size: 17pt; font-weight: 700; color: #0f172a; line-height: 1.15; }
    .kpi-sub { font-size: 12pt; color: #64748b; }
    table.gov-tbl { width: 100%; border-collapse: collapse; margin-top: 6pt; }
    table.gov-tbl th, table.gov-tbl td { border: 0.75pt solid #1e293b; padding: 2.5pt 4pt; font-size: 13.5pt; line-height: 1.18; vertical-align: top; }
    table.gov-tbl thead th { background: #e2e8f0; font-weight: 700; text-align: center; font-size: 14pt; }
    .c { text-align: center; }
    .r { text-align: right; }
    .l { text-align: left; }
    .b { font-weight: 700; }
    .chart-box { border: 0.8pt solid #cbd5e1; border-radius: 6pt; padding: 6pt; background: #ffffff; text-align: center; margin-top: 6pt; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; margin-top: 6pt; align-items: start; }
    table.sig-table { width: 100%; border-collapse: collapse; margin-top: 14pt; }
    table.sig-table td { border: none; text-align: center; vertical-align: top; font-size: 15pt; line-height: 1.3; width: 50%; }
    .page-foot { font-size: 12pt; color: #475569; text-align: right; border-top: 0.6pt solid #cbd5e1; padding-top: 2pt; margin-top: 6pt; }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { box-shadow: none !important; margin: 0 !important; padding: 0 !important; min-height: auto !important; }
    }
  `;

  const pages: string[] = [];
  const activeChapters: string[] = [];
  if (sections.classroom) activeChapters.push('บทที่ 1 สรุปสถิติธุรการชั้นเรียน & วิชาการ ปพ.5');
  if (sections.healthMilk) activeChapters.push('บทที่ 2 แดชบอร์ดสถิติการดื่มนมโรงเรียน & โภชนาการ สธ. (Spider-Web)');
  if (sections.savings) activeChapters.push('บทที่ 3 แดชบอร์ดการออมเงินนักเรียน (โครงการธนาคารโรงเรียน)');
  if (sections.homeVisitsSdq) activeChapters.push('บทที่ 4 สรุปสถิติการเยี่ยมบ้านนักเรียน GIS & คัดกรอง SDQ');
  if (sections.procurementAssets) activeChapters.push('บทที่ 5 สรุปสถิติงานพัสดุจัดซื้อจัดจ้าง e-GP & ทะเบียนครุภัณฑ์ หค.');
  if (sections.gradeMatrix) activeChapters.push('ภาคผนวก ตารางเปรียบเทียบสถิติทุกมิติครบทั้ง 10 ระดับชั้น (อ.3–ม.3)');

  // 1. COVER PAGE & TABLE OF CONTENTS
  if (sections.cover) {
    const tocItems = activeChapters
      .map(
        (ch, idx) =>
          `<div style="display:flex;justify-content:space-between;border-bottom:0.6pt dotted #94a3b8;padding:3pt 0;font-size:15.5pt;">
            <span>${esc(ch)}</span><b>ส่วนที่ ${idx + 1}</b>
          </div>`
      )
      .join('');

    pages.push(`<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
      <div class="cover-box">
        <div>
          <div class="cover-badge">เอกสารรายงานสารสนเทศและสถิติวิเคราะห์ · KRUPOCK.COM</div>
          <div class="cover-title">${esc(modeTitleTh)}</div>
          <div class="cover-sub">${esc(data.school.name)} (รหัส สพฐ. ${esc(data.school.codeObec)})</div>
          <div style="font-size:16pt;color:#475569;margin-top:4pt;">
            ${esc(data.school.affiliation)}<br/>
            ประจำเดือน${esc(monthLabel)} · ภาคเรียนที่ ${esc(data.school.semester)} ปีการศึกษา ${esc(data.school.academicYear)} · ขอบเขต: ${esc(scopeLabel)}
          </div>
        </div>

        <div style="text-align:left;background:#ffffff;border:1pt solid #cbd5e1;border-radius:6pt;padding:12pt 16pt;margin:10pt 0;">
          <div style="font-size:17pt;font-weight:700;color:#1e3a8a;border-bottom:1pt solid #1e3a8a;padding-bottom:3pt;margin-bottom:6pt;">
            สารบัญเนื้อหารายงาน (${activeChapters.length} ส่วน)
          </div>
          ${tocItems || '<div>- ไม่ได้เลือกบทความรายงาน -</div>'}
        </div>

        <div>
          <div class="kpi-grid" style="margin-bottom:12pt;">
            <div class="kpi-box"><div class="kpi-lbl">นักเรียนทั้งหมด</div><div class="kpi-val">${data.classroom.totalStudents} คน</div><div class="kpi-sub">ปพ.5 ${data.classroom.pp5DocsCount} เล่ม</div></div>
            <div class="kpi-box"><div class="kpi-lbl">ผ่านเกณฑ์ สธ. / ดื่มนม</div><div class="kpi-val">${data.healthMilk.meetsMophPct}% / ${data.healthMilk.milkCompliancePct}%</div><div class="kpi-sub">ชั่งวัด ${data.healthMilk.measuredCount} คน</div></div>
            <div class="kpi-box"><div class="kpi-lbl">เงินออมสะสมรวม</div><div class="kpi-val">${fmtMoney(data.savings.cumulativeSavingsTotal)} ฿</div><div class="kpi-sub">เดือนนี้ ${fmtMoney(data.savings.monthDepositTotal)} ฿</div></div>
            <div class="kpi-box"><div class="kpi-lbl">เยี่ยมบ้าน / ครุภัณฑ์</div><div class="kpi-val">${data.homeVisitsSdq.visitedPct}% / ${data.procurementAssets.totalAssets} ชิ้น</div><div class="kpi-sub">พัสดุ ${data.procurementAssets.totalProjects} โครงการ</div></div>
          </div>
          <div style="font-size:15.5pt;color:#1e293b;">
            <b>ผู้จัดทำรายงาน:</b> ${esc(data.school.reporterName)} · ${esc(data.school.name)}<br/>
            ${esc(data.school.address)}
          </div>
        </div>
      </div>
    </div>`);
  }

  // 2. CHAPTER 1: CLASSROOM & ACADEMIC ปพ.5
  if (sections.classroom) {
    const gradeRows = data.gradeMatrix
      .map(
        (g) => `<tr>
          <td class="c b">${esc(g.grade_level)}</td>
          <td class="c">${g.student_count}</td>
          <td class="c">${g.male_count}</td>
          <td class="c">${g.female_count}</td>
          <td class="c b">${g.pp5_count}</td>
          <td class="c">${g.visited_pct}%</td>
        </tr>`
      )
      .join('');
    pages.push(`<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
      <div>
        <div class="h1-official">บทที่ 1 รายงานสถิติงานธุรการชั้นเรียนและเอกสารวิชาการ ปพ.5</div>
        <div class="sub-official">${esc(data.school.name)} · ประจำเดือน${esc(monthLabel)} · ${esc(scopeLabel)}</div>
        <div class="kpi-grid">
          <div class="kpi-box"><div class="kpi-lbl">นักเรียนทั้งหมด</div><div class="kpi-val">${data.classroom.totalStudents} คน</div><div class="kpi-sub">ชาย ${data.classroom.maleCount} · หญิง ${data.classroom.femaleCount}</div></div>
          <div class="kpi-box"><div class="kpi-lbl">ครูและบุคลากร</div><div class="kpi-val">${data.classroom.totalTeachers} ท่าน</div><div class="kpi-sub">ประจำชั้น อ.3–ม.3</div></div>
          <div class="kpi-box"><div class="kpi-lbl">เอกสาร ปพ.5 ในคลัง</div><div class="kpi-val">${data.classroom.pp5DocsCount} เล่ม</div><div class="kpi-sub">1 วิชา/ชั้น/ภาค</div></div>
          <div class="kpi-box"><div class="kpi-lbl">ความสมบูรณ์ ปพ.5 เฉลี่ย</div><div class="kpi-val">${data.classroom.avgPp5CompletionPct}%</div><div class="kpi-sub">ฐานข้อมูล Supabase</div></div>
        </div>
        <div class="h2-official">ตารางสรุปจำนวนนักเรียนและคลังเอกสาร ปพ.5 แยกรายชั้น</div>
        <table class="gov-tbl">
          <thead>
            <tr>
              <th style="width:16%;">ระดับชั้น</th>
              <th style="width:16%;">นักเรียนรวม (คน)</th>
              <th style="width:16%;">ชาย (คน)</th>
              <th style="width:16%;">หญิง (คน)</th>
              <th style="width:18%;">จำนวนเล่ม ปพ.5</th>
              <th style="width:18%;">เยี่ยมบ้านแล้ว (%)</th>
            </tr>
          </thead>
          <tbody>${gradeRows}</tbody>
        </table>
      </div>
      <div class="page-foot">บทที่ 1 ธุรการชั้นเรียน &amp; ปพ.5 · ${esc(data.school.name)} · ฟอนต์ TH Sarabun 16/18pt</div>
    </div>`);
  }

  // 3. CHAPTER 2: HEALTH, WEIGHT-HEIGHT & SCHOOL MILK DASHBOARD
  if (sections.healthMilk) {
    const spiderSvg = buildSpiderWebSvg(data.healthMilk.spiderWeb);
    const axisRows = data.healthMilk.spiderWeb
      .map(
        (a) => `<tr>
          <td class="l b">${esc(a.axis)}</td>
          <td class="c">${a.actual}%</td>
          <td class="c">${a.mophTarget}%</td>
          <td class="c b">${a.actual >= a.mophTarget ? 'ผ่านเกณฑ์ สธ.' : 'เฝ้าระวัง/พัฒนา'}</td>
        </tr>`
      )
      .join('');
    pages.push(`<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
      <div>
        <div class="h1-official">บทที่ 2 แดชบอร์ดวิเคราะห์สุขภาพ การดื่มนม และน้ำหนัก–ส่วนสูง (เกณฑ์ สธ.)</div>
        <div class="sub-official">${esc(data.school.name)} · ประจำเดือน${esc(monthLabel)} · ${esc(scopeLabel)}</div>
        <div class="kpi-grid">
          <div class="kpi-box"><div class="kpi-lbl">ชั่งวัดแล้ว</div><div class="kpi-val">${data.healthMilk.measuredCount} คน</div><div class="kpi-sub">BMI เฉลี่ย ${data.healthMilk.avgBmi}</div></div>
          <div class="kpi-box"><div class="kpi-lbl">ผ่านเกณฑ์กรมอนามัย</div><div class="kpi-val">${data.healthMilk.meetsMophPct}%</div><div class="kpi-sub">สมส่วน ${data.healthMilk.bmiNormalPct}%</div></div>
          <div class="kpi-box"><div class="kpi-lbl">อัตราการดื่มนมหมด</div><div class="kpi-val">${data.healthMilk.milkCompliancePct}%</div><div class="kpi-sub">บันทึก ${data.healthMilk.milkDaysRecorded} วัน</div></div>
          <div class="kpi-box"><div class="kpi-lbl">กลุ่มเฝ้าระวัง ผอม/อ้วน</div><div class="kpi-val">${data.healthMilk.thinCount} / ${data.healthMilk.obeseCount}</div><div class="kpi-sub">สูงดีสมวัย ${data.healthMilk.heightGoodPct}%</div></div>
        </div>
        <div class="two-col">
          <div class="chart-box">
            <div style="font-size:15pt;font-weight:700;color:#1e3a8a;margin-bottom:2pt;">แผนภูมิใยแมงมุม (Spider-Web) เทียบเกณฑ์ สธ.</div>
            ${spiderSvg}
            <div style="font-size:12pt;color:#475569;">สีน้ำเงิน = ผลลัพธ์จริงโรงเรียน · เส้นประสีเขียว = เกณฑ์เป้าหมายกรมอนามัย</div>
          </div>
          <div>
            <div class="h2-official" style="margin-top:0;">สรุปผลการประเมิน 6 มิติสุขภาพ</div>
            <table class="gov-tbl">
              <thead><tr><th>มิติการประเมิน</th><th>ผลจริง</th><th>เป้า สธ.</th><th>สรุปผล</th></tr></thead>
              <tbody>${axisRows}</tbody>
            </table>
            <div style="margin-top:8pt;padding:6pt 8pt;border:0.8pt solid #cbd5e1;border-radius:4pt;background:#f8fafc;font-size:14pt;">
              <b>สถิติการดื่มนมโรงเรียน:</b> ดื่มหมด <b>${data.healthMilk.milkFull}</b> ครั้ง · ดื่มบางส่วน <b>${data.healthMilk.milkPartial}</b> ครั้ง · ไม่ดื่ม/แพ้นม <b>${data.healthMilk.milkNot}</b> ครั้ง
            </div>
          </div>
        </div>
      </div>
      <div class="page-foot">บทที่ 2 การดื่มนมและโภชนาการ สธ. · ${esc(data.school.name)}</div>
    </div>`);
  }

  // 4. CHAPTER 3: STUDENT SAVINGS BANK DASHBOARD
  if (sections.savings) {
    const savBarsSvg = buildHorizontalBarsSvg(
      data.gradeMatrix.map((g) => ({
        label: `ชั้น ${g.grade_level}`,
        value: g.cumulative_savings,
        display: `${g.cumulative_savings.toLocaleString('th-TH')} ฿`,
        color: '#f59e0b',
      }))
    );
    const topRows = data.savings.topSavers
      .map(
        (s, i) => `<tr>
          <td class="c b">${i + 1}</td>
          <td class="l b">${esc(s.full_name)}</td>
          <td class="c">${esc(s.grade_level)}</td>
          <td class="r">${fmtMoney(s.month_total)}</td>
          <td class="r b">${fmtMoney(s.cumulative_total)}</td>
        </tr>`
      )
      .join('');
    pages.push(`<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
      <div>
        <div class="h1-official">บทที่ 3 แดชบอร์ดสถิติการออมเงินนักเรียน (โครงการธนาคารโรงเรียน)</div>
        <div class="sub-official">${esc(data.school.name)} · ประจำเดือน${esc(monthLabel)} · ${esc(scopeLabel)}</div>
        <div class="kpi-grid">
          <div class="kpi-box"><div class="kpi-lbl">ยอดออมประจำเดือน</div><div class="kpi-val">${fmtMoney(data.savings.monthDepositTotal)} ฿</div><div class="kpi-sub">เฉลี่ย ${fmtMoney(data.savings.avgPerStudentMonth)} ฿/คน</div></div>
          <div class="kpi-box"><div class="kpi-lbl">ยอดสะสมสุทธิรวม</div><div class="kpi-val">${fmtMoney(data.savings.cumulativeSavingsTotal)} ฿</div><div class="kpi-sub">เฉลี่ย ${fmtMoney(data.savings.avgPerStudentCumulative)} ฿/คน</div></div>
          <div class="kpi-box"><div class="kpi-lbl">นักเรียนที่ออมเดือนนี้</div><div class="kpi-val">${data.savings.activeSaversCount} คน</div><div class="kpi-sub">จากทั้งหมด ${data.classroom.totalStudents} คน</div></div>
          <div class="kpi-box"><div class="kpi-lbl">อัตราการมีส่วนร่วม</div><div class="kpi-val">${data.savings.participationPct}%</div><div class="kpi-sub">วินัยการออม สพฐ.</div></div>
        </div>
        <div class="chart-box">
          <div style="font-size:15pt;font-weight:700;color:#b45309;margin-bottom:4pt;">กราฟเปรียบเทียบยอดเงินออมสะสมแยกรายชั้น (อ.3 – ม.3)</div>
          ${savBarsSvg}
        </div>
        <div class="h2-official">ทำเนียบนักออมดีเด่น Top 5 ประจำโรงเรียน</div>
        <table class="gov-tbl">
          <thead><tr><th style="width:8%;">อันดับ</th><th>ชื่อ - สกุลนักเรียน</th><th style="width:12%;">ชั้น</th><th style="width:18%;">ยอดเดือนนี้ (฿)</th><th style="width:20%;">ยอดสะสมสุทธิ (฿)</th></tr></thead>
          <tbody>${topRows || '<tr><td colspan="5" class="c">- ยังไม่มียอดบันทึกการออม -</td></tr>'}</tbody>
        </table>
      </div>
      <div class="page-foot">บทที่ 3 โครงการออมเงินธนาคารโรงเรียน · ${esc(data.school.name)}</div>
    </div>`);
  }

  // 5. CHAPTER 4: HOME VISITS GIS & SDQ SCREENING
  if (sections.homeVisitsSdq) {
    const villageRows = data.homeVisitsSdq.byVillage
      .map(
        (v) => `<tr>
          <td class="l b">${esc(v.village)}</td>
          <td class="c">${v.count} คน</td>
          <td class="c">${v.visited} คน</td>
          <td class="c b">${v.count > 0 ? Math.round((v.visited / v.count) * 100) : 0}%</td>
        </tr>`
      )
      .join('');
    pages.push(`<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
      <div>
        <div class="h1-official">บทที่ 4 สรุปสถิติการเยี่ยมบ้านนักเรียน (Google Maps GIS) &amp; คัดกรอง SDQ</div>
        <div class="sub-official">${esc(data.school.name)} · เขตบริการ 5 หมู่บ้าน ต.เมืองจัง อ.ภูเพียง จ.น่าน</div>
        <div class="kpi-grid">
          <div class="kpi-box"><div class="kpi-lbl">เยี่ยมบ้านแล้ว</div><div class="kpi-val">${data.homeVisitsSdq.visitedCount} คน</div><div class="kpi-sub">คิดเป็น ${data.homeVisitsSdq.visitedPct}%</div></div>
          <div class="kpi-box"><div class="kpi-lbl">ติดตามซ้ำ / รอเยี่ยม</div><div class="kpi-val">${data.homeVisitsSdq.followUpCount} / ${data.homeVisitsSdq.pendingVisitCount}</div><div class="kpi-sub">ปักหมุดแล้ว ${data.homeVisitsSdq.totalMapped} บ้าน</div></div>
          <div class="kpi-box"><div class="kpi-lbl">SDQ กลุ่มปกติ</div><div class="kpi-val">${data.homeVisitsSdq.sdqNormal} คน</div><div class="kpi-sub">ดูแลส่งเสริมปกติ</div></div>
          <div class="kpi-box"><div class="kpi-lbl">SDQ เสี่ยง / มีปัญหา</div><div class="kpi-val">${data.homeVisitsSdq.sdqRisk} / ${data.homeVisitsSdq.sdqProblem}</div><div class="kpi-sub">กลุ่มดูแลช่วยเหลือนักเรียน</div></div>
        </div>
        <div class="h2-official">สถิติการเยี่ยมบ้านแยกตามหมู่บ้านในเขตบริการ (GIS)</div>
        <table class="gov-tbl">
          <thead><tr><th>หมู่บ้านในเขตบริการ</th><th style="width:18%;">นักเรียนทั้งหมด</th><th style="width:18%;">เยี่ยมบ้านแล้ว</th><th style="width:18%;">ร้อยละความครอบคลุม</th></tr></thead>
          <tbody>${villageRows}</tbody>
        </table>
      </div>
      <div class="page-foot">บทที่ 4 เยี่ยมบ้าน GIS &amp; คัดกรอง SDQ · ${esc(data.school.name)}</div>
    </div>`);
  }

  // 6. CHAPTER 5: PROCUREMENT e-GP & ASSET REGISTRY
  if (sections.procurementAssets) {
    const projRows = data.procurementAssets.recentProjects
      .map(
        (p, idx) => `<tr>
          <td class="c">${idx + 1}</td>
          <td class="c b">${esc(p.poNumber)}</td>
          <td class="c">${esc(p.egpProjectNo || '-')}</td>
          <td class="l">${esc(p.title)}</td>
          <td class="r b">${fmtMoney(p.totalAmount)}</td>
          <td class="c">${p.isConfirmedSaved ? 'ยืนยันแล้ว' : 'รอดำเนินการ'}</td>
        </tr>`
      )
      .join('');
    pages.push(`<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
      <div>
        <div class="h1-official">บทที่ 5 สรุปสถิติงานพัสดุจัดซื้อจัดจ้าง (e-GP) และทะเบียนครุภัณฑ์ หค.</div>
        <div class="sub-official">${esc(data.school.name)} · ปีการศึกษา ${esc(resolveObecAcademicYearFromMonthKey(data.monthKey).academicYear)} (ภาคเรียนที่ ${esc(resolveObecAcademicYearFromMonthKey(data.monthKey).semester)})</div>
        <div class="kpi-grid">
          <div class="kpi-box"><div class="kpi-lbl">โครงการจัดซื้อจัดจ้าง</div><div class="kpi-val">${data.procurementAssets.totalProjects} โครงการ</div><div class="kpi-sub">ยืนยันแล้ว ${data.procurementAssets.confirmedProjects}</div></div>
          <div class="kpi-box"><div class="kpi-lbl">วงเงินจัดซื้อรวม</div><div class="kpi-val">${fmtMoney(data.procurementAssets.totalProcurementAmount)} ฿</div><div class="kpi-sub">ระบบ e-GP สพฐ.</div></div>
          <div class="kpi-box"><div class="kpi-lbl">ครุภัณฑ์ในทะเบียน หค.</div><div class="kpi-val">${data.procurementAssets.totalAssets} รายการ</div><div class="kpi-sub">ปกติ ${data.procurementAssets.assetNormalCount} · ชำรุด/ซ่อม ${data.procurementAssets.assetDamagedCount + data.procurementAssets.assetRepairingCount}</div></div>
          <div class="kpi-box"><div class="kpi-lbl">มูลค่าครุภัณฑ์รวม</div><div class="kpi-val">${fmtMoney(data.procurementAssets.totalAssetValue)} ฿</div><div class="kpi-sub">ติด QR Code ครบทุกชิ้น</div></div>
        </div>
        <div class="h2-official">รายการโครงการจัดซื้อจัดจ้าง e-GP ล่าสุดในฐานข้อมูล</div>
        <table class="gov-tbl">
          <thead><tr><th style="width:6%;">ที่</th><th style="width:12%;">เลข PO</th><th style="width:16%;">เลข e-GP</th><th>ชื่อโครงการจัดซื้อจัดจ้าง</th><th style="width:15%;">วงเงิน (฿)</th><th style="width:13%;">สถานะ</th></tr></thead>
          <tbody>${projRows || '<tr><td colspan="6" class="c">- ยังไม่มีโครงการ -</td></tr>'}</tbody>
        </table>
      </div>
      <div class="page-foot">บทที่ 5 งานพัสดุ e-GP &amp; ครุภัณฑ์ หค. · ${esc(data.school.name)}</div>
    </div>`);
  }

  // 7. APPENDIX: UNIFIED 10-GRADE COMPARATIVE MATRIX + SIGNATURES
  if (sections.gradeMatrix || mode === 'WITH_MONTHLY' || mode === 'FULL_BOUND_BOOK') {
    const matrixRows = data.gradeMatrix
      .map(
        (g) => `<tr>
          <td class="c b">${esc(g.grade_level)}</td>
          <td class="c">${g.student_count}</td>
          <td class="c">${g.pp5_count}</td>
          <td class="c">${g.measured_count} (${g.moph_pass_pct}%)</td>
          <td class="r">${fmtMoney(g.month_savings)}</td>
          <td class="r b">${fmtMoney(g.cumulative_savings)}</td>
          <td class="c">${g.visited_count} (${g.visited_pct}%)</td>
          <td class="c">${g.sdq_watch_count}</td>
        </tr>`
      )
      .join('');
    pages.push(`<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
      <div>
        <div class="h1-official">ภาคผนวก: ตารางเปรียบเทียบสถิติวิเคราะห์รายชั้น (อ.3 – ม.3)</div>
        <div class="sub-official">${esc(data.school.name)} · ประจำเดือน${esc(monthLabel)}</div>
        <table class="gov-tbl" style="margin-top:8pt;">
          <thead>
            <tr>
              <th style="width:8%;">ชั้น</th>
              <th style="width:8%;">นร.</th>
              <th style="width:8%;">ปพ.5</th>
              <th style="width:16%;">ชั่งวัด (ผ่าน สธ.)</th>
              <th style="width:15%;">ออมเดือนนี้ (฿)</th>
              <th style="width:16%;">ออมสะสม (฿)</th>
              <th style="width:16%;">เยี่ยมบ้านแล้ว</th>
              <th style="width:13%;">SDQ เฝ้าระวัง</th>
            </tr>
          </thead>
          <tbody>${matrixRows}</tbody>
        </table>
      </div>
      <div>
        <table class="sig-table">
          <tr>
            <td>ลงชื่อ .............................................<br/>(${esc(data.school.reporterName)})<br/>ผู้จัดทำรายงานสารสนเทศ / ครูผู้รับผิดชอบ</td>
            <td>ลงชื่อ .............................................<br/>${directorLine}<br/>ผู้อำนวยการ${esc(data.school.name)}</td>
          </tr>
        </table>
        <div class="page-foot">รายงานสารสนเทศและสถิติวิเคราะห์ ${esc(data.school.name)} · ฟอนต์ TH Sarabun 16/18pt · รวมทั้งสิ้น ${pages.length + 1} หน้า</div>
      </div>
    </div>`);
  }

  return `<!DOCTYPE html><html lang="th" ${wordNs}><head><meta charset="utf-8" />
    <title>${esc(modeTitleTh)} - ${esc(data.school.name)}</title>
    <style>${baseCss}</style></head>
    <body data-orientation="portrait">${pages.join('')}</body></html>`;
}

export const ExecutiveAnalyticsReportStudioModal: React.FC<ExecutiveAnalyticsReportStudioModalProps> = ({
  open,
  onClose,
  initialMode = 'FULL_BOUND_BOOK',
  initialFocusSection,
  initialMonthKey = resolveObecAcademicInfoFromDate().monthKey,
  onToast,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [monthKey, setMonthKey] = useState(initialMonthKey);
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [mode, setMode] = useState<ExecutiveReportMode>(initialMode);
  const [pdfBusy, setPdfBusy] = useState(false);

  const [tpl, setTpl] = useState<ReportTemplateConfig>(() =>
    loadSavedReportTemplateConfig('executive_analytics_book', {
      schoolName: 'โรงเรียนบ้านหาดเค็ด',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      teacherName: '',
      teacherPosition: 'ผู้จัดทำรายงานสารสนเทศ / ครูประจำชั้น',
      directorName: '',
      directorPosition: 'ผู้อำนวยการสถานศึกษา',
      coverTitle: 'รายงานสรุปผลการดำเนินงานและสถิติวิเคราะห์',
      coverSubtitle: 'ระบบบริหารจัดการสถานศึกษาอัจฉริยะ KRUPOCK.COM',
      showDirectorSign: true,
      showReportDate: true,
    })
  );

  const [sections, setSections] = useState<Record<ExecutiveSectionKey, boolean>>(() => {
    if (initialMode === 'SEPARATE' && initialFocusSection) {
      return {
        cover: false,
        classroom: initialFocusSection === 'classroom',
        healthMilk: initialFocusSection === 'healthMilk',
        savings: initialFocusSection === 'savings',
        homeVisitsSdq: initialFocusSection === 'homeVisitsSdq',
        procurementAssets: initialFocusSection === 'procurementAssets',
        gradeMatrix: false,
      };
    }
    return {
      cover: true,
      classroom: true,
      healthMilk: true,
      savings: true,
      homeVisitsSdq: true,
      procurementAssets: true,
      gradeMatrix: true,
    };
  });

  const bundleQuery = useQuery({
    queryKey: ['executive-analytics-bundle', monthKey, gradeFilter],
    enabled: open,
    queryFn: () =>
      apiRequest<ExecutiveAnalyticsBundleDto>(
        `/reports/executive-analytics-bundle?month_key=${encodeURIComponent(
          monthKey
        )}&grade_level=${encodeURIComponent(gradeFilter)}`
      ),
  });

  const applyModePreset = (nextMode: ExecutiveReportMode) => {
    setMode(nextMode);
    if (nextMode === 'FULL_BOUND_BOOK') {
      setSections({
        cover: true,
        classroom: true,
        healthMilk: true,
        savings: true,
        homeVisitsSdq: true,
        procurementAssets: true,
        gradeMatrix: true,
      });
    } else if (nextMode === 'WITH_MONTHLY') {
      setSections((prev) => ({ ...prev, cover: false, gradeMatrix: true }));
    } else {
      const focus = initialFocusSection || 'healthMilk';
      setSections({
        cover: false,
        classroom: focus === 'classroom',
        healthMilk: focus === 'healthMilk',
        savings: focus === 'savings',
        homeVisitsSdq: focus === 'homeVisitsSdq',
        procurementAssets: focus === 'procurementAssets',
        gradeMatrix: false,
      });
    }
  };

  React.useEffect(() => {
    const d = bundleQuery.data;
    if (!d) return;
    setTpl((prev) => ({
      ...prev,
      schoolName: prev.schoolName || d.school.name,
      affiliation: prev.affiliation || d.school.affiliation,
      teacherName: prev.teacherName || d.school.reporterName,
      directorName: prev.directorName || d.school.directorName,
    }));
  }, [bundleQuery.data]);

  const effectiveBundle = useMemo<ExecutiveAnalyticsBundleDto | null>(() => {
    const d = bundleQuery.data;
    if (!d) return null;
    return {
      ...d,
      school: {
        ...d.school,
        name: tpl.schoolName.trim() || d.school.name,
        affiliation: tpl.affiliation.trim() || d.school.affiliation,
        directorName: tpl.directorName.trim() || d.school.directorName,
        reporterName: tpl.teacherName.trim() || d.school.reporterName,
      },
    };
  }, [bundleQuery.data, tpl]);

  const decorateExecutiveHtml = (rawHtml: string): string => {
    const effDate = resolveEffectiveReportDateThai(tpl);
    let out = rawHtml;
    if (tpl.coverTitle.trim()) {
      out = out.replace(
        /<div class="cover-title">[^<]*<\/div>/,
        `<div class="cover-title">${tpl.coverTitle.trim().replace(/</g, '&lt;')}</div>`
      );
    }
    if (tpl.coverSubtitle.trim()) {
      out = out.replace(
        /<div class="cover-sub">[^<]*<\/div>/,
        `<div class="cover-sub">${tpl.coverSubtitle.trim().replace(/</g, '&lt;')}</div>`
      );
    }
    if (tpl.headerText.trim()) {
      out = out.replace(
        /<div class="h1-official">/,
        `<div style="font-size:11pt;color:#475569;text-align:right;margin-bottom:2pt;">${tpl.headerText.trim().replace(/</g, '&lt;')}</div><div class="h1-official">`
      );
    }
    const footerParts: string[] = [];
    if (tpl.footerText.trim()) footerParts.push(tpl.footerText.trim().replace(/</g, '&lt;'));
    if (tpl.showReportDate && effDate) footerParts.push(`วันที่ออกรายงาน: ${effDate}`);
    if (footerParts.length > 0) {
      out = out.replace(
        /<div class="page-foot">/g,
        `<div class="page-foot">${footerParts.join(' · ')} · `
      );
    }
    return out;
  };

  const previewHtml = useMemo(() => {
    if (!effectiveBundle) return '';
    return decorateExecutiveHtml(
      buildExecutiveAnalyticsBookHtml({
        data: effectiveBundle,
        mode,
        sections,
        forWord: false,
      })
    );
  }, [effectiveBundle, mode, sections, tpl]);

  if (!open) return null;

  const fileBase = `รายงานสถิติDashboard_${mode === 'FULL_BOUND_BOOK' ? 'เล่มรวมทั้งหมด' : mode === 'WITH_MONTHLY' ? 'ร่วมรายงานประจำเดือน' : 'แยกเฉพาะรายการ'}_${monthKey}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${fileBase}.pdf`);
      triggerBlobDownload(res.blob, `${fileBase}.pdf`);
      onToast?.(`ดาวน์โหลด PDF (${res.pageCount} หน้า A4 แนวตั้ง · TH Sarabun 16/18pt) สำเร็จ!`);
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!effectiveBundle) return;
    try {
      const html = decorateExecutiveHtml(
        buildExecutiveAnalyticsBookHtml({
          data: effectiveBundle,
          mode,
          sections,
          forWord: true,
        })
      );
      await downloadGenuineDocxFromHtml(html, fileBase, 'portrait');
      onToast?.('ดาวน์โหลดไฟล์ Word (.docx · TH Sarabun A4) สำเร็จ!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word ไม่สำเร็จ');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[93vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring text-xs"
      >
        {/* Top Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#2B064D] via-indigo-800 to-blue-800 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10.5px] font-black text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              สตูดิโอออกรายงานสถิติวิเคราะห์ &amp; Dashboard (TH Sarabun 16/18pt · A4 แนวตั้ง)
            </div>
            <h3 className="text-sm sm:text-base font-black">
              เลือกออกรายงานแยกแต่ละรายการ · ร่วมกับรายงานประจำเดือน · หรือเล่มรวมทั้งหมดพร้อมหน้าปก
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pdfBusy || !previewHtml}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              <span>{pdfBusy ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF (.pdf)'}</span>
            </button>
            <button
              type="button"
              disabled={!previewHtml}
              onClick={() => void handleDownloadDocx()}
              className="px-3.5 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" /> Word (.docx)
            </button>
            <button
              type="button"
              disabled={!previewHtml}
              onClick={() => iframeRef.current?.contentWindow?.print()}
              className="px-3.5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ A4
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

        {/* Mode & Section Selector Bar */}
        <div className="shrink-0 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'SEPARATE', label: '1. ออกแยกเฉพาะรายการ', icon: BarChart3 },
                  { id: 'WITH_MONTHLY', label: '2. ร่วมกับรายงานประจำเดือน', icon: Layers },
                  { id: 'FULL_BOUND_BOOK', label: '3. เล่มรวมทั้งหมด (ปก+สารบัญ+ครบทุกบท)', icon: BookOpen },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => applyModePreset(m.id)}
                  className={`px-3.5 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                    mode === m.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-indigo-50'
                  }`}
                >
                  <m.icon className="w-3.5 h-3.5" /> {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ThaiMonthYearPicker monthKey={monthKey} onChange={setMonthKey} label="เดือน:" />
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-black"
              >
                <option value="ALL">ทั้งโรงเรียน (อ.3–ม.3)</option>
                {['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'].map((g) => (
                  <option key={g} value={g}>
                    เฉพาะชั้น {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-black text-slate-500 text-[11px]">เลือกหัวข้อที่จะรวมในเล่ม:</span>
            {SECTION_LABELS.map((sec) => (
              <label
                key={sec.key}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer transition ${
                  sections[sec.key]
                    ? 'bg-indigo-100 dark:bg-indigo-950/70 border-indigo-400 text-indigo-900 dark:text-indigo-200'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={sections[sec.key]}
                  onChange={(e) =>
                    setSections((prev) => ({ ...prev, [sec.key]: e.target.checked }))
                  }
                  className="accent-indigo-600"
                />
                <span>{sec.label}</span>
              </label>
            ))}
          </div>
        </div>

        <ReportTemplateSettingsPanel
          value={tpl}
          onChange={setTpl}
          storageKey="executive_analytics_book"
          teacherSuggestions={bundleQuery.data?.school.reporterName ? [bundleQuery.data.school.reporterName] : []}
          showCoverFields={true}
          onSavedToast={onToast}
        />

        {/* Live A4 Preview Iframe */}
        <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-3 overflow-hidden">
          {bundleQuery.isLoading ? (
            <div className="h-full rounded-xl bg-white dark:bg-slate-900 flex items-center justify-center font-bold text-slate-500">
              กำลังรวบรวมสถิติวิเคราะห์จากฐานข้อมูลทุกโมดูล...
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              title="พรีวิวรายงานสถิติวิเคราะห์และ Dashboard A4"
              srcDoc={previewHtml}
              className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
            />
          )}
        </div>
      </div>
    </div>
  );
};
