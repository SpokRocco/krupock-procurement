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

export async function loadDbFromSupabase(): Promise<PlatformDatabase | null> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url) return null;

  if (serviceRoleKey) {
    const res = await fetch(
      `${url}/rest/v1/krupock_state?id=eq.primary&select=payload_json&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) throw new Error(`Supabase REST load error ${res.status}`);
    const rows = (await res.json()) as Array<{ payload_json?: PlatformDatabase }>;
    return rows[0]?.payload_json || null;
  }

  if (bridgeSecret) {
    const res = await fetch(`${getSyncUrl()}?action=load`, {
      method: 'GET',
      headers: {
        'x-krupock-secret': bridgeSecret,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`Supabase bridge load error ${res.status}: ${await res.text()}`);
    }
    const json = (await res.json()) as { ok?: boolean; found?: boolean; payload?: PlatformDatabase | null };
    return json.found && json.payload ? json.payload : null;
  }

  return null;
}

export async function saveDbToSupabase(db: PlatformDatabase): Promise<void> {
  const { url, bridgeSecret, serviceRoleKey } = getSupabaseConfig();
  if (!url) return;

  if (serviceRoleKey) {
    const nowIso = new Date().toISOString();
    const res = await fetch(`${url}/rest/v1/krupock_state`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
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
    return;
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
  }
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
