-- ============================================================================
-- Migration 017: Ban Hat Khet School Central Master Directory (อ.3 – ม.3)
-- - Normalized Term-Aware Student Registry (74 Real Students, Term 2/2569)
-- - Per-Term Snapshot & Auto Academic Year Grade Promotion Analysis
-- - Master Teacher Registry (Required: full_name + assigned_grades; Optional: phone/email/line_id/etc.)
-- - Dual-Role Access Control: SUPER_ADMIN vs HOMEROOM_TEACHER
-- ============================================================================

CREATE TABLE IF NOT EXISTS school_master_students (
  id TEXT PRIMARY KEY,
  student_code TEXT NOT NULL,
  national_id TEXT DEFAULT '',
  prefix TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('M', 'F')),
  birth_date_th TEXT DEFAULT '',
  grade_level TEXT NOT NULL,         -- อ.3, ป.1, ป.2, ป.3, ป.4, ป.5, ป.6, ม.1, ม.2, ม.3
  room_number TEXT NOT NULL DEFAULT '1',
  student_number INTEGER NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2569',
  semester TEXT NOT NULL DEFAULT '2',
  term_key TEXT NOT NULL DEFAULT '2569-2',
  address TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  guardian_name TEXT DEFAULT '',
  guardian_phone TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'TRANSFERRED', 'GRADUATED', 'RETAINED')),
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sms_term_grade ON school_master_students(term_key, grade_level, room_number, student_number);
CREATE INDEX IF NOT EXISTS idx_sms_code ON school_master_students(student_code);

CREATE TABLE IF NOT EXISTS school_student_term_snapshots (
  term_key TEXT PRIMARY KEY,         -- e.g. '2569-2', '2570-1'
  academic_year TEXT NOT NULL,
  semester TEXT NOT NULL,
  label_th TEXT NOT NULL,            -- e.g. 'ภาคเรียนที่ 2 ปีการศึกษา 2569'
  source_term_key TEXT,              -- cloned or promoted from which term
  transition_type TEXT DEFAULT 'INITIAL' CHECK (transition_type IN ('INITIAL', 'CLONE_SAME_YEAR', 'AUTO_PROMOTE_NEW_YEAR')),
  total_students INTEGER NOT NULL DEFAULT 0,
  male_count INTEGER NOT NULL DEFAULT 0,
  female_count INTEGER NOT NULL DEFAULT 0,
  students_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS school_master_teachers (
  id TEXT PRIMARY KEY,
  prefix TEXT DEFAULT '',            -- Optional
  first_name TEXT NOT NULL,          -- REQUIRED (ชื่อ)
  last_name TEXT NOT NULL,           -- REQUIRED (นามสกุล)
  full_name TEXT NOT NULL,           -- REQUIRED (ชื่อ-นามสกุลเต็ม)
  assigned_grades_json TEXT NOT NULL,-- REQUIRED (เช่น ["ป.4/1"] หรือ ["ป.4/1","ป.5/1"] รองรับหลายคน/ชั้น)
  role_mode TEXT NOT NULL DEFAULT 'HOMEROOM_TEACHER' CHECK (role_mode IN ('SUPER_ADMIN', 'HOMEROOM_TEACHER')),
  position TEXT DEFAULT 'ครูประจำชั้น', -- Optional
  subject_group TEXT DEFAULT '',     -- Optional
  phone TEXT DEFAULT '',             -- Optional
  email TEXT DEFAULT '',             -- Optional
  line_id TEXT DEFAULT '',           -- Optional
  employee_code TEXT DEFAULT '',     -- Optional
  note TEXT DEFAULT '',              -- Optional
  linked_user_id TEXT,               -- Optional FK to users table for login access
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
