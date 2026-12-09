import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import type {
  AssetInspectionLogEntity,
  AssetRegistryItemEntity,
  AssetRepairRequestEntity,
  AssetReportSnapshotEntity,
} from '../types/storeTypes.js';

export const assetRegistryRouter = Router();

function formatThaiShortDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear() + 543;
  return `${d}/${m}/${y}`;
}

/**
 * Exact Thai Government Fiscal-Year Straight-Line Depreciation Schedule
 * (Migrated verbatim from Ban Hat Khet Google Apps Script index.html):
 * - Fiscal year ends 30 September
 * - Acquired after day 15 -> start depreciation next month
 * - Salvage value = 1.00 THB
 */
export function computeThaiDepreciationSchedule(
  asset: AssetRegistryItemEntity,
  ratePercentInput?: number
) {
  const cost = Number(asset.assetPrice) || 0;
  const amount = Math.max(1, Number(asset.amount) || 1);
  const totalValue = cost * amount;
  const usefulLife = Math.max(1, Number(asset.usefulLife) || 3);
  const ratePercent =
    ratePercentInput && ratePercentInput > 0
      ? ratePercentInput
      : Number((100 / usefulLife).toFixed(2));
  const salvageValue = totalValue >= 1 ? 1 : 0;

  const acqDate = asset.assetAcquisitionDate
    ? new Date(asset.assetAcquisitionDate)
    : new Date();
  const safeAcqDate = Number.isNaN(acqDate.getTime()) ? new Date() : acqDate;

  const annualDepreciation = totalValue / usefulLife;
  const monthlyDepreciation = annualDepreciation / 12;

  const startDepMonth =
    safeAcqDate.getDate() > 15 ? safeAcqDate.getMonth() + 1 : safeAcqDate.getMonth();
  const firstDayOfDep = new Date(safeAcqDate.getFullYear(), startDepMonth, 1);

  let firstFiscalYearEndYear = safeAcqDate.getFullYear();
  if (safeAcqDate.getMonth() > 8) {
    firstFiscalYearEndYear += 1;
  }
  const firstFiscalYearEndDate = new Date(firstFiscalYearEndYear, 8, 30);

  let monthsInFirstYear =
    (firstFiscalYearEndDate.getFullYear() - firstDayOfDep.getFullYear()) * 12 -
    firstDayOfDep.getMonth() +
    firstFiscalYearEndDate.getMonth() +
    1;
  if (monthsInFirstYear < 0) monthsInFirstYear = 0;

  const rows: Array<{
    date: string;
    description: string;
    quantity: number;
    itemValue: number;
    totalValue: number;
    usefulLife: string;
    rate: string;
    annualDepreciation: number;
    accumulated: number;
    netBookValue: number;
    remainingYears: number;
    remarks: string;
  }> = [
    {
      date: formatThaiShortDate(safeAcqDate),
      description: asset.assetName,
      quantity: amount,
      itemValue: cost,
      totalValue,
      usefulLife: `${usefulLife} ปี`,
      rate: `${ratePercent}%`,
      annualDepreciation: 0,
      accumulated: 0,
      netBookValue: totalValue,
      remainingYears: usefulLife,
      remarks: asset.acquisitionMethod || '',
    },
  ];

  let accumulated = 0;
  let endYear = firstFiscalYearEndYear;
  let totalMonthsDepreciated = 0;
  const totalMonthsInLife = usefulLife * 12;

  for (let i = 1; i <= usefulLife + 2; i += 1) {
    if (totalMonthsDepreciated >= totalMonthsInLife) break;
    let monthsThisPeriod = i === 1 ? monthsInFirstYear : 12;
    let desc =
      i === 1 && monthsInFirstYear > 0 && monthsInFirstYear < 12
        ? `คำนวณค่าเสื่อมราคาระยะเวลาปีที่ ${i} (${monthsThisPeriod} เดือน)`
        : `คำนวณค่าเสื่อมราคาระยะเวลาปีที่ ${i}`;

    if (totalMonthsDepreciated + monthsThisPeriod > totalMonthsInLife) {
      monthsThisPeriod = totalMonthsInLife - totalMonthsDepreciated;
      desc = `คำนวณค่าเสื่อมราคาระยะเวลาปีที่ ${i} (${monthsThisPeriod} เดือน)`;
    }
    if (monthsThisPeriod <= 0) {
      endYear += 1;
      continue;
    }

    let depThisPeriod = monthlyDepreciation * monthsThisPeriod;
    if (totalMonthsDepreciated + monthsThisPeriod >= totalMonthsInLife) {
      depThisPeriod = Math.max(0, totalValue - accumulated - salvageValue);
    }

    accumulated += depThisPeriod;
    const netBookValue = Math.max(salvageValue, totalValue - accumulated);
    totalMonthsDepreciated += monthsThisPeriod;
    const yearEndDate = new Date(endYear, 8, 30);

    rows.push({
      date: formatThaiShortDate(yearEndDate),
      description: desc,
      quantity: amount,
      itemValue: cost,
      totalValue,
      usefulLife: `${usefulLife} ปี`,
      rate: `${ratePercent}%`,
      annualDepreciation: Number(depThisPeriod.toFixed(2)),
      accumulated: Number(accumulated.toFixed(2)),
      netBookValue: Number(netBookValue.toFixed(2)),
      remainingYears: Math.max(0, usefulLife - i),
      remarks: netBookValue <= salvageValue ? 'คงเหลือมูลค่าซาก 1 บาท' : '',
    });

    endYear += 1;
  }

  return {
    totalValue: Number(totalValue.toFixed(2)),
    usefulLife,
    ratePercent,
    annualDepreciation: Number(annualDepreciation.toFixed(2)),
    rows,
  };
}

// ============================================================================
// 1. GET ALL ASSET REGISTRY DATA + SUMMARY KPIS
// ============================================================================
assetRegistryRouter.get('/all', authenticateJwt, (_req, res) => {
  const db = getDb();
  const items = db.assetRegistryItems || [];
  const totalValue = items.reduce(
    (sum, i) => sum + (Number(i.assetPrice) || 0) * (Number(i.amount) || 1),
    0
  );

  const byTypeMap = new Map<string, { name: string; count: number; totalValue: number }>();
  const byLocMap = new Map<string, { name: string; count: number; totalValue: number }>();

  for (const item of items) {
    const val = (Number(item.assetPrice) || 0) * (Number(item.amount) || 1);
    const tName = item.assetType || 'ไม่ระบุประเภท';
    const curT = byTypeMap.get(tName) || { name: tName, count: 0, totalValue: 0 };
    curT.count += 1;
    curT.totalValue += val;
    byTypeMap.set(tName, curT);

    const lName = item.assetLocation || 'ไม่ระบุสถานที่';
    const curL = byLocMap.get(lName) || { name: lName, count: 0, totalValue: 0 };
    curL.count += 1;
    curL.totalValue += val;
    byLocMap.set(lName, curL);
  }

  res.json({
    ok: true,
    summary: {
      totalItems: items.length,
      totalValue: Number(totalValue.toFixed(2)),
      normalCount: items.filter((i) => i.assetStatus === 'ใช้งานปกติ').length,
      damagedCount: items.filter((i) => i.assetStatus === 'ชำรุด').length,
      repairingCount: items.filter((i) => i.assetStatus === 'อยู่ระหว่างซ่อม').length,
      budgetValue: items
        .filter((i) => i.purchaseFundType === 'เงินงบประมาณ')
        .reduce((a, i) => a + (Number(i.assetPrice) || 0) * (Number(i.amount) || 1), 0),
      donationValue: items
        .filter((i) => i.purchaseFundType === 'เงินบริจาค')
        .reduce((a, i) => a + (Number(i.assetPrice) || 0) * (Number(i.amount) || 1), 0),
    },
    byType: Array.from(byTypeMap.values()).sort((a, b) => b.count - a.count),
    byLocation: Array.from(byLocMap.values()).sort((a, b) => b.count - a.count),
    items,
    assetTypes: db.assetTypes || [],
    locations: db.assetLocations || [],
    repairRequests: db.assetRepairRequests || [],
    inspectionPeriods: db.assetInspectionPeriods || [],
    inspections: db.assetInspectionLogs || [],
    reportSnapshots: db.assetReportSnapshots || [],
    integrationConfig: db.assetIntegrationConfig || null,
  });
});

// ============================================================================
// 2. ASSET ITEMS CRUD
// ============================================================================
assetRegistryRouter.post(
  '/items',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const assetCode = String(b.assetCode || '').trim();
    const assetName = String(b.assetName || '').trim();
    if (!assetCode || !assetName) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุรหัสครุภัณฑ์และชื่อครุภัณฑ์' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const item: AssetRegistryItemEntity = {
      id: `IT-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      assetCode,
      assetName,
      modelBrand: String(b.modelBrand || '').trim(),
      assetType: String(b.assetType || '').trim(),
      assetAcquisitionDate: String(b.assetAcquisitionDate || nowIso.slice(0, 10)).trim(),
      assetPrice: Number(b.assetPrice) || 0,
      purchaseFundType: String(b.purchaseFundType || 'เงินงบประมาณ').trim(),
      assetLocation: String(b.assetLocation || '').trim(),
      assetCustodian: String(b.assetCustodian || req.authUser!.fullName).trim(),
      assetStatus: String(b.assetStatus || 'ใช้งานปกติ').trim(),
      usefulLife: Math.max(1, Number(b.usefulLife) || 3),
      amount: Math.max(1, Number(b.amount) || 1),
      unit: String(b.unit || '').trim(),
      specifications: String(b.specifications || '').trim(),
      transferLogs: [`${nowIso.slice(0, 10)}: รับเข้าระบบโดย ${req.authUser!.fullName}`],
      images: Array.isArray(b.images)
        ? b.images.filter(Boolean)
        : typeof b.assetImageUrl === 'string' && b.assetImageUrl.trim()
        ? [b.assetImageUrl.trim()]
        : [],
      sellerName: String(b.sellerName || '').trim(),
      sellerAddress: String(b.sellerAddress || '').trim(),
      sellerPhone: String(b.sellerPhone || '').trim(),
      acquisitionMethod: String(b.acquisitionMethod || 'ตกลงราคา').trim(),
      updatedAt: nowIso,
    };

    db.assetRegistryItems = [item, ...(db.assetRegistryItems || [])];
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'ASSET_REGISTRY',
      'AssetRegistryItem',
      `เพิ่มครุภัณฑ์ ${item.assetCode} ${item.assetName}`,
      item.id
    );

    res.status(201).json({ ok: true, item });
  }
);

assetRegistryRouter.put(
  '/items/:id',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.assetRegistryItems || [];
    const idx = list.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบครุภัณฑ์ที่ระบุ' });
      return;
    }

    const cur = list[idx];
    const b = req.body || {};
    const nowIso = new Date().toISOString();
    const nextLogs = Array.isArray(b.transferLogs) ? b.transferLogs : [...(cur.transferLogs || [])];
    if (typeof b.newTransferLog === 'string' && b.newTransferLog.trim()) {
      nextLogs.push(
        `${nowIso.slice(0, 10)} โดย ${req.authUser!.fullName}: ${b.newTransferLog.trim()}`
      );
    }

    const updated: AssetRegistryItemEntity = {
      ...cur,
      assetCode: b.assetCode !== undefined ? String(b.assetCode).trim() : cur.assetCode,
      assetName: b.assetName !== undefined ? String(b.assetName).trim() : cur.assetName,
      modelBrand: b.modelBrand !== undefined ? String(b.modelBrand).trim() : cur.modelBrand,
      assetType: b.assetType !== undefined ? String(b.assetType).trim() : cur.assetType,
      assetAcquisitionDate:
        b.assetAcquisitionDate !== undefined
          ? String(b.assetAcquisitionDate).trim()
          : cur.assetAcquisitionDate,
      assetPrice: b.assetPrice !== undefined ? Number(b.assetPrice) || 0 : cur.assetPrice,
      purchaseFundType:
        b.purchaseFundType !== undefined
          ? String(b.purchaseFundType).trim()
          : cur.purchaseFundType,
      assetLocation:
        b.assetLocation !== undefined ? String(b.assetLocation).trim() : cur.assetLocation,
      assetCustodian:
        b.assetCustodian !== undefined ? String(b.assetCustodian).trim() : cur.assetCustodian,
      assetStatus: b.assetStatus !== undefined ? String(b.assetStatus).trim() : cur.assetStatus,
      usefulLife: b.usefulLife !== undefined ? Math.max(1, Number(b.usefulLife) || 3) : cur.usefulLife,
      amount: b.amount !== undefined ? Math.max(1, Number(b.amount) || 1) : cur.amount,
      unit: b.unit !== undefined ? String(b.unit).trim() : cur.unit,
      specifications:
        b.specifications !== undefined ? String(b.specifications).trim() : cur.specifications,
      sellerName: b.sellerName !== undefined ? String(b.sellerName).trim() : cur.sellerName,
      sellerAddress:
        b.sellerAddress !== undefined ? String(b.sellerAddress).trim() : cur.sellerAddress,
      sellerPhone: b.sellerPhone !== undefined ? String(b.sellerPhone).trim() : cur.sellerPhone,
      acquisitionMethod:
        b.acquisitionMethod !== undefined
          ? String(b.acquisitionMethod).trim()
          : cur.acquisitionMethod,
      transferLogs: nextLogs,
      images: Array.isArray(b.images)
        ? b.images.filter(Boolean)
        : typeof b.assetImageUrl === 'string' && b.assetImageUrl.trim()
        ? [b.assetImageUrl.trim(), ...(cur.images || [])]
        : cur.images,
      updatedAt: nowIso,
    };

    list[idx] = updated;
    db.assetRegistryItems = list;
    saveDb(db);
    res.json({ ok: true, item: updated });
  }
);

assetRegistryRouter.delete(
  '/items/:id',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'delete'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.assetRegistryItems || [];
    const target = list.find((i) => i.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบครุภัณฑ์' });
      return;
    }
    db.assetRegistryItems = list.filter((i) => i.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true, deletedId: target.id });
  }
);

// ============================================================================
// 3. DEPRECIATION CALCULATOR (EXACT THAI FISCAL YEAR FORMULA)
// ============================================================================
assetRegistryRouter.get('/depreciation/:id', authenticateJwt, (req, res) => {
  const db = getDb();
  const asset = (db.assetRegistryItems || []).find(
    (i) => i.id === req.params.id || i.assetCode === req.params.id
  );
  if (!asset) {
    res.status(404).json({ ok: false, error: 'ไม่พบครุภัณฑ์ที่เลือก' });
    return;
  }
  const rate = req.query.rate ? Number(req.query.rate) : undefined;
  const schedule = computeThaiDepreciationSchedule(asset, rate);
  res.json({ ok: true, asset, schedule });
});

// ============================================================================
// 4. REPAIR REQUESTS & ANNUAL INSPECTIONS
// ============================================================================
assetRegistryRouter.post('/repairs', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  const assetId = String(b.assetId || '').trim();
  const description = String(b.description || '').trim();
  if (!assetId || !description) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุรหัสครุภัณฑ์และอาการชำรุด' });
    return;
  }
  const db = getDb();
  const entry: AssetRepairRequestEntity = {
    id: `RE-${Date.now().toString(36)}`,
    assetId,
    reporter: String(b.reporter || req.authUser!.fullName),
    description,
    dateReported: new Date().toISOString().slice(0, 10),
    status: String(b.status || 'รอดำเนินการ'),
    images: Array.isArray(b.images) ? b.images : [],
  };
  db.assetRepairRequests = [entry, ...(db.assetRepairRequests || [])];
  saveDb(db);
  res.status(201).json({ ok: true, item: entry });
});

assetRegistryRouter.post('/inspections', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  const codeOrId = String(b.assetCode || '').trim();
  const periodId = String(b.periodId || 'hk-2569').trim();
  const status = String(b.status || 'ปกติ/ใช้อยู่').trim();
  const db = getDb();
  const matched = (db.assetRegistryItems || []).find(
    (i) => i.assetCode === codeOrId || i.id === codeOrId
  );
  if (!matched) {
    res.status(404).json({ ok: false, error: 'ไม่พบรหัสครุภัณฑ์ในทะเบียน' });
    return;
  }
  const entry: AssetInspectionLogEntity = {
    id: `IN-${Date.now().toString(36)}`,
    assetCode: matched.assetCode,
    periodId,
    status,
    inspector: req.authUser!.fullName,
    date: new Date().toISOString().slice(0, 10),
    damageDescription: String(b.damageDescription || '').trim(),
    notes: String(b.notes || '').trim(),
  };
  db.assetInspectionLogs = [entry, ...(db.assetInspectionLogs || [])];
  saveDb(db);
  res.status(201).json({ ok: true, item: entry, asset: matched });
});

// ============================================================================
// 5. OFFICIAL A4 PORTRAIT REPORT SNAPSHOT DATABASE (เก็บประวัติรายงานในฐานข้อมูล)
// ============================================================================
assetRegistryRouter.get('/reports', authenticateJwt, (_req, res) => {
  const db = getDb();
  res.json({ ok: true, items: db.assetReportSnapshots || [] });
});

assetRegistryRouter.post('/reports', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  const db = getDb();
  const allItems = db.assetRegistryItems || [];
  const reportType: 'SCHOOL_OVERVIEW_A4' | 'INDIVIDUAL_LEDGER_A4' =
    b.reportType === 'INDIVIDUAL_LEDGER_A4' ? 'INDIVIDUAL_LEDGER_A4' : 'SCHOOL_OVERVIEW_A4';
  const fiscalYear = String(b.fiscalYear || '2569').trim();
  const selectedIds: string[] | null = Array.isArray(b.itemIds) ? b.itemIds : null;

  const snapshotItems =
    selectedIds && selectedIds.length > 0
      ? allItems.filter((i) => selectedIds.includes(i.id))
      : allItems;

  const totalValue = snapshotItems.reduce(
    (sum, i) => sum + (Number(i.assetPrice) || 0) * (Number(i.amount) || 1),
    0
  );
  const seq = String((db.assetReportSnapshots?.length || 0) + 1).padStart(3, '0');
  const snapshot: AssetReportSnapshotEntity = {
    id: `arpt-${Date.now().toString(36)}`,
    reportCode: String(b.reportCode || `หค.พด.${seq}/${fiscalYear}`),
    reportType,
    titleTh: String(
      b.titleTh ||
        (reportType === 'INDIVIDUAL_LEDGER_A4'
          ? `ทะเบียนคุมทรัพย์สินรายรายการ (${snapshotItems[0]?.assetCode || ''})`
          : `รายงานทะเบียนครุภัณฑ์ภาพรวมโรงเรียนบ้านหาดเค็ด ประจำปีงบประมาณ ${fiscalYear}`)
    ),
    fiscalYear,
    filterSummary: String(b.filterSummary || `จำนวน ${snapshotItems.length} รายการ`),
    totalItems: snapshotItems.length,
    totalValue: Number(totalValue.toFixed(2)),
    normalCount: snapshotItems.filter((i) => i.assetStatus === 'ใช้งานปกติ').length,
    damagedCount: snapshotItems.filter((i) => i.assetStatus === 'ชำรุด').length,
    repairingCount: snapshotItems.filter((i) => i.assetStatus === 'อยู่ระหว่างซ่อม').length,
    snapshotItems,
    createdBy: req.authUser!.fullName,
    createdAt: new Date().toISOString(),
  };

  db.assetReportSnapshots = [snapshot, ...(db.assetReportSnapshots || [])];
  saveDb(db);

  logAudit(
    req.authUser!,
    'CREATE',
    'ASSET_REPORT',
    'AssetReportSnapshot',
    `บันทึกรีพอร์ตครุภัณฑ์ A4 แนวตั้งลงฐานข้อมูล: ${snapshot.reportCode} (${snapshot.totalItems} รายการ)`,
    snapshot.id
  );

  res.status(201).json({ ok: true, item: snapshot });
});

assetRegistryRouter.delete(
  '/reports/:id',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'delete'),
  (req, res) => {
    const db = getDb();
    db.assetReportSnapshots = (db.assetReportSnapshots || []).filter(
      (r) => r.id !== req.params.id
    );
    saveDb(db);
    res.json({ ok: true, deletedId: req.params.id });
  }
);

// ============================================================================
// 6. 100% NATIVE KRUPOCK.COM DB MANAGEMENT (TYPES, LOCATIONS, PERIODS, BACKUP)
// ============================================================================
assetRegistryRouter.post('/types', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อประเภทครุภัณฑ์' });
    return;
  }
  const db = getDb();
  const next = { id: `atype-${Date.now().toString(36)}`, name };
  db.assetTypes = [...(db.assetTypes || []), next];
  saveDb(db);
  res.status(201).json({ ok: true, item: next });
});

assetRegistryRouter.delete('/types/:id', authenticateJwt, (req, res) => {
  const db = getDb();
  db.assetTypes = (db.assetTypes || []).filter((t) => t.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});

assetRegistryRouter.post('/locations', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อสถานที่/อาคารเรียน' });
    return;
  }
  const db = getDb();
  const next = {
    id: `aloc-${Date.now().toString(36)}`,
    name,
    description: String(req.body?.description || '').trim(),
  };
  db.assetLocations = [...(db.assetLocations || []), next];
  saveDb(db);
  res.status(201).json({ ok: true, item: next });
});

assetRegistryRouter.delete('/locations/:id', authenticateJwt, (req, res) => {
  const db = getDb();
  db.assetLocations = (db.assetLocations || []).filter((l) => l.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});

assetRegistryRouter.get('/export-backup', authenticateJwt, (_req, res) => {
  const db = getDb();
  res.json({
    ok: true,
    exportedAt: new Date().toISOString(),
    source: 'KRUPOCK.COM 100% Native Asset Database',
    data: {
      items: db.assetRegistryItems || [],
      assetTypes: db.assetTypes || [],
      locations: db.assetLocations || [],
      repairRequests: db.assetRepairRequests || [],
      inspectionPeriods: db.assetInspectionPeriods || [],
      inspections: db.assetInspectionLogs || [],
      reportSnapshots: db.assetReportSnapshots || [],
    },
  });
});

assetRegistryRouter.post('/import-backup', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const payload = req.body?.data || req.body;
  if (!payload || !Array.isArray(payload.items)) {
    res.status(400).json({ ok: false, error: 'ไฟล์สำรองไม่ถูกต้อง (ไม่พบรายการ items)' });
    return;
  }
  const db = getDb();
  db.assetRegistryItems = payload.items;
  if (Array.isArray(payload.assetTypes)) db.assetTypes = payload.assetTypes;
  if (Array.isArray(payload.locations)) db.assetLocations = payload.locations;
  if (Array.isArray(payload.repairRequests)) db.assetRepairRequests = payload.repairRequests;
  if (Array.isArray(payload.inspectionPeriods)) db.assetInspectionPeriods = payload.inspectionPeriods;
  if (Array.isArray(payload.inspections)) db.assetInspectionLogs = payload.inspections;
  if (Array.isArray(payload.reportSnapshots)) db.assetReportSnapshots = payload.reportSnapshots;
  saveDb(db);

  logAudit(
    req.authUser!,
    'UPDATE',
    'ASSET_REGISTRY',
    'AssetBackupRestore',
    `นำเข้า/กู้คืนฐานข้อมูลครุภัณฑ์ KRUPOCK.COM (${payload.items.length} รายการ)`,
    'native-db'
  );
  res.json({ ok: true, importedItems: payload.items.length });
});

// ============================================================================
// 7. PUBLIC QR SCAN ASSET LOOKUP (สแกน QR สติกเกอร์ติดอุปกรณ์ → แสดงป๊อปอัปข้อมูลทันที)
// ============================================================================
assetRegistryRouter.get('/public/qr/:code', (req, res) => {
  const rawCode = decodeURIComponent(String(req.params.code || '')).trim();
  const norm = rawCode.toLowerCase();
  const db = getDb();
  const items = db.assetRegistryItems || [];
  const asset = items.find(
    (i) =>
      i.id.toLowerCase() === norm ||
      i.assetCode.toLowerCase() === norm ||
      i.assetCode.replace(/\s+/g, '').toLowerCase() === norm.replace(/\s+/g, '')
  );

  if (!asset) {
    res.status(404).json({ ok: false, error: `ไม่พบครุภัณฑ์รหัส "${rawCode}" ในฐานข้อมูลโรงเรียนบ้านหาดเค็ด` });
    return;
  }

  const schedule = computeThaiDepreciationSchedule(asset);
  const latestInspection = (db.assetInspectionLogs || [])
    .filter((l) => l.assetCode === asset.assetCode)
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  const repairHistory = (db.assetRepairRequests || []).filter(
    (r) => r.assetId === asset.assetCode || r.assetId === asset.id
  );

  res.json({
    ok: true,
    schoolName: db.settings?.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    schoolCodeObec: db.settings?.schoolCode || '1055250417',
    affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    asset,
    depreciation: {
      totalValue: schedule.totalValue,
      usefulLife: schedule.usefulLife,
      ratePercent: schedule.ratePercent,
      annualDepreciation: schedule.annualDepreciation,
      latestNetBookValue:
        schedule.rows[schedule.rows.length - 1]?.netBookValue ?? schedule.totalValue,
      rows: schedule.rows,
    },
    latestInspection,
    repairHistory,
  });
});
