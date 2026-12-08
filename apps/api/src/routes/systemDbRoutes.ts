import { Router } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requireRole,
} from '../middleware/authRbac.js';
import {
  flushPendingTursoWrites,
  getDb,
  hydrateStoreFromTursoIfNeeded,
  logAudit,
  purgeDemoDataInPlace,
  saveDb,
} from '../store/dataStore.js';
import { checkSupabaseHealth, isSupabaseConfigured } from '../store/supabaseAdapter.js';
import { checkTursoHealth, isTursoConfigured } from '../store/tursoAdapter.js';

export const systemDbRouter = Router();

/**
 * GET /api/system/db-status
 * Full database connection & row-count telemetry for Super Admin.
 */
systemDbRouter.get(
  '/db-status',
  authenticateJwt,
  async (_req: AuthenticatedRequest, res) => {
    await hydrateStoreFromTursoIfNeeded();
    const db = getDb();
    const [supabase, turso] = await Promise.all([
      checkSupabaseHealth(),
      checkTursoHealth(),
    ]);

    const storageMode = supabase.connected
      ? 'supabase-postgres'
      : turso.connected
      ? 'turso-libsql'
      : process.env.VERCEL
      ? 'vercel-tmp-json'
      : 'local-json';

    const activeStudents = (db.schoolMasterStudents || []).filter((s) => s.status === 'ACTIVE');
    const computingSubjects = (db.schoolCurriculumSubjects || []).filter(
      (c) =>
        c.is_active &&
        (c.subject_name.includes('วิทยาการคำนวณ') || c.subject_name.includes('การออกแบบและเทคโนโลยี'))
    );

    res.json({
      ok: true,
      storageMode,
      supabase,
      turso,
      demoDataPurgedAt: db.demoDataPurgedAt || null,
      counts: {
        users: db.users.length,
        navigationMenus: db.navigationMenus.length,
        schoolMasterStudents: activeStudents.length,
        schoolCurriculumSubjects: (db.schoolCurriculumSubjects || []).filter((c) => c.is_active).length,
        computingAndDesignSubjects: computingSubjects.length,
        teacherTimetableSlots: (db.teacherTimetableSlots || []).length,
        academicDocuments: (db.academicDocuments || []).length,
        studentSavingEntries: (db.studentSavingEntries || []).length,
        dailyMilkLogs: (db.dailyMilkLogs || []).length,
        monthlyGrowthRecords: (db.monthlyGrowthRecords || []).length,
        studentHomeVisitGis: (db.studentHomeVisitGis || []).length,
        assetRegistryItems: (db.assetRegistryItems || []).length,
        procurements: (db.procurements || []).length,
        procurementCodes: (db.procurementCodes || []).length,
        innovations: (db.innovations || []).length,
        iotFarmProjects: (db.iotFarmProjects || []).length,
        generalTasks: (db.generalTasks || []).filter((t) => t.pillarTag !== 'CUSTOM_PAGE').length,
        customPageRecords: (db.generalTasks || []).filter((t) => t.pillarTag === 'CUSTOM_PAGE').length,
      },
      timestamp: new Date().toISOString(),
    });
  }
);

const purgeSchema = z.object({
  mode: z.enum(['PURGE_DEMO_ONLY', 'CLEAN_SLATE_ALL']).default('PURGE_DEMO_ONLY'),
});

/**
 * POST /api/system/purge-demo-data
 * Super Admin purges placeholder/demo data and persists clean production DB to Supabase Postgres 17.
 */
systemDbRouter.post(
  '/purge-demo-data',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const parsed = purgeSchema.safeParse(req.body || {});
    const mode = parsed.success ? parsed.data.mode : 'PURGE_DEMO_ONLY';

    const db = getDb();
    const result = purgeDemoDataInPlace(db, mode);
    saveDb(db);
    logAudit(
      req.authUser!,
      'DELETE',
      'SYSTEM',
      'DatabaseCleanup',
      mode === 'CLEAN_SLATE_ALL'
        ? 'ล้างข้อมูลทั้งหมดในฐานข้อมูลเพื่อเริ่มนำเข้าข้อมูลจริงใหม่ 100%'
        : 'ล้างข้อมูลต้นแบบ/ตัวอย่างทั้งหมดออกจากฐานข้อมูล คงข้อมูลจริงโรงเรียนบ้านหาดเค็ด',
      undefined,
      { mode }
    );
    await flushPendingTursoWrites();

    res.json({
      ok: true,
      mode,
      demoDataPurgedAt: db.demoDataPurgedAt,
      persistedToCloud: isSupabaseConfigured() || isTursoConfigured(),
      ...result,
    });
  }
);

/**
 * POST /api/system/sync-now
 * Forces immediate write-sync of current DB state to Supabase Postgres 17.
 */
systemDbRouter.post(
  '/sync-now',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (_req: AuthenticatedRequest, res) => {
    const db = getDb();
    saveDb(db);
    await flushPendingTursoWrites();
    const supabase = await checkSupabaseHealth();
    res.json({
      ok: true,
      supabase,
      syncedAt: new Date().toISOString(),
    });
  }
);
