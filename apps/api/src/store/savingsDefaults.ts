import type {
  ClassHomeroomAssignmentEntity,
  PlatformDatabase,
  StudentSavingEntryEntity,
} from '../types/storeTypes.js';
import { SCHOOL_GRADE_LEVELS } from './timetableRosterDefaults.js';

/**
 * 7 Authentic Grade ป.4 students & December 2569 handwritten daily savings
 * extracted verbatim from Ban Hat Khet School's physical ledger book ("แบบบันทึกการออมทรัพย์ ป.4 ธันวาคม 2569")
 */
const AUTHENTIC_P4_STUDENTS: Array<{
  id: string;
  num: number;
  code: string;
  fullName: string;
  decDeposits: Record<string, number>;
  novDeposits: Record<string, number>;
}> = [
  {
    id: 'ms-p4-01',
    num: 1,
    code: '2951',
    fullName: 'เด็กชายปกรกรรณ์ กาฬภักดี',
    decDeposits: { '2026-12-02': 5, '2026-12-03': 5 },
    novDeposits: { '2026-11-18': 5, '2026-11-20': 10, '2026-11-25': 5 },
  },
  {
    id: 'ms-p4-02',
    num: 2,
    code: '2952',
    fullName: 'เด็กหญิงทิพรดา เรืองสวัสดิ์',
    decDeposits: { '2026-12-02': 10, '2026-12-03': 5 },
    novDeposits: { '2026-11-18': 10, '2026-11-20': 5, '2026-11-25': 10, '2026-11-27': 5 },
  },
  {
    id: 'ms-p4-03',
    num: 3,
    code: '2953',
    fullName: 'เด็กหญิงภัทรลภา พันธวงศ์',
    decDeposits: { '2026-12-02': 10, '2026-12-04': 5 },
    novDeposits: { '2026-11-18': 10, '2026-11-24': 10, '2026-11-27': 5 },
  },
  {
    id: 'ms-p4-04',
    num: 4,
    code: '2954',
    fullName: 'เด็กชายปรวัฒน์ เหล่าวงค์ศรี',
    decDeposits: {}, // ขาดฝากในเดือน ธ.ค. 2569 (ตรงสมุดจริง -> Financial Audit แจ้งเตือนทันที)
    novDeposits: { '2026-11-18': 5, '2026-11-24': 5 },
  },
  {
    id: 'ms-p4-05',
    num: 5,
    code: '2955',
    fullName: 'เด็กหญิงณิชกานต์ กันพิน',
    decDeposits: { '2026-12-03': 10 },
    novDeposits: { '2026-11-16': 10, '2026-11-20': 10, '2026-11-25': 10 },
  },
  {
    id: 'ms-p4-06',
    num: 6,
    code: '2956',
    fullName: 'เด็กหญิงกันต์กมล หาดทะนะ',
    decDeposits: { '2026-12-02': 5, '2026-12-03': 5, '2026-12-04': 5 },
    novDeposits: { '2026-11-16': 5, '2026-11-18': 5, '2026-11-20': 5, '2026-11-25': 5, '2026-11-27': 5 },
  },
  {
    id: 'ms-p4-07',
    num: 7,
    code: '2957',
    fullName: 'เด็กหญิงขวัญจิรา ผัดผล',
    decDeposits: { '2026-12-02': 30, '2026-12-03': 10 }, // ฝากวันเดียว 30 บาท (สูงผิดปกติเทียบค่าเฉลี่ยห้อง ~8.8 บาท!)
    novDeposits: { '2026-11-18': 10, '2026-11-25': 10 },
  },
];

export function ensureSavingsDefaults(db: PlatformDatabase): boolean {
  let changed = false;
  const nowIso = new Date().toISOString();

  // 1. Sidebar menu item under "งานธุรการชั้นเรียน & วิชาการ"
  const hasMenu = db.navigationMenus.some(
    (m) => m.id === 'menu-cls-savings' || m.route_path === '/classroom/savings'
  );
  if (!hasMenu) {
    db.navigationMenus.push({
      id: 'menu-cls-savings',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'บันทึกการออมเงินนักเรียน (A4)',
      title_en: 'Student Daily Savings & School Bank',
      slug: 'classroom-savings',
      route_path: '/classroom/savings',
      icon_name: 'PiggyBank',
      sort_order: 16,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      config_json: null,
      updatedAt: nowIso,
    });
    changed = true;
  }

  // 2. Multi-teacher Homeroom Assignments (supports 1, 2, or more teachers per class!)
  if (!Array.isArray(db.classHomeroomAssignments) || db.classHomeroomAssignments.length === 0) {
    const defaults: ClassHomeroomAssignmentEntity[] = (SCHOOL_GRADE_LEVELS as readonly string[]).map(
      (g) => ({
        grade_level: g,
        room_number: '1',
        teachers:
          g === 'ม.3'
            ? [
                {
                  id: `hrt-${g}-1`,
                  fullName: 'นายปิยะพันธุ์ ขันไร่',
                  position: 'ครูประจำชั้น',
                  isPrimary: true,
                  userId: 'usr-super-admin',
                },
              ]
            : [
                {
                  id: `hrt-${g}-1`,
                  fullName: '',
                  position: 'ครูประจำชั้น',
                  isPrimary: true,
                },
              ],
        updated_at: nowIso,
      })
    );
    db.classHomeroomAssignments = defaults;
    changed = true;
  }

  // 3. Seed/Sync Authentic Grade ป.4 students & December 2569 ledger values (idempotent once)
  if (!Array.isArray(db.studentSavingEntries)) {
    db.studentSavingEntries = [];
  }
  if (!db.savingsP4AuthenticSynced && Array.isArray(db.schoolMasterStudents)) {
    // Only replace mock ms-p4-01..04 entries if they are still generic seed names
    const hasGenericP4 = db.schoolMasterStudents.some(
      (s) => s.id === 'ms-p4-01' && s.full_name === 'เด็กชายณัชพล รักเรียน'
    );
    const hasNoRealP4 = !db.schoolMasterStudents.some(
      (s) => s.full_name === 'เด็กชายปกรกรรณ์ กาฬภักดี'
    );
    if (hasGenericP4 || hasNoRealP4) {
      db.schoolMasterStudents = db.schoolMasterStudents.filter(
        (s) => !(s.grade_level === 'ป.4' && s.room_number === '1')
      );
      for (const st of AUTHENTIC_P4_STUDENTS) {
        const prefix = st.fullName.startsWith('เด็กหญิง') ? 'เด็กหญิง' : 'เด็กชาย';
        const gender = prefix === 'เด็กหญิง' ? 'F' : 'M';
        const bodyName = st.fullName.replace(prefix, '').trim();
        const [first_name = bodyName, ...rest] = bodyName.split(/\s+/);
        const last_name = rest.join(' ');
        db.schoolMasterStudents.push({
          id: st.id,
          academic_year: '2569',
          grade_level: 'ป.4',
          room_number: '1',
          student_number: st.num,
          student_code: st.code,
          prefix,
          first_name,
          last_name,
          full_name: st.fullName,
          gender,
          guardian_name: '',
          guardian_phone: '',
          note: 'รายชื่อจริงจากแบบบันทึกการออมทรัพย์ ป.4 ธ.ค. 2569',
          status: 'ACTIVE',
          created_at: nowIso,
          updated_at: nowIso,
        });
      }
      // Replace ป.4 mock savings with exact authentic Dec 2569 entries from physical ledger book
      db.studentSavingEntries = db.studentSavingEntries.filter(
        (e) => !(e.grade_level === 'ป.4' && e.room_number === '1')
      );
      for (const st of AUTHENTIC_P4_STUDENTS) {
        for (const [date, amt] of Object.entries(st.novDeposits)) {
          db.studentSavingEntries.push({
            id: `sav-${date}-${st.id}`,
            student_id: st.id,
            grade_level: 'ป.4',
            room_number: '1',
            date,
            month_key: '2569-11',
            amount: amt,
            tx_type: 'DEPOSIT',
            note: 'ยอดออมเดือน พ.ย. 2569 (ฐานตั้งต้น)',
            recorded_by: 'usr-super-admin',
            updated_at: nowIso,
          });
        }
        for (const [date, amt] of Object.entries(st.decDeposits)) {
          db.studentSavingEntries.push({
            id: `sav-${date}-${st.id}`,
            student_id: st.id,
            grade_level: 'ป.4',
            room_number: '1',
            date,
            month_key: '2569-12',
            amount: amt,
            tx_type: 'DEPOSIT',
            note: 'ออมทรัพย์ประจำวัน (ตรงรูปเล่ม ป.4 ธ.ค. 69)',
            recorded_by: 'usr-super-admin',
            updated_at: nowIso,
          });
        }
      }
    }
    db.savingsP4AuthenticSynced = true;
    changed = true;
  }

  // 4. Seed realistic daily savings for all other active grades (starting Nov 2569 -> Dec 2569)
  const existingStuIds = new Set(db.studentSavingEntries.map((e) => e.student_id));
  const activeStudents = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && !(s.grade_level === 'ป.4' && s.room_number === '1')
  );

  const novDates = ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-24', '2026-11-27'];
  const decDates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  const amountsPool = [5, 10, 10, 20, 15, 20, 50, 10, 5, 20];

  activeStudents.forEach((stu, idx) => {
    if (existingStuIds.has(stu.id)) return;
    const isYounger = ['อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3'].includes(stu.grade_level);

    novDates.forEach((d, dIdx) => {
      if ((idx + dIdx) % 4 === 0) return;
      const rawAmt = amountsPool[(idx + dIdx) % amountsPool.length];
      const amt = isYounger ? Math.min(20, rawAmt) : rawAmt;
      const entry: StudentSavingEntryEntity = {
        id: `sav-${d}-${stu.id}`,
        student_id: stu.id,
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        date: d,
        month_key: '2569-11',
        amount: amt,
        tx_type: 'DEPOSIT',
        note: 'ออมทรัพย์ประจำวัน',
        recorded_by: 'usr-super-admin',
        updated_at: nowIso,
      };
      db.studentSavingEntries!.push(entry);
    });

    decDates.forEach((d, dIdx) => {
      // Leave a few realistic missed-deposit students for Financial Audit testing
      if (idx % 11 === 9) return;
      if ((idx + dIdx) % 5 === 0) return;
      const rawAmt =
        idx % 13 === 2 && dIdx === 1
          ? 120 // realistic high-deposit spike for audit check
          : amountsPool[(idx + dIdx + 2) % amountsPool.length];
      const amt = isYounger && rawAmt !== 120 ? Math.min(20, rawAmt) : rawAmt;
      const entry: StudentSavingEntryEntity = {
        id: `sav-${d}-${stu.id}`,
        student_id: stu.id,
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        date: d,
        month_key: '2569-12',
        amount: amt,
        tx_type: 'DEPOSIT',
        note: 'ออมทรัพย์ประจำวัน',
        recorded_by: 'usr-super-admin',
        updated_at: nowIso,
      };
      db.studentSavingEntries!.push(entry);
    });

    changed = true;
  });

  return changed;
}
