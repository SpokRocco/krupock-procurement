-- ============================================================================
-- Migration 018: Savings Report Archives (Books + Covers + QR Share),
-- Student Optional Profile Photos, and Project Student ID Card Templates
-- KRUPOCK.COM - Ban Hat Khet School (อ.3 – ม.3)
-- ============================================================================

-- Add optional photo_url column to school_master_students (nullable / not required)
ALTER TABLE school_master_students ADD COLUMN photo_url TEXT DEFAULT '';

-- Archived Savings Reports / Bound Books / Overview Comparisons / Portrait Infographics
CREATE TABLE IF NOT EXISTS savings_report_archives (
  id TEXT PRIMARY KEY,
  share_token TEXT UNIQUE NOT NULL,
  report_code TEXT NOT NULL,
  report_kind TEXT NOT NULL CHECK (
    report_kind IN (
      'MONTHLY_BOOK',
      'FULL_BOUND_BOOK',
      'COMPARISON_OVERVIEW_A4_L',
      'INFOGRAPHIC_PORTRAIT_A4_P'
    )
  ),
  title_th TEXT NOT NULL,
  grade_level TEXT NOT NULL,
  start_month_key TEXT NOT NULL,
  end_month_key TEXT NOT NULL,
  term_range_label TEXT NOT NULL,
  cover_config_json TEXT NOT NULL,
  summary_snapshot_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Saved Custom Student ID Card Project Templates
CREATE TABLE IF NOT EXISTS student_id_card_templates (
  id TEXT PRIMARY KEY,
  name_th TEXT NOT NULL,
  project_title TEXT NOT NULL,
  orientation TEXT NOT NULL DEFAULT 'LANDSCAPE' CHECK (orientation IN ('LANDSCAPE', 'PORTRAIT')),
  theme_key TEXT NOT NULL DEFAULT 'emerald_school',
  custom_bg_data_url TEXT DEFAULT '',
  fields_config_json TEXT NOT NULL,
  academic_year TEXT DEFAULT '2569',
  expiry_label TEXT DEFAULT '31 มีนาคม 2570',
  created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
