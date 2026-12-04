import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import type { StudentSavingEntryEntity } from '../types/storeTypes.js';

export const savingsRouter = Router();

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

// ============================================================================
// 1. GET MONTHLY SAVINGS SHEET (1 MONTH GRID FOR CLASS + CARRY FORWARD)
// ============================================================================
savingsRouter.get('/monthly', authenticateJwt, (req, res) => {
  const db = getDb();
  const monthKey = String(req.query.month_key || '2569-12').trim();
  const gradeLevel = String(req.query.grade_level || 'ม.1').trim();
  const roomNumber = String(req.query.room_number || '1').trim();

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

  const allActive = (db.schoolMasterStudents || []).filter((s) => s.status === 'ACTIVE');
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
  const dailyTotals: Record<number, number> = {};
  for (let d = 1; d <= daysInMonth; d++) dailyTotals[d] = 0;

  let classCarryForward = 0;
  let classMonthTotal = 0;
  let classCumulativeTotal = 0;

  const rows = students.map((stu) => {
    const stuEntries = allEntries.filter((e) => e.student_id === stu.id);
    let carryForward = 0;
    let monthTotal = 0;
    let savingDaysCount = 0;
    const daily: Record<number, number> = {};

    for (const e of stuEntries) {
      if (e.month_key < normalizedMonthKey) {
        carryForward += e.amount;
      } else if (e.month_key === normalizedMonthKey) {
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
      carry_forward: Number(carryForward.toFixed(2)),
      daily,
      month_total: Number(monthTotal.toFixed(2)),
      cumulative_total: Number(cumulativeTotal.toFixed(2)),
      saving_days_count: savingDaysCount,
    };
  });

  const topSavers = [...rows]
    .sort((a, b) => b.cumulative_total - a.cumulative_total)
    .slice(0, 3);

  // School-wide cumulative savings total across all students
  const schoolCumulativeTotal = allEntries
    .filter((e) => e.month_key <= normalizedMonthKey)
    .reduce((acc, e) => acc + e.amount, 0);
  const schoolMonthTotal = allEntries
    .filter((e) => e.month_key === normalizedMonthKey)
    .reduce((acc, e) => acc + e.amount, 0);

  res.json({
    ok: true,
    month_key: normalizedMonthKey,
    beYear,
    adYear,
    month,
    daysInMonth,
    calendarDays,
    grade_level: gradeLevel,
    room_number: roomNumber,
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
