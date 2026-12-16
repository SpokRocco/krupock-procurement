import type {
  IotFarmProjectEntity,
  IotTelemetryPointEntity,
  IotWateringLogEntity,
  PlatformDatabase,
} from '../types/storeTypes.js';
import { hydrateProjectHybridConfig } from '../services/iotMqttTelegramService.js';

export function buildDefaultIotFarmProjects(nowIso: string): IotFarmProjectEntity[] {
  const planted1 = new Date(Date.now() - 12 * 86400_000).toISOString().slice(0, 10);
  const planted2 = new Date(Date.now() - 18 * 86400_000).toISOString().slice(0, 10);
  return [
    {
      id: 'iot-m3-group1',
      shareCode: 'hadket-m3-g1',
      deviceKey: 'KB-HADKET-M3-001',
      projectName: 'แปลงผักบุ้งจีน Smart Farm ม.3 (กลุ่ม 1)',
      cropType: 'ผักบุ้งจีนอินทรีย์',
      gradeLevel: 'ม.3',
      studentTeam: 'นักเรียนชั้น ม.3 กลุ่มที่ 1 (โครงงานเกษตรอัจฉริยะ KidBright)',
      advisorName: 'นายปิยะพันธุ์ ขันไร่',
      boardModel: 'KidBright32 V1.5 (ESP32 Wi-Fi)',
      valvePin: 'OUT1',
      protocolMode: 'HYBRID',
      mqttBrokerUrl: 'wss://broker.hivemq.com:8884/mqtt',
      mqttTopic: 'krupock/hadket-m3-g1/farm/control',
      mqttConfig: {
        provider: 'HIVEMQ_PUBLIC',
        wsUrl: 'wss://broker.hivemq.com:8884/mqtt',
        tcpHost: 'broker.hivemq.com',
        tcpPort: 1883,
        useTls: false,
        username: '',
        password: '',
        clientIdPrefix: 'krupock_m3_g1',
        sensorTopic: 'krupock/hadket-m3-g1/farm/sensor',
        controlTopic: 'krupock/hadket-m3-g1/farm/control',
        autoConnectWs: true,
        autoPublishFromServer: true,
        dbLogIntervalMin: 10,
      },
      telegramConfig: {
        enabled: false,
        botToken: '',
        botUsername: '',
        chatId: '',
        webhookSecret: 'tg_hadket_m3_g1_2569',
        alertLowMoistureEnabled: true,
        alertCooldownMin: 15,
        notifyOnValveChange: true,
        lastAlertSentAt: null,
        webhookRegisteredAt: null,
      },
      cropProfile: {
        cropPresetKey: 'morning_glory',
        cropName: 'ผักบุ้งจีนอินทรีย์',
        plantedDate: planted1,
        harvestDays: 25,
        optimalMoistureMin: 55,
        optimalMoistureMax: 78,
        optimalTempMin: 25,
        optimalTempMax: 33,
        optimalLightMin: 550,
        optimalLightMax: 950,
        plotAreaSqm: 4.5,
      },
      lastTelemetryLoggedAt: nowIso,
      lastAiAdvice: null,
      valveStatus: 'OFF',
      controlMode: 'AUTO',
      autoMoistureMin: 45,
      autoMoistureMax: 72,
      defaultDurationSec: 180,
      valveExpiresAt: null,
      schedules: [
        { id: 'sch-1', label: 'รดน้ำรอบเช้า', time: '07:00', durationSec: 180, enabled: true },
        { id: 'sch-2', label: 'รดน้ำรอบเย็น', time: '16:30', durationSec: 180, enabled: true },
      ],
      latestTelemetry: {
        soilMoisture: 58,
        temperatureC: 29.4,
        lightLux: 640,
        waterFlowLitersToday: 14.5,
        wifiRssi: -56,
        boardOnline: true,
        lastSeenAt: nowIso,
      },
      faceplate: {
        appTitle: 'น้องผักบุ้ง IoT ม.3',
        subtitle: 'ควบคุมโซลินอยด์วาล์ว บอร์ด KidBright · ร.ร.บ้านหาดเค็ด',
        themeColor: 'emerald',
        cropEmoji: '🥬',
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
    },
    {
      id: 'iot-m3-group2',
      shareCode: 'hadket-m3-g2',
      deviceKey: 'KB-HADKET-M3-002',
      projectName: 'แปลงผักสลัดกรีนโอ๊ค IoT ม.3 (กลุ่ม 2)',
      cropType: 'ผักสลัดกรีนโอ๊ค',
      gradeLevel: 'ม.3',
      studentTeam: 'นักเรียนชั้น ม.3 กลุ่มที่ 2 (โรงเรือนมินิสมาร์ทฟาร์ม)',
      advisorName: 'นายปิยะพันธุ์ ขันไร่',
      boardModel: 'KidBright32 V1.5 (ESP32 Wi-Fi)',
      valvePin: 'OUT1',
      protocolMode: 'HYBRID',
      mqttBrokerUrl: 'wss://broker.hivemq.com:8884/mqtt',
      mqttTopic: 'krupock/hadket-m3-g2/farm/control',
      mqttConfig: {
        provider: 'HIVEMQ_PUBLIC',
        wsUrl: 'wss://broker.hivemq.com:8884/mqtt',
        tcpHost: 'broker.hivemq.com',
        tcpPort: 1883,
        useTls: false,
        username: '',
        password: '',
        clientIdPrefix: 'krupock_m3_g2',
        sensorTopic: 'krupock/hadket-m3-g2/farm/sensor',
        controlTopic: 'krupock/hadket-m3-g2/farm/control',
        autoConnectWs: true,
        autoPublishFromServer: true,
        dbLogIntervalMin: 10,
      },
      telegramConfig: {
        enabled: false,
        botToken: '',
        botUsername: '',
        chatId: '',
        webhookSecret: 'tg_hadket_m3_g2_2569',
        alertLowMoistureEnabled: true,
        alertCooldownMin: 15,
        notifyOnValveChange: true,
        lastAlertSentAt: null,
        webhookRegisteredAt: null,
      },
      cropProfile: {
        cropPresetKey: 'green_oak',
        cropName: 'ผักสลัดกรีนโอ๊ค',
        plantedDate: planted2,
        harvestDays: 45,
        optimalMoistureMin: 60,
        optimalMoistureMax: 80,
        optimalTempMin: 20,
        optimalTempMax: 29,
        optimalLightMin: 400,
        optimalLightMax: 750,
        plotAreaSqm: 3.6,
      },
      lastTelemetryLoggedAt: nowIso,
      lastAiAdvice: null,
      valveStatus: 'OFF',
      controlMode: 'MANUAL',
      autoMoistureMin: 50,
      autoMoistureMax: 78,
      defaultDurationSec: 120,
      valveExpiresAt: null,
      schedules: [
        { id: 'sch-3', label: 'พ่นหมอกรอบเช้า', time: '07:30', durationSec: 120, enabled: true },
        { id: 'sch-4', label: 'พ่นหมอกรอบบ่าย', time: '14:00', durationSec: 90, enabled: true },
      ],
      latestTelemetry: {
        soilMoisture: 64,
        temperatureC: 28.2,
        lightLux: 520,
        waterFlowLitersToday: 9.2,
        wifiRssi: -61,
        boardOnline: true,
        lastSeenAt: nowIso,
      },
      faceplate: {
        appTitle: 'Green Oak Smart M.3',
        subtitle: 'แอปควบคุมการรดน้ำผักสลัด · KidBright ESP32',
        themeColor: 'sky',
        cropEmoji: '🥗',
        buttonLabelOn: 'เปิดวาล์วพ่นน้ำผักสลัด',
        buttonLabelOff: 'หยุดรดน้ำ',
        showSoilGauge: true,
        showTempLight: true,
        showQuickTimers: true,
        showAutoToggle: true,
        requirePin: false,
        pinCode: '2569',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function buildDefaultTelemetryPoints(_nowIso: string): IotTelemetryPointEntity[] {
  // Seed realistic 7-day multi-time-of-day telemetry so 7-day trend & Gemini AI immediately shine
  const slots = [
    { hour: 7, label: '07:00', m1: 68, t1: 24.4, l1: 340, v1: 'ON' as const, m2: 72, t2: 23.9, l2: 310, v2: 'ON' as const },
    { hour: 11, label: '11:30', m1: 59, t1: 30.2, l1: 810, v1: 'OFF' as const, m2: 65, t2: 28.8, l2: 690, v2: 'OFF' as const },
    { hour: 14, label: '14:30', m1: 41, t1: 33.4, l1: 940, v1: 'ON' as const, m2: 52, t2: 31.1, l2: 790, v2: 'ON' as const },
    { hour: 17, label: '17:30', m1: 64, t1: 28.6, l1: 520, v1: 'OFF' as const, m2: 68, t2: 27.4, l2: 460, v2: 'OFF' as const },
  ];
  const out: IotTelemetryPointEntity[] = [];
  const now = Date.now();
  for (let dayOffset = 6; dayOffset >= 0; dayOffset -= 1) {
    const baseDay = new Date(now - dayOffset * 86400_000);
    const yyyy = baseDay.getFullYear();
    const mm = String(baseDay.getMonth() + 1).padStart(2, '0');
    const dd = String(baseDay.getDate()).padStart(2, '0');
    const drift = (6 - dayOffset) % 3;
    slots.forEach((sl, sIdx) => {
      const recIso = new Date(`${yyyy}-${mm}-${dd}T${String(sl.hour).padStart(2, '0')}:${sIdx === 1 || sIdx === 2 || sIdx === 3 ? '30' : '00'}:00+07:00`).toISOString();
      out.push({
        id: `tel-g1-d${dayOffset}-s${sIdx}`,
        projectId: 'iot-m3-group1',
        recordedAt: recIso,
        timeLabel: sl.label,
        soilMoisture: Math.max(32, Math.min(82, sl.m1 - (sIdx === 2 ? drift * 2 : 0) + (sIdx === 0 ? drift : 0))),
        temperatureC: Number((sl.t1 + (sIdx === 2 ? drift * 0.5 : 0)).toFixed(1)),
        lightLux: sl.l1 + drift * 20,
        valveStatus: sl.v1,
        waterLiters: sl.v1 === 'ON' ? 2.4 : 0,
        source: 'WEBHOOK_API',
      });
      out.push({
        id: `tel-g2-d${dayOffset}-s${sIdx}`,
        projectId: 'iot-m3-group2',
        recordedAt: recIso,
        timeLabel: sl.label,
        soilMoisture: Math.max(40, Math.min(84, sl.m2 - (sIdx === 2 ? drift : 0))),
        temperatureC: Number((sl.t2 + drift * 0.3).toFixed(1)),
        lightLux: sl.l2 + drift * 15,
        valveStatus: sl.v2,
        waterLiters: sl.v2 === 'ON' ? 1.8 : 0,
        source: 'WEBHOOK_API',
      });
    });
  }
  return out;
}

export function buildDefaultWateringLogs(nowIso: string): IotWateringLogEntity[] {
  return [
    {
      id: 'wlog-1',
      projectId: 'iot-m3-group1',
      action: 'AUTO_TRIGGER',
      source: 'KIDBRIGHT_AUTO',
      actorName: 'KidBright Auto Rule (< 45%)',
      durationSec: 180,
      soilMoistureAtTime: 42,
      notes: 'ความชื้นในดินต่ำกว่าเกณฑ์ 45% สั่งเปิดโซลินอยด์วาล์ว OUT1 อัตโนมัติ 3 นาที',
      createdAt: nowIso,
    },
    {
      id: 'wlog-2',
      projectId: 'iot-m3-group1',
      action: 'VALVE_OFF',
      source: 'KIDBRIGHT_AUTO',
      actorName: 'KidBright Auto Rule (>= 72%)',
      durationSec: 0,
      soilMoistureAtTime: 72,
      notes: 'ความชื้นถึงเกณฑ์ 72% ปิดโซลินอยด์วาล์วอัตโนมัติ',
      createdAt: nowIso,
    },
    {
      id: 'wlog-3',
      projectId: 'iot-m3-group2',
      action: 'VALVE_ON',
      source: 'MOBILE_QR_APP',
      actorName: 'นักเรียน ม.3 กลุ่ม 2 (QR Mobile App)',
      durationSec: 120,
      soilMoistureAtTime: 53,
      notes: 'สั่งเปิดวาล์วพ่นน้ำผ่านหน้ากากแอปมือถือ (QR Code)',
      createdAt: nowIso,
    },
  ];
}

export function ensureIotFarmDefaults(db: PlatformDatabase): void {
  const nowIso = new Date().toISOString();
  if (!Array.isArray(db.iotFarmProjects)) db.iotFarmProjects = [];
  if (!Array.isArray(db.iotTelemetryPoints)) db.iotTelemetryPoints = [];
  if (!Array.isArray(db.iotWateringLogs)) db.iotWateringLogs = [];
  if (!db.demoDataPurgedAt) {
    if (db.iotFarmProjects.length === 0) {
      db.iotFarmProjects = buildDefaultIotFarmProjects(nowIso);
    }
    if (db.iotTelemetryPoints.length === 0) {
      db.iotTelemetryPoints = buildDefaultTelemetryPoints(nowIso);
    }
    if (db.iotWateringLogs.length === 0) {
      db.iotWateringLogs = buildDefaultWateringLogs(nowIso);
    }
  }
  for (const proj of db.iotFarmProjects) {
    hydrateProjectHybridConfig(proj);
  }

  // Ensure sidebar menu item exists under Innovation Pillar
  const hasIotMenu = (db.navigationMenus || []).some((m) => m.route_path === '/innovation/iot-farm');
  if (!hasIotMenu && Array.isArray(db.navigationMenus)) {
    db.navigationMenus.push({
      id: 'menu-inno-iot-farm',
      parent_id: 'menu-inno-root',
      pillar_group: 'INNOVATION',
      title_th: 'รดน้ำผัก IoT KidBright (ม.3)',
      title_en: 'KidBright IoT Smart Farm',
      slug: 'innovation-iot-farm',
      route_path: '/innovation/iot-farm',
      icon_name: 'Cpu',
      sort_order: 21.5,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: [
        'SUPER_ADMIN',
        'EXECUTIVE',
        'MODULE_LEAD',
        'TEACHER_STAFF',
        'VIEWER_STUDENT',
      ],
      menu_type: 'INTERNAL',
      config_json: null,
      updatedAt: nowIso,
    });
  }
}
