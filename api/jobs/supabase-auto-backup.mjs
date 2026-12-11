import { handleSchedule } from '@vercel/schedules';

/**
 * Vercel Schedules Private Function: Automated 15-Day Database & Schema Backup to Supabase
 * Schedule: "0 2 1,16 * *" (Asia/Bangkok) -> Runs automatically on the 1st and 16th of every month
 * at 02:00 Thailand time (every ~15 days).
 *
 * 1. Invokes Supabase Edge Function `krupock-db-sync?action=backup-create` with idempotent `executionId`,
 *    which captures live `krupock_state` + live PostgreSQL 17 DDL schema into `public.database_backup_snapshots`
 *    and records history in `public.backup_logs` with automatic retention cleanup.
 * 2. If `GAS_WEBAPP_URL` + `GAS_SECRET_KEY` are configured, also mirrors the JSON backup to Google Drive
 *    (`Krupock_Supabase_Backups`).
 */
export const POST = handleSchedule(async (metadata) => {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const bridgeSecret = (process.env.KRUPOCK_BRIDGE_SECRET || '').trim();
  const gasUrl = (process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || '').trim();
  const gasSecret = (process.env.GAS_SECRET_KEY || '').trim();

  if (!supabaseUrl || !bridgeSecret) {
    throw new Error('Supabase auto-backup misconfigured: missing SUPABASE_URL or KRUPOCK_BRIDGE_SECRET');
  }

  const executionId = metadata.executionId || `vauto15d-${Date.now()}`;
  const scheduledIso =
    metadata.scheduledAt instanceof Date
      ? metadata.scheduledAt.toISOString()
      : String(metadata.scheduledAt || new Date().toISOString());
  const note = `Auto-Backup อัตโนมัติทุก 15 วัน (${metadata.name || 'supabase-auto-backup-15d'}) · scheduledAt=${scheduledIso}`;

  const wantDriveMirror = Boolean(gasUrl && gasSecret);

  const res = await fetch(`${supabaseUrl}/functions/v1/krupock-db-sync?action=backup-create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-krupock-secret': bridgeSecret,
    },
    body: JSON.stringify({
      executionId,
      backupSource: 'AUTO_15D_SCHEDULE',
      performedBy: 'ระบบ Auto-Backup อัตโนมัติ (ทุก 15 วัน)',
      note,
      returnSerializedForDrive: wantDriveMirror,
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Supabase auto-backup bridge failed HTTP ${res.status}: ${detail}`);
  }

  const out = await res.json();
  if (out.skipped) {
    console.log('[supabase-auto-backup-15d] Skipped:', out.reason);
    return;
  }

  // Optional secondary mirror to Google Drive if GAS is configured
  if (wantDriveMirror && out.serializedJsonForDrive && out.snapshot?.file_name) {
    try {
      const gasRes = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'backupDatabase',
          secretKey: gasSecret,
          folderName: 'Krupock_Supabase_Backups',
          fileName: out.snapshot.file_name,
          jsonContent: out.serializedJsonForDrive,
        }),
        signal: AbortSignal.timeout(30000),
      });
      console.log('[supabase-auto-backup-15d] Drive mirror HTTP:', gasRes.status);
    } catch (driveErr) {
      console.warn('[supabase-auto-backup-15d] Drive mirror optional warning:', driveErr);
    }
  }

  console.log(
    '[supabase-auto-backup-15d] OK:',
    JSON.stringify({
      executionId,
      duplicate: Boolean(out.duplicate),
      snapshotId: out.snapshot?.id,
      fileName: out.snapshot?.file_name,
      tablesCount: out.snapshot?.tables_count,
      sizeBytes: out.snapshot?.size_bytes,
    })
  );
});
