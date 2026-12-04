-- ============================================================================
-- Migration 015: KidBright IoT Smart Vegetable Watering System (Grade M.3)
-- KRUPOCK.COM - Ban Hat Khet School Innovation Module
-- ============================================================================

CREATE TABLE IF NOT EXISTS iot_farm_projects (
  id TEXT PRIMARY KEY,
  share_code TEXT UNIQUE NOT NULL,
  device_key TEXT UNIQUE NOT NULL,
  project_name TEXT NOT NULL,
  crop_type TEXT NOT NULL,
  grade_level TEXT DEFAULT 'ม.3',
  student_team TEXT,
  advisor_name TEXT,
  board_model TEXT DEFAULT 'KidBright32 V1.5 (ESP32)',
  valve_pin TEXT DEFAULT 'OUT1',
  protocol_mode TEXT DEFAULT 'HYBRID',
  mqtt_broker_url TEXT,
  mqtt_topic TEXT,
  valve_status TEXT DEFAULT 'OFF',
  control_mode TEXT DEFAULT 'AUTO',
  auto_moisture_min INTEGER DEFAULT 45,
  auto_moisture_max INTEGER DEFAULT 72,
  default_duration_sec INTEGER DEFAULT 180,
  valve_expires_at TEXT,
  schedules_json TEXT NOT NULL,
  latest_telemetry_json TEXT NOT NULL,
  faceplate_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS iot_telemetry_points (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES iot_farm_projects(id) ON DELETE CASCADE,
  recorded_at TEXT NOT NULL,
  time_label TEXT NOT NULL,
  soil_moisture REAL NOT NULL,
  temperature_c REAL NOT NULL,
  light_lux REAL NOT NULL,
  valve_status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS iot_watering_logs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES iot_farm_projects(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  source TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  duration_sec INTEGER DEFAULT 0,
  soil_moisture_at_time REAL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL
);
