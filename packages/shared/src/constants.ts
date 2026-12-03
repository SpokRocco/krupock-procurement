export type RoleCode =
  | 'SUPER_ADMIN'
  | 'EXECUTIVE'
  | 'MODULE_LEAD'
  | 'TEACHER_STAFF'
  | 'VIEWER_STUDENT';

export type PillarGroup =
  | 'CLASSROOM'
  | 'INNOVATION'
  | 'PROCUREMENT'
  | 'GENERAL'
  | 'SYSTEM';

export type MenuType = 'INTERNAL' | 'CUSTOM_PAGE' | 'EXTERNAL_LINK';

export type PermissionAction =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'approve'
  | 'export'
  | 'manage_menus'
  | 'manage_users';

export type PermissionModule =
  | 'DASHBOARD'
  | 'CLASSROOM'
  | 'INNOVATION'
  | 'PROCUREMENT'
  | 'GENERAL'
  | 'OBEC_REPORTS'
  | 'MENU_BUILDER'
  | 'USERS_RBAC'
  | 'AUDIT_LOGS';

export const ROLE_LEVELS: Record<RoleCode, number> = {
  SUPER_ADMIN: 5,
  EXECUTIVE: 4,
  MODULE_LEAD: 3,
  TEACHER_STAFF: 2,
  VIEWER_STUDENT: 1,
};

export interface RoleMeta {
  code: RoleCode;
  level: number;
  labelTh: string;
  labelEn: string;
  pillClass: string;
  swatchHex: string;
  descriptionTh: string;
}

export const ROLE_METADATA: Record<RoleCode, RoleMeta> = {
  SUPER_ADMIN: {
    code: 'SUPER_ADMIN',
    level: 5,
    labelTh: 'ผู้ดูแลระบบสูงสุด',
    labelEn: 'Super Admin',
    pillClass: 'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
    swatchHex: '#0F172A',
    descriptionTh: 'ควบคุมทั้งระบบ, CRUD เมนูไดนามิก, จัดการผู้ใช้/สิทธิ์, Audit Logs และแม่แบบรายงาน',
  },
  EXECUTIVE: {
    code: 'EXECUTIVE',
    level: 4,
    labelTh: 'ผู้บริหารสถานศึกษา',
    labelEn: 'Executive',
    pillClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200',
    swatchHex: '#7C3AED',
    descriptionTh: 'ดูแดชบอร์ด KPI ทั้ง 4 เสาหลัก, ลงนามอนุมัติจัดซื้อ/โครงการ และออกรายงาน สพฐ. ทุกฉบับ',
  },
  MODULE_LEAD: {
    code: 'MODULE_LEAD',
    level: 3,
    labelTh: 'หัวหน้ากลุ่มงาน / เสาหลัก',
    labelEn: 'Module Lead',
    pillClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200',
    swatchHex: '#4F46E5',
    descriptionTh: 'บริหารจัดการเต็มรูปแบบในเสาหลักที่ได้รับมอบหมาย และตรวจสอบเอกสารก่อนเสนออนุมัติ',
  },
  TEACHER_STAFF: {
    code: 'TEACHER_STAFF',
    level: 2,
    labelTh: 'ครูผู้สอน / เจ้าหน้าที่',
    labelEn: 'Teacher & Staff',
    pillClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
    swatchHex: '#059669',
    descriptionTh: 'บริหารชั้นเรียน ปพ.5 เยี่ยมบ้าน ส่งนวัตกรรม และส่งคำขอจัดซื้อ/ยืม-คืนครุภัณฑ์',
  },
  VIEWER_STUDENT: {
    code: 'VIEWER_STUDENT',
    level: 1,
    labelTh: 'ผู้เยี่ยมชม / นักเรียน',
    labelEn: 'Viewer & Student',
    pillClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    swatchHex: '#64748B',
    descriptionTh: 'รับชมหน้า Showcase นวัตกรรมสาธารณะ และส่งข้อมูลโครงงานนักเรียนในขอบเขตจำกัด',
  },
};

export interface PillarMeta {
  code: PillarGroup;
  order: number;
  titleTh: string;
  shortTitleTh: string;
  titleEn: string;
  subtitleTh: string;
  iconName: string;
  colorName: 'indigo' | 'violet' | 'amber' | 'emerald' | 'slate';
  accentHex: string;
  badgeClass: string;
  iconBgClass: string;
  integratedNote: string;
}

export const PILLAR_METADATA: Record<PillarGroup, PillarMeta> = {
  CLASSROOM: {
    code: 'CLASSROOM',
    order: 1,
    titleTh: 'งานธุรการชั้นเรียน & วิชาการ',
    shortTitleTh: 'ธุรการชั้นเรียน',
    titleEn: 'Classroom & Academic (ปพ.5)',
    subtitleTh: 'รายชื่อนักเรียน, เช็กชื่อรายวัน, ปพ.5 ตัวชี้วัด, เยี่ยมบ้าน GPS และ SDQ',
    iconName: 'GraduationCap',
    colorName: 'indigo',
    accentHex: '#4F46E5',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
    iconBgClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
    integratedNote: 'รวมระบบงานวิชาการ (ปพ.5) และธุรการชั้นเรียน',
  },
  INNOVATION: {
    code: 'INNOVATION',
    order: 2,
    titleTh: 'งานนวัตกรรมในสถานศึกษา',
    shortTitleTh: 'นวัตกรรม',
    titleEn: 'School Innovation & Portfolio',
    subtitleTh: 'คลังโครงงาน STEM/AI/สื่อ, PDCA, น้องลิ้นจี่ และ Public Showcase',
    iconName: 'Lightbulb',
    colorName: 'violet',
    accentHex: '#7C3AED',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
    iconBgClass: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
    integratedNote: 'รวมโปรเจกต์ "น้องลิ้นจี่" และผลงานนักเรียน/วPA',
  },
  PROCUREMENT: {
    code: 'PROCUREMENT',
    order: 3,
    titleTh: 'งานพัสดุและครุภัณฑ์',
    shortTitleTh: 'พัสดุและครุภัณฑ์',
    titleEn: 'Procurement & Assets (สพฐ.)',
    subtitleTh: 'จัดซื้อจัดจ้าง พ.ร.บ. 2560, e-GP, ครุภัณฑ์ หค. QR Code และตรวจนับประจำปี',
    iconName: 'PackageCheck',
    colorName: 'amber',
    accentHex: '#D97706',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    iconBgClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    integratedNote: 'รวมระบบพัสดุโรงเรียนบ้านหาดเค็ด v3.0 & ครุภัณฑ์ หค.',
  },
  GENERAL: {
    code: 'GENERAL',
    order: 4,
    titleTh: 'งานอื่นๆ และงานบริหาร',
    shortTitleTh: 'งานอื่นๆ/โครงการ',
    titleEn: 'General Duties & Sony TFP',
    subtitleTh: 'โครงการมาตรฐาน 3 ด้าน, ตารางเวร, คำสั่ง และพื้นที่งาน Sony TFP',
    iconName: 'Briefcase',
    colorName: 'emerald',
    accentHex: '#059669',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    iconBgClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    integratedNote: 'รวมงาน Sony TFP และ Custom Fields JSONB',
  },
  SYSTEM: {
    code: 'SYSTEM',
    order: 5,
    titleTh: 'รายงาน สพฐ. & ผู้ดูแลระบบ',
    shortTitleTh: 'ระบบ',
    titleEn: 'Reports & System Admin',
    subtitleTh: 'รายงาน สพฐ. A4 (PDF/Excel), จัดการเมนูไดนามิก, RBAC และ Audit Logs',
    iconName: 'Sliders',
    colorName: 'slate',
    accentHex: '#475569',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    iconBgClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    integratedNote: 'เครื่องมือกลาง KRUPOCK.COM',
  },
};

export const BRAND_CREATOR_INFO = {
  brandName: 'KRUPOCK.COM',
  brandTagline: 'Smart Teacher & School Innovation Management Platform (สพฐ.)',
  creatorName: 'นายปิยะพันธุ์ ขันไร่',
  creatorPosition: 'ครู วิทยฐานะครูชำนาญการ · ผู้จัดทำและผู้ดูแลระบบ',
  creatorEmail: 'piyapun.kh@gmail.com',
  schoolName: 'โรงเรียนบ้านหาดเค็ด',
  schoolAffiliation: 'สพป.น่าน เขต 1 (สพฐ.)',
};

const PERMISSION_MATRIX: Record<
  RoleCode,
  Partial<Record<PermissionModule, PermissionAction[]>>
> = {
  SUPER_ADMIN: {
    DASHBOARD: ['read'],
    CLASSROOM: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    INNOVATION: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    PROCUREMENT: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    GENERAL: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    OBEC_REPORTS: ['read', 'create', 'update', 'export'],
    MENU_BUILDER: ['read', 'create', 'update', 'delete', 'manage_menus'],
    USERS_RBAC: ['read', 'create', 'update', 'delete', 'manage_users'],
    AUDIT_LOGS: ['read', 'export'],
  },
  EXECUTIVE: {
    DASHBOARD: ['read'],
    CLASSROOM: ['read', 'approve', 'export'],
    INNOVATION: ['read', 'approve', 'export'],
    PROCUREMENT: ['read', 'approve', 'export'],
    GENERAL: ['read', 'approve', 'export'],
    OBEC_REPORTS: ['read', 'export'],
    AUDIT_LOGS: ['read'],
  },
  MODULE_LEAD: {
    DASHBOARD: ['read'],
    CLASSROOM: ['read', 'create', 'update', 'delete', 'export'],
    INNOVATION: ['read', 'create', 'update', 'delete', 'export'],
    PROCUREMENT: ['read', 'create', 'update', 'delete', 'export'],
    GENERAL: ['read', 'create', 'update', 'delete', 'export'],
    OBEC_REPORTS: ['read', 'export'],
  },
  TEACHER_STAFF: {
    DASHBOARD: ['read'],
    CLASSROOM: ['read', 'create', 'update', 'export'],
    INNOVATION: ['read', 'create', 'update', 'export'],
    PROCUREMENT: ['read', 'create', 'update', 'export'],
    GENERAL: ['read', 'create', 'update'],
    OBEC_REPORTS: ['read', 'export'],
  },
  VIEWER_STUDENT: {
    INNOVATION: ['read', 'create'],
  },
};

export function hasPermission(
  role: RoleCode,
  module: PermissionModule,
  action: PermissionAction,
  assignedPillars: string[] = []
): boolean {
  const allowed = PERMISSION_MATRIX[role]?.[module];
  if (!allowed || !allowed.includes(action)) {
    return false;
  }

  if (
    role === 'MODULE_LEAD' &&
    assignedPillars.length > 0 &&
    ['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL'].includes(module) &&
    action !== 'read'
  ) {
    return assignedPillars.includes(module);
  }

  return true;
}

export function calculateThaiGrade(totalScore: number): string {
  const s = Number(totalScore) || 0;
  if (s >= 80) return '4';
  if (s >= 75) return '3.5';
  if (s >= 70) return '3';
  if (s >= 65) return '2.5';
  if (s >= 60) return '2';
  if (s >= 55) return '1.5';
  if (s >= 50) return '1';
  return '0';
}

export function calculateObecEvalLevel(avgScoreOutOf3: number): number {
  const v = Number(avgScoreOutOf3) || 0;
  if (v >= 2.5) return 3;
  if (v >= 1.5) return 2;
  if (v >= 1.0) return 1;
  return 0;
}
