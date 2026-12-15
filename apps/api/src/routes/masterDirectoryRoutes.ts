import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import { AuthenticatedRequest, authenticateJwt } from '../middleware/authRbac.js';
import { resolveTeacherAccessScope } from '../utils/levelScopeHelper.js';
import { SCHOOL_GRADE_LEVELS, splitThaiFullName } from '../store/timetableRosterDefaults.js';
import {
  NEXT_GRADE_MAP,
  syncHomeroomAssignmentsFromTeachers,
} from '../store/masterDirectoryDefaults.js';
import type {
  SchoolMasterStudentEntity,
  SchoolMasterTeacherEntity,
  SchoolTermRosterSnapshotEntity,
} from '../types/storeTypes.js';

export const masterDirectoryRouter = Router();

function summarizeStudents(students: SchoolMasterStudentEntity[]) {
  const active = students.filter((s) => s.status === 'ACTIVE');
  const kindergarten = active.filter((s) => s.grade_level === 'อ.3').length;
  const primary = active.filter((s) => s.grade_level.startsWith('ป.')).length;
  const secondary = active.filter((s) => s.grade_level.startsWith('ม.')).length;
  const male = active.filter((s) => s.gender === 'M').length;
  const female = active.filter((s) => s.gender === 'F').length;
  const graduated = students.filter((s) => s.status === 'GRADUATED').length;
  const transferred = students.filter((s) => s.status === 'TRANSFERRED').length;

  const byGrade = (SCHOOL_GRADE_LEVELS as readonly string[]).map((g) => {
    const list = active.filter((s) => s.grade_level === g);
    return {
      grade_level: g,
      total: list.length,
      male: list.filter((s) => s.gender === 'M').length,
      female: list.filter((s) => s.gender === 'F').length,
    };
  });

  return {
    total: active.length,
    male,
    female,
    kindergarten,
    primary,
    secondary,
    graduated,
    transferred,
    byGrade,
  };
}

function syncActiveTermSnapshot(db: ReturnType<typeof getDb>): void {
  const activeKey = db.activeTermKey || '2569-2';
  const list = db.schoolTermRosterSnapshots || [];
  const idx = list.findIndex((s) => s.term_key === activeKey);
  const currentStudents = db.schoolMasterStudents || [];
  const active = currentStudents.filter((s) => s.status === 'ACTIVE');
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      total_students: active.length,
      male_count: active.filter((s) => s.gender === 'M').length,
      female_count: active.filter((s) => s.gender === 'F').length,
      graduated_count: currentStudents.filter((s) => s.status === 'GRADUATED').length,
      students: currentStudents,
      updated_at: new Date().toISOString(),
    };
    db.schoolTermRosterSnapshots = list;
  }
}

function parseTermKey(termKey: string): { academicYear: string; semester: string; labelTh: string } {
  const m = /^(\d{4})-([12])$/.exec(termKey.trim());
  const academicYear = m ? m[1] : '2569';
  const semester = m ? m[2] : '2';
  return {
    academicYear,
    semester,
    labelTh: `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`,
  };
}

// ============================================================================
// 1. OVERVIEW: TERMS, STUDENTS (SCOPED BY RBAC), TEACHERS & DUAL-ROLE INFO
// ============================================================================
masterDirectoryRouter.get('/overview', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const activeTermKey = db.activeTermKey || '2569-2';
  const requestedTermKey = String(req.query.term_key || activeTermKey).trim();

  const snapshots = db.schoolTermRosterSnapshots || [];
  const selectedSnap = snapshots.find((s) => s.term_key === requestedTermKey);
  const rawStudents =
    requestedTermKey === activeTermKey
      ? db.schoolMasterStudents || []
      : selectedSnap?.students || db.schoolMasterStudents || [];

  const visibleStudents = access.isSuperAdmin
    ? rawStudents
    : rawStudents.filter((s) => access.allowedGradeSet.has(s.grade_level));

  const gradeIdx = (g: string) => {
    const i = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
    return i === -1 ? 99 : i;
  };

  const sortedStudents = [...visibleStudents].sort(
    (a, b) =>
      gradeIdx(a.grade_level) - gradeIdx(b.grade_level) || a.student_number - b.student_number
  );

  const teachers = (db.schoolMasterTeachers || []).filter((t) =>
    access.isSuperAdmin
      ? true
      : t.assigned_grades.some((g) => access.allowedGradeSet.has(g)) ||
        t.linked_user_id === req.authUser?.id
  );

  res.json({
    ok: true,
    roleModes: [
      {
        code: 'SUPER_ADMIN',
        labelTh: 'Super Admin (ผู้ดูแลระบบสูงสุด)',
        desc: 'เข้าถึง ดู แก้ไข จัดการฐานข้อมูลครู นักเรียน เลื่อนชั้น และธุรการชั้นเรียนได้ครบทั้งโรงเรียน (อ.3–ม.3)',
      },
      {
        code: 'HOMEROOM_TEACHER',
        labelTh: 'ครูประจำชั้น (Homeroom Teacher)',
        desc: 'เข้าถึงและทำงานธุรการชั้นเรียนได้เฉพาะชั้นและช่วงชั้นที่ตนเองดำรงตำแหน่งครูประจำชั้นเท่านั้น',
      },
    ],
    accessScope: {
      isSuperAdmin: access.isSuperAdmin,
      role: access.role,
      homeroomGrade: access.homeroomGrade,
      homeroomLevelGroup: access.homeroomLevelGroup,
      homeroomLevelLabel: access.homeroomLevelLabel,
      allowedGrades: access.allowedGrades,
    },
    grades: SCHOOL_GRADE_LEVELS,
    activeTermKey,
    selectedTermKey: requestedTermKey,
    terms: snapshots.map((s) => ({
      term_key: s.term_key,
      academic_year: s.academic_year,
      semester: s.semester,
      label_th: s.label_th,
      transition_type: s.transition_type,
      source_term_key: s.source_term_key,
      total_students: s.total_students,
      male_count: s.male_count,
      female_count: s.female_count,
      graduated_count: s.graduated_count || 0,
      is_active: s.term_key === activeTermKey,
      updated_at: s.updated_at,
    })),
    summary: summarizeStudents(sortedStudents),
    students: sortedStudents,
    teachers,
  });
});

// ============================================================================
// 2. STUDENTS CRUD & BULK IMPORT (SYNCED TO ALL SUBMENUS)
// ============================================================================
masterDirectoryRouter.post('/students', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const b = req.body || {};
  const grade_level = String(b.grade_level || '').trim();
  const rawName = String(b.full_name || `${b.prefix || ''}${b.first_name || ''} ${b.last_name || ''}`).trim();

  if (!grade_level || !rawName) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อ-สกุล และระดับชั้นของนักเรียน' });
    return;
  }
  if (!access.isSuperAdmin && !access.allowedGradeSet.has(grade_level)) {
    res.status(403).json({ ok: false, error: `คุณไม่มีสิทธิ์เพิ่มนักเรียนในชั้น ${grade_level}` });
    return;
  }

  const parsed = splitThaiFullName(rawName);
  const nowIso = new Date().toISOString();
  const activeKey = db.activeTermKey || '2569-2';
  const { academicYear, semester } = parseTermKey(activeKey);
  const room_number = String(b.room_number || '1').trim();

  const existingInClass = (db.schoolMasterStudents || []).filter(
    (s) => s.grade_level === grade_level && s.room_number === room_number && s.status === 'ACTIVE'
  );
  const nextNum = b.student_number ? Number(b.student_number) : existingInClass.length + 1;
  const code = String(b.student_code || `${2810 + (db.schoolMasterStudents?.length || 0)}`).trim();

  const entity: SchoolMasterStudentEntity = {
    id: `hk-stu-${code}-${Date.now().toString(36).slice(-3)}`,
    student_code: code,
    national_id: String(b.national_id || '').trim(),
    prefix: parsed.prefix,
    first_name: parsed.firstName,
    last_name: parsed.lastName,
    full_name: parsed.fullName,
    gender: b.gender === 'M' || b.gender === 'F' ? b.gender : parsed.gender,
    birth_date_th: String(b.birth_date_th || '').trim(),
    grade_level,
    room_number,
    student_number: nextNum,
    academic_year: academicYear,
    semester,
    term_key: activeKey,
    address: String(b.address || '').trim(),
    phone: String(b.phone || '').trim(),
    photo_url: typeof b.photo_url === 'string' ? b.photo_url.slice(0, 450_000) : '',
    guardian_name: String(b.guardian_name || '').trim(),
    guardian_phone: String(b.guardian_phone || b.phone || '').trim(),
    status: 'ACTIVE',
    note: String(b.note || '').trim(),
    created_at: nowIso,
    updated_at: nowIso,
  };

  db.schoolMasterStudents = [...(db.schoolMasterStudents || []), entity];
  syncActiveTermSnapshot(db);
  saveDb(db);

  logAudit(req.authUser!, 'CREATE', 'MASTER_DIRECTORY', 'SchoolMasterStudent', `เพิ่มนักเรียน ${entity.full_name} (${grade_level})`, entity.id);
  res.status(201).json({ ok: true, student: entity });
});

masterDirectoryRouter.put('/students/:id', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const list = [...(db.schoolMasterStudents || [])];
  const idx = list.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลนักเรียน' });
    return;
  }
  const prev = list[idx];
  const b = req.body || {};
  const nextGrade = b.grade_level !== undefined ? String(b.grade_level).trim() : prev.grade_level;
  if (!access.isSuperAdmin && (!access.allowedGradeSet.has(prev.grade_level) || !access.allowedGradeSet.has(nextGrade))) {
    res.status(403).json({ ok: false, error: 'คุณไม่มีสิทธิ์แก้ไขนักเรียนนอกช่วงชั้นที่รับผิดชอบ' });
    return;
  }

  const parsed = b.full_name ? splitThaiFullName(String(b.full_name)) : null;
  list[idx] = {
    ...prev,
    student_code: b.student_code !== undefined ? String(b.student_code).trim() : prev.student_code,
    student_number: b.student_number !== undefined ? Number(b.student_number) : prev.student_number,
    national_id: b.national_id !== undefined ? String(b.national_id).trim() : prev.national_id,
    birth_date_th: b.birth_date_th !== undefined ? String(b.birth_date_th).trim() : prev.birth_date_th,
    address: b.address !== undefined ? String(b.address).trim() : prev.address,
    phone: b.phone !== undefined ? String(b.phone).trim() : prev.phone,
    photo_url:
      b.photo_url !== undefined
        ? typeof b.photo_url === 'string'
          ? b.photo_url.slice(0, 450_000)
          : ''
        : prev.photo_url,
    guardian_name: b.guardian_name !== undefined ? String(b.guardian_name).trim() : prev.guardian_name,
    guardian_phone: b.guardian_phone !== undefined ? String(b.guardian_phone).trim() : prev.guardian_phone,
    grade_level: nextGrade,
    status: b.status || prev.status,
    note: b.note !== undefined ? String(b.note).trim() : prev.note,
    prefix: parsed ? parsed.prefix : prev.prefix,
    first_name: parsed ? parsed.firstName : prev.first_name,
    last_name: parsed ? parsed.lastName : prev.last_name,
    full_name: parsed ? parsed.fullName : prev.full_name,
    gender: b.gender === 'M' || b.gender === 'F' ? b.gender : parsed ? parsed.gender : prev.gender,
    updated_at: new Date().toISOString(),
  };

  db.schoolMasterStudents = list;
  syncActiveTermSnapshot(db);
  saveDb(db);
  res.json({ ok: true, student: list[idx] });
});

masterDirectoryRouter.delete('/students/:id', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const found = (db.schoolMasterStudents || []).find((s) => s.id === req.params.id);
  if (!found) {
    res.status(404).json({ ok: false, error: 'ไม่พบนักเรียน' });
    return;
  }
  if (!access.isSuperAdmin && !access.allowedGradeSet.has(found.grade_level)) {
    res.status(403).json({ ok: false, error: 'คุณไม่มีสิทธิ์ลบนักเรียนนอกช่วงชั้น' });
    return;
  }
  db.schoolMasterStudents = (db.schoolMasterStudents || []).filter((s) => s.id !== req.params.id);
  syncActiveTermSnapshot(db);
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});

// ============================================================================
// 3. TERM SNAPSHOT & AUTO ACADEMIC YEAR GRADE PROMOTION ANALYSIS
// ============================================================================
masterDirectoryRouter.post('/terms/analyze-promotion', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  if (!access.isSuperAdmin) {
    res.status(403).json({ ok: false, error: 'สงวนสิทธิ์เฉพาะ Super Admin สำหรับการวิเคราะห์เลื่อนชั้น/เปิดภาคเรียนใหม่' });
    return;
  }
  const b = req.body || {};
  const sourceTermKey = String(b.source_term_key || db.activeTermKey || '2569-2').trim();
  const targetTermKey = String(b.target_term_key || '2570-1').trim();
  const src = parseTermKey(sourceTermKey);
  const tgt = parseTermKey(targetTermKey);
  const isNewAcademicYear = Number(tgt.academicYear) > Number(src.academicYear);
  const transitionType: 'CLONE_SAME_YEAR' | 'AUTO_PROMOTE_NEW_YEAR' =
    b.mode === 'CLONE_SAME_YEAR'
      ? 'CLONE_SAME_YEAR'
      : b.mode === 'AUTO_PROMOTE_NEW_YEAR'
      ? 'AUTO_PROMOTE_NEW_YEAR'
      : isNewAcademicYear
      ? 'AUTO_PROMOTE_NEW_YEAR'
      : 'CLONE_SAME_YEAR';

  const sourceSnap = (db.schoolTermRosterSnapshots || []).find((s) => s.term_key === sourceTermKey);
  const sourceStudents = (
    sourceTermKey === db.activeTermKey
      ? db.schoolMasterStudents || []
      : sourceSnap?.students || db.schoolMasterStudents || []
  ).filter((s) => s.status === 'ACTIVE');

  const retainedIds = new Set<string>(Array.isArray(b.retained_ids) ? b.retained_ids : []);
  const transferredIds = new Set<string>(Array.isArray(b.transferred_ids) ? b.transferred_ids : []);

  const movements = (SCHOOL_GRADE_LEVELS as readonly string[]).map((g) => {
    const inGrade = sourceStudents.filter((s) => s.grade_level === g);
    const nextTarget =
      transitionType === 'AUTO_PROMOTE_NEW_YEAR' ? NEXT_GRADE_MAP[g] || 'GRADUATED' : g;
    const retainedCount = inGrade.filter((s) => retainedIds.has(s.id)).length;
    const transferredCount = inGrade.filter((s) => transferredIds.has(s.id)).length;
    const movingCount = inGrade.length - retainedCount - transferredCount;
    return {
      from_grade: g,
      to_grade: nextTarget === 'GRADUATED' ? 'จบการศึกษา (ม.3)' : nextTarget,
      is_graduating: nextTarget === 'GRADUATED',
      source_count: inGrade.length,
      moving_count: movingCount,
      retained_count: retainedCount,
      transferred_count: transferredCount,
    };
  });

  const projectedGraduated = movements
    .filter((m) => m.is_graduating)
    .reduce((sum, m) => sum + m.moving_count, 0);
  const projectedActive =
    sourceStudents.length - projectedGraduated - transferredIds.size;

  res.json({
    ok: true,
    sourceTermKey,
    sourceLabel: src.labelTh,
    targetTermKey,
    targetLabel: tgt.labelTh,
    transitionType,
    summary: {
      sourceActiveCount: sourceStudents.length,
      projectedActiveCount: projectedActive,
      projectedGraduatedCount: projectedGraduated,
      retainedCount: retainedIds.size,
      transferredCount: transferredIds.size,
      needsNewKindergartenNote:
        transitionType === 'AUTO_PROMOTE_NEW_YEAR'
          ? 'ชั้น อ.3 ในปีการศึกษาใหม่จะว่าง (รอเพิ่มรายชื่อเด็กใหม่เข้าเรียน อ.3)'
          : 'คงชั้นเดิมทุกห้อง (ปรับเพิ่ม/ลบเฉพาะนักเรียนย้ายเข้า-ออกกลางปี)',
    },
    movements,
  });
});

masterDirectoryRouter.post('/terms/apply-transition', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  if (!access.isSuperAdmin) {
    res.status(403).json({ ok: false, error: 'สงวนสิทธิ์เฉพาะ Super Admin เท่านั้น' });
    return;
  }
  const b = req.body || {};
  const sourceTermKey = String(b.source_term_key || db.activeTermKey || '2569-2').trim();
  const targetTermKey = String(b.target_term_key || '').trim();
  if (!/^\d{4}-[12]$/.test(targetTermKey)) {
    res.status(400).json({ ok: false, error: 'รูปแบบภาคเรียนต้องเป็น YYYY-1 หรือ YYYY-2 (เช่น 2570-1)' });
    return;
  }

  const src = parseTermKey(sourceTermKey);
  const tgt = parseTermKey(targetTermKey);
  const isNewAcademicYear = Number(tgt.academicYear) > Number(src.academicYear);
  const transitionType: 'CLONE_SAME_YEAR' | 'AUTO_PROMOTE_NEW_YEAR' =
    b.mode === 'CLONE_SAME_YEAR'
      ? 'CLONE_SAME_YEAR'
      : b.mode === 'AUTO_PROMOTE_NEW_YEAR'
      ? 'AUTO_PROMOTE_NEW_YEAR'
      : isNewAcademicYear
      ? 'AUTO_PROMOTE_NEW_YEAR'
      : 'CLONE_SAME_YEAR';

  const sourceSnap = (db.schoolTermRosterSnapshots || []).find((s) => s.term_key === sourceTermKey);
  const sourceStudents = (
    sourceTermKey === db.activeTermKey
      ? db.schoolMasterStudents || []
      : sourceSnap?.students || db.schoolMasterStudents || []
  ).filter((s) => s.status === 'ACTIVE');

  const retainedIds = new Set<string>(Array.isArray(b.retained_ids) ? b.retained_ids : []);
  const transferredIds = new Set<string>(Array.isArray(b.transferred_ids) ? b.transferred_ids : []);
  const activateNow = Boolean(b.activate_now);
  const nowIso = new Date().toISOString();

  const nextStudents: SchoolMasterStudentEntity[] = sourceStudents.map((stu) => {
    if (transferredIds.has(stu.id)) {
      return {
        ...stu,
        academic_year: tgt.academicYear,
        semester: tgt.semester,
        term_key: targetTermKey,
        status: 'TRANSFERRED',
        note: `ย้ายออกก่อนเปิด ${tgt.labelTh}`,
        updated_at: nowIso,
      };
    }
    if (retainedIds.has(stu.id) || transitionType === 'CLONE_SAME_YEAR') {
      return {
        ...stu,
        academic_year: tgt.academicYear,
        semester: tgt.semester,
        term_key: targetTermKey,
        status: 'ACTIVE',
        note: retainedIds.has(stu.id) ? `เรียนซ้ำชั้นจาก ${sourceTermKey}` : `คัดลอกจาก ${sourceTermKey}`,
        updated_at: nowIso,
      };
    }
    const targetGrade = NEXT_GRADE_MAP[stu.grade_level] || 'GRADUATED';
    if (targetGrade === 'GRADUATED') {
      return {
        ...stu,
        academic_year: tgt.academicYear,
        semester: tgt.semester,
        term_key: targetTermKey,
        status: 'GRADUATED',
        note: `สำเร็จการศึกษาชั้น ม.3 จากปีการศึกษา ${src.academicYear}`,
        updated_at: nowIso,
      };
    }
    return {
      ...stu,
      grade_level: targetGrade,
      academic_year: tgt.academicYear,
      semester: tgt.semester,
      term_key: targetTermKey,
      status: 'ACTIVE',
      note: `เลื่อนชั้นอัตโนมัติจาก ${stu.grade_level} (${sourceTermKey})`,
      updated_at: nowIso,
    };
  });

  // Re-number sequentially inside each active grade
  for (const g of SCHOOL_GRADE_LEVELS) {
    let seq = 1;
    for (const s of nextStudents) {
      if (s.status === 'ACTIVE' && s.grade_level === g) {
        s.student_number = seq++;
      }
    }
  }

  const activeList = nextStudents.filter((s) => s.status === 'ACTIVE');
  const newSnap: SchoolTermRosterSnapshotEntity = {
    term_key: targetTermKey,
    academic_year: tgt.academicYear,
    semester: tgt.semester,
    label_th: tgt.labelTh,
    source_term_key: sourceTermKey,
    transition_type: transitionType,
    total_students: activeList.length,
    male_count: activeList.filter((s) => s.gender === 'M').length,
    female_count: activeList.filter((s) => s.gender === 'F').length,
    graduated_count: nextStudents.filter((s) => s.status === 'GRADUATED').length,
    students: nextStudents,
    is_active: activateNow,
    created_by: req.authUser!.fullName,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const snaps = [...(db.schoolTermRosterSnapshots || [])];
  const existingIdx = snaps.findIndex((s) => s.term_key === targetTermKey);
  if (existingIdx >= 0) snaps[existingIdx] = newSnap;
  else snaps.push(newSnap);
  snaps.sort((a, b2) => b2.term_key.localeCompare(a.term_key));
  db.schoolTermRosterSnapshots = snaps;

  if (activateNow) {
    db.activeTermKey = targetTermKey;
    db.schoolMasterStudents = nextStudents;
  }
  saveDb(db);

  logAudit(
    req.authUser!,
    'CREATE',
    'MASTER_DIRECTORY',
    'TermSnapshot',
    `${transitionType === 'AUTO_PROMOTE_NEW_YEAR' ? 'เลื่อนชั้นอัตโนมัติ' : 'คัดลอกรายชื่อ'} ${sourceTermKey} → ${targetTermKey} (${activeList.length} คน)`
  );

  res.status(201).json({ ok: true, term: newSnap });
});

masterDirectoryRouter.post('/terms/activate', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  if (!access.isSuperAdmin) {
    res.status(403).json({ ok: false, error: 'สงวนสิทธิ์เฉพาะ Super Admin' });
    return;
  }
  const termKey = String(req.body?.term_key || '').trim();
  const snap = (db.schoolTermRosterSnapshots || []).find((s) => s.term_key === termKey);
  if (!snap) {
    res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลภาคเรียนที่เลือก' });
    return;
  }
  syncActiveTermSnapshot(db);
  db.activeTermKey = termKey;
  db.schoolMasterStudents = snap.students;
  for (const s of db.schoolTermRosterSnapshots || []) {
    s.is_active = s.term_key === termKey;
  }
  saveDb(db);
  res.json({ ok: true, activeTermKey: termKey, totalStudents: snap.total_students });
});

// ============================================================================
// 4. MASTER TEACHERS CRUD (REQUIRED: name + assigned_grades; ALL ELSE OPTIONAL)
// ============================================================================
masterDirectoryRouter.post('/teachers', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  if (!access.isSuperAdmin) {
    res.status(403).json({ ok: false, error: 'สงวนสิทธิ์เฉพาะ Super Admin ในการเพิ่ม/กำหนดสิทธิ์ครู' });
    return;
  }
  const b = req.body || {};
  const prefix = String(b.prefix || '').trim();
  const first_name = String(b.first_name || '').trim();
  const last_name = String(b.last_name || '').trim();
  const rawFull = String(b.full_name || `${prefix}${first_name} ${last_name}`).trim().replace(/\s+/g, ' ');
  const assigned_grades: string[] = Array.isArray(b.assigned_grades)
    ? b.assigned_grades.map((g: unknown) => String(g).trim()).filter(Boolean)
    : [];

  if (!rawFull || (!first_name && !b.full_name)) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อ-นามสกุลครู (ฟิลด์บังคับ)' });
    return;
  }
  if (assigned_grades.length === 0) {
    res.status(400).json({ ok: false, error: 'กรุณาเลือกชั้นที่รับผิดชอบอย่างน้อย 1 ชั้น (ฟิลด์บังคับ)' });
    return;
  }

  let fn = first_name;
  let ln = last_name;
  let px = prefix;
  if (!fn) {
    const p = splitThaiFullName(rawFull);
    px = px || p.prefix;
    fn = p.firstName;
    ln = p.lastName;
  }

  const nowIso = new Date().toISOString();
  const teacher: SchoolMasterTeacherEntity = {
    id: `tchr-${Date.now().toString(36)}`,
    prefix: px,
    first_name: fn,
    last_name: ln,
    full_name: rawFull,
    assigned_grades,
    role_mode: b.role_mode === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'HOMEROOM_TEACHER',
    position: String(b.position || 'ครูประจำชั้น').trim(),
    subject_group: String(b.subject_group || '').trim(),
    phone: String(b.phone || '').trim(),
    email: String(b.email || '').trim(),
    line_id: String(b.line_id || '').trim(),
    employee_code: String(b.employee_code || '').trim(),
    note: String(b.note || '').trim(),
    photo_url:
      typeof b.photo_url === 'string' && b.photo_url.trim()
        ? b.photo_url.slice(0, 450_000)
        : '',
    status: 'ACTIVE',
    created_at: nowIso,
    updated_at: nowIso,
  };

  db.schoolMasterTeachers = [...(db.schoolMasterTeachers || []), teacher];
  syncHomeroomAssignmentsFromTeachers(db);
  saveDb(db);

  logAudit(
    req.authUser!,
    'CREATE',
    'MASTER_DIRECTORY',
    'SchoolMasterTeacher',
    `เพิ่มครู ${teacher.full_name} รับผิดชอบชั้น ${assigned_grades.join(', ')} (${teacher.role_mode})`,
    teacher.id
  );
  res.status(201).json({ ok: true, teacher });
});

masterDirectoryRouter.put('/teachers/:id', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  if (!access.isSuperAdmin) {
    res.status(403).json({ ok: false, error: 'สงวนสิทธิ์เฉพาะ Super Admin ในการแก้ไขข้อมูลครู' });
    return;
  }
  const list = [...(db.schoolMasterTeachers || [])];
  const idx = list.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลครู' });
    return;
  }
  const prev = list[idx];
  const b = req.body || {};
  const assigned_grades = Array.isArray(b.assigned_grades)
    ? b.assigned_grades.map((g: unknown) => String(g).trim()).filter(Boolean)
    : prev.assigned_grades;

  if (assigned_grades.length === 0) {
    res.status(400).json({ ok: false, error: 'กรุณาเลือกชั้นที่รับผิดชอบอย่างน้อย 1 ชั้น' });
    return;
  }

  const nextFull =
    b.full_name !== undefined
      ? String(b.full_name).trim().replace(/\s+/g, ' ')
      : `${b.prefix ?? prev.prefix}${b.first_name ?? prev.first_name} ${b.last_name ?? prev.last_name}`
          .trim()
          .replace(/\s+/g, ' ');

  list[idx] = {
    ...prev,
    prefix: b.prefix !== undefined ? String(b.prefix).trim() : prev.prefix,
    first_name: b.first_name !== undefined ? String(b.first_name).trim() : prev.first_name,
    last_name: b.last_name !== undefined ? String(b.last_name).trim() : prev.last_name,
    full_name: nextFull || prev.full_name,
    assigned_grades,
    role_mode:
      b.role_mode === 'SUPER_ADMIN' || b.role_mode === 'HOMEROOM_TEACHER'
        ? b.role_mode
        : prev.role_mode,
    position: b.position !== undefined ? String(b.position).trim() : prev.position,
    subject_group: b.subject_group !== undefined ? String(b.subject_group).trim() : prev.subject_group,
    phone: b.phone !== undefined ? String(b.phone).trim() : prev.phone,
    email: b.email !== undefined ? String(b.email).trim() : prev.email,
    line_id: b.line_id !== undefined ? String(b.line_id).trim() : prev.line_id,
    employee_code: b.employee_code !== undefined ? String(b.employee_code).trim() : prev.employee_code,
    note: b.note !== undefined ? String(b.note).trim() : prev.note,
    photo_url:
      b.photo_url !== undefined
        ? typeof b.photo_url === 'string'
          ? b.photo_url.slice(0, 450_000)
          : ''
        : prev.photo_url || '',
    status: b.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    updated_at: new Date().toISOString(),
  };

  db.schoolMasterTeachers = list;
  syncHomeroomAssignmentsFromTeachers(db);
  saveDb(db);
  res.json({ ok: true, teacher: list[idx] });
});

masterDirectoryRouter.delete('/teachers/:id', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  if (!access.isSuperAdmin) {
    res.status(403).json({ ok: false, error: 'สงวนสิทธิ์เฉพาะ Super Admin' });
    return;
  }
  db.schoolMasterTeachers = (db.schoolMasterTeachers || []).filter((t) => t.id !== req.params.id);
  syncHomeroomAssignmentsFromTeachers(db);
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});

// ============================================================================
// 5. STUDENT ID CARD PROJECT TEMPLATES (บันทึกต้นแบบบัตรโครงการของครู)
// ============================================================================
masterDirectoryRouter.get('/id-card-templates', authenticateJwt, (_req, res) => {
  const db = getDb();
  res.json({ ok: true, items: db.studentIdCardTemplates || [] });
});

masterDirectoryRouter.post('/id-card-templates', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const b = req.body || {};
  const orientation = (b.orientation === 'PORTRAIT' ? 'PORTRAIT' : 'LANDSCAPE') as 'LANDSCAPE' | 'PORTRAIT';
  const rawW = Number(b.card_width_mm);
  const rawH = Number(b.card_height_mm);
  const rawRadius = Number(b.border_radius_mm);
  const rawLogoSize = Number(b.logo_size_mm);
  const clampNum = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, Number(v.toFixed(1)))) : fallback;

  const entry = {
    id: String(b.id || `idtpl-${Date.now().toString(36)}`),
    name_th: String(b.name_th || 'ต้นแบบบัตรโครงการใหม่').trim(),
    project_title: String(b.project_title || 'บัตรประจำตัวนักเรียน โรงเรียนบ้านหาดเค็ด').trim(),
    school_name_th: String(b.school_name_th || 'โรงเรียนบ้านหาดเค็ด').trim(),
    school_subtitle_th: String(b.school_subtitle_th || 'สังกัด สพป.น่าน เขต 1').trim(),
    footer_text: String(b.footer_text || 'KRUPOCK.COM · Student Smart ID').trim(),
    orientation,
    card_width_mm: clampNum(rawW, 45, 160, orientation === 'PORTRAIT' ? 54 : 85.6),
    card_height_mm: clampNum(rawH, 45, 180, orientation === 'PORTRAIT' ? 85.6 : 54),
    border_radius_mm: clampNum(rawRadius, 0, 10, 2.5),
    theme_key: String(b.theme_key || 'emerald_school'),
    custom_primary_color:
      typeof b.custom_primary_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.custom_primary_color)
        ? b.custom_primary_color
        : '',
    custom_accent_color:
      typeof b.custom_accent_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.custom_accent_color)
        ? b.custom_accent_color
        : '',
    custom_badge_bg:
      typeof b.custom_badge_bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.custom_badge_bg)
        ? b.custom_badge_bg
        : '',
    school_logo_url:
      typeof b.school_logo_url === 'string' ? b.school_logo_url.slice(0, 1_500_000) : '',
    logo_size_mm: clampNum(rawLogoSize, 6, 22, 10),
    custom_bg_data_url:
      typeof b.custom_bg_data_url === 'string' ? b.custom_bg_data_url.slice(0, 1_500_000) : '',
    academic_year: String(b.academic_year || '2569'),
    expiry_label: String(b.expiry_label || '31 มีนาคม 2570'),
    fields_config: {
      showLogo: b.fields_config?.showLogo !== false,
      showPhoto: b.fields_config?.showPhoto !== false,
      showStudentCode: b.fields_config?.showStudentCode !== false,
      showNationalId: Boolean(b.fields_config?.showNationalId ?? true),
      maskNationalIdPdpa: Boolean(b.fields_config?.maskNationalIdPdpa ?? true),
      showBirthDate: Boolean(b.fields_config?.showBirthDate ?? false),
      showPhone: Boolean(b.fields_config?.showPhone ?? true),
      showAddress: Boolean(b.fields_config?.showAddress ?? false),
      showQrCode: b.fields_config?.showQrCode !== false,
      showDirectorSign: Boolean(b.fields_config?.showDirectorSign ?? false),
    },
    created_by: req.authUser?.fullName || 'ครูประจำชั้น',
    updated_at: new Date().toISOString(),
  };
  const list = (db.studentIdCardTemplates || []).filter((t) => t.id !== entry.id);
  db.studentIdCardTemplates = [entry, ...list].slice(0, 30);
  saveDb(db);
  res.status(201).json({ ok: true, item: entry });
});

masterDirectoryRouter.delete('/id-card-templates/:id', authenticateJwt, (req, res) => {
  const db = getDb();
  db.studentIdCardTemplates = (db.studentIdCardTemplates || []).filter(
    (t) => t.id !== req.params.id
  );
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});
