import { handleSchedule } from '@vercel/schedules';

/**
 * Vercel Schedules Private Function: Supabase Auto-Pause Prevention (Keep-Alive)
 * Schedule: "0 8 *\/3 * *" (Asia/Bangkok) -> Every 3 days at 08:00 Thailand time.
 * Keeps Supabase Free Tier Postgres 17 active well within the 7-day auto-pause limit
 * by performing a real Postgres read (krupock_state) + idempotent write (krupock_keepalive_logs).
 */
export const POST = handleSchedule(async (metadata) => {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const bridgeSecret = (process.env.KRUPOCK_BRIDGE_SECRET || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || (!bridgeSecret && !serviceRoleKey)) {
    throw new Error('Supabase keep-alive misconfigured: missing SUPABASE_URL or auth secret');
  }

  const executionId = metadata.executionId || `vsched-${Date.now()}`;
  const scheduledIso =
    metadata.scheduledAt instanceof Date
      ? metadata.scheduledAt.toISOString()
      : String(metadata.scheduledAt || new Date().toISOString());
  const note = `Vercel Schedule (${metadata.name || 'supabase-keepalive'}) scheduledAt=${scheduledIso}`;

  if (bridgeSecret) {
    const res = await fetch(`${supabaseUrl}/functions/v1/krupock-db-sync?action=keepalive`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-krupock-secret': bridgeSecret,
      },
      body: JSON.stringify({
        executionId,
        source: 'vercel-schedule',
        note,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Supabase keep-alive bridge failed HTTP ${res.status}: ${detail}`);
    }

    const out = await res.json();
    console.log(
      '[supabase-keepalive] OK via bridge:',
      JSON.stringify({
        executionId: out.executionId,
        latencyMs: out.latencyMs,
        pingedAt: out.pingedAt,
      })
    );
    return;
  }

  // Direct Postgres REST fallback if service role key is configured instead of bridge secret
  const t0 = Date.now();
  const readRes = await fetch(`${supabaseUrl}/rest/v1/krupock_state?select=id,updated_at&limit=1`, {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!readRes.ok) {
    throw new Error(`Supabase REST keep-alive read failed HTTP ${readRes.status}`);
  }
  const latencyMs = Date.now() - t0;
  const writeRes = await fetch(`${supabaseUrl}/rest/v1/krupock_keepalive_logs`, {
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
        source: 'vercel-schedule',
        note,
        latency_ms: latencyMs,
        pinged_at: new Date().toISOString(),
      },
    ]),
    signal: AbortSignal.timeout(10000),
  });
  if (!writeRes.ok) {
    throw new Error(`Supabase REST keep-alive write failed HTTP ${writeRes.status}`);
  }
  console.log('[supabase-keepalive] OK via REST:', JSON.stringify({ executionId, latencyMs }));
});
