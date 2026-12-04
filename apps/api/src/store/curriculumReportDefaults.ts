import type {
  PlatformDatabase,
  SchoolCurriculumSubjectEntity,
  SchoolReportActivityRow,
  SchoolReportHeaderFooterConfig,
  TimetableColorKey,
} from '../types/storeTypes.js';

interface SubjectSeedTuple {
  code: string;
  name: string;
  area: string;
  kind: 'CORE' | 'ADDITIONAL' | 'ACTIVITY';
  hrsSem: number;
  hrsYear: number;
  credits: number;
  color: TimetableColorKey;
}

function buildGradeSubjects(
  grade: string,
  tuples: SubjectSeedTuple[]
): SchoolCurriculumSubjectEntity[] {
  const nowIso = new Date().toISOString();
  return tuples.map((t, idx) => ({
    id: `cur-${grade.replace('.', '')}-${t.code.replace(/\s+/g, '').toLowerCase()}`,
    grade_level: grade,
    subject_code: t.code,
    subject_name: t.name,
    learning_area: t.area,
    subject_kind: t.kind,
    hours_per_semester: t.hrsSem,
    hours_per_year: t.hrsYear,
    credits: t.credits,
    color_key: t.color,
    sort_order: (idx + 1) * 10,
    is_school_standard: true,
    created_by: 'usr-super-admin',
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  }));
}

/**
 * Authentic Ban Hat Khet School Curriculum Subject Structure:
 *  - ป.1–ป.3: Exact 10 subjects from user's official school report template (460 ชม./ภาค · 920 ชม./ปี)
 *  - ป.4–ป.6: Exact 11 subjects including หน้าที่พลเมือง (ส14234/ส15235/ส16236) & รักษ์ป่าน่าน (ส14201/ส15201/ส16201)
 *  - ม.1–ม.3: OBEC Extended-Opportunity Lower Secondary structure including ว21201 วิทยาการคำนวณ (ว) & ศ21101 ศิลปะ (ศ)
 */
export function createDefaultCurriculumSubjects(): SchoolCurriculumSubjectEntity[] {
  const all: SchoolCurriculumSubjectEntity[] = [];

  // ป.1, ป.2, ป.3 (exact codes from user's file!)
  for (const [grade, d] of [
    ['ป.1', '1'],
    ['ป.2', '2'],
    ['ป.3', '3'],
  ] as const) {
    all.push(
      ...buildGradeSubjects(grade, [
        { code: `ท 1${d}101`, name: 'ภาษาไทย', area: 'ภาษาไทย', kind: 'CORE', hrsSem: 100, hrsYear: 200, credits: 5.0, color: 'rose' },
        { code: `ค 1${d}101`, name: 'คณิตศาสตร์', area: 'คณิตศาสตร์', kind: 'CORE', hrsSem: 100, hrsYear: 200, credits: 5.0, color: 'sky' },
        { code: `ว 1${d}101`, name: 'วิทยาศาสตร์และเทคโนโลยี', area: 'วิทยาศาสตร์และเทคโนโลยี', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'emerald' },
        { code: `ส 1${d}101`, name: 'สังคมศึกษา ฯ', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'amber' },
        { code: `ส 1${d}102`, name: 'ประวัติศาสตร์', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'amber' },
        { code: `พ 1${d}101`, name: 'สุข พลศึกษา', area: 'สุขศึกษาและพลศึกษา', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'orange' },
        { code: `ศ 1${d}101`, name: 'ศิลปะ', area: 'ศิลปะ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'orange' },
        { code: `ง 1${d}101`, name: 'การงานอาชีพ', area: 'การงานอาชีพ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'teal' },
        { code: `อ 1${d}101`, name: 'ภาษาอังกฤษ', area: 'ภาษาต่างประเทศ', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 3.0, color: 'violet' },
        { code: `อ 1${d}201`, name: 'ภาษาอังกฤษเพื่อการสื่อสาร', area: 'ภาษาต่างประเทศ', kind: 'ADDITIONAL', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'violet' },
      ])
    );
  }

  // ป.4, ป.5, ป.6 (exact codes including หน้าที่พลเมือง ส14234/ส15235/ส16236 & รักษ์ป่าน่าน!)
  for (const [grade, d, civicCode] of [
    ['ป.4', '4', 'ส 14234'],
    ['ป.5', '5', 'ส 15235'],
    ['ป.6', '6', 'ส 16236'],
  ] as const) {
    all.push(
      ...buildGradeSubjects(grade, [
        { code: `ท 1${d}101`, name: 'ภาษาไทย', area: 'ภาษาไทย', kind: 'CORE', hrsSem: 80, hrsYear: 160, credits: 4.0, color: 'rose' },
        { code: `ค 1${d}101`, name: 'คณิตศาสตร์', area: 'คณิตศาสตร์', kind: 'CORE', hrsSem: 80, hrsYear: 160, credits: 4.0, color: 'sky' },
        { code: `ว 1${d}101`, name: 'วิทยาศาสตร์', area: 'วิทยาศาสตร์และเทคโนโลยี', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 3.0, color: 'emerald' },
        { code: `ส 1${d}101`, name: 'สังคมศึกษา ฯ', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'amber' },
        { code: `ส 1${d}102`, name: 'ประวัติศาสตร์', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'amber' },
        { code: `พ 1${d}101`, name: 'สุขศึกษาพลศึกษา', area: 'สุขศึกษาและพลศึกษา', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'orange' },
        { code: `ศ 1${d}101`, name: 'ศิลปะ', area: 'ศิลปะ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'orange' },
        { code: `ง 1${d}101`, name: 'การงานอาชีพ', area: 'การงานอาชีพ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'teal' },
        { code: `อ 1${d}101`, name: 'ภาษาต่างประเทศ', area: 'ภาษาต่างประเทศ', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 3.0, color: 'violet' },
        { code: civicCode, name: 'หน้าที่พลเมือง', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'ADDITIONAL', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'amber' },
        { code: `ส 1${d}201`, name: 'รักษ์ป่าน่าน', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'ADDITIONAL', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'teal' },
      ])
    );
  }

  // ม.1, ม.2, ม.3 (OBEC Extended-Opportunity Lower Secondary — aligned with Ban Hat Khet real codes!)
  for (const [grade, d] of [
    ['ม.1', '1'],
    ['ม.2', '2'],
    ['ม.3', '3'],
  ] as const) {
    all.push(
      ...buildGradeSubjects(grade, [
        { code: `ท 2${d}101`, name: 'ภาษาไทย', area: 'ภาษาไทย', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'rose' },
        { code: `ค 2${d}101`, name: 'คณิตศาสตร์', area: 'คณิตศาสตร์', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'sky' },
        { code: `ว 2${d}101`, name: 'วิทยาศาสตร์และเทคโนโลยี', area: 'วิทยาศาสตร์และเทคโนโลยี', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'emerald' },
        { code: `ว 2${d}201`, name: 'วิทยาการคำนวณ (ว)', area: 'วิทยาศาสตร์และเทคโนโลยี', kind: 'ADDITIONAL', hrsSem: 20, hrsYear: 40, credits: 0.5, color: 'emerald' },
        { code: `ส 2${d}101`, name: 'สังคมศึกษา ศาสนา และวัฒนธรรม', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'amber' },
        { code: `ส 2${d}102`, name: 'ประวัติศาสตร์', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 0.5, color: 'amber' },
        { code: `พ 2${d}101`, name: 'สุขศึกษาและพลศึกษา', area: 'สุขศึกษาและพลศึกษา', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 1.0, color: 'orange' },
        { code: `ศ 2${d}101`, name: 'ศิลปะ (ศ)', area: 'ศิลปะ', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 1.0, color: 'orange' },
        { code: `ง 2${d}101`, name: 'การงานอาชีพ', area: 'การงานอาชีพ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 0.5, color: 'teal' },
        { code: `อ 2${d}101`, name: 'ภาษาอังกฤษ', area: 'ภาษาต่างประเทศ', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'violet' },
        { code: `ส 2${d}201`, name: 'รักษ์ป่าน่าน', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'ADDITIONAL', hrsSem: 20, hrsYear: 40, credits: 0.5, color: 'teal' },
      ])
    );
  }

  return all;
}

export function createDefaultSchoolReportActivities(): SchoolReportActivityRow[] {
  return [
    { id: 'act-guidance', title: '1. กิจกรรมแนะแนว', hours_label: '40 ชม./ปี', term1_pass: true, term2_pass: true },
    { id: 'act-scout', title: '2. กิจกรรมลูกเสือ-เนตรนารี', hours_label: '40 ชม./ปี', term1_pass: true, term2_pass: true },
    { id: 'act-club', title: '3. กิจกรรมชุมนุม / เพื่อสังคมฯ', hours_label: '40 ชม./ปี', term1_pass: true, term2_pass: true },
  ];
}

export function createDefaultSchoolReportHeaderFooter(
  db?: PlatformDatabase
): SchoolReportHeaderFooterConfig {
  const cfg = db?.academicSchoolConfig;
  const schoolName = cfg?.school_name || db?.settings?.schoolName || 'โรงเรียนบ้านหาดเค็ด';
  const affiliation =
    cfg?.affiliation ||
    db?.settings?.affiliation ||
    'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1';
  const year = cfg?.academic_year || '2569';
  const sem = cfg?.semester || '1';
  const dirName = cfg?.director_name || db?.settings?.directorName || '';

  return {
    header_title: `รายงานผลการเรียน ${schoolName}`,
    header_subtitle: `สังกัด ${affiliation}`,
    header_term_line: `ภาคเรียนที่ ${sem}   ปีการศึกษา ${year}`,
    show_logo: true,
    teacher_comment:
      'นักเรียนมีความตั้งใจในการเรียนรู้และมีพัฒนาการที่ดี ขอให้ผู้ปกครองร่วมส่งเสริมการอ่านและทบทวนบทเรียนอย่างสม่ำเสมอ',
    footer_note:
      'แบบรายงานผลการเรียนตามหลักสูตรสถานศึกษา โรงเรียนบ้านหาดเค็ด (หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551)',
    reporter1_name: 'นายปิยะพันธุ์ ขันไร่',
    reporter1_title: 'ครูประจำชั้น / ผู้สอน',
    reporter2_name: '',
    reporter2_title: 'ครูประจำชั้นร่วม',
    registrar_name: cfg?.registrar_name || '',
    registrar_title: 'นายทะเบียน / หัวหน้างานวัดผล',
    certifier_name: dirName,
    certifier_title: `ผู้อำนวยการ${schoolName}`,
    show_parent_ack: true,
    font_size_pt: cfg?.default_report_font_size_pt || 16,
  };
}

export function ensureCurriculumReportDefaults(db: PlatformDatabase): void {
  if (!Array.isArray(db.schoolCurriculumSubjects) || db.schoolCurriculumSubjects.length === 0) {
    db.schoolCurriculumSubjects = createDefaultCurriculumSubjects();
  }
  if (!Array.isArray(db.schoolStudentReportCards)) {
    db.schoolStudentReportCards = [];
  }
  if (!db.schoolReportDefaultHeaderFooter) {
    db.schoolReportDefaultHeaderFooter = createDefaultSchoolReportHeaderFooter(db);
  }

  // Register dedicated sidebar menu: "รายงานผลโรงเรียน (รูปแบบสถานศึกษา)" under CLASSROOM pillar
  const nowIso = new Date().toISOString();
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-cls-school-report' || m.route_path === '/classroom/school-report'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-cls-school-report',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'รายงานผลโรงเรียน (รูปแบบสถานศึกษา)',
      title_en: 'School Report Card (1-Page A4)',
      slug: 'classroom-school-report',
      route_path: '/classroom/school-report',
      icon_name: 'Award',
      sort_order: 12,
      is_visible: true,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle: 'รายงานผลการเรียนรายคน 1 แผ่น A4 · TH Sarabun 16pt · แก้ไขหัว-ท้ายก่อนพิมพ์',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }
}
