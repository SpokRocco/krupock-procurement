import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  Activity,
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
  Smartphone,
  Sparkles,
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
  const [subTab, setSubTab] = useState<'dashboard' | 'app_builder' | 'hardware_guide'>('dashboard');
  const [selectedId, setSelectedId] = useState<string>('');
  const [quickDuration, setQuickDuration] = useState<number>(180);
  const [codeLang, setCodeLang] = useState<'micropython' | 'arduino' | 'webhook'>('micropython');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [toast, setToast] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newProj, setNewProj] = useState({
    projectName: '',
    cropType: 'ผักคะน้าอินทรีย์',
    studentTeam: 'นักเรียนชั้น ม.3 กลุ่มที่ 3',
    cropEmoji: '🌱',
    valvePin: 'OUT1' as 'OUT1' | 'OUT2' | 'USB',
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const iotQuery = useQuery({
    queryKey: ['iot-farm-projects'],
    queryFn: () => apiRequest<IotProjectsResponse>('/iot-farm/projects'),
    refetchInterval: 6000,
  });

  const projects = iotQuery.data?.projects || [];
  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || projects[0] || null,
    [projects, selectedId]
  );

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

  const publicAppUrl = useMemo(() => {
    if (!activeProject) return '';
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://krupock-procurement.vercel.app';
    return `${origin}/iot-remote/${activeProject.shareCode}`;
  }, [activeProject?.shareCode]);

  const deviceSyncUrl = useMemo(() => {
    if (!activeProject) return '';
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://krupock-procurement.vercel.app';
    return `${origin}/api/iot-farm/device/${activeProject.deviceKey}/sync`;
  }, [activeProject?.deviceKey]);

  const deviceWebhookUrl = useMemo(() => {
    if (!activeProject) return '';
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://krupock-procurement.vercel.app';
    return `${origin}/api/iot-farm/device/${activeProject.deviceKey}/webhook`;
  }, [activeProject?.deviceKey]);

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
    }) =>
      apiRequest(`/iot-farm/projects/${activeProject!.id}/command`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async (_res, vars) => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      showToast(
        vars.valveStatus === 'ON'
          ? `สั่งเปิดโซลินอยด์วาล์ว (${activeProject?.valvePin}) รดน้ำผักแล้ว!`
          : vars.valveStatus === 'OFF'
          ? 'สั่งปิดโซลินอยด์วาล์วเรียบร้อย'
          : `เปลี่ยนโหมดเป็น ${vars.controlMode} เรียบร้อย`
      );
    },
  });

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
        cropType: 'ผักคะน้าอินทรีย์',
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

  const microPythonCode = activeProject
    ? `# ==========================================================
# KidBright32 (ESP32) Smart Vegetable Watering - MicroPython
# โครงงาน: ${activeProject.projectName}
# วิธีเชื่อมต่อ: HTTP REST Polling + Telemetry Sync (เสถียรที่สุดกับ Vercel)
# ต่อ Relay โซลินอยด์วาล์ว 12V เข้าช่อง ${activeProject.valvePin} (OUT1=GPIO26, OUT2=GPIO27, USB=GPIO25)
# ต่อเซ็นเซอร์ความชื้นดิน (Soil Moisture) เข้าช่อง IN1 (GPIO32)
# ==========================================================
import network, urequests, time
from machine import Pin, ADC

WIFI_SSID = "ชื่อไวไฟโรงเรียนบ้านหาดเค็ด"
WIFI_PASS = "รหัสผ่านไวไฟ"
SYNC_URL  = "${deviceSyncUrl}"

# ขาควบคุมโซลินอยด์วาล์ว (${activeProject.valvePin})
PIN_MAP = {"OUT1": 26, "OUT2": 27, "USB": 25}
valve = Pin(PIN_MAP["${activeProject.valvePin}"], Pin.OUT)
soil_adc = ADC(Pin(32))
soil_adc.atten(ADC.ATTN_11DB)

wlan = network.WLAN(network.STA_IF)
wlan.active(True)
wlan.connect(WIFI_SSID, WIFI_PASS)
while not wlan.isconnected():
    time.sleep(0.5)
print("Connected Wi-Fi:", wlan.ifconfig())

while True:
    try:
        raw = soil_adc.read() # 0..4095 (แห้ง=ค่าสูง, เปียก=ค่าต่ำ)
        moisture = max(0, min(100, int((4095 - raw) * 100 / 4095)))
        url = "{}?moisture={}&temp=29.5&light=620".format(SYNC_URL, moisture)
        res = urequests.get(url)
        data = res.json()
        res.close()

        # สั่งเปิด/ปิดโซลินอยด์วาล์วตามคำสั่งจากแอปมือถือ/เว็บ KRUPOCK.COM
        is_on = 1 if data.get("valve") == "ON" else 0
        valve.value(is_on)
        print("Moisture:", moisture, "% | Valve:", data.get("valve"))
    except Exception as e:
        print("Sync error:", e)
    time.sleep(3)  # อัปเดตทุก 3 วินาที`
    : '';

  const arduinoCode = activeProject
    ? `// ==========================================================
// KidBright32 (ESP32) Smart Vegetable Watering - Arduino / KB-IDE
// โครงงาน: ${activeProject.projectName}
// ==========================================================
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "ชื่อไวไฟโรงเรียนบ้านหาดเค็ด";
const char* WIFI_PASS = "รหัสผ่านไวไฟ";
const String SYNC_URL = "${deviceSyncUrl}";

const int VALVE_PIN = ${activeProject.valvePin === 'OUT1' ? 26 : activeProject.valvePin === 'OUT2' ? 27 : 25}; // ${activeProject.valvePin}
const int SOIL_PIN  = 32; // IN1 (Analog)

void setup() {
  Serial.begin(115200);
  pinMode(VALVE_PIN, OUTPUT);
  digitalWrite(VALVE_PIN, LOW);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("\\nWi-Fi Connected!");
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    int raw = analogRead(SOIL_PIN);
    int moisture = constrain(map(raw, 4095, 1200, 0, 100), 0, 100);
    HTTPClient http;
    http.begin(SYNC_URL + "?moisture=" + String(moisture) + "&temp=29.2&light=650");
    int code = http.GET();
    if (code == 200) {
      StaticJsonDocument<256> doc;
      deserializeJson(doc, http.getString());
      String valve = doc["valve"] | "OFF";
      digitalWrite(VALVE_PIN, valve == "ON" ? HIGH : LOW);
      Serial.println("Moisture=" + String(moisture) + "% Valve=" + valve);
    }
    http.end();
  }
  delay(3000);
}`
    : '';

  const webhookSample = activeProject
    ? `# 1) KidBright / ESP32 Polling + ส่งค่าเซ็นเซอร์ (1 บล็อก HTTP GET)
GET ${deviceSyncUrl}?moisture=42&temp=29.5&light=640

# 2) Incoming Webhook (POST JSON จาก ESP32 / LINE / IFTTT)
POST ${deviceWebhookUrl}
Content-Type: application/json

{
  "soilMoisture": 42,
  "temperatureC": 29.5,
  "lightLux": 640,
  "valve": "ON",
  "durationSec": 180
}`
    : '';

  const copyText = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt).then(() => showToast(`คัดลอก ${label} แล้ว!`));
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
              นวัตกรรมเกษตรอัจฉริยะ ม.3 · บอร์ด KidBright32 (ESP32 Wi-Fi) + โซลินอยด์วาล์ว IoT
            </span>
            <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              <Cpu className="w-6 h-6 text-amber-300" />
              ระบบควบคุมการรดน้ำผัก IoT KidBright &amp; ออกแบบแอปมือถือ (QR Code)
            </h1>
            <p className="text-xs text-emerald-50/90 leading-relaxed">
              สั่งเปิด-ปิดโซลินอยด์วาล์วผ่าน Wi-Fi ด้วย Hybrid REST/Webhook API · ให้นักเรียน ม.3 ออกแบบหน้ากากแอปของกลุ่มตัวเอง และแชร์เป็น QR Code ให้เปิดควบคุมบนมือถือได้ทันที
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" /> สร้างโปรเจกต์แปลงผัก ม.3 ใหม่
          </button>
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

        {/* 3 Main Sub-Tabs */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            { id: 'dashboard' as const, icon: Activity, label: '1. แดชบอร์ดรดน้ำผัก & สั่งงานโซลินอยด์' },
            { id: 'app_builder' as const, icon: Smartphone, label: '2. ออกแบบหน้ากากแอป ม.3 & แชร์ QR Code' },
            { id: 'hardware_guide' as const, icon: Code2, label: '3. การเชื่อมต่อ KidBright (Webhook/MQTT) & โค้ด' },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-4 py-2 rounded-full font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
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
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div
              className={`rounded-2xl p-4 text-white shadow-md ${
                activeProject.valveStatus === 'ON'
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
                  : 'bg-gradient-to-br from-slate-700 to-slate-800'
              }`}
            >
              <div className="text-[11px] font-bold opacity-85">สถานะโซลินอยด์วาล์ว</div>
              <div className="text-xl font-black mt-1 flex items-center gap-1.5">
                <Power className="w-5 h-5" />
                {activeProject.valveStatus === 'ON' ? 'เปิดรดน้ำ' : 'ปิดวาล์ว'}
              </div>
              <div className="text-[10px] opacity-80 mt-1">
                ขาควบคุม: {activeProject.valvePin} · โหมด {activeProject.controlMode}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-md">
              <div className="text-[11px] font-bold opacity-85">ความชื้นในดิน (Soil)</div>
              <div className="text-2xl font-black mt-1 flex items-center gap-1">
                <Droplets className="w-5 h-5" /> {activeProject.latestTelemetry.soilMoisture}%
              </div>
              <div className="text-[10px] opacity-80 mt-1">
                Auto: &lt;{activeProject.autoMoistureMin}% เปิด · &ge;{activeProject.autoMoistureMax}% ปิด
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-md">
              <div className="text-[11px] font-bold opacity-85">อุณหภูมิแปลงผัก (LM73)</div>
              <div className="text-2xl font-black mt-1 flex items-center gap-1">
                <Thermometer className="w-5 h-5" /> {activeProject.latestTelemetry.temperatureC}°C
              </div>
              <div className="text-[10px] opacity-80 mt-1">เซ็นเซอร์บนบอร์ด KidBright</div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-md">
              <div className="text-[11px] font-bold opacity-85">ความเข้มแสง (LDR)</div>
              <div className="text-2xl font-black mt-1 flex items-center gap-1">
                <Sun className="w-5 h-5" /> {activeProject.latestTelemetry.lightLux} Lux
              </div>
              <div className="text-[10px] opacity-80 mt-1">ปริมาณน้ำวันนี้ {activeProject.latestTelemetry.waterFlowLitersToday} ลิตร</div>
            </div>

            <div className="rounded-2xl p-4 bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md col-span-2 lg:col-span-1">
              <div className="text-[11px] font-bold opacity-85">การเชื่อมต่อ KidBright</div>
              <div className="text-lg font-black mt-1 flex items-center gap-1.5">
                <Wifi className="w-5 h-5 text-emerald-300" /> ออนไลน์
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
                  <Radio className="w-4 h-4 text-emerald-600" /> สั่งงานโซลินอยด์วาล์วผ่านอินเทอร์เน็ต
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10px]">
                  {activeProject.valvePin}
                </span>
              </div>

              <button
                type="button"
                disabled={commandMutation.isPending}
                onClick={() =>
                  commandMutation.mutate({
                    valveStatus: activeProject.valveStatus === 'ON' ? 'OFF' : 'ON',
                    durationSec: quickDuration,
                  })
                }
                className={`w-full py-4 rounded-2xl font-black text-base text-white shadow-lg transition flex items-center justify-center gap-2 cursor-pointer ${
                  activeProject.valveStatus === 'ON'
                    ? 'bg-gradient-to-r from-rose-500 to-red-600'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-600'
                }`}
              >
                <Power className="w-5 h-5" />
                {activeProject.valveStatus === 'ON'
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
                      commandMutation.mutate({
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

      {/* TAB 2: STUDENT MOBILE APP FACEPLATE BUILDER & QR CODE SHARING */}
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

      {/* TAB 3: KIDBRIGHT ARCHITECTURE (WEBHOOK / HTTP POLLING vs MQTT) & CODE GENERATOR */}
      {activeProject && subTab === 'hardware_guide' && (
        <div className="space-y-4">
          {/* Architecture Recommendation Banner */}
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-indigo-950/40 dark:to-sky-950/30 p-5 space-y-3">
            <h3 className="text-base font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-indigo-600" />
              คำตอบเชิงสถาปัตยกรรม: วิธีควบคุมบอร์ด KidBright ผ่าน Wi-Fi IoT ที่สมบูรณ์แบบที่สุดบน KRUPOCK.COM
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-500 p-3.5 space-y-1.5 shadow-sm">
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                  แนะนำอันดับ 1 (พร้อมใช้ทันที 100%)
                </span>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  HTTP REST Polling + Incoming Webhook
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  บอร์ด KidBright (ESP32) ยิงคำขอ <code>HTTP GET /sync</code> ทุก 2–3 วินาทีผ่าน Wi-Fi โรงเรียน ส่งค่าความชื้น/อุณหภูมิขึ้นเว็บและรับคำสั่งเปิด-ปิดวาล์วกลับในคำขอเดียว ทำงานกับ Vercel Serverless ได้ 100% <b>ไม่ต้องสมัคร Broker หรือเปิดพอร์ต Router เพิ่ม</b>
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black">
                  ทางเลือกเรียลไทม์ (&lt;0.2 วินาที)
                </span>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  MQTT Broker (NETPIE 2020 / HiveMQ)
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  สั่งงานทันทีแบบ Push ไม่ต้องรอ Polling เหมาะกับงานแข่งขันระดับประเทศ ใช้ร่วมกับปลั๊กอิน MQTT ใน KidBright IDE / MicroBlock ได้ทันที (Topic: <code>{activeProject.mqttTopic}</code>)
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                  การต่อวงจรโซลินอยด์วาล์ว 12V
                </span>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  KidBright OUT1 → Relay 5V → Solenoid 12V
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  ต่อขา <b>OUT1 (GPIO26)</b> เข้าโมดูล Relay 5V (ห้ามต่อโซลินอยด์ตรงเข้าบอร์ด) แล้วใช้ Adapter 12V 2A จ่ายไฟผ่านหน้าสัมผัส NO/COM ของรีเลย์ไปยังโซลินอยด์วาล์ว 12V และต่อเซ็นเซอร์ความชื้นดินเข้าช่อง <b>IN1 (GPIO32)</b>
                </p>
              </div>
            </div>
          </div>

          {/* Code Generator */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'micropython' as const, label: 'MicroPython (MicroBlock IDE)' },
                  { id: 'arduino' as const, label: 'Arduino C++ (KB-IDE / ESP32)' },
                  { id: 'webhook' as const, label: 'Webhook & REST API URL' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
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
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      codeLang === 'micropython'
                        ? microPythonCode
                        : codeLang === 'arduino'
                        ? arduinoCode
                        : webhookSample,
                      'โค้ด KidBright'
                    )
                  }
                  className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> คัดลอกโค้ดพร้อมอัปโหลด
                </button>
              </div>
            </div>

            <pre className="rounded-2xl bg-slate-950 text-emerald-300 p-4 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {codeLang === 'micropython'
                ? microPythonCode
                : codeLang === 'arduino'
                ? arduinoCode
                : webhookSample}
            </pre>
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
              <label className="space-y-1 block">
                <span className="font-bold">ชนิดผักที่ปลูก</span>
                <input
                  value={newProj.cropType}
                  onChange={(e) => setNewProj({ ...newProj, cropType: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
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
    </div>
  );
};
