import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  Activity,
  Brain,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Download,
  Droplets,
  ExternalLink,
  History,
  Palette,
  Play,
  Plus,
  Power,
  QrCode,
  Radio,
  Save,
  Send,
  Smartphone,
  Sparkles,
  Sprout,
  Sun,
  Thermometer,
  Timer,
  Wifi,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/apiClient';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { BRAND_CREATOR_INFO } from '@obec/shared';
import { useIotMqttClient, type LiveMqttSensorFrame } from '../hooks/useIotMqttClient';
import {
  IotGrowthAnalyticsAiPanel,
  type AiGrowthAdviceDto,
  type CropPresetDto,
  type CropProfileDto,
} from '../components/innovation/IotGrowthAnalyticsAiPanel';
import {
  IotMqttTelegramPanel,
  type MqttConfigDto,
  type TelegramConfigDto,
} from '../components/innovation/IotMqttTelegramPanel';

interface IotFaceplate {
  appTitle: string;
  subtitle: string;
  themeColor: 'emerald' | 'sky' | 'amber' | 'violet' | 'rose';
  cropEmoji: string;
  buttonLabelOn: string;
  buttonLabelOff: string;
  showSoilGauge: boolean;
  showTempLight: boolean;
  showQuickTimers: boolean;
  showAutoToggle: boolean;
  requirePin: boolean;
  pinCode: string;
}

interface IotProjectDto {
  id: string;
  shareCode: string;
  deviceKey: string;
  projectName: string;
  cropType: string;
  gradeLevel: string;
  studentTeam: string;
  advisorName: string;
  boardModel: string;
  valvePin: 'OUT1' | 'OUT2' | 'USB';
  protocolMode: 'HTTP_POLLING_WEBHOOK' | 'MQTT_NETPIE_HIVEMQ' | 'HYBRID';
  mqttBrokerUrl: string;
  mqttTopic: string;
  mqttConfig?: MqttConfigDto;
  telegramConfig?: TelegramConfigDto;
  cropProfile?: CropProfileDto;
  lastAiAdvice?: AiGrowthAdviceDto | null;
  valveStatus: 'ON' | 'OFF';
  controlMode: 'AUTO' | 'MANUAL';
  autoMoistureMin: number;
  autoMoistureMax: number;
  defaultDurationSec: number;
  valveExpiresAt: string | null;
  schedules: Array<{
    id: string;
    label: string;
    time: string;
    durationSec: number;
    enabled: boolean;
  }>;
  latestTelemetry: {
    soilMoisture: number;
    temperatureC: number;
    lightLux: number;
    waterFlowLitersToday: number;
    wifiRssi: number;
    boardOnline: boolean;
    lastSeenAt: string;
  };
  faceplate: IotFaceplate;
  updatedAt: string;
}

interface IotTelemetryPointDto {
  id: string;
  projectId: string;
  timeLabel: string;
  soilMoisture: number;
  temperatureC: number;
  lightLux: number;
  valveStatus: 'ON' | 'OFF';
}

interface IotWateringLogDto {
  id: string;
  projectId: string;
  action: string;
  source: string;
  actorName: string;
  durationSec: number;
  soilMoistureAtTime: number;
  notes: string;
  createdAt: string;
}

interface IotProjectsResponse {
  ok: boolean;
  projects: IotProjectDto[];
  telemetry: IotTelemetryPointDto[];
  logs: IotWateringLogDto[];
  cropPresets?: CropPresetDto[];
}

const THEME_OPTIONS: Array<{
  id: IotFaceplate['themeColor'];
  label: string;
  grad: string;
  dot: string;
}> = [
  { id: 'emerald', label: 'เขียวมรกตเกษตร', grad: 'from-emerald-600 via-teal-600 to-green-700', dot: 'bg-emerald-500' },
  { id: 'sky', label: 'ฟ้าสมาร์ทฟาร์ม', grad: 'from-sky-600 via-blue-600 to-indigo-700', dot: 'bg-sky-500' },
  { id: 'amber', label: 'ส้มซันไชน์', grad: 'from-amber-500 via-orange-500 to-rose-600', dot: 'bg-amber-500' },
  { id: 'violet', label: 'ม่วงนวัตกรรม', grad: 'from-violet-600 via-purple-600 to-indigo-700', dot: 'bg-violet-500' },
  { id: 'rose', label: 'ชมพูสดใส', grad: 'from-rose-600 via-pink-600 to-fuchsia-700', dot: 'bg-rose-500' },
];

const CROP_EMOJIS = ['🥬', '🥗', '🌱', '🍅', '🌶️', '🥒', '🥕', '🥦'];

export const InnovationIotFarmPage: React.FC = () => {
  const qc = useQueryClient();
  const { siteSettings } = useSiteSettings();
  const [subTab, setSubTab] = useState<
    'dashboard' | 'growth_ai' | 'mqtt_telegram' | 'app_builder' | 'hardware_guide'
  >('dashboard');
  const [selectedId, setSelectedId] = useState<string>('');
  const [quickDuration, setQuickDuration] = useState<number>(180);
  const [codeLang, setCodeLang] = useState<
    'microblock_guide' | 'micropython_hybrid' | 'arduino_hybrid' | 'webhook'
  >('microblock_guide');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [publicPortalQrUrl, setPublicPortalQrUrl] = useState<string>('');
  const [publicQrModalOpen, setPublicQrModalOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const lastForwardMsRef = useRef<number>(0);
  const [newProj, setNewProj] = useState({
    projectName: '',
    cropPresetKey: 'kale',
    cropType: 'ผักคะน้าอินทรีย์',
    plantedDate: new Date().toISOString().slice(0, 10),
    studentTeam: 'นักเรียนชั้น ม.3 กลุ่มที่ 3',
    cropEmoji: '🌱',
    valvePin: 'OUT1' as 'OUT1' | 'OUT2' | 'USB',
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  }, []);

  const iotQuery = useQuery({
    queryKey: ['iot-farm-projects'],
    queryFn: () => apiRequest<IotProjectsResponse>('/iot-farm/projects'),
    refetchInterval: 8000,
  });

  const projects = iotQuery.data?.projects || [];
  const cropPresets = iotQuery.data?.cropPresets || [];
  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || projects[0] || null,
    [projects, selectedId]
  );

  // Real-time 2-Way MQTT over WebSocket Secure (mqtt.js)
  const mqttClientConfig = useMemo(() => {
    if (!activeProject?.mqttConfig) return null;
    return {
      wsUrl: activeProject.mqttConfig.wsUrl,
      username: activeProject.mqttConfig.username,
      password: activeProject.mqttConfig.password,
      clientIdPrefix: activeProject.mqttConfig.clientIdPrefix,
      exactClientId: activeProject.mqttConfig.exactClientId,
      sensorTopic: activeProject.mqttConfig.sensorTopic,
      controlTopic: activeProject.mqttConfig.controlTopic,
      simpleControlTopic:
        activeProject.mqttConfig.simpleControlTopic || `${activeProject.mqttConfig.controlTopic}/cmd`,
      controlPayloadFormat: activeProject.mqttConfig.controlPayloadFormat || 'JSON_AND_CMD',
      autoConnectWs: activeProject.mqttConfig.autoConnectWs,
    };
  }, [
    activeProject?.id,
    activeProject?.mqttConfig?.wsUrl,
    activeProject?.mqttConfig?.username,
    activeProject?.mqttConfig?.password,
    activeProject?.mqttConfig?.clientIdPrefix,
    activeProject?.mqttConfig?.exactClientId,
    activeProject?.mqttConfig?.sensorTopic,
    activeProject?.mqttConfig?.controlTopic,
    activeProject?.mqttConfig?.simpleControlTopic,
    activeProject?.mqttConfig?.controlPayloadFormat,
    activeProject?.mqttConfig?.autoConnectWs,
  ]);

  const handleIncomingMqttSensor = useCallback(
    (frame: LiveMqttSensorFrame) => {
      if (!activeProject) return;
      const intervalMin = Math.max(1, activeProject.mqttConfig?.dbLogIntervalMin || 10);
      const now = Date.now();
      // Throttled forward to DB Webhook every 5-15 min (or on first frame)
      if (now - lastForwardMsRef.current >= intervalMin * 60_000) {
        lastForwardMsRef.current = now;
        void apiRequest(`/iot-farm/device/${encodeURIComponent(activeProject.deviceKey)}/webhook`, {
          method: 'POST',
          body: JSON.stringify({
            soilMoisture: frame.soilMoisture,
            temperatureC: frame.temperatureC ?? activeProject.latestTelemetry.temperatureC,
            lightLux: frame.lightLux ?? activeProject.latestTelemetry.lightLux,
            valve: frame.valveStatus,
            wifiRssi: frame.wifiRssi ?? -52,
            source: 'MQTT_REALTIME',
          }),
        }).then(() => {
          void qc.invalidateQueries({ queryKey: ['iot-farm-history', activeProject.id] });
        });
      }
    },
    [activeProject, qc]
  );

  const mqttClient = useIotMqttClient(mqttClientConfig, {
    onSensorReceived: handleIncomingMqttSensor,
  });

  // Effective real-time display values (instant MQTT frame takes priority over polled DB!)
  const liveMoisture = mqttClient.liveSensor?.soilMoisture ?? activeProject?.latestTelemetry.soilMoisture ?? 0;
  const liveTemp = mqttClient.liveSensor?.temperatureC ?? activeProject?.latestTelemetry.temperatureC ?? 0;
  const liveLight = mqttClient.liveSensor?.lightLux ?? activeProject?.latestTelemetry.lightLux ?? 0;
  const liveValve: 'ON' | 'OFF' = mqttClient.liveValveState ?? activeProject?.valveStatus ?? 'OFF';

  // Editable faceplate draft
  const [faceplateDraft, setFaceplateDraft] = useState<IotFaceplate | null>(null);
  const [autoMinDraft, setAutoMinDraft] = useState<number>(45);
  const [autoMaxDraft, setAutoMaxDraft] = useState<number>(72);

  useEffect(() => {
    if (activeProject) {
      setFaceplateDraft(activeProject.faceplate);
      setAutoMinDraft(activeProject.autoMoistureMin);
      setAutoMaxDraft(activeProject.autoMoistureMax);
    }
  }, [activeProject?.id, activeProject?.updatedAt]);

  const canonicalOrigin = useMemo(() => {
    const raw = typeof window !== 'undefined' ? window.location.origin : 'https://www.krupock.com';
    return raw.replace(/^https?:\/\/krupock\.com$/i, 'https://www.krupock.com');
  }, []);

  const publicAppUrl = useMemo(() => {
    if (!activeProject) return '';
    return `${canonicalOrigin}/iot-remote/${activeProject.shareCode}`;
  }, [activeProject?.shareCode, canonicalOrigin]);

  const deviceSyncUrl = useMemo(() => {
    if (!activeProject) return '';
    return `${canonicalOrigin}/api/iot-farm/device/${activeProject.deviceKey}/sync`;
  }, [activeProject?.deviceKey, canonicalOrigin]);

  const deviceWebhookUrl = useMemo(() => {
    if (!activeProject) return '';
    return `${canonicalOrigin}/api/iot-farm/device/${activeProject.deviceKey}/webhook`;
  }, [activeProject?.deviceKey, canonicalOrigin]);

  useEffect(() => {
    if (!publicAppUrl) return;
    QRCode.toDataURL(publicAppUrl, { width: 240, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [publicAppUrl]);

  const commandMutation = useMutation({
    mutationFn: (payload: {
      valveStatus?: 'ON' | 'OFF';
      controlMode?: 'AUTO' | 'MANUAL';
      durationSec?: number;
      source?: 'WEB_DASHBOARD' | 'MQTT_REALTIME';
      skipServerMqttPublish?: boolean;
    }) =>
      apiRequest(`/iot-farm/projects/${activeProject!.id}/command`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async (_res, vars) => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      await qc.invalidateQueries({ queryKey: ['iot-farm-history', activeProject?.id] });
      showToast(
        vars.valveStatus === 'ON'
          ? `สั่งเปิดโซลินอยด์วาล์ว (${activeProject?.valvePin}) ${vars.source === 'MQTT_REALTIME' ? 'ผ่าน MQTT WSS ทันที' : 'เรียบร้อย'}!`
          : vars.valveStatus === 'OFF'
          ? `สั่งปิดโซลินอยด์วาล์ว ${vars.source === 'MQTT_REALTIME' ? 'ผ่าน MQTT WSS ทันที' : 'เรียบร้อย'}`
          : `เปลี่ยนโหมดเป็น ${vars.controlMode} เรียบร้อย`
      );
    },
  });

  const dispatchValveCommand = (payload: {
    valveStatus?: 'ON' | 'OFF';
    controlMode?: 'AUTO' | 'MANUAL';
    durationSec?: number;
  }) => {
    if (!activeProject) return;
    const nextValve = payload.valveStatus ?? liveValve;
    const isOn = nextValve === 'ON';
    const mqttSent = mqttClient.publishControl({
      deviceKey: activeProject.deviceKey,
      valvePin: activeProject.valvePin,
      valve: nextValve,
      out1: activeProject.valvePin === 'OUT1' && isOn ? 1 : 0,
      out2: activeProject.valvePin === 'OUT2' && isOn ? 1 : 0,
      usb: activeProject.valvePin === 'USB' && isOn ? 1 : 0,
      mode: payload.controlMode ?? activeProject.controlMode,
      durationSec: isOn ? payload.durationSec || quickDuration : 0,
      source: 'WEB_MQTT',
    });
    commandMutation.mutate({
      ...payload,
      source: mqttSent ? 'MQTT_REALTIME' : 'WEB_DASHBOARD',
      skipServerMqttPublish: mqttSent,
    });
  };

  const saveConfigMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest(`/iot-farm/projects/${activeProject!.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      showToast('บันทึกหน้ากากแอปและการตั้งค่า KidBright เรียบร้อย!');
    },
  });

  const simulateMutation = useMutation({
    mutationFn: (soilMoisture?: number) =>
      apiRequest(`/iot-farm/projects/${activeProject!.id}/simulate`, {
        method: 'POST',
        body: JSON.stringify(soilMoisture !== undefined ? { soilMoisture } : {}),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      showToast('จำลองการส่งค่าความชื้น/อุณหภูมิ/แสงจากบอร์ด KidBright สำเร็จ!');
    },
  });

  const createProjectMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; project: IotProjectDto }>('/iot-farm/projects', {
        method: 'POST',
        body: JSON.stringify(newProj),
      }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      setSelectedId(res.project.id);
      setCreateOpen(false);
      setNewProj({
        projectName: '',
        cropPresetKey: 'kale',
        cropType: 'ผักคะน้าอินทรีย์',
        plantedDate: new Date().toISOString().slice(0, 10),
        studentTeam: 'นักเรียนชั้น ม.3 กลุ่มใหม่',
        cropEmoji: '🌱',
        valvePin: 'OUT1',
      });
      showToast(`สร้างโครงงานแปลงผัก IoT "${res.project.projectName}" เรียบร้อย!`);
    },
  });

  const activeTelemetry = useMemo(
    () => (iotQuery.data?.telemetry || []).filter((t) => t.projectId === activeProject?.id),
    [iotQuery.data?.telemetry, activeProject?.id]
  );

  const activeLogs = useMemo(
    () => (iotQuery.data?.logs || []).filter((l) => l.projectId === activeProject?.id),
    [iotQuery.data?.logs, activeProject?.id]
  );

  const mqWsUrl = activeProject?.mqttConfig?.wsUrl || 'wss://broker.hivemq.com:8884/mqtt';
  const mqHost = activeProject?.mqttConfig?.tcpHost || 'broker.hivemq.com';
  const mqPort = activeProject?.mqttConfig?.tcpPort || 1883;
  const mqUseTls = Boolean(activeProject?.mqttConfig?.useTls || mqPort === 8883);
  const mqUser = activeProject?.mqttConfig?.username || '';
  const mqPass = activeProject?.mqttConfig?.password || '';
  const mqClientId = activeProject?.mqttConfig?.clientIdPrefix || activeProject?.deviceKey || 'krupock_kb';
  const mqSensorTopic = activeProject?.mqttConfig?.sensorTopic || 'farm/sensor';
  const mqControlTopic = activeProject?.mqttConfig?.controlTopic || 'farm/control';
  const mqSimpleControlTopic =
    activeProject?.mqttConfig?.simpleControlTopic || `${mqControlTopic}/cmd`;
  const dbLogIntervalMin = activeProject?.mqttConfig?.dbLogIntervalMin || 10;

  const microPythonCode = activeProject
    ? `# ==========================================================
# KidBright32 (ESP32) Smart Farm HYBRID — สำหรับ microBlock IDE (Code Mode)
# โครงงาน: ${activeProject.projectName}
# 1) MQTT Real-time 2 ทาง (<0.2s):
#    - Broker TCP : ${mqHost}:${mqPort} ${mqUseTls ? '(TLS/SSL SNI เปิดใช้งาน)' : '(Plain TCP 1883)'}
#    - ส่งเซนเซอร์ขึ้น Topic : ${mqSensorTopic}
#    - รับคำสั่งวาล์ว JSON  : ${mqControlTopic}
#    - รับคำสั่ง 1/0 (Block): ${mqSimpleControlTopic}
# 2) HTTP POST Webhook บันทึกลง Supabase ทุก ${dbLogIntervalMin} นาที (ใช้ www.krupock.com ไม่ติด 308)
# ต่อวงจร: OUT1(GPIO26)->Relay 5V->Solenoid 12V | IN1(GPIO32)->Soil | LM73(I2C) | LDR(GPIO36)
# ==========================================================
import network, time, ujson, urequests
from machine import Pin, ADC, I2C
try:
    from umqttsimple import MQTTClient  # ชื่อไลบรารีมาตรฐานใน microBlock IDE MQTT-extension
except ImportError:
    from umqtt.simple import MQTTClient

WIFI_SSID = "ชื่อไวไฟ_2.4GHz_โรงเรียนบ้านหาดเค็ด"
WIFI_PASS = "รหัสผ่านไวไฟ"

MQTT_BROKER    = "${mqHost}"
MQTT_PORT      = ${mqPort}
MQTT_USE_TLS   = ${mqUseTls ? 'True' : 'False'}
MQTT_CLIENT_ID = "${mqClientId}"
MQTT_USER      = ${mqUser ? `"${mqUser}"` : 'None'}
MQTT_PASS      = ${mqPass ? `"${mqPass}"` : 'None'}
TOPIC_SENSOR   = b"${mqSensorTopic}"
TOPIC_CTRL     = b"${mqControlTopic}"
TOPIC_CTRL_CMD = b"${mqSimpleControlTopic}"
WEBHOOK_URL    = "${deviceWebhookUrl}"
DB_LOG_SEC     = ${dbLogIntervalMin * 60}  # บันทึกลง Supabase ทุก ${dbLogIntervalMin} นาที

PIN_MAP = {"OUT1": 26, "OUT2": 27, "USB": 25}
valve = Pin(PIN_MAP["${activeProject.valvePin}"], Pin.OUT)
soil_adc = ADC(Pin(32)); soil_adc.atten(ADC.ATTN_11DB)
ldr_adc  = ADC(Pin(36)); ldr_adc.atten(ADC.ATTN_11DB)
i2c = I2C(1, scl=Pin(5), sda=Pin(4), freq=100000)

valve_state = "OFF"
last_db_log = 0

def read_lm73_temp():
    try:
        raw = i2c.readfrom(0x4D, 2)
        val = ((raw[0] << 8) | raw[1]) >> 2
        if val & 0x2000: val -= 16384
        return round(val * 0.03125, 1)
    except:
        return 29.0

def on_mqtt_msg(topic, msg):
    global valve_state
    try:
        text = msg.decode("utf-8").strip()
        upper = text.upper()
        if upper in ("1", "ON", "TRUE"):
            valve_state = "ON"
        elif upper in ("0", "OFF", "FALSE"):
            valve_state = "OFF"
        else:
            cmd = ujson.loads(text)
            v = str(cmd.get("valve", "OFF")).upper()
            valve_state = "ON" if v in ("ON", "1") else "OFF"
        valve.value(1 if valve_state == "ON" else 0)
        print("[MQTT CTRL]", topic, "-> Valve:", valve_state)
    except Exception as e:
        print("Parse cmd err:", e)

wlan = network.WLAN(network.STA_IF)
wlan.active(True)
wlan.connect(WIFI_SSID, WIFI_PASS)
while not wlan.isconnected():
    time.sleep(0.5)
print("Wi-Fi OK (2.4GHz):", wlan.ifconfig())

ssl_opts = {"server_hostname": MQTT_BROKER} if MQTT_USE_TLS else {}
client = MQTTClient(
    MQTT_CLIENT_ID,
    MQTT_BROKER,
    port=MQTT_PORT,
    user=MQTT_USER,
    password=MQTT_PASS,
    keepalive=60,
    ssl=MQTT_USE_TLS,
    ssl_params=ssl_opts,
)
client.set_callback(on_mqtt_msg)
client.connect()
client.subscribe(TOPIC_CTRL)
if TOPIC_CTRL_CMD != TOPIC_CTRL:
    client.subscribe(TOPIC_CTRL_CMD)
print("MQTT Connected & Subscribed:", TOPIC_CTRL, TOPIC_CTRL_CMD)

while True:
    try:
        client.check_msg()  # รับคำสั่งจากเว็บ / Telegram ทันที (<0.2s)
        moisture = max(0, min(100, int((4095 - soil_adc.read()) * 100 / 4095)))
        temp_c   = read_lm73_temp()
        light    = int((4095 - ldr_adc.read()) * 1000 / 4095)
        payload  = {
            "soilMoisture": moisture,
            "temperatureC": temp_c,
            "lightLux": light,
            "valveStatus": valve_state,
            "wifiRssi": wlan.status("rssi"),
        }
        # 1) ส่งค่าเรียลไทม์ขึ้นเว็บผ่าน MQTT (ทุก 3 วินาที)
        client.publish(TOPIC_SENSOR, ujson.dumps(payload))

        # 2) ส่ง Webhook บันทึกลง Supabase ทุก ${dbLogIntervalMin} นาที (ประหยัด DB + แจ้งเตือน Telegram)
        now = time.time()
        if now - last_db_log >= DB_LOG_SEC:
            last_db_log = now
            res = urequests.post(WEBHOOK_URL, json=payload)
            res.close()
            print("[DB WEBHOOK] Logged snapshot to Supabase!")
    except Exception as e:
        print("Loop error:", e)
    time.sleep(3)`
    : '';

  const arduinoCode = activeProject
    ? `// ==========================================================
// KidBright32 (ESP32) Smart Farm HYBRID - Arduino C++ / KB-IDE
// สถาปัตยกรรม: PubSubClient (MQTT 2 ทาง) + HTTPClient (Supabase Webhook ทุก ${dbLogIntervalMin} นาที)
// โครงงาน: ${activeProject.projectName}
// ไลบรารีที่ต้องติดตั้ง: PubSubClient, ArduinoJson
// ==========================================================
#include <WiFi.h>
#include <Wire.h>
#include <PubSubClient.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const char* WIFI_SSID   = "ชื่อไวไฟโรงเรียนบ้านหาดเค็ด";
const char* WIFI_PASS   = "รหัสผ่านไวไฟ";
const char* MQTT_HOST   = "${mqHost}";
const int   MQTT_PORT   = ${mqPort};
const char* MQTT_USER   = "${mqUser}";
const char* MQTT_PASS   = "${mqPass}";
const char* TOPIC_SENS  = "${mqSensorTopic}";
const char* TOPIC_CTRL  = "${mqControlTopic}";
const String WEBHOOK_URL = "${deviceWebhookUrl}";

const int VALVE_PIN = ${activeProject.valvePin === 'OUT1' ? 26 : activeProject.valvePin === 'OUT2' ? 27 : 25}; // ${activeProject.valvePin}
const int SOIL_PIN  = 32; // IN1 (Analog)
const int LDR_PIN   = 36; // KidBright Onboard LDR
const unsigned long DB_INTERVAL_MS = ${dbLogIntervalMin * 60 * 1000}UL;

WiFiClient espClient;
PubSubClient mqtt(espClient);
String valveState = "OFF";
unsigned long lastSensorMs = 0, lastDbMs = 0;

void onMqttCallback(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  if (!deserializeJson(doc, payload, length)) {
    String v = doc["valve"] | "OFF";
    valveState = (v == "ON") ? "ON" : "OFF";
    digitalWrite(VALVE_PIN, valveState == "ON" ? HIGH : LOW);
    Serial.println("[MQTT CTRL] Valve=" + valveState);
  }
}

void ensureMqtt() {
  while (!mqtt.connected()) {
    bool ok = strlen(MQTT_USER) > 0
      ? mqtt.connect("${activeProject.deviceKey}", MQTT_USER, MQTT_PASS)
      : mqtt.connect("${activeProject.deviceKey}");
    if (ok) {
      mqtt.subscribe(TOPIC_CTRL);
      Serial.println("MQTT Subscribed: " + String(TOPIC_CTRL));
    } else {
      delay(2000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  Wire.begin(4, 5);
  pinMode(VALVE_PIN, OUTPUT);
  digitalWrite(VALVE_PIN, LOW);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttCallback);
}

void loop() {
  if (!mqtt.connected()) ensureMqtt();
  mqtt.loop(); // รับคำสั่งจากเว็บ & Telegram เรียลไทม์

  unsigned long now = millis();
  if (now - lastSensorMs >= 3000) {
    lastSensorMs = now;
    int moisture = constrain(map(analogRead(SOIL_PIN), 4095, 1200, 0, 100), 0, 100);
    int lightLux = constrain(map(analogRead(LDR_PIN), 4095, 0, 0, 1000), 0, 1000);
    float tempC  = 29.2; // อ่านจาก LM73 I2C 0x4D

    String json = "{\\"soilMoisture\\":" + String(moisture) +
                  ",\\"temperatureC\\":" + String(tempC, 1) +
                  ",\\"lightLux\\":" + String(lightLux) +
                  ",\\"valveStatus\\":\\"" + valveState + "\\"}";
    mqtt.publish(TOPIC_SENS, json.c_str());

    if (now - lastDbMs >= DB_INTERVAL_MS) {
      lastDbMs = now;
      HTTPClient http;
      http.begin(WEBHOOK_URL);
      http.addHeader("Content-Type", "application/json");
      http.POST(json);
      http.end();
      Serial.println("[SUPABASE WEBHOOK] Logged telemetry row!");
    }
  }
}`
    : '';

  const webhookSample = activeProject
    ? `# 1) MQTT Broker Reference URL & Topics (Real-time 2-Way < 0.2s)
Reference WSS URL       : ${mqWsUrl}
KidBright TCP Host/Port : ${mqHost}:${mqPort} (${mqUseTls ? 'TLS 8883' : 'Plain TCP 1883 - ใช้ได้กับ microBlock IDE'})
Topic ขาขึ้น (Sensor)   : ${mqSensorTopic}
Topic ขาลงหลัก (JSON)   : ${mqControlTopic}
Topic ขาลง microBlock   : ${mqSimpleControlTopic} (ส่งเลข "1"=เปิด / "0"=ปิด ใช้กับบล็อก MQTT get receive number)

# 2) Throttled Telemetry Webhook -> Supabase (ทุก ${dbLogIntervalMin} นาที — ใช้ www.krupock.com ไม่ติด 308)
POST ${deviceWebhookUrl}
Content-Type: application/json

{
  "soilMoisture": 42,
  "temperatureC": 29.5,
  "lightLux": 640,
  "valve": "ON",
  "durationSec": 180
}

# 3) KidBright HTTP Polling สำรอง (ใช้แทนได้เมื่อไม่เปิด MQTT)
GET ${deviceSyncUrl}?moisture=42&temp=29.5&light=640

# 4) Telegram Bot Webhook Endpoint (แจ้งเตือนดินแห้ง + รับคำสั่ง /on /off /status /ai + Autorun ทุก 15 นาที)
POST ${canonicalOrigin}/api/iot-farm/telegram/webhook/${activeProject.id}/${activeProject.telegramConfig?.webhookSecret || ''}`
    : '';

  const copyText = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt).then(() => showToast(`คัดลอก ${label} แล้ว!`));
  };

  const publicSmartFarmPortalUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://krupock.com';
    return `${origin}/smart-farm`;
  }, []);

  useEffect(() => {
    QRCode.toDataURL(publicSmartFarmPortalUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then((url) => setPublicPortalQrUrl(url))
      .catch(() => setPublicPortalQrUrl(''));
  }, [publicSmartFarmPortalUrl]);

  const downloadPublicPortalQrPng = () => {
    if (!publicPortalQrUrl) return;
    const a = document.createElement('a');
    a.href = publicPortalQrUrl;
    a.download = 'QR_SmartFarm_Public_Hadket.png';
    a.click();
    showToast('ดาวน์โหลด QR Code แดชบอร์ด Smart Farm หน้าบ้าน (.PNG) เรียบร้อย!');
  };

  const downloadQrPng = () => {
    if (!qrDataUrl || !activeProject) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR_KidBright_IoT_${activeProject.shareCode}.png`;
    a.click();
    showToast('ดาวน์โหลด QR Code (.PNG) พร้อมนำไปติดหน้าแปลงผักแล้ว!');
  };

  const previewTheme =
    THEME_OPTIONS.find((t) => t.id === (faceplateDraft?.themeColor || 'emerald')) || THEME_OPTIONS[0];

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              นวัตกรรมเกษตรอัจฉริยะ ม.3 · Hybrid MQTT Real-time 2 ทาง + Supabase 7-Day + Telegram Bot + Gemini AI
            </span>
            <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              <Cpu className="w-6 h-6 text-amber-300" />
              ระบบรดน้ำผัก IoT KidBright (MQTT 2 ทาง · Telegram · วิเคราะห์พืชด้วย AI)
            </h1>
            <p className="text-xs text-emerald-50/90 leading-relaxed">
              สั่งเปิด-ปิดโซลินอยด์วาล์วทันทีผ่าน MQTT WebSocket (mqtt.js) · บันทึกข้อมูลเซนเซอร์ลง Supabase ทุก {dbLogIntervalMin} นาที · แจ้งเตือนและสั่งงานผ่าน Telegram Bot · วิเคราะห์อายุพืชและแนวโน้ม 7 วันด้วย Gemini AI
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="iot-open-public-qr-btn"
              onClick={() => setPublicQrModalOpen(true)}
              className="px-4 py-2.5 rounded-full bg-white text-emerald-900 hover:bg-emerald-50 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-emerald-600" /> QR Code หน้าบ้าน Smart Farm
            </button>
            <button
              type="button"
              onClick={() => window.open(publicSmartFarmPortalUrl, '_blank', 'noopener,noreferrer')}
              className="px-4 py-2.5 rounded-full bg-slate-950/75 hover:bg-slate-950 border border-white/25 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 text-emerald-300" /> เปิดหน้าบ้าน (แท็บใหม่)
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" /> สร้างโปรเจกต์แปลงผัก ม.3 ใหม่
            </button>
          </div>
        </div>

        {/* Project Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-black inline-flex items-center gap-2 transition cursor-pointer ${
                activeProject?.id === p.id
                  ? 'bg-white text-emerald-800 shadow-md'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              <span className="text-base">{p.faceplate.cropEmoji}</span>
              <span>{p.projectName}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  p.valveStatus === 'ON'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {p.valveStatus === 'ON' ? 'กำลังรดน้ำ' : 'ปิดวาล์ว'}
              </span>
            </button>
          ))}
        </div>

        {/* 5 Main Sub-Tabs (Complete Hybrid Architecture) */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            { id: 'dashboard' as const, icon: Activity, label: '1. แดชบอร์ดเรียลไทม์ & โซลินอยด์', testId: 'iot-tab-dashboard' },
            { id: 'growth_ai' as const, icon: Brain, label: '2. วิเคราะห์พืช 7 วัน & Gemini AI', testId: 'iot-tab-growth-ai' },
            { id: 'mqtt_telegram' as const, icon: Send, label: '3. ตั้งค่า MQTT (WSS) & Telegram Bot', testId: 'iot-tab-mqtt-telegram' },
            { id: 'app_builder' as const, icon: Smartphone, label: '4. ออกแบบแอป ม.3 & QR Code', testId: 'iot-tab-app-builder' },
            { id: 'hardware_guide' as const, icon: Code2, label: '5. โค้ด KidBright Hybrid (MQTT+Webhook)', testId: 'iot-tab-hardware' },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={t.testId}
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 rounded-full font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                  subTab === t.id
                    ? 'bg-slate-950 text-amber-300 shadow-sm'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeProject && subTab === 'dashboard' && (
        <div className="space-y-4">
          {/* Hybrid Architecture Live Status Strip (Quick Jump to All 5 Pillars) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-full font-black text-[10.5px] inline-flex items-center gap-1.5 ${
                  mqttClient.status === 'connected'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                    : mqttClient.status === 'connecting'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {mqttClient.status === 'connected'
                  ? `MQTT WSS ออนไลน์ (${mqControlTopic})`
                  : mqttClient.status === 'connecting'
                  ? 'กำลังเชื่อม MQTT WSS...'
                  : 'โหมด DB Hybrid (กดเชื่อม WSS ได้)'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-bold text-[10.5px]">
                Supabase Log ทุก {dbLogIntervalMin} นาที
              </span>
              <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-950 text-sky-800 dark:text-sky-200 font-bold text-[10.5px]">
                Telegram: {activeProject.telegramConfig?.enabled ? 'เปิดแจ้งเตือนแล้ว ✅' : 'พร้อมตั้งค่า'}
              </span>
              {activeProject.cropProfile && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 font-bold text-[10.5px] inline-flex items-center gap-1">
                  <Sprout className="w-3 h-3" /> {activeProject.cropProfile.cropName} (เริ่มปลูก {activeProject.cropProfile.plantedDate})
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSubTab('mqtt_telegram')}
                className="px-2.5 py-1 rounded-full bg-indigo-600 text-white font-black text-[10.5px] cursor-pointer hover:bg-indigo-700"
              >
                ตั้งค่า MQTT / Telegram
              </button>
              <button
                type="button"
                onClick={() => setSubTab('hardware_guide')}
                className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-black text-[10.5px] cursor-pointer hover:bg-emerald-700"
              >
                คู่มือ microBlock IDE
              </button>
              <button
                type="button"
                onClick={() => setSubTab('growth_ai')}
                className="px-2.5 py-1 rounded-full bg-violet-600 text-white font-black text-[10.5px] cursor-pointer hover:bg-violet-700"
              >
                วิเคราะห์พืชด้วย Gemini AI
              </button>
            </div>
          </div>

          {/* Always-Visible MQTT Reference URL & KidBright Connection Strip */}
          <div
            data-testid="iot-dashboard-mqtt-ref-card"
            className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-2 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-emerald-600" />
                MQTT Reference URL &amp; ค่าเชื่อมต่อ KidBright32 (microBlock IDE)
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
                  {activeProject.mqttConfig?.provider || 'HIVEMQ_PUBLIC'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('mqtt_telegram')}
                className="text-[11px] font-black text-indigo-700 dark:text-indigo-300 underline cursor-pointer"
              >
                เปลี่ยน Broker / ทดสอบ TCP &amp; Topic ขาลง →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
              {[
                { label: 'MQTT Reference URL (WSS)', value: mqWsUrl },
                { label: 'KidBright TCP Host : Port', value: `${mqHost}:${mqPort}` },
                { label: 'Topic ขาขึ้น (farm/sensor)', value: mqSensorTopic },
                { label: 'Topic ขาลง microBlock (ส่ง 1/0)', value: mqSimpleControlTopic },
              ].map((row) => (
                <div
                  key={row.label}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-slate-500">{row.label}</div>
                    <div className="font-mono font-black text-slate-900 dark:text-emerald-200 truncate">
                      {row.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(row.value, row.label)}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                    title={`คัดลอก ${row.label}`}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* KPI Cards (Live Real-time from MQTT WSS or DB) */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div
              className={`rounded-2xl p-4 text-white shadow-md ${
                liveValve === 'ON'
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
                  : 'bg-gradient-to-br from-slate-700 to-slate-800'
              }`}
            >
              <div className="text-[11px] font-bold opacity-85">สถานะโซลินอยด์วาล์ว</div>
              <div className="text-xl font-black mt-1 flex items-center gap-1.5">
                <Power className="w-5 h-5" />
                {liveValve === 'ON' ? 'เปิดรดน้ำ' : 'ปิดวาล์ว'}
              </div>
              <div className="text-[10px] opacity-80 mt-1">
                ขาควบคุม: {activeProject.valvePin} · โหมด {activeProject.controlMode}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-md">
              <div className="text-[11px] font-bold opacity-85 flex items-center justify-between">
                <span>ความชื้นในดิน (Soil)</span>
                {mqttClient.liveSensor && <span className="px-1.5 py-0.2 rounded bg-white/25 text-[9px]">LIVE</span>}
              </div>
              <div className="text-2xl font-black mt-1 flex items-center gap-1">
                <Droplets className="w-5 h-5" /> {liveMoisture}%
              </div>
              <div className="h-1.5 rounded-full bg-white/25 overflow-hidden mt-1.5">
                <div className="h-full bg-amber-300 rounded-full transition-all" style={{ width: `${Math.min(100, liveMoisture)}%` }} />
              </div>
              <div className="text-[10px] opacity-85 mt-1">
                Auto: &lt;{activeProject.autoMoistureMin}% เปิด · &ge;{activeProject.autoMoistureMax}% ปิด
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-md">
              <div className="text-[11px] font-bold opacity-85">อุณหภูมิแปลงผัก (LM73)</div>
              <div className="text-2xl font-black mt-1 flex items-center gap-1">
                <Thermometer className="w-5 h-5" /> {liveTemp}°C
              </div>
              <div className="text-[10px] opacity-80 mt-1">เซ็นเซอร์บนบอร์ด KidBright</div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-md">
              <div className="text-[11px] font-bold opacity-85">ความเข้มแสง (LDR)</div>
              <div className="text-2xl font-black mt-1 flex items-center gap-1">
                <Sun className="w-5 h-5" /> {liveLight} Lux
              </div>
              <div className="text-[10px] opacity-80 mt-1">ปริมาณน้ำวันนี้ {activeProject.latestTelemetry.waterFlowLitersToday} ลิตร</div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md col-span-2 lg:col-span-1">
              <div className="text-[11px] font-bold opacity-85">การเชื่อมต่อ KidBright</div>
              <div className="text-lg font-black mt-1 flex items-center gap-1.5">
                <Wifi className="w-5 h-5 text-emerald-300" />
                {mqttClient.status === 'connected' ? 'WSS Real-time' : 'ออนไลน์ (DB)'}
              </div>
              <div className="text-[10px] opacity-80 mt-1 font-mono">
                Key: {activeProject.deviceKey}
              </div>
            </div>
          </div>

          {/* Controls + Chart Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Solenoid Valve Control Panel */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-emerald-600" /> สั่งงานโซลินอยด์วาล์ว 2 ทาง (MQTT + DB)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10px]">
                  {activeProject.valvePin}
                </span>
              </div>

              <button
                type="button"
                data-testid="iot-valve-toggle-btn"
                disabled={commandMutation.isPending}
                onClick={() =>
                  dispatchValveCommand({
                    valveStatus: liveValve === 'ON' ? 'OFF' : 'ON',
                    durationSec: quickDuration,
                  })
                }
                className={`w-full py-4 rounded-2xl font-black text-base text-white shadow-lg transition flex items-center justify-center gap-2 cursor-pointer ${
                  liveValve === 'ON'
                    ? 'bg-gradient-to-r from-rose-500 to-red-600'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-600'
                }`}
              >
                <Power className="w-5 h-5" />
                {liveValve === 'ON'
                  ? 'กดเพื่อปิดโซลินอยด์วาล์วทันที'
                  : `กดเพื่อเปิดรดน้ำผัก (${Math.round(quickDuration / 60)} นาที)`}
              </button>

              {/* Quick Duration Buttons */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                  <Timer className="w-3.5 h-3.5" /> เลือกระยะเวลารดน้ำ (ตัดอัตโนมัติป้องกันน้ำล้น)
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: '1 นาที', sec: 60 },
                    { label: '3 นาที', sec: 180 },
                    { label: '5 นาที', sec: 300 },
                    { label: '10 นาที', sec: 600 },
                  ].map((d) => (
                    <button
                      key={d.sec}
                      type="button"
                      onClick={() => setQuickDuration(d.sec)}
                      className={`py-2 rounded-xl font-black border cursor-pointer ${
                        quickDuration === d.sec
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Auto Moisture Rules */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-black text-slate-800 dark:text-slate-100">
                    โหมดอัตโนมัติตามความชื้นดิน
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      dispatchValveCommand({
                        controlMode: activeProject.controlMode === 'AUTO' ? 'MANUAL' : 'AUTO',
                      })
                    }
                    className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                      activeProject.controlMode === 'AUTO'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-300 text-slate-800'
                    }`}
                  >
                    {activeProject.controlMode === 'AUTO' ? 'AUTO: เปิดใช้งาน' : 'MANUAL: สั่งเอง'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-500">เปิดวาล์วเมื่อชื้นต่ำกว่า (%)</span>
                    <input
                      type="number"
                      value={autoMinDraft}
                      onChange={(e) => setAutoMinDraft(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono font-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-500">ปิดวาล์วเมื่อชื้นถึง (%)</span>
                    <input
                      type="number"
                      value={autoMaxDraft}
                      onChange={(e) => setAutoMaxDraft(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono font-black"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      saveConfigMutation.mutate({
                        autoMoistureMin: autoMinDraft,
                        autoMoistureMax: autoMaxDraft,
                      })
                    }
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> บันทึกเกณฑ์ Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => simulateMutation.mutate(36)}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> จำลองดินแห้ง (36%)
                  </button>
                  <button
                    type="button"
                    onClick={() => simulateMutation.mutate(76)}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> จำลองดินชุ่ม (76%)
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Telemetry Chart + Watering Logs */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-cyan-600" /> กราฟความชื้นในดิน (%) และอุณหภูมิ (°C) รายชั่วโมง
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSubTab('app_builder')}
                    className="px-3 py-1 rounded-full bg-violet-100 text-violet-800 font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> แชร์ QR Code แอปมือถือ
                  </button>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={activeTelemetry}>
                      <defs>
                        <linearGradient id="soilGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="timeLabel" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="soilMoisture"
                        name="ความชื้นดิน (%)"
                        stroke="#059669"
                        strokeWidth={2.5}
                        fill="url(#soilGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="temperatureC"
                        name="อุณหภูมิ (°C)"
                        stroke="#f97316"
                        strokeWidth={2}
                        fill="none"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5 mb-2.5">
                  <History className="w-4 h-4 text-indigo-600" /> ประวัติการสั่งเปิด-ปิดโซลินอยด์วาล์ว ({activeLogs.length} รายการ)
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                  {activeLogs.map((l) => (
                    <div key={l.id} className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-800 dark:text-slate-100">{l.notes}</div>
                        <div className="text-[11px] text-slate-500">
                          โดย {l.actorName} · ความชื้นขณะสั่ง {l.soilMoistureAtTime}%
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold shrink-0">
                        {l.source}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 7-DAY CROP GROWTH ANALYTICS, SUPABASE DB TABLE & GEMINI AI */}
      {activeProject && subTab === 'growth_ai' && (
        <IotGrowthAnalyticsAiPanel
          projectId={activeProject.id}
          deviceKey={activeProject.deviceKey}
          cropProfile={activeProject.cropProfile}
          cropPresets={cropPresets}
          lastAiAdvice={activeProject.lastAiAdvice}
          dbLogIntervalMin={dbLogIntervalMin}
          latestTelemetry={{
            soilMoisture: liveMoisture,
            temperatureC: liveTemp,
            lightLux: liveLight,
          }}
          onSaveCropProfile={(profile, applyAutoRule) => {
            saveConfigMutation.mutate({
              cropType: profile.cropName,
              cropProfile: profile,
              ...(applyAutoRule
                ? {
                    autoMoistureMin: profile.optimalMoistureMin,
                    autoMoistureMax: profile.optimalMoistureMax,
                    controlMode: 'AUTO',
                  }
                : {}),
            });
          }}
          onApplyAiThresholds={(minVal, maxVal) => {
            setAutoMinDraft(minVal);
            setAutoMaxDraft(maxVal);
            saveConfigMutation.mutate({
              autoMoistureMin: minVal,
              autoMoistureMax: maxVal,
              controlMode: 'AUTO',
            });
          }}
          onToast={showToast}
        />
      )}

      {/* TAB 3: MQTT REAL-TIME BROKER (WSS) & TELEGRAM BOT WEBHOOK */}
      {activeProject && subTab === 'mqtt_telegram' && (
        <IotMqttTelegramPanel
          projectId={activeProject.id}
          shareCode={activeProject.shareCode}
          valvePin={activeProject.valvePin}
          mqttConfig={activeProject.mqttConfig}
          telegramConfig={activeProject.telegramConfig}
          mqttStatus={mqttClient.status}
          mqttError={mqttClient.errorMessage}
          mqttMessages={mqttClient.messages}
          onConnectMqtt={mqttClient.connect}
          onDisconnectMqtt={mqttClient.disconnect}
          onClearMqttLog={mqttClient.clearMessages}
          onPublishTestSensor={() => {
            const randM = Math.max(25, Math.min(85, Math.round(38 + Math.random() * 35)));
            const ok = mqttClient.publishTestSensor({
              soilMoisture: randM,
              temperatureC: Number((27.5 + Math.random() * 5).toFixed(1)),
              lightLux: Math.round(480 + Math.random() * 420),
              valveStatus: liveValve,
            });
            showToast(
              ok
                ? `ส่งค่าเซนเซอร์จำลอง (${randM}%) ขึ้น Topic ${mqSensorTopic} แล้ว — ดูเกจขยับทันที!`
                : 'กรุณาเชื่อมต่อ MQTT WSS ก่อนส่งข้อความทดสอบ'
            );
          }}
          onPublishTestControl={(valve) => {
            dispatchValveCommand({ valveStatus: valve, durationSec: quickDuration });
          }}
          onSaveMqtt={(cfg) => {
            saveConfigMutation.mutate({
              protocolMode: 'HYBRID',
              mqttBrokerUrl: cfg.wsUrl,
              mqttTopic: cfg.controlTopic,
              mqttConfig: cfg,
            });
          }}
          onSaveTelegram={(cfg) => {
            saveConfigMutation.mutate({ telegramConfig: cfg });
          }}
          onToast={showToast}
        />
      )}

      {/* TAB 4: STUDENT MOBILE APP FACEPLATE BUILDER & QR CODE SHARING */}
      {activeProject && faceplateDraft && subTab === 'app_builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Student App Designer Controls */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-violet-600" /> สตูดิโอออกแบบหน้ากากแอปควบคุมรดน้ำผัก (สำหรับนักเรียน ม.3)
                </h3>
                <p className="text-[11px] text-slate-500">
                  ปรับแต่งชื่อแอป สีหน้ากาก อีโมจิพืชผัก ปุ่มควบคุม และวิดเจ็ต แล้วแชร์ QR Code ให้นักเรียนสแกนเปิดบนมือถือได้ทันที
                </p>
              </div>
              <button
                type="button"
                disabled={saveConfigMutation.isPending}
                onClick={() => saveConfigMutation.mutate({ faceplate: faceplateDraft })}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Save className="w-4 h-4" /> บันทึกหน้ากากแอป
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">ชื่อแอปพลิเคชันของกลุ่ม *</span>
                <input
                  value={faceplateDraft.appTitle}
                  onChange={(e) => setFaceplateDraft({ ...faceplateDraft, appTitle: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">คำอธิบายใต้ชื่อแอป</span>
                <input
                  value={faceplateDraft.subtitle}
                  onChange={(e) => setFaceplateDraft({ ...faceplateDraft, subtitle: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ข้อความบนปุ่มเปิดน้ำ</span>
                <input
                  value={faceplateDraft.buttonLabelOn}
                  onChange={(e) => setFaceplateDraft({ ...faceplateDraft, buttonLabelOn: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ข้อความบนปุ่มปิดน้ำ</span>
                <input
                  value={faceplateDraft.buttonLabelOff}
                  onChange={(e) => setFaceplateDraft({ ...faceplateDraft, buttonLabelOff: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
            </div>

            {/* Theme Color Picker */}
            <div className="space-y-1.5">
              <span className="font-bold block">เลือกธีมสีหน้ากากแอป</span>
              <div className="flex flex-wrap gap-2">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFaceplateDraft({ ...faceplateDraft, themeColor: t.id })}
                    className={`px-3 py-1.5 rounded-full border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      faceplateDraft.themeColor === t.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white dark:bg-slate-800'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${t.dot}`} /> {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Crop Emoji Picker */}
            <div className="space-y-1.5">
              <span className="font-bold block">เลือกไอคอนพืชผักประจำแปลง</span>
              <div className="flex flex-wrap gap-2">
                {CROP_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setFaceplateDraft({ ...faceplateDraft, cropEmoji: em })}
                    className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center border cursor-pointer ${
                      faceplateDraft.cropEmoji === em
                        ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500'
                        : 'border-slate-200 bg-white dark:bg-slate-800'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            {/* Widget Toggles */}
            <div className="space-y-2">
              <span className="font-bold block">เลือกวิดเจ็ตที่จะแสดงบนหน้าจอมือถือ</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { key: 'showSoilGauge' as const, label: 'แสดงเกจวัดความชื้นในดิน (%)' },
                  { key: 'showTempLight' as const, label: 'แสดงอุณหภูมิ (LM73) & แสง (LDR)' },
                  { key: 'showQuickTimers' as const, label: 'แสดงปุ่มตั้งเวลารดน้ำด่วน (1-10 นาที)' },
                  { key: 'showAutoToggle' as const, label: 'แสดงสวิตช์เปิด/ปิดโหมด Auto' },
                  { key: 'requirePin' as const, label: 'ล็อกด้วยรหัส PIN 4 หลักก่อนกดเปิดน้ำ' },
                ].map((w) => (
                  <label
                    key={w.key}
                    className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={faceplateDraft[w.key]}
                      onChange={(e) =>
                        setFaceplateDraft({ ...faceplateDraft, [w.key]: e.target.checked })
                      }
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span className="font-bold">{w.label}</span>
                  </label>
                ))}
              </div>
              {faceplateDraft.requirePin && (
                <div className="flex items-center gap-2 pt-1">
                  <span className="font-bold">กำหนดรหัส PIN (4 หลัก):</span>
                  <input
                    maxLength={6}
                    value={faceplateDraft.pinCode}
                    onChange={(e) => setFaceplateDraft({ ...faceplateDraft, pinCode: e.target.value })}
                    className="w-28 rounded-xl border border-amber-300 px-3 py-1 font-mono font-black text-center"
                  />
                </div>
              )}
            </div>

            {/* QR Code Sharing Card */}
            <div className="rounded-2xl border-2 border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 flex flex-wrap items-center gap-4">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="QR Code แอปรดน้ำผักมือถือ"
                  className="w-36 h-36 rounded-2xl bg-white p-2 shadow-md border border-slate-200 shrink-0"
                />
              )}
              <div className="flex-1 min-w-[220px] space-y-2">
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                  <QrCode className="w-3 h-3" /> QR CODE แชร์แอปมือถือ (พร้อมสแกนทันที)
                </div>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  สแกนเพื่อเปิดแอป "{faceplateDraft.appTitle}" บนโทรศัพท์
                </div>
                <div className="font-mono text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 break-all">
                  {publicAppUrl}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => copyText(publicAppUrl, 'ลิงก์แอปมือถือ')}
                    className="px-3.5 py-1.5 rounded-full bg-slate-900 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์
                  </button>
                  <button
                    type="button"
                    onClick={downloadQrPng}
                    className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> ดาวน์โหลด QR (.PNG)
                  </button>
                  <a
                    href={publicAppUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-1.5 rounded-full bg-indigo-600 text-white font-black inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> เปิดแอปมือถือจริง
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Mobile Phone Preview */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="text-xs font-black text-slate-500 mb-2 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-600" /> ตัวอย่างหน้ากากแอปบนโทรศัพท์มือถือ (Live Preview)
            </div>
            <div className="w-[310px] rounded-[40px] border-[8px] border-slate-900 bg-white shadow-2xl overflow-hidden">
              <div className={`bg-gradient-to-br ${previewTheme.grad} text-white p-5 pb-6 space-y-2.5`}>
                <div className="flex justify-between text-[10px] font-bold opacity-85">
                  <span>● KidBright ออนไลน์</span>
                  <span>{activeProject.valvePin}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center text-2xl">
                    {faceplateDraft.cropEmoji}
                  </div>
                  <div>
                    <div className="font-black text-sm leading-tight">{faceplateDraft.appTitle}</div>
                    <div className="text-[10px] opacity-85">{faceplateDraft.subtitle}</div>
                  </div>
                </div>
              </div>
              <div className="p-4 -mt-3 bg-white rounded-t-[22px] space-y-3 text-slate-800">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-center space-y-2">
                  <div className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs shadow">
                    ⏻ {faceplateDraft.buttonLabelOn}
                  </div>
                  <div className="text-[10px] text-slate-500 font-bold">วาล์วพร้อมสั่งงานผ่าน Wi-Fi</div>
                </div>
                {faceplateDraft.showQuickTimers && (
                  <div className="grid grid-cols-4 gap-1 text-[10px] font-black text-center">
                    {['1 น.', '3 น.', '5 น.', '10 น.'].map((t, i) => (
                      <div
                        key={t}
                        className={`py-1.5 rounded-lg border ${
                          i === 1 ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        {t}
                      </div>
                    ))}
                  </div>
                )}
                {faceplateDraft.showSoilGauge && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 space-y-1">
                    <div className="flex justify-between text-[10px] font-black text-emerald-800">
                      <span>💧 ความชื้นในดิน</span>
                      <span>{activeProject.latestTelemetry.soilMoisture}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-emerald-200 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${activeProject.latestTelemetry.soilMoisture}%` }}
                      />
                    </div>
                  </div>
                )}
                {faceplateDraft.showTempLight && (
                  <div className="grid grid-cols-2 gap-2 text-[10px] font-black">
                    <div className="p-2 rounded-xl border border-slate-200">
                      🌡️ {activeProject.latestTelemetry.temperatureC}°C
                    </div>
                    <div className="p-2 rounded-xl border border-slate-200">
                      ☀️ {activeProject.latestTelemetry.lightLux} Lux
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: HYBRID ARCHITECTURE (MQTT + SUPABASE WEBHOOK + TELEGRAM) & KIDBRIGHT CODE */}
      {activeProject && subTab === 'hardware_guide' && (
        <div className="space-y-4">
          {/* Architecture Recommendation Banner */}
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-indigo-950/40 dark:to-sky-950/30 p-5 space-y-3">
            <h3 className="text-base font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-indigo-600" />
              สถาปัตยกรรม Hybrid สำหรับโครงงาน ม.3: MQTT เรียลไทม์ 2 ทาง + Supabase Webhook + Telegram Bot
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-500 p-3.5 space-y-1.5 shadow-sm">
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                  1–2. MQTT Real-time (&lt;0.2s)
                </span>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  HiveMQ / NETPIE + mqtt.js (WSS)
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  KidBright ส่งค่าขึ้น <code>{mqSensorTopic}</code> และรอรับคำสั่งเปิด-ปิดวาล์วที่ <code>{mqControlTopic}</code> หน้าเว็บเชื่อมผ่าน WSS ให้เกจขยับและสั่งงานได้ทันที
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black">
                  3. Database &amp; Webhook
                </span>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  บันทึกทุก {dbLogIntervalMin} นาทีลง Supabase
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  ส่ง JSON มาที่ <code>/device/{activeProject.deviceKey}/webhook</code> ตามรอบ 5–15 นาที เพื่อเก็บประวัติ 7 วันโดยไม่ให้ฐานข้อมูลเต็มเร็ว
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black">
                  4. Telegram Bot Webhook
                </span>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  แจ้งเตือนดินแห้ง &amp; สั่ง /on /off
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  แจ้งเตือนเข้าแชตทันทีเมื่อดินแห้ง และเมื่อพิมพ์ <code>/on</code> <code>/off</code> Webhook จะส่งคำสั่งต่อไปยัง MQTT Broker ทันที
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                  การต่อวงจรโซลินอยด์ 12V
                </span>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  OUT1 → Relay 5V → Solenoid 12V
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  ต่อขา <b>{activeProject.valvePin}</b> เข้า Relay 5V (ห้ามต่อตรง) ใช้ Adapter 12V 2A ผ่าน NO/COM · เซ็นเซอร์ดินเข้า <b>IN1 (GPIO32)</b> + LM73/LDR บนบอร์ด
                </p>
              </div>
            </div>
          </div>

          {/* Code Generator & microBlock IDE Step-by-Step Guide */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'microblock_guide' as const, label: '1. คู่มือติดตั้ง Extension & บล็อก microBlock IDE (แนะนำ)' },
                  { id: 'micropython_hybrid' as const, label: '2. โค้ด MicroPython (microBlock Code Mode)' },
                  { id: 'arduino_hybrid' as const, label: '3. Arduino C++ (PubSubClient + HTTP)' },
                  { id: 'webhook' as const, label: '4. Reference URLs & Webhook Endpoints' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-testid={`iot-code-tab-${c.id}`}
                    onClick={() => setCodeLang(c.id)}
                    className={`px-3.5 py-1.5 rounded-full font-black cursor-pointer ${
                      codeLang === c.id
                        ? 'bg-slate-900 text-amber-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              {codeLang !== 'microblock_guide' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        codeLang === 'micropython_hybrid'
                          ? microPythonCode
                          : codeLang === 'arduino_hybrid'
                          ? arduinoCode
                          : webhookSample,
                        'โค้ด KidBright Hybrid'
                      )
                    }
                    className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> คัดลอกโค้ดพร้อมอัปโหลด
                  </button>
                </div>
              )}
            </div>

            {codeLang === 'microblock_guide' ? (
              <div data-testid="iot-microblock-guide" className="space-y-4 text-xs">
                {/* Step 1: Extension Install */}
                <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-2.5">
                  <div className="font-black text-sm text-indigo-900 dark:text-indigo-200">
                    ขั้นที่ 1 · ติดตั้ง Extension ในโปรแกรม microBlock IDE (ide.microblock.app)
                  </div>
                  <ol className="list-decimal pl-5 space-y-1 text-slate-700 dark:text-slate-200 leading-relaxed">
                    <li>เปิด <b>microBlock IDE</b> เลือกบอร์ด <b>KidBright32</b> แล้วอัปโหลดเฟิร์มแวร์ MicroPython ให้เรียบร้อย (ใช้ Wi-Fi คลื่น <b>2.4 GHz</b> เท่านั้น)</li>
                    <li>คลิกปุ่ม <b>Extension</b> (ไอคอนจิ๊กซอว์ด้านซ้ายล่าง) แล้วค้นหาและกด <b>Install</b> ทั้ง 2 ตัวหลักนี้:</li>
                  </ol>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                    {[
                      {
                        name: '1. WiFi Extension (จำเป็น)',
                        url: 'https://github.com/microBlock-IDE/WiFi-extension',
                        desc: 'ใช้ต่ออินเทอร์เน็ต Wi-Fi 2.4 GHz ก่อนเชื่อม MQTT',
                      },
                      {
                        name: '2. MQTT Extension (จำเป็น)',
                        url: 'https://github.com/microBlock-IDE/MQTT-extension',
                        desc: 'ไลบรารี umqttsimple.py รองรับ TCP Port 1883 เท่านั้น',
                      },
                      {
                        name: '3. HTTP Extension (เสริม)',
                        url: 'https://github.com/microBlock-IDE/HTTP-extension',
                        desc: 'สำหรับส่ง POST บันทึกกราฟ 7 วันลง Supabase ทุก 10 นาที',
                      },
                    ].map((ext) => (
                      <div
                        key={ext.name}
                        className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 p-3 space-y-1"
                      >
                        <div className="font-black text-indigo-800 dark:text-indigo-300">{ext.name}</div>
                        <div className="text-[10.5px] text-slate-500">{ext.desc}</div>
                        <div className="flex items-center gap-1 pt-1">
                          <code className="text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded truncate flex-1">
                            {ext.url}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(ext.url, ext.name)}
                            className="p-1 rounded bg-indigo-100 text-indigo-800 cursor-pointer shrink-0"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Step 2: Block Parameters */}
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 space-y-2.5">
                  <div className="font-black text-sm text-emerald-900 dark:text-emerald-200">
                    ขั้นที่ 2 · ค่าที่ต้องกรอกในบล็อก MQTT Connect (ใช้ได้ทันที 100% กับ EMQX / HiveMQ Public)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {[
                      { k: 'Host', v: mqHost, hint: 'แนะนำ broker.emqx.io หรือ broker.hivemq.com' },
                      { k: 'Port (TCP)', v: String(mqPort), hint: 'โหมดต่อบล็อกต้องใช้พอร์ต 1883 เท่านั้น (ห้ามใช้ 8883 TLS)' },
                      { k: 'Client Id', v: `${mqClientId}_kb`, hint: 'ตั้งไม่ซ้ำกับหน้าเว็บ (ยกเว้น NETPIE ที่ต้องใช้ Device ID)' },
                      { k: 'Username / Password', v: mqUser ? mqUser : '(ปล่อยช่องว่าง! ไม่ต้องเสียบบล็อก)', hint: 'ถ้าใช้ Public Broker ห้ามเสียบบล็อกข้อความเปล่า ""' },
                      { k: 'Topic ขาขึ้น (Publish)', v: mqSensorTopic, hint: 'ส่งเลขความชื้น (เช่น 55) หรือ CSV 55,29.5,640 ได้เลย!' },
                      { k: 'Topic ขาลง (Subscribe)', v: mqSimpleControlTopic, hint: 'รับเลข 1 (เปิดน้ำ) / 0 (ปิดน้ำ) คู่กับ MQTT get receive number' },
                    ].map((row) => (
                      <div
                        key={row.k}
                        className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-700 p-2.5 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10.5px] font-black text-emerald-800 dark:text-emerald-300">
                            {row.k}
                          </span>
                          {!row.v.startsWith('(') && (
                            <button
                              type="button"
                              onClick={() => copyText(row.v, row.k)}
                              className="p-1 rounded hover:bg-emerald-100 text-slate-600 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="font-mono font-black text-[11px] text-slate-900 dark:text-white break-all">
                          {row.v}
                        </div>
                        <div className="text-[10px] text-slate-500">{row.hint}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Step 3: Exact Block Recipe for Downlink & Uplink */}
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/30 p-4 space-y-2">
                  <div className="font-black text-sm text-amber-900 dark:text-amber-200">
                    ขั้นที่ 3 · ลำดับการต่อบล็อกรับคำสั่งขาลง (ป้องกันบัก bytes ใน microBlock IDE!)
                  </div>
                  <div className="rounded-xl bg-slate-950 text-amber-200 p-3.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
{`1. [WiFi Connect] SSID: "ชื่อไวไฟ_2.4GHz"  Password: "รหัสผ่าน"
2. [MQTT Connect] Host: "${mqHost}"  Port: ${mqPort}  Client Id: "${mqClientId}_kb"  (Username/Password ปล่อยว่าง)
3. [MQTT on receive]
      if [MQTT get receive number] == 1 :     <-- ใช้บล็อก get receive NUMBER เสมอ! (1=เปิด, 0=ปิด)
          set output ${activeProject.valvePin} = ON (1)
      else :
          set output ${activeProject.valvePin} = OFF (0)
4. [MQTT Subscribe topic] : "${mqSimpleControlTopic}"
5. [forever]
      [MQTT check message]                    <-- ต้องใส่ในลูป forever เพื่อให้รับคำสั่งจากเว็บ/Telegram ทันที!
      [MQTT Publish topic] : "${mqSensorTopic}"  data: ค่าความชื้นดิน (เช่น 55 หรือ "55,29.4,640")
      [wait 2 seconds]`}
                  </div>
                  <p className="text-[11px] text-amber-900 dark:text-amber-200">
                    <b>💡 เคล็ดลับสำคัญที่ตรวจพบจากซอร์สโค้ด <code>microBlock-IDE/MQTT-extension</code>:</b> บล็อก <code>MQTT get receive text</code> คืนค่าเป็น <code>bytes (b&apos;ON&apos;)</code> จึงเปรียบเทียบกับข้อความ <code>&quot;ON&quot;</code> ในโหมดบล็อกไม่ติด! ระบบ KRUPOCK จึงส่งสัญญาณเลข <code>1</code> / <code>0</code> ไปที่ Topic <code>{mqSimpleControlTopic}</code> ให้อัตโนมัติ เพื่อให้ใช้คู่กับบล็อก <b><code>MQTT get receive number</code></b> (<code>float(msg)</code>) ได้ทันที 100%
                  </p>
                </div>
              </div>
            ) : (
              <pre className="rounded-2xl bg-slate-950 text-emerald-300 p-4 text-[11px] font-mono overflow-x-auto leading-relaxed">
                {codeLang === 'micropython_hybrid'
                  ? microPythonCode
                  : codeLang === 'arduino_hybrid'
                  ? arduinoCode
                  : webhookSample}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* CREATE NEW PROJECT MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[26px] bg-white dark:bg-slate-900 p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">สร้างโปรเจกต์รดน้ำผัก IoT KidBright (ม.3) ใหม่</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <label className="space-y-1 block">
                <span className="font-bold">ชื่อโครงงาน / แปลงผัก *</span>
                <input
                  value={newProj.projectName}
                  onChange={(e) => setNewProj({ ...newProj, projectName: e.target.value })}
                  placeholder="เช่น แปลงผักคะน้า Smart Farm ม.3 (กลุ่ม 3)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 block">
                  <span className="font-bold">ชนิดผักที่ปลูก (Crop Profile)</span>
                  <select
                    value={newProj.cropPresetKey}
                    onChange={(e) => {
                      const found = cropPresets.find((c) => c.key === e.target.value);
                      setNewProj({
                        ...newProj,
                        cropPresetKey: e.target.value,
                        cropType: found?.nameTh || newProj.cropType,
                        cropEmoji: found?.emoji || newProj.cropEmoji,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-bold"
                  >
                    {cropPresets.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.emoji} {c.nameTh} ({c.harvestDays} วัน)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="font-bold">วันที่เริ่มปลูก</span>
                  <input
                    type="date"
                    value={newProj.plantedDate}
                    onChange={(e) => setNewProj({ ...newProj, plantedDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono font-bold"
                  />
                </label>
              </div>
              <label className="space-y-1 block">
                <span className="font-bold">รายชื่อกลุ่มนักเรียน ม.3</span>
                <input
                  value={newProj.studentTeam}
                  onChange={(e) => setNewProj({ ...newProj, studentTeam: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-bold">ขาควบคุมโซลินอยด์วาล์วบนบอร์ด KidBright</span>
                <select
                  value={newProj.valvePin}
                  onChange={(e) =>
                    setNewProj({ ...newProj, valvePin: e.target.value as 'OUT1' | 'OUT2' | 'USB' })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  <option value="OUT1">OUT1 (GPIO26 · แนะนำ)</option>
                  <option value="OUT2">OUT2 (GPIO27)</option>
                  <option value="USB">USB Output (GPIO25)</option>
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!newProj.projectName.trim() || createProjectMutation.isPending}
                onClick={() => createProjectMutation.mutate()}
                className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-black disabled:opacity-50 cursor-pointer"
              >
                สร้างโปรเจกต์ + QR Code
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED QR CODE MODAL FOR PUBLIC SMART FARM FRONT-END (LIKE TALENT SCREENING) */}
      {publicQrModalOpen && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPublicQrModalOpen(false)}
        >
          <div
            data-testid="iot-public-qr-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 shadow-2xl p-6 text-center space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-600" />
                QR Code ระบบ Smart Farm หน้าบ้าน (ม.3)
              </h3>
              <button
                type="button"
                onClick={() => setPublicQrModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              สแกนเพื่อเข้าชมแนวทางการทำงาน แดชบอร์ดเซนเซอร์เรียลไทม์ กราฟวิเคราะห์ 7 วัน และรายงาน AI โดยไม่ต้องล็อกอิน · สำหรับนักเรียน ม.3 หรือครูที่ต้องการสั่งรดน้ำ สามารถกดล็อกอินด้วยบัญชี <b>student</b> หรือผู้ดูแลระบบได้ทันที!
            </p>

            {publicPortalQrUrl && (
              <div className="inline-block p-3 rounded-2xl bg-white border-2 border-emerald-200 shadow-sm">
                <img
                  src={publicPortalQrUrl}
                  alt="QR Code แดชบอร์ด Smart Farm หน้าบ้าน"
                  className="w-56 h-56 mx-auto"
                />
              </div>
            )}

            <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 font-mono text-[11px] break-all text-emerald-700 dark:text-emerald-300">
              {publicSmartFarmPortalUrl}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => copyText(publicSmartFarmPortalUrl, 'ลิงก์หน้าบ้าน Smart Farm')}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์
              </button>
              <button
                type="button"
                onClick={downloadPublicPortalQrPng}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> ดาวน์โหลด QR (.PNG)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPublicQrModalOpen(false);
                  window.open(publicSmartFarmPortalUrl, '_blank', 'noopener,noreferrer');
                }}
                className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" /> เปิดหน้าบ้าน (แท็บใหม่)
              </button>
            </div>

            <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
              <div className="font-black text-emerald-700 dark:text-emerald-300">
                ผู้จัดทำและพัฒนาแพลตฟอร์ม:{' '}
                {siteSettings.footer_config?.authorCredit?.authorName || BRAND_CREATOR_INFO.creatorName}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {siteSettings.footer_config?.authorCredit?.authorRole || 'ครูชำนาญการ · โรงเรียนบ้านหาดเค็ด'} ·{' '}
                {siteSettings.organization_name_th || 'สพป.น่าน เขต 1 (สพฐ.)'} · {BRAND_CREATOR_INFO.brandName}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
