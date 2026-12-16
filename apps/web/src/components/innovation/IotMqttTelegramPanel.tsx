import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCircle2,
  Copy,
  Loader2,
  MessageSquare,
  Plug,
  Power,
  Radio,
  Save,
  Send,
  Terminal,
  Trash2,
  Unplug,
  Webhook,
  Wifi,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import type { MqttConnectionState, MqttLogMessage } from '../../hooks/useIotMqttClient';

export interface MqttConfigDto {
  provider: 'HIVEMQ_CLOUD' | 'NETPIE_2020' | 'HIVEMQ_PUBLIC' | 'CUSTOM';
  wsUrl: string;
  tcpHost: string;
  tcpPort: number;
  useTls: boolean;
  username: string;
  password: string;
  clientIdPrefix: string;
  sensorTopic: string;
  controlTopic: string;
  autoConnectWs: boolean;
  autoPublishFromServer: boolean;
  dbLogIntervalMin: number;
}

export interface TelegramConfigDto {
  enabled: boolean;
  botToken: string;
  botUsername: string;
  chatId: string;
  webhookSecret: string;
  alertLowMoistureEnabled: boolean;
  alertCooldownMin: number;
  notifyOnValveChange: boolean;
  lastAlertSentAt: string | null;
  webhookRegisteredAt: string | null;
}

interface Props {
  projectId: string;
  shareCode: string;
  valvePin: string;
  mqttConfig?: MqttConfigDto;
  telegramConfig?: TelegramConfigDto;
  mqttStatus: MqttConnectionState;
  mqttError: string;
  mqttMessages: MqttLogMessage[];
  onConnectMqtt: () => void;
  onDisconnectMqtt: () => void;
  onClearMqttLog: () => void;
  onPublishTestSensor: () => void;
  onPublishTestControl: (valve: 'ON' | 'OFF') => void;
  onSaveMqtt: (cfg: MqttConfigDto) => void;
  onSaveTelegram: (cfg: TelegramConfigDto) => void;
  onToast: (msg: string) => void;
}

export const IotMqttTelegramPanel: React.FC<Props> = ({
  projectId,
  shareCode,
  valvePin,
  mqttConfig,
  telegramConfig,
  mqttStatus,
  mqttError,
  mqttMessages,
  onConnectMqtt,
  onDisconnectMqtt,
  onClearMqttLog,
  onPublishTestSensor,
  onPublishTestControl,
  onSaveMqtt,
  onSaveTelegram,
  onToast,
}) => {
  const qc = useQueryClient();
  const [mqDraft, setMqDraft] = useState<MqttConfigDto>(() => ({
    provider: mqttConfig?.provider || 'HIVEMQ_PUBLIC',
    wsUrl: mqttConfig?.wsUrl || 'wss://broker.hivemq.com:8884/mqtt',
    tcpHost: mqttConfig?.tcpHost || 'broker.hivemq.com',
    tcpPort: mqttConfig?.tcpPort || 1883,
    useTls: Boolean(mqttConfig?.useTls),
    username: mqttConfig?.username || '',
    password: mqttConfig?.password || '',
    clientIdPrefix: mqttConfig?.clientIdPrefix || `krupock_${shareCode}`,
    sensorTopic: mqttConfig?.sensorTopic || `krupock/${shareCode}/farm/sensor`,
    controlTopic: mqttConfig?.controlTopic || `krupock/${shareCode}/farm/control`,
    autoConnectWs: mqttConfig?.autoConnectWs !== false,
    autoPublishFromServer: mqttConfig?.autoPublishFromServer !== false,
    dbLogIntervalMin: mqttConfig?.dbLogIntervalMin || 10,
  }));

  const [tgDraft, setTgDraft] = useState<TelegramConfigDto>(() => ({
    enabled: Boolean(telegramConfig?.enabled),
    botToken: telegramConfig?.botToken || '',
    botUsername: telegramConfig?.botUsername || '',
    chatId: telegramConfig?.chatId || '',
    webhookSecret: telegramConfig?.webhookSecret || `tg_${shareCode}`,
    alertLowMoistureEnabled: telegramConfig?.alertLowMoistureEnabled !== false,
    alertCooldownMin: telegramConfig?.alertCooldownMin || 15,
    notifyOnValveChange: telegramConfig?.notifyOnValveChange !== false,
    lastAlertSentAt: telegramConfig?.lastAlertSentAt || null,
    webhookRegisteredAt: telegramConfig?.webhookRegisteredAt || null,
  }));

  const [simCmdInput, setSimCmdInput] = useState('/status');
  const [chatHistory, setChatHistory] = useState<
    Array<{ id: string; sender: 'USER' | 'BOT'; text: string; time: string }>
  >([]);

  useEffect(() => {
    if (mqttConfig) setMqDraft(mqttConfig);
  }, [projectId, mqttConfig?.wsUrl, mqttConfig?.sensorTopic, mqttConfig?.controlTopic]);

  useEffect(() => {
    if (telegramConfig) setTgDraft(telegramConfig);
  }, [projectId, telegramConfig?.webhookSecret, telegramConfig?.botUsername]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://krupock.com';
  const telegramWebhookUrl = `${origin}/api/iot-farm/telegram/webhook/${projectId}/${tgDraft.webhookSecret}`;

  const applyBrokerPreset = (preset: MqttConfigDto['provider']) => {
    if (preset === 'HIVEMQ_PUBLIC') {
      setMqDraft((prev) => ({
        ...prev,
        provider: 'HIVEMQ_PUBLIC',
        wsUrl: 'wss://broker.hivemq.com:8884/mqtt',
        tcpHost: 'broker.hivemq.com',
        tcpPort: 1883,
        useTls: false,
        sensorTopic: `krupock/${shareCode}/farm/sensor`,
        controlTopic: `krupock/${shareCode}/farm/control`,
      }));
    } else if (preset === 'HIVEMQ_CLOUD') {
      setMqDraft((prev) => ({
        ...prev,
        provider: 'HIVEMQ_CLOUD',
        wsUrl: 'wss://YOUR-CLUSTER.s1.eu.hivemq.cloud:8884/mqtt',
        tcpHost: 'YOUR-CLUSTER.s1.eu.hivemq.cloud',
        tcpPort: 8883,
        useTls: true,
        sensorTopic: 'farm/sensor',
        controlTopic: 'farm/control',
      }));
    } else if (preset === 'NETPIE_2020') {
      setMqDraft((prev) => ({
        ...prev,
        provider: 'NETPIE_2020',
        wsUrl: 'wss://mqtt.netpie.io:443/mqtt',
        tcpHost: 'mqtt.netpie.io',
        tcpPort: 1883,
        useTls: false,
        sensorTopic: '@msg/farm/sensor',
        controlTopic: '@msg/farm/control',
      }));
    }
    onToast(`โหลดค่ามาตรฐาน ${preset} แล้ว — ตรวจสอบ Host/Token แล้วกดบันทึก`);
  };

  const setupWebhookMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; botUsername?: string; description?: string; error?: string }>(
        `/iot-farm/projects/${projectId}/telegram/setup-webhook`,
        {
          method: 'POST',
          body: JSON.stringify({
            botToken: tgDraft.botToken,
            chatId: tgDraft.chatId,
            publicBaseUrl: origin,
          }),
        }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      onToast(
        res.ok
          ? `ลงทะเบียน Telegram Webhook สำเร็จ! (@${res.botUsername || 'bot'})`
          : res.error || 'ลงทะเบียน Webhook ไม่สำเร็จ'
      );
    },
    onError: (e: unknown) => onToast(e instanceof Error ? e.message : 'ลงทะเบียน Webhook ไม่สำเร็จ'),
  });

  const testAlertMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; mode: string; message?: string; previewText?: string; error?: string }>(
        `/iot-farm/projects/${projectId}/telegram/test-alert`,
        {
          method: 'POST',
          body: JSON.stringify({ botToken: tgDraft.botToken, chatId: tgDraft.chatId }),
        }
      ),
    onSuccess: (res) => {
      const cleanPreview = (res.previewText || '').replace(/<\/?[^>]+(>|$)/g, '');
      if (cleanPreview) {
        setChatHistory((prev) => [
          ...prev,
          {
            id: `tg-alert-${Date.now()}`,
            sender: 'BOT',
            text: `[${res.mode === 'LIVE_TELEGRAM' ? 'ส่งเข้า Telegram จริงแล้ว ✅' : 'ตัวอย่างแจ้งเตือน'}] ${cleanPreview}`,
            time: new Date().toLocaleTimeString('th-TH'),
          },
        ]);
      }
      onToast(
        res.mode === 'LIVE_TELEGRAM'
          ? 'ส่งข้อความแจ้งเตือนทดสอบไปยังห้องแชต Telegram เรียบร้อย!'
          : res.message || 'แสดงตัวอย่างข้อความแจ้งเตือนในกล่องจำลองด้านล่างแล้ว'
      );
    },
    onError: (e: unknown) => onToast(e instanceof Error ? e.message : 'ทดสอบแจ้งเตือนไม่สำเร็จ'),
  });

  const simCmdMutation = useMutation({
    mutationFn: (cmd: string) =>
      apiRequest<{
        ok: boolean;
        command: string;
        replyText: string;
        mqttResult?: { ok: boolean; topic: string };
      }>(`/iot-farm/projects/${projectId}/telegram/simulate-command`, {
        method: 'POST',
        body: JSON.stringify({
          command: cmd,
          sendLiveReply: Boolean(tgDraft.enabled && tgDraft.botToken && tgDraft.chatId),
        }),
      }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      const cleanReply = res.replyText.replace(/<\/?[^>]+(>|$)/g, '');
      setChatHistory((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}`,
          sender: 'USER',
          text: res.command,
          time: new Date().toLocaleTimeString('th-TH'),
        },
        {
          id: `b-${Date.now() + 1}`,
          sender: 'BOT',
          text: cleanReply,
          time: new Date().toLocaleTimeString('th-TH'),
        },
      ]);
      onToast(`ประมวลผลคำสั่ง Telegram "${res.command}" เรียบร้อย!`);
    },
    onError: (e: unknown) => onToast(e instanceof Error ? e.message : 'ส่งคำสั่งไม่สำเร็จ'),
  });

  const statusBadge =
    mqttStatus === 'connected'
      ? { cls: 'bg-emerald-100 text-emerald-800 border-emerald-300', text: '🟢 MQTT WSS เชื่อมต่อเรียลไทม์แล้ว' }
      : mqttStatus === 'connecting'
      ? { cls: 'bg-amber-100 text-amber-800 border-amber-300', text: '🟡 กำลังเชื่อมต่อ MQTT Broker...' }
      : mqttStatus === 'error'
      ? { cls: 'bg-rose-100 text-rose-800 border-rose-300', text: `🔴 เชื่อมต่อไม่สำเร็จ: ${mqttError}` }
      : { cls: 'bg-slate-100 text-slate-600 border-slate-300', text: '⚪ ยังไม่ได้เชื่อมต่อ WSS' };

  return (
    <div className="space-y-5">
      {/* ==================================================================== */}
      {/* SECTION A: STEP 1 & 2 — MQTT BROKER & LIVE WEBSOCKET (WSS) CLIENT    */}
      {/* ==================================================================== */}
      <div
        data-testid="iot-mqtt-panel"
        className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10.5px] font-black inline-flex items-center gap-1">
                <Radio className="w-3.5 h-3.5" /> ขั้นตอนที่ 1–2 · MQTT Real-time 2 ทาง (mqtt.js over WSS)
              </span>
              <span
                data-testid="iot-mqtt-status-badge"
                className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-black ${statusBadge.cls}`}
              >
                {statusBadge.text}
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white mt-1">
              ตั้งค่า MQTT Broker (HiveMQ Cloud / NETPIE 2020) &amp; ทดสอบรับ-ส่งเรียลไทม์
            </h3>
            <p className="text-[11px] text-slate-500">
              แยก 2 ท่อข้อมูลหลัก: <code>farm/sensor</code> (บอร์ด KidBright ส่งค่าความชื้น/อุณหภูมิ/แสงขึ้นเว็บ) และ{' '}
              <code>farm/control</code> (กดปุ่มเว็บหรือ Telegram สั่งเปิด-ปิดโซลินอยด์วาล์ว {valvePin} ทันที)
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {mqttStatus === 'connected' ? (
              <button
                type="button"
                onClick={onDisconnectMqtt}
                className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Unplug className="w-3.5 h-3.5" /> ตัดการเชื่อมต่อ WSS
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectMqtt}
                className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Plug className="w-3.5 h-3.5" /> เชื่อมต่อ WSS ทันที
              </button>
            )}
            <button
              type="button"
              onClick={() => onSaveMqtt(mqDraft)}
              className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <Save className="w-3.5 h-3.5" /> บันทึกค่า MQTT
            </button>
          </div>
        </div>

        {/* Quick Broker Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-black text-slate-500 text-[11px]">เลือกแพลตฟอร์ม Broker:</span>
          {(
            [
              { k: 'HIVEMQ_PUBLIC', label: '🌐 HiveMQ Public (ทดสอบฟรีทันที)' },
              { k: 'HIVEMQ_CLOUD', label: '☁️ HiveMQ Cloud (TLS + User/Pass)' },
              { k: 'NETPIE_2020', label: '🇹🇭 NETPIE 2020 (NECTEC ไทย)' },
            ] as const
          ).map((b) => (
            <button
              key={b.k}
              type="button"
              onClick={() => applyBrokerPreset(b.k)}
              className={`px-3 py-1.5 rounded-xl border text-[11px] font-black cursor-pointer ${
                mqDraft.provider === b.k
                  ? 'bg-slate-900 text-amber-300 border-slate-900'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        {/* MQTT Configuration Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-5 space-y-1">
            <span className="font-bold">WebSocket Secure URL (สำหรับหน้าเว็บ mqtt.js)</span>
            <input
              value={mqDraft.wsUrl}
              onChange={(e) => setMqDraft({ ...mqDraft, wsUrl: e.target.value })}
              placeholder="wss://broker.hivemq.com:8884/mqtt"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono text-[11px]"
            />
          </label>
          <label className="md:col-span-4 space-y-1">
            <span className="font-bold">TCP Broker Host (สำหรับบอร์ด KidBright)</span>
            <input
              value={mqDraft.tcpHost}
              onChange={(e) => setMqDraft({ ...mqDraft, tcpHost: e.target.value })}
              placeholder="broker.hivemq.com"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono text-[11px]"
            />
          </label>
          <label className="md:col-span-3 space-y-1">
            <span className="font-bold">TCP Port / DB Log (นาที)</span>
            <div className="flex gap-1.5">
              <input
                type="number"
                value={mqDraft.tcpPort}
                onChange={(e) => setMqDraft({ ...mqDraft, tcpPort: Number(e.target.value) || 1883 })}
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono text-center font-bold"
              />
              <select
                value={mqDraft.dbLogIntervalMin}
                onChange={(e) => setMqDraft({ ...mqDraft, dbLogIntervalMin: Number(e.target.value) })}
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-bold"
                title="รอบเวลาบันทึกค่าเซนเซอร์ลง Supabase"
              >
                <option value={5}>ทุก 5 น.</option>
                <option value={10}>ทุก 10 น.</option>
                <option value={15}>ทุก 15 น.</option>
              </select>
            </div>
          </label>
          <label className="md:col-span-4 space-y-1">
            <span className="font-bold text-emerald-700 dark:text-emerald-300">Topic ขาขึ้น: farm/sensor</span>
            <input
              value={mqDraft.sensorTopic}
              onChange={(e) => setMqDraft({ ...mqDraft, sensorTopic: e.target.value })}
              className="w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-slate-950 px-3 py-1.5 font-mono text-[11px] font-bold"
            />
          </label>
          <label className="md:col-span-4 space-y-1">
            <span className="font-bold text-rose-700 dark:text-rose-300">Topic ขาลง: farm/control</span>
            <input
              value={mqDraft.controlTopic}
              onChange={(e) => setMqDraft({ ...mqDraft, controlTopic: e.target.value })}
              className="w-full rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-slate-950 px-3 py-1.5 font-mono text-[11px] font-bold"
            />
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-bold">Username / Token</span>
            <input
              value={mqDraft.username}
              onChange={(e) => setMqDraft({ ...mqDraft, username: e.target.value })}
              placeholder="(ว่างได้ถ้า Public)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
            />
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-bold">Password / Secret</span>
            <input
              type="password"
              value={mqDraft.password}
              onChange={(e) => setMqDraft({ ...mqDraft, password: e.target.value })}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 text-[11px] font-bold">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={mqDraft.autoConnectWs}
              onChange={(e) => setMqDraft({ ...mqDraft, autoConnectWs: e.target.checked })}
              className="accent-emerald-600"
            />
            เชื่อมต่อ WSS อัตโนมัติเมื่อเปิดแดชบอร์ด
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={mqDraft.autoPublishFromServer}
              onChange={(e) => setMqDraft({ ...mqDraft, autoPublishFromServer: e.target.checked })}
              className="accent-indigo-600"
            />
            Bridge คำสั่งจาก Telegram / แอป QR มือถือส่งตรงเข้า MQTT Broker อัตโนมัติ
          </label>
        </div>

        {/* Live MQTT Verification Toolbar + Console */}
        <div className="rounded-2xl bg-slate-950 text-slate-100 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-black text-xs text-emerald-300 flex items-center gap-1.5">
              <Terminal className="w-4 h-4" /> Live MQTT WebSocket Packet Monitor ({mqttMessages.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="iot-mqtt-test-sensor-btn"
                disabled={mqttStatus !== 'connected'}
                onClick={onPublishTestSensor}
                className="px-3 py-1 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Wifi className="w-3 h-3" /> ทดสอบส่งค่าขึ้น farm/sensor
              </button>
              <button
                type="button"
                data-testid="iot-mqtt-test-on-btn"
                disabled={mqttStatus !== 'connected'}
                onClick={() => onPublishTestControl('ON')}
                className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Power className="w-3 h-3" /> ส่ง ON ไป farm/control
              </button>
              <button
                type="button"
                disabled={mqttStatus !== 'connected'}
                onClick={() => onPublishTestControl('OFF')}
                className="px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                ส่ง OFF ไป farm/control
              </button>
              <button
                type="button"
                onClick={onClearMqttLog}
                className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> ล้าง
              </button>
            </div>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1 font-mono text-[10.5px]">
            {mqttMessages.map((m) => (
              <div key={m.id} className="flex items-start gap-2 border-b border-slate-800/80 pb-1">
                <span className="text-slate-500 shrink-0">{m.timeLabel}</span>
                <span
                  className={`px-1.5 rounded font-black shrink-0 ${
                    m.direction === 'OUT' ? 'bg-indigo-600 text-white' : 'bg-emerald-700 text-emerald-100'
                  }`}
                >
                  {m.direction}
                </span>
                <span className="text-amber-300 shrink-0">{m.topic}</span>
                <span className="text-slate-200 break-all">{m.payload}</span>
              </div>
            ))}
            {mqttMessages.length === 0 && (
              <div className="text-slate-500 py-3 text-center">
                รอข้อความจาก Broker — กด &ldquo;เชื่อมต่อ WSS ทันที&rdquo; แล้วลองกด &ldquo;ทดสอบส่งค่าขึ้น farm/sensor&rdquo; เพื่อยืนยันท่อรับ-ส่งเรียลไทม์
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* SECTION B: STEP 4 — TELEGRAM BOT WEBHOOK & REMOTE COMMAND SIMULATOR  */}
      {/* ==================================================================== */}
      <div
        data-testid="iot-telegram-panel"
        className="rounded-2xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200 text-[10.5px] font-black">
              <Send className="w-3.5 h-3.5" /> ขั้นตอนที่ 4 · Telegram Bot แจ้งเตือนดินแห้ง &amp; สั่งเปิด-ปิดวาล์วระยะไกล
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white mt-1">
              เชื่อมต่อ Telegram Bot (@BotFather) + Webhook → MQTT ควบคุม KidBright
            </h3>
            <p className="text-[11px] text-slate-500">
              สร้างบอตผ่าน <code>@BotFather</code> รับ Bot Token → กดลงทะเบียน Webhook 1 คลิก → แจ้งเตือนเมื่อดินแห้งและพิมพ์คำสั่ง <code>/on</code> <code>/off</code> <code>/status</code> <code>/ai</code> จากแชต Telegram ได้ทันที
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSaveTelegram(tgDraft)}
              className="px-3.5 py-1.5 rounded-full bg-slate-900 dark:bg-white dark:text-slate-900 text-white font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> บันทึกค่า Telegram
            </button>
            <button
              type="button"
              disabled={!tgDraft.botToken.trim() || setupWebhookMutation.isPending}
              onClick={() => setupWebhookMutation.mutate()}
              className="px-3.5 py-1.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {setupWebhookMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Webhook className="w-3.5 h-3.5" />
              )}
              ลงทะเบียน Webhook (1 คลิก)
            </button>
            <button
              type="button"
              disabled={testAlertMutation.isPending}
              onClick={() => testAlertMutation.mutate()}
              className="px-3.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" /> ทดสอบส่งแจ้งเตือน
            </button>
          </div>
        </div>

        {/* Telegram Webhook Endpoint Banner */}
        <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[10.5px] font-black text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Telegram Webhook Endpoint (พร้อมรับคำสั่งจาก Telegram API ตลอด 24 ชม.)
              {tgDraft.botUsername && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
                  @{tgDraft.botUsername}
                </span>
              )}
            </div>
            <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200 break-all mt-0.5">
              {telegramWebhookUrl}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(telegramWebhookUrl);
              onToast('คัดลอก Telegram Webhook URL แล้ว!');
            }}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-sky-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Copy className="w-3.5 h-3.5" /> คัดลอก URL
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-5 space-y-1">
            <span className="font-bold">Telegram Bot Token (จาก @BotFather)</span>
            <input
              type="password"
              value={tgDraft.botToken}
              onChange={(e) => setTgDraft({ ...tgDraft, botToken: e.target.value })}
              placeholder="1234567890:AAHxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono text-[11px]"
            />
          </label>
          <label className="md:col-span-4 space-y-1">
            <span className="font-bold">Chat ID กลุ่ม/ผู้ดูแล (ระบบจำให้อัตโนมัติเมื่อพิมพ์ /start)</span>
            <input
              value={tgDraft.chatId}
              onChange={(e) => setTgDraft({ ...tgDraft, chatId: e.target.value })}
              placeholder="เช่น -1001234567890 หรือ 987654321"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono text-[11px]"
            />
          </label>
          <label className="md:col-span-3 space-y-1">
            <span className="font-bold">เว้นระยะแจ้งเตือนซ้ำ (นาที)</span>
            <input
              type="number"
              min={1}
              max={180}
              value={tgDraft.alertCooldownMin}
              onChange={(e) => setTgDraft({ ...tgDraft, alertCooldownMin: Number(e.target.value) || 15 })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono font-bold"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 text-[11px] font-bold">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={tgDraft.enabled}
              onChange={(e) => setTgDraft({ ...tgDraft, enabled: e.target.checked })}
              className="accent-sky-600"
            />
            เปิดใช้งาน Telegram Bot
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={tgDraft.alertLowMoistureEnabled}
              onChange={(e) => setTgDraft({ ...tgDraft, alertLowMoistureEnabled: e.target.checked })}
              className="accent-amber-600"
            />
            แจ้งเตือนอัตโนมัติเมื่อความชื้นดินต่ำกว่าเกณฑ์
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={tgDraft.notifyOnValveChange}
              onChange={(e) => setTgDraft({ ...tgDraft, notifyOnValveChange: e.target.checked })}
              className="accent-emerald-600"
            />
            แจ้งเตือนเมื่อมีการสั่งเปิด-ปิดวาล์ว
          </label>
        </div>

        {/* Built-in Interactive Telegram Command Tester (Verifies Step 4 Webhook -> MQTT pipeline!) */}
        <div
          data-testid="iot-telegram-simulator"
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-black text-xs text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-sky-600" />
              ทดสอบพิมพ์คำสั่ง Telegram Bot → สั่งงาน MQTT &amp; KidBright (Verify Step 4)
            </div>
            <div className="flex flex-wrap gap-1">
              {['/status', '/on 3', '/off', '/auto', '/ai'].map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={simCmdMutation.isPending}
                  onClick={() => {
                    setSimCmdInput(cmd);
                    simCmdMutation.mutate(cmd);
                  }}
                  className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-300 font-mono font-black text-[10.5px] cursor-pointer hover:bg-sky-50"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <input
              value={simCmdInput}
              onChange={(e) => setSimCmdInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && simCmdInput.trim()) simCmdMutation.mutate(simCmdInput.trim());
              }}
              placeholder="พิมพ์คำสั่ง เช่น /on 5, /off, /status, /ai..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              data-testid="iot-telegram-send-sim-btn"
              disabled={!simCmdInput.trim() || simCmdMutation.isPending}
              onClick={() => simCmdMutation.mutate(simCmdInput.trim())}
              className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {simCmdMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              ส่งคำสั่ง
            </button>
          </div>

          {chatHistory.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-2 pt-1">
              {chatHistory.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.sender === 'USER' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[11px] whitespace-pre-line shadow-xs ${
                      m.sender === 'USER'
                        ? 'bg-sky-600 text-white font-mono font-bold'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div>{m.text}</div>
                    <div
                      className={`text-[9px] mt-1 ${
                        m.sender === 'USER' ? 'text-sky-100 text-right' : 'text-slate-400'
                      }`}
                    >
                      {m.sender === 'USER' ? 'คุณครู/นักเรียน' : 'KRUPOCK IoT Bot'} · {m.time}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
