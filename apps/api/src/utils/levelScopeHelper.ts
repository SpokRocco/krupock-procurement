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
    labelTh: 'ปฐมวัย (อ.2–อ.3)',
    division: 'EARLY_CHILDHOOD',
    grades: ['อ.2', 'อ.3'],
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
  { key: 'EARLY_CHILDHOOD', labelTh: 'ระดับปฐมวัย (อ.2–อ.3)', grades: ['อ.2', 'อ.3'] },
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
 * Central DB Access Control Resolver:
 * - SUPER_ADMIN & EXECUTIVE: Full school-wide access across all 4 level groups & Prathom/Matthayom divisions.
 * - TEACHER_STAFF & MODULE_LEAD: Strictly scoped to the teacher's configured `homeroomLevelGroup`
 *   (fetching from the central school DB filtered by their assigned level group).
 */
export function resolveTeacherAccessScope(req: AuthenticatedRequest, db: PlatformDatabase) {
  const role = req.authUser?.effectiveRole || req.authUser?.role || 'TEACHER_STAFF';
  const isAdmin = role === 'SUPER_ADMIN' || role === 'EXECUTIVE';
  const userRec = db.users.find((u) => u.id === req.authUser?.id);

  const homeroomGrade = userRec?.homeroomGradeLevel || 'ม.1';
  const homeroomRoom = userRec?.homeroomRoomNumber || '1';
  const homeroomLevelGroup = (userRec?.homeroomLevelGroup ||
    gradeToLevelGroupKey(homeroomGrade)) as LevelGroupKey;

  const allowedGrades = isAdmin
    ? ['อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3']
    : LEVEL_GROUP_META[homeroomLevelGroup]?.grades || ['ม.1', 'ม.2', 'ม.3'];

  return {
    isAdmin,
    role,
    homeroomGrade,
    homeroomRoom,
    homeroomLevelGroup,
    homeroomLevelLabel: LEVEL_GROUP_META[homeroomLevelGroup]?.labelTh || homeroomLevelGroup,
    allowedGrades,
    allowedGradeSet: new Set(allowedGrades),
  };
}
