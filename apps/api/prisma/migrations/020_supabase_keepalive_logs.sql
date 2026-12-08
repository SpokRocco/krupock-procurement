-- 020_supabase_keepalive_logs.sql
-- Heartbeat log table for preventing Supabase Free Tier 7-day auto-pause.
-- Populated automatically every 3 days (0 8 */3 * * Asia/Bangkok) by Vercel Schedules
-- and on-demand via Super Admin Keep-Alive test in /system/audit.

CREATE TABLE IF NOT EXISTS public.krupock_keepalive_logs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'vercel-schedule',
  note TEXT,
  latency_ms INTEGER,
  pinged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_krupock_keepalive_pinged_at
  ON public.krupock_keepalive_logs (pinged_at DESC);

ALTER TABLE public.krupock_keepalive_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.krupock_keepalive_logs FROM anon, authenticated;
