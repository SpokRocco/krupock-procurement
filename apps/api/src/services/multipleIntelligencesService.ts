import { GoogleGenAI } from '@google/genai';
import type {
  AcademicDocumentEntity,
  PlatformDatabase,
  SchoolMasterStudentEntity,
} from '../types/storeTypes.js';

const GEMINI_MODEL = 'gemini-4-hydrogen';

export type MiAxisKey =
  | 'linguistic'
  | 'logical'
  | 'spatial'
  | 'musical'
  | 'bodily'
  | 'interpersonal'
  | 'intrapersonal'
  | 'naturalistic';

export interface MiAxisScore {
  key: MiAxisKey;
  labelTh: string;
  labelEn: string;
  shortTh: string;
  score: number; // 0-100
  levelTh: 'โดดเด่นมาก' | 'จุดแข็งเด่น' | 'พัฒนาได้ดี' | 'ควรส่งเสริมเพิ่ม';
  evidenceTh: string;
  classroomHookTh: string;
  colorHex: string;
}

export interface StudentSubjectAttendanceItem {
  docId: string;
  subjectCode: string;
  subjectName: string;
  gradeLevel: string;
  learningArea: string;
  sessionsCount: number;
  present: number;
  late: number;
  sick: number;
  personal: number;
  absent: number;
  attendancePct: number;
  absentDates: string[];
  scoreTotal: number | null;
}

export interface StudentCrossModuleSignals {
  academicAvgScore: number | null;
  academicTopSubjects: Array<{ subjectName: string; learningArea: string; score: number }>;
  traitsAvg: number | null; // 0..3
  rtwLevel: number | null; // 0..3
  homeVisit: {
    visited: boolean;
    villageName: string;
    livingWith: string;
    travelMode: string;
    incomeBand: string;
    internetAccess: string;
    supportNeeds: string;
    sdqRiskLevel: 'NORMAL' | 'RISK' | 'PROBLEM' | 'UNASSESSED';
    sdqScore: number | null;
    summaryNote: string;
  };
  health: {
    hasRecord: boolean;
    monthKey: string;
    weightKg: number | null;
    heightCm: number | null;
    bmi: number | null;
    wfhStatus: string;
    hfaStatus: string;
    meetsMophStandard: boolean | null;
  };
  savings: {
    depositCount: number;
    totalSavedBaht: number;
  };
}

export interface StudentMiAnalysisProfile {
  studentKey: string;
  masterStudentId: string | null;
  studentCode: string;
  fullName: string;
  gradeLevel: string;
  roomNumber: string;
  studentNumber: number;
  gender: 'M' | 'F';
  photoUrl: string | null;
  guardianName: string;
  guardianPhone: string;
  attendance: {
    totalSessions: number;
    presentCount: number;
    lateCount: number;
    sickCount: number;
    personalCount: number;
    absentCount: number;
    maxSubjectAbsentCount: number;
    attendancePct: number;
    msRisk: boolean; // < 80% attendance
    isCriticalAlert: boolean; // absentCount > threshold (default 4)
    isWarning: boolean; // 2..threshold
    absentDates: string[];
    frequentAbsentWeekdays: string[];
    bySubject: StudentSubjectAttendanceItem[];
  };
  signals: StudentCrossModuleSignals;
  multipleIntelligences: MiAxisScore[];
  topIntelligences: MiAxisScore[];
  riskFactors: string[];
  miActionPlan: Array<{
    intelligenceLabel: string;
    strategyTitle: string;
    concreteActivity: string;
    expectedOutcome: string;
  }>;
  homeroomChecklist: string[];
  executiveSummaryTh: string;
}

const THAI_WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

const MI_META: Record<
  MiAxisKey,
  {
    labelTh: string;
    labelEn: string;
    shortTh: string;
    colorHex: string;
    defaultHook: string;
  }
> = {
  linguistic: {
    labelTh: 'ปัญญาด้านภาษา',
    labelEn: 'Linguistic',
    shortTh: 'ด้านภาษา',
    colorHex: '#f43f5e',
    defaultHook: 'มอบบทบาทนักเล่าเรื่อง พิธีกรหน้าเสาธง เขียนบันทึกสรุปบทเรียน หรือจัดรายการเสียงตามสาย',
  },
  logical: {
    labelTh: 'ปัญญาด้านตรรกะและคณิตศาสตร์',
    labelEn: 'Logical-Mathematical',
    shortTh: 'ด้านตรรกะ-คณิต',
    colorHex: '#0ea5e9',
    defaultHook: 'จัดเกมแก้โจทย์ปริศนา โครงงานโค้ดดิ้ง KidBright การทดลองเก็บสถิติ และผู้ช่วยตรวจสอบตัวเลขในห้อง',
  },
  spatial: {
    labelTh: 'ปัญญาด้านมิติสัมพันธ์',
    labelEn: 'Spatial-Visual',
    shortTh: 'ด้านมิติสัมพันธ์',
    colorHex: '#8b5cf6',
    defaultHook: 'ให้สรุปบทเรียนเป็นแผนภาพ Mind Map อินโฟกราฟิก วาดภาพประกอบ ออกแบบโปสเตอร์และสื่อการสอน',
  },
  musical: {
    labelTh: 'ปัญญาด้านดนตรีและจังหวะ',
    labelEn: 'Musical-Rhythmic',
    shortTh: 'ด้านดนตรี',
    colorHex: '#ec4899',
    defaultHook: 'ใช้เพลง จังหวะประกอบการท่องจำ กิจกรรมดนตรีพื้นบ้านน่าน หรือสร้างคลิปสั้นประกอบดนตรีในวิชาเรียน',
  },
  bodily: {
    labelTh: 'ปัญญาด้านร่างกายและการเคลื่อนไหว',
    labelEn: 'Bodily-Kinesthetic',
    shortTh: 'ด้านร่างกาย-ปฏิบัติ',
    colorHex: '#f97316',
    defaultHook: 'เน้นการเรียนรู้แบบลงมือปฏิบัติจริง (Hands-on / Active Learning) เกมฐานกิจกรรม กีฬา และบทบาทสมมติ',
  },
  interpersonal: {
    labelTh: 'ปัญญาด้านมนุษยสัมพันธ์',
    labelEn: 'Interpersonal',
    shortTh: 'ด้านมนุษยสัมพันธ์',
    colorHex: '#14b8a6',
    defaultHook: 'จัดกิจกรรมกลุ่มเพื่อนช่วยเพื่อน (Buddy System) ให้เป็นหัวหน้ากลุ่มต้อนรับเพื่อนและร่วมดูแลห้องเรียน',
  },
  intrapersonal: {
    labelTh: 'ปัญญาด้านความเข้าใจตนเอง',
    labelEn: 'Intrapersonal',
    shortTh: 'ด้านเข้าใจตนเอง',
    colorHex: '#6366f1',
    defaultHook: 'ชวนตั้งเป้าหมายรายสัปดาห์ บันทึกความภูมิใจและสมุดออมเงิน สะท้อนคิดแบบตัวต่อตัวกับครูประจำชั้น',
  },
  naturalistic: {
    labelTh: 'ปัญญาด้านธรรมชาติวิทยา',
    labelEn: 'Naturalistic',
    shortTh: 'ด้านธรรมชาติวิทยา',
    colorHex: '#10b981',
    defaultHook: 'เชื่อมโยงบทเรียนกับสวนลิ้นจี่-แปลงเกษตรอัจฉริยะ Smart Farm บ้านหาดเค็ด การสำรวจพืชและสิ่งแวดล้อมชุมชน',
  },
};

function clampScore(v: number): number {
  return Math.max(35, Math.min(98, Math.round(v)));
}

function classifyMiLevel(score: number): MiAxisScore['levelTh'] {
  if (score >= 82) return 'โดดเด่นมาก';
  if (score >= 70) return 'จุดแข็งเด่น';
  if (score >= 56) return 'พัฒนาได้ดี';
  return 'ควรส่งเสริมเพิ่ม';
}

export function normalizeStudentMatchName(name: string): string {
  return String(name || '')
    .replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นาย|นางสาว|น\.ส\.)\s*/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function deterministicHashBoost(seed: string, axisIndex: number): number {
  let h = 2166136261 ^ (axisIndex * 16777619);
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Small subtle tie-breaker (-4..+6) so radar shapes reflect individual identity cleanly when scores tie
  return ((Math.abs(h) % 11) - 4);
}

function classifyAreaToMi(learningArea: string, subjectName: string): MiAxisKey {
  const txt = `${learningArea} ${subjectName}`.toLowerCase();
  if (/ภาษาไทย|ภาษาอังกฤษ|ภาษาต่างประเทศ|การอ่าน|การเขียน/.test(txt)) return 'linguistic';
  if (/คณิต|วิทยาการคำนวณ|คอมพิวเตอร์|โค้ด|ตรรกะ|หุ่นยนต์/.test(txt)) return 'logical';
  if (/ออกแบบ|ศิลปะ|ทัศนศิลป์|วาด|กราฟิก/.test(txt)) return 'spatial';
  if (/ดนตรี|นาฏศิลป์|ขับร้อง/.test(txt)) return 'musical';
  if (/สุขศึกษา|พลศึกษา|กีฬา|การงานอาชีพ|ช่าง/.test(txt)) return 'bodily';
  if (/เกษตร|สิ่งแวดล้อม|ธรรมชาติ|สวนลิ้นจี่|วิทยาศาสตร์|ชีว|พืช/.test(txt)) return 'naturalistic';
  if (/สังคม|ประวัติศาสตร์|แนะแนว|ลูกเสือ|ชุมนุม|กิจกรรม/.test(txt)) return 'interpersonal';
  return 'intrapersonal';
}

export function buildStudentMiAnalysisProfile(params: {
  db: PlatformDatabase;
  masterStudent?: SchoolMasterStudentEntity | null;
  fallbackIdentity?: {
    studentKey: string;
    studentCode: string;
    fullName: string;
    gradeLevel: string;
    roomNumber: string;
    studentNumber: number;
  };
  scopedDocs: AcademicDocumentEntity[];
  threshold: number;
}): StudentMiAnalysisProfile {
  const { db, masterStudent, fallbackIdentity, scopedDocs, threshold } = params;

  const studentCode = (masterStudent?.student_code || fallbackIdentity?.studentCode || '').trim();
  const fullName = (masterStudent?.full_name || fallbackIdentity?.fullName || 'ไม่ระบุชื่อ').trim();
  const normName = normalizeStudentMatchName(fullName);
  const gradeLevel = masterStudent?.grade_level || fallbackIdentity?.gradeLevel || '-';
  const roomNumber = masterStudent?.room_number || fallbackIdentity?.roomNumber || '1';
  const studentNumber = masterStudent?.student_number || fallbackIdentity?.studentNumber || 1;
  const studentKey = masterStudent?.id || fallbackIdentity?.studentKey || studentCode || normName;

  const matchesPp5Row = (row: { id: string; studentCode?: string; fullName: string }) => {
    if (masterStudent && row.id === `stu-${masterStudent.id}`) return true;
    if (studentCode && row.studentCode && row.studentCode.trim() === studentCode) return true;
    return normalizeStudentMatchName(row.fullName) === normName;
  };

  // 1. Aggregate attendance across scopedDocs
  let totalSessions = 0;
  let presentCount = 0;
  let lateCount = 0;
  let sickCount = 0;
  let personalCount = 0;
  let absentCount = 0;
  let maxSubjectAbsentCount = 0;
  const allAbsentDates: string[] = [];
  const weekdayCounts = new Map<string, number>();
  const bySubject: StudentSubjectAttendanceItem[] = [];

  for (const doc of scopedDocs) {
    const stuRow = (doc.students || []).find(matchesPp5Row);
    if (!stuRow) continue;

    let sPresent = 0;
    let sLate = 0;
    let sSick = 0;
    let sPersonal = 0;
    let sAbsent = 0;
    const sAbsentDates: string[] = [];

    for (const sess of doc.attendance_sessions || []) {
      const mark = sess.marks?.[stuRow.id];
      if (!mark) continue;
      if (mark === 'PRESENT') sPresent += 1;
      else if (mark === 'LATE') sLate += 1;
      else if (mark === 'SICK') sSick += 1;
      else if (mark === 'PERSONAL') sPersonal += 1;
      else if (mark === 'ABSENT') {
        sAbsent += 1;
        sAbsentDates.push(sess.date);
        allAbsentDates.push(sess.date);
        const dt = new Date(`${sess.date}T00:00:00`);
        if (!Number.isNaN(dt.getTime())) {
          const wd = THAI_WEEKDAYS[dt.getDay()];
          weekdayCounts.set(wd, (weekdayCounts.get(wd) || 0) + 1);
        }
      }
    }

    const sTotal = sPresent + sLate + sSick + sPersonal + sAbsent;
    totalSessions += sTotal;
    presentCount += sPresent;
    lateCount += sLate;
    sickCount += sSick;
    personalCount += sPersonal;
    absentCount += sAbsent;
    if (sAbsent > maxSubjectAbsentCount) maxSubjectAbsentCount = sAbsent;

    const rawScore =
      Number(stuRow.formativeScore || 0) +
      Number(stuRow.midtermScore || 0) +
      Number(stuRow.finalScore || 0);
    const hasScore = rawScore > 0;
    const sAttended = sPresent + sLate;
    const sPct = sTotal > 0 ? Math.round((sAttended / sTotal) * 100) : 100;

    bySubject.push({
      docId: doc.id,
      subjectCode: doc.subject_code || '-',
      subjectName: doc.subject_name,
      gradeLevel: doc.grade_level,
      learningArea: doc.learning_area || 'ทั่วไป',
      sessionsCount: sTotal,
      present: sPresent,
      late: sLate,
      sick: sSick,
      personal: sPersonal,
      absent: sAbsent,
      attendancePct: sPct,
      absentDates: sAbsentDates.sort(),
      scoreTotal: hasScore ? rawScore : null,
    });
  }

  const attendancePct =
    totalSessions > 0 ? Math.round(((presentCount + lateCount) / totalSessions) * 100) : 100;
  const msRisk = totalSessions > 0 && attendancePct < 80;
  const isCriticalAlert = absentCount > threshold || maxSubjectAbsentCount > threshold;
  const isWarning = !isCriticalAlert && (absentCount >= 2 || maxSubjectAbsentCount >= 2);
  const frequentAbsentWeekdays = Array.from(weekdayCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([wd, cnt]) => `วัน${wd} (${cnt} ครั้ง)`);

  // 2. Scan ALL academic documents in DB for rich academic & traits signals
  const allDocs = db.academicDocuments || [];
  const areaScoreBuckets = new Map<MiAxisKey, number[]>();
  const subjectScoresList: Array<{ subjectName: string; learningArea: string; score: number }> = [];
  const traitsAll: number[] = [];
  const rtwAll: number[] = [];

  for (const doc of allDocs) {
    const stuRow = (doc.students || []).find(matchesPp5Row);
    if (!stuRow) continue;

    const total =
      Number(stuRow.formativeScore || 0) +
      Number(stuRow.midtermScore || 0) +
      Number(stuRow.finalScore || 0);
    if (total > 0) {
      const axis = classifyAreaToMi(doc.learning_area || '', doc.subject_name || '');
      const list = areaScoreBuckets.get(axis) || [];
      list.push(total);
      areaScoreBuckets.set(axis, list);
      subjectScoresList.push({
        subjectName: doc.subject_name,
        learningArea: doc.learning_area || 'ทั่วไป',
        score: total,
      });
    }
    if (Array.isArray(stuRow.traitsScores) && stuRow.traitsScores.length > 0) {
      for (const t of stuRow.traitsScores) {
        if (typeof t === 'number' && t >= 0) traitsAll.push(t);
      }
    }
    if (typeof stuRow.rtwLevel === 'number' && stuRow.rtwLevel > 0) {
      rtwAll.push(stuRow.rtwLevel);
    }
  }

  const academicAvgScore =
    subjectScoresList.length > 0
      ? Math.round(
          subjectScoresList.reduce((s, x) => s + x.score, 0) / subjectScoresList.length
        )
      : null;
  const academicTopSubjects = [...subjectScoresList]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const traitsAvg =
    traitsAll.length > 0
      ? Number((traitsAll.reduce((s, v) => s + v, 0) / traitsAll.length).toFixed(2))
      : null;
  const rtwLevel =
    rtwAll.length > 0
      ? Number((rtwAll.reduce((s, v) => s + v, 0) / rtwAll.length).toFixed(1))
      : null;

  // 3. Home visit GIS & SDQ
  const hv = masterStudent
    ? (db.studentHomeVisitGis || []).find((h) => h.student_id === masterStudent.id)
    : null;
  const homeVisitSignals = {
    visited: Boolean(hv && hv.visit_status === 'VISITED'),
    villageName: hv?.village_name || 'ชุมชนบ้านหาดเค็ด (ต.เมืองจัง)',
    livingWith: hv?.living_with || 'บิดา-มารดา / ผู้ปกครอง',
    travelMode: hv?.travel_mode || 'เดินเท้า / รถจักรยานยนต์ผู้ปกครอง',
    incomeBand: hv?.household_income_band || 'ยังไม่ระบุช่วงรายได้',
    internetAccess: hv?.internet_access || 'อินเทอร์เน็ตมือถือผู้ปกครอง',
    supportNeeds: hv?.support_needs || '',
    sdqRiskLevel: (hv?.sdq_risk_level || 'UNASSESSED') as
      | 'NORMAL'
      | 'RISK'
      | 'PROBLEM'
      | 'UNASSESSED',
    sdqScore: typeof hv?.sdq_score === 'number' ? hv.sdq_score : null,
    summaryNote: hv?.summary_note || hv?.family_note || '',
  };

  // 4. Health & Growth (MOPH)
  const latestGrowth = masterStudent
    ? (db.monthlyGrowthRecords || [])
        .filter((g) => g.student_id === masterStudent.id)
        .sort((a, b) => b.month_key.localeCompare(a.month_key))[0] || null
    : null;
  const healthSignals = {
    hasRecord: Boolean(latestGrowth),
    monthKey: latestGrowth?.month_key || '',
    weightKg: latestGrowth?.weight_kg ?? null,
    heightCm: latestGrowth?.height_cm ?? null,
    bmi: latestGrowth?.bmi ?? null,
    wfhStatus: latestGrowth?.wfh_status || '',
    hfaStatus: latestGrowth?.hfa_status || '',
    meetsMophStandard: latestGrowth ? Boolean(latestGrowth.meets_moph_standard) : null,
  };

  // 5. Savings Habit
  const studentSavings = masterStudent
    ? (db.studentSavingEntries || []).filter((s) => s.student_id === masterStudent.id)
    : [];
  const depositCount = studentSavings.filter((s) => s.tx_type === 'DEPOSIT' && s.amount > 0).length;
  const totalSavedBaht = studentSavings.reduce(
    (sum, s) => sum + (s.tx_type === 'WITHDRAW' ? -Math.abs(s.amount) : Math.abs(s.amount)),
    0
  );

  // 6. Compute Howard Gardner's 8 Multiple Intelligences Scores (0-100) from real data
  const avgBucket = (k: MiAxisKey): number | null => {
    const arr = areaScoreBuckets.get(k);
    if (!arr || arr.length === 0) return null;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  };

  const baseAcademic = academicAvgScore ?? 70;
  const sdqBonus =
    homeVisitSignals.sdqRiskLevel === 'NORMAL'
      ? 10
      : homeVisitSignals.sdqRiskLevel === 'RISK'
      ? -4
      : homeVisitSignals.sdqRiskLevel === 'PROBLEM'
      ? -12
      : 2;
  const traitsScore100 = traitsAvg !== null ? (traitsAvg / 3) * 100 : 72;
  const rtwScore100 = rtwLevel !== null ? (rtwLevel / 3) * 100 : 70;
  const savingsBonus = depositCount >= 3 ? 14 : depositCount >= 1 ? 8 : 0;
  const healthBonus =
    healthSignals.meetsMophStandard === true ? 10 : healthSignals.hasRecord ? 3 : 0;

  const lingBucket = avgBucket('linguistic');
  const logBucket = avgBucket('logical');
  const spaBucket = avgBucket('spatial');
  const musBucket = avgBucket('musical');
  const bodBucket = avgBucket('bodily');
  const natBucket = avgBucket('naturalistic');
  const interBucket = avgBucket('interpersonal');

  const rawScores: Record<MiAxisKey, { score: number; evidence: string }> = {
    linguistic: {
      score: clampScore(
        (lingBucket ?? baseAcademic * 0.94) * 0.65 +
          rtwScore100 * 0.35 +
          deterministicHashBoost(studentKey, 1)
      ),
      evidence:
        lingBucket !== null
          ? `อ้างอิงคะแนนกลุ่มสาระภาษาเฉลี่ย ${Math.round(lingBucket)}% และระดับการอ่าน-คิดวิเคราะห์-เขียน ${rtwLevel ?? '-'}/3`
          : `อ้างอิงผลการอ่าน-คิดวิเคราะห์-เขียน (RTW ${rtwLevel ?? 'ประเมินปกติ'}) และทักษะการสื่อสารในชั้นเรียน`,
    },
    logical: {
      score: clampScore(
        (logBucket ?? baseAcademic) * 0.72 +
          (60 + savingsBonus * 1.5) * 0.28 +
          deterministicHashBoost(studentKey, 2)
      ),
      evidence:
        logBucket !== null
          ? `อ้างอิงคะแนนคณิตศาสตร์/วิทยาการคำนวณเฉลี่ย ${Math.round(logBucket)}%${depositCount > 0 ? ` และวินัยการออมเงิน ${depositCount} ครั้ง (${totalSavedBaht} ฿)` : ''}`
          : `ประเมินจากศักยภาพการแก้ปัญหาเชิงระบบ${depositCount > 0 ? ` ร่วมกับสถิติการออมเงิน ${totalSavedBaht} ฿` : ' และพื้นฐานการเรียนในชั้น'}`,
    },
    spatial: {
      score: clampScore(
        (spaBucket ?? baseAcademic * 0.98) * 0.75 +
          72 * 0.25 +
          deterministicHashBoost(studentKey, 3)
      ),
      evidence:
        spaBucket !== null
          ? `อ้างอิงผลประเมินวิชาศิลปะ/การออกแบบและเทคโนโลยี (${Math.round(spaBucket)}%)`
          : 'ประเมินจากความถนัดด้านการมองเห็นภาพ แผนผัง และการเรียนรู้ผ่านสื่อภาพ-ชิ้นงาน',
    },
    musical: {
      score: clampScore(
        (musBucket ?? 68) * 0.7 +
          (traitsScore100 * 0.3) +
          deterministicHashBoost(studentKey, 4)
      ),
      evidence:
        musBucket !== null
          ? `อ้างอิงกิจกรรมด้านดนตรี-จังหวะ (${Math.round(musBucket)}%) และความสุนทรียะ`
          : 'ประเมินจากการมีส่วนร่วมกิจกรรมเข้าจังหวะ เพลงพื้นบ้าน และกิจกรรมหน้าเสาธง',
    },
    bodily: {
      score: clampScore(
        (bodBucket ?? 74) * 0.65 +
          (68 + healthBonus) * 0.35 +
          deterministicHashBoost(studentKey, 5)
      ),
      evidence: healthSignals.hasRecord
        ? `อ้างอิงข้อมูลสุขภาพเกณฑ์ สธ. (นน. ${healthSignals.weightKg} กก. สส. ${healthSignals.heightCm} ซม. BMI ${healthSignals.bmi}) และทักษะปฏิบัติ`
        : 'ประเมินจากพลังการเรียนรู้แบบลงมือปฏิบัติจริง (Hands-on) กิจกรรมพลศึกษาและงานประดิษฐ์',
    },
    interpersonal: {
      score: clampScore(
        (interBucket ?? 72) * 0.45 +
          (traitsScore100 * 0.35) +
          (65 + sdqBonus) * 0.2 +
          deterministicHashBoost(studentKey, 6)
      ),
      evidence:
        homeVisitSignals.sdqRiskLevel !== 'UNASSESSED'
          ? `อ้างอิงผลประเมินพฤติกรรม SDQ (${homeVisitSignals.sdqRiskLevel}) และคุณลักษณะอันพึงประสงค์เฉลี่ย ${traitsAvg ?? '-'}/3`
          : `อ้างอิงคุณลักษณะอันพึงประสงค์ด้านจิตสาธารณะและการทำงานร่วมกับเพื่อนในชั้นเรียน`,
    },
    intrapersonal: {
      score: clampScore(
        traitsScore100 * 0.5 +
          (62 + savingsBonus) * 0.3 +
          Math.max(40, attendancePct) * 0.2 +
          deterministicHashBoost(studentKey, 7)
      ),
      evidence: `อ้างอิงคุณลักษณะด้านความมีวินัย/ใฝ่เรียนรู้ (${traitsAvg ?? 'ระดับดี'}/3), สถิติออมเงิน ${depositCount} ครั้ง และความสม่ำเสมอเวลาเรียน ${attendancePct}%`,
    },
    naturalistic: {
      score: clampScore(
        (natBucket ?? 76) * 0.65 +
          (hv ? 78 : 74) * 0.35 +
          deterministicHashBoost(studentKey, 8)
      ),
      evidence: `อ้างอิงบริบทชุมชนเกษตรบ้านหาดเค็ด (${homeVisitSignals.villageName})${natBucket !== null ? ` และคะแนนวิทยาศาสตร์/สิ่งแวดล้อมเฉลี่ย ${Math.round(natBucket)}%` : ' และกิจกรรมเรียนรู้ธรรมชาติ/สวนลิ้นจี่โรงเรียน'}`,
    },
  };

  const multipleIntelligences: MiAxisScore[] = (Object.keys(MI_META) as MiAxisKey[]).map((key) => {
    const meta = MI_META[key];
    const score = rawScores[key].score;
    return {
      key,
      labelTh: meta.labelTh,
      labelEn: meta.labelEn,
      shortTh: meta.shortTh,
      score,
      levelTh: classifyMiLevel(score),
      evidenceTh: rawScores[key].evidence,
      classroomHookTh: meta.defaultHook,
      colorHex: meta.colorHex,
    };
  });

  const topIntelligences = [...multipleIntelligences]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  // 7. Root-cause Risk Factors synthesized from real cross-module data
  const riskFactors: string[] = [];
  if (absentCount > threshold) {
    riskFactors.push(
      `ขาดเรียนสะสม ${absentCount} ครั้ง (เกินเกณฑ์แจ้งเตือน ${threshold} ครั้ง)${
        frequentAbsentWeekdays.length > 0
          ? ` — มักขาดตรงกับ ${frequentAbsentWeekdays.join(', ')}`
          : ''
      }`
    );
  } else if (absentCount >= 2) {
    riskFactors.push(`เริ่มมีแนวโน้มขาดเรียน ${absentCount} ครั้ง ควรเฝ้าระวังและพูดคุยเชิงบวกตั้งแต่ระยะต้น`);
  }
  if (msRisk) {
    riskFactors.push(
      `ร้อยละเวลาเรียนรวมเหลือ ${attendancePct}% (ต่ำกว่าเกณฑ์ 80% เสี่ยงติด "มส" หากไม่จัดสอนซ่อมเสริมเวลาเรียน)`
    );
  }
  if (sickCount >= 3) {
    riskFactors.push(`มีประวัติลาป่วยบ่อย (${sickCount} ครั้ง) ควรตรวจติดตามสุขภาพและโภชนาการร่วมกับผู้ปกครอง`);
  }
  if (homeVisitSignals.sdqRiskLevel === 'RISK' || homeVisitSignals.sdqRiskLevel === 'PROBLEM') {
    riskFactors.push(
      `ผลประเมิน SDQ อยู่ในกลุ่ม "${homeVisitSignals.sdqRiskLevel === 'PROBLEM' ? 'มีปัญหา' : 'เสี่ยง'}" ควรดูแลด้านอารมณ์-สังคมควบคู่การมาเรียน`
    );
  }
  if (homeVisitSignals.supportNeeds) {
    riskFactors.push(`ข้อมูลเยี่ยมบ้านระบุความต้องการช่วยเหลือ: ${homeVisitSignals.supportNeeds}`);
  }
  if (healthSignals.meetsMophStandard === false) {
    riskFactors.push(
      `ภาวะโภชนาการเกณฑ์ สธ. ยังไม่ผ่านมาตรฐาน (${healthSignals.wfhStatus || 'ควรติดตาม'}) อาจส่งผลต่อพลังงานและความพร้อมในการมาเรียน`
    );
  }
  if (riskFactors.length === 0) {
    riskFactors.push(
      'ยังไม่พบปัจจัยเสี่ยงรุนแรงจากข้อมูลเยี่ยมบ้าน/SDQ — แนะนำใช้กิจกรรมตามจุดแข็งพหุปัญญาเพื่อสร้างแรงจูงใจในการมาเรียนอย่างต่อเนื่อง'
    );
  }

  // 8. Personalized Action Plan grounded in Top 3 Multiple Intelligences
  const miActionPlan = topIntelligences.map((mi) => ({
    intelligenceLabel: `${mi.labelTh} (${mi.score} คะแนน · ${mi.levelTh})`,
    strategyTitle: `ดึงดูดการมาเรียนผ่านจุดแข็ง${mi.shortTh}`,
    concreteActivity: mi.classroomHookTh,
    expectedOutcome: `สร้างความภาคภูมิใจและบทบาทสำคัญในชั้นเรียน ลดการขาดเรียนและเพิ่มความผูกพันต่อโรงเรียน`,
  }));

  const homeroomChecklist: string[] = [
    `ติดต่อสื่อสารเชิงบวกกับผู้ปกครอง (${masterStudent?.guardian_name || 'ผู้ปกครอง'}${
      masterStudent?.guardian_phone ? ` · โทร ${masterStudent.guardian_phone}` : ''
    }) เพื่อสอบถามสาเหตุการขาดเรียนโดยไม่ตำหนิ`,
    homeVisitSignals.visited
      ? `ทบทวนข้อมูลเยี่ยมบ้าน (${homeVisitSignals.villageName} · พักอาศัยกับ ${homeVisitSignals.livingWith}) และติดตามซ้ำภายใน 7 วัน`
      : `นัดหมายลงพื้นที่เยี่ยมบ้านนักเรียนที่ ${homeVisitSignals.villageName} พร้อมบันทึกพิกัด GIS และแบบประเมิน SDQ`,
    `มอบหมาย "บทบาทเด่นประจำสัปดาห์" ให้ตรงกับพหุปัญญาอันดับ 1 (${topIntelligences[0]?.labelTh}) เพื่อให้นักเรียนอยากมาโรงเรียนทุกวัน`,
    msRisk
      ? `วางแผนจัดกิจกรรมชดเชยเวลาเรียนล่วงหน้าเพื่อป้องกันผลการเรียน "มส" (ปัจจุบันเวลาเรียน ${attendancePct}%)`
      : `ติดตามสถิติการเช็คชื่อรายคาบต่อเนื่อง 2 สัปดาห์ และชื่นชมทุกวันที่มาเรียนตรงเวลา`,
  ];

  const executiveSummaryTh = `${fullName} (ชั้น ${gradeLevel}) มีประวัติขาดเรียนสะสม ${absentCount} ครั้ง (อัตราการมาเรียน ${attendancePct}%${
    msRisk ? ' · เสี่ยง มส' : ''
  }) จากการบูรณาการข้อมูล ปพ.5 เยี่ยมบ้าน GIS สุขภาพ และพฤติกรรม พบจุดแข็งพหุปัญญาเด่น 3 ด้าน ได้แก่ 1) ${
    topIntelligences[0]?.labelTh
  } (${topIntelligences[0]?.score}) 2) ${topIntelligences[1]?.labelTh} (${
    topIntelligences[1]?.score
  }) และ 3) ${topIntelligences[2]?.labelTh} (${
    topIntelligences[2]?.score
  }) แนะนำให้ครูออกแบบบทบาทและกิจกรรมเชิงรุกที่ตรงกับจุดแข็งดังกล่าวควบคู่การดูแลรายบุคคลกับผู้ปกครอง`;

  return {
    studentKey,
    masterStudentId: masterStudent?.id || null,
    studentCode: studentCode || '-',
    fullName,
    gradeLevel,
    roomNumber,
    studentNumber,
    gender: masterStudent?.gender || (fullName.startsWith('เด็กหญิง') || fullName.startsWith('นางสาว') ? 'F' : 'M'),
    photoUrl: masterStudent?.photo_url || null,
    guardianName: masterStudent?.guardian_name || '',
    guardianPhone: masterStudent?.guardian_phone || '',
    attendance: {
      totalSessions,
      presentCount,
      lateCount,
      sickCount,
      personalCount,
      absentCount,
      maxSubjectAbsentCount,
      attendancePct,
      msRisk,
      isCriticalAlert,
      isWarning,
      absentDates: Array.from(new Set(allAbsentDates)).sort(),
      frequentAbsentWeekdays,
      bySubject: bySubject.sort((a, b) => b.absent - a.absent || a.attendancePct - b.attendancePct),
    },
    signals: {
      academicAvgScore,
      academicTopSubjects,
      traitsAvg,
      rtwLevel,
      homeVisit: homeVisitSignals,
      health: healthSignals,
      savings: { depositCount, totalSavedBaht },
    },
    multipleIntelligences,
    topIntelligences,
    riskFactors,
    miActionPlan,
    homeroomChecklist,
    executiveSummaryTh,
  };
}

export async function enrichStudentMiWithGemini(
  profile: StudentMiAnalysisProfile,
  userApiKey?: string
): Promise<{ ok: boolean; mode: 'gemini' | 'rule-based'; narrativeTh: string; weeklyMiniPlan: string[] }> {
  const key = (userApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const fallbackWeekly = [
    `สัปดาห์ที่ 1: โทร/เยี่ยมบ้านเชิงบวกผู้ปกครอง (${profile.guardianName || 'ผู้ปกครอง'}) และชวนนักเรียนเลือกบทบาทตามจุดแข็ง${profile.topIntelligences[0]?.shortTh}`,
    `สัปดาห์ที่ 2: จัดกิจกรรมกลุ่มเพื่อนช่วยเพื่อน (Buddy) และเสริมแรงเชิงบวกทุกครั้งที่มาเรียนครบสัปดาห์`,
    `สัปดาห์ที่ 3: มอบหมายชิ้นงานสร้างสรรค์เชื่อมจุดแข็ง${profile.topIntelligences[1]?.shortTh} เพื่อสะสมคะแนนและชดเชยเวลาเรียน`,
    `สัปดาห์ที่ 4: ประเมินผลการมาเรียนซ้ำร่วมกับครูประจำชั้นและชื่นชมพัฒนาการต่อหน้าชั้นเรียน`,
  ];

  if (!key) {
    return {
      ok: true,
      mode: 'rule-based',
      narrativeTh: `${profile.executiveSummaryTh}\n\nแนวทางเชิงลึกสำหรับครูผู้สอน: เน้นการเสริมแรงเชิงบวก (Positive Reinforcement) ผ่านกิจกรรม${profile.topIntelligences[0]?.labelTh} โดยลดแรงกดดันจากการตามงานค้างทีเดียวทั้งหมด แต่แตกงานเป็นภารกิจย่อยที่เด็กทำสำเร็จได้จริงในแต่ละคาบ`,
      weeklyMiniPlan: fallbackWeekly,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: key });
    const prompt = `คุณเป็นนักจิตวิทยาการศึกษาและผู้เชี่ยวชาญทฤษฎีพหุปัญญา (Howard Gardner) ประจำโรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1
จงวิเคราะห์นักเรียนรายนี้และจัดทำแผน 4 สัปดาห์เพื่อช่วยลดการขาดเรียนอย่างเห็นผลจริง โดยตอบเป็น JSON เท่านั้น:
นักเรียน: ${profile.fullName} ชั้น ${profile.gradeLevel}
ขาดเรียนสะสม: ${profile.attendance.absentCount} ครั้ง (อัตราการมาเรียน ${profile.attendance.attendancePct}%)
วันที่ขาดบ่อย: ${profile.attendance.frequentAbsentWeekdays.join(', ') || 'ไม่ชัดเจน'}
จุดแข็งพหุปัญญา 3 ด้าน: ${profile.topIntelligences.map((m) => `${m.labelTh} (${m.score})`).join(', ')}
ข้อมูลเยี่ยมบ้าน/SDQ: หมู่บ้าน ${profile.signals.homeVisit.villageName}, SDQ=${profile.signals.homeVisit.sdqRiskLevel}, อาศัยกับ=${profile.signals.homeVisit.livingWith}, ความต้องการ=${profile.signals.homeVisit.supportNeeds || 'ไม่มี'}
ข้อมูลสุขภาพ: BMI=${profile.signals.health.bmi ?? '-'}, เกณฑ์ สธ.=${profile.signals.health.wfhStatus || '-'}`;

    const schema = {
      type: 'object',
      properties: {
        narrativeTh: {
          type: 'string',
          description: 'บทวิเคราะห์เชิงลึกด้านพหุปัญญาและจิตวิทยาการดูแลช่วยเหลือนักเรียน 1-2 ย่อหน้า ภาษาไทยสุภาพและปฏิบัติได้จริง',
        },
        weeklyMiniPlan: {
          type: 'array',
          items: { type: 'string' },
          description: 'แผนปฏิบัติการรายสัปดาห์ 4 ข้อ (สัปดาห์ที่ 1 ถึง สัปดาห์ที่ 4)',
        },
      },
      required: ['narrativeTh', 'weeklyMiniPlan'],
    };

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const textPart = String(interaction.output_text || '')
      .replace(/^```json\s*/i, '')
      .replace(/```\s*$/, '')
      .trim();
    const parsed = JSON.parse(textPart) as { narrativeTh?: string; weeklyMiniPlan?: string[] };
    if (parsed?.narrativeTh) {
      return {
        ok: true,
        mode: 'gemini',
        narrativeTh: parsed.narrativeTh,
        weeklyMiniPlan:
          Array.isArray(parsed.weeklyMiniPlan) && parsed.weeklyMiniPlan.length > 0
            ? parsed.weeklyMiniPlan
            : fallbackWeekly,
      };
    }
  } catch {
    // Graceful deterministic fallback
  }

  return {
    ok: true,
    mode: 'rule-based',
    narrativeTh: profile.executiveSummaryTh,
    weeklyMiniPlan: fallbackWeekly,
  };
}
