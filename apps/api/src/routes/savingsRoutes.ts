import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import {
  gradeToDivisionKey,
  gradeToLevelGroupKey,
  LEVEL_GROUP_META,
  resolveTeacherAccessScope,
  SCHOOL_DIVISIONS,
  type LevelGroupKey,
  type SchoolDivisionKey,
} from '../utils/levelScopeHelper.js';
import type {
  ClassHomeroomAssignmentEntity,
  ClassHomeroomTeacherEntry,
  SavingsMonthlyConfirmationEntity,
  SavingsReportArchiveEntity,
  StudentSavingCarryOverrideEntity,
  StudentSavingEntryEntity,
} from '../types/storeTypes.js';
import { analyzeSavingsNotebookImage } from '../services/geminiClassroomVisionService.js';

export const savingsRouter = Router();

const THAI_MONTH_SHORT: Record<string, string> = {
  '01': 'ม.ค.',
  '02': 'ก.พ.',
  '03': 'มี.ค.',
  '04': 'เม.ย.',
  '05': 'พ.ค.',
  '06': 'มิ.ย.',
  '07': 'ก.ค.',
  '08': 'ส.ค.',
  '09': 'ก.ย.',
  '10': 'ต.ค.',
  '11': 'พ.ย.',
  '12': 'ธ.ค.',
};

function formatMonthShortTh(mk: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(mk);
  if (!m) return mk;
  return `${THAI_MONTH_SHORT[m[2]] || m[2]} ${m[1].slice(2)}`;
}

function prevMonthKeyOf(mk: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(mk);
  if (!m) return mk;
  let y = Number(m[1]);
  let mo = Number(m[2]) - 1;
  if (mo < 1) {
    mo = 12;
    y -= 1;
  }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

function calcMean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function calcStd(nums: number[], mean: number): number {
  if (nums.length < 2) return 0;
  const variance = nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / nums.length;
  return Math.sqrt(variance);
}

function calcMedian(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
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
  return [
    {
      id: `hrt-${gradeLevel}-1`,
      fullName: '',
      position: 'ครูประจำชั้น',
      isPrimary: true,
    },
  ];
}

function parseMonthKey(monthKey: string): { beYear: number; adYear: number; month: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  const beYear = m ? Number(m[1]) : 2569;
  const month = m ? Math.min(12, Math.max(1, Number(m[2]))) : 12;
  const adYear = beYear > 2400 ? beYear - 543 : beYear;
  return { beYear: beYear > 2400 ? beYear : beYear + 543, adYear, month };
}

function dateToMonthKey(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return '2569-12';
  const y = Number(m[1]);
  const beY = y > 2400 ? y : y + 543;
  return `${beY}-${m[2]}`;
}

/**
 * Exact accounting carry-forward calculator supporting teacher-editable "ยอดยกมา" per month:
 * - If a teacher set an override at month K <= targetMonthKey, start from that override's amount
 *   and add all deposits/withdrawals from K up to (but excluding) targetMonthKey.
 * - Otherwise sum all entries strictly before targetMonthKey.
 */
function computeStudentCarryForward(
  studentId: string,
  targetMonthKey: string,
  stuEntries: StudentSavingEntryEntity[],
  carryOverrides: StudentSavingCarryOverrideEntity[]
): { carryForward: number; hasExactOverride: boolean } {
  const applicable = carryOverrides
    .filter((ov) => ov.student_id === studentId && ov.month_key <= targetMonthKey)
    .sort((a, b) => b.month_key.localeCompare(a.month_key));

  if (applicable.length > 0) {
    const latest = applicable[0];
    if (latest.month_key === targetMonthKey) {
      return { carryForward: Number(latest.amount.toFixed(2)), hasExactOverride: true };
    }
    const deltaAfterOverride = stuEntries
      .filter((e) => e.month_key >= latest.month_key && e.month_key < targetMonthKey)
      .reduce((sum, e) => sum + e.amount, 0);
    return {
      carryForward: Number((latest.amount + deltaAfterOverride).toFixed(2)),
      hasExactOverride: false,
    };
  }

  const naturalCarry = stuEntries
    .filter((e) => e.month_key < targetMonthKey)
    .reduce((sum, e) => sum + e.amount, 0);
  return { carryForward: Number(naturalCarry.toFixed(2)), hasExactOverride: false };
}

// ============================================================================
// 1. GET MONTHLY SAVINGS SHEET (1 MONTH GRID FOR CLASS + CARRY FORWARD)
// ============================================================================
savingsRouter.get('/monthly', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const monthKey = String(req.query.month_key || '2569-12').trim();
  const rawGrade = String(req.query.grade_level || access.homeroomGrade).trim();
  const gradeLevel = access.allowedGradeSet.has(rawGrade) ? rawGrade : access.homeroomGrade;
  const roomNumber = String(req.query.room_number || access.homeroomRoom).trim();

  const { beYear, adYear, month } = parseMonthKey(monthKey);
  const normalizedMonthKey = `${beYear}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(adYear, month, 0).getDate();

  const calendarDays = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const dObj = new Date(adYear, month - 1, day);
    const dow = dObj.getDay(); // 0=Sun, 6=Sat
    const isoDate = `${adYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return {
      day,
      isoDate,
      dayOfWeek: dow,
      isWeekend: dow === 0 || dow === 6,
    };
  });

  const allActive = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && access.allowedGradeSet.has(s.grade_level)
  );
  const classMap = new Map<string, { grade_level: string; room_number: string; student_count: number }>();
  for (const s of allActive) {
    const k = `${s.grade_level}__${s.room_number}`;
    const cur = classMap.get(k) || {
      grade_level: s.grade_level,
      room_number: s.room_number,
      student_count: 0,
    };
    cur.student_count += 1;
    classMap.set(k, cur);
  }
  const gradeIdx = (g: string) => {
    const idx = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
    return idx === -1 ? 99 : idx;
  };
  const availableClasses = Array.from(classMap.values()).sort(
    (a, b) =>
      gradeIdx(a.grade_level) - gradeIdx(b.grade_level) ||
      a.room_number.localeCompare(b.room_number)
  );

  const students = allActive
    .filter((s) => s.grade_level === gradeLevel && s.room_number === roomNumber)
    .sort((a, b) => a.student_number - b.student_number);

  const allEntries = db.studentSavingEntries || [];
  const allCarryOverrides = db.studentSavingCarryOverrides || [];
  const dailyTotals: Record<number, number> = {};
  for (let d = 1; d <= daysInMonth; d++) dailyTotals[d] = 0;

  let classCarryForward = 0;
  let classMonthTotal = 0;
  let classCumulativeTotal = 0;

  const rows = students.map((stu) => {
    const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
    const { carryForward, hasExactOverride } = computeStudentCarryForward(
      stu.id,
      normalizedMonthKey,
      stuEntries,
      allCarryOverrides
    );
    let monthTotal = 0;
    let savingDaysCount = 0;
    const daily: Record<number, number> = {};

    for (const e of stuEntries) {
      if (e.month_key === normalizedMonthKey) {
        const dayPart = Number(e.date.slice(8, 10));
        if (dayPart >= 1 && dayPart <= daysInMonth) {
          daily[dayPart] = (daily[dayPart] || 0) + e.amount;
          dailyTotals[dayPart] = (dailyTotals[dayPart] || 0) + e.amount;
        }
        monthTotal += e.amount;
        if (e.amount > 0) savingDaysCount += 1;
      }
    }

    const cumulativeTotal = carryForward + monthTotal;
    classCarryForward += carryForward;
    classMonthTotal += monthTotal;
    classCumulativeTotal += cumulativeTotal;

    return {
      student_id: stu.id,
      student_number: stu.student_number,
      student_code: stu.student_code,
      full_name: stu.full_name,
      photo_url: stu.photo_url || '',
      carry_forward: Number(carryForward.toFixed(2)),
      has_carry_override: hasExactOverride,
      daily,
      month_total: Number(monthTotal.toFixed(2)),
      cumulative_total: Number(cumulativeTotal.toFixed(2)),
      saving_days_count: savingDaysCount,
    };
  });

  const topSavers = [...rows]
    .sort((a, b) => b.cumulative_total - a.cumulative_total)
    .slice(0, 3);

  // School-wide cumulative savings total across all active students (including carry-forward overrides)
  const schoolMonthTotal = allEntries
    .filter((e) => e.month_key === normalizedMonthKey)
    .reduce((acc, e) => acc + e.amount, 0);
  const schoolCumulativeTotal = allActive.reduce((sum, stu) => {
    const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
    const { carryForward } = computeStudentCarryForward(
      stu.id,
      normalizedMonthKey,
      stuEntries,
      allCarryOverrides
    );
    const mTot = stuEntries
      .filter((e) => e.month_key === normalizedMonthKey)
      .reduce((acc, e) => acc + e.amount, 0);
    return sum + carryForward + mTot;
  }, 0);

  const homeroomTeachers = getHomeroomTeachersForClass(db, gradeLevel, roomNumber);
  const confirmKey = `${gradeLevel}__${roomNumber}__${normalizedMonthKey}`;
  const monthConfirmation =
    (db.savingsMonthlyConfirmations || []).find((c) => c.key === confirmKey) || null;

  res.json({
    ok: true,
    accessScope: {
      isSuperAdmin: access.isSuperAdmin,
      isAdmin: access.isAdmin,
      homeroomGrade: access.homeroomGrade,
      homeroomRoom: access.homeroomRoom,
      homeroomLevelGroup: access.homeroomLevelGroup,
      homeroomLevelLabel: access.homeroomLevelLabel,
      allowedGrades: access.allowedGrades,
    },
    month_key: normalizedMonthKey,
    beYear,
    adYear,
    month,
    daysInMonth,
    calendarDays,
    grade_level: gradeLevel,
    room_number: roomNumber,
    homeroomTeachers,
    monthConfirmation,
    availableClasses,
    summary: {
      studentCount: students.length,
      classCarryForward: Number(classCarryForward.toFixed(2)),
      classMonthTotal: Number(classMonthTotal.toFixed(2)),
      classCumulativeTotal: Number(classCumulativeTotal.toFixed(2)),
      schoolMonthTotal: Number(schoolMonthTotal.toFixed(2)),
      schoolCumulativeTotal: Number(schoolCumulativeTotal.toFixed(2)),
    },
    dailyTotals,
    topSavers,
    rows,
  });
});

// ============================================================================
// 2. UPSERT SINGLE DAILY SAVING CELL (DEPOSIT OR WITHDRAW)
// ============================================================================
savingsRouter.post(
  '/entry',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const student_id = String(body.student_id || '').trim();
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const date = String(body.date || '').trim();
    const rawAmount = Number(body.amount);
    const tx_type = body.tx_type === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT';
    const note = String(body.note || '').trim();

    if (!student_id || !date || !Number.isFinite(rawAmount)) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุนักเรียน วันที่ และจำนวนเงินให้ถูกต้อง' });
      return;
    }

    const db = getDb();
    const access = resolveTeacherAccessScope(req, db);
    if (!access.isSuperAdmin && grade_level && !access.allowedGradeSet.has(grade_level)) {
      res.status(403).json({
        ok: false,
        error: `คุณไม่มีสิทธิ์บันทึกข้อมูลของชั้น ${grade_level} (อนุญาตเฉพาะช่วงชั้นที่รับผิดชอบ: ${access.allowedGrades.join(', ')})`,
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const list = [...(db.studentSavingEntries || [])];
    const idx = list.findIndex((e) => e.student_id === student_id && e.date === date);

    if (rawAmount === 0) {
      if (idx >= 0) list.splice(idx, 1);
      db.studentSavingEntries = list;
      saveDb(db);
      res.json({ ok: true, deleted: true });
      return;
    }

    const signedAmount =
      tx_type === 'WITHDRAW' ? -Math.abs(rawAmount) : Math.abs(rawAmount);

    const entity: StudentSavingEntryEntity = {
      id: idx >= 0 ? list[idx].id : `sav-${date}-${student_id}`,
      student_id,
      grade_level,
      room_number,
      date,
      month_key: dateToMonthKey(date),
      amount: Number(signedAmount.toFixed(2)),
      tx_type,
      note,
      recorded_by: req.authUser!.id,
      updated_at: nowIso,
    };

    if (idx >= 0) list[idx] = entity;
    else list.push(entity);

    db.studentSavingEntries = list;
    saveDb(db);

    res.json({ ok: true, item: entity });
  }
);

// ============================================================================
// 3. BATCH DAILY SAVINGS ENTRY FOR WHOLE CLASS (1-CLICK SAVE DAY)
// ============================================================================
savingsRouter.post(
  '/batch-day',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const date = String(body.date || '').trim();
    const records = (body.records || {}) as Record<string, number>;

    if (!grade_level || !date) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุระดับชั้นและวันที่' });
      return;
    }

    const db = getDb();
    const access = resolveTeacherAccessScope(req, db);
    if (!access.isSuperAdmin && !access.allowedGradeSet.has(grade_level)) {
      res.status(403).json({
        ok: false,
        error: `คุณไม่มีสิทธิ์บันทึกข้อมูลของชั้น ${grade_level} (อนุญาตเฉพาะช่วงชั้นที่รับผิดชอบ: ${access.allowedGrades.join(', ')})`,
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const month_key = dateToMonthKey(date);
    const list = [...(db.studentSavingEntries || [])];
    let savedCount = 0;

    for (const [student_id, val] of Object.entries(records)) {
      const amount = Number(val);
      if (!Number.isFinite(amount)) continue;
      const idx = list.findIndex((e) => e.student_id === student_id && e.date === date);
      if (amount === 0) {
        if (idx >= 0) list.splice(idx, 1);
        continue;
      }
      const entity: StudentSavingEntryEntity = {
        id: idx >= 0 ? list[idx].id : `sav-${date}-${student_id}`,
        student_id,
        grade_level,
        room_number,
        date,
        month_key,
        amount: Number(amount.toFixed(2)),
        tx_type: amount < 0 ? 'WITHDRAW' : 'DEPOSIT',
        note: 'ออมทรัพย์ประจำวัน',
        recorded_by: req.authUser!.id,
        updated_at: nowIso,
      };
      if (idx >= 0) list[idx] = entity;
      else list.push(entity);
      savedCount += 1;
    }

    db.studentSavingEntries = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'STUDENT_SAVINGS',
      'StudentSavingEntry',
      `บันทึกการออมเงินประจำวัน ชั้น ${grade_level}/${room_number} วันที่ ${date} (${savedCount} รายการ)`
    );

    res.json({ ok: true, savedCount });
  }
);

// ============================================================================
// 3.5 AI IMAGE ANALYSIS FOR MONTHLY/DAILY SAVINGS NOTEBOOK + BATCH MONTH SAVE
// ============================================================================
savingsRouter.post(
  '/ai-analyze-image',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const monthKey = String(body.month_key || '2569-12').trim();
    const gradeLevel = String(body.grade_level || 'ป.5').trim();
    const roomNumber = String(body.room_number || '1').trim();
    const defaultDay = Math.max(1, Math.min(31, Number(body.default_day) || 5));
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
      res.status(400).json({ ok: false, error: 'กรุณาอัปโหลดภาพถ่ายหน้าสมุดออมเงินหรือวางข้อความก่อนวิเคราะห์' });
      return;
    }

    const db = getDb();
    const students = (db.schoolMasterStudents || [])
      .filter(
        (s) =>
          s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
      )
      .sort((a, b) => a.student_number - b.student_number);

    const { adYear, month } = parseMonthKey(monthKey);
    const daysInMonth = new Date(adYear, month, 0).getDate();

    const result = await analyzeSavingsNotebookImage({
      imageBase64,
      mimeType,
      rawText,
      monthKey,
      gradeLevel,
      daysInMonth,
      defaultDay: Math.min(defaultDay, daysInMonth),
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

savingsRouter.post(
  '/batch-month',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const grade_level = String(body.grade_level || '').trim();
    const room_number = String(body.room_number || '1').trim();
    const month_key = String(body.month_key || '').trim();
    const entries = Array.isArray(body.entries) ? body.entries : [];

    if (!grade_level || !month_key) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุระดับชั้นและเดือนที่บันทึก' });
      return;
    }

    const db = getDb();
    const access = resolveTeacherAccessScope(req, db);
    if (!access.isSuperAdmin && !access.allowedGradeSet.has(grade_level)) {
      res.status(403).json({
        ok: false,
        error: `คุณไม่มีสิทธิ์บันทึกข้อมูลของชั้น ${grade_level}`,
      });
      return;
    }

    const { beYear, adYear, month } = parseMonthKey(month_key);
    const normMonthKey = `${beYear}-${String(month).padStart(2, '0')}`;
    const daysInMonth = new Date(adYear, month, 0).getDate();
    const nowIso = new Date().toISOString();
    const list = [...(db.studentSavingEntries || [])];
    const carryList = [...(db.studentSavingCarryOverrides || [])];
    const carryForwards = Array.isArray(body.carry_forwards) ? body.carry_forwards : [];
    let savedCount = 0;
    let carryUpdatedCount = 0;

    // 1) Upsert any teacher-edited brought-forward ("ยอดยกมา") balances for this month
    for (const rawCf of carryForwards) {
      const student_id = String(rawCf?.student_id || '').trim();
      if (!student_id) continue;
      const idx = carryList.findIndex(
        (c) => c.student_id === student_id && c.month_key === normMonthKey
      );
      if (rawCf.amount === null || rawCf.amount === undefined || rawCf.amount === '') {
        if (idx >= 0) {
          carryList.splice(idx, 1);
          carryUpdatedCount += 1;
        }
        continue;
      }
      const amt = Number(rawCf.amount);
      if (!Number.isFinite(amt)) continue;
      const entry: StudentSavingCarryOverrideEntity = {
        student_id,
        grade_level,
        room_number,
        month_key: normMonthKey,
        amount: Number(amt.toFixed(2)),
        updated_by: req.authUser!.fullName || req.authUser!.id,
        updated_at: nowIso,
      };
      if (idx >= 0) carryList[idx] = entry;
      else carryList.push(entry);
      carryUpdatedCount += 1;
    }

    // 2) Upsert all daily entries in the monthly grid
    for (const raw of entries) {
      const student_id = String(raw.student_id || '').trim();
      const day = Math.max(1, Math.min(daysInMonth, Math.round(Number(raw.day) || 1)));
      const amount = Number(raw.amount);
      if (!student_id || !Number.isFinite(amount)) continue;

      const date = `${adYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const idx = list.findIndex((e) => e.student_id === student_id && e.date === date);
      if (amount === 0) {
        if (idx >= 0) {
          list.splice(idx, 1);
          savedCount += 1;
        }
        continue;
      }
      const entity: StudentSavingEntryEntity = {
        id: idx >= 0 ? list[idx].id : `sav-${date}-${student_id}`,
        student_id,
        grade_level,
        room_number,
        date,
        month_key: normMonthKey,
        amount: Number(amount.toFixed(2)),
        tx_type: amount < 0 ? 'WITHDRAW' : 'DEPOSIT',
        note: String(raw.note || 'บันทึกตารางออมเงินรายเดือน').trim(),
        recorded_by: req.authUser!.id,
        updated_at: nowIso,
      };
      if (idx >= 0) list[idx] = entity;
      else list.push(entity);
      savedCount += 1;
    }

    db.studentSavingEntries = list;
    db.studentSavingCarryOverrides = carryList;

    // 3) Record monthly confirmation badge when teacher clicks "บันทึกยืนยันยอดประจำเดือน"
    let confirmation: SavingsMonthlyConfirmationEntity | null = null;
    if (body.mark_confirmed !== false) {
      const classStudents = (db.schoolMasterStudents || []).filter(
        (s) => s.status === 'ACTIVE' && s.grade_level === grade_level && s.room_number === room_number
      );
      let cCarry = 0;
      let cMonth = 0;
      for (const stu of classStudents) {
        const stuEntries = list.filter((e) => e.student_id === stu.id);
        const { carryForward } = computeStudentCarryForward(
          stu.id,
          normMonthKey,
          stuEntries,
          carryList
        );
        const mTot = stuEntries
          .filter((e) => e.month_key === normMonthKey)
          .reduce((acc, e) => acc + e.amount, 0);
        cCarry += carryForward;
        cMonth += mTot;
      }
      const confirmKey = `${grade_level}__${room_number}__${normMonthKey}`;
      const confList = [...(db.savingsMonthlyConfirmations || [])];
      const cIdx = confList.findIndex((c) => c.key === confirmKey);
      confirmation = {
        key: confirmKey,
        grade_level,
        room_number,
        month_key: normMonthKey,
        confirmed_by: req.authUser!.fullName || 'ครูประจำชั้น',
        confirmed_at: nowIso,
        class_carry_forward: Number(cCarry.toFixed(2)),
        class_month_total: Number(cMonth.toFixed(2)),
        class_cumulative_total: Number((cCarry + cMonth).toFixed(2)),
        note: String(body.confirm_note || '').trim(),
      };
      if (cIdx >= 0) confList[cIdx] = confirmation;
      else confList.push(confirmation);
      db.savingsMonthlyConfirmations = confList;
    }

    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'STUDENT_SAVINGS',
      'StudentSavingEntry',
      `บันทึกยืนยันยอดออมเงินรายเดือน ชั้น ${grade_level}/${room_number} (${normMonthKey}) รายวัน ${savedCount} ช่อง · ยอดยกมา ${carryUpdatedCount} คน`
    );

    res.json({
      ok: true,
      savedCount,
      carryUpdatedCount,
      month_key: normMonthKey,
      confirmation,
    });
  }
);

// ============================================================================
// 4. COLORFUL SAVINGS ANALYTICS DASHBOARD (DAILY, WEEKLY, TOP 3, HIGHEST/LOWEST,
//    PRATHOM vs MATTHAYOM & LEVEL-GROUP COMPARISON, LUCKY DRAW POOL)
// ============================================================================
savingsRouter.get('/dashboard', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const monthKey = String(req.query.month_key || '2569-12').trim();
  const requestedScope = String(req.query.scope || (access.isAdmin ? 'school' : 'level')) as
    | 'school'
    | 'division'
    | 'level'
    | 'class';
  const scope: 'school' | 'division' | 'level' | 'class' =
    !access.isAdmin && (requestedScope === 'school' || requestedScope === 'division')
      ? 'level'
      : requestedScope;

  const divisionKey = String(req.query.division || 'PRIMARY') as SchoolDivisionKey;
  const levelGroup = (
    access.isAdmin
      ? String(req.query.level_group || access.homeroomLevelGroup)
      : access.homeroomLevelGroup
  ) as LevelGroupKey;
  const rawGrade = String(req.query.grade_level || access.homeroomGrade).trim();
  const gradeLevel = access.allowedGradeSet.has(rawGrade) ? rawGrade : access.homeroomGrade;
  const roomNumber = String(req.query.room_number || access.homeroomRoom).trim();

  const { beYear, adYear, month } = parseMonthKey(monthKey);
  const normalizedMonthKey = `${beYear}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(adYear, month, 0).getDate();

  const allAllowedStudents = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && access.allowedGradeSet.has(s.grade_level)
  );

  let scopedStudents = allAllowedStudents;
  let scopeTitle = access.isAdmin
    ? 'ภาพรวมทั้งโรงเรียน (อ.3 – ม.3)'
    : `ช่วงชั้นที่รับผิดชอบ: ${access.homeroomLevelLabel}`;

  if (scope === 'class') {
    scopedStudents = allAllowedStudents.filter(
      (s) => s.grade_level === gradeLevel && s.room_number === roomNumber
    );
    scopeTitle = db.siteSettings?.show_room_number
      ? `ระดับชั้น ${gradeLevel}/${roomNumber}`
      : `ระดับชั้น ${gradeLevel}`;
  } else if (scope === 'level') {
    scopedStudents = allAllowedStudents.filter(
      (s) => gradeToLevelGroupKey(s.grade_level) === levelGroup
    );
    scopeTitle = `ช่วงชั้น: ${LEVEL_GROUP_META[levelGroup]?.labelTh || levelGroup}`;
  } else if (scope === 'division') {
    const div = SCHOOL_DIVISIONS.find((d) => d.key === divisionKey);
    scopedStudents = allAllowedStudents.filter(
      (s) => gradeToDivisionKey(s.grade_level) === divisionKey
    );
    scopeTitle = div?.labelTh || divisionKey;
  }

  const scopedIds = new Set(scopedStudents.map((s) => s.id));
  const allEntries = db.studentSavingEntries || [];
  const allCarryOverrides = db.studentSavingCarryOverrides || [];
  const scopedMonthEntries = allEntries.filter(
    (e) => scopedIds.has(e.student_id) && e.month_key === normalizedMonthKey
  );

  // Daily series (weekdays in month) & Weekly series (Weeks 1..5)
  const dayTotalMap = new Map<number, { amount: number; savers: Set<string> }>();
  const weekBuckets: Array<{ week: string; amount: number; count: number }> = [
    { week: 'สัปดาห์ที่ 1 (1–7)', amount: 0, count: 0 },
    { week: 'สัปดาห์ที่ 2 (8–14)', amount: 0, count: 0 },
    { week: 'สัปดาห์ที่ 3 (15–21)', amount: 0, count: 0 },
    { week: 'สัปดาห์ที่ 4 (22–28)', amount: 0, count: 0 },
    { week: 'สัปดาห์ที่ 5 (29–31)', amount: 0, count: 0 },
  ];

  for (const e of scopedMonthEntries) {
    const d = Number(e.date.slice(8, 10));
    if (d < 1 || d > daysInMonth) continue;
    const cur = dayTotalMap.get(d) || { amount: 0, savers: new Set<string>() };
    cur.amount += e.amount;
    if (e.amount > 0) cur.savers.add(e.student_id);
    dayTotalMap.set(d, cur);

    const wIdx = Math.min(4, Math.floor((d - 1) / 7));
    weekBuckets[wIdx].amount += e.amount;
    if (e.amount > 0) weekBuckets[wIdx].count += 1;
  }

  const dailySeries: Array<{ day: number; label: string; amount: number; savers: number }> = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(adYear, month - 1, d).getDay();
    if (dow === 0 || dow === 6) continue;
    const rec = dayTotalMap.get(d);
    dailySeries.push({
      day: d,
      label: `วันที่ ${d}`,
      amount: Number((rec?.amount || 0).toFixed(2)),
      savers: rec?.savers.size || 0,
    });
  }

  // Per-student rankings (month_total & cumulative_total + photo_url for Snake & Ladder Board!)
  const rankedStudents = scopedStudents
    .map((stu) => {
      const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
      const { carryForward } = computeStudentCarryForward(
        stu.id,
        normalizedMonthKey,
        stuEntries,
        allCarryOverrides
      );
      let monthTotal = 0;
      let savingDays = 0;
      for (const e of stuEntries) {
        if (e.month_key === normalizedMonthKey) {
          monthTotal += e.amount;
          if (e.amount > 0) savingDays += 1;
        }
      }
      return {
        student_id: stu.id,
        student_number: stu.student_number,
        student_code: stu.student_code,
        full_name: stu.full_name,
        photo_url: stu.photo_url || '',
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        carry_forward: Number(carryForward.toFixed(2)),
        month_total: Number(monthTotal.toFixed(2)),
        cumulative_total: Number((carryForward + monthTotal).toFixed(2)),
        saving_days: savingDays,
      };
    })
    .sort((a, b) => b.cumulative_total - a.cumulative_total || b.month_total - a.month_total);

  // Full selected-classroom ranking (ALL students in the chosen grade/room with real photos for Snake & Ladder Board!)
  const selectedClassStudents = allAllowedStudents
    .filter((s) => s.grade_level === gradeLevel && s.room_number === roomNumber)
    .map((stu) => {
      const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
      const { carryForward } = computeStudentCarryForward(
        stu.id,
        normalizedMonthKey,
        stuEntries,
        allCarryOverrides
      );
      let monthTotal = 0;
      let savingDays = 0;
      for (const e of stuEntries) {
        if (e.month_key === normalizedMonthKey) {
          monthTotal += e.amount;
          if (e.amount > 0) savingDays += 1;
        }
      }
      return {
        student_id: stu.id,
        student_number: stu.student_number,
        student_code: stu.student_code,
        full_name: stu.full_name,
        photo_url: stu.photo_url || '',
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        carry_forward: Number(carryForward.toFixed(2)),
        month_total: Number(monthTotal.toFixed(2)),
        cumulative_total: Number((carryForward + monthTotal).toFixed(2)),
        saving_days: savingDays,
      };
    })
    .sort(
      (a, b) =>
        b.cumulative_total - a.cumulative_total ||
        b.month_total - a.month_total ||
        a.student_number - b.student_number
    );

  const activeRanked = rankedStudents.filter((s) => s.month_total > 0 || s.cumulative_total > 0);
  const top3Savers = activeRanked.slice(0, 3);
  const highestSaver = activeRanked[0] || null;
  const lowestSaver =
    activeRanked.length > 0 ? activeRanked[activeRanked.length - 1] : null;
  const eligibleForDraw = activeRanked;

  // Division comparison (ปฐมวัย vs ประถมศึกษา ป.1–ป.6 vs มัธยมศึกษา ม.1–ม.3)
  const divisionComparison = SCHOOL_DIVISIONS.map((div) => {
    const stus = allAllowedStudents.filter((s) => div.grades.includes(s.grade_level));
    let mTotal = 0;
    let cTotal = 0;
    for (const stu of stus) {
      const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
      const { carryForward } = computeStudentCarryForward(
        stu.id,
        normalizedMonthKey,
        stuEntries,
        allCarryOverrides
      );
      const sm = stuEntries
        .filter((e) => e.month_key === normalizedMonthKey)
        .reduce((acc, e) => acc + e.amount, 0);
      mTotal += sm;
      cTotal += carryForward + sm;
    }
    return {
      key: div.key,
      labelTh: div.labelTh,
      student_count: stus.length,
      month_total: Number(mTotal.toFixed(2)),
      cumulative_total: Number(cTotal.toFixed(2)),
      avg_per_student: stus.length > 0 ? Number((mTotal / stus.length).toFixed(1)) : 0,
    };
  }).filter((d) => d.student_count > 0);

  // Grade comparison across allowed grades
  const gradeIdx = (g: string) => {
    const idx = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
    return idx === -1 ? 99 : idx;
  };
  const gradeSet = Array.from(new Set(allAllowedStudents.map((s) => s.grade_level))).sort(
    (a, b) => gradeIdx(a) - gradeIdx(b)
  );
  const gradeComparison = gradeSet.map((g) => {
    const stus = allAllowedStudents.filter((s) => s.grade_level === g);
    let mTotal = 0;
    let cTotal = 0;
    const activeSavers = new Set<string>();
    for (const stu of stus) {
      const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
      const { carryForward } = computeStudentCarryForward(
        stu.id,
        normalizedMonthKey,
        stuEntries,
        allCarryOverrides
      );
      let sm = 0;
      for (const e of stuEntries) {
        if (e.month_key === normalizedMonthKey) {
          sm += e.amount;
          if (e.amount > 0) activeSavers.add(stu.id);
        }
      }
      mTotal += sm;
      cTotal += carryForward + sm;
    }
    return {
      grade_level: g,
      division: gradeToDivisionKey(g),
      level_group: gradeToLevelGroupKey(g),
      student_count: stus.length,
      month_total: Number(mTotal.toFixed(2)),
      cumulative_total: Number(cTotal.toFixed(2)),
      participation_pct: stus.length > 0 ? Number(((activeSavers.size / stus.length) * 100).toFixed(1)) : 0,
    };
  });

  const totalMonthAmount = rankedStudents.reduce((a, s) => a + s.month_total, 0);
  const totalCumulativeAmount = rankedStudents.reduce((a, s) => a + s.cumulative_total, 0);

  // ============================================================================
  // 4B. MONTHLY TREND SERIES (เปรียบเทียบรายเดือนต่อเนื่องตั้งแต่ พ.ย. 2569)
  // ============================================================================
  const monthKeySet = new Set<string>(['2569-11', normalizedMonthKey]);
  for (const e of allEntries) {
    if (scopedIds.has(e.student_id) && /^\d{4}-\d{2}$/.test(e.month_key)) {
      monthKeySet.add(e.month_key);
    }
  }
  const sortedMonthKeys = Array.from(monthKeySet).sort();
  const monthlySeries = sortedMonthKeys.map((mk) => {
    const entriesInMk = allEntries.filter(
      (e) => scopedIds.has(e.student_id) && e.month_key === mk
    );
    const amount = entriesInMk.reduce((sum, e) => sum + e.amount, 0);
    const activeSet = new Set(entriesInMk.filter((e) => e.amount > 0).map((e) => e.student_id));
    return {
      month_key: mk,
      label: formatMonthShortTh(mk),
      amount: Number(amount.toFixed(2)),
      activeSavers: activeSet.size,
      avgPerStudent:
        scopedStudents.length > 0 ? Number((amount / scopedStudents.length).toFixed(1)) : 0,
    };
  });

  // ============================================================================
  // 4C. PER-LEVEL-GROUP LEADERBOARDS (แดชบอร์ดลำดับการฝากแยกในแต่ละช่วงชั้น)
  // ============================================================================
  const allowedLevelGroups = access.isSuperAdmin
    ? Object.values(LEVEL_GROUP_META)
    : [LEVEL_GROUP_META[access.homeroomLevelGroup]];

  const levelGroupLeaderboards = allowedLevelGroups.map((lg) => {
    const stus = allAllowedStudents.filter((s) => lg.grades.includes(s.grade_level));
    const list = stus
      .map((stu) => {
        const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
        const { carryForward: carry } = computeStudentCarryForward(
          stu.id,
          normalizedMonthKey,
          stuEntries,
          allCarryOverrides
        );
        let mTot = 0;
        let sDays = 0;
        for (const e of stuEntries) {
          if (e.month_key === normalizedMonthKey) {
            mTot += e.amount;
            if (e.amount > 0) sDays += 1;
          }
        }
        return {
          student_id: stu.id,
          student_number: stu.student_number,
          full_name: stu.full_name,
          photo_url: stu.photo_url || '',
          grade_level: stu.grade_level,
          room_number: stu.room_number,
          month_total: Number(mTot.toFixed(2)),
          cumulative_total: Number((carry + mTot).toFixed(2)),
          saving_days: sDays,
        };
      })
      .sort((a, b) => b.cumulative_total - a.cumulative_total || b.month_total - a.month_total);

    const groupMonthTotal = list.reduce((a, s) => a + s.month_total, 0);
    const groupCumTotal = list.reduce((a, s) => a + s.cumulative_total, 0);
    return {
      key: lg.key,
      labelTh: lg.labelTh,
      grades: lg.grades,
      student_count: stus.length,
      active_savers: list.filter((s) => s.month_total > 0).length,
      month_total: Number(groupMonthTotal.toFixed(2)),
      cumulative_total: Number(groupCumTotal.toFixed(2)),
      avg_per_student: stus.length > 0 ? Number((groupMonthTotal / stus.length).toFixed(1)) : 0,
      rankings: list,
    };
  });

  // ============================================================================
  // 4D. FINANCIAL ANOMALY AUDIT ENGINE & INDIVIDUAL STUDENT PROFILES
  //     (ออดิททางการเงินตรวจสอบขาดฝาก / ฝากเยอะผิดปกติ / ลดลงผิดปกติ / กระทบยอด)
  // ============================================================================
  const prevMk = prevMonthKeyOf(normalizedMonthKey);

  const gradeBaselineMap = new Map<
    string,
    {
      activeDays: number[];
      meanMonthly: number;
      stdMonthly: number;
      medianMonthly: number;
      meanSingle: number;
      stdSingle: number;
    }
  >();

  const scopedGradeKeys = Array.from(
    new Set(scopedStudents.map((s) => `${s.grade_level}__${s.room_number}`))
  );
  for (const gk of scopedGradeKeys) {
    const [g, r] = gk.split('__');
    const gStus = scopedStudents.filter((s) => s.grade_level === g && s.room_number === r);
    const gIds = new Set(gStus.map((s) => s.id));
    const gEntries = allEntries.filter(
      (e) => gIds.has(e.student_id) && e.month_key === normalizedMonthKey && e.amount > 0
    );
    const activeDays = Array.from(
      new Set(gEntries.map((e) => Number(e.date.slice(8, 10))).filter((d) => d >= 1 && d <= 31))
    ).sort((a, b) => a - b);

    const monthlyTotals = gStus.map((st) =>
      gEntries.filter((e) => e.student_id === st.id).reduce((sum, e) => sum + e.amount, 0)
    );
    const positiveSingleAmounts = gEntries.map((e) => e.amount);
    const meanMonthly = calcMean(monthlyTotals);
    const meanSingle = calcMean(positiveSingleAmounts);

    gradeBaselineMap.set(gk, {
      activeDays,
      meanMonthly,
      stdMonthly: calcStd(monthlyTotals, meanMonthly),
      medianMonthly: calcMedian(monthlyTotals),
      meanSingle,
      stdSingle: calcStd(positiveSingleAmounts, meanSingle),
    });
  }

  type AuditFlagType =
    | 'MISSING_ALL'
    | 'HIGH_SPIKE_OUTLIER'
    | 'LOW_FREQUENCY'
    | 'MOM_DROP'
    | 'NORMAL_CONSISTENT';
  type AuditSeverity = 'HIGH' | 'MEDIUM' | 'LOW' | 'OK';

  const anomalies: Array<{
    student_id: string;
    student_number: number;
    full_name: string;
    grade_level: string;
    room_number: string;
    level_group_label: string;
    flagType: AuditFlagType;
    severity: AuditSeverity;
    badgeTh: string;
    headline: string;
    detail: string;
    teacherAction: string;
    month_total: number;
    prev_month_total: number;
    max_single_deposit: number;
    class_avg_monthly: number;
    class_avg_single: number;
    zScore: number;
    ratioToClassAvg: number;
    saving_days: number;
    expected_days: number;
    consistency_pct: number;
  }> = [];

  const individualProfiles = scopedStudents
    .map((stu) => {
      const gk = `${stu.grade_level}__${stu.room_number}`;
      const base = gradeBaselineMap.get(gk) || {
        activeDays: [],
        meanMonthly: 0,
        stdMonthly: 0,
        medianMonthly: 0,
        meanSingle: 0,
        stdSingle: 0,
      };
      const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
      const { carryForward } = computeStudentCarryForward(
        stu.id,
        normalizedMonthKey,
        stuEntries,
        allCarryOverrides
      );
      let prevMonthTotal = 0;
      let monthTotal = 0;
      let maxSingleDeposit = 0;
      let maxSingleDay = 0;
      const dailyMap: Record<number, number> = {};
      const weekTotals = [0, 0, 0, 0, 0];
      const depositedDaySet = new Set<number>();
      const historyByMonth = new Map<string, number>();

      for (const e of stuEntries) {
        historyByMonth.set(e.month_key, (historyByMonth.get(e.month_key) || 0) + e.amount);
        if (e.month_key === prevMk) prevMonthTotal += e.amount;
        if (e.month_key === normalizedMonthKey) {
          const d = Number(e.date.slice(8, 10));
          if (d >= 1 && d <= daysInMonth) {
            dailyMap[d] = (dailyMap[d] || 0) + e.amount;
            const wIdx = Math.min(4, Math.floor((d - 1) / 7));
            weekTotals[wIdx] += e.amount;
            if (e.amount > 0) {
              depositedDaySet.add(d);
              if (e.amount > maxSingleDeposit) {
                maxSingleDeposit = e.amount;
                maxSingleDay = d;
              }
            }
          }
          monthTotal += e.amount;
        }
      }

      const expectedDays = Math.max(1, base.activeDays.length);
      const savingDays = depositedDaySet.size;
      const consistencyPct =
        base.activeDays.length > 0
          ? Math.min(100, Math.round((savingDays / base.activeDays.length) * 100))
          : 0;
      const avgPerDepositDay = savingDays > 0 ? monthTotal / savingDays : 0;
      const zScoreMonthly =
        base.stdMonthly > 0 ? (monthTotal - base.meanMonthly) / base.stdMonthly : 0;
      const zScoreSingle =
        base.stdSingle > 0 && maxSingleDeposit > 0
          ? (maxSingleDeposit - base.meanSingle) / base.stdSingle
          : 0;
      const ratioSingle = base.meanSingle > 0 ? maxSingleDeposit / base.meanSingle : 0;
      const ratioMonthly = base.meanMonthly > 0 ? monthTotal / base.meanMonthly : 0;
      const momChangePct =
        prevMonthTotal > 0
          ? Math.round(((monthTotal - prevMonthTotal) / prevMonthTotal) * 100)
          : monthTotal > 0
          ? 100
          : 0;

      const flags: Array<{
        flagType: AuditFlagType;
        severity: AuditSeverity;
        badgeTh: string;
        headline: string;
        detail: string;
        teacherAction: string;
        zScore: number;
        ratio: number;
      }> = [];

      if (base.activeDays.length > 0 && monthTotal === 0) {
        flags.push({
          flagType: 'MISSING_ALL',
          severity: 'HIGH',
          badgeTh: 'ขาดฝากตลอดเดือน',
          headline: `ยังไม่มีการฝากเงินเลย (0 จาก ${base.activeDays.length} วันรับฝาก)`,
          detail:
            prevMonthTotal > 0
              ? `เดือนก่อนฝาก ${prevMonthTotal.toLocaleString('th-TH')} บาท แต่เดือนนี้ยังไม่มียอดฝากเลย`
              : `ยังไม่มียอดฝากในเดือนนี้ (ค่าเฉลี่ยห้อง ${base.meanMonthly.toFixed(1)} บาท)`,
          teacherAction:
            'ครูประจำชั้นควรพูดคุยให้กำลังใจแบบเป็นกันเอง สอบถามเหตุผล/ภาระค่าใช้จ่ายครอบครัว และตรวจว่านักเรียนขาดเรียนหรือไม่',
          zScore: Number(zScoreMonthly.toFixed(2)),
          ratio: 0,
        });
      }

      if (
        maxSingleDeposit > 0 &&
        (ratioSingle >= 2.0 || zScoreSingle >= 1.5 || (ratioMonthly >= 2.0 && zScoreMonthly >= 1.5))
      ) {
        flags.push({
          flagType: 'HIGH_SPIKE_OUTLIER',
          severity: ratioSingle >= 3.0 || zScoreSingle >= 2.2 ? 'HIGH' : 'MEDIUM',
          badgeTh: 'ฝากสูงผิดปกติ (Outlier)',
          headline: `ฝากสูงสุด ${maxSingleDeposit.toLocaleString('th-TH')} ฿ (วันที่ ${maxSingleDay}) สูงกว่าค่าเฉลี่ย ${ratioSingle.toFixed(1)} เท่า`,
          detail: `ยอดฝากรายวันเฉลี่ยห้อง ${base.meanSingle.toFixed(1)} ฿ · ยอดรวมเดือนนี้ ${monthTotal.toLocaleString('th-TH')} ฿ (Z-score = ${Math.max(zScoreSingle, zScoreMonthly).toFixed(2)})`,
          teacherAction:
            'ตรวจกระทบยอดใบรับฝาก/เงินสดในมือ (ป้องกันการคีย์ตัวเลขผิด เช่น 5→50) และสอบถามที่มาของเงินออม (เช่น ผู้ปกครองฝากสะสม/เงินรางวัล)',
          zScore: Number(Math.max(zScoreSingle, zScoreMonthly).toFixed(2)),
          ratio: Number(ratioSingle.toFixed(2)),
        });
      }

      if (monthTotal > 0 && base.activeDays.length >= 3 && consistencyPct < 50) {
        flags.push({
          flagType: 'LOW_FREQUENCY',
          severity: 'MEDIUM',
          badgeTh: 'ขาดฝากบ่อย',
          headline: `ฝากเพียง ${savingDays} จาก ${base.activeDays.length} วันรับฝาก (${consistencyPct}%)`,
          detail: `ขาดฝาก ${base.activeDays.length - savingDays} วันในเดือนนี้ (ยอดเดือนนี้ ${monthTotal.toLocaleString('th-TH')} ฿)`,
          teacherAction:
            'ชวนตั้งเป้าหมายออมเล็กน้อยแต่สม่ำเสมอ (เช่น วันละ 2–5 บาท) เพื่อสร้างวินัยการออม',
          zScore: Number(zScoreMonthly.toFixed(2)),
          ratio: Number(ratioMonthly.toFixed(2)),
        });
      }

      if (prevMonthTotal >= 15 && monthTotal > 0 && momChangePct <= -55) {
        flags.push({
          flagType: 'MOM_DROP',
          severity: 'LOW',
          badgeTh: 'ยอดลดลงเทียบเดือนก่อน',
          headline: `ยอดฝากลดลง ${Math.abs(momChangePct)}% เทียบเดือนก่อน`,
          detail: `เดือนก่อน ${prevMonthTotal.toLocaleString('th-TH')} ฿ → เดือนนี้ ${monthTotal.toLocaleString('th-TH')} ฿ (อาจอยู่ระหว่างต้นเดือน)`,
          teacherAction: 'ติดตามต่อเนื่องจนครบสัปดาห์ที่ 4 เพื่อเทียบแนวโน้มปลายเดือน',
          zScore: Number(zScoreMonthly.toFixed(2)),
          ratio: Number((monthTotal / prevMonthTotal).toFixed(2)),
        });
      }

      const primaryFlag = flags[0] || {
        flagType: 'NORMAL_CONSISTENT' as AuditFlagType,
        severity: 'OK' as AuditSeverity,
        badgeTh: 'ออมปกติสม่ำเสมอ',
        headline: `ฝาก ${savingDays}/${base.activeDays.length || 1} วัน (${consistencyPct}%) อยู่ในเกณฑ์ปกติ`,
        detail: `เฉลี่ยวันละ ${avgPerDepositDay.toFixed(1)} ฿ (ค่าเฉลี่ยห้อง ${base.meanSingle.toFixed(1)} ฿)`,
        teacherAction: 'ชมเชยและส่งเสริมให้รักษาวินัยการออมอย่างต่อเนื่อง (มีสิทธิ์ร่วมจับรางวัลประจำเดือน)',
        zScore: Number(zScoreMonthly.toFixed(2)),
        ratio: Number(ratioMonthly.toFixed(2)),
      };

      const lgKey = gradeToLevelGroupKey(stu.grade_level);
      const lgLabel = LEVEL_GROUP_META[lgKey]?.labelTh || lgKey;

      for (const fl of flags) {
        anomalies.push({
          student_id: stu.id,
          student_number: stu.student_number,
          full_name: stu.full_name,
          grade_level: stu.grade_level,
          room_number: stu.room_number,
          level_group_label: lgLabel,
          flagType: fl.flagType,
          severity: fl.severity,
          badgeTh: fl.badgeTh,
          headline: fl.headline,
          detail: fl.detail,
          teacherAction: fl.teacherAction,
          month_total: Number(monthTotal.toFixed(2)),
          prev_month_total: Number(prevMonthTotal.toFixed(2)),
          max_single_deposit: Number(maxSingleDeposit.toFixed(2)),
          class_avg_monthly: Number(base.meanMonthly.toFixed(1)),
          class_avg_single: Number(base.meanSingle.toFixed(1)),
          zScore: fl.zScore,
          ratioToClassAvg: fl.ratio,
          saving_days: savingDays,
          expected_days: base.activeDays.length,
          consistency_pct: consistencyPct,
        });
      }

      const studentDailySeries = Array.from({ length: daysInMonth }, (_, i) => {
        const d = i + 1;
        return { day: d, label: `${d}`, amount: Number((dailyMap[d] || 0).toFixed(2)) };
      });

      const studentWeeklySeries = [
        { week: 'สัปดาห์ 1', amount: Number(weekTotals[0].toFixed(2)) },
        { week: 'สัปดาห์ 2', amount: Number(weekTotals[1].toFixed(2)) },
        { week: 'สัปดาห์ 3', amount: Number(weekTotals[2].toFixed(2)) },
        { week: 'สัปดาห์ 4', amount: Number(weekTotals[3].toFixed(2)) },
        { week: 'สัปดาห์ 5', amount: Number(weekTotals[4].toFixed(2)) },
      ];

      const studentMonthlySeries = sortedMonthKeys.map((mk) => ({
        month_key: mk,
        label: formatMonthShortTh(mk),
        amount: Number((historyByMonth.get(mk) || 0).toFixed(2)),
      }));

      return {
        student_id: stu.id,
        student_number: stu.student_number,
        student_code: stu.student_code,
        full_name: stu.full_name,
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        level_group_label: lgLabel,
        carry_forward: Number(carryForward.toFixed(2)),
        prev_month_total: Number(prevMonthTotal.toFixed(2)),
        month_total: Number(monthTotal.toFixed(2)),
        cumulative_total: Number((carryForward + monthTotal).toFixed(2)),
        saving_days: savingDays,
        expected_days: expectedDays,
        consistency_pct: consistencyPct,
        max_single_deposit: Number(maxSingleDeposit.toFixed(2)),
        avg_per_deposit_day: Number(avgPerDepositDay.toFixed(1)),
        class_avg_monthly: Number(base.meanMonthly.toFixed(1)),
        class_avg_single: Number(base.meanSingle.toFixed(1)),
        mom_change_pct: momChangePct,
        z_score: primaryFlag.zScore,
        auditFlag: primaryFlag.flagType,
        auditSeverity: primaryFlag.severity,
        auditBadge: primaryFlag.badgeTh,
        auditHeadline: primaryFlag.headline,
        auditDetail: primaryFlag.detail,
        teacherAction: primaryFlag.teacherAction,
        allFlags: flags.map((f) => ({
          flagType: f.flagType,
          severity: f.severity,
          badgeTh: f.badgeTh,
          headline: f.headline,
        })),
        dailySeries: studentDailySeries,
        weeklySeries: studentWeeklySeries,
        monthlySeries: studentMonthlySeries,
      };
    })
    .sort(
      (a, b) =>
        gradeIdx(a.grade_level) - gradeIdx(b.grade_level) || a.student_number - b.student_number
    );

  const severityOrder: Record<AuditSeverity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2, OK: 3 };
  anomalies.sort(
    (a, b) =>
      severityOrder[a.severity] - severityOrder[b.severity] ||
      Math.abs(b.zScore) - Math.abs(a.zScore)
  );

  const sumByDays = Number(
    Array.from(dayTotalMap.values())
      .reduce((acc, v) => acc + v.amount, 0)
      .toFixed(2)
  );
  const sumByStudents = Number(totalMonthAmount.toFixed(2));
  const variance = Number((sumByStudents - sumByDays).toFixed(2));

  const scopedMonthlyValues = individualProfiles.map((p) => p.month_total);
  const scopedMeanMonthly = calcMean(scopedMonthlyValues);
  const scopedSingleValues = scopedMonthEntries.filter((e) => e.amount > 0).map((e) => e.amount);
  const scopedMeanSingle = calcMean(scopedSingleValues);

  const homeroomTeachers = getHomeroomTeachersForClass(db, gradeLevel, roomNumber);
  const allHomeroomAssignments = (db.classHomeroomAssignments || []).filter((a) =>
    access.allowedGradeSet.has(a.grade_level)
  );

  // ============================================================================
  // 4E. SPIDER WEB (RADAR CHART) COHORT & PROBLEM COMPARISON (0–100 NORMALIZED)
  // ============================================================================
  const maxMonthVal = Math.max(1, ...individualProfiles.map((p) => p.month_total));
  const sortedByMonth = [...individualProfiles].sort((a, b) => b.month_total - a.month_total);
  const highCutoff = Math.max(1, Math.ceil(sortedByMonth.length * 0.35));
  const highGroup = sortedByMonth.slice(0, highCutoff);
  const lowRiskGroup = individualProfiles.filter(
    (p) =>
      p.auditFlag === 'MISSING_ALL' ||
      p.auditFlag === 'LOW_FREQUENCY' ||
      p.month_total < scopedMeanMonthly * 0.7
  );
  const safeLowGroup = lowRiskGroup.length > 0 ? lowRiskGroup : sortedByMonth.slice(-highCutoff);

  const cohortScores = (grp: typeof individualProfiles) => {
    if (grp.length === 0) {
      return {
        consistency: 0,
        volume: 0,
        participation: 0,
        stability: 0,
        growth: 0,
        auditHealth: 0,
      };
    }
    const consistency = Math.round(calcMean(grp.map((p) => p.consistency_pct)));
    const volume = Math.round(
      Math.min(100, (calcMean(grp.map((p) => p.month_total)) / maxMonthVal) * 100)
    );
    const participation = Math.round(
      (grp.filter((p) => p.month_total > 0).length / grp.length) * 100
    );
    const avgAbsZ = calcMean(grp.map((p) => Math.min(3, Math.abs(p.z_score))));
    const stability = Math.round(Math.max(15, 100 - avgAbsZ * 28));
    const avgMom = calcMean(grp.map((p) => Math.max(-100, Math.min(100, p.mom_change_pct))));
    const growth = Math.round(Math.max(10, Math.min(100, 50 + avgMom * 0.5)));
    const auditHealth = Math.round(
      (grp.filter((p) => p.auditFlag === 'NORMAL_CONSISTENT').length / grp.length) * 100
    );
    return { consistency, volume, participation, stability, growth, auditHealth };
  };

  const sHigh = cohortScores(highGroup);
  const sAll = cohortScores(individualProfiles);
  const sLow = cohortScores(safeLowGroup);

  const spiderCohortAxes = [
    { axis: 'ความสม่ำเสมอ', highGroup: sHigh.consistency, averageAll: sAll.consistency, lowRiskGroup: sLow.consistency },
    { axis: 'ระดับยอดฝาก', highGroup: sHigh.volume, averageAll: sAll.volume, lowRiskGroup: sLow.volume },
    { axis: 'การมีส่วนร่วม', highGroup: sHigh.participation, averageAll: sAll.participation, lowRiskGroup: sLow.participation },
    { axis: 'ความเสถียร/ไร้ผันผวน', highGroup: sHigh.stability, averageAll: sAll.stability, lowRiskGroup: sLow.stability },
    { axis: 'แนวโน้มเติบโต', highGroup: sHigh.growth, averageAll: sAll.growth, lowRiskGroup: sLow.growth },
    { axis: 'ปลอดปัญหาออดิท', highGroup: sHigh.auditHealth, averageAll: sAll.auditHealth, lowRiskGroup: sLow.auditHealth },
  ];

  const totalStuDenom = Math.max(1, individualProfiles.length);
  const missingAllAnom = anomalies.filter((a) => a.flagType === 'MISSING_ALL');
  const highSpikeAnom = anomalies.filter((a) => a.flagType === 'HIGH_SPIKE_OUTLIER');
  const lowFreqAnom = anomalies.filter((a) => a.flagType === 'LOW_FREQUENCY');
  const momDropAnom = anomalies.filter((a) => a.flagType === 'MOM_DROP');
  const missingAllCnt = missingAllAnom.length;
  const highSpikeCnt = highSpikeAnom.length;
  const lowFreqCnt = lowFreqAnom.length;
  const momDropCnt = momDropAnom.length;
  const normalCnt = individualProfiles.filter((p) => p.auditFlag === 'NORMAL_CONSISTENT').length;

  const toSpiderStu = (p: (typeof individualProfiles)[number], note?: string) => ({
    student_id: p.student_id,
    student_number: p.student_number,
    full_name: p.full_name,
    grade_level: p.grade_level,
    room_number: p.room_number,
    month_total: p.month_total,
    consistency_pct: p.consistency_pct,
    metric_label: note || `${p.month_total.toLocaleString('th-TH')} บาท (สม่ำเสมอ ${p.consistency_pct}%)`,
  });

  const profileById = new Map(individualProfiles.map((p) => [p.student_id, p]));
  const pickAnomStudents = (list: typeof anomalies) => {
    const seen = new Set<string>();
    const out: ReturnType<typeof toSpiderStu>[] = [];
    for (const a of list) {
      if (seen.has(a.student_id)) continue;
      seen.add(a.student_id);
      const p = profileById.get(a.student_id);
      if (p) out.push(toSpiderStu(p, a.headline || `${p.month_total.toLocaleString('th-TH')} บาท`));
    }
    return out;
  };

  const highGroupStudents = highGroup.map((p) => toSpiderStu(p));
  const lowRiskGroupStudents = safeLowGroup.map((p) => toSpiderStu(p));
  const topGapStudents = [
    ...sortedByMonth.slice(0, 5).map((p) => toSpiderStu(p, `ฝากสูงสุด: ${p.month_total.toLocaleString('th-TH')} บ.`)),
    ...sortedByMonth.slice(-5).map((p) => toSpiderStu(p, `ฝากต่ำสุด: ${p.month_total.toLocaleString('th-TH')} บ.`)),
  ];

  const spiderProblemAxes = [
    {
      key: 'missing_all',
      axis: 'ขาดฝากทั้งเดือน',
      severityPct: Math.min(100, Math.round((missingAllCnt / totalStuDenom) * 100 * 2.5)),
      count: missingAllCnt,
      students: pickAnomStudents(missingAllAnom),
    },
    {
      key: 'high_spike',
      axis: 'ฝากสูงผิดปกติ (Outlier)',
      severityPct: Math.min(100, Math.round((highSpikeCnt / totalStuDenom) * 100 * 2.2)),
      count: highSpikeCnt,
      students: pickAnomStudents(highSpikeAnom),
    },
    {
      key: 'low_freq',
      axis: 'ขาดฝากบ่อย (<50%)',
      severityPct: Math.min(100, Math.round((lowFreqCnt / totalStuDenom) * 100 * 2.5)),
      count: lowFreqCnt,
      students: pickAnomStudents(lowFreqAnom),
    },
    {
      key: 'mom_drop',
      axis: 'ยอดลดลงเทียบเดือนก่อน',
      severityPct: Math.min(100, Math.round((momDropCnt / totalStuDenom) * 100 * 2.5)),
      count: momDropCnt,
      students: pickAnomStudents(momDropAnom),
    },
    {
      key: 'gap_spread',
      axis: 'ความต่างสูง-ต่ำ',
      severityPct: Math.min(100, scopedMeanMonthly > 0 ? Math.round((calcStd(scopedMonthlyValues, scopedMeanMonthly) / scopedMeanMonthly) * 70) : 0),
      count: sortedByMonth.length,
      students: topGapStudents,
    },
    {
      key: 'watch_individual',
      axis: 'ต้องติดตามรายบุคคล',
      severityPct: Math.min(100, Math.round((new Set(anomalies.map((a) => a.student_id)).size / totalStuDenom) * 100)),
      count: new Set(anomalies.map((a) => a.student_id)).size,
      students: pickAnomStudents(anomalies),
    },
  ];

  const participationRatePct =
    scopedStudents.length > 0
      ? Number(((individualProfiles.filter((p) => p.month_total > 0).length / scopedStudents.length) * 100).toFixed(1))
      : 0;

  // Auto-synthesized strengths for Book Cover & Infographic
  const autoStrengths: string[] = [
    `อัตราการมีส่วนร่วมออมเงิน ${participationRatePct}% (${individualProfiles.filter((p) => p.month_total > 0).length} จาก ${scopedStudents.length} คน)`,
    Math.abs(variance) < 0.01
      ? `ผ่านการตรวจออดิทกระทบยอดบัญชีลงตัว 100% (ยอดรายคน = ยอดรายวัน = ${sumByStudents.toLocaleString('th-TH')} บาท)`
      : `ตรวจพบผลต่างกระทบยอด ${variance.toLocaleString('th-TH')} บาท (อยู่ระหว่างตรวจสอบ)`,
    `ยอดเงินออมสะสมสุทธิรวม ${Number(totalCumulativeAmount.toFixed(0)).toLocaleString('th-TH')} บาท (เฉลี่ย ${scopedStudents.length > 0 ? (sumByStudents / scopedStudents.length).toFixed(1) : '0'} บาท/คน/เดือน)`,
    `นักเรียนออมเงินปกติสม่ำเสมอ ${normalCnt} คน · ระบบเฝ้าระวังและดูแลรายบุคคลครบทั้ง ${anomalies.length} จุดแจ้งเตือน`,
  ];

  res.json({
    ok: true,
    accessScope: {
      isSuperAdmin: access.isSuperAdmin,
      isAdmin: access.isAdmin,
      homeroomGrade: access.homeroomGrade,
      homeroomRoom: access.homeroomRoom,
      homeroomLevelGroup: access.homeroomLevelGroup,
      homeroomLevelLabel: access.homeroomLevelLabel,
      allowedGrades: access.allowedGrades,
    },
    scope,
    scopeTitle,
    month_key: normalizedMonthKey,
    homeroomTeachers,
    homeroomAssignments: allHomeroomAssignments,
    divisions: SCHOOL_DIVISIONS,
    levelGroups: allowedLevelGroups,
    summary: {
      studentCount: scopedStudents.length,
      activeSaversCount: eligibleForDraw.length,
      participationPct: participationRatePct,
      monthTotal: sumByStudents,
      cumulativeTotal: Number(totalCumulativeAmount.toFixed(2)),
      avgPerStudent:
        scopedStudents.length > 0
          ? Number((sumByStudents / scopedStudents.length).toFixed(1))
          : 0,
    },
    autoStrengths,
    spiderWebAnalysis: {
      highGroupCount: highGroup.length,
      lowRiskGroupCount: safeLowGroup.length,
      highGroupStudents,
      lowRiskGroupStudents,
      cohortAxes: spiderCohortAxes,
      problemAxes: spiderProblemAxes,
    },
    archivesCount: (db.savingsReportArchives || []).length,
    dailySeries,
    weeklySeries: weekBuckets,
    monthlySeries,
    top3Savers,
    highestSaver,
    lowestSaver,
    rankedStudents,
    selectedClassStudents,
    levelGroupLeaderboards,
    individualProfiles,
    financialAudit: {
      reconciliation: {
        sumByStudents,
        sumByDays,
        variance,
        isBalanced: Math.abs(variance) < 0.01,
      },
      stats: {
        meanMonthly: Number(scopedMeanMonthly.toFixed(1)),
        stdMonthly: Number(calcStd(scopedMonthlyValues, scopedMeanMonthly).toFixed(1)),
        medianMonthly: Number(calcMedian(scopedMonthlyValues).toFixed(1)),
        meanSingleDeposit: Number(scopedMeanSingle.toFixed(1)),
        stdSingleDeposit: Number(calcStd(scopedSingleValues, scopedMeanSingle).toFixed(1)),
        totalFlagged: new Set(anomalies.map((a) => a.student_id)).size,
        missingAllCount: anomalies.filter((a) => a.flagType === 'MISSING_ALL').length,
        highSpikeCount: anomalies.filter((a) => a.flagType === 'HIGH_SPIKE_OUTLIER').length,
        lowFreqCount: anomalies.filter((a) => a.flagType === 'LOW_FREQUENCY').length,
        momDropCount: anomalies.filter((a) => a.flagType === 'MOM_DROP').length,
        normalCount: individualProfiles.filter((p) => p.auditFlag === 'NORMAL_CONSISTENT').length,
      },
      anomalies,
    },
    eligibleForDraw,
    divisionComparison,
    gradeComparison,
  });
});

// ============================================================================
// 5. MULTI-TEACHER HOMEROOM ASSIGNMENTS PER CLASS (รองรับครูประจำชั้นหลายคน/ชั้น)
// ============================================================================
savingsRouter.get('/homerooms', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const items = (db.classHomeroomAssignments || []).filter((a) =>
    access.allowedGradeSet.has(a.grade_level)
  );
  res.json({
    ok: true,
    isSuperAdmin: access.isSuperAdmin,
    allowedGrades: access.allowedGrades,
    items,
  });
});

savingsRouter.put('/homerooms', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const b = req.body || {};
  const grade_level = String(b.grade_level || '').trim();
  const room_number = String(b.room_number || '1').trim();
  const rawTeachers = Array.isArray(b.teachers) ? b.teachers : [];

  if (!grade_level) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุระดับชั้น' });
    return;
  }
  if (!access.isSuperAdmin && !access.allowedGradeSet.has(grade_level)) {
    res.status(403).json({
      ok: false,
      error: `สงวนสิทธิ์เฉพาะ Super Admin หรือครูประจำช่วงชั้น ${grade_level} เท่านั้น`,
    });
    return;
  }

  const normalizedTeachers: ClassHomeroomTeacherEntry[] = rawTeachers
    .map((t: Record<string, unknown>, idx: number) => ({
      id: String(t.id || `hrt-${grade_level}-${Date.now().toString(36)}-${idx}`),
      fullName: String(t.fullName || '').trim(),
      position: String(t.position || 'ครูประจำชั้น').trim() || 'ครูประจำชั้น',
      isPrimary: idx === 0 || Boolean(t.isPrimary),
      userId: t.userId ? String(t.userId) : undefined,
    }))
    .slice(0, 5);

  if (normalizedTeachers.length === 0) {
    normalizedTeachers.push({
      id: `hrt-${grade_level}-1`,
      fullName: '',
      position: 'ครูประจำชั้น',
      isPrimary: true,
    });
  }

  const nowIso = new Date().toISOString();
  const list: ClassHomeroomAssignmentEntity[] = [...(db.classHomeroomAssignments || [])];
  const idx = list.findIndex(
    (a) => a.grade_level === grade_level && a.room_number === room_number
  );
  const entry: ClassHomeroomAssignmentEntity = {
    grade_level,
    room_number,
    teachers: normalizedTeachers,
    updated_at: nowIso,
  };
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);

  db.classHomeroomAssignments = list;
  saveDb(db);

  logAudit(
    req.authUser!,
    'UPDATE',
    'CLASSROOM_ADMIN',
    'ClassHomeroomAssignment',
    `อัปเดตรายชื่อครูประจำชั้น ${grade_level}/${room_number} (${normalizedTeachers.filter((t) => t.fullName).length} ท่าน)`
  );

  res.json({ ok: true, item: entry });
});

// ============================================================================
// 6. MULTI-MONTH BOUND BOOK DATA (รูปเล่มรวมหลายเดือนตามช่วงเทอม/เดือนที่เลือก)
// ============================================================================
function listMonthKeysBetween(startMk: string, endMk: string, maxMonths = 12): string[] {
  const s = parseMonthKey(startMk);
  const e = parseMonthKey(endMk);
  let y = s.beYear;
  let m = s.month;
  const out: string[] = [];
  while ((y < e.beYear || (y === e.beYear && m <= e.month)) && out.length < maxMonths) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out.length > 0 ? out : [`${s.beYear}-${String(s.month).padStart(2, '0')}`];
}

savingsRouter.get('/book-data', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const rawGrade = String(req.query.grade_level || access.homeroomGrade).trim();
  const gradeLevel = access.allowedGradeSet.has(rawGrade) ? rawGrade : access.homeroomGrade;
  const roomNumber = String(req.query.room_number || '1').trim();
  const startMonth = String(req.query.start_month || '2569-11').trim();
  const endMonth = String(req.query.end_month || '2570-03').trim();

  const monthKeys = listMonthKeysBetween(startMonth, endMonth, 12);
  const students = (db.schoolMasterStudents || [])
    .filter((s) => s.status === 'ACTIVE' && s.grade_level === gradeLevel)
    .sort((a, b) => a.student_number - b.student_number);

  const allEntries = db.studentSavingEntries || [];
  const allCarryOverrides = db.studentSavingCarryOverrides || [];
  let grandRangeDeposit = 0;

  const months = monthKeys.map((mk) => {
    const { beYear, adYear, month } = parseMonthKey(mk);
    const daysInMonth = new Date(adYear, month, 0).getDate();
    let monthClassTotal = 0;
    let monthCarryTotal = 0;
    const rows = students.map((stu) => {
      const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
      const { carryForward: carry } = computeStudentCarryForward(
        stu.id,
        mk,
        stuEntries,
        allCarryOverrides
      );
      let mTotal = 0;
      let savingDays = 0;
      const daily: Record<number, number> = {};
      for (const e of stuEntries) {
        if (e.month_key === mk) {
          const d = Number(e.date.slice(8, 10));
          if (d >= 1 && d <= daysInMonth) daily[d] = (daily[d] || 0) + e.amount;
          mTotal += e.amount;
          if (e.amount > 0) savingDays += 1;
        }
      }
      monthCarryTotal += carry;
      monthClassTotal += mTotal;
      return {
        student_id: stu.id,
        student_number: stu.student_number,
        student_code: stu.student_code,
        full_name: stu.full_name,
        carry_forward: Number(carry.toFixed(2)),
        daily,
        month_total: Number(mTotal.toFixed(2)),
        cumulative_total: Number((carry + mTotal).toFixed(2)),
        saving_days_count: savingDays,
      };
    });
    grandRangeDeposit += monthClassTotal;
    return {
      month_key: mk,
      beYear,
      month,
      daysInMonth,
      classCarryForward: Number(monthCarryTotal.toFixed(2)),
      classMonthTotal: Number(monthClassTotal.toFixed(2)),
      classCumulativeTotal: Number((monthCarryTotal + monthClassTotal).toFixed(2)),
      rows,
    };
  });

  const lastMonthCum = months[months.length - 1]?.classCumulativeTotal || 0;
  const activeSaversInRange = new Set(
    allEntries
      .filter(
        (e) =>
          students.some((s) => s.id === e.student_id) &&
          monthKeys.includes(e.month_key) &&
          e.amount > 0
      )
      .map((e) => e.student_id)
  ).size;

  const homeroomTeachers = getHomeroomTeachersForClass(db, gradeLevel, roomNumber);

  res.json({
    ok: true,
    grade_level: gradeLevel,
    start_month: monthKeys[0],
    end_month: monthKeys[monthKeys.length - 1],
    monthCount: monthKeys.length,
    studentCount: students.length,
    activeSaversInRange,
    participationPct:
      students.length > 0 ? Number(((activeSaversInRange / students.length) * 100).toFixed(1)) : 0,
    grandRangeDeposit: Number(grandRangeDeposit.toFixed(2)),
    cumulativeEndTotal: Number(lastMonthCum.toFixed(2)),
    homeroomTeachers,
    months,
  });
});

// ============================================================================
// 7. SAVED REPORT ARCHIVES DB + PUBLIC QR/SOCIAL INFOGRAPHIC SHARE
// ============================================================================
savingsRouter.get('/archives', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const all = db.savingsReportArchives || [];
  const items = access.isSuperAdmin
    ? all
    : all.filter(
        (a) =>
          a.grade_level === 'ALL' ||
          access.allowedGradeSet.has(a.grade_level) ||
          a.created_by === req.authUser?.fullName
      );
  res.json({ ok: true, items });
});

savingsRouter.post('/archives', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const b = req.body || {};
  const list = db.savingsReportArchives || [];
  const seq = String(list.length + 1).padStart(3, '0');
  const shareToken = `sav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const entry: SavingsReportArchiveEntity = {
    id: `sar-${Date.now().toString(36)}`,
    share_token: shareToken,
    report_code: String(b.report_code || `หค.ออม.${seq}/2569`),
    report_kind: b.report_kind || 'INFOGRAPHIC_PORTRAIT_A4_P',
    title_th: String(b.title_th || 'รายงานสรุปการออมทรัพย์นักเรียน โรงเรียนบ้านหาดเค็ด'),
    grade_level: String(b.grade_level || 'ALL'),
    start_month_key: String(b.start_month_key || '2569-11'),
    end_month_key: String(b.end_month_key || '2569-12'),
    term_range_label: String(b.term_range_label || 'ภาคเรียนที่ 2 ปีการศึกษา 2569'),
    cover_config: b.cover_config || {
      theme: 'emerald_school',
      titleTh: 'สมุดบันทึกการออมทรัพย์นักเรียน',
      subtitleTh: 'โครงการธนาคารโรงเรียน · ส่งเสริมวินัยทางการเงิน',
      academicYearLabel: 'ปีการศึกษา 2569',
      showAutoStrengths: true,
      showKpiBadges: true,
      advisorNote: '',
    },
    summary_snapshot: b.summary_snapshot || {
      schoolName: 'โรงเรียนบ้านหาดเค็ด',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      scopeTitle: 'ภาพรวมทั้งโรงเรียน',
      totalStudents: 74,
      activeSavers: 0,
      participationPct: 0,
      totalDeposit: 0,
      cumulativeTotal: 0,
      avgPerStudent: 0,
      isBalanced: true,
      missingAllCount: 0,
      highSpikeCount: 0,
      lowFreqCount: 0,
      autoStrengths: [],
      top3: [],
      levelComparison: [],
      spiderAxes: [],
    },
    created_by: req.authUser?.fullName || 'ครูประจำชั้น',
    created_at: new Date().toISOString(),
  };

  db.savingsReportArchives = [entry, ...list].slice(0, 100);
  saveDb(db);

  logAudit(
    req.authUser!,
    'CREATE',
    'STUDENT_SAVINGS',
    'SavingsReportArchive',
    `บันทึกรีพอร์ต/รูปเล่มการออมเงินลงฐานข้อมูล: ${entry.report_code} (${entry.report_kind})`,
    entry.id
  );

  res.status(201).json({ ok: true, item: entry });
});

savingsRouter.delete('/archives/:id', authenticateJwt, (req, res) => {
  const db = getDb();
  db.savingsReportArchives = (db.savingsReportArchives || []).filter(
    (a) => a.id !== req.params.id
  );
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});

// Public endpoint (NO LOGIN required — opened via QR Code / LINE / Facebook share!)
savingsRouter.get('/public-infographic/:shareToken', (req, res) => {
  const db = getDb();
  const found = (db.savingsReportArchives || []).find(
    (a) => a.share_token === req.params.shareToken
  );
  if (!found) {
    res.status(404).json({ ok: false, error: 'ไม่พบรายงานอินโฟกราฟิกตามลิงก์หรือ QR Code นี้' });
    return;
  }
  res.json({ ok: true, item: found });
});
