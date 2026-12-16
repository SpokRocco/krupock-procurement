import { useCallback, useEffect, useRef, useState } from 'react';
import mqtt, { type MqttClient } from 'mqtt';

export interface MqttClientConfigInput {
  wsUrl: string;
  username?: string;
  password?: string;
  clientIdPrefix?: string;
  exactClientId?: boolean;
  sensorTopic: string;
  controlTopic: string;
  simpleControlTopic?: string;
  controlPayloadFormat?: 'JSON_AND_CMD' | 'NUMERIC_1_0' | 'PLAIN_ON_OFF';
  autoConnectWs?: boolean;
}

export interface LiveMqttSensorFrame {
  soilMoisture: number;
  temperatureC?: number;
  lightLux?: number;
  valveStatus?: 'ON' | 'OFF';
  wifiRssi?: number;
  receivedAt: string;
}

export interface MqttLogMessage {
  id: string;
  timeLabel: string;
  direction: 'IN' | 'OUT';
  topic: string;
  payload: string;
}

export type MqttConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

function fmtTimeNow(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export function useIotMqttClient(
  config: MqttClientConfigInput | null,
  options?: {
    onSensorReceived?: (frame: LiveMqttSensorFrame) => void;
    onControlReceived?: (valve: 'ON' | 'OFF', raw: Record<string, unknown>) => void;
  }
) {
  const clientRef = useRef<MqttClient | null>(null);
  const onSensorRef = useRef(options?.onSensorReceived);
  const onControlRef = useRef(options?.onControlReceived);
  onSensorRef.current = options?.onSensorReceived;
  onControlRef.current = options?.onControlReceived;

  const [status, setStatus] = useState<MqttConnectionState>('disconnected');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [liveSensor, setLiveSensor] = useState<LiveMqttSensorFrame | null>(null);
  const [liveValveState, setLiveValveState] = useState<'ON' | 'OFF' | null>(null);
  const [messages, setMessages] = useState<MqttLogMessage[]>([]);

  const pushMessage = useCallback((direction: 'IN' | 'OUT', topic: string, payload: string) => {
    setMessages((prev) =>
      [
        {
          id: `mq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          timeLabel: fmtTimeNow(),
          direction,
          topic,
          payload,
        },
        ...prev,
      ].slice(0, 25)
    );
  }, []);

  const disconnect = useCallback(() => {
    if (clientRef.current) {
      try {
        clientRef.current.end(true);
      } catch {
        // ignore close error
      }
      clientRef.current = null;
    }
    setStatus('disconnected');
    setErrorMessage('');
  }, []);

  const connect = useCallback(() => {
    if (!config?.wsUrl?.trim()) {
      setStatus('error');
      setErrorMessage('กรุณาระบุ MQTT WebSocket URL (wss://...) ก่อนเชื่อมต่อ');
      return;
    }
    if (clientRef.current) {
      try {
        clientRef.current.end(true);
      } catch {
        // ignore
      }
      clientRef.current = null;
    }

    setStatus('connecting');
    setErrorMessage('');
    const wsUrl = config.wsUrl.trim();
    const sensorTopic = config.sensorTopic.trim() || 'farm/sensor';
    const controlTopic = config.controlTopic.trim() || 'farm/control';
    const simpleControlTopic = (config.simpleControlTopic || `${controlTopic}/cmd`).trim();
    const rawPrefix = (config.clientIdPrefix || 'krupock_web').trim();
    const clientId = config.exactClientId
      ? rawPrefix || 'krupock_exact_client'
      : `${rawPrefix.replace(/[^a-zA-Z0-9_-]/g, '')}_${Math.random().toString(36).slice(2, 7)}`;

    try {
      const client = mqtt.connect(wsUrl, {
        clientId,
        username: config.username?.trim() || undefined,
        password: config.password?.trim() || undefined,
        clean: true,
        connectTimeout: 8000,
        reconnectPeriod: 6000,
      });
      clientRef.current = client;

      client.on('connect', () => {
        setStatus('connected');
        setErrorMessage('');
        const topicsToSub = Array.from(
          new Set(
            [sensorTopic, controlTopic, simpleControlTopic].filter(
              (t) => Boolean(t) && !(wsUrl.includes('netpie.io') && t.endsWith('/cmd'))
            )
          )
        );
        client.subscribe(topicsToSub, { qos: 0 }, (err) => {
          if (err) {
            setErrorMessage(`Subscribe ไม่สำเร็จ: ${err.message}`);
          } else {
            pushMessage('IN', 'SYSTEM', `เชื่อมต่อ WSS สำเร็จ · Subscribe: ${topicsToSub.join(', ')}`);
          }
        });
      });

      client.on('reconnect', () => {
        setStatus('connecting');
      });

      client.on('close', () => {
        setStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
      });

      client.on('error', (err) => {
        setStatus('error');
        setErrorMessage(err?.message || 'เชื่อมต่อ MQTT Broker ไม่สำเร็จ');
      });

      client.on('message', (topic, buf) => {
        const rawStr = buf.toString().trim();
        pushMessage('IN', topic, rawStr);

        const isSensorTopic =
          topic === sensorTopic || topic.endsWith('/sensor') || topic.endsWith('farm/sensor');
        const isControlTopic =
          topic === controlTopic ||
          topic === simpleControlTopic ||
          topic.endsWith('/control') ||
          topic.endsWith('/control/cmd') ||
          topic.endsWith('farm/control');

        // 1) Handle simple plain-text or numeric valve commands ("1", "0", "ON", "OFF") from microBlock IDE
        const upper = rawStr.toUpperCase();
        if (isControlTopic && (upper === 'ON' || upper === '1' || upper === 'OFF' || upper === '0')) {
          const v: 'ON' | 'OFF' = upper === 'ON' || upper === '1' ? 'ON' : 'OFF';
          setLiveValveState(v);
          onControlRef.current?.(v, { valve: v });
          return;
        }

        // 2) Handle simple microBlock IDE plain number ("48") or CSV ("48,29.5,640" or "48,29.5,640,ON") on sensorTopic
        if (isSensorTopic && !rawStr.startsWith('{')) {
          const parts = rawStr.split(',').map((s) => s.trim());
          const m = Number(parts[0]);
          if (Number.isFinite(m)) {
            const t = parts[1] !== undefined ? Number(parts[1]) : undefined;
            const l = parts[2] !== undefined ? Number(parts[2]) : undefined;
            const vRaw = (parts[3] || '').toUpperCase();
            const frame: LiveMqttSensorFrame = {
              soilMoisture: Math.max(0, Math.min(100, Number(m.toFixed(1)))),
              temperatureC: t !== undefined && Number.isFinite(t) ? Number(t.toFixed(1)) : undefined,
              lightLux: l !== undefined && Number.isFinite(l) ? Math.round(l) : undefined,
              valveStatus:
                vRaw === 'ON' || vRaw === '1' ? 'ON' : vRaw === 'OFF' || vRaw === '0' ? 'OFF' : undefined,
              receivedAt: new Date().toISOString(),
            };
            setLiveSensor(frame);
            if (frame.valveStatus) setLiveValveState(frame.valveStatus);
            onSensorRef.current?.(frame);
            return;
          }
        }

        // 3) Handle structured JSON payloads
        try {
          const parsed = JSON.parse(rawStr) as Record<string, unknown>;
          if (typeof parsed !== 'object' || parsed === null) return;
          if (isSensorTopic) {
            const m = Number(parsed.soilMoisture ?? parsed.moisture ?? parsed.soil);
            const t = parsed.temperatureC ?? parsed.temp;
            const l = parsed.lightLux ?? parsed.light;
            const v = parsed.valveStatus ?? parsed.valve;
            const rssi = parsed.wifiRssi ?? parsed.rssi;
            if (Number.isFinite(m)) {
              const frame: LiveMqttSensorFrame = {
                soilMoisture: Math.max(0, Math.min(100, Number(m.toFixed(1)))),
                temperatureC: t !== undefined && Number.isFinite(Number(t)) ? Number(Number(t).toFixed(1)) : undefined,
                lightLux: l !== undefined && Number.isFinite(Number(l)) ? Math.round(Number(l)) : undefined,
                valveStatus: v === 'ON' || v === 1 || v === true ? 'ON' : v === 'OFF' || v === 0 || v === false ? 'OFF' : undefined,
                wifiRssi: rssi !== undefined && Number.isFinite(Number(rssi)) ? Number(rssi) : undefined,
                receivedAt: new Date().toISOString(),
              };
              setLiveSensor(frame);
              if (frame.valveStatus) setLiveValveState(frame.valveStatus);
              onSensorRef.current?.(frame);
            }
          }
          if (isControlTopic) {
            const v = parsed.valve ?? parsed.valveStatus;
            if (v === 'ON' || v === 'OFF' || v === 1 || v === 0) {
              const norm: 'ON' | 'OFF' = v === 'ON' || v === 1 ? 'ON' : 'OFF';
              setLiveValveState(norm);
              onControlRef.current?.(norm, parsed);
            }
          }
        } catch {
          // ignore non-JSON informational text
        }
      });
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'ไม่สามารถสร้างการเชื่อมต่อ MQTT ได้');
    }
  }, [
    config?.wsUrl,
    config?.username,
    config?.password,
    config?.clientIdPrefix,
    config?.exactClientId,
    config?.sensorTopic,
    config?.controlTopic,
    config?.simpleControlTopic,
    pushMessage,
  ]);

  useEffect(() => {
    setLiveSensor(null);
    setLiveValveState(null);
    if (config?.autoConnectWs && config?.wsUrl) {
      connect();
    } else {
      disconnect();
    }
    return () => {
      if (clientRef.current) {
        try {
          clientRef.current.end(true);
        } catch {
          // ignore
        }
        clientRef.current = null;
      }
    };
  }, [config?.wsUrl, config?.sensorTopic, config?.controlTopic, config?.autoConnectWs, connect, disconnect]);

  const publishControl = useCallback(
    (payload: Record<string, unknown>): boolean => {
      if (!clientRef.current || status !== 'connected' || !config?.controlTopic) return false;
      const fmt = config.controlPayloadFormat || 'JSON_AND_CMD';
      const isOn = String(payload.valve || '').toUpperCase() === 'ON';
      const jsonBody = JSON.stringify({ ...payload, ts: Date.now() });
      const primaryBody =
        fmt === 'NUMERIC_1_0'
          ? isOn
            ? '1'
            : '0'
          : fmt === 'PLAIN_ON_OFF'
          ? isOn
            ? 'ON'
            : 'OFF'
          : jsonBody;

      clientRef.current.publish(config.controlTopic, primaryBody, { qos: 0 });
      pushMessage('OUT', config.controlTopic, primaryBody);

      // Mirror "1"/"0" on simpleControlTopic for microBlock IDE Block Mode
      const simpleTopic = (config.simpleControlTopic || `${config.controlTopic}/cmd`).trim();
      if (
        fmt === 'JSON_AND_CMD' &&
        simpleTopic &&
        simpleTopic !== config.controlTopic &&
        !config.wsUrl.includes('netpie.io')
      ) {
        const simpleVal = isOn ? '1' : '0';
        clientRef.current.publish(simpleTopic, simpleVal, { qos: 0 });
        pushMessage('OUT', simpleTopic, simpleVal);
      }

      if (payload.valve === 'ON' || payload.valve === 'OFF') {
        setLiveValveState(payload.valve);
      }
      return true;
    },
    [
      status,
      config?.controlTopic,
      config?.simpleControlTopic,
      config?.controlPayloadFormat,
      config?.wsUrl,
      pushMessage,
    ]
  );

  const publishTestSensor = useCallback(
    (payload: { soilMoisture: number; temperatureC: number; lightLux: number; valveStatus: 'ON' | 'OFF' }): boolean => {
      if (!clientRef.current || status !== 'connected' || !config?.sensorTopic) return false;
      const body = JSON.stringify({ ...payload, wifiRssi: -52, source: 'TEST_CLIENT', ts: Date.now() });
      clientRef.current.publish(config.sensorTopic, body, { qos: 0 });
      pushMessage('OUT', config.sensorTopic, body);
      return true;
    },
    [status, config?.sensorTopic, pushMessage]
  );

  const clearMessages = useCallback(() => setMessages([]), []);

  return {
    status,
    errorMessage,
    liveSensor,
    liveValveState,
    messages,
    connect,
    disconnect,
    publishControl,
    publishTestSensor,
    clearMessages,
  };
}
