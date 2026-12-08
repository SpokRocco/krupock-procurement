import type {
  IotFarmProjectEntity,
  IotTelemetryPointEntity,
  IotWateringLogEntity,
  PlatformDatabase,
} from '../types/storeTypes.js';

export function buildDefaultIotFarmProjects(nowIso: string): IotFarmProjectEntity[] {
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
      mqttBrokerUrl: 'broker.hivemq.com:1883',
      mqttTopic: 'krupock/hadket/m3/g1/solenoid',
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
      protocolMode: 'HTTP_POLLING_WEBHOOK',
      mqttBrokerUrl: 'broker.hivemq.com:1883',
      mqttTopic: 'krupock/hadket/m3/g2/solenoid',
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

export function buildDefaultTelemetryPoints(nowIso: string): IotTelemetryPointEntity[] {
  const times = [
    { label: '07:00', m1: 42, t1: 24.5, l1: 310, v1: 'ON' as const, m2: 49, t2: 24.1, l2: 280, v2: 'ON' as const },
    { label: '08:00', m1: 71, t1: 26.2, l1: 520, v1: 'OFF' as const, m2: 74, t2: 25.8, l2: 450, v2: 'OFF' as const },
    { label: '10:00', m1: 66, t1: 29.1, l1: 780, v1: 'OFF' as const, m2: 69, t2: 28.4, l2: 680, v2: 'OFF' as const },
    { label: '12:00', m1: 54, t1: 32.0, l1: 920, v1: 'OFF' as const, m2: 61, t2: 30.8, l2: 790, v2: 'OFF' as const },
    { label: '14:00', m1: 47, t1: 31.4, l1: 840, v1: 'OFF' as const, m2: 53, t2: 30.1, l2: 700, v2: 'ON' as const },
    { label: '16:00', m1: 58, t1: 29.4, l1: 640, v1: 'OFF' as const, m2: 64, t2: 28.2, l2: 520, v2: 'OFF' as const },
  ];
  const out: IotTelemetryPointEntity[] = [];
  times.forEach((pt, idx) => {
    out.push({
      id: `tel-g1-${idx + 1}`,
      projectId: 'iot-m3-group1',
      recordedAt: nowIso,
      timeLabel: pt.label,
      soilMoisture: pt.m1,
      temperatureC: pt.t1,
      lightLux: pt.l1,
      valveStatus: pt.v1,
    });
    out.push({
      id: `tel-g2-${idx + 1}`,
      projectId: 'iot-m3-group2',
      recordedAt: nowIso,
      timeLabel: pt.label,
      soilMoisture: pt.m2,
      temperatureC: pt.t2,
      lightLux: pt.l2,
      valveStatus: pt.v2,
    });
  });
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
