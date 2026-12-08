import type {
  DailyMilkLogEntity,
  MilkIntakeStatus,
  MonthlyGrowthRecordEntity,
  MophHfaStatus,
  MophWfhStatus,
  PlatformDatabase,
} from '../types/storeTypes.js';

export type SchoolLevelGroupKey =
  | 'EARLY_CHILDHOOD'
  | 'LOWER_PRIMARY'
  | 'UPPER_PRIMARY'
  | 'LOWER_SECONDARY';

export const SCHOOL_LEVEL_GROUPS: Array<{
  key: SchoolLevelGroupKey;
  labelTh: string;
  grades: string[];
}> = [
  { key: 'EARLY_CHILDHOOD', labelTh: 'ปฐมวัย (อ.2–อ.3)', grades: ['อ.2', 'อ.3'] },
  { key: 'LOWER_PRIMARY', labelTh: 'ประถมศึกษาตอนต้น (ป.1–ป.3)', grades: ['ป.1', 'ป.2', 'ป.3'] },
  { key: 'UPPER_PRIMARY', labelTh: 'ประถมศึกษาตอนปลาย (ป.4–ป.6)', grades: ['ป.4', 'ป.5', 'ป.6'] },
  { key: 'LOWER_SECONDARY', labelTh: 'มัธยมศึกษาตอนต้น (ม.1–ม.3)', grades: ['ม.1', 'ม.2', 'ม.3'] },
];

export function getLevelGroupForGrade(gradeLevel: string): SchoolLevelGroupKey {
  for (const g of SCHOOL_LEVEL_GROUPS) {
    if (g.grades.includes(gradeLevel)) return g.key;
  }
  return 'LOWER_SECONDARY';
}

interface GradeGrowthRef {
  // MOPH Thailand BMI-for-age / Weight-for-Height reference thresholds
  bmiThin: number;
  bmiSlightlyThin: number;
  bmiChubby: number;
  bmiOverweight: number;
  bmiObese: number;
  // MOPH Thailand Height-for-Age reference (cm)
  hShort: number;
  hSlightlyShort: number;
  hSlightlyTall: number;
  hTall: number;
  // Median baseline for realistic seed data
  medianWeight: number;
  medianHeight: number;
}

/**
 * Thai Ministry of Public Health (กรมอนามัย กระทรวงสาธารณสุข) Reference Growth Bands
 * mapped cleanly to OBEC school grade ages (อ.2 ~ 4.5 yrs -> ม.3 ~ 14.5 yrs).
 */
const MOPH_GRADE_REF: Record<string, { M: GradeGrowthRef; F: GradeGrowthRef }> = {
  'อ.2': {
    M: { bmiThin: 13.4, bmiSlightlyThin: 14.1, bmiChubby: 16.9, bmiOverweight: 18.0, bmiObese: 19.3, hShort: 97, hSlightlyShort: 101, hSlightlyTall: 111, hTall: 116, medianWeight: 17.5, medianHeight: 106 },
    F: { bmiThin: 13.1, bmiSlightlyThin: 13.8, bmiChubby: 16.7, bmiOverweight: 17.9, bmiObese: 19.2, hShort: 96, hSlightlyShort: 100, hSlightlyTall: 110, hTall: 115, medianWeight: 17.0, medianHeight: 105 },
  },
  'อ.3': {
    M: { bmiThin: 13.2, bmiSlightlyThin: 14.0, bmiChubby: 17.0, bmiOverweight: 18.2, bmiObese: 19.6, hShort: 103, hSlightlyShort: 107, hSlightlyTall: 118, hTall: 123, medianWeight: 19.5, medianHeight: 113 },
    F: { bmiThin: 12.9, bmiSlightlyThin: 13.7, bmiChubby: 16.8, bmiOverweight: 18.0, bmiObese: 19.5, hShort: 102, hSlightlyShort: 106, hSlightlyTall: 117, hTall: 122, medianWeight: 19.0, medianHeight: 112 },
  },
  'ป.1': {
    M: { bmiThin: 13.3, bmiSlightlyThin: 14.1, bmiChubby: 17.4, bmiOverweight: 18.7, bmiObese: 20.3, hShort: 109, hSlightlyShort: 113, hSlightlyTall: 125, hTall: 130, medianWeight: 22.0, medianHeight: 119 },
    F: { bmiThin: 13.0, bmiSlightlyThin: 13.8, bmiChubby: 17.2, bmiOverweight: 18.5, bmiObese: 20.1, hShort: 108, hSlightlyShort: 112, hSlightlyTall: 124, hTall: 129, medianWeight: 21.2, medianHeight: 118 },
  },
  'ป.2': {
    M: { bmiThin: 13.5, bmiSlightlyThin: 14.3, bmiChubby: 17.9, bmiOverweight: 19.3, bmiObese: 21.1, hShort: 114, hSlightlyShort: 119, hSlightlyTall: 131, hTall: 136, medianWeight: 25.0, medianHeight: 125 },
    F: { bmiThin: 13.2, bmiSlightlyThin: 14.0, bmiChubby: 17.6, bmiOverweight: 19.0, bmiObese: 20.8, hShort: 113, hSlightlyShort: 118, hSlightlyTall: 130, hTall: 135, medianWeight: 24.2, medianHeight: 124 },
  },
  'ป.3': {
    M: { bmiThin: 13.7, bmiSlightlyThin: 14.6, bmiChubby: 18.5, bmiOverweight: 20.1, bmiObese: 22.0, hShort: 120, hSlightlyShort: 125, hSlightlyTall: 137, hTall: 143, medianWeight: 28.0, medianHeight: 131 },
    F: { bmiThin: 13.5, bmiSlightlyThin: 14.3, bmiChubby: 18.2, bmiOverweight: 19.8, bmiObese: 21.7, hShort: 119, hSlightlyShort: 124, hSlightlyTall: 137, hTall: 143, medianWeight: 27.5, medianHeight: 130 },
  },
  'ป.4': {
    M: { bmiThin: 14.0, bmiSlightlyThin: 14.9, bmiChubby: 19.2, bmiOverweight: 20.9, bmiObese: 23.0, hShort: 125, hSlightlyShort: 130, hSlightlyTall: 143, hTall: 149, medianWeight: 31.5, medianHeight: 137 },
    F: { bmiThin: 13.8, bmiSlightlyThin: 14.7, bmiChubby: 18.9, bmiOverweight: 20.6, bmiObese: 22.7, hShort: 125, hSlightlyShort: 130, hSlightlyTall: 144, hTall: 150, medianWeight: 31.0, medianHeight: 137 },
  },
  'ป.5': {
    M: { bmiThin: 14.4, bmiSlightlyThin: 15.3, bmiChubby: 19.9, bmiOverweight: 21.7, bmiObese: 23.9, hShort: 130, hSlightlyShort: 136, hSlightlyTall: 150, hTall: 156, medianWeight: 35.5, medianHeight: 143 },
    F: { bmiThin: 14.2, bmiSlightlyThin: 15.1, bmiChubby: 19.7, bmiOverweight: 21.5, bmiObese: 23.7, hShort: 131, hSlightlyShort: 137, hSlightlyTall: 151, hTall: 157, medianWeight: 35.5, medianHeight: 144 },
  },
  'ป.6': {
    M: { bmiThin: 14.8, bmiSlightlyThin: 15.8, bmiChubby: 20.6, bmiOverweight: 22.5, bmiObese: 24.8, hShort: 136, hSlightlyShort: 142, hSlightlyTall: 157, hTall: 164, medianWeight: 40.5, medianHeight: 149 },
    F: { bmiThin: 14.7, bmiSlightlyThin: 15.7, bmiChubby: 20.5, bmiOverweight: 22.4, bmiObese: 24.6, hShort: 138, hSlightlyShort: 144, hSlightlyTall: 157, hTall: 163, medianWeight: 40.5, medianHeight: 150 },
  },
  'ม.1': {
    M: { bmiThin: 15.3, bmiSlightlyThin: 16.4, bmiChubby: 21.4, bmiOverweight: 23.4, bmiObese: 25.8, hShort: 142, hSlightlyShort: 149, hSlightlyTall: 164, hTall: 171, medianWeight: 46.5, medianHeight: 156 },
    F: { bmiThin: 15.2, bmiSlightlyThin: 16.3, bmiChubby: 21.3, bmiOverweight: 23.2, bmiObese: 25.5, hShort: 143, hSlightlyShort: 149, hSlightlyTall: 161, hTall: 167, medianWeight: 45.5, medianHeight: 155 },
  },
  'ม.2': {
    M: { bmiThin: 15.9, bmiSlightlyThin: 17.0, bmiChubby: 22.1, bmiOverweight: 24.1, bmiObese: 26.6, hShort: 149, hSlightlyShort: 156, hSlightlyTall: 170, hTall: 177, medianWeight: 52.0, medianHeight: 163 },
    F: { bmiThin: 15.7, bmiSlightlyThin: 16.8, bmiChubby: 21.9, bmiOverweight: 23.9, bmiObese: 26.3, hShort: 146, hSlightlyShort: 152, hSlightlyTall: 164, hTall: 169, medianWeight: 49.0, medianHeight: 158 },
  },
  'ม.3': {
    M: { bmiThin: 16.5, bmiSlightlyThin: 17.6, bmiChubby: 22.8, bmiOverweight: 24.8, bmiObese: 27.3, hShort: 155, hSlightlyShort: 161, hSlightlyTall: 174, hTall: 180, medianWeight: 56.5, medianHeight: 167 },
    F: { bmiThin: 16.2, bmiSlightlyThin: 17.2, bmiChubby: 22.4, bmiOverweight: 24.4, bmiObese: 26.8, hShort: 148, hSlightlyShort: 154, hSlightlyTall: 165, hTall: 170, medianWeight: 51.0, medianHeight: 159 },
  },
};

export function evaluateMophGrowth(
  gradeLevel: string,
  gender: 'M' | 'F',
  weightKg: number,
  heightCm: number
): {
  bmi: number;
  wfh_status: MophWfhStatus;
  hfa_status: MophHfaStatus;
  meets_moph_standard: boolean;
} {
  const safeW = Math.max(5, Number(weightKg) || 0);
  const safeH = Math.max(60, Number(heightCm) || 100);
  const hM = safeH / 100;
  const bmi = Number((safeW / (hM * hM)).toFixed(2));

  const band = MOPH_GRADE_REF[gradeLevel]?.[gender] || MOPH_GRADE_REF['ม.1'][gender];

  let wfh_status: MophWfhStatus = 'สมส่วน';
  if (bmi < band.bmiThin) wfh_status = 'ผอม';
  else if (bmi < band.bmiSlightlyThin) wfh_status = 'ค่อนข้างผอม';
  else if (bmi <= band.bmiChubby) wfh_status = 'สมส่วน';
  else if (bmi <= band.bmiOverweight) wfh_status = 'ท้วม';
  else if (bmi <= band.bmiObese) wfh_status = 'เริ่มอ้วน';
  else wfh_status = 'อ้วน';

  let hfa_status: MophHfaStatus = 'สูงตามเกณฑ์';
  if (safeH < band.hShort) hfa_status = 'เตี้ย';
  else if (safeH < band.hSlightlyShort) hfa_status = 'ค่อนข้างเตี้ย';
  else if (safeH <= band.hSlightlyTall) hfa_status = 'สูงตามเกณฑ์';
  else if (safeH <= band.hTall) hfa_status = 'ค่อนข้างสูง';
  else hfa_status = 'สูง';

  const meets_moph_standard =
    wfh_status === 'สมส่วน' &&
    (hfa_status === 'สูงตามเกณฑ์' || hfa_status === 'ค่อนข้างสูง' || hfa_status === 'สูง');

  return { bmi, wfh_status, hfa_status, meets_moph_standard };
}

export function ensureHealthMilkDefaults(db: PlatformDatabase): boolean {
  let changed = false;
  const nowIso = new Date().toISOString();

  // 1. Ensure sidebar menu item under "งานธุรการชั้นเรียน & วิชาการ"
  const hasMenu = db.navigationMenus.some(
    (m) => m.id === 'menu-cls-health-milk' || m.route_path === '/classroom/health-milk'
  );
  if (!hasMenu) {
    db.navigationMenus.push({
      id: 'menu-cls-health-milk',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'บันทึกการดื่มนม & สุขภาพ (BMI)',
      title_en: 'School Milk & MOPH Health Spider Web',
      slug: 'classroom-health-milk',
      route_path: '/classroom/health-milk',
      icon_name: 'HeartPulse',
      sort_order: 15,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      config_json: null,
      updatedAt: nowIso,
    });
    changed = true;
  }

  const activeStudents = (db.schoolMasterStudents || []).filter((s) => s.status === 'ACTIVE');

  // 2. Seed realistic Monthly Growth Records only when demo data has not been purged
  if (!Array.isArray(db.monthlyGrowthRecords)) {
    db.monthlyGrowthRecords = [];
  }
  if (!Array.isArray(db.dailyMilkLogs)) {
    db.dailyMilkLogs = [];
  }
  if (db.demoDataPurgedAt) {
    return changed;
  }
  const existingGrowthKeys = new Set(
    db.monthlyGrowthRecords.map((r) => `${r.month_key}__${r.student_id}`)
  );
  const offsets: Array<{ dw: number; dh: number }> = [
    { dw: 0.5, dh: 1.5 }, // สมส่วน สูงตามเกณฑ์
    { dw: 1.2, dh: 3.0 }, // สมส่วน สูงตามเกณฑ์
    { dw: -1.5, dh: 0.5 }, // สมส่วน
    { dw: 7.5, dh: 2.0 }, // ท้วม/เริ่มอ้วน
    { dw: -5.5, dh: -5.5 }, // ค่อนข้างผอม/ค่อนข้างเตี้ย
    { dw: 0.8, dh: 2.2 }, // สมส่วน
    { dw: 11.0, dh: 1.0 }, // เริ่มอ้วน/อ้วน
    { dw: -0.6, dh: 4.5 }, // สมส่วน ค่อนข้างสูง
    { dw: -7.0, dh: -8.5 }, // ผอม/เตี้ย (เฝ้าระวัง)
    { dw: 2.0, dh: 2.5 }, // สมส่วน
  ];

  activeStudents.forEach((stu, idx) => {
    const band = MOPH_GRADE_REF[stu.grade_level]?.[stu.gender] || MOPH_GRADE_REF['ม.1'][stu.gender];
    const off = offsets[idx % offsets.length];
    const scale = band.medianWeight < 28 ? 0.5 : 1;
    const baseW = Number(Math.max(11, band.medianWeight + off.dw * scale).toFixed(1));
    const baseH = Number(Math.max(88, band.medianHeight + off.dh * scale).toFixed(1));

    if (!existingGrowthKeys.has(`2569-11__${stu.id}`)) {
      const prevW = Number(Math.max(10.5, baseW - 0.3).toFixed(1));
      const prevH = Number(Math.max(86, baseH - 0.4).toFixed(1));
      const evalPrev = evaluateMophGrowth(stu.grade_level, stu.gender, prevW, prevH);
      db.monthlyGrowthRecords!.push({
        id: `gr-2569-11-${stu.id}`,
        month_key: '2569-11',
        student_id: stu.id,
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        weight_kg: prevW,
        height_cm: prevH,
        ...evalPrev,
        note: '',
        recorded_by: 'usr-admin',
        updated_at: nowIso,
      });
      changed = true;
    }

    if (!existingGrowthKeys.has(`2569-12__${stu.id}`)) {
      const evalCur = evaluateMophGrowth(stu.grade_level, stu.gender, baseW, baseH);
      db.monthlyGrowthRecords!.push({
        id: `gr-2569-12-${stu.id}`,
        month_key: '2569-12',
        student_id: stu.id,
        grade_level: stu.grade_level,
        room_number: stu.room_number,
        weight_kg: baseW,
        height_cm: baseH,
        ...evalCur,
        note: evalCur.meets_moph_standard
          ? 'เจริญเติบโตสมวัยตามเกณฑ์กรมอนามัย'
          : 'เฝ้าระวังโภชนาการและส่งเสริมการออกกำลังกาย',
        recorded_by: 'usr-admin',
        updated_at: nowIso,
      });
      changed = true;
    }
  });

  // 3. Seed realistic Daily Milk Logs (starting Nov 2569 -> Dec 2569) for EVERY active room missing logs
  if (!Array.isArray(db.dailyMilkLogs)) {
    db.dailyMilkLogs = [];
  }
  const existingMilkRoomKeys = new Set(
    db.dailyMilkLogs.map((l) => `${l.grade_level}__${l.room_number}`)
  );
  const roomMap = new Map<string, typeof activeStudents>();
  for (const s of activeStudents) {
    const k = `${s.grade_level}__${s.room_number}`;
    const arr = roomMap.get(k) || [];
    arr.push(s);
    roomMap.set(k, arr);
  }

  const dates = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  for (const [k, students] of roomMap.entries()) {
    if (existingMilkRoomKeys.has(k)) continue;
    const [grade_level, room_number] = k.split('__');
    dates.forEach((date, dIdx) => {
      const rec: Record<string, MilkIntakeStatus> = {};
      students.forEach((stu, sIdx) => {
        if ((sIdx + dIdx) % 13 === 0) rec[stu.id] = 'DRANK_PARTIAL';
        else if ((sIdx + dIdx) % 19 === 0) rec[stu.id] = 'NOT_DRANK';
        else rec[stu.id] = 'DRANK_FULL';
      });
      db.dailyMilkLogs!.push({
        id: `milk-${date}-${grade_level}-${room_number}`,
        date,
        grade_level,
        room_number,
        milk_type: dIdx % 2 === 0 ? 'PASTEURIZED' : 'UHT',
        records: rec,
        note: 'โครงการอาหารเสริม (นม) โรงเรียน สพฐ.',
        recorded_by: 'usr-admin',
        updated_at: nowIso,
      });
    });
    changed = true;
  }

  return changed;
}
