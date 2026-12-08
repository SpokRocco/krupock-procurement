import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

// Warm isolate cache for bridge secret hashes (60s TTL -> avoids extra HTTP auth lookup on every call)
let cachedHashes: string[] | null = null;
let cachedHashesAt = 0;
const HASH_CACHE_TTL_MS = 60_000;

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function pgRest(
  baseUrl: string,
  serviceKey: string,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set("apikey", serviceKey);
  headers.set("Authorization", `Bearer ${serviceKey}`);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(`${baseUrl}/rest/v1/${path}`, { ...init, headers });
}

async function verifyBridgeSecret(
  baseUrl: string,
  serviceKey: string,
  secret: string
): Promise<boolean> {
  if (!secret || secret.length < 16) return false;
  const hash = await sha256Hex(secret);

  if (cachedHashes && Date.now() - cachedHashesAt < HASH_CACHE_TTL_MS) {
    if (cachedHashes.some((h) => timingSafeEqualHex(h, hash))) {
      return true;
    }
  }

  const res = await pgRest(
    baseUrl,
    serviceKey,
    "krupock_bridge_keys?select=key_hash&is_active=eq.true"
  );
  if (!res.ok) return false;
  const rows = (await res.json()) as Array<{ key_hash: string }>;
  cachedHashes = rows.map((r) => String(r.key_hash || ""));
  cachedHashesAt = Date.now();
  return cachedHashes.some((h) => timingSafeEqualHex(h, hash));
}

Deno.serve(async (req: Request) => {
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ ok: false, error: "Supabase runtime env missing" }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const secret = req.headers.get("x-krupock-secret") || "";
  const authorized = await verifyBridgeSecret(supabaseUrl, serviceKey, secret);
  if (!authorized) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action") || (req.method === "GET" ? "load" : "save");

  try {
    if (action === "health") {
      const ping = await pgRest(supabaseUrl, serviceKey, "krupock_state?select=id,updated_at&limit=1");
      const rows = ping.ok ? await ping.json() : [];
      return new Response(
        JSON.stringify({
          ok: ping.ok,
          connected: ping.ok,
          hasState: Array.isArray(rows) && rows.length > 0,
          updatedAt: Array.isArray(rows) && rows[0]?.updated_at ? rows[0].updated_at : null,
        }),
        { status: ping.ok ? 200 : 500, headers: JSON_HEADERS }
      );
    }

    if (action === "keepalive-status") {
      const res = await pgRest(
        supabaseUrl,
        serviceKey,
        "krupock_keepalive_logs?select=id,source,note,latency_ms,pinged_at&order=pinged_at.desc&limit=12"
      );
      if (!res.ok) {
        return new Response(JSON.stringify({ ok: false, error: await res.text() }), {
          status: 500,
          headers: JSON_HEADERS,
        });
      }
      const logs = await res.json();
      return new Response(
        JSON.stringify({
          ok: true,
          lastPing: Array.isArray(logs) ? logs[0] || null : null,
          recentLogs: Array.isArray(logs) ? logs : [],
        }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    if (action === "keepalive") {
      const t0 = Date.now();
      let body: Record<string, unknown> = {};
      try {
        if (req.method === "POST") body = (await req.json()) as Record<string, unknown>;
      } catch {
        body = {};
      }
      const nowIso = new Date().toISOString();
      const executionId =
        typeof body.executionId === "string" && body.executionId.trim()
          ? body.executionId.trim().slice(0, 120)
          : `ka-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const source =
        typeof body.source === "string" && body.source.trim()
          ? body.source.trim().slice(0, 60)
          : "vercel-schedule";
      const note =
        typeof body.note === "string" && body.note.trim()
          ? body.note.trim().slice(0, 240)
          : "Automated anti-auto-pause Postgres heartbeat (every 3 days)";

      await pgRest(supabaseUrl, serviceKey, "krupock_state?select=id&limit=1");
      const latencyMs = Date.now() - t0;
      const ins = await pgRest(supabaseUrl, serviceKey, "krupock_keepalive_logs", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify([{ id: executionId, source, note, latency_ms: latencyMs, pinged_at: nowIso }]),
      });
      if (!ins.ok) {
        return new Response(JSON.stringify({ ok: false, error: await ins.text() }), {
          status: 500,
          headers: JSON_HEADERS,
        });
      }

      const cutoffIso = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
      await pgRest(
        supabaseUrl,
        serviceKey,
        `krupock_keepalive_logs?pinged_at=lt.${encodeURIComponent(cutoffIso)}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } }
      );

      const listRes = await pgRest(
        supabaseUrl,
        serviceKey,
        "krupock_keepalive_logs?select=id,source,note,latency_ms,pinged_at&order=pinged_at.desc&limit=10"
      );
      const recentLogs = listRes.ok ? await listRes.json() : [];

      return new Response(
        JSON.stringify({
          ok: true,
          executionId,
          source,
          latencyMs: Date.now() - t0,
          pingedAt: nowIso,
          recentLogs,
        }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    // Conditional fast load: if ?since=<updatedAt> matches current DB updated_at, skip 574 KB transfer!
    if (req.method === "GET" || action === "load") {
      const since = (url.searchParams.get("since") || "").trim();
      if (since) {
        const metaRes = await pgRest(
          supabaseUrl,
          serviceKey,
          "krupock_state?id=eq.primary&select=updated_at&limit=1"
        );
        if (metaRes.ok) {
          const metaRows = (await metaRes.json()) as Array<{ updated_at: string }>;
          if (metaRows.length > 0 && metaRows[0].updated_at === since) {
            return new Response(
              JSON.stringify({ ok: true, found: true, unchanged: true, updatedAt: metaRows[0].updated_at }),
              { status: 200, headers: JSON_HEADERS }
            );
          }
        }
      }

      const res = await pgRest(
        supabaseUrl,
        serviceKey,
        "krupock_state?id=eq.primary&select=payload_json,updated_at&limit=1"
      );
      if (!res.ok) {
        return new Response(JSON.stringify({ ok: false, error: await res.text() }), {
          status: 500,
          headers: JSON_HEADERS,
        });
      }
      const rows = (await res.json()) as Array<{ payload_json: unknown; updated_at: string }>;
      if (!rows.length) {
        return new Response(JSON.stringify({ ok: true, found: false, payload: null }), {
          status: 200,
          headers: JSON_HEADERS,
        });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          found: true,
          unchanged: false,
          payload: rows[0].payload_json,
          updatedAt: rows[0].updated_at,
        }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    // Single-HTTP atomic save! All 7 relational tables are synced diff-aware inside Postgres 17 trigger!
    if (req.method === "POST" || action === "save") {
      const body = (await req.json()) as { payload?: Record<string, unknown> };
      const db = body?.payload;
      if (!db || typeof db !== "object") {
        return new Response(JSON.stringify({ ok: false, error: "Missing payload" }), {
          status: 400,
          headers: JSON_HEADERS,
        });
      }
      const nowIso = new Date().toISOString();
      const upsertRes = await pgRest(supabaseUrl, serviceKey, "krupock_state", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify([
          {
            id: "primary",
            payload_json: db,
            demo_purged_at: typeof db.demoDataPurgedAt === "string" ? db.demoDataPurgedAt : null,
            updated_at: nowIso,
          },
        ]),
      });
      if (!upsertRes.ok) {
        return new Response(JSON.stringify({ ok: false, error: await upsertRes.text() }), {
          status: 500,
          headers: JSON_HEADERS,
        });
      }
      const savedRows = (await upsertRes.json().catch(() => [])) as Array<{ updated_at?: string }>;
      const persistedUpdatedAt = savedRows[0]?.updated_at || nowIso;

      return new Response(JSON.stringify({ ok: true, updatedAt: persistedUpdatedAt }), {
        status: 200,
        headers: JSON_HEADERS,
      });
    }

    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: JSON_HEADERS,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "Internal error" }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
});
