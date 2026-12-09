import { Router } from 'express';
import {
  getEgpStepProgress,
  PoTemplatePresetSchema,
  ProcurementCodeRecordSchema,
  ProcurementRequestSchema,
  ProcurementVariableSlotSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import type { ProcurementCodeEntity } from '../types/storeTypes.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import {
  adaptWebTextToObecPo,
  analyzeBookCodes,
  analyzeDeliveryNote,
  analyzeProcurementProjectImage,
  analyzeRedHighlights,
} from '../services/geminiProcurementAiService.js';
import {
  exportProjectToEgpBiddingCsv,
  exportProjectToOcdsBiddingJson,
  fetchLiveEgpPublicFeed,
  parseEgpBiddingFileContent,
} from '../services/egpBiddingFileService.js';
import {
  generateProcurementDocxBuffer,
  ProcurementDocMode,
  renderProcurementA4DocumentHtml,
} from '../services/procurementDocumentService.js';

export const procurementEgpRouter = Router();

// ---------------------------------------------------------------------------
// 1. ทะเบียนโครงการจัดซื้อจัดจ้าง (Search, CRUD, Workflow Step, Confirm, Doc/PDF)
// ---------------------------------------------------------------------------
procurementEgpRouter.get(
  '/projects',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  (req, res) => {
    const db = getDb();
    const q = String(req.query.q || '').trim().toLowerCase();
    const egpStep = String(req.query.egpStep || '').trim();
    const fiscalYear = String(req.query.fiscalYear || '').trim();

    let rows = [...db.procurements];
    if (fiscalYear) {
      rows = rows.filter((r) => (r.fiscalYear || '2570') === fiscalYear);
    }
    if (egpStep && egpStep !== 'ALL') {
      rows = rows.filter((r) => r.egpStep === egpStep);
    }
    if (q) {
      rows = rows.filter((r) =>
        [
          r.sequenceNo,
          r.poNumber,
          r.memoSeries,
          r.orderSeries,
          r.bookVolume,
          r.pageRange,
          r.egpProjectNo,
          r.egpContractControlNo,
          r.title,
          r.vendorName,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    rows.sort((a, b) => (b.sequenceNo || 0) - (a.sequenceNo || 0));

    res.json({
      ok: true,
      projects: rows.map((r) => ({
        ...r,
        progress: getEgpStepProgress(r.egpStep),
      })),
      codes: db.procurementCodes || [],
      variables: db.procurementVariables || [],
      poTemplates: db.poTemplates || [],
      settings: db.settings,
    });
  }
);

procurementEgpRouter.post(
  '/projects',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = ProcurementRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลโครงการไม่ครบถ้วน',
      });
      return;
    }

    const db = getDb();
    const maxSeq = db.procurements.reduce((m, r) => Math.max(m, r.sequenceNo || 0), 0);
    const seqNo = parsed.data.sequenceNo || maxSeq + 1;
    const totalAmount = parsed.data.itemsJson.reduce((s, r) => s + r.qty * r.unitPrice, 0);
    const nowDate = new Date().toISOString().slice(0, 10);

    const created = {
      id: `proc-${Date.now()}`,
      ...parsed.data,
      sequenceNo: seqNo,
      totalAmount,
      workflowStatus: parsed.data.isConfirmedSaved
        ? ('COMPLETED' as const)
        : ('PENDING_APPROVAL' as const),
      confirmedAt: parsed.data.isConfirmedSaved ? new Date().toISOString() : undefined,
      requestedById: req.authUser!.id,
      executiveComment: '',
      createdAt: nowDate,
    };

    db.procurements.unshift(created);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'PROCUREMENT',
      'ProcurementProject',
      `สร้างโครงการลำดับที่ ${seqNo} (${created.poNumber}): ${created.title}`,
      created.id
    );

    res.status(201).json({
      ok: true,
      project: { ...created, progress: getEgpStepProgress(created.egpStep) },
    });
  }
);

procurementEgpRouter.put(
  '/projects/:id',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'update'),
  (req: AuthenticatedRequest, res) => {
    const parsed = ProcurementRequestSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลอัปเดตไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const idx = db.procurements.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการจัดซื้อจัดจ้าง' });
      return;
    }

    const current = db.procurements[idx];
    const items = parsed.data.itemsJson || current.itemsJson;
    const totalAmount = items.reduce((s, r) => s + r.qty * r.unitPrice, 0);

    db.procurements[idx] = {
      ...current,
      ...parsed.data,
      itemsJson: items,
      totalAmount,
    };
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'PROCUREMENT',
      'ProcurementProject',
      `แก้ไขโครงการ ${db.procurements[idx].poNumber}: ${db.procurements[idx].title}`,
      db.procurements[idx].id
    );

    res.json({
      ok: true,
      project: {
        ...db.procurements[idx],
        progress: getEgpStepProgress(db.procurements[idx].egpStep),
      },
    });
  }
);

procurementEgpRouter.delete(
  '/projects/:id',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'delete'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.procurements.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการจัดซื้อจัดจ้าง' });
      return;
    }
    const [removed] = db.procurements.splice(idx, 1);
    saveDb(db);

    logAudit(
      req.authUser!,
      'DELETE',
      'PROCUREMENT',
      'ProcurementProject',
      `ลบโครงการ ${removed.poNumber}: ${removed.title}`,
      removed.id
    );

    res.json({ ok: true, deletedId: removed.id });
  }
);

procurementEgpRouter.post(
  '/projects/:id/confirm',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.procurements.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการจัดซื้อจัดจ้าง' });
      return;
    }

    const target = db.procurements[idx];
    const nowIso = new Date().toISOString();
    const updated = {
      ...target,
      isConfirmedSaved: true,
      confirmedAt: nowIso,
      egpStep: 'CONFIRMED_DONE' as const,
      workflowStatus: 'COMPLETED' as const,
    };
    db.procurements[idx] = updated;

    // ซิงค์สถานะลงรายงานเลขรหัสที่ใช้ไปแล้วให้อัตโนมัติ
    const codes = db.procurementCodes || [];
    const codeIdx = codes.findIndex(
      (c) => c.linkedProcurementId === target.id || (c.poNumber && c.poNumber === target.poNumber)
    );
    const codeEntry = {
      id: codeIdx >= 0 ? codes[codeIdx].id : `pcd-${Date.now()}`,
      sequenceNo: updated.sequenceNo || codeIdx + 1 || codes.length + 1,
      fiscalYear: updated.fiscalYear || '2570',
      bookVolume: updated.bookVolume,
      pageRange: updated.pageRange,
      memoSeries: updated.memoSeries,
      orderSeries: updated.orderSeries,
      poNumber: updated.poNumber,
      egpProjectNo: updated.egpProjectNo,
      egpContractControlNo: updated.egpContractControlNo,
      egpInspectControlNo: updated.egpInspectControlNo,
      projectTitle: updated.title,
      docDateTh: updated.docDateTh || '',
      amount: updated.totalAmount,
      status: 'USED' as const,
      sourceType: 'PROJECT_SYNC' as const,
      linkedProcurementId: updated.id,
      note: 'ยืนยันบันทึกลงระบบเรียบร้อย',
      createdAt: codeIdx >= 0 ? codes[codeIdx].createdAt : nowIso.slice(0, 10),
    };
    if (codeIdx >= 0) codes[codeIdx] = codeEntry;
    else codes.unshift(codeEntry);
    db.procurementCodes = codes;

    saveDb(db);

    logAudit(
      req.authUser!,
      'APPROVE',
      'PROCUREMENT',
      'ProcurementProject',
      `ยืนยันบันทึกโครงการ ${updated.poNumber} เสร็จสิ้นพร้อมออก Doc/PDF`,
      updated.id
    );

    res.json({
      ok: true,
      project: { ...updated, progress: getEgpStepProgress(updated.egpStep) },
    });
  }
);

procurementEgpRouter.get(
  '/projects/:id/preview',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  (req, res) => {
    const db = getDb();
    const project = db.procurements.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการจัดซื้อจัดจ้าง' });
      return;
    }

    const mode = (String(req.query.mode || 'FULL_EGP_BUNDLE') as ProcurementDocMode);
    const useThaiNumerals = req.query.useThai !== 'false';
    const itemsPerFirstPage = Number(req.query.itemsPerPage) || 8;

    const { pages, fullHtml } = renderProcurementA4DocumentHtml(db, project, {
      mode,
      useThaiNumerals,
      itemsPerFirstPage,
    });

    res.json({
      ok: true,
      projectId: project.id,
      totalPages: pages.length,
      pages: pages.map((p) => ({
        pageNumber: p.pageNumber,
        sectionCode: p.sectionCode,
        title: p.title,
        isContinuationTablePage: p.isContinuationTablePage,
        html: p.html,
      })),
      fullHtml,
    });
  }
);

procurementEgpRouter.get(
  '/projects/:id/export/docx',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'export'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const project = db.procurements.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการจัดซื้อจัดจ้าง' });
      return;
    }

    const mode = (String(req.query.mode || 'FULL_EGP_BUNDLE') as ProcurementDocMode);
    const useThaiNumerals = req.query.useThai !== 'false';
    const itemsPerFirstPage = Number(req.query.itemsPerPage) || 8;

    const buffer = await generateProcurementDocxBuffer(db, project, {
      mode,
      useThaiNumerals,
      itemsPerFirstPage,
    });

    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'PROCUREMENT',
      'ProcurementDocx',
      `ส่งออกไฟล์ Word (.docx) ${project.poNumber} [${mode}]`,
      project.id
    );

    const safePo = project.poNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="KRUPOCK_${mode}_${safePo}.docx"`
    );
    res.send(buffer);
  }
);

procurementEgpRouter.get(
  '/projects/:id/export/pdf-html',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'export'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const project = db.procurements.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการจัดซื้อจัดจ้าง' });
      return;
    }

    const mode = (String(req.query.mode || 'FULL_EGP_BUNDLE') as ProcurementDocMode);
    const useThaiNumerals = req.query.useThai !== 'false';
    const itemsPerFirstPage = Number(req.query.itemsPerPage) || 8;

    const { fullHtml } = renderProcurementA4DocumentHtml(db, project, {
      mode,
      useThaiNumerals,
      itemsPerFirstPage,
    });

    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'PROCUREMENT',
      'ProcurementPdf',
      `เปิดพิมพ์ PDF A4 ${project.poNumber} [${mode}]`,
      project.id
    );

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(fullHtml);
  }
);

// ---------------------------------------------------------------------------
// 2. ส่วนที่ 1: รายงานเลขรหัสที่ใช้ไปแล้ว & AI สแกนสมุดเลข
// ---------------------------------------------------------------------------
procurementEgpRouter.get(
  '/codes',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({ ok: true, codes: db.procurementCodes || [] });
  }
);

procurementEgpRouter.post(
  '/codes',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const rawItems = Array.isArray(req.body?.entries) ? req.body.entries : [req.body];
    const db = getDb();
    const list = db.procurementCodes || [];
    const createdItems: ProcurementCodeEntity[] = [];

    for (const entry of rawItems) {
      const parsed = ProcurementCodeRecordSchema.safeParse(entry);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: parsed.error.issues[0]?.message || 'ข้อมูลเลขรหัสไม่ถูกต้อง',
        });
        return;
      }
      const nextSeq: number = parsed.data.sequenceNo || list.length + createdItems.length + 1;
      const item: ProcurementCodeEntity = {
        id: `pcd-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        ...parsed.data,
        sequenceNo: nextSeq,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      list.unshift(item);
      createdItems.push(item);
    }

    db.procurementCodes = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'PROCUREMENT',
      'ProcurementCode',
      `เพิ่มเลขรหัสลงทะเบียนคุม ${createdItems.length} รายการ`
    );

    res.status(201).json({ ok: true, created: createdItems, codes: list });
  }
);

procurementEgpRouter.delete(
  '/codes/:id',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'delete'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.procurementCodes || [];
    const idx = list.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเลขรหัสในทะเบียน' });
      return;
    }
    const [removed] = list.splice(idx, 1);
    db.procurementCodes = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'DELETE',
      'PROCUREMENT',
      'ProcurementCode',
      `ลบเลขรหัส ${removed.poNumber || removed.egpProjectNo}`,
      removed.id
    );
    res.json({ ok: true, deletedId: removed.id });
  }
);

procurementEgpRouter.get(
  '/codes/report/preview',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  (req, res) => {
    const db = getDb();
    const sampleProc = db.procurements[0];
    if (!sampleProc) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลตั้งต้น' });
      return;
    }
    const useThaiNumerals = req.query.useThai !== 'false';
    const { pages, fullHtml } = renderProcurementA4DocumentHtml(db, sampleProc, {
      mode: 'USED_CODES_REPORT',
      useThaiNumerals,
    });
    res.json({ ok: true, pages, fullHtml });
  }
);

procurementEgpRouter.get(
  '/codes/report/docx',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'export'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const sampleProc = db.procurements[0];
    if (!sampleProc) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลตั้งต้น' });
      return;
    }
    const useThaiNumerals = req.query.useThai !== 'false';
    const buffer = await generateProcurementDocxBuffer(db, sampleProc, {
      mode: 'USED_CODES_REPORT',
      useThaiNumerals,
    });
    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'PROCUREMENT',
      'UsedCodesDocx',
      'ส่งออกรายงานเลขรหัสที่ใช้ไปแล้ว (.docx)'
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="KRUPOCK_Used_Codes_Report.docx"'
    );
    res.send(buffer);
  }
);

procurementEgpRouter.get(
  '/codes/report/pdf-html',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'export'),
  (req, res) => {
    const db = getDb();
    const sampleProc = db.procurements[0];
    if (!sampleProc) {
      res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลตั้งต้น' });
      return;
    }
    const useThaiNumerals = req.query.useThai !== 'false';
    const { fullHtml } = renderProcurementA4DocumentHtml(db, sampleProc, {
      mode: 'USED_CODES_REPORT',
      useThaiNumerals,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(fullHtml);
  }
);

// ---------------------------------------------------------------------------
// 3. ฐานข้อมูลตัวแปรเอกสาร & ไฮไลท์สีแดง + เทมเพลตใบสั่งซื้อ (PO)
// ---------------------------------------------------------------------------
procurementEgpRouter.get(
  '/variables',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({ ok: true, variables: db.procurementVariables || [] });
  }
);

procurementEgpRouter.post(
  '/variables',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = ProcurementVariableSlotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลตัวแปรไม่ถูกต้อง',
      });
      return;
    }
    const db = getDb();
    const vars = db.procurementVariables || [];
    const existingIdx = vars.findIndex((v) => v.variableKey === parsed.data.variableKey);
    const saved = {
      id: existingIdx >= 0 ? vars[existingIdx].id : `var-${Date.now()}`,
      ...parsed.data,
    };
    if (existingIdx >= 0) vars[existingIdx] = saved;
    else vars.push(saved);
    db.procurementVariables = vars;
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'PROCUREMENT',
      'ProcurementVariable',
      `บันทึกตัวแปรแบบฟอร์ม {{${saved.variableKey}}} (${saved.labelTh})`,
      saved.id
    );
    res.status(201).json({ ok: true, variable: saved, variables: vars });
  }
);

procurementEgpRouter.delete(
  '/variables/:id',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'delete'),
  (req, res) => {
    const db = getDb();
    db.procurementVariables = (db.procurementVariables || []).filter((v) => v.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  }
);

procurementEgpRouter.get(
  '/po-templates',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({ ok: true, poTemplates: db.poTemplates || [] });
  }
);

procurementEgpRouter.post(
  '/po-templates',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = PoTemplatePresetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'ข้อมูลเทมเพลตไม่ถูกต้อง' });
      return;
    }
    const db = getDb();
    const list = db.poTemplates || [];
    const created = {
      id: `po-tpl-${Date.now()}`,
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    list.unshift(created);
    db.poTemplates = list;
    saveDb(db);
    logAudit(
      req.authUser!,
      'CREATE',
      'PROCUREMENT',
      'PoTemplate',
      `บันทึกเทมเพลตใบสั่งซื้อ: ${created.name}`,
      created.id
    );
    res.status(201).json({ ok: true, template: created, poTemplates: list });
  }
);

// ---------------------------------------------------------------------------
// 4. AI Vision & Smart Text Endpoints (สมุดเลข / ใบส่งของ / ไฮไลท์แดง / PO เว็บ)
// ---------------------------------------------------------------------------
procurementEgpRouter.post(
  '/ai/scan-book-codes',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  async (req, res) => {
    const { imageBase64, mimeType, rawText, fiscalYear, apiKey } = req.body || {};
    const result = await analyzeBookCodes({ imageBase64, mimeType, rawText, fiscalYear, apiKey });
    res.json({ ok: true, ...result });
  }
);

procurementEgpRouter.post(
  '/ai/scan-delivery-note',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  async (req, res) => {
    const { imageBase64, mimeType, rawText, apiKey } = req.body || {};
    const result = await analyzeDeliveryNote({ imageBase64, mimeType, rawText, apiKey });
    res.json({ ok: true, ...result });
  }
);

procurementEgpRouter.post(
  '/ai/scan-red-highlights',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  async (req, res) => {
    const { imageBase64, mimeType, rawText, apiKey } = req.body || {};
    const result = await analyzeRedHighlights({ imageBase64, mimeType, rawText, apiKey });
    res.json({ ok: true, ...result });
  }
);

procurementEgpRouter.post(
  '/ai/adapt-web-po',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  async (req, res) => {
    const { pastedWebText, baseTemplateBody, apiKey } = req.body || {};
    if (!String(pastedWebText || '').trim()) {
      res.status(400).json({ ok: false, error: 'กรุณาวางข้อความจากอินเทอร์เน็ต/ร้านค้าก่อนประมวลผล' });
      return;
    }
    const result = await adaptWebTextToObecPo({ pastedWebText, baseTemplateBody, apiKey });
    res.json({ ok: true, ...result });
  }
);

procurementEgpRouter.post(
  '/ai/scan-project-image',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  async (req, res) => {
    const { imageBase64, mimeType, rawText, fiscalYear, apiKey } = req.body || {};
    if (!imageBase64 && !String(rawText || '').trim()) {
      res.status(400).json({ ok: false, error: 'กรุณาอัปโหลดรูปภาพเอกสารโครงการหรือวางข้อความก่อนวิเคราะห์' });
      return;
    }
    const result = await analyzeProcurementProjectImage({
      imageBase64,
      mimeType,
      rawText,
      fiscalYear,
      apiKey,
    });
    res.json({ ok: true, ...result });
  }
);

// ---------------------------------------------------------------------------
// 5. e-GP Bidding File Importer, Live RSS Lookup, & OCDS/CSV Bidding Export
// ---------------------------------------------------------------------------
procurementEgpRouter.post(
  '/egp/parse-bidding-file',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req, res) => {
    const { content, fileName, fiscalYear } = req.body || {};
    if (!String(content || '').trim()) {
      res.status(400).json({ ok: false, error: 'กรุณาเลือกไฟล์ Bidding File (CSV/JSON/XML) หรือวางลิงก์/ข้อมูล e-GP' });
      return;
    }
    const parsed = parseEgpBiddingFileContent({
      content: String(content),
      fileName: typeof fileName === 'string' ? fileName : undefined,
      defaultFiscalYear: typeof fiscalYear === 'string' ? fiscalYear : '2570',
    });
    res.json({ ok: true, ...parsed });
  }
);

procurementEgpRouter.post(
  '/egp/fetch-live',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  async (req, res) => {
    const { deptId, deptsubId, methodId, anounceType, projectId, fiscalYear } = req.body || {};
    const result = await fetchLiveEgpPublicFeed({
      deptId: typeof deptId === 'string' ? deptId : undefined,
      deptsubId: typeof deptsubId === 'string' ? deptsubId : undefined,
      methodId: typeof methodId === 'string' ? methodId : undefined,
      anounceType: typeof anounceType === 'string' ? anounceType : undefined,
      projectId: typeof projectId === 'string' ? projectId : undefined,
      fiscalYear: typeof fiscalYear === 'string' ? fiscalYear : '2570',
    });
    res.json(result);
  }
);

procurementEgpRouter.get(
  '/projects/:id/egp-bidding-file',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'export'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const project = db.procurements.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการที่ระบุ' });
      return;
    }
    const format = String(req.query.format || 'json').toLowerCase();
    const schoolName = db.settings?.schoolName || 'โรงเรียนบ้านหาดเค็ด';
    const schoolCode = db.settings?.schoolCode || '1055250417';
    const safeId = (project.egpProjectNo || project.poNumber || project.id).replace(/[^A-Za-z0-9_-]/g, '_');

    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'PROCUREMENT',
      'EgpBiddingFile',
      `ส่งออก e-GP Bidding File (${format.toUpperCase()}) โครงการ ${project.poNumber}`,
      project.id
    );

    if (format === 'csv') {
      const csv = exportProjectToEgpBiddingCsv(project, schoolName);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="eGP_Bidding_${safeId}.csv"`);
      res.send(csv);
      return;
    }

    const ocdsJson = exportProjectToOcdsBiddingJson(project, schoolName, schoolCode);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="eGP_Bidding_OCDS_${safeId}.json"`);
    res.send(JSON.stringify(ocdsJson, null, 2));
  }
);
