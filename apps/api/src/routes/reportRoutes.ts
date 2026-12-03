import { Router } from 'express';
import { getDb, logAudit } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import {
  generateObecExcelBuffer,
  generateObecReportHtml,
  ReportTemplateCode,
} from '../services/reportService.js';

export const reportRouter = Router();

reportRouter.get(
  '/preview',
  authenticateJwt,
  requirePermission('OBEC_REPORTS', 'read'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const templateCode = (req.query.templateCode as ReportTemplateCode) || 'OBEC_MEMO';
    const numeralStyle = req.query.numeralStyle === 'thai' ? 'thai' : 'arabic';
    const includeGaruda = req.query.includeGaruda !== 'false';

    const html = await generateObecReportHtml(db, {
      templateCode,
      numeralStyle,
      includeGaruda,
    });
    res.json({ ok: true, templateCode, html });
  }
);

reportRouter.get(
  '/export',
  authenticateJwt,
  requirePermission('OBEC_REPORTS', 'export'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const templateCode = (req.query.templateCode as ReportTemplateCode) || 'OBEC_MEMO';
    const format = String(req.query.format || 'html');
    const numeralStyle = req.query.numeralStyle === 'thai' ? 'thai' : 'arabic';
    const includeGaruda = req.query.includeGaruda !== 'false';

    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'OBEC_REPORTS',
      'ObecReport',
      `ส่งออกรายงาน ${templateCode} รูปแบบ ${format.toUpperCase()}`
    );

    if (format === 'excel') {
      const buf = await generateObecExcelBuffer(db, templateCode);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="KRUPOCK_${templateCode}.xlsx"`
      );
      res.send(buf);
      return;
    }

    const html = await generateObecReportHtml(db, {
      templateCode,
      numeralStyle,
      includeGaruda,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  }
);
