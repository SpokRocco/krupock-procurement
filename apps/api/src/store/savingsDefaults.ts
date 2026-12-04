import type { PlatformDatabase, StudentSavingEntryEntity } from '../types/storeTypes.js';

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

  // 2. Seed realistic daily savings starting Nov 2569 (2569-11 -> carry forward) & Dec 2569 (2569-12) for all active students
  if (!Array.isArray(db.studentSavingEntries)) {
    db.studentSavingEntries = [];
  }

  const existingStuIds = new Set(db.studentSavingEntries.map((e) => e.student_id));
  const activeStudents = (db.schoolMasterStudents || []).filter((s) => s.status === 'ACTIVE');

  // Baseline Nov 2569 weekdays + Dec 2569 first week weekdays
  const novDates = ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-24', '2026-11-27'];
  const decDates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  const amountsPool = [5, 10, 10, 20, 15, 20, 50, 10, 5, 20];

  activeStudents.forEach((stu, idx) => {
    if (existingStuIds.has(stu.id)) return;
    const isYounger = ['อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3'].includes(stu.grade_level);

    novDates.forEach((d, dIdx) => {
      if ((idx + dIdx) % 4 === 0) return; // realistic occasional skip day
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
        recorded_by: 'usr-admin',
        updated_at: nowIso,
      };
      db.studentSavingEntries!.push(entry);
    });

    decDates.forEach((d, dIdx) => {
      if ((idx + dIdx) % 5 === 0) return;
      const rawAmt = amountsPool[(idx + dIdx + 2) % amountsPool.length];
      const amt = isYounger ? Math.min(20, rawAmt) : rawAmt;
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
        recorded_by: 'usr-admin',
        updated_at: nowIso,
      };
      db.studentSavingEntries!.push(entry);
    });

    changed = true;
  });

  return changed;
}
