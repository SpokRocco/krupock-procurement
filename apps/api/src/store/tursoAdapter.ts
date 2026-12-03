import { createClient, type Client } from '@libsql/client/http';
import type { PlatformDatabase } from '../types/storeTypes.js';

let cachedClient: Client | null = null;
let cachedKey = '';
let tablesReady = false;

export function isTursoConfigured(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL?.trim());
}

function getTursoClient(): Client | null {
  const url = (process.env.TURSO_DATABASE_URL || '').trim();
  const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
  if (!url) return null;

  const sig = `${url}|${authToken.slice(0, 12)}`;
  if (cachedClient && cachedKey === sig) {
    return cachedClient;
  }

  cachedClient = createClient({
    url,
    authToken: authToken || undefined,
  });
  cachedKey = sig;
  tablesReady = false;
  return cachedClient;
}

async function ensureTables(client: Client): Promise<void> {
  if (tablesReady) return;
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS krupock_state (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS procurement_projects (
        id TEXT PRIMARY KEY,
        sequence_no INTEGER NOT NULL DEFAULT 1,
        fiscal_year TEXT NOT NULL DEFAULT '2570',
        po_number TEXT NOT NULL,
        egp_project_no TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        vendor_name TEXT NOT NULL DEFAULT '',
        total_amount REAL NOT NULL DEFAULT 0,
        egp_step TEXT NOT NULL DEFAULT 'DRAFT',
        is_confirmed INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS procurement_codes (
        id TEXT PRIMARY KEY,
        sequence_no INTEGER NOT NULL DEFAULT 1,
        fiscal_year TEXT NOT NULL DEFAULT '2570',
        book_volume TEXT NOT NULL DEFAULT '',
        page_range TEXT NOT NULL DEFAULT '',
        memo_series TEXT NOT NULL DEFAULT '',
        order_series TEXT NOT NULL DEFAULT '',
        po_number TEXT NOT NULL DEFAULT '',
        egp_project_no TEXT NOT NULL DEFAULT '',
        project_title TEXT NOT NULL DEFAULT '',
        amount REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'USED',
        updated_at TEXT NOT NULL
      )`,
    ],
    'write'
  );
  tablesReady = true;
}

export async function loadDbFromTurso(): Promise<PlatformDatabase | null> {
  const client = getTursoClient();
  if (!client) return null;

  await ensureTables(client);
  const rs = await client.execute({
    sql: 'SELECT payload_json FROM krupock_state WHERE id = ? LIMIT 1',
    args: ['primary'],
  });
  const row = rs.rows[0];
  if (!row || !row.payload_json) return null;
  return JSON.parse(String(row.payload_json)) as PlatformDatabase;
}

export async function saveDbToTurso(db: PlatformDatabase): Promise<void> {
  const client = getTursoClient();
  if (!client) return;

  await ensureTables(client);
  const nowIso = new Date().toISOString();

  const statements: Array<{ sql: string; args: (string | number | null)[] }> = [
    {
      sql: `INSERT INTO krupock_state (id, payload_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              payload_json = excluded.payload_json,
              updated_at = excluded.updated_at`,
      args: ['primary', JSON.stringify(db), nowIso],
    },
    { sql: 'DELETE FROM procurement_projects', args: [] },
    ...db.procurements.map((p) => ({
      sql: `INSERT INTO procurement_projects
            (id, sequence_no, fiscal_year, po_number, egp_project_no, title, vendor_name, total_amount, egp_step, is_confirmed, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        p.id,
        p.sequenceNo || 1,
        p.fiscalYear || '2570',
        p.poNumber,
        p.egpProjectNo || '',
        p.title,
        p.vendorName || '',
        p.totalAmount || 0,
        p.egpStep || 'DRAFT',
        p.isConfirmedSaved ? 1 : 0,
        nowIso,
      ],
    })),
    { sql: 'DELETE FROM procurement_codes', args: [] },
    ...(db.procurementCodes || []).map((c) => ({
      sql: `INSERT INTO procurement_codes
            (id, sequence_no, fiscal_year, book_volume, page_range, memo_series, order_series, po_number, egp_project_no, project_title, amount, status, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        c.id,
        c.sequenceNo || 1,
        c.fiscalYear || '2570',
        c.bookVolume || '',
        c.pageRange || '',
        c.memoSeries || '',
        c.orderSeries || '',
        c.poNumber || '',
        c.egpProjectNo || '',
        c.projectTitle || '',
        c.amount || 0,
        c.status || 'USED',
        nowIso,
      ],
    })),
  ];

  await client.batch(statements, 'write');
}

export async function checkTursoHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  error?: string;
}> {
  const client = getTursoClient();
  if (!client) {
    return { configured: false, connected: false };
  }
  try {
    await ensureTables(client);
    await client.execute('SELECT 1');
    return { configured: true, connected: true };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'Turso connection failed',
    };
  }
}
