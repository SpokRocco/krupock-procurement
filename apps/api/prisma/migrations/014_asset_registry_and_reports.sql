-- ============================================================================
-- Migration 014: Ban Hat Khet School Asset Registry & Official A4 Portrait Reports
-- Migrated & enhanced from Google Apps Script (Spreadsheet: 1f-k4T2_tn6oxHP-vIhrGJ27RpAAN-gjr2_Nd9vKYSbo)
-- ============================================================================

CREATE TABLE IF NOT EXISTS asset_types (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(240) NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_locations (
  id VARCHAR(60) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS asset_registry_items (
  id VARCHAR(80) PRIMARY KEY,
  asset_code VARCHAR(100) NOT NULL,
  asset_name VARCHAR(255) NOT NULL,
  model_brand VARCHAR(160) DEFAULT '',
  asset_type VARCHAR(240) DEFAULT '',
  acquisition_date VARCHAR(32) DEFAULT '',
  asset_price DOUBLE PRECISION NOT NULL DEFAULT 0,
  purchase_fund_type VARCHAR(120) DEFAULT '',
  asset_location VARCHAR(200) DEFAULT '',
  asset_custodian VARCHAR(160) DEFAULT '',
  asset_status VARCHAR(60) NOT NULL DEFAULT 'ใช้งานปกติ',
  useful_life INT NOT NULL DEFAULT 3,
  amount INT NOT NULL DEFAULT 1,
  unit VARCHAR(120) DEFAULT '',
  specifications TEXT DEFAULT '',
  transfer_logs_json TEXT DEFAULT '[]',
  images_json TEXT DEFAULT '[]',
  seller_name VARCHAR(240) DEFAULT '',
  seller_address TEXT DEFAULT '',
  seller_phone VARCHAR(60) DEFAULT '',
  acquisition_method VARCHAR(120) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS asset_repair_requests (
  id VARCHAR(80) PRIMARY KEY,
  asset_id VARCHAR(100) NOT NULL,
  reporter VARCHAR(160) DEFAULT '',
  description TEXT NOT NULL,
  date_reported VARCHAR(40) DEFAULT '',
  status VARCHAR(60) NOT NULL DEFAULT 'รอดำเนินการ',
  images_json TEXT DEFAULT '[]',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS asset_inspection_periods (
  id VARCHAR(60) PRIMARY KEY,
  year VARCHAR(16) NOT NULL,
  start_date VARCHAR(32) NOT NULL,
  end_date VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_inspection_logs (
  id VARCHAR(80) PRIMARY KEY,
  asset_code VARCHAR(100) NOT NULL,
  period_id VARCHAR(60) NOT NULL,
  status VARCHAR(60) NOT NULL,
  inspector VARCHAR(160) DEFAULT '',
  date VARCHAR(32) NOT NULL,
  damage_description TEXT DEFAULT '',
  notes TEXT DEFAULT ''
);

-- Official A4 Portrait Asset Overview & Ledger Report Database Snapshots
CREATE TABLE IF NOT EXISTS asset_report_snapshots (
  id VARCHAR(80) PRIMARY KEY,
  report_code VARCHAR(80) NOT NULL,
  report_type VARCHAR(40) NOT NULL DEFAULT 'SCHOOL_OVERVIEW_A4',
  title_th VARCHAR(255) NOT NULL,
  fiscal_year VARCHAR(16) NOT NULL DEFAULT '2569',
  filter_summary VARCHAR(255) DEFAULT 'ครุภัณฑ์ทั้งหมดในโรงเรียน',
  total_items INT NOT NULL DEFAULT 0,
  total_value DOUBLE PRECISION NOT NULL DEFAULT 0,
  normal_count INT NOT NULL DEFAULT 0,
  damaged_count INT NOT NULL DEFAULT 0,
  repairing_count INT NOT NULL DEFAULT 0,
  snapshot_items_json TEXT NOT NULL DEFAULT '[]',
  created_by VARCHAR(160) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
