-- Migration 019: Student Home Visit GIS Coordinates, Village Zones & Proximity Clustering
-- Ban Hat Khet School (โรงเรียนบ้านหาดเค็ด), Tambon Mueang Chang, Phu Phiang, Nan 55000

CREATE TABLE IF NOT EXISTS school_gis_center_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  school_name TEXT NOT NULL DEFAULT 'โรงเรียนบ้านหาดเค็ด',
  address TEXT NOT NULL DEFAULT '207 หมู่ที่ 1 ต.เมืองจัง อ.ภูเพียง จ.น่าน 55000',
  subdistrict TEXT NOT NULL DEFAULT 'เมืองจัง',
  district TEXT NOT NULL DEFAULT 'ภูเพียง',
  province TEXT NOT NULL DEFAULT 'น่าน',
  postal_code TEXT NOT NULL DEFAULT '55000',
  latitude REAL NOT NULL DEFAULT 18.8214,
  longitude REAL NOT NULL DEFAULT 100.8352,
  default_cluster_radius_km REAL NOT NULL DEFAULT 0.6,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS student_home_visit_gis (
  student_id TEXT PRIMARY KEY,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  coordinate_source TEXT NOT NULL DEFAULT 'ESTIMATED',
  moo_no TEXT NOT NULL DEFAULT '1',
  village_name TEXT NOT NULL DEFAULT 'บ้านหาดเค็ด (หมู่ที่ 1)',
  address_text TEXT NOT NULL DEFAULT '',
  google_maps_url TEXT,
  house_photo_url TEXT,
  visit_status TEXT NOT NULL DEFAULT 'PENDING',
  visit_date TEXT,
  visitor_name TEXT,
  sdq_risk_level TEXT NOT NULL DEFAULT 'NORMAL',
  sdq_score INTEGER,
  questionnaire_url TEXT,
  questionnaire_completed INTEGER NOT NULL DEFAULT 0,
  living_with TEXT,
  housing_type TEXT,
  travel_mode TEXT,
  household_income_band TEXT,
  internet_access TEXT,
  support_needs TEXT,
  family_note TEXT,
  summary_note TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_student_home_visit_gis_moo
  ON student_home_visit_gis (moo_no);

CREATE INDEX IF NOT EXISTS idx_student_home_visit_gis_status
  ON student_home_visit_gis (visit_status, sdq_risk_level);
