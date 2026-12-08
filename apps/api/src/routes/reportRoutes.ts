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
import { convertReportHtmlToDocxBuffer } from '../services/htmlToDocxService.js';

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
    if (format === 'docx' || format === 'word') {
      const docxBuf = await convertReportHtmlToDocxBuffer(html, {
        title: `KRUPOCK_${templateCode}`,
        orientation: 'auto',
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="KRUPOCK_${templateCode}.docx"`
      );
      res.send(docxBuf);
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  }
);

/**
 * Universal Genuine Word Office 365 & Google Docs (.docx) converter endpoint
 * Converts any frontend-rendered A4 HTML report into a valid OOXML `.docx` ZIP package.
 */
reportRouter.post('/html-to-docx', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const html = typeof req.body?.html === 'string' ? req.body.html : '';
  const filename = typeof req.body?.filename === 'string' && req.body.filename.trim()
    ? req.body.filename.trim().replace(/\.docx?$/i, '')
    : 'KRUPOCK_Report';
  const orientation =
    req.body?.orientation === 'landscape' || req.body?.orientation === 'portrait'
      ? req.body.orientation
      : 'auto';

  if (!html.trim()) {
    res.status(400).json({ ok: false, error: 'ไม่มีเนื้อหา HTML สำหรับสร้างไฟล์ Word (.docx)' });
    return;
  }

  const docxBuf = await convertReportHtmlToDocxBuffer(html, {
    title: filename,
    orientation,
  });
  const safeName = encodeURIComponent(`${filename.replace(/[/\\?%*:|"<>]/g, '_')}.docx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="krupock-report.docx"; filename*=UTF-8''${safeName}`
  );
  res.send(docxBuf);
});
