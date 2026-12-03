-- ============================================================================
-- 12. SCHOOL-WIDE MASTER STUDENT ROSTER, COLORFUL TEACHER TIMETABLE &
--     MULTI-TEACHER SCHOOL BACK-OFFICE CONFIGURATION
-- ============================================================================

-- 12.1 School-Wide Master Student Roster (อ.2 - ป.6 - ม.3)
CREATE TABLE IF NOT EXISTS school_master_students (
    id VARCHAR(64) PRIMARY KEY,
    student_code VARCHAR(40) NOT NULL DEFAULT '',
    prefix VARCHAR(30) NOT NULL DEFAULT 'เด็กชาย',
    first_name VARCHAR(120) NOT NULL,
    last_name VARCHAR(120) NOT NULL DEFAULT '',
    full_name VARCHAR(240) NOT NULL,
    gender VARCHAR(10) NOT NULL DEFAULT 'M',
    grade_level VARCHAR(20) NOT NULL DEFAULT 'ม.1',
    room_number VARCHAR(20) NOT NULL DEFAULT '1',
    student_number INT NOT NULL DEFAULT 1,
    academic_year VARCHAR(10) NOT NULL DEFAULT '2569',
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    guardian_name VARCHAR(160) NOT NULL DEFAULT '',
    guardian_phone VARCHAR(40) NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_master_students_grade_room
    ON school_master_students (grade_level, room_number, student_number);

CREATE INDEX IF NOT EXISTS idx_master_students_code
    ON school_master_students (student_code);

-- 12.2 Colorful Teacher Timetable Slots (linked directly to AcademicDocument / ปพ.5)
CREATE TABLE IF NOT EXISTS teacher_timetable_slots (
    id VARCHAR(64) PRIMARY KEY,
    teacher_user_id VARCHAR(64) NOT NULL,
    academic_year VARCHAR(10) NOT NULL DEFAULT '2569',
    semester VARCHAR(10) NOT NULL DEFAULT '1',
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 5),
    period_no SMALLINT NOT NULL CHECK (period_no BETWEEN 1 AND 8),
    start_time VARCHAR(16) NOT NULL DEFAULT '08:30',
    end_time VARCHAR(16) NOT NULL DEFAULT '09:30',
    subject_code VARCHAR(40) NOT NULL DEFAULT '',
    subject_name VARCHAR(180) NOT NULL,
    learning_area VARCHAR(160) NOT NULL DEFAULT 'วิทยาศาสตร์และเทคโนโลยี',
    grade_level VARCHAR(20) NOT NULL DEFAULT 'ม.1',
    room_number VARCHAR(20) NOT NULL DEFAULT '1',
    classroom_location VARCHAR(120) NOT NULL DEFAULT '',
    color_key VARCHAR(30) NOT NULL DEFAULT 'emerald',
    linked_academic_doc_id VARCHAR(64),
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_timetable_teacher_term
    ON teacher_timetable_slots (teacher_user_id, academic_year, semester, day_of_week, period_no);

-- 12.3 School Officials & Multi-Teacher Template Onboarding Settings (Singleton Config)
CREATE TABLE IF NOT EXISTS academic_school_configs (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    school_name VARCHAR(200) NOT NULL DEFAULT 'โรงเรียนบ้านหาดเค็ด',
    affiliation VARCHAR(220) NOT NULL DEFAULT 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year VARCHAR(10) NOT NULL DEFAULT '2569',
    semester VARCHAR(10) NOT NULL DEFAULT '1',
    registrar_name VARCHAR(160) NOT NULL DEFAULT '',
    academic_head_name VARCHAR(160) NOT NULL DEFAULT '',
    director_name VARCHAR(160) NOT NULL DEFAULT '',
    allow_teacher_self_signup BOOLEAN NOT NULL DEFAULT TRUE,
    signup_invite_code VARCHAR(40) NOT NULL DEFAULT 'HADKET2569',
    default_report_font VARCHAR(80) NOT NULL DEFAULT 'TH SarabunPSK',
    default_report_font_size_pt INT NOT NULL DEFAULT 16,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Extend academic_documents with registrar_name & academic_head_name for official Sarabun 16pt signatures
ALTER TABLE academic_documents
    ADD COLUMN IF NOT EXISTS registrar_name VARCHAR(160) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS academic_head_name VARCHAR(160) NOT NULL DEFAULT '';
