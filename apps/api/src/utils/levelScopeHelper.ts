import type { AuthenticatedRequest } from '../middleware/authRbac.js';
import type { PlatformDatabase } from '../types/storeTypes.js';

export type LevelGroupKey =
  | 'EARLY_CHILDHOOD'
  | 'LOWER_PRIMARY'
  | 'UPPER_PRIMARY'
  | 'LOWER_SECONDARY';

export type SchoolDivisionKey = 'EARLY_CHILDHOOD' | 'PRIMARY' | 'SECONDARY';

export const LEVEL_GROUP_META: Record<
  LevelGroupKey,
  { key: LevelGroupKey; labelTh: string; division: SchoolDivisionKey; grades: string[] }
> = {
  EARLY_CHILDHOOD: {
    key: 'EARLY_CHILDHOOD',
    labelTh: 'ปฐมวัย (อ.3)',
    division: 'EARLY_CHILDHOOD',
    grades: ['อ.3'],
  },
  LOWER_PRIMARY: {
    key: 'LOWER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนต้น (ป.1–ป.3)',
    division: 'PRIMARY',
    grades: ['ป.1', 'ป.2', 'ป.3'],
  },
  UPPER_PRIMARY: {
    key: 'UPPER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนปลาย (ป.4–ป.6)',
    division: 'PRIMARY',
    grades: ['ป.4', 'ป.5', 'ป.6'],
  },
  LOWER_SECONDARY: {
    key: 'LOWER_SECONDARY',
    labelTh: 'มัธยมศึกษาตอนต้น (ม.1–ม.3)',
    division: 'SECONDARY',
    grades: ['ม.1', 'ม.2', 'ม.3'],
  },
};

export const SCHOOL_DIVISIONS: Array<{
  key: SchoolDivisionKey;
  labelTh: string;
  grades: string[];
}> = [
  { key: 'EARLY_CHILDHOOD', labelTh: 'ระดับปฐมวัย (อ.3)', grades: ['อ.3'] },
  {
    key: 'PRIMARY',
    labelTh: 'ระดับประถมศึกษา (ป.1–ป.6)',
    grades: ['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'],
  },
  { key: 'SECONDARY', labelTh: 'ระดับมัธยมศึกษาตอนต้น (ม.1–ม.3)', grades: ['ม.1', 'ม.2', 'ม.3'] },
];

export function gradeToLevelGroupKey(grade: string): LevelGroupKey {
  if (grade === 'อ.2' || grade === 'อ.3') return 'EARLY_CHILDHOOD';
  if (['ป.1', 'ป.2', 'ป.3'].includes(grade)) return 'LOWER_PRIMARY';
  if (['ป.4', 'ป.5', 'ป.6'].includes(grade)) return 'UPPER_PRIMARY';
  return 'LOWER_SECONDARY';
}

export function gradeToDivisionKey(grade: string): SchoolDivisionKey {
  if (grade === 'อ.2' || grade === 'อ.3') return 'EARLY_CHILDHOOD';
  if (grade.startsWith('ป.')) return 'PRIMARY';
  return 'SECONDARY';
}

/**
 * Central DB Access Control Resolver (Strict Class/Level-Group Isolation):
 * - SUPER_ADMIN: Full school-wide access across all 11 grades (อ.2–ม.3), all 4 level groups,
 *   all divisions, and multi-teacher homeroom assignment administration.
 * - Regular Teachers (TEACHER_STAFF / MODULE_LEAD / EXECUTIVE): Strictly scoped to ONLY
 *   their assigned level group AND any specific classes where they are listed as a
 *   co-homeroom teacher in `classHomeroomAssignments`.
 */
export function resolveTeacherAccessScope(req: AuthenticatedRequest, db: PlatformDatabase) {
  const role = req.authUser?.effectiveRole || req.authUser?.role || 'TEACHER_STAFF';
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const isAdmin = isSuperAdmin;
  const userRec = db.users.find((u) => u.id === req.authUser?.id);

  // Check explicit assignments in BOTH schoolMasterTeachers AND classHomeroomAssignments
  const masterTeacherRec = (db.schoolMasterTeachers || []).find(
    (t) =>
      t.status === 'ACTIVE' &&
      ((t.linked_user_id && t.linked_user_id === req.authUser?.id) ||
        (userRec?.fullName && t.full_name.trim() === userRec.fullName.trim()))
  );
  const masterTeacherGrades = masterTeacherRec?.assigned_grades || [];

  const assignedClasses = (db.classHomeroomAssignments || [])
    .filter((a) =>
      a.teachers.some(
        (t) =>
          (t.userId && t.userId === req.authUser?.id) ||
          (t.fullName.trim() && userRec?.fullName && t.fullName.trim() === userRec.fullName.trim())
      )
    )
    .map((a) => ({ grade_level: a.grade_level, room_number: a.room_number }));

  const previewGrade = !isSuperAdmin ? req.authUser?.previewGrade : undefined;

  const homeroomGrade =
    previewGrade ||
    userRec?.homeroomGradeLevel ||
    masterTeacherGrades[0] ||
    assignedClasses[0]?.grade_level ||
    'ป.4';
  const homeroomRoom =
    userRec?.homeroomRoomNumber || assignedClasses[0]?.room_number || '1';
  const homeroomLevelGroup = (
    previewGrade
      ? gradeToLevelGroupKey(previewGrade)
      : userRec?.homeroomLevelGroup || gradeToLevelGroupKey(homeroomGrade)
  ) as LevelGroupKey;

  const baseLevelGrades = LEVEL_GROUP_META[homeroomLevelGroup]?.grades || [homeroomGrade];
  const mergedTeacherGrades = previewGrade
    ? [previewGrade]
    : Array.from(
        new Set([
          ...baseLevelGrades,
          ...masterTeacherGrades,
          ...assignedClasses.map((c) => c.grade_level),
        ])
      ).filter((g) => g !== 'อ.2');

  const allowedGrades = isSuperAdmin
    ? ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3']
    : mergedTeacherGrades;

  return {
    isSuperAdmin,
    isAdmin,
    role,
    homeroomGrade,
    homeroomRoom,
    homeroomLevelGroup,
    homeroomLevelLabel: LEVEL_GROUP_META[homeroomLevelGroup]?.labelTh || homeroomLevelGroup,
    assignedClasses,
    allowedGrades,
    allowedGradeSet: new Set(allowedGrades),
  };
}
