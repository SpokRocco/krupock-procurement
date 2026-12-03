-- ============================================================================
-- 8. CMS SITE SETTINGS, BRANDING, HEADER & FOOTER CONFIGURATION
--    Compatible with PostgreSQL 15+ / Supabase & Prisma schema (users.id TEXT/UUID)
-- ============================================================================

CREATE TABLE IF NOT EXISTS site_settings (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1), -- Singleton Config (1 แถวหลัก)
    site_name_th VARCHAR(200) NOT NULL DEFAULT 'ระบบบริหารจัดการและนวัตกรรมครูมืออาชีพ',
    site_name_en VARCHAR(200) DEFAULT 'Smart Teacher & Innovation Hub',
    tagline_th VARCHAR(255) DEFAULT 'นวัตกรรมการเรียนรู้สู่ความเป็นเลิศ · โรงเรียนขยายโอกาส (ป.1–ม.3)',
    organization_name_th VARCHAR(200) DEFAULT 'โรงเรียนบ้านหาดเค็ด สังกัด สพป.น่าน เขต 1',
    director_name_th VARCHAR(150) DEFAULT '', -- เว้นว่างไว้ให้แอดมินกรอกชื่อผู้อำนวยการภายหลังได้ผ่านหน้า CMS

    -- Assets (รองรับ URL จาก Supabase Storage Bucket: 'school-images' หรือ CDN/Data URL)
    logo_light_url TEXT,
    logo_dark_url TEXT,
    favicon_url TEXT,
    og_image_url TEXT,

    -- Theme & Styling
    theme_config JSONB NOT NULL DEFAULT '{
        "primaryColor": "#4F46E5",
        "accentColor": "#FF5200",
        "headerStyle": "glass",
        "defaultMode": "light",
        "fontFamily": "Sukhumvit Set"
    }'::jsonb,

    -- Header Configuration
    header_config JSONB NOT NULL DEFAULT '{
        "showTopBar": true,
        "announcementText": "ยินดีต้อนรับสู่ระบบคลังนวัตกรรมและสารสนเทศเพื่อการศึกษา KRUPOCK.COM",
        "announcementLink": "/showcase",
        "showSearch": true,
        "showThemeToggle": true,
        "loginButtonLabel": "เข้าสู่ระบบบุคลากร"
    }'::jsonb,

    -- Footer & Author/Developer Credits Configuration
    footer_config JSONB NOT NULL DEFAULT '{
        "aboutText": "แพลตฟอร์มบูรณาการงานธุรการชั้นเรียน นวัตกรรมนักเรียน งานพัสดุ และรายงานมาตรฐาน สพฐ.",
        "address": "207 หมู่ที่ 1 ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน 55000",
        "phone": "084-949-3448",
        "email": "",
        "googleMapsUrl": "",
        "socialLinks": {
            "facebook": "https://facebook.com/hadketschool",
            "line": "",
            "youtube": "",
            "tiktok": ""
        },
        "externalLinks": [
            { "label": "สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.)", "url": "https://www.obec.go.th" },
            { "label": "สพป.น่าน เขต 1", "url": "https://www.nan1.go.th" }
        ],
        "authorCredit": {
            "showCredit": true,
            "prefixText": "ออกแบบและพัฒนาโดย",
            "authorName": "นายปิยะพันธุ์ ขันไร่",
            "authorRole": "ครูชำนาญการ โรงเรียนบ้านหาดเค็ด",
            "authorUrl": "",
            "copyrightText": "สงวนลิขสิทธิ์",
            "systemVersion": "v3.0.0"
        }
    }'::jsonb,

    -- SEO Metadata
    seo_config JSONB NOT NULL DEFAULT '{
        "metaTitle": "KRUPOCK.COM | ระบบบริหารจัดการและนวัตกรรมครูมืออาชีพ",
        "metaDescription": "แหล่งรวมผลงานนวัตกรรมนักเรียน งานวิชาการ งานพัสดุ e-GP และระบบบริหารจัดการสถานศึกษา สพฐ.",
        "keywords": ["นวัตกรรมการศึกษา", "สพฐ.", "โรงเรียนบ้านหาดเค็ด", "KRUPOCK.COM"]
    }'::jsonb,

    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- สร้างค่าเริ่มต้น 1 แถวทันที
INSERT INTO site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ขยายตาราง navigation_menus เดิม ให้รองรับการแยกเมนูหน้าบ้าน (PUBLIC) กับหลังบ้าน (ADMIN)
ALTER TABLE navigation_menus
ADD COLUMN IF NOT EXISTS menu_scope VARCHAR(20) NOT NULL DEFAULT 'ADMIN'
CHECK (menu_scope IN ('PUBLIC', 'ADMIN', 'BOTH'));

CREATE INDEX IF NOT EXISTS idx_navigation_menus_scope_vis
    ON navigation_menus (menu_scope, is_visible, sort_order);

-- ตารางจัดการเนื้อหาหน้าบ้าน (Hero Banner, ข่าวประชาสัมพันธ์, ประกาศ, ลิงก์ด่วน)
CREATE TABLE IF NOT EXISTS cms_public_contents (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    content_type VARCHAR(40) NOT NULL
        CHECK (content_type IN ('HERO_SLIDE', 'NEWS', 'ANNOUNCEMENT', 'QUICK_LINK')),
    title_th VARCHAR(255) NOT NULL,
    summary_th TEXT,
    body_html TEXT,
    cover_image_url TEXT,
    action_url VARCHAR(255),
    sort_order INT NOT NULL DEFAULT 0,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cms_public_type_pub
    ON cms_public_contents (content_type, is_published, is_pinned DESC, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_cms_public_author
    ON cms_public_contents (author_id);
