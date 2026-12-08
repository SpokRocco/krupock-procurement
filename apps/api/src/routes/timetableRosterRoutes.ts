import { Router } from 'express';
import {
  normalizeThaiStudentLine,
  UpsertMasterStudentSchema,
  UpsertTimetableSlotSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import {
  PERIOD_TIME_SLOTS,
  SCHOOL_GRADE_LEVELS,
  splitThaiFullName,
} from '../store/timetableRosterDefaults.js';
import { computeAcademicDocCompletion } from '../store/pp5Defaults.js';
import { resolveObecIndicatorsForSubject } from '../store/curriculumReportDefaults.js';
import type {
  AcademicDocumentEntity,
  PlatformDatabase,
  SchoolMasterStudentEntity,
  TeacherTimetableSlotEntity,
  TimetableColorKey,
} from '../types/storeTypes.js';

export const timetableRosterRouter = Router();

function buildPp5FromTimetableSlot(
  db: PlatformDatabase,
  slot: TeacherTimetableSlotEntity,
  teacherFullName: string,
  teacherUserId: string
): AcademicDocumentEntity {
  const cfg = db.academicSchoolConfig;
  const nowIso = new Date().toISOString();

  // Pull active master roster students for this slot's grade_level + room_number
  const classStudents = (db.schoolMasterStudents || [])
    .filter(
      (s) =>
        s.status === 'ACTIVE' &&
        s.grade_level === slot.grade_level &&
        s.room_number === slot.room_number
    )
    .sort((a, b) => a.student_number - b.student_number);

  const isPrimary = slot.grade_level.startsWith('ป.') || slot.grade_level.startsWith('อ.');
  const matchedCur = (db.schoolCurriculumSubjects || []).find(
    (c) =>
      c.is_active &&
      c.grade_level === slot.grade_level &&
      ((slot.subject_code &&
        c.subject_code.replace(/\s+/g, '').toLowerCase() ===
          slot.subject_code.replace(/\s+/g, '').toLowerCase()) ||
        c.subject_name.trim() === slot.subject_name.trim())
  );
  const totalHours = matchedCur?.hours_per_semester || (isPrimary ? 40 : 20);
  const credits = matchedCur?.credits ?? (isPrimary ? 1 : 0.5);
  const subjectKind = matchedCur?.subject_kind || 'CORE';

  // Auto-populate authentic OBEC indicators (ว 4.1 การออกแบบและเทคโนโลยี / ว 4.2 วิทยาการคำนวณ ป.1–ม.3)
  const obecSeeds = resolveObecIndicatorsForSubject(
    slot.grade_level,
    slot.subject_code,
    slot.subject_name,
    matchedCur
  );
  const indicators = obecSeeds && obecSeeds.length > 0
    ? obecSeeds.map((seed, idx) => ({
        id: `ind${idx + 1}`,
        orderNo: idx + 1,
        code: seed.code,
        description: seed.description,
        maxScore: seed.maxScore,
      }))
    : [
        {
          id: 'ind1',
          orderNo: 1,
          code: `${slot.subject_code || 'ตชว.'} ข้อ 1`,
          description: 'ความรู้ความเข้าใจและหลักการสำคัญตามตัวชี้วัด',
          maxScore: 30,
        },
        {
          id: 'ind2',
          orderNo: 2,
          code: `${slot.subject_code || 'ตชว.'} ข้อ 2`,
          description: 'ทักษะกระบวนการปฏิบัติ ชิ้นงาน และการประยุกต์ใช้',
          maxScore: 30,
        },
      ];
  const emptyIndScores: Record<string, number> = {};
  indicators.forEach((ind) => {
    emptyIndScores[ind.id] = 0;
  });

  const doc: AcademicDocumentEntity = {
    id: `adoc-tt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    doc_type: slot.grade_level.startsWith('อ.') ? 'OB1_DEV' : 'PP5_SUBJECT',
    title_th: `ปพ.5 ${slot.subject_name} ${slot.grade_level} ภาค ${slot.semester}/${slot.academic_year}`,
    school_name: cfg?.school_name || db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    affiliation:
      cfg?.affiliation ||
      db.settings.affiliation ||
      'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year: slot.academic_year || cfg?.academic_year || '2569',
    semester: slot.semester || cfg?.semester || '2',
    grade_level: slot.grade_level,
    room_number: slot.room_number || '1',
    subject_code: slot.subject_code,
    subject_name: slot.subject_name,
    learning_area: matchedCur?.learning_area || slot.learning_area || 'วิทยาศาสตร์และเทคโนโลยี',
    subject_kind: subjectKind,
    credits,
    total_hours: totalHours,
    teacher_name: teacherFullName,
    head_dept_name: '',
    registrar_name: cfg?.registrar_name || '',
    academic_head_name: cfg?.academic_head_name || '',
    director_name: cfg?.director_name || db.settings.directorName || '',
    eval_period_mode: isPrimary ? 'YEARLY' : 'SEMESTER',
    rounding_policy: 'NO_ROUND',
    score_ratio: { formative: 60, midterm: 20, final: 20, passIndicatorPct: 50 },
    indicators,
    students: classStudents.map((ms, idx) => ({
      id: `stu-${ms.id}`,
      no: ms.student_number || idx + 1,
      studentCode: ms.student_code,
      fullName: ms.full_name,
      attendedHours: 0,
      indicatorScores: { ...emptyIndScores },
      formativeScore: 0,
      midtermScore: 0,
      finalScore: 0,
      specialStatus: '',
      retest1: '',
      retest2: '',
      finalAfterRetest: '',
      traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
      rtwLevel: 3,
      note: '',
    })),
    attendance_sessions: [],
    extra_config: { sourceTimetableSlotId: slot.id },
    completion_pct: 0,
    status: 'DRAFT',
    share_token: null,
    share_enabled: false,
    share_default_mode: 'FULL_PP5',
    share_views: 0,
    share_logs: [],
    created_by: teacherUserId,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const comp = computeAcademicDocCompletion(doc);
  doc.completion_pct = comp.pct;
  return doc;
}

// ============================================================================
// 1. SCHOOL-WIDE MASTER STUDENT ROSTER (อ.2 - ป.6 - ม.3)
// ============================================================================

timetableRosterRouter.get('/students', authenticateJwt, (req, res) => {
  const db = getDb();
  const grade = String(req.query.grade_level || 'ALL').trim();
  const room = String(req.query.room_number || 'ALL').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  const all = [...(db.schoolMasterStudents || [])];
  const gradeCountsMap = new Map<string, { grade_level: string; room_number: string; count: number }>();
  for (const s of all) {
    if (s.status !== 'ACTIVE') continue;
    const key = `${s.grade_level}/${s.room_number}`;
    const cur = gradeCountsMap.get(key) || {
      grade_level: s.grade_level,
      room_number: s.room_number,
      count: 0,
    };
    cur.count += 1;
    gradeCountsMap.set(key, cur);
  }

  let items = all;
  if (grade && grade !== 'ALL') {
    items = items.filter((s) => s.grade_level === grade);
  }
  if (room && room !== 'ALL') {
    items = items.filter((s) => s.room_number === room);
  }
  if (q) {
    items = items.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        s.guardian_name.toLowerCase().includes(q)
    );
  }

  const gradeIdx = (g: string) => {
    const idx = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
    return idx === -1 ? 99 : idx;
  };

  items.sort(
    (a, b) =>
      gradeIdx(a.grade_level) - gradeIdx(b.grade_level) ||
      a.room_number.localeCompare(b.room_number) ||
      a.student_number - b.student_number
  );

  const gradeSummary = Array.from(gradeCountsMap.values()).sort(
    (a, b) =>
      gradeIdx(a.grade_level) - gradeIdx(b.grade_level) ||
      a.room_number.localeCompare(b.room_number)
  );

  res.json({
    ok: true,
    totalCount: all.filter((s) => s.status === 'ACTIVE').length,
    gradeLevels: SCHOOL_GRADE_LEVELS,
    gradeSummary,
    items,
  });
});

timetableRosterRouter.post(
  '/students',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const raw = req.body || {};
    const parsedName = splitThaiFullName(
      raw.full_name || `${raw.prefix || ''}${raw.first_name || ''} ${raw.last_name || ''}`
    );

    const parsed = UpsertMasterStudentSchema.safeParse({
      ...raw,
      prefix: raw.prefix || parsedName.prefix,
      first_name: raw.first_name || parsedName.firstName,
      last_name: raw.last_name ?? parsedName.lastName,
      full_name: parsedName.fullName,
      gender: raw.gender || parsedName.gender,
    });

    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลนักเรียนไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const list = db.schoolMasterStudents || [];
    const sameRoomCount = list.filter(
      (s) => s.grade_level === parsed.data.grade_level && s.room_number === parsed.data.room_number
    ).length;

    const nowIso = new Date().toISOString();
    const fullName =
      parsed.data.full_name?.trim() ||
      `${parsed.data.prefix}${parsed.data.first_name}${
        parsed.data.last_name ? ` ${parsed.data.last_name}` : ''
      }`;

    const entity: SchoolMasterStudentEntity = {
      id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      student_code: parsed.data.student_code.trim(),
      prefix: parsed.data.prefix,
      first_name: parsed.data.first_name.trim(),
      last_name: parsed.data.last_name.trim(),
      full_name: fullName,
      gender: parsed.data.gender,
      grade_level: parsed.data.grade_level,
      room_number: parsed.data.room_number,
      student_number: raw.student_number ? Number(raw.student_number) : sameRoomCount + 1,
      academic_year: parsed.data.academic_year || db.academicSchoolConfig?.academic_year || '2569',
      status: parsed.data.status,
      guardian_name: parsed.data.guardian_name.trim(),
      guardian_phone: parsed.data.guardian_phone.trim(),
      note: parsed.data.note.trim(),
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.schoolMasterStudents = [...list, entity];
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'MASTER_ROSTER',
      'SchoolMasterStudent',
      `เพิ่มนักเรียน ${entity.full_name} ชั้น ${entity.grade_level}/${entity.room_number}`,
      entity.id
    );

    res.status(201).json({ ok: true, item: entity });
  }
);

/**
 * Bulk Import entire class OR multi-grade school CSV into School Master Roster!
 * Body: {
 *   grade_level: 'ม.1',
 *   room_number: '1',
 *   mode: 'append' | 'replace_class',
 *   rawText: '2717 ด.ช.ธนกร มาอินทร์\n...' OR 'ม.1,1,1,2717,เด็กชายธนกร มาอินทร์\n...'
 * }
 */
timetableRosterRouter.post(
  '/students/bulk-import',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const defaultGrade = String(req.body?.grade_level || 'ม.1').trim();
    const defaultRoom = String(req.body?.room_number || '1').trim();
    const mode = req.body?.mode === 'replace_class' ? 'replace_class' : 'append';
    const rawText = String(req.body?.rawText || '').trim();

    if (!rawText) {
      res.status(400).json({ ok: false, error: 'กรุณาวางรายชื่อนักเรียนหรืออัปโหลดไฟล์ CSV' });
      return;
    }

    const db = getDb();
    let list = [...(db.schoolMasterStudents || [])];
    if (mode === 'replace_class') {
      list = list.filter(
        (s) => !(s.grade_level === defaultGrade && s.room_number === defaultRoom)
      );
    }

    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('ชั้น,') && !l.startsWith('grade'));

    const nowIso = new Date().toISOString();
    const year = db.academicSchoolConfig?.academic_year || '2569';
    let addedCount = 0;
    let updatedCount = 0;

    for (const line of lines) {
      let grade = defaultGrade;
      let room = defaultRoom;
      let stuNo = 0;
      let studentCode = '';
      let rawName = '';

      if (line.includes(',') || line.includes('\t')) {
        const cols = line.split(/[,\t]/).map((c) => c.trim().replace(/^"|"$/g, ''));
        if (cols.length >= 5) {
          // Format: ชั้น, ห้อง, เลขที่, เลขประจำตัว, ชื่อ-สกุล
          grade = cols[0] || defaultGrade;
          room = cols[1] || defaultRoom;
          stuNo = Number(cols[2]) || 0;
          studentCode = cols[3] || '';
          rawName = cols[4] || '';
        } else if (cols.length === 4) {
          // Format: ชั้น, ห้อง, เลขประจำตัว, ชื่อ-สกุล
          grade = cols[0] || defaultGrade;
          room = cols[1] || defaultRoom;
          studentCode = cols[2] || '';
          rawName = cols[3] || '';
        } else if (cols.length === 3) {
          // Format: เลขที่, เลขประจำตัว, ชื่อ-สกุล
          stuNo = Number(cols[0]) || 0;
          studentCode = cols[1] || '';
          rawName = cols[2] || '';
        } else if (cols.length === 2) {
          // Format: เลขประจำตัว, ชื่อ-สกุล
          studentCode = cols[0] || '';
          rawName = cols[1] || '';
        }
      } else {
        const parsedLine = normalizeThaiStudentLine(line);
        studentCode = parsedLine.studentCode;
        rawName = parsedLine.fullName;
      }

      if (!rawName) continue;
      const split = splitThaiFullName(rawName);

      // Deduplicate by student_code (if provided) or full_name inside same grade/room
      const existingIdx = list.findIndex(
        (s) =>
          (studentCode && s.student_code === studentCode) ||
          (s.grade_level === grade && s.room_number === room && s.full_name === split.fullName)
      );

      if (existingIdx >= 0) {
        list[existingIdx] = {
          ...list[existingIdx],
          student_code: studentCode || list[existingIdx].student_code,
          prefix: split.prefix,
          first_name: split.firstName,
          last_name: split.lastName,
          full_name: split.fullName,
          gender: split.gender,
          grade_level: grade,
          room_number: room,
          student_number: stuNo > 0 ? stuNo : list[existingIdx].student_number,
          updated_at: nowIso,
        };
        updatedCount += 1;
      } else {
        const roomMax = list
          .filter((s) => s.grade_level === grade && s.room_number === room)
          .reduce((m, s) => Math.max(m, s.student_number), 0);
        list.push({
          id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          student_code: studentCode,
          prefix: split.prefix,
          first_name: split.firstName,
          last_name: split.lastName,
          full_name: split.fullName,
          gender: split.gender,
          grade_level: grade,
          room_number: room,
          student_number: stuNo > 0 ? stuNo : roomMax + 1,
          academic_year: year,
          status: 'ACTIVE',
          guardian_name: '',
          guardian_phone: '',
          note: '',
          created_at: nowIso,
          updated_at: nowIso,
        });
        addedCount += 1;
      }
    }

    db.schoolMasterStudents = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'MASTER_ROSTER',
      'SchoolMasterStudent',
      `นำเข้ารายชื่อนักเรียน (เพิ่มใหม่ ${addedCount} คน, อัปเดต ${updatedCount} คน)`,
      `${defaultGrade}/${defaultRoom}`
    );

    res.status(201).json({
      ok: true,
      addedCount,
      updatedCount,
      totalInSchool: list.filter((s) => s.status === 'ACTIVE').length,
    });
  }
);

timetableRosterRouter.post(
  '/students/renumber',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const grade = String(req.body?.grade_level || '').trim();
    const room = String(req.body?.room_number || '1').trim();
    if (!grade) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุระดับชั้น' });
      return;
    }
    const db = getDb();
    const target = (db.schoolMasterStudents || [])
      .filter((s) => s.grade_level === grade && s.room_number === room && s.status === 'ACTIVE')
      .sort((a, b) => a.student_number - b.student_number || a.student_code.localeCompare(b.student_code));
    target.forEach((s, idx) => {
      s.student_number = idx + 1;
      s.updated_at = new Date().toISOString();
    });
    saveDb(db);
    res.json({ ok: true, count: target.length });
  }
);

timetableRosterRouter.put(
  '/students/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.schoolMasterStudents || [];
    const idx = list.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลนักเรียน' });
      return;
    }

    const cur = list[idx];
    const body = req.body || {};
    const prefix = body.prefix !== undefined ? String(body.prefix) : cur.prefix;
    const first_name = body.first_name !== undefined ? String(body.first_name).trim() : cur.first_name;
    const last_name = body.last_name !== undefined ? String(body.last_name).trim() : cur.last_name;
    const full_name =
      body.full_name !== undefined
        ? splitThaiFullName(String(body.full_name)).fullName
        : `${prefix}${first_name}${last_name ? ` ${last_name}` : ''}`;

    const updated: SchoolMasterStudentEntity = {
      ...cur,
      student_code: body.student_code !== undefined ? String(body.student_code).trim() : cur.student_code,
      prefix,
      first_name,
      last_name,
      full_name,
      gender: body.gender === 'F' || body.gender === 'M' ? body.gender : cur.gender,
      grade_level: body.grade_level !== undefined ? String(body.grade_level).trim() : cur.grade_level,
      room_number: body.room_number !== undefined ? String(body.room_number).trim() : cur.room_number,
      student_number:
        body.student_number !== undefined ? Number(body.student_number) || cur.student_number : cur.student_number,
      status:
        body.status === 'ACTIVE' || body.status === 'TRANSFERRED' || body.status === 'GRADUATED'
          ? body.status
          : cur.status,
      guardian_name: body.guardian_name !== undefined ? String(body.guardian_name).trim() : cur.guardian_name,
      guardian_phone: body.guardian_phone !== undefined ? String(body.guardian_phone).trim() : cur.guardian_phone,
      note: body.note !== undefined ? String(body.note).trim() : cur.note,
      updated_at: new Date().toISOString(),
    };

    list[idx] = updated;
    db.schoolMasterStudents = list;
    saveDb(db);
    res.json({ ok: true, item: updated });
  }
);

timetableRosterRouter.delete(
  '/students/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'delete'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.schoolMasterStudents || [];
    const target = list.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลนักเรียน' });
      return;
    }
    db.schoolMasterStudents = list.filter((s) => s.id !== req.params.id);
    saveDb(db);
    logAudit(
      req.authUser!,
      'DELETE',
      'MASTER_ROSTER',
      'SchoolMasterStudent',
      `ลบนักเรียน ${target.full_name} (${target.grade_level}/${target.room_number})`,
      target.id
    );
    res.json({ ok: true, deletedId: target.id });
  }
);

// ============================================================================
// 2. COLORFUL TEACHER TIMETABLE & INSTANT ปพ.5 / ATTENDANCE LINKING
// ============================================================================

timetableRosterRouter.get('/timetable', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const requestedTeacherId = String(req.query.teacher_user_id || req.authUser!.id);
  const year = String(req.query.academic_year || '');
  const semester = String(req.query.semester || '');

  // If teacher has no slots yet, show only their own slots (empty ready to add) unless SUPER_ADMIN picks a teacher
  let slots = (db.teacherTimetableSlots || []).filter(
    (s) => s.teacher_user_id === requestedTeacherId
  );
  if (year) slots = slots.filter((s) => s.academic_year === year);
  if (semester) slots = slots.filter((s) => s.semester === semester);

  slots.sort((a, b) => a.day_of_week - b.day_of_week || a.period_no - b.period_no);

  const enriched = slots.map((slot) => {
    const linkedDoc = slot.linked_academic_doc_id
      ? (db.academicDocuments || []).find((d) => d.id === slot.linked_academic_doc_id)
      : null;
    const rosterCount = (db.schoolMasterStudents || []).filter(
      (s) =>
        s.status === 'ACTIVE' &&
        s.grade_level === slot.grade_level &&
        s.room_number === slot.room_number
    ).length;

    return {
      ...slot,
      roster_student_count: rosterCount,
      linked_doc_summary: linkedDoc
        ? {
            id: linkedDoc.id,
            title_th: linkedDoc.title_th,
            student_count: linkedDoc.students.length,
            attendance_sessions_count: linkedDoc.attendance_sessions.length,
            completion_pct: linkedDoc.completion_pct,
          }
        : null,
    };
  });

  const teachers = db.users
    .filter((u) => u.isActive && u.role !== 'VIEWER_STUDENT')
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      position: u.position,
      role: u.role,
    }));

  res.json({
    ok: true,
    teacherUserId: requestedTeacherId,
    periods: PERIOD_TIME_SLOTS,
    teachers,
    items: enriched,
  });
});

timetableRosterRouter.post(
  '/timetable',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpsertTimetableSlotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลตารางสอนไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const teacherId =
      req.authUser!.effectiveRole === 'SUPER_ADMIN' && parsed.data.teacher_user_id
        ? parsed.data.teacher_user_id
        : req.authUser!.id;
    const period = parsed.data.period_no as 1 | 2 | 3 | 4 | 5 | 6 | 7;
    const canSpan2 = period !== 3 && period !== 7;
    const periodSpan: 1 | 2 = parsed.data.period_span === 2 && canSpan2 ? 2 : 1;
    const startTimes = PERIOD_TIME_SLOTS[period];
    const endPeriod = (periodSpan === 2 ? period + 1 : period) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
    const endTimes = PERIOD_TIME_SLOTS[endPeriod];
    const nowIso = new Date().toISOString();

    const slot: TeacherTimetableSlotEntity = {
      id: `tt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      teacher_user_id: teacherId,
      academic_year: parsed.data.academic_year || db.academicSchoolConfig?.academic_year || '2569',
      semester: parsed.data.semester || db.academicSchoolConfig?.semester || '2',
      day_of_week: parsed.data.day_of_week as 1 | 2 | 3 | 4 | 5,
      period_no: period,
      period_span: periodSpan,
      start_time: parsed.data.start_time || startTimes.start,
      end_time: parsed.data.end_time || endTimes.end,
      subject_code: parsed.data.subject_code.trim(),
      subject_name: parsed.data.subject_name.trim(),
      learning_area: parsed.data.learning_area,
      grade_level: parsed.data.grade_level,
      room_number: parsed.data.room_number || '1',
      classroom_location: parsed.data.classroom_location.trim(),
      color_key: parsed.data.color_key as TimetableColorKey,
      linked_academic_doc_id: parsed.data.linked_academic_doc_id || null,
      note: parsed.data.note.trim(),
      created_at: nowIso,
      updated_at: nowIso,
    };

    // If autoCreatePp5 is requested and no doc is linked, auto-create linked ปพ.5 populated with master roster!
    let createdDoc: AcademicDocumentEntity | null = null;
    if (parsed.data.autoCreatePp5 && !slot.linked_academic_doc_id) {
      createdDoc = buildPp5FromTimetableSlot(db, slot, req.authUser!.fullName, teacherId);
      db.academicDocuments = [createdDoc, ...(db.academicDocuments || [])];
      slot.linked_academic_doc_id = createdDoc.id;
    }

    // Replace existing slot if exact same teacher + day + covered period, and shrink any overlapping previous 2-hour slot
    const existing = db.teacherTimetableSlots || [];
    const coveredPeriods = new Set<number>(periodSpan === 2 ? [period, period + 1] : [period]);
    const filtered = existing
      .filter(
        (s) =>
          !(
            s.teacher_user_id === slot.teacher_user_id &&
            s.day_of_week === slot.day_of_week &&
            coveredPeriods.has(s.period_no)
          )
      )
      .map((s) => {
        if (
          s.teacher_user_id === slot.teacher_user_id &&
          s.day_of_week === slot.day_of_week &&
          (s.period_span || 1) === 2 &&
          coveredPeriods.has(s.period_no + 1)
        ) {
          const singleT = PERIOD_TIME_SLOTS[s.period_no];
          return { ...s, period_span: 1 as const, end_time: singleT.end, updated_at: nowIso };
        }
        return s;
      });
    db.teacherTimetableSlots = [...filtered, slot];
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'TIMETABLE',
      'TeacherTimetableSlot',
      `เพิ่มคาบสอน ${slot.subject_name} (${slot.grade_level}/${slot.room_number}) วัน ${slot.day_of_week} คาบ ${slot.period_no}`,
      slot.id
    );

    res.status(201).json({ ok: true, item: slot, linkedDoc: createdDoc });
  }
);

timetableRosterRouter.put(
  '/timetable/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpsertTimetableSlotSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลอัปเดตคาบสอนไม่ถูกต้อง',
      });
      return;
    }
    const db = getDb();
    const list = db.teacherTimetableSlots || [];
    const idx = list.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบคาบสอนที่ระบุ' });
      return;
    }

    const cur = list[idx];
    const nextDay = (parsed.data.day_of_week || cur.day_of_week) as 1 | 2 | 3 | 4 | 5;
    const nextPeriod = (parsed.data.period_no || cur.period_no) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
    const rawSpan = parsed.data.period_span ?? cur.period_span ?? 1;
    const canSpan2 = nextPeriod !== 3 && nextPeriod !== 7;
    const nextSpan: 1 | 2 = rawSpan === 2 && canSpan2 ? 2 : 1;
    const startTimes = PERIOD_TIME_SLOTS[nextPeriod];
    const endPeriod = (nextSpan === 2 ? nextPeriod + 1 : nextPeriod) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
    const endTimes = PERIOD_TIME_SLOTS[endPeriod];
    const nowIso = new Date().toISOString();

    const updated: TeacherTimetableSlotEntity = {
      ...cur,
      ...parsed.data,
      day_of_week: nextDay,
      period_no: nextPeriod,
      period_span: nextSpan,
      start_time: parsed.data.start_time || startTimes.start,
      end_time: parsed.data.end_time || endTimes.end,
      color_key: (parsed.data.color_key || cur.color_key) as TimetableColorKey,
      linked_academic_doc_id:
        parsed.data.linked_academic_doc_id !== undefined
          ? parsed.data.linked_academic_doc_id
          : cur.linked_academic_doc_id,
      updated_at: nowIso,
    };

    const coveredPeriods = new Set<number>(nextSpan === 2 ? [nextPeriod, nextPeriod + 1] : [nextPeriod]);
    const cleaned = list
      .filter(
        (s) =>
          s.id === updated.id ||
          !(
            s.teacher_user_id === updated.teacher_user_id &&
            s.day_of_week === nextDay &&
            coveredPeriods.has(s.period_no)
          )
      )
      .map((s) => {
        if (s.id === updated.id) return updated;
        if (
          s.teacher_user_id === updated.teacher_user_id &&
          s.day_of_week === nextDay &&
          (s.period_span || 1) === 2 &&
          coveredPeriods.has(s.period_no + 1)
        ) {
          const singleT = PERIOD_TIME_SLOTS[s.period_no];
          return { ...s, period_span: 1 as const, end_time: singleT.end, updated_at: nowIso };
        }
        return s;
      });
    db.teacherTimetableSlots = cleaned;
    saveDb(db);
    res.json({ ok: true, item: updated });
  }
);

timetableRosterRouter.delete(
  '/timetable/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'delete'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.teacherTimetableSlots || [];
    const target = list.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบคาบสอน' });
      return;
    }
    db.teacherTimetableSlots = list.filter((s) => s.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true, deletedId: target.id });
  }
);

/**
 * 1-Click from ANY Timetable Card: get or auto-create its linked ปพ.5 document
 * pre-loaded with the school's master student roster for that grade/room!
 */
timetableRosterRouter.post(
  '/timetable/:id/ensure-pp5',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const slot = (db.teacherTimetableSlots || []).find((s) => s.id === req.params.id);
    if (!slot) {
      res.status(404).json({ ok: false, error: 'ไม่พบคาบสอนในตาราง' });
      return;
    }

    if (slot.linked_academic_doc_id) {
      const existing = (db.academicDocuments || []).find(
        (d) => d.id === slot.linked_academic_doc_id
      );
      if (existing) {
        res.json({ ok: true, created: false, doc: existing, slot });
        return;
      }
    }

    // Check if an existing doc already matches subject_code + grade + room + semester + year
    const matched = (db.academicDocuments || []).find(
      (d) =>
        d.grade_level === slot.grade_level &&
        d.room_number === slot.room_number &&
        d.academic_year === slot.academic_year &&
        d.semester === slot.semester &&
        ((slot.subject_code && d.subject_code === slot.subject_code) ||
          d.subject_name === slot.subject_name)
    );

    if (matched) {
      slot.linked_academic_doc_id = matched.id;
      slot.updated_at = new Date().toISOString();
      saveDb(db);
      res.json({ ok: true, created: false, doc: matched, slot });
      return;
    }

    const createdDoc = buildPp5FromTimetableSlot(
      db,
      slot,
      req.authUser!.fullName,
      req.authUser!.id
    );
    db.academicDocuments = [createdDoc, ...(db.academicDocuments || [])];
    slot.linked_academic_doc_id = createdDoc.id;
    slot.updated_at = new Date().toISOString();
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'ACADEMIC_PP5',
      'AcademicDocument',
      `สร้างเล่ม ปพ.5 จากตารางสอนอัตโนมัติ: ${createdDoc.title_th} (ดึงนักเรียน ${createdDoc.students.length} คน)`,
      createdDoc.id
    );

    res.status(201).json({ ok: true, created: true, doc: createdDoc, slot });
  }
);

// ============================================================================
// 3. BACK-OFFICE SCHOOL OFFICIALS & MULTI-TEACHER ONBOARDING SETTINGS
// ============================================================================

timetableRosterRouter.get('/config', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const me = db.users.find((u) => u.id === req.authUser!.id);
  const teachers = db.users
    .filter((u) => u.role !== 'VIEWER_STUDENT')
    .map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      position: u.position,
      academicStanding: u.academicStanding,
      role: u.role,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt || null,
      slotCount: (db.teacherTimetableSlots || []).filter((s) => s.teacher_user_id === u.id).length,
      docCount: (db.academicDocuments || []).filter((d) => d.created_by === u.id).length,
    }));

  res.json({
    ok: true,
    config: db.academicSchoolConfig,
    myProfile: me
      ? {
          id: me.id,
          username: me.username,
          fullName: me.fullName,
          email: me.email,
          position: me.position,
          academicStanding: me.academicStanding,
          role: me.role,
        }
      : null,
    teachers,
  });
});

timetableRosterRouter.put(
  '/config',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const body = req.body || {};
    const nowIso = new Date().toISOString();

    // 1. Update logged-in teacher's own profile (any teacher can customize their own name/position!)
    if (body.myProfile && typeof body.myProfile === 'object') {
      const me = db.users.find((u) => u.id === req.authUser!.id);
      if (me) {
        if (typeof body.myProfile.fullName === 'string' && body.myProfile.fullName.trim()) {
          me.fullName = body.myProfile.fullName.trim();
        }
        if (typeof body.myProfile.position === 'string') {
          me.position = body.myProfile.position.trim();
        }
        if (typeof body.myProfile.academicStanding === 'string') {
          me.academicStanding = body.myProfile.academicStanding.trim();
        }
        if (typeof body.myProfile.email === 'string') {
          me.email = body.myProfile.email.trim();
        }
      }
    }

    // 2. Update school-wide officials & signup onboarding settings
    if (body.config && typeof body.config === 'object') {
      const cur = db.academicSchoolConfig!;
      const c = body.config;
      const isAdminOrExec =
        req.authUser?.effectiveRole === 'SUPER_ADMIN' ||
        req.authUser?.effectiveRole === 'EXECUTIVE' ||
        req.authUser?.effectiveRole === 'MODULE_LEAD';

      const nextConfig = {
        ...cur,
        school_name:
          typeof c.school_name === 'string' && c.school_name.trim()
            ? c.school_name.trim()
            : cur.school_name,
        affiliation:
          typeof c.affiliation === 'string' && c.affiliation.trim()
            ? c.affiliation.trim()
            : cur.affiliation,
        academic_year:
          typeof c.academic_year === 'string' && c.academic_year.trim()
            ? c.academic_year.trim()
            : cur.academic_year,
        semester:
          typeof c.semester === 'string' && c.semester.trim() ? c.semester.trim() : cur.semester,
        timetable_term_label:
          typeof c.timetable_term_label === 'string'
            ? c.timetable_term_label.trim()
            : cur.timetable_term_label || '',
        registrar_name:
          typeof c.registrar_name === 'string' ? c.registrar_name.trim() : cur.registrar_name,
        academic_head_name:
          typeof c.academic_head_name === 'string'
            ? c.academic_head_name.trim()
            : cur.academic_head_name,
        director_name:
          typeof c.director_name === 'string' ? c.director_name.trim() : cur.director_name,
        allow_teacher_self_signup:
          isAdminOrExec && typeof c.allow_teacher_self_signup === 'boolean'
            ? c.allow_teacher_self_signup
            : cur.allow_teacher_self_signup,
        signup_invite_code:
          isAdminOrExec && typeof c.signup_invite_code === 'string'
            ? c.signup_invite_code.trim()
            : cur.signup_invite_code,
        default_report_font:
          typeof c.default_report_font === 'string' && c.default_report_font.trim()
            ? c.default_report_font.trim()
            : cur.default_report_font,
        default_report_font_size_pt:
          Number(c.default_report_font_size_pt) >= 12 && Number(c.default_report_font_size_pt) <= 20
            ? Number(c.default_report_font_size_pt)
            : cur.default_report_font_size_pt,
        updated_at: nowIso,
      };
      db.academicSchoolConfig = nextConfig;

      // Sync director_name cleanly to global settings & CMS if updated
      if (typeof c.director_name === 'string') {
        db.settings.directorName = c.director_name.trim();
        if (db.siteSettings) {
          db.siteSettings.director_name_th = c.director_name.trim();
        }
      }

      // Optional: apply registrar/academic_head/director names across all existing ปพ.5 docs if requested
      if (body.applyToAllDocs === true) {
        for (const doc of db.academicDocuments || []) {
          doc.registrar_name = nextConfig.registrar_name;
          doc.academic_head_name = nextConfig.academic_head_name;
          doc.director_name = nextConfig.director_name;
          doc.updated_at = nowIso;
        }
      }
    }

    saveDb(db);
    logAudit(
      req.authUser!,
      'UPDATE',
      'ACADEMIC_CONFIG',
      'AcademicSchoolConfig',
      `อัปเดตตั้งค่าหลังบ้านวิชาการ (นายทะเบียน/หัวหน้าวิชาการ/ผอ./ระบบสมัครครู)`
    );

    res.json({
      ok: true,
      config: db.academicSchoolConfig,
      myProfile: db.users.find((u) => u.id === req.authUser!.id),
    });
  }
);

timetableRosterRouter.put(
  '/my-homeroom',
  authenticateJwt,
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const me = db.users.find((u) => u.id === req.authUser!.id);
    if (!me) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลผู้ใช้' });
      return;
    }
    const grade = String(req.body?.homeroomGradeLevel || 'ม.1').trim();
    const room = String(req.body?.homeroomRoomNumber || '1').trim() || '1';
    let levelGroup = String(req.body?.homeroomLevelGroup || '').trim();
    if (!levelGroup) {
      if (grade === 'อ.2' || grade === 'อ.3') levelGroup = 'EARLY_CHILDHOOD';
      else if (['ป.1', 'ป.2', 'ป.3'].includes(grade)) levelGroup = 'LOWER_PRIMARY';
      else if (['ป.4', 'ป.5', 'ป.6'].includes(grade)) levelGroup = 'UPPER_PRIMARY';
      else levelGroup = 'LOWER_SECONDARY';
    }
    me.homeroomGradeLevel = grade;
    me.homeroomRoomNumber = room;
    me.homeroomLevelGroup = levelGroup;
    me.homeroomConfigured = true;
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'CLASSROOM',
      'TeacherHomeroomConfig',
      `ตั้งค่าชั้นประจำชั้นที่รับผิดชอบ: ชั้น ${grade}/${room} (${levelGroup})`
    );

    res.json({
      ok: true,
      homeroom: {
        homeroomGradeLevel: me.homeroomGradeLevel,
        homeroomRoomNumber: me.homeroomRoomNumber,
        homeroomLevelGroup: me.homeroomLevelGroup,
        homeroomConfigured: true,
      },
    });
  }
);
