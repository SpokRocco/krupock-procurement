import type {
  ClassHomeroomAssignmentEntity,
  PlatformDatabase,
  SchoolMasterStudentEntity,
  SchoolMasterTeacherEntity,
  SchoolTermRosterSnapshotEntity,
} from '../types/storeTypes.js';
import { SCHOOL_GRADE_LEVELS, splitThaiFullName } from './timetableRosterDefaults.js';

type RawStudentTuple = [
  grade: string,
  num: number,
  code: string,
  fullName: string,
  nationalId: string,
  birthDateTh: string,
  address?: string,
  phone?: string,
  fixedId?: string
];

function formatNationalId(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('-')) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 13) {
    return `${digits[0]}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits[12]}`;
  }
  return trimmed;
}

/**
 * 100% AUTHENTIC OFFICIAL MASTER ROSTER — BAN HAT KHET SCHOOL (โรงเรียนบ้านหาดเค็ด)
 * Term 2 / Academic Year 2569 (ภาคเรียนที่ 2 ปีการศึกษา 2569)
 * Total: 74 students | Male: 41 | Female: 33
 * - อนุบาล 3 (อ.3): 8 คน (ชาย 4 / หญิง 4)
 * - ประถมศึกษา (ป.1–ป.6): 42 คน (ชาย 23 / หญิง 19)
 * - มัธยมศึกษาตอนต้น (ม.1–ม.3): 24 คน (ชาย 14 / หญิง 10)
 */
const AUTHENTIC_74_STUDENTS_2569_T2: RawStudentTuple[] = [
  // ===== อนุบาล 3 (8 คน) =====
  ['อ.3', 1, '2800', 'เด็กชายธนิสร ไชยวงค์', '1-5599-00791-63-4', '13 ตุลาคม 2563'],
  ['อ.3', 2, '2801', 'เด็กชายภาสกร บุญเป็ง', '1-5599-00783-77-1', '28 พฤษภาคม 2563'],
  ['อ.3', 3, '2802', 'เด็กชายบรรณวิชญ์ พูลผล', '1-5599-00799-70-8', '1 เมษายน 2564'],
  ['อ.3', 4, '2803', 'เด็กหญิงณัชชาภรณ์ พันธวงค์', '1-5599-00800-39-1', '20 เมษายน 2564'],
  ['อ.3', 5, '2804', 'เด็กหญิงณัฐธิดา เมฆกิจ', '1-1007-04890-38-8', '16 กรกฎาคม 2563'],
  ['อ.3', 6, '2805', 'เด็กหญิงปาณิดา หนูพิชิต', '1-9287-00060-43-7', '30 พฤศจิกายน 2563'],
  ['อ.3', 7, '2806', 'เด็กหญิงวณิชนันท์ วงค์ตาล', '1-5599-00801-27-3', '11 พฤษภาคม 2564'],
  ['อ.3', 8, '2808', 'เด็กชายกาสาวพัสตร์ ผัดผล', '1-5099-67440-85-0', '20 กันยายน 2563'],

  // ===== ประถมศึกษาปีที่ 1 (7 คน) =====
  ['ป.1', 1, '2790', 'เด็กชายโชติช่วง เตชะพิมพ์', '1-5599-00774-00-4', '29 พฤศจิกายน 2562'],
  ['ป.1', 2, '2791', 'เด็กชายเตชินท์ ใจเดช', '1-5599-00776-92-9', '21 มกราคม 2563'],
  ['ป.1', 3, '2792', 'เด็กหญิงบุญณิกา สระทองลอย', '1-5599-00765-96-0', '4 กรกฎาคม 2562'],
  ['ป.1', 4, '2793', 'เด็กหญิงเฟื่องรดา ตามล', '1-5599-00780-77-2', '2 เมษายน 2563'],
  ['ป.1', 5, '2794', 'เด็กหญิงรินรดา ตั๋นยา', '1-5599-00763-94-1', '25 พฤษภาคม 2562'],
  ['ป.1', 6, '2795', 'เด็กหญิงสุภัทริดา จันทิยศ', '1-5599-00768-12-8', '14 สิงหาคม 2562'],
  ['ป.1', 7, '2799', 'เด็กหญิงญานิศา วรสิทธิ์', '1-1299-02659-29-0', '21 กันยายน 2562'],

  // ===== ประถมศึกษาปีที่ 2 (7 คน) =====
  ['ป.2', 1, '2767', 'เด็กชายณัฐพงษ์ ใจมงคล', '1-5599-00735-71-8', '26 พฤศจิกายน 2560'],
  ['ป.2', 2, '2779', 'เด็กชายชิณกร แซโง้ว', '1-5599-00746-06-0', '18 มิถุนายน 2561'],
  ['ป.2', 3, '2780', 'เด็กชายณปภัทร มีบุญ', '1-2090-01132-77-1', '10 เมษายน 2562'],
  ['ป.2', 4, '2781', 'เด็กชายปิยะวุฒิ เรืองสวัสดิ์', '1-1042-01147-18-2', '20 พฤศจิกายน 2561'],
  ['ป.2', 5, '2782', 'เด็กหญิงภูริดา ทำใส', '00-5595-100049-1', '14 สิงหาคม 2561'],
  ['ป.2', 6, '2783', 'เด็กหญิงเมริษา จูงใจ', '1-5599-00761-77-8', '14 เมษายน 2562'],
  ['ป.2', 7, '2796', 'เด็กชายโพธิพงศ์ ผัดผล', '1-7399-02943-46-4', '10 พฤษภาคม 2562'],

  // ===== ประถมศึกษาปีที่ 3 (7 คน · ครบที่อยู่ + เบอร์โทร) =====
  ['ป.3', 1, '2766', 'เด็กชายจิรวัฒน์ แสนดวงแก้ว', '1-5599-00738-17-2', '9 มกราคม 2561', '109 หมู่ที่ 1 ต.เมืองจัง อ.ภูเพียง จ.น่าน', '0824524303'],
  ['ป.3', 2, '2768', 'เด็กชายภูดิศ คนสูง', '1-5599-00736-32-3', '8 ธันวาคม 2560', '143 หมู่ที่ 9 ต.เมืองจัง อ.ภูเพียง จ.น่าน', '0637295965'],
  ['ป.3', 3, '2769', 'เด็กชายภูสิทธิ ผัดผล', '1-1103-01666-85-4', '30 มีนาคม 2561', '46 หมู่ที่ 9 ต.เมืองจัง อ.ภูเพียง จ.น่าน', '0925646086'],
  ['ป.3', 4, '2770', 'เด็กชายอธิปพล สมณะช้างเผือก', '1-5599-00726-45-0', '15 มิถุนายน 2560', '35 หมู่ที่ 3 ต.เมืองจัง อ.ภูเพียง จ.น่าน', '0622478547'],
  ['ป.3', 5, '2771', 'เด็กหญิงกันยรัตน์ เพชรดิน', '1-2108-00045-07-2', '18 ธันวาคม 2560', '31 หมู่ที่ 7 ต.เมืองจัง อ.ภูเพียง จ.น่าน', '0638341746'],
  ['ป.3', 6, '2772', 'เด็กหญิงณัฐธิดา อินทะรังษี', '1-5599-00742-36-6', '28 มีนาคม 2561', '175 หมู่ที่ 9 ต.เมืองจัง อ.ภูเพียง จ.น่าน', '0647731534'],
  ['ป.3', 7, '2784', 'เด็กชายธเนศพล แสนดวงแก้ว', '1-5599-00738-56-3', '16 มกราคม 2561', '133 หมู่ที่ 4 ต.เมืองจัง อ.ภูเพียง จ.น่าน', '0838130505'],

  // ===== ประถมศึกษาปีที่ 4 (7 คน · เชื่อมรหัส ID ms-p4-01..07 ให้ตรงยอดออมจริง ธ.ค. 69) =====
  ['ป.4', 1, '2743', 'เด็กชายปกรกรรณ์ กาฬภักดี', '1-5599-00693-73-0', '20 ตุลาคม 2558', '', '', 'ms-p4-01'],
  ['ป.4', 2, '2760', 'เด็กหญิงทิพรดา เรืองสวัสดิ์', '1-2009-01806-09-5', '30 พฤศจิกายน 2558', '', '', 'ms-p4-02'],
  ['ป.4', 3, '2761', 'เด็กหญิงภัทรลภา พันธวงค์', '1-2410-00112-24-8', '1 กรกฎาคม 2559', '', '', 'ms-p4-03'],
  ['ป.4', 4, '2765', 'เด็กชายปรวัฒน์ เหล่าวงค์ศรี', '1-5599-00721-93-8', '22 มีนาคม 2560', '', '', 'ms-p4-04'],
  ['ป.4', 5, '2774', 'เด็กหญิงณิชกานต์ กันฟัน', '1-5599-00712-58-1', '2 ตุลาคม 2559', '', '', 'ms-p4-05'],
  ['ป.4', 6, '2785', 'เด็กหญิงกันต์กมล หาดทะนะ', '1-1022-00464-23-9', '26 เมษายน 2560', '', '', 'ms-p4-06'],
  ['ป.4', 7, '2759', 'เด็กหญิงขวัญจิรา ผัดผล', '1-5599-00709-93-8', '18 สิงหาคม 2559', '', '', 'ms-p4-07'],

  // ===== ประถมศึกษาปีที่ 5 (7 คน) =====
  ['ป.5', 1, '2741', 'เด็กชายวงศธร สุริยศ', '1-5599-00687-67-5', '5 กรกฎาคม 2558'],
  ['ป.5', 2, '2742', 'เด็กชายจิตติพัฒน์ สุทำแปง', '1-5599-00690-16-1', '18 สิงหาคม 2558'],
  ['ป.5', 3, '2744', 'เด็กชายธนิสรณ์ ชาวชัยนาท', '1-7098-00695-51-8', '17 พฤศจิกายน 2558'],
  ['ป.5', 4, '2746', 'เด็กหญิงกุลภรณ์ วิไชยยา', '1-1199-02864-24-1', '2 กรกฎาคม 2558'],
  ['ป.5', 5, '2762', 'เด็กหญิงชรัญญา ใจมงคล', '1-5599-00685-12-5', '17 พฤษภาคม 2558'],
  ['ป.5', 6, '2798', 'เด็กหญิงนฤตยา หนูพิชิต', '1-9287-00051-07-1', '1 สิงหาคม 2558'],
  ['ป.5', 7, '2807', 'เด็กชายวัชรพงษ์ แสนก๋า', '1-5599-00689-19-8', '1 สิงหาคม 2558'],

  // ===== ประถมศึกษาปีที่ 6 (7 คน) =====
  ['ป.6', 1, '2730', 'เด็กชายณภัทร ก๋าวี', '1559900666767', '6 กรกฎาคม 2557'],
  ['ป.6', 2, '2731', 'เด็กชายธนกฤต ไชยวงค์', '1559900668492', '4 กรกฎาคม 2557'],
  ['ป.6', 3, '2732', 'เด็กชายชัชวาล เตชะพิมพ์', '1103704991217', '10 มิถุนายน 2557'],
  ['ป.6', 4, '2733', 'เด็กชายวิชยุตม์ กันฟัน', '1559900674786', '29 ตุลาคม 2557'],
  ['ป.6', 5, '2736', 'เด็กหญิงณัฐนิชา กองเปง', '1559900668352', '2 กรกฎาคม 2557'],
  ['ป.6', 6, '2737', 'เด็กหญิงณฐปภา มีบุญ', '1209000829000', '13 ตุลาคม 2557'],
  ['ป.6', 7, '2786', 'เด็กชายชัยนันทน์ หาดทะนะ', '1-7498-00630-48-3', '13 ตุลาคม 2557'],

  // ===== มัธยมศึกษาปีที่ 1 (10 คน) =====
  ['ม.1', 1, '2717', 'เด็กชายธนกร มาอินทร์', '1-5599-00638-64-0', '8 มกราคม 2556'],
  ['ม.1', 2, '2718', 'เด็กชายวรวิช ใจเดช', '1-5599-00641-75-6', '28 มีนาคม 2556'],
  ['ม.1', 3, '2719', 'เด็กหญิงศรัญรัชย์ โรงคำ', '1-5599-00652-42-1', '30 กันยายน 2556'],
  ['ม.1', 4, '2727', 'เด็กหญิงนภัสนันท์ หาดสาร', '1-5599-00658-04-7', '1 มกราคม 2557'],
  ['ม.1', 5, '2749', 'เด็กหญิงอลัลณ์ลลินกร พันธ์เพียร', '1-3593-00022-95-0', '9 กรกฎาคม 2556'],
  ['ม.1', 6, '2754', 'เด็กชายรัชกร เมฆกิจ', '1-1008-01753-93-4', '12 กันยายน 2556'],
  ['ม.1', 7, '2755', 'เด็กชายรัชทร เมฆกิจ', '1-1008-01753-94-2', '12 กันยายน 2556'],
  ['ม.1', 8, '2775', 'เด็กชายธนทัต อาทะ', '1-5599-00664-66-7', '27 เมษายน 2557'],
  ['ม.1', 9, '2787', 'เด็กหญิงกัญญรัตน์ ดำจ่า', '1-9399-00867-11-4', '3 มิถุนายน 2556'],
  ['ม.1', 10, '2789', 'เด็กหญิงมีนา ศาสตร์กระจ่าง', '1-1187-00263-30-1', '21 มีนาคม 2557'],

  // ===== มัธยมศึกษาปีที่ 2 (6 คน) =====
  ['ม.2', 1, '2704', 'เด็กชายสิทธินนท์ วรรณหงษ์', '1559900617031', '13 มกราคม 2555'],
  ['ม.2', 2, '2705', 'เด็กชายศักดิธัช เขียวสุวรรณ์', '1559900618894', '17 กุมภาพันธ์ 2555'],
  ['ม.2', 3, '2706', 'เด็กชายอาวุธ นันตาเสน', '1559900621062', '28 มีนาคม 2555'],
  ['ม.2', 4, '2708', 'เด็กชายตันติกร ขัติยะ', '1559900625408', '23 มิถุนายน 2555'],
  ['ม.2', 5, '2709', 'เด็กชายพีรวิชญ์ นะริน', '1559900625866', '1 กรกฎาคม 2555'],
  ['ม.2', 6, '2711', 'เด็กชายวิศรุต บัวผัน', '1559900636256', '18 ธันวาคม 2555'],

  // ===== มัธยมศึกษาปีที่ 3 (8 คน) =====
  ['ม.3', 1, '2693', 'เด็กชายอานนท์ ไชยมงคล', '1509966833807', '4 เมษายน 2554'],
  ['ม.3', 2, '2694', 'เด็กชายนพรัตน์ หาดสาร', '1559900610125', '17 กันยายน 2554'],
  ['ม.3', 3, '2696', 'เด็กชายฐิติพล ไทยมูล', '1209000633563', '22 ธันวาคม 2554'],
  ['ม.3', 4, '2697', 'เด็กหญิงพิชชาอร มังคละ', '1559900601177', '29 มีนาคม 2554'],
  ['ม.3', 5, '2698', 'เด็กหญิงวาริสา ศรีภูธร', '1559900606594', '13 กรกฎาคม 2554'],
  ['ม.3', 6, '2701', 'เด็กหญิงธัญลักษณ์ หล้ารินทร์', '1559900613566', '16 พฤศจิกายน 2554'],
  ['ม.3', 7, '2722', 'เด็กหญิงสิริพร ผัดผล', '1260401232332', '17 สิงหาคม 2554'],
  ['ม.3', 8, '2699', 'เด็กหญิงสุดาพร กันฟัน', '1559900608678', '24 สิงหาคม 2554'],
];

export const NEXT_GRADE_MAP: Record<string, string | 'GRADUATED'> = {
  'อ.3': 'ป.1',
  'ป.1': 'ป.2',
  'ป.2': 'ป.3',
  'ป.3': 'ป.4',
  'ป.4': 'ป.5',
  'ป.5': 'ป.6',
  'ป.6': 'ม.1',
  'ม.1': 'ม.2',
  'ม.2': 'ม.3',
  'ม.3': 'GRADUATED',
};

export function buildAuthentic74Students(nowIso: string): SchoolMasterStudentEntity[] {
  return AUTHENTIC_74_STUDENTS_2569_T2.map(
    ([grade, num, code, rawName, rawNid, birthDateTh, address = '', phone = '', fixedId]) => {
      const parsed = splitThaiFullName(rawName);
      return {
        id: fixedId || `hk-stu-${code}`,
        student_code: code,
        national_id: formatNationalId(rawNid),
        prefix: parsed.prefix,
        first_name: parsed.firstName,
        last_name: parsed.lastName,
        full_name: parsed.fullName,
        gender: parsed.gender,
        birth_date_th: birthDateTh.trim().replace(/\s+/g, ' '),
        grade_level: grade,
        room_number: '1',
        student_number: num,
        academic_year: '2569',
        semester: '2',
        term_key: '2569-2',
        address: address.trim(),
        phone: phone.trim(),
        guardian_name: '',
        guardian_phone: phone.trim(),
        status: 'ACTIVE',
        note: 'ทะเบียนนักเรียนจริง ภาคเรียนที่ 2/2569 ร.ร.บ้านหาดเค็ด',
        created_at: nowIso,
        updated_at: nowIso,
      };
    }
  );
}

/**
 * Synchronize `classHomeroomAssignments` (used by Savings A4 PDF, Milk, Attendance, Pp.5)
 * whenever `schoolMasterTeachers` changes so there is a single source of truth.
 */
export function syncHomeroomAssignmentsFromTeachers(db: PlatformDatabase): void {
  const nowIso = new Date().toISOString();
  const activeTeachers = (db.schoolMasterTeachers || []).filter((t) => t.status === 'ACTIVE');
  const existingMap = new Map<string, ClassHomeroomAssignmentEntity>();
  for (const a of db.classHomeroomAssignments || []) {
    if (a.grade_level === 'อ.2') continue;
    existingMap.set(`${a.grade_level}__${a.room_number}`, a);
  }

  const nextList: ClassHomeroomAssignmentEntity[] = (SCHOOL_GRADE_LEVELS as readonly string[]).map(
    (g) => {
      const matched = activeTeachers.filter((t) => t.assigned_grades.includes(g));
      if (matched.length > 0) {
        return {
          grade_level: g,
          room_number: '1',
          teachers: matched.map((t, idx) => ({
            id: t.id,
            fullName: t.full_name,
            position: t.position || (idx === 0 ? 'ครูประจำชั้น' : 'ครูประจำชั้นร่วม'),
            isPrimary: idx === 0,
            userId: t.linked_user_id,
            photo_url: t.photo_url || '',
          })),
          updated_at: nowIso,
        };
      }
      const prev = existingMap.get(`${g}__1`);
      if (prev && prev.teachers.some((t) => t.fullName.trim())) {
        return prev;
      }
      return {
        grade_level: g,
        room_number: '1',
        teachers: [
          {
            id: `hrt-${g}-1`,
            fullName: '',
            position: 'ครูประจำชั้น',
            isPrimary: true,
          },
        ],
        updated_at: nowIso,
      };
    }
  );

  db.classHomeroomAssignments = nextList;
}

export function ensureMasterDirectoryDefaults(db: PlatformDatabase): boolean {
  let changed = false;
  const nowIso = new Date().toISOString();

  // 1. Sidebar menu item under "งานธุรการชั้นเรียน & วิชาการ"
  const hasMenu = (db.navigationMenus || []).some(
    (m) => m.id === 'menu-cls-master-dir' || m.route_path === '/classroom/master-directory'
  );
  if (!hasMenu && Array.isArray(db.navigationMenus)) {
    db.navigationMenus.push({
      id: 'menu-cls-master-dir',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'ฐานข้อมูลครู & นักเรียน (อ.3–ม.3)',
      title_en: 'Central Master Directory & Promotion',
      slug: 'classroom-master-directory',
      route_path: '/classroom/master-directory',
      icon_name: 'Database',
      sort_order: 9.5,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      config_json: null,
      updatedAt: nowIso,
    });
    changed = true;
  }

  // Also ensure sidebar menu item for Student ID Card Maker under CLASSROOM pillar
  const hasIdCardMenu = (db.navigationMenus || []).some(
    (m) => m.id === 'menu-cls-id-cards' || m.route_path === '/classroom/student-id-cards'
  );
  if (!hasIdCardMenu && Array.isArray(db.navigationMenus)) {
    db.navigationMenus.push({
      id: 'menu-cls-id-cards',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'ทำบัตรประจำตัวนักเรียน (โครงการ)',
      title_en: 'Student ID Card Maker & Print',
      slug: 'classroom-student-id-cards',
      route_path: '/classroom/student-id-cards',
      icon_name: 'CreditCard',
      sort_order: 17,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      config_json: null,
      updatedAt: nowIso,
    });
    changed = true;
  }

  // 2. Sync all 74 authentic Ban Hat Khet students (Term 2/2569, อ.3–ม.3) once idempotently
  if (!db.masterStudents2569T2Synced) {
    const authentic74 = buildAuthentic74Students(nowIso);
    db.schoolMasterStudents = authentic74;
    db.activeTermKey = '2569-2';

    const maleCount = authentic74.filter((s) => s.gender === 'M').length;
    const femaleCount = authentic74.filter((s) => s.gender === 'F').length;

    const termSnap: SchoolTermRosterSnapshotEntity = {
      term_key: '2569-2',
      academic_year: '2569',
      semester: '2',
      label_th: 'ภาคเรียนที่ 2 ปีการศึกษา 2569',
      transition_type: 'INITIAL',
      total_students: authentic74.length,
      male_count: maleCount,
      female_count: femaleCount,
      students: authentic74,
      is_active: true,
      created_by: 'นายปิยะพันธุ์ ขันไร่',
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.schoolTermRosterSnapshots = [termSnap];

    // Remove legacy mock savings/milk/growth rows belonging to deleted อ.2 or old mock student IDs
    const validIds = new Set(authentic74.map((s) => s.id));
    if (Array.isArray(db.studentSavingEntries)) {
      db.studentSavingEntries = db.studentSavingEntries.filter((e) => validIds.has(e.student_id));
    }
    if (Array.isArray(db.dailyMilkLogs)) {
      db.dailyMilkLogs = db.dailyMilkLogs.filter((e) => e.grade_level !== 'อ.2');
    }
    if (Array.isArray(db.monthlyGrowthRecords)) {
      db.monthlyGrowthRecords = db.monthlyGrowthRecords.filter((e) => validIds.has(e.student_id));
    }
    if (Array.isArray(db.classHomeroomAssignments)) {
      db.classHomeroomAssignments = db.classHomeroomAssignments.filter((a) => a.grade_level !== 'อ.2');
    }

    db.masterStudents2569T2Synced = true;
    changed = true;
  }

  // Always purge legacy mock อ.2 starter rows if previously persisted (school runs อ.3–ม.3 only)
  if (Array.isArray(db.schoolMasterStudents)) {
    const before = db.schoolMasterStudents.length;
    db.schoolMasterStudents = db.schoolMasterStudents.filter(
      (s) => s.grade_level !== 'อ.2' && !s.id.startsWith('ms-k2-')
    );
    if (db.schoolMasterStudents.length !== before) changed = true;
  }

  // 3. Seed central Master Teachers table (Required: full_name + assigned_grades; Optional: phone/email/line_id/etc.)
  if (!Array.isArray(db.schoolMasterTeachers) || db.schoolMasterTeachers.length === 0) {
    const seedTeachers: SchoolMasterTeacherEntity[] = [
      {
        id: 'tchr-piyaphan',
        prefix: 'นาย',
        first_name: 'ปิยะพันธุ์',
        last_name: 'ขันไร่',
        full_name: 'นายปิยะพันธุ์ ขันไร่',
        assigned_grades: ['ม.3'],
        role_mode: 'SUPER_ADMIN',
        position: 'ครูประจำชั้น / ผู้ดูแลระบบสูงสุด',
        subject_group: 'วิทยาศาสตร์และเทคโนโลยี',
        phone: '',
        email: 'admin@hadket.ac.th',
        line_id: '',
        employee_code: '',
        note: 'Super Admin เข้าถึงและจัดการข้อมูลได้ครบทั้งโรงเรียน (อ.3–ม.3)',
        linked_user_id: 'usr-super-admin',
        status: 'ACTIVE',
        created_at: nowIso,
        updated_at: nowIso,
      },
    ];
    db.schoolMasterTeachers = seedTeachers;
    syncHomeroomAssignmentsFromTeachers(db);
    changed = true;
  }

  return changed;
}
