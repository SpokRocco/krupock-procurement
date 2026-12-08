import { Router } from 'express';
import { formatQualityLevelTh, UpsertCurriculumSubjectSchema } from '@obec/shared';
import { flushPendingTursoWrites, getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  findExistingCanonicalPp5,
  syncTimetableLinksAndHoursForDoc,
} from '../utils/pp5CanonicalHelper.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import {
  createDefaultSchoolReportActivities,
  createDefaultSchoolReportHeaderFooter,
  resolveObecIndicatorsForSubject,
} from '../store/curriculumReportDefaults.js';
import { queryObecIndicatorsBank } from '../store/obecIndicatorsBank.js';
import { computeAcademicDocCompletion } from '../store/pp5Defaults.js';
import { convertReportHtmlToDocxBuffer } from '../services/htmlToDocxService.js';
import {
  buildSchoolReportCardsA4Html,
  computeSchoolReportMetrics,
} from '../services/schoolReportExportService.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import { resolveTeacherAccessScope } from '../utils/levelScopeHelper.js';
import type {
  PlatformDatabase,
  SchoolCurriculumSubjectEntity,
  SchoolReportHeaderFooterConfig,
  SchoolReportSubjectScoreRow,
  SchoolStudentReportCardEntity,
  TimetableColorKey,
} from '../types/storeTypes.js';

export const curriculumAndReportRouter = Router();

function normalizeSubjectCode(code: string): string {
  return String(code || '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function isAdminRole(role?: string): boolean {
  return role === 'SUPER_ADMIN' || role === 'EXECUTIVE' || role === 'MODULE_LEAD';
}

function findPp5ScoreForStudent(
  db: PlatformDatabase,
  gradeLevel: string,
  roomNumber: string,
  academicYear: string,
  semester: string,
  studentCode: string,
  studentFullName: string,
  subjectCode: string,
  subjectName: string
): { score: number | null; rtwLabel?: string; traitsLabel?: string } {
  const targetCode = normalizeSubjectCode(subjectCode);
  const matchingDocs = (db.academicDocuments || []).filter(
    (d) =>
      d.grade_level === gradeLevel &&
      d.room_number === roomNumber &&
      d.academic_year === academicYear &&
      d.semester === semester &&
      ((targetCode && normalizeSubjectCode(d.subject_code) === targetCode) ||
        d.subject_name.trim() === subjectName.trim())
  );

  for (const doc of matchingDocs) {
    const stu = doc.students.find(
      (s) =>
        (studentCode && s.studentCode && s.studentCode.trim() === studentCode.trim()) ||
        s.fullName.replace(/\s+/g, '') === studentFullName.replace(/\s+/g, '')
    );
    if (stu) {
      const total =
        Number(stu.formativeScore || 0) +
        Number(stu.midtermScore || 0) +
        Number(stu.finalScore || 0);
      const c3 = stu.traitsScores.filter((v) => v === 3).length;
      const c2 = stu.traitsScores.filter((v) => v === 2).length;
      const c0 = stu.traitsScores.filter((v) => v === 0).length;
      const traitLvl = c0 > 0 ? 0 : c3 >= 5 ? 3 : c3 + c2 >= 5 ? 2 : 1;
      return {
        score: total > 0 ? total : null,
        rtwLabel: formatQualityLevelTh(stu.rtwLevel),
        traitsLabel: formatQualityLevelTh(traitLvl),
      };
    }
  }
  return { score: null };
}

function buildOrHydrateStudentReportCard(
  db: PlatformDatabase,
  studentId: string,
  gradeLevel: string,
  roomNumber: string,
  academicYear: string,
  semester: string,
  forceSyncFromPp5 = false
): SchoolStudentReportCardEntity | null {
  const master = (db.schoolMasterStudents || []).find((s) => s.id === studentId);
  if (!master) return null;

  const curriculum = (db.schoolCurriculumSubjects || [])
    .filter((c) => c.is_active && c.grade_level === gradeLevel)
    .sort((a, b) => a.sort_order - b.sort_order || a.subject_code.localeCompare(b.subject_code));

  const existing = (db.schoolStudentReportCards || []).find(
    (c) =>
      c.student_id === studentId &&
      c.academic_year === academicYear &&
      c.semester === semester
  );

  const defaultHf =
    db.schoolReportDefaultHeaderFooter || createDefaultSchoolReportHeaderFooter(db);
  const nowIso = new Date().toISOString();

  let detectedRtw = existing?.rtw_term1 || 'ผ่านเกณฑ์';
  let detectedTraits = existing?.traits_term1 || 'ผ่านเกณฑ์';

  const scores: SchoolReportSubjectScoreRow[] = curriculum.map((sub) => {
    const prev = existing?.scores.find(
      (r) =>
        normalizeSubjectCode(r.subject_code) === normalizeSubjectCode(sub.subject_code) ||
        r.subject_name === sub.subject_name
    );

    let t1: number | null = prev?.term1_score ?? null;
    let t2: number | null = prev?.term2_score ?? null;

    if (forceSyncFromPp5 || t1 === null) {
      const synced1 = findPp5ScoreForStudent(
        db,
        gradeLevel,
        roomNumber,
        academicYear,
        '1',
        master.student_code,
        master.full_name,
        sub.subject_code,
        sub.subject_name
      );
      if (synced1.score !== null) {
        t1 = synced1.score;
        if (synced1.rtwLabel) detectedRtw = synced1.rtwLabel;
        if (synced1.traitsLabel) detectedTraits = synced1.traitsLabel;
      }
    }

    if (forceSyncFromPp5 || t2 === null) {
      const synced2 = findPp5ScoreForStudent(
        db,
        gradeLevel,
        roomNumber,
        academicYear,
        '2',
        master.student_code,
        master.full_name,
        sub.subject_code,
        sub.subject_name
      );
      if (synced2.score !== null) {
        t2 = synced2.score;
      }
    }

    return {
      subject_code: sub.subject_code,
      subject_name: sub.subject_name,
      learning_area: sub.learning_area,
      subject_kind: sub.subject_kind,
      hours_per_semester: sub.hours_per_semester,
      hours_per_year: sub.hours_per_year,
      credits: sub.credits,
      full_score: 100,
      term1_score: t1,
      term2_score: t2,
    };
  });

  if (existing) {
    return {
      ...existing,
      student_code: master.student_code,
      student_number: master.student_number,
      student_full_name: master.full_name,
      scores,
      rtw_term1: forceSyncFromPp5 ? detectedRtw : existing.rtw_term1,
      traits_term1: forceSyncFromPp5 ? detectedTraits : existing.traits_term1,
      header_footer: { ...defaultHf, ...existing.header_footer },
    };
  }

  return {
    id: `src-${studentId}-${academicYear}-${semester}`,
    student_id: master.id,
    student_code: master.student_code,
    student_number: master.student_number,
    student_full_name: master.full_name,
    grade_level: gradeLevel,
    room_number: roomNumber,
    academic_year: academicYear,
    semester,
    scores,
    total_school_days: 100,
    attended_days: 98,
    rtw_term1: detectedRtw,
    rtw_term2: 'ผ่านเกณฑ์',
    rtw_summary: detectedRtw,
    traits_term1: detectedTraits,
    traits_term2: 'ผ่านเกณฑ์',
    traits_summary: detectedTraits,
    activities: createDefaultSchoolReportActivities(),
    header_footer: {
      ...defaultHf,
      header_term_line: `ภาคเรียนที่ ${semester}   ปีการศึกษา ${academicYear}`,
    },
    updated_by: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
}

// ============================================================================
// 1. SCHOOL CURRICULUM SUBJECT DATABASE CRUD (/api/school-academic/curriculum)
// ============================================================================

curriculumAndReportRouter.get('/obec-indicators', authenticateJwt, (req, res) => {
  const result = queryObecIndicatorsBank({
    grade_level: typeof req.query.grade_level === 'string' ? req.query.grade_level : undefined,
    level_group: typeof req.query.level_group === 'string' ? req.query.level_group : undefined,
    learning_area: typeof req.query.learning_area === 'string' ? req.query.learning_area : undefined,
    subject_code: typeof req.query.subject_code === 'string' ? req.query.subject_code : undefined,
    subject_name: typeof req.query.subject_name === 'string' ? req.query.subject_name : undefined,
    indicator_type: typeof req.query.indicator_type === 'string' ? req.query.indicator_type : undefined,
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
  });

  res.json({
    ok: true,
    totalCount: result.items.length,
    recommendedCount: result.recommendedForSubject.length,
    learningAreas: result.learningAreas,
    grades: result.grades,
    recommendedForSubject: result.recommendedForSubject,
    items: result.items,
  });
});

curriculumAndReportRouter.get('/curriculum', authenticateJwt, (req, res) => {
  const db = getDb();
  const grade = String(req.query.grade_level || 'ALL').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  const all = (db.schoolCurriculumSubjects || []).filter((s) => s.is_active);
  const gradeCounts: Record<string, number> = {};
  for (const s of all) {
    gradeCounts[s.grade_level] = (gradeCounts[s.grade_level] || 0) + 1;
  }

  let items = all;
  if (grade && grade !== 'ALL') {
    items = items.filter((s) => s.grade_level === grade);
  }
  if (q) {
    items = items.filter(
      (s) =>
        s.subject_code.toLowerCase().includes(q) ||
        s.subject_name.toLowerCase().includes(q) ||
        s.learning_area.toLowerCase().includes(q)
    );
  }

  const gradeIdx = (g: string) => {
    const i = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
    return i === -1 ? 99 : i;
  };

  items.sort(
    (a, b) =>
      gradeIdx(a.grade_level) - gradeIdx(b.grade_level) ||
      a.sort_order - b.sort_order ||
      a.subject_code.localeCompare(b.subject_code)
  );

  res.json({
    ok: true,
    totalCount: all.length,
    gradeCounts,
    items,
  });
});

curriculumAndReportRouter.post(
  '/curriculum',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpsertCurriculumSubjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลรายวิชาไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const list = db.schoolCurriculumSubjects || [];
    const nowIso = new Date().toISOString();
    const admin = isAdminRole(req.authUser?.effectiveRole);

    const sameGradeCount = list.filter((s) => s.grade_level === parsed.data.grade_level).length;
    const entity: SchoolCurriculumSubjectEntity = {
      id: `cur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      grade_level: parsed.data.grade_level,
      subject_code: parsed.data.subject_code.trim(),
      subject_name: parsed.data.subject_name.trim(),
      learning_area: parsed.data.learning_area,
      subject_kind: parsed.data.subject_kind,
      hours_per_semester: parsed.data.hours_per_semester,
      hours_per_year: parsed.data.hours_per_year,
      credits: parsed.data.credits,
      color_key: parsed.data.color_key as TimetableColorKey,
      sort_order: parsed.data.sort_order || (sameGradeCount + 1) * 10,
      is_school_standard: admin ? parsed.data.is_school_standard ?? true : false,
      created_by: req.authUser!.id,
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.schoolCurriculumSubjects = [...list, entity];
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'CURRICULUM',
      'SchoolCurriculumSubject',
      `เพิ่มรายวิชา ${entity.subject_code} ${entity.subject_name} (${entity.grade_level})`,
      entity.id
    );

    res.status(201).json({ ok: true, item: entity });
  }
);

curriculumAndReportRouter.put(
  '/curriculum/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpsertCurriculumSubjectSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลอัปเดตรายวิชาไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const list = db.schoolCurriculumSubjects || [];
    const idx = list.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบรายวิชาที่ระบุ' });
      return;
    }

    const target = list[idx];
    const admin = isAdminRole(req.authUser?.effectiveRole);
    if (!admin && target.is_school_standard && target.created_by !== req.authUser?.id) {
      res.status(403).json({
        ok: false,
        error: 'รายวิชาโครงสร้างหลักของโรงเรียนแก้ไขได้เฉพาะผู้ดูแลระบบ (ครูสามารถเพิ่มรายวิชาใหม่ของตนเองได้)',
      });
      return;
    }

    const updated: SchoolCurriculumSubjectEntity = {
      ...target,
      ...parsed.data,
      subject_code: parsed.data.subject_code?.trim() ?? target.subject_code,
      subject_name: parsed.data.subject_name?.trim() ?? target.subject_name,
      color_key: (parsed.data.color_key as TimetableColorKey | undefined) ?? target.color_key,
      updated_at: new Date().toISOString(),
    };

    list[idx] = updated;
    db.schoolCurriculumSubjects = list;
    saveDb(db);
    res.json({ ok: true, item: updated });
  }
);

curriculumAndReportRouter.delete(
  '/curriculum/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'delete'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.schoolCurriculumSubjects || [];
    const target = list.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบรายวิชา' });
      return;
    }
    const admin = isAdminRole(req.authUser?.effectiveRole);
    if (!admin && target.is_school_standard && target.created_by !== req.authUser?.id) {
      res.status(403).json({
        ok: false,
        error: 'รายวิชาโครงสร้างหลักของโรงเรียนลบได้เฉพาะผู้ดูแลระบบเท่านั้น',
      });
      return;
    }

    db.schoolCurriculumSubjects = list.filter((s) => s.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true, deletedId: target.id });
  }
);

// ============================================================================
// 2. SCHOOL-FORMAT INDIVIDUAL REPORT CARDS (1-PAGE A4 PORTRAIT TH SARABUN 16PT)
// ============================================================================

curriculumAndReportRouter.get('/school-reports', authenticateJwt, (req, res) => {
  const db = getDb();
  const gradeLevel = String(req.query.grade_level || 'ม.1').trim();
  const roomNumber = String(req.query.room_number || '1').trim();
  const academicYear = String(
    req.query.academic_year || db.academicSchoolConfig?.academic_year || '2569'
  ).trim();
  const semester = String(
    req.query.semester || db.academicSchoolConfig?.semester || '1'
  ).trim();

  const classStudents = (db.schoolMasterStudents || [])
    .filter(
      (s) => s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
    )
    .sort((a, b) => a.student_number - b.student_number);

  const curriculum = (db.schoolCurriculumSubjects || [])
    .filter((c) => c.is_active && c.grade_level === gradeLevel)
    .sort((a, b) => a.sort_order - b.sort_order || a.subject_code.localeCompare(b.subject_code));

  const items = classStudents
    .map((s) =>
      buildOrHydrateStudentReportCard(db, s.id, gradeLevel, roomNumber, academicYear, semester, false)
    )
    .filter((x): x is SchoolStudentReportCardEntity => Boolean(x))
    .map((card) => {
      const m = computeSchoolReportMetrics(card.scores, card.grade_level);
      return {
        ...card,
        gpa_term1: m.gpaTerm1,
        gpa_yearly: m.gpaYearly,
      };
    });

  res.json({
    ok: true,
    grade_level: gradeLevel,
    room_number: roomNumber,
    academic_year: academicYear,
    semester,
    curriculum,
    defaultHeaderFooter:
      db.schoolReportDefaultHeaderFooter || createDefaultSchoolReportHeaderFooter(db),
    items,
  });
});

curriculumAndReportRouter.put(
  '/school-reports/header-footer',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const cur = db.schoolReportDefaultHeaderFooter || createDefaultSchoolReportHeaderFooter(db);
    const incoming = (req.body?.header_footer || req.body || {}) as Partial<SchoolReportHeaderFooterConfig>;
    const next: SchoolReportHeaderFooterConfig = {
      ...cur,
      ...incoming,
      font_size_pt:
        Number(incoming.font_size_pt) >= 12 && Number(incoming.font_size_pt) <= 20
          ? Number(incoming.font_size_pt)
          : cur.font_size_pt,
    };

    db.schoolReportDefaultHeaderFooter = next;
    if (req.body?.applyToClass) {
      const { grade_level, room_number, academic_year, semester } = req.body.applyToClass as {
        grade_level?: string;
        room_number?: string;
        academic_year?: string;
        semester?: string;
      };
      for (const card of db.schoolStudentReportCards || []) {
        if (
          (!grade_level || card.grade_level === grade_level) &&
          (!room_number || card.room_number === room_number) &&
          (!academic_year || card.academic_year === academic_year) &&
          (!semester || card.semester === semester)
        ) {
          card.header_footer = { ...next };
          card.updated_at = new Date().toISOString();
        }
      }
    }

    saveDb(db);
    res.json({ ok: true, header_footer: next });
  }
);

curriculumAndReportRouter.post(
  '/school-reports/sync-from-pp5',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const gradeLevel = String(req.body?.grade_level || 'ม.1').trim();
    const roomNumber = String(req.body?.room_number || '1').trim();
    const academicYear = String(
      req.body?.academic_year || db.academicSchoolConfig?.academic_year || '2569'
    ).trim();
    const semester = String(
      req.body?.semester || db.academicSchoolConfig?.semester || '1'
    ).trim();

    const classStudents = (db.schoolMasterStudents || [])
      .filter(
        (s) => s.status === 'ACTIVE' && s.grade_level === gradeLevel && s.room_number === roomNumber
      )
      .sort((a, b) => a.student_number - b.student_number);

    const list = db.schoolStudentReportCards || [];
    let syncedCount = 0;
    const nowIso = new Date().toISOString();

    for (const s of classStudents) {
      const hydrated = buildOrHydrateStudentReportCard(
        db,
        s.id,
        gradeLevel,
        roomNumber,
        academicYear,
        semester,
        true
      );
      if (!hydrated) continue;
      hydrated.updated_by = req.authUser!.id;
      hydrated.updated_at = nowIso;

      const idx = list.findIndex(
        (c) =>
          c.student_id === s.id &&
          c.academic_year === academicYear &&
          c.semester === semester
      );
      if (idx >= 0) list[idx] = hydrated;
      else list.push(hydrated);
      syncedCount += 1;
    }

    db.schoolStudentReportCards = list;
    saveDb(db);
    res.json({ ok: true, syncedCount });
  }
);

curriculumAndReportRouter.put(
  '/school-reports/:studentId',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const studentId = String(req.params.studentId);
    const body = (req.body || {}) as Partial<SchoolStudentReportCardEntity>;
    const gradeLevel = String(body.grade_level || 'ม.1');
    const roomNumber = String(body.room_number || '1');
    const academicYear = String(body.academic_year || db.academicSchoolConfig?.academic_year || '2569');
    const semester = String(body.semester || db.academicSchoolConfig?.semester || '1');

    const base = buildOrHydrateStudentReportCard(
      db,
      studentId,
      gradeLevel,
      roomNumber,
      academicYear,
      semester,
      false
    );
    if (!base) {
      res.status(404).json({ ok: false, error: 'ไม่พบนักเรียนในฐานข้อมูลโรงเรียน' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updated: SchoolStudentReportCardEntity = {
      ...base,
      scores: Array.isArray(body.scores) ? body.scores : base.scores,
      total_school_days:
        body.total_school_days !== undefined ? Number(body.total_school_days) || 100 : base.total_school_days,
      attended_days:
        body.attended_days !== undefined ? Number(body.attended_days) || 0 : base.attended_days,
      rtw_term1: body.rtw_term1 ?? base.rtw_term1,
      rtw_term2: body.rtw_term2 ?? base.rtw_term2,
      rtw_summary: body.rtw_summary ?? base.rtw_summary,
      traits_term1: body.traits_term1 ?? base.traits_term1,
      traits_term2: body.traits_term2 ?? base.traits_term2,
      traits_summary: body.traits_summary ?? base.traits_summary,
      activities: Array.isArray(body.activities) ? body.activities : base.activities,
      header_footer: body.header_footer
        ? { ...base.header_footer, ...body.header_footer }
        : base.header_footer,
      updated_by: req.authUser!.id,
      updated_at: nowIso,
    };

    const list = db.schoolStudentReportCards || [];
    const idx = list.findIndex(
      (c) =>
        c.student_id === studentId &&
        c.academic_year === academicYear &&
        c.semester === semester
    );
    if (idx >= 0) list[idx] = updated;
    else list.push(updated);
    db.schoolStudentReportCards = list;
    saveDb(db);

    const metrics = computeSchoolReportMetrics(updated.scores, updated.grade_level);
    res.json({
      ok: true,
      item: {
        ...updated,
        gpa_term1: metrics.gpaTerm1,
        gpa_yearly: metrics.gpaYearly,
      },
    });
  }
);

function collectCardsForExport(
  db: PlatformDatabase,
  body: Record<string, unknown>
): SchoolStudentReportCardEntity[] {
  const gradeLevel = String(body.grade_level || 'ม.1');
  const roomNumber = String(body.room_number || '1');
  const academicYear = String(body.academic_year || db.academicSchoolConfig?.academic_year || '2569');
  const semester = String(body.semester || db.academicSchoolConfig?.semester || '1');
  const hfOverride = body.header_footer as Partial<SchoolReportHeaderFooterConfig> | undefined;

  // If a single draft card was passed directly (live preview of unsaved edits!), render it immediately!
  if (body.draftCard && typeof body.draftCard === 'object') {
    const draft = body.draftCard as SchoolStudentReportCardEntity;
    return [
      {
        ...draft,
        header_footer: hfOverride
          ? { ...draft.header_footer, ...hfOverride }
          : draft.header_footer,
      },
    ];
  }

  const studentIds = Array.isArray(body.studentIds)
    ? (body.studentIds as string[])
    : null;

  const classStudents = (db.schoolMasterStudents || [])
    .filter(
      (s) =>
        s.status === 'ACTIVE' &&
        s.grade_level === gradeLevel &&
        s.room_number === roomNumber &&
        (!studentIds || studentIds.includes(s.id))
    )
    .sort((a, b) => a.student_number - b.student_number);

  return classStudents
    .map((s) =>
      buildOrHydrateStudentReportCard(db, s.id, gradeLevel, roomNumber, academicYear, semester, false)
    )
    .filter((x): x is SchoolStudentReportCardEntity => Boolean(x))
    .map((c) => ({
      ...c,
      header_footer: hfOverride ? { ...c.header_footer, ...hfOverride } : c.header_footer,
    }));
}

curriculumAndReportRouter.post('/school-reports/export/html', authenticateJwt, (req, res) => {
  const db = getDb();
  const cards = collectCardsForExport(db, req.body || {});
  if (cards.length === 0) {
    res.status(404).json({ ok: false, error: 'ไม่พบรายชื่อนักเรียนในชั้นที่เลือกสำหรับสร้างรายงาน' });
    return;
  }
  const html = buildSchoolReportCardsA4Html(cards, {
    forWord: false,
    logoUrl: db.siteSettings?.logo_light_url || '',
  });
  const baseName =
    cards.length === 1
      ? `รายงานผลการเรียน_${cards[0].student_full_name}_${cards[0].grade_level}_${cards[0].room_number}`
      : `รายงานผลการเรียนทั้งชั้น_${cards[0].grade_level}_${cards[0].room_number}_ภาค_${cards[0].semester}_${cards[0].academic_year}`;
  res.json({
    ok: true,
    pageCount: cards.length,
    file_base_name: baseName.replace(/[/\\?%*:|"<>]/g, '_'),
    html,
  });
});

curriculumAndReportRouter.post(
  '/curriculum/:id/sync-pp5',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const sub = (db.schoolCurriculumSubjects || []).find((s) => s.id === req.params.id && s.is_active);
    if (!sub) {
      res.status(404).json({ ok: false, error: 'ไม่พบรายวิชาในโครงสร้างหลักสูตร' });
      return;
    }

    const cfg = db.academicSchoolConfig;
    const academicYear = String(req.body?.academic_year || cfg?.academic_year || '2569').trim();
    const semester = String(req.body?.semester || cfg?.semester || '1').trim();
    const roomNumber = String(req.body?.room_number || '1').trim();

    // Return existing canonical ปพ.5 if already synced for this grade/subject/term (1 book per term!)
    const existing = findExistingCanonicalPp5(db, {
      academic_year: academicYear,
      semester,
      grade_level: sub.grade_level,
      room_number: roomNumber,
      subject_code: sub.subject_code,
      subject_name: sub.subject_name,
    });
    if (existing) {
      syncTimetableLinksAndHoursForDoc(db, existing);
      saveDb(db);
      await flushPendingTursoWrites();
      res.json({ ok: true, created: false, doc: existing });
      return;
    }

    const classStudents = (db.schoolMasterStudents || [])
      .filter((s) => s.status === 'ACTIVE' && s.grade_level === sub.grade_level)
      .sort((a, b) => a.student_number - b.student_number);

    const obecSeeds = resolveObecIndicatorsForSubject(
      sub.grade_level,
      sub.subject_code,
      sub.subject_name,
      sub
    );
    const indicators =
      obecSeeds && obecSeeds.length > 0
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
              code: `${sub.subject_code} ข้อ 1`,
              description: 'ความรู้ความเข้าใจตามมาตรฐานการเรียนรู้',
              maxScore: 30,
            },
            {
              id: 'ind2',
              orderNo: 2,
              code: `${sub.subject_code} ข้อ 2`,
              description: 'ทักษะกระบวนการปฏิบัติและการประยุกต์ใช้',
              maxScore: 30,
            },
          ];

    const emptyScores: Record<string, number> = {};
    indicators.forEach((ind) => {
      emptyScores[ind.id] = 0;
    });

    const isPrimary = sub.grade_level.startsWith('ป.') || sub.grade_level.startsWith('อ.');
    const nowIso = new Date().toISOString();
    const doc = {
      id: `adoc-cur-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      doc_type: 'PP5_SUBJECT' as const,
      title_th: `ปพ.5 ${sub.subject_code} ${sub.subject_name} ชั้น ${sub.grade_level} ภาค ${semester}/${academicYear}`,
      school_name: cfg?.school_name || db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด',
      affiliation: cfg?.affiliation || db.settings.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      academic_year: academicYear,
      semester,
      grade_level: sub.grade_level,
      room_number: roomNumber,
      subject_code: sub.subject_code,
      subject_name: sub.subject_name,
      learning_area: sub.learning_area,
      subject_kind: sub.subject_kind,
      credits: sub.credits,
      total_hours: sub.hours_per_semester,
      teacher_name: req.authUser!.fullName,
      head_dept_name: '',
      registrar_name: cfg?.registrar_name || '',
      academic_head_name: cfg?.academic_head_name || '',
      director_name: cfg?.director_name || db.settings.directorName || '',
      eval_period_mode: (isPrimary ? 'YEARLY' : 'SEMESTER') as 'YEARLY' | 'SEMESTER',
      rounding_policy: 'NO_ROUND' as const,
      score_ratio: { formative: 60, midterm: 20, final: 20, passIndicatorPct: 50 },
      indicators,
      students: classStudents.map((ms, idx) => ({
        id: `stu-${ms.id}`,
        no: ms.student_number || idx + 1,
        studentCode: ms.student_code,
        fullName: ms.full_name,
        attendedHours: 0,
        indicatorScores: { ...emptyScores },
        formativeScore: 0,
        midtermScore: 0,
        finalScore: 0,
        specialStatus: '' as const,
        retest1: '',
        retest2: '',
        finalAfterRetest: '',
        traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
        rtwLevel: 3,
        note: '',
      })),
      attendance_sessions: [],
      extra_config: { sourceCurriculumId: sub.id },
      completion_pct: 0,
      status: 'DRAFT' as const,
      share_token: null,
      share_enabled: false,
      share_default_mode: 'FULL_PP5' as const,
      share_views: 0,
      share_logs: [],
      created_by: req.authUser!.id,
      created_at: nowIso,
      updated_at: nowIso,
    };
    doc.completion_pct = computeAcademicDocCompletion(doc).pct;
    db.academicDocuments = [doc, ...(db.academicDocuments || [])];
    syncTimetableLinksAndHoursForDoc(db, doc);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'ACADEMIC_PP5',
      'AcademicDocument',
      `ซิงค์รายวิชา ${sub.subject_code} ${sub.subject_name} (${sub.grade_level}) สู่เล่ม ปพ.5 (${indicators.length} ตัวชี้วัด · นักเรียน ${doc.students.length} คน)`,
      doc.id
    );

    res.status(201).json({ ok: true, created: true, doc });
  }
);

curriculumAndReportRouter.post('/school-reports/export/word', authenticateJwt, async (req, res) => {
  const db = getDb();
  const cards = collectCardsForExport(db, req.body || {});
  if (cards.length === 0) {
    res.status(404).json({ ok: false, error: 'ไม่พบรายชื่อนักเรียนในชั้นที่เลือก' });
    return;
  }
  const html = buildSchoolReportCardsA4Html(cards, {
    forWord: true,
    logoUrl: db.siteSettings?.logo_light_url || '',
  });
  const baseName =
    cards.length === 1
      ? `รายงานผลการเรียน_${cards[0].student_full_name}_${cards[0].grade_level}`
      : `รายงานผลการเรียนทั้งชั้น_${cards[0].grade_level}`;
  const docxBuf = await convertReportHtmlToDocxBuffer(html, {
    title: baseName,
    orientation: 'portrait',
  });
  const safeName = encodeURIComponent(`${baseName.replace(/[/\\?%*:|"<>]/g, '_')}.docx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="school-report.docx"; filename*=UTF-8''${safeName}`
  );
  res.send(docxBuf);
});

// ============================================================================
// 3. LEVEL-GROUP GRADE SUBMISSION SUMMARY (รายงานสรุปส่งเกรดทั้งช่วงชั้น ปพ.)
// ============================================================================
const LEVEL_GROUP_GRADES: Record<string, { labelTh: string; grades: string[] }> = {
  EARLY_CHILDHOOD: { labelTh: 'ปฐมวัย (อ.2–อ.3)', grades: ['อ.2', 'อ.3'] },
  LOWER_PRIMARY: { labelTh: 'ประถมศึกษาตอนต้น (ป.1–ป.3)', grades: ['ป.1', 'ป.2', 'ป.3'] },
  UPPER_PRIMARY: { labelTh: 'ประถมศึกษาตอนปลาย (ป.4–ป.6)', grades: ['ป.4', 'ป.5', 'ป.6'] },
  LOWER_SECONDARY: { labelTh: 'มัธยมศึกษาตอนต้น (ม.1–ม.3)', grades: ['ม.1', 'ม.2', 'ม.3'] },
};

curriculumAndReportRouter.get('/school-reports/level-summary', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const requestedLevel = String(req.query.level_group || access.homeroomLevelGroup).trim();
  const levelGroup = access.isAdmin ? requestedLevel : access.homeroomLevelGroup;
  const academicYear = String(
    req.query.academic_year || db.academicSchoolConfig?.academic_year || '2569'
  ).trim();
  const semester = String(
    req.query.semester || db.academicSchoolConfig?.semester || '1'
  ).trim();

  const meta = LEVEL_GROUP_GRADES[levelGroup] || LEVEL_GROUP_GRADES.LOWER_SECONDARY;
  const activeStudents = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && meta.grades.includes(s.grade_level)
  );

  const classes = meta.grades.map((g) => {
    const classStudents = activeStudents
      .filter((s) => s.grade_level === g)
      .sort((a, b) => a.room_number.localeCompare(b.room_number) || a.student_number - b.student_number);
    const cards = (db.schoolStudentReportCards || []).filter(
      (c) =>
        c.grade_level === g &&
        c.academic_year === academicYear &&
        c.semester === semester
    );
    const cardMap = new Map(cards.map((c) => [c.student_id, c]));
    const pp5Docs = (db.academicDocuments || []).filter(
      (d) =>
        d.grade_level === g &&
        d.academic_year === academicYear &&
        d.semester === semester
    );

    let sumGpa = 0;
    let gradedStudents = 0;
    let passedStudents = 0;

    const studentRows = classStudents.map((stu) => {
      const card = cardMap.get(stu.id);
      const metrics = card ? computeSchoolReportMetrics(card.scores, g) : null;
      const gpa = metrics ? metrics.gpaTerm1 : 0;
      const scoredSubjects = card
        ? card.scores.filter((sc) => sc.term1_score !== null && sc.term1_score !== undefined).length
        : 0;
      if (scoredSubjects > 0) {
        gradedStudents += 1;
        sumGpa += gpa;
        if (gpa >= 1) passedStudents += 1;
      }
      return {
        student_id: stu.id,
        student_number: stu.student_number,
        student_code: stu.student_code,
        full_name: stu.full_name,
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        scored_subjects: scoredSubjects,
        total_subjects: card?.scores.length || 0,
        gpa_term1: gpa,
        rtw_summary: card?.rtw_summary || 'ดี',
        traits_summary: card?.traits_summary || 'ดีเยี่ยม',
      };
    });

    return {
      grade_level: g,
      student_count: classStudents.length,
      pp5_docs_count: pp5Docs.length,
      graded_students: gradedStudents,
      avg_gpa: gradedStudents > 0 ? Number((sumGpa / gradedStudents).toFixed(2)) : 0,
      pass_pct: gradedStudents > 0 ? Number(((passedStudents / gradedStudents) * 100).toFixed(1)) : 0,
      students: studentRows,
    };
  });

  res.json({
    ok: true,
    accessScope: {
      isAdmin: access.isAdmin,
      homeroomLevelGroup: access.homeroomLevelGroup,
      homeroomLevelLabel: access.homeroomLevelLabel,
    },
    level_group: levelGroup,
    level_label: meta.labelTh,
    academic_year: academicYear,
    semester,
    total_students: activeStudents.length,
    classes,
  });
});
