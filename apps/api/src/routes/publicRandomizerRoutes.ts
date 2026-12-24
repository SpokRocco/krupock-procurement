import { Router } from 'express';
import { resolveObecAcademicInfoFromDate } from '@obec/shared';
import { getDb } from '../store/dataStore.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';

export const publicRandomizerRouter = Router();

const LEVEL_GROUPS: ReadonlyArray<{
  key: 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY';
  labelTh: string;
  shortTh: string;
  grades: string[];
}> = [
  {
    key: 'EARLY_CHILDHOOD',
    labelTh: 'ปฐมวัย (อ.3)',
    shortTh: 'ปฐมวัย',
    grades: ['อ.3'],
  },
  {
    key: 'LOWER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนต้น (ป.1–ป.3)',
    shortTh: 'ประถมต้น',
    grades: ['ป.1', 'ป.2', 'ป.3'],
  },
  {
    key: 'UPPER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนปลาย (ป.4–ป.6)',
    shortTh: 'ประถมปลาย',
    grades: ['ป.4', 'ป.5', 'ป.6'],
  },
  {
    key: 'LOWER_SECONDARY',
    labelTh: 'มัธยมศึกษาตอนต้น (ม.1–ม.3)',
    shortTh: 'มัธยมต้น',
    grades: ['ม.1', 'ม.2', 'ม.3'],
  },
];

function gradeToLevelGroupKey(
  grade: string
): 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY' {
  if (grade === 'อ.2' || grade === 'อ.3') return 'EARLY_CHILDHOOD';
  if (['ป.1', 'ป.2', 'ป.3'].includes(grade)) return 'LOWER_PRIMARY';
  if (['ป.4', 'ป.5', 'ป.6'].includes(grade)) return 'UPPER_PRIMARY';
  return 'LOWER_SECONDARY';
}

const CHRISTMAS_GIFT_PRESETS_TH: ReadonlyArray<string> = [
  'ตุ๊กตาหมีคริสต์มาสบ้านหาดเค็ด',
  'ชุดเครื่องเขียนพรีเมียม สพฐ.',
  'กระติกน้ำเก็บความเย็นสุดน่ารัก',
  'กล่องขนมช็อกโกแลตซานต้า',
  'คูปองรางวัลพิเศษจากผู้อำนวยการ',
  'สมุดโน้ตปีใหม่ 2570',
  'หมวกซานต้าคริสต์มาส',
  'แก้วน้ำลายเกล็ดหิมะ',
  'ชุดสีไม้ระบายสี 24 สี',
  'ลูกบอล / อุปกรณ์กีฬาหรรษา',
];

/**
 * PDPA-Safe Public Read-Only Student Roster for Ban Hadket Christmas & Classroom Randomizer.
 * NEVER exposes national_id, phone numbers, home addresses, GPS, parent info, or health/SDQ data.
 */
publicRandomizerRouter.get('/students', (_req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  const site = db.siteSettings;
  const obecNow = resolveObecAcademicInfoFromDate();

  const gradeIdx = (g: string) => {
    const i = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(g);
    return i === -1 ? 99 : i;
  };

  const activeStudents = (db.schoolMasterStudents || [])
    .filter((s) => s.status === 'ACTIVE')
    .sort((a, b) => {
      const ga = gradeIdx(a.grade_level);
      const gb = gradeIdx(b.grade_level);
      if (ga !== gb) return ga - gb;
      return (a.student_number || 0) - (b.student_number || 0);
    });

  // Strict allowlist of non-sensitive classroom display fields
  const students = activeStudents.map((s) => ({
    id: s.id,
    student_number: s.student_number,
    student_code: s.student_code,
    prefix: s.prefix || '',
    first_name: s.first_name || '',
    last_name: s.last_name || '',
    full_name: s.full_name,
    grade_level: s.grade_level,
    room_number: s.room_number || '1',
    gender: s.gender || 'M',
    level_group: gradeToLevelGroupKey(s.grade_level),
    photo_url: s.photo_url || '',
  }));

  const grades = (SCHOOL_GRADE_LEVELS as readonly string[])
    .map((grade) => {
      const list = students.filter((s) => s.grade_level === grade);
      const lgKey = gradeToLevelGroupKey(grade);
      const lgMeta = LEVEL_GROUPS.find((x) => x.key === lgKey);
      return {
        grade_level: grade,
        level_group: lgKey,
        level_label_th: lgMeta?.shortTh || '',
        total: list.length,
        male: list.filter((s) => s.gender === 'M').length,
        female: list.filter((s) => s.gender === 'F').length,
      };
    })
    .filter((g) => g.total > 0);

  res.json({
    ok: true,
    school_name: cfg?.school_name || db.settings?.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    affiliation:
      cfg?.affiliation ||
      db.settings?.affiliation ||
      'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year:
      site?.active_academic_year ||
      cfg?.academic_year ||
      db.settings?.academicYear ||
      obecNow.academicYear,
    semester:
      site?.active_semester ||
      cfg?.semester ||
      db.settings?.semester ||
      obecNow.semester,
    show_room_number: Boolean(site?.show_room_number ?? false),
    total_students: students.length,
    level_groups: LEVEL_GROUPS,
    grades,
    students,
    gift_presets: CHRISTMAS_GIFT_PRESETS_TH,
  });
});
