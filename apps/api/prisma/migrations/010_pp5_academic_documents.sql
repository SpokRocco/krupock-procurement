-- ============================================================================
-- 10. OBEC ACADEMIC EVALUATION DOCUMENTS (ปพ.4-8 / อบ.1-3) & WEEKLY PEN ATTENDANCE
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_documents (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    doc_type VARCHAR(40) NOT NULL DEFAULT 'PP5_SUBJECT'
        CHECK (doc_type IN (
            'PP5_SUBJECT',
            'PP5_CLASSROOM',
            'PP5_P13_2568',
            'PP1_COMPARE_2568',
            'PP6_INDIVIDUAL',
            'PP4_TRAITS',
            'PP7_CERT',
            'PP8_PROFILE',
            'OB1_DEV',
            'OB2_BOOK',
            'OB3_SUMMARY',
            'OB1_2568',
            'OB2_2568',
            'OB3_2568'
        )),
    title_th VARCHAR(255) NOT NULL,
    school_name VARCHAR(200) NOT NULL DEFAULT 'โรงเรียนบ้านหาดเค็ด',
    affiliation VARCHAR(220) NOT NULL DEFAULT 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year VARCHAR(10) NOT NULL DEFAULT '2569',
    semester VARCHAR(10) NOT NULL DEFAULT '1',
    grade_level VARCHAR(20) NOT NULL DEFAULT 'ม.1',
    room_number VARCHAR(20) NOT NULL DEFAULT '1',
    subject_code VARCHAR(40) DEFAULT '',
    subject_name VARCHAR(180) DEFAULT '',
    learning_area VARCHAR(160) DEFAULT 'วิทยาศาสตร์และเทคโนโลยี',
    subject_kind VARCHAR(30) DEFAULT 'ADDITIONAL' CHECK (subject_kind IN ('CORE', 'ADDITIONAL', 'ACTIVITY')),
    credits DOUBLE PRECISION DEFAULT 0.5,
    total_hours INT DEFAULT 20,
    teacher_name VARCHAR(160) DEFAULT 'นายปิยะพันธุ์ ขันไร่',
    head_dept_name VARCHAR(160) DEFAULT '',
    director_name VARCHAR(160) DEFAULT '',
    eval_period_mode VARCHAR(30) DEFAULT 'SEMESTER' CHECK (eval_period_mode IN ('SEMESTER', 'YEARLY')),
    rounding_policy VARCHAR(30) DEFAULT 'NO_ROUND' CHECK (rounding_policy IN ('NO_ROUND', 'ROUND_HALF_UP')),
    score_ratio_json JSONB NOT NULL DEFAULT '{"formative":60,"midterm":20,"final":20,"passIndicatorPct":50}'::jsonb,
    indicators_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    students_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    attendance_sessions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    extra_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    completion_pct INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'COMPLETED', 'APPROVED')),
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_academic_docs_type_year
    ON academic_documents (doc_type, academic_year, semester, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_academic_docs_grade_subject
    ON academic_documents (grade_level, room_number, subject_code);

CREATE TABLE IF NOT EXISTS academic_weekly_attendance (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    document_id TEXT NOT NULL REFERENCES academic_documents(id) ON DELETE CASCADE,
    session_date DATE NOT NULL,
    hours DOUBLE PRECISION NOT NULL DEFAULT 1,
    student_id TEXT NOT NULL,
    mark_code VARCHAR(16) NOT NULL DEFAULT 'PRESENT'
        CHECK (mark_code IN ('PRESENT', 'LATE', 'SICK', 'PERSONAL', 'ABSENT')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (document_id, session_date, student_id)
);

CREATE INDEX IF NOT EXISTS idx_academic_weekly_att_doc_date
    ON academic_weekly_attendance (document_id, session_date);
