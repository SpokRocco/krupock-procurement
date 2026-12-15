import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import {
  evaluateMophGrowth,
  getLevelGroupForGrade,
  SCHOOL_LEVEL_GROUPS,
  type SchoolLevelGroupKey,
} from '../store/healthMilkDefaults.js';
import {
  analyzeGrowthNotebookImage,
  analyzeMilkBrushingMonthlyDocument,
} from '../services/geminiClassroomVisionService.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import {
  gradeToDivisionKey,
  resolveTeacherAccessScope,
  SCHOOL_DIVISIONS,
  type SchoolDivisionKey,
} from '../utils/levelScopeHelper.js';
import type {
  BrushingStatus,
  ClassHomeroomTeacherEntry,
  DailyMilkLogEntity,
  HealthMilkMonthlyConfirmationEntity,
  HealthMilkReportArchiveEntity,
  MilkIntakeStatus,
  MonthlyGrowthRecordEntity,
  MophHfaStatus,
  MophWfhStatus,
} from '../types/storeTypes.js';

export const healthMilkRouter = Router();

const WFH_LEVELS: MophWfhStatus[] = ['ผอม', 'ค่อนข้างผอม', 'สมส่วน', 'ท้วม', 'เริ่มอ้วน', 'อ้วน'];
const HFA_LEVELS: MophHfaStatus[] = ['เตี้ย', 'ค่อนข้างเตี้ย', 'สูงตามเกณฑ์', 'ค่อนข้างสูง', 'สูง'];

function pct(num: number, den: number): number {
  if (!den) return 0;
  return Number(((num / den) * 100).toFixed(1));
}

// ============================================================================
// 1. SPIDER WEB HEALTH & NUTRITION ANALYTICS DASHBOARD
//    Supports 3-Level Drill-Down: class | level | school
// ============================================================================
healthMilkRouter.get('/dashboard', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const requestedScope = String(req.query.scope || (access.isAdmin ? 'school' : 'level')) as
    | 'class'
    | 'level'
    | 'division'
    | 'school';
  const scope: 'class' | 'level' | 'division' | 'school' =
    !access.isAdmin && (requestedScope === 'school' || requestedScope === 'division')
      ? 'level'
      : requestedScope;

  const rawGrade = String(req.query.grade_level || access.homeroomGrade).trim();
  const gradeLevel = access.allowedGradeSet.has(rawGrade) ? rawGrade : access.homeroomGrade;
  const roomNumber = String(req.query.room_number || access.homeroomRoom).trim();
  const levelGroup = (
    access.isAdmin
      ? String(req.query.level_group || access.homeroomLevelGroup)
      : access.homeroomLevelGroup
  ) as SchoolLevelGroupKey;
  const divisionKey = String(req.query.division || 'PRIMARY') as SchoolDivisionKey;
  const monthKey = String(req.query.month_key || '2569-12').trim();

  const allActive = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && access.allowedGradeSet.has(s.grade_level)
  );

  let scopedStudents = allActive;
  let scopeTitle = access.isAdmin
    ? 'ภาพรวมทั้งโรงเรียน (อ.2 – ม.3)'
    : `ช่วงชั้นที่รับผิดชอบ: ${access.homeroomLevelLabel}`;

  if (scope === 'class') {
    scopedStudents = allActive.filter(
      (s) => s.grade_level === gradeLevel && s.room_number === roomNumber
    );
    scopeTitle = `ระดับชั้น ${gradeLevel}/${roomNumber}`;
  } else if (scope === 'level') {
    const grp = SCHOOL_LEVEL_GROUPS.find((g) => g.key === levelGroup);
    scopedStudents = allActive.filter((s) => getLevelGroupForGrade(s.grade_level) === levelGroup);
    scopeTitle = grp ? `ช่วงชั้น: ${grp.labelTh}` : `ช่วงชั้น: ${levelGroup}`;
  } else if (scope === 'division') {
    const div = SCHOOL_DIVISIONS.find((d) => d.key === divisionKey);
    scopedStudents = allActive.filter((s) => gradeToDivisionKey(s.grade_level) === divisionKey);
    scopeTitle = div ? div.labelTh : divisionKey;
  }

  const scopedIds = new Set(scopedStudents.map((s) => s.id));

  // Monthly growth records for selected month_key (fallback to latest per student if missing in month)
  const monthRecords = (db.monthlyGrowthRecords || []).filter(
    (r) => r.month_key === monthKey && scopedIds.has(r.student_id)
  );
  const recordByStudent = new Map<string, MonthlyGrowthRecordEntity>();
  for (const r of monthRecords) {
    recordByStudent.set(r.student_id, r);
  }

  const measuredCount = monthRecords.length;
  const totalStudents = scopedStudents.length;

  const wfhCounts: Record<MophWfhStatus, number> = {
    ผอม: 0,
    ค่อนข้างผอม: 0,
    สมส่วน: 0,
    ท้วม: 0,
    เริ่มอ้วน: 0,
    อ้วน: 0,
  };
  const hfaCounts: Record<MophHfaStatus, number> = {
    เตี้ย: 0,
    ค่อนข้างเตี้ย: 0,
    สูงตามเกณฑ์: 0,
    ค่อนข้างสูง: 0,
    สูง: 0,
  };

  let meetsStandardCount = 0;
  let sumBmi = 0;

  for (const r of monthRecords) {
    wfhCounts[r.wfh_status] = (wfhCounts[r.wfh_status] || 0) + 1;
    hfaCounts[r.hfa_status] = (hfaCounts[r.hfa_status] || 0) + 1;
    if (r.meets_moph_standard) meetsStandardCount += 1;
    sumBmi += r.bmi;
  }

  // Daily Milk & Brushing Compliance across logs for scoped students + per-student milk tally
  const milkLogs = db.dailyMilkLogs || [];
  let milkFull = 0;
  let milkPartial = 0;
  let milkNotDrank = 0;
  let milkTotalPresentEntries = 0;
  let brushedDone = 0;
  let brushingTotalEntries = 0;
  const milkDaysSet = new Set<string>();
  const stuMilkStats = new Map<string, { full: number; present: number }>();

  for (const log of milkLogs) {
    let matchedInLog = false;
    for (const [stuId, status] of Object.entries(log.records || {})) {
      if (!scopedIds.has(stuId)) continue;
      matchedInLog = true;
      if (status === 'ABSENT') continue;
      milkTotalPresentEntries += 1;
      const curS = stuMilkStats.get(stuId) || { full: 0, present: 0 };
      curS.present += 1;
      if (status === 'DRANK_FULL') {
        milkFull += 1;
        curS.full += 1;
      } else if (status === 'DRANK_PARTIAL') {
        milkPartial += 1;
        curS.full += 0.5;
      } else if (status === 'NOT_DRANK') {
        milkNotDrank += 1;
      }
      stuMilkStats.set(stuId, curS);
    }
    for (const [stuId, bStatus] of Object.entries(log.brushing_records || {})) {
      if (!scopedIds.has(stuId)) continue;
      if (bStatus === 'ABSENT') continue;
      brushingTotalEntries += 1;
      if (bStatus === 'BRUSHED') brushedDone += 1;
    }
    if (matchedInLog) milkDaysSet.add(log.date);
  }

  const brushingCompliancePct = pct(brushedDone, brushingTotalEntries);

  const bmiNormalPct = pct(wfhCounts['สมส่วน'], measuredCount);
  const heightGoodPct = pct(
    hfaCounts['สูงตามเกณฑ์'] + hfaCounts['ค่อนข้างสูง'] + hfaCounts['สูง'],
    measuredCount
  );
  const milkCompliancePct = pct(milkFull + milkPartial * 0.5, milkTotalPresentEntries);
  const monthlyTrackingPct = pct(measuredCount, totalStudents);
  const nonUnderweightPct = pct(
    measuredCount - (wfhCounts['ผอม'] + wfhCounts['ค่อนข้างผอม']),
    measuredCount
  );
  const nonObesePct = pct(
    measuredCount - (wfhCounts['เริ่มอ้วน'] + wfhCounts['อ้วน']),
    measuredCount
  );

  // Build interactive per-axis student groupings for Spider Web Hover & Click Drill-Down
  type AxisStuItem = {
    student_id: string;
    student_code: string;
    student_number: number;
    full_name: string;
    grade_level: string;
    room_number: string;
    metric_label: string;
  };
  const makeAxisStu = (
    s: (typeof scopedStudents)[number],
    metricLabel: string
  ): AxisStuItem => ({
    student_id: s.id,
    student_code: s.student_code,
    student_number: s.student_number,
    full_name: s.full_name,
    grade_level: s.grade_level,
    room_number: s.room_number,
    metric_label: metricLabel,
  });

  const bmiPos: AxisStuItem[] = [];
  const bmiAttn: AxisStuItem[] = [];
  const heightPos: AxisStuItem[] = [];
  const heightAttn: AxisStuItem[] = [];
  const milkPos: AxisStuItem[] = [];
  const milkAttn: AxisStuItem[] = [];
  const trackPos: AxisStuItem[] = [];
  const trackAttn: AxisStuItem[] = [];
  const nonThinPos: AxisStuItem[] = [];
  const nonThinAttn: AxisStuItem[] = [];
  const nonObesePos: AxisStuItem[] = [];
  const nonObeseAttn: AxisStuItem[] = [];

  for (const stu of scopedStudents) {
    const rec = recordByStudent.get(stu.id);
    if (rec) {
      trackPos.push(makeAxisStu(stu, `${rec.weight_kg} กก. / ${rec.height_cm} ซม. (BMI ${rec.bmi})`));
      if (rec.wfh_status === 'สมส่วน') {
        bmiPos.push(makeAxisStu(stu, `สมส่วน · BMI ${rec.bmi}`));
      } else {
        bmiAttn.push(makeAxisStu(stu, `${rec.wfh_status} · BMI ${rec.bmi}`));
      }
      if (
        rec.hfa_status === 'สูงตามเกณฑ์' ||
        rec.hfa_status === 'ค่อนข้างสูง' ||
        rec.hfa_status === 'สูง'
      ) {
        heightPos.push(makeAxisStu(stu, `${rec.hfa_status} (${rec.height_cm} ซม.)`));
      } else {
        heightAttn.push(makeAxisStu(stu, `${rec.hfa_status} (${rec.height_cm} ซม.)`));
      }
      if (rec.wfh_status === 'ผอม' || rec.wfh_status === 'ค่อนข้างผอม') {
        nonThinAttn.push(makeAxisStu(stu, `${rec.wfh_status} (${rec.weight_kg} กก.)`));
      } else {
        nonThinPos.push(makeAxisStu(stu, `${rec.wfh_status} (${rec.weight_kg} กก.)`));
      }
      if (rec.wfh_status === 'เริ่มอ้วน' || rec.wfh_status === 'อ้วน') {
        nonObeseAttn.push(makeAxisStu(stu, `${rec.wfh_status} (BMI ${rec.bmi})`));
      } else {
        nonObesePos.push(makeAxisStu(stu, `${rec.wfh_status} (BMI ${rec.bmi})`));
      }
    } else {
      trackAttn.push(makeAxisStu(stu, 'ยังไม่ได้บันทึกชั่ง-วัดเดือนนี้'));
    }

    const mStat = stuMilkStats.get(stu.id);
    if (mStat && mStat.present > 0) {
      const mPct = pct(mStat.full, mStat.present);
      if (mPct >= 80) {
        milkPos.push(makeAxisStu(stu, `ดื่มนม ${mPct}% (${Math.round(mStat.full)}/${mStat.present} วัน)`));
      } else {
        milkAttn.push(makeAxisStu(stu, `ดื่มนม ${mPct}% (${Math.round(mStat.full)}/${mStat.present} วัน)`));
      }
    } else {
      milkAttn.push(makeAxisStu(stu, 'ยังไม่มีบันทึกดื่มนม'));
    }
  }

  // 6-Axis Spider Web (Radar Chart) comparing Actual vs Thai MOPH Public Health Targets + Interactive Student Groups
  const spiderWeb = [
    {
      key: 'bmi_normal',
      axis: 'สมส่วน (BMI สธ.)',
      actual: bmiNormalPct,
      mophTarget: 75,
      fullMark: 100,
      positiveLabel: 'กลุ่มสมส่วนตามเกณฑ์ สธ.',
      attentionLabel: 'กลุ่มนอกเกณฑ์สมส่วน (ควรติดตาม)',
      positiveStudents: bmiPos,
      attentionStudents: bmiAttn,
    },
    {
      key: 'height_good',
      axis: 'สูงดีสมวัย',
      actual: heightGoodPct,
      mophTarget: 85,
      fullMark: 100,
      positiveLabel: 'กลุ่มสูงตามเกณฑ์ / สูงดีสมวัย',
      attentionLabel: 'กลุ่มเตี้ย / ค่อนข้างเตี้ย (ควรเสริมนม-ออกกำลังกาย)',
      positiveStudents: heightPos,
      attentionStudents: heightAttn,
    },
    {
      key: 'milk_discipline',
      axis: 'วินัยดื่มนมรายวัน',
      actual: milkCompliancePct,
      mophTarget: 90,
      fullMark: 100,
      positiveLabel: 'กลุ่มดื่มนมสม่ำเสมอ (≥ 80%)',
      attentionLabel: 'กลุ่มดื่มนมน้อยกว่า 80% / ยังไม่บันทึก',
      positiveStudents: milkPos,
      attentionStudents: milkAttn,
    },
    {
      key: 'monthly_tracked',
      axis: 'ชั่ง-วัดครบรายเดือน',
      actual: monthlyTrackingPct,
      mophTarget: 100,
      fullMark: 100,
      positiveLabel: 'กลุ่มชั่งน้ำหนัก-วัดส่วนสูงแล้ว',
      attentionLabel: 'กลุ่มยังไม่ได้ชั่ง-วัดประจำเดือนนี้',
      positiveStudents: trackPos,
      attentionStudents: trackAttn,
    },
    {
      key: 'non_underweight',
      axis: 'ปลอดภาวะผอม',
      actual: nonUnderweightPct,
      mophTarget: 95,
      fullMark: 100,
      positiveLabel: 'กลุ่มไม่อยู่ในภาวะผอม',
      attentionLabel: 'กลุ่มผอม / ค่อนข้างผอม (เสริมโภชนาการ)',
      positiveStudents: nonThinPos,
      attentionStudents: nonThinAttn,
    },
    {
      key: 'non_obese',
      axis: 'ปลอดภาวะอ้วน',
      actual: nonObesePct,
      mophTarget: 90,
      fullMark: 100,
      positiveLabel: 'กลุ่มไม่อยู่ในภาวะอ้วน',
      attentionLabel: 'กลุ่มเริ่มอ้วน / อ้วน (ควบคุมหวาน-เพิ่มกิจกรรม)',
      positiveStudents: nonObesePos,
      attentionStudents: nonObeseAttn,
    },
  ];

  // Grade-by-grade comparison table across all active grades
  const gradeMap = new Map<
    string,
    { grade_level: string; room_number: string; level_group: SchoolLevelGroupKey; studentIds: string[] }
  >();
  for (const s of allActive) {
    const k = `${s.grade_level}__${s.room_number}`;
    const cur = gradeMap.get(k) || {
      grade_level: s.grade_level,
      room_number: s.room_number,
      level_group: getLevelGroupForGrade(s.grade_level),
      studentIds: [],
    };
    cur.studentIds.push(s.id);
    gradeMap.set(k, cur);
  }

  const gradeIdx = (g: string) => {
    const idx = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
    return idx === -1 ? 99 : idx;
  };

  const gradeBreakdown = Array.from(gradeMap.values())
    .sort(
      (a, b) =>
        gradeIdx(a.grade_level) - gradeIdx(b.grade_level) ||
        a.room_number.localeCompare(b.room_number)
    )
    .map((g) => {
      const idSet = new Set(g.studentIds);
      const recs = (db.monthlyGrowthRecords || []).filter(
        (r) => r.month_key === monthKey && idSet.has(r.student_id)
      );
      const normalCnt = recs.filter((r) => r.wfh_status === 'สมส่วน').length;
      const thinCnt = recs.filter(
        (r) => r.wfh_status === 'ผอม' || r.wfh_status === 'ค่อนข้างผอม'
      ).length;
      const obeseCnt = recs.filter(
        (r) => r.wfh_status === 'เริ่มอ้วน' || r.wfh_status === 'อ้วน'
      ).length;
      const meetsCnt = recs.filter((r) => r.meets_moph_standard).length;

      let gMilkFull = 0;
      let gMilkTotal = 0;
      for (const log of milkLogs) {
        if (log.grade_level !== g.grade_level || log.room_number !== g.room_number) continue;
        for (const st of Object.values(log.records || {})) {
          if (st === 'ABSENT') continue;
          gMilkTotal += 1;
          if (st === 'DRANK_FULL') gMilkFull += 1;
        }
      }

      return {
        grade_level: g.grade_level,
        room_number: g.room_number,
        level_group: g.level_group,
        student_count: g.studentIds.length,
        measured_count: recs.length,
        normal_pct: pct(normalCnt, recs.length),
        meets_moph_pct: pct(meetsCnt, recs.length),
        thin_count: thinCnt,
        obese_count: obeseCnt,
        milk_pct: pct(gMilkFull, gMilkTotal),
      };
    });

  // Risk Watchlist (students in scope needing nutrition follow-up)
  const riskWatchlist = scopedStudents
    .map((stu) => {
      const rec = recordByStudent.get(stu.id);
      if (!rec || rec.meets_moph_standard) return null;
      let recommendation = 'ติดตามชั่งน้ำหนัก-ส่วนสูงต่อเนื่องทุกเดือน';
      if (rec.wfh_status === 'ผอม' || rec.wfh_status === 'ค่อนข้างผอม') {
        recommendation = 'เสริมนมโรงเรียนครบทุกวัน + อาหารกลางวันโปรตีนสูง (Thai School Lunch)';
      } else if (rec.wfh_status === 'เริ่มอ้วน' || rec.wfh_status === 'อ้วน') {
        recommendation = 'ลดขนมหวาน/น้ำอัดลม + ส่งเสริมกิจกรรมออกกำลังกายอย่างน้อยวันละ 60 นาที';
      } else if (rec.hfa_status === 'เตี้ย' || rec.hfa_status === 'ค่อนข้างเตี้ย') {
        recommendation = 'เน้นดื่มนมจืดวันละ 2 กล่อง + กายบริหารยืดเหยียด + พักผ่อนเพียงพอ';
      }
      return {
        student_id: stu.id,
        student_code: stu.student_code,
        full_name: stu.full_name,
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        weight_kg: rec.weight_kg,
        height_cm: rec.height_cm,
        bmi: rec.bmi,
        wfh_status: rec.wfh_status,
        hfa_status: rec.hfa_status,
        recommendation,
      };
    })
    .filter(Boolean);

  // Division comparison (ปฐมวัย vs ประถมศึกษา ป.1–ป.6 vs มัธยมศึกษา ม.1–ม.3)
  const divisionComparison = SCHOOL_DIVISIONS.map((div) => {
    const divStudents = allActive.filter((s) => div.grades.includes(s.grade_level));
    const divIds = new Set(divStudents.map((s) => s.id));
    const recs = (db.monthlyGrowthRecords || []).filter(
      (r) => r.month_key === monthKey && divIds.has(r.student_id)
    );
    const normalCnt = recs.filter((r) => r.wfh_status === 'สมส่วน').length;
    const meetsCnt = recs.filter((r) => r.meets_moph_standard).length;
    let dMilkFull = 0;
    let dMilkTotal = 0;
    for (const log of milkLogs) {
      if (!div.grades.includes(log.grade_level)) continue;
      for (const [stuId, st] of Object.entries(log.records || {})) {
        if (!divIds.has(stuId) || st === 'ABSENT') continue;
        dMilkTotal += 1;
        if (st === 'DRANK_FULL') dMilkFull += 1;
      }
    }
    return {
      key: div.key,
      labelTh: div.labelTh,
      student_count: divStudents.length,
      measured_count: recs.length,
      normal_pct: pct(normalCnt, recs.length),
      meets_moph_pct: pct(meetsCnt, recs.length),
      milk_pct: pct(dMilkFull, dMilkTotal),
    };
  }).filter((d) => d.student_count > 0);

  res.json({
    ok: true,
    accessScope: {
      isAdmin: access.isAdmin,
      homeroomGrade: access.homeroomGrade,
      homeroomRoom: access.homeroomRoom,
      homeroomLevelGroup: access.homeroomLevelGroup,
      homeroomLevelLabel: access.homeroomLevelLabel,
      allowedGrades: access.allowedGrades,
    },
    scope,
    scopeTitle,
    monthKey,
    divisions: SCHOOL_DIVISIONS,
    divisionComparison,
    levelGroups: access.isAdmin
      ? SCHOOL_LEVEL_GROUPS
      : SCHOOL_LEVEL_GROUPS.filter((g) => g.key === access.homeroomLevelGroup),
    availableClasses: gradeBreakdown.map((g) => ({
      grade_level: g.grade_level,
      room_number: g.room_number,
      student_count: g.student_count,
    })),
    summary: {
      totalStudents,
      measuredCount,
      meetsMophCount: meetsStandardCount,
      meetsMophPct: pct(meetsStandardCount, measuredCount),
      avgBmi: measuredCount > 0 ? Number((sumBmi / measuredCount).toFixed(2)) : 0,
      bmiNormalPct,
      heightGoodPct,
      milkCompliancePct,
      milkDaysRecorded: milkDaysSet.size,
      milkFullEntries: milkFull,
      milkNotDrankEntries: milkNotDrank,
      brushingCompliancePct,
      brushingDoneEntries: brushedDone,
    },
    spiderWeb,
    wfhDistribution: WFH_LEVELS.map((label) => ({
      label,
      count: wfhCounts[label],
      pct: pct(wfhCounts[label], measuredCount),
    })),
    hfaDistribution: HFA_LEVELS.map((label) => ({
      label,
      count: hfaCounts[label],
      pct: pct(hfaCounts[label], measuredCount),
    })),
    gradeBreakdown,
    riskWatchlist,
  });
});

// ============================================================================
// 2. DAILY SCHOOL MILK LOG (บันทึกการดื่มนมรายวัน)
// ============================================================================
healthMilkRouter.get('/milk', authenticateJwt, (req, res) => {
  const db = getDb();
  const date = String(req.query.date || new Date().toISOString().slice(0, 10)).trim();
  const gradeLevel = String(req.query.grade_level || 'ม.1').trim();
  const roomNumber = String(req.query.room_number || '1').trim();

  const students = (db.schoolMasterStudents || [])
    .filter(
      (s) =>
        s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
    )
    .sort((a, b) => a.student_number - b.student_number);

  const existingLog = (db.dailyMilkLogs || []).find(
    (l) => l.date === date && l.grade_level === gradeLevel && l.room_number === roomNumber
  );

  const recentDates = (db.dailyMilkLogs || [])
    .filter((l) => l.grade_level === gradeLevel && l.room_number === roomNumber)
    .map((l) => ({
      date: l.date,
      milk_type: l.milk_type,
      drank_full: Object.values(l.records || {}).filter((v) => v === 'DRANK_FULL').length,
      brushed_count: Object.values(l.brushing_records || {}).filter((v) => v === 'BRUSHED').length,
      total: Object.keys(l.records || {}).length,
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 24);

  res.json({
    ok: true,
    date,
    grade_level: gradeLevel,
    room_number: roomNumber,
    milk_type: existingLog?.milk_type || 'PASTEURIZED',
    note: existingLog?.note || '',
    hasSavedLog: Boolean(existingLog),
    students: students.map((s) => {
      const mStatus = (existingLog?.records?.[s.id] || 'DRANK_FULL') as MilkIntakeStatus;
      const bStatus = (existingLog?.brushing_records?.[s.id] ||
        (mStatus === 'ABSENT' ? 'ABSENT' : 'BRUSHED')) as BrushingStatus;
      return {
        id: s.id,
        student_number: s.student_number,
        student_code: s.student_code,
        full_name: s.full_name,
        gender: s.gender,
        status: mStatus,
        brushing_status: bStatus,
      };
    }),
    recentDates,
  });
});

healthMilkRouter.post(
  '/milk',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const date = String(body.date || '').trim();
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const milk_type = body.milk_type === 'UHT' ? 'UHT' : 'PASTEURIZED';
    const note = String(body.note || '').trim();
    const records = (body.records || {}) as Record<string, MilkIntakeStatus>;
    const brushing_records = (body.brushing_records || {}) as Record<string, BrushingStatus>;

    if (!date || !grade_level) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุวันที่และระดับชั้นให้ครบถ้วน' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const list = db.dailyMilkLogs || [];
    const idx = list.findIndex(
      (l) => l.date === date && l.grade_level === grade_level && l.room_number === room_number
    );

    const entity: DailyMilkLogEntity = {
      id: idx >= 0 ? list[idx].id : `milk-${date}-${grade_level}-${room_number}`,
      date,
      grade_level,
      room_number,
      milk_type,
      records,
      brushing_records:
        Object.keys(brushing_records).length > 0
          ? brushing_records
          : idx >= 0
          ? list[idx].brushing_records
          : undefined,
      note,
      recorded_by: req.authUser!.id,
      updated_at: nowIso,
    };

    if (idx >= 0) list[idx] = entity;
    else list.push(entity);

    db.dailyMilkLogs = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'HEALTH_MILK',
      'DailyMilkLog',
      `บันทึกการดื่มนม & แปรงฟัน ชั้น ${grade_level}/${room_number} วันที่ ${date} (${Object.keys(records).length} คน)`,
      entity.id
    );

    res.json({ ok: true, item: entity });
  }
);

function parseThaiMonthKey(monthKey: string): { beYear: number; adYear: number; month: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  const rawY = m ? Number(m[1]) : 2569;
  const beYear = rawY > 2400 ? rawY : rawY + 543;
  const adYear = beYear - 543;
  const month = m ? Math.max(1, Math.min(12, Number(m[2]))) : 12;
  return { beYear, adYear, month };
}

function enumerateThaiMonthKeys(startKey: string, endKey: string): string[] {
  const s = parseThaiMonthKey(startKey);
  const e = parseThaiMonthKey(endKey);
  const out: string[] = [];
  let y = s.beYear;
  let m = s.month;
  for (let guard = 0; guard < 12; guard += 1) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (y > e.beYear || (y === e.beYear && m >= e.month)) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out.length > 0 ? out : [`${s.beYear}-${String(s.month).padStart(2, '0')}`];
}

function getHomeroomTeachersForClass(
  db: ReturnType<typeof getDb>,
  gradeLevel: string,
  roomNumber: string
): ClassHomeroomTeacherEntry[] {
  const found = (db.classHomeroomAssignments || []).find(
    (a) => a.grade_level === gradeLevel && a.room_number === roomNumber
  );
  if (found && found.teachers.length > 0) return found.teachers;
  const fromMaster = (db.schoolMasterTeachers || []).filter(
    (t) => t.status === 'ACTIVE' && Array.isArray(t.assigned_grades) && t.assigned_grades.includes(gradeLevel)
  );
  if (fromMaster.length > 0) {
    return fromMaster.map((t, idx) => ({
      id: t.id,
      fullName: t.full_name,
      position: t.position || 'ครูประจำชั้น',
      isPrimary: idx === 0,
    }));
  }
  return [
    {
      id: `hrt-${gradeLevel}-1`,
      fullName: '',
      position: 'ครูประจำชั้น',
      isPrimary: true,
    },
  ];
}

function computeClassHealthCriteriaAnalysis(params: {
  db: ReturnType<typeof getDb>;
  activity: 'milk' | 'brushing';
  gradeLevel: string;
  roomNumber: string;
  monthKeys: string[];
  students: Array<{
    id: string;
    student_number: number;
    student_code: string;
    full_name: string;
  }>;
  studentComplianceMap: Map<string, { doneDays: number; recordedDays: number; pct: number }>;
  overallCompliancePct: number;
  totalActiveDays: number;
  perfect100StudentsCount: number;
}) {
  const {
    db,
    activity,
    gradeLevel,
    roomNumber,
    monthKeys,
    students,
    studentComplianceMap,
    overallCompliancePct,
    totalActiveDays,
    perfect100StudentsCount,
  } = params;

  const latestMonthKey = monthKeys[monthKeys.length - 1] || '2569-12';
  const studentIds = new Set(students.map((s) => s.id));
  // Pick latest growth record per student within or before latestMonthKey
  const latestGrowthByStu = new Map<string, MonthlyGrowthRecordEntity>();
  for (const r of db.monthlyGrowthRecords || []) {
    if (!studentIds.has(r.student_id)) continue;
    if (r.month_key > latestMonthKey) continue;
    const prev = latestGrowthByStu.get(r.student_id);
    if (!prev || r.month_key > prev.month_key) {
      latestGrowthByStu.set(r.student_id, r);
    }
  }

  const wfhCounts: Record<MophWfhStatus, number> = {
    ผอม: 0,
    ค่อนข้างผอม: 0,
    สมส่วน: 0,
    ท้วม: 0,
    เริ่มอ้วน: 0,
    อ้วน: 0,
  };
  const hfaCounts: Record<MophHfaStatus, number> = {
    เตี้ย: 0,
    ค่อนข้างเตี้ย: 0,
    สูงตามเกณฑ์: 0,
    ค่อนข้างสูง: 0,
    สูง: 0,
  };

  let measuredCount = 0;
  let meetsMophCount = 0;
  let sumBmi = 0;

  for (const r of latestGrowthByStu.values()) {
    measuredCount += 1;
    wfhCounts[r.wfh_status] = (wfhCounts[r.wfh_status] || 0) + 1;
    hfaCounts[r.hfa_status] = (hfaCounts[r.hfa_status] || 0) + 1;
    if (r.meets_moph_standard) meetsMophCount += 1;
    sumBmi += r.bmi;
  }

  const bmiNormalPct = pct(wfhCounts['สมส่วน'], measuredCount);
  const heightGoodPct = pct(
    hfaCounts['สูงตามเกณฑ์'] + hfaCounts['ค่อนข้างสูง'] + hfaCounts['สูง'],
    measuredCount
  );
  const meetsMophPct = pct(meetsMophCount, measuredCount);
  const avgBmi = measuredCount > 0 ? Number((sumBmi / measuredCount).toFixed(2)) : 0;
  const thinCount = wfhCounts['ผอม'] + wfhCounts['ค่อนข้างผอม'];
  const obeseCount = wfhCounts['เริ่มอ้วน'] + wfhCounts['อ้วน'];
  const shortCount = hfaCounts['เตี้ย'] + hfaCounts['ค่อนข้างเตี้ย'];

  // OBEC & Department of Health (กรมอนามัย) Evaluation Criteria
  const activityTargetPct = 90;
  let activityEvaluationLevelTh = 'ควรส่งเสริมและติดตามเพิ่มเติม';
  let activityEvaluationCode: 'EXCELLENT' | 'PASS' | 'IMPROVE' = 'IMPROVE';
  if (overallCompliancePct >= 95) {
    activityEvaluationLevelTh = 'ดีเยี่ยม (สูงกว่าเกณฑ์โรงเรียนส่งเสริมสุขภาพระดับเพชร ≥ 95%)';
    activityEvaluationCode = 'EXCELLENT';
  } else if (overallCompliancePct >= 80) {
    activityEvaluationLevelTh = 'ผ่านเกณฑ์มาตรฐานกรมอนามัย / สพฐ. (≥ 80%)';
    activityEvaluationCode = 'PASS';
  }

  const attentionStudents = students
    .map((stu) => {
      const comp = studentComplianceMap.get(stu.id) || { doneDays: 0, recordedDays: 0, pct: 0 };
      const gr = latestGrowthByStu.get(stu.id);
      const lowActivity = comp.recordedDays > 0 && comp.pct < 80;
      const growthRisk = gr ? !gr.meets_moph_standard : false;
      if (!lowActivity && !growthRisk) return null;

      const reasons: string[] = [];
      const recs: string[] = [];
      if (lowActivity) {
        reasons.push(
          activity === 'milk'
            ? `อัตราดื่มนมครบ ${comp.pct}% (ต่ำกว่าเกณฑ์ 80%)`
            : `อัตราแปรงฟันครบ ${comp.pct}% (ต่ำกว่าเกณฑ์ 80%)`
        );
        recs.push(
          activity === 'milk'
            ? 'จัดกิจกรรมจูงใจดื่มนมหลังเคารพธงชาติ/พักกลางวัน และประสานผู้ปกครองกรณีแพ้นม'
            : 'ฝึกแปรงฟันสูตร 2-2-2 (2 นาที หลังอาหาร 2 ชม. ไม่ทานขนม) พร้อมตรวจยาสีฟันฟลูออไรด์'
        );
      }
      if (gr && !gr.meets_moph_standard) {
        reasons.push(`เกณฑ์ สธ.: ${gr.wfh_status} / ${gr.hfa_status} (BMI ${gr.bmi})`);
        if (gr.wfh_status === 'ผอม' || gr.wfh_status === 'ค่อนข้างผอม') {
          recs.push('เสริมนมจืดวันละ 2 กล่อง + อาหารกลางวันโปรตีนครบ 5 หมู่');
        } else if (gr.wfh_status === 'เริ่มอ้วน' || gr.wfh_status === 'อ้วน') {
          recs.push('ดื่มนมจืดรสธรรมชาติ ลดน้ำหวาน/ขนมกรุบกรอบ + ออกกำลังกายวันละ 60 นาที');
        } else {
          recs.push('ดื่มนมจืดสม่ำเสมอ + ยืดเหยียดร่างกายและนอนหลับก่อน 21.00 น.');
        }
      }

      return {
        student_id: stu.id,
        student_number: stu.student_number,
        full_name: stu.full_name,
        activity_pct: comp.pct,
        wfh_status: gr?.wfh_status || '-',
        hfa_status: gr?.hfa_status || '-',
        bmi: gr?.bmi ?? null,
        reason: reasons.join(' · '),
        recommendation: recs.join(' · '),
      };
    })
    .filter(Boolean);

  const actLabel = activity === 'milk' ? 'การดื่มนมโรงเรียน' : 'การแปรงฟันหลังอาหารกลางวัน';
  const autoStrengths: string[] = [
    `ชั้น ${gradeLevel} มีอัตราปฏิบัติ${actLabel}เฉลี่ย ${overallCompliancePct}% (${totalActiveDays} วันทำการ)`,
    `นักเรียนปฏิบัติครบ 100% ตลอดช่วงเวลา จำนวน ${perfect100StudentsCount}/${students.length} คน`,
    measuredCount > 0
      ? `ภาวะโภชนาการสมส่วน ${bmiNormalPct}% · สูงดีสมวัย ${heightGoodPct}% · ผ่านเกณฑ์ สธ. ${meetsMophPct}%`
      : 'พร้อมเชื่อมข้อมูลชั่งน้ำหนัก-ส่วนสูงรายเดือนเพื่อวิเคราะห์เทียบเกณฑ์กรมอนามัยอัตโนมัติ',
    attentionStudents.length === 0
      ? 'นักเรียนทุกคนผ่านเกณฑ์มาตรฐานสุขภาพและวินัยกิจกรรมอย่างดีเยี่ยม'
      : `ระบบคัดกรองกลุ่มเฝ้าระวังเชิงรุก ${attentionStudents.length} คน พร้อมแผนดูแลรายบุคคล`,
  ];

  const recommendationsTh: string[] =
    activity === 'milk'
      ? [
          `เกณฑ์กรมอนามัย: เด็กวัยเรียนควรดื่มนมรสจืดวันละ 2 แก้ว/กล่อง เพื่อเสริมสร้างแคลเซียมและกระดูกให้สูงดีสมวัย`,
          overallCompliancePct >= 90
            ? `ห้องเรียนชั้น ${gradeLevel} มีวินัยการดื่มนมดีเยี่ยม (${overallCompliancePct}%) ควรยกย่องชมเชยและรักษามาตรฐานต่อเนื่อง`
            : `ควรเสริมแรงจูงใจการดื่มนมเป็นกลุ่มและตรวจสอบความเย็น/คุณภาพนมโรงเรียนก่อนแจกทุกวัน`,
          thinCount > 0 || shortCount > 0
            ? `พบนักเรียนกลุ่มผอม/ค่อนข้างผอม ${thinCount} คน และเตี้ย/ค่อนข้างเตี้ย ${shortCount} คน ควรติดตามดื่มนมครบ 100% ทุกวัน`
            : `ภาพรวมการเจริญเติบโตด้านส่วนสูงและน้ำหนักอยู่ในเกณฑ์ดี ควรติดตามชั่ง-วัดทุกเดือนสม่ำเสมอ`,
          obeseCount > 0
            ? `พบนักเรียนเริ่มอ้วน/อ้วน ${obeseCount} คน แนะนำให้ดื่มเฉพาะนมจืดไขมันปกติและลดเครื่องดื่มรสหวาน`
            : `ไม่มีภาวะอ้วนเกินเกณฑ์ในห้องเรียนนี้`,
        ]
      : [
          `เกณฑ์ทันตสาธารณสุข กรมอนามัย: นักเรียนควรแปรงฟันหลังอาหารกลางวันด้วยยาสีฟันผสมฟลูออไรด์ (สูตร 2-2-2) อย่างสม่ำเสมอทุกวันเรียน`,
          overallCompliancePct >= 90
            ? `ห้องเรียนชั้น ${gradeLevel} มีวินัยการแปรงฟันหลังอาหารดีเยี่ยม (${overallCompliancePct}%) ลดความเสี่ยงโรคฟันผุได้อย่างมีประสิทธิภาพ`
            : `ควรจัดเวลาแปรงฟันพร้อมกันหลังมื้อกลางวันอย่างน้อย 2 นาที และตรวจความพร้อมแปรงสีฟัน/แก้วน้ำรายบุคคล`,
          `ส่งเสริมการเปลี่ยนแปรงสีฟันทุก 3 เดือน หรือเมื่อขนแปรงบาน และลดขนมหวานเหนียวติดฟันระหว่างมื้อ`,
          `ประสานงานตรวจสุขภาพช่องปากประจำภาคเรียนร่วมกับ รพ.สต. เพื่อประเมินฟันผุและเคลือบฟลูออไรด์`,
        ];

  return {
    activity,
    gradeLevel,
    roomNumber,
    totalStudents: students.length,
    totalActiveDays,
    overallCompliancePct,
    activityTargetPct,
    activityEvaluationCode,
    activityEvaluationLevelTh,
    perfect100StudentsCount,
    measuredCount,
    meetsMophCount,
    meetsMophPct,
    bmiNormalPct,
    heightGoodPct,
    avgBmi,
    thinCount,
    obeseCount,
    shortCount,
    wfhDistribution: WFH_LEVELS.map((label) => ({
      label,
      count: wfhCounts[label],
      pct: pct(wfhCounts[label], measuredCount),
    })),
    hfaDistribution: HFA_LEVELS.map((label) => ({
      label,
      count: hfaCounts[label],
      pct: pct(hfaCounts[label], measuredCount),
    })),
    attentionStudents,
    autoStrengths,
    recommendationsTh,
  };
}

// FULL-MONTH MILK & BRUSHING MATRIX (แก้ไขย้อนหลังได้ทุกวันทุกเดือนทั้งเล่ม!)
healthMilkRouter.get('/milk/monthly', authenticateJwt, (req, res) => {
  const db = getDb();
  const monthKey = String(req.query.month_key || '2569-12').trim();
  const gradeLevel = String(req.query.grade_level || 'ม.1').trim();
  const roomNumber = String(req.query.room_number || '1').trim();
  const { beYear, adYear, month } = parseThaiMonthKey(monthKey);
  const daysInMonth = new Date(adYear, month, 0).getDate();
  const monthPrefix = `${adYear}-${String(month).padStart(2, '0')}-`;

  const students = (db.schoolMasterStudents || [])
    .filter(
      (s) =>
        s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
    )
    .sort((a, b) => a.student_number - b.student_number);

  const calendarDays = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const isoDate = `${monthPrefix}${String(day).padStart(2, '0')}`;
    const dow = new Date(`${isoDate}T00:00:00`).getDay();
    return {
      day,
      isoDate,
      dayOfWeek: dow,
      isWeekend: dow === 0 || dow === 6,
    };
  });

  const logsInMonth = (db.dailyMilkLogs || []).filter(
    (l) =>
      l.grade_level === gradeLevel &&
      l.room_number === roomNumber &&
      l.date.startsWith(monthPrefix)
  );
  const logByDay = new Map<number, DailyMilkLogEntity>();
  for (const log of logsInMonth) {
    const dNum = Number(log.date.slice(8, 10));
    if (dNum >= 1 && dNum <= daysInMonth) logByDay.set(dNum, log);
  }

  const rows = students.map((s) => {
    const dailyMilk: Record<number, MilkIntakeStatus | ''> = {};
    const dailyBrushing: Record<number, BrushingStatus | ''> = {};
    let milkFullDays = 0;
    let brushedDays = 0;
    let recordedDays = 0;
    for (const cd of calendarDays) {
      const log = logByDay.get(cd.day);
      if (!log) continue;
      const mVal = log.records?.[s.id] || '';
      const bVal =
        log.brushing_records?.[s.id] ||
        (mVal === 'ABSENT' ? 'ABSENT' : mVal ? 'BRUSHED' : '');
      if (mVal) {
        dailyMilk[cd.day] = mVal;
        recordedDays += 1;
        if (mVal === 'DRANK_FULL') milkFullDays += 1;
      }
      if (bVal) {
        dailyBrushing[cd.day] = bVal;
        if (bVal === 'BRUSHED') brushedDays += 1;
      }
    }
    return {
      student_id: s.id,
      student_number: s.student_number,
      student_code: s.student_code,
      full_name: s.full_name,
      dailyMilk,
      dailyBrushing,
      milkFullDays,
      brushedDays,
      recordedDays,
    };
  });

  const normalizedMonthKey = `${beYear}-${String(month).padStart(2, '0')}`;
  const confirmations = db.healthMilkMonthlyConfirmations || [];
  const monthConfirmationMilk =
    confirmations.find(
      (c) =>
        c.activity === 'milk' &&
        c.grade_level === gradeLevel &&
        c.room_number === roomNumber &&
        c.month_key === normalizedMonthKey
    ) || null;
  const monthConfirmationBrushing =
    confirmations.find(
      (c) =>
        c.activity === 'brushing' &&
        c.grade_level === gradeLevel &&
        c.room_number === roomNumber &&
        c.month_key === normalizedMonthKey
    ) || null;

  const weekdayCount = calendarDays.filter((c) => !c.isWeekend).length;
  const milkCompMap = new Map<string, { doneDays: number; recordedDays: number; pct: number }>();
  const brushCompMap = new Map<string, { doneDays: number; recordedDays: number; pct: number }>();
  let totalMilkDone = 0;
  let totalMilkRec = 0;
  let totalBrushDone = 0;
  let totalBrushRec = 0;
  let milk100Students = 0;
  let brush100Students = 0;

  for (const r of rows) {
    const mRec = Object.values(r.dailyMilk).filter((v) => v && v !== 'ABSENT').length;
    const mPct = pct(r.milkFullDays, mRec);
    milkCompMap.set(r.student_id, { doneDays: r.milkFullDays, recordedDays: mRec, pct: mPct });
    totalMilkDone += r.milkFullDays;
    totalMilkRec += mRec;
    if (mRec > 0 && r.milkFullDays >= mRec) milk100Students += 1;

    const bRec = Object.values(r.dailyBrushing).filter((v) => v && v !== 'ABSENT').length;
    const bPct = pct(r.brushedDays, bRec);
    brushCompMap.set(r.student_id, { doneDays: r.brushedDays, recordedDays: bRec, pct: bPct });
    totalBrushDone += r.brushedDays;
    totalBrushRec += bRec;
    if (bRec > 0 && r.brushedDays >= bRec) brush100Students += 1;
  }

  const milkCompliancePct = pct(totalMilkDone, totalMilkRec);
  const brushingCompliancePct = pct(totalBrushDone, totalBrushRec);
  const homeroomTeachers = getHomeroomTeachersForClass(db, gradeLevel, roomNumber);

  const milkHealthAnalysis = computeClassHealthCriteriaAnalysis({
    db,
    activity: 'milk',
    gradeLevel,
    roomNumber,
    monthKeys: [normalizedMonthKey],
    students,
    studentComplianceMap: milkCompMap,
    overallCompliancePct: milkCompliancePct,
    totalActiveDays: logByDay.size,
    perfect100StudentsCount: milk100Students,
  });

  const brushingHealthAnalysis = computeClassHealthCriteriaAnalysis({
    db,
    activity: 'brushing',
    gradeLevel,
    roomNumber,
    monthKeys: [normalizedMonthKey],
    students,
    studentComplianceMap: brushCompMap,
    overallCompliancePct: brushingCompliancePct,
    totalActiveDays: logByDay.size,
    perfect100StudentsCount: brush100Students,
  });

  res.json({
    ok: true,
    month_key: normalizedMonthKey,
    beYear,
    adYear,
    month,
    daysInMonth,
    weekdayCount,
    grade_level: gradeLevel,
    room_number: roomNumber,
    schoolName: db.settings.schoolName,
    affiliation: db.settings.affiliation,
    directorName: db.settings.directorName,
    homeroomTeachers,
    monthConfirmationMilk,
    monthConfirmationBrushing,
    milkCompliancePct,
    brushingCompliancePct,
    milkHealthAnalysis,
    brushingHealthAnalysis,
    savedDaysCount: logByDay.size,
    calendarDays,
    rows,
  });
});

// ============================================================================
// 2B. ONE-CLICK "100% ALL STUDENTS FULL MONTH" FOR MILK OR BRUSHING
// ============================================================================
healthMilkRouter.post(
  '/milk/mark-100-percent',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const activity: 'milk' | 'brushing' = body.activity === 'brushing' ? 'brushing' : 'milk';
    const monthKey = String(body.month_key || '').trim();
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const milk_type = body.milk_type === 'UHT' ? 'UHT' : 'PASTEURIZED';
    const preserveAbsent = Boolean(body.preserve_absent);
    const customDays = Array.isArray(body.days)
      ? body.days.map((d: unknown) => Math.round(Number(d))).filter((n: number) => Number.isFinite(n))
      : null;

    if (!monthKey || !grade_level) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุเดือนและระดับชั้น' });
      return;
    }

    const { beYear, adYear, month } = parseThaiMonthKey(monthKey);
    const daysInMonth = new Date(adYear, month, 0).getDate();
    const db = getDb();
    const students = (db.schoolMasterStudents || [])
      .filter(
        (s) => s.status === 'ACTIVE' && s.grade_level === grade_level && s.room_number === room_number
      )
      .sort((a, b) => a.student_number - b.student_number);

    if (students.length === 0) {
      res.status(400).json({ ok: false, error: `ไม่พบรายชื่อนักเรียนชั้น ${grade_level}` });
      return;
    }

    const targetDays: number[] =
      customDays && customDays.length > 0
        ? customDays.filter((d: number) => d >= 1 && d <= daysInMonth)
        : Array.from({ length: daysInMonth }, (_, i) => i + 1).filter((d) => {
            const dow = new Date(adYear, month - 1, d).getDay();
            return dow !== 0 && dow !== 6;
          });

    const nowIso = new Date().toISOString();
    const list = [...(db.dailyMilkLogs || [])];
    let savedDays = 0;
    let markedCells = 0;

    for (const dayNum of targetDays) {
      const date = `${adYear}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const idx = list.findIndex(
        (l) => l.date === date && l.grade_level === grade_level && l.room_number === room_number
      );
      const prev = idx >= 0 ? list[idx] : null;
      const nextMilk: Record<string, MilkIntakeStatus> = { ...(prev?.records || {}) };
      const nextBrush: Record<string, BrushingStatus> = { ...(prev?.brushing_records || {}) };

      for (const stu of students) {
        if (activity === 'milk') {
          if (preserveAbsent && nextMilk[stu.id] === 'ABSENT') continue;
          nextMilk[stu.id] = 'DRANK_FULL';
          markedCells += 1;
        } else {
          if (preserveAbsent && nextBrush[stu.id] === 'ABSENT') continue;
          nextBrush[stu.id] = 'BRUSHED';
          markedCells += 1;
        }
      }

      const entity: DailyMilkLogEntity = {
        id: prev ? prev.id : `milk-${date}-${grade_level}-${room_number}`,
        date,
        grade_level,
        room_number,
        milk_type: prev?.milk_type || milk_type,
        records: nextMilk,
        brushing_records: nextBrush,
        note:
          prev?.note ||
          (activity === 'milk'
            ? 'บันทึกดื่มนมครบทุกคน 100% รายเดือน'
            : 'บันทึกแปรงฟันครบทุกคน 100% รายเดือน'),
        recorded_by: req.authUser!.id,
        updated_at: nowIso,
      };
      if (idx >= 0) list[idx] = entity;
      else list.push(entity);
      savedDays += 1;
    }

    db.dailyMilkLogs = list;
    saveDb(db);

    const normalizedMk = `${beYear}-${String(month).padStart(2, '0')}`;
    logAudit(
      req.authUser!,
      'UPDATE',
      'HEALTH_MILK',
      'Mark100PercentMonth',
      `บันทึก${activity === 'milk' ? 'ดื่มนม' : 'แปรงฟัน'}ครบทุกคน 100% ชั้น ${grade_level}/${room_number} เดือน ${normalizedMk} (${savedDays} วันเรียน · ${students.length} คน)`
    );

    res.json({
      ok: true,
      activity,
      month_key: normalizedMk,
      savedDays,
      studentCount: students.length,
      markedCells,
    });
  }
);

// ============================================================================
// 2C. MONTHLY CONFIRMATION (LOCK/UNLOCK) SEPARATELY FOR MILK OR BRUSHING
// ============================================================================
healthMilkRouter.post(
  '/milk/confirm-month',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const activity: 'milk' | 'brushing' = body.activity === 'brushing' ? 'brushing' : 'milk';
    const monthKey = String(body.month_key || '').trim();
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const unlock = Boolean(body.unlock);
    const note = String(body.note || '').trim();

    if (!monthKey || !grade_level) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุเดือนและระดับชั้น' });
      return;
    }

    const { beYear, adYear, month } = parseThaiMonthKey(monthKey);
    const normalizedMk = `${beYear}-${String(month).padStart(2, '0')}`;
    const key = `${activity}::${grade_level}::${room_number}::${normalizedMk}`;
    const db = getDb();
    const list = [...(db.healthMilkMonthlyConfirmations || [])];

    if (unlock) {
      db.healthMilkMonthlyConfirmations = list.filter((c) => c.key !== key);
      saveDb(db);
      res.json({ ok: true, unlocked: true, confirmation: null });
      return;
    }

    const monthPrefix = `${adYear}-${String(month).padStart(2, '0')}-`;
    const students = (db.schoolMasterStudents || []).filter(
      (s) => s.status === 'ACTIVE' && s.grade_level === grade_level && s.room_number === room_number
    );
    const logs = (db.dailyMilkLogs || []).filter(
      (l) =>
        l.grade_level === grade_level &&
        l.room_number === room_number &&
        l.date.startsWith(monthPrefix)
    );

    let doneTotal = 0;
    let recTotal = 0;
    let perfect100 = 0;
    for (const stu of students) {
      let sDone = 0;
      let sRec = 0;
      for (const l of logs) {
        if (activity === 'milk') {
          const v = l.records?.[stu.id];
          if (v && v !== 'ABSENT') {
            sRec += 1;
            if (v === 'DRANK_FULL') sDone += 1;
          }
        } else {
          const v = l.brushing_records?.[stu.id];
          if (v && v !== 'ABSENT') {
            sRec += 1;
            if (v === 'BRUSHED') sDone += 1;
          }
        }
      }
      doneTotal += sDone;
      recTotal += sRec;
      if (sRec > 0 && sDone >= sRec) perfect100 += 1;
    }

    const entry: HealthMilkMonthlyConfirmationEntity = {
      key,
      activity,
      grade_level,
      room_number,
      month_key: normalizedMk,
      confirmed_by: req.authUser!.fullName,
      confirmed_at: new Date().toISOString(),
      active_days_count: logs.length,
      compliance_pct: pct(doneTotal, recTotal),
      full_100_students_count: perfect100,
      total_students_count: students.length,
      note,
    };

    const idx = list.findIndex((c) => c.key === key);
    if (idx >= 0) list[idx] = entry;
    else list.push(entry);

    db.healthMilkMonthlyConfirmations = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'APPROVE',
      'HEALTH_MILK',
      'ConfirmHealthMonth',
      `ยืนยันผลบันทึก${activity === 'milk' ? 'การดื่มนม' : 'การแปรงฟัน'}ประจำเดือน ${normalizedMk} ชั้น ${grade_level}/${room_number} (${entry.compliance_pct}%)`
    );

    res.json({ ok: true, confirmation: entry });
  }
);

// ============================================================================
// 2D. MULTI-MONTH FULL BOUND BOOK DATA (SEPARATE FOR MILK OR BRUSHING + HEALTH ANALYSIS)
// ============================================================================
healthMilkRouter.get('/book-data', authenticateJwt, (req, res) => {
  const db = getDb();
  const activity: 'milk' | 'brushing' =
    String(req.query.activity || 'milk').trim() === 'brushing' ? 'brushing' : 'milk';
  const gradeLevel = String(req.query.grade_level || 'ป.4').trim();
  const roomNumber = String(req.query.room_number || '1').trim();
  const startMonth = String(req.query.start_month || '2569-11').trim();
  const endMonth = String(req.query.end_month || '2570-03').trim();

  const monthKeys = enumerateThaiMonthKeys(startMonth, endMonth);
  const students = (db.schoolMasterStudents || [])
    .filter(
      (s) => s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
    )
    .sort((a, b) => a.student_number - b.student_number);

  const rangeStuDone = new Map<string, number>();
  const rangeStuRec = new Map<string, number>();
  let grandDone = 0;
  let grandRec = 0;
  let totalActiveDays = 0;

  const months = monthKeys.map((mk) => {
    const { beYear, adYear, month } = parseThaiMonthKey(mk);
    const daysInMonth = new Date(adYear, month, 0).getDate();
    const monthPrefix = `${adYear}-${String(month).padStart(2, '0')}-`;

    const logsInMonth = (db.dailyMilkLogs || []).filter(
      (l) =>
        l.grade_level === gradeLevel &&
        l.room_number === roomNumber &&
        l.date.startsWith(monthPrefix)
    );
    const logByDay = new Map<number, DailyMilkLogEntity>();
    for (const log of logsInMonth) {
      const dNum = Number(log.date.slice(8, 10));
      if (dNum >= 1 && dNum <= daysInMonth) logByDay.set(dNum, log);
    }
    totalActiveDays += logByDay.size;

    let monthDone = 0;
    let monthRec = 0;

    const rows = students.map((s) => {
      const daily: Record<number, string> = {};
      let doneDays = 0;
      let recordedDays = 0;
      for (let d = 1; d <= daysInMonth; d += 1) {
        const log = logByDay.get(d);
        if (!log) continue;
        if (activity === 'milk') {
          const val = log.records?.[s.id] || '';
          if (val) {
            daily[d] = val;
            if (val !== 'ABSENT') {
              recordedDays += 1;
              if (val === 'DRANK_FULL') doneDays += 1;
            }
          }
        } else {
          const mVal = log.records?.[s.id] || '';
          const bVal =
            log.brushing_records?.[s.id] ||
            (mVal === 'ABSENT' ? 'ABSENT' : mVal ? 'BRUSHED' : '');
          if (bVal) {
            daily[d] = bVal;
            if (bVal !== 'ABSENT') {
              recordedDays += 1;
              if (bVal === 'BRUSHED') doneDays += 1;
            }
          }
        }
      }
      monthDone += doneDays;
      monthRec += recordedDays;
      rangeStuDone.set(s.id, (rangeStuDone.get(s.id) || 0) + doneDays);
      rangeStuRec.set(s.id, (rangeStuRec.get(s.id) || 0) + recordedDays);
      return {
        student_id: s.id,
        student_number: s.student_number,
        student_code: s.student_code,
        full_name: s.full_name,
        daily,
        doneDays,
        recordedDays,
        pct: pct(doneDays, recordedDays),
      };
    });

    grandDone += monthDone;
    grandRec += monthRec;

    return {
      month_key: mk,
      beYear,
      month,
      daysInMonth,
      savedDaysCount: logByDay.size,
      compliancePct: pct(monthDone, monthRec),
      rows,
    };
  });

  const studentComplianceMap = new Map<string, { doneDays: number; recordedDays: number; pct: number }>();
  let perfect100StudentsCount = 0;
  for (const s of students) {
    const dCnt = rangeStuDone.get(s.id) || 0;
    const rCnt = rangeStuRec.get(s.id) || 0;
    const p = pct(dCnt, rCnt);
    studentComplianceMap.set(s.id, { doneDays: dCnt, recordedDays: rCnt, pct: p });
    if (rCnt > 0 && dCnt >= rCnt) perfect100StudentsCount += 1;
  }

  const overallCompliancePct = pct(grandDone, grandRec);
  const homeroomTeachers = getHomeroomTeachersForClass(db, gradeLevel, roomNumber);

  const healthAnalysis = computeClassHealthCriteriaAnalysis({
    db,
    activity,
    gradeLevel,
    roomNumber,
    monthKeys,
    students,
    studentComplianceMap,
    overallCompliancePct,
    totalActiveDays,
    perfect100StudentsCount,
  });

  res.json({
    ok: true,
    activity,
    grade_level: gradeLevel,
    room_number: roomNumber,
    start_month: monthKeys[0],
    end_month: monthKeys[monthKeys.length - 1],
    monthCount: months.length,
    studentCount: students.length,
    totalActiveDays,
    overallCompliancePct,
    perfect100StudentsCount,
    schoolName: db.settings.schoolName,
    affiliation: db.settings.affiliation,
    directorName: db.settings.directorName,
    homeroomTeachers,
    months,
    healthAnalysis,
  });
});

// ============================================================================
// 2D-2. UNIFIED ALL-IN-ONE HEALTH BOOK DATA (MILK + BRUSHING + GROWTH/BMI + MOPH ANALYSIS)
//       Supports both Monthly & Full Academic Year ranges + selective chapter toggles
// ============================================================================
healthMilkRouter.get('/unified-book', authenticateJwt, (req, res) => {
  const db = getDb();
  const gradeLevel = String(req.query.grade_level || 'ป.4').trim();
  const roomNumber = String(req.query.room_number || '1').trim();
  const startMonth = String(req.query.start_month || '2569-05').trim();
  const endMonth = String(req.query.end_month || '2570-04').trim();

  const monthKeys = enumerateThaiMonthKeys(startMonth, endMonth);
  const students = (db.schoolMasterStudents || [])
    .filter(
      (s) => s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
    )
    .sort((a, b) => a.student_number - b.student_number);

  const buildActivityMonths = (act: 'milk' | 'brushing') => {
    const rangeStuDone = new Map<string, number>();
    const rangeStuRec = new Map<string, number>();
    let grandDone = 0;
    let grandRec = 0;
    let totalActiveDays = 0;

    const slices = monthKeys.map((mk) => {
      const { beYear, adYear, month } = parseThaiMonthKey(mk);
      const daysInMonth = new Date(adYear, month, 0).getDate();
      const monthPrefix = `${adYear}-${String(month).padStart(2, '0')}-`;
      const logsInMonth = (db.dailyMilkLogs || []).filter(
        (l) =>
          l.grade_level === gradeLevel &&
          l.room_number === roomNumber &&
          l.date.startsWith(monthPrefix)
      );
      const logByDay = new Map<number, DailyMilkLogEntity>();
      for (const log of logsInMonth) {
        const dNum = Number(log.date.slice(8, 10));
        if (dNum >= 1 && dNum <= daysInMonth) logByDay.set(dNum, log);
      }
      totalActiveDays += logByDay.size;
      let monthDone = 0;
      let monthRec = 0;

      const rows = students.map((s) => {
        const daily: Record<number, string> = {};
        let doneDays = 0;
        let recordedDays = 0;
        for (let d = 1; d <= daysInMonth; d += 1) {
          const log = logByDay.get(d);
          if (!log) continue;
          if (act === 'milk') {
            const val = log.records?.[s.id] || '';
            if (val) {
              daily[d] = val;
              if (val !== 'ABSENT') {
                recordedDays += 1;
                if (val === 'DRANK_FULL') doneDays += 1;
              }
            }
          } else {
            const mVal = log.records?.[s.id] || '';
            const bVal =
              log.brushing_records?.[s.id] ||
              (mVal === 'ABSENT' ? 'ABSENT' : mVal ? 'BRUSHED' : '');
            if (bVal) {
              daily[d] = bVal;
              if (bVal !== 'ABSENT') {
                recordedDays += 1;
                if (bVal === 'BRUSHED') doneDays += 1;
              }
            }
          }
        }
        monthDone += doneDays;
        monthRec += recordedDays;
        rangeStuDone.set(s.id, (rangeStuDone.get(s.id) || 0) + doneDays);
        rangeStuRec.set(s.id, (rangeStuRec.get(s.id) || 0) + recordedDays);
        return {
          student_id: s.id,
          student_number: s.student_number,
          student_code: s.student_code,
          full_name: s.full_name,
          daily,
          doneDays,
          recordedDays,
          pct: pct(doneDays, recordedDays),
        };
      });

      grandDone += monthDone;
      grandRec += monthRec;

      return {
        month_key: mk,
        beYear,
        month,
        daysInMonth,
        savedDaysCount: logByDay.size,
        compliancePct: pct(monthDone, monthRec),
        rows,
      };
    });

    const studentComplianceMap = new Map<string, { doneDays: number; recordedDays: number; pct: number }>();
    let perfect100Count = 0;
    for (const s of students) {
      const dCnt = rangeStuDone.get(s.id) || 0;
      const rCnt = rangeStuRec.get(s.id) || 0;
      studentComplianceMap.set(s.id, { doneDays: dCnt, recordedDays: rCnt, pct: pct(dCnt, rCnt) });
      if (rCnt > 0 && dCnt >= rCnt) perfect100Count += 1;
    }

    return {
      months: slices,
      overallCompliancePct: pct(grandDone, grandRec),
      totalActiveDays,
      perfect100Count,
      studentComplianceMap,
    };
  };

  const milkPack = buildActivityMonths('milk');
  const brushingPack = buildActivityMonths('brushing');

  // Growth records (Weight, Height, BMI, WfH, HfA) across the chosen month range (latest + earliest delta per student!)
  const mkSet = new Set(monthKeys);
  const allGrowthInRange = (db.monthlyGrowthRecords || [])
    .filter(
      (r) =>
        r.grade_level === gradeLevel &&
        r.room_number === roomNumber &&
        mkSet.has(r.month_key)
    )
    .sort((a, b) => a.month_key.localeCompare(b.month_key));

  const latestGrowthByStu = new Map<string, MonthlyGrowthRecordEntity>();
  const firstGrowthByStu = new Map<string, MonthlyGrowthRecordEntity>();
  for (const r of allGrowthInRange) {
    if (!firstGrowthByStu.has(r.student_id)) firstGrowthByStu.set(r.student_id, r);
    latestGrowthByStu.set(r.student_id, r);
  }

  // Fallback to latest available record overall if student wasn't measured within exact single month
  for (const s of students) {
    if (!latestGrowthByStu.has(s.id)) {
      const fallback = (db.monthlyGrowthRecords || [])
        .filter((r) => r.student_id === s.id && r.month_key <= monthKeys[monthKeys.length - 1])
        .sort((a, b) => b.month_key.localeCompare(a.month_key))[0];
      if (fallback) latestGrowthByStu.set(s.id, fallback);
    }
  }

  const growthRows = students.map((s) => {
    const latest = latestGrowthByStu.get(s.id);
    const first = firstGrowthByStu.get(s.id);
    const wDelta =
      latest && first && latest.month_key !== first.month_key
        ? Number((latest.weight_kg - first.weight_kg).toFixed(1))
        : null;
    const hDelta =
      latest && first && latest.month_key !== first.month_key
        ? Number((latest.height_cm - first.height_cm).toFixed(1))
        : null;
    return {
      student_id: s.id,
      student_number: s.student_number,
      student_code: s.student_code,
      full_name: s.full_name,
      gender: s.gender,
      measured_month_key: latest?.month_key || '',
      weight_kg: latest?.weight_kg ?? null,
      height_cm: latest?.height_cm ?? null,
      bmi: latest?.bmi ?? null,
      wfh_status: latest?.wfh_status ?? 'ยังไม่ชั่ง-วัด',
      hfa_status: latest?.hfa_status ?? 'ยังไม่ชั่ง-วัด',
      meets_moph_standard: latest?.meets_moph_standard ?? null,
      weight_delta_kg: wDelta,
      height_delta_cm: hDelta,
      milk_pct: milkPack.studentComplianceMap.get(s.id)?.pct ?? 0,
      brushing_pct: brushingPack.studentComplianceMap.get(s.id)?.pct ?? 0,
      note: latest?.note || '',
    };
  });

  const homeroomTeachers = getHomeroomTeachersForClass(db, gradeLevel, roomNumber);
  const healthAnalysis = computeClassHealthCriteriaAnalysis({
    db,
    activity: 'milk',
    gradeLevel,
    roomNumber,
    monthKeys,
    students,
    studentComplianceMap: milkPack.studentComplianceMap,
    overallCompliancePct: milkPack.overallCompliancePct,
    totalActiveDays: milkPack.totalActiveDays,
    perfect100StudentsCount: milkPack.perfect100Count,
  });

  res.json({
    ok: true,
    grade_level: gradeLevel,
    room_number: roomNumber,
    start_month: monthKeys[0],
    end_month: monthKeys[monthKeys.length - 1],
    monthCount: monthKeys.length,
    studentCount: students.length,
    schoolName: db.settings.schoolName,
    affiliation: db.settings.affiliation,
    directorName: db.settings.directorName,
    homeroomTeachers,
    milkSummary: {
      overallCompliancePct: milkPack.overallCompliancePct,
      totalActiveDays: milkPack.totalActiveDays,
      perfect100Count: milkPack.perfect100Count,
    },
    brushingSummary: {
      overallCompliancePct: brushingPack.overallCompliancePct,
      totalActiveDays: brushingPack.totalActiveDays,
      perfect100Count: brushingPack.perfect100Count,
    },
    milkMonths: milkPack.months,
    brushingMonths: brushingPack.months,
    growthRows,
    healthAnalysis,
  });
});

// ============================================================================
// 2E. HEALTH MILK & BRUSHING REPORT ARCHIVES (บันทึกรูปเล่มลงฐานข้อมูล)
// ============================================================================
healthMilkRouter.get('/archives', authenticateJwt, (req, res) => {
  const db = getDb();
  const activity = String(req.query.activity || '').trim();
  const list = [...(db.healthMilkReportArchives || [])]
    .filter((a) => (!activity ? true : a.activity === activity))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json({ ok: true, items: list });
});

healthMilkRouter.post(
  '/archives',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const activity: 'milk' | 'brushing' = body.activity === 'brushing' ? 'brushing' : 'milk';
    const report_kind: 'MONTHLY_BOOK' | 'FULL_BOUND_BOOK' =
      body.report_kind === 'FULL_BOUND_BOOK' ? 'FULL_BOUND_BOOK' : 'MONTHLY_BOOK';
    const grade_level = String(body.grade_level || 'ป.4').trim();
    const room_number = String(body.room_number || '1').trim();
    const start_month_key = String(body.start_month_key || '2569-12').trim();
    const end_month_key = String(body.end_month_key || start_month_key).trim();
    const term_range_label = String(body.term_range_label || '').trim();
    const include_health_analysis = Boolean(body.include_health_analysis);
    const db = getDb();
    const existing = db.healthMilkReportArchives || [];
    const seq = existing.length + 1;
    const prefix = activity === 'milk' ? 'หค.นม' : 'หค.ฟัน';
    const report_code = `${prefix}/${String(seq).padStart(3, '0')}`;
    const entry: HealthMilkReportArchiveEntity = {
      id: `hma-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      report_code,
      activity,
      report_kind,
      title_th:
        String(body.title_th || '').trim() ||
        `รูปเล่ม${activity === 'milk' ? 'การดื่มนมโรงเรียน' : 'การแปรงฟัน'} ชั้น ${grade_level}`,
      grade_level,
      room_number,
      start_month_key,
      end_month_key,
      term_range_label,
      include_health_analysis,
      summary_snapshot: {
        schoolName: String(body.summary_snapshot?.schoolName || db.settings.schoolName),
        affiliation: String(body.summary_snapshot?.affiliation || db.settings.affiliation),
        studentCount: Number(body.summary_snapshot?.studentCount || 0),
        monthCount: Number(body.summary_snapshot?.monthCount || 1),
        compliancePct: Number(body.summary_snapshot?.compliancePct || 0),
        meetsMophPct: Number(body.summary_snapshot?.meetsMophPct || 0),
      },
      created_by: req.authUser!.fullName,
      created_at: new Date().toISOString(),
    };
    db.healthMilkReportArchives = [entry, ...existing].slice(0, 100);
    saveDb(db);
    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'HEALTH_MILK',
      'HealthBookArchive',
      `บันทึกรูปเล่ม ${entry.title_th} (${entry.report_code}) ลงฐานข้อมูล`,
      entry.id
    );
    res.json({ ok: true, item: entry });
  }
);

// BATCH-SAVE FULL MONTH OF MILK & BRUSHING (Used by AI Paper Scanner & Retroactive Monthly Matrix!)
healthMilkRouter.post(
  '/milk/batch-month',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const monthKey = String(body.month_key || '').trim();
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const milk_type = body.milk_type === 'UHT' ? 'UHT' : 'PASTEURIZED';
    const note = String(body.note || 'บันทึกจากตารางรายเดือน / สแกนเอกสาร AI (ยืนยันแล้ว)').trim();
    const daysPayload = Array.isArray(body.days) ? body.days : [];

    if (!monthKey || !grade_level) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุเดือนและระดับชั้น' });
      return;
    }

    const { adYear, month } = parseThaiMonthKey(monthKey);
    const daysInMonth = new Date(adYear, month, 0).getDate();
    const db = getDb();
    const nowIso = new Date().toISOString();
    const list = [...(db.dailyMilkLogs || [])];
    let savedDays = 0;

    for (const dItem of daysPayload) {
      const dayNum = Math.round(Number(dItem.day));
      if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > daysInMonth) continue;
      const date = `${adYear}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const records = (dItem.records || {}) as Record<string, MilkIntakeStatus>;
      const brushing_records = (dItem.brushing_records || {}) as Record<string, BrushingStatus>;
      if (Object.keys(records).length === 0 && Object.keys(brushing_records).length === 0) continue;

      const idx = list.findIndex(
        (l) => l.date === date && l.grade_level === grade_level && l.room_number === room_number
      );
      const prev = idx >= 0 ? list[idx] : null;
      const entity: DailyMilkLogEntity = {
        id: prev ? prev.id : `milk-${date}-${grade_level}-${room_number}`,
        date,
        grade_level,
        room_number,
        milk_type: dItem.milk_type === 'UHT' ? 'UHT' : milk_type,
        records: { ...(prev?.records || {}), ...records },
        brushing_records: { ...(prev?.brushing_records || {}), ...brushing_records },
        note: dItem.note || note,
        recorded_by: req.authUser!.id,
        updated_at: nowIso,
      };
      if (idx >= 0) list[idx] = entity;
      else list.push(entity);
      savedDays += 1;
    }

    db.dailyMilkLogs = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'HEALTH_MILK',
      'DailyMilkLogBatchMonth',
      `บันทึกดื่มนม & แปรงฟันรายเดือน (${monthKey}) ชั้น ${grade_level}/${room_number} จำนวน ${savedDays} วัน`
    );

    res.json({ ok: true, savedDays });
  }
);

// AI DOCUMENT / PHOTO SCANNER FOR MONTHLY MILK & BRUSHING PAPER LOGS
healthMilkRouter.post(
  '/milk/ai-analyze-document',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const monthKey = String(body.month_key || '2569-12').trim();
    const gradeLevel = String(body.grade_level || 'ป.5').trim();
    const roomNumber = String(body.room_number || '1').trim();
    const imageBase64 =
      typeof body.imageBase64 === 'string'
        ? body.imageBase64
        : typeof body.fileBase64 === 'string'
        ? body.fileBase64
        : undefined;
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : undefined;
    const rawText = typeof body.rawText === 'string' ? body.rawText : undefined;
    const apiKey = typeof body.apiKey === 'string' ? body.apiKey : undefined;

    if (!imageBase64 && !rawText?.trim()) {
      res.status(400).json({ ok: false, error: 'กรุณาอัปโหลดไฟล์เอกสาร/ภาพถ่ายหรือวางข้อมูลก่อนวิเคราะห์' });
      return;
    }

    const db = getDb();
    const students = (db.schoolMasterStudents || [])
      .filter(
        (s) =>
          s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
      )
      .sort((a, b) => a.student_number - b.student_number);

    const { adYear, month } = parseThaiMonthKey(monthKey);
    const daysInMonth = new Date(adYear, month, 0).getDate();
    const defaultWeekdays: number[] = [];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dow = new Date(adYear, month - 1, d).getDay();
      if (dow !== 0 && dow !== 6) defaultWeekdays.push(d);
    }

    const result = await analyzeMilkBrushingMonthlyDocument({
      imageBase64,
      mimeType,
      rawText,
      monthKey,
      gradeLevel,
      daysInMonth,
      defaultWeekdays,
      roster: students.map((s) => ({
        student_id: s.id,
        student_number: s.student_number,
        student_code: s.student_code,
        full_name: s.full_name,
      })),
      apiKey,
    });

    res.json({ ok: true, ...result });
  }
);

// ============================================================================
// 3. MONTHLY WEIGHT & HEIGHT RECORDS (บันทึกน้ำหนัก-ส่วนสูงรายเดือน + BMI สธ.)
// ============================================================================
healthMilkRouter.get('/growth', authenticateJwt, (req, res) => {
  const db = getDb();
  const monthKey = String(req.query.month_key || '2569-12').trim();
  const gradeLevel = String(req.query.grade_level || 'ม.1').trim();
  const roomNumber = String(req.query.room_number || '1').trim();

  const students = (db.schoolMasterStudents || [])
    .filter(
      (s) =>
        s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
    )
    .sort((a, b) => a.student_number - b.student_number);

  const allGrowth = db.monthlyGrowthRecords || [];
  const curMap = new Map<string, MonthlyGrowthRecordEntity>();
  const prevMap = new Map<string, MonthlyGrowthRecordEntity>();

  for (const r of allGrowth) {
    if (r.grade_level !== gradeLevel || r.room_number !== roomNumber) continue;
    if (r.month_key === monthKey) {
      curMap.set(r.student_id, r);
    } else if (r.month_key < monthKey) {
      const existingPrev = prevMap.get(r.student_id);
      if (!existingPrev || r.month_key > existingPrev.month_key) {
        prevMap.set(r.student_id, r);
      }
    }
  }

  res.json({
    ok: true,
    month_key: monthKey,
    grade_level: gradeLevel,
    room_number: roomNumber,
    students: students.map((s) => {
      const cur = curMap.get(s.id);
      const prev = prevMap.get(s.id);
      return {
        student_id: s.id,
        student_number: s.student_number,
        student_code: s.student_code,
        full_name: s.full_name,
        gender: s.gender,
        weight_kg: cur?.weight_kg ?? null,
        height_cm: cur?.height_cm ?? null,
        bmi: cur?.bmi ?? null,
        wfh_status: cur?.wfh_status ?? null,
        hfa_status: cur?.hfa_status ?? null,
        meets_moph_standard: cur?.meets_moph_standard ?? null,
        note: cur?.note ?? '',
        prev_weight_kg: prev?.weight_kg ?? null,
        prev_height_cm: prev?.height_cm ?? null,
      };
    }),
  });
});

healthMilkRouter.post(
  '/growth/batch',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const month_key = String(body.month_key || '').trim();
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const entries = Array.isArray(body.entries) ? body.entries : [];

    if (!month_key || !grade_level) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุเดือนและระดับชั้น' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const stuMap = new Map((db.schoolMasterStudents || []).map((s) => [s.id, s]));
    const list = [...(db.monthlyGrowthRecords || [])];
    let savedCount = 0;

    for (const raw of entries) {
      const student_id = String(raw.student_id || '');
      const weight_kg = Number(raw.weight_kg);
      const height_cm = Number(raw.height_cm);
      if (!student_id || !Number.isFinite(weight_kg) || !Number.isFinite(height_cm) || weight_kg <= 0 || height_cm <= 0) {
        continue;
      }
      const stu = stuMap.get(student_id);
      const gender = stu?.gender || 'M';
      const evaluated = evaluateMophGrowth(grade_level, gender, weight_kg, height_cm);

      const id = `gr-${month_key}-${student_id}`;
      const entity: MonthlyGrowthRecordEntity = {
        id,
        month_key,
        student_id,
        grade_level,
        room_number,
        weight_kg: Number(weight_kg.toFixed(1)),
        height_cm: Number(height_cm.toFixed(1)),
        ...evaluated,
        note: String(raw.note || '').trim(),
        recorded_by: req.authUser!.id,
        updated_at: nowIso,
      };

      const idx = list.findIndex((r) => r.month_key === month_key && r.student_id === student_id);
      if (idx >= 0) list[idx] = entity;
      else list.push(entity);
      savedCount += 1;
    }

    db.monthlyGrowthRecords = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'HEALTH_GROWTH',
      'MonthlyGrowthRecord',
      `บันทึกน้ำหนัก-ส่วนสูงรายเดือน (${month_key}) ชั้น ${grade_level}/${room_number} จำนวน ${savedCount} คน`
    );

    res.json({ ok: true, savedCount });
  }
);

// ============================================================================
// 4. AI IMAGE ANALYSIS FOR MONTHLY WEIGHT & HEIGHT NOTEBOOK (Review Before Save)
// ============================================================================
healthMilkRouter.post(
  '/growth/ai-analyze-image',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const monthKey = String(body.month_key || '2569-12').trim();
    const gradeLevel = String(body.grade_level || 'ป.5').trim();
    const roomNumber = String(body.room_number || '1').trim();
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined;
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : undefined;
    const rawText = typeof body.rawText === 'string' ? body.rawText : undefined;
    const apiKey = typeof body.apiKey === 'string' ? body.apiKey : undefined;

    if (!imageBase64 && !rawText?.trim()) {
      res.status(400).json({ ok: false, error: 'กรุณาอัปโหลดรูปภาพหน้าสมุดหรือวางข้อความก่อนวิเคราะห์' });
      return;
    }

    const db = getDb();
    const students = (db.schoolMasterStudents || [])
      .filter(
        (s) =>
          s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
      )
      .sort((a, b) => a.student_number - b.student_number);

    const prevMap = new Map<string, MonthlyGrowthRecordEntity>();
    for (const r of db.monthlyGrowthRecords || []) {
      if (r.grade_level !== gradeLevel || r.room_number !== roomNumber) continue;
      if (r.month_key <= monthKey) {
        const cur = prevMap.get(r.student_id);
        if (!cur || r.month_key > cur.month_key) prevMap.set(r.student_id, r);
      }
    }

    const result = await analyzeGrowthNotebookImage({
      imageBase64,
      mimeType,
      rawText,
      monthKey,
      gradeLevel,
      roster: students.map((s) => ({
        student_id: s.id,
        student_number: s.student_number,
        student_code: s.student_code,
        full_name: s.full_name,
        prev_weight_kg: prevMap.get(s.id)?.weight_kg ?? null,
        prev_height_cm: prevMap.get(s.id)?.height_cm ?? null,
      })),
      apiKey,
    });

    res.json({ ok: true, ...result });
  }
);
