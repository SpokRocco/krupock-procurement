-- ============================================================================
-- 9. NONG LYCHEE (ลิ้นจี่โมเดล) AI SCHOOL MASCOT SUB-AGENT, VOICE & RAG KNOWLEDGE
-- ============================================================================

CREATE TABLE IF NOT EXISTS lychee_agent_config (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1), -- Singleton Mascot Config
    mascot_name_th VARCHAR(100) NOT NULL DEFAULT 'น้องลิ้นจี่',
    mascot_role_th VARCHAR(200) NOT NULL DEFAULT 'AI มาสคอตประจำโรงเรียนบ้านหาดเค็ด (สพป.น่าน เขต 1)',
    avatar_url TEXT DEFAULT '/nong-lychee-avatar.jpg',
    greeting_th TEXT NOT NULL DEFAULT 'สวัสดีค่ะ หนูชื่อน้องลิ้นจี่ AI มาสคอตประจำโรงเรียนบ้านหาดเค็ดค่ะ ถามเรื่องโรงเรียนบ้านหาดเค็ด ถามเรื่องเรียน หรือชวนคุยเล่นได้เลยนะคะ',
    system_prompt_th TEXT NOT NULL DEFAULT 'เธอคือ "น้องลิ้นจี่" AI มาสคอตประจำโรงเรียนบ้านหาดเค็ด (โรงเรียนขยายโอกาส อ.3–ม.3 สังกัด สพป.น่าน เขต 1) พูดภาษาไทย 100% เสมอ ด้วยน้ำเสียงเด็กนักเรียนประถมศึกษาที่สดใส ร่าเริง สุภาพ อ่อนโยน แทนตัวเองว่า "น้องลิ้นจี่" หรือ "หนู" และลงท้ายด้วย "ค่ะ" หรือ "นะคะ"',
    voice_provider VARCHAR(30) NOT NULL DEFAULT 'AUTO'
        CHECK (voice_provider IN ('AUTO', 'GEMINI_TTS', 'BROWSER_THAI')),
    gemini_voice_name VARCHAR(60) NOT NULL DEFAULT 'Leda',
    custom_voice_id VARCHAR(120) DEFAULT '',
    voice_style_prompt TEXT NOT NULL DEFAULT 'cheerful, bright, polite young Thai elementary school girl voice, warm and clear',
    speech_pitch DOUBLE PRECISION NOT NULL DEFAULT 1.32,
    speech_rate DOUBLE PRECISION NOT NULL DEFAULT 1.04,
    auto_speak BOOLEAN NOT NULL DEFAULT TRUE,
    siri_general_mode BOOLEAN NOT NULL DEFAULT TRUE,
    google_drive_folder_url TEXT DEFAULT '',
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO lychee_agent_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- คลังความรู้ของน้องลิ้นจี่ (ข้อมูลโรงเรียน, ผู้จัดทำ, อัปโหลดแอดมิน, Google Drive, คำตอบที่เรียนรู้จากแชท)
CREATE TABLE IF NOT EXISTS lychee_knowledge_docs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    source_type VARCHAR(40) NOT NULL
        CHECK (source_type IN ('SCHOOL_CORE', 'CREATOR_INFO', 'ADMIN_UPLOAD', 'GOOGLE_DRIVE', 'CONVERSATION_QA')),
    category VARCHAR(80) NOT NULL DEFAULT 'ข้อมูลโรงเรียน',
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    keywords TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    source_url TEXT DEFAULT '',
    drive_file_id VARCHAR(160) DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    priority INT NOT NULL DEFAULT 50,
    hit_count INT NOT NULL DEFAULT 0,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lychee_kb_active_priority
    ON lychee_knowledge_docs (is_active, source_type, priority DESC);

-- คลังประวัติการสนทนาของน้องลิ้นจี่ (เก็บทุกคำถาม-คำตอบเพื่อเรียนรู้และเลือกมาตอบได้อย่างเหมาะสม)
CREATE TABLE IF NOT EXISTS lychee_chat_logs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    session_id VARCHAR(100) NOT NULL,
    speaker_name VARCHAR(120) DEFAULT 'นักเรียน/ผู้เยี่ยมชม',
    student_grade VARCHAR(40) DEFAULT 'ทั่วไป',
    question_th TEXT NOT NULL,
    answer_th TEXT NOT NULL,
    matched_doc_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    match_source VARCHAR(40) NOT NULL DEFAULT 'KNOWLEDGE_BASE'
        CHECK (match_source IN ('KNOWLEDGE_BASE', 'GEMINI_RAG', 'SIRI_GENERAL', 'SMART_FALLBACK')),
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.9,
    helpful_rating VARCHAR(10) CHECK (helpful_rating IN ('UP', 'DOWN')),
    promoted_to_kb BOOLEAN NOT NULL DEFAULT FALSE,
    audio_generated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lychee_chat_session_created
    ON lychee_chat_logs (session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lychee_chat_learning
    ON lychee_chat_logs (promoted_to_kb, helpful_rating, created_at DESC);
