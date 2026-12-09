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
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';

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

/**
 * Comprehensive Executive & Classroom Analytics Dashboard Report Bundle
 * Aggregates live data from ALL modules (Classroom & ปพ.5, Health/Milk & MOPH Spider-Web,
 * Student Savings Bank, Home Visits GIS & SDQ, Procurement e-GP & Asset Registry)
 * so teachers/administrators can generate Separate, Combined Monthly, or Full Bound A4 Books!
 */
reportRouter.get('/executive-analytics-bundle', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const monthKey = String(req.query.month_key || '2569-12').trim();
  const gradeFilter = String(req.query.grade_level || 'ALL').trim();

  const activeStudentsAll = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && s.grade_level !== 'อ.2'
  );
  const scopedStudents =
    gradeFilter && gradeFilter !== 'ALL'
      ? activeStudentsAll.filter((s) => s.grade_level === gradeFilter)
      : activeStudentsAll;
  const scopedIds = new Set(scopedStudents.map((s) => s.id));
  const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

  // 1. Classroom & Academic ปพ.5
  const pp5Docs = (db.academicDocuments || []).filter((d) =>
    gradeFilter && gradeFilter !== 'ALL' ? d.grade_level === gradeFilter : true
  );
  const avgPp5Completion =
    pp5Docs.length > 0
      ? Math.round(pp5Docs.reduce((s, d) => s + (d.completion_pct || 0), 0) / pp5Docs.length)
      : 0;
  const activeTeachers = (db.schoolMasterTeachers || []).filter((t) => t.status === 'ACTIVE');

  // 2. Health, Weight-Height (MOPH), & School Milk
  const growthForMonth = (db.monthlyGrowthRecords || []).filter(
    (r) => scopedIds.has(r.student_id) && r.month_key === monthKey
  );
  // Fallback to latest available record per student if selected month has partial measurements
  const growthMap = new Map<string, (typeof growthForMonth)[number]>();
  for (const r of db.monthlyGrowthRecords || []) {
    if (!scopedIds.has(r.student_id)) continue;
    if (r.month_key <= monthKey) {
      const cur = growthMap.get(r.student_id);
      if (!cur || r.month_key > cur.month_key) growthMap.set(r.student_id, r);
    }
  }
  const effectiveGrowth = growthForMonth.length >= Math.max(1, Math.floor(scopedStudents.length * 0.4))
    ? growthForMonth
    : Array.from(growthMap.values());

  const measuredCount = effectiveGrowth.length;
  const meetsMophCount = effectiveGrowth.filter((r) => r.meets_moph_standard).length;
  const bmiNormalCount = effectiveGrowth.filter((r) => r.wfh_status === 'สมส่วน').length;
  const heightGoodCount = effectiveGrowth.filter((r) =>
    ['สูงตามเกณฑ์', 'ค่อนข้างสูง', 'สูง'].includes(r.hfa_status)
  ).length;
  const thinCount = effectiveGrowth.filter((r) => r.wfh_status === 'ผอม' || r.wfh_status === 'ค่อนข้างผอม').length;
  const obeseCount = effectiveGrowth.filter((r) => r.wfh_status === 'เริ่มอ้วน' || r.wfh_status === 'อ้วน').length;
  const avgBmi =
    measuredCount > 0
      ? Number((effectiveGrowth.reduce((s, r) => s + (r.bmi || 0), 0) / measuredCount).toFixed(2))
      : 0;

  // Milk logs in this month (or latest logs)
  const monthParts = monthKey.split('-');
  const adYear = Number(monthParts[0]) > 2400 ? Number(monthParts[0]) - 543 : Number(monthParts[0]) || 2026;
  const monthPrefix = `${adYear}-${(monthParts[1] || '12').padStart(2, '0')}`;
  const milkLogsAll = db.dailyMilkLogs || [];
  const milkLogsScoped = milkLogsAll.filter(
    (l) =>
      (gradeFilter === 'ALL' || l.grade_level === gradeFilter) &&
      (l.date.startsWith(monthPrefix) || milkLogsAll.length < 15)
  );
  let milkFull = 0;
  let milkPartial = 0;
  let milkNot = 0;
  let milkTotal = 0;
  const milkDates = new Set<string>();
  for (const log of milkLogsScoped) {
    milkDates.add(log.date);
    for (const [stuId, st] of Object.entries(log.records || {})) {
      if (!scopedIds.has(stuId)) continue;
      if (st === 'ABSENT') continue;
      milkTotal += 1;
      if (st === 'DRANK_FULL') milkFull += 1;
      else if (st === 'DRANK_PARTIAL') milkPartial += 1;
      else milkNot += 1;
    }
  }
  const milkCompliancePct = pct(milkFull, milkTotal);
  const healthSpiderWeb = [
    { axis: 'สมส่วน (BMI)', actual: pct(bmiNormalCount, measuredCount), mophTarget: 85 },
    { axis: 'ส่วนสูงตามเกณฑ์', actual: pct(heightGoodCount, measuredCount), mophTarget: 85 },
    { axis: 'ผ่านเกณฑ์ สธ.', actual: pct(meetsMophCount, measuredCount), mophTarget: 80 },
    { axis: 'ดื่มนมหมด', actual: milkCompliancePct, mophTarget: 90 },
    { axis: 'ครอบคลุมชั่งวัด', actual: pct(measuredCount, scopedStudents.length), mophTarget: 95 },
    { axis: 'ปลอดภาวะอ้วน/ผอม', actual: pct(Math.max(0, measuredCount - thinCount - obeseCount), measuredCount), mophTarget: 85 },
  ];

  // 3. Student Savings Bank
  const allSavings = (db.studentSavingEntries || []).filter((e) => scopedIds.has(e.student_id));
  const monthSavings = allSavings.filter((e) => e.month_key === monthKey);
  const upToMonthSavings = allSavings.filter((e) => e.month_key <= monthKey);
  const monthDepositTotal = monthSavings.reduce((s, e) => s + e.amount, 0);
  const cumulativeSavingsTotal = upToMonthSavings.reduce((s, e) => s + e.amount, 0);
  const activeSaversMonthSet = new Set(monthSavings.filter((e) => e.amount > 0).map((e) => e.student_id));

  const studentSavingsAgg = new Map<string, { monthTotal: number; cumTotal: number }>();
  for (const e of upToMonthSavings) {
    const cur = studentSavingsAgg.get(e.student_id) || { monthTotal: 0, cumTotal: 0 };
    cur.cumTotal += e.amount;
    if (e.month_key === monthKey) cur.monthTotal += e.amount;
    studentSavingsAgg.set(e.student_id, cur);
  }
  const topSavers = scopedStudents
    .map((s) => ({
      student_id: s.id,
      full_name: s.full_name,
      grade_level: s.grade_level,
      month_total: Number((studentSavingsAgg.get(s.id)?.monthTotal || 0).toFixed(2)),
      cumulative_total: Number((studentSavingsAgg.get(s.id)?.cumTotal || 0).toFixed(2)),
    }))
    .sort((a, b) => b.cumulative_total - a.cumulative_total)
    .slice(0, 5);

  // 4. Home Visits GIS & SDQ Screening
  const gisRecords = (db.studentHomeVisitGis || []).filter((g) => scopedIds.has(g.student_id));
  const visitedCount = gisRecords.filter((g) => g.visit_status === 'VISITED').length;
  const followUpCount = gisRecords.filter((g) => g.visit_status === 'FOLLOW_UP').length;
  const pendingVisitCount = Math.max(0, scopedStudents.length - visitedCount - followUpCount);
  const sdqNormal = gisRecords.filter((g) => g.sdq_risk_level === 'NORMAL').length;
  const sdqRisk = gisRecords.filter((g) => g.sdq_risk_level === 'RISK').length;
  const sdqProblem = gisRecords.filter((g) => g.sdq_risk_level === 'PROBLEM').length;
  const villageCountsMap = new Map<string, { village: string; count: number; visited: number }>();
  for (const g of gisRecords) {
    const key = g.village_name || `หมู่ ${g.moo_no}`;
    const cur = villageCountsMap.get(key) || { village: key, count: 0, visited: 0 };
    cur.count += 1;
    if (g.visit_status === 'VISITED') cur.visited += 1;
    villageCountsMap.set(key, cur);
  }

  // 5. Procurement e-GP & Asset Registry
  const projects = db.procurements || [];
  const totalProcurementAmount = projects.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0);
  const confirmedProjects = projects.filter((p) => p.isConfirmedSaved).length;
  const assetItems = db.assetRegistryItems || [];
  const totalAssetValue = assetItems.reduce(
    (s, a) => s + (Number(a.assetPrice) || 0) * (Number(a.amount) || 1),
    0
  );
  const assetNormalCount = assetItems.filter((a) => a.assetStatus === 'ใช้งานปกติ').length;
  const assetDamagedCount = assetItems.filter((a) => a.assetStatus === 'ชำรุด').length;
  const assetRepairingCount = assetItems.filter((a) => a.assetStatus === 'อยู่ระหว่างซ่อม').length;

  // 6. Per-Grade Unified Matrix (อ.3 – ม.3)
  const gradeMatrix = SCHOOL_GRADE_LEVELS.map((g) => {
    const gStus = activeStudentsAll.filter((s) => s.grade_level === g);
    const gIds = new Set(gStus.map((s) => s.id));
    const gGrowth = effectiveGrowth.filter((r) => gIds.has(r.student_id));
    const gMophOk = gGrowth.filter((r) => r.meets_moph_standard).length;
    const gMonthSav = monthSavings.filter((e) => gIds.has(e.student_id)).reduce((s, e) => s + e.amount, 0);
    const gCumSav = upToMonthSavings.filter((e) => gIds.has(e.student_id)).reduce((s, e) => s + e.amount, 0);
    const gVisited = gisRecords.filter((r) => gIds.has(r.student_id) && r.visit_status === 'VISITED').length;
    const gSdqWatch = gisRecords.filter(
      (r) => gIds.has(r.student_id) && (r.sdq_risk_level === 'RISK' || r.sdq_risk_level === 'PROBLEM')
    ).length;
    const gPp5Count = (db.academicDocuments || []).filter((d) => d.grade_level === g).length;
    return {
      grade_level: g,
      student_count: gStus.length,
      male_count: gStus.filter((s) => s.gender === 'M').length,
      female_count: gStus.filter((s) => s.gender === 'F').length,
      pp5_count: gPp5Count,
      measured_count: gGrowth.length,
      moph_pass_pct: pct(gMophOk, gGrowth.length),
      month_savings: Number(gMonthSav.toFixed(2)),
      cumulative_savings: Number(gCumSav.toFixed(2)),
      visited_count: gVisited,
      visited_pct: pct(gVisited, gStus.length),
      sdq_watch_count: gSdqWatch,
    };
  });

  res.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    monthKey,
    gradeFilter,
    school: {
      name: db.settings?.schoolName || 'โรงเรียนบ้านหาดเค็ด',
      codeObec: db.settings?.schoolCode || '1055250417',
      affiliation:
        db.academicSchoolConfig?.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      address:
        db.settings?.address || '207 หมู่ที่ 1 บ้านหาดเค็ด ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน 55000',
      academicYear: db.academicSchoolConfig?.academic_year || '2569',
      semester: db.academicSchoolConfig?.semester || '2',
      directorName: db.academicSchoolConfig?.director_name || '',
      reporterName: req.authUser?.fullName || 'นายปิยะพันธุ์ ขันไร่',
    },
    classroom: {
      totalStudents: scopedStudents.length,
      maleCount: scopedStudents.filter((s) => s.gender === 'M').length,
      femaleCount: scopedStudents.filter((s) => s.gender === 'F').length,
      totalTeachers: activeTeachers.length,
      pp5DocsCount: pp5Docs.length,
      avgPp5CompletionPct: avgPp5Completion,
    },
    healthMilk: {
      measuredCount,
      meetsMophCount,
      meetsMophPct: pct(meetsMophCount, measuredCount),
      bmiNormalPct: pct(bmiNormalCount, measuredCount),
      heightGoodPct: pct(heightGoodCount, measuredCount),
      avgBmi,
      thinCount,
      obeseCount,
      milkDaysRecorded: milkDates.size,
      milkCompliancePct,
      milkFull,
      milkPartial,
      milkNot,
      spiderWeb: healthSpiderWeb,
    },
    savings: {
      monthDepositTotal: Number(monthDepositTotal.toFixed(2)),
      cumulativeSavingsTotal: Number(cumulativeSavingsTotal.toFixed(2)),
      activeSaversCount: activeSaversMonthSet.size,
      participationPct: pct(activeSaversMonthSet.size, scopedStudents.length),
      avgPerStudentMonth:
        scopedStudents.length > 0 ? Number((monthDepositTotal / scopedStudents.length).toFixed(2)) : 0,
      avgPerStudentCumulative:
        scopedStudents.length > 0
          ? Number((cumulativeSavingsTotal / scopedStudents.length).toFixed(2))
          : 0,
      topSavers,
    },
    homeVisitsSdq: {
      totalMapped: gisRecords.length,
      visitedCount,
      followUpCount,
      pendingVisitCount,
      visitedPct: pct(visitedCount, scopedStudents.length),
      sdqNormal,
      sdqRisk,
      sdqProblem,
      byVillage: Array.from(villageCountsMap.values()).sort((a, b) => b.count - a.count),
    },
    procurementAssets: {
      totalProjects: projects.length,
      confirmedProjects,
      totalProcurementAmount: Number(totalProcurementAmount.toFixed(2)),
      totalAssets: assetItems.length,
      totalAssetValue: Number(totalAssetValue.toFixed(2)),
      assetNormalCount,
      assetDamagedCount,
      assetRepairingCount,
      recentProjects: projects.slice(0, 8).map((p) => ({
        poNumber: p.poNumber,
        egpProjectNo: p.egpProjectNo,
        title: p.title,
        vendorName: p.vendorName,
        totalAmount: p.totalAmount,
        isConfirmedSaved: Boolean(p.isConfirmedSaved),
      })),
    },
    gradeMatrix,
  });
});
