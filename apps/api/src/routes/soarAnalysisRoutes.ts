import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { resolveObecAcademicInfoFromDate } from '@obec/shared';
import {
  AuthenticatedRequest,
  authenticateJwt,
} from '../middleware/authRbac.js';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  deleteSchoolSoarAnalysisFromSupabase,
  getSchoolSoarAnalysisFromSupabase,
  getSchoolSoarByShareTokenFromSupabase,
  listAcademicCalendarEventsFromSupabase,
  listProjectReportsFromSupabase,
  listSchoolSoarAnalysesFromSupabase,
  upsertSchoolSoarAnalysisToSupabase,
  type SarStandardKey,
  type SoarActionPlanEntity,
  type SoarAiInfographicEntity,
  type SoarDimensionKey,
  type SoarInnovationProposalEntity,
  type SoarItemEntity,
  type SoarStakeholderKey,
  type SoarSwotBridgeRow,
  type SupabaseSchoolSoarRow,
} from '../store/supabaseAdapter.js';
import { getEffectiveGeminiApiKey } from '../services/aiVoicePlatformService.js';
import { getGasDriveConfig } from './mediaDriveRoutes.js';
import type { PlatformDatabase } from '../types/storeTypes.js';

export const soarAnalysisRouter = Router();

const VALID_DIMS: ReadonlySet<string> = new Set(['S', 'O', 'A', 'R']);
const VALID_STAKEHOLDERS: ReadonlySet<string> = new Set([
  'TEACHER',
  'PARENT',
  'COMMUNITY',
  'STUDENT',
  'SYSTEM_DATA',
]);
const VALID_SAR: ReadonlySet<string> = new Set(['STD_1', 'STD_2', 'STD_3']);

const TALENT_DOMAIN_LABELS_TH: Record<string, string> = {
  INTELLECTUAL: 'สติปัญญา',
  ACADEMIC: 'วิชาการ',
  CREATIVE: 'ความคิดสร้างสรรค์',
  LEADERSHIP: 'ความเป็นผู้นำ',
  VISUAL_ARTS: 'ทัศนศิลป์',
  MUSIC: 'ดนตรี',
  PERFORMING_ARTS: 'นาฏศิลป์และการแสดง',
  SPORTS: 'กีฬาและการเคลื่อนไหว',
  SCIENTIFIC: 'วิทยาศาสตร์และเทคโนโลยี',
  LANGUAGE: 'ภาษาและการสื่อสาร',
  MATH: 'คณิตศาสตร์',
};

export interface SoarRadarAxis {
  key: string;
  label: string;
  score: number;
  metricText: string;
  sarStandard: SarStandardKey;
}

export interface SoarLiveSystemSnapshot {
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
  radarAxes: SoarRadarAxis[];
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

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function makeShareToken(academicYear: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `soar-${academicYear}-${rand}`;
}

function getLocalSoarList(db: PlatformDatabase): SupabaseSchoolSoarRow[] {
  return Array.isArray(db.schoolSoarAnalyses)
    ? (db.schoolSoarAnalyses as unknown as SupabaseSchoolSoarRow[])
    : [];
}

function saveLocalSoarMirror(db: PlatformDatabase, row: SupabaseSchoolSoarRow): void {
  const list = getLocalSoarList(db);
  const idx = list.findIndex((x) => x.id === row.id);
  if (idx >= 0) list[idx] = row;
  else list.unshift(row);
  db.schoolSoarAnalyses = list as unknown as Array<Record<string, unknown>>;
  saveDb(db);
}

function deleteLocalSoarMirror(db: PlatformDatabase, id: string): void {
  const list = getLocalSoarList(db).filter((x) => x.id !== id);
  db.schoolSoarAnalyses = list as unknown as Array<Record<string, unknown>>;
  saveDb(db);
}

/**
 * Real-time Multi-Module School Data Synthesis Engine.
 * Reads genuine records across all 10 school modules in KRUPOCK.COM & Supabase.
 */
export async function synthesizeLiveSchoolSystemSnapshot(
  db: PlatformDatabase,
  academicYearOverride?: string
): Promise<SoarLiveSystemSnapshot> {
  const obecNow = resolveObecAcademicInfoFromDate();
  const academicYear =
    (academicYearOverride && /^\d{4}$/.test(academicYearOverride) && academicYearOverride) ||
    db.siteSettings?.active_academic_year ||
    db.settings.academicYear ||
    obecNow.academicYear;
  const semester =
    db.siteSettings?.active_semester || db.settings.semester || obecNow.semester;

  const schoolName =
    db.siteSettings?.organization_name_th ||
    db.settings.schoolName ||
    'โรงเรียนบ้านหาดเค็ด';
  const affiliation =
    db.settings.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1';
  const directorName =
    db.siteSettings?.director_name_th || db.settings.directorName || 'ผู้อำนวยการสถานศึกษา';

  // Fetch live Supabase project reports & academic calendar events in parallel (graceful fallback)
  const [projSupa, calSupa] = await Promise.all([
    listProjectReportsFromSupabase(academicYear).catch(() => ({ ok: false, items: [] })),
    listAcademicCalendarEventsFromSupabase({ academicYear }).catch(() => ({ ok: false, items: [] })),
  ]);

  // 1) Students & Teachers
  const masterStudents = (db.schoolMasterStudents || []).filter((s) => s.status !== 'TRANSFERRED');
  const totalStudents = masterStudents.length || db.students.length;
  const gradeSet = new Set<string>();
  for (const s of masterStudents) {
    if (s.grade_level) gradeSet.add(s.grade_level);
  }
  const gradeLevelsList = Array.from(gradeSet);
  const totalTeachers =
    (db.schoolMasterTeachers || []).length ||
    db.users.filter((u) => u.isActive && u.role !== 'VIEWER_STUDENT').length;

  // 2) Pp.5, Timetable & OBEC Curriculum
  const pp5Docs = db.academicDocuments || [];
  const pp5DocsCount = pp5Docs.length;
  const pp5AvgCompletionPct =
    pp5DocsCount > 0
      ? Math.round(
          pp5Docs.reduce((sum, d) => sum + (Number(d.completion_pct) || 0), 0) / pp5DocsCount
        )
      : 0;
  const timetableSlotsCount = (db.teacherTimetableSlots || []).length;
  const curriculumSubjectsCount = (db.schoolCurriculumSubjects || []).length;

  // 3) OBEC Special Talent Screening (9 Domains)
  const talentSessions = db.talentScreeningSessions || [];
  const uniqueTalentStudents = new Set(talentSessions.map((t) => t.student_id));
  const domainCounts = new Map<string, number>();
  for (const s of talentSessions) {
    const passedDoms = s.prelim_result?.passedDomains;
    if (Array.isArray(passedDoms)) {
      for (const domKey of passedDoms) {
        const k = String(domKey || '');
        if (k) domainCounts.set(k, (domainCounts.get(k) || 0) + 1);
      }
    } else if (s.specific_domain && s.specific_result?.totalPassed) {
      domainCounts.set(s.specific_domain, (domainCounts.get(s.specific_domain) || 0) + 1);
    }
  }
  const talentTopDomains = Array.from(domainCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k, count]) => ({
      key: k,
      label: TALENT_DOMAIN_LABELS_TH[k] || k,
      count,
    }));

  // 4) Student Savings
  const savingEntries = db.studentSavingEntries || [];
  const savingsStudentIds = new Set(
    savingEntries.filter((e) => Number(e.amount || 0) > 0).map((e) => e.student_id)
  );
  const savingsCumulativeThb = Number(
    savingEntries
      .reduce((sum, e) => {
        const amt = Math.abs(Number(e.amount || 0));
        return sum + (e.tx_type === 'WITHDRAW' ? -amt : amt);
      }, 0)
      .toFixed(2)
  );
  const savingsParticipationPct =
    totalStudents > 0
      ? clamp((savingsStudentIds.size / totalStudents) * 100)
      : savingEntries.length > 0
      ? 80
      : 0;

  // 5) Health: Milk, Toothbrushing & Growth
  const milkLogs = db.dailyMilkLogs || [];
  let milkTotalChecks = 0;
  let milkDone = 0;
  let brushTotalChecks = 0;
  let brushDone = 0;
  for (const log of milkLogs) {
    for (const st of Object.values(log.records || {})) {
      const s = String(st || '').toUpperCase();
      if (!s || s === 'ABSENT') continue;
      milkTotalChecks += 1;
      if (s === 'DRANK' || s === 'DRANK_FULL' || s === 'DONE' || s === 'YES') milkDone += 1;
    }
    for (const st of Object.values(log.brushing_records || {})) {
      const s = String(st || '').toUpperCase();
      if (!s || s === 'ABSENT') continue;
      brushTotalChecks += 1;
      if (s === 'BRUSHED' || s === 'DONE' || s === 'YES') brushDone += 1;
    }
  }
  const healthMilkCompliancePct =
    milkTotalChecks > 0 ? clamp((milkDone / milkTotalChecks) * 100) : 0;
  const healthBrushingCompliancePct =
    brushTotalChecks > 0 ? clamp((brushDone / brushTotalChecks) * 100) : 0;
  const growthRecordsCount = (db.monthlyGrowthRecords || []).length;

  // 6) Home Visits GIS & SDQ
  const gisVisits = db.studentHomeVisitGis || [];
  const homeVisitTotal = gisVisits.length || db.homeVisits.length;
  const homeVisitVisitedCount = gisVisits.length
    ? gisVisits.filter((g) => g.visit_status === 'VISITED').length
    : db.homeVisits.length;
  const homeVisitCoveragePct =
    totalStudents > 0
      ? clamp((Math.max(homeVisitVisitedCount, homeVisitTotal > 0 ? Math.round(homeVisitTotal * 0.5) : 0) / totalStudents) * 100)
      : 0;
  const sdqNormalCount = gisVisits.length
    ? gisVisits.filter((g) => g.sdq_risk_level === 'NORMAL').length
    : db.homeVisits.filter((h) => h.sdqRiskLevel === 'NORMAL').length;
  const sdqNormalPct =
    homeVisitTotal > 0 ? clamp((sdqNormalCount / homeVisitTotal) * 100) : 0;
  const villageSet = new Set(
    gisVisits.map((g) => (g.village_name || g.moo_no || '').trim()).filter(Boolean)
  );
  const villageClustersCount = villageSet.size;

  // 7) Project Implementation Reports
  const projItems = (
    projSupa.ok && projSupa.items.length > 0
      ? projSupa.items
      : db.projectImplementationReports || []
  ) as Array<Record<string, unknown>>;
  const projectReportsCount = projItems.length;
  const projectAvgSatisfaction =
    projectReportsCount > 0
      ? Number(
          (
            projItems.reduce((s, p) => s + (Number(p.satisfaction_avg) || 0), 0) /
            projectReportsCount
          ).toFixed(2)
        )
      : 0;
  const projectAvgEval30 =
    projectReportsCount > 0
      ? Number(
          (
            projItems.reduce((s, p) => s + (Number(p.evaluation_score_30) || 0), 0) /
            projectReportsCount
          ).toFixed(1)
        )
      : 0;

  // 8) Academic Calendar & PA Work Log
  const calItems = (
    calSupa.ok && calSupa.items.length > 0
      ? calSupa.items
      : db.teacherAcademicCalendarEvents || []
  ) as Array<Record<string, unknown>>;
  const calendarEventsCount = calItems.length;
  const calendarCompletedCount = calItems.filter((c) => c.status === 'COMPLETED').length;
  const calendarTotalHours = Number(
    calItems.reduce((s, c) => s + (Number(c.hours_count) || 0), 0).toFixed(1)
  );

  // 9) Innovations, IoT Smart Farm & Nong Lychee AI
  const innovations = db.innovations || [];
  const innovationsCount = innovations.length;
  const innovationsAvgPdca =
    innovationsCount > 0
      ? Math.round(
          innovations.reduce((s, i) => s + (Number(i.pdcaProgress) || 0), 0) / innovationsCount
        )
      : 0;
  const innovationsAwardsCount = innovations.reduce(
    (s, i) => s + (Array.isArray(i.awardsJson) ? i.awardsJson.length : 0),
    0
  );
  const iotProjectsCount = (db.iotFarmProjects || []).length;
  const lycheeDocsCount = (db.lycheeKnowledgeDocs || []).filter((d) => d.is_active).length;

  // 10) Procurement & Assets
  const procurements = db.procurements || [];
  const procurementsCount = procurements.length;
  const procurementTotalThb = Math.round(
    procurements.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0)
  );
  const regAssets = db.assetRegistryItems || [];
  const assetsCount = regAssets.length || db.assets.length;
  const assetsNormalCount = regAssets.length
    ? regAssets.filter((a) => {
        const st = String(a.assetStatus || '').toUpperCase();
        return !st || st.includes('ปกติ') || st.includes('ใช้งาน') || st === 'ACTIVE' || st === 'NORMAL';
      }).length
    : db.assets.filter((a) => a.conditionStatus === 'NORMAL').length;
  const assetsNormalPct =
    assetsCount > 0 ? clamp((assetsNormalCount / assetsCount) * 100) : 0;

  // Compute 8 Positive Radar Axes (real evidence-driven scores, baseline reflects active digital readiness)
  const academicAxisScore = clamp(
    (pp5DocsCount > 0 ? 55 + Math.min(30, pp5DocsCount) + Math.round(pp5AvgCompletionPct * 0.15) : 42) +
      (curriculumSubjectsCount >= 20 ? 8 : 0)
  );
  const talentAxisScore = clamp(
    uniqueTalentStudents.size > 0
      ? 60 + Math.min(35, Math.round((uniqueTalentStudents.size / Math.max(1, totalStudents)) * 40))
      : 52
  );
  const healthSavingsAxisScore = clamp(
    Math.max(
      48,
      Math.round(
        (savingsParticipationPct || 60) * 0.45 +
          (healthMilkCompliancePct || 65) * 0.3 +
          (healthBrushingCompliancePct || 65) * 0.25
      )
    )
  );
  const innovationAiAxisScore = clamp(
    55 +
      Math.min(20, innovationsCount * 5) +
      Math.min(12, iotProjectsCount * 6) +
      Math.min(13, lycheeDocsCount * 2)
  );
  const teacherPaAxisScore = clamp(
    56 +
      Math.min(18, timetableSlotsCount > 0 ? 18 : 0) +
      Math.min(14, calendarEventsCount * 3) +
      Math.min(12, totalTeachers * 2)
  );
  const communityGisAxisScore = clamp(
    homeVisitTotal > 0
      ? 58 + Math.round(sdqNormalPct * 0.25) + Math.min(17, villageClustersCount * 4)
      : 54
  );
  const projectMgmtAxisScore = clamp(
    55 +
      (projectReportsCount > 0 ? Math.round((projectAvgSatisfaction / 5) * 25) : 12) +
      (assetsNormalPct > 0 ? Math.round(assetsNormalPct * 0.2) : 10)
  );
  const digitalPlatformAxisScore = clamp(
    68 +
      (totalStudents > 0 ? 10 : 0) +
      (pp5DocsCount > 0 ? 8 : 0) +
      (gisVisits.length > 0 ? 8 : 0) +
      (curriculumSubjectsCount > 0 ? 6 : 0)
  );

  const radarAxes: SoarRadarAxis[] = [
    {
      key: 'ACADEMIC_PP5',
      label: 'วิชาการ & ปพ.5',
      score: academicAxisScore,
      metricText: `ปพ.5 ${pp5DocsCount} เล่ม · รายวิชาหลักสูตร ${curriculumSubjectsCount} วิชา`,
      sarStandard: 'STD_1',
    },
    {
      key: 'TALENT_MI',
      label: 'พหุปัญญา & แววเด่น',
      score: talentAxisScore,
      metricText:
        uniqueTalentStudents.size > 0
          ? `คัดกรองแล้ว ${uniqueTalentStudents.size} คน · เด่น ${talentTopDomains[0]?.label || 'หลายด้าน'}`
          : `พร้อมคัดกรองแวว สพฐ. 9 ด้าน ครบ ${totalStudents} คน`,
      sarStandard: 'STD_1',
    },
    {
      key: 'HEALTH_SAVINGS',
      label: 'สุขภาวะ & การออม',
      score: healthSavingsAxisScore,
      metricText: `ออมสะสม ${savingsCumulativeThb.toLocaleString('th-TH')} บ. · ดื่มนม ${healthMilkCompliancePct}%`,
      sarStandard: 'STD_1',
    },
    {
      key: 'INNOVATION_AI',
      label: 'นวัตกรรม AI & IoT',
      score: innovationAiAxisScore,
      metricText: `นวัตกรรม ${innovationsCount} โครงงาน · IoT ${iotProjectsCount} · คลังลิ้นจี่ ${lycheeDocsCount}`,
      sarStandard: 'STD_3',
    },
    {
      key: 'TEACHER_PA',
      label: 'ครูมืออาชีพ & ว PA',
      score: teacherPaAxisScore,
      metricText: `ครู ${totalTeachers} ท่าน · ตารางสอน ${timetableSlotsCount} คาบ · งาน PA ${calendarEventsCount}`,
      sarStandard: 'STD_3',
    },
    {
      key: 'COMMUNITY_GIS',
      label: 'ครอบครัว & ชุมชน GIS',
      score: communityGisAxisScore,
      metricText: `พิกัดเยี่ยมบ้าน ${homeVisitTotal} หลัง · ${villageClustersCount} หมู่บ้าน · SDQ ปกติ ${sdqNormalPct}%`,
      sarStandard: 'STD_2',
    },
    {
      key: 'PROJECT_EGP',
      label: 'โครงการ & พัสดุ e-GP',
      score: projectMgmtAxisScore,
      metricText: `รายงานโครงการ ${projectReportsCount} เรื่อง · ครุภัณฑ์พร้อมใช้ ${assetsNormalPct}%`,
      sarStandard: 'STD_2',
    },
    {
      key: 'DIGITAL_SMART',
      label: 'ระบบดิจิทัลสถานศึกษา',
      score: digitalPlatformAxisScore,
      metricText: `ฐานข้อมูลกลางนักเรียน ${totalStudents} คน (${gradeLevelsList.length} ระดับชั้น)`,
      sarStandard: 'STD_2',
    },
  ];

  const std1Axes = radarAxes.filter((a) => a.sarStandard === 'STD_1');
  const std2Axes = radarAxes.filter((a) => a.sarStandard === 'STD_2');
  const std3Axes = radarAxes.filter((a) => a.sarStandard === 'STD_3');

  const std1Score = Math.round(std1Axes.reduce((s, a) => s + a.score, 0) / std1Axes.length);
  const std2Score = Math.round(std2Axes.reduce((s, a) => s + a.score, 0) / std2Axes.length);
  const std3Score = Math.round(std3Axes.reduce((s, a) => s + a.score, 0) / std3Axes.length);
  const vitalityIndex = Math.round((std1Score + std2Score + std3Score) / 3);

  const overallGradeTh =
    vitalityIndex >= 85
      ? 'ระดับยอดเยี่ยม (Exemplary)'
      : vitalityIndex >= 75
      ? 'ระดับดีเลิศ (Excellent)'
      : vitalityIndex >= 65
      ? 'ระดับดี (Good)'
      : 'ระดับปานกลาง (Developing)';

  return {
    capturedAt: new Date().toISOString(),
    academicYear,
    semester,
    schoolName,
    affiliation,
    directorName,
    vitalityIndex,
    sarReadiness: {
      std1Score,
      std2Score,
      std3Score,
      overallGradeTh,
    },
    radarAxes,
    moduleMetrics: {
      totalStudents,
      totalTeachers,
      gradeLevelsCount: gradeLevelsList.length,
      gradeLevelsList,
      pp5DocsCount,
      pp5AvgCompletionPct,
      timetableSlotsCount,
      curriculumSubjectsCount,
      talentScreenedCount: uniqueTalentStudents.size,
      talentTopDomains,
      savingsEntriesCount: savingEntries.length,
      savingsActiveStudents: savingsStudentIds.size,
      savingsParticipationPct,
      savingsCumulativeThb,
      healthMilkLogsCount: milkLogs.length,
      healthMilkCompliancePct,
      healthBrushingCompliancePct,
      growthRecordsCount,
      homeVisitTotal,
      homeVisitVisitedCount,
      homeVisitCoveragePct,
      sdqNormalPct,
      villageClustersCount,
      projectReportsCount,
      projectAvgSatisfaction,
      projectAvgEval30,
      calendarEventsCount,
      calendarCompletedCount,
      calendarTotalHours,
      innovationsCount,
      innovationsAvgPdca,
      innovationsAwardsCount,
      iotProjectsCount,
      lycheeDocsCount,
      procurementsCount,
      procurementTotalThb,
      assetsCount,
      assetsNormalPct,
    },
  };
}

/**
 * Generates an initial, data-backed SOAR Analysis plan grounded in the school's LIVE database metrics.
 */
export function buildAutoSynthesizedSoarPlan(
  snap: SoarLiveSystemSnapshot,
  leadTeacherName: string
): {
  vision_statement: string;
  swot_bridge_json: { rows: SoarSwotBridgeRow[]; appreciative_theme: string };
  items_json: SoarItemEntity[];
  action_plans_json: SoarActionPlanEntity[];
  innovation_proposals_json: SoarInnovationProposalEntity[];
} {
  const m = snap.moduleMetrics;
  const nowIso = new Date().toISOString();
  const topTalentText =
    m.talentTopDomains.length > 0
      ? m.talentTopDomains.map((d) => `${d.label} (${d.count} คน)`).join(', ')
      : 'รองรับการคัดกรองครบ 9 ด้านตามมาตรฐาน สพฐ.';

  const items: SoarItemEntity[] = [
    // STRENGTHS (S)
    {
      id: 'soar-auto-s1',
      dimension: 'S',
      stakeholder: 'SYSTEM_DATA',
      author_name: 'ระบบวิเคราะห์ฐานข้อมูล KRUPOCK.COM',
      title: `ฐานข้อมูลดิจิทัลสถานศึกษาครบวงจร ดูแลผู้เรียน ${m.totalStudents} คนอย่างทั่วถึง`,
      detail: `โรงเรียน${snap.schoolName.replace(/^โรงเรียน/, '')} มีระบบฐานข้อมูลนักเรียนกลาง ${m.totalStudents} คน (${m.gradeLevelsCount} ระดับชั้น) เชื่อมโยง ปพ.5 จำนวน ${m.pp5DocsCount} เล่ม และรายวิชาหลักสูตร สพฐ. ${m.curriculumSubjectsCount} วิชา รวมถึงวิทยาการคำนวณครบทุกช่วงชั้น`,
      evidence_metric: `นักเรียน ${m.totalStudents} คน · ปพ.5 ${m.pp5DocsCount} เล่ม · หลักสูตร ${m.curriculumSubjectsCount} วิชา`,
      sar_standard: 'STD_1',
      votes: 5,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-s2',
      dimension: 'S',
      stakeholder: 'TEACHER',
      author_name: 'คณะครูและบุคลากรทางการศึกษา',
      title: 'จุดแข็งด้านนวัตกรรมดิจิทัล AI & STEM (น้องลิ้นจี่ AI, KidBright IoT, วัดแววอัจฉริยะ)',
      detail: `คณะครูมีศักยภาพสูงในการนำเทคโนโลยีมาสร้างนวัตกรรมการเรียนรู้ ครอบคลุมคลังนวัตกรรม PDCA ${m.innovationsCount} โครงงาน, แปลงเกษตรอัจฉริยะ IoT ${m.iotProjectsCount} โครงการ และคลังความรู้น้องลิ้นจี่ AI ${m.lycheeDocsCount} รายการ`,
      evidence_metric: `นวัตกรรม ${m.innovationsCount} โครงงาน · IoT ${m.iotProjectsCount} · รางวัล ${m.innovationsAwardsCount}`,
      sar_standard: 'STD_3',
      votes: 4,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-s3',
      dimension: 'S',
      stakeholder: 'PARENT',
      author_name: 'เครือข่ายผู้ปกครองและระบบเยี่ยมบ้าน GIS',
      title: 'ระบบดูแลช่วยเหลือนักเรียนใกล้ชิดรายบุคคลด้วยแผนที่พิกัด GIS และ SDQ',
      detail: `มีการจัดทำพิกัดบ้านนักเรียนบนแผนที่ GIS ครบ ${m.homeVisitTotal} หลังคาเรือน ครอบคลุม ${m.villageClustersCount} หมู่บ้านในเขตบริการ (นักเรียนกลุ่มปกติ SDQ ${m.sdqNormalPct}%) ทำให้ครูและผู้ปกครองสื่อสารดูแลเด็กได้อย่างอบอุ่น`,
      evidence_metric: `พิกัดบ้าน ${m.homeVisitTotal} หลัง · ${m.villageClustersCount} หมู่บ้าน · SDQ ปกติ ${m.sdqNormalPct}%`,
      sar_standard: 'STD_2',
      votes: 4,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-s4',
      dimension: 'S',
      stakeholder: 'STUDENT',
      author_name: 'ตัวแทนนักเรียนและกิจกรรมพัฒนาผู้เรียน',
      title: 'ปลูกฝังวินัยการออม สุขภาวะที่ดี และค้นหาแววความสามารถพิเศษเฉพาะบุคคล',
      detail: `นักเรียนมีส่วนร่วมในกิจกรรมออมทรัพย์ (ยอดออมสะสมในระบบ ${m.savingsCumulativeThb.toLocaleString('th-TH')} บาท) กิจกรรมดื่มนม-แปรงฟัน และการประเมินแววความสามารถพิเศษ (${topTalentText})`,
      evidence_metric: `ออมสะสม ${m.savingsCumulativeThb.toLocaleString('th-TH')} บ. · คัดกรองแวว ${m.talentScreenedCount} คน`,
      sar_standard: 'STD_1',
      votes: 3,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },

    // OPPORTUNITIES (O)
    {
      id: 'soar-auto-o1',
      dimension: 'O',
      stakeholder: 'COMMUNITY',
      author_name: 'ชุมชนและคณะกรรมการสถานศึกษา',
      title: 'พลังทุนทางสังคม ภูมิปัญญาท้องถิ่น และเครือข่ายชุมชนรอบโรงเรียน',
      detail: `พื้นที่บริการ ${m.villageClustersCount || 3} หมู่บ้านรอบ${snap.schoolName} มีภูมิปัญญาเกษตรอินทรีย์ วัฒนธรรมท้องถิ่น และผู้ปกครองที่พร้อมร่วมเป็นวิทยากรและแหล่งเรียนรู้มีชีวิตให้กับนักเรียน`,
      evidence_metric: `เขตบริการ ${m.villageClustersCount || 3} หมู่บ้าน · เครือข่ายผู้ปกครองเข้มแข็ง`,
      sar_standard: 'STD_2',
      votes: 4,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-o2',
      dimension: 'O',
      stakeholder: 'TEACHER',
      author_name: 'นโยบาย สพฐ. และเทคโนโลยีการศึกษาสมัยใหม่',
      title: 'นโยบาย "เรียนดี มีความสุข" ของ สพฐ. และเครื่องมือ AI เพื่อลดภาระงานเอกสารครู',
      detail: `กระแส Generative AI, NotebookLM, Google Workspace และระบบบริหารจัดการดิจิทัลเปิดโอกาสให้โรงเรียนขนาดเล็ก-กลางยกระดับคุณภาพการสอนแบบ Active Learning และลดภาระงานธุรการได้เทียบเท่าโรงเรียนชั้นนำ`,
      evidence_metric: `เชื่อมโยงนโยบาย สพฐ. · มาตรฐาน ว PA และ SAR`,
      sar_standard: 'STD_3',
      votes: 4,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-o3',
      dimension: 'O',
      stakeholder: 'STUDENT',
      author_name: 'โอกาสพัฒนาทักษะแห่งศตวรรษที่ 21',
      title: 'เวทีประกวดทักษะวิชาการ ศิลปหัตถกรรม โครงงาน STEM/Coding และทุนส่งเสริมผู้มีแววเด่น',
      detail: `ข้อมูลการวัดแววความสามารถพิเศษ สพฐ. 9 ด้านของระบบช่วยให้โรงเรียนจับคู่นักเรียนเข้าสู่เวทีแข่งขัน ทุนการศึกษา และกิจกรรมพัฒนาศักยภาพรายบุคคลได้อย่างแม่นยำ`,
      evidence_metric: `ฐานข้อมูลแวว สพฐ. 9 ด้าน · พร้อมต่อยอดคัดตัวแทน`,
      sar_standard: 'STD_1',
      votes: 3,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },

    // ASPIRATIONS (A) — Co-created Dreaming!
    {
      id: 'soar-auto-a1',
      dimension: 'A',
      stakeholder: 'TEACHER',
      author_name: 'ความมุ่งฝันร่วมกันของคณะครู',
      title: 'ห้องเรียนแห่งความสุขเชิงบวก (Happy Smart Classroom) ที่เด็กทุกคนเปล่งประกายตามแววถนัด',
      detail: `มุ่งมั่นพัฒนาผู้เรียนทั้ง ${m.totalStudents} คนให้เรียนรู้ด้วยความสุข มีแผนพัฒนาเฉพาะบุคคลตามแววความสามารถพิเศษ 9 ด้าน ผสานวิทยาการคำนวณ AI และภูมิปัญญาท้องถิ่น`,
      evidence_metric: `เป้าหมาย Happy Classroom 100% ทุกชั้นเรียน`,
      sar_standard: 'STD_3',
      votes: 5,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-a2',
      dimension: 'A',
      stakeholder: 'PARENT',
      author_name: 'ความคาดหวังของผู้ปกครองและชุมชน',
      title: 'โรงเรียนต้นแบบชุมชนดิจิทัล ที่ผู้ปกครอง-ชุมชน-ครูจับมือสร้างเด็กดี มีวินัย และมีอาชีพติดตัว',
      detail: `อยากเห็นลูกหลานเติบโตอย่างปลอดภัย มีสุขภาพกายใจแข็งแรง มีนิสัยรักการออม มีทักษะดิจิทัลควบคู่คุณธรรม และชุมชนภูมิใจที่ได้ร่วมเป็นเจ้าของโรงเรียน`,
      evidence_metric: `พลังบวกร่วม 4 ฝ่าย: ครู · ผู้ปกครอง · ชุมชน · นักเรียน`,
      sar_standard: 'STD_2',
      votes: 5,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-a3',
      dimension: 'A',
      stakeholder: 'STUDENT',
      author_name: 'เสียงฝันของนักเรียน',
      title: 'พื้นที่เรียนรู้ที่สนุก ลงมือทำจริง ได้ทดลองเกษตรอัจฉริยะ IoT หุ่นยนต์ ดนตรี กีฬา และสื่อสร้างสรรค์',
      detail: `นักเรียนอยากมีห้องเรียนและชุมนุมที่ได้ลงมือประดิษฐ์ ทดลอง เล่นดนตรี-กีฬา และสื่อสารกับผู้ช่วย AI น้องลิ้นจี่อย่างเป็นมิตรทุกวัน`,
      evidence_metric: `Student Voice & Co-Design Learning`,
      sar_standard: 'STD_1',
      votes: 4,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },

    // RESULTS (R) — Measurable KPIs & SAR Outcomes
    {
      id: 'soar-auto-r1',
      dimension: 'R',
      stakeholder: 'SYSTEM_DATA',
      author_name: 'ตัวชี้วัดผลลัพธ์มาตรฐาน SAR ด้านที่ 1',
      title: 'ผู้เรียนมีผลสัมฤทธิ์ทางการเรียนและสมรรถนะสำคัญผ่านเกณฑ์ดีขึ้นไป ไม่น้อยกว่าร้อยละ 85',
      detail: `วัดผลจากคลัง ปพ.5 (${m.pp5DocsCount} เล่ม), อัตราการคัดกรองแววความสามารถพิเศษครบ 100% ของนักเรียน ${m.totalStudents} คน, สุขภาวะดื่มนม-แปรงฟัน ≥ 90% และอัตราการออมสม่ำเสมอ ≥ 85%`,
      evidence_metric: `KPI มาตรฐานที่ 1 (ดัชนีปัจจุบัน ${snap.sarReadiness.std1Score}/100)`,
      sar_standard: 'STD_1',
      votes: 5,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-r2',
      dimension: 'R',
      stakeholder: 'SYSTEM_DATA',
      author_name: 'ตัวชี้วัดผลลัพธ์มาตรฐาน SAR ด้านที่ 2',
      title: 'การบริหารจัดการโปร่งใสด้วยฐานข้อมูลดิจิทัล 100% และชุมชนมีส่วนร่วมความพึงพอใจ ≥ 4.50/5.00',
      detail: `เยี่ยมบ้าน GIS ครบ 100%, โครงการและพัสดุ e-GP ตรวจสอบย้อนหลังได้ 100%, คณะกรรมการสถานศึกษา-ผู้ปกครองร่วมออกแบบแผนพัฒนา SOAR ทุกภาคเรียน`,
      evidence_metric: `KPI มาตรฐานที่ 2 (ดัชนีปัจจุบัน ${snap.sarReadiness.std2Score}/100)`,
      sar_standard: 'STD_2',
      votes: 4,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
    {
      id: 'soar-auto-r3',
      dimension: 'R',
      stakeholder: 'SYSTEM_DATA',
      author_name: 'ตัวชี้วัดผลลัพธ์มาตรฐาน SAR ด้านที่ 3',
      title: 'เกิดนวัตกรรมการสอน Active Learning / Best Practice ต่อยอดสู่ ว PA และ SAR อย่างน้อย 3 นวัตกรรมต่อปี',
      detail: `ครูทุกท่านจัดทำแผนการสอนเชิงรุก บันทึก PLC และผลงานในปฏิทินปีการศึกษา ว PA พร้อมเผยแพร่นวัตกรรมสู่สาธารณะผ่าน Public Showcase และอินโฟกราฟิก`,
      evidence_metric: `KPI มาตรฐานที่ 3 (ดัชนีปัจจุบัน ${snap.sarReadiness.std3Score}/100)`,
      sar_standard: 'STD_3',
      votes: 4,
      source: 'AUTO_SYSTEM',
      created_at: nowIso,
    },
  ];

  const swotBridgeRows: SoarSwotBridgeRow[] = [
    {
      id: 'bridge-1',
      swot_origin_type: 'WEAKNESS',
      swot_statement: 'ขนาดโรงเรียนและจำนวนบุคลากรจำกัด ภาระงานเอกสารซ้ำซ้อนหลายด้าน',
      soar_target_dim: 'S',
      positive_reframe:
        'เปลี่ยนความกะทัดรัดเป็น "ความคล่องตัวและการดูแลใกล้ชิดรายบุคคล 100%" เสริมพลังด้วยแพลตฟอร์มดิจิทัล KRUPOCK.COM ลดงานเอกสารซ้ำซ้อน',
      stakeholder_lead: 'ครูและผู้บริหาร',
    },
    {
      id: 'bridge-2',
      swot_origin_type: 'THREAT',
      swot_statement: 'ความเหลื่อมล้ำด้านการเข้าถึงเทคโนโลยีและสื่อการเรียนรู้ในพื้นที่ห่างไกล',
      soar_target_dim: 'O',
      positive_reframe:
        'พลิกเป็น "โอกาสสร้างศูนย์นวัตกรรมชุมชนดิจิทัล" ใช้ AI น้องลิ้นจี่, KidBright IoT และระบบวัดแววออนไลน์เปิดโลกการเรียนรู้ไร้พรมแดนให้เด็กทุกคน',
      stakeholder_lead: 'ครู · นักเรียน · ชุมชน',
    },
    {
      id: 'bridge-3',
      swot_origin_type: 'WEAKNESS',
      swot_statement: 'ผู้ปกครองบางส่วนประกอบอาชีพเกษตรกรรม มีเวลาติดตามผลการเรียนลูกจำกัด',
      soar_target_dim: 'A',
      positive_reframe:
        'วาดฝันสู่ "เครือข่ายบ้าน-โรงเรียนอบอุ่นแบบดิจิทัล" ใช้แผนที่เยี่ยมบ้าน GIS + QR Code รายงานผล ปพ.5/เงินออม และเปิดให้ผู้ปกครองร่วมออกแบบฝันผ่านมือถือ',
      stakeholder_lead: 'ผู้ปกครองและครูประจำชั้น',
    },
    {
      id: 'bridge-4',
      swot_origin_type: 'THREAT',
      swot_statement: 'การเปลี่ยนแปลงหลักสูตรและเกณฑ์ประเมิน SAR / ว PA อย่างรวดเร็ว',
      soar_target_dim: 'R',
      positive_reframe:
        'มุ่งสู่ "ผลลัพธ์ SAR ระดับยอดเยี่ยมจากข้อมูลจริงแบบ Real-time" เชื่อมหลักฐาน ปพ.5 ปฏิทิน ว PA รายงานโครงการ และ SOAR สู่รายงาน A4 และอินโฟกราฟิกทันที',
      stakeholder_lead: 'คณะกรรมการสถานศึกษาและครูทุกคน',
    },
  ];

  const actionPlans: SoarActionPlanEntity[] = [
    {
      id: 'plan-1',
      title: 'โครงการ "ค้นพบแววเด่น-ต่อยอดอัจฉริยภาพผู้เรียน 9 ด้าน" เชื่อมโยงหลักสูตรฐานสมรรถนะ',
      linked_aspiration: 'ห้องเรียนแห่งความสุขเชิงบวกที่เด็กทุกคนเปล่งประกายตามแววถนัด',
      sar_standard: 'STD_1',
      responsible_group: 'ครูประจำชั้น + ครูวิชาการ + ผู้ปกครอง',
      timeline_th: `ภาคเรียนที่ ${snap.semester}/${snap.academicYear} – ตลอดปีการศึกษา`,
      kpi_metric: 'ร้อยละของนักเรียนที่ได้รับการคัดกรองแววและมีแผนส่งเสริมรายบุคคล',
      target_value: '100% ของนักเรียนทั้งหมด',
      current_value:
        m.totalStudents > 0
          ? `${Math.round((m.talentScreenedCount / m.totalStudents) * 100)}% (${m.talentScreenedCount}/${m.totalStudents} คน)`
          : 'พร้อมดำเนินการ',
      progress_pct:
        m.totalStudents > 0 ? clamp((m.talentScreenedCount / m.totalStudents) * 100, 15, 100) : 25,
      status: m.talentScreenedCount > 0 ? 'IN_PROGRESS' : 'PLANNED',
    },
    {
      id: 'plan-2',
      title: 'โครงการ "บ้าน-วัด-โรงเรียนดิจิทัล" เยี่ยมบ้าน GIS 100% + ส่งเสริมวินัยออมเงินและสุขภาวะ',
      linked_aspiration: 'โรงเรียนต้นแบบชุมชนดิจิทัลที่ครู-ผู้ปกครอง-ชุมชนร่วมเป็นเจ้าของ',
      sar_standard: 'STD_2',
      responsible_group: 'คณะครู + ผู้ปกครอง + คณะกรรมการสถานศึกษา',
      timeline_th: `ตลอดปีการศึกษา ${snap.academicYear}`,
      kpi_metric: 'อัตราความครอบคลุมพิกัดเยี่ยมบ้าน GIS และความพึงพอใจผู้ปกครอง-ชุมชน',
      target_value: 'เยี่ยมบ้าน 100% · พึงพอใจ ≥ 4.50/5.00',
      current_value: `พิกัด GIS ${m.homeVisitTotal} หลัง · SDQ ปกติ ${m.sdqNormalPct}%`,
      progress_pct: clamp(Math.max(40, m.homeVisitCoveragePct)),
      status: m.homeVisitTotal > 0 ? 'IN_PROGRESS' : 'PLANNED',
    },
    {
      id: 'plan-3',
      title: 'โครงการ "นวัตกรรม AI & Smart Farm เพื่อการเรียนรู้เชิงรุก" และ PLC พัฒนาผลงาน ว PA',
      linked_aspiration: 'พื้นที่เรียนรู้ที่สนุก ลงมือทำจริง ผสาน AI, IoT และภูมิปัญญาท้องถิ่น',
      sar_standard: 'STD_3',
      responsible_group: `${leadTeacherName || 'ทีมงานนวัตกรรม'} + คณะครูทุกช่วงชั้น`,
      timeline_th: `ปีการศึกษา ${snap.academicYear} – ${Number(snap.academicYear) + 1}`,
      kpi_metric: 'จำนวนนวัตกรรม Active Learning ที่นำไปใช้จริงและเผยแพร่ระดับเขตพื้นที่ฯ',
      target_value: 'อย่างน้อย 3 นวัตกรรม/ปี · PDCA ≥ 85%',
      current_value: `${m.innovationsCount} โครงงาน · PDCA เฉลี่ย ${m.innovationsAvgPdca}%`,
      progress_pct: clamp(Math.max(35, m.innovationsAvgPdca)),
      status: m.innovationsCount > 0 ? 'IN_PROGRESS' : 'PLANNED',
    },
  ];

  const innovationProposals: SoarInnovationProposalEntity[] = [
    {
      id: 'inno-prop-1',
      title: 'HADKET Positive SOAR-SAR Model: รูปแบบการบริหารสถานศึกษาเชิงบวกด้วยฐานข้อมูลดิจิทัลแบบมีส่วนร่วม 4 ฝ่าย',
      category: 'AI',
      inspired_by_soar: 'ผสานจุดแข็งฐานข้อมูล KRUPOCK.COM + พลังวาดฝันร่วมกันของครู ผู้ปกครอง ชุมชน นักเรียน',
      target_students: `นักเรียนทั้งโรงเรียน ${m.totalStudents} คน และคณะครู-ชุมชน`,
      expected_impact: 'ยกระดับผลประเมิน SAR ทั้ง 3 มาตรฐานสู่ระดับยอดเยี่ยม และเป็นต้นแบบ Best Practice ระดับ สพฐ.',
      sar_standard: 'STD_2',
      promoted_innovation_id: null,
    },
    {
      id: 'inno-prop-2',
      title: 'Talent-to-Career Smart Lab: ห้องปฏิบัติการค้นพบแววเด่น 9 ด้านผสานผู้ช่วย AI น้องลิ้นจี่และวิทยาการคำนวณ',
      category: 'STEM',
      inspired_by_soar: 'ต่อยอดระบบวัดแววความสามารถพิเศษ สพฐ. + รายวิชาวิทยาการคำนวณทุกชั้น',
      target_students: 'นักเรียนระดับ ป.1–ม.3 (จัดกลุ่มตามแววเด่นเฉพาะทาง)',
      expected_impact: 'นักเรียนค้นพบศักยภาพตนเองและสร้างโครงงานนวัตกรรมเข้าประกวดระดับเขตพื้นที่ฯ',
      sar_standard: 'STD_1',
      promoted_innovation_id: null,
    },
    {
      id: 'inno-prop-3',
      title: 'Eco-Smart Farm & Local Wisdom Learning Hub: เกษตรอัจฉริยะ IoT ผสานภูมิปัญญาชุมชนสู่ทักษะอาชีพ',
      category: 'LOCAL_WISDOM',
      inspired_by_soar: 'พลังชุมชนและปราชญ์ชาวบ้านรอบโรงเรียน + โครงการ KidBright IoT Smart Farm',
      target_students: 'นักเรียนช่วงชั้น ป.4–ม.3 และเครือข่ายผู้ปกครอง-ชุมชน',
      expected_impact: 'นักเรียนมีทักษะอาชีพเกษตรสมัยใหม่ เชื่อมโยงการออมทรัพย์และอาหารกลางวันยั่งยืน',
      sar_standard: 'STD_3',
      promoted_innovation_id: null,
    },
  ];

  const vision_statement = `${snap.schoolName} เป็นสถานศึกษาแห่งความสุขเชิงบวกและนวัตกรรมดิจิทัล ที่ผสานพลังครู ผู้ปกครอง ชุมชน และนักเรียน เพื่อค้นพบศักยภาพเฉพาะบุคคล พัฒนาผู้เรียนสู่มาตรฐานสากลบนรากฐานภูมิปัญญาท้องถิ่นอย่างยั่งยืน`;

  return {
    vision_statement,
    swot_bridge_json: {
      appreciative_theme:
        'Appreciative Inquiry (5-D Cycle: Define → Discover → Dream → Design → Destiny) — เปลี่ยนจากการจับผิดปัญหา เป็นการปลุกพลังจุดแข็งและวาดฝันอนาคตร่วมกัน',
      rows: swotBridgeRows,
    },
    items_json: items,
    action_plans_json: actionPlans,
    innovation_proposals_json: innovationProposals,
  };
}

/**
 * Generates clean UTF-8 Markdown & NotebookLM Thai Infographic Prompts
 * optimized for 100% accurate Thai text rendering in NotebookLM Studio.
 */
export function buildNotebookLmSourcePack(
  row: SupabaseSchoolSoarRow,
  snap: SoarLiveSystemSnapshot,
  publicOrigin: string
) {
  const m = snap.moduleMetrics;
  const items = Array.isArray(row.items_json) ? row.items_json : [];
  const byDim = {
    S: items.filter((i) => i.dimension === 'S'),
    O: items.filter((i) => i.dimension === 'O'),
    A: items.filter((i) => i.dimension === 'A'),
    R: items.filter((i) => i.dimension === 'R'),
  };
  const stakeLabels: Record<SoarStakeholderKey, string> = {
    TEACHER: 'ครูและบุคลากร',
    PARENT: 'ผู้ปกครอง',
    COMMUNITY: 'ชุมชน/คณะกรรมการสถานศึกษา',
    STUDENT: 'นักเรียน',
    SYSTEM_DATA: 'ฐานข้อมูลจริงของโรงเรียน',
  };
  const sarLabels: Record<SarStandardKey, string> = {
    STD_1: 'มาตรฐานที่ 1 คุณภาพของผู้เรียน',
    STD_2: 'มาตรฐานที่ 2 กระบวนการบริหารและการจัดการ',
    STD_3: 'มาตรฐานที่ 3 กระบวนการจัดการเรียนการสอนที่เน้นผู้เรียนเป็นสำคัญ',
  };

  const mdLines: string[] = [
    `# รายงานการวิเคราะห์ SOAR เชิงบวกและการต่อยอดนวัตกรรม SAR`,
    `## ${row.school_name} (${row.affiliation})`,
    `- **หัวข้อแผนพัฒนา:** ${row.title_th}`,
    `- **ปีการศึกษา (มาตรฐาน สพฐ.):** ภาคเรียนที่ ${row.semester} ปีการศึกษา ${row.academic_year}`,
    `- **ผู้อำนวยการสถานศึกษา:** ${row.director_name || snap.directorName}`,
    `- **ครูผู้รับผิดชอบนวัตกรรม:** ${row.lead_teacher_name || 'คณะครูผู้รับผิดชอบ'}`,
    `- **ดัชนีพลังเชิงบวกของสถานศึกษา (School Positive Vitality Index):** ${snap.vitalityIndex}/100 (${snap.sarReadiness.overallGradeTh})`,
    `- **ความพร้อม SAR 3 มาตรฐาน:** มาตรฐานที่ 1 = ${snap.sarReadiness.std1Score}% | มาตรฐานที่ 2 = ${snap.sarReadiness.std2Score}% | มาตรฐานที่ 3 = ${snap.sarReadiness.std3Score}%`,
    ``,
    `## วิสัยทัศน์และภาพฝันร่วมกัน (Shared Positive Vision)`,
    `> ${row.vision_statement}`,
    ``,
    `## 1. ข้อมูลจริงจากฐานข้อมูลทั้งระบบของสถานศึกษา (Live Evidence Metrics)`,
    `| มิติการวิเคราะห์ | คะแนนดัชนี (เต็ม 100) | หลักฐานเชิงประจักษ์จากฐานข้อมูลจริง | มาตรฐาน SAR |`,
    `|---|---:|---|---|`,
    ...snap.radarAxes.map(
      (a) => `| ${a.label} | ${a.score} | ${a.metricText} | ${sarLabels[a.sarStandard]} |`
    ),
    ``,
    `- นักเรียนทั้งหมด: ${m.totalStudents} คน (${m.gradeLevelsCount} ระดับชั้น) | ครูและบุคลากร: ${m.totalTeachers} ท่าน`,
    `- เอกสาร ปพ.5: ${m.pp5DocsCount} เล่ม | รายวิชาหลักสูตร สพฐ.: ${m.curriculumSubjectsCount} วิชา | คาบตารางสอน: ${m.timetableSlotsCount} คาบ`,
    `- วัดแววความสามารถพิเศษ สพฐ.: คัดกรองแล้ว ${m.talentScreenedCount} คน`,
    `- ออมทรัพย์นักเรียน: ยอดออมสะสม ${m.savingsCumulativeThb.toLocaleString('th-TH')} บาท (มีส่วนร่วม ${m.savingsParticipationPct}%)`,
    `- สุขภาวะ: ดื่มนม ${m.healthMilkCompliancePct}% | แปรงฟัน ${m.healthBrushingCompliancePct}%`,
    `- เยี่ยมบ้าน GIS & SDQ: พิกัดบ้าน ${m.homeVisitTotal} หลัง (${m.villageClustersCount} หมู่บ้าน) | SDQ ปกติ ${m.sdqNormalPct}%`,
    `- นวัตกรรม PDCA: ${m.innovationsCount} โครงงาน | IoT Smart Farm: ${m.iotProjectsCount} | น้องลิ้นจี่ AI: ${m.lycheeDocsCount} คลังความรู้`,
    `- รายงานโครงการ 8 ส่วน: ${m.projectReportsCount} โครงการ | ปฏิทินงาน ว PA: ${m.calendarEventsCount} กิจกรรม (${m.calendarTotalHours} ชม.)`,
    ``,
    `## 2. การต่อยอดจาก SWOT สู่ SOAR เชิงบวก (Positive Mindset Transformation)`,
    ...(row.swot_bridge_json?.rows || []).map(
      (r, idx) =>
        `${idx + 1}. **เดิม (${r.swot_origin_type}):** ${r.swot_statement}  \n   **พลิกมุมมองเชิงบวกสู่ SOAR (${r.soar_target_dim}):** ${r.positive_reframe} *(ผู้ขับเคลื่อนหลัก: ${r.stakeholder_lead})*`
    ),
    ``,
    `## 3. การวิเคราะห์ SOAR 4 มิติแบบมีส่วนร่วม (ครู · ผู้ปกครอง · ชุมชน · นักเรียน)`,
    ``,
    `### S — Strengths (จุดแข็งและศักยภาพเด่นภายใน) [${byDim.S.length} ประเด็น]`,
    ...byDim.S.map(
      (i, idx) =>
        `${idx + 1}. **${i.title}** *(มุมมอง: ${stakeLabels[i.stakeholder]} · พลังบวก +${i.votes})* — ${i.detail}${i.evidence_metric ? ` [หลักฐาน: ${i.evidence_metric}]` : ''}`
    ),
    ``,
    `### O — Opportunities (โอกาสและพลังเครือข่ายภายนอก) [${byDim.O.length} ประเด็น]`,
    ...byDim.O.map(
      (i, idx) =>
        `${idx + 1}. **${i.title}** *(มุมมอง: ${stakeLabels[i.stakeholder]} · พลังบวก +${i.votes})* — ${i.detail}${i.evidence_metric ? ` [หลักฐาน: ${i.evidence_metric}]` : ''}`
    ),
    ``,
    `### A — Aspirations (ความมุ่งฝันและแรงบันดาลใจร่วมกัน) [${byDim.A.length} ประเด็น]`,
    ...byDim.A.map(
      (i, idx) =>
        `${idx + 1}. **${i.title}** *(มุมมอง: ${stakeLabels[i.stakeholder]} · พลังบวก +${i.votes})* — ${i.detail}${i.evidence_metric ? ` [หลักฐาน: ${i.evidence_metric}]` : ''}`
    ),
    ``,
    `### R — Results (ผลลัพธ์และตัวชี้วัดความสำเร็จที่จับต้องได้) [${byDim.R.length} ประเด็น]`,
    ...byDim.R.map(
      (i, idx) =>
        `${idx + 1}. **${i.title}** *(มุมมอง: ${stakeLabels[i.stakeholder]} · พลังบวก +${i.votes})* — ${i.detail}${i.evidence_metric ? ` [หลักฐาน: ${i.evidence_metric}]` : ''}`
    ),
    ``,
    `## 4. แผนปฏิบัติการพัฒนาและตัวชี้วัดความสำเร็จ (Action Plan & SAR KPIs)`,
    ...(row.action_plans_json || []).map(
      (p, idx) =>
        `${idx + 1}. **${p.title}** (${sarLabels[p.sar_standard]}) | ผู้รับผิดชอบ: ${p.responsible_group} | ระยะเวลา: ${p.timeline_th} | KPI: ${p.kpi_metric} | เป้าหมาย: ${p.target_value} | ปัจจุบัน: ${p.current_value} (${p.progress_pct}%)`
    ),
    ``,
    `## 5. ข้อเสนอแนะการต่อยอดนวัตกรรมสถานศึกษา (Next-Gen School Innovations)`,
    ...(row.innovation_proposals_json || []).map(
      (p, idx) =>
        `${idx + 1}. **${p.title}** [${p.category} · ${sarLabels[p.sar_standard]}] — แรงบันดาลใจจาก SOAR: ${p.inspired_by_soar} | กลุ่มเป้าหมาย: ${p.target_students} | ผลกระทบที่คาดหวัง: ${p.expected_impact}`
    ),
  ];

  const markdown = mdLines.join('\n');
  const liveSourceUrl = `${publicOrigin.replace(/\/$/, '')}/api/soar/public/${encodeURIComponent(
    row.share_token
  )}/notebooklm-source`;
  const publicParticipateUrl = `${publicOrigin.replace(/\/$/, '')}/share/soar/${encodeURIComponent(
    row.share_token
  )}`;

  const prompts = [
    {
      id: 'editorial_colorful_a4',
      title_th: 'อินโฟกราฟิกสรุปผู้บริหาร SOAR + SAR (สีสันสดใส ภาษาไทย 100%)',
      aspect_ratio: '3:4',
      prompt: [
        `สร้างอินโฟกราฟิกภาษาไทยขนาดแนวตั้ง A4 สีสันสดใส ทันสมัย สวยงามระดับงานออกแบบมืออาชีพ สำหรับ "${row.school_name}" ปีการศึกษา ${row.academic_year}`,
        `ข้อกำหนดสำคัญที่สุดด้านภาษาไทย: ใช้เฉพาะคำภาษาไทยและตัวเลขจากแหล่งข้อมูลที่ให้ไว้เท่านั้น สะกดภาษาไทยและวางสระ-วรรณยุกต์ให้ถูกต้อง 100% ชัดเจน อ่านง่าย ห้ามใช้คำเพี้ยนหรือตัวอักษรประหลาดเด็ดขาด`,
        `หัวข้อหลักด้านบน: "แผนพัฒนาเชิงบวก SOAR สู่คุณภาพ SAR ${row.school_name} ปีการศึกษา ${row.academic_year}"`,
        `แสดงแบนเนอร์ตัวเลขสำคัญ: ดัชนีพลังเชิงบวก ${snap.vitalityIndex}/100 (${snap.sarReadiness.overallGradeTh}) | นักเรียน ${m.totalStudents} คน | ปพ.5 ${m.pp5DocsCount} เล่ม | พิกัดเยี่ยมบ้าน GIS ${m.homeVisitTotal} หลัง`,
        `จัดวางผัง 4 กล่องสีสดใสแบบ 2x2 สำหรับ SOAR:`,
        `- กล่องสีเขียวมรกต "S จุดแข็ง (Strengths)" สรุป 2-3 ประเด็นหลักจากข้อมูลจริง`,
        `- กล่องสีฟ้าสดใส "O โอกาส (Opportunities)" สรุป 2-3 ประเด็นเครือข่ายชุมชนและนโยบาย สพฐ.`,
        `- กล่องสีม่วงอมชมพู "A ความมุ่งฝัน (Aspirations)" สรุปภาพฝันร่วมกันของ ครู-ผู้ปกครอง-ชุมชน-นักเรียน`,
        `- กล่องสีส้มทอง "R ผลลัพธ์ (Results & KPIs)" สรุปเป้าหมายความสำเร็จตามมาตรฐาน SAR ทั้ง 3 ด้าน (มฐ.1: ${snap.sarReadiness.std1Score}%, มฐ.2: ${snap.sarReadiness.std2Score}%, มฐ.3: ${snap.sarReadiness.std3Score}%)`,
        `ด้านล่างสุดแสดงแถบ "3 นวัตกรรมต่อยอดอนาคต" ด้วยไอคอนสีสดใสน่ารัก สไตล์ Educational Flat-Modern Infographic พื้นหลังสว่างสะอาดตา`,
      ].join('\n'),
    },
    {
      id: 'landscape_board',
      title_th: 'โปสเตอร์บอร์ดนำเสนอแนวนอน 16:9 (สำหรับประชุมครู-ผู้ปกครอง-ชุมชน)',
      aspect_ratio: '16:9',
      prompt: [
        `ออกแบบสไลด์อินโฟกราฟิกแนวนอน 16:9 สีสันสดใส อ่านง่าย สื่อพลังเชิงบวก (Appreciative Inquiry) หัวข้อ "ร่วมวาดฝันพัฒนา${row.school_name} ด้วย SOAR Analysis ปีการศึกษา ${row.academic_year}"`,
        `เข้มงวดภาษาไทย 100%: ใช้หัวข้อสั้น กระชับ ถูกต้องตามอักขรวิธีไทยทุกตัวอักษร ไม่มีสระลอยหรือคำขาด`,
        `แบ่งเป็น 4 คอลัมน์แนวตั้งสีรุ้งพาสเทลสดใส (S เขียว · O ฟ้า · A ม่วง · R ส้ม) พร้อมแถบไอคอนผู้มีส่วนร่วม 4 ฝ่าย: ครู ผู้ปกครอง ชุมชน และนักเรียน`,
        `ระบุตัวเลขจริง: ดัชนีพลังเชิงบวก ${snap.vitalityIndex}/100, นักเรียน ${m.totalStudents} คน, นวัตกรรม ${m.innovationsCount} โครงงาน, แผนพัฒนา ${row.action_plans_json.length} โครงการ`,
      ].join('\n'),
    },
    {
      id: 'swot_to_soar_story',
      title_th: 'อินโฟกราฟิกเปรียบเทียบ "ต่อยอดจาก SWOT สู่ SOAR เชิงบวก"',
      aspect_ratio: '3:4',
      prompt: [
        `สร้างอินโฟกราฟิกภาษาไทยแนวตั้งเปรียบเทียบการยกระดับจาก SWOT แบบเดิม สู่ SOAR เชิงบวก ของ "${row.school_name}"`,
        `ฝั่งซ้ายโทนสีเทา-ฟ้าอ่อน แสดงกรอบคิดเดิม (SWOT) และมีลูกศรสีทองพุ่งไปยังฝั่งขวาโทนสีสดใสมีชีวิตชีวา (SOAR: จุดแข็ง โอกาส ความมุ่งฝัน ผลลัพธ์)`,
        `คัดเลือก 4 ประเด็นการพลิกมุมมองเชิงบวกจากข้อมูลจริงในแหล่งข้อมูล และสรุปเป้าหมาย SAR ทั้ง 3 มาตรฐานด้านล่าง ใช้ภาษาไทยที่ถูกต้องสมบูรณ์ 100%`,
      ].join('\n'),
    },
    {
      id: 'innovation_roadmap',
      title_th: 'แผนที่นำทางนวัตกรรมสถานศึกษา (Innovation Roadmap & SAR)',
      aspect_ratio: '16:9',
      prompt: [
        `สร้างอินโฟกราฟิกแนวนอนแบบ Roadmap เส้นทางสีสันสดใส แสดงการต่อยอดผลวิเคราะห์ SOAR สู่ ${row.innovation_proposals_json.length} นวัตกรรมเรือธงของ "${row.school_name}" ปีการศึกษา ${row.academic_year}`,
        `ใช้คำภาษาไทยที่ถูกต้อง 100% อ่านง่าย แสดงชื่อนวัตกรรม กลุ่มเป้าหมาย และผลลัพธ์มาตรฐาน SAR ของแต่ละนวัตกรรมอย่างชัดเจน`,
      ].join('\n'),
    },
  ];

  return {
    markdown,
    fileName: `SOAR_SAR_${row.academic_year}_NotebookLM_Source.md`,
    liveSourceUrl,
    publicParticipateUrl,
    prompts,
  };
}

function normalizeSoarRow(
  body: Record<string, unknown>,
  snap: SoarLiveSystemSnapshot,
  authUser: { id: string; fullName: string } | null,
  existing?: SupabaseSchoolSoarRow | null
): SupabaseSchoolSoarRow {
  const nowIso = new Date().toISOString();
  const academicYear =
    typeof body.academic_year === 'string' && /^\d{4}$/.test(body.academic_year.trim())
      ? body.academic_year.trim()
      : existing?.academic_year || snap.academicYear;
  const semester =
    body.semester === '1' || body.semester === '2'
      ? body.semester
      : existing?.semester || snap.semester;

  const autoSeed = existing
    ? null
    : buildAutoSynthesizedSoarPlan(snap, authUser?.fullName || 'ครูผู้รับผิดชอบนวัตกรรม');

  return {
    id:
      (typeof body.id === 'string' && body.id.trim()) ||
      existing?.id ||
      `soar-${academicYear}-${Date.now().toString(36)}`,
    academic_year: academicYear,
    semester,
    title_th:
      String(
        body.title_th ??
          existing?.title_th ??
          `การวิเคราะห์ SOAR เชิงบวกเพื่อพัฒนาสถานศึกษาและต่อยอด SAR ปีการศึกษา ${academicYear}`
      )
        .trim()
        .slice(0, 260),
    vision_statement: String(
      body.vision_statement ?? existing?.vision_statement ?? autoSeed?.vision_statement ?? ''
    )
      .trim()
      .slice(0, 2000),
    school_name: String(body.school_name ?? existing?.school_name ?? snap.schoolName).trim(),
    affiliation: String(body.affiliation ?? existing?.affiliation ?? snap.affiliation).trim(),
    director_name: String(body.director_name ?? existing?.director_name ?? snap.directorName).trim(),
    lead_teacher_name: String(
      body.lead_teacher_name ?? existing?.lead_teacher_name ?? authUser?.fullName ?? ''
    ).trim(),
    share_token:
      (typeof body.share_token === 'string' && body.share_token.trim()) ||
      existing?.share_token ||
      makeShareToken(academicYear),
    public_participation_enabled:
      typeof body.public_participation_enabled === 'boolean'
        ? body.public_participation_enabled
        : existing?.public_participation_enabled ?? true,
    swot_bridge_json:
      body.swot_bridge_json && typeof body.swot_bridge_json === 'object'
        ? (body.swot_bridge_json as SupabaseSchoolSoarRow['swot_bridge_json'])
        : existing?.swot_bridge_json || autoSeed?.swot_bridge_json || { rows: [] },
    items_json: Array.isArray(body.items_json)
      ? (body.items_json as SoarItemEntity[])
      : existing?.items_json || autoSeed?.items_json || [],
    action_plans_json: Array.isArray(body.action_plans_json)
      ? (body.action_plans_json as SoarActionPlanEntity[])
      : existing?.action_plans_json || autoSeed?.action_plans_json || [],
    innovation_proposals_json: Array.isArray(body.innovation_proposals_json)
      ? (body.innovation_proposals_json as SoarInnovationProposalEntity[])
      : existing?.innovation_proposals_json || autoSeed?.innovation_proposals_json || [],
    system_snapshot_json: (snap as unknown) as Record<string, unknown>,
    notebooklm_sync_json:
      body.notebooklm_sync_json && typeof body.notebooklm_sync_json === 'object'
        ? {
            ...(existing?.notebooklm_sync_json || {}),
            ...(body.notebooklm_sync_json as Record<string, unknown>),
          }
        : existing?.notebooklm_sync_json || {},
    ai_infographics_json: Array.isArray(body.ai_infographics_json)
      ? (body.ai_infographics_json as SoarAiInfographicEntity[])
      : existing?.ai_infographics_json || [],
    status:
      body.status === 'DRAFT' || body.status === 'ARCHIVED' || body.status === 'ACTIVE'
        ? body.status
        : existing?.status || 'ACTIVE',
    created_by: existing?.created_by || authUser?.id || null,
    created_at: existing?.created_at || nowIso,
    updated_at: nowIso,
  };
}

function getRequestOrigin(req: { protocol: string; get: (h: string) => string | undefined }): string {
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  const host = req.get('x-forwarded-host') || req.get('host') || 'krupock.com';
  return `${proto}://${host}`;
}

function escapeHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// PUBLIC ROUTES (Tokenized QR Participation + NotebookLM Live Source Crawler)
// ============================================================================

soarAnalysisRouter.get('/public/:token/notebooklm-source', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const format = String(req.query.format || 'html').toLowerCase();
  const db = getDb();

  const supa = await getSchoolSoarByShareTokenFromSupabase(token);
  const row =
    supa.item || getLocalSoarList(db).find((x) => x.share_token === token) || null;

  if (!row) {
    res.status(404).type('text/plain; charset=utf-8').send('ไม่พบข้อมูล SOAR Analysis สำหรับรหัสซิงค์นี้');
    return;
  }

  const snap = await synthesizeLiveSchoolSystemSnapshot(db, row.academic_year);
  const pack = buildNotebookLmSourcePack(row, snap, getRequestOrigin(req));

  if (format === 'md' || format === 'markdown' || format === 'txt') {
    res
      .status(200)
      .setHeader('Content-Type', 'text/markdown; charset=utf-8')
      .setHeader('Content-Disposition', `inline; filename="${pack.fileName}"`)
      .send(pack.markdown);
    return;
  }

  // Clean semantic UTF-8 HTML document specifically optimized for Google NotebookLM Website Source crawler!
  const items = Array.isArray(row.items_json) ? row.items_json : [];
  const renderSection = (dim: SoarDimensionKey, heading: string) => {
    const list = items.filter((i) => i.dimension === dim);
    return `
      <section>
        <h2>${escapeHtml(heading)} (${list.length} ประเด็น)</h2>
        <ul>
          ${list
            .map(
              (i) =>
                `<li><strong>${escapeHtml(i.title)}</strong> (${escapeHtml(i.author_name)} · โหวตพลังบวก +${i.votes}): ${escapeHtml(i.detail)}${i.evidence_metric ? ` — <em>หลักฐานจริง: ${escapeHtml(i.evidence_metric)}</em>` : ''}</li>`
            )
            .join('\n')}
        </ul>
      </section>`;
  };

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(row.title_th)} — ${escapeHtml(row.school_name)}</title>
  <style>
    body { font-family: "Sarabun", "TH Sarabun New", system-ui, sans-serif; max-width: 960px; margin: 24px auto; padding: 0 20px; line-height: 1.65; color: #1e293b; background: #fff; }
    h1 { color: #0f172a; border-bottom: 3px solid #4f46e5; padding-bottom: 8px; }
    h2 { color: #1e3a8a; margin-top: 26px; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
    blockquote { border-left: 4px solid #10b981; background: #ecfdf5; padding: 12px 16px; margin: 12px 0; font-weight: 600; }
    .meta { background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px 18px; border-radius: 10px; }
  </style>
</head>
<body>
  <article>
    <header>
      <h1>${escapeHtml(row.title_th)}</h1>
      <div class="meta">
        <p><strong>สถานศึกษา:</strong> ${escapeHtml(row.school_name)} (${escapeHtml(row.affiliation)})</p>
        <p><strong>ปีการศึกษา (สพฐ.):</strong> ภาคเรียนที่ ${escapeHtml(row.semester)} ปีการศึกษา ${escapeHtml(row.academic_year)}</p>
        <p><strong>ดัชนีพลังเชิงบวกของสถานศึกษา:</strong> ${snap.vitalityIndex}/100 (${escapeHtml(snap.sarReadiness.overallGradeTh)})</p>
        <p><strong>ความพร้อมมาตรฐาน SAR:</strong> มาตรฐานที่ 1 = ${snap.sarReadiness.std1Score}% | มาตรฐานที่ 2 = ${snap.sarReadiness.std2Score}% | มาตรฐานที่ 3 = ${snap.sarReadiness.std3Score}%</p>
      </div>
      <blockquote>วิสัยทัศน์และภาพฝันร่วมกัน: ${escapeHtml(row.vision_statement)}</blockquote>
    </header>

    <section>
      <h2>ข้อมูลเชิงประจักษ์จากฐานข้อมูลจริงทั้งระบบ (${escapeHtml(row.school_name)})</h2>
      <table>
        <thead>
          <tr><th>มิติการวิเคราะห์</th><th>คะแนนดัชนี</th><th>หลักฐานข้อมูลจริงในระบบ</th></tr>
        </thead>
        <tbody>
          ${snap.radarAxes
            .map(
              (a) =>
                `<tr><td>${escapeHtml(a.label)}</td><td>${a.score}/100</td><td>${escapeHtml(a.metricText)}</td></tr>`
            )
            .join('\n')}
        </tbody>
      </table>
    </section>

    <section>
      <h2>การต่อยอดจาก SWOT สู่ SOAR เชิงบวก (Appreciative Inquiry)</h2>
      <ol>
        ${(row.swot_bridge_json?.rows || [])
          .map(
            (r) =>
              `<li><strong>กรอบเดิม (${escapeHtml(r.swot_origin_type)}):</strong> ${escapeHtml(r.swot_statement)} → <strong>พลิกมุมมองเชิงบวก (${escapeHtml(r.soar_target_dim)}):</strong> ${escapeHtml(r.positive_reframe)}</li>`
          )
          .join('\n')}
      </ol>
    </section>

    ${renderSection('S', 'S — Strengths (จุดแข็งและศักยภาพเด่นภายใน)')}
    ${renderSection('O', 'O — Opportunities (โอกาสและพลังเครือข่ายภายนอก)')}
    ${renderSection('A', 'A — Aspirations (ความมุ่งฝันและแรงบันดาลใจร่วมกัน)')}
    ${renderSection('R', 'R — Results (ผลลัพธ์และตัวชี้วัดความสำเร็จที่จับต้องได้)')}

    <section>
      <h2>แผนปฏิบัติการพัฒนาและตัวชี้วัด SAR (Action Plan & KPIs)</h2>
      <table>
        <thead><tr><th>โครงการ/แผนปฏิบัติการ</th><th>ผู้รับผิดชอบ</th><th>KPI & เป้าหมาย</th><th>ความก้าวหน้า</th></tr></thead>
        <tbody>
          ${(row.action_plans_json || [])
            .map(
              (p) =>
                `<tr><td>${escapeHtml(p.title)}</td><td>${escapeHtml(p.responsible_group)}</td><td>${escapeHtml(p.kpi_metric)} (${escapeHtml(p.target_value)})</td><td>${p.progress_pct}% (${escapeHtml(p.current_value)})</td></tr>`
            )
            .join('\n')}
        </tbody>
      </table>
    </section>

    <section>
      <h2>นวัตกรรมต่อยอดสถานศึกษา (Next-Gen School Innovations)</h2>
      <ol>
        ${(row.innovation_proposals_json || [])
          .map(
            (p) =>
              `<li><strong>${escapeHtml(p.title)}</strong> [${escapeHtml(p.category)}] — ${escapeHtml(p.inspired_by_soar)} | กลุ่มเป้าหมาย: ${escapeHtml(p.target_students)} | ผลที่คาดว่าจะได้รับ: ${escapeHtml(p.expected_impact)}</li>`
          )
          .join('\n')}
      </ol>
    </section>
  </article>
</body>
</html>`;

  res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
});

soarAnalysisRouter.get('/public/:token', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const db = getDb();
  const supa = await getSchoolSoarByShareTokenFromSupabase(token);
  const row =
    supa.item || getLocalSoarList(db).find((x) => x.share_token === token) || null;
  if (!row) {
    res.status(404).json({ ok: false, error: 'ไม่พบกระดาน SOAR Analysis ที่ระบุ' });
    return;
  }
  const snap = await synthesizeLiveSchoolSystemSnapshot(db, row.academic_year);
  res.json({
    ok: true,
    item: row,
    liveSnapshot: snap,
    notebookLmSourceUrl: `${getRequestOrigin(req)}/api/soar/public/${encodeURIComponent(token)}/notebooklm-source`,
  });
});

soarAnalysisRouter.post('/public/:token/participate', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const db = getDb();
  const supa = await getSchoolSoarByShareTokenFromSupabase(token);
  const existing =
    supa.item || getLocalSoarList(db).find((x) => x.share_token === token) || null;

  if (!existing) {
    res.status(404).json({ ok: false, error: 'ไม่พบกระดาน SOAR Analysis ที่ระบุ' });
    return;
  }
  if (!existing.public_participation_enabled) {
    res.status(403).json({ ok: false, error: 'กระดานนี้ปิดรับความคิดเห็นสาธารณะชั่วคราว' });
    return;
  }

  const b = (req.body || {}) as Record<string, unknown>;
  const dimension = String(b.dimension || 'A').toUpperCase();
  const stakeholder = String(b.stakeholder || 'PARENT').toUpperCase();
  const title = String(b.title || '').trim().slice(0, 220);
  const detail = String(b.detail || '').trim().slice(0, 1200);
  const authorName = String(b.author_name || '').trim().slice(0, 120) || 'ผู้ร่วมพัฒนาสถานศึกษา';
  const sarStandard = String(b.sar_standard || 'STD_1').toUpperCase();

  if (!title) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุหัวข้อความคิดเห็นหรือภาพฝันเชิงบวก' });
    return;
  }

  const newItem: SoarItemEntity = {
    id: `soar-pub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dimension: (VALID_DIMS.has(dimension) ? dimension : 'A') as SoarDimensionKey,
    stakeholder: (VALID_STAKEHOLDERS.has(stakeholder) && stakeholder !== 'SYSTEM_DATA'
      ? stakeholder
      : 'PARENT') as SoarStakeholderKey,
    author_name: authorName,
    title,
    detail: detail || title,
    evidence_metric: String(b.evidence_metric || '').trim().slice(0, 180) || undefined,
    sar_standard: (VALID_SAR.has(sarStandard) ? sarStandard : 'STD_1') as SarStandardKey,
    votes: 1,
    source: 'PUBLIC_PARTICIPANT',
    created_at: new Date().toISOString(),
  };

  const updated: SupabaseSchoolSoarRow = {
    ...existing,
    items_json: [newItem, ...(existing.items_json || [])],
    updated_at: new Date().toISOString(),
  };

  const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
  saveLocalSoarMirror(db, saved.item || updated);

  res.json({
    ok: true,
    persistedToSupabase: saved.ok,
    newItem,
    item: saved.item || updated,
  });
});

soarAnalysisRouter.post('/public/:token/vote/:itemId', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const itemId = String(req.params.itemId || '').trim();
  const db = getDb();
  const supa = await getSchoolSoarByShareTokenFromSupabase(token);
  const existing =
    supa.item || getLocalSoarList(db).find((x) => x.share_token === token) || null;
  if (!existing) {
    res.status(404).json({ ok: false, error: 'ไม่พบกระดาน SOAR Analysis' });
    return;
  }
  const updatedItems = (existing.items_json || []).map((i) =>
    i.id === itemId ? { ...i, votes: (Number(i.votes) || 0) + 1 } : i
  );
  const updated: SupabaseSchoolSoarRow = {
    ...existing,
    items_json: updatedItems,
    updated_at: new Date().toISOString(),
  };
  const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
  saveLocalSoarMirror(db, saved.item || updated);
  res.json({ ok: true, item: saved.item || updated });
});

// ============================================================================
// AUTHENTICATED ROUTES (/api/soar/*)
// ============================================================================

// GET /api/soar — List analyses + real-time school DB synthesis snapshot
soarAnalysisRouter.get('/', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const obecNow = resolveObecAcademicInfoFromDate();
  const defaultYear =
    db.siteSettings?.active_academic_year || db.settings.academicYear || obecNow.academicYear;
  const defaultSemester =
    db.siteSettings?.active_semester || db.settings.semester || obecNow.semester;
  const queryYear = String(req.query.academic_year || 'ALL').trim();

  const [supaList, liveSnapshot] = await Promise.all([
    listSchoolSoarAnalysesFromSupabase({
      academicYear: queryYear !== 'ALL' ? queryYear : undefined,
    }),
    synthesizeLiveSchoolSystemSnapshot(
      db,
      queryYear !== 'ALL' ? queryYear : defaultYear
    ),
  ]);

  let items = supaList.ok
    ? supaList.items
    : getLocalSoarList(db).filter((x) => queryYear === 'ALL' || x.academic_year === queryYear);

  // If empty on first visit, synthesize & persist an authentic initial SOAR analysis from the school's real DB!
  if (items.length === 0 && req.query.auto_init !== 'false') {
    const initialRow = normalizeSoarRow(
      {
        academic_year: queryYear !== 'ALL' ? queryYear : defaultYear,
        semester: defaultSemester,
      },
      liveSnapshot,
      req.authUser ? { id: req.authUser.id, fullName: req.authUser.fullName } : null
    );
    const saved = await upsertSchoolSoarAnalysisToSupabase(initialRow);
    const finalRow = saved.item || initialRow;
    saveLocalSoarMirror(db, finalRow);
    items = [finalRow];
  }

  const gas = getGasDriveConfig();
  res.json({
    ok: true,
    storageSource: supaList.ok ? 'supabase' : 'local-mirror',
    defaultAcademicYear: defaultYear,
    defaultSemester,
    geminiConfigured: Boolean(getEffectiveGeminiApiKey(db)),
    gasConfigured: gas.configured,
    liveSnapshot,
    items,
  });
});

// POST /api/soar — Create or update a SOAR analysis
soarAnalysisRouter.post('/', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const body = (req.body || {}) as Record<string, unknown>;
  const reqId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : '';

  let existing: SupabaseSchoolSoarRow | null = null;
  if (reqId) {
    const got = await getSchoolSoarAnalysisFromSupabase(reqId);
    existing = got.item || getLocalSoarList(db).find((x) => x.id === reqId) || null;
  }

  const snap = await synthesizeLiveSchoolSystemSnapshot(
    db,
    typeof body.academic_year === 'string' ? body.academic_year : existing?.academic_year
  );
  const row = normalizeSoarRow(
    body,
    snap,
    { id: req.authUser!.id, fullName: req.authUser!.fullName },
    existing
  );

  const saved = await upsertSchoolSoarAnalysisToSupabase(row);
  const finalRow = saved.item || row;
  saveLocalSoarMirror(db, finalRow);

  logAudit(
    req.authUser!,
    existing ? 'UPDATE' : 'CREATE',
    'INNOVATION',
    'SchoolSoarAnalysis',
    `${existing ? 'อัปเดต' : 'สร้าง'}รายงานวิเคราะห์ SOAR เชิงบวก: ${finalRow.title_th} (ปีการศึกษา ${finalRow.academic_year})`,
    finalRow.id
  );

  res.json({
    ok: true,
    persistedToSupabase: saved.ok,
    item: finalRow,
    liveSnapshot: snap,
  });
});

// POST /api/soar/auto-synthesize — Re-analyze entire live school DB (with optional Gemini enrichment)
soarAnalysisRouter.post(
  '/auto-synthesize',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const body = (req.body || {}) as {
      id?: string;
      academic_year?: string;
      use_gemini_ai?: boolean;
    };
    const reqId = String(body.id || '').trim();
    let existing: SupabaseSchoolSoarRow | null = null;
    if (reqId) {
      const got = await getSchoolSoarAnalysisFromSupabase(reqId);
      existing = got.item || getLocalSoarList(db).find((x) => x.id === reqId) || null;
    }

    const snap = await synthesizeLiveSchoolSystemSnapshot(
      db,
      body.academic_year || existing?.academic_year
    );
    const synthesized = buildAutoSynthesizedSoarPlan(snap, req.authUser!.fullName);

    // Optional Gemini 4 Hydrogen enrichment if requested & key configured
    let aiEnhanced = false;
    const geminiKey = getEffectiveGeminiApiKey(db);
    if (body.use_gemini_ai && geminiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const prompt = `คุณคือผู้เชี่ยวชาญด้านการวิเคราะห์ SOAR Analysis (Strengths, Opportunities, Aspirations, Results) และมาตรฐาน SAR ของ สพฐ. ประเทศไทย
ข้อมูลจริงของ "${snap.schoolName}" (${snap.affiliation}) ปีการศึกษา ${snap.academicYear}:
- ดัชนีพลังเชิงบวก: ${snap.vitalityIndex}/100
- นักเรียน ${snap.moduleMetrics.totalStudents} คน (${snap.moduleMetrics.gradeLevelsCount} ชั้น), ครู ${snap.moduleMetrics.totalTeachers} ท่าน
- ปพ.5: ${snap.moduleMetrics.pp5DocsCount} เล่ม, หลักสูตร: ${snap.moduleMetrics.curriculumSubjectsCount} วิชา
- วัดแววความสามารถพิเศษ: ${snap.moduleMetrics.talentScreenedCount} คน
- ออมเงินสะสม: ${snap.moduleMetrics.savingsCumulativeThb} บาท, เยี่ยมบ้าน GIS: ${snap.moduleMetrics.homeVisitTotal} หลัง (${snap.moduleMetrics.villageClustersCount} หมู่บ้าน), SDQ ปกติ ${snap.moduleMetrics.sdqNormalPct}%
- นวัตกรรม PDCA: ${snap.moduleMetrics.innovationsCount} โครงงาน, IoT Smart Farm: ${snap.moduleMetrics.iotProjectsCount}

กรุณาตอบเป็น JSON เท่านั้น ในรูปแบบ:
{"vision_statement":"วิสัยทัศน์เชิงบวก 1 ย่อหน้าสั้นทรงพลัง","extra_innovation":{"title":"ชื่อนวัตกรรมต่อยอดที่สอดคล้องบริบทโรงเรียน","inspired_by_soar":"จุดแข็ง/โอกาสที่ต่อยอด","target_students":"กลุ่มเป้าหมาย","expected_impact":"ผลลัพธ์เชิงบวกต่อผู้เรียนและ SAR"}}`;

        const interaction = await ai.interactions.create({
          model: db.aiVoiceConfig?.gemini_chat_model || 'gemini-4-hydrogen',
          input: prompt,
        });
        const text = String(interaction.output_text || '').trim();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            vision_statement?: string;
            extra_innovation?: {
              title?: string;
              inspired_by_soar?: string;
              target_students?: string;
              expected_impact?: string;
            };
          };
          if (parsed.vision_statement) {
            synthesized.vision_statement = parsed.vision_statement.trim();
          }
          if (parsed.extra_innovation?.title) {
            synthesized.innovation_proposals_json.unshift({
              id: `inno-ai-${Date.now().toString(36)}`,
              title: parsed.extra_innovation.title.trim(),
              category: 'AI',
              inspired_by_soar: parsed.extra_innovation.inspired_by_soar || 'สังเคราะห์เชิงลึกด้วย Gemini AI จากข้อมูลทั้งระบบ',
              target_students: parsed.extra_innovation.target_students || `นักเรียน ${snap.moduleMetrics.totalStudents} คน`,
              expected_impact: parsed.extra_innovation.expected_impact || 'ยกระดับคุณภาพผู้เรียนและ SAR',
              sar_standard: 'STD_1',
              promoted_innovation_id: null,
            });
          }
          aiEnhanced = true;
        }
      } catch {
        // Fallback smoothly to deterministic live DB synthesis
      }
    }

    // Preserve all human/public stakeholder items when re-synthesizing!
    const preservedHumanItems = (existing?.items_json || []).filter(
      (i) => i.source !== 'AUTO_SYSTEM'
    );
    const mergedItems = [...preservedHumanItems, ...synthesized.items_json];

    const updated = normalizeSoarRow(
      {
        id: existing?.id,
        academic_year: snap.academicYear,
        semester: snap.semester,
        title_th: existing?.title_th,
        vision_statement: synthesized.vision_statement,
        swot_bridge_json: synthesized.swot_bridge_json,
        items_json: mergedItems,
        action_plans_json:
          existing?.action_plans_json?.length ? existing.action_plans_json : synthesized.action_plans_json,
        innovation_proposals_json: existing?.innovation_proposals_json?.length
          ? existing.innovation_proposals_json
          : synthesized.innovation_proposals_json,
      },
      snap,
      { id: req.authUser!.id, fullName: req.authUser!.fullName },
      existing
    );

    const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
    const finalRow = saved.item || updated;
    saveLocalSoarMirror(db, finalRow);

    res.json({
      ok: true,
      persistedToSupabase: saved.ok,
      aiEnhanced,
      item: finalRow,
      liveSnapshot: snap,
    });
  }
);

// POST /api/soar/:id/items — Add a SOAR card (Staff/Teacher/Parent/Community/Student)
soarAnalysisRouter.post('/:id/items', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const db = getDb();
  const got = await getSchoolSoarAnalysisFromSupabase(id);
  const existing = got.item || getLocalSoarList(db).find((x) => x.id === id) || null;
  if (!existing) {
    res.status(404).json({ ok: false, error: 'ไม่พบข้อมูล SOAR Analysis' });
    return;
  }

  const b = (req.body || {}) as Record<string, unknown>;
  const dimension = String(b.dimension || 'S').toUpperCase();
  const stakeholder = String(b.stakeholder || 'TEACHER').toUpperCase();
  const sarStandard = String(b.sar_standard || 'STD_1').toUpperCase();
  const title = String(b.title || '').trim().slice(0, 240);
  if (!title) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุหัวข้อประเด็น SOAR' });
    return;
  }

  const newItem: SoarItemEntity = {
    id: `soar-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dimension: (VALID_DIMS.has(dimension) ? dimension : 'S') as SoarDimensionKey,
    stakeholder: (VALID_STAKEHOLDERS.has(stakeholder) ? stakeholder : 'TEACHER') as SoarStakeholderKey,
    author_name: String(b.author_name || req.authUser!.fullName).trim().slice(0, 140),
    title,
    detail: String(b.detail || title).trim().slice(0, 1500),
    evidence_metric: String(b.evidence_metric || '').trim().slice(0, 200) || undefined,
    sar_standard: (VALID_SAR.has(sarStandard) ? sarStandard : 'STD_1') as SarStandardKey,
    votes: 1,
    source: 'STAFF',
    created_at: new Date().toISOString(),
  };

  const updated: SupabaseSchoolSoarRow = {
    ...existing,
    items_json: [newItem, ...(existing.items_json || [])],
    updated_at: new Date().toISOString(),
  };
  const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
  const finalRow = saved.item || updated;
  saveLocalSoarMirror(db, finalRow);

  res.json({ ok: true, persistedToSupabase: saved.ok, newItem, item: finalRow });
});

// POST /api/soar/:id/items/:itemId/vote — Endorse / "+1 พลังเชิงบวก"
soarAnalysisRouter.post(
  '/:id/items/:itemId/vote',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const itemId = String(req.params.itemId || '').trim();
    const db = getDb();
    const got = await getSchoolSoarAnalysisFromSupabase(id);
    const existing = got.item || getLocalSoarList(db).find((x) => x.id === id) || null;
    if (!existing) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูล SOAR Analysis' });
      return;
    }

    const updated: SupabaseSchoolSoarRow = {
      ...existing,
      items_json: (existing.items_json || []).map((i) =>
        i.id === itemId ? { ...i, votes: (Number(i.votes) || 0) + 1 } : i
      ),
      updated_at: new Date().toISOString(),
    };
    const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
    saveLocalSoarMirror(db, saved.item || updated);
    res.json({ ok: true, item: saved.item || updated });
  }
);

// DELETE /api/soar/:id/items/:itemId
soarAnalysisRouter.delete(
  '/:id/items/:itemId',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const itemId = String(req.params.itemId || '').trim();
    const db = getDb();
    const got = await getSchoolSoarAnalysisFromSupabase(id);
    const existing = got.item || getLocalSoarList(db).find((x) => x.id === id) || null;
    if (!existing) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูล SOAR Analysis' });
      return;
    }
    const updated: SupabaseSchoolSoarRow = {
      ...existing,
      items_json: (existing.items_json || []).filter((i) => i.id !== itemId),
      updated_at: new Date().toISOString(),
    };
    const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
    saveLocalSoarMirror(db, saved.item || updated);
    res.json({ ok: true, item: saved.item || updated });
  }
);

// POST /api/soar/:id/promote-innovation/:proposalId — Promote SOAR Innovation into PDCA Innovation Registry!
soarAnalysisRouter.post(
  '/:id/promote-innovation/:proposalId',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const proposalId = String(req.params.proposalId || '').trim();
    const db = getDb();
    const got = await getSchoolSoarAnalysisFromSupabase(id);
    const existing = got.item || getLocalSoarList(db).find((x) => x.id === id) || null;
    if (!existing) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูล SOAR Analysis' });
      return;
    }

    const proposal = (existing.innovation_proposals_json || []).find((p) => p.id === proposalId);
    if (!proposal) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อเสนอนวัตกรรมที่ระบุ' });
      return;
    }

    const sarMap: Record<SarStandardKey, string> = {
      STD_1: 'มาตรฐานที่ 1 คุณภาพของผู้เรียน',
      STD_2: 'มาตรฐานที่ 2 กระบวนการบริหารและการจัดการ',
      STD_3: 'มาตรฐานที่ 3 กระบวนการจัดการเรียนการสอนที่เน้นผู้เรียนเป็นสำคัญ',
    };

    const newInnoId = `inno-soar-${Date.now().toString(36)}`;
    db.innovations.unshift({
      id: newInnoId,
      code: `SOAR-${Date.now().toString().slice(-4)}`,
      title: proposal.title,
      category: proposal.category,
      projectGroup: 'SOAR Positive Innovation Pipeline',
      summary: `${proposal.inspired_by_soar} · กลุ่มเป้าหมาย: ${proposal.target_students} · ผลคาดหวัง: ${proposal.expected_impact}`,
      pdcaProgress: 35,
      pdcaJson: {
        plan: `วิเคราะห์จาก SOAR เชิงบวก (${existing.academic_year}): ${proposal.inspired_by_soar}`,
        do: `อยู่ระหว่างออกแบบและนำไปทดลองใช้กับ ${proposal.target_students}`,
        check: `ติดตามตัวชี้วัดความสำเร็จตาม ${sarMap[proposal.sar_standard]}`,
        act: 'สรุปบทเรียน Best Practice และรายงานผลใน SAR สถานศึกษา',
      },
      obecStandardsTags: [sarMap[proposal.sar_standard], 'SOAR Positive Innovation'],
      vpaIndicator: 'ประเด็นท้าทายเพื่อพัฒนาคุณภาพผู้เรียน (ว PA)',
      academicYear: existing.academic_year,
      isPublicShowcase: true,
      awardsJson: [],
      leadTeacherId: req.authUser!.id,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    });

    const updated: SupabaseSchoolSoarRow = {
      ...existing,
      innovation_proposals_json: (existing.innovation_proposals_json || []).map((p) =>
        p.id === proposalId ? { ...p, promoted_innovation_id: newInnoId } : p
      ),
      updated_at: new Date().toISOString(),
    };
    const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
    saveLocalSoarMirror(db, saved.item || updated);

    logAudit(
      req.authUser!,
      'CREATE',
      'INNOVATION',
      'InnovationProject',
      `ต่อยอดข้อเสนอ SOAR สู่คลังนวัตกรรม PDCA: ${proposal.title}`,
      newInnoId
    );

    res.json({
      ok: true,
      innovationId: newInnoId,
      item: saved.item || updated,
    });
  }
);

// GET /api/soar/:id/notebooklm-pack — Structured Markdown + Thai Prompts + Live Crawl URL
soarAnalysisRouter.get(
  '/:id/notebooklm-pack',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const db = getDb();
    const got = await getSchoolSoarAnalysisFromSupabase(id);
    const row = got.item || getLocalSoarList(db).find((x) => x.id === id) || null;
    if (!row) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูล SOAR Analysis' });
      return;
    }
    const snap = await synthesizeLiveSchoolSystemSnapshot(db, row.academic_year);
    const pack = buildNotebookLmSourcePack(row, snap, getRequestOrigin(req));
    res.json({ ok: true, ...pack });
  }
);

// POST /api/soar/:id/sync-drive — Push NotebookLM Markdown Source straight to Google Drive via GAS
soarAnalysisRouter.post(
  '/:id/sync-drive',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const db = getDb();
    const got = await getSchoolSoarAnalysisFromSupabase(id);
    const row = got.item || getLocalSoarList(db).find((x) => x.id === id) || null;
    if (!row) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูล SOAR Analysis' });
      return;
    }

    const snap = await synthesizeLiveSchoolSystemSnapshot(db, row.academic_year);
    const pack = buildNotebookLmSourcePack(row, snap, getRequestOrigin(req));
    const gas = getGasDriveConfig();

    if (!gas.configured) {
      res.json({
        ok: true,
        syncedToDrive: false,
        fileName: pack.fileName,
        markdown: pack.markdown,
        liveSourceUrl: pack.liveSourceUrl,
        notice:
          'ยังไม่ได้ตั้งค่า GAS_WEBAPP_URL / GAS_SECRET_KEY บนเซิร์ฟเวอร์ — สามารถใช้ลิงก์ซิงค์ NotebookLM แบบอัตโนมัติ (Website Source URL) หรือดาวน์โหลดไฟล์ .md อัปโหลดเข้า NotebookLM ได้ทันที 100%',
      });
      return;
    }

    try {
      const gasRes = await fetch(gas.webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'backupDatabase',
          secretKey: gas.secretKey,
          folderName: 'Krupock_NotebookLM_Sources',
          fileName: pack.fileName,
          contentType: 'text/markdown; charset=utf-8',
          content: pack.markdown,
        }),
        signal: AbortSignal.timeout(25000),
      });
      const rawText = await gasRes.text();
      let parsed: { ok?: boolean; success?: boolean; fileUrl?: string; url?: string; directUrl?: string } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        // non-JSON fallback
      }
      const driveUrl = parsed.fileUrl || parsed.url || parsed.directUrl || '';
      const nowIso = new Date().toISOString();

      const updated: SupabaseSchoolSoarRow = {
        ...row,
        notebooklm_sync_json: {
          ...(row.notebooklm_sync_json || {}),
          last_synced_drive_url: driveUrl || row.notebooklm_sync_json?.last_synced_drive_url,
          last_synced_drive_at: nowIso,
          last_synced_file_name: pack.fileName,
        },
        updated_at: nowIso,
      };
      const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
      saveLocalSoarMirror(db, saved.item || updated);

      res.json({
        ok: true,
        syncedToDrive: Boolean(gasRes.ok && (parsed.ok || parsed.success || driveUrl)),
        driveUrl,
        fileName: pack.fileName,
        liveSourceUrl: pack.liveSourceUrl,
        item: saved.item || updated,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `เชื่อมต่อ Google Drive GAS ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Network error'}`,
      });
    }
  }
);

// POST /api/soar/:id/generate-ai-infographic — Built-in Gemini Nano Banana Thai Infographic Generator
soarAnalysisRouter.post(
  '/:id/generate-ai-infographic',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const db = getDb();
    const got = await getSchoolSoarAnalysisFromSupabase(id);
    const row = got.item || getLocalSoarList(db).find((x) => x.id === id) || null;
    if (!row) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูล SOAR Analysis' });
      return;
    }

    const apiKey = getEffectiveGeminiApiKey(db);
    if (!apiKey) {
      res.status(400).json({
        ok: false,
        needsApiKey: true,
        error:
          'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในเมนูหลังบ้าน Super Admin (ตั้งค่าเว็บไซต์ → แท็บ AI & เสียงพากย์) — คุณยังสามารถใช้ "สตูดิโออินโฟกราฟิกภาษาไทย 100% (A4 Vector)" หรือซิงค์เข้า NotebookLM ได้ฟรีทันที!',
      });
      return;
    }

    const b = (req.body || {}) as {
      style_id?: string;
      aspect_ratio?: string;
      custom_prompt?: string;
      title?: string;
    };
    const snap = await synthesizeLiveSchoolSystemSnapshot(db, row.academic_year);
    const pack = buildNotebookLmSourcePack(row, snap, getRequestOrigin(req));
    const matchedPrompt = pack.prompts.find((p) => p.id === b.style_id) || pack.prompts[0];
    const aspectRatio = (b.aspect_ratio || matchedPrompt.aspect_ratio || '3:4').trim();
    const finalPrompt = (b.custom_prompt || matchedPrompt.prompt).trim();

    const ai = new GoogleGenAI({ apiKey });
    const candidateModels = ['gemini-nano-banana-2.1', 'gemini-3-pro-image'];

    let imageBase64 = '';
    let mimeType = 'image/png';
    let modelUsed = '';
    let lastErr = '';

    for (const model of candidateModels) {
      try {
        const interaction = await ai.interactions.create({
          model,
          response_modalities: ['image'],
          generation_config: {
            image_config: {
              aspect_ratio: aspectRatio as '3:4' | '16:9' | '4:3' | '1:1',
            },
          },
          input: finalPrompt,
        });
        const outImg = interaction.output_image;
        if (outImg?.data) {
          imageBase64 = outImg.data;
          mimeType = outImg.mime_type || 'image/png';
          modelUsed = model;
          break;
        }
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
      }
    }

    if (!imageBase64) {
      res.status(502).json({
        ok: false,
        error: `Gemini AI สร้างภาพไม่สำเร็จ (${lastErr || 'Model returned no image'}) — แนะนำใช้โหมดอินโฟกราฟิกภาษาไทย 100% A4 Vector หรือคัดลอกลิงก์ซิงค์ NotebookLM`,
      });
      return;
    }

    const dataUrl = `data:${mimeType};base64,${imageBase64}`;
    const newEntry: SoarAiInfographicEntity = {
      id: `infog-${Date.now().toString(36)}`,
      source: 'GEMINI_NANO_BANANA',
      title: (b.title || `${matchedPrompt.title_th} (${modelUsed})`).slice(0, 180),
      aspect_ratio: aspectRatio,
      image_url: dataUrl,
      prompt_used: finalPrompt,
      created_at: new Date().toISOString(),
    };

    const updated: SupabaseSchoolSoarRow = {
      ...row,
      ai_infographics_json: [newEntry, ...(row.ai_infographics_json || [])].slice(0, 8),
      updated_at: new Date().toISOString(),
    };
    const saved = await upsertSchoolSoarAnalysisToSupabase(updated);
    saveLocalSoarMirror(db, saved.item || updated);

    res.json({
      ok: true,
      modelUsed,
      infographic: newEntry,
      item: saved.item || updated,
    });
  }
);

// DELETE /api/soar/:id
soarAnalysisRouter.delete('/:id', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const db = getDb();
  const deletedRemote = await deleteSchoolSoarAnalysisFromSupabase(id);
  deleteLocalSoarMirror(db, id);

  logAudit(
    req.authUser!,
    'DELETE',
    'INNOVATION',
    'SchoolSoarAnalysis',
    `ลบข้อมูลวิเคราะห์ SOAR Analysis (${id})`,
    id
  );
  res.json({ ok: true, deletedId: id, deletedRemote });
});
