import type {
  Pp5AttendanceSessionInput,
  Pp5IndicatorInput,
  Pp5StudentRowInput,
} from '@obec/shared';
import type { AcademicDocumentEntity, PlatformDatabase } from '../types/storeTypes.js';

export function computeAcademicDocCompletion(doc: AcademicDocumentEntity): {
  pct: number;
  missingItems: string[];
} {
  const checks: Array<{ ok: boolean; label: string }> = [
    { ok: Boolean(doc.school_name.trim()), label: 'ชื่อโรงเรียน' },
    { ok: Boolean(doc.affiliation.trim()), label: 'สังกัด/เขตพื้นที่' },
    { ok: Boolean(doc.subject_name.trim() || doc.doc_type !== 'PP5_SUBJECT'), label: 'ชื่อรายวิชา' },
    { ok: Boolean(doc.subject_code.trim() || doc.doc_type !== 'PP5_SUBJECT'), label: 'รหัสวิชา' },
    { ok: Boolean(doc.teacher_name.trim()), label: 'ชื่อครูผู้สอน/ประจำชั้น' },
    { ok: doc.indicators.length > 0 || doc.doc_type !== 'PP5_SUBJECT', label: 'ตัวชี้วัด/ผลการเรียนรู้' },
    { ok: doc.students.length > 0, label: 'รายชื่อนักเรียน' },
    {
      ok: doc.students.length > 0 && doc.students.every((s) => s.attendedHours > 0),
      label: 'บันทึกเวลาเรียน',
    },
    {
      ok:
        doc.students.length > 0 &&
        doc.students.some((s) => s.formativeScore + s.midtermScore + s.finalScore > 0),
      label: 'คะแนนเก็บ/กลาง/ปลายภาค',
    },
    {
      ok: doc.students.length > 0 && doc.students.every((s) => s.traitsScores.length === 8),
      label: 'คุณลักษณะอันพึงประสงค์ 8 ข้อ',
    },
  ];
  const passed = checks.filter((c) => c.ok).length;
  const pct = Math.round((passed / checks.length) * 100);
  const missingItems = checks.filter((c) => !c.ok).map((c) => c.label);
  return { pct, missingItems };
}

export function recalculateStudentAttendanceFromSessions(doc: AcademicDocumentEntity): void {
  if (!doc.attendance_sessions || doc.attendance_sessions.length === 0) return;
  const totalSessionHours = doc.attendance_sessions.reduce((s, x) => s + (x.hours || 1), 0);
  if (totalSessionHours <= 0) return;

  for (const stu of doc.students) {
    let attended = 0;
    for (const sess of doc.attendance_sessions) {
      const mark = sess.marks[stu.id] || 'PRESENT';
      if (mark === 'PRESENT' || mark === 'LATE') {
        attended += sess.hours || 1;
      }
    }
    stu.attendedHours = Math.min(doc.total_hours || 999, Math.round(attended * 10) / 10);
  }
}

const M1_STUDENTS_SEED: Pp5StudentRowInput[] = [
  {
    id: 'm1-s1',
    no: 1,
    studentCode: '2717',
    fullName: 'เด็กชายธนกร มาอินทร์',
    attendedHours: 20,
    indicatorScores: { ind1: 12, ind2: 11, ind3: 10, ind4: 14 },
    formativeScore: 47,
    midtermScore: 14,
    finalScore: 10,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
    rtwLevel: 2,
    note: '',
  },
  {
    id: 'm1-s2',
    no: 2,
    studentCode: '2718',
    fullName: 'เด็กชายวรวิช ใจเดช',
    attendedHours: 20,
    indicatorScores: { ind1: 13, ind2: 15, ind3: 14, ind4: 14 },
    formativeScore: 56,
    midtermScore: 15,
    finalScore: 20,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
    rtwLevel: 3,
    note: '',
  },
  {
    id: 'm1-s3',
    no: 3,
    studentCode: '2719',
    fullName: 'เด็กหญิงศรัญรัชย์ โรงคำ',
    attendedHours: 20,
    indicatorScores: { ind1: 12, ind2: 13, ind3: 12, ind4: 11 },
    formativeScore: 48,
    midtermScore: 14,
    finalScore: 14,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 2, 3, 3],
    rtwLevel: 3,
    note: '',
  },
  {
    id: 'm1-s4',
    no: 4,
    studentCode: '2727',
    fullName: 'เด็กหญิงนภัสนันท์ หาดสาร',
    attendedHours: 20,
    indicatorScores: { ind1: 12, ind2: 13, ind3: 12, ind4: 12 },
    formativeScore: 49,
    midtermScore: 16,
    finalScore: 19,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
    rtwLevel: 3,
    note: '',
  },
  {
    id: 'm1-s5',
    no: 5,
    studentCode: '2749',
    fullName: 'เด็กหญิงอลัลณ์ลลินกร พันธ์เพียร',
    attendedHours: 20,
    indicatorScores: { ind1: 14, ind2: 13, ind3: 13, ind4: 11 },
    formativeScore: 51,
    midtermScore: 16,
    finalScore: 18,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
    rtwLevel: 3,
    note: '',
  },
  {
    id: 'm1-s6',
    no: 6,
    studentCode: '2754',
    fullName: 'เด็กชายรัชกร เมฆกิจ',
    attendedHours: 20,
    indicatorScores: { ind1: 8, ind2: 10, ind3: 12, ind4: 12 },
    formativeScore: 42,
    midtermScore: 12,
    finalScore: 16,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 2, 2, 3, 2, 3, 3],
    rtwLevel: 2,
    note: '',
  },
  {
    id: 'm1-s7',
    no: 7,
    studentCode: '2755',
    fullName: 'เด็กชายรัชทร เมฆกิจ',
    attendedHours: 20,
    indicatorScores: { ind1: 8, ind2: 10, ind3: 13, ind4: 10 },
    formativeScore: 41,
    midtermScore: 11,
    finalScore: 10,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 2, 2, 3, 2, 3, 2],
    rtwLevel: 2,
    note: '',
  },
  {
    id: 'm1-s8',
    no: 8,
    studentCode: '2775',
    fullName: 'เด็กชายธนทัต อาทะ',
    attendedHours: 20,
    indicatorScores: { ind1: 13, ind2: 13, ind3: 12, ind4: 14 },
    formativeScore: 52,
    midtermScore: 14,
    finalScore: 14,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 3, 3, 2],
    rtwLevel: 3,
    note: '',
  },
  {
    id: 'm1-s9',
    no: 9,
    studentCode: '2787',
    fullName: 'เด็กหญิงกัญญรัตน์ ดำจ่า',
    attendedHours: 20,
    indicatorScores: { ind1: 13, ind2: 11, ind3: 14, ind4: 13 },
    formativeScore: 51,
    midtermScore: 14,
    finalScore: 10,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 2, 2, 3],
    rtwLevel: 3,
    note: '',
  },
  {
    id: 'm1-s10',
    no: 10,
    studentCode: '2789',
    fullName: 'เด็กหญิงมีนา ศาสตร์กระจ่าง',
    attendedHours: 20,
    indicatorScores: { ind1: 14, ind2: 14, ind3: 13, ind4: 15 },
    formativeScore: 56,
    midtermScore: 18,
    finalScore: 20,
    specialStatus: '',
    retest1: '',
    retest2: '',
    finalAfterRetest: '',
    traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
    rtwLevel: 3,
    note: '',
  },
];

const COMP_M1_INDICATORS: Pp5IndicatorInput[] = [
  {
    id: 'ind1',
    orderNo: 1,
    code: 'ว 4.2 ม.1/1',
    description: 'ออกแบบอัลกอริทึมที่ใช้แนวคิดเชิงนามธรรมเพื่อแก้ปัญหาหรืออธิบายการทำงานที่พบในชีวิตจริง',
    maxScore: 15,
  },
  {
    id: 'ind2',
    orderNo: 2,
    code: 'ว 4.2 ม.1/2',
    description: 'ออกแบบและเขียนโปรแกรมอย่างง่าย เพื่อแก้ปัญหาทางคณิตศาสตร์หรือวิทยาศาสตร์',
    maxScore: 15,
  },
  {
    id: 'ind3',
    orderNo: 3,
    code: 'ว 4.2 ม.1/3',
    description: 'รวบรวมข้อมูลปฐมภูมิ ประมวลผล ประเมินผล นำเสนอข้อมูล และสารสนเทศ ตามวัตถุประสงค์ โดยใช้ซอฟต์แวร์ หรือบริการบนอินเทอร์เน็ตที่หลากหลาย',
    maxScore: 15,
  },
  {
    id: 'ind4',
    orderNo: 4,
    code: 'ว 4.2 ม.1/4',
    description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย ใช้สื่อและแหล่งข้อมูลตามข้อกำหนดและข้อตกลง',
    maxScore: 15,
  },
];

function buildTerm1WednesdaySessions(): Pp5AttendanceSessionInput[] {
  const dates = [
    '2026-05-20',
    '2026-05-27',
    '2026-06-03',
    '2026-06-10',
    '2026-06-17',
    '2026-06-24',
    '2026-07-01',
    '2026-07-08',
    '2026-07-15',
    '2026-07-22',
    '2026-07-29',
    '2026-08-05',
    '2026-08-12',
    '2026-08-19',
    '2026-08-26',
    '2026-09-02',
    '2026-09-09',
    '2026-09-16',
    '2026-09-23',
    '2026-09-30',
  ];
  return dates.map((date) => ({
    date,
    hours: 1,
    marks: Object.fromEntries(M1_STUDENTS_SEED.map((s) => [s.id, 'PRESENT' as const])),
  }));
}

export function createDefaultAcademicDocuments(directorName = ''): AcademicDocumentEntity[] {
  const nowIso = new Date().toISOString();

  const doc1: AcademicDocumentEntity = {
    id: 'doc-pp5-w21201-m1-t1',
    doc_type: 'PP5_SUBJECT',
    title_th: 'ปพ.5 วิทยาการคำนวณ (ว) ม.1/1 ภาค 1/2569',
    school_name: 'โรงเรียนบ้านหาดเค็ด',
    affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year: '2569',
    semester: '1',
    grade_level: 'ม.1',
    room_number: '1',
    subject_code: 'ว21201',
    subject_name: 'วิทยาการคำนวณ (ว)',
    learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
    subject_kind: 'ADDITIONAL',
    credits: 0.5,
    total_hours: 20,
    teacher_name: 'นายปิยะพันธุ์ ขันไร่',
    head_dept_name: '',
    director_name: directorName,
    eval_period_mode: 'SEMESTER',
    rounding_policy: 'NO_ROUND',
    score_ratio: { formative: 60, midterm: 20, final: 20, passIndicatorPct: 50 },
    indicators: COMP_M1_INDICATORS,
    students: M1_STUDENTS_SEED.map((s) => ({ ...s, indicatorScores: { ...s.indicatorScores }, traitsScores: [...s.traitsScores] })),
    attendance_sessions: buildTerm1WednesdaySessions(),
    extra_config: {},
    completion_pct: 100,
    status: 'COMPLETED',
    created_by: 'usr-super-admin',
    created_at: nowIso,
    updated_at: nowIso,
  };

  const doc2: AcademicDocumentEntity = {
    id: 'doc-pp5-w21202-m1-t2',
    doc_type: 'PP5_SUBJECT',
    title_th: 'ปพ.5 วิทยาการคำนวณ (ว) ม.1/1 ภาค 2/2569',
    school_name: 'โรงเรียนบ้านหาดเค็ด',
    affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year: '2569',
    semester: '2',
    grade_level: 'ม.1',
    room_number: '1',
    subject_code: 'ว21202',
    subject_name: 'วิทยาการคำนวณ (ว)',
    learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
    subject_kind: 'ADDITIONAL',
    credits: 0.5,
    total_hours: 20,
    teacher_name: 'นายปิยะพันธุ์ ขันไร่',
    head_dept_name: '',
    director_name: directorName,
    eval_period_mode: 'SEMESTER',
    rounding_policy: 'NO_ROUND',
    score_ratio: { formative: 60, midterm: 20, final: 20, passIndicatorPct: 50 },
    indicators: COMP_M1_INDICATORS,
    students: M1_STUDENTS_SEED.map((s) => ({
      ...s,
      attendedHours: 16,
      indicatorScores: { ...s.indicatorScores },
      traitsScores: [...s.traitsScores],
    })),
    attendance_sessions: [
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
    ].map((date) => ({
      date,
      hours: 1,
      marks: Object.fromEntries(M1_STUDENTS_SEED.map((s) => [s.id, 'PRESENT' as const])),
    })),
    extra_config: {},
    completion_pct: 90,
    status: 'DRAFT',
    created_by: 'usr-super-admin',
    created_at: nowIso,
    updated_at: nowIso,
  };

  const doc3: AcademicDocumentEntity = {
    id: 'doc-pp5-s21101-m1-t1',
    doc_type: 'PP5_SUBJECT',
    title_th: 'ปพ.5 ศิลปะ (ศ) ม.1/1 ภาค 1/2569',
    school_name: 'โรงเรียนบ้านหาดเค็ด',
    affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year: '2569',
    semester: '1',
    grade_level: 'ม.1',
    room_number: '1',
    subject_code: 'ศ21101',
    subject_name: 'ศิลปะ (ศ)',
    learning_area: 'ศิลปะ',
    subject_kind: 'CORE',
    credits: 1.0,
    total_hours: 40,
    teacher_name: 'นายปิยะพันธุ์ ขันไร่',
    head_dept_name: '',
    director_name: directorName,
    eval_period_mode: 'SEMESTER',
    rounding_policy: 'NO_ROUND',
    score_ratio: { formative: 70, midterm: 10, final: 20, passIndicatorPct: 50 },
    indicators: [
      { id: 'art1', orderNo: 1, code: 'ศ 1.1 ม.1/1', description: 'บรรยายความแตกต่างและความคล้ายคลึงกันของงานทัศนศิลป์และสิ่งแวดล้อม', maxScore: 35 },
      { id: 'art2', orderNo: 2, code: 'ศ 1.1 ม.1/2', description: 'สร้างสรรค์งานทัศนศิลป์โดยใช้ทัศนธาตุและหลักการออกแบบ', maxScore: 35 },
    ],
    students: M1_STUDENTS_SEED.map((s) => ({
      ...s,
      attendedHours: 40,
      indicatorScores: { art1: 30, art2: 30 },
      formativeScore: 60,
      midtermScore: 8,
      finalScore: 17,
      traitsScores: [...s.traitsScores],
    })),
    attendance_sessions: [],
    extra_config: {},
    completion_pct: 100,
    status: 'COMPLETED',
    created_by: 'usr-super-admin',
    created_at: nowIso,
    updated_at: nowIso,
  };

  return [doc1, doc2, doc3];
}

export function ensurePp5Defaults(db: PlatformDatabase): void {
  if (!Array.isArray(db.academicDocuments)) {
    if (db.demoDataPurgedAt) {
      db.academicDocuments = [];
    } else {
      const dirName = db.siteSettings?.director_name_th || db.settings?.directorName || '';
      db.academicDocuments = createDefaultAcademicDocuments(dirName);
    }
  }

  // Ensure Section 11 share fields exist on every stored academic document
  for (const doc of db.academicDocuments) {
    if (typeof doc.share_enabled !== 'boolean') doc.share_enabled = false;
    if (!doc.share_default_mode) doc.share_default_mode = 'FULL_PP5';
    if (typeof doc.share_views !== 'number') doc.share_views = 0;
    if (!Array.isArray(doc.share_logs)) doc.share_logs = [];
  }

  // Ensure "ศูนย์เอกสาร ปพ. / อบ. (แยกปีการศึกษา/เทอม)" menu item exists under CLASSROOM pillar
  const nowIso = new Date().toISOString();
  const existingPp5Menu = db.navigationMenus.find(
    (m) => m.id === 'menu-cls-pp5-hub' || m.route_path === '/classroom/pp5-hub'
  );
  if (!existingPp5Menu) {
    db.navigationMenus.push({
      id: 'menu-cls-pp5-hub',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'ศูนย์เอกสาร ปพ. / อบ. (แยกปี/เทอม)',
      title_en: 'OBEC Pp.5 / Ob. Hub by Term',
      slug: 'classroom-pp5-hub',
      route_path: '/classroom/pp5-hub',
      icon_name: 'FileSpreadsheet',
      sort_order: 10,
      is_visible: true,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: { subtitle: 'เลือกปีการศึกษาและภาคเรียนก่อนเข้าใช้งาน แยกเล่ม ปพ.5/อบ.1 ไม่ปนกัน', fields: [] },
      updatedAt: nowIso,
    });
  } else if (existingPp5Menu.title_th === 'ศูนย์เอกสาร ปพ. / อบ. & เช็คชื่อรายสัปดาห์') {
    existingPp5Menu.title_th = 'ศูนย์เอกสาร ปพ. / อบ. (แยกปี/เทอม)';
  }
}
