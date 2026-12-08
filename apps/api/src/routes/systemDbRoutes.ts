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
import {
  checkSupabaseHealth,
  getSupabaseKeepAliveStatus,
  isSupabaseConfigured,
  triggerSupabaseKeepAlive,
} from '../store/supabaseAdapter.js';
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
        timetableTermSnapshots: (db.timetableTermSnapshots || []).length,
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

const KEEPALIVE_SCHEDULE_META = {
  name: 'supabase-keepalive',
  provider: 'Vercel Schedules (Private Function)',
  cron: '0 8 */3 * *',
  timezone: 'Asia/Bangkok',
  intervalDays: 3,
  supabaseAutoPauseDays: 7,
  intervalLabelTh: 'ทุก 3 วัน เวลา 08:00 น. (เวลาประเทศไทย)',
  functionTarget: 'api/jobs/supabase-keepalive',
};

/**
 * GET /api/system/keepalive
 * Returns Supabase Anti-Auto-Pause schedule metadata and latest Postgres heartbeat logs.
 */
systemDbRouter.get(
  '/keepalive',
  authenticateJwt,
  async (_req: AuthenticatedRequest, res) => {
    const status = await getSupabaseKeepAliveStatus();
    const lastPingMs = status.lastPing?.pinged_at
      ? Date.parse(status.lastPing.pinged_at)
      : null;
    const hoursSinceLastPing =
      lastPingMs && Number.isFinite(lastPingMs)
        ? Math.max(0, Math.round(((Date.now() - lastPingMs) / 3_600_000) * 10) / 10)
        : null;

    res.json({
      ok: true,
      schedule: KEEPALIVE_SCHEDULE_META,
      configured: status.configured,
      connected: status.connected,
      lastPing: status.lastPing,
      hoursSinceLastPing,
      recentLogs: status.recentLogs,
      error: status.error,
      timestamp: new Date().toISOString(),
    });
  }
);

/**
 * POST /api/system/keepalive
 * Super Admin manually triggers a live Postgres read+write keep-alive heartbeat.
 */
systemDbRouter.post(
  '/keepalive',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const result = await triggerSupabaseKeepAlive({
      source: 'manual-admin',
      note: `ทดสอบส่งสัญญาณ Keep-Alive โดย ${req.authUser?.fullName || 'Super Admin'}`,
    });

    if (!result.ok) {
      res.status(502).json({
        ok: false,
        error: result.error || 'ไม่สามารถส่งสัญญาณ Keep-Alive ไปยัง Supabase ได้',
      });
      return;
    }

    logAudit(
      req.authUser!,
      'UPDATE',
      'SYSTEM',
      'SupabaseKeepAlive',
      `ส่งสัญญาณ Keep-Alive ป้องกัน Supabase Auto-Pause สำเร็จ (${result.latencyMs ?? 0} ms)`,
      result.executionId,
      { source: result.source, latencyMs: result.latencyMs }
    );
    await flushPendingTursoWrites();

    res.json({
      ...result,
      schedule: KEEPALIVE_SCHEDULE_META,
    });
  }
);
