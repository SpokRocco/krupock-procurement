export type RoleCode =
  | 'SUPER_ADMIN'
  | 'EXECUTIVE'
  | 'MODULE_LEAD'
  | 'TEACHER_STAFF'
  | 'VIEWER_STUDENT';

export type PillarCode =
  | 'CLASSROOM_ADMIN'
  | 'INNOVATION'
  | 'PROCUREMENT'
  | 'GENERAL_DUTIES'
  | 'SYSTEM';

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
  | 'CLASSROOM_ADMIN'
  | 'INNOVATION'
  | 'PROCUREMENT'
  | 'GENERAL_DUTIES'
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
  badgeColor: string;
  descriptionTh: string;
}

export const ROLE_METADATA: Record<RoleCode, RoleMeta> = {
  SUPER_ADMIN: {
    code: 'SUPER_ADMIN',
    level: 5,
    labelTh: 'ผู้ดูแลระบบสูงสุด',
    labelEn: 'Super Admin',
    badgeColor: '#FFA8CD',
    descriptionTh: 'ควบคุมทั้งระบบ, CRUD เมนูไดนามิก, จัดการผู้ใช้/สิทธิ์, ดู Audit Logs และแม่แบบรายงาน',
  },
  EXECUTIVE: {
    code: 'EXECUTIVE',
    level: 4,
    labelTh: 'ผู้บริหารสถานศึกษา',
    labelEn: 'Executive',
    badgeColor: '#DDF88B',
    descriptionTh: 'ดูแดชบอร์ด KPI ทั้ง 4 เสาหลัก, ลงนามอนุมัติจัดซื้อ/โครงการ และออกรายงาน สพฐ. ทุกฉบับ',
  },
  MODULE_LEAD: {
    code: 'MODULE_LEAD',
    level: 3,
    labelTh: 'หัวหน้ากลุ่มงาน / เสาหลัก',
    labelEn: 'Module Lead',
    badgeColor: '#C4B5FD',
    descriptionTh: 'บริหารจัดการเต็มรูปแบบในเสาหลักที่ได้รับมอบหมาย และตรวจสอบเอกสารก่อนเสนออนุมัติ',
  },
  TEACHER_STAFF: {
    code: 'TEACHER_STAFF',
    level: 2,
    labelTh: 'ครูผู้สอน / เจ้าหน้าที่',
    labelEn: 'Teacher & Staff',
    badgeColor: '#93C5FD',
    descriptionTh: 'บริหารชั้นเรียน ปพ.5 เยี่ยมบ้าน ส่งนวัตกรรม และส่งคำขอจัดซื้อ/ยืม-คืนครุภัณฑ์',
  },
  VIEWER_STUDENT: {
    code: 'VIEWER_STUDENT',
    level: 1,
    labelTh: 'ผู้เยี่ยมชม / นักเรียน',
    labelEn: 'Viewer & Student',
    badgeColor: '#E2E8F0',
    descriptionTh: 'รับชมหน้า Showcase นวัตกรรมสาธารณะ และส่งข้อมูลโครงงานนักเรียนในขอบเขตจำกัด',
  },
};

export interface PillarMeta {
  code: PillarCode;
  order: number;
  titleTh: string;
  subtitleTh: string;
  iconName: string;
  accentHex: string;
  integratedLegacyNote: string;
}

export const PILLAR_METADATA: Record<PillarCode, PillarMeta> = {
  CLASSROOM_ADMIN: {
    code: 'CLASSROOM_ADMIN',
    order: 1,
    titleTh: 'งานธุรการชั้นเรียน & วิชาการ',
    subtitleTh: 'ทะเบียนนักเรียน, เช็กชื่อ, ปพ.5 ตัวชี้วัด, เยี่ยมบ้าน GPS และ SDQ',
    iconName: 'GraduationCap',
    accentHex: '#6D4AFF',
    integratedLegacyNote: 'รวมงานวิชาการ (ปพ.5) และบันทึกประจำวันชั้นเรียน',
  },
  INNOVATION: {
    code: 'INNOVATION',
    order: 2,
    titleTh: 'งานนวัตกรรมในสถานศึกษา',
    subtitleTh: 'คลังโครงงาน STEM/AI/สื่อ, PDCA, นวัตกรรม "น้องลิ้นจี่" และ Public Showcase',
    iconName: 'Lightbulb',
    accentHex: '#EC4899',
    integratedLegacyNote: 'รวมโปรเจกต์ "น้องลิ้นจี่" และมาตรฐาน วPA / สพฐ. 3 ด้าน',
  },
  PROCUREMENT: {
    code: 'PROCUREMENT',
    order: 3,
    titleTh: 'งานพัสดุและครุภัณฑ์',
    subtitleTh: 'จัดซื้อจัดจ้าง พ.ร.บ. 2560, e-GP, ครุภัณฑ์ หค. QR Code และตรวจนับประจำปี',
    iconName: 'PackageCheck',
    accentHex: '#10B981',
    integratedLegacyNote: 'รวมระบบพัสดุโรงเรียนบ้านหาดเค็ด v3.0 และทะเบียนคุม 2570',
  },
  GENERAL_DUTIES: {
    code: 'GENERAL_DUTIES',
    order: 4,
    titleTh: 'งานอื่นๆ และงานบริหาร',
    subtitleTh: 'โครงการ 3 มาตรฐาน, ตารางเวร-คำสั่ง, งาน "Sony TFP" และ Kanban Board',
    iconName: 'Briefcase',
    accentHex: '#F59E0B',
    integratedLegacyNote: 'รวมพื้นที่งาน "Sony TFP" พร้อมฟิลด์ขยาย JSONB',
  },
  SYSTEM: {
    code: 'SYSTEM',
    order: 5,
    titleTh: 'ระบบ รายงาน สพฐ. & ความปลอดภัย',
    subtitleTh: 'รายงาน PDF/Excel สพฐ., จัดการเมนูไดนามิก, RBAC และ Audit Logs',
    iconName: 'ShieldCheck',
    accentHex: '#0B051D',
    integratedLegacyNote: 'แกนกลางระบบบริหารจัดการและเครื่องมือผู้ดูแล',
  },
};

const PERMISSION_MATRIX: Record<
  RoleCode,
  Partial<Record<PermissionModule, PermissionAction[]>>
> = {
  SUPER_ADMIN: {
    DASHBOARD: ['read'],
    CLASSROOM_ADMIN: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    INNOVATION: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    PROCUREMENT: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    GENERAL_DUTIES: ['read', 'create', 'update', 'delete', 'approve', 'export'],
    OBEC_REPORTS: ['read', 'create', 'update', 'export'],
    MENU_BUILDER: ['read', 'create', 'update', 'delete', 'manage_menus'],
    USERS_RBAC: ['read', 'create', 'update', 'delete', 'manage_users'],
    AUDIT_LOGS: ['read', 'export'],
  },
  EXECUTIVE: {
    DASHBOARD: ['read'],
    CLASSROOM_ADMIN: ['read', 'approve', 'export'],
    INNOVATION: ['read', 'approve', 'export'],
    PROCUREMENT: ['read', 'approve', 'export'],
    GENERAL_DUTIES: ['read', 'approve', 'export'],
    OBEC_REPORTS: ['read', 'export'],
    AUDIT_LOGS: ['read'],
  },
  MODULE_LEAD: {
    DASHBOARD: ['read'],
    CLASSROOM_ADMIN: ['read', 'create', 'update', 'delete', 'export'],
    INNOVATION: ['read', 'create', 'update', 'delete', 'export'],
    PROCUREMENT: ['read', 'create', 'update', 'delete', 'export'],
    GENERAL_DUTIES: ['read', 'create', 'update', 'delete', 'export'],
    OBEC_REPORTS: ['read', 'export'],
  },
  TEACHER_STAFF: {
    DASHBOARD: ['read'],
    CLASSROOM_ADMIN: ['read', 'create', 'update', 'export'],
    INNOVATION: ['read', 'create', 'update', 'export'],
    PROCUREMENT: ['read', 'create'],
    GENERAL_DUTIES: ['read', 'create', 'update'],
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

  // MODULE_LEAD has write/delete power specifically within assigned pillars (unless empty = all pillars lead)
  if (
    role === 'MODULE_LEAD' &&
    assignedPillars.length > 0 &&
    ['CLASSROOM_ADMIN', 'INNOVATION', 'PROCUREMENT', 'GENERAL_DUTIES'].includes(module) &&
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
  if (v >= 2.5) return 3; // ดีเยี่ยม
  if (v >= 1.5) return 2; // ดี
  if (v >= 1.0) return 1; // ผ่าน
  return 0; // ไม่ผ่าน
}
