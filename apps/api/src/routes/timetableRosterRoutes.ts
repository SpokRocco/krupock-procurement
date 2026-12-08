import { Router } from 'express';
import {
  normalizeThaiStudentLine,
  UpsertMasterStudentSchema,
  UpsertTimetableSlotSchema,
} from '@obec/shared';
import { flushPendingTursoWrites, getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  buildPp5CanonicalKey,
  buildTimetableSubjectSummaries,
  findExistingCanonicalPp5,
  syncTimetableLinksAndHoursForDoc,
  upsertTimetableTermSnapshot,
} from '../utils/pp5CanonicalHelper.js';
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

  // Pull active master roster students for this slot's grade_level (respecting show_room_number)
  const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);
  const classStudents = (db.schoolMasterStudents || [])
    .filter(
      (s) =>
        s.status === 'ACTIVE' &&
        s.grade_level === slot.grade_level &&
        (!showRoom || s.room_number === slot.room_number)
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
  const cfgYear = String(db.academicSchoolConfig?.academic_year || '2569').trim();
  const cfgSemester = String(db.academicSchoolConfig?.semester || '1').trim();
  const rawYear = String(req.query.academic_year || '').trim();
  const rawSemester = String(req.query.semester || '').trim();
  const showAllTerms = rawYear === 'ALL';
  const year = showAllTerms ? '' : rawYear || cfgYear;
  const semester = showAllTerms ? '' : rawSemester || cfgSemester;

  const teacherAllSlots = (db.teacherTimetableSlots || []).filter(
    (s) => s.teacher_user_id === requestedTeacherId
  );

  // Build available terms overview from both slots and saved snapshots
  const termMap = new Map<
    string,
    {
      academic_year: string;
      semester: string;
      term_label_th: string;
      slot_count: number;
      total_hours_per_week: number;
      unique_subject_count: number;
      linked_pp5_count: number;
      saved_at: string | null;
    }
  >();

  const ensureTermEntry = (y: string, s: string) => {
    const k = `${y}::${s}`;
    if (!termMap.has(k)) {
      termMap.set(k, {
        academic_year: y,
        semester: s,
        term_label_th: `ภาคเรียนที่ ${s} ปีการศึกษา ${y}`,
        slot_count: 0,
        total_hours_per_week: 0,
        unique_subject_count: 0,
        linked_pp5_count: 0,
        saved_at: null,
      });
    }
    return termMap.get(k)!;
  };

  // Ensure current config term + selected term are always selectable
  ensureTermEntry(cfgYear, cfgSemester);
  if (year && semester) ensureTermEntry(year, semester);

  for (const snap of db.timetableTermSnapshots || []) {
    if (snap.teacher_user_id !== requestedTeacherId) continue;
    const entry = ensureTermEntry(snap.academic_year, snap.semester);
    entry.term_label_th = snap.term_label_th || entry.term_label_th;
    entry.saved_at = snap.saved_at;
  }

  // Group live slots per term for exact real-time counts
  const liveByTerm = new Map<string, TeacherTimetableSlotEntity[]>();
  for (const sl of teacherAllSlots) {
    const y = String(sl.academic_year || cfgYear).trim();
    const s = String(sl.semester || cfgSemester).trim();
    const k = `${y}::${s}`;
    const arr = liveByTerm.get(k) || [];
    arr.push(sl);
    liveByTerm.set(k, arr);
  }
  for (const [k, termSlots] of liveByTerm.entries()) {
    const [y, s] = k.split('::');
    const entry = ensureTermEntry(y, s);
    const termSummaries = buildTimetableSubjectSummaries(db, termSlots);
    entry.slot_count = termSlots.length;
    entry.total_hours_per_week = termSlots.reduce((sum, x) => sum + (x.period_span === 2 ? 2 : 1), 0);
    entry.unique_subject_count = termSummaries.length;
    entry.linked_pp5_count = new Set(
      termSummaries.map((x) => x.linked_academic_doc_id).filter(Boolean)
    ).size;
  }

  // Also include terms that have historical ปพ.5 documents even if timetable is empty
  for (const d of db.academicDocuments || []) {
    if (d.academic_year && d.semester) {
      ensureTermEntry(String(d.academic_year).trim(), String(d.semester).trim());
    }
  }

  const availableTerms = Array.from(termMap.values()).sort(
    (a, b) =>
      b.academic_year.localeCompare(a.academic_year) || b.semester.localeCompare(a.semester)
  );

  let slots = [...teacherAllSlots];
  if (year) slots = slots.filter((s) => String(s.academic_year || '').trim() === year);
  if (semester) slots = slots.filter((s) => String(s.semester || '').trim() === semester);

  slots.sort((a, b) => a.day_of_week - b.day_of_week || a.period_no - b.period_no);

  const subjectSummaries = buildTimetableSubjectSummaries(db, slots);
  const summaryByKey = new Map(subjectSummaries.map((s) => [s.canonical_key, s]));
  const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);

  const enriched = slots.map((slot) => {
    const key = buildPp5CanonicalKey({
      doc_type: slot.grade_level.startsWith('อ.') ? 'OB1_DEV' : 'PP5_SUBJECT',
      academic_year: slot.academic_year,
      semester: slot.semester,
      grade_level: slot.grade_level,
      room_number: slot.room_number,
      subject_code: slot.subject_code,
      subject_name: slot.subject_name,
      includeRoom: showRoom,
    });
    const subjSummary = summaryByKey.get(key);
    const resolvedDocId = slot.linked_academic_doc_id || subjSummary?.linked_academic_doc_id || null;
    const linkedDoc = resolvedDocId
      ? (db.academicDocuments || []).find((d) => d.id === resolvedDocId)
      : null;
    const rosterCount = (db.schoolMasterStudents || []).filter(
      (s) =>
        s.status === 'ACTIVE' &&
        s.grade_level === slot.grade_level &&
        (!showRoom || s.room_number === slot.room_number)
    ).length;

    return {
      ...slot,
      linked_academic_doc_id: resolvedDocId,
      roster_student_count: rosterCount,
      subject_weekly_hours: subjSummary?.hours_per_week || (slot.period_span === 2 ? 2 : 1),
      subject_slot_count: subjSummary?.slot_count || 1,
      subject_schedule_labels: subjSummary?.schedule_labels || [],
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

  const currentSnapshot =
    year && semester
      ? (db.timetableTermSnapshots || []).find(
          (sn) =>
            sn.teacher_user_id === requestedTeacherId &&
            sn.academic_year === year &&
            sn.semester === semester
        ) || null
      : null;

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
    activeTerm: { academic_year: year || cfgYear, semester: semester || cfgSemester },
    availableTerms,
    currentSnapshot: currentSnapshot
      ? {
          term_key: currentSnapshot.term_key,
          term_label_th: currentSnapshot.term_label_th,
          slot_count: currentSnapshot.slot_count,
          total_hours_per_week: currentSnapshot.total_hours_per_week,
          unique_subject_count: currentSnapshot.unique_subject_count,
          linked_pp5_count: currentSnapshot.linked_pp5_count,
          saved_at: currentSnapshot.saved_at,
        }
      : null,
    subjectSummaries,
    periods: PERIOD_TIME_SLOTS,
    teachers,
    items: enriched,
  });
});

timetableRosterRouter.post(
  '/timetable',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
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
      academic_year: (parsed.data.academic_year || db.academicSchoolConfig?.academic_year || '2569').trim(),
      semester: (parsed.data.semester || db.academicSchoolConfig?.semester || '1').trim(),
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

    // Enforce 1 ปพ.5 per (academic_year, semester, grade_level, subject) — NEVER create duplicates across weekly hours!
    let linkedDoc: AcademicDocumentEntity | null = null;
    let pp5Action: 'REUSED_EXISTING' | 'CREATED_NEW' | 'NONE' = 'NONE';

    const existingCanonicalDoc = findExistingCanonicalPp5(db, {
      academic_year: slot.academic_year,
      semester: slot.semester,
      grade_level: slot.grade_level,
      room_number: slot.room_number,
      subject_code: slot.subject_code,
      subject_name: slot.subject_name,
    });

    if (existingCanonicalDoc) {
      slot.linked_academic_doc_id = existingCanonicalDoc.id;
      linkedDoc = existingCanonicalDoc;
      pp5Action = 'REUSED_EXISTING';
    } else if (parsed.data.autoCreatePp5 && !slot.linked_academic_doc_id) {
      const createdDoc = buildPp5FromTimetableSlot(db, slot, req.authUser!.fullName, teacherId);
      db.academicDocuments = [createdDoc, ...(db.academicDocuments || [])];
      slot.linked_academic_doc_id = createdDoc.id;
      linkedDoc = createdDoc;
      pp5Action = 'CREATED_NEW';
    }

    // Replace existing slot ONLY within the SAME (teacher_user_id, academic_year, semester, day_of_week, coveredPeriods)
    // so adding slots for a new term/year NEVER overwrites archived terms!
    const existing = db.teacherTimetableSlots || [];
    const coveredPeriods = new Set<number>(periodSpan === 2 ? [period, period + 1] : [period]);
    const filtered = existing
      .filter(
        (s) =>
          !(
            s.teacher_user_id === slot.teacher_user_id &&
            String(s.academic_year || '').trim() === slot.academic_year &&
            String(s.semester || '').trim() === slot.semester &&
            s.day_of_week === slot.day_of_week &&
            coveredPeriods.has(s.period_no)
          )
      )
      .map((s) => {
        if (
          s.teacher_user_id === slot.teacher_user_id &&
          String(s.academic_year || '').trim() === slot.academic_year &&
          String(s.semester || '').trim() === slot.semester &&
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

    // Sync weekly hours & links across all sibling slots of this subject+grade+term
    let syncStats: {
      weeklyHours: number;
      linkedSlotCount: number;
      scheduleLabels: string[];
      scheduleDays: number[];
    } = {
      weeklyHours: periodSpan,
      linkedSlotCount: 1,
      scheduleLabels: [],
      scheduleDays: [slot.day_of_week],
    };
    if (linkedDoc) {
      syncStats = syncTimetableLinksAndHoursForDoc(db, linkedDoc);
      linkedDoc.updated_at = nowIso;
    }

    // Keep term timetable snapshot up to date in DB & Supabase Postgres 17
    upsertTimetableTermSnapshot(db, teacherId, slot.academic_year, slot.semester);
    saveDb(db);
    await flushPendingTursoWrites();

    logAudit(
      req.authUser!,
      'CREATE',
      'TIMETABLE',
      'TeacherTimetableSlot',
      `เพิ่มคาบสอน ${slot.subject_name} (${slot.grade_level} ภาค ${slot.semester}/${slot.academic_year}) วัน ${slot.day_of_week} คาบ ${slot.period_no} [${
        pp5Action === 'REUSED_EXISTING'
          ? `เชื่อม ปพ.5 เล่มเดิม รวม ${syncStats.weeklyHours} ชม./สัปดาห์`
          : pp5Action === 'CREATED_NEW'
          ? 'สร้าง ปพ.5 ใหม่ 1 เล่ม'
          : 'ยังไม่สร้าง ปพ.5'
      }]`,
      slot.id
    );

    res.status(201).json({
      ok: true,
      item: slot,
      linkedDoc,
      pp5Action,
      subjectWeeklyHours: syncStats.weeklyHours,
      subjectSlotCount: syncStats.linkedSlotCount,
    });
  }
);

timetableRosterRouter.put(
  '/timetable/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  async (req: AuthenticatedRequest, res) => {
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

    const nextYear = (parsed.data.academic_year || cur.academic_year || '2569').trim();
    const nextSem = (parsed.data.semester || cur.semester || '1').trim();

    const updated: TeacherTimetableSlotEntity = {
      ...cur,
      ...parsed.data,
      academic_year: nextYear,
      semester: nextSem,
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

    // Re-resolve canonical ปพ.5 if subject/grade/term changed
    const canonicalDoc = findExistingCanonicalPp5(db, {
      academic_year: updated.academic_year,
      semester: updated.semester,
      grade_level: updated.grade_level,
      room_number: updated.room_number,
      subject_code: updated.subject_code,
      subject_name: updated.subject_name,
    });
    if (canonicalDoc) {
      updated.linked_academic_doc_id = canonicalDoc.id;
    } else if (
      cur.grade_level !== updated.grade_level ||
      cur.subject_code !== updated.subject_code ||
      cur.subject_name !== updated.subject_name ||
      cur.academic_year !== updated.academic_year ||
      cur.semester !== updated.semester
    ) {
      updated.linked_academic_doc_id = null;
    }

    // Scope overlap replacement strictly to SAME (teacher_user_id, academic_year, semester)
    const coveredPeriods = new Set<number>(nextSpan === 2 ? [nextPeriod, nextPeriod + 1] : [nextPeriod]);
    const cleaned = list
      .filter(
        (s) =>
          s.id === updated.id ||
          !(
            s.teacher_user_id === updated.teacher_user_id &&
            String(s.academic_year || '').trim() === updated.academic_year &&
            String(s.semester || '').trim() === updated.semester &&
            s.day_of_week === nextDay &&
            coveredPeriods.has(s.period_no)
          )
      )
      .map((s) => {
        if (s.id === updated.id) return updated;
        if (
          s.teacher_user_id === updated.teacher_user_id &&
          String(s.academic_year || '').trim() === updated.academic_year &&
          String(s.semester || '').trim() === updated.semester &&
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

    if (canonicalDoc) {
      syncTimetableLinksAndHoursForDoc(db, canonicalDoc);
      canonicalDoc.updated_at = nowIso;
    }
    upsertTimetableTermSnapshot(db, updated.teacher_user_id, updated.academic_year, updated.semester);
    saveDb(db);
    await flushPendingTursoWrites();
    res.json({ ok: true, item: updated });
  }
);

timetableRosterRouter.delete(
  '/timetable/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'delete'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.teacherTimetableSlots || [];
    const target = list.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบคาบสอน' });
      return;
    }
    db.teacherTimetableSlots = list.filter((s) => s.id !== req.params.id);

    // Recalculate weekly hours on the linked ปพ.5 doc (never deletes the ปพ.5 book itself)
    if (target.linked_academic_doc_id) {
      const linked = (db.academicDocuments || []).find(
        (d) => d.id === target.linked_academic_doc_id
      );
      if (linked) {
        syncTimetableLinksAndHoursForDoc(db, linked);
        linked.updated_at = new Date().toISOString();
      }
    }

    upsertTimetableTermSnapshot(
      db,
      target.teacher_user_id,
      target.academic_year || '2569',
      target.semester || '1'
    );
    saveDb(db);
    await flushPendingTursoWrites();
    res.json({ ok: true, deletedId: target.id });
  }
);

/**
 * Explicitly save/archive the teacher's timetable for a specific (academic_year, semester)
 * into Supabase Postgres 17 (timetable_term_snapshots).
 */
timetableRosterRouter.post(
  '/timetable/save-term-snapshot',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const teacherId =
      req.authUser!.effectiveRole === 'SUPER_ADMIN' && req.body?.teacher_user_id
        ? String(req.body.teacher_user_id)
        : req.authUser!.id;
    const academicYear = String(
      req.body?.academic_year || db.academicSchoolConfig?.academic_year || '2569'
    ).trim();
    const semester = String(
      req.body?.semester || db.academicSchoolConfig?.semester || '1'
    ).trim();
    const termLabelTh = String(
      req.body?.term_label_th || `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`
    ).trim();

    const snapshot = upsertTimetableTermSnapshot(db, teacherId, academicYear, semester, termLabelTh);
    saveDb(db);
    await flushPendingTursoWrites();

    logAudit(
      req.authUser!,
      'UPDATE',
      'TIMETABLE',
      'TimetableTermSnapshot',
      `บันทึกตารางสอนประจำ${termLabelTh} ลงฐานข้อมูล Supabase (${snapshot.slot_count} คาบ · ${snapshot.total_hours_per_week} ชม./สัปดาห์ · ${snapshot.unique_subject_count} วิชา)`,
      snapshot.term_key
    );

    res.json({ ok: true, snapshot });
  }
);

/**
 * Clone a saved timetable from one term/academic year to another (e.g. 1/2569 -> 2/2569 or 1/2570)
 * preserving the source term 100% untouched, and optionally creating 1 canonical ปพ.5 per unique (grade, subject)!
 */
timetableRosterRouter.post(
  '/timetable/clone-term',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const teacherId =
      req.authUser!.effectiveRole === 'SUPER_ADMIN' && req.body?.teacher_user_id
        ? String(req.body.teacher_user_id)
        : req.authUser!.id;

    const sourceYear = String(req.body?.source_academic_year || '').trim();
    const sourceSem = String(req.body?.source_semester || '').trim();
    const targetYear = String(req.body?.target_academic_year || '').trim();
    const targetSem = String(req.body?.target_semester || '').trim();
    const autoCreatePp5 = req.body?.autoCreatePp5 !== false;

    if (!sourceYear || !sourceSem || !targetYear || !targetSem) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุปีการศึกษาและภาคเรียนต้นทาง/ปลายทางให้ครบ' });
      return;
    }
    if (sourceYear === targetYear && sourceSem === targetSem) {
      res.status(400).json({ ok: false, error: 'ภาคเรียนต้นทางและปลายทางต้องไม่ซ้ำกัน' });
      return;
    }

    const sourceSlots = (db.teacherTimetableSlots || []).filter(
      (s) =>
        s.teacher_user_id === teacherId &&
        String(s.academic_year || '').trim() === sourceYear &&
        String(s.semester || '').trim() === sourceSem
    );
    if (sourceSlots.length === 0) {
      res.status(404).json({
        ok: false,
        error: `ไม่พบตารางสอนต้นทาง ภาคเรียนที่ ${sourceSem}/${sourceYear}`,
      });
      return;
    }

    // Remove existing slots ONLY in target term (never touch source term!)
    const preservedOtherTerms = (db.teacherTimetableSlots || []).filter(
      (s) =>
        !(
          s.teacher_user_id === teacherId &&
          String(s.academic_year || '').trim() === targetYear &&
          String(s.semester || '').trim() === targetSem
        )
    );

    const nowIso = new Date().toISOString();
    const createdPp5Ids = new Set<string>();
    const clonedSlots: TeacherTimetableSlotEntity[] = [];

    for (let i = 0; i < sourceSlots.length; i += 1) {
      const src = sourceSlots[i];
      const nextSlot: TeacherTimetableSlotEntity = {
        ...src,
        id: `tt-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        academic_year: targetYear,
        semester: targetSem,
        linked_academic_doc_id: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const existingTargetDoc = findExistingCanonicalPp5(db, {
        academic_year: targetYear,
        semester: targetSem,
        grade_level: nextSlot.grade_level,
        room_number: nextSlot.room_number,
        subject_code: nextSlot.subject_code,
        subject_name: nextSlot.subject_name,
      });

      if (existingTargetDoc) {
        nextSlot.linked_academic_doc_id = existingTargetDoc.id;
      } else if (autoCreatePp5) {
        const newDoc = buildPp5FromTimetableSlot(db, nextSlot, req.authUser!.fullName, teacherId);
        db.academicDocuments = [newDoc, ...(db.academicDocuments || [])];
        nextSlot.linked_academic_doc_id = newDoc.id;
        createdPp5Ids.add(newDoc.id);
      }

      clonedSlots.push(nextSlot);
    }

    db.teacherTimetableSlots = [...preservedOtherTerms, ...clonedSlots];

    // Sync weekly hours into all target term ปพ.5 docs
    const touchedDocIds = new Set(
      clonedSlots.map((s) => s.linked_academic_doc_id).filter((id): id is string => Boolean(id))
    );
    for (const docId of touchedDocIds) {
      const doc = (db.academicDocuments || []).find((d) => d.id === docId);
      if (doc) syncTimetableLinksAndHoursForDoc(db, doc);
    }

    // Ensure both source and target term snapshots are saved in Supabase
    upsertTimetableTermSnapshot(db, teacherId, sourceYear, sourceSem);
    const targetSnapshot = upsertTimetableTermSnapshot(db, teacherId, targetYear, targetSem);
    saveDb(db);
    await flushPendingTursoWrites();

    logAudit(
      req.authUser!,
      'CREATE',
      'TIMETABLE',
      'TimetableTermSnapshot',
      `คัดลอกตารางสอน ภาค ${sourceSem}/${sourceYear} → ภาค ${targetSem}/${targetYear} (${clonedSlots.length} คาบ · สร้าง ปพ.5 ใหม่ ${createdPp5Ids.size} เล่ม ไม่ซ้ำซ้อน)`,
      targetSnapshot.term_key
    );

    res.status(201).json({
      ok: true,
      clonedSlotsCount: clonedSlots.length,
      createdPp5Count: createdPp5Ids.size,
      snapshot: targetSnapshot,
    });
  }
);

/**
 * 1-Click from ANY Timetable Card: get or auto-create its single canonical ปพ.5 document
 * pre-loaded with the school's master student roster for that grade/room!
 */
timetableRosterRouter.post(
  '/timetable/:id/ensure-pp5',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const slot = (db.teacherTimetableSlots || []).find((s) => s.id === req.params.id);
    if (!slot) {
      res.status(404).json({ ok: false, error: 'ไม่พบคาบสอนในตาราง' });
      return;
    }

    // Always resolve via canonical key first so all sibling weekly hours share ONE ปพ.5 book!
    const canonical =
      (slot.linked_academic_doc_id &&
        (db.academicDocuments || []).find((d) => d.id === slot.linked_academic_doc_id)) ||
      findExistingCanonicalPp5(db, {
        academic_year: slot.academic_year,
        semester: slot.semester,
        grade_level: slot.grade_level,
        room_number: slot.room_number,
        subject_code: slot.subject_code,
        subject_name: slot.subject_name,
      });

    if (canonical) {
      slot.linked_academic_doc_id = canonical.id;
      slot.updated_at = new Date().toISOString();
      syncTimetableLinksAndHoursForDoc(db, canonical);
      upsertTimetableTermSnapshot(db, slot.teacher_user_id, slot.academic_year, slot.semester);
      saveDb(db);
      await flushPendingTursoWrites();
      res.json({ ok: true, created: false, doc: canonical, slot });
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
    syncTimetableLinksAndHoursForDoc(db, createdDoc);
    upsertTimetableTermSnapshot(db, slot.teacher_user_id, slot.academic_year, slot.semester);
    saveDb(db);
    await flushPendingTursoWrites();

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
