import {
  buildA4AutoFitScript,
  OFFICIAL_TH_SARABUN_FONT_CSS,
} from '../../lib/pdfGenerator';
import {
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

export type SoarDimensionKey = 'S' | 'O' | 'A' | 'R';
export type SoarStakeholderKey =
  | 'TEACHER'
  | 'PARENT'
  | 'COMMUNITY'
  | 'STUDENT'
  | 'SYSTEM_DATA';
export type SarStandardKey = 'STD_1' | 'STD_2' | 'STD_3';

export interface SoarItemDto {
  id: string;
  dimension: SoarDimensionKey;
  stakeholder: SoarStakeholderKey;
  author_name: string;
  title: string;
  detail: string;
  evidence_metric?: string;
  sar_standard: SarStandardKey;
  votes: number;
  source: 'AUTO_SYSTEM' | 'STAFF' | 'PUBLIC_PARTICIPANT';
  created_at: string;
}

export interface SoarSwotBridgeRowDto {
  id: string;
  swot_origin_type: 'WEAKNESS' | 'THREAT' | 'STRENGTH' | 'OPPORTUNITY';
  swot_statement: string;
  soar_target_dim: 'A' | 'O' | 'R' | 'S';
  positive_reframe: string;
  stakeholder_lead: string;
}

export interface SoarActionPlanDto {
  id: string;
  title: string;
  linked_aspiration: string;
  sar_standard: SarStandardKey;
  responsible_group: string;
  timeline_th: string;
  kpi_metric: string;
  target_value: string;
  current_value: string;
  progress_pct: number;
  status: 'PLANNED' | 'IN_PROGRESS' | 'ACHIEVED';
}

export interface SoarInnovationProposalDto {
  id: string;
  title: string;
  category: 'STEM' | 'AI' | 'TEACHING_MEDIA' | 'LOCAL_WISDOM' | 'NONG_LYCHEE';
  inspired_by_soar: string;
  target_students: string;
  expected_impact: string;
  sar_standard: SarStandardKey;
  promoted_innovation_id?: string | null;
}

export interface SoarAiInfographicDto {
  id: string;
  source: 'GEMINI_NANO_BANANA' | 'NOTEBOOKLM_UPLOAD';
  title: string;
  aspect_ratio: string;
  image_url: string;
  prompt_used?: string;
  created_at: string;
}

export interface SoarRadarAxisDto {
  key: string;
  label: string;
  score: number;
  metricText: string;
  sarStandard: SarStandardKey;
}

export interface SoarLiveSnapshotDto {
  capturedAt: string;
  academicYear: string;
  semester: string;
  schoolName: string;
  affiliation: string;
  directorName: string;
  vitalityIndex: number;
  sarReadiness: {
    std1Score: number;
    std2Score: number;
    std3Score: number;
    overallGradeTh: string;
  };
  radarAxes: SoarRadarAxisDto[];
  moduleMetrics: {
    totalStudents: number;
    totalTeachers: number;
    gradeLevelsCount: number;
    gradeLevelsList: string[];
    pp5DocsCount: number;
    pp5AvgCompletionPct: number;
    timetableSlotsCount: number;
    curriculumSubjectsCount: number;
    talentScreenedCount: number;
    talentTopDomains: Array<{ key: string; label: string; count: number }>;
    savingsEntriesCount: number;
    savingsActiveStudents: number;
    savingsParticipationPct: number;
    savingsCumulativeThb: number;
    healthMilkLogsCount: number;
    healthMilkCompliancePct: number;
    healthBrushingCompliancePct: number;
    growthRecordsCount: number;
    homeVisitTotal: number;
    homeVisitVisitedCount: number;
    homeVisitCoveragePct: number;
    sdqNormalPct: number;
    villageClustersCount: number;
    projectReportsCount: number;
    projectAvgSatisfaction: number;
    projectAvgEval30: number;
    calendarEventsCount: number;
    calendarCompletedCount: number;
    calendarTotalHours: number;
    innovationsCount: number;
    innovationsAvgPdca: number;
    innovationsAwardsCount: number;
    iotProjectsCount: number;
    lycheeDocsCount: number;
    procurementsCount: number;
    procurementTotalThb: number;
    assetsCount: number;
    assetsNormalPct: number;
  };
}

export interface SoarAnalysisDto {
  id: string;
  academic_year: string;
  semester: string;
  title_th: string;
  vision_statement: string;
  school_name: string;
  affiliation: string;
  director_name: string;
  lead_teacher_name: string;
  share_token: string;
  public_participation_enabled: boolean;
  swot_bridge_json: {
    rows?: SoarSwotBridgeRowDto[];
    appreciative_theme?: string;
  };
  items_json: SoarItemDto[];
  action_plans_json: SoarActionPlanDto[];
  innovation_proposals_json: SoarInnovationProposalDto[];
  system_snapshot_json?: SoarLiveSnapshotDto;
  notebooklm_sync_json?: {
    notebook_url?: string;
    last_synced_drive_url?: string;
    last_synced_drive_at?: string;
    last_synced_file_name?: string;
    preferred_style?: string;
  };
  ai_infographics_json?: SoarAiInfographicDto[];
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type SoarInfographicThemeKey =
  | 'vibrant_editorial'
  | 'emerald_gold'
  | 'violet_coral'
  | 'sky_sunset';

export const SOAR_STAKEHOLDER_META: Record<
  SoarStakeholderKey,
  { label: string; shortLabel: string; color: string; bg: string }
> = {
  TEACHER: {
    label: 'ครูและบุคลากรทางการศึกษา',
    shortLabel: 'ครู',
    color: '#4338ca',
    bg: '#eef2ff',
  },
  PARENT: {
    label: 'ผู้ปกครอง',
    shortLabel: 'ผู้ปกครอง',
    color: '#0f766e',
    bg: '#f0fdfa',
  },
  COMMUNITY: {
    label: 'ชุมชน / คณะกรรมการสถานศึกษา',
    shortLabel: 'ชุมชน',
    color: '#b45309',
    bg: '#fffbeb',
  },
  STUDENT: {
    label: 'นักเรียน',
    shortLabel: 'นักเรียน',
    color: '#be185d',
    bg: '#fdf2f8',
  },
  SYSTEM_DATA: {
    label: 'ข้อมูลจริงจากฐานข้อมูลระบบ',
    shortLabel: 'ข้อมูลระบบ',
    color: '#0369a1',
    bg: '#f0f9ff',
  },
};

export const SOAR_DIM_META: Record<
  SoarDimensionKey,
  {
    code: SoarDimensionKey;
    en: string;
    th: string;
    tagline: string;
    accent: string;
    softBg: string;
    border: string;
  }
> = {
  S: {
    code: 'S',
    en: 'Strengths',
    th: 'จุดแข็งและศักยภาพเด่น',
    tagline: 'สิ่งที่โรงเรียนทำได้ดีเยี่ยมและภาคภูมิใจ',
    accent: '#059669',
    softBg: '#ecfdf5',
    border: '#6ee7b7',
  },
  O: {
    code: 'O',
    en: 'Opportunities',
    th: 'โอกาสและพลังเครือข่าย',
    tagline: 'นโยบาย สพฐ. เทคโนโลยี และพลังชุมชนที่เอื้อต่อการพัฒนา',
    accent: '#0284c7',
    softBg: '#f0f9ff',
    border: '#7dd3fc',
  },
  A: {
    code: 'A',
    en: 'Aspirations',
    th: 'ความมุ่งฝันและแรงบันดาลใจร่วมกัน',
    tagline: 'ภาพอนาคตที่ครู ผู้ปกครอง ชุมชน และนักเรียนอยากเห็นร่วมกัน',
    accent: '#7c3aed',
    softBg: '#f5f3ff',
    border: '#c4b5fd',
  },
  R: {
    code: 'R',
    en: 'Results',
    th: 'ผลลัพธ์และตัวชี้วัดที่จับต้องได้',
    tagline: 'KPI ความสำเร็จเชื่อมโยงมาตรฐาน SAR สพฐ. 1–3',
    accent: '#d97706',
    softBg: '#fffbeb',
    border: '#fcd34d',
  },
};

export const SAR_STANDARD_LABELS: Record<SarStandardKey, string> = {
  STD_1: 'มฐ.1 คุณภาพผู้เรียน',
  STD_2: 'มฐ.2 บริหารจัดการ',
  STD_3: 'มฐ.3 การสอนเน้นผู้เรียน',
};

const INFOGRAPHIC_THEMES: Record<
  SoarInfographicThemeKey,
  {
    name: string;
    heroBg: string;
    pageBg: string;
    accent: string;
    accentSoft: string;
    radarStroke: string;
    radarFill: string;
  }
> = {
  vibrant_editorial: {
    name: 'สดใสพหุสีสัน (NotebookLM Style)',
    heroBg: 'linear-gradient(135deg, #312e81 0%, #4f46e5 45%, #0284c7 80%, #059669 100%)',
    pageBg: '#f8fafc',
    accent: '#4f46e5',
    accentSoft: '#eef2ff',
    radarStroke: '#4f46e5',
    radarFill: 'rgba(79,70,229,0.22)',
  },
  emerald_gold: {
    name: 'มรกต-ทอง แห่งการเรียนรู้',
    heroBg: 'linear-gradient(135deg, #064e3b 0%, #047857 52%, #d97706 100%)',
    pageBg: '#f6fef9',
    accent: '#047857',
    accentSoft: '#ecfdf5',
    radarStroke: '#059669',
    radarFill: 'rgba(5,150,105,0.24)',
  },
  violet_coral: {
    name: 'ม่วง-คอรัล นวัตกรรม AI',
    heroBg: 'linear-gradient(135deg, #4c1d95 0%, #7c3aed 50%, #ec4899 82%, #f97316 100%)',
    pageBg: '#faf5ff',
    accent: '#7c3aed',
    accentSoft: '#f5f3ff',
    radarStroke: '#7c3aed',
    radarFill: 'rgba(124,58,237,0.22)',
  },
  sky_sunset: {
    name: 'ฟ้า-ส้ม พลังชุมชน',
    heroBg: 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 52%, #f59e0b 100%)',
    pageBg: '#f0f9ff',
    accent: '#0284c7',
    accentSoft: '#e0f2fe',
    radarStroke: '#0284c7',
    radarFill: 'rgba(2,132,199,0.22)',
  },
};

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates an ultra-crisp, zero-clipping 8-Axis Positive Vitality Radar SVG
 * with generous viewBox padding so Thai labels never clip at left/right margins.
 */
export function renderSoarRadarSvg(
  axes: SoarRadarAxisDto[],
  opts?: { width?: number; height?: number; stroke?: string; fill?: string; compact?: boolean }
): string {
  const safeAxes = axes.length >= 3 ? axes : [];
  if (safeAxes.length === 0) return '';
  const vw = 440;
  const vh = 300;
  const cx = 220;
  const cy = 152;
  const maxR = 84;
  const labelR = 104;
  const stroke = opts?.stroke || '#4f46e5';
  const fill = opts?.fill || 'rgba(79,70,229,0.22)';
  const count = safeAxes.length;

  const pt = (idx: number, r: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return {
      x: Number((cx + r * Math.cos(angle)).toFixed(1)),
      y: Number((cy + r * Math.sin(angle)).toFixed(1)),
      angle,
    };
  };

  const rings = [25, 50, 75, 100]
    .map((pct) => {
      const r = (maxR * pct) / 100;
      const poly = safeAxes
        .map((_, idx) => {
          const p = pt(idx, r);
          return `${p.x},${p.y}`;
        })
        .join(' ');
      return `<polygon points="${poly}" fill="${pct === 100 ? '#f8fafc' : 'none'}" stroke="#cbd5e1" stroke-width="${pct === 100 ? 1.4 : 0.9}" stroke-dasharray="${pct === 100 ? '' : '3,2'}" />`;
    })
    .join('');

  const spokes = safeAxes
    .map((_, idx) => {
      const p = pt(idx, maxR);
      return `<line x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}" stroke="#cbd5e1" stroke-width="0.9" />`;
    })
    .join('');

  const dataPoly = safeAxes
    .map((ax, idx) => {
      const p = pt(idx, (maxR * Math.max(10, Math.min(100, ax.score))) / 100);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const dots = safeAxes
    .map((ax, idx) => {
      const p = pt(idx, (maxR * Math.max(10, Math.min(100, ax.score))) / 100);
      return `<circle cx="${p.x}" cy="${p.y}" r="4" fill="${stroke}" stroke="#fff" stroke-width="1.5" />`;
    })
    .join('');

  const labels = safeAxes
    .map((ax, idx) => {
      const p = pt(idx, labelR);
      const cos = Math.cos(p.angle);
      const sin = Math.sin(p.angle);
      const anchor = Math.abs(cos) < 0.22 ? 'middle' : cos > 0 ? 'start' : 'end';
      const dy = sin < -0.5 ? -4 : sin > 0.5 ? 12 : 4;
      const shortLbl = ax.label.length > 18 ? `${ax.label.slice(0, 17)}…` : ax.label;
      return `<text x="${p.x}" y="${p.y + dy}" text-anchor="${anchor}" font-size="11.5" font-weight="700" fill="#1e293b">${esc(shortLbl)} <tspan fill="${stroke}" font-weight="800">(${ax.score})</tspan></text>`;
    })
    .join('');

  const wStyle = opts?.width ? `width:${opts.width}px;` : 'width:100%;max-width:440px;';
  const hStyle = opts?.height ? `height:${opts.height}px;` : 'height:auto;';
  return `<svg viewBox="0 0 ${vw} ${vh}" style="${wStyle}${hStyle}display:block;margin:0 auto;overflow:visible;" xmlns="http://www.w3.org/2000/svg">
    ${rings}
    ${spokes}
    <polygon points="${dataPoly}" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
    ${dots}
    ${labels}
  </svg>`;
}

/**
 * 1. OFFICIAL GOVERNMENT A4 BOOK REPORT (TH Sarabun New 16/18/20pt, PDF & Word 365)
 * Follows the school's exact Pp.5 / OBEC official double-border book format.
 */
export function buildSoarOfficialA4BookHtml(params: {
  soar: SoarAnalysisDto;
  snapshot: SoarLiveSnapshotDto;
  tpl: ReportTemplateConfig;
  orientation: 'portrait' | 'landscape';
  logoUrl?: string;
  includeSwotBridge?: boolean;
  includeActionPlans?: boolean;
  forWord?: boolean;
}): string {
  const {
    soar,
    snapshot,
    tpl,
    orientation,
    logoUrl,
    includeSwotBridge = true,
    includeActionPlans = true,
    forWord = false,
  } = params;

  const isLand = orientation === 'landscape';
  const pageW = isLand ? '297mm' : '210mm';
  const pageH = isLand ? '210mm' : '297mm';
  const reportDateTh = resolveEffectiveReportDateThai(tpl);
  const schoolName = tpl.schoolName || soar.school_name || snapshot.schoolName;
  const affiliation = tpl.affiliation || soar.affiliation || snapshot.affiliation;
  const teacherName = tpl.teacherName || soar.lead_teacher_name || 'ครูผู้รับผิดชอบนวัตกรรม';
  const directorName = tpl.directorName || soar.director_name || snapshot.directorName;
  const m = snapshot.moduleMetrics;
  const items = Array.isArray(soar.items_json) ? soar.items_json : [];

  const byDim: Record<SoarDimensionKey, SoarItemDto[]> = {
    S: items.filter((i) => i.dimension === 'S').sort((a, b) => b.votes - a.votes),
    O: items.filter((i) => i.dimension === 'O').sort((a, b) => b.votes - a.votes),
    A: items.filter((i) => i.dimension === 'A').sort((a, b) => b.votes - a.votes),
    R: items.filter((i) => i.dimension === 'R').sort((a, b) => b.votes - a.votes),
  };

  const stakeholderCounts: Record<SoarStakeholderKey, number> = {
    TEACHER: items.filter((i) => i.stakeholder === 'TEACHER').length,
    PARENT: items.filter((i) => i.stakeholder === 'PARENT').length,
    COMMUNITY: items.filter((i) => i.stakeholder === 'COMMUNITY').length,
    STUDENT: items.filter((i) => i.stakeholder === 'STUDENT').length,
    SYSTEM_DATA: items.filter((i) => i.stakeholder === 'SYSTEM_DATA').length,
  };

  const renderDimTable = (dim: SoarDimensionKey) => {
    const meta = SOAR_DIM_META[dim];
    const rows = byDim[dim];
    return `
      <div style="margin-bottom:10px;">
        <div class="sec-head" style="border-left:5px solid ${meta.accent};background:${meta.softBg};">
          <strong>${meta.code} — ${meta.en} (${meta.th})</strong>
          <span style="font-size:14pt;color:#475569;margin-left:8px;">(${rows.length} ประเด็น · ${meta.tagline})</span>
        </div>
        <table class="gov-table">
          <thead>
            <tr>
              <th style="width:6%;text-align:center;">ที่</th>
              <th style="width:16%;">ผู้มีส่วนร่วม</th>
              <th style="width:46%;">ประเด็นการวิเคราะห์เชิงบวกและรายละเอียด</th>
              <th style="width:20%;">หลักฐานข้อมูลจริง</th>
              <th style="width:12%;text-align:center;">SAR / พลังบวก</th>
            </tr>
          </thead>
          <tbody>
            ${
              rows.length === 0
                ? `<tr><td colspan="5" style="text-align:center;color:#64748b;">ยังไม่มีรายการในมิตินี้</td></tr>`
                : rows
                    .map(
                      (r, idx) => `
                  <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td>
                      <span class="pill" style="background:${SOAR_STAKEHOLDER_META[r.stakeholder].bg};color:${SOAR_STAKEHOLDER_META[r.stakeholder].color};">${esc(SOAR_STAKEHOLDER_META[r.stakeholder].shortLabel)}</span>
                      <div style="font-size:12.5pt;color:#475569;margin-top:2px;">${esc(r.author_name)}</div>
                    </td>
                    <td>
                      <div style="font-weight:700;color:#0f172a;">${esc(r.title)}</div>
                      <div style="font-size:14pt;color:#334155;margin-top:2px;">${esc(r.detail)}</div>
                    </td>
                    <td style="font-size:13.5pt;color:#1e293b;">${esc(r.evidence_metric || '-')}</td>
                    <td style="text-align:center;font-size:13.5pt;">
                      <div><strong>${esc(SAR_STANDARD_LABELS[r.sar_standard] || r.sar_standard)}</strong></div>
                      <div style="color:${meta.accent};font-weight:700;">+${r.votes} พลังบวก</div>
                    </td>
                  </tr>`
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>`;
  };

  const radarSvg = renderSoarRadarSvg(snapshot.radarAxes, {
    width: isLand ? 340 : 270,
    stroke: '#1e3a8a',
    fill: 'rgba(30,58,138,0.18)',
  });

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${esc(soar.title_th)} — ${esc(schoolName)}</title>
  <style>
    ${OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 ${orientation}; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: ${forWord ? '#ffffff' : '#e2e8f0'};
      font-family: "TH Sarabun New", "Sarabun", sans-serif;
      font-size: 16pt;
      line-height: 1.35;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .a4-page {
      width: ${pageW};
      ${forWord ? `min-height: ${pageH};` : `height: ${pageH}; overflow: hidden;`}
      background: #ffffff;
      margin: ${forWord ? '0' : '12px auto'};
      padding: 11mm 13mm;
      position: relative;
      page-break-after: always;
      break-after: page;
      box-shadow: ${forWord ? 'none' : '0 8px 28px rgba(15,23,42,0.16)'};
    }
    .a4-page:last-child { page-break-after: auto; break-after: auto; }
    .cover-outer {
      border: 3px double #1e3a8a;
      padding: 10mm 12mm;
      min-height: calc(${pageH} - 22mm);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
    }
    .cover-title { font-size: 22pt; font-weight: 700; color: #0f172a; line-height: 1.22; margin: 8px 0 4px; }
    .cover-sub { font-size: 17pt; font-weight: 700; color: #1e3a8a; margin: 3px 0; }
    .page-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 3px;
      margin-bottom: 7px;
      font-size: 13.5pt;
      color: #334155;
    }
    .sec-title { font-size: 16.5pt; font-weight: 700; color: #1e3a8a; margin: 6px 0 4px; }
    .sec-head { padding: 4px 9px; font-size: 15pt; margin-bottom: 4px; border-radius: 4px; }
    .gov-table { width: 100%; border-collapse: collapse; margin-bottom: 7px; font-size: 13.5pt; line-height: 1.25; }
    .gov-table th, .gov-table td { border: 1px solid #475569; padding: 3.5px 6px; vertical-align: top; }
    .gov-table th { background: #eef2ff; font-weight: 700; color: #0f172a; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; margin: 6px 0; }
    .kpi-box { border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 5px 8px; background: #f8fafc; text-align: center; }
    .kpi-val { font-size: 18pt; font-weight: 700; color: #1e3a8a; line-height: 1.1; }
    .kpi-lbl { font-size: 12pt; color: #475569; }
    .pill { display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 12pt; font-weight: 700; }
    .vision-box { border: 1.5px solid #059669; background: #ecfdf5; border-radius: 8px; padding: 8px 12px; text-align: left; margin: 8px 0; font-size: 15pt; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 12px; text-align: center; font-size: 14.5pt; line-height: 1.35; }
    .page-foot {
      margin-top: 8px;
      padding-top: 4px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 12pt;
      color: #64748b;
    }
    @media print {
      html, body { background: #ffffff; }
      .a4-page { margin: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <!-- PAGE 1: OFFICIAL PP.5-STYLE GOVERNMENT COVER -->
  <section class="a4-page">
    <div class="cover-outer">
      <div>
        <div style="font-size:14pt;color:#475569;font-weight:700;letter-spacing:0.3px;">
          เอกสารนวัตกรรมและแผนพัฒนาคุณภาพสถานศึกษา (รูปแบบมาตรฐาน ปพ.5 / สพฐ.)
        </div>
        ${
          logoUrl
            ? `<img src="${esc(logoUrl)}" alt="ตราโรงเรียน" style="width:74px;height:74px;object-fit:contain;margin:10px auto 6px;display:block;" />`
            : `<div style="width:68px;height:68px;margin:10px auto 6px;border-radius:50%;border:2.5px solid #1e3a8a;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20pt;color:#1e3a8a;">สพฐ.</div>`
        }
        <div class="cover-title">${esc(tpl.coverTitle || 'รายงานการวิเคราะห์ SOAR เชิงบวกและการต่อยอดนวัตกรรม SAR')}</div>
        <div class="cover-sub">${esc(soar.title_th)}</div>
        <div style="font-size:17pt;font-weight:700;color:#059669;margin-top:4px;">
          ภาคเรียนที่ ${esc(soar.semester)} ปีการศึกษา ${esc(soar.academic_year)} (ตามเกณฑ์ปีการศึกษา สพฐ.)
        </div>
        <div style="font-size:16.5pt;font-weight:700;margin-top:6px;">${esc(schoolName)}</div>
        <div style="font-size:15pt;color:#334155;">${esc(affiliation)}</div>
      </div>

      <div class="vision-box">
        <div style="font-weight:700;color:#047857;margin-bottom:3px;">วิสัยทัศน์และภาพฝันเชิงบวกร่วมกัน (Shared Positive Vision — Appreciative Inquiry)</div>
        <div>“${esc(soar.vision_statement)}”</div>
      </div>

      <table class="gov-table" style="text-align:left;margin-top:6px;">
        <thead>
          <tr>
            <th style="width:28%;">ตัวชี้วัดภาพรวมสถานศึกษา</th>
            <th style="width:22%;text-align:center;">ผลวิเคราะห์จากฐานข้อมูลจริง</th>
            <th style="width:28%;">การมีส่วนร่วม 4 ฝ่าย (SOAR)</th>
            <th style="width:22%;text-align:center;">จำนวนประเด็น</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>ดัชนีพลังเชิงบวกสถานศึกษา (Vitality Index)</td>
            <td style="text-align:center;font-weight:700;color:#1e3a8a;">${snapshot.vitalityIndex}/100 (${esc(snapshot.sarReadiness.overallGradeTh)})</td>
            <td>ครูและบุคลากร / ข้อมูลระบบ</td>
            <td style="text-align:center;font-weight:700;">${stakeholderCounts.TEACHER + stakeholderCounts.SYSTEM_DATA} ประเด็น</td>
          </tr>
          <tr>
            <td>ความพร้อม SAR มาตรฐานที่ 1 (คุณภาพผู้เรียน)</td>
            <td style="text-align:center;font-weight:700;color:#059669;">ร้อยละ ${snapshot.sarReadiness.std1Score}</td>
            <td>ผู้ปกครองนักเรียน</td>
            <td style="text-align:center;font-weight:700;">${stakeholderCounts.PARENT} ประเด็น</td>
          </tr>
          <tr>
            <td>ความพร้อม SAR มาตรฐานที่ 2 (บริหารจัดการ)</td>
            <td style="text-align:center;font-weight:700;color:#0284c7;">ร้อยละ ${snapshot.sarReadiness.std2Score}</td>
            <td>ชุมชนและคณะกรรมการสถานศึกษา</td>
            <td style="text-align:center;font-weight:700;">${stakeholderCounts.COMMUNITY} ประเด็น</td>
          </tr>
          <tr>
            <td>ความพร้อม SAR มาตรฐานที่ 3 (การสอนเน้นผู้เรียน)</td>
            <td style="text-align:center;font-weight:700;color:#7c3aed;">ร้อยละ ${snapshot.sarReadiness.std3Score}</td>
            <td>เสียงฝันของนักเรียน</td>
            <td style="text-align:center;font-weight:700;">${stakeholderCounts.STUDENT} ประเด็น</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size:15.5pt;line-height:1.45;">
        <div><strong>ผู้จัดทำ/ผู้รับผิดชอบนวัตกรรม:</strong> ${esc(teacherName)} (${esc(tpl.teacherPosition || 'ครูผู้สอน')})</div>
        <div><strong>ผู้อำนวยการสถานศึกษา:</strong> ${esc(directorName)}</div>
        ${tpl.showReportDate ? `<div style="color:#475569;margin-top:4px;">จัดทำ ณ วันที่ ${esc(reportDateTh)}</div>` : ''}
      </div>
    </div>
  </section>

  <!-- PAGE 2: LIVE SCHOOL SYSTEM SYNTHESIS + SWOT-TO-SOAR TRANSFORMATION -->
  <section class="a4-page" ${forWord ? '' : 'data-auto-fit="true"'}>
    <div class="a4-fit-content">
    <div class="page-head">
      <span><strong>${esc(schoolName)}</strong> · ${esc(tpl.headerText || 'รายงานการวิเคราะห์ SOAR เชิงบวก & ต่อยอด SAR')}</span>
      <span>ภาคเรียนที่ ${esc(soar.semester)} ปีการศึกษา ${esc(soar.academic_year)}</span>
    </div>

    <div class="sec-title">ส่วนที่ 1 การวิเคราะห์ข้อมูลจริงจากฐานข้อมูลทั้งระบบของสถานศึกษา (Live Evidence Synthesis)</div>
    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-val">${m.totalStudents} คน</div><div class="kpi-lbl">นักเรียนกลาง (${m.gradeLevelsCount} ชั้น) · ครู ${m.totalTeachers} ท่าน</div></div>
      <div class="kpi-box"><div class="kpi-val">${m.pp5DocsCount} เล่ม</div><div class="kpi-lbl">เอกสาร ปพ.5 · หลักสูตร ${m.curriculumSubjectsCount} วิชา</div></div>
      <div class="kpi-box"><div class="kpi-val">${m.homeVisitTotal} หลัง</div><div class="kpi-lbl">พิกัด GIS (${m.villageClustersCount} หมู่บ้าน) · SDQ ปกติ ${m.sdqNormalPct}%</div></div>
      <div class="kpi-box"><div class="kpi-val">${snapshot.vitalityIndex}/100</div><div class="kpi-lbl">ดัชนีพลังบวก · นวัตกรรม ${m.innovationsCount} โครงงาน</div></div>
    </div>

    <div style="display:grid;grid-template-columns:${isLand ? '1.25fr 1fr' : '1fr'};gap:12px;align-items:center;margin-bottom:8px;">
      <table class="gov-table" style="margin-bottom:0;">
        <thead>
          <tr>
            <th style="width:28%;">มิติศักยภาพเชิงบวก (8 ด้าน)</th>
            <th style="width:12%;text-align:center;">ดัชนี</th>
            <th style="width:42%;">หลักฐานเชิงประจักษ์จากฐานข้อมูลระบบ</th>
            <th style="width:18%;text-align:center;">มาตรฐาน SAR</th>
          </tr>
        </thead>
        <tbody>
          ${snapshot.radarAxes
            .map(
              (a) => `
            <tr>
              <td><strong>${esc(a.label)}</strong></td>
              <td style="text-align:center;font-weight:700;color:#1e3a8a;">${a.score}%</td>
              <td style="font-size:13.5pt;">${esc(a.metricText)}</td>
              <td style="text-align:center;font-size:13pt;">${esc(SAR_STANDARD_LABELS[a.sarStandard])}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;background:#fafbff;text-align:center;">
        <div style="font-size:14.5pt;font-weight:700;color:#1e3a8a;margin-bottom:2px;">แผนภูมิใยแมงมุมพลังเชิงบวก 8 มิติ</div>
        ${radarSvg}
      </div>
    </div>

    ${
      includeSwotBridge && (soar.swot_bridge_json?.rows || []).length > 0
        ? `
      <div class="sec-title">ส่วนที่ 2 การต่อยอดจาก SWOT สู่ SOAR เชิงบวก (SWOT → SOAR Positive Transformation)</div>
      <table class="gov-table">
        <thead>
          <tr>
            <th style="width:12%;text-align:center;">กรอบเดิม</th>
            <th style="width:32%;">ข้อค้นพบจากกรอบ SWOT เดิม</th>
            <th style="width:10%;text-align:center;">สู่ SOAR</th>
            <th style="width:34%;">การพลิกมุมมองเชิงบวกและโอกาสพัฒนา (Appreciative Reframe)</th>
            <th style="width:12%;">ผู้ขับเคลื่อน</th>
          </tr>
        </thead>
        <tbody>
          ${(soar.swot_bridge_json.rows || [])
            .map(
              (r) => `
            <tr>
              <td style="text-align:center;font-weight:700;color:#64748b;">${esc(r.swot_origin_type)}</td>
              <td style="font-size:14pt;">${esc(r.swot_statement)}</td>
              <td style="text-align:center;font-weight:700;color:${SOAR_DIM_META[r.soar_target_dim].accent};">${r.soar_target_dim} (${SOAR_DIM_META[r.soar_target_dim].en})</td>
              <td style="font-size:14pt;font-weight:600;color:#0f172a;">${esc(r.positive_reframe)}</td>
              <td style="font-size:13.5pt;">${esc(r.stakeholder_lead)}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
        : ''
    }

    <div class="page-foot">
      <span>${esc(tpl.footerText || `${schoolName} · KRUPOCK.COM Smart Teacher Platform`)}</span>
      <span>หน้า 2</span>
    </div>
    </div>
  </section>

  <!-- PAGE 3: SOAR MATRIX (S & O) -->
  <section class="a4-page" ${forWord ? '' : 'data-auto-fit="true"'}>
    <div class="a4-fit-content">
    <div class="page-head">
      <span><strong>ส่วนที่ 3 การวิเคราะห์ SOAR 4 มิติแบบมีส่วนร่วม 4 ฝ่าย</strong> (S: จุดแข็ง · O: โอกาส)</span>
      <span>ภาคเรียนที่ ${esc(soar.semester)} ปีการศึกษา ${esc(soar.academic_year)}</span>
    </div>
    ${renderDimTable('S')}
    ${renderDimTable('O')}
    <div class="page-foot">
      <span>${esc(tpl.footerText || `${schoolName} · วิเคราะห์ SOAR เพื่อพัฒนา SAR`)}</span>
      <span>หน้า 3</span>
    </div>
    </div>
  </section>

  <!-- PAGE 4: SOAR MATRIX (A & R) -->
  <section class="a4-page" ${forWord ? '' : 'data-auto-fit="true"'}>
    <div class="a4-fit-content">
    <div class="page-head">
      <span><strong>ส่วนที่ 3 (ต่อ) การวาดฝันร่วมกันและผลลัพธ์ที่วัดได้</strong> (A: ความมุ่งฝัน · R: ผลลัพธ์)</span>
      <span>ภาคเรียนที่ ${esc(soar.semester)} ปีการศึกษา ${esc(soar.academic_year)}</span>
    </div>
    ${renderDimTable('A')}
    ${renderDimTable('R')}
    <div class="page-foot">
      <span>${esc(tpl.footerText || `${schoolName} · วิเคราะห์ SOAR เพื่อพัฒนา SAR`)}</span>
      <span>หน้า 4</span>
    </div>
    </div>
  </section>

  <!-- PAGE 5: ACTION PLANS, INNOVATION ROADMAP & OFFICIAL SIGNATURES -->
  <section class="a4-page" ${forWord ? '' : 'data-auto-fit="true"'}>
    <div class="a4-fit-content">
    <div class="page-head">
      <span><strong>ส่วนที่ 4–5 แผนพัฒนาเชิงกลยุทธ์ การต่อยอดนวัตกรรม และการรับรองรายงาน</strong></span>
      <span>ภาคเรียนที่ ${esc(soar.semester)} ปีการศึกษา ${esc(soar.academic_year)}</span>
    </div>

    ${
      includeActionPlans
        ? `
      <div class="sec-title">ส่วนที่ 4 แผนปฏิบัติการพัฒนาและตัวชี้วัดความสำเร็จเชื่อมมาตรฐาน SAR (Action Plan & KPIs)</div>
      <table class="gov-table">
        <thead>
          <tr>
            <th style="width:5%;text-align:center;">ที่</th>
            <th style="width:27%;">โครงการ / กิจกรรมพัฒนาเชิงบวก</th>
            <th style="width:14%;">ผู้รับผิดชอบ</th>
            <th style="width:24%;">ตัวชี้วัดความสำเร็จ (KPI)</th>
            <th style="width:18%;">เป้าหมาย / ผลปัจจุบัน</th>
            <th style="width:12%;text-align:center;">SAR / ร้อยละ</th>
          </tr>
        </thead>
        <tbody>
          ${(soar.action_plans_json || [])
            .map(
              (p, idx) => `
            <tr>
              <td style="text-align:center;">${idx + 1}</td>
              <td><strong>${esc(p.title)}</strong><div style="font-size:13pt;color:#475569;">ระยะเวลา: ${esc(p.timeline_th)}</div></td>
              <td style="font-size:13.5pt;">${esc(p.responsible_group)}</td>
              <td style="font-size:13.5pt;">${esc(p.kpi_metric)}</td>
              <td style="font-size:13.5pt;"><div>เป้า: ${esc(p.target_value)}</div><div style="color:#059669;">ผล: ${esc(p.current_value)}</div></td>
              <td style="text-align:center;"><strong>${esc(SAR_STANDARD_LABELS[p.sar_standard])}</strong><div style="color:#1e3a8a;font-weight:700;">${p.progress_pct}%</div></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
        : ''
    }

    <div class="sec-title">ส่วนที่ 5 แผนต่อยอดนวัตกรรมสถานศึกษา (Next-Gen School Innovation Pipeline)</div>
    <table class="gov-table">
      <thead>
        <tr>
          <th style="width:5%;text-align:center;">ที่</th>
          <th style="width:32%;">ชื่อนวัตกรรมที่ต่อยอดจาก SOAR</th>
          <th style="width:12%;text-align:center;">หมวดหมู่</th>
          <th style="width:24%;">ฐานจุดแข็ง/โอกาสที่ต่อยอด</th>
          <th style="width:27%;">กลุ่มเป้าหมายและผลลัพธ์เชิงบวกที่คาดหวัง</th>
        </tr>
      </thead>
      <tbody>
        ${(soar.innovation_proposals_json || [])
          .map(
            (p, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${esc(p.title)}</strong></td>
            <td style="text-align:center;font-weight:700;color:#4338ca;">${esc(p.category)}<div style="font-size:12.5pt;color:#475569;">${esc(SAR_STANDARD_LABELS[p.sar_standard])}</div></td>
            <td style="font-size:13.5pt;">${esc(p.inspired_by_soar)}</td>
            <td style="font-size:13.5pt;"><div><strong>กลุ่มเป้าหมาย:</strong> ${esc(p.target_students)}</div><div><strong>ผลลัพธ์:</strong> ${esc(p.expected_impact)}</div></td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <div class="sign-grid">
      <div>
        <div>ลงชื่อ ....................................................................</div>
        <div style="margin-top:4px;">(${esc(teacherName)})</div>
        <div>${esc(tpl.teacherPosition || 'ครูผู้รับผิดชอบงานนวัตกรรมและแผนพัฒนา')}</div>
        ${tpl.showReportDate ? `<div style="font-size:14pt;color:#475569;">วันที่ ${esc(reportDateTh)}</div>` : ''}
      </div>
      ${
        tpl.showDirectorSign
          ? `
        <div>
          <div>ลงชื่อ ....................................................................</div>
          <div style="margin-top:4px;">(${esc(directorName)})</div>
          <div>${esc(tpl.directorPosition || `ผู้อำนวยการ${schoolName}`)}</div>
          ${tpl.showReportDate ? `<div style="font-size:14pt;color:#475569;">วันที่ ${esc(reportDateTh)}</div>` : ''}
        </div>`
          : '<div></div>'
      }
    </div>

    <div class="page-foot">
      <span>${esc(tpl.footerText || `${schoolName} · KRUPOCK.COM Smart Teacher Platform`)}</span>
      <span>หน้า 5</span>
    </div>
    </div>
  </section>
  ${forWord ? '' : buildA4AutoFitScript()}
</body>
</html>`;
}

/**
 * 2. 100% CRISP THAI COLORFUL INFOGRAPHIC STUDIO (NotebookLM Editorial Aesthetic)
 * Guaranteed 0% Thai vowel/tone corruption, standard A4 Portrait or Landscape Auto-Fit 1-Page!
 */
export function buildSoarColorfulThaiInfographicHtml(params: {
  soar: SoarAnalysisDto;
  snapshot: SoarLiveSnapshotDto;
  orientation: 'portrait' | 'landscape';
  themeKey?: SoarInfographicThemeKey;
  logoUrl?: string;
  qrDataUrl?: string;
  publicShareUrl?: string;
}): string {
  const {
    soar,
    snapshot,
    orientation,
    themeKey = 'vibrant_editorial',
    logoUrl,
    qrDataUrl,
    publicShareUrl,
  } = params;

  const theme = INFOGRAPHIC_THEMES[themeKey] || INFOGRAPHIC_THEMES.vibrant_editorial;
  const isLand = orientation === 'landscape';
  const pageW = isLand ? '297mm' : '210mm';
  const pageH = isLand ? '210mm' : '297mm';
  const m = snapshot.moduleMetrics;
  const items = Array.isArray(soar.items_json) ? soar.items_json : [];

  const topByDim = (dim: SoarDimensionKey, max: number) =>
    items
      .filter((i) => i.dimension === dim)
      .sort((a, b) => b.votes - a.votes)
      .slice(0, max);

  const stakeholderBreakdown = (
    ['TEACHER', 'PARENT', 'COMMUNITY', 'STUDENT'] as SoarStakeholderKey[]
  ).map((k) => {
    const cnt = items.filter((i) => i.stakeholder === k).length;
    const total = Math.max(1, items.length);
    return {
      key: k,
      label: SOAR_STAKEHOLDER_META[k].shortLabel,
      color: SOAR_STAKEHOLDER_META[k].color,
      bg: SOAR_STAKEHOLDER_META[k].bg,
      count: cnt,
      pct: Math.round((cnt / total) * 100),
    };
  });

  const radarSvg = renderSoarRadarSvg(snapshot.radarAxes, {
    width: isLand ? 310 : 340,
    stroke: theme.radarStroke,
    fill: theme.radarFill,
  });

  const renderQuadCard = (dim: SoarDimensionKey, maxItems: number) => {
    const meta = SOAR_DIM_META[dim];
    const list = topByDim(dim, maxItems);
    return `
      <div class="soar-card" style="border-color:${meta.border};background:#ffffff;">
        <div class="soar-card-head" style="background:${meta.accent};">
          <div style="display:flex;align-items:center;gap:7px;">
            <span class="soar-letter">${meta.code}</span>
            <div>
              <div style="font-size:15pt;font-weight:700;line-height:1.1;">${meta.th}</div>
              <div style="font-size:11.5pt;opacity:0.92;line-height:1.05;">${meta.en}</div>
            </div>
          </div>
          <span class="soar-count">${items.filter((i) => i.dimension === dim).length} ประเด็น</span>
        </div>
        <div class="soar-card-body">
          ${
            list.length === 0
              ? `<div style="font-size:13pt;color:#64748b;padding:4px 0;">ยังไม่มีรายการ</div>`
              : list
                  .map(
                    (it) => `
                <div class="soar-item" style="border-left:3px solid ${meta.accent};background:${meta.softBg};">
                  <div style="display:flex;justify-content:space-between;gap:6px;align-items:flex-start;">
                    <div style="font-size:13.5pt;font-weight:700;color:#0f172a;line-height:1.2;">${esc(it.title)}</div>
                    <span class="mini-pill" style="background:#ffffff;color:${meta.accent};border:1px solid ${meta.border};">+${it.votes}</span>
                  </div>
                  <div style="font-size:12pt;color:#334155;line-height:1.22;margin-top:2px;">
                    <span style="font-weight:700;color:${SOAR_STAKEHOLDER_META[it.stakeholder].color};">[${esc(SOAR_STAKEHOLDER_META[it.stakeholder].shortLabel)}]</span>
                    ${esc(it.evidence_metric || it.detail.slice(0, 95))}
                  </div>
                </div>`
                  )
                  .join('')
          }
        </div>
      </div>`;
  };

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>อินโฟกราฟิก SOAR เชิงบวก — ${esc(soar.school_name)}</title>
  <style>
    ${OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 ${orientation}; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      font-family: "TH Sarabun New", "Sarabun", sans-serif;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .a4-page {
      width: ${pageW};
      height: ${pageH};
      background: ${theme.pageBg};
      margin: 10px auto;
      padding: ${isLand ? '8mm 10mm' : '9mm 10mm'};
      overflow: hidden;
      position: relative;
      box-shadow: 0 12px 34px rgba(15,23,42,0.18);
    }
    .a4-fit-content {
      display: flex;
      flex-direction: column;
      gap: ${isLand ? '7px' : '9px'};
    }
    .hero {
      background: ${theme.heroBg};
      color: #ffffff;
      border-radius: 14px;
      padding: ${isLand ? '10px 14px' : '12px 16px'};
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .hero-badge {
      display: inline-block;
      background: rgba(255,255,255,0.2);
      border: 1px solid rgba(255,255,255,0.35);
      border-radius: 999px;
      padding: 1px 10px;
      font-size: 12.5pt;
      font-weight: 700;
      margin-bottom: 3px;
    }
    .vitality-pill {
      background: rgba(255,255,255,0.16);
      border: 2px solid rgba(255,255,255,0.5);
      border-radius: 14px;
      padding: 6px 14px;
      text-align: center;
      min-width: 138px;
      flex-shrink: 0;
    }
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    .kpi-chip {
      background: #ffffff;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      padding: 6px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .main-grid {
      display: grid;
      grid-template-columns: ${isLand ? '1.52fr 1fr' : '1fr'};
      gap: ${isLand ? '10px' : '9px'};
      align-items: stretch;
    }
    .soar-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .soar-card {
      border: 1.5px solid #cbd5e1;
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .soar-card-head {
      color: #ffffff;
      padding: 5px 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .soar-letter {
      width: 26px;
      height: 26px;
      border-radius: 8px;
      background: rgba(255,255,255,0.24);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 16pt;
      font-weight: 700;
    }
    .soar-count {
      background: rgba(255,255,255,0.22);
      border-radius: 999px;
      padding: 0 8px;
      font-size: 11.5pt;
      font-weight: 700;
    }
    .soar-card-body {
      padding: 7px 8px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .soar-item {
      border-radius: 7px;
      padding: 4px 7px;
    }
    .mini-pill {
      font-size: 11pt;
      font-weight: 700;
      padding: 0 6px;
      border-radius: 999px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .side-col {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .panel {
      background: #ffffff;
      border: 1.5px solid #e2e8f0;
      border-radius: 12px;
      padding: 8px 10px;
    }
    .panel-title {
      font-size: 14pt;
      font-weight: 700;
      color: ${theme.accent};
      margin-bottom: 5px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .sar-bars {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .sar-card {
      background: ${theme.accentSoft};
      border-radius: 9px;
      padding: 5px 8px;
      text-align: center;
    }
    .inno-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 7px;
    }
    .inno-chip {
      background: #ffffff;
      border: 1.5px solid #e2e8f0;
      border-top: 3.5px solid ${theme.accent};
      border-radius: 10px;
      padding: 6px 8px;
    }
    .footer-bar {
      background: #0f172a;
      color: #ffffff;
      border-radius: 11px;
      padding: 6px 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }
    @media print {
      html, body { background: #ffffff; }
      .a4-page { margin: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <section class="a4-page" data-auto-fit="true">
    <div class="a4-fit-content">
      <!-- HERO BANNER -->
      <div class="hero">
        <div style="display:flex;align-items:center;gap:11px;min-width:0;">
          ${
            logoUrl
              ? `<img src="${esc(logoUrl)}" alt="โลโก้" style="width:52px;height:52px;object-fit:contain;background:#fff;border-radius:12px;padding:3px;flex-shrink:0;" />`
              : `<div style="width:50px;height:50px;border-radius:12px;background:rgba(255,255,255,0.22);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18pt;flex-shrink:0;">SOAR</div>`
          }
          <div style="min-width:0;">
            <div class="hero-badge">SOAR POSITIVE ANALYSIS · SAR INNOVATION · ภาคเรียนที่ ${esc(soar.semester)} ปีการศึกษา ${esc(soar.academic_year)}</div>
            <div style="font-size:${isLand ? '20pt' : '21pt'};font-weight:700;line-height:1.12;">${esc(soar.school_name)} · พลังเชิงบวกสู่คุณภาพ SAR</div>
            <div style="font-size:13pt;opacity:0.95;line-height:1.2;margin-top:2px;">“${esc(soar.vision_statement.slice(0, isLand ? 165 : 145))}${soar.vision_statement.length > (isLand ? 165 : 145) ? '…' : ''}”</div>
          </div>
        </div>
        <div class="vitality-pill">
          <div style="font-size:11.5pt;font-weight:700;opacity:0.92;">ดัชนีพลังเชิงบวก</div>
          <div style="font-size:27pt;font-weight:700;line-height:1.0;">${snapshot.vitalityIndex}<span style="font-size:14pt;opacity:0.85;">/100</span></div>
          <div style="font-size:11.5pt;font-weight:700;">${esc(snapshot.sarReadiness.overallGradeTh.split(' ')[0])}</div>
        </div>
      </div>

      <!-- LIVE SYSTEM KPI STRIP -->
      <div class="kpi-strip">
        <div class="kpi-chip" style="border-left:4px solid #059669;">
          <div>
            <div style="font-size:11.5pt;color:#475569;font-weight:700;">ผู้เรียน & ปพ.5</div>
            <div style="font-size:16pt;font-weight:700;color:#059669;line-height:1.1;">${m.totalStudents} คน · ${m.pp5DocsCount} เล่ม</div>
          </div>
          <div style="font-size:11.5pt;color:#64748b;text-align:right;">ครู ${m.totalTeachers} ท่าน<br/>${m.curriculumSubjectsCount} วิชา</div>
        </div>
        <div class="kpi-chip" style="border-left:4px solid #0284c7;">
          <div>
            <div style="font-size:11.5pt;color:#475569;font-weight:700;">เยี่ยมบ้าน GIS & SDQ</div>
            <div style="font-size:16pt;font-weight:700;color:#0284c7;line-height:1.1;">${m.homeVisitTotal} หลัง · ${m.sdqNormalPct}%</div>
          </div>
          <div style="font-size:11.5pt;color:#64748b;text-align:right;">${m.villageClustersCount} หมู่บ้าน<br/>ดูแลใกล้ชิด</div>
        </div>
        <div class="kpi-chip" style="border-left:4px solid #7c3aed;">
          <div>
            <div style="font-size:11.5pt;color:#475569;font-weight:700;">ออมเงิน & วัดแวว สพฐ.</div>
            <div style="font-size:16pt;font-weight:700;color:#7c3aed;line-height:1.1;">${m.savingsCumulativeThb.toLocaleString('th-TH')} บ.</div>
          </div>
          <div style="font-size:11.5pt;color:#64748b;text-align:right;">คัดกรอง ${m.talentScreenedCount} คน<br/>ดื่มนม ${m.healthMilkCompliancePct}%</div>
        </div>
        <div class="kpi-chip" style="border-left:4px solid #d97706;">
          <div>
            <div style="font-size:11.5pt;color:#475569;font-weight:700;">นวัตกรรม AI & โครงการ</div>
            <div style="font-size:16pt;font-weight:700;color:#d97706;line-height:1.1;">${m.innovationsCount} โครงงาน · ${m.iotProjectsCount} IoT</div>
          </div>
          <div style="font-size:11.5pt;color:#64748b;text-align:right;">ลิ้นจี่ ${m.lycheeDocsCount}<br/>งาน PA ${m.calendarEventsCount}</div>
        </div>
      </div>

      <!-- MAIN BODY: 4-QUADRANT SOAR + ANALYTICS -->
      <div class="main-grid">
        <div class="soar-grid">
          ${renderQuadCard('S', isLand ? 2 : 3)}
          ${renderQuadCard('O', isLand ? 2 : 3)}
          ${renderQuadCard('A', isLand ? 2 : 3)}
          ${renderQuadCard('R', isLand ? 2 : 3)}
        </div>

        <div class="side-col">
          <div class="panel" style="display:grid;grid-template-columns:${isLand ? '1fr' : '1.15fr 1fr'};gap:8px;align-items:center;">
            <div>
              <div class="panel-title">
                <span>แผนภูมิพลังเชิงบวก 8 มิติ (ข้อมูลจริง)</span>
                <span style="font-size:11.5pt;color:#64748b;">100% Real DB</span>
              </div>
              ${radarSvg}
            </div>
            <div style="display:flex;flex-direction:column;gap:7px;">
              <div>
                <div class="panel-title" style="margin-bottom:4px;"><span>ความพร้อมมาตรฐาน SAR สพฐ.</span></div>
                <div class="sar-bars">
                  <div class="sar-card">
                    <div style="font-size:11pt;color:#475569;font-weight:700;">มฐ.1 ผู้เรียน</div>
                    <div style="font-size:17pt;font-weight:700;color:#059669;">${snapshot.sarReadiness.std1Score}%</div>
                  </div>
                  <div class="sar-card">
                    <div style="font-size:11pt;color:#475569;font-weight:700;">มฐ.2 บริหารฯ</div>
                    <div style="font-size:17pt;font-weight:700;color:#0284c7;">${snapshot.sarReadiness.std2Score}%</div>
                  </div>
                  <div class="sar-card">
                    <div style="font-size:11pt;color:#475569;font-weight:700;">มฐ.3 การสอน</div>
                    <div style="font-size:17pt;font-weight:700;color:#7c3aed;">${snapshot.sarReadiness.std3Score}%</div>
                  </div>
                </div>
              </div>

              <div>
                <div class="panel-title" style="margin-bottom:4px;"><span>พลังการมีส่วนร่วม 4 ฝ่าย</span><span style="font-size:11.5pt;color:#64748b;">รวม ${items.length} ประเด็น</span></div>
                <div style="display:flex;flex-direction:column;gap:4px;">
                  ${stakeholderBreakdown
                    .map(
                      (st) => `
                    <div style="display:flex;align-items:center;gap:6px;font-size:12pt;">
                      <span style="width:66px;font-weight:700;color:${st.color};">${st.label}</span>
                      <div style="flex:1;height:10px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
                        <div style="width:${Math.max(8, st.pct)}%;height:100%;background:${st.color};border-radius:999px;"></div>
                      </div>
                      <span style="width:44px;text-align:right;font-weight:700;color:#334155;">${st.count} (${st.pct}%)</span>
                    </div>`
                    )
                    .join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- NEXT-GEN INNOVATION PIPELINE -->
      <div class="inno-row">
        ${(soar.innovation_proposals_json || [])
          .slice(0, 3)
          .map(
            (p, idx) => `
          <div class="inno-chip">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;">
              <span style="font-size:11.5pt;font-weight:700;color:${theme.accent};">นวัตกรรมต่อยอดที่ ${idx + 1} · ${esc(p.category)}</span>
              <span style="font-size:11pt;background:${theme.accentSoft};color:${theme.accent};padding:0 6px;border-radius:999px;font-weight:700;">${esc(SAR_STANDARD_LABELS[p.sar_standard])}</span>
            </div>
            <div style="font-size:13pt;font-weight:700;color:#0f172a;line-height:1.18;">${esc(p.title)}</div>
            <div style="font-size:11.5pt;color:#475569;line-height:1.18;margin-top:2px;">${esc(p.expected_impact)}</div>
          </div>`
          )
          .join('')}
      </div>

      <!-- FOOTER + QR CODE -->
      <div class="footer-bar">
        <div style="font-size:12.5pt;line-height:1.25;">
          <div><strong>${esc(soar.school_name)}</strong> · ${esc(soar.affiliation)} · ผู้อำนวยการ: ${esc(soar.director_name || snapshot.directorName)}</div>
          <div style="opacity:0.86;">สร้างด้วยระบบ KRUPOCK.COM SOAR Positive Innovation Studio · ภาษาไทย 100% มาตรฐาน A4 · ซิงค์ข้อมูลจริงกับ NotebookLM</div>
        </div>
        ${
          qrDataUrl
            ? `<div style="display:flex;align-items:center;gap:8px;background:#ffffff;color:#0f172a;border-radius:9px;padding:3px 8px;">
                 <img src="${qrDataUrl}" alt="QR ร่วมวาดฝัน SOAR" style="width:44px;height:44px;display:block;" />
                 <div style="font-size:11pt;line-height:1.15;"><strong>สแกนร่วมวาดฝัน</strong><br/>ครู·ผู้ปกครอง·ชุมชน<br/>${publicShareUrl ? 'krupock.com' : 'SOAR Board'}</div>
               </div>`
            : `<div style="font-size:12pt;font-weight:700;background:rgba(255,255,255,0.16);padding:4px 10px;border-radius:8px;">SOAR · SAR ${esc(soar.academic_year)}</div>`
        }
      </div>
    </div>
  </section>
  ${buildA4AutoFitScript()}
</body>
</html>`;
}
