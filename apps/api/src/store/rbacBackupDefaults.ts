import bcrypt from 'bcryptjs';
import type { PlatformDatabase } from '../types/storeTypes.js';

/**
 * Ensures Invite Codes, default Student Smart Farm account, Backup Logs, and Super Admin-only RBAC/Backup sidebar menus exist.
 */
export function ensureRbacBackupDefaults(db: PlatformDatabase): void {
  const nowIso = new Date().toISOString();

  // Seed default Student Role account (username: student / default password: 1234)
  // Super Admin can edit username/password/status anytime in /admin/permissions -> Security tab.
  if (!Array.isArray(db.users)) {
    db.users = [];
  }
  const hasStudentAccount = db.users.some(
    (u) => u.id === 'usr-student-iot' || u.username.toLowerCase() === 'student'
  );
  if (!hasStudentAccount) {
    db.users.push({
      id: 'usr-student-iot',
      username: 'student',
      email: 'student.m3@hadket.ac.th',
      passwordHash: bcrypt.hashSync('1234', 10),
      fullName: 'นักเรียนชั้น ม.3 (ผู้ควบคุม Smart Farm IoT)',
      position: 'นักเรียนโครงงานนวัตกรรม IoT KidBright ชั้น ม.3',
      academicStanding: 'นักเรียนชั้นมัธยมศึกษาปีที่ 3',
      learningArea: 'วิทยาศาสตร์และเทคโนโลยี (IoT Smart Farm)',
      phone: '',
      avatarUrl: '',
      role: 'VIEWER_STUDENT',
      assignedPillars: ['INNOVATION'],
      useCustomMenuPermissions: true,
      allowedMenuIds: ['menu-inno-root', 'menu-inno-iot-farm', 'menu-inno-showcase'],
      homeroomGradeLevel: 'ม.3',
      homeroomRoomNumber: '1',
      homeroomLevelGroup: 'LOWER_SECONDARY',
      homeroomConfigured: true,
      isActive: true,
      createdAt: nowIso,
    });
  }

  if (!Array.isArray(db.inviteCodes)) {
    db.inviteCodes = [];
  }
  if (db.inviteCodes.length === 0) {
    db.inviteCodes.push({
      id: 'inv-hadket-2570',
      code: 'HADKET2570',
      label: 'รหัสเชิญคณะครูโรงเรียนบ้านหาดเค็ด (ปีการศึกษา 2569–2570)',
      default_role: 'TEACHER_STAFF',
      max_uses: 50,
      used_count: 0,
      expires_at: null,
      is_active: true,
      created_by: 'นายปิยะพันธุ์ ขันไร่',
      created_at: nowIso,
      updated_at: nowIso,
    });
  }

  if (!Array.isArray(db.backupLogs)) {
    db.backupLogs = [];
  }

  // Ensure Classroom Administration Menu: Project Implementation Report (/classroom/project-reports)
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-cls-project-report' || m.route_path === '/classroom/project-reports'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-cls-project-report',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'รายงานผลการดำเนินงานโครงการ',
      title_en: 'Project Implementation Report',
      slug: 'classroom-project-report',
      route_path: '/classroom/project-reports',
      icon_name: 'FileCheck2',
      sort_order: 18,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle:
          'จัดทำรายงานผลการดำเนินโครงการ/กิจกรรมครบ 8 ส่วน มาตรฐาน สพฐ. พร้อมพิมพ์รูปเล่ม A4 และเก็บฐานข้อมูล Supabase 100%',
        badgeText: 'โครงการ A4',
        iconGradient: 'blue',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }

  // Ensure Classroom Administration Menu: Academic Calendar & Teacher PA Work Log (/classroom/academic-calendar)
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-cls-academic-calendar' || m.route_path === '/classroom/academic-calendar'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-cls-academic-calendar',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'ปฏิทินปีการศึกษา & บันทึกงาน PA',
      title_en: 'Academic Calendar & PA Evidence',
      slug: 'classroom-academic-calendar',
      route_path: '/classroom/academic-calendar',
      icon_name: 'Calendar',
      sort_order: 19,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle:
          'ตารางงานประจำปีการศึกษา สพฐ. ประชุม อบรม กิจกรรม แนบภาพถ่ายหลักฐาน เพื่อวางแผนจัดทำรายงานผลการปฏิบัติงาน ว PA',
        badgeText: 'ปฏิทิน PA',
        iconGradient: 'violet',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }

  // Ensure Innovation Menu: SOAR Positive Analysis & SAR Innovation Studio (/innovation/soar-analysis)
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-inno-soar' || m.route_path === '/innovation/soar-analysis'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-inno-soar',
      parent_id: 'menu-inno-root',
      pillar_group: 'INNOVATION',
      title_th: 'SOAR Analysis เชิงบวก & ต่อยอด SAR',
      title_en: 'Positive SOAR & SAR Innovation Studio',
      slug: 'innovation-soar-analysis',
      route_path: '/innovation/soar-analysis',
      icon_name: 'Rocket',
      sort_order: 25,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: [
        'SUPER_ADMIN',
        'EXECUTIVE',
        'MODULE_LEAD',
        'TEACHER_STAFF',
        'VIEWER_STUDENT',
      ],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle:
          'ต่อยอด SWOT สู่ SOAR เชิงบวก (Strengths · Opportunities · Aspirations · Results) แบบมีส่วนร่วม 4 ฝ่าย วิเคราะห์ข้อมูลจริงทั้งระบบ พร้อมรายงาน A4 และซิงค์ NotebookLM อินโฟกราฟิกภาษาไทย 100%',
        badgeText: 'SOAR · SAR',
        iconGradient: 'amber',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }

  // Ensure Super Admin Menu: Teacher Permissions & Invite Codes (/system/permissions)
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-sys-permissions' || m.route_path === '/system/permissions'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-sys-permissions',
      parent_id: null,
      pillar_group: 'SYSTEM',
      title_th: 'จัดการสิทธิ์ครู & รหัสคำเชิญ',
      title_en: 'Teacher RBAC & Invite Codes',
      slug: 'system-permissions',
      route_path: '/system/permissions',
      icon_name: 'KeyRound',
      sort_order: 66,
      is_visible: true,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle: 'สร้างรหัสคำเชิญครูและกำหนดสิทธิ์เข้าใช้งานเมนูรายบุคคลแบบ Real-time',
        badgeText: 'RBAC',
        iconGradient: 'indigo',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }

  // Ensure Super Admin-Only Menu: Database & Schema Backup (/system/backup)
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-sys-backup' || m.route_path === '/system/backup'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-sys-backup',
      parent_id: null,
      pillar_group: 'SYSTEM',
      title_th: 'สำรองข้อมูลระบบ (DB & Schema Backup)',
      title_en: 'Super Admin Database Backup',
      slug: 'system-backup',
      route_path: '/system/backup',
      icon_name: 'HardDriveDownload',
      sort_order: 67,
      is_visible: true,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle: 'สำรองฐานข้อมูล + โครงสร้าง Schema ไปยัง Google Drive และดาวน์โหลดลงเครื่อง (เฉพาะ Super Admin)',
        badgeText: 'BACKUP',
        iconGradient: 'emerald',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }
}
