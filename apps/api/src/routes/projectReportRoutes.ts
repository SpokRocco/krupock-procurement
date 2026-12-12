import { Router } from 'express';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
} from '../middleware/authRbac.js';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  deleteProjectReportFromSupabase,
  getProjectReportFromSupabase,
  isSupabaseConfigured,
  listProjectReportsFromSupabase,
  upsertProjectReportToSupabase,
  type SupabaseProjectReportRow,
} from '../store/supabaseAdapter.js';

export const projectReportRouter = Router();

function computeSatisfactionLevel(avg: number): string {
  if (avg >= 4.5) return 'ดีเยี่ยม';
  if (avg >= 3.5) return 'ดี';
  if (avg >= 2.5) return 'ปานกลาง';
  if (avg >= 1.5) return 'พอใช้';
  return 'ปรับปรุง';
}

function summarizeReportPayload(payload: Record<string, unknown>) {
  // Budget summary (4 sources)
  const b = (payload.budget || {}) as Record<string, { received?: number; spent?: number }>;
  const keys = ['subsidy', 'revenue', 'free15', 'other'];
  let budgetReceived = 0;
  let budgetSpent = 0;
  for (const k of keys) {
    budgetReceived += Number(b[k]?.received || 0);
    budgetSpent += Number(b[k]?.spent || 0);
  }
  const budgetRemaining = Number((budgetReceived - budgetSpent).toFixed(2));

  // Satisfaction average (12 items)
  const satScores = Array.isArray(payload.satisfactionScores)
    ? payload.satisfactionScores.map((x) => Number(x || 0))
    : [];
  const satSum = satScores.reduce((acc, v) => acc + v, 0);
  const satAvg = satScores.length > 0 ? Number((satSum / satScores.length).toFixed(2)) : 4.5;
  const satLevel = computeSatisfactionLevel(satAvg);

  // Section 7.1 (15 items x 3 = 45)
  const sumItems = Array.isArray(payload.summaryImpactItems)
    ? (payload.summaryImpactItems as Array<{ score?: number }>)
    : [];
  const summaryScore45 =
    sumItems.length > 0
      ? sumItems.reduce((acc, it) => acc + Number(it?.score || 0), 0)
      : 45;

  // Section 7.2 (13 items x 5 = 65)
  const supItems = Array.isArray(payload.supervisionItems)
    ? (payload.supervisionItems as Array<{ score?: number }>)
    : [];
  const supervisionScore65 =
    supItems.length > 0
      ? supItems.reduce((acc, it) => acc + Number(it?.score || 0), 0)
      : 65;

  // Section 8.2 (10 items x 3 = 30)
  const evalItems = Array.isArray(payload.projectEvalItems)
    ? (payload.projectEvalItems as Array<{ quality?: number }>)
    : [];
  const evaluationScore30 =
    evalItems.length > 0
      ? evalItems.reduce((acc, it) => acc + Number(it?.quality || 0), 0)
      : 30;

  const photosCount = Array.isArray(payload.appendixPhotos) ? payload.appendixPhotos.length : 0;

  return {
    budgetReceived: Number(budgetReceived.toFixed(2)),
    budgetSpent: Number(budgetSpent.toFixed(2)),
    budgetRemaining,
    satAvg,
    satLevel,
    summaryScore45,
    supervisionScore65,
    evaluationScore30,
    photosCount,
  };
}

// ============================================================================
// GET /api/project-reports — List Reports directly from Supabase + School Defaults
// ============================================================================
projectReportRouter.get('/', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const academicYear = String(req.query.academic_year || 'ALL').trim();

  let items: SupabaseProjectReportRow[] = [];
  let storageSource: 'supabase-postgres' | 'local-cache' = 'local-cache';

  if (isSupabaseConfigured()) {
    const supa = await listProjectReportsFromSupabase(academicYear);
    if (supa.ok) {
      items = supa.items;
      storageSource = 'supabase-postgres';
    }
  }

  // Fallback / merge with local state only if Supabase isn't configured (e.g. offline dev)
  if (storageSource !== 'supabase-postgres') {
    const localRows = (db.projectImplementationReports || []) as unknown as SupabaseProjectReportRow[];
    items = localRows
      .filter((r) => academicYear === 'ALL' || r.academic_year === academicYear)
      .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  }

  const totalProjects = items.length;
  const completedCount = items.filter((r) => r.status === 'COMPLETED').length;
  const totalBudgetReceived = Number(
    items.reduce((acc, r) => acc + Number(r.budget_received || 0), 0).toFixed(2)
  );
  const totalBudgetSpent = Number(
    items.reduce((acc, r) => acc + Number(r.budget_spent || 0), 0).toFixed(2)
  );
  const totalBudgetRemaining = Number((totalBudgetReceived - totalBudgetSpent).toFixed(2));
  const avgSatisfaction =
    totalProjects > 0
      ? Number(
          (
            items.reduce((acc, r) => acc + Number(r.satisfaction_avg || 0), 0) / totalProjects
          ).toFixed(2)
        )
      : 0;

  const teachers = (db.schoolMasterTeachers || [])
    .filter((t) => t.status === 'ACTIVE')
    .map((t) => ({
      id: t.id,
      fullName: t.full_name,
      position: t.position || 'ครู',
      subjectGroup: t.subject_group || '',
    }));

  res.json({
    ok: true,
    storageSource,
    supabaseConnected: isSupabaseConfigured(),
    schoolDefaults: {
      schoolName: db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด',
      district: 'ภูเพียง',
      province: 'น่าน',
      educationArea:
        (db.settings.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1').replace(
          /\s*\(สพฐ\.\)\s*$/,
          ''
        ),
      directorName: db.settings.directorName || '',
      academicYear: db.settings.academicYear || '2569',
      semester: db.settings.semester || '2',
      logoUrl: db.siteSettings?.logo_light_url || '',
      currentUserName: req.authUser?.fullName || '',
      teachers,
    },
    kpis: {
      totalProjects,
      completedCount,
      draftCount: items.filter((r) => r.status === 'DRAFT').length,
      submittedCount: items.filter((r) => r.status === 'SUBMITTED').length,
      totalBudgetReceived,
      totalBudgetSpent,
      totalBudgetRemaining,
      avgSatisfaction,
    },
    items,
  });
});

// ============================================================================
// GET /api/project-reports/:id — Get Full 8-Section Project Report from Supabase
// ============================================================================
projectReportRouter.get('/:id', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id || '').trim();
  if (!id) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุรหัสรายงานโครงการ' });
    return;
  }

  let item: SupabaseProjectReportRow | null = null;
  if (isSupabaseConfigured()) {
    item = await getProjectReportFromSupabase(id);
  }
  if (!item) {
    const db = getDb();
    const localRows = (db.projectImplementationReports || []) as unknown as SupabaseProjectReportRow[];
    item = localRows.find((r) => r.id === id) || null;
  }
  if (!item) {
    res.status(404).json({ ok: false, error: 'ไม่พบรายงานผลการดำเนินงานโครงการนี้' });
    return;
  }
  res.json({ ok: true, item });
});

// ============================================================================
// POST /api/project-reports — Create or Update Project Report on Supabase 100%
// ============================================================================
projectReportRouter.post(
  '/',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as {
      id?: string;
      status?: 'DRAFT' | 'SUBMITTED' | 'COMPLETED';
      report_payload?: Record<string, unknown>;
    };
    const payload = (body.report_payload || {}) as Record<string, unknown>;
    const projectName = String(payload.projectName || '').trim();
    if (!projectName) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อโครงการ / กิจกรรมก่อนบันทึก' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const existingId = String(body.id || '').trim();
    const id = existingId || `projrep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const metrics = summarizeReportPayload(payload);

    const status: 'DRAFT' | 'SUBMITTED' | 'COMPLETED' =
      body.status === 'COMPLETED' || body.status === 'SUBMITTED' ? body.status : 'DRAFT';

    // Preserve original created_at when updating
    let createdAt = nowIso;
    if (existingId && isSupabaseConfigured()) {
      const prev = await getProjectReportFromSupabase(existingId);
      if (prev?.created_at) createdAt = prev.created_at;
    }

    const row: SupabaseProjectReportRow = {
      id,
      project_code: String(payload.projectCode || '01').trim() || '01',
      project_name: projectName,
      sub_activity_name: String(payload.subActivityName || '').trim(),
      department_group: String(payload.departmentGroup || '').trim(),
      plan_name: String(payload.planName || '').trim(),
      semester: String(payload.semester || '1 / 2').trim(),
      academic_year: String(payload.academicYear || db.settings.academicYear || '2569').trim(),
      school_name: String(payload.schoolName || db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด').trim(),
      district: String(payload.district || 'ภูเพียง').trim(),
      province: String(payload.province || 'น่าน').trim(),
      education_area: String(
        payload.educationArea || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1'
      ).trim(),
      responsible_name: String(payload.responsibleName || req.authUser?.fullName || '').trim(),
      director_name: String(payload.directorName || db.settings.directorName || '').trim(),
      status,
      budget_received: metrics.budgetReceived,
      budget_spent: metrics.budgetSpent,
      budget_remaining: metrics.budgetRemaining,
      satisfaction_avg: metrics.satAvg,
      satisfaction_level: metrics.satLevel,
      summary_score_45: metrics.summaryScore45,
      supervision_score_65: metrics.supervisionScore65,
      evaluation_score_30: metrics.evaluationScore30,
      photos_count: metrics.photosCount,
      report_payload: payload,
      created_by_user_id: req.authUser?.id || null,
      created_by_name: req.authUser?.fullName || 'ครูผู้รับผิดชอบ',
      created_at: createdAt,
      updated_at: nowIso,
    };

    let persistedToSupabase = false;
    if (isSupabaseConfigured()) {
      const supaRes = await upsertProjectReportToSupabase(row);
      if (!supaRes.ok) {
        res.status(502).json({
          ok: false,
          error: `บันทึกลง Supabase ไม่สำเร็จ: ${supaRes.error || 'Unknown error'}`,
        });
        return;
      }
      persistedToSupabase = true;
    }

    // Also mirror metadata cleanly for offline dev fallback
    const localRows = [...((db.projectImplementationReports || []) as unknown as SupabaseProjectReportRow[])];
    const idx = localRows.findIndex((r) => r.id === id);
    if (idx >= 0) localRows[idx] = row;
    else localRows.unshift(row);
    db.projectImplementationReports = localRows as unknown as Array<Record<string, unknown>>;
    saveDb(db);

    logAudit(
      req.authUser!,
      existingId ? 'UPDATE' : 'CREATE',
      'CLASSROOM',
      'ProjectImplementationReport',
      `${existingId ? 'อัปเดต' : 'สร้าง'}รายงานผลการดำเนินงานโครงการ "${row.project_name}" (${row.project_code}/${row.academic_year})`,
      row.id
    );

    res.json({
      ok: true,
      persistedToSupabase,
      item: row,
    });
  }
);

// ============================================================================
// POST /api/project-reports/:id/duplicate — Clone an Existing Project Report
// ============================================================================
projectReportRouter.post(
  '/:id/duplicate',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    let src: SupabaseProjectReportRow | null = null;
    if (isSupabaseConfigured()) {
      src = await getProjectReportFromSupabase(id);
    }
    if (!src) {
      const db = getDb();
      const localRows = (db.projectImplementationReports || []) as unknown as SupabaseProjectReportRow[];
      src = localRows.find((r) => r.id === id) || null;
    }
    if (!src) {
      res.status(404).json({ ok: false, error: 'ไม่พบรายงานโครงการต้นฉบับ' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newId = `projrep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextCodeNum = Number(src.project_code) ? String(Number(src.project_code) + 1).padStart(2, '0') : '02';
    const clonedPayload = {
      ...(src.report_payload || {}),
      projectName: `${src.project_name} (สำเนา)`,
      projectCode: nextCodeNum,
    };

    const cloneRow: SupabaseProjectReportRow = {
      ...src,
      id: newId,
      project_code: nextCodeNum,
      project_name: `${src.project_name} (สำเนา)`,
      status: 'DRAFT',
      report_payload: clonedPayload,
      created_by_user_id: req.authUser?.id || src.created_by_user_id,
      created_by_name: req.authUser?.fullName || src.created_by_name,
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (isSupabaseConfigured()) {
      const supaRes = await upsertProjectReportToSupabase(cloneRow);
      if (!supaRes.ok) {
        res.status(502).json({ ok: false, error: supaRes.error || 'ทำสำเนาไม่สำเร็จ' });
        return;
      }
    }

    const db = getDb();
    db.projectImplementationReports = [
      cloneRow as unknown as Record<string, unknown>,
      ...(db.projectImplementationReports || []),
    ];
    saveDb(db);

    res.json({ ok: true, item: cloneRow });
  }
);

// ============================================================================
// DELETE /api/project-reports/:id — Delete Project Report from Supabase
// ============================================================================
projectReportRouter.delete(
  '/:id',
  authenticateJwt,
  requirePermission('CLASSROOM', 'delete'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ ok: false, error: 'Missing id' });
      return;
    }
    if (isSupabaseConfigured()) {
      const ok = await deleteProjectReportFromSupabase(id);
      if (!ok) {
        res.status(502).json({ ok: false, error: 'ลบรายงานโครงการจาก Supabase ไม่สำเร็จ' });
        return;
      }
    }
    const db = getDb();
    db.projectImplementationReports = (db.projectImplementationReports || []).filter(
      (r) => String(r.id || '') !== id
    );
    saveDb(db);

    logAudit(
      req.authUser!,
      'DELETE',
      'CLASSROOM',
      'ProjectImplementationReport',
      `ลบรายงานผลการดำเนินงานโครงการ (id: ${id})`,
      id
    );

    res.json({ ok: true, deletedId: id });
  }
);
