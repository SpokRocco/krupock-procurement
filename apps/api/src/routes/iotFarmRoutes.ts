import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import { AuthenticatedRequest, authenticateJwt } from '../middleware/authRbac.js';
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
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function pushTelemetryAndEvaluate(
  project: IotFarmProjectEntity,
  moisture: number,
  tempC: number,
  lightLux: number,
  rssi: number,
  source: 'KIDBRIGHT_AUTO' | 'WEBHOOK_API'
) {
  const db = getDb();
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
      autoEventNote = `ความชื้น ${moisture}% ต่ำกว่าเกณฑ์ ${project.autoMoistureMin}% -> สั่งเปิดโซลินอยด์วาล์ว (${project.valvePin}) อัตโนมัติ`;
    } else if (moisture >= project.autoMoistureMax && project.valveStatus === 'ON') {
      project.valveStatus = 'OFF';
      project.valveExpiresAt = null;
      autoEventNote = `ความชื้น ${moisture}% ถึงเกณฑ์ ${project.autoMoistureMax}% -> ปิดโซลินอยด์วาล์วอัตโนมัติ`;
    }
  }

  project.updatedAt = nowIso;

  const point: IotTelemetryPointEntity = {
    id: `tel-${Date.now().toString(36)}`,
    projectId: project.id,
    recordedAt: nowIso,
    timeLabel: nowTimeLabel(),
    soilMoisture: project.latestTelemetry.soilMoisture,
    temperatureC: project.latestTelemetry.temperatureC,
    lightLux: project.latestTelemetry.lightLux,
    valveStatus: project.valveStatus,
  };
  db.iotTelemetryPoints = [...(db.iotTelemetryPoints || []), point].slice(-120);

  if (autoEventNote || prevValve !== project.valveStatus) {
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
    db.iotWateringLogs = [logEntry, ...(db.iotWateringLogs || [])].slice(0, 100);
  }

  saveDb(db);
}

// ============================================================================
// 1. AUTHENTICATED DASHBOARD ENDPOINTS (ครูและนักเรียนในระบบ KRUPOCK.COM)
// ============================================================================
iotFarmRouter.get('/projects', authenticateJwt, (_req, res) => {
  const db = getDb();
  let changed = false;
  for (const p of db.iotFarmProjects || []) {
    if (checkValveExpiry(p)) changed = true;
  }
  if (changed) saveDb(db);

  res.json({
    ok: true,
    projects: db.iotFarmProjects || [],
    telemetry: db.iotTelemetryPoints || [],
    logs: db.iotWateringLogs || [],
  });
});

iotFarmRouter.post('/projects', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  const projectName = String(b.projectName || '').trim();
  const cropType = String(b.cropType || 'ผักสวนครัว').trim();
  if (!projectName) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อโปรเจกต์/แปลงผัก' });
    return;
  }
  const db = getDb();
  const nowIso = new Date().toISOString();
  const seq = (db.iotFarmProjects?.length || 0) + 1;
  const randomSlug = Math.random().toString(36).slice(2, 6);
  const project: IotFarmProjectEntity = {
    id: `iot-m3-${Date.now().toString(36)}`,
    shareCode: `hadket-m3-g${seq}-${randomSlug}`,
    deviceKey: `KB-HADKET-M3-${String(seq).padStart(3, '0')}-${randomSlug.toUpperCase()}`,
    projectName,
    cropType,
    gradeLevel: String(b.gradeLevel || 'ม.3'),
    studentTeam: String(b.studentTeam || 'นักเรียนชั้น ม.3 โรงเรียนบ้านหาดเค็ด'),
    advisorName: String(b.advisorName || req.authUser?.fullName || 'นายปิยะพันธุ์ ขันไร่'),
    boardModel: String(b.boardModel || 'KidBright32 V1.5 (ESP32 Wi-Fi)'),
    valvePin: b.valvePin === 'OUT2' || b.valvePin === 'USB' ? b.valvePin : 'OUT1',
    protocolMode: 'HYBRID',
    mqttBrokerUrl: 'broker.hivemq.com:1883',
    mqttTopic: `krupock/hadket/m3/g${seq}/solenoid`,
    valveStatus: 'OFF',
    controlMode: 'AUTO',
    autoMoistureMin: Number(b.autoMoistureMin || 45),
    autoMoistureMax: Number(b.autoMoistureMax || 72),
    defaultDurationSec: Number(b.defaultDurationSec || 180),
    valveExpiresAt: null,
    schedules: [
      { id: `sch-${Date.now()}-1`, label: 'รดน้ำรอบเช้า', time: '07:00', durationSec: 180, enabled: true },
      { id: `sch-${Date.now()}-2`, label: 'รดน้ำรอบเย็น', time: '16:30', durationSec: 180, enabled: true },
    ],
    latestTelemetry: {
      soilMoisture: 55,
      temperatureC: 29.0,
      lightLux: 600,
      waterFlowLitersToday: 0,
      wifiRssi: -58,
      boardOnline: true,
      lastSeenAt: nowIso,
    },
    faceplate: {
      appTitle: String(b.appTitle || projectName.slice(0, 28)),
      subtitle: `ควบคุมโซลินอยด์วาล์ว KidBright · ${cropType}`,
      themeColor: b.themeColor || 'emerald',
      cropEmoji: String(b.cropEmoji || '🌱'),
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
  const db = getDb();
  const list = db.iotFarmProjects || [];
  const idx = list.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT ที่ระบุ' });
    return;
  }
  const prev = list[idx];
  const b = req.body || {};
  const updated: IotFarmProjectEntity = {
    ...prev,
    projectName: b.projectName !== undefined ? String(b.projectName) : prev.projectName,
    cropType: b.cropType !== undefined ? String(b.cropType) : prev.cropType,
    studentTeam: b.studentTeam !== undefined ? String(b.studentTeam) : prev.studentTeam,
    valvePin: b.valvePin || prev.valvePin,
    protocolMode: b.protocolMode || prev.protocolMode,
    mqttBrokerUrl: b.mqttBrokerUrl !== undefined ? String(b.mqttBrokerUrl) : prev.mqttBrokerUrl,
    mqttTopic: b.mqttTopic !== undefined ? String(b.mqttTopic) : prev.mqttTopic,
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

iotFarmRouter.delete('/projects/:id', authenticateJwt, (req, res) => {
  const db = getDb();
  db.iotFarmProjects = (db.iotFarmProjects || []).filter((p) => p.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true, deletedId: req.params.id });
});

iotFarmRouter.post('/projects/:id/command', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบโปรเจกต์ IoT' });
    return;
  }
  const b = req.body || {};
  const nowIso = new Date().toISOString();

  if (b.controlMode === 'AUTO' || b.controlMode === 'MANUAL') {
    project.controlMode = b.controlMode;
  }
  if (b.valveStatus === 'ON' || b.valveStatus === 'OFF') {
    project.valveStatus = b.valveStatus;
    const durationSec = Number(b.durationSec || project.defaultDurationSec || 180);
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
      source: 'WEB_DASHBOARD',
      actorName: req.authUser?.fullName || 'ครูผู้ดูแลระบบ',
      durationSec: b.valveStatus === 'ON' ? durationSec : 0,
      soilMoistureAtTime: project.latestTelemetry.soilMoisture,
      notes:
        b.valveStatus === 'ON'
          ? `สั่งเปิดโซลินอยด์วาล์ว (${project.valvePin}) นาน ${Math.round(durationSec / 60)} นาที ผ่านแดชบอร์ด`
          : `สั่งปิดโซลินอยด์วาล์ว (${project.valvePin}) ผ่านแดชบอร์ด`,
      createdAt: nowIso,
    };
    db.iotWateringLogs = [logEntry, ...(db.iotWateringLogs || [])].slice(0, 100);
  }

  project.updatedAt = nowIso;
  saveDb(db);
  res.json({ ok: true, project });
});

iotFarmRouter.post('/projects/:id/simulate', authenticateJwt, (req, res) => {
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

  pushTelemetryAndEvaluate(project, moisture, tempC, lightLux, -54, 'KIDBRIGHT_AUTO');
  res.json({ ok: true, project });
});

// ============================================================================
// 2. PUBLIC MOBILE QR APP ENDPOINTS (นักเรียนเปิดจาก QR Code บนมือถือได้ทันที)
// ============================================================================
iotFarmRouter.get('/public/:shareCode', (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.shareCode === req.params.shareCode);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบแอปควบคุมแปลงผักตาม QR Code นี้' });
    return;
  }
  if (checkValveExpiry(project)) saveDb(db);

  const recentLogs = (db.iotWateringLogs || [])
    .filter((l) => l.projectId === project.id)
    .slice(0, 8);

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
      faceplate: {
        ...project.faceplate,
        pinCode: undefined, // never leak PIN to client
      },
      updatedAt: project.updatedAt,
    },
    recentLogs,
  });
});

iotFarmRouter.post('/public/:shareCode/command', (req, res) => {
  const db = getDb();
  const project = (db.iotFarmProjects || []).find((p) => p.shareCode === req.params.shareCode);
  if (!project) {
    res.status(404).json({ ok: false, error: 'ไม่พบแอปควบคุมแปลงผัก' });
    return;
  }
  const b = req.body || {};
  if (project.faceplate.requirePin && String(b.pin || '') !== project.faceplate.pinCode) {
    res.status(403).json({ ok: false, error: 'รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่' });
    return;
  }

  const nowIso = new Date().toISOString();
  const actorName = String(b.actorName || 'นักเรียน ม.3 (แอปมือถือ QR)').trim();

  if (b.controlMode === 'AUTO' || b.controlMode === 'MANUAL') {
    project.controlMode = b.controlMode;
  }
  if (b.valveStatus === 'ON' || b.valveStatus === 'OFF') {
    project.valveStatus = b.valveStatus;
    const durationSec = Number(b.durationSec || project.defaultDurationSec || 180);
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
    db.iotWateringLogs = [logEntry, ...(db.iotWateringLogs || [])].slice(0, 100);
  }

  project.updatedAt = nowIso;
  saveDb(db);
  res.json({ ok: true, valveStatus: project.valveStatus, controlMode: project.controlMode, valveExpiresAt: project.valveExpiresAt });
});

// ============================================================================
// 3. KIDBRIGHT (ESP32) HARDWARE REST POLLING & INCOMING WEBHOOK ENDPOINTS
// ============================================================================
/**
 * KidBright ESP32 calls this endpoint every 2-3 seconds over Wi-Fi:
 * GET /api/iot-farm/device/:deviceKey/sync?moisture=48&temp=29.5&light=650&rssi=-55
 * Returns ultra-compact JSON for KidBright OUT1 / OUT2 / USB solenoid relay control.
 */
iotFarmRouter.get('/device/:deviceKey/sync', (req, res) => {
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

  if (qMoisture !== null && !Number.isNaN(qMoisture)) {
    pushTelemetryAndEvaluate(
      project,
      qMoisture,
      qTemp !== null && !Number.isNaN(qTemp) ? qTemp : project.latestTelemetry.temperatureC,
      qLight !== null && !Number.isNaN(qLight) ? qLight : project.latestTelemetry.lightLux,
      !Number.isNaN(qRssi) ? qRssi : -58,
      'WEBHOOK_API'
    );
  } else {
    project.latestTelemetry.boardOnline = true;
    project.latestTelemetry.lastSeenAt = new Date().toISOString();
    saveDb(db);
  }

  const isOn = project.valveStatus === 'ON';
  res.json({
    ok: true,
    deviceKey: project.deviceKey,
    valve: project.valveStatus,
    out1: project.valvePin === 'OUT1' && isOn ? 1 : 0,
    out2: project.valvePin === 'OUT2' && isOn ? 1 : 0,
    usb: project.valvePin === 'USB' && isOn ? 1 : 0,
    mode: project.controlMode,
    moistureMin: project.autoMoistureMin,
    moistureMax: project.autoMoistureMax,
    ts: Date.now(),
  });
});

/**
 * Incoming Webhook (POST JSON from KidBright ESP32 / MicroPython / IFTTT / LINE)
 * POST /api/iot-farm/device/:deviceKey/webhook
 */
iotFarmRouter.post('/device/:deviceKey/webhook', (req, res) => {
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
  pushTelemetryAndEvaluate(project, moisture, tempC, lightLux, Number(b.wifiRssi || -55), 'WEBHOOK_API');

  const isOn = project.valveStatus === 'ON';
  res.json({
    ok: true,
    valve: project.valveStatus,
    out1: project.valvePin === 'OUT1' && isOn ? 1 : 0,
    out2: project.valvePin === 'OUT2' && isOn ? 1 : 0,
    usb: project.valvePin === 'USB' && isOn ? 1 : 0,
    mode: project.controlMode,
  });
});
