import { Router } from 'express';
import {
  AttendancePenCodeSchema,
  UpsertAcademicDocSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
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
import type { AcademicDocumentEntity } from '../types/storeTypes.js';

export const academicDocRouter = Router();

// List all academic evaluation documents (ปพ.4-8 / อบ.1-3)
academicDocRouter.get('/', authenticateJwt, (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const docType = String(req.query.doc_type || 'ALL');
  const status = String(req.query.status || 'ALL');

  let items = [...(db.academicDocuments || [])];
  if (docType && docType !== 'ALL') {
    items = items.filter((d) => d.doc_type === docType);
  }
  if (status && status !== 'ALL') {
    items = items.filter((d) => d.status === status);
  }
  if (q) {
    items = items.filter(
      (d) =>
        d.title_th.toLowerCase().includes(q) ||
        d.subject_name.toLowerCase().includes(q) ||
        d.subject_code.toLowerCase().includes(q) ||
        d.grade_level.toLowerCase().includes(q)
    );
  }

  items.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  res.json({ ok: true, items });
});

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
  (req: AuthenticatedRequest, res) => {
    const parsed = UpsertAcademicDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลเอกสารไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const draft: AcademicDocumentEntity = {
      id: `adoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...parsed.data,
      completion_pct: 0,
      status: parsed.data.status || 'DRAFT',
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
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'ACADEMIC_PP5',
      'AcademicDocument',
      `สร้างเอกสาร ${draft.doc_type}: ${draft.title_th}`,
      draft.id
    );

    res.status(201).json({ ok: true, item: draft, completion: comp });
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
 * Body: { date: 'YYYY-MM-DD', hours?: 1, studentId?: string, mark?: AttendancePenCode, markAll?: AttendancePenCode }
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
      // Auto-open day with everyone marked PRESENT first (matching user screenshot!)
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
 * Export Word / Google Docs (.doc with exact A4 layout)
 */
academicDocRouter.get('/:id/export/word', authenticateJwt, (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
    return;
  }
  const mode = (String(req.query.mode || 'FULL_PP5') as Pp5ExportMode);
  const html = buildPp5A4HtmlDocument(doc, mode, {
    forWord: true,
    logoUrl: db.siteSettings?.logo_light_url || '',
  });

  const safeName = encodeURIComponent(`${doc.title_th}.doc`);
  res.setHeader('Content-Type', 'application/msword; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="pp5-report.doc"; filename*=UTF-8''${safeName}`);
  res.send(`\uFEFF${html}`);
});

/**
 * Export Excel (.xlsx)
 */
academicDocRouter.get('/:id/export/excel', authenticateJwt, async (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
    return;
  }
  const buf = await buildPp5ExcelBuffer(doc);
  const safeName = encodeURIComponent(`${doc.title_th}.xlsx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="pp5-report.xlsx"; filename*=UTF-8''${safeName}`);
  res.send(buf);
});

/**
 * Exact A4 Print Spooling & PDF Preview HTML
 */
academicDocRouter.get('/:id/export/html', authenticateJwt, (req, res) => {
  const db = getDb();
  const doc = (db.academicDocuments || []).find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ ok: false, error: 'ไม่พบเอกสาร' });
    return;
  }
  const mode = (String(req.query.mode || 'FULL_PP5') as Pp5ExportMode);
  const html = buildPp5A4HtmlDocument(doc, mode, {
    forWord: false,
    logoUrl: db.siteSettings?.logo_light_url || '',
  });
  res.json({ ok: true, mode, title: doc.title_th, html });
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
