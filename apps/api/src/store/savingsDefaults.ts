import type {
  ClassHomeroomAssignmentEntity,
  PlatformDatabase,
} from '../types/storeTypes.js';
import { SCHOOL_GRADE_LEVELS } from './timetableRosterDefaults.js';

const LEGACY_SAMPLE_SAVINGS_NOTES = new Set<string>([
  'ยอดออมเดือน พ.ย. 2569 (ฐานตั้งต้น)',
  'ออมทรัพย์ประจำวัน (ตรงรูปเล่ม ป.4 ธ.ค. 69)',
  'ออมทรัพย์ประจำวัน',
]);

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

  // 3. Ensure studentSavingEntries exists and purge ALL legacy sample/seeded savings entries across EVERY grade.
  // Teachers record 100% real data via daily input, matrix edit, or AI notebook scan (zero auto-seeded mock amounts).
  if (!Array.isArray(db.studentSavingEntries)) {
    db.studentSavingEntries = [];
    changed = true;
  }

  if (!db.savingsSamplePurgedV2) {
    const beforeLen = db.studentSavingEntries.length;
    db.studentSavingEntries = db.studentSavingEntries.filter((entry) => {
      const note = String(entry.note || '').trim();
      if (LEGACY_SAMPLE_SAVINGS_NOTES.has(note)) return false;
      if (
        (entry.id.startsWith('sav-2026-11-') || entry.id.startsWith('sav-2026-12-')) &&
        entry.recorded_by === 'usr-super-admin' &&
        !note.includes('ยืนยัน')
      ) {
        return false;
      }
      return true;
    });
    db.savingsSamplePurgedV2 = true;
    db.savingsP4AuthenticSynced = true;
    if (db.studentSavingEntries.length !== beforeLen) {
      changed = true;
    } else {
      changed = true;
    }
  }

  return changed;
}
