-- ============================================================================
-- Migration 016: Multi-Teacher Homeroom Assignments & Savings Financial Audit
-- KRUPOCK.COM - Ban Hat Khet School Classroom Administration
-- ============================================================================

CREATE TABLE IF NOT EXISTS class_homeroom_assignments (
  grade_level TEXT NOT NULL,
  room_number TEXT NOT NULL DEFAULT '1',
  teachers_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (grade_level, room_number)
);

CREATE TABLE IF NOT EXISTS savings_audit_reviews (
  id TEXT PRIMARY KEY,
  month_key TEXT NOT NULL,
  student_id TEXT NOT NULL,
  flag_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  reviewer_name TEXT NOT NULL,
  review_note TEXT,
  status TEXT DEFAULT 'OPEN',
  updated_at TEXT NOT NULL
);
