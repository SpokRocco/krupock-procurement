import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Droplets,
  Lock,
  Power,
  RefreshCw,
  Sun,
  Thermometer,
  Timer,
  Wifi,
} from 'lucide-react';

interface PublicIotProject {
  id: string;
  shareCode: string;
  projectName: string;
  cropType: string;
  gradeLevel: string;
  studentTeam: string;
  valvePin: 'OUT1' | 'OUT2' | 'USB';
  valveStatus: 'ON' | 'OFF';
  controlMode: 'AUTO' | 'MANUAL';
  autoMoistureMin: number;
  autoMoistureMax: number;
  defaultDurationSec: number;
  valveExpiresAt: string | null;
  latestTelemetry: {
    soilMoisture: number;
    temperatureC: number;
    lightLux: number;
    waterFlowLitersToday: number;
    wifiRssi: number;
    boardOnline: boolean;
    lastSeenAt: string;
  };
  faceplate: {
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
  };
  updatedAt: string;
}

interface PublicLogItem {
  id: string;
  action: string;
  source: string;
  actorName: string;
  soilMoistureAtTime: number;
  notes: string;
  createdAt: string;
}

const THEME_GRADIENTS: Record<string, string> = {
  emerald: 'from-emerald-600 via-teal-600 to-green-700',
  sky: 'from-sky-600 via-blue-600 to-indigo-700',
  amber: 'from-amber-500 via-orange-500 to-rose-600',
  violet: 'from-violet-600 via-purple-600 to-indigo-700',
  rose: 'from-rose-600 via-pink-600 to-fuchsia-700',
};

export const PublicIotMobileAppPage: React.FC<{ shareCode: string }> = ({ shareCode }) => {
  const [project, setProject] = useState<PublicIotProject | null>(null);
  const [logs, setLogs] = useState<PublicLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState(180);
  const [pinInput, setPinInput] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchStatus = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/iot-farm/public/${encodeURIComponent(shareCode)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'ไม่พบแอปควบคุมแปลงผัก');
      } else {
        setProject(data.project);
        setLogs(data.recentLogs || []);
        setError('');
      }
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ KRUPOCK.COM ได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchStatus();
    const id = window.setInterval(() => {
      void fetchStatus(true);
    }, 4500);
    return () => window.clearInterval(id);
  }, [shareCode]);

  const sendCommand = async (payload: {
    valveStatus?: 'ON' | 'OFF';
    controlMode?: 'AUTO' | 'MANUAL';
    durationSec?: number;
  }) => {
    if (!project) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/iot-farm/public/${encodeURIComponent(shareCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          pin: pinInput,
          actorName: `นักเรียน ${project.gradeLevel} (QR Mobile App)`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'สั่งงานไม่สำเร็จ');
      } else {
        showToast(
          payload.valveStatus === 'ON'
            ? 'สั่งเปิดโซลินอยด์วาล์วรดน้ำผักแล้ว!'
            : payload.valveStatus === 'OFF'
            ? 'สั่งปิดโซลินอยด์วาล์วเรียบร้อย'
            : `เปลี่ยนเป็นโหมด ${payload.controlMode} แล้ว`
        );
        await fetchStatus(true);
      }
    } catch {
      showToast('เกิดข้อผิดพลาดในการส่งคำสั่ง');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 animate-spin text-emerald-400 mx-auto" />
          <p className="text-sm font-bold">กำลังเชื่อมต่อบอร์ด KidBright IoT...</p>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-3xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3">
          <div className="text-4xl">🌱</div>
          <h1 className="text-lg font-black">ไม่พบหน้ากากแอปควบคุมแปลงผัก</h1>
          <p className="text-xs text-slate-400">{error || 'ลิงก์หรือ QR Code อาจหมดอายุ'}</p>
        </div>
      </div>
    );
  }

  const fp = project.faceplate;
  const grad = THEME_GRADIENTS[fp.themeColor] || THEME_GRADIENTS.emerald;
  const isOn = project.valveStatus === 'ON';
  const moisture = project.latestTelemetry.soilMoisture;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex justify-center sm:py-6 px-0 sm:px-4">
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="w-full max-w-md bg-white dark:bg-slate-900 sm:rounded-[34px] shadow-2xl overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800">
        {/* Top Faceplate Hero */}
        <div className={`bg-gradient-to-br ${grad} text-white p-6 pb-8 space-y-3 relative`}>
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs">
              <Wifi className="w-3.5 h-3.5 text-emerald-200" />
              {project.latestTelemetry.boardOnline ? 'KidBright ออนไลน์' : 'รอสัญญาณบอร์ด'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/20 font-mono">
              <Cpu className="w-3 h-3" /> {project.valvePin}
            </span>
          </div>

          <div className="flex items-center gap-3.5 pt-1">
            <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-4xl shadow-inner shrink-0">
              {fp.cropEmoji || '🥬'}
            </div>
            <div>
              <h1 className="text-xl font-black leading-tight">{fp.appTitle}</h1>
              <p className="text-xs text-white/85 mt-0.5">{fp.subtitle}</p>
              <div className="text-[11px] text-white/75 mt-1 font-bold">
                {project.gradeLevel} · {project.cropType}
              </div>
            </div>
          </div>
        </div>

        {/* Main Mobile Controls */}
        <div className="p-5 -mt-4 bg-white dark:bg-slate-900 rounded-t-[26px] space-y-4 flex-1">
          {/* PIN Gate if required */}
          {fp.requirePin && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <input
                type="password"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="ใส่รหัส PIN ก่อนกดสั่งเปิดวาล์ว"
                className="flex-1 bg-transparent text-xs font-bold outline-none"
              />
            </div>
          )}

          {/* Big Valve Button */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 text-center space-y-3">
            <div className="text-xs font-bold text-slate-500">
              สถานะโซลินอยด์วาล์ว ({project.valvePin})
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                sendCommand({
                  valveStatus: isOn ? 'OFF' : 'ON',
                  durationSec: selectedDuration,
                })
              }
              className={`w-full py-5 rounded-2xl font-black text-base text-white shadow-lg transition active:scale-[0.98] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 ${
                isOn
                  ? 'bg-gradient-to-r from-rose-500 to-red-600 shadow-rose-500/30 animate-pulse'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/30'
              }`}
            >
              <Power className="w-6 h-6" />
              {isOn ? fp.buttonLabelOff : fp.buttonLabelOn}
            </button>
            <div className="flex items-center justify-center gap-2 text-xs font-black">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isOn ? 'bg-emerald-500 animate-ping' : 'bg-slate-300'
                }`}
              />
              <span className={isOn ? 'text-emerald-600' : 'text-slate-500'}>
                {isOn ? 'กำลังเปิดน้ำรดแปลงผัก...' : 'วาล์วปิดอยู่ (พร้อมสั่งงาน)'}
              </span>
            </div>
          </div>

          {/* Quick Timers */}
          {fp.showQuickTimers && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-black text-slate-500 flex items-center gap-1">
                <Timer className="w-3.5 h-3.5" /> ตั้งเวลารดน้ำด่วน
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: '1 นาที', sec: 60 },
                  { label: '3 นาที', sec: 180 },
                  { label: '5 นาที', sec: 300 },
                  { label: '10 นาที', sec: 600 },
                ].map((t) => (
                  <button
                    key={t.sec}
                    type="button"
                    onClick={() => setSelectedDuration(t.sec)}
                    className={`py-2 rounded-xl text-xs font-black border cursor-pointer transition ${
                      selectedDuration === t.sec
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Auto / Manual Toggle */}
          {fp.showAutoToggle && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5">
              <div>
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  โหมดควบคุมอัตโนมัติ (Auto Moisture)
                </div>
                <div className="text-[11px] text-slate-500">
                  เปิดเมื่อความชื้น &lt; {project.autoMoistureMin}% · ปิดเมื่อ &ge;{' '}
                  {project.autoMoistureMax}%
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  sendCommand({
                    controlMode: project.controlMode === 'AUTO' ? 'MANUAL' : 'AUTO',
                  })
                }
                className={`px-3.5 py-1.5 rounded-full text-xs font-black cursor-pointer ${
                  project.controlMode === 'AUTO'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {project.controlMode === 'AUTO' ? 'AUTO เปิดอยู่' : 'MANUAL'}
              </button>
            </div>
          )}

          {/* Soil Moisture Gauge */}
          {fp.showSoilGauge && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                  <Droplets className="w-4 h-4" /> ความชื้นในดิน (Soil Moisture)
                </span>
                <span className="text-lg font-black text-emerald-700 dark:text-emerald-300">
                  {moisture}%
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-emerald-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-emerald-500 to-teal-500 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, moisture))}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-bold text-slate-500">
                <span>แห้ง (0%)</span>
                <span>เหมาะสม ({project.autoMoistureMin}–{project.autoMoistureMax}%)</span>
                <span>ชุ่มน้ำ (100%)</span>
              </div>
            </div>
          )}

          {/* Temp & Light */}
          {fp.showTempLight && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                  <Thermometer className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">อุณหภูมิ (LM73)</div>
                  <div className="text-base font-black text-slate-900 dark:text-white">
                    {project.latestTelemetry.temperatureC}°C
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                  <Sun className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">ความเข้มแสง (LDR)</div>
                  <div className="text-base font-black text-slate-900 dark:text-white">
                    {project.latestTelemetry.lightLux} Lux
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Recent Logs */}
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-black text-slate-500">ประวัติการรดน้ำล่าสุด</div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {logs.slice(0, 4).map((l) => (
                <div
                  key={l.id}
                  className="text-[11px] p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                >
                  <div className="font-bold text-slate-800 dark:text-slate-200">{l.notes}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {l.actorName} · ความชื้น {l.soilMoistureAtTime}% ·{' '}
                    {new Date(l.createdAt).toLocaleTimeString('th-TH', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-center text-[10px] font-bold text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            KRUPOCK.COM · โรงเรียนบ้านหาดเค็ด Smart Farm IoT ม.3
          </div>
        </div>
      </div>
    </div>
  );
};
