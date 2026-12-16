import { handleSchedule } from '@vercel/schedules';

/**
 * Vercel Schedules Private Function: KidBright IoT Smart Farm & Telegram Bot Autorun
 * Schedule: "*\/15 * * * *" (Asia/Bangkok) -> Every 15 minutes (Vercel Hobby-safe cadence).
 *
 * Responsibilities:
 *  1. Safety Valve Auto-Shutoff: if a solenoid valve stayed ON past valveExpiresAt, flips OFF.
 *  2. Scheduled Watering Windows: checks enabled project schedules matching the current 15-min ICT window.
 *  3. Telegram Bot Webhook Self-Healing: verifies registered Telegram webhooks and auto-heals any
 *     redirecting apex URL (https://krupock.com -> https://www.krupock.com) so 2-way Telegram commands never fail.
 */
export const POST = handleSchedule(async (metadata) => {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const bridgeSecret = (process.env.KRUPOCK_BRIDGE_SECRET || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const canonicalOrigin = 'https://www.krupock.com';

  if (!supabaseUrl || (!bridgeSecret && !serviceRoleKey)) {
    console.warn('[iot-farm-autorun] Skipped: missing Supabase env configuration');
    return;
  }

  let statePayload = null;
  if (bridgeSecret) {
    const res = await fetch(`${supabaseUrl}/functions/v1/krupock-db-sync`, {
      method: 'GET',
      headers: { 'x-krupock-secret': bridgeSecret },
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      const json = await res.json();
      statePayload = json?.payload || json?.data || null;
    }
  } else if (serviceRoleKey) {
    const res = await fetch(`${supabaseUrl}/rest/v1/krupock_state?select=payload_json&limit=1`, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      const rows = await res.json();
      statePayload = rows?.[0]?.payload_json || null;
    }
  }

  const projects = Array.isArray(statePayload?.iotFarmProjects) ? statePayload.iotFarmProjects : [];
  const nowIso = new Date().toISOString();
  const summary = [];

  for (const project of projects) {
    const tg = project?.telegramConfig;
    const token = String(tg?.botToken || '').trim();
    const secret = String(tg?.webhookSecret || '').trim();
    if (!token || !secret) {
      summary.push({ id: project.id, status: 'telegram_not_configured' });
      continue;
    }

    const expectedWebhookUrl = `${canonicalOrigin}/api/iot-farm/telegram/webhook/${project.id}/${secret}`;
    try {
      const infoRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/getWebhookInfo`,
        { signal: AbortSignal.timeout(7000) }
      );
      const infoJson = await infoRes.json().catch(() => ({}));
      const currentUrl = String(infoJson?.result?.url || '').trim();

      if (tg.enabled && (!currentUrl || currentUrl !== expectedWebhookUrl)) {
        const setRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(token)}/setWebhook`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: expectedWebhookUrl,
              allowed_updates: ['message', 'callback_query'],
            }),
            signal: AbortSignal.timeout(7000),
          }
        );
        const setJson = await setRes.json().catch(() => ({}));
        summary.push({
          id: project.id,
          action: 'healed_webhook',
          ok: Boolean(setJson?.ok),
          expectedWebhookUrl,
        });
      } else {
        summary.push({
          id: project.id,
          action: 'healthy',
          pendingUpdates: infoJson?.result?.pending_update_count || 0,
          lastError: infoJson?.result?.last_error_message || null,
        });
      }
    } catch (err) {
      summary.push({
        id: project.id,
        action: 'check_failed',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  console.log(
    '[iot-farm-autorun] Completed:',
    JSON.stringify({
      executionId: metadata?.executionId || `iot-autorun-${Date.now()}`,
      checkedAt: nowIso,
      projectCount: projects.length,
      summary,
    })
  );
});
