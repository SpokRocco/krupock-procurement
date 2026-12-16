import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import { AuthenticatedRequest, authenticateJwt } from '../middleware/authRbac.js';
import {
  fetchIotTelemetryLogsFromSupabase,
  insertIotTelemetryLogToSupabase,
} from '../store/supabaseAdapter.js';
import {
  benchmarkAlternativeBrokers,
  buildDefaultCropProfile,
  buildDefaultMqttConfig,
  buildDefaultTelegramConfig,
  buildSevenDayGrowthAnalytics,
  buildTelegramControlKeyboard,
  computeCropAgeAndStage,
  CROP_PRESET_PROFILES,
  findCropPreset,
  getTelegramBotWebhookStatus,
  hydrateProjectHybridConfig,
  publishMqttControlCommand,
  registerTelegramWebhook,
  resolveCanonicalApiOrigin,
  runGeminiCropGrowthAnalysis,
  sendTelegramMessage,
  testMqttBrokerConnection,
} from '../services/iotMqttTelegramService.js';
import type {
  IotFarmProjectEntity,
  IotTelemetryPointEntity,
  IotWateringLogEntity,
} from '../types/storeTypes.js';

export const iotFarmRouter = Router();

function checkValveExpiry(project: IotFarmProjectEntity): boolean {
  if (
    project.valveStatus === 'ON' &&
    project.valveExpiresAt &&
    Date.now() >= new Date(project.valveExpiresAt).getTime()
  ) {
    project.valveStatus = 'OFF';
    project.valveExpiresAt = null;
    project.updatedAt = new Date().toISOString();
    return true;
  }
  return false;
}

function nowTimeLabel(): string {
  const d = new Date(Date.now() + 7 * 3600_000); // ICT (+07:00)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

function buildValvePinPayload(project: IotFarmProjectEntity, durationSec = 0, source = 'WEB_DASHBOARD') {
  const isOn = project.valveStatus === 'ON';
  return {
    valve: project.valveStatus,
    out1: project.valvePin === 'OUT1' && isOn ? 1 : 0,
    out2: project.valvePin === 'OUT2' && isOn ? 1 : 0,
    usb: project.valvePin === 'USB' && isOn ? 1 : 0,
    mode: project.controlMode,
    durationSec: isOn ? durationSec : 0,
    moistureMin: project.autoMoistureMin,
    moistureMax: project.autoMoistureMax,
    source,
  };
}

/**
 * Evaluates telemetry, respects configurable 5-15 min DB logging throttle (unless forceLog or valve transition),
 * writes row to Supabase iot_farm_telemetry_logs + local mirror, and triggers Telegram Low-Moisture alerts.
 */
async function pushTelemetryAndEvaluate(
  project: IotFarmProjectEntity,
  moisture: number,
  tempC: number,
  lightLux: number,
  rssi: number,
  source: 'KIDBRIGHT_AUTO' | 'WEBHOOK_API' | 'MQTT_REALTIME',
  options?: { forceLog?: boolean }
): Promise<{
  dbRowLogged: boolean;
  supabaseSynced: boolean;
  throttleSkipped: boolean;
  telegramAlertSent: boolean;
  autoEventNote: string;
}> {
  const db = getDb();
  hydrateProjectHybridConfig(project);
  const nowIso = new Date().toISOString();
  const prevValve = project.valveStatus;

  project.latestTelemetry = {
    soilMoisture: Number(moisture.toFixed(1)),
    temperatureC: Number(tempC.toFixed(1)),
    lightLux: Math.round(lightLux),
    waterFlowLitersToday: Number(
      (
        project.latestTelemetry.waterFlowLitersToday +
        (project.valveStatus === 'ON' ? 0.8 : 0)
      ).toFixed(2)
    ),
    wifiRssi: rssi,
    boardOnline: true,
    lastSeenAt: nowIso,
  };

  let autoEventNote = '';
  if (project.controlMode === 'AUTO') {
    if (moisture < project.autoMoistureMin && project.valveStatus === 'OFF') {
      project.valveStatus = 'ON';
      project.valveExpiresAt = new Date(
        Date.now() + project.defaultDurationSec * 1000
      ).toISOString();
      autoEventNote = `ความชื้น ${moisture.toFixed(1)}% ต่ำกว่าเกณฑ์ ${project.autoMoistureMin}% -> สั่งเปิดโซลินอยด์วาล์ว (${project.valvePin}) อัตโนมัติ`;
    } else if (moisture >= project.autoMoistureMax && project.valveStatus === 'ON') {
      project.valveStatus = 'OFF';
      project.valveExpiresAt = null;
      autoEventNote = `ความชื้น ${moisture.toFixed(1)}% ถึงเกณฑ์ ${project.autoMoistureMax}% -> ปิดโซลินอยด์วาล์วอัตโนมัติ`;
    }
  }

  const valveChanged = prevValve !== project.valveStatus;
  project.updatedAt = nowIso;

  // Throttled DB logging: every 5-15 minutes (configured in mqttConfig.dbLogIntervalMin)
  // Always log immediately on valve transition or explicit forceLog=true.
  const intervalMin = Math.max(1, Math.min(60, Number(project.mqttConfig?.dbLogIntervalMin || 10)));
  const lastLogMs = project.lastTelemetryLoggedAt
    ? new Date(project.lastTelemetryLoggedAt).getTime()
    : 0;
  const elapsedMin = lastLogMs ? (Date.now() - lastLogMs) / 60_000 : 9999;
  const shouldLogRow = Boolean(options?.forceLog || valveChanged || elapsedMin >= intervalMin);

  let supabaseSynced = false;
  if (shouldLogRow) {
    const pointId = `tel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const waterLiters = project.valveStatus === 'ON' ? 0.8 : 0;
    const point: IotTelemetryPointEntity = {
      id: pointId,
      projectId: project.id,
      recordedAt: nowIso,
      timeLabel: nowTimeLabel(),
      soilMoisture: project.latestTelemetry.soilMoisture,
      temperatureC: project.latestTelemetry.temperatureC,
      lightLux: project.latestTelemetry.lightLux,
      valveStatus: project.valveStatus,
      waterLiters,
      source,
    };
    db.iotTelemetryPoints = [...(db.iotTelemetryPoints || []), point].slice(-450);
    project.lastTelemetryLoggedAt = nowIso;

    supabaseSynced = await insertIotTelemetryLogToSupabase({
      id: pointId,
      project_id: project.id,
      device_key: project.deviceKey,
      recorded_at: nowIso,
      soil_moisture: point.soilMoisture,
      temperature_c: point.temperatureC,
      light_lux: point.lightLux,
      valve_status: point.valveStatus,
      water_liters: waterLiters,
      source,
    });
  }

  if (autoEventNote || valveChanged) {
    const logEntry: IotWateringLogEntity = {
      id: `wlog-${Date.now().toString(36)}`,
      projectId: project.id,
      action: project.valveStatus === 'ON' ? 'AUTO_TRIGGER' : 'VALVE_OFF',
      source,
      actorName: 'KidBright ESP32 Auto Engine',
      durationSec: project.valveStatus === 'ON' ? project.defaultDurationSec : 0,
      soilMoistureAtTime: project.latestTelemetry.soilMoisture,
      notes: autoEventNote || `สถานะวาล์วเปลี่ยนเป็น ${project.valveStatus}`,
      createdAt: nowIso,
    };
    db.iotWateringLogs = [logEntry, ...(db.iotWateringLogs || [])].slice(0, 150);

    // Bridge auto valve transitions to MQTT control topic when enabled (awaited for Vercel Serverless)
    if (project.mqttConfig?.autoPublishFromServer) {
      await publishMqttControlCommand(
        project,
        buildValvePinPayload(project, project.defaultDurationSec, 'AUTO_ENGINE')
      ).catch(() => {});
    }
  }

  // Telegram Low-Moisture Alert (respecting alertCooldownMin)
  let telegramAlertSent = false;
  const tg = project.telegramConfig;
  if (
    tg &&
    tg.enabled &&
    tg.alertLowMoistureEnabled &&
    tg.botToken &&
    tg.chatId &&
    moisture < project.autoMoistureMin
  ) {
    const cooldownMin = Math.max(1, Number(tg.alertCooldownMin || 15));
    const lastSentMs = tg.lastAlertSentAt ? new Date(tg.lastAlertSentAt).getTime() : 0;
    if (!lastSentMs || Date.now() - lastSentMs >= cooldownMin * 60_000) {
      const msg = [
        `🚨 <b>แจ้งเตือนดินแห้ง · ${project.projectName}</b>`,
        `🌱 ชนิดพืช: ${project.cropProfile?.cropName || project.cropType}`,
        `💧 ความชื้นในดิน: <b>${moisture.toFixed(1)}%</b> (ต่ำกว่าเกณฑ์ ${project.autoMoistureMin}%)`,
        `🌡️ อุณหภูมิ (LM73): ${tempC.toFixed(1)}°C · ☀️ แสง (LDR): ${Math.round(lightLux)} Lux`,
        `⚙️ โหมด: ${project.controlMode} · วาล์ว (${project.valvePin}): <b>${project.valveStatus}</b>`,
        '',
        'กดปุ่มด้านล่างหรือพิมพ์ <code>/on</code> เพื่อสั่งรดน้ำทันที:',
      ].join('\n');
      const sent = await sendTelegramMessage(
        tg.botToken,
        tg.chatId,
        msg,
        buildTelegramControlKeyboard()
      );
      if (sent.ok) {
        tg.lastAlertSentAt = nowIso;
        telegramAlertSent = true;
        const tgAlertLog: IotWateringLogEntity = {
          id: `wlog-tg-${Date.now().toString(36)}`,
          projectId: project.id,
          action: 'TELEGRAM_ALERT',
          source: 'TELEGRAM_BOT',
          actorName: 'Telegram Alert Bot',
          durationSec: 0,
          soilMoistureAtTime: Number(moisture.toFixed(1)),
          notes: `ส่งแจ้งเตือนความชื้นต่ำ (${moisture.toFixed(1)}%) ไปยัง Telegram Chat ID ${tg.chatId}`,
          createdAt: nowIso,
        };
        db.iotWateringLogs = [tgAlertLog, ...(db.iotWateringLogs || [])].slice(0, 150);
      }
    }
  }

  saveDb(db);
  return {
    dbRowLogged: shouldLogRow,
    supabaseSynced,
    throttleSkipped: !shouldLogRow,
    telegramAlertSent,
    autoEventNote,
  };
}

/**
 * Shared Telegram command handler used by BOTH live Telegram Webhook AND Dashboard Telegram Simulator.
 */
async function executeTelegramBotCommand(
  project: IotFarmProjectEntity,
  rawCommand: string,
  senderName: string,
  options?: { sendLiveReply?: boolean; overrideChatId?: string }
): Promise<{
  ok: boolean;
  command: string;
  replyText: string;
  mqttResult?: { ok: boolean; topic: string; broker: string; error?: string };
  telegramDelivered?: boolean;
}> {
  const db = getDb();
  hydrateProjectHybridConfig(project);
  const text = (rawCommand || '').trim();
  const lower = text.toLowerCase();
  const nowIso = new Date().toISOString();
  const stage = computeCropAgeAndStage(project.cropProfile!, project.latestTelemetry);

  let replyText = '';
  let mqttResult: { ok: boolean; topic: string; broker: string; error?: string } | undefined;

  const isOnCmd = /^\/(on|water|open)\b/.test(lower) || /^(เปิดน้ำ|รดน้ำ|เปิดวาล์ว)/.test(text);
  const isOffCmd = /^\/(off|stop|close)\b/.test(lower) || /^(ปิดน้ำ|หยุดน้ำ|ปิดวาล์ว)/.test(text);
  const isAutoCmd = /^\/auto\b/.test(lower) || text.includes('โหมดอัตโนมัติ');
  const isManualCmd = /^\/manual\b/.test(lower) || text.includes('สั่งเอง');
  const isStatusCmd = /^\/(status|check)\b/.test(lower) || text.includes('สถานะ');
  const isAiCmd = /^\/ai\b/.test(lower) || text.includes('วิเคราะห์');

  if (isOnCmd) {
    const minsMatch = text.match(/(\d+)/);
    const mins = minsMatch ? Math.max(1, Math.min(30, Number(minsMatch[1]))) : Math.round((project.defaultDurationSec || 180) / 60);
    const durationSec = mins * 60;
    project.valveStatus = 'ON';
    project.valveExpiresAt = new Date(Date.now() + durationSec * 1000).toISOString();
    project.latestTelemetry.waterFlowLitersToday = Number(
      (project.latestTelemetry.waterFlowLitersToday + Number((durationSec / 60) * 0.9)).toFixed(2)
    );
    project.updatedAt = nowIso;

    const tgOnLog: IotWateringLogEntity = {
      id: `wlog-tg-${Date.now().toString(36)}`,
      projectId: project.id,
      action: 'VALVE_ON',
      source: 'TELEGRAM_BOT',
      actorName: `${senderName} (Telegram)`,
      durationSec,
      soilMoistureAtTime: project.latestTelemetry.soilMoisture,
      notes: `สั่งเปิดโซลินอยด์วาล์ว (${project.valvePin}) นาน ${mins} นาที ผ่าน Telegram Bot -> MQTT`,
      createdAt: nowIso,
    };
    db.iotWateringLogs = [tgOnLog, ...(db.iotWateringLogs || [])].slice(0, 150);
    saveDb(db);

    mqttResult = await publishMqttControlCommand(
      project,
      buildValvePinPayload(project, durationSec, 'TELEGRAM_BOT')
    );

    replyText = [
      `✅ <b>เปิดโซลินอยด์วาล์วสำเร็จ!</b>`,
      `🌱 แปลง: ${project.projectName}`,
      `💧 ขาควบคุม: ${project.valvePin} · ตั้งเวลารดน้ำ <b>${mins} นาที</b>`,
      `📡 ส่งคำสั่งไปยัง MQTT Topic: <code>${mqttResult.topic}</code> (${mqttResult.ok ? 'สำเร็จ ✅' : 'สำรองผ่าน DB Sync ⚠️'})`,
      `💦 ความชื้นดินขณะสั่ง: ${project.latestTelemetry.soilMoisture}%`,
    ].join('\n');
  } else if (isOffCmd) {
    project.valveStatus = 'OFF';
    project.valveExpiresAt = null;
    project.updatedAt = nowIso;

    const tgOffLog: IotWateringLogEntity = {
      id: `wlog-tg-${Date.now().toString(36)}`,
      projectId: project.id,
      action: 'VALVE_OFF',
      source: 'TELEGRAM_BOT',
      actorName: `${senderName} (Telegram)`,
      durationSec: 0,
      soilMoistureAtTime: project.latestTelemetry.soilMoisture,
      notes: `สั่งปิดโซลินอยด์วาล์ว (${project.valvePin}) ผ่าน Telegram Bot -> MQTT`,
      createdAt: nowIso,
    };
    db.iotWateringLogs = [tgOffLog, ...(db.iotWateringLogs || [])].slice(0, 150);
    saveDb(db);

    mqttResult = await publishMqttControlCommand(
      project,
      buildValvePinPayload(project, 0, 'TELEGRAM_BOT')
    );

    replyText = [
      `🛑 <b>ปิดโซลินอยด์วาล์วเรียบร้อย!</b>`,
      `🌱 แปลง: ${project.projectName}`,
      `📡 ส่งคำสั่งไปยัง MQTT Topic: <code>${mqttResult.topic}</code> (${mqttResult.ok ? 'สำเร็จ ✅' : 'สำรองผ่าน DB Sync ⚠️'})`,
      `💧 ความชื้นดินล่าสุด: ${project.latestTelemetry.soilMoisture}%`,
    ].join('\n');
  } else if (isAutoCmd || isManualCmd) {
    project.controlMode = isAutoCmd ? 'AUTO' : 'MANUAL';
    project.updatedAt = nowIso;
    saveDb(db);
    mqttResult = await publishMqttControlCommand(
      project,
      buildValvePinPayload(project, 0, 'TELEGRAM_BOT')
    );
    replyText = `⚙️ เปลี่ยนโหมดแปลง <b>${project.projectName}</b> เป็น <b>${project.controlMode}</b> เรียบร้อย (เกณฑ์ Auto: เปิด <${project.autoMoistureMin}% · ปิด ≥${project.autoMoistureMax}%)`;
  } else if (isAiCmd) {
    const pts = (db.iotTelemetryPoints || []).filter((p) => p.projectId === project.id);
    const logs = (db.iotWateringLogs || []).filter((l) => l.projectId === project.id);
    const analytics = buildSevenDayGrowthAnalytics(project, pts, logs);
    const advice = await runGeminiCropGrowthAnalysis(db, project, analytics, stage);
    project.lastAiAdvice = advice;
    saveDb(db);
    replyText = [
      `🤖 <b>สรุปวิเคราะห์แปลงผักด้วย AI (${advice.healthScore}/100 · ${advice.healthGrade})</b>`,
      `🌱 ${project.cropProfile?.cropName} (อายุ ${stage.ageDays} วัน · ${stage.stageTitleTh})`,
      `📝 ${advice.summaryTh}`,
      `💡 แนะนำปรับเกณฑ์ Auto: <b>${advice.recommendedAutoMin}%–${advice.recommendedAutoMax}%</b>`,
    ].join('\n');
  } else if (isStatusCmd) {
    replyText = [
      `📊 <b>สถานะล่าสุด · ${project.projectName}</b>`,
      `🌱 พืช: ${project.cropProfile?.cropName} (อายุ ${stage.ageDays} วัน · สัปดาห์ที่ ${stage.currentWeek}/${stage.totalWeeks})`,
      `💧 ความชื้นในดิน: <b>${project.latestTelemetry.soilMoisture}%</b> (เหมาะสม ${project.cropProfile?.optimalMoistureMin}–${project.cropProfile?.optimalMoistureMax}%)`,
      `🌡️ อุณหภูมิ (LM73): <b>${project.latestTelemetry.temperatureC}°C</b>`,
      `☀️ ความเข้มแสง (LDR): <b>${project.latestTelemetry.lightLux} Lux</b>`,
      `🚰 โซลินอยด์วาล์ว (${project.valvePin}): <b>${project.valveStatus === 'ON' ? 'กำลังเปิดรดน้ำ 💦' : 'ปิดอยู่'}</b>`,
      `⚙️ โหมด: <b>${project.controlMode}</b> (<${project.autoMoistureMin}% เปิด / ≥${project.autoMoistureMax}% ปิด)`,
    ].join('\n');
  } else {
    replyText = [
      `🤖 <b>KRUPOCK KidBright Smart Farm Bot</b>`,
      `แปลง: <b>${project.projectName}</b>`,
      '',
      'คำสั่งที่รองรับ:',
      '• <code>/status</code> — ดูค่าความชื้น อุณหภูมิ แสง และอายุพืช',
      '• <code>/on</code> หรือ <code>/on 5</code> — เปิดโซลินอยด์วาล์วรดน้ำ (ระบุนาทีได้)',
      '• <code>/off</code> — ปิดวาล์วน้ำทันที',
      '• <code>/auto</code> / <code>/manual</code> — สลับโหมดควบคุม',
      '• <code>/ai</code> — วิเคราะห์สภาพแปลงย้อนหลัง 7 วันด้วย Gemini AI',
    ].join('\n');
  }

  let telegramDelivered = false;
  if (options?.sendLiveReply && project.telegramConfig?.botToken) {
    const targetChat = options.overrideChatId || project.telegramConfig.chatId;
    if (targetChat) {
      const sent = await sendTelegramMessage(
        project.telegramConfig.botToken,
        targetChat,
        replyText,
        buildTelegramControlKeyboard()
      );
      telegramDelivered = sent.ok;
    }
  }

  return {
    ok: true,
    command: text || '/help',
    replyText,
    mqttResult,
    telegramDelivered,
  };
}

// ============================================================================
// 1. AUTHENTICATED DASHBOARD ENDPOINTS (ครูและนักเรียนในระบบ KRUPOCK.COM)
// ============================================================================
iotFarmRouter.get('/projects', authenticateJwt, (_req, res) => {
  const db = getDb();
  let changed = false;
  for (const p of db.iotFarmProjects || []) {
    if (checkValveExpiry(p)) changed = true;
    if (hydrateProjectHybridConfig(p)) changed = true;
  }
  if (changed) saveDb(db);

  res.json({
    ok: true,
    projects: db.iotFarmProjects || [],
    telemetry: db.iotTelemetryPoints || [],
    logs: db.iotWateringLogs || [],
    cropPresets: CROP_PRESET_PROFILES,
  });
});

iotFarmRouter.post('/projects', authenticateJwt, (req: AuthenticatedRequest, res) => {
  if (req.authUser?.role === 'VIEWER_STUDENT') {
    res.status(403).json({ ok: false, error: 'บัญชีนักเรียนสามารถดูผลและสั่งเปิด-ปิดรดน้ำเท่านั้น ไม่สามารถสร้างโครงงานใหม่ได้' });
    return;
  }
  const b = req.body || {};
  const projectName = String(b.projectName || '').trim();
  const cropPreset = findCropPreset(String(b.cropPresetKey || b.cropType || 'ผักบุ้งจีน'));
  const cropType = String(b.cropType || cropPreset.nameTh).trim();
  if (!projectName) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อโปรเจกต์/แปลงผัก' });
    return;
  }
  const db = getDb();
  const nowIso = new Date().toISOString();
  const seq = (db.iotFarmProjects?.length || 0) + 1;
  const randomSlug = Math.random().toString(36).slice(2, 6);
  const shareCode = `hadket-m3-g${seq}-${randomSlug}`;
  const defaultCrop = buildDefaultCropProfile(cropType);
  if (typeof b.plantedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.plantedDate)) {
    defaultCrop.plantedDate = b.plantedDate;
  }

  const project: IotFarmProjectEntity = {
    id: `iot-m3-${Date.now().toString(36)}`,
    shareCode,
    deviceKey: `KB-HADKET-M3-${String(seq).padStart(3, '0')}-${randomSlug.toUpperCase()}`,
    projectName,
    cropType,
    gradeLevel: String(b.gradeLevel || 'ม.3'),
    studentTeam: String(b.studentTeam || 'นักเรียนชั้น ม.3 โรงเรียนบ้านหาดเค็ด'),
    advisorName: String(b.advisorName || req.authUser?.fullName || 'นายปิยะพันธุ์ ขันไร่'),
    boardModel: String(b.boardModel || 'KidBright32 V1.5 (ESP32 Wi-Fi)'),
    valvePin: b.valvePin === 'OUT2' || b.valvePin === 'USB' ? b.valvePin : 'OUT1',
    protocolMode: 'HYBRID',
    mqttBrokerUrl: 'wss://broker.hivemq.com:8884/mqtt',
    mqttTopic: `krupock/${shareCode}/farm/control`,
    mqttConfig: buildDefaultMqttConfig({ shareCode, mqttBrokerUrl: '', mqttTopic: '' }),
    telegramConfig: buildDefaultTelegramConfig(`g${seq}`),
    cropProfile: defaultCrop,
    lastTelemetryLoggedAt: nowIso,
    lastAiAdvice: null,
    valveStatus: 'OFF',
    controlMode: 'AUTO',
    autoMoistureMin: Number(b.autoMoistureMin || defaultCrop.optimalMoistureMin),
    autoMoistureMax: Number(b.autoMoistureMax || defaultCrop.optimalMoistureMax),
    defaultDurationSec: Number(b.defaultDurationSec || 180),
    valveExpiresAt: null,
    schedules: [
      { id: `sch-${Date.now()}-1`, label: 'รดน้ำรอบเช้า', time: '07:00', durationSec: 180, enabled: true },
      { id: `sch-${Date.now()}-2`, label: 'รดน้ำรอบเย็น', time: '16:30', durationSec: 180, enabled: true },
    ],
    latestTelemetry: {
      soilMoisture: 58,
      temperatureC: 29.0,
      lightLux: 620,
      waterFlowLitersToday: 0,
      wifiRssi: -58,
      boardOnline: true,
      lastSeenAt: nowIso,
    },
    faceplate: {
      appTitle: String(b.appTitle || projectName.slice(0, 28)),
      subtitle: `ควบคุมโซลินอยด์วาล์ว KidBright · ${cropType}`,
      themeColor: b.themeColor || 'emerald',
      cropEmoji: String(b.cropEmoji || cropPreset.emoji || '🌱'),
      buttonLabelOn: 'เปิดโซลินอยด์รดน้ำผัก',
      buttonLabelOff: 'ปิดวาล์วน้ำทันที',
      showSoilGauge: true,
      showTempLight: true,
      showQuickTimers: true,
      showAutoToggle: true,
      requirePin: false,
      pinCode: '1234',
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.iotFarmProjects = [project, ...(db.iotFarmProjects || [])];
  saveDb(db);

  logAudit(
    req.authUser!,
    'CREATE',
    'INNOVATION_IOT',
    'IotFarmProject',
    `สร้างโครงงานรดน้ำผัก IoT KidBright ใหม่: ${project.projectName}`,
    project.id
  );

  res.status(201).json({ ok: true, project });
});

iotFarmRouter.put('/projects/:id', authenticateJwt, (req: AuthenticatedRequest, res) => {
  if (req.authUser?.role === 'VIEWER_STUDENT') {
    res.status(403).json({ ok: false, error: 'บัญชีนักเรียนไม่สามารถแก้ไขการตั้งค่าระบบหรือ Broker ได้' });
    return;
  }
  const db = getDb();
  const list = db.iotFarmProjects || [];
  const idx = list.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT ที่ระบุ' });
    return;
  }
  const prev = list[idx];
  hydrateProjectHybridConfig(prev);
  const b = req.body || {};

  const nextMqtt = b.mqttConfig
    ? {
        ...prev.mqttConfig!,
        ...b.mqttConfig,
        tcpPort: Number(b.mqttConfig.tcpPort ?? prev.mqttConfig!.tcpPort) || 1883,
        dbLogIntervalMin: Math.max(
          1,
          Math.min(60, Number(b.mqttConfig.dbLogIntervalMin ?? prev.mqttConfig!.dbLogIntervalMin) || 10)
        ),
      }
    : prev.mqttConfig!;

  const nextTelegram = b.telegramConfig
    ? {
        ...prev.telegramConfig!,
        ...b.telegramConfig,
        alertCooldownMin: Math.max(
          1,
          Math.min(180, Number(b.telegramConfig.alertCooldownMin ?? prev.telegramConfig!.alertCooldownMin) || 15)
        ),
      }
    : prev.telegramConfig!;

  const nextCrop = b.cropProfile
    ? {
        ...prev.cropProfile!,
        ...b.cropProfile,
        harvestDays: Math.max(5, Number(b.cropProfile.harvestDays ?? prev.cropProfile!.harvestDays) || 30),
        optimalMoistureMin: Number(b.cropProfile.optimalMoistureMin ?? prev.cropProfile!.optimalMoistureMin),
        optimalMoistureMax: Number(b.cropProfile.optimalMoistureMax ?? prev.cropProfile!.optimalMoistureMax),
        optimalTempMin: Number(b.cropProfile.optimalTempMin ?? prev.cropProfile!.optimalTempMin),
        optimalTempMax: Number(b.cropProfile.optimalTempMax ?? prev.cropProfile!.optimalTempMax),
        optimalLightMin: Number(b.cropProfile.optimalLightMin ?? prev.cropProfile!.optimalLightMin),
        optimalLightMax: Number(b.cropProfile.optimalLightMax ?? prev.cropProfile!.optimalLightMax),
        plotAreaSqm: Number(b.cropProfile.plotAreaSqm ?? prev.cropProfile!.plotAreaSqm) || 4,
      }
    : prev.cropProfile!;

  const updated: IotFarmProjectEntity = {
    ...prev,
    projectName: b.projectName !== undefined ? String(b.projectName) : prev.projectName,
    cropType:
      b.cropType !== undefined
        ? String(b.cropType)
        : b.cropProfile?.cropName
        ? String(b.cropProfile.cropName)
        : prev.cropType,
    studentTeam: b.studentTeam !== undefined ? String(b.studentTeam) : prev.studentTeam,
    valvePin: b.valvePin || prev.valvePin,
    protocolMode: b.protocolMode || prev.protocolMode,
    mqttBrokerUrl: nextMqtt.wsUrl || (b.mqttBrokerUrl !== undefined ? String(b.mqttBrokerUrl) : prev.mqttBrokerUrl),
    mqttTopic: nextMqtt.controlTopic || (b.mqttTopic !== undefined ? String(b.mqttTopic) : prev.mqttTopic),
    mqttConfig: nextMqtt,
    telegramConfig: nextTelegram,
    cropProfile: nextCrop,
    controlMode: b.controlMode || prev.controlMode,
    autoMoistureMin: b.autoMoistureMin !== undefined ? Number(b.autoMoistureMin) : prev.autoMoistureMin,
    autoMoistureMax: b.autoMoistureMax !== undefined ? Number(b.autoMoistureMax) : prev.autoMoistureMax,
    defaultDurationSec:
      b.defaultDurationSec !== undefined ? Number(b.defaultDurationSec) : prev.defaultDurationSec,
    schedules: Array.isArray(b.schedules) ? b.schedules : prev.schedules,
    faceplate: b.faceplate ? { ...prev.faceplate, ...b.faceplate } : prev.faceplate,
    updatedAt: new Date().toISOString(),
  };

  list[idx] = updated;
  db.iotFarmProjects = list;
  saveDb(db);
  res.json({ ok: true, project: updated });
});

iotFarmRouter.delete('/projects/:id', authenticateJwt, (req: AuthenticatedRequest, res) => {
  if (req.authUser?.role === 'VIEWER_STUDENT') {
    res.status(403).json({ ok: false, error: 'บัญชีนักเรียนไม่สามารถลบโปรเจกต์ได้' });
    return;
  }
  const db = getDb();
  db.iotFarmProjects = (db.iotFarmProjects || []).filter((p) => p.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});

iotFarmRouter.post('/projects/:id/command', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const b = req.body || {};
  const nowIso = new Date().toISOString();
  const cmdSource = b.source === 'MQTT_REALTIME' ? 'MQTT_REALTIME' : 'WEB_DASHBOARD';

  if (b.controlMode === 'AUTO' || b.controlMode === 'MANUAL') {
    project.controlMode = b.controlMode;
  }
  const durationSec = Number(b.durationSec || project.defaultDurationSec || 180);
  if (b.valveStatus === 'ON' || b.valveStatus === 'OFF') {
    project.valveStatus = b.valveStatus;
    if (b.valveStatus === 'ON') {
      project.valveExpiresAt = new Date(Date.now() + durationSec * 1000).toISOString();
      project.latestTelemetry.waterFlowLitersToday = Number(
        (project.latestTelemetry.waterFlowLitersToday + Number((durationSec / 60) * 0.9)).toFixed(2)
      );
    } else {
      project.valveExpiresAt = null;
    }

    const logEntry: IotWateringLogEntity = {
      id: `wlog-${Date.now().toString(36)}`,
      projectId: project.id,
      action: b.valveStatus === 'ON' ? 'VALVE_ON' : 'VALVE_OFF',
      source: cmdSource,
      actorName: req.authUser?.fullName || 'ครูผู้ดูแลระบบ',
      durationSec: b.valveStatus === 'ON' ? durationSec : 0,
      soilMoistureAtTime: project.latestTelemetry.soilMoisture,
      notes:
        b.valveStatus === 'ON'
          ? `สั่งเปิดโซลินอยด์วาล์ว (${project.valvePin}) นาน ${Math.round(durationSec / 60)} นาที (${cmdSource === 'MQTT_REALTIME' ? 'MQTT WSS + DB' : 'แดชบอร์ด'})`
          : `สั่งปิดโซลินอยด์วาล์ว (${project.valvePin}) (${cmdSource === 'MQTT_REALTIME' ? 'MQTT WSS + DB' : 'แดชบอร์ด'})`,
      createdAt: nowIso,
    };
    db.iotWateringLogs = [logEntry, ...(db.iotWateringLogs || [])].slice(0, 150);

    // Also notify Telegram if notifyOnValveChange is enabled (awaited for Vercel Serverless)
    const tg = project.telegramConfig;
    if (tg?.enabled && tg.notifyOnValveChange && tg.botToken && tg.chatId) {
      await sendTelegramMessage(
        tg.botToken,
        tg.chatId,
        `${b.valveStatus === 'ON' ? '💧 เปิดรดน้ำ' : '🛑 ปิดวาล์ว'} · <b>${project.projectName}</b> (${project.valvePin})\nโดย ${req.authUser?.fullName || 'ผู้ดูแลระบบ'} · ความชื้น ${project.latestTelemetry.soilMoisture}%`
      ).catch(() => {});
    }
  }

  project.updatedAt = nowIso;
  saveDb(db);

  // Optionally push server-side MQTT control message if browser didn't already publish directly
  let mqttResult: { ok: boolean; topic: string; broker: string; error?: string } | null = null;
  if (b.skipServerMqttPublish !== true && project.mqttConfig?.autoPublishFromServer) {
    mqttResult = await publishMqttControlCommand(
      project,
      buildValvePinPayload(project, durationSec, cmdSource)
    );
  }

  res.json({ ok: true, project, mqttResult });
});

iotFarmRouter.post('/projects/:id/simulate', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  const b = req.body || {};
  const moisture =
    b.soilMoisture !== undefined
      ? Number(b.soilMoisture)
      : Math.max(20, Math.min(90, Math.round(35 + Math.random() * 45)));
  const tempC =
    b.temperatureC !== undefined
      ? Number(b.temperatureC)
      : Number((26 + Math.random() * 7).toFixed(1));
  const lightLux =
    b.lightLux !== undefined ? Number(b.lightLux) : Math.round(350 + Math.random() * 550);

  const evalResult = await pushTelemetryAndEvaluate(
    project,
    moisture,
    tempC,
    lightLux,
    -54,
    'KIDBRIGHT_AUTO',
    { forceLog: true }
  );
  res.json({ ok: true, project, evalResult });
});

// ============================================================================
// 1B. 7-DAY GROWTH ANALYTICS, SUPABASE TELEMETRY TABLE & GEMINI AI ADVISOR
// ============================================================================
iotFarmRouter.get('/projects/:id/history', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const days = Math.max(1, Math.min(30, Number(req.query.days) || 7));

  const localPts = (db.iotTelemetryPoints || []).filter((t) => t.projectId === project.id);
  const supaRows = await fetchIotTelemetryLogsFromSupabase(project.id, days, 400);

  // Merge Supabase rows + local telemetry points (deduped by id)
  const mergedMap = new Map<string, IotTelemetryPointEntity>();
  for (const pt of localPts) {
    mergedMap.set(pt.id, pt);
  }
  for (const r of supaRows) {
    const d = new Date(r.recorded_at);
    const ict = new Date(d.getTime() + 7 * 3600_000);
    const label = `${String(ict.getUTCHours()).padStart(2, '0')}:${String(ict.getUTCMinutes()).padStart(2, '0')}`;
    mergedMap.set(r.id, {
      id: r.id,
      projectId: r.project_id,
      recordedAt: r.recorded_at,
      timeLabel: label,
      soilMoisture: Number(r.soil_moisture),
      temperatureC: Number(r.temperature_c),
      lightLux: Number(r.light_lux),
      valveStatus: r.valve_status === 'ON' ? 'ON' : 'OFF',
      waterLiters: Number(r.water_liters || 0),
      source: r.source || 'SUPABASE_LOG',
    });
  }

  const mergedPts = Array.from(mergedMap.values()).sort((a, b) =>
    a.recordedAt.localeCompare(b.recordedAt)
  );
  const logs = (db.iotWateringLogs || []).filter((l) => l.projectId === project.id);
  const cropStage = computeCropAgeAndStage(project.cropProfile!, project.latestTelemetry);
  const analytics = buildSevenDayGrowthAnalytics(project, mergedPts, logs);

  res.json({
    ok: true,
    days,
    supabaseRowsCount: supaRows.length,
    cropStage,
    analytics,
    recentDbRows: [...mergedPts].reverse().slice(0, 30),
  });
});

iotFarmRouter.post('/projects/:id/ai-analyze', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);

  const localPts = (db.iotTelemetryPoints || []).filter((t) => t.projectId === project.id);
  const supaRows = await fetchIotTelemetryLogsFromSupabase(project.id, 7, 400);
  const mergedMap = new Map<string, IotTelemetryPointEntity>(localPts.map((p) => [p.id, p]));
  for (const r of supaRows) {
    const d = new Date(new Date(r.recorded_at).getTime() + 7 * 3600_000);
    mergedMap.set(r.id, {
      id: r.id,
      projectId: r.project_id,
      recordedAt: r.recorded_at,
      timeLabel: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`,
      soilMoisture: Number(r.soil_moisture),
      temperatureC: Number(r.temperature_c),
      lightLux: Number(r.light_lux),
      valveStatus: r.valve_status === 'ON' ? 'ON' : 'OFF',
      source: r.source,
    });
  }
  const mergedPts = Array.from(mergedMap.values()).sort((a, b) =>
    a.recordedAt.localeCompare(b.recordedAt)
  );
  const logs = (db.iotWateringLogs || []).filter((l) => l.projectId === project.id);
  const cropStage = computeCropAgeAndStage(project.cropProfile!, project.latestTelemetry);
  const analytics = buildSevenDayGrowthAnalytics(project, mergedPts, logs);
  const advice = await runGeminiCropGrowthAnalysis(db, project, analytics, cropStage);

  project.lastAiAdvice = advice;
  project.updatedAt = new Date().toISOString();
  saveDb(db);

  res.json({ ok: true, advice, analytics, cropStage });
});

// ============================================================================
// 1C-0. LIVE MQTT BROKER, TCP PORT & DOWNLINK TOPIC DIAGNOSTICS
// ============================================================================
iotFarmRouter.post('/projects/:id/mqtt/test-connection', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const b = req.body || {};
  const effectiveCfg = {
    ...project.mqttConfig!,
    ...(b.mqttConfig || {}),
    tcpPort: Number(b.mqttConfig?.tcpPort ?? project.mqttConfig!.tcpPort) || 1883,
  };
  const report = await testMqttBrokerConnection(effectiveCfg);
  res.json({ ok: true, report });
});

iotFarmRouter.post('/projects/:id/mqtt/benchmark-brokers', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  const results = await benchmarkAlternativeBrokers(project.shareCode);
  res.json({ ok: true, results });
});

// ============================================================================
// 1C. TELEGRAM BOT SETUP, LIVE WEBHOOK HEALTH, AUTORUN & COMMAND SIMULATOR
// ============================================================================
iotFarmRouter.post('/projects/:id/telegram/setup-webhook', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const b = req.body || {};
  const token = String(b.botToken || project.telegramConfig?.botToken || '').trim();
  const chatId = String(b.chatId || project.telegramConfig?.chatId || '').trim();
  if (token) project.telegramConfig!.botToken = token;
  if (chatId) project.telegramConfig!.chatId = chatId;

  const publicOrigin = resolveCanonicalApiOrigin(
    b.publicBaseUrl || `${req.protocol}://${req.get('host') || 'www.krupock.com'}`
  );
  const webhookUrl = `${publicOrigin}/api/iot-farm/telegram/webhook/${project.id}/${project.telegramConfig!.webhookSecret}`;

  const result = await registerTelegramWebhook(token, webhookUrl);
  if (result.ok) {
    project.telegramConfig!.enabled = true;
    project.telegramConfig!.botUsername = result.botUsername || project.telegramConfig!.botUsername;
    project.telegramConfig!.webhookRegisteredAt = new Date().toISOString();
    saveDb(db);
  }

  res.status(result.ok ? 200 : 400).json({
    ok: result.ok,
    webhookUrl,
    botUsername: result.botUsername || '',
    description: result.description || '',
    error: result.error,
    project,
  });
});

iotFarmRouter.post('/projects/:id/telegram/status', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const b = req.body || {};
  const token = String(b.botToken || project.telegramConfig?.botToken || '').trim();
  const publicOrigin = resolveCanonicalApiOrigin(
    b.publicBaseUrl || `${req.protocol}://${req.get('host') || 'www.krupock.com'}`
  );
  const expectedWebhookUrl = `${publicOrigin}/api/iot-farm/telegram/webhook/${project.id}/${project.telegramConfig!.webhookSecret}`;
  const status = await getTelegramBotWebhookStatus(token, expectedWebhookUrl);
  res.json({
    ok: true,
    status,
    autorunSchedule: {
      cron: '*/15 * * * *',
      timezone: 'Asia/Bangkok',
      functionPath: 'api/jobs/iot-farm-autorun',
      lastAutorunAt: project.telegramConfig?.lastAutorunAt || null,
      lastAutorunSummary: project.telegramConfig?.lastAutorunSummary || null,
    },
  });
});

iotFarmRouter.post('/projects/:id/telegram/autorun-check', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const actions: string[] = [];
  const nowIso = new Date().toISOString();

  // 1) Check valve expiry auto-shutoff
  if (checkValveExpiry(project)) {
    actions.push('ตรวจพบวาล์วครบเวลาที่ตั้งไว้ → ปิดวาล์วอัตโนมัติ (OFF)');
    if (project.mqttConfig?.autoPublishFromServer) {
      const pub = await publishMqttControlCommand(
        project,
        buildValvePinPayload(project, 0, 'AUTORUN_SHUTOFF')
      );
      actions.push(`ส่งคำสั่งปิดวาล์วไปยัง MQTT (${pub.topic}): ${pub.ok ? 'สำเร็จ' : pub.error}`);
    }
  } else {
    actions.push(`สถานะโซลินอยด์ปกติ (${project.valveStatus}) · โหมด ${project.controlMode}`);
  }

  // 2) Verify Telegram Webhook + auto-heal if apex krupock.com redirect detected
  const tg = project.telegramConfig!;
  const publicOrigin = resolveCanonicalApiOrigin(
    req.body?.publicBaseUrl || `${req.protocol}://${req.get('host') || 'www.krupock.com'}`
  );
  const expectedWebhookUrl = `${publicOrigin}/api/iot-farm/telegram/webhook/${project.id}/${tg.webhookSecret}`;

  let webhookStatus = null;
  if (tg.botToken) {
    webhookStatus = await getTelegramBotWebhookStatus(tg.botToken, expectedWebhookUrl);
    if (webhookStatus.ok && (webhookStatus.hasApexRedirectIssue || !webhookStatus.registeredWebhookUrl)) {
      const healed = await registerTelegramWebhook(tg.botToken, expectedWebhookUrl);
      if (healed.ok) {
        tg.webhookRegisteredAt = nowIso;
        tg.botUsername = healed.botUsername || tg.botUsername;
        actions.push(`ซ่อมแซม Telegram Webhook อัตโนมัติเป็น ${expectedWebhookUrl} สำเร็จ`);
        webhookStatus = await getTelegramBotWebhookStatus(tg.botToken, expectedWebhookUrl);
      } else {
        actions.push(`ลงทะเบียน Webhook อัตโนมัติไม่สำเร็จ: ${healed.error}`);
      }
    } else if (webhookStatus.ok) {
      actions.push(
        `Telegram Bot @${webhookStatus.botUsername} ออนไลน์ (Webhook ตรงเป้าหมาย${webhookStatus.lastErrorMessage ? ' · มี error เดิม: ' + webhookStatus.lastErrorMessage : ' · 0 errors'})`
      );
    } else {
      actions.push(`ตรวจ Telegram Bot ไม่ผ่าน: ${webhookStatus.error}`);
    }
  } else {
    actions.push('ยังไม่ได้ใส่ Bot Token จึงข้ามการตรวจ Telegram API (พร้อมใช้งานทันทีเมื่อใส่ Token จาก @BotFather)');
  }

  tg.lastAutorunAt = nowIso;
  tg.lastAutorunSummary = actions.join(' | ');
  saveDb(db);

  res.json({
    ok: true,
    checkedAt: nowIso,
    actions,
    webhookStatus,
    project,
  });
});

iotFarmRouter.post('/projects/:id/telegram/test-alert', authenticateJwt, async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const b = req.body || {};
  const token = String(b.botToken || project.telegramConfig?.botToken || '').trim();
  const chatId = String(b.chatId || project.telegramConfig?.chatId || '').trim();
  const stage = computeCropAgeAndStage(project.cropProfile!, project.latestTelemetry);

  const sampleText = [
    `🌱 <b>ทดสอบแจ้งเตือน KRUPOCK KidBright IoT</b>`,
    `แปลง: <b>${project.projectName}</b>`,
    `🌿 พืช: ${project.cropProfile?.cropName} (อายุ ${stage.ageDays} วัน · สัปดาห์ที่ ${stage.currentWeek})`,
    `💧 ความชื้นดิน: <b>${project.latestTelemetry.soilMoisture}%</b> · 🌡️ ${project.latestTelemetry.temperatureC}°C · ☀️ ${project.latestTelemetry.lightLux} Lux`,
    `🚰 สถานะวาล์ว (${project.valvePin}): <b>${project.valveStatus}</b>`,
  ].join('\n');

  if (!token || !chatId) {
    res.json({
      ok: true,
      mode: 'PREVIEW_ONLY',
      message: 'ยังไม่ได้กรอก Bot Token / Chat ID จึงแสดงตัวอย่างข้อความแจ้งเตือน (พร้อมส่งจริงทันทีเมื่อใส่ Token)',
      previewText: sampleText,
    });
    return;
  }

  const sent = await sendTelegramMessage(token, chatId, sampleText, buildTelegramControlKeyboard());
  res.status(sent.ok ? 200 : 400).json({
    ok: sent.ok,
    mode: 'LIVE_TELEGRAM',
    messageId: sent.messageId,
    error: sent.error,
    previewText: sampleText,
  });
});

iotFarmRouter.post('/projects/:id/telegram/simulate-command', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  const command = String(req.body?.command || '/status').trim();
  const sendLive = Boolean(req.body?.sendLiveReply);
  const result = await executeTelegramBotCommand(
    project,
    command,
    req.authUser?.fullName || 'ครูผู้ดูแลระบบ',
    { sendLiveReply: sendLive }
  );
  res.json({ ...result, project });
});

// ============================================================================
// 1D. PUBLIC TELEGRAM WEBHOOK RECEIVER (Telegram Bot API -> DB -> MQTT -> KidBright)
// ============================================================================
iotFarmRouter.post('/telegram/webhook/:projectId/:secret', async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.projectId);
  if (!project) {
    res.status(404).json({ ok: false, error: 'PROJECT_NOT_FOUND' });
    return;
  }
  hydrateProjectHybridConfig(project);
  if (project.telegramConfig?.webhookSecret !== req.params.secret) {
    res.status(403).json({ ok: false, error: 'INVALID_WEBHOOK_SECRET' });
    return;
  }

  const update = req.body || {};
  const cb = update.callback_query;
  const msg = update.message || update.edited_message;
  const rawText = String(cb?.data || msg?.text || '').trim();
  const chatId = String(cb?.message?.chat?.id || msg?.chat?.id || project.telegramConfig?.chatId || '');
  const sender =
    [cb?.from?.first_name || msg?.from?.first_name, cb?.from?.last_name || msg?.from?.last_name]
      .filter(Boolean)
      .join(' ') ||
    cb?.from?.username ||
    msg?.from?.username ||
    'Telegram User';

  // Auto-learn Chat ID on first /start if chatId was blank
  if (chatId && !project.telegramConfig?.chatId) {
    project.telegramConfig!.chatId = chatId;
    saveDb(db);
  }

  if (cb?.id && project.telegramConfig?.botToken) {
    await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(project.telegramConfig.botToken)}/answerCallbackQuery`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callback_query_id: cb.id, text: 'กำลังส่งคำสั่งไปยัง KidBright...' }),
        signal: AbortSignal.timeout(4000),
      }
    ).catch(() => {});
  }

  if (rawText) {
    await executeTelegramBotCommand(project, rawText, sender, {
      sendLiveReply: true,
      overrideChatId: chatId,
    });
  }

  res.json({ ok: true });
});

// ============================================================================
// 2. PUBLIC SMART FARM SHOWCASE DASHBOARD (ดูผลเรียลไทม์ วิเคราะห์ 7 วัน ไม่ต้องล็อกอิน)
//    & PUBLIC MOBILE QR APP ENDPOINTS
// ============================================================================
iotFarmRouter.get('/public-overview', async (_req, res) => {
  const db = getDb();
  let changed = false;
  for (const p of db.iotFarmProjects || []) {
    if (checkValveExpiry(p)) changed = true;
    if (hydrateProjectHybridConfig(p)) changed = true;
  }
  if (changed) saveDb(db);

  const projects = await Promise.all(
    (db.iotFarmProjects || []).map(async (project) => {
      const localPts = (db.iotTelemetryPoints || []).filter((t) => t.projectId === project.id);
      const supaRows = await fetchIotTelemetryLogsFromSupabase(project.id, 7, 300);
      const mergedMap = new Map<string, IotTelemetryPointEntity>(localPts.map((pt) => [pt.id, pt]));
      for (const r of supaRows) {
        const d = new Date(new Date(r.recorded_at).getTime() + 7 * 3600_000);
        mergedMap.set(r.id, {
          id: r.id,
          projectId: r.project_id,
          recordedAt: r.recorded_at,
          timeLabel: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`,
          soilMoisture: Number(r.soil_moisture),
          temperatureC: Number(r.temperature_c),
          lightLux: Number(r.light_lux),
          valveStatus: r.valve_status === 'ON' ? 'ON' : 'OFF',
          waterLiters: Number(r.water_liters || 0),
          source: r.source || 'SUPABASE_LOG',
        });
      }
      const mergedPts = Array.from(mergedMap.values()).sort((a, b) =>
        a.recordedAt.localeCompare(b.recordedAt)
      );
      const logs = (db.iotWateringLogs || [])
        .filter((l) => l.projectId === project.id)
        .slice(0, 12);

      const cropStage = computeCropAgeAndStage(project.cropProfile!, project.latestTelemetry);
      const analytics = buildSevenDayGrowthAnalytics(project, mergedPts, logs);

      // Safe public MQTT config (ONLY expose public WSS listener when no private password is set)
      const isPublicWss =
        Boolean(project.mqttConfig?.wsUrl) &&
        !project.mqttConfig?.password &&
        (project.mqttConfig?.provider === 'HIVEMQ_PUBLIC' ||
          project.mqttConfig?.provider === 'EMQX_PUBLIC' ||
          !project.mqttConfig?.username);

      return {
        id: project.id,
        shareCode: project.shareCode,
        projectName: project.projectName,
        cropType: project.cropType,
        gradeLevel: project.gradeLevel,
        studentTeam: project.studentTeam,
        advisorName: project.advisorName,
        boardModel: project.boardModel,
        valvePin: project.valvePin,
        protocolMode: project.protocolMode,
        valveStatus: project.valveStatus,
        controlMode: project.controlMode,
        autoMoistureMin: project.autoMoistureMin,
        autoMoistureMax: project.autoMoistureMax,
        defaultDurationSec: project.defaultDurationSec,
        valveExpiresAt: project.valveExpiresAt,
        dbLogIntervalMin: project.mqttConfig?.dbLogIntervalMin || 10,
        telegramActive: Boolean(project.telegramConfig?.enabled),
        latestTelemetry: project.latestTelemetry,
        cropProfile: project.cropProfile,
        cropStage,
        analytics,
        lastAiAdvice: project.lastAiAdvice || null,
        faceplate: {
          ...project.faceplate,
          pinCode: undefined,
        },
        publicMqtt: isPublicWss
          ? {
              provider: project.mqttConfig!.provider,
              wsUrl: project.mqttConfig!.wsUrl,
              tcpHost: project.mqttConfig!.tcpHost,
              tcpPort: project.mqttConfig!.tcpPort,
              clientIdPrefix: project.mqttConfig!.clientIdPrefix,
              sensorTopic: project.mqttConfig!.sensorTopic,
              controlTopic: project.mqttConfig!.controlTopic,
              simpleControlTopic:
                project.mqttConfig!.simpleControlTopic || `${project.mqttConfig!.controlTopic}/cmd`,
              controlPayloadFormat: project.mqttConfig!.controlPayloadFormat || 'JSON_AND_CMD',
              autoConnectWs: project.mqttConfig!.autoConnectWs !== false,
            }
          : null,
        recentTelemetry: mergedPts.slice(-18),
        recentLogs: logs,
        updatedAt: project.updatedAt,
      };
    })
  );

  res.json({
    ok: true,
    schoolName: db.settings?.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    projects,
  });
});

iotFarmRouter.get('/public/:shareCode', (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.shareCode === req.params.shareCode);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบแอปควบคุมแปลงผักตาม QR Code นี้' });
    return;
  }
  const changed = checkValveExpiry(project) || hydrateProjectHybridConfig(project);
  if (changed) saveDb(db);

  const recentLogs = (db.iotWateringLogs || [])
    .filter((l) => l.projectId === project.id)
    .slice(0, 8);
  const cropStage = computeCropAgeAndStage(project.cropProfile!, project.latestTelemetry);

  res.json({
    ok: true,
    project: {
      id: project.id,
      shareCode: project.shareCode,
      projectName: project.projectName,
      cropType: project.cropType,
      gradeLevel: project.gradeLevel,
      studentTeam: project.studentTeam,
      valvePin: project.valvePin,
      valveStatus: project.valveStatus,
      controlMode: project.controlMode,
      autoMoistureMin: project.autoMoistureMin,
      autoMoistureMax: project.autoMoistureMax,
      defaultDurationSec: project.defaultDurationSec,
      valveExpiresAt: project.valveExpiresAt,
      latestTelemetry: project.latestTelemetry,
      cropStage,
      faceplate: {
        ...project.faceplate,
        pinCode: undefined,
      },
      updatedAt: project.updatedAt,
    },
    recentLogs,
  });
});

iotFarmRouter.post('/public/:shareCode/command', async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.shareCode === req.params.shareCode);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบแอปควบคุมแปลงผัก' });
    return;
  }
  hydrateProjectHybridConfig(project);
  const b = req.body || {};
  if (project.faceplate.requirePin && String(b.pin || '') !== project.faceplate.pinCode) {
    res.status(403).json({ ok: false, error: 'รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่' });
    return;
  }

  const nowIso = new Date().toISOString();
  const actorName = String(b.actorName || 'นักเรียน ม.3 (แอปมือถือ QR)').trim();
  const durationSec = Number(b.durationSec || project.defaultDurationSec || 180);

  if (b.controlMode === 'AUTO' || b.controlMode === 'MANUAL') {
    project.controlMode = b.controlMode;
  }
  if (b.valveStatus === 'ON' || b.valveStatus === 'OFF') {
    project.valveStatus = b.valveStatus;
    if (b.valveStatus === 'ON') {
      project.valveExpiresAt = new Date(Date.now() + durationSec * 1000).toISOString();
      project.latestTelemetry.waterFlowLitersToday = Number(
        (project.latestTelemetry.waterFlowLitersToday + Number((durationSec / 60) * 0.9)).toFixed(2)
      );
    } else {
      project.valveExpiresAt = null;
    }

    const logEntry: IotWateringLogEntity = {
      id: `wlog-${Date.now().toString(36)}`,
      projectId: project.id,
      action: b.valveStatus === 'ON' ? 'VALVE_ON' : 'VALVE_OFF',
      source: 'MOBILE_QR_APP',
      actorName,
      durationSec: b.valveStatus === 'ON' ? durationSec : 0,
      soilMoistureAtTime: project.latestTelemetry.soilMoisture,
      notes:
        b.valveStatus === 'ON'
          ? `สั่งเปิดโซลินอยด์วาล์ว (${project.valvePin}) นาน ${Math.round(durationSec / 60)} นาที จากแอปมือถือ QR`
          : `สั่งปิดโซลินอยด์วาล์ว (${project.valvePin}) จากแอปมือถือ QR`,
      createdAt: nowIso,
    };
    db.iotWateringLogs = [logEntry, ...(db.iotWateringLogs || [])].slice(0, 150);
  }

  project.updatedAt = nowIso;
  saveDb(db);

  if (project.mqttConfig?.autoPublishFromServer) {
    await publishMqttControlCommand(
      project,
      buildValvePinPayload(project, durationSec, 'MOBILE_QR_APP')
    ).catch(() => {});
  }

  res.json({
    ok: true,
    valveStatus: project.valveStatus,
    controlMode: project.controlMode,
    valveExpiresAt: project.valveExpiresAt,
  });
});

// ============================================================================
// 3. KIDBRIGHT (ESP32) HARDWARE REST POLLING & THROTTLED WEBHOOK LOGGING
// ============================================================================
iotFarmRouter.get('/device/:deviceKey/sync', async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.deviceKey === req.params.deviceKey);
  if (!project) {
    res.status(404).json({ ok: false, error: 'INVALID_DEVICE_KEY' });
    return;
  }
  checkValveExpiry(project);

  const qMoisture = req.query.moisture !== undefined ? Number(req.query.moisture) : null;
  const qTemp = req.query.temp !== undefined ? Number(req.query.temp) : null;
  const qLight = req.query.light !== undefined ? Number(req.query.light) : null;
  const qRssi = req.query.rssi !== undefined ? Number(req.query.rssi) : -58;
  const forceLog = req.query.forceLog === '1' || req.query.forceLog === 'true';

  let evalResult = null;
  if (qMoisture !== null && !Number.isNaN(qMoisture)) {
    evalResult = await pushTelemetryAndEvaluate(
      project,
      qMoisture,
      qTemp !== null && !Number.isNaN(qTemp) ? qTemp : project.latestTelemetry.temperatureC,
      qLight !== null && !Number.isNaN(qLight) ? qLight : project.latestTelemetry.lightLux,
      !Number.isNaN(qRssi) ? qRssi : -58,
      'WEBHOOK_API',
      { forceLog }
    );
  } else {
    project.latestTelemetry.boardOnline = true;
    project.latestTelemetry.lastSeenAt = new Date().toISOString();
    saveDb(db);
  }

  res.json({
    ok: true,
    deviceKey: project.deviceKey,
    ...buildValvePinPayload(project, project.defaultDurationSec, 'SYNC'),
    dbRowLogged: evalResult?.dbRowLogged ?? false,
    supabaseSynced: evalResult?.supabaseSynced ?? false,
    ts: Date.now(),
  });
});

/**
 * Throttled Telemetry & Event Webhook (POST JSON from KidBright ESP32 / MQTT Bridge / Browser WSS)
 * POST /api/iot-farm/device/:deviceKey/webhook
 */
iotFarmRouter.post('/device/:deviceKey/webhook', async (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.deviceKey === req.params.deviceKey);
  if (!project) {
    res.status(404).json({ ok: false, error: 'INVALID_DEVICE_KEY' });
    return;
  }
  const b = req.body || {};
  if (b.valve === 'ON' || b.valve === 'OFF') {
    project.valveStatus = b.valve;
    project.valveExpiresAt =
      b.valve === 'ON'
        ? new Date(Date.now() + Number(b.durationSec || project.defaultDurationSec) * 1000).toISOString()
        : null;
  }
  const moisture = b.soilMoisture !== undefined ? Number(b.soilMoisture) : project.latestTelemetry.soilMoisture;
  const tempC = b.temperatureC !== undefined ? Number(b.temperatureC) : project.latestTelemetry.temperatureC;
  const lightLux = b.lightLux !== undefined ? Number(b.lightLux) : project.latestTelemetry.lightLux;
  const source = b.source === 'MQTT_REALTIME' ? 'MQTT_REALTIME' : 'WEBHOOK_API';

  const evalResult = await pushTelemetryAndEvaluate(
    project,
    moisture,
    tempC,
    lightLux,
    Number(b.wifiRssi || -55),
    source,
    { forceLog: Boolean(b.forceLog) }
  );

  res.json({
    ok: true,
    ...buildValvePinPayload(project, project.defaultDurationSec, source),
    dbRowLogged: evalResult.dbRowLogged,
    supabaseSynced: evalResult.supabaseSynced,
    throttleSkipped: evalResult.throttleSkipped,
    telegramAlertSent: evalResult.telegramAlertSent,
    logIntervalMin: project.mqttConfig?.dbLogIntervalMin || 10,
  });
});
