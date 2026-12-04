import type {
  AcademicSchoolConfigEntity,
  PlatformDatabase,
  SchoolMasterStudentEntity,
  TeacherTimetableSlotEntity,
  TimetableColorKey,
} from '../types/storeTypes.js';

export const SCHOOL_GRADE_LEVELS = [
  'อ.2',
  'อ.3',
  'ป.1',
  'ป.2',
  'ป.3',
  'ป.4',
  'ป.5',
  'ป.6',
  'ม.1',
  'ม.2',
  'ม.3',
] as const;

export const PERIOD_TIME_SLOTS: Record<
  1 | 2 | 3 | 4 | 5 | 6 | 7,
  { start: string; end: string; label: string }
> = {
  1: { start: '08:30', end: '09:30', label: 'คาบที่ 1' },
  2: { start: '09:30', end: '10:30', label: 'คาบที่ 2' },
  3: { start: '10:30', end: '11:30', label: 'คาบที่ 3' },
  4: { start: '12:30', end: '13:30', label: 'คาบที่ 4' },
  5: { start: '13:30', end: '14:30', label: 'คาบที่ 5' },
  6: { start: '14:30', end: '15:30', label: 'คาบที่ 6' },
  7: { start: '15:30', end: '16:15', label: 'คาบที่ 7 (กิจกรรม)' },
};

export function splitThaiFullName(rawFullName: string): {
  prefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  gender: 'M' | 'F';
} {
  let clean = rawFullName.trim().replace(/\s+/g, ' ');
  clean = clean
    .replace(/^ด\.ช\.?\s*/i, 'เด็กชาย')
    .replace(/^ด\.ญ\.?\s*/i, 'เด็กหญิง')
    .replace(/^น\.ส\.?\s*/i, 'นางสาว');

  const prefixes = ['เด็กชาย', 'เด็กหญิง', 'นางสาว', 'นาย', 'นาง'];
  let prefix = 'เด็กชาย';
  let rest = clean;
  for (const p of prefixes) {
    if (clean.startsWith(p)) {
      prefix = p;
      rest = clean.slice(p.length).trim();
      break;
    }
  }
  const parts = rest.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || rest || clean;
  const lastName = parts.slice(1).join(' ');
  const gender: 'M' | 'F' =
    prefix === 'เด็กหญิง' || prefix === 'นางสาว' || prefix === 'นาง' ? 'F' : 'M';
  const fullName = `${prefix}${firstName}${lastName ? ` ${lastName}` : ''}`;
  return { prefix, firstName, lastName, fullName, gender };
}

function makeMasterStudent(
  id: string,
  gradeLevel: string,
  roomNumber: string,
  studentNumber: number,
  studentCode: string,
  fullNameRaw: string,
  guardianName = '',
  guardianPhone = ''
): SchoolMasterStudentEntity {
  const nowIso = new Date().toISOString();
  const parsed = splitThaiFullName(fullNameRaw);
  return {
    id,
    student_code: studentCode,
    prefix: parsed.prefix,
    first_name: parsed.firstName,
    last_name: parsed.lastName,
    full_name: parsed.fullName,
    gender: parsed.gender,
    grade_level: gradeLevel,
    room_number: roomNumber,
    student_number: studentNumber,
    academic_year: '2569',
    status: 'ACTIVE',
    guardian_name: guardianName,
    guardian_phone: guardianPhone,
    note: '',
    created_at: nowIso,
    updated_at: nowIso,
  };
}

export function createDefaultMasterStudents(): SchoolMasterStudentEntity[] {
  // Complete extended-opportunity school roster across ALL 11 grades (อ.2 – ม.3)
  return [
    // ปฐมวัย: อ.2/1 & อ.3/1
    makeMasterStudent('ms-k2-01', 'อ.2', '1', 1, '3401', 'เด็กชายต้นกล้า น่านนคร'),
    makeMasterStudent('ms-k2-02', 'อ.2', '1', 2, '3402', 'เด็กหญิงใบบัว หาดเค็ด'),
    makeMasterStudent('ms-k2-03', 'อ.2', '1', 3, '3403', 'เด็กชายปุณณวิชญ์ ใจใส'),

    makeMasterStudent('ms-k3-01', 'อ.3', '1', 1, '3301', 'เด็กหญิงแก้มใส สุขใจ'),
    makeMasterStudent('ms-k3-02', 'อ.3', '1', 2, '3302', 'เด็กชายภูผา ดอยภูคา'),
    makeMasterStudent('ms-k3-03', 'อ.3', '1', 3, '3303', 'เด็กหญิงน้ำหวาน ศรีน่าน'),

    // ประถมศึกษาตอนต้น: ป.1/1 – ป.3/1
    makeMasterStudent('ms-p1-01', 'ป.1', '1', 1, '3201', 'เด็กชายธนกฤต แสนสุข'),
    makeMasterStudent('ms-p1-02', 'ป.1', '1', 2, '3202', 'เด็กหญิงปภาวรินท์ ชื่นใจ'),
    makeMasterStudent('ms-p1-03', 'ป.1', '1', 3, '3203', 'เด็กชายก้องภพ พงษ์เพชร'),
    makeMasterStudent('ms-p1-04', 'ป.1', '1', 4, '3204', 'เด็กหญิงนลินนิภา แก้วใส'),

    makeMasterStudent('ms-p2-01', 'ป.2', '1', 1, '3101', 'เด็กชายพีรพัฒน์ วงศ์น่าน'),
    makeMasterStudent('ms-p2-02', 'ป.2', '1', 2, '3102', 'เด็กหญิงศิริกัญญา ใจงาม'),
    makeMasterStudent('ms-p2-03', 'ป.2', '1', 3, '3103', 'เด็กชายรัชชานนท์ คำดี'),
    makeMasterStudent('ms-p2-04', 'ป.2', '1', 4, '3104', 'เด็กหญิงอัญชิสา บุญมา'),

    makeMasterStudent('ms-p3-01', 'ป.3', '1', 1, '3001', 'เด็กชายวชิรวิทย์ ทองแท้'),
    makeMasterStudent('ms-p3-02', 'ป.3', '1', 2, '3002', 'เด็กหญิงณัฐณิชา แสงจันทร์'),
    makeMasterStudent('ms-p3-03', 'ป.3', '1', 3, '3003', 'เด็กชายจิรภัทร สุวรรณ'),
    makeMasterStudent('ms-p3-04', 'ป.3', '1', 4, '3004', 'เด็กหญิงแพรวา มณีใส'),

    // ประถมศึกษาตอนปลาย: ป.4/1 – ป.6/1
    makeMasterStudent('ms-p4-01', 'ป.4', '1', 1, '2951', 'เด็กชายณัชพล รักเรียน'),
    makeMasterStudent('ms-p4-02', 'ป.4', '1', 2, '2952', 'เด็กหญิงกัญญาภัค ดวงดี'),
    makeMasterStudent('ms-p4-03', 'ป.4', '1', 3, '2953', 'เด็กชายสิรวิชญ์ ภูมิใจ'),
    makeMasterStudent('ms-p4-04', 'ป.4', '1', 4, '2954', 'เด็กหญิงวริศรา สายธาร'),

    makeMasterStudent('ms-p5-01', 'ป.5', '1', 1, '2901', 'เด็กชายพชรพล เมืองน่าน'),
    makeMasterStudent('ms-p5-02', 'ป.5', '1', 2, '2902', 'เด็กหญิงพิชญาภา อินทร์คำ'),
    makeMasterStudent('ms-p5-03', 'ป.5', '1', 3, '2903', 'เด็กชายธนวัฒน์ หาดสาร'),
    makeMasterStudent('ms-p5-04', 'ป.5', '1', 4, '2904', 'เด็กหญิงชนากานต์ ปันใจ'),

    // ป.6/1 sample class
    makeMasterStudent('ms-p6-01', 'ป.6', '1', 1, '2801', 'เด็กชายกิตติภพ ใจดี'),
    makeMasterStudent('ms-p6-02', 'ป.6', '1', 2, '2802', 'เด็กหญิงพิมพ์ชนก ศรีสุข'),
    makeMasterStudent('ms-p6-03', 'ป.6', '1', 3, '2803', 'เด็กชายณัฐพล วงศ์คำ'),
    makeMasterStudent('ms-p6-04', 'ป.6', '1', 4, '2804', 'เด็กหญิงปวีณา หาดเค็ด'),
    makeMasterStudent('ms-p6-05', 'ป.6', '1', 5, '2805', 'เด็กชายภูริภัทร จันทร์แก้ว'),

    // มัธยมศึกษาตอนต้น: ม.1/1 (รายชื่อจริงตรง ปพ.5 ว21201) – ม.3/1
    makeMasterStudent('ms-m1-01', 'ม.1', '1', 1, '2717', 'เด็กชายธนกร มาอินทร์'),
    makeMasterStudent('ms-m1-02', 'ม.1', '1', 2, '2718', 'เด็กชายวรวิช ใจเดช'),
    makeMasterStudent('ms-m1-03', 'ม.1', '1', 3, '2719', 'เด็กหญิงศรัญรัชย์ โรงคำ'),
    makeMasterStudent('ms-m1-04', 'ม.1', '1', 4, '2727', 'เด็กหญิงนภัสนันท์ หาดสาร'),
    makeMasterStudent('ms-m1-05', 'ม.1', '1', 5, '2749', 'เด็กหญิงอลัลณ์ลลินกร พันธ์เพียร'),
    makeMasterStudent('ms-m1-06', 'ม.1', '1', 6, '2754', 'เด็กชายรัชกร เมฆกิจ'),
    makeMasterStudent('ms-m1-07', 'ม.1', '1', 7, '2755', 'เด็กชายรัชทร เมฆกิจ'),
    makeMasterStudent('ms-m1-08', 'ม.1', '1', 8, '2775', 'เด็กชายธนทัต อาทะ'),
    makeMasterStudent('ms-m1-09', 'ม.1', '1', 9, '2787', 'เด็กหญิงกัญญรัตน์ ดำจ่า'),
    makeMasterStudent('ms-m1-10', 'ม.1', '1', 10, '2789', 'เด็กหญิงมีนา ศาสตร์กระจ่าง'),

    // ม.2/1 sample class
    makeMasterStudent('ms-m2-01', 'ม.2', '1', 1, '2601', 'เด็กชายปฏิภาณ สายใจ'),
    makeMasterStudent('ms-m2-02', 'ม.2', '1', 2, '2602', 'เด็กหญิงณิชกานต์ นันทะ'),
    makeMasterStudent('ms-m2-03', 'ม.2', '1', 3, '2603', 'เด็กชายศิวกร เมืองจัง'),
    makeMasterStudent('ms-m2-04', 'ม.2', '1', 4, '2604', 'เด็กหญิงสุพิชญา ภูเพียง'),

    // ม.3/1 sample class
    makeMasterStudent('ms-m3-01', 'ม.3', '1', 1, '2501', 'เด็กชายธีรภัทร ขันเงิน'),
    makeMasterStudent('ms-m3-02', 'ม.3', '1', 2, '2502', 'เด็กหญิงกานต์ธิดา มณีรัตน์'),
    makeMasterStudent('ms-m3-03', 'ม.3', '1', 3, '2503', 'เด็กชายอภิวัฒน์ ปัญญา'),
    makeMasterStudent('ms-m3-04', 'ม.3', '1', 4, '2504', 'เด็กหญิงชลธิชา ทองดี'),
  ];
}

function makeSlot(
  id: string,
  day: 1 | 2 | 3 | 4 | 5,
  period: 1 | 2 | 3 | 4 | 5 | 6 | 7,
  subjectCode: string,
  subjectName: string,
  learningArea: string,
  gradeLevel: string,
  roomNumber: string,
  classroomLocation: string,
  colorKey: TimetableColorKey,
  linkedDocId: string | null = null,
  teacherUserId = 'usr-super-admin'
): TeacherTimetableSlotEntity {
  const nowIso = new Date().toISOString();
  const times = PERIOD_TIME_SLOTS[period];
  return {
    id,
    teacher_user_id: teacherUserId,
    academic_year: '2569',
    semester: '1',
    day_of_week: day,
    period_no: period,
    start_time: times.start,
    end_time: times.end,
    subject_code: subjectCode,
    subject_name: subjectName,
    learning_area: learningArea,
    grade_level: gradeLevel,
    room_number: roomNumber,
    classroom_location: classroomLocation,
    color_key: colorKey,
    linked_academic_doc_id: linkedDocId,
    note: '',
    created_at: nowIso,
    updated_at: nowIso,
  };
}

export function createDefaultTimetableSlots(): TeacherTimetableSlotEntity[] {
  return [
    makeSlot(
      'tt-mon-p2',
      1,
      2,
      'ว16101',
      'วิทยาการคำนวณ ป.6',
      'วิทยาศาสตร์และเทคโนโลยี',
      'ป.6',
      '1',
      'ห้องคอมพิวเตอร์',
      'emerald'
    ),
    makeSlot(
      'tt-mon-p4',
      1,
      4,
      'ศ21101',
      'ศิลปะ (ศ)',
      'ศิลปะ',
      'ม.1',
      '1',
      'ห้องศิลปะ',
      'orange',
      'doc-pp5-s21101-m1-t1'
    ),
    makeSlot(
      'tt-tue-p1',
      2,
      1,
      'ว22201',
      'วิทยาการคำนวณ ม.2',
      'วิทยาศาสตร์และเทคโนโลยี',
      'ม.2',
      '1',
      'ห้องคอมพิวเตอร์',
      'teal'
    ),
    makeSlot(
      'tt-tue-p5',
      2,
      5,
      'ก21901',
      'แนะแนว / โฮมรูม',
      'กิจกรรมพัฒนาผู้เรียน',
      'ม.1',
      '1',
      'ห้อง ม.1/1',
      'indigo'
    ),
    makeSlot(
      'tt-wed-p2',
      3,
      2,
      'ว21201',
      'วิทยาการคำนวณ (ว)',
      'วิทยาศาสตร์และเทคโนโลยี',
      'ม.1',
      '1',
      'ห้องคอมพิวเตอร์',
      'emerald',
      'doc-pp5-w21201-m1-t1'
    ),
    makeSlot(
      'tt-wed-p6',
      3,
      6,
      'ก21902',
      'ลูกเสือ-เนตรนารี',
      'กิจกรรมพัฒนาผู้เรียน',
      'ม.1',
      '1',
      'ลานกิจกรรมโรงเรียน',
      'amber'
    ),
    makeSlot(
      'tt-thu-p3',
      4,
      3,
      'ว23201',
      'วิทยาการคำนวณ & AI ม.3',
      'วิทยาศาสตร์และเทคโนโลยี',
      'ม.3',
      '1',
      'ห้องคอมพิวเตอร์',
      'violet'
    ),
    makeSlot(
      'tt-thu-p4',
      4,
      4,
      'ศ21101',
      'ศิลปะ (ศ)',
      'ศิลปะ',
      'ม.1',
      '1',
      'ห้องศิลปะ',
      'orange',
      'doc-pp5-s21101-m1-t1'
    ),
    makeSlot(
      'tt-fri-p2',
      5,
      2,
      'ง21101',
      'การงานอาชีพ & โครงงานน้องลิ้นจี่',
      'การงานอาชีพ',
      'ม.1',
      '1',
      'ห้องนวัตกรรมน้องลิ้นจี่',
      'rose'
    ),
    makeSlot(
      'tt-fri-p6',
      5,
      6,
      'ก21903',
      'ชุมนุมคอมพิวเตอร์และหุ่นยนต์',
      'กิจกรรมพัฒนาผู้เรียน',
      'ม.1',
      '1',
      'ห้องคอมพิวเตอร์',
      'sky'
    ),
  ];
}

export function createDefaultAcademicSchoolConfig(
  directorName = ''
): AcademicSchoolConfigEntity {
  return {
    school_name: 'โรงเรียนบ้านหาดเค็ด',
    affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year: '2569',
    semester: '1',
    registrar_name: '',
    academic_head_name: '',
    director_name: directorName,
    allow_teacher_self_signup: true,
    signup_invite_code: 'HADKET2569',
    default_report_font: 'TH SarabunPSK',
    default_report_font_size_pt: 16,
    updated_at: new Date().toISOString(),
  };
}

export function ensureTimetableRosterDefaults(db: PlatformDatabase): void {
  const defaults = createDefaultMasterStudents();
  if (!Array.isArray(db.schoolMasterStudents) || db.schoolMasterStudents.length === 0) {
    db.schoolMasterStudents = defaults;
  } else {
    // Ensure every grade อ.2 – ม.3 has starter students without overwriting existing grades
    const existingGrades = new Set(db.schoolMasterStudents.map((s) => s.grade_level));
    const missing = defaults.filter((s) => !existingGrades.has(s.grade_level));
    if (missing.length > 0) {
      db.schoolMasterStudents = [...db.schoolMasterStudents, ...missing];
    }
  }
  if (!Array.isArray(db.teacherTimetableSlots)) {
    db.teacherTimetableSlots = createDefaultTimetableSlots();
  }
  if (!db.academicSchoolConfig) {
    const dirName = db.siteSettings?.director_name_th || db.settings?.directorName || '';
    db.academicSchoolConfig = createDefaultAcademicSchoolConfig(dirName);
  }

  // Ensure navigation menu item for "ตารางสอนสีสัน & ฐานข้อมูลนักเรียน" under CLASSROOM pillar
  const nowIso = new Date().toISOString();
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-cls-timetable' || m.route_path === '/classroom/timetable'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-cls-timetable',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'ตารางสอนสีสัน & ฐานข้อมูลนักเรียน',
      title_en: 'Teacher Timetable & Master Roster',
      slug: 'classroom-timetable',
      route_path: '/classroom/timetable',
      icon_name: 'CalendarDays',
      sort_order: 5,
      is_visible: true,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle: 'ตารางสอนครู, เช็คชื่อรายวัน/ย้อนหลัง, ฐานข้อมูลนักเรียนทั้งโรงเรียน & ตั้งค่าระบบครู',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }
}
