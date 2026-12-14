import { Router } from 'express';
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
  saveDb,
} from '../store/dataStore.js';
import {
  createSupabaseBackupSnapshot,
  deleteSupabaseBackupSnapshot,
  fetchSupabaseSchemaSnapshot,
  fetchSupabaseTableRows,
  getSupabaseBackupSnapshot,
  isSupabaseConfigured,
  listSupabaseBackupSnapshots,
  syncRelationalTableToSupabase,
  type PostgresTableSchemaItem,
} from '../store/supabaseAdapter.js';
import { CANONICAL_KRUPOCK_PG_SCHEMA } from '../store/canonicalPgSchema.js';
import { getGasDriveConfig } from './mediaDriveRoutes.js';
import type { AutoBackupConfigEntity, BackupLogEntity, PlatformDatabase } from '../types/storeTypes.js';

export const systemBackupRouter = Router();

const DEFAULT_AUTO_BACKUP_CONFIG: AutoBackupConfigEntity = {
  enabled: true,
  intervalDays: 15,
  cronExpression: '0 2 1,16 * *',
  timezone: 'Asia/Bangkok',
  retentionCount: 12,
  alsoMirrorToDrive: true,
};

function getAutoBackupConfig(db: PlatformDatabase): AutoBackupConfigEntity {
  return {
    ...DEFAULT_AUTO_BACKUP_CONFIG,
    ...(db.autoBackupConfig || {}),
  };
}

function computeNextAutoBackupBangkokIso(now = new Date()): string {
  // Convert to Asia/Bangkok (UTC+7) wall-clock fields
  const bkkMs = now.getTime() + 7 * 60 * 60 * 1000;
  const bkk = new Date(bkkMs);
  const y = bkk.getUTCFullYear();
  const m = bkk.getUTCMonth(); // 0..11
  const d = bkk.getUTCDate();
  const hr = bkk.getUTCHours();

  let targetY = y;
  let targetM = m;
  let targetD = 1;

  if (d === 1 && hr < 2) {
    targetD = 1;
  } else if (d < 16 || (d === 16 && hr < 2)) {
    targetD = 16;
  } else {
    targetM = m + 1;
    if (targetM > 11) {
      targetM = 0;
      targetY += 1;
    }
    targetD = 1;
  }

  // 02:00 Asia/Bangkok == 19:00 UTC previous day -> Date.UTC(targetY, targetM, targetD, 2 - 7, 0, 0)
  return new Date(Date.UTC(targetY, targetM, targetD, 2 - 7, 0, 0)).toISOString();
}

const KNOWN_POSTGRES_TABLES = [
  'krupock_state',
  'invite_codes',
  'system_menus',
  'user_menu_permissions',
  'backup_logs',
  'krupock_keepalive_logs',
  'school_master_students',
  'school_curriculum_subjects',
  'teacher_timetable_slots',
  'timetable_term_snapshots',
  'academic_pp5_documents',
  'student_home_visit_gis',
  'project_implementation_reports',
  'teacher_academic_calendar_events',
  'school_soar_analyses',
  'procurement_projects',
  'procurement_codes',
] as const;

function buildSqlDdlFromSchema(tables: PostgresTableSchemaItem[], exportedAt: string): string {
  const lines: string[] = [
    '-- ============================================================================',
    '-- KRUPOCK.COM · Supabase PostgreSQL Schema Snapshot (DDL)',
    `-- Generated At: ${exportedAt}`,
    `-- Total Tables: ${tables.length}`,
    '-- ============================================================================',
    '',
  ];

  for (const tbl of tables) {
    lines.push(`-- Table: public."${tbl.table_name}"`);
    lines.push(`CREATE TABLE IF NOT EXISTS public."${tbl.table_name}" (`);
    const colLines = (tbl.columns || []).map((c) => {
      const nullable = c.is_nullable === 'NO' ? ' NOT NULL' : '';
      const def = c.column_default ? ` DEFAULT ${c.column_default}` : '';
      const typeLabel = c.udt_name === 'jsonb' ? 'jsonb' : c.data_type;
      return `  "${c.column_name}" ${typeLabel}${nullable}${def}`;
    });
    lines.push(colLines.join(',\n'));
    lines.push(');');
    lines.push('');
  }

  return lines.join('\n');
}

function buildSanitizedPlatformCollections(db: PlatformDatabase) {
  return {
    settings: db.settings,
    siteSettings: db.siteSettings || null,
    users: (db.users || []).map(({ passwordHash: _ph, ...safe }) => safe),
    invite_codes: db.inviteCodes || [],
    system_menus: db.navigationMenus || [],
    backup_logs: db.backupLogs || [],
    school_master_students: db.schoolMasterStudents || [],
    school_master_teachers: db.schoolMasterTeachers || [],
    school_curriculum_subjects: db.schoolCurriculumSubjects || [],
    teacher_timetable_slots: db.teacherTimetableSlots || [],
    timetable_term_snapshots: db.timetableTermSnapshots || [],
    academic_pp5_documents: db.academicDocuments || [],
    student_saving_entries: db.studentSavingEntries || [],
    student_saving_carry_overrides: db.studentSavingCarryOverrides || [],
    savings_monthly_confirmations: db.savingsMonthlyConfirmations || [],
    savings_report_archives: db.savingsReportArchives || [],
    daily_milk_logs: db.dailyMilkLogs || [],
    monthly_growth_records: db.monthlyGrowthRecords || [],
    student_home_visit_gis: db.studentHomeVisitGis || [],
    project_implementation_reports: db.projectImplementationReports || [],
    teacher_academic_calendar_events: db.teacherAcademicCalendarEvents || [],
    school_soar_analyses: db.schoolSoarAnalyses || [],
    asset_registry_items: db.assetRegistryItems || [],
    procurement_projects: db.procurements || [],
    procurement_codes: db.procurementCodes || [],
    innovations: db.innovations || [],
    talent_screening_sessions: db.talentScreeningSessions || [],
    general_tasks: db.generalTasks || [],
    cms_public_contents: db.cmsPublicContents || [],
    audit_logs: (db.auditLogs || []).slice(0, 500),
  };
}

async function resolveEffectivePgSchema(): Promise<{
  pgSchema: PostgresTableSchemaItem[];
  schemaSource: 'live-information-schema' | 'supabase-postgres17-mirror';
}> {
  const livePgSchema = await fetchSupabaseSchemaSnapshot();
  if (livePgSchema.length > 0) {
    return { pgSchema: livePgSchema, schemaSource: 'live-information-schema' };
  }
  return { pgSchema: CANONICAL_KRUPOCK_PG_SCHEMA, schemaSource: 'supabase-postgres17-mirror' };
}

async function assembleFullDatabaseBackup(db: PlatformDatabase, performedBy: string) {
  const exportedAt = new Date().toISOString();
  const { pgSchema, schemaSource } = await resolveEffectivePgSchema();

  // Pull live relational tables from Supabase (excluding krupock_state bulk duplicate to avoid doubling file size)
  const pgTableNames =
    pgSchema.length > 0
      ? pgSchema.map((t) => t.table_name).filter((n) => n !== 'krupock_state' && n !== 'krupock_bridge_keys')
      : KNOWN_POSTGRES_TABLES.filter((n) => n !== 'krupock_state');

  const pgTablesData: Record<string, Array<Record<string, unknown>>> = {};
  if (isSupabaseConfigured()) {
    const fetched = await Promise.all(
      pgTableNames.map(async (tName) => ({
        tName,
        rows: await fetchSupabaseTableRows(tName, 2000),
      }))
    );
    for (const item of fetched) {
      pgTablesData[item.tName] = item.rows;
    }
  }

  const platformCollections = buildSanitizedPlatformCollections(db);

  let totalRecords = 0;
  for (const val of Object.values(platformCollections)) {
    if (Array.isArray(val)) totalRecords += val.length;
    else if (val) totalRecords += 1;
  }

  const tablesCount = Math.max(pgSchema.length, Object.keys(platformCollections).length);
  const schemaSql = buildSqlDdlFromSchema(pgSchema, exportedAt);

  const backupJson = {
    metadata: {
      platform: 'KRUPOCK.COM',
      schoolName: db.settings.schoolName,
      affiliation: db.settings.affiliation,
      exportedAt,
      exportedBy: performedBy,
      backupVersion: '3.0',
      supabaseConnected: isSupabaseConfigured(),
      schemaSource,
      postgresTablesCount: pgSchema.length,
      platformCollectionsCount: Object.keys(platformCollections).length,
      totalRecords,
    },
    schema: {
      postgres_public_tables: pgSchema,
      ddl_sql: schemaSql,
    },
    tables_data: {
      platform_collections: platformCollections,
      supabase_relational_tables: pgTablesData,
    },
  };

  const stamp = exportedAt.replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
  return {
    exportedAt,
    stamp,
    tablesCount,
    totalRecords,
    pgSchema,
    schemaSql,
    backupJson,
  };
}

function recordBackupLog(db: PlatformDatabase, entry: BackupLogEntity) {
  if (!Array.isArray(db.backupLogs)) db.backupLogs = [];
  db.backupLogs.unshift(entry);
  db.backupLogs = db.backupLogs.slice(0, 100);
  saveDb(db);

  void syncRelationalTableToSupabase('backup_logs', [
    {
      id: entry.id,
      backup_target: entry.backup_target,
      file_name: entry.file_name,
      drive_file_id: entry.drive_file_id,
      drive_file_url: entry.drive_file_url,
      tables_count: entry.tables_count,
      total_records: entry.total_records,
      size_bytes: entry.size_bytes,
      status: entry.status,
      error_message: entry.error_message,
      performed_by: entry.performed_by,
      performed_by_id: entry.performed_by_id,
      note: entry.note,
      created_at: entry.created_at,
    },
  ]);
}

// ============================================================================
// GET /api/system/backup/status — Super Admin Only
// ============================================================================
systemBackupRouter.get(
  '/status',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (_req: AuthenticatedRequest, res) => {
    await hydrateStoreFromTursoIfNeeded();
    const db = getDb();
    const gas = getGasDriveConfig();
    const { pgSchema, schemaSource } = await resolveEffectivePgSchema();
    const collections = buildSanitizedPlatformCollections(db);

    const collectionStats = Object.entries(collections).map(([name, val]) => ({
      name,
      count: Array.isArray(val) ? val.length : val ? 1 : 0,
    }));

    // Merge logs from relational Supabase backup_logs + local state + fetch Supabase cloud snapshots
    const { snapshots: supabaseSnapshots, remoteLogs } = await listSupabaseBackupSnapshots();
    const logMap = new Map<string, BackupLogEntity>();
    for (const l of db.backupLogs || []) logMap.set(l.id, l);
    for (const r of remoteLogs) {
      const id = String(r.id || '');
      if (id && !logMap.has(id)) {
        logMap.set(id, {
          id,
          backup_target: (String(r.backup_target || 'GOOGLE_DRIVE') as BackupLogEntity['backup_target']),
          file_name: String(r.file_name || ''),
          drive_file_id: r.drive_file_id ? String(r.drive_file_id) : null,
          drive_file_url: r.drive_file_url ? String(r.drive_file_url) : null,
          tables_count: Number(r.tables_count || 0),
          total_records: Number(r.total_records || 0),
          size_bytes: Number(r.size_bytes || 0),
          status: r.status === 'FAILED' ? 'FAILED' : 'SUCCESS',
          error_message: r.error_message ? String(r.error_message) : null,
          performed_by: String(r.performed_by || 'Super Admin'),
          performed_by_id: r.performed_by_id ? String(r.performed_by_id) : null,
          note: String(r.note || ''),
          created_at: String(r.created_at || new Date().toISOString()),
        });
      }
    }

    const logs = Array.from(logMap.values()).sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
    const autoBackupConfig = getAutoBackupConfig(db);

    res.json({
      ok: true,
      supabaseConfigured: isSupabaseConfigured(),
      schemaSource,
      autoBackup: {
        ...autoBackupConfig,
        nextScheduledRunIso: computeNextAutoBackupBangkokIso(),
        storedSnapshotsCount: supabaseSnapshots.length,
        lastSnapshotAt: supabaseSnapshots[0]?.created_at || null,
      },
      supabaseSnapshots,
      gas: {
        configured: gas.configured,
        hasGasUrl: Boolean(gas.webAppUrl),
        hasGasSecret: Boolean(gas.secretKey),
        backupFolderName: 'Krupock_Supabase_Backups',
      },
      postgresTables: pgSchema.map((t) => ({
        table_name: t.table_name,
        column_count: (t.columns || []).length,
        columns: t.columns || [],
      })),
      collectionStats,
      logs,
      timestamp: new Date().toISOString(),
    });
  }
);

// ============================================================================
// PATCH /api/system/backup/auto-config — Configure 15-Day Supabase Auto-Backup
// ============================================================================
systemBackupRouter.patch(
  '/auto-config',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    await hydrateStoreFromTursoIfNeeded();
    const db = getDb();
    const body = req.body || {};
    const prev = getAutoBackupConfig(db);
    const next: AutoBackupConfigEntity = {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : prev.enabled,
      intervalDays: 15,
      cronExpression: '0 2 1,16 * *',
      timezone: 'Asia/Bangkok',
      retentionCount: Number.isFinite(Number(body.retentionCount))
        ? Math.max(3, Math.min(36, Math.round(Number(body.retentionCount))))
        : prev.retentionCount,
      alsoMirrorToDrive:
        typeof body.alsoMirrorToDrive === 'boolean'
          ? body.alsoMirrorToDrive
          : prev.alsoMirrorToDrive,
      updatedBy: req.authUser!.fullName,
      updatedAt: new Date().toISOString(),
    };
    db.autoBackupConfig = next;
    saveDb(db);
    logAudit(
      req.authUser!,
      'UPDATE',
      'SYSTEM',
      'AutoBackupConfig',
      `อัปเดตตั้งค่า Auto-Backup ทุก 15 วันลง Supabase (เปิดใช้งาน=${next.enabled}, เก็บย้อนหลัง=${next.retentionCount} ชุด)`
    );
    await flushPendingTursoWrites();
    res.json({
      ok: true,
      autoBackup: {
        ...next,
        nextScheduledRunIso: computeNextAutoBackupBangkokIso(),
      },
    });
  }
);

// ============================================================================
// POST /api/system/backup/supabase — Save Full DB + Schema Snapshot into Supabase
// ============================================================================
systemBackupRouter.post(
  '/supabase',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    await hydrateStoreFromTursoIfNeeded();
    const db = getDb();
    const actorName = req.authUser!.fullName;
    const asAuto15d = Boolean((req.body || {}).asAuto15d);
    const note = String(
      (req.body || {}).note ||
        (asAuto15d
          ? 'ทดสอบรัน Auto-Backup รอบ 15 วันเก็บลงฐานข้อมูล Supabase'
          : 'สำรองฐานข้อมูลและโครงสร้าง Schema เก็บลงฐานข้อมูล Supabase โดย Super Admin')
    ).trim();
    const cfg = getAutoBackupConfig(db);
    const bundle = await assembleFullDatabaseBackup(db, actorName);
    const fileName = `${asAuto15d ? 'Krupock_Auto15D_' : 'Krupock_SupabaseBackup_'}${bundle.stamp}.json`;

    const result = await createSupabaseBackupSnapshot({
      backupSource: asAuto15d ? 'AUTO_15D_SCHEDULE' : 'MANUAL_SUPABASE',
      performedBy: actorName,
      performedById: req.authUser!.id,
      note,
      retentionCount: cfg.retentionCount,
      force: true,
      fileName,
      schemaSql: bundle.schemaSql,
      backupJson: bundle.backupJson as unknown as Record<string, unknown>,
    });

    if (!result.ok || !result.snapshot) {
      res.status(502).json({
        ok: false,
        error: result.error || 'ไม่สามารถเก็บไฟล์สำรองลงฐานข้อมูล Supabase ได้',
      });
      return;
    }

    const logEntry: BackupLogEntity = {
      id: `bak-supa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      backup_target: asAuto15d ? 'SUPABASE_AUTO_15D' : 'SUPABASE_CLOUD',
      file_name: result.snapshot.file_name,
      drive_file_id: result.snapshot.id,
      drive_file_url: null,
      tables_count: result.snapshot.tables_count,
      total_records: result.snapshot.total_records,
      size_bytes: result.snapshot.size_bytes,
      status: 'SUCCESS',
      error_message: null,
      performed_by: actorName,
      performed_by_id: req.authUser!.id,
      note,
      created_at: result.snapshot.created_at,
    };
    recordBackupLog(db, logEntry);

    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'SYSTEM',
      'SupabaseCloudBackup',
      `สำรองฐานข้อมูลและ Schema เก็บลงฐานข้อมูล Supabase (${result.snapshot.file_name} · ${Math.round(result.snapshot.size_bytes / 1024)} KB)`,
      result.snapshot.id
    );
    await flushPendingTursoWrites();

    res.json({
      ok: true,
      snapshot: result.snapshot,
      log: logEntry,
    });
  }
);

// ============================================================================
// GET /api/system/backup/supabase/:id/download — Download Stored Supabase Snapshot (.json / .sql)
// ============================================================================
systemBackupRouter.get(
  '/supabase/:id/download',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const format = String(req.query.format || 'json').toLowerCase() === 'sql' ? 'sql' : 'json';
    const snap = await getSupabaseBackupSnapshot(id);
    if (!snap) {
      res.status(404).json({ ok: false, error: 'ไม่พบชุดสำรองข้อมูลดังกล่าวใน Supabase' });
      return;
    }
    const isSql = format === 'sql';
    const baseName = snap.file_name.replace(/\.json$/i, '');
    const fileName = isSql ? `${baseName}_SchemaDDL.sql` : `${baseName}.json`;
    const content = isSql ? snap.schema_sql : JSON.stringify(snap.backup_json, null, 2);
    const mimeType = isSql ? 'text/sql;charset=utf-8' : 'application/json;charset=utf-8';
    res.json({
      ok: true,
      fileName,
      mimeType,
      content,
    });
  }
);

// ============================================================================
// DELETE /api/system/backup/supabase/:id — Remove Old Supabase Backup Snapshot
// ============================================================================
systemBackupRouter.delete(
  '/supabase/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const ok = await deleteSupabaseBackupSnapshot(id);
    if (!ok) {
      res.status(502).json({ ok: false, error: 'ลบชุดสำรองข้อมูลจาก Supabase ไม่สำเร็จ' });
      return;
    }
    res.json({ ok: true, deletedId: id });
  }
);

// ============================================================================
// POST /api/system/backup/drive — Backup Full DB + Schema to Google Drive via GAS
// ============================================================================
systemBackupRouter.post(
  '/drive',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    await hydrateStoreFromTursoIfNeeded();
    const db = getDb();
    const actorName = req.authUser!.fullName;
    const note = String((req.body || {}).note || 'สำรองฐานข้อมูลและ Schema อัตโนมัติไปยัง Google Drive').trim();

    const bundle = await assembleFullDatabaseBackup(db, actorName);
    const fileName = `Krupock_FullBackup_${bundle.stamp}.json`;
    const serialized = JSON.stringify(bundle.backupJson, null, 2);
    const sizeBytes = Buffer.byteLength(serialized, 'utf8');
    const gas = getGasDriveConfig();

    if (!gas.configured) {
      const failLog: BackupLogEntity = {
        id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        backup_target: 'GOOGLE_DRIVE',
        file_name: fileName,
        drive_file_id: null,
        drive_file_url: null,
        tables_count: bundle.tablesCount,
        total_records: bundle.totalRecords,
        size_bytes: sizeBytes,
        status: 'FAILED',
        error_message: 'ยังไม่ได้ตั้งค่า GAS_WEBAPP_URL และ GAS_SECRET_KEY ใน Environment Variables',
        performed_by: actorName,
        performed_by_id: req.authUser!.id,
        note,
        created_at: bundle.exportedAt,
      };
      recordBackupLog(db, failLog);
      await flushPendingTursoWrites();
      res.status(400).json({
        ok: false,
        error:
          'ยังไม่ได้ตั้งค่า GAS_WEBAPP_URL และ GAS_SECRET_KEY ในตัวแปรสภาพแวดล้อม (.env / Vercel) — กรุณาเพิ่มค่าดังกล่าว หรือใช้ปุ่มดาวน์โหลดไฟล์ JSON / SQL ลงเครื่องได้ทันที',
        log: failLog,
      });
      return;
    }

    try {
      const gasRes = await fetch(gas.webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'backupDatabase',
          secretKey: gas.secretKey,
          folderName: 'Krupock_Supabase_Backups',
          fileName,
          jsonContent: serialized,
          metadata: bundle.backupJson.metadata,
        }),
        signal: AbortSignal.timeout(45000),
      });

      const rawText = await gasRes.text();
      let parsed: {
        ok?: boolean;
        success?: boolean;
        fileId?: string;
        fileUrl?: string;
        driveUrl?: string;
        url?: string;
        error?: string;
        message?: string;
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error(`Google Apps Script ตอบกลับไม่ใช่ JSON (HTTP ${gasRes.status})`);
      }

      const driveFileId = parsed.fileId || null;
      const driveFileUrl =
        parsed.fileUrl ||
        parsed.driveUrl ||
        parsed.url ||
        (driveFileId ? `https://drive.google.com/file/d/${driveFileId}/view` : null);

      if (!gasRes.ok || parsed.ok === false || parsed.success === false) {
        throw new Error(parsed.error || parsed.message || `GAS HTTP ${gasRes.status}`);
      }

      const okLog: BackupLogEntity = {
        id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        backup_target: 'GOOGLE_DRIVE',
        file_name: fileName,
        drive_file_id: driveFileId,
        drive_file_url: driveFileUrl,
        tables_count: bundle.tablesCount,
        total_records: bundle.totalRecords,
        size_bytes: sizeBytes,
        status: 'SUCCESS',
        error_message: null,
        performed_by: actorName,
        performed_by_id: req.authUser!.id,
        note,
        created_at: bundle.exportedAt,
      };
      recordBackupLog(db, okLog);

      logAudit(
        req.authUser!,
        'EXPORT_REPORT',
        'SYSTEM',
        'DatabaseBackup',
        `สำรองฐานข้อมูลและ Schema ไปยัง Google Drive (Krupock_Supabase_Backups/${fileName}) สำเร็จ (${bundle.tablesCount} ตาราง · ${bundle.totalRecords} รายการ)`,
        okLog.id
      );
      await flushPendingTursoWrites();

      res.json({
        ok: true,
        log: okLog,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backup to Google Drive failed';
      const failLog: BackupLogEntity = {
        id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        backup_target: 'GOOGLE_DRIVE',
        file_name: fileName,
        drive_file_id: null,
        drive_file_url: null,
        tables_count: bundle.tablesCount,
        total_records: bundle.totalRecords,
        size_bytes: sizeBytes,
        status: 'FAILED',
        error_message: msg,
        performed_by: actorName,
        performed_by_id: req.authUser!.id,
        note,
        created_at: bundle.exportedAt,
      };
      recordBackupLog(db, failLog);
      await flushPendingTursoWrites();
      res.status(502).json({
        ok: false,
        error: `สำรองข้อมูลไปยัง Google Drive ไม่สำเร็จ: ${msg}`,
        log: failLog,
      });
    }
  }
);

// ============================================================================
// POST /api/system/backup/download — Instant Local JSON or SQL Schema Backup
// ============================================================================
systemBackupRouter.post(
  '/download',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    await hydrateStoreFromTursoIfNeeded();
    const db = getDb();
    const format = (req.body || {}).format === 'sql' ? 'sql' : 'json';
    const actorName = req.authUser!.fullName;
    const bundle = await assembleFullDatabaseBackup(db, actorName);

    const isSql = format === 'sql';
    const fileName = isSql
      ? `Krupock_SchemaDDL_${bundle.stamp}.sql`
      : `Krupock_FullBackup_${bundle.stamp}.json`;
    const content = isSql ? bundle.schemaSql : JSON.stringify(bundle.backupJson, null, 2);
    const mimeType = isSql ? 'text/sql;charset=utf-8' : 'application/json;charset=utf-8';
    const sizeBytes = Buffer.byteLength(content, 'utf8');

    const logEntry: BackupLogEntity = {
      id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      backup_target: isSql ? 'LOCAL_SQL' : 'LOCAL_JSON',
      file_name: fileName,
      drive_file_id: null,
      drive_file_url: null,
      tables_count: bundle.tablesCount,
      total_records: bundle.totalRecords,
      size_bytes: sizeBytes,
      status: 'SUCCESS',
      error_message: null,
      performed_by: actorName,
      performed_by_id: req.authUser!.id,
      note: isSql
        ? 'ดาวน์โหลดไฟล์โครงสร้าง Schema SQL ลงเครื่อง'
        : 'ดาวน์โหลดไฟล์ Backup ฐานข้อมูล + Schema JSON ลงเครื่อง',
      created_at: bundle.exportedAt,
    };

    recordBackupLog(db, logEntry);

    logAudit(
      req.authUser!,
      'EXPORT_REPORT',
      'SYSTEM',
      'DatabaseBackup',
      `ดาวน์โหลดไฟล์สำรองระบบลงเครื่อง (${fileName} · ${Math.round(sizeBytes / 1024)} KB)`,
      logEntry.id
    );
    await flushPendingTursoWrites();

    res.json({
      ok: true,
      fileName,
      mimeType,
      content,
      log: logEntry,
    });
  }
);
