import crypto from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { AttendancePenCodeSchema, UpsertAcademicDocSchema } from '@obec/shared';
import { flushPendingTursoWrites, getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  deduplicatePp5DocumentsInPlace,
  findExistingCanonicalPp5,
  isSingleBookDocType,
  syncTimetableLinksAndHoursForDoc,
} from '../utils/pp5CanonicalHelper.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import {
  computeAcademicDocCompletion,
  recalculateStudentAttendanceFromSessions,
} from '../store/pp5Defaults.js';
import {
  buildPp5A4HtmlDocument,
  buildPp5ExcelBuffer,
  type Pp5ExportMode,
} from '../services/pp5DocumentExportService.js';
import { convertReportHtmlToDocxBuffer } from '../services/htmlToDocxService.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import { LEVEL_GROUP_META, type LevelGroupKey } from '../utils/levelScopeHelper.js';
import type {
  AcademicDocumentEntity,
  SocialSharePlatform,
} from '../types/storeTypes.js';

export const academicDocRouter = Router();

const VALID_EXPORT_MODES: Pp5ExportMode[] = [
  'FULL_PP5',
  'RANKING',
  'INDIVIDUAL_PP6',
  'TRAITS_SUMMARY',
];

const VALID_SOCIAL_PLATFORMS: SocialSharePlatform[] = [
  'LINE',
  'FACEBOOK',
  'X',
  'EMAIL',
  'NATIVE_PDF',
  'COPY_LINK',
  'QR_CODE',
];

function parseExportMode(raw: unknown, fallback: Pp5ExportMode = 'FULL_PP5'): Pp5ExportMode {
  const s = String(raw || '').toUpperCase();
  return (VALID_EXPORT_MODES as string[]).includes(s) ? (s as Pp5ExportMode) : fallback;
}

function buildModeFileTitle(doc: AcademicDocumentEntity, mode: Pp5ExportMode): string {
  const suffix = `${doc.subject_name || doc.title_th}_${doc.grade_level}_${doc.room_number}_ภาค_${doc.semester}_${doc.academic_year}`.replace(
    /[/\\?%*:|"<>]/g,
    '_'
  );
  if (mode === 'RANKING') return `แบบสรุปคะแนนรายชั้น_${suffix}`;
  if (mode === 'INDIVIDUAL_PP6') return `ใบแจ้งผลการเรียนรายบุคคล_${suffix}`;
  if (mode === 'TRAITS_SUMMARY') return `สรุปคุณลักษณะ8ข้อ_${suffix}`;
  return doc.title_th.replace(/[/\\?%*:|"<>]/g, '_');
}

function resolveOrigin(req: { headers: Record<string, unknown>; body?: Record<string, unknown>; query?: Record<string, unknown> }): string {
  const candidate =
    String(req.body?.origin || req.query?.origin || req.headers.origin || '').trim();
  if (/^https?:\/\/[a-zA-Z0-9._:-]+$/.test(candidate)) {
    return candidate.replace(/\/$/, '');
  }
  return 'https://krupock-procurement.vercel.app';
}

// ============================================================================
// PUBLIC (UNAUTHENTICATED) SHARED REPORT ENDPOINTS — MUST BE ABOVE /:id ROUTES
// ============================================================================

/**
 * Public read-only view for a PDPA-enabled shared academic report (/share/pp5/:token)
 */
academicDocRouter.get('/shared/:token', (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!token) {
    res.status(400).json({ ok: false, error: 'โทเค็นลิงก์แชร์ไม่ถูกต้อง' });
    return;
  }

  const db = getDb();
  const doc = (db.academicDocuments || []).find(
    (d) => d.share_token === token && d.share_enabled === true
  );
  if (!doc) {
    res.status(404).json({
      ok: false,
      error: 'ลิงก์รายงานนี้ถูกปิดการแชร์เพื่อคุ้มครองข้อมูลส่วนบุคคล (PDPA) หรือไม่พบในระบบ',
    });
    return;
  }

  const mode = parseExportMode(req.query.mode, doc.share_default_mode || 'FULL_PP5');
  doc.share_views = (doc.share_views || 0) + 1;
  saveDb(db);

  const html = buildPp5A4HtmlDocument(doc, mode, {
    forWord: false,
    logoUrl: db.siteSettings?.logo_light_url || '',
    schoolConfig: db.academicSchoolConfig,
  });

  res.json({
    ok: true,
    mode,
    title: doc.title_th,
    file_base_name: buildModeFileTitle(doc, mode),
    school_name: doc.school_name,
    affiliation: doc.affiliation,
    subject_name: doc.subject_name,
    subject_code: doc.subject_code,
    grade_level: doc.grade_level,
    room_number: doc.room_number,
    semester: doc.semester,
    academic_year: doc.academic_year,
    teacher_name: doc.teacher_name,
    share_views: doc.share_views,
    html,
  });
});

/**
 * Public Word Office 365 / Google Docs (.docx) download for a PDPA-enabled shared report
 */
academicDocRouter.get('/shared/:token/word', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const db = getDb();
  const doc = (db.academicDocuments || []).find(
    (d) => d.share_token === token && d.share_enabled === true
  );
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ลิงก์รายงานนี้ถูกปิดการแชร์หรือไม่พบในระบบ' });
    return;
  }
  const mode = parseExportMode(req.query.mode, doc.share_default_mode || 'FULL_PP5');
  const html = buildPp5A4HtmlDocument(doc, mode, {
    forWord: true,
    logoUrl: db.siteSettings?.logo_light_url || '',
    schoolConfig: db.academicSchoolConfig,
  });
  const baseName = buildModeFileTitle(doc, mode);
  const docxBuf = await convertReportHtmlToDocxBuffer(html, {
    title: baseName,
    orientation: mode === 'FULL_PP5' ? 'landscape' : 'portrait',
  });
  const safeName = encodeURIComponent(`${baseName}.docx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="pp5-shared.docx"; filename*=UTF-8''${safeName}`
  );
  res.send(docxBuf);
});

/**
 * Public Excel (.xlsx) download for a PDPA-enabled shared report
 */
academicDocRouter.get('/shared/:token/excel', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const db = getDb();
  const doc = (db.academicDocuments || []).find(
    (d) => d.share_token === token && d.share_enabled === true
  );
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ลิงก์รายงานนี้ถูกปิดการแชร์หรือไม่พบในระบบ' });
    return;
  }
  const buf = await buildPp5ExcelBuffer(doc);
  const safeName = encodeURIComponent(`${buildModeFileTitle(doc, 'FULL_PP5')}.xlsx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="pp5-shared.xlsx"; filename*=UTF-8''${safeName}`
  );
  res.send(buf);
});

// ============================================================================
// AUTHENTICATED ACADEMIC DOCUMENT MANAGEMENT & EXPORT ROUTES
// ============================================================================

// List all academic evaluation documents (ปพ.4-8 / อบ.1-3) with academic_year & semester filters
academicDocRouter.get('/', authenticateJwt, (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const docType = String(req.query.doc_type || 'ALL');
  const status = String(req.query.status || 'ALL');
  const academicYear = String(req.query.academic_year || 'ALL').trim();
  const semester = String(req.query.semester || 'ALL').trim();
  const gradeLevel = String(req.query.grade_level || 'ALL').trim();

  const allDocs = [...(db.academicDocuments || [])];
  const availableYears = Array.from(
    new Set(allDocs.map((d) => String(d.academic_year || '').trim()).filter(Boolean))
  ).sort((a, b) => b.localeCompare(a));

  let items = allDocs;
  if (docType && docType !== 'ALL') {
    items = items.filter((d) => d.doc_type === docType);
  }
  if (status && status !== 'ALL') {
    items = items.filter((d) => d.status === status);
  }
  if (academicYear && academicYear !== 'ALL') {
    items = items.filter((d) => String(d.academic_year || '').trim() === academicYear);
  }
  if (semester && semester !== 'ALL') {
    items = items.filter((d) => String(d.semester || '').trim() === semester);
  }
  if (gradeLevel && gradeLevel !== 'ALL') {
    items = items.filter((d) => String(d.grade_level || '').trim() === gradeLevel);
  }
  if (q) {
    items = items.filter(
      (d) =>
        d.title_th.toLowerCase().includes(q) ||
        d.subject_name.toLowerCase().includes(q) ||
        d.subject_code.toLowerCase().includes(q) ||
        d.grade_level.toLowerCase().includes(q) ||
        d.academic_year.toLowerCase().includes(q)
    );
  }

  items.sort(
    (a, b) =>
      String(b.academic_year || '').localeCompare(String(a.academic_year || '')) ||
      String(b.semester || '').localeCompare(String(a.semester || '')) ||
      b.updated_at.localeCompare(a.updated_at)
  );
  res.json({ ok: true, availableYears, items });
});

/**
 * GET /api/academic-docs/archive
 * Historical ปพ.5 archive grouped by Academic Year -> Semester for retroactive downloads
 * even after moving into a new academic year!
 */
academicDocRouter.get('/archive', authenticateJwt, (req, res) => {
  const db = getDb();
  const filterYear = String(req.query.academic_year || 'ALL').trim();
  const allDocs = [...(db.academicDocuments || [])];

  const yearMap = new Map<
    string,
    {
      academic_year: string;
      total_docs: number;
      completed_docs: number;
      semesters: Map<
        string,
        {
          semester: string;
          label_th: string;
          docs: Array<
            AcademicDocumentEntity & {
              weekly_hours: number;
              linked_slot_count: number;
              schedule_labels: string[];
            }
          >;
          timetable_snapshots: Array<{
            term_key: string;
            teacher_user_id: string;
            slot_count: number;
            total_hours_per_week: number;
            unique_subject_count: number;
            saved_at: string;
          }>;
        }
      >;
    }
  >();

  const ensureYearTerm = (y: string, s: string) => {
    const year = y || '2569';
    const sem = s || '1';
    let yr = yearMap.get(year);
    if (!yr) {
      yr = {
        academic_year: year,
        total_docs: 0,
        completed_docs: 0,
        semesters: new Map(),
      };
      yearMap.set(year, yr);
    }
    let term = yr.semesters.get(sem);
    if (!term) {
      term = {
        semester: sem,
        label_th: `ภาคเรียนที่ ${sem} ปีการศึกษา ${year}`,
        docs: [],
        timetable_snapshots: [],
      };
      yr.semesters.set(sem, term);
    }
    return { yr, term };
  };

  for (const doc of allDocs) {
    const y = String(doc.academic_year || '2569').trim();
    const s = String(doc.semester || '1').trim();
    if (filterYear !== 'ALL' && y !== filterYear) continue;
    const { yr, term } = ensureYearTerm(y, s);
    yr.total_docs += 1;
    if (doc.completion_pct >= 100 || doc.status === 'COMPLETED' || doc.status === 'APPROVED') {
      yr.completed_docs += 1;
    }
    const extra = (doc.extra_config || {}) as Record<string, unknown>;
    term.docs.push({
      ...doc,
      weekly_hours: Number(extra.weeklyHours || 0),
      linked_slot_count: Number(extra.linkedSlotCount || 0),
      schedule_labels: Array.isArray(extra.weeklyScheduleLabels)
        ? (extra.weeklyScheduleLabels as string[])
        : [],
    });
  }

  for (const snap of db.timetableTermSnapshots || []) {
    const y = String(snap.academic_year || '2569').trim();
    const s = String(snap.semester || '1').trim();
    if (filterYear !== 'ALL' && y !== filterYear) continue;
    const { term } = ensureYearTerm(y, s);
    term.timetable_snapshots.push({
      term_key: snap.term_key,
      teacher_user_id: snap.teacher_user_id,
      slot_count: snap.slot_count,
      total_hours_per_week: snap.total_hours_per_week,
      unique_subject_count: snap.unique_subject_count,
      saved_at: snap.saved_at,
    });
  }

  const years = Array.from(yearMap.values())
    .sort((a, b) => b.academic_year.localeCompare(a.academic_year))
    .map((yr) => ({
      academic_year: yr.academic_year,
      total_docs: yr.total_docs,
      completed_docs: yr.completed_docs,
      semesters: Array.from(yr.semesters.values())
        .sort((a, b) => b.semester.localeCompare(a.semester))
        .map((tm) => ({
          ...tm,
          docs: tm.docs.sort(
            (a, b) =>
              a.grade_level.localeCompare(b.grade_level) ||
              a.subject_name.localeCompare(b.subject_name)
          ),
        })),
    }));

  const availableYears = Array.from(
    new Set([
      ...allDocs.map((d) => String(d.academic_year || '').trim()).filter(Boolean),
      ...(db.timetableTermSnapshots || []).map((s) => String(s.academic_year || '').trim()).filter(Boolean),
      String(db.academicSchoolConfig?.academic_year || '2569').trim(),
    ])
  ).sort((a, b) => b.localeCompare(a));

  res.json({
    ok: true,
    activeAcademicYear: db.academicSchoolConfig?.academic_year || '2569',
    activeSemester: db.academicSchoolConfig?.semester || '1',
    availableYears,
    totalDocs: allDocs.length,
    years,
  });
});

/**
 * POST /api/academic-docs/deduplicate
 * Merges any duplicate ปพ.5 books for the same (academic_year, semester, grade_level, subject)
 * into ONE canonical book and re-links all matching timetable slots, persisting directly to Supabase.
 */
academicDocRouter.post(
  '/deduplicate',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const result = deduplicatePp5DocumentsInPlace(db);
    saveDb(db);
    await flushPendingTursoWrites();

    if (result.mergedGroupsCount > 0) {
      logAudit(
        req.authUser!,
        'UPDATE',
        'ACADEMIC_PP5',
        'AcademicDocument',
        `รวมเล่ม ปพ.5 ซ้ำซ้อนอัตโนมัติ ${result.mergedGroupsCount} รายวิชา (ลดเล่มซ้ำ ${result.removedDocIds.length} เล่ม · เชื่อมตารางสอน ${result.relinkedSlotCount} คาบ)`,
        undefined,
        { mergedSummaries: result.mergedSummaries }
      );
    }

    res.json({
      ok: true,
      ...result,
      totalDocsRemaining: (db.academicDocuments || []).length,
    });
  }
);

academicDocRouter.get('/:id', authenticateJwt, (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสารประเมินผลที่ระบุ' });
    return;
  }
  const completion = computeAcademicDocCompletion(doc);
  res.json({ ok: true, item: doc, completion });
});

academicDocRouter.post(
  '/',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const parsed = UpsertAcademicDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลเอกสารไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const cfg = db.academicSchoolConfig;
    const nowIso = new Date().toISOString();

    // Enforce 1 ปพ.5 per (academic_year, semester, grade_level, subject) unless explicitly allowed
    if (isSingleBookDocType(parsed.data.doc_type) && req.body?.allowDuplicate !== true) {
      const existingCanonical = findExistingCanonicalPp5(db, {
        doc_type: parsed.data.doc_type,
        academic_year: parsed.data.academic_year,
        semester: parsed.data.semester,
        grade_level: parsed.data.grade_level,
        room_number: parsed.data.room_number,
        subject_code: parsed.data.subject_code,
        subject_name: parsed.data.subject_name,
      });
      if (existingCanonical) {
        syncTimetableLinksAndHoursForDoc(db, existingCanonical);
        saveDb(db);
        await flushPendingTursoWrites();
        res.status(200).json({
          ok: true,
          reusedExisting: true,
          item: existingCanonical,
          completion: computeAcademicDocCompletion(existingCanonical),
        });
        return;
      }
    }

    // Auto-import active students for this grade_level/room_number from School Master Roster when students list is empty
    const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);
    let initialStudents = parsed.data.students || [];
    if (initialStudents.length === 0) {
      const rosterMatches = (db.schoolMasterStudents || [])
        .filter(
          (s) =>
            s.status === 'ACTIVE' &&
            s.grade_level === parsed.data.grade_level &&
            (!showRoom || s.room_number === parsed.data.room_number)
        )
        .sort((a, b) => a.student_number - b.student_number);

      initialStudents = rosterMatches.map((ms, idx) => ({
        id: `stu-${ms.id}`,
        no: ms.student_number || idx + 1,
        studentCode: ms.student_code,
        fullName: ms.full_name,
        attendedHours: parsed.data.total_hours || 20,
        indicatorScores: Object.fromEntries((parsed.data.indicators || []).map((i) => [i.id, 0])),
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
      }));
    }

    const draft: AcademicDocumentEntity = {
      id: `adoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...parsed.data,
      students: initialStudents,
      registrar_name: parsed.data.registrar_name || cfg?.registrar_name || '',
      academic_head_name: parsed.data.academic_head_name || cfg?.academic_head_name || '',
      director_name: parsed.data.director_name || cfg?.director_name || '',
      completion_pct: 0,
      status: parsed.data.status || 'DRAFT',
      share_token: null,
      share_enabled: false,
      share_default_mode: 'FULL_PP5',
      share_views: 0,
      share_logs: [],
      created_by: req.authUser!.id,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const comp = computeAcademicDocCompletion(draft);
    draft.completion_pct = comp.pct;
    if (!parsed.data.status) {
      draft.status = comp.pct === 100 ? 'COMPLETED' : 'DRAFT';
    }

    db.academicDocuments = [draft, ...(db.academicDocuments || [])];
    if (isSingleBookDocType(draft.doc_type)) {
      syncTimetableLinksAndHoursForDoc(db, draft);
    }
    saveDb(db);
    await flushPendingTursoWrites();

    logAudit(
      req.authUser!,
      'CREATE',
      'ACADEMIC_PP5',
      'AcademicDocument',
      `สร้างเอกสาร ${draft.doc_type}: ${draft.title_th}`,
      draft.id
    );

    res.status(201).json({ ok: true, reusedExisting: false, item: draft, completion: comp });
  }
);

academicDocRouter.put(
  '/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpsertAcademicDocSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลอัปเดตไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const list = db.academicDocuments || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารที่ระบุ' });
      return;
    }

    const updated: AcademicDocumentEntity = {
      ...list[idx],
      ...parsed.data,
      score_ratio: parsed.data.score_ratio
        ? { ...list[idx].score_ratio, ...parsed.data.score_ratio }
        : list[idx].score_ratio,
      updated_at: new Date().toISOString(),
    };

    const comp = computeAcademicDocCompletion(updated);
    updated.completion_pct = comp.pct;
    if (!parsed.data.status) {
      updated.status = comp.pct === 100 ? 'COMPLETED' : 'DRAFT';
    }

    list[idx] = updated;
    db.academicDocuments = list;
    saveDb(db);

    res.json({ ok: true, item: updated, completion: comp });
  }
);

/**
 * 1-Tap Weekly Pen Attendance Auto-Save
 */
academicDocRouter.patch(
  '/:id/attendance-pen',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.academicDocuments || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารที่ระบุ' });
      return;
    }

    const date = String(req.body?.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ ok: false, error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' });
      return;
    }

    const hours = Number(req.body?.hours) > 0 ? Number(req.body.hours) : 1;
    const doc = list[idx];
    let sess = doc.attendance_sessions.find((s) => s.date === date);
    if (!sess) {
      sess = {
        date,
        hours,
        marks: Object.fromEntries(doc.students.map((s) => [s.id, 'PRESENT' as const])),
      };
      doc.attendance_sessions.push(sess);
      doc.attendance_sessions.sort((a, b) => a.date.localeCompare(b.date));
    }

    if (req.body?.markAll) {
      const m = AttendancePenCodeSchema.safeParse(req.body.markAll);
      if (m.success) {
        for (const s of doc.students) {
          sess.marks[s.id] = m.data;
        }
      }
    } else if (req.body?.studentId && req.body?.mark) {
      const m = AttendancePenCodeSchema.safeParse(req.body.mark);
      if (m.success) {
        sess.marks[String(req.body.studentId)] = m.data;
      }
    }

    recalculateStudentAttendanceFromSessions(doc);
    const comp = computeAcademicDocCompletion(doc);
    doc.completion_pct = comp.pct;
    doc.updated_at = new Date().toISOString();
    saveDb(db);

    res.json({ ok: true, item: doc, completion: comp });
  }
);

/**
 * Full Daily / Retroactive Attendance Save for ANY Date (YYYY-MM-DD)
 * Body: { date: 'YYYY-MM-DD', hours?: number, marks: Record<studentId, AttendancePenCode> }
 */
academicDocRouter.put(
  '/:id/attendance-day',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.academicDocuments || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารที่ระบุ' });
      return;
    }

    const date = String(req.body?.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ ok: false, error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' });
      return;
    }

    const hours = Number(req.body?.hours) > 0 ? Number(req.body.hours) : 1;
    const rawMarks = (req.body?.marks || {}) as Record<string, unknown>;
    const doc = list[idx];
    const cleanMarks: Record<string, 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT'> = {};

    for (const s of doc.students) {
      const m = AttendancePenCodeSchema.safeParse(rawMarks[s.id]);
      cleanMarks[s.id] = m.success ? m.data : 'PRESENT';
    }

    const sessIdx = doc.attendance_sessions.findIndex((s) => s.date === date);
    if (sessIdx >= 0) {
      doc.attendance_sessions[sessIdx] = { date, hours, marks: cleanMarks };
    } else {
      doc.attendance_sessions.push({ date, hours, marks: cleanMarks });
      doc.attendance_sessions.sort((a, b) => a.date.localeCompare(b.date));
    }

    recalculateStudentAttendanceFromSessions(doc);
    const comp = computeAcademicDocCompletion(doc);
    doc.completion_pct = comp.pct;
    doc.updated_at = new Date().toISOString();
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'ACADEMIC_ATTENDANCE',
      'AcademicDocument',
      `บันทึก/แก้ไขเช็คชื่อวันที่ ${date} (${hours} ชม.) · ${doc.title_th}`,
      doc.id
    );

    res.json({ ok: true, item: doc, completion: comp });
  }
);

academicDocRouter.delete(
  '/:id/attendance-day/:date',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารที่ระบุ' });
      return;
    }
    const targetDate = String(req.params.date || '');
    doc.attendance_sessions = doc.attendance_sessions.filter((s) => s.date !== targetDate);
    recalculateStudentAttendanceFromSessions(doc);
    const comp = computeAcademicDocCompletion(doc);
    doc.completion_pct = comp.pct;
    doc.updated_at = new Date().toISOString();
    saveDb(db);
    res.json({ ok: true, item: doc, completion: comp });
  }
);

/**
 * Auto-Generate Attendance Sessions Matching Teacher Timetable Schedule into ปพ.5!
 * Body: {
 *   startDate: 'YYYY-MM-DD',
 *   endDate: 'YYYY-MM-DD',
 *   daysOfWeek?: number[], // 1=Mon..5=Fri; auto-detected from teacherTimetableSlots if omitted
 *   hoursPerSession?: number,
 *   defaultMark?: 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT'
 * }
 */
academicDocRouter.post(
  '/:id/auto-generate-attendance',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร ปพ.5 ที่ระบุ' });
      return;
    }

    const startStr = String(req.body?.startDate || '').trim();
    const endStr = String(req.body?.endDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr) || !/^\d{4}-\d{2}-\d{2}$/.test(endStr)) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุวันที่เริ่มต้นและสิ้นสุด (YYYY-MM-DD)' });
      return;
    }
    const startDt = new Date(`${startStr}T00:00:00`);
    const endDt = new Date(`${endStr}T00:00:00`);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime()) || startDt > endDt) {
      res.status(400).json({ ok: false, error: 'ช่วงวันที่ไม่ถูกต้อง (วันเริ่มต้นต้องไม่เกินวันสิ้นสุด)' });
      return;
    }

    // Detect scheduled weekdays from linked/matching timetable slots if daysOfWeek not explicitly passed
    let daysOfWeek: number[] = Array.isArray(req.body?.daysOfWeek)
      ? (req.body.daysOfWeek as unknown[])
          .map((d) => Number(d))
          .filter((d) => d >= 1 && d <= 5)
      : [];

    if (daysOfWeek.length === 0) {
      const normCode = (s: string) => s.replace(/\s+/g, '').toLowerCase();
      const linkedSlots = (db.teacherTimetableSlots || []).filter(
        (sl) =>
          sl.linked_academic_doc_id === doc.id ||
          (sl.grade_level === doc.grade_level &&
            sl.room_number === doc.room_number &&
            ((doc.subject_code && normCode(sl.subject_code) === normCode(doc.subject_code)) ||
              sl.subject_name.trim() === doc.subject_name.trim()))
      );
      daysOfWeek = Array.from(new Set(linkedSlots.map((sl) => sl.day_of_week)));
    }

    if (daysOfWeek.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'ไม่พบวันสอนในตารางสอน กรุณาเลือกวันในสัปดาห์ (จันทร์–ศุกร์) อย่างน้อย 1 วัน',
      });
      return;
    }

    const hoursPerSession = Number(req.body?.hoursPerSession) > 0 ? Number(req.body.hoursPerSession) : 1;
    const markParsed = AttendancePenCodeSchema.safeParse(req.body?.defaultMark || 'PRESENT');
    const defaultMark = markParsed.success ? markParsed.data : 'PRESENT';

    const existingDates = new Set(doc.attendance_sessions.map((s) => s.date));
    let addedSessions = 0;
    const cursor = new Date(startDt.getTime());
    let guard = 0;

    while (cursor <= endDt && guard < 366) {
      guard += 1;
      const jsDay = cursor.getDay(); // 0=Sun, 1=Mon..5=Fri
      if (daysOfWeek.includes(jsDay)) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const d = String(cursor.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${d}`;
        if (!existingDates.has(iso)) {
          doc.attendance_sessions.push({
            date: iso,
            hours: hoursPerSession,
            marks: Object.fromEntries(doc.students.map((stu) => [stu.id, defaultMark])),
          });
          existingDates.add(iso);
          addedSessions += 1;
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    doc.attendance_sessions.sort((a, b) => a.date.localeCompare(b.date));
    recalculateStudentAttendanceFromSessions(doc);
    const comp = computeAcademicDocCompletion(doc);
    doc.completion_pct = comp.pct;
    doc.updated_at = new Date().toISOString();
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'ACADEMIC_ATTENDANCE',
      'AcademicDocument',
      `สร้างตารางวันเช็คชื่ออัตโนมัติตามตารางสอน (+${addedSessions} คาบ, ช่วง ${startStr} ถึง ${endStr}) · ${doc.title_th}`,
      doc.id
    );

    res.json({
      ok: true,
      addedSessions,
      totalSessions: doc.attendance_sessions.length,
      daysOfWeek,
      item: doc,
      completion: comp,
    });
  }
);

/**
 * Sync students from School-Wide Master Student Roster into this ปพ.5 document!
 * Body: { grade_level?: string, room_number?: string, mode?: 'merge' | 'replace' }
 */
academicDocRouter.post(
  '/:id/sync-roster',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารที่ระบุ' });
      return;
    }

    const grade = String(req.body?.grade_level || doc.grade_level).trim();
    const room = String(req.body?.room_number || '').trim();
    const levelGroupRaw = String(req.body?.level_group || '').trim();
    const studentIds: string[] = Array.isArray(req.body?.student_ids)
      ? req.body.student_ids.map((x: unknown) => String(x).trim()).filter(Boolean)
      : [];
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);

    const gradeOrder = (g: string) => {
      const i = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
      return i === -1 ? 99 : i;
    };

    const allActive = (db.schoolMasterStudents || []).filter(
      (s) => s.status === 'ACTIVE' && s.grade_level !== 'อ.2'
    );

    let roster = allActive;
    let scopeDesc = showRoom && room ? `ชั้น ${grade}/${room}` : `ชั้น ${grade}`;

    if (studentIds.length > 0) {
      const idSet = new Set(studentIds);
      roster = allActive.filter((s) => idSet.has(s.id));
      scopeDesc = `รายชื่อที่เลือก (${roster.length} คน)`;
    } else if (levelGroupRaw && levelGroupRaw === 'ALL') {
      roster = allActive;
      scopeDesc = 'ทั้งโรงเรียน (อ.3–ม.3)';
    } else if (levelGroupRaw && levelGroupRaw in LEVEL_GROUP_META) {
      const meta = LEVEL_GROUP_META[levelGroupRaw as LevelGroupKey];
      roster = allActive.filter((s) => meta.grades.includes(s.grade_level));
      scopeDesc = `ช่วงชั้น ${meta.labelTh}`;
    } else {
      roster = allActive.filter(
        (s) => s.grade_level === grade && (!showRoom || !room || s.room_number === room)
      );
    }

    roster = [...roster].sort(
      (a, b) => gradeOrder(a.grade_level) - gradeOrder(b.grade_level) || a.student_number - b.student_number
    );

    if (roster.length === 0) {
      res.status(404).json({
        ok: false,
        error: `ไม่พบรายชื่อนักเรียน ${scopeDesc} ในฐานข้อมูลโรงเรียน`,
      });
      return;
    }

    let added = 0;
    if (mode === 'replace') {
      doc.students = roster.map((ms, idx) => ({
        id: `stu-${ms.id}`,
        no: ms.student_number || idx + 1,
        studentCode: ms.student_code,
        fullName: ms.full_name,
        attendedHours: doc.total_hours || 20,
        indicatorScores: Object.fromEntries(doc.indicators.map((i) => [i.id, 0])),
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
      }));
      added = doc.students.length;
    } else {
      for (const ms of roster) {
        const exists = doc.students.some(
          (s) =>
            (ms.student_code && s.studentCode === ms.student_code) ||
            s.fullName.trim() === ms.full_name.trim()
        );
        if (!exists) {
          doc.students.push({
            id: `stu-${ms.id}`,
            no: doc.students.length + 1,
            studentCode: ms.student_code,
            fullName: ms.full_name,
            attendedHours: doc.total_hours || 20,
            indicatorScores: Object.fromEntries(doc.indicators.map((i) => [i.id, 0])),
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
          });
          added += 1;
        }
      }
      doc.students.forEach((s, i) => {
        s.no = i + 1;
      });
    }

    const comp = computeAcademicDocCompletion(doc);
    doc.completion_pct = comp.pct;
    doc.updated_at = new Date().toISOString();
    saveDb(db);

    res.json({ ok: true, item: doc, addedCount: added, totalStudents: doc.students.length });
  }
);

/**
 * 1-Click Generate Draft ปพ.6 Individual Report Document from a ปพ.5 Document
 */
academicDocRouter.post(
  '/:id/generate-pp6',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const src = (db.academicDocuments || []).find((d) => d.id === req.params.id);
    if (!src) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารต้นทาง ปพ.5' });
      return;
    }

    const nowIso = new Date().toISOString();
    const pp6: AcademicDocumentEntity = {
      ...src,
      id: `adoc-pp6-${Date.now()}`,
      doc_type: 'PP6_INDIVIDUAL',
      title_th: `ปพ.6 รายบุคคลทั้งห้อง (${src.subject_name} ${src.grade_level}/${src.room_number} ภาค ${src.semester}/${src.academic_year})`,
      students: src.students.map((s) => ({
        ...s,
        indicatorScores: { ...s.indicatorScores },
        traitsScores: [...s.traitsScores],
      })),
      indicators: src.indicators.map((i) => ({ ...i })),
      attendance_sessions: [],
      share_token: null,
      share_enabled: false,
      share_default_mode: 'INDIVIDUAL_PP6',
      share_views: 0,
      share_logs: [],
      created_by: req.authUser!.id,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const comp = computeAcademicDocCompletion(pp6);
    pp6.completion_pct = comp.pct;

    db.academicDocuments = [pp6, ...(db.academicDocuments || [])];
    saveDb(db);

    res.status(201).json({ ok: true, item: pp6 });
  }
);

/**
 * Get current PDPA-safe Share Link config + QR Code for a document
 */
academicDocRouter.get('/:id/share', authenticateJwt, async (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
    return;
  }

  const mode = parseExportMode(req.query.mode, doc.share_default_mode || 'FULL_PP5');
  const origin = resolveOrigin(req);
  const shareUrlPath = doc.share_token ? `/share/pp5/${doc.share_token}?mode=${mode}` : '';
  const fullShareUrl = shareUrlPath ? `${origin}${shareUrlPath}` : '';
  const qrDataUrl =
    doc.share_enabled && fullShareUrl
      ? await QRCode.toDataURL(fullShareUrl, { width: 220, margin: 1 })
      : '';

  res.json({
    ok: true,
    share_enabled: Boolean(doc.share_enabled),
    share_token: doc.share_token || null,
    share_default_mode: doc.share_default_mode || 'FULL_PP5',
    share_views: doc.share_views || 0,
    share_logs: doc.share_logs || [],
    share_url_path: shareUrlPath,
    full_share_url: fullShareUrl,
    qr_data_url: qrDataUrl,
  });
});

/**
 * Toggle PDPA-safe Public Share Link & Generate QR Code
 */
academicDocRouter.post(
  '/:id/share',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.academicDocuments || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
      return;
    }

    const doc = list[idx];
    const enabled =
      typeof req.body?.enabled === 'boolean' ? req.body.enabled : !Boolean(doc.share_enabled);
    const defaultMode = parseExportMode(
      req.body?.defaultMode ?? req.body?.mode,
      doc.share_default_mode || 'FULL_PP5'
    );
    const regenerate = Boolean(req.body?.regenerateToken);

    if ((enabled && !doc.share_token) || regenerate) {
      doc.share_token = `pp5-${crypto.randomBytes(10).toString('base64url')}`;
    }
    doc.share_enabled = enabled;
    doc.share_default_mode = defaultMode;
    doc.updated_at = new Date().toISOString();
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'ACADEMIC_PP5',
      'AcademicDocument',
      `${enabled ? 'เปิด' : 'ปิด'}ลิงก์แชร์รายงาน ปพ.5 (${defaultMode}): ${doc.title_th}`,
      doc.id
    );

    const origin = resolveOrigin(req);
    const shareUrlPath = doc.share_token ? `/share/pp5/${doc.share_token}?mode=${defaultMode}` : '';
    const fullShareUrl = shareUrlPath ? `${origin}${shareUrlPath}` : '';
    const qrDataUrl =
      doc.share_enabled && fullShareUrl
        ? await QRCode.toDataURL(fullShareUrl, { width: 220, margin: 1 })
        : '';

    res.json({
      ok: true,
      share_enabled: doc.share_enabled,
      share_token: doc.share_token,
      share_default_mode: doc.share_default_mode,
      share_views: doc.share_views || 0,
      share_logs: doc.share_logs || [],
      share_url_path: shareUrlPath,
      full_share_url: fullShareUrl,
      qr_data_url: qrDataUrl,
    });
  }
);

/**
 * Record social share platform activity (LINE / Facebook / X / Email / Native PDF / Copy Link)
 */
academicDocRouter.post(
  '/:id/share-log',
  authenticateJwt,
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
      return;
    }

    const rawPlat = String(req.body?.platform || '').toUpperCase();
    const platform: SocialSharePlatform = (VALID_SOCIAL_PLATFORMS as string[]).includes(rawPlat)
      ? (rawPlat as SocialSharePlatform)
      : 'COPY_LINK';
    const mode = parseExportMode(req.body?.mode, doc.share_default_mode || 'FULL_PP5');

    const entry = {
      id: `shlog-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      platform,
      mode,
      shared_by: req.authUser?.fullName || 'ครูผู้สอน',
      created_at: new Date().toISOString(),
    };
    doc.share_logs = [entry, ...(doc.share_logs || [])].slice(0, 50);
    saveDb(db);

    res.json({ ok: true, entry, share_logs: doc.share_logs });
  }
);

/**
 * Export Genuine Word Office 365 / Google Docs (.docx with exact A4 layout for all 4 modes)
 */
academicDocRouter.get('/:id/export/word', authenticateJwt, async (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
    return;
  }
  const mode = parseExportMode(req.query.mode, 'FULL_PP5');
  const html = buildPp5A4HtmlDocument(doc, mode, {
    forWord: true,
    logoUrl: db.siteSettings?.logo_light_url || '',
    schoolConfig: db.academicSchoolConfig,
  });

  const title = buildModeFileTitle(doc, mode);
  const docxBuf = await convertReportHtmlToDocxBuffer(html, {
    title,
    orientation: mode === 'FULL_PP5' ? 'landscape' : 'portrait',
  });
  const safeName = encodeURIComponent(`${title}.docx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="pp5-report.docx"; filename*=UTF-8''${safeName}`
  );
  res.send(docxBuf);
});

/**
 * Export Excel (.xlsx — 5 full sheets matching uploaded .xls)
 */
academicDocRouter.get('/:id/export/excel', authenticateJwt, async (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
    return;
  }
  const buf = await buildPp5ExcelBuffer(doc);
  const safeName = encodeURIComponent(`${buildModeFileTitle(doc, 'FULL_PP5')}.xlsx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="pp5-report.xlsx"; filename*=UTF-8''${safeName}`
  );
  res.send(buf);
});

/**
 * Exact A4 Print Spooling & PDF Preview HTML (supports all 4 modes)
 */
academicDocRouter.get('/:id/export/html', authenticateJwt, (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
    return;
  }
  const mode = parseExportMode(req.query.mode, 'FULL_PP5');
  const html = buildPp5A4HtmlDocument(doc, mode, {
    forWord: false,
    logoUrl: db.siteSettings?.logo_light_url || '',
    schoolConfig: db.academicSchoolConfig,
  });
  res.json({
    ok: true,
    mode,
    title: doc.title_th,
    file_base_name: buildModeFileTitle(doc, mode),
    html,
  });
});

academicDocRouter.delete(
  '/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'delete'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const target = (db.academicDocuments || []).find((d) => d.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารที่ระบุ' });
      return;
    }
    db.academicDocuments = (db.academicDocuments || []).filter((d) => d.id !== req.params.id);
    saveDb(db);

    logAudit(
      req.authUser!,
      'DELETE',
      'ACADEMIC_PP5',
      'AcademicDocument',
      `ลบเอกสาร ${target.title_th}`,
      target.id
    );
    res.json({ ok: true, deletedId: target.id });
  }
);
