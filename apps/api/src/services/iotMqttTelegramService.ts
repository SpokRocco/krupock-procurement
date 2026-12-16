import net from 'node:net';
import mqtt from 'mqtt';
import { GoogleGenAI } from '@google/genai';
import type {
  IotAiGrowthAdvice,
  IotCropGrowthProfile,
  IotFarmProjectEntity,
  IotMqttBrokerConfig,
  IotTelegramBotConfig,
  IotTelemetryPointEntity,
  IotWateringLogEntity,
  PlatformDatabase,
} from '../types/storeTypes.js';
import { getEffectiveGeminiApiKey } from './aiVoicePlatformService.js';

// ============================================================================
// 1. CROP GROWTH KNOWLEDGE BASE (สำหรับแปลงผักอินทรีย์ชั้น ม.3)
// ============================================================================
export interface CropPresetProfile {
  key: string;
  nameTh: string;
  emoji: string;
  harvestDays: number;
  optimalMoistureMin: number;
  optimalMoistureMax: number;
  optimalTempMin: number;
  optimalTempMax: number;
  optimalLightMin: number;
  optimalLightMax: number;
  weeklyStages: Array<{ week: number; titleTh: string; careTipTh: string }>;
}

export const CROP_PRESET_PROFILES: readonly CropPresetProfile[] = [
  {
    key: 'morning_glory',
    nameTh: 'ผักบุ้งจีนอินทรีย์',
    emoji: '🥬',
    harvestDays: 25,
    optimalMoistureMin: 55,
    optimalMoistureMax: 78,
    optimalTempMin: 25,
    optimalTempMax: 33,
    optimalLightMin: 550,
    optimalLightMax: 950,
    weeklyStages: [
      { week: 1, titleTh: 'สัปดาห์ที่ 1 · ระยะงอกและใบเลี้ยง', careTipTh: 'รักษาหน้าดินให้ชุ่มสม่ำเสมอ 60–75% รดน้ำเบา ๆ เช้า-เย็น อย่าให้เมล็ดลอย' },
      { week: 2, titleTh: 'สัปดาห์ที่ 2 · ระยะแตกใบจริง', careTipTh: 'รับแดดเต็มวัน 6–8 ชม. ควบคุมความชื้นไม่ให้ต่ำกว่า 55% ช่วงบ่าย' },
      { week: 3, titleTh: 'สัปดาห์ที่ 3 · ระยะยืดลำต้นเร่งโต', careTipTh: 'พืชต้องการน้ำมากที่สุด ตรวจสอบความชื้นช่วง 13:00–15:00 น. เป็นพิเศษ' },
      { week: 4, titleTh: 'สัปดาห์ที่ 4 · ระยะพร้อมเก็บเกี่ยว (20–25 วัน)', careTipTh: 'เก็บเกี่ยวช่วงเช้าตอนยอดกรอบ ลดการรดน้ำก่อนตัด 12 ชม. เพื่อให้เก็บได้นาน' },
    ],
  },
  {
    key: 'green_oak',
    nameTh: 'ผักสลัดกรีนโอ๊ค / เรดโอ๊ค',
    emoji: '🥗',
    harvestDays: 45,
    optimalMoistureMin: 60,
    optimalMoistureMax: 80,
    optimalTempMin: 20,
    optimalTempMax: 29,
    optimalLightMin: 400,
    optimalLightMax: 750,
    weeklyStages: [
      { week: 1, titleTh: 'สัปดาห์ที่ 1 · ระยะเพาะกล้า', careTipTh: 'พรางแสง 50% รักษาความชื้นสม่ำเสมอ 65–80% เพื่อการงอกที่สมบูรณ์' },
      { week: 2, titleTh: 'สัปดาห์ที่ 2 · ระยะย้ายลงแปลง', careTipTh: 'พ่นหมอกลดความร้อนช่วงบ่ายเมื่ออุณหภูมิสูงกว่า 30°C' },
      { week: 3, titleTh: 'สัปดาห์ที่ 3–4 · ระยะสร้างทรงพุ่ม', careTipTh: 'หลีกเลี่ยงดินแห้งสลับแฉะ ป้องกันใบขมและปลายใบไหม้' },
      { week: 5, titleTh: 'สัปดาห์ที่ 5–7 · ระยะพุ่มโตพร้อมเก็บเกี่ยว', careTipTh: 'รดน้ำโคนต้นช่วงเช้า ลดความชื้นค้างใบรอบเย็นป้องกันโรครา' },
    ],
  },
  {
    key: 'kale',
    nameTh: 'ผักคะน้าอินทรีย์',
    emoji: '🥦',
    harvestDays: 45,
    optimalMoistureMin: 50,
    optimalMoistureMax: 75,
    optimalTempMin: 22,
    optimalTempMax: 31,
    optimalLightMin: 600,
    optimalLightMax: 950,
    weeklyStages: [
      { week: 1, titleTh: 'สัปดาห์ที่ 1 · ระยะงอก', careTipTh: 'คลุมฟางบาง ๆ รักษาความชื้นหน้าดิน 55–70%' },
      { week: 2, titleTh: 'สัปดาห์ที่ 2–3 · ระยะสร้างใบ', careTipTh: 'แดดจัดช่วยลำต้นแข็งแรง ตรวจความชื้นช่วงบ่ายไม่ให้ต่ำกว่า 50%' },
      { week: 4, titleTh: 'สัปดาห์ที่ 4–5 · ระยะขยายลำต้น', careTipTh: 'เติมปุ๋ยหมักชีวภาพและรดน้ำสม่ำเสมอเพื่อลำต้นอวบกรอบ' },
      { week: 6, titleTh: 'สัปดาห์ที่ 6–7 · ระยะพร้อมเก็บเกี่ยว', careTipTh: 'ตัดก่อนออกดอกจะได้คะน้าหวานกรอบ' },
    ],
  },
  {
    key: 'bok_choy',
    nameTh: 'ผักกวางตุ้งฮ่องเต้',
    emoji: '🌱',
    harvestDays: 35,
    optimalMoistureMin: 55,
    optimalMoistureMax: 76,
    optimalTempMin: 23,
    optimalTempMax: 31,
    optimalLightMin: 500,
    optimalLightMax: 850,
    weeklyStages: [
      { week: 1, titleTh: 'สัปดาห์ที่ 1 · ระยะงอกใบเลี้ยง', careTipTh: 'รักษาความชื้น 60–75% รดน้ำฝอยละเอียด' },
      { week: 2, titleTh: 'สัปดาห์ที่ 2–3 · ระยะขยายก้านใบ', careTipTh: 'ดูแลความชื้นต่อเนื่อง ก้านใบจะอวบสวยไม่เหนียว' },
      { week: 4, titleTh: 'สัปดาห์ที่ 4–5 · ระยะพร้อมเก็บเกี่ยว', careTipTh: 'เก็บเกี่ยวอายุ 30–35 วัน ช่วงเช้าตรู่' },
    ],
  },
  {
    key: 'tomato_chili',
    nameTh: 'มะเขือเทศราชินี / พริกขี้หนู',
    emoji: '🍅',
    harvestDays: 65,
    optimalMoistureMin: 48,
    optimalMoistureMax: 70,
    optimalTempMin: 24,
    optimalTempMax: 33,
    optimalLightMin: 650,
    optimalLightMax: 1000,
    weeklyStages: [
      { week: 1, titleTh: 'สัปดาห์ที่ 1–2 · ระยะตั้งตัว', careTipTh: 'ควบคุมความชื้น 50–68% อย่าให้รากแฉะขัง' },
      { week: 3, titleTh: 'สัปดาห์ที่ 3–5 · ระยะแตกกิ่งและออกดอก', careTipTh: 'รับแสงแดดเต็มที่ ความชื้นคงที่ช่วยลดดอกร่วง' },
      { week: 6, titleTh: 'สัปดาห์ที่ 6–9 · ระยะติดผลและเก็บเกี่ยว', careTipTh: 'รดน้ำสม่ำเสมอป้องกันผลแตก ลดน้ำเล็กน้อยช่วงผลเริ่มสุกเพื่อเพิ่มความหวาน' },
    ],
  },
  {
    key: 'sunflower_sprout',
    nameTh: 'ต้นอ่อนทานตะวัน',
    emoji: '🌻',
    harvestDays: 7,
    optimalMoistureMin: 65,
    optimalMoistureMax: 85,
    optimalTempMin: 24,
    optimalTempMax: 30,
    optimalLightMin: 250,
    optimalLightMax: 550,
    weeklyStages: [
      { week: 1, titleTh: 'วันที่ 1–7 · ระยะเพาะงอกถึงตัดจำหน่าย', careTipTh: 'พ่นน้ำวันละ 2–3 ครั้ง รักษาความชื้น 65–85% หลีกเลี่ยงแดดแรงจัด ตัดวันที่ 7' },
    ],
  },
];

export function findCropPreset(keyOrName?: string): CropPresetProfile {
  const s = (keyOrName || '').toLowerCase();
  return (
    CROP_PRESET_PROFILES.find(
      (c) =>
        c.key === s ||
        c.nameTh.toLowerCase().includes(s) ||
        (s.includes('ผักบุ้ง') && c.key === 'morning_glory') ||
        (s.includes('สลัด') && c.key === 'green_oak') ||
        (s.includes('คะน้า') && c.key === 'kale') ||
        (s.includes('กวางตุ้ง') && c.key === 'bok_choy') ||
        ((s.includes('มะเขือ') || s.includes('พริก')) && c.key === 'tomato_chili') ||
        (s.includes('ทานตะวัน') && c.key === 'sunflower_sprout')
    ) || CROP_PRESET_PROFILES[0]
  );
}

/**
 * Canonical non-redirecting API origin.
 * IMPORTANT: https://krupock.com returns HTTP 308 -> https://www.krupock.com.
 * Telegram Bot API setWebhook and ESP32 urequests DO NOT follow HTTP 308 redirects,
 * so canonical production webhook URLs MUST always use https://www.krupock.com.
 */
export function resolveCanonicalApiOrigin(rawOrigin?: string): string {
  const cleaned = String(rawOrigin || 'https://www.krupock.com')
    .trim()
    .replace(/\/+$/, '');
  if (!cleaned) return 'https://www.krupock.com';
  return cleaned.replace(/^https?:\/\/krupock\.com$/i, 'https://www.krupock.com');
}

export function buildDefaultMqttConfig(project: Pick<IotFarmProjectEntity, 'shareCode' | 'mqttBrokerUrl' | 'mqttTopic'>): IotMqttBrokerConfig {
  const slug = (project.shareCode || 'hadket-m3-g1').replace(/[^a-zA-Z0-9_-]/g, '');
  const basePrefix = `krupock/${slug}`;
  return {
    provider: 'HIVEMQ_PUBLIC',
    wsUrl: 'wss://broker.hivemq.com:8884/mqtt',
    tcpHost: 'broker.hivemq.com',
    tcpPort: 1883,
    useTls: false,
    username: '',
    password: '',
    clientIdPrefix: `krupock_${slug}`,
    exactClientId: false,
    sensorTopic: `${basePrefix}/farm/sensor`,
    controlTopic: `${basePrefix}/farm/control`,
    simpleControlTopic: `${basePrefix}/farm/control/cmd`,
    controlPayloadFormat: 'JSON_AND_CMD',
    autoConnectWs: true,
    autoPublishFromServer: true,
    dbLogIntervalMin: 10,
  };
}

export function buildDefaultTelegramConfig(seedId = ''): IotTelegramBotConfig {
  const rand = `${seedId.replace(/[^a-zA-Z0-9]/g, '').slice(-4)}${Math.random().toString(36).slice(2, 10)}`;
  return {
    enabled: false,
    botToken: '',
    botUsername: '',
    chatId: '',
    webhookSecret: `tg_${rand || 'hadket2569'}`,
    alertLowMoistureEnabled: true,
    alertCooldownMin: 15,
    notifyOnValveChange: true,
    lastAlertSentAt: null,
    webhookRegisteredAt: null,
  };
}

export function buildDefaultCropProfile(cropType: string): IotCropGrowthProfile {
  const preset = findCropPreset(cropType);
  // Default planted 11 days ago so students immediately see Week 2 progression
  const planted = new Date(Date.now() - 11 * 86400_000).toISOString().slice(0, 10);
  return {
    cropPresetKey: preset.key,
    cropName: cropType || preset.nameTh,
    plantedDate: planted,
    harvestDays: preset.harvestDays,
    optimalMoistureMin: preset.optimalMoistureMin,
    optimalMoistureMax: preset.optimalMoistureMax,
    optimalTempMin: preset.optimalTempMin,
    optimalTempMax: preset.optimalTempMax,
    optimalLightMin: preset.optimalLightMin,
    optimalLightMax: preset.optimalLightMax,
    plotAreaSqm: 4.5,
  };
}

export function hydrateProjectHybridConfig(project: IotFarmProjectEntity): boolean {
  let changed = false;
  if (!project.mqttConfig) {
    project.mqttConfig = buildDefaultMqttConfig(project);
    changed = true;
  } else {
    if (!project.mqttConfig.sensorTopic) {
      project.mqttConfig.sensorTopic = `krupock/${project.shareCode}/farm/sensor`;
      changed = true;
    }
    if (!project.mqttConfig.controlTopic) {
      project.mqttConfig.controlTopic = `krupock/${project.shareCode}/farm/control`;
      changed = true;
    }
    if (!project.mqttConfig.simpleControlTopic) {
      project.mqttConfig.simpleControlTopic = `${project.mqttConfig.controlTopic}/cmd`;
      changed = true;
    }
    if (!project.mqttConfig.controlPayloadFormat) {
      project.mqttConfig.controlPayloadFormat = 'JSON_AND_CMD';
      changed = true;
    }
    if (project.mqttConfig.provider === 'NETPIE_2020' && project.mqttConfig.tcpHost === 'mqtt.netpie.io') {
      project.mqttConfig.tcpHost = 'broker.netpie.io';
      project.mqttConfig.exactClientId = true;
      changed = true;
    }
    if (!project.mqttConfig.dbLogIntervalMin) {
      project.mqttConfig.dbLogIntervalMin = 10;
      changed = true;
    }
  }
  if (!project.telegramConfig) {
    project.telegramConfig = buildDefaultTelegramConfig(project.id);
    changed = true;
  } else if (!project.telegramConfig.webhookSecret) {
    project.telegramConfig.webhookSecret = `tg_${Math.random().toString(36).slice(2, 10)}`;
    changed = true;
  }
  if (!project.cropProfile) {
    project.cropProfile = buildDefaultCropProfile(project.cropType);
    changed = true;
  }
  return changed;
}

// ============================================================================
// 2. CROP AGE, GROWTH STAGE & 7-DAY MULTI-SENSOR ANALYTICS
// ============================================================================
export interface CropStageSnapshot {
  ageDays: number;
  currentWeek: number;
  totalWeeks: number;
  progressPct: number;
  daysRemaining: number;
  expectedHarvestDate: string;
  stageTitleTh: string;
  stageCareTipTh: string;
  moistureInRange: boolean;
  tempInRange: boolean;
  lightInRange: boolean;
}

export function computeCropAgeAndStage(
  profile: IotCropGrowthProfile,
  latest: IotFarmProjectEntity['latestTelemetry']
): CropStageSnapshot {
  const plantedMs = new Date(`${profile.plantedDate}T00:00:00+07:00`).getTime();
  const safePlantedMs = Number.isFinite(plantedMs) ? plantedMs : Date.now() - 7 * 86400_000;
  const ageDays = Math.max(1, Math.floor((Date.now() - safePlantedMs) / 86400_000) + 1);
  const harvestDays = Math.max(5, profile.harvestDays || 30);
  const currentWeek = Math.max(1, Math.ceil(ageDays / 7));
  const totalWeeks = Math.max(1, Math.ceil(harvestDays / 7));
  const progressPct = Math.min(100, Math.round((ageDays / harvestDays) * 100));
  const daysRemaining = Math.max(0, harvestDays - ageDays);
  const expectedHarvestDate = new Date(safePlantedMs + harvestDays * 86400_000)
    .toISOString()
    .slice(0, 10);

  const preset = findCropPreset(profile.cropPresetKey || profile.cropName);
  const sortedStages = [...preset.weeklyStages].sort((a, b) => a.week - b.week);
  let matchedStage = sortedStages[0];
  for (const st of sortedStages) {
    if (currentWeek >= st.week) matchedStage = st;
  }

  return {
    ageDays,
    currentWeek,
    totalWeeks,
    progressPct,
    daysRemaining,
    expectedHarvestDate,
    stageTitleTh: matchedStage?.titleTh || `สัปดาห์ที่ ${currentWeek}`,
    stageCareTipTh: matchedStage?.careTipTh || 'ควบคุมความชื้นดินและแสงให้สม่ำเสมอ',
    moistureInRange:
      latest.soilMoisture >= profile.optimalMoistureMin &&
      latest.soilMoisture <= profile.optimalMoistureMax,
    tempInRange:
      latest.temperatureC >= profile.optimalTempMin &&
      latest.temperatureC <= profile.optimalTempMax,
    lightInRange:
      latest.lightLux >= profile.optimalLightMin &&
      latest.lightLux <= profile.optimalLightMax,
  };
}

export interface DailyGrowthTrendPoint {
  dateKey: string;
  dayLabel: string;
  avgMoisture: number;
  minMoisture: number;
  maxMoisture: number;
  afternoonMoisture: number;
  avgTemp: number;
  maxTemp: number;
  avgLight: number;
  wateringCount: number;
  dryFastFlag: boolean;
}

export interface SevenDayGrowthAnalytics {
  daysWindow: number;
  totalSamples: number;
  avgMoisture7d: number;
  avgAfternoonMoisture7d: number;
  avgMorningMoisture7d: number;
  afternoonDropPct: number;
  avgTemp7d: number;
  peakTemp7d: number;
  avgLight7d: number;
  totalWaterings7d: number;
  fastDryingDetected: boolean;
  fastDryingSummaryTh: string;
  dailySeries: DailyGrowthTrendPoint[];
}

const THAI_SHORT_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export function buildSevenDayGrowthAnalytics(
  project: IotFarmProjectEntity,
  points: IotTelemetryPointEntity[],
  logs: IotWateringLogEntity[]
): SevenDayGrowthAnalytics {
  const cutoff = Date.now() - 7 * 86400_000;
  const recentPts = points.filter((p) => {
    const t = new Date(p.recordedAt).getTime();
    return Number.isFinite(t) ? t >= cutoff : true;
  });
  const recentLogs = logs.filter((l) => {
    const t = new Date(l.createdAt).getTime();
    return (
      (l.action === 'VALVE_ON' || l.action === 'AUTO_TRIGGER') &&
      (Number.isFinite(t) ? t >= cutoff : true)
    );
  });

  const byDay = new Map<string, IotTelemetryPointEntity[]>();
  for (const pt of recentPts) {
    const d = new Date(pt.recordedAt);
    const key = Number.isFinite(d.getTime())
      ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    const arr = byDay.get(key) || [];
    arr.push(pt);
    byDay.set(key, arr);
  }

  const wateringByDay = new Map<string, number>();
  for (const l of recentLogs) {
    const d = new Date(l.createdAt);
    const key = Number.isFinite(d.getTime())
      ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    wateringByDay.set(key, (wateringByDay.get(key) || 0) + 1);
  }

  const morningMoistures: number[] = [];
  const afternoonMoistures: number[] = [];

  const dailySeries: DailyGrowthTrendPoint[] = Array.from(byDay.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-7)
    .map(([dateKey, pts]) => {
      const dt = new Date(`${dateKey}T12:00:00+07:00`);
      const dayLabel = `${THAI_SHORT_DAYS[dt.getDay()]} ${dt.getDate()}/${dt.getMonth() + 1}`;
      const moistArr = pts.map((p) => p.soilMoisture);
      const tempArr = pts.map((p) => p.temperatureC);
      const lightArr = pts.map((p) => p.lightLux);

      const aftPts = pts.filter((p) => {
        const hh = Number((p.timeLabel || '').split(':')[0]);
        return hh >= 12 && hh <= 16;
      });
      const mornPts = pts.filter((p) => {
        const hh = Number((p.timeLabel || '').split(':')[0]);
        return hh >= 5 && hh <= 10;
      });
      mornPts.forEach((p) => morningMoistures.push(p.soilMoisture));
      aftPts.forEach((p) => afternoonMoistures.push(p.soilMoisture));

      const avgM = moistArr.reduce((s, x) => s + x, 0) / Math.max(1, moistArr.length);
      const minM = Math.min(...moistArr);
      const maxM = Math.max(...moistArr);
      const aftM =
        aftPts.length > 0
          ? aftPts.reduce((s, p) => s + p.soilMoisture, 0) / aftPts.length
          : minM;
      const avgT = tempArr.reduce((s, x) => s + x, 0) / Math.max(1, tempArr.length);
      const maxT = Math.max(...tempArr);
      const avgL = lightArr.reduce((s, x) => s + x, 0) / Math.max(1, lightArr.length);
      const valveOnPts = pts.filter((p) => p.valveStatus === 'ON').length;
      const wateringCount = Math.max(wateringByDay.get(dateKey) || 0, valveOnPts);
      const dryFastFlag = aftM < project.autoMoistureMin + 3 || maxM - minM >= 22;

      return {
        dateKey,
        dayLabel,
        avgMoisture: Number(avgM.toFixed(1)),
        minMoisture: Number(minM.toFixed(1)),
        maxMoisture: Number(maxM.toFixed(1)),
        afternoonMoisture: Number(aftM.toFixed(1)),
        avgTemp: Number(avgT.toFixed(1)),
        maxTemp: Number(maxT.toFixed(1)),
        avgLight: Math.round(avgL),
        wateringCount,
        dryFastFlag,
      };
    });

  const avgMoisture7d = recentPts.length
    ? Number((recentPts.reduce((s, p) => s + p.soilMoisture, 0) / recentPts.length).toFixed(1))
    : project.latestTelemetry.soilMoisture;
  const avgTemp7d = recentPts.length
    ? Number((recentPts.reduce((s, p) => s + p.temperatureC, 0) / recentPts.length).toFixed(1))
    : project.latestTelemetry.temperatureC;
  const peakTemp7d = recentPts.length
    ? Number(Math.max(...recentPts.map((p) => p.temperatureC)).toFixed(1))
    : project.latestTelemetry.temperatureC;
  const avgLight7d = recentPts.length
    ? Math.round(recentPts.reduce((s, p) => s + p.lightLux, 0) / recentPts.length)
    : project.latestTelemetry.lightLux;

  const avgMorningMoisture7d = morningMoistures.length
    ? Number((morningMoistures.reduce((s, x) => s + x, 0) / morningMoistures.length).toFixed(1))
    : avgMoisture7d;
  const avgAfternoonMoisture7d = afternoonMoistures.length
    ? Number((afternoonMoistures.reduce((s, x) => s + x, 0) / afternoonMoistures.length).toFixed(1))
    : Math.max(20, Number((avgMoisture7d - 10).toFixed(1)));
  const afternoonDropPct = Number(Math.max(0, avgMorningMoisture7d - avgAfternoonMoisture7d).toFixed(1));
  const fastDryingDetected = afternoonDropPct >= 14 || avgAfternoonMoisture7d < project.autoMoistureMin + 2;

  const fastDryingSummaryTh = fastDryingDetected
    ? `ตรวจพบความชื้นดินลดลงเร็วช่วงบ่าย (ลดลงเฉลี่ย ${afternoonDropPct}% จากเช้า ${avgMorningMoisture7d}% เหลือ ${avgAfternoonMoisture7d}% ขณะอุณหภูมิสูงสุด ${peakTemp7d}°C) ควรพิจารณาเพิ่มเกณฑ์รดน้ำอัตโนมัติหรือเพิ่มรอบพ่นน้ำช่วง 13:30 น.`
    : `อัตราการคายน้ำของดินอยู่ในเกณฑ์ปกติ (ความชื้นเฉลี่ยช่วงเช้า ${avgMorningMoisture7d}% · ช่วงบ่าย ${avgAfternoonMoisture7d}% ต่างกัน ${afternoonDropPct}%)`;

  return {
    daysWindow: 7,
    totalSamples: recentPts.length,
    avgMoisture7d,
    avgAfternoonMoisture7d,
    avgMorningMoisture7d,
    afternoonDropPct,
    avgTemp7d,
    peakTemp7d,
    avgLight7d,
    totalWaterings7d: dailySeries.reduce((s, d) => s + d.wateringCount, 0),
    fastDryingDetected,
    fastDryingSummaryTh,
    dailySeries,
  };
}

// ============================================================================
// 3. SERVER-SIDE MQTT PUBLISH BRIDGE & LIVE BROKER DIAGNOSTICS
// ============================================================================
function resolveClientId(cfg: IotMqttBrokerConfig, suffix: string): string {
  const prefix = (cfg.clientIdPrefix || 'krupock_srv').trim();
  if (cfg.exactClientId || cfg.provider === 'NETPIE_2020') {
    return prefix || 'krupock_netpie_client';
  }
  return `${prefix.replace(/[^a-zA-Z0-9_-]/g, '')}_${suffix}`;
}

export async function publishMqttControlCommand(
  project: IotFarmProjectEntity,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; topic: string; simpleTopic?: string; broker: string; error?: string }> {
  hydrateProjectHybridConfig(project);
  const cfg = project.mqttConfig!;
  const topic = cfg.controlTopic || `krupock/${project.shareCode}/farm/control`;
  const simpleTopic = (cfg.simpleControlTopic || `${topic}/cmd`).trim();
  const payloadFormat = cfg.controlPayloadFormat || 'JSON_AND_CMD';

  const hasValidTcp = Boolean(cfg.tcpHost && !cfg.tcpHost.includes('YOUR-CLUSTER'));
  const targetUrl = hasValidTcp
    ? `${cfg.useTls || cfg.tcpPort === 8883 ? 'mqtts' : 'mqtt'}://${cfg.tcpHost.trim()}:${cfg.tcpPort || 1883}`
    : cfg.wsUrl && /^wss?:\/\//i.test(cfg.wsUrl.trim())
    ? cfg.wsUrl.trim()
    : 'mqtt://broker.hivemq.com:1883';

  const isValveOn = String(payload.valve || '').toUpperCase() === 'ON';
  const jsonMsg = JSON.stringify({
    deviceKey: project.deviceKey,
    valvePin: project.valvePin,
    ...payload,
    ts: Date.now(),
  });
  const primaryMsg =
    payloadFormat === 'NUMERIC_1_0'
      ? isValveOn
        ? '1'
        : '0'
      : payloadFormat === 'PLAIN_ON_OFF'
      ? isValveOn
        ? 'ON'
        : 'OFF'
      : jsonMsg;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: {
      ok: boolean;
      topic: string;
      simpleTopic?: string;
      broker: string;
      error?: string;
    }) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const timer = setTimeout(() => {
      try {
        client.end(true);
      } catch {
        // ignore
      }
      finish({ ok: false, topic, simpleTopic, broker: targetUrl, error: 'MQTT publish timeout (5s)' });
    }, 5000);

    const client = mqtt.connect(targetUrl, {
      clientId: resolveClientId(cfg, Date.now().toString(36).slice(-5)),
      username: cfg.username?.trim() || undefined,
      password: cfg.password?.trim() || undefined,
      clean: true,
      connectTimeout: 4000,
      reconnectPeriod: 0,
    });

    client.on('connect', () => {
      client.publish(topic, primaryMsg, { qos: 0, retain: false }, (err) => {
        if (err) {
          clearTimeout(timer);
          client.end(true);
          finish({ ok: false, topic, simpleTopic, broker: targetUrl, error: err.message });
          return;
        }
        // In JSON_AND_CMD mode, also mirror "1"/"0" on simpleControlTopic for microBlock IDE Block Mode
        if (payloadFormat === 'JSON_AND_CMD' && simpleTopic && simpleTopic !== topic && cfg.provider !== 'NETPIE_2020') {
          client.publish(simpleTopic, isValveOn ? '1' : '0', { qos: 0, retain: false }, () => {
            clearTimeout(timer);
            client.end(true);
            finish({ ok: true, topic, simpleTopic, broker: targetUrl });
          });
        } else {
          clearTimeout(timer);
          client.end(true);
          finish({ ok: true, topic, simpleTopic, broker: targetUrl });
        }
      });
    });

    client.on('error', (err) => {
      clearTimeout(timer);
      try {
        client.end(true);
      } catch {
        // ignore
      }
      finish({
        ok: false,
        topic,
        simpleTopic,
        broker: targetUrl,
        error: err?.message || 'MQTT connection error',
      });
    });
  });
}

export async function testTcpPortReachability(
  host: string,
  port: number,
  timeoutMs = 3500
): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const cleanHost = (host || '').trim();
  if (!cleanHost || cleanHost.includes('YOUR-CLUSTER')) {
    return {
      ok: false,
      latencyMs: 0,
      error: 'ยังเป็น Host ตัวอย่าง (YOUR-CLUSTER) กรุณาใส่ Host จริงของ Broker หรือเลือก EMQX / HiveMQ Public',
    };
  }
  return new Promise((resolve) => {
    const t0 = Date.now();
    const sock = net.createConnection({ host: cleanHost, port: Number(port) || 1883, timeout: timeoutMs }, () => {
      const ms = Date.now() - t0;
      sock.destroy();
      resolve({ ok: true, latencyMs: ms });
    });
    sock.on('timeout', () => {
      sock.destroy();
      resolve({ ok: false, latencyMs: Date.now() - t0, error: `TCP Timeout (${timeoutMs}ms)` });
    });
    sock.on('error', (err) => {
      resolve({ ok: false, latencyMs: Date.now() - t0, error: err.message });
    });
  });
}

export interface MqttDiagnosticReport {
  ok: boolean;
  provider: string;
  tcpHost: string;
  tcpPort: number;
  wsUrl: string;
  controlTopic: string;
  simpleControlTopic: string;
  tcpCheck: { ok: boolean; latencyMs: number; error?: string };
  downlinkRoundtrip: {
    ok: boolean;
    mode: 'WSS_TO_TCP_2WAY' | 'SINGLE_CLIENT_LOOPBACK';
    latencyMs: number;
    receivedPayload?: string;
    error?: string;
  };
  microBlockCompatible: boolean;
  adviceTh: string[];
}

export async function testMqttBrokerConnection(
  cfg: IotMqttBrokerConfig
): Promise<MqttDiagnosticReport> {
  const tcpHost = (cfg.tcpHost || '').trim();
  const tcpPort = Number(cfg.tcpPort) || 1883;
  const wsUrl = (cfg.wsUrl || '').trim();
  const controlTopic = (cfg.controlTopic || 'farm/control').trim();
  const simpleControlTopic = (cfg.simpleControlTopic || `${controlTopic}/cmd`).trim();
  const adviceTh: string[] = [];

  const tcpCheck = await testTcpPortReachability(tcpHost, tcpPort);
  const microBlockCompatible = !cfg.useTls && tcpPort === 1883;

  if (!microBlockCompatible) {
    adviceTh.push(
      `⚠️ พอร์ต ${tcpPort} (TLS/SSL) ใช้ไม่ได้กับบล็อก MQTT Extension ปกติของ microBlock IDE (เพราะบล็อกไม่ส่งค่า ssl=True) — ให้ใช้ EMQX Public (broker.emqx.io:1883) หรือ HiveMQ Public (broker.hivemq.com:1883) หรือวางโค้ดในโหมด MicroPython Code ของ microBlock IDE แทน`
    );
  }
  if (cfg.provider === 'NETPIE_2020') {
    adviceTh.push(
      '🇹🇭 NETPIE 2020 ต้องกรอก Client ID ตรงกับ Device ID ห้ามต่อท้ายสุ่ม, Username = Token, Password = Secret และหากเปิดทั้งบอร์ด KidBright กับหน้าเว็บพร้อมกัน ต้องแยกสร้าง 2 Device ใน NETPIE เพื่อไม่ให้เตะกันหลุด'
    );
  }

  if (!tcpCheck.ok) {
    adviceTh.push(
      `❌ ไม่สามารถเชื่อม TCP ${tcpHost}:${tcpPort} ได้ (${tcpCheck.error}) — แนะนำกดสลับไปใช้ EMQX Public (broker.emqx.io:1883) หรือ HiveMQ Public (broker.hivemq.com:1883)`
    );
    return {
      ok: false,
      provider: cfg.provider,
      tcpHost,
      tcpPort,
      wsUrl,
      controlTopic,
      simpleControlTopic,
      tcpCheck,
      downlinkRoundtrip: {
        ok: false,
        mode: 'SINGLE_CLIENT_LOOPBACK',
        latencyMs: 0,
        error: tcpCheck.error || 'TCP unreachable',
      },
      microBlockCompatible,
      adviceTh,
    };
  }

  const testPayload = JSON.stringify({
    ping: 'KRUPOCK_DIAGNOSTIC',
    valve: 'OFF',
    ts: Date.now(),
  });
  const canUseDualClients =
    !cfg.exactClientId &&
    cfg.provider !== 'NETPIE_2020' &&
    Boolean(wsUrl && /^wss?:\/\//i.test(wsUrl));

  const downlinkRoundtrip = await new Promise<MqttDiagnosticReport['downlinkRoundtrip']>((resolve) => {
    const t0 = Date.now();
    let settled = false;
    const subUrl = `${cfg.useTls || tcpPort === 8883 ? 'mqtts' : 'mqtt'}://${tcpHost}:${tcpPort}`;
    const pubUrl = canUseDualClients ? wsUrl : subUrl;
    const probeTopic = `${controlTopic}/__diag_${Date.now().toString(36).slice(-4)}`;

    const finish = (res: MqttDiagnosticReport['downlinkRoundtrip']) => {
      if (settled) return;
      settled = true;
      try {
        subClient?.end(true);
      } catch {
        // ignore
      }
      try {
        pubClient?.end(true);
      } catch {
        // ignore
      }
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        mode: canUseDualClients ? 'WSS_TO_TCP_2WAY' : 'SINGLE_CLIENT_LOOPBACK',
        latencyMs: Date.now() - t0,
        error: 'หมดเวลาเชื่อมต่อ MQTT (6 วินาที) — ตรวจสอบ Username/Password, Client ID หรือ WSS URL',
      });
    }, 6000);

    const commonOpts = {
      username: cfg.username?.trim() || undefined,
      password: cfg.password?.trim() || undefined,
      clean: true,
      connectTimeout: 4500,
      reconnectPeriod: 0,
    };

    let subClient: mqtt.MqttClient | null = null;
    let pubClient: mqtt.MqttClient | null = null;

    if (canUseDualClients) {
      let subReady = false;
      let pubReady = false;
      const sendIfReady = () => {
        if (subReady && pubReady && pubClient) {
          pubClient.publish(probeTopic, testPayload, { qos: 0 });
        }
      };

      subClient = mqtt.connect(subUrl, {
        ...commonOpts,
        clientId: `krupock_kb_${Math.random().toString(36).slice(2, 7)}`,
      });
      pubClient = mqtt.connect(pubUrl, {
        ...commonOpts,
        clientId: `krupock_web_${Math.random().toString(36).slice(2, 7)}`,
      });

      subClient.on('connect', () => {
        subClient!.subscribe(probeTopic, { qos: 0 }, (err) => {
          if (err) {
            clearTimeout(timer);
            finish({
              ok: false,
              mode: 'WSS_TO_TCP_2WAY',
              latencyMs: Date.now() - t0,
              error: `Subscribe Topic ขาลงไม่สำเร็จ: ${err.message}`,
            });
            return;
          }
          subReady = true;
          sendIfReady();
        });
      });
      pubClient.on('connect', () => {
        pubReady = true;
        sendIfReady();
      });
      subClient.on('message', (t, buf) => {
        if (t === probeTopic && buf.toString() === testPayload) {
          clearTimeout(timer);
          finish({
            ok: true,
            mode: 'WSS_TO_TCP_2WAY',
            latencyMs: Date.now() - t0,
            receivedPayload: buf.toString(),
          });
        }
      });
      subClient.on('error', (err) => {
        clearTimeout(timer);
        finish({
          ok: false,
          mode: 'WSS_TO_TCP_2WAY',
          latencyMs: Date.now() - t0,
          error: `TCP Subscriber (${subUrl}): ${err.message}`,
        });
      });
      pubClient.on('error', (err) => {
        clearTimeout(timer);
        finish({
          ok: false,
          mode: 'WSS_TO_TCP_2WAY',
          latencyMs: Date.now() - t0,
          error: `WSS Publisher (${pubUrl}): ${err.message}`,
        });
      });
    } else {
      // Single-client loopback (safe for NETPIE 2020 exact Client ID)
      const targetTopic = cfg.provider === 'NETPIE_2020' ? controlTopic : probeTopic;
      subClient = mqtt.connect(subUrl, {
        ...commonOpts,
        clientId: resolveClientId(cfg, Math.random().toString(36).slice(2, 7)),
      });
      subClient.on('connect', () => {
        subClient!.subscribe(targetTopic, { qos: 0 }, (err) => {
          if (err) {
            clearTimeout(timer);
            finish({
              ok: false,
              mode: 'SINGLE_CLIENT_LOOPBACK',
              latencyMs: Date.now() - t0,
              error: `Subscribe ${targetTopic} ไม่สำเร็จ: ${err.message}`,
            });
            return;
          }
          subClient!.publish(targetTopic, testPayload, { qos: 0 });
        });
      });
      subClient.on('message', (t, buf) => {
        if (t === targetTopic) {
          clearTimeout(timer);
          finish({
            ok: true,
            mode: 'SINGLE_CLIENT_LOOPBACK',
            latencyMs: Date.now() - t0,
            receivedPayload: buf.toString(),
          });
        }
      });
      subClient.on('error', (err) => {
        clearTimeout(timer);
        finish({
          ok: false,
          mode: 'SINGLE_CLIENT_LOOPBACK',
          latencyMs: Date.now() - t0,
          error: err.message,
        });
      });
    }
  });

  if (downlinkRoundtrip.ok) {
    adviceTh.unshift(
      `✅ ทดสอบรับ-ส่งจริงผ่าน 100%! (${downlinkRoundtrip.mode === 'WSS_TO_TCP_2WAY' ? 'หน้าเว็บ WSS → Topic ขาลง → บอร์ด KidBright TCP ' + tcpPort : 'เชื่อมต่อ Broker สำเร็จ'} ใช้เวลา ${downlinkRoundtrip.latencyMs} ms)`
    );
  } else {
    adviceTh.unshift(
      `❌ ทดสอบรับ-ส่งไม่สำเร็จ: ${downlinkRoundtrip.error || 'ไม่สามารถส่งแพ็กเก็ตได้'}`
    );
  }

  return {
    ok: tcpCheck.ok && downlinkRoundtrip.ok,
    provider: cfg.provider,
    tcpHost,
    tcpPort,
    wsUrl,
    controlTopic,
    simpleControlTopic,
    tcpCheck,
    downlinkRoundtrip,
    microBlockCompatible,
    adviceTh,
  };
}

export async function benchmarkAlternativeBrokers(shareCode: string) {
  const slug = (shareCode || 'hadket-m3-g1').replace(/[^a-zA-Z0-9_-]/g, '');
  const presets: Array<{
    provider: IotMqttBrokerConfig['provider'];
    label: string;
    tcpHost: string;
    tcpPort: number;
    wsUrl: string;
    microBlockReady: boolean;
    requiresAuth: boolean;
  }> = [
    {
      provider: 'EMQX_PUBLIC',
      label: 'EMQX Public (แนะนำสูงสุดสำหรับ microBlock IDE)',
      tcpHost: 'broker.emqx.io',
      tcpPort: 1883,
      wsUrl: 'wss://broker.emqx.io:8084/mqtt',
      microBlockReady: true,
      requiresAuth: false,
    },
    {
      provider: 'HIVEMQ_PUBLIC',
      label: 'HiveMQ Public (เร็ว เสถียร ไม่ต้องใส่รหัส)',
      tcpHost: 'broker.hivemq.com',
      tcpPort: 1883,
      wsUrl: 'wss://broker.hivemq.com:8884/mqtt',
      microBlockReady: true,
      requiresAuth: false,
    },
    {
      provider: 'NETPIE_2020',
      label: 'NETPIE 2020 (NECTEC ไทย · ต้องใช้ Device ID/Token/Secret)',
      tcpHost: 'broker.netpie.io',
      tcpPort: 1883,
      wsUrl: 'wss://mqtt.netpie.io/mqtt',
      microBlockReady: true,
      requiresAuth: true,
    },
  ];

  const results = await Promise.all(
    presets.map(async (p) => {
      if (p.requiresAuth) {
        const tcpCheck = await testTcpPortReachability(p.tcpHost, p.tcpPort);
        return {
          ...p,
          tcpOk: tcpCheck.ok,
          tcpLatencyMs: tcpCheck.latencyMs,
          roundtripOk: null as boolean | null,
          roundtripLatencyMs: 0,
          noteTh: tcpCheck.ok
            ? `TCP ${p.tcpPort} ตอบกลับ ${tcpCheck.latencyMs}ms (ต้องใส่ Client ID + Token + Secret ของ NETPIE 2020)`
            : `TCP ไม่ตอบสนอง (${tcpCheck.error})`,
        };
      }
      const report = await testMqttBrokerConnection({
        provider: p.provider,
        wsUrl: p.wsUrl,
        tcpHost: p.tcpHost,
        tcpPort: p.tcpPort,
        useTls: false,
        username: '',
        password: '',
        clientIdPrefix: `krupock_${slug}`,
        sensorTopic: `krupock/${slug}/farm/sensor`,
        controlTopic: `krupock/${slug}/farm/control`,
        simpleControlTopic: `krupock/${slug}/farm/control/cmd`,
        controlPayloadFormat: 'JSON_AND_CMD',
        autoConnectWs: true,
        autoPublishFromServer: true,
        dbLogIntervalMin: 10,
      });
      return {
        ...p,
        tcpOk: report.tcpCheck.ok,
        tcpLatencyMs: report.tcpCheck.latencyMs,
        roundtripOk: report.downlinkRoundtrip.ok,
        roundtripLatencyMs: report.downlinkRoundtrip.latencyMs,
        noteTh: report.ok
          ? `ผ่าน 2 ทาง (WSS → Topic ขาลง → TCP ${p.tcpPort}) ใน ${report.downlinkRoundtrip.latencyMs}ms`
          : report.downlinkRoundtrip.error || report.tcpCheck.error || 'ไม่ตอบสนอง',
      };
    })
  );

  return results;
}

// ============================================================================
// 4. TELEGRAM BOT API HELPER (แจ้งเตือนความชื้นต่ำ + สั่งงานเปิด-ปิดวาล์ว 2 ทาง)
// ============================================================================
export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  inlineKeyboard?: Array<Array<{ text: string; callback_data: string }>>
): Promise<{ ok: boolean; error?: string; messageId?: number }> {
  const token = (botToken || '').trim();
  const targetChat = (chatId || '').trim();
  if (!token || !targetChat) {
    return { ok: false, error: 'ยังไม่ได้ตั้งค่า Telegram Bot Token หรือ Chat ID' };
  }
  try {
    const body: Record<string, unknown> = {
      chat_id: targetChat,
      text,
      parse_mode: 'HTML',
    };
    if (inlineKeyboard && inlineKeyboard.length > 0) {
      body.reply_markup = { inline_keyboard: inlineKeyboard };
    }
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
    }
    return { ok: true, messageId: data.result?.message_id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Telegram request failed' };
  }
}

export async function registerTelegramWebhook(
  botToken: string,
  webhookUrl: string
): Promise<{ ok: boolean; botUsername?: string; description?: string; error?: string }> {
  const token = (botToken || '').trim();
  if (!token) return { ok: false, error: 'กรุณาระบุ Bot Token จาก @BotFather ก่อน' };
  try {
    const meRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`, {
      signal: AbortSignal.timeout(8000),
    });
    const meJson = (await meRes.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { username?: string };
    };
    if (!meRes.ok || !meJson.ok) {
      return { ok: false, error: meJson.description || 'Bot Token ไม่ถูกต้อง' };
    }

    const hookRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: webhookUrl,
        allowed_updates: ['message', 'callback_query'],
      }),
      signal: AbortSignal.timeout(8000),
    });
    const hookJson = (await hookRes.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };
    if (!hookRes.ok || !hookJson.ok) {
      return { ok: false, error: hookJson.description || 'ตั้งค่า Webhook ไม่สำเร็จ' };
    }
    return {
      ok: true,
      botUsername: meJson.result?.username || '',
      description: hookJson.description || 'Webhook registered',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ไม่สามารถติดต่อ Telegram API ได้' };
  }
}

export async function getTelegramBotWebhookStatus(
  botToken: string,
  expectedWebhookUrl: string
): Promise<{
  ok: boolean;
  configured: boolean;
  botUsername: string;
  registeredWebhookUrl: string;
  expectedWebhookUrl: string;
  urlMatches: boolean;
  hasApexRedirectIssue: boolean;
  pendingUpdateCount: number;
  lastErrorDate: string | null;
  lastErrorMessage: string | null;
  error?: string;
}> {
  const token = (botToken || '').trim();
  if (!token) {
    return {
      ok: false,
      configured: false,
      botUsername: '',
      registeredWebhookUrl: '',
      expectedWebhookUrl,
      urlMatches: false,
      hasApexRedirectIssue: false,
      pendingUpdateCount: 0,
      lastErrorDate: null,
      lastErrorMessage: null,
      error: 'ยังไม่ได้กรอก Bot Token จาก @BotFather',
    };
  }
  try {
    const [meRes, infoRes] = await Promise.all([
      fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`, {
        signal: AbortSignal.timeout(8000),
      }),
      fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getWebhookInfo`, {
        signal: AbortSignal.timeout(8000),
      }),
    ]);
    const meJson = (await meRes.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { username?: string };
    };
    const infoJson = (await infoRes.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: {
        url?: string;
        pending_update_count?: number;
        last_error_date?: number;
        last_error_message?: string;
      };
    };
    if (!meRes.ok || !meJson.ok) {
      return {
        ok: false,
        configured: true,
        botUsername: '',
        registeredWebhookUrl: '',
        expectedWebhookUrl,
        urlMatches: false,
        hasApexRedirectIssue: false,
        pendingUpdateCount: 0,
        lastErrorDate: null,
        lastErrorMessage: null,
        error: meJson.description || 'Bot Token ไม่ถูกต้อง',
      };
    }
    const regUrl = String(infoJson.result?.url || '').trim();
    const hasApexRedirectIssue = /^https?:\/\/krupock\.com\//i.test(regUrl);
    const urlMatches = regUrl === expectedWebhookUrl;
    const lastErrTs = infoJson.result?.last_error_date;
    return {
      ok: true,
      configured: true,
      botUsername: meJson.result?.username || '',
      registeredWebhookUrl: regUrl,
      expectedWebhookUrl,
      urlMatches,
      hasApexRedirectIssue,
      pendingUpdateCount: Number(infoJson.result?.pending_update_count || 0),
      lastErrorDate: lastErrTs ? new Date(lastErrTs * 1000).toISOString() : null,
      lastErrorMessage: infoJson.result?.last_error_message || null,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      botUsername: '',
      registeredWebhookUrl: '',
      expectedWebhookUrl,
      urlMatches: false,
      hasApexRedirectIssue: false,
      pendingUpdateCount: 0,
      lastErrorDate: null,
      lastErrorMessage: null,
      error: err instanceof Error ? err.message : 'ไม่สามารถติดต่อ Telegram API ได้',
    };
  }
}

export function buildTelegramControlKeyboard() {
  return [
    [
      { text: '💧 เปิดรดน้ำ 3 นาที', callback_data: '/on 3' },
      { text: '🛑 ปิดวาล์วทันที', callback_data: '/off' },
    ],
    [
      { text: '📊 ดูสถานะแปลง', callback_data: '/status' },
      { text: '🤖 โหมด AUTO', callback_data: '/auto' },
    ],
  ];
}

// ============================================================================
// 5. GEMINI AI CROP GROWTH & MOISTURE ADVISOR (7-Day Database Synthesis)
// ============================================================================
export async function runGeminiCropGrowthAnalysis(
  db: PlatformDatabase,
  project: IotFarmProjectEntity,
  analytics: SevenDayGrowthAnalytics,
  stage: CropStageSnapshot
): Promise<IotAiGrowthAdvice> {
  hydrateProjectHybridConfig(project);
  const crop = project.cropProfile!;
  const nowIso = new Date().toISOString();

  // Compute smart deterministic recommendation first (also used as baseline / fallback)
  const idealMin = Math.max(
    crop.optimalMoistureMin - 5,
    Math.min(
      crop.optimalMoistureMax - 12,
      analytics.fastDryingDetected
        ? Math.max(project.autoMoistureMin + 3, crop.optimalMoistureMin)
        : crop.optimalMoistureMin
    )
  );
  const idealMax = Math.max(idealMin + 15, crop.optimalMoistureMax);

  let score = 88;
  if (analytics.fastDryingDetected) score -= 12;
  if (!stage.moistureInRange) score -= 10;
  if (!stage.tempInRange) score -= 8;
  if (!stage.lightInRange) score -= 6;
  score = Math.max(45, Math.min(98, score));
  const fallbackGrade: IotAiGrowthAdvice['healthGrade'] =
    score >= 85 ? 'ดีเยี่ยม' : score >= 72 ? 'ดี' : score >= 58 ? 'ควรเฝ้าระวัง' : 'เร่งแก้ไข';

  const fallbackAdvice: IotAiGrowthAdvice = {
    generatedAt: nowIso,
    engine: 'SMART_AGRONOMY_FALLBACK',
    modelUsed: 'KRUPOCK Agronomy Rule Engine v3',
    healthScore: score,
    healthGrade: fallbackGrade,
    summaryTh: analytics.fastDryingDetected
      ? `แปลง "${crop.cropName}" อายุ ${stage.ageDays} วัน (${stage.stageTitleTh}) พบความชื้นลดลงเร็วในช่วงบ่ายเหลือเฉลี่ย ${analytics.avgAfternoonMoisture7d}% (อุณหภูมิสูงสุด ${analytics.peakTemp7d}°C) แนะนำปรับเกณฑ์รดน้ำอัตโนมัติเพิ่มเป็น ${idealMin}%–${idealMax}%`
      : `แปลง "${crop.cropName}" อายุ ${stage.ageDays} วัน (${stage.stageTitleTh}) มีความชื้นเฉลี่ย 7 วันอยู่ที่ ${analytics.avgMoisture7d}% อุณหภูมิเฉลี่ย ${analytics.avgTemp7d}°C แสงเฉลี่ย ${analytics.avgLight7d} Lux อยู่ในเกณฑ์เหมาะสมต่อการเจริญเติบโต`,
    dryingPatternTh: analytics.fastDryingSummaryTh,
    growthStageAdviceTh: stage.stageCareTipTh,
    recommendedAutoMin: Math.round(idealMin),
    recommendedAutoMax: Math.round(idealMax),
    actionChecklist: [
      analytics.fastDryingDetected
        ? `ปรับเกณฑ์ Auto เปิดโซลินอยด์วาล์วเป็นต่ำกว่า ${Math.round(idealMin)}% และเพิ่มรอบพ่นน้ำสั้น 2 นาทีเวลา 13:30 น.`
        : `คงเกณฑ์ Auto เปิดวาล์วที่ ${Math.round(idealMin)}%–${Math.round(idealMax)}% และตรวจเช็กหัวพ่นน้ำทุก 3 วัน`,
      `ติดตามการเจริญเติบโตของ ${crop.cropName} (${stage.stageTitleTh}) เหลืออีก ${stage.daysRemaining} วันถึงวันเก็บเกี่ยว (${stage.expectedHarvestDate})`,
      analytics.peakTemp7d > crop.optimalTempMax
        ? `อุณหภูมิสูงสุด ${analytics.peakTemp7d}°C เกินค่าเหมาะของพืช (${crop.optimalTempMax}°C) แนะนำกางสแลนพรางแสง 50% ช่วงเที่ยง–บ่าย`
        : `อุณหภูมิและแสง (เฉลี่ย ${analytics.avgLight7d} Lux) เหมาะสมกับการสังเคราะห์แสง`,
      `ตั้งรอบบันทึกข้อมูลลงฐานข้อมูลทุก ${project.mqttConfig?.dbLogIntervalMin || 10} นาที และเปิดแจ้งเตือน Telegram เมื่อดินแห้งกว่า ${Math.round(idealMin)}%`,
    ],
  };

  const apiKey = getEffectiveGeminiApiKey(db);
  if (!apiKey) {
    return fallbackAdvice;
  }

  try {
    const modelName = db.aiVoiceConfig?.gemini_chat_model || 'gemini-4-hydrogen';
    const ai = new GoogleGenAI({ apiKey });
    const promptPayload = {
      projectName: project.projectName,
      gradeLevel: project.gradeLevel,
      crop: {
        name: crop.cropName,
        plantedDate: crop.plantedDate,
        ageDays: stage.ageDays,
        currentWeek: stage.currentWeek,
        totalWeeks: stage.totalWeeks,
        stageTitleTh: stage.stageTitleTh,
        optimalMoisture: `${crop.optimalMoistureMin}-${crop.optimalMoistureMax}%`,
        optimalTemp: `${crop.optimalTempMin}-${crop.optimalTempMax}C`,
        optimalLight: `${crop.optimalLightMin}-${crop.optimalLightMax} Lux`,
      },
      currentAutoRule: {
        mode: project.controlMode,
        autoMoistureMin: project.autoMoistureMin,
        autoMoistureMax: project.autoMoistureMax,
      },
      latestSensor: project.latestTelemetry,
      sevenDaySummary: {
        totalSamples: analytics.totalSamples,
        avgMoisture7d: analytics.avgMoisture7d,
        avgMorningMoisture7d: analytics.avgMorningMoisture7d,
        avgAfternoonMoisture7d: analytics.avgAfternoonMoisture7d,
        afternoonDropPct: analytics.afternoonDropPct,
        avgTemp7d: analytics.avgTemp7d,
        peakTemp7d: analytics.peakTemp7d,
        avgLight7d: analytics.avgLight7d,
        totalWaterings7d: analytics.totalWaterings7d,
        dailySeries: analytics.dailySeries,
      },
    };

    const interaction = await ai.interactions.create({
      model: modelName,
      system_instruction:
        'คุณคือผู้เชี่ยวชาญด้านเกษตรอัจฉริยะ (Smart Farm Agronomist) และที่ปรึกษาโครงงาน IoT KidBright สำหรับนักเรียนชั้น ม.3 โรงเรียนบ้านหาดเค็ด จ.น่าน วิเคราะห์ข้อมูลเซนเซอร์ย้อนหลัง 7 วัน (ความชื้นดิน, อุณหภูมิ LM73, แสง LDR, จำนวนครั้งรดน้ำ) เทียบกับอายุและชนิดพืช ตอบเป็น JSON ภาษาไทยที่กระชับ ชัดเจน และนำไปปฏิบัติจริงได้ทันที',
      input: `วิเคราะห์สภาพแปลงผักและแนะนำการปรับเกณฑ์รดน้ำอัตโนมัติจากข้อมูล 7 วันนี้:\n${JSON.stringify(promptPayload)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            healthScore: { type: 'number', description: 'คะแนนสุขภาพแปลง 0-100' },
            healthGrade: {
              type: 'string',
              enum: ['ดีเยี่ยม', 'ดี', 'ควรเฝ้าระวัง', 'เร่งแก้ไข'],
            },
            summaryTh: {
              type: 'string',
              description: 'สรุปสภาพแปลงและคำแนะนำหลักภาษาไทย 2-3 ประโยคพร้อมตัวเลขจริง',
            },
            dryingPatternTh: {
              type: 'string',
              description: 'วิเคราะห์ช่วงเวลาที่ดินแห้งเร็วผิดปกติจากข้อมูลเช้า-บ่ายและอุณหภูมิ',
            },
            growthStageAdviceTh: {
              type: 'string',
              description: 'คำแนะนำการดูแลพืชตามระยะการเจริญเติบโตในสัปดาห์ปัจจุบัน',
            },
            recommendedAutoMin: { type: 'number', description: 'ค่าความชื้นขั้นต่ำ (%) ที่แนะนำให้เปิดวาล์ว' },
            recommendedAutoMax: { type: 'number', description: 'ค่าความชื้นสูงสุด (%) ที่แนะนำให้ปิดวาล์ว' },
            actionChecklist: {
              type: 'array',
              items: { type: 'string' },
              description: 'รายการปฏิบัติ 3-4 ข้อสำหรับนักเรียน ม.3',
            },
          },
          required: [
            'healthScore',
            'healthGrade',
            'summaryTh',
            'dryingPatternTh',
            'growthStageAdviceTh',
            'recommendedAutoMin',
            'recommendedAutoMax',
            'actionChecklist',
          ],
        },
      },
    });

    const rawText = (interaction.output_text || '').trim();
    if (!rawText) return fallbackAdvice;
    const parsed = JSON.parse(rawText) as Partial<IotAiGrowthAdvice>;
    const recMin = Math.max(20, Math.min(75, Math.round(Number(parsed.recommendedAutoMin) || idealMin)));
    const recMax = Math.max(recMin + 10, Math.min(95, Math.round(Number(parsed.recommendedAutoMax) || idealMax)));
    return {
      generatedAt: nowIso,
      engine: 'GEMINI_AI',
      modelUsed: modelName,
      healthScore: Math.max(0, Math.min(100, Math.round(Number(parsed.healthScore) || score))),
      healthGrade:
        parsed.healthGrade === 'ดีเยี่ยม' ||
        parsed.healthGrade === 'ดี' ||
        parsed.healthGrade === 'ควรเฝ้าระวัง' ||
        parsed.healthGrade === 'เร่งแก้ไข'
          ? parsed.healthGrade
          : fallbackGrade,
      summaryTh: String(parsed.summaryTh || fallbackAdvice.summaryTh),
      dryingPatternTh: String(parsed.dryingPatternTh || fallbackAdvice.dryingPatternTh),
      growthStageAdviceTh: String(parsed.growthStageAdviceTh || fallbackAdvice.growthStageAdviceTh),
      recommendedAutoMin: recMin,
      recommendedAutoMax: recMax,
      actionChecklist:
        Array.isArray(parsed.actionChecklist) && parsed.actionChecklist.length > 0
          ? parsed.actionChecklist.map(String).slice(0, 5)
          : fallbackAdvice.actionChecklist,
    };
  } catch (err) {
    console.warn('[IoT AI] Gemini analysis fallback triggered:', err instanceof Error ? err.message : err);
    return fallbackAdvice;
  }
}
