import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { BRAND_CREATOR_INFO, ROLE_METADATA } from '@obec/shared';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  Download,
  Droplets,
  Eye,
  EyeOff,
  History,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Power,
  QrCode,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Sprout,
  Sun,
  Thermometer,
  Timer,
  TrendingUp,
  Unlock,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/apiClient';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useIotMqttClient } from '../hooks/useIotMqttClient';
import type { AiGrowthAdviceDto, CropProfileDto } from '../components/innovation/IotGrowthAnalyticsAiPanel';

interface PublicSmartFarmProjectDto {
  id: string;
  shareCode: string;
  projectName: string;
  cropType: string;
  gradeLevel: string;
  studentTeam: string;
  advisorName: string;
  boardModel: string;
  valvePin: 'OUT1' | 'OUT2' | 'USB';
  protocolMode: string;
  valveStatus: 'ON' | 'OFF';
  controlMode: 'AUTO' | 'MANUAL';
  autoMoistureMin: number;
  autoMoistureMax: number;
  defaultDurationSec: number;
  valveExpiresAt: string | null;
  dbLogIntervalMin: number;
  telegramActive: boolean;
  latestTelemetry: {
    soilMoisture: number;
    temperatureC: number;
    lightLux: number;
    waterFlowLitersToday: number;
    wifiRssi: number;
    boardOnline: boolean;
    lastSeenAt: string;
  };
  cropProfile?: CropProfileDto;
  cropStage: {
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
  };
  analytics: {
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
    dailySeries: Array<{
      dateKey: string;
      dayLabel: string;
      avgMoisture: number;
      afternoonMoisture: number;
      maxTemp: number;
      wateringCount: number;
    }>;
  };
  lastAiAdvice: AiGrowthAdviceDto | null;
  faceplate: {
    appTitle: string;
    subtitle: string;
    cropEmoji: string;
    buttonLabelOn: string;
    buttonLabelOff: string;
  };
  publicMqtt: {
    provider?: string;
    wsUrl: string;
    tcpHost?: string;
    tcpPort?: number;
    clientIdPrefix?: string;
    sensorTopic: string;
    controlTopic: string;
    simpleControlTopic?: string;
    controlPayloadFormat?: 'JSON_AND_CMD' | 'NUMERIC_1_0' | 'PLAIN_ON_OFF';
    autoConnectWs: boolean;
  } | null;
  recentTelemetry: Array<{
    id: string;
    timeLabel: string;
    soilMoisture: number;
    temperatureC: number;
    lightLux: number;
    valveStatus: 'ON' | 'OFF';
  }>;
  recentLogs: Array<{
    id: string;
    action: string;
    source: string;
    actorName: string;
    soilMoistureAtTime: number;
    notes: string;
    createdAt: string;
  }>;
  updatedAt: string;
}

interface PublicOverviewResponse {
  ok: boolean;
  schoolName: string;
  projects: PublicSmartFarmProjectDto[];
}

export const PublicSmartFarmPage: React.FC<{
  onReturnHome?: () => void;
}> = ({ onReturnHome }) => {
  const qc = useQueryClient();
  const { user, login, logout } = useAuth();
  const { siteSettings } = useSiteSettings();

  const [selectedId, setSelectedId] = useState('');
  const [quickDuration, setQuickDuration] = useState(180);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [toast, setToast] = useState('');

  // Inline Login Modal state (NO pre-filled credentials for security)
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };

  const publicSmartFarmUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://krupock.com';
    return `${origin}/smart-farm`;
  }, []);

  useEffect(() => {
    QRCode.toDataURL(publicSmartFarmUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [publicSmartFarmUrl]);

  const overviewQuery = useQuery({
    queryKey: ['public-smart-farm-overview'],
    queryFn: async () => {
      const res = await fetch('/api/iot-farm/public-overview');
      const data = (await res.json()) as PublicOverviewResponse;
      if (!res.ok || !data.ok) throw new Error('ไม่สามารถโหลดข้อมูล Smart Farm ได้');
      return data;
    },
    refetchInterval: 6000,
  });

  const projects = overviewQuery.data?.projects || [];
  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || projects[0] || null,
    [projects, selectedId]
  );

  // Real-time read-only MQTT WebSocket listener (so public gauges tick live!)
  const mqttConfig = useMemo(() => {
    if (!activeProject?.publicMqtt) return null;
    return {
      wsUrl: activeProject.publicMqtt.wsUrl,
      sensorTopic: activeProject.publicMqtt.sensorTopic,
      controlTopic: activeProject.publicMqtt.controlTopic,
      simpleControlTopic:
        activeProject.publicMqtt.simpleControlTopic ||
        `${activeProject.publicMqtt.controlTopic}/cmd`,
      controlPayloadFormat: activeProject.publicMqtt.controlPayloadFormat || 'JSON_AND_CMD',
      clientIdPrefix: `krupock_pub_${activeProject.shareCode}`,
      autoConnectWs: activeProject.publicMqtt.autoConnectWs,
    };
  }, [
    activeProject?.id,
    activeProject?.publicMqtt?.wsUrl,
    activeProject?.publicMqtt?.sensorTopic,
    activeProject?.publicMqtt?.controlTopic,
    activeProject?.publicMqtt?.simpleControlTopic,
    activeProject?.publicMqtt?.controlPayloadFormat,
  ]);

  const mqttClient = useIotMqttClient(mqttConfig);

  const liveMoisture =
    mqttClient.liveSensor?.soilMoisture ?? activeProject?.latestTelemetry.soilMoisture ?? 0;
  const liveTemp =
    mqttClient.liveSensor?.temperatureC ?? activeProject?.latestTelemetry.temperatureC ?? 0;
  const liveLight =
    mqttClient.liveSensor?.lightLux ?? activeProject?.latestTelemetry.lightLux ?? 0;
  const liveValve: 'ON' | 'OFF' = mqttClient.liveValveState ?? activeProject?.valveStatus ?? 'OFF';

  // Authenticated Valve Command Mutation (unlocked for Student / Teacher / Super Admin)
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
      await qc.invalidateQueries({ queryKey: ['public-smart-farm-overview'] });
      showToast(
        vars.valveStatus === 'ON'
          ? `สั่งเปิดโซลินอยด์วาล์ว (${activeProject?.valvePin}) รดน้ำผักเรียบร้อย!`
          : vars.valveStatus === 'OFF'
          ? 'สั่งปิดโซลินอยด์วาล์วเรียบร้อยแล้ว'
          : `เปลี่ยนโหมดเป็น ${vars.controlMode} เรียบร้อย`
      );
    },
    onError: (e: unknown) => showToast(e instanceof Error ? e.message : 'สั่งงานไม่สำเร็จ'),
  });

  const handleControlAction = (payload: {
    valveStatus?: 'ON' | 'OFF';
    controlMode?: 'AUTO' | 'MANUAL';
    durationSec?: number;
  }) => {
    if (!user) {
      setLoginModalOpen(true);
      return;
    }
    if (!activeProject) return;
    const nextValve = payload.valveStatus ?? liveValve;
    const isOn = nextValve === 'ON';
    const mqttSent = mqttClient.publishControl({
      valvePin: activeProject.valvePin,
      valve: nextValve,
      out1: activeProject.valvePin === 'OUT1' && isOn ? 1 : 0,
      out2: activeProject.valvePin === 'OUT2' && isOn ? 1 : 0,
      usb: activeProject.valvePin === 'USB' && isOn ? 1 : 0,
      mode: payload.controlMode ?? activeProject.controlMode,
      durationSec: isOn ? payload.durationSec || quickDuration : 0,
      source: user.role === 'VIEWER_STUDENT' ? 'STUDENT_PUBLIC_PORTAL' : 'ADMIN_PUBLIC_PORTAL',
    });
    commandMutation.mutate({
      ...payload,
      source: mqttSent ? 'MQTT_REALTIME' : 'WEB_DASHBOARD',
      skipServerMqttPublish: mqttSent,
    });
  };

  const handleInlineLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!username.trim() || !password) {
      setLoginError('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }
    setLoginBusy(true);
    try {
      await login(username.trim(), password);
      setLoginModalOpen(false);
      setPassword('');
      showToast('เข้าสู่ระบบสำเร็จ! ปลดล็อกปุ่มสั่งเปิด-ปิดโซลินอยด์วาล์วเรียบร้อย');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleBackHome = () => {
    if (onReturnHome) {
      onReturnHome();
      return;
    }
    window.location.assign('/');
  };

  const downloadQrPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'QR_SmartFarm_Public_Hadket.png';
    a.click();
    showToast('ดาวน์โหลด QR Code แดชบอร์ด Smart Farm (.PNG) เรียบร้อย!');
  };

  return (
    <div className="min-h-screen bg-[#F4F7F6] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-12">
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[95] px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* ================= PUBLIC TOP BAR ================= */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleBackHome}
              className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก KRUPOCK.COM
            </button>
            <div className="hidden sm:flex items-center gap-1.5 font-black text-emerald-800 dark:text-emerald-300">
              <Sprout className="w-4 h-4 text-emerald-600" />
              <span>Smart Farm IoT ม.3 · {overviewQuery.data?.schoolName || 'โรงเรียนบ้านหาดเค็ด'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full font-black text-[10.5px] inline-flex items-center gap-1 ${
                mqttClient.status === 'connected'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
              }`}
            >
              <Radio className="w-3 h-3" />
              {mqttClient.status === 'connected' ? 'LIVE MQTT WSS' : 'อัปเดตเรียลไทม์อัตโนมัติ'}
            </span>

            <button
              type="button"
              data-testid="public-farm-qr-btn"
              onClick={() => setQrModalOpen(true)}
              className="px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <QrCode className="w-3.5 h-3.5" /> QR Code ระบบนี้
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <span
                  data-testid="public-farm-auth-badge"
                  className="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-black inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>
                    {user.fullName} ({ROLE_METADATA[user.role]?.labelTh || user.role})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    showToast('ออกจากระบบควบคุมแล้ว กลับสู่โหมดรับชมสาธารณะ');
                  }}
                  className="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> ล็อกปุ่มรดน้ำ
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <LogIn className="w-3.5 h-3.5" /> เข้าสู่ระบบสั่งรดน้ำ (นักเรียน / แอดมิน)
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-5 text-xs">
        {/* ================= HERO BANNER ================= */}
        <div className="rounded-[28px] bg-gradient-to-br from-emerald-700 via-teal-600 to-cyan-700 text-white p-6 shadow-xl space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold text-amber-100">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                แดชบอร์ดรายงานผลสาธารณะ (Public Live View) · โครงงานเกษตรอัจฉริยะ IoT KidBright ชั้น ม.3
              </span>
              <h1 className="text-xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5">
                <Cpu className="w-7 h-7 text-amber-300 shrink-0" />
                <span>Smart Farm IoT โรงเรียนบ้านหาดเค็ด</span>
              </h1>
              <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
                ติดตามค่าความชื้นดิน อุณหภูมิ แสง และแนวโน้มการเจริญเติบโตของแปลงผัก ม.3 แบบเรียลไทม์โดยไม่กระทบการตั้งค่าระบบ · เฉพาะนักเรียนและผู้ดูแลที่ยืนยันตัวตนจึงจะสั่งเปิด-ปิดโซลินอยด์วาล์วรดน้ำได้
              </p>
            </div>
          </div>

          {/* Project Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`px-3.5 py-2 rounded-2xl font-black inline-flex items-center gap-2 transition cursor-pointer ${
                  activeProject?.id === p.id
                    ? 'bg-white text-emerald-900 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <span className="text-base">{p.faceplate?.cropEmoji || '🌱'}</span>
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
        </div>

        {overviewQuery.isLoading && !activeProject && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
            <div className="font-black text-sm">กำลังเชื่อมต่อข้อมูลเซนเซอร์ Smart Farm เรียลไทม์...</div>
          </div>
        )}

        {activeProject && (
          <>
            {/* ================= REAL-TIME SENSOR KPI STRIP ================= */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div
                className={`rounded-2xl p-4 text-white shadow-md ${
                  liveValve === 'ON'
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
                    : 'bg-gradient-to-br from-slate-700 to-slate-800'
                }`}
              >
                <div className="text-[11px] font-bold opacity-85">สถานะโซลินอยด์วาล์ว</div>
                <div className="text-xl font-black mt-1 flex items-center gap-1.5" data-testid="public-farm-valve-status">
                  <Power className="w-5 h-5" />
                  {liveValve === 'ON' ? 'เปิดรดน้ำอยู่' : 'ปิดวาล์ว'}
                </div>
                <div className="text-[10px] opacity-80 mt-1">
                  ขา {activeProject.valvePin} · โหมด {activeProject.controlMode}
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-md">
                <div className="text-[11px] font-bold opacity-85">ความชื้นในดิน (Soil)</div>
                <div className="text-2xl font-black mt-1 flex items-center gap-1">
                  <Droplets className="w-5 h-5" /> {liveMoisture}%
                </div>
                <div className="h-1.5 rounded-full bg-white/25 overflow-hidden mt-1.5">
                  <div className="h-full bg-amber-300 rounded-full" style={{ width: `${Math.min(100, liveMoisture)}%` }} />
                </div>
                <div className="text-[10px] opacity-85 mt-1">
                  เกณฑ์ Auto: &lt;{activeProject.autoMoistureMin}% เปิด · &ge;{activeProject.autoMoistureMax}% ปิด
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-md">
                <div className="text-[11px] font-bold opacity-85">อุณหภูมิแปลงผัก (LM73)</div>
                <div className="text-2xl font-black mt-1 flex items-center gap-1">
                  <Thermometer className="w-5 h-5" /> {liveTemp}°C
                </div>
                <div className="text-[10px] opacity-80 mt-1">เซนเซอร์บนบอร์ด KidBright32</div>
              </div>

              <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-md">
                <div className="text-[11px] font-bold opacity-85">ความเข้มแสง (LDR)</div>
                <div className="text-2xl font-black mt-1 flex items-center gap-1">
                  <Sun className="w-5 h-5" /> {liveLight} Lux
                </div>
                <div className="text-[10px] opacity-80 mt-1">
                  น้ำที่ใช้สะสมวันนี้ {activeProject.latestTelemetry.waterFlowLitersToday} ลิตร
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md col-span-2 lg:col-span-1">
                <div className="text-[11px] font-bold opacity-85">อายุพืชปัจจุบัน</div>
                <div className="text-xl font-black mt-1 flex items-center gap-1.5">
                  <Sprout className="w-5 h-5 text-emerald-300" />
                  {activeProject.cropStage.ageDays} วัน
                </div>
                <div className="text-[10px] opacity-85 mt-1">
                  สัปดาห์ที่ {activeProject.cropStage.currentWeek}/{activeProject.cropStage.totalWeeks} · เก็บเกี่ยว {activeProject.cropStage.expectedHarvestDate}
                </div>
              </div>
            </div>

            {/* ================= CONTROL GATE + GROWTH PROGRESS ================= */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Watering Action Gate (Read-only until Student / Admin logs in!) */}
              <div
                data-testid="public-farm-control-gate"
                className="lg:col-span-5 rounded-3xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    {user ? (
                      <Unlock className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Lock className="w-4 h-4 text-amber-600" />
                    )}
                    แผงควบคุมการรดน้ำโซลินอยด์วาล์ว
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-black text-[10px] ${
                      user ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {user ? 'ปลดล็อกสั่งงานแล้ว ✓' : 'โหมดรับชมอย่างเดียว'}
                  </span>
                </div>

                {!user ? (
                  <div className="rounded-2xl border-2 border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/25 p-5 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                      <Lock className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-black text-slate-900 dark:text-white">
                        ต้องการสั่งเปิด-ปิดน้ำ กรุณาเข้าสู่ระบบยืนยันตัวตน
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        ผู้เยี่ยมชมสามารถดูสถานะเซนเซอร์ กราฟวิเคราะห์ 7 วัน และรายงาน AI ได้อิสระ แต่การสั่งงานโซลินอยด์วาล์วจำกัดสิทธิ์เฉพาะ <b>นักเรียนชั้น ม.3 (บัญชี student)</b> และ <b>ครู/ผู้ดูแลระบบ</b> เท่านั้น
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="public-farm-open-login-btn"
                      onClick={() => setLoginModalOpen(true)}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-emerald-600 hover:brightness-105 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      เข้าสู่ระบบเพื่อสั่งรดน้ำ (นักเรียน / แอดมิน)
                    </button>
                  </div>
                ) : (
                  <div data-testid="public-farm-unlocked-controls" className="space-y-3.5">
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-emerald-900 dark:text-emerald-200">
                        ผู้สั่งงาน: <b>{user.fullName}</b> (@{user.username})
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-black text-[10px]">
                        {user.role === 'VIEWER_STUDENT' ? 'นักเรียน ม.3' : user.role}
                      </span>
                    </div>

                    <button
                      type="button"
                      data-testid="public-farm-valve-btn"
                      disabled={commandMutation.isPending}
                      onClick={() =>
                        handleControlAction({
                          valveStatus: liveValve === 'ON' ? 'OFF' : 'ON',
                          durationSec: quickDuration,
                        })
                      }
                      className={`w-full py-4 rounded-2xl font-black text-base text-white shadow-lg transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                        liveValve === 'ON'
                          ? 'bg-gradient-to-r from-rose-500 to-red-600'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-600'
                      }`}
                    >
                      <Power className="w-5 h-5" />
                      {liveValve === 'ON'
                        ? activeProject.faceplate?.buttonLabelOff || 'ปิดโซลินอยด์วาล์วทันที'
                        : `${activeProject.faceplate?.buttonLabelOn || 'เปิดโซลินอยด์รดน้ำผัก'} (${Math.round(quickDuration / 60)} นาที)`}
                    </button>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                        <Timer className="w-3.5 h-3.5" /> ตั้งเวลารดน้ำด่วน (ตัดอัตโนมัติป้องกันน้ำล้น)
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

                    <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                      <span className="font-black">โหมดควบคุมอัตโนมัติ (AUTO)</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleControlAction({
                            controlMode: activeProject.controlMode === 'AUTO' ? 'MANUAL' : 'AUTO',
                          })
                        }
                        className={`px-3.5 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                          activeProject.controlMode === 'AUTO'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-300 text-slate-800'
                        }`}
                      >
                        {activeProject.controlMode === 'AUTO' ? 'AUTO: เปิดอยู่' : 'MANUAL: สั่งเอง'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 space-y-0.5">
                  <div>
                    <b>ทีมผู้รับผิดชอบ:</b> {activeProject.studentTeam}
                  </div>
                  <div>
                    <b>ครูที่ปรึกษาโครงงาน:</b> {activeProject.advisorName} · บอร์ด {activeProject.boardModel}
                  </div>
                </div>
              </div>

              {/* Right: Crop Growth Stage + System How-It-Works */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-3xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[10.5px] font-black">
                        ความคืบหน้าการเจริญเติบโตของพืช
                      </span>
                      <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1">
                        {activeProject.cropProfile?.cropName || activeProject.cropType} · {activeProject.cropStage.stageTitleTh}
                      </h3>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-black text-emerald-700 dark:text-emerald-300">
                        {activeProject.cropStage.progressPct}%
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        อีก {activeProject.cropStage.daysRemaining} วันเก็บเกี่ยว
                      </div>
                    </div>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-lime-500"
                      style={{ width: `${activeProject.cropStage.progressPct}%` }}
                    />
                  </div>
                  <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
                    💡 <b>แนวทางดูแลสัปดาห์นี้:</b> {activeProject.cropStage.stageCareTipTh}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <div
                      className={`rounded-xl px-2.5 py-2 text-center font-black text-[11px] border ${
                        activeProject.cropStage.moistureInRange
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-300 text-amber-800'
                      }`}
                    >
                      ความชื้น {liveMoisture}% {activeProject.cropStage.moistureInRange ? '✓' : '⚠'}
                    </div>
                    <div
                      className={`rounded-xl px-2.5 py-2 text-center font-black text-[11px] border ${
                        activeProject.cropStage.tempInRange
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-orange-50 border-orange-300 text-orange-800'
                      }`}
                    >
                      อุณหภูมิ {liveTemp}°C {activeProject.cropStage.tempInRange ? '✓' : '⚠'}
                    </div>
                    <div
                      className={`rounded-xl px-2.5 py-2 text-center font-black text-[11px] border ${
                        activeProject.cropStage.lightInRange
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-sky-50 border-sky-300 text-sky-800'
                      }`}
                    >
                      แสง {liveLight} Lux {activeProject.cropStage.lightInRange ? '✓' : '⚠'}
                    </div>
                  </div>
                </div>

                {/* System How-It-Works (Hybrid Architecture Overview) */}
                <div className="rounded-3xl border border-indigo-200/80 dark:border-indigo-900 bg-gradient-to-br from-indigo-50/60 via-white to-sky-50/50 dark:from-slate-900 dark:to-indigo-950/30 p-4 space-y-2.5">
                  <div className="font-black text-sm text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-indigo-600" />
                    แนวทางการทำงานของระบบ (Hybrid IoT Architecture · ชั้น ม.3)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                      <div className="font-black text-emerald-700 flex items-center gap-1">
                        <Wifi className="w-3.5 h-3.5" /> 1. บอร์ด KidBright
                      </div>
                      <p className="text-[10.5px] text-slate-500">
                        อ่านค่าความชื้นดิน (IN1), อุณหภูมิ LM73, แสง LDR และคุมรีเลย์โซลินอยด์ 12V
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                      <div className="font-black text-indigo-700 flex items-center gap-1">
                        <Radio className="w-3.5 h-3.5" /> 2. MQTT 2 ทาง
                      </div>
                      <p className="text-[10.5px] text-slate-500">
                        ส่งค่าเรียลไทม์ผ่าน <code>farm/sensor</code> และสั่งวาล์วทันทีผ่าน <code>farm/control</code>
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                      <div className="font-black text-sky-700 flex items-center gap-1">
                        <Database className="w-3.5 h-3.5" /> 3. DB &amp; Telegram
                      </div>
                      <p className="text-[10.5px] text-slate-500">
                        บันทึก Supabase ทุก {activeProject.dbLogIntervalMin} นาที &amp; แจ้งเตือน/สั่งงานผ่าน Telegram Bot
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                      <div className="font-black text-violet-700 flex items-center gap-1">
                        <Brain className="w-3.5 h-3.5" /> 4. Gemini AI
                      </div>
                      <p className="text-[10.5px] text-slate-500">
                        วิเคราะห์ข้อมูลย้อนหลัง 7 วัน ตรวจดินแห้งช่วงบ่าย และแนะนำเกณฑ์รดน้ำอัตโนมัติ
                      </p>
                    </div>
                  </div>

                  {/* Public Read-Only MQTT Reference URL & microBlock IDE Info */}
                  {activeProject.publicMqtt && (
                    <div
                      data-testid="public-farm-mqtt-ref-card"
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900 p-3 space-y-2 mt-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="text-[11px] font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <Radio className="w-3.5 h-3.5 text-emerald-600" />
                          ข้อมูลอ้างอิง MQTT Reference URL (KidBright32 · microBlock IDE)
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          TCP {activeProject.publicMqtt.tcpHost || 'broker.hivemq.com'}:
                          {activeProject.publicMqtt.tcpPort || 1883}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10.5px]">
                        {[
                          { label: 'Reference WSS URL', val: activeProject.publicMqtt.wsUrl },
                          {
                            label: 'Topic ขาขึ้น (Sensor)',
                            val: activeProject.publicMqtt.sensorTopic,
                          },
                          {
                            label: 'Topic ขาลง (JSON)',
                            val: activeProject.publicMqtt.controlTopic,
                          },
                          {
                            label: 'Topic ขาลง microBlock (1/0)',
                            val:
                              activeProject.publicMqtt.simpleControlTopic ||
                              `${activeProject.publicMqtt.controlTopic}/cmd`,
                          },
                        ].map((row) => (
                          <div
                            key={row.label}
                            className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-1.5"
                          >
                            <div className="min-w-0">
                              <div className="text-[9.5px] font-bold text-slate-500">
                                {row.label}
                              </div>
                              <div className="font-mono font-bold text-slate-800 dark:text-emerald-200 truncate">
                                {row.val}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(row.val);
                                showToast(`คัดลอก ${row.label} แล้ว!`);
                              }}
                              className="p-1 rounded-lg hover:bg-emerald-100 text-slate-600 cursor-pointer shrink-0"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ================= 7-DAY ANALYTICS + HOURLY CHARTS ================= */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-indigo-600" />
                    กราฟวิเคราะห์แนวโน้ม 7 วันย้อนหลัง (ความชื้น · อุณหภูมิ · จำนวนครั้งรดน้ำ)
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10.5px]">
                    ชื้นเฉลี่ย 7 วัน {activeProject.analytics.avgMoisture7d}% · รดน้ำ {activeProject.analytics.totalWaterings7d} ครั้ง
                  </span>
                </div>

                <div
                  className={`rounded-xl p-2.5 border flex items-start gap-2 text-[11px] font-bold ${
                    activeProject.analytics.fastDryingDetected
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  {activeProject.analytics.fastDryingDetected ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <span>{activeProject.analytics.fastDryingSummaryTh}</span>
                </div>

                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={activeProject.analytics.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="dayLabel" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        yAxisId="right"
                        dataKey="wateringCount"
                        name="รดน้ำ/วัน"
                        fill="#6366f1"
                        radius={[6, 6, 0, 0]}
                        barSize={20}
                        opacity={0.75}
                      />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="avgMoisture"
                        name="ชื้นเฉลี่ย (%)"
                        stroke="#059669"
                        strokeWidth={2.5}
                      />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="afternoonMoisture"
                        name="ชื้นช่วงบ่าย (%)"
                        stroke="#e11d48"
                        strokeWidth={2}
                        strokeDasharray="5 3"
                      />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="maxTemp"
                        name="อุณหภูมิสูงสุด (°C)"
                        stroke="#f97316"
                        strokeWidth={2}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
                <h3 className="text-sm font-black flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-cyan-600" />
                  กราฟความชื้นในดิน (%) และอุณหภูมิ (°C) ล่าสุด
                </h3>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={activeProject.recentTelemetry}>
                      <defs>
                        <linearGradient id="pubSoilGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="timeLabel" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="soilMoisture"
                        name="ความชื้นดิน (%)"
                        stroke="#059669"
                        strokeWidth={2.5}
                        fill="url(#pubSoilGrad)"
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

                {/* Latest AI Report Preview OR Recent Watering Logs */}
                {activeProject.lastAiAdvice ? (
                  <div className="rounded-2xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-black text-violet-800 dark:text-violet-200">
                      <span className="inline-flex items-center gap-1">
                        <Brain className="w-4 h-4" /> รายงานวิเคราะห์ AI ล่าสุด
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px]">
                        {activeProject.lastAiAdvice.healthScore}/100 ({activeProject.lastAiAdvice.healthGrade})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                      {activeProject.lastAiAdvice.summaryTh}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1.5">
                    <div className="font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-indigo-600" /> ประวัติการรดน้ำล่าสุด
                    </div>
                    <div className="max-h-28 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-700">
                      {activeProject.recentLogs.slice(0, 4).map((l) => (
                        <div key={l.id} className="py-1 text-[10.5px]">
                          <div className="font-bold truncate">{l.notes}</div>
                          <div className="text-slate-500">โดย {l.actorName} · ชื้น {l.soilMoistureAtTime}%</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ================= CREATOR ATTRIBUTION FOOTER ================= */}
            <footer className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>
                  นวัตกรรมเกษตรอัจฉริยะ ม.3 · {siteSettings.organization_name_th || 'โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1'}
                </span>
              </div>
              <div className="font-bold text-slate-700 dark:text-slate-300">
                พัฒนาโดย {siteSettings.footer_config?.authorCredit?.authorName || BRAND_CREATOR_INFO.creatorName} ·{' '}
                {BRAND_CREATOR_INFO.brandName}
              </div>
            </footer>
          </>
        )}
      </main>

      {/* ================= INLINE SMART FARM LOGIN MODAL ================= */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-[85] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLoginModalOpen(false)}
        >
          <div
            data-testid="public-farm-login-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 px-6 py-5 text-white flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10.5px] font-black">
                  <Lock className="w-3 h-3 text-amber-200" /> ยืนยันตัวตนเพื่อสั่งรดน้ำ Smart Farm
                </div>
                <h3 className="text-lg font-black mt-1">เข้าสู่ระบบควบคุมโซลินอยด์วาล์ว</h3>
                <p className="text-[11px] text-emerald-50/90">
                  รองรับบัญชี <b>นักเรียน ม.3 (student)</b> และ <b>ครู / ผู้ดูแลระบบ</b>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLoginModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleInlineLoginSubmit(e)} className="p-6 space-y-4 text-xs">
              {loginError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-rose-700 dark:text-rose-300 font-bold">
                  {loginError}
                </div>
              )}

              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-[11px] text-emerald-900 dark:text-emerald-200">
                🎓 <b>สำหรับนักเรียน ม.3:</b> ใช้บัญชีบทบาทนักเรียน (<code>student</code>) พร้อมรหัสผ่านที่ครูประจำโครงงานแจ้งไว้ (Super Admin เปลี่ยนรหัสได้ในเมนูจัดการสิทธิ์)
              </div>

              <label className="block space-y-1">
                <span className="font-black text-slate-700 dark:text-slate-200">ชื่อผู้ใช้ (Username)</span>
                <input
                  data-testid="public-farm-login-username"
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="กรอกชื่อผู้ใช้ เช่น student หรือ ชื่อผู้ใช้ครู/แอดมิน"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 font-bold"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-black text-slate-700 dark:text-slate-200">รหัสผ่าน (Password)</span>
                <div className="relative">
                  <input
                    data-testid="public-farm-login-password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่าน"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 pr-10 font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                data-testid="public-farm-login-submit"
                disabled={loginBusy}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
              >
                {loginBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                {loginBusy ? 'กำลังตรวจสอบสิทธิ์...' : 'ยืนยันตัวตนเพื่อปลดล็อกปุ่มรดน้ำ'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= QR CODE MODAL FOR PUBLIC SMART FARM ================= */}
      {qrModalOpen && (
        <div
          className="fixed inset-0 z-[85] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModalOpen(false)}
        >
          <div
            data-testid="public-farm-qr-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 shadow-2xl p-6 text-center space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-600" />
                QR Code แดชบอร์ด Smart Farm หน้าบ้าน
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              สแกนเพื่อเปิดหน้าดูความคืบหน้าแปลงผัก IoT ม.3 ค่าเซนเซอร์และผลวิเคราะห์ AI แบบเรียลไทม์ (สำหรับสั่งรดน้ำ ล็อกอินด้วยบัญชี <b>student</b> หรือแอดมิน)
            </p>

            {qrDataUrl && (
              <div className="inline-block p-3 rounded-2xl bg-white border-2 border-emerald-200 shadow-sm">
                <img src={qrDataUrl} alt="QR Code Smart Farm หน้าบ้าน" className="w-56 h-56 mx-auto" />
              </div>
            )}

            <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 font-mono text-[11px] break-all text-emerald-700 dark:text-emerald-300">
              {publicSmartFarmUrl}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(publicSmartFarmUrl);
                  showToast('คัดลอกลิงก์ Smart Farm หน้าบ้านเรียบร้อย!');
                }}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์
              </button>
              <button
                type="button"
                onClick={downloadQrPng}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> ดาวน์โหลด QR (.PNG)
              </button>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
              <div className="font-black text-emerald-700 dark:text-emerald-300">
                ผู้จัดทำและพัฒนาแพลตฟอร์ม:{' '}
                {siteSettings.footer_config?.authorCredit?.authorName || BRAND_CREATOR_INFO.creatorName}
              </div>
              <div>
                {siteSettings.organization_name_th || 'โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1'} · {BRAND_CREATOR_INFO.brandName}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
