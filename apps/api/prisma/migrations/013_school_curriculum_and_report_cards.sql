-- ============================================================================
-- 13. SCHOOL CURRICULUM SUBJECT STRUCTURE (ป.1-ป.6 & ม.1-ม.3) &
--     SCHOOL-FORMAT INDIVIDUAL STUDENT REPORT CARDS (1-PAGE A4 TH SARABUN 16PT)
-- ============================================================================

-- 13.1 School-Wide Curriculum Subject Catalog (Admin + Teacher Customizable)
CREATE TABLE IF NOT EXISTS school_curriculum_subjects (
    id VARCHAR(64) PRIMARY KEY,
    grade_level VARCHAR(20) NOT NULL,
    subject_code VARCHAR(40) NOT NULL,
    subject_name VARCHAR(180) NOT NULL,
    learning_area VARCHAR(160) NOT NULL DEFAULT 'ภาษาไทย',
    subject_kind VARCHAR(30) NOT NULL DEFAULT 'CORE', -- CORE | ADDITIONAL | ACTIVITY
    hours_per_semester INT NOT NULL DEFAULT 40,
    hours_per_year INT NOT NULL DEFAULT 80,
    credits NUMERIC(4,2) NOT NULL DEFAULT 1.0,
    color_key VARCHAR(30) NOT NULL DEFAULT 'emerald',
    sort_order INT NOT NULL DEFAULT 10,
    is_school_standard BOOLEAN NOT NULL DEFAULT TRUE,
    created_by VARCHAR(64),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_curriculum_grade_order
    ON school_curriculum_subjects (grade_level, sort_order, subject_code);

CREATE INDEX IF NOT EXISTS idx_curriculum_code
    ON school_curriculum_subjects (subject_code);

-- 13.2 School-Format Individual Student Report Cards (รายงานผลการเรียน โรงเรียนบ้านหาดเค็ด A4 1 แผ่น)
CREATE TABLE IF NOT EXISTS school_student_report_cards (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    student_code VARCHAR(40) NOT NULL DEFAULT '',
    student_number INT NOT NULL DEFAULT 1,
    student_full_name VARCHAR(220) NOT NULL,
    grade_level VARCHAR(20) NOT NULL,
    room_number VARCHAR(20) NOT NULL DEFAULT '1',
    academic_year VARCHAR(10) NOT NULL DEFAULT '2569',
    semester VARCHAR(10) NOT NULL DEFAULT '1',
    scores_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    gpa_term1 NUMERIC(4,2) NOT NULL DEFAULT 0.00,
    gpa_yearly NUMERIC(4,2) NOT NULL DEFAULT 0.00,
    total_school_days INT NOT NULL DEFAULT 100,
    attended_days INT NOT NULL DEFAULT 98,
    rtw_term1 VARCHAR(40) NOT NULL DEFAULT 'ผ่านเกณฑ์',
    rtw_term2 VARCHAR(40) NOT NULL DEFAULT 'ผ่านเกณฑ์',
    rtw_summary VARCHAR(40) NOT NULL DEFAULT 'ผ่านเกณฑ์',
    traits_term1 VARCHAR(40) NOT NULL DEFAULT 'ผ่านเกณฑ์',
    traits_term2 VARCHAR(40) NOT NULL DEFAULT 'ผ่านเกณฑ์',
    traits_summary VARCHAR(40) NOT NULL DEFAULT 'ผ่านเกณฑ์',
    activities_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    header_footer_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, academic_year, semester)
);

CREATE INDEX IF NOT EXISTS idx_school_report_cards_class_term
    ON school_student_report_cards (grade_level, room_number, academic_year, semester, student_number);
