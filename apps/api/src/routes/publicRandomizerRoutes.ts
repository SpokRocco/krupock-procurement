import { Router } from 'express';
import { resolveObecAcademicInfoFromDate } from '@obec/shared';
import { getDb, saveDb } from '../store/dataStore.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import type { RandomizerSampleGroupEntity } from '../types/storeTypes.js';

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
    sample_groups: (db.randomizerSampleGroups || []).sort((a, b) =>
      (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at)
    ),
  });
});

function sanitizeCustomItems(
  raw: unknown
): Array<{ id: string; name: string; grade_level?: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 300)
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const name = String(obj.name || '').trim().slice(0, 120);
      if (!name) return null;
      const gradeLevel = String(obj.grade_level || obj.gradeLevel || '').trim().slice(0, 40);
      return {
        id: String(obj.id || `ci-${idx}`).slice(0, 80),
        name,
        ...(gradeLevel ? { grade_level: gradeLevel } : {}),
      };
    })
    .filter((x): x is { id: string; name: string; grade_level?: string } => Boolean(x));
}

function sanitizeStudentIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of raw.slice(0, 400)) {
    const id = String(v || '').trim().slice(0, 80);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

publicRandomizerRouter.get('/sample-groups', (_req, res) => {
  const db = getDb();
  const list = [...(db.randomizerSampleGroups || [])].sort((a, b) =>
    (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at)
  );
  res.json({ ok: true, sample_groups: list });
});

publicRandomizerRouter.post('/sample-groups', (req, res) => {
  const db = getDb();
  const body = (req.body || {}) as Record<string, unknown>;
  const name = String(body.name || '').trim().slice(0, 120);
  if (!name) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อกลุ่มตัวอย่าง' });
    return;
  }

  const studentIds = sanitizeStudentIds(body.student_ids ?? body.studentIds);
  const customItems = sanitizeCustomItems(body.custom_items ?? body.customItems);
  if (studentIds.length === 0 && customItems.length === 0) {
    res.status(400).json({ ok: false, error: 'กรุณาเลือกรายชื่อนักเรียนอย่างน้อย 1 คน' });
    return;
  }

  const activityTag = String(body.activity_tag ?? body.activityTag ?? '🎄 วันคริสต์มาส')
    .trim()
    .slice(0, 80);
  const description = String(body.description || '').trim().slice(0, 240);
  const appendGrade = body.append_grade !== undefined ? Boolean(body.append_grade) : Boolean(body.appendGrade ?? true);
  const sourceKind: RandomizerSampleGroupEntity['source_kind'] =
    studentIds.length > 0 && customItems.length > 0
      ? 'MIXED'
      : customItems.length > 0
      ? 'CUSTOM'
      : 'DB_SUBSET';

  const now = new Date().toISOString();
  const entity: RandomizerSampleGroupEntity = {
    id: `sg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    activity_tag: activityTag || '✨ กิจกรรมโรงเรียน',
    description,
    source_kind: sourceKind,
    student_ids: studentIds,
    custom_items: customItems,
    append_grade: appendGrade,
    created_at: now,
    updated_at: now,
  };

  if (!Array.isArray(db.randomizerSampleGroups)) {
    db.randomizerSampleGroups = [];
  }
  db.randomizerSampleGroups = [entity, ...db.randomizerSampleGroups].slice(0, 60);
  saveDb(db);

  res.status(201).json({
    ok: true,
    sample_group: entity,
    sample_groups: db.randomizerSampleGroups,
  });
});

publicRandomizerRouter.patch('/sample-groups/:id', (req, res) => {
  const db = getDb();
  const id = String(req.params.id || '').trim();
  const list = db.randomizerSampleGroups || [];
  const idx = list.findIndex((g) => g.id === id);
  if (idx < 0) {
    res.status(404).json({ ok: false, error: 'ไม่พบกลุ่มตัวอย่างที่ต้องการแก้ไข' });
    return;
  }

  const existing = list[idx];
  const body = (req.body || {}) as Record<string, unknown>;
  const name =
    body.name !== undefined ? String(body.name || '').trim().slice(0, 120) : existing.name;
  if (!name) {
    res.status(400).json({ ok: false, error: 'ชื่อกลุ่มตัวอย่างต้องไม่ว่างเปล่า' });
    return;
  }

  const studentIds =
    body.student_ids !== undefined || body.studentIds !== undefined
      ? sanitizeStudentIds(body.student_ids ?? body.studentIds)
      : existing.student_ids;
  const customItems =
    body.custom_items !== undefined || body.customItems !== undefined
      ? sanitizeCustomItems(body.custom_items ?? body.customItems)
      : existing.custom_items;

  if (studentIds.length === 0 && customItems.length === 0) {
    res.status(400).json({ ok: false, error: 'ต้องมีรายชื่ออย่างน้อย 1 คนในกลุ่มตัวอย่าง' });
    return;
  }

  const activityTag =
    body.activity_tag !== undefined || body.activityTag !== undefined
      ? String(body.activity_tag ?? body.activityTag ?? '').trim().slice(0, 80) || existing.activity_tag
      : existing.activity_tag;
  const description =
    body.description !== undefined
      ? String(body.description || '').trim().slice(0, 240)
      : existing.description;
  const appendGrade =
    body.append_grade !== undefined || body.appendGrade !== undefined
      ? Boolean(body.append_grade ?? body.appendGrade)
      : existing.append_grade;

  const sourceKind: RandomizerSampleGroupEntity['source_kind'] =
    studentIds.length > 0 && customItems.length > 0
      ? 'MIXED'
      : customItems.length > 0
      ? 'CUSTOM'
      : 'DB_SUBSET';

  const updated: RandomizerSampleGroupEntity = {
    ...existing,
    name,
    activity_tag: activityTag,
    description,
    source_kind: sourceKind,
    student_ids: studentIds,
    custom_items: customItems,
    append_grade: appendGrade,
    updated_at: new Date().toISOString(),
  };

  list[idx] = updated;
  db.randomizerSampleGroups = list;
  saveDb(db);

  res.json({
    ok: true,
    sample_group: updated,
    sample_groups: db.randomizerSampleGroups,
  });
});

publicRandomizerRouter.delete('/sample-groups/:id', (req, res) => {
  const db = getDb();
  const id = String(req.params.id || '').trim();
  const list = db.randomizerSampleGroups || [];
  const next = list.filter((g) => g.id !== id);
  db.randomizerSampleGroups = next;
  saveDb(db);
  res.json({ ok: true, deleted_id: id, sample_groups: next });
});
