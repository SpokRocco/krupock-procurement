import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { calculateThaiGrade, RoleCode } from '@obec/shared';
import type {
  AuditActionType,
  PlatformDatabase,
  UserEntity,
} from '../types/storeTypes.js';
import { ensureProcurementDefaults } from './procurementDefaults.js';
import { ensureCmsDefaults } from './cmsDefaults.js';
import { ensureLycheeDefaults } from './lycheeDefaults.js';
import { ensurePp5Defaults } from './pp5Defaults.js';
import { ensureTimetableRosterDefaults } from './timetableRosterDefaults.js';
import { ensureCurriculumReportDefaults } from './curriculumReportDefaults.js';
import { ensureHealthMilkDefaults } from './healthMilkDefaults.js';
import { ensureSavingsDefaults } from './savingsDefaults.js';
import { ensureAssetRegistryDefaults } from './assetRegistryDefaults.js';
import { ensureIotFarmDefaults } from './iotFarmDefaults.js';
import { ensureTalentScreeningDefaults } from './talentScreeningDefaults.js';
import { ensureAiVoicePlatformDefaults } from '../services/aiVoicePlatformService.js';
import { ensureMasterDirectoryDefaults } from './masterDirectoryDefaults.js';
import { ensureHomeVisitGisDefaults } from './homeVisitGisDefaults.js';
import { ensureRbacBackupDefaults } from './rbacBackupDefaults.js';
import {
  deduplicatePp5DocumentsInPlace,
  ensureTimetableTermSnapshotsSync,
} from '../utils/pp5CanonicalHelper.js';
import {
  isTursoConfigured,
  loadDbFromTurso,
  saveDbToTurso,
} from './tursoAdapter.js';
import {
  isSupabaseConfigured,
  loadDbFromSupabaseConditional,
  saveDbToSupabase,
} from './supabaseAdapter.js';

const DATA_DIR = process.env.VERCEL
  ? '/tmp/krupock-data'
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'krupock-db.json');

function createInitialDb(): PlatformDatabase {
  const defaultHash = bcrypt.hashSync('1234', 10);
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  return {
    settings: {
      brandName: 'KRUPOCK.COM',
      schoolName: 'โรงเรียนบ้านหาดเค็ด',
      schoolCode: '1055010042',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1 (สพฐ.)',
      address: '207 หมู่ที่ 1 ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน 55000',
      academicYear: '2569',
      semester: '2',
      fiscalYear: '2570',
      creatorName: 'นายปิยะพันธุ์ ขันไร่',
      directorName: '', // Intentionally blank until admin enters later
      directorTitle: 'ผู้อำนวยการโรงเรียนบ้านหาดเค็ด',
      procurementHeadName: 'นายปิยะพันธุ์ ขันไร่',
    },
    users: [
      {
        id: 'usr-super-admin',
        username: 'admin',
        email: 'piyapun.kh@gmail.com',
        passwordHash: defaultHash,
        fullName: 'นายปิยะพันธุ์ ขันไร่',
        position: 'ครู วิทยฐานะครูชำนาญการ · ผู้ดูแลระบบ KRUPOCK.COM',
        academicStanding: 'ครูชำนาญการ',
        role: 'SUPER_ADMIN',
        assignedPillars: ['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL'],
        isActive: true,
        lastLoginAt: nowIso,
      },
      {
        id: 'usr-executive',
        username: 'executive',
        email: 'director@krupock.com',
        passwordHash: defaultHash,
        fullName: 'ผู้บริหารสถานศึกษา (รอกรอกชื่อภายหลัง)',
        position: 'ผู้อำนวยการโรงเรียนบ้านหาดเค็ด',
        academicStanding: 'ผู้อำนวยการชำนาญการพิเศษ',
        role: 'EXECUTIVE',
        assignedPillars: [],
        isActive: true,
      },
      {
        id: 'usr-lead',
        username: 'lead',
        email: 'lead@krupock.com',
        passwordHash: defaultHash,
        fullName: 'นางสาวเสาวนีย์ เทพคำ',
        position: 'หัวหน้ากลุ่มงานวิชาการและนวัตกรรม',
        academicStanding: 'ครูชำนาญการ',
        role: 'MODULE_LEAD',
        assignedPillars: ['INNOVATION', 'CLASSROOM'],
        isActive: true,
      },
      {
        id: 'usr-teacher',
        username: 'teacher',
        email: 'teacher@krupock.com',
        passwordHash: defaultHash,
        fullName: 'นางสาวอนุสรา อนันต์',
        position: 'ครูผู้สอน / คณะกรรมการตรวจรับ',
        academicStanding: 'ครู',
        role: 'TEACHER_STAFF',
        assignedPillars: ['CLASSROOM'],
        isActive: true,
      },
      {
        id: 'usr-student',
        username: 'student',
        email: 'student@krupock.com',
        passwordHash: defaultHash,
        fullName: 'ตัวแทนนักเรียนโครงงาน "น้องลิ้นจี่"',
        position: 'นักเรียน / ผู้เยี่ยมชม',
        academicStanding: 'นักเรียน',
        role: 'VIEWER_STUDENT',
        assignedPillars: ['INNOVATION'],
        isActive: true,
      },
    ],
    revokedRefreshTokens: [],
    navigationMenus: [
      {
        id: 'menu-cls-root',
        parent_id: null,
        pillar_group: 'CLASSROOM',
        title_th: 'งานธุรการชั้นเรียน & วิชาการ',
        title_en: 'Classroom Admin & Pp.5',
        slug: 'classroom',
        route_path: '/classroom',
        icon_name: 'GraduationCap',
        sort_order: 10,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-cls-att',
        parent_id: 'menu-cls-root',
        pillar_group: 'CLASSROOM',
        title_th: 'เช็กชื่อรายวัน & สถิติมาเรียน',
        title_en: 'Daily Attendance',
        slug: 'classroom-attendance',
        route_path: '/classroom/attendance',
        icon_name: 'CheckSquare',
        sort_order: 11,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-cls-pp5',
        parent_id: 'menu-cls-root',
        pillar_group: 'CLASSROOM',
        title_th: 'วัดผล ปพ.5 ตามตัวชี้วัด',
        title_en: 'OBEC Gradebook Pp.5',
        slug: 'classroom-gradebook',
        route_path: '/classroom/gradebook',
        icon_name: 'BookOpenCheck',
        sort_order: 12,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-cls-visit',
        parent_id: 'menu-cls-root',
        pillar_group: 'CLASSROOM',
        title_th: 'เยี่ยมบ้าน (GPS) & ประเมิน SDQ',
        title_en: 'Home Visits & SDQ',
        slug: 'classroom-home-visits',
        route_path: '/classroom/home-visits',
        icon_name: 'MapPin',
        sort_order: 13,
        is_visible: true,
        is_system_locked: false,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-inno-root',
        parent_id: null,
        pillar_group: 'INNOVATION',
        title_th: 'งานนวัตกรรม & น้องลิ้นจี่',
        title_en: 'Innovation & Nong Lychee',
        slug: 'innovation',
        route_path: '/innovation',
        icon_name: 'Lightbulb',
        sort_order: 20,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: [
          'SUPER_ADMIN',
          'EXECUTIVE',
          'MODULE_LEAD',
          'TEACHER_STAFF',
          'VIEWER_STUDENT',
        ],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-inno-projects',
        parent_id: 'menu-inno-root',
        pillar_group: 'INNOVATION',
        title_th: 'คลังโครงงาน PDCA & น้องลิ้นจี่',
        title_en: 'Innovation Registry',
        slug: 'innovation-projects',
        route_path: '/innovation/projects',
        icon_name: 'Sparkles',
        sort_order: 21,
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
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-inno-showcase',
        parent_id: 'menu-inno-root',
        pillar_group: 'INNOVATION',
        title_th: 'Public Showcase แสดงผลงาน',
        title_en: 'Public Showcase',
        slug: 'showcase',
        route_path: '/showcase',
        icon_name: 'Globe',
        sort_order: 22,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: [
          'SUPER_ADMIN',
          'EXECUTIVE',
          'MODULE_LEAD',
          'TEACHER_STAFF',
          'VIEWER_STUDENT',
        ],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-proc-root',
        parent_id: null,
        pillar_group: 'PROCUREMENT',
        title_th: 'งานพัสดุและครุภัณฑ์ (สพฐ.)',
        title_en: 'Procurement & Assets',
        slug: 'procurement',
        route_path: '/procurement',
        icon_name: 'PackageCheck',
        sort_order: 30,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-proc-req',
        parent_id: 'menu-proc-root',
        pillar_group: 'PROCUREMENT',
        title_th: 'จัดซื้อจัดจ้าง & e-GP (2570)',
        title_en: 'Procurement Workflow',
        slug: 'procurement-requests',
        route_path: '/procurement/requests',
        icon_name: 'FileSpreadsheet',
        sort_order: 31,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-proc-assets',
        parent_id: 'menu-proc-root',
        pillar_group: 'PROCUREMENT',
        title_th: 'ทะเบียนครุภัณฑ์ หค. & QR Scan',
        title_en: 'Asset Registry & QR',
        slug: 'procurement-assets',
        route_path: '/procurement/assets',
        icon_name: 'QrCode',
        sort_order: 32,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-gen-root',
        parent_id: null,
        pillar_group: 'GENERAL',
        title_th: 'งานอื่นๆ บริหาร & Sony TFP',
        title_en: 'General Duties & Sony TFP',
        slug: 'general',
        route_path: '/general',
        icon_name: 'Briefcase',
        sort_order: 40,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-gen-sonytfp',
        parent_id: 'menu-gen-root',
        pillar_group: 'GENERAL',
        title_th: 'โครงการ & งาน Sony TFP (Kanban)',
        title_en: 'Sony TFP & Projects',
        slug: 'general-projects',
        route_path: '/general/projects',
        icon_name: 'Kanban',
        sort_order: 41,
        is_visible: true,
        is_system_locked: false,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: { subtitle: 'บริหารโครงการ 3 มาตรฐาน & Sony TFP', badgeText: 'Sony TFP', fields: [] },
        updatedAt: nowIso,
      },
      {
        id: 'menu-sys-reports',
        parent_id: null,
        pillar_group: 'SYSTEM',
        title_th: 'ศูนย์รายงานราชการ สพฐ.',
        title_en: 'OBEC Report Center',
        slug: 'reports',
        route_path: '/reports',
        icon_name: 'Award',
        sort_order: 50,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-sys-builder',
        parent_id: null,
        pillar_group: 'SYSTEM',
        title_th: 'จัดการเมนูไดนามิก & Custom Page',
        title_en: 'Dynamic Menu Builder',
        slug: 'system-menus',
        route_path: '/system/menus',
        icon_name: 'SlidersHorizontal',
        sort_order: 60,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-sys-audit',
        parent_id: null,
        pillar_group: 'SYSTEM',
        title_th: 'ผู้ใช้งาน 5 ระดับ & Audit Logs',
        title_en: 'Users RBAC & Audit Logs',
        slug: 'system-audit',
        route_path: '/system/audit',
        icon_name: 'ShieldCheck',
        sort_order: 70,
        is_visible: true,
        is_system_locked: true,
        allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE'],
        menu_type: 'INTERNAL',
        config_json: null,
        updatedAt: nowIso,
      },
    ],
    classrooms: [
      {
        id: 'cls-p6-1',
        academicYear: '2569',
        semester: '2',
        gradeLevel: 'ป.6',
        roomNumber: '1',
        homeroomTeacherId: 'usr-super-admin',
      },
    ],
    students: [
      {
        id: 'stu-1',
        studentCode: 'HK-69001',
        prefix: 'เด็กชาย',
        firstName: 'ธนกฤต',
        lastName: 'ไชยวงศ์',
        gender: 'M',
        classroomId: 'cls-p6-1',
        studentNumber: 1,
        guardianName: 'นายสมชาย ไชยวงศ์',
        guardianPhone: '081-234-5678',
      },
      {
        id: 'stu-2',
        studentCode: 'HK-69002',
        prefix: 'เด็กหญิง',
        firstName: 'ศรัญญา',
        lastName: 'วงศ์พนาสิน',
        gender: 'F',
        classroomId: 'cls-p6-1',
        studentNumber: 2,
        guardianName: 'นางมาลี วงศ์พนาสิน',
        guardianPhone: '089-876-5432',
      },
      {
        id: 'stu-3',
        studentCode: 'HK-69003',
        prefix: 'เด็กหญิง',
        firstName: 'กุลภรณ์',
        lastName: 'วิไชยยา',
        gender: 'F',
        classroomId: 'cls-p6-1',
        studentNumber: 3,
        guardianName: 'นางจันทร์เพ็ญ วิไชยยา',
        guardianPhone: '086-112-3344',
      },
      {
        id: 'stu-4',
        studentCode: 'HK-69004',
        prefix: 'เด็กชาย',
        firstName: 'ธนิสรณ์',
        lastName: 'ชาวชัยนาท',
        gender: 'M',
        classroomId: 'cls-p6-1',
        studentNumber: 4,
        guardianName: 'นายวิรัช ชาวชัยนาท',
        guardianPhone: '082-334-5566',
      },
      {
        id: 'stu-5',
        studentCode: 'HK-69005',
        prefix: 'เด็กหญิง',
        firstName: 'ชรัญญา',
        lastName: 'ใจมงคล',
        gender: 'F',
        classroomId: 'cls-p6-1',
        studentNumber: 5,
        guardianName: 'นางศิริพร ใจมงคล',
        guardianPhone: '085-555-7788',
      },
    ],
    attendanceRecords: [
      { id: 'att-1', studentId: 'stu-1', classroomId: 'cls-p6-1', attendanceDate: today, periodNumber: 1, status: 'PRESENT', remark: '', recordedById: 'usr-super-admin' },
      { id: 'att-2', studentId: 'stu-2', classroomId: 'cls-p6-1', attendanceDate: today, periodNumber: 1, status: 'PRESENT', remark: '', recordedById: 'usr-super-admin' },
      { id: 'att-3', studentId: 'stu-3', classroomId: 'cls-p6-1', attendanceDate: today, periodNumber: 1, status: 'PRESENT', remark: '', recordedById: 'usr-super-admin' },
      { id: 'att-4', studentId: 'stu-4', classroomId: 'cls-p6-1', attendanceDate: today, periodNumber: 1, status: 'LATE', remark: 'ฝนตกเดินทางลำบาก', recordedById: 'usr-super-admin' },
      { id: 'att-5', studentId: 'stu-5', classroomId: 'cls-p6-1', attendanceDate: today, periodNumber: 1, status: 'SICK', remark: 'มีใบลาป่วย', recordedById: 'usr-super-admin' },
    ],
    courses: [
      {
        id: 'crs-cs6',
        subjectCode: 'ว16101',
        subjectName: 'วิทยาศาสตร์และเทคโนโลยี (วิทยาการคำนวณ ป.6)',
        learningArea: 'วิทยาศาสตร์และเทคโนโลยี',
        classroomId: 'cls-p6-1',
        teacherId: 'usr-super-admin',
        indicators: [
          { code: 'ว 4.2 ป.6/1', title: 'การใช้เหตุผลเชิงตรรกะแก้ปัญหา', maxScore: 20 },
          { code: 'ว 4.2 ป.6/2', title: 'การออกแบบและเขียนโปรแกรมอย่างง่าย', maxScore: 20 },
          { code: 'ว 4.2 ป.6/3', title: 'การใช้อินเทอร์เน็ตค้นหาข้อมูลอย่างปลอดภัย', maxScore: 20 },
        ],
      },
    ],
    gradebookScores: [
      { id: 'grd-1', courseId: 'crs-cs6', studentId: 'stu-1', indicatorScoresJson: { 'ว 4.2 ป.6/1': 18, 'ว 4.2 ป.6/2': 19, 'ว 4.2 ป.6/3': 17 }, formativeTotal: 54, midtermScore: 17, finalScore: 18, totalScore: 89, grade: calculateThaiGrade(89), traitsLevel: 3, rtwLevel: 3, specialStatus: 'NONE' },
      { id: 'grd-2', courseId: 'crs-cs6', studentId: 'stu-2', indicatorScoresJson: { 'ว 4.2 ป.6/1': 17, 'ว 4.2 ป.6/2': 16, 'ว 4.2 ป.6/3': 17 }, formativeTotal: 50, midtermScore: 15, finalScore: 16, totalScore: 81, grade: calculateThaiGrade(81), traitsLevel: 3, rtwLevel: 3, specialStatus: 'NONE' },
      { id: 'grd-3', courseId: 'crs-cs6', studentId: 'stu-3', indicatorScoresJson: { 'ว 4.2 ป.6/1': 15, 'ว 4.2 ป.6/2': 15, 'ว 4.2 ป.6/3': 16 }, formativeTotal: 46, midtermScore: 14, finalScore: 15, totalScore: 75, grade: calculateThaiGrade(75), traitsLevel: 3, rtwLevel: 2, specialStatus: 'NONE' },
      { id: 'grd-4', courseId: 'crs-cs6', studentId: 'stu-4', indicatorScoresJson: { 'ว 4.2 ป.6/1': 14, 'ว 4.2 ป.6/2': 13, 'ว 4.2 ป.6/3': 14 }, formativeTotal: 41, midtermScore: 13, finalScore: 13, totalScore: 67, grade: calculateThaiGrade(67), traitsLevel: 2, rtwLevel: 2, specialStatus: 'NONE' },
      { id: 'grd-5', courseId: 'crs-cs6', studentId: 'stu-5', indicatorScoresJson: { 'ว 4.2 ป.6/1': 16, 'ว 4.2 ป.6/2': 17, 'ว 4.2 ป.6/3': 15 }, formativeTotal: 48, midtermScore: 15, finalScore: 15, totalScore: 78, grade: calculateThaiGrade(78), traitsLevel: 3, rtwLevel: 3, specialStatus: 'NONE' },
    ],
    homeVisits: [
      {
        id: 'hv-1',
        studentId: 'stu-1',
        visitDate: '2026-11-22',
        latitude: 18.8124,
        longitude: 100.8152,
        addressText: 'บ้านหาดเค็ด หมู่ 1 ต.เมืองจัง อ.ภูเพียง จ.น่าน',
        summaryNote: 'ครอบครัวสนับสนุนการเรียนรู้ สนใจกิจกรรมหุ่นยนต์และโครงงาน AI',
        photoUrlsJson: [],
        sdqRiskLevel: 'NORMAL',
        recordedById: 'usr-super-admin',
      },
      {
        id: 'hv-2',
        studentId: 'stu-4',
        visitDate: '2026-11-24',
        latitude: 18.8091,
        longitude: 100.8195,
        addressText: 'บ้านหาดเค็ด หมู่ 1 ต.เมืองจัง อ.ภูเพียง จ.น่าน',
        summaryNote: 'ต้องติดตามเรื่องการมาเรียนช่วงเช้า ประสานผู้ปกครองดูแลตารางนอน',
        photoUrlsJson: [],
        sdqRiskLevel: 'RISK',
        recordedById: 'usr-super-admin',
      },
    ],
    innovations: [
      {
        id: 'inno-lychee',
        code: 'INNO-LYCHEE-2569',
        title: 'นวัตกรรม "น้องลิ้นจี่" — ผู้ช่วยอัจฉริยะและสื่อการเรียนรู้เชิงรุกสำหรับผู้เรียน',
        category: 'NONG_LYCHEE',
        projectGroup: 'นวัตกรรมหลัก KRUPOCK.COM',
        summary:
          'บูรณาการโปรเจกต์ "น้องลิ้นจี่" เข้าสู่ระบบการสอนของโรงเรียนบ้านหาดเค็ด ใช้แนวคิด Active Learning ร่วมกับเทคโนโลยีดิจิทัลและ AI ตามวงจร PDCA',
        pdcaProgress: 90,
        pdcaJson: {
          plan: 'วิเคราะห์บริบทผู้เรียนและออกแบบบทบาทนวัตกรรม "น้องลิ้นจี่"',
          do: 'ทดลองใช้สอนจริงในระดับชั้นประถมศึกษาและมัธยมศึกษาตอนต้น',
          check: 'วัดผลคะแนนพัฒนาการและความพึงพอใจเทียบตัวชี้วัด สพฐ.',
          act: 'ปรับปรุงชุดกิจกรรมและเผยแพร่บน Public Showcase ของครูผู้จัดทำ',
        },
        obecStandardsTags: ['มาตรฐานที่ 1 คุณภาพของผู้เรียน', 'มาตรฐานที่ 3 การสอนเน้นผู้เรียนเป็นสำคัญ'],
        vpaIndicator: 'วPA ด้านที่ 2 การสร้างและพัฒนานวัตกรรม',
        academicYear: '2569',
        isPublicShowcase: true,
        awardsJson: [{ level: 'เขตพื้นที่การศึกษา', title: 'ผลงานนวัตกรรมดีเด่น สพป.น่าน เขต 1', year: '2569' }],
        leadTeacherId: 'usr-super-admin',
        status: 'PUBLISHED',
        createdAt: '2026-11-20',
      },
      {
        id: 'inno-kidbright',
        code: 'INNO-STEM-2569',
        title: 'ชุดฝึกโค้ดดิ้ง KidBright Smart Classroom (if-else & IoT Sensor)',
        category: 'STEM',
        projectGroup: 'โครงงาน STEM & Coding',
        summary: 'สื่อการเรียนรู้การเขียนโปรแกรมควบคุมเซนเซอร์สำหรับนักเรียนชั้น ป.5–ม.3 พร้อม Rubric 4 ระดับ',
        pdcaProgress: 80,
        pdcaJson: {
          plan: 'จัดทำใบงานอินโฟกราฟิกและเกณฑ์ประเมิน Rubric 4 ระดับ',
          do: 'จัดกิจกรรมการเรียนรู้ในรายวิชาวิทยาการคำนวณ',
          check: 'ประเมินชิ้นงานและการแก้ปัญหาเชิงตรรกะของนักเรียน',
          act: 'ต่อยอดเข้าประกวดศิลปหัตถกรรมนักเรียน',
        },
        obecStandardsTags: ['มาตรฐานที่ 1 คุณภาพของผู้เรียน'],
        vpaIndicator: 'วPA ด้านที่ 1 การจัดการเรียนรู้',
        academicYear: '2569',
        isPublicShowcase: true,
        awardsJson: [{ level: 'กลุ่มโรงเรียน', title: 'รางวัลเหรียญทอง กิจกรรม Coding', year: '2569' }],
        leadTeacherId: 'usr-lead',
        status: 'PUBLISHED',
        createdAt: '2026-11-24',
      },
      {
        id: 'inno-local',
        code: 'INNO-WISDOM-2569',
        title: 'แผนที่ดิจิทัลภูมิปัญญาท้องถิ่นชุมชนหาดเค็ด (Google Site & Web)',
        category: 'LOCAL_WISDOM',
        projectGroup: 'บูรณาการท้องถิ่น ม.3',
        summary: 'นักเรียน ม.3 สร้างเว็บไซต์รวบรวมอาชีพและภูมิปัญญาชุมชนบ้านหาดเค็ด ตำบลเมืองจัง',
        pdcaProgress: 65,
        pdcaJson: {
          plan: 'วางผังข้อมูลชุมชนและแบบสัมภาษณ์ปราชญ์ชาวบ้าน',
          do: 'ลงพื้นที่สัมภาษณ์และออกแบบหน้าเว็บ',
          check: 'ตรวจสอบความถูกต้องของข้อมูลและลิงก์ส่งงาน',
          act: 'เตรียมเปิดเผยแพร่สาธารณะปลายภาคเรียน',
        },
        obecStandardsTags: ['มาตรฐานที่ 3 การสอนเน้นผู้เรียนเป็นสำคัญ'],
        vpaIndicator: 'วPA การมีส่วนร่วมกับชุมชน',
        academicYear: '2569',
        isPublicShowcase: false,
        awardsJson: [],
        leadTeacherId: 'usr-super-admin',
        status: 'ACTIVE',
        createdAt: '2026-11-28',
      },
    ],
    assets: [
      {
        id: 'ast-1',
        assetCode: 'หค.6730-0100-001/2562',
        name: 'โปรเจคเตอร์ Viewsonics',
        brandModel: 'Viewsonics',
        category: 'เครื่องไฟฟ้าและอิเล็กทรอนิกส์',
        assetKind: 'DURABLE_ASSET',
        qty: 1,
        unit: 'เครื่อง',
        unitPrice: 12000,
        totalValue: 12000,
        location: 'ห้องคอมพิวเตอร์',
        custodianName: 'นายปิยะพันธุ์ ขันไร่',
        budgetSource: 'เงินบริจาค',
        acquiredDate: '2019-01-30',
        qrPayload: 'KRUPOCK://ASSET/หค.6730-0100-001/2562',
        conditionStatus: 'NORMAL',
      },
      {
        id: 'ast-2',
        assetCode: 'หค.7440-0101-011/2568',
        name: 'คอมพิวเตอร์ตั้งโต๊ะ Asus',
        brandModel: 'Asus All-in-One',
        category: 'ครุภัณฑ์คอมพิวเตอร์',
        assetKind: 'DURABLE_ASSET',
        qty: 1,
        unit: 'เครื่อง',
        unitPrice: 15990,
        totalValue: 15990,
        location: 'ชั้นประถมศึกษาปีที่ 1',
        custodianName: 'นางเบญจววรณ อุ่นกาศ',
        budgetSource: 'เงินงบประมาณ',
        acquiredDate: '2025-09-27',
        qrPayload: 'KRUPOCK://ASSET/หค.7440-0101-011/2568',
        conditionStatus: 'NORMAL',
      },
      {
        id: 'ast-3',
        assetCode: 'หค.7440-0101-012/2568',
        name: 'คอมพิวเตอร์ตั้งโต๊ะ Asus',
        brandModel: 'Asus All-in-One',
        category: 'ครุภัณฑ์คอมพิวเตอร์',
        assetKind: 'DURABLE_ASSET',
        qty: 1,
        unit: 'เครื่อง',
        unitPrice: 15990,
        totalValue: 15990,
        location: 'ชั้นประถมศึกษาปีที่ 2',
        custodianName: 'นางวาสนา ไชยเลิศ',
        budgetSource: 'เงินงบประมาณ',
        acquiredDate: '2025-09-28',
        qrPayload: 'KRUPOCK://ASSET/หค.7440-0101-012/2568',
        conditionStatus: 'NORMAL',
      },
      {
        id: 'ast-4',
        assetCode: 'หค.3220-0301-005/2568',
        name: 'MAKITA M3600B เครื่องเร้าเตอร์ 1/2"',
        brandModel: 'MAKITA',
        category: 'อุปกรณ์และเครื่องจักรงานไม้',
        assetKind: 'DURABLE_ASSET',
        qty: 1,
        unit: 'เครื่อง',
        unitPrice: 4890,
        totalValue: 4890,
        location: 'ห้องงานไม้',
        custodianName: 'นายจักรกฤษณ์ เพชรไชย',
        budgetSource: 'เงินบริจาค',
        acquiredDate: '2025-11-24',
        qrPayload: 'KRUPOCK://ASSET/หค.3220-0301-005/2568',
        conditionStatus: 'REPAIRING',
      },
    ],
    assetTransactions: [
      {
        id: 'tx-1',
        assetId: 'ast-1',
        txType: 'BORROW',
        borrowerName: 'นางสาวอนุสรา อนันต์',
        txDate: '2026-11-15T09:00:00Z',
        dueDate: '2026-11-25T16:00:00Z',
        note: 'ใช้ประกอบการประชุมวิชาการ (เกินกำหนดคืน)',
      },
    ],
    procurements: [
      {
        id: 'proc-1',
        poNumber: '1/2570',
        memoSeries: '19-22/2570',
        orderSeries: '190-191/2569',
        bookVolume: '01/2570',
        pageRange: '1-10',
        egpProjectNo: '-',
        egpContractControlNo: '-',
        egpInspectControlNo: '-',
        title: 'จัดซื้อเวชภัณฑ์ยาสามัญประจำห้องพยาบาล',
        method: 'SPECIFIC',
        budgetSource: 'เงินอุดหนุนรายหัว',
        vendorName: 'ร้านนราน่านเจ้าการยา (นางธนพร ดวงตา)',
        vendorTaxId: '',
        totalAmount: 1707,
        itemsJson: [{ itemName: 'เวชภัณฑ์ยาสามัญประจำห้องพยาบาล', specification: 'ตามใบสั่งซื้อ 1/2570', qty: 1, unit: 'ชุด', unitPrice: 1707 }],
        committeeJson: { specMaker: 'น.ส.เสาวนีย์ เทพคำ', inspectorChair: 'นางดรุณีรัตน์ อุตสาห์', inspectors: ['นางดรุณีรัตน์ อุตสาห์'] },
        workflowStatus: 'COMPLETED',
        requestedById: 'usr-super-admin',
        approvedAt: '2026-11-23',
        executiveComment: 'อนุมัติตามระเบียบ และตรวจรับเรียบร้อย',
        createdAt: '2026-11-20',
      },
      {
        id: 'proc-2',
        poNumber: '2/2570',
        memoSeries: '23-26/2570',
        orderSeries: '192-193/2569',
        bookVolume: '01/2570',
        pageRange: '11-20',
        egpProjectNo: '69119488315',
        egpContractControlNo: '691114420879',
        egpInspectControlNo: '6911A1610591',
        title: 'โครงการพัฒนาหลักสูตรสถานศึกษาและกระบวนการเรียนรู้ (28 รายการ)',
        method: 'SPECIFIC',
        budgetSource: 'เงินอุดหนุนรายหัว (เรียนฟรี 15 ปี)',
        vendorName: 'ห้างหุ้นส่วนจำกัด เทพฐานะกิจ กรุ๊ป',
        vendorTaxId: '3559900044380',
        totalAmount: 6310,
        itemsJson: [{ itemName: 'วัสดุการเรียนรู้และกระดาษ A4 (28 รายการ)', specification: 'ตามใบสั่งซื้อ 2/2570', qty: 28, unit: 'รายการ', unitPrice: 6310 }],
        committeeJson: { specMaker: 'นางสาวเสาวนีย์ เทพคำ', inspectorChair: 'นางสาวอนุสรา อนันต์', inspectors: ['นางสาวอนุสรา อนันต์'] },
        workflowStatus: 'PENDING_APPROVAL',
        requestedById: 'usr-super-admin',
        executiveComment: '',
        createdAt: '2026-11-26',
      },
      {
        id: 'proc-3',
        poNumber: '3/2570',
        memoSeries: '27-30/2570',
        orderSeries: '196-197/2569',
        bookVolume: '01/2570',
        pageRange: '21-30',
        egpProjectNo: 'รอกรอก e-GP',
        egpContractControlNo: '',
        egpInspectControlNo: '',
        title: 'โครงการแข่งขันทักษะวิชาการและศิลปหัตถกรรมนักเรียน',
        method: 'SPECIFIC',
        budgetSource: 'เงินอุดหนุนรายหัว',
        vendorName: 'ห้างหุ้นส่วนจำกัด เทพฐานะกิจ กรุ๊ป',
        vendorTaxId: '3559900044380',
        totalAmount: 6000,
        itemsJson: [{ itemName: 'วัสดุสนับสนุนการแข่งขันทักษะวิชาการ', specification: 'ตามใบสั่งซื้อ 3/2570', qty: 1, unit: 'ชุด', unitPrice: 6000 }],
        committeeJson: { specMaker: 'นางศศิธรวรรณ จิตต์สม', inspectorChair: 'นางวาสนา ไชยเลิศ', inspectors: ['นางวาสนา ไชยเลิศ'] },
        workflowStatus: 'PENDING_APPROVAL',
        requestedById: 'usr-teacher',
        executiveComment: '',
        createdAt: '2026-12-01',
      },
    ],
    generalTasks: [
      {
        id: 'tsk-sonytfp-1',
        code: 'SONY-TFP-01',
        pillarTag: 'SONY_TFP',
        title: 'ระบบงาน Sony TFP (กลุ่มงานบริหารและอื่นๆ — KRUPOCK.COM)',
        description:
          'บูรณาการงาน Sony TFP เข้าสู่แพลตฟอร์ม KRUPOCK.COM สำหรับบันทึกข้อมูล ติดตามผล และสรุปรายงานร่วมกับโครงการสถานศึกษา',
        obecStandard: 'STD_2_MANAGEMENT',
        budgetAmount: 15000,
        spentAmount: 9200,
        kanbanStatus: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-12-20',
        assignedToId: 'usr-super-admin',
        customFields: {
          workspace: 'Sony TFP',
          owner: 'นายปิยะพันธุ์ ขันไร่ (KRUPOCK.COM)',
          platform: 'Sony TFP Integration',
        },
        createdAt: '2026-11-28',
      },
      {
        id: 'tsk-proj-1',
        code: 'PROJ-STD1-01',
        pillarTag: 'SCHOOL_PROJECT',
        title: 'โครงการยกระดับผลสัมฤทธิ์ทางการเรียน & แปรงฟันดื่มนม V4',
        description: 'ติดตามภาวะโภชนาการและพัฒนาการด้านวิชาการของผู้เรียน',
        obecStandard: 'STD_1_LEARNER',
        budgetAmount: 25000,
        spentAmount: 18500,
        kanbanStatus: 'DONE',
        priority: 'MEDIUM',
        dueDate: '2026-12-15',
        assignedToId: 'usr-lead',
        customFields: { referenceSheet: 'แปรงฟันดื่มนมV4' },
        createdAt: '2026-11-18',
      },
      {
        id: 'tsk-duty-1',
        code: 'DUTY-01',
        pillarTag: 'GENERAL_DUTY',
        title: 'ปฏิบัติหน้าที่เวรประจำวัน & ตรวจเช็กความพร้อมห้องคอมพิวเตอร์',
        description: 'บันทึกสภาพอุปกรณ์และสรุปรายงานประจำสัปดาห์เสนอฝ่ายบริหาร',
        obecStandard: 'STD_3_TEACHING',
        budgetAmount: 0,
        spentAmount: 0,
        kanbanStatus: 'TODO',
        priority: 'MEDIUM',
        dueDate: today,
        orderNumber: 'คำสั่ง 188/2569',
        assignedToId: 'usr-teacher',
        customFields: {},
        createdAt: today,
      },
    ],
    auditLogs: [
      {
        id: 'aud-seed-1',
        userId: 'usr-super-admin',
        userName: 'นายปิยะพันธุ์ ขันไร่',
        userRole: 'SUPER_ADMIN',
        action: 'CREATE',
        module: 'SYSTEM',
        entityType: 'PlatformInit',
        summary: 'จัดทำระบบ KRUPOCK.COM รวม 4 เสาหลัก (ปพ.5, น้องลิ้นจี่, พัสดุ, Sony TFP) เสร็จสมบูรณ์',
        createdAt: nowIso,
      },
    ],
  };
}

let cachedDb: PlatformDatabase | null = null;
let pendingTursoPromise: Promise<void> | null = null;
let dirtyForRemoteSync = false;
let lastTursoSyncAt = 0;
let lastRemoteUpdatedAt: string | null = null;
let inFlightHydratePromise: Promise<void> | null = null;
let localFlushTimer: ReturnType<typeof setTimeout> | null = null;

// Warm serverless RAM cache window (10s): avoids hitting Supabase on rapid tab switches/parallel page fetches.
// Beyond 10s, a lightweight conditional ?since=<updatedAt> check (60 bytes) verifies freshness without transferring 574 KB!
const WARM_CACHE_TTL_MS = 10_000;

function runAllDefaults(target: PlatformDatabase): boolean {
  ensureProcurementDefaults(target);
  ensureCmsDefaults(target);
  ensureLycheeDefaults(target);
  ensurePp5Defaults(target);
  ensureTimetableRosterDefaults(target);
  ensureMasterDirectoryDefaults(target);
  ensureCurriculumReportDefaults(target);
  ensureHealthMilkDefaults(target);
  ensureSavingsDefaults(target);
  ensureAssetRegistryDefaults(target);
  ensureIotFarmDefaults(target);
  ensureTalentScreeningDefaults(target);
  ensureAiVoicePlatformDefaults(target);
  ensureHomeVisitGisDefaults(target);
  ensureRbacBackupDefaults(target);
  const dedup = deduplicatePp5DocumentsInPlace(target);
  ensureTimetableTermSnapshotsSync(target);
  return dedup.mergedGroupsCount > 0;
}

/**
 * Purges all placeholder/demo seed records so the database holds only authentic school data.
 * Called automatically when initializing a fresh production Supabase DB or on demand by Super Admin.
 */
export function purgeDemoDataInPlace(
  db: PlatformDatabase,
  mode: 'PURGE_DEMO_ONLY' | 'CLEAN_SLATE_ALL' = 'PURGE_DEMO_ONLY'
): { clearedTables: string[]; keptAuthentic: string[] } {
  const nowIso = new Date().toISOString();
  db.demoDataPurgedAt = nowIso;

  // Always clear legacy/placeholder mock arrays
  db.students = [];
  db.attendanceRecords = [];
  db.gradebookScores = [];
  db.homeVisits = [];
  db.assets = [];
  db.assetTransactions = [];
  db.procurements = [];
  db.procurementCodes = [];
  db.innovations = [];
  db.generalTasks = (db.generalTasks || []).filter((t) => t.pillarTag === 'CUSTOM_PAGE');
  db.academicDocuments = [];
  db.teacherTimetableSlots = [];
  db.dailyMilkLogs = [];
  db.monthlyGrowthRecords = [];
  db.savingsReportArchives = [];
  db.schoolStudentReportCards = [];
  db.iotFarmProjects = [];
  db.iotTelemetryPoints = [];
  db.iotWateringLogs = [];
  db.lycheeChatLogs = [];
  db.cmsPublicContents = [];

  // Keep only active Super Admin + Teacher staff accounts (drop legacy executive/lead/student demo logins)
  db.users = db.users.filter(
    (u) => u.role === 'SUPER_ADMIN' || u.role === 'TEACHER_STAFF'
  );

  const clearedTables = [
    'procurements (จัดซื้อจัดจ้างตัวอย่าง)',
    'procurementCodes (ทะเบียนคุมตัวอย่าง)',
    'innovations (นวัตกรรมตัวอย่าง)',
    'generalTasks (งานทั่วไป/โครงการตัวอย่าง)',
    'academicDocuments (ปพ.5 ตัวอย่าง)',
    'teacherTimetableSlots (ตารางสอนตัวอย่าง)',
    'dailyMilkLogs & monthlyGrowthRecords (บันทึกนม/น้ำหนักตัวอย่าง)',
    'iotFarmProjects & telemetry (IoT ตัวอย่าง)',
    'legacy students / attendance / gradebook / homeVisits / assets',
    'schoolStudentReportCards & savingsReportArchives',
  ];

  let keptAuthentic: string[];

  if (mode === 'CLEAN_SLATE_ALL') {
    db.schoolMasterStudents = [];
    db.masterStudents2569T2Synced = true;
    db.studentSavingEntries = [];
    db.savingsP4AuthenticSynced = true;
    db.savingsSamplePurgedV2 = true;
    db.assetRegistryItems = [];
    db.assetRepairRequests = [];
    db.assetInspectionLogs = [];
    db.assetReportSnapshots = [];
    db.studentHomeVisitGis = [];
    db.schoolTermRosterSnapshots = [];
    db.generalTasks = [];
    clearedTables.push(
      'schoolMasterStudents (ล้างรายชื่อนักเรียนทั้งหมด)',
      'studentSavingEntries (ล้างรายการออมเงินทั้งหมด)',
      'assetRegistryItems (ล้างรายการครุภัณฑ์ทั้งหมด)',
      'studentHomeVisitGis (ล้างพิกัดเยี่ยมบ้านทั้งหมด)'
    );
    keptAuthentic = [
      'บัญชีผู้ดูแลระบบสูงสุด (Super Admin) & ครูประจำชั้น',
      'โครงสร้างเมนู LMS/CMS และตั้งค่าสถานศึกษา',
      'โครงสร้างหลักสูตร สพฐ. ป.1–ม.3 (รวมวิทยาการคำนวณ & ออกแบบเทคโนโลยี)',
    ];
  } else {
    // Purge ALL sample savings entries across every grade so teachers start clean with real entries only
    db.studentSavingEntries = [];
    db.savingsP4AuthenticSynced = true;
    db.savingsSamplePurgedV2 = true;
    clearedTables.push('studentSavingEntries (ล้างข้อมูลตัวอย่างการออมเงินทุกชั้น)');
    keptAuthentic = [
      `รายชื่อนักเรียนจริงโรงเรียนบ้านหาดเค็ด (${(db.schoolMasterStudents || []).filter((s) => s.status === 'ACTIVE').length} คน · อ.3–ม.3)`,
      `ครุภัณฑ์จริงจากไฟล์ทะเบียนโรงเรียน (${(db.assetRegistryItems || []).length} รายการ)`,
      `โครงสร้างหลักสูตร สพฐ. ป.1–ม.3 รวมวิทยาการคำนวณ & การออกแบบเทคโนโลยี (${(db.schoolCurriculumSubjects || []).length} รายวิชา)`,
      `พิกัด GIS เยี่ยมบ้านนักเรียน (${(db.studentHomeVisitGis || []).length} จุด)`,
    ];
  }

  return { clearedTables, keptAuthentic };
}

export async function hydrateStoreFromTursoIfNeeded(force = false): Promise<void> {
  const useSupa = isSupabaseConfigured();
  const useTurso = !useSupa && isTursoConfigured();
  if (!useSupa && !useTurso) return;

  // Never overwrite pending unsaved mutations on this instance
  if (dirtyForRemoteSync || pendingTursoPromise) return;
  if (!force && cachedDb && Date.now() - lastTursoSyncAt < WARM_CACHE_TTL_MS) return;

  // Coalesce concurrent requests (e.g. 5 parallel API calls on page load share ONE Supabase check!)
  if (inFlightHydratePromise) {
    await inFlightHydratePromise;
    return;
  }

  inFlightHydratePromise = (async () => {
    try {
      if (useSupa) {
        const res = await loadDbFromSupabaseConditional(force ? null : lastRemoteUpdatedAt);
        if (res.unchanged && cachedDb) {
          lastTursoSyncAt = Date.now();
          if (res.updatedAt) lastRemoteUpdatedAt = res.updatedAt;
          return;
        }
        if (res.found && res.payload) {
          const mergedDuplicates = runAllDefaults(res.payload);
          cachedDb = res.payload;
          lastTursoSyncAt = Date.now();
          lastRemoteUpdatedAt = res.updatedAt;
          if (mergedDuplicates) {
            const savedAt = await saveDbToSupabase(res.payload);
            if (savedAt) lastRemoteUpdatedAt = savedAt;
          }
          return;
        }
      } else {
        const remote = await loadDbFromTurso();
        if (remote) {
          const mergedDuplicates = runAllDefaults(remote);
          cachedDb = remote;
          lastTursoSyncAt = Date.now();
          if (mergedDuplicates) {
            await saveDbToTurso(remote);
          }
          return;
        }
      }

      // First-ever boot on a fresh cloud DB: initialize clean production DB (zero demo data!)
      const seed = getDb();
      if (useSupa && !seed.demoDataPurgedAt) {
        purgeDemoDataInPlace(seed, 'PURGE_DEMO_ONLY');
      }
      if (useSupa) {
        const savedAt = await saveDbToSupabase(seed);
        if (savedAt) lastRemoteUpdatedAt = savedAt;
      } else {
        await saveDbToTurso(seed);
      }
      lastTursoSyncAt = Date.now();
    } catch (err) {
      console.warn('Remote DB hydrate skipped, falling back to local store:', err);
    } finally {
      inFlightHydratePromise = null;
    }
  })();

  await inFlightHydratePromise;
}

export function hasPendingTursoWrite(): boolean {
  return dirtyForRemoteSync || pendingTursoPromise !== null;
}

/**
 * Coalesces ALL saveDb() + logAudit() mutations made during a single HTTP request
 * into ONE atomic Supabase write instead of double-writing 574 KB back-to-back!
 */
export async function flushPendingTursoWrites(): Promise<void> {
  if (localFlushTimer) {
    clearTimeout(localFlushTimer);
    localFlushTimer = null;
  }

  if (pendingTursoPromise) {
    try {
      await pendingTursoPromise;
    } catch (err) {
      console.error('Remote DB write error:', err);
    }
  }

  while (dirtyForRemoteSync && cachedDb) {
    dirtyForRemoteSync = false;
    const snapshot = cachedDb;
    const run = (async () => {
      if (isSupabaseConfigured()) {
        const savedAt = await saveDbToSupabase(snapshot);
        if (savedAt) lastRemoteUpdatedAt = savedAt;
        lastTursoSyncAt = Date.now();
      } else if (isTursoConfigured()) {
        await saveDbToTurso(snapshot);
        lastTursoSyncAt = Date.now();
      }
    })();

    pendingTursoPromise = run;
    try {
      await run;
    } catch (err) {
      console.error('Remote DB write error:', err);
    } finally {
      if (pendingTursoPromise === run) {
        pendingTursoPromise = null;
      }
    }
  }
}

export function getDb(): PlatformDatabase {
  if (cachedDb) {
    runAllDefaults(cachedDb);
    return cachedDb;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    cachedDb = createInitialDb();
    runAllDefaults(cachedDb);
    fs.writeFileSync(DB_FILE, JSON.stringify(cachedDb, null, 2), 'utf8');
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    cachedDb = JSON.parse(raw) as PlatformDatabase;
    runAllDefaults(cachedDb);
    return cachedDb;
  } catch {
    cachedDb = createInitialDb();
    runAllDefaults(cachedDb);
    fs.writeFileSync(DB_FILE, JSON.stringify(cachedDb, null, 2), 'utf8');
    return cachedDb;
  }
}

export function saveDb(db: PlatformDatabase): void {
  cachedDb = db;
  if (!process.env.VERCEL) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  }

  if (isSupabaseConfigured() || isTursoConfigured()) {
    dirtyForRemoteSync = true;
    lastTursoSyncAt = Date.now();
    // On non-Vercel local server, schedule a quick coalesced flush if handler doesn't flush via res.json
    if (!process.env.VERCEL && !localFlushTimer) {
      localFlushTimer = setTimeout(() => {
        localFlushTimer = null;
        void flushPendingTursoWrites();
      }, 30);
    }
  }
}

export function logAudit(
  actor: Pick<UserEntity, 'id' | 'fullName' | 'role'> | { id: string | null; fullName: string; role: RoleCode },
  action: AuditActionType,
  module: string,
  entityType: string,
  summary: string,
  entityId?: string,
  metadata?: Record<string, unknown>
): void {
  const db = getDb();
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: actor.id,
    userName: actor.fullName,
    userRole: actor.role,
    action,
    module,
    entityType,
    entityId,
    summary,
    metadata,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
  saveDb(db);
}
