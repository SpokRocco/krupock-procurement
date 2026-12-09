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
  DailyMilkLogEntity,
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

  // Daily Milk & Brushing Compliance across logs for scoped students
  const milkLogs = db.dailyMilkLogs || [];
  let milkFull = 0;
  let milkPartial = 0;
  let milkNotDrank = 0;
  let milkTotalPresentEntries = 0;
  let brushedDone = 0;
  let brushingTotalEntries = 0;
  const milkDaysSet = new Set<string>();

  for (const log of milkLogs) {
    let matchedInLog = false;
    for (const [stuId, status] of Object.entries(log.records || {})) {
      if (!scopedIds.has(stuId)) continue;
      matchedInLog = true;
      if (status === 'ABSENT') continue;
      milkTotalPresentEntries += 1;
      if (status === 'DRANK_FULL') milkFull += 1;
      else if (status === 'DRANK_PARTIAL') milkPartial += 1;
      else if (status === 'NOT_DRANK') milkNotDrank += 1;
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

  // 6-Axis Spider Web (Radar Chart) comparing Actual vs Thai MOPH Public Health Targets
  const spiderWeb = [
    {
      axis: 'สมส่วน (BMI สธ.)',
      actual: bmiNormalPct,
      mophTarget: 75,
      fullMark: 100,
    },
    {
      axis: 'สูงดีสมวัย',
      actual: heightGoodPct,
      mophTarget: 85,
      fullMark: 100,
    },
    {
      axis: 'วินัยดื่มนมรายวัน',
      actual: milkCompliancePct,
      mophTarget: 90,
      fullMark: 100,
    },
    {
      axis: 'ชั่ง-วัดครบรายเดือน',
      actual: monthlyTrackingPct,
      mophTarget: 100,
      fullMark: 100,
    },
    {
      axis: 'ปลอดภาวะผอม',
      actual: nonUnderweightPct,
      mophTarget: 95,
      fullMark: 100,
    },
    {
      axis: 'ปลอดภาวะอ้วน',
      actual: nonObesePct,
      mophTarget: 90,
      fullMark: 100,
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

  res.json({
    ok: true,
    month_key: `${beYear}-${String(month).padStart(2, '0')}`,
    beYear,
    adYear,
    month,
    daysInMonth,
    grade_level: gradeLevel,
    room_number: roomNumber,
    savedDaysCount: logByDay.size,
    calendarDays,
    rows,
  });
});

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
