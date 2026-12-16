import type { PlatformDatabase } from '../types/storeTypes.js';

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const bridgeSecret = (process.env.KRUPOCK_BRIDGE_SECRET || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, bridgeSecret, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  return Boolean(url && (bridgeSecret || serviceRoleKey));
}

function getSyncUrl(): string {
  const { url } = getSupabaseConfig();
  return `${url}/functions/v1/krupock-db-sync`;
}

export interface SupabaseConditionalLoadResult {
  found: boolean;
  unchanged: boolean;
  payload: PlatformDatabase | null;
  updatedAt: string | null;
}

export async function loadDbFromSupabaseConditional(
  sinceUpdatedAt?: string | null
): Promise<SupabaseConditionalLoadResult> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url) return { found: false, unchanged: false, payload: null, updatedAt: null };

  if (serviceRoleKey) {
    if (sinceUpdatedAt) {
      const metaRes = await fetch(
        `${url}/rest/v1/krupock_state?id=eq.primary&select=updated_at&limit=1`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (metaRes.ok) {
        const metaRows = (await metaRes.json()) as Array<{ updated_at?: string }>;
        if (metaRows[0]?.updated_at && metaRows[0].updated_at === sinceUpdatedAt) {
          return { found: true, unchanged: true, payload: null, updatedAt: metaRows[0].updated_at };
        }
      }
    }

    const res = await fetch(
      `${url}/rest/v1/krupock_state?id=eq.primary&select=payload_json,updated_at&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) throw new Error(`Supabase REST load error ${res.status}`);
    const rows = (await res.json()) as Array<{ payload_json?: PlatformDatabase; updated_at?: string }>;
    return {
      found: Boolean(rows[0]?.payload_json),
      unchanged: false,
      payload: rows[0]?.payload_json || null,
      updatedAt: rows[0]?.updated_at || null,
    };
  }

  if (bridgeSecret) {
    const qs = sinceUpdatedAt
      ? `?action=load&since=${encodeURIComponent(sinceUpdatedAt)}`
      : '?action=load';
    const res = await fetch(`${getSyncUrl()}${qs}`, {
      method: 'GET',
      headers: {
        'x-krupock-secret': bridgeSecret,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`Supabase bridge load error ${res.status}: ${await res.text()}`);
    }
    const json = (await res.json()) as {
      ok?: boolean;
      found?: boolean;
      unchanged?: boolean;
      payload?: PlatformDatabase | null;
      updatedAt?: string | null;
    };
    return {
      found: Boolean(json.found),
      unchanged: Boolean(json.unchanged),
      payload: json.found && !json.unchanged && json.payload ? json.payload : null,
      updatedAt: json.updatedAt || null,
    };
  }

  return { found: false, unchanged: false, payload: null, updatedAt: null };
}

export async function loadDbFromSupabase(): Promise<PlatformDatabase | null> {
  const res = await loadDbFromSupabaseConditional(null);
  return res.payload;
}

export async function saveDbToSupabase(db: PlatformDatabase): Promise<string | null> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url) return null;

  if (serviceRoleKey) {
    const nowIso = new Date().toISOString();
    const res = await fetch(`${url}/rest/v1/krupock_state`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify([
        {
          id: 'primary',
          payload_json: db,
          demo_purged_at: db.demoDataPurgedAt || null,
          updated_at: nowIso,
        },
      ]),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      throw new Error(`Supabase REST save error ${res.status}: ${await res.text()}`);
    }
    const rows = (await res.json().catch(() => [])) as Array<{ updated_at?: string }>;
    return rows[0]?.updated_at || nowIso;
  }

  if (bridgeSecret) {
    const res = await fetch(`${getSyncUrl()}?action=save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-krupock-secret': bridgeSecret,
      },
      body: JSON.stringify({ payload: db }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`Supabase bridge save error ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json().catch(() => ({}))) as { updatedAt?: string };
    return data.updatedAt || null;
  }

  return null;
}

export async function checkSupabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  projectUrl?: string;
  hasState?: boolean;
  updatedAt?: string | null;
  latencyMs?: number;
  error?: string;
}> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { configured: false, connected: false };
  }
  const t0 = Date.now();
  try {
    if (serviceRoleKey) {
      const res = await fetch(`${url}/rest/v1/krupock_state?select=id,updated_at&limit=1`, {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        signal: AbortSignal.timeout(6000),
      });
      const rows = res.ok ? ((await res.json()) as Array<{ updated_at?: string }>) : [];
      return {
        configured: true,
        connected: res.ok,
        projectUrl: url,
        hasState: Array.isArray(rows) && rows.length > 0,
        updatedAt: rows[0]?.updated_at || null,
        latencyMs: Date.now() - t0,
      };
    }

    const res = await fetch(`${getSyncUrl()}?action=health`, {
      method: 'GET',
      headers: { 'x-krupock-secret': bridgeSecret },
      signal: AbortSignal.timeout(6000),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      connected?: boolean;
      hasState?: boolean;
      updatedAt?: string | null;
      error?: string;
    };
    return {
      configured: true,
      connected: Boolean(res.ok && data.connected),
      projectUrl: url,
      hasState: Boolean(data.hasState),
      updatedAt: data.updatedAt || null,
      latencyMs: Date.now() - t0,
      error: res.ok ? undefined : data.error || `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      projectUrl: url,
      latencyMs: Date.now() - t0,
      error: err instanceof Error ? err.message : 'Supabase connection failed',
    };
  }
}

export interface KeepAliveLogEntry {
  id: string;
  source: string;
  note: string | null;
  latency_ms: number | null;
  pinged_at: string;
}

export async function getSupabaseKeepAliveStatus(): Promise<{
  configured: boolean;
  connected: boolean;
  lastPing: KeepAliveLogEntry | null;
  recentLogs: KeepAliveLogEntry[];
  error?: string;
}> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { configured: false, connected: false, lastPing: null, recentLogs: [] };
  }

  try {
    if (serviceRoleKey) {
      const res = await fetch(
        `${url}/rest/v1/krupock_keepalive_logs?select=id,source,note,latency_ms,pinged_at&order=pinged_at.desc&limit=12`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!res.ok) {
        return {
          configured: true,
          connected: false,
          lastPing: null,
          recentLogs: [],
          error: `HTTP ${res.status}`,
        };
      }
      const logs = (await res.json()) as KeepAliveLogEntry[];
      return {
        configured: true,
        connected: true,
        lastPing: logs[0] || null,
        recentLogs: Array.isArray(logs) ? logs : [],
      };
    }

    const res = await fetch(`${getSyncUrl()}?action=keepalive-status`, {
      method: 'GET',
      headers: { 'x-krupock-secret': bridgeSecret },
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      lastPing?: KeepAliveLogEntry | null;
      recentLogs?: KeepAliveLogEntry[];
      error?: string;
    };
    return {
      configured: true,
      connected: Boolean(res.ok && data.ok),
      lastPing: data.lastPing || null,
      recentLogs: Array.isArray(data.recentLogs) ? data.recentLogs : [],
      error: res.ok && data.ok ? undefined : data.error || `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      lastPing: null,
      recentLogs: [],
      error: err instanceof Error ? err.message : 'Failed to fetch keep-alive status',
    };
  }
}

export async function triggerSupabaseKeepAlive(params?: {
  executionId?: string;
  source?: string;
  note?: string;
}): Promise<{
  ok: boolean;
  executionId?: string;
  source?: string;
  latencyMs?: number;
  pingedAt?: string;
  recentLogs?: KeepAliveLogEntry[];
  error?: string;
}> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, error: 'Supabase is not configured' };
  }

  const executionId =
    params?.executionId || `ka-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const source = params?.source || 'manual-admin';
  const note = params?.note || 'Manual anti-auto-pause Postgres heartbeat from Super Admin';

  try {
    if (serviceRoleKey) {
      const t0 = Date.now();
      const ping = await fetch(`${url}/rest/v1/krupock_state?select=id&limit=1`, {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!ping.ok) return { ok: false, error: `Read ping HTTP ${ping.status}` };
      const nowIso = new Date().toISOString();
      const latencyMs = Date.now() - t0;
      const ins = await fetch(`${url}/rest/v1/krupock_keepalive_logs`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=ignore-duplicates,return=minimal',
        },
        body: JSON.stringify([
          {
            id: executionId,
            source,
            note,
            latency_ms: latencyMs,
            pinged_at: nowIso,
          },
        ]),
        signal: AbortSignal.timeout(8000),
      });
      if (!ins.ok) return { ok: false, error: `Write ping HTTP ${ins.status}` };
      const status = await getSupabaseKeepAliveStatus();
      return {
        ok: true,
        executionId,
        source,
        latencyMs: Date.now() - t0,
        pingedAt: nowIso,
        recentLogs: status.recentLogs,
      };
    }

    const res = await fetch(`${getSyncUrl()}?action=keepalive`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-krupock-secret': bridgeSecret,
      },
      body: JSON.stringify({ executionId, source, note }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      executionId?: string;
      source?: string;
      latencyMs?: number;
      pingedAt?: string;
      recentLogs?: KeepAliveLogEntry[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      executionId: data.executionId,
      source: data.source,
      latencyMs: data.latencyMs,
      pingedAt: data.pingedAt,
      recentLogs: Array.isArray(data.recentLogs) ? data.recentLogs : [],
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Keep-alive request failed',
    };
  }
}

// ============================================================================
// Relational Mirror Helpers for invite_codes, system_menus, user_menu_permissions, backup_logs
// & Live Postgres Schema Introspection via RPC `get_krupock_schema_snapshot`
// ============================================================================
export async function syncRelationalTableToSupabase(
  table: 'invite_codes' | 'system_menus' | 'user_menu_permissions' | 'backup_logs',
  rows: Array<Record<string, unknown>>
): Promise<boolean> {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey || rows.length === 0) return false;
  try {
    const res = await fetch(`${url}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteRelationalRowFromSupabase(
  table: 'invite_codes' | 'user_menu_permissions',
  filterQuery: string
): Promise<boolean> {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey) return false;
  try {
    const res = await fetch(`${url}/rest/v1/${table}?${filterQuery}`, {
      method: 'DELETE',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface PostgresTableSchemaColumn {
  column_name: string;
  ordinal_position: number;
  data_type: string;
  udt_name: string;
  is_nullable: string;
  column_default: string | null;
}

export interface PostgresTableSchemaItem {
  table_name: string;
  table_type: string;
  columns: PostgresTableSchemaColumn[];
}

export async function fetchSupabaseSchemaSnapshot(): Promise<PostgresTableSchemaItem[]> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url) return [];
  try {
    if (serviceRoleKey) {
      const res = await fetch(`${url}/rest/v1/rpc/get_krupock_schema_snapshot`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as unknown;
      return Array.isArray(data) ? (data as PostgresTableSchemaItem[]) : [];
    }
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=schema-snapshot`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { ok?: boolean; tables?: PostgresTableSchemaItem[] };
      return Array.isArray(data.tables) ? data.tables : [];
    }
    return [];
  } catch {
    return [];
  }
}

export interface SupabaseBackupSnapshotMeta {
  id: string;
  file_name: string;
  backup_source: 'AUTO_15D_SCHEDULE' | 'MANUAL_SUPABASE';
  schedule_execution_id: string | null;
  tables_count: number;
  total_records: number;
  size_bytes: number;
  drive_file_url: string | null;
  performed_by: string;
  note: string;
  created_at: string;
}

export interface SupabaseBackupSnapshotFull extends SupabaseBackupSnapshotMeta {
  schema_sql: string;
  backup_json: Record<string, unknown>;
}

export async function listSupabaseBackupSnapshots(): Promise<{
  snapshots: SupabaseBackupSnapshotMeta[];
  remoteLogs: Array<Record<string, unknown>>;
}> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url) return { snapshots: [], remoteLogs: [] };
  try {
    if (serviceRoleKey) {
      const [snapRes, logRes] = await Promise.all([
        fetch(
          `${url}/rest/v1/database_backup_snapshots?select=id,file_name,backup_source,schedule_execution_id,tables_count,total_records,size_bytes,drive_file_url,performed_by,note,created_at&order=created_at.desc&limit=30`,
          {
            headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
            signal: AbortSignal.timeout(10000),
          }
        ),
        fetch(`${url}/rest/v1/backup_logs?select=*&order=created_at.desc&limit=40`, {
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
          signal: AbortSignal.timeout(10000),
        }),
      ]);
      const snapshots = snapRes.ok ? ((await snapRes.json()) as SupabaseBackupSnapshotMeta[]) : [];
      const remoteLogs = logRes.ok ? ((await logRes.json()) as Array<Record<string, unknown>>) : [];
      return {
        snapshots: Array.isArray(snapshots) ? snapshots : [],
        remoteLogs: Array.isArray(remoteLogs) ? remoteLogs : [],
      };
    }
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=backup-list`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return { snapshots: [], remoteLogs: [] };
      const data = (await res.json()) as {
        snapshots?: SupabaseBackupSnapshotMeta[];
        logs?: Array<Record<string, unknown>>;
      };
      return {
        snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
        remoteLogs: Array.isArray(data.logs) ? data.logs : [],
      };
    }
    return { snapshots: [], remoteLogs: [] };
  } catch {
    return { snapshots: [], remoteLogs: [] };
  }
}

export async function createSupabaseBackupSnapshot(params: {
  backupSource: 'AUTO_15D_SCHEDULE' | 'MANUAL_SUPABASE';
  performedBy: string;
  performedById?: string | null;
  note?: string;
  retentionCount?: number;
  force?: boolean;
  fileName?: string;
  schemaSql?: string;
  backupJson?: Record<string, unknown>;
  driveFileUrl?: string | null;
}): Promise<{ ok: boolean; snapshot?: SupabaseBackupSnapshotMeta; error?: string }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, error: 'Supabase is not configured' };
  }

  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=backup-create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-krupock-secret': bridgeSecret,
        },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(35000),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        snapshot?: SupabaseBackupSnapshotMeta;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || `HTTP ${res.status}` };
      }
      return { ok: true, snapshot: data.snapshot };
    }

    // Direct REST fallback when serviceRoleKey is used locally
    const nowIso = new Date().toISOString();
    const stamp = nowIso.replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
    const snapId = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const fileName = params.fileName || `Krupock_SupabaseBackup_${stamp}.json`;
    const serialized = JSON.stringify(params.backupJson || {});
    const sizeBytes = Buffer.byteLength(serialized, 'utf8');
    const row = {
      id: snapId,
      file_name: fileName,
      backup_source: params.backupSource,
      schedule_execution_id: null,
      tables_count: 17,
      total_records: Number(
        (params.backupJson?.metadata as { totalRecords?: number } | undefined)?.totalRecords || 0
      ),
      size_bytes: sizeBytes,
      schema_sql: params.schemaSql || '',
      backup_json: params.backupJson || {},
      drive_file_url: params.driveFileUrl || null,
      performed_by: params.performedBy,
      note: params.note || '',
      created_at: nowIso,
    };
    const ins = await fetch(`${url}/rest/v1/database_backup_snapshots`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify([row]),
      signal: AbortSignal.timeout(20000),
    });
    if (!ins.ok) return { ok: false, error: await ins.text() };
    const { schema_sql: _s, backup_json: _b, ...meta } = row;
    return { ok: true, snapshot: meta };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Create backup snapshot failed' };
  }
}

export async function getSupabaseBackupSnapshot(
  id: string
): Promise<SupabaseBackupSnapshotFull | null> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !id) return null;
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=backup-get&id=${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { ok?: boolean; snapshot?: SupabaseBackupSnapshotFull };
      return data.snapshot || null;
    }
    if (serviceRoleKey) {
      const res = await fetch(
        `${url}/rest/v1/database_backup_snapshots?id=eq.${encodeURIComponent(id)}&limit=1`,
        {
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
          signal: AbortSignal.timeout(20000),
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as SupabaseBackupSnapshotFull[];
      return rows[0] || null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteSupabaseBackupSnapshot(id: string): Promise<boolean> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !id) return false;
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=backup-delete&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      return res.ok;
    }
    if (serviceRoleKey) {
      const res = await fetch(
        `${url}/rest/v1/database_backup_snapshots?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
          signal: AbortSignal.timeout(12000),
        }
      );
      return res.ok;
    }
    return false;
  } catch {
    return false;
  }
}

// ============================================================================
// Direct Supabase Table CRUD for `public.project_implementation_reports`
// ============================================================================
export interface SupabaseProjectReportRow {
  id: string;
  project_code: string;
  project_name: string;
  sub_activity_name: string;
  department_group: string;
  plan_name: string;
  semester: string;
  academic_year: string;
  school_name: string;
  district: string;
  province: string;
  education_area: string;
  responsible_name: string;
  director_name: string;
  status: 'DRAFT' | 'SUBMITTED' | 'COMPLETED';
  budget_received: number;
  budget_spent: number;
  budget_remaining: number;
  satisfaction_avg: number;
  satisfaction_level: string;
  summary_score_45: number;
  supervision_score_65: number;
  evaluation_score_30: number;
  photos_count: number;
  report_payload?: Record<string, unknown>;
  created_by_user_id: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export async function listProjectReportsFromSupabase(
  academicYear?: string
): Promise<{ ok: boolean; items: SupabaseProjectReportRow[]; source: 'supabase' | 'none' }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, items: [], source: 'none' };
  }
  try {
    if (bridgeSecret) {
      const qs =
        academicYear && academicYear !== 'ALL'
          ? `&academic_year=${encodeURIComponent(academicYear)}`
          : '';
      const res = await fetch(`${getSyncUrl()}?action=proj-list${qs}`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return { ok: false, items: [], source: 'none' };
      const data = (await res.json()) as { ok?: boolean; items?: SupabaseProjectReportRow[] };
      return {
        ok: Boolean(data.ok),
        items: Array.isArray(data.items) ? data.items : [],
        source: 'supabase',
      };
    }
    const filter =
      academicYear && academicYear !== 'ALL'
        ? `&academic_year=eq.${encodeURIComponent(academicYear)}`
        : '';
    const res = await fetch(
      `${url}/rest/v1/project_implementation_reports?select=id,project_code,project_name,sub_activity_name,department_group,plan_name,semester,academic_year,school_name,district,province,education_area,responsible_name,director_name,status,budget_received,budget_spent,budget_remaining,satisfaction_avg,satisfaction_level,summary_score_45,supervision_score_65,evaluation_score_30,photos_count,created_by_user_id,created_by_name,created_at,updated_at&order=updated_at.desc&limit=200${filter}`,
      {
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return { ok: false, items: [], source: 'none' };
    const rows = (await res.json()) as SupabaseProjectReportRow[];
    return { ok: true, items: Array.isArray(rows) ? rows : [], source: 'supabase' };
  } catch {
    return { ok: false, items: [], source: 'none' };
  }
}

export async function getProjectReportFromSupabase(
  id: string
): Promise<SupabaseProjectReportRow | null> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !id) return null;
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=proj-get&id=${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { ok?: boolean; item?: SupabaseProjectReportRow };
      return data.item || null;
    }
    if (serviceRoleKey) {
      const res = await fetch(
        `${url}/rest/v1/project_implementation_reports?id=eq.${encodeURIComponent(id)}&limit=1`,
        {
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as SupabaseProjectReportRow[];
      return rows[0] || null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function upsertProjectReportToSupabase(
  row: SupabaseProjectReportRow
): Promise<{ ok: boolean; item?: SupabaseProjectReportRow; error?: string }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, error: 'Supabase not configured' };
  }
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=proj-upsert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-krupock-secret': bridgeSecret,
        },
        body: JSON.stringify({ row }),
        signal: AbortSignal.timeout(20000),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        item?: SupabaseProjectReportRow;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || `HTTP ${res.status}` };
      }
      return { ok: true, item: data.item || row };
    }
    const res = await fetch(`${url}/rest/v1/project_implementation_reports`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify([row]),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return { ok: false, error: await res.text() };
    const saved = (await res.json().catch(() => [])) as SupabaseProjectReportRow[];
    return { ok: true, item: saved[0] || row };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Upsert failed' };
  }
}

export async function deleteProjectReportFromSupabase(id: string): Promise<boolean> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !id) return false;
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=proj-delete&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      return res.ok;
    }
    if (serviceRoleKey) {
      const res = await fetch(
        `${url}/rest/v1/project_implementation_reports?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
          signal: AbortSignal.timeout(12000),
        }
      );
      return res.ok;
    }
    return false;
  } catch {
    return false;
  }
}

// ============================================================================
// Direct Supabase Table CRUD for `public.teacher_academic_calendar_events`
// ============================================================================
export interface SupabaseAcademicCalendarPhotoItem {
  id: string;
  url: string;
  caption: string;
  uploadedAt?: string;
}

export interface SupabaseAcademicCalendarEventRow {
  id: string;
  teacher_id: string | null;
  teacher_name: string;
  teacher_position: string;
  academic_year: string;
  semester: string;
  pa_fiscal_year: string;
  event_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  title: string;
  category: 'MEETING' | 'TRAINING' | 'ACTIVITY' | 'TEACHING' | 'DUTY' | 'OTHER';
  pa_domain: 'PA_1' | 'PA_2' | 'PA_3' | 'PA_CHALLENGE' | 'GENERAL';
  pa_indicator: string;
  location: string;
  organizer: string;
  command_ref: string;
  hours_count: number;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
  description: string;
  student_outcome: string;
  photos_json: SupabaseAcademicCalendarPhotoItem[];
  created_at: string;
  updated_at: string;
}

export async function listAcademicCalendarEventsFromSupabase(params?: {
  academicYear?: string;
  teacherId?: string;
}): Promise<{ ok: boolean; items: SupabaseAcademicCalendarEventRow[]; source: 'supabase' | 'none' }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, items: [], source: 'none' };
  }
  const academicYear = (params?.academicYear || '').trim();
  const teacherId = (params?.teacherId || '').trim();
  try {
    if (bridgeSecret) {
      let qs = '';
      if (academicYear && academicYear !== 'ALL') {
        qs += `&academic_year=${encodeURIComponent(academicYear)}`;
      }
      if (teacherId && teacherId !== 'ALL') {
        qs += `&teacher_id=${encodeURIComponent(teacherId)}`;
      }
      const res = await fetch(`${getSyncUrl()}?action=cal-list${qs}`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return { ok: false, items: [], source: 'none' };
      const data = (await res.json()) as { ok?: boolean; items?: SupabaseAcademicCalendarEventRow[] };
      return {
        ok: Boolean(data.ok),
        items: Array.isArray(data.items) ? data.items : [],
        source: 'supabase',
      };
    }
    let filter = '';
    if (academicYear && academicYear !== 'ALL') {
      filter += `&academic_year=eq.${encodeURIComponent(academicYear)}`;
    }
    if (teacherId && teacherId !== 'ALL') {
      filter += `&teacher_id=eq.${encodeURIComponent(teacherId)}`;
    }
    const res = await fetch(
      `${url}/rest/v1/teacher_academic_calendar_events?select=*&order=event_date.desc,created_at.desc&limit=500${filter}`,
      {
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return { ok: false, items: [], source: 'none' };
    const rows = (await res.json()) as SupabaseAcademicCalendarEventRow[];
    return { ok: true, items: Array.isArray(rows) ? rows : [], source: 'supabase' };
  } catch {
    return { ok: false, items: [], source: 'none' };
  }
}

export async function upsertAcademicCalendarEventToSupabase(
  row: SupabaseAcademicCalendarEventRow
): Promise<{ ok: boolean; item: SupabaseAcademicCalendarEventRow | null; error?: string }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, item: null, error: 'Supabase not configured' };
  }
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=cal-upsert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-krupock-secret': bridgeSecret,
        },
        body: JSON.stringify({ row }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return { ok: false, item: null, error: await res.text() };
      const data = (await res.json()) as { ok?: boolean; item?: SupabaseAcademicCalendarEventRow };
      return { ok: Boolean(data.ok), item: data.item || row };
    }
    const res = await fetch(`${url}/rest/v1/teacher_academic_calendar_events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify([row]),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, item: null, error: await res.text() };
    const saved = (await res.json().catch(() => [])) as SupabaseAcademicCalendarEventRow[];
    return { ok: true, item: saved[0] || row };
  } catch (err) {
    return { ok: false, item: null, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function deleteAcademicCalendarEventFromSupabase(id: string): Promise<boolean> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !id) return false;
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=cal-delete&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      return res.ok;
    }
    if (serviceRoleKey) {
      const res = await fetch(
        `${url}/rest/v1/teacher_academic_calendar_events?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
          signal: AbortSignal.timeout(12000),
        }
      );
      return res.ok;
    }
    return false;
  } catch {
    return false;
  }
}

// ============================================================================
// Direct Supabase Table CRUD for `public.school_soar_analyses`
// ============================================================================
export type SoarDimensionKey = 'S' | 'O' | 'A' | 'R';
export type SoarStakeholderKey = 'TEACHER' | 'PARENT' | 'COMMUNITY' | 'STUDENT' | 'SYSTEM_DATA';
export type SarStandardKey = 'STD_1' | 'STD_2' | 'STD_3';

export interface SoarItemEntity {
  id: string;
  dimension: SoarDimensionKey;
  stakeholder: SoarStakeholderKey;
  author_name: string;
  title: string;
  detail: string;
  evidence_metric?: string;
  sar_standard: SarStandardKey;
  votes: number;
  source: 'AUTO_SYSTEM' | 'STAFF' | 'PUBLIC_PARTICIPANT';
  created_at: string;
}

export interface SoarSwotBridgeRow {
  id: string;
  swot_origin_type: 'WEAKNESS' | 'THREAT' | 'STRENGTH' | 'OPPORTUNITY';
  swot_statement: string;
  soar_target_dim: 'A' | 'O' | 'R' | 'S';
  positive_reframe: string;
  stakeholder_lead: string;
}

export interface SoarActionPlanEntity {
  id: string;
  title: string;
  linked_aspiration: string;
  sar_standard: SarStandardKey;
  responsible_group: string;
  timeline_th: string;
  kpi_metric: string;
  target_value: string;
  current_value: string;
  progress_pct: number;
  status: 'PLANNED' | 'IN_PROGRESS' | 'ACHIEVED';
}

export interface SoarInnovationProposalEntity {
  id: string;
  title: string;
  category: 'STEM' | 'AI' | 'TEACHING_MEDIA' | 'LOCAL_WISDOM' | 'NONG_LYCHEE';
  inspired_by_soar: string;
  target_students: string;
  expected_impact: string;
  sar_standard: SarStandardKey;
  promoted_innovation_id?: string | null;
}

export interface SoarAiInfographicEntity {
  id: string;
  source: 'GEMINI_NANO_BANANA' | 'NOTEBOOKLM_UPLOAD';
  title: string;
  aspect_ratio: string;
  image_url: string;
  prompt_used?: string;
  created_at: string;
}

export interface SupabaseSchoolSoarRow {
  id: string;
  academic_year: string;
  semester: string;
  title_th: string;
  vision_statement: string;
  school_name: string;
  affiliation: string;
  director_name: string;
  lead_teacher_name: string;
  share_token: string;
  public_participation_enabled: boolean;
  swot_bridge_json: {
    rows?: SoarSwotBridgeRow[];
    appreciative_theme?: string;
  };
  items_json: SoarItemEntity[];
  action_plans_json: SoarActionPlanEntity[];
  innovation_proposals_json: SoarInnovationProposalEntity[];
  system_snapshot_json: Record<string, unknown>;
  notebooklm_sync_json: {
    notebook_url?: string;
    last_synced_drive_url?: string;
    last_synced_drive_at?: string;
    last_synced_file_name?: string;
    preferred_style?: string;
  };
  ai_infographics_json: SoarAiInfographicEntity[];
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export async function listSchoolSoarAnalysesFromSupabase(params?: {
  academicYear?: string;
}): Promise<{ ok: boolean; items: SupabaseSchoolSoarRow[]; source: 'supabase' | 'none' }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, items: [], source: 'none' };
  }
  const academicYear = (params?.academicYear || '').trim();
  try {
    if (bridgeSecret) {
      const qs =
        academicYear && academicYear !== 'ALL'
          ? `&academic_year=${encodeURIComponent(academicYear)}`
          : '';
      const res = await fetch(`${getSyncUrl()}?action=soar-list${qs}`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return { ok: false, items: [], source: 'none' };
      const data = (await res.json()) as { ok?: boolean; items?: SupabaseSchoolSoarRow[] };
      return {
        ok: Boolean(data.ok),
        items: Array.isArray(data.items) ? data.items : [],
        source: 'supabase',
      };
    }
    const filter =
      academicYear && academicYear !== 'ALL'
        ? `&academic_year=eq.${encodeURIComponent(academicYear)}`
        : '';
    const res = await fetch(
      `${url}/rest/v1/school_soar_analyses?select=*&order=updated_at.desc&limit=100${filter}`,
      {
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return { ok: false, items: [], source: 'none' };
    const rows = (await res.json()) as SupabaseSchoolSoarRow[];
    return { ok: true, items: Array.isArray(rows) ? rows : [], source: 'supabase' };
  } catch {
    return { ok: false, items: [], source: 'none' };
  }
}

export async function getSchoolSoarAnalysisFromSupabase(
  id: string
): Promise<{ ok: boolean; item: SupabaseSchoolSoarRow | null }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !id || (!bridgeSecret && !serviceRoleKey)) return { ok: false, item: null };
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=soar-get&id=${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return { ok: false, item: null };
      const data = (await res.json()) as { ok?: boolean; item?: SupabaseSchoolSoarRow };
      return { ok: Boolean(data.ok), item: data.item || null };
    }
    const res = await fetch(
      `${url}/rest/v1/school_soar_analyses?id=eq.${encodeURIComponent(id)}&limit=1`,
      {
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return { ok: false, item: null };
    const rows = (await res.json()) as SupabaseSchoolSoarRow[];
    return { ok: rows.length > 0, item: rows[0] || null };
  } catch {
    return { ok: false, item: null };
  }
}

export async function getSchoolSoarByShareTokenFromSupabase(
  shareToken: string
): Promise<{ ok: boolean; item: SupabaseSchoolSoarRow | null }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !shareToken || (!bridgeSecret && !serviceRoleKey)) return { ok: false, item: null };
  try {
    if (bridgeSecret) {
      const res = await fetch(
        `${getSyncUrl()}?action=soar-get-by-token&share_token=${encodeURIComponent(shareToken)}`,
        {
          method: 'GET',
          headers: { 'x-krupock-secret': bridgeSecret },
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!res.ok) return { ok: false, item: null };
      const data = (await res.json()) as { ok?: boolean; item?: SupabaseSchoolSoarRow };
      return { ok: Boolean(data.ok), item: data.item || null };
    }
    const res = await fetch(
      `${url}/rest/v1/school_soar_analyses?share_token=eq.${encodeURIComponent(shareToken)}&limit=1`,
      {
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return { ok: false, item: null };
    const rows = (await res.json()) as SupabaseSchoolSoarRow[];
    return { ok: rows.length > 0, item: rows[0] || null };
  } catch {
    return { ok: false, item: null };
  }
}

export async function upsertSchoolSoarAnalysisToSupabase(
  row: SupabaseSchoolSoarRow
): Promise<{ ok: boolean; item: SupabaseSchoolSoarRow | null; error?: string }> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || (!bridgeSecret && !serviceRoleKey)) {
    return { ok: false, item: null, error: 'Supabase not configured' };
  }
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=soar-upsert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-krupock-secret': bridgeSecret,
        },
        body: JSON.stringify({ row }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return { ok: false, item: null, error: await res.text() };
      const data = (await res.json()) as { ok?: boolean; item?: SupabaseSchoolSoarRow };
      return { ok: Boolean(data.ok), item: data.item || row };
    }
    const res = await fetch(`${url}/rest/v1/school_soar_analyses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify([row]),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, item: null, error: await res.text() };
    const saved = (await res.json().catch(() => [])) as SupabaseSchoolSoarRow[];
    return { ok: true, item: saved[0] || row };
  } catch (err) {
    return { ok: false, item: null, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function deleteSchoolSoarAnalysisFromSupabase(id: string): Promise<boolean> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url || !id) return false;
  try {
    if (bridgeSecret) {
      const res = await fetch(`${getSyncUrl()}?action=soar-delete&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-krupock-secret': bridgeSecret },
        signal: AbortSignal.timeout(12000),
      });
      return res.ok;
    }
    if (serviceRoleKey) {
      const res = await fetch(
        `${url}/rest/v1/school_soar_analyses?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
          signal: AbortSignal.timeout(12000),
        }
      );
      return res.ok;
    }
    return false;
  } catch {
    return false;
  }
}

export async function fetchSupabaseTableRows(
  tableName: string,
  limit = 2000
): Promise<Array<Record<string, unknown>>> {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey) return [];
  if (!/^[a-z0-9_]+$/.test(tableName)) return [];
  try {
    const res = await fetch(`${url}/rest/v1/${tableName}?select=*&limit=${limit}`, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : [];
  } catch {
    return [];
  }
}

export interface SupabaseIotTelemetryRow {
  id: string;
  project_id: string;
  device_key: string;
  recorded_at: string;
  soil_moisture: number;
  temperature_c: number;
  light_lux: number;
  valve_status: 'ON' | 'OFF';
  water_liters: number;
  source: string;
}

export async function insertIotTelemetryLogToSupabase(
  row: SupabaseIotTelemetryRow
): Promise<boolean> {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey) return false;
  try {
    const res = await fetch(`${url}/rest/v1/iot_farm_telemetry_logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify([row]),
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchIotTelemetryLogsFromSupabase(
  projectId: string,
  days = 7,
  limit = 400
): Promise<SupabaseIotTelemetryRow[]> {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey || !projectId) return [];
  try {
    const sinceIso = new Date(Date.now() - Math.max(1, days) * 86400_000).toISOString();
    const qs = `project_id=eq.${encodeURIComponent(projectId)}&recorded_at=gte.${encodeURIComponent(sinceIso)}&order=recorded_at.asc&limit=${limit}`;
    const res = await fetch(`${url}/rest/v1/iot_farm_telemetry_logs?${qs}`, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? (rows as SupabaseIotTelemetryRow[]) : [];
  } catch {
    return [];
  }
}
