export type AcademicDocType =
  | 'PP5_SUBJECT'
  | 'PP5_CLASSROOM'
  | 'PP5_P13_2568'
  | 'PP1_COMPARE_2568'
  | 'PP6_INDIVIDUAL'
  | 'PP4_TRAITS'
  | 'PP7_CERT'
  | 'PP8_PROFILE'
  | 'OB1_DEV'
  | 'OB2_BOOK'
  | 'OB3_SUMMARY'
  | 'OB1_2568'
  | 'OB2_2568'
  | 'OB3_2568';

export type AttendancePenCode = 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT';
export type RoundingPolicy = 'NO_ROUND' | 'ROUND_HALF_UP';

export interface AcademicDocCatalogItem {
  type: AcademicDocType;
  code: string;
  titleTh: string;
  subtitleTh: string;
  group: 'PP' | 'OB';
  badgeColor: string;
  highlight?: boolean;
}

export const ACADEMIC_DOC_CATALOG: AcademicDocCatalogItem[] = [
  {
    type: 'PP5_SUBJECT',
    code: 'ปพ.5',
    titleTh: 'ปพ.5 — แบบบันทึกผลการเรียนประจำรายวิชา',
    subtitleTh: 'รายชื่อ · เวลาเรียนรายสัปดาห์/รายเดือน · คะแนนตัวชี้วัด 1.1 · เก็บ/กลาง/ปลาย · เกรดอัตโนมัติ · คุณลักษณะฯ 8 ข้อ · อ่านคิดฯ · สรุปสถิติ',
    group: 'PP',
    badgeColor: 'bg-indigo-100 text-indigo-800',
    highlight: true,
  },
  {
    type: 'PP5_CLASSROOM',
    code: 'ปพ.5 รายชั้น',
    titleTh: 'ปพ.5 รายชั้นเรียน — แบบสรุปผลการเรียนประจำชั้นเรียน',
    subtitleTh: 'ครูประจำชั้น รวมทุกรายวิชาของห้อง · เกรดเฉลี่ย GPA · ลำดับที่ · เวลาเรียน · คุณลักษณะฯ · อ่านคิดฯ · ดึงผลจาก ปพ.5 รายวิชาได้',
    group: 'PP',
    badgeColor: 'bg-blue-100 text-blue-800',
  },
  {
    type: 'PP5_P13_2568',
    code: 'ปพ.5 ป.1-3 (2568)',
    titleTh: 'ปพ.5 ป.1-3 (2568) — แบบบันทึกผลการเรียนตามความสามารถเมื่อจบชั้นปี',
    subtitleTh: 'หลักสูตรประถมศึกษาตอนต้น 2568: 8 ความสามารถ × 4 ระดับ · คุณลักษณะ 5 ข้อ/กิจกรรม ผ่าน-ไม่ผ่าน · พิมพ์ ปพ.6 และสรุปชั้นได้',
    group: 'PP',
    badgeColor: 'bg-emerald-100 text-emerald-800',
  },
  {
    type: 'PP1_COMPARE_2568',
    code: 'เทียบผล ปพ.1',
    titleTh: 'เทียบผล ปพ.1 (2568→2551) — แบบบันทึกการเทียบผลการเรียนชั้น ป.1-3',
    subtitleTh: 'ตามแนวปฏิบัติ สพฐ.: ดึงผลจาก ปพ.5 ป.1-3 (2568) เทียบรายวิชา 2551 รายคน · อ่านคิดวิเคราะห์เขียน · กิจกรรม ผ/มผ',
    group: 'PP',
    badgeColor: 'bg-cyan-100 text-cyan-800',
  },
  {
    type: 'PP6_INDIVIDUAL',
    code: 'ปพ.6',
    titleTh: 'ปพ.6 — รายงานผลการพัฒนาคุณภาพผู้เรียนรายบุคคล',
    subtitleTh: 'สมุดรายงานผลรายภาค/ปี ต่อนักเรียน 1 คน (แจกผู้ปกครอง/นักเรียน) · ผลทุกรายวิชา · คุณลักษณะฯ · ความเห็นครู · ลงนามผู้ปกครอง',
    group: 'PP',
    badgeColor: 'bg-teal-100 text-teal-800',
  },
  {
    type: 'PP4_TRAITS',
    code: 'ปพ.4',
    titleTh: 'ปพ.4 — แบบบันทึกการพัฒนาคุณลักษณะอันพึงประสงค์ (ควบคู่ ปพ.1)',
    subtitleTh: 'ประเมินคุณลักษณะฯ 8 ข้อรายคนทั้งห้อง ระดับ 3/2/1/0 · สรุปผลอัตโนมัติ (ดีเยี่ยม/ดี/ผ่าน/ไม่ผ่าน)',
    group: 'PP',
    badgeColor: 'bg-violet-100 text-violet-800',
  },
  {
    type: 'PP7_CERT',
    code: 'ปพ.7',
    titleTh: 'ปพ.7 — ใบรับรองผลการเรียน / สถานภาพนักเรียน',
    subtitleTh: 'หนังสือรับรองรายบุคคลพร้อมเลขที่หนังสือ · ข้อมูลนักเรียน · GPA · กรอบติดรูป 4×6 ซม. ตามระเบียบงานสารบรรณ',
    group: 'PP',
    badgeColor: 'bg-amber-100 text-amber-800',
  },
  {
    type: 'PP8_PROFILE',
    code: 'ปพ.8',
    titleTh: 'ปพ.8 — ระเบียนสะสม (ประวัตินักเรียนรายบุคคล)',
    subtitleTh: 'ประวัติส่วนตัว ครอบครัว สุขภาพ ความถนัด-ความสนใจ ผลการเรียนรายปี และบันทึกพฤติกรรม/ความดี (ยึดหลัก PDPA)',
    group: 'PP',
    badgeColor: 'bg-orange-100 text-orange-800',
  },
  {
    type: 'OB1_DEV',
    code: 'อบ.1',
    titleTh: 'อบ.1 — แบบบันทึกผลการประเมินพัฒนาการปฐมวัย (รายห้อง)',
    subtitleTh: 'ประเมินพัฒนาการ 4 ด้าน ตามมาตรฐานคุณลักษณะที่พึงประสงค์ 12 มาตรฐาน ระดับ 3/2/1 ทั้งห้อง (อ.1–อ.3)',
    group: 'OB',
    badgeColor: 'bg-pink-100 text-pink-800',
  },
  {
    type: 'OB2_BOOK',
    code: 'อบ.2',
    titleTh: 'อบ.2 — สมุดรายงานประจำตัวเด็กปฐมวัย',
    subtitleTh: 'รายงานพัฒนาการ 4 ด้าน + น้ำหนัก/ส่วนสูง + เวลามาเรียน + ความเห็นครู (1 เล่ม = เด็ก 1 คน สร้างทั้งห้องคลิกเดียว)',
    group: 'OB',
    badgeColor: 'bg-rose-100 text-rose-800',
  },
  {
    type: 'OB3_SUMMARY',
    code: 'อบ.3',
    titleTh: 'อบ.3 — สรุปผลการประเมินพัฒนาการระดับห้อง/โรงเรียน',
    subtitleTh: 'ตารางสรุปจำนวนและร้อยละเด็กแต่ละระดับพัฒนาการ 4 ด้าน สำหรับรายงานฝ่ายวิชาการและ SAR',
    group: 'OB',
    badgeColor: 'bg-fuchsia-100 text-fuchsia-800',
  },
  {
    type: 'OB1_2568',
    code: 'อบ.1 (2568)',
    titleTh: 'อบ.1 (2568) — แบบบันทึกผลการประเมินความสามารถประจำชั้น (นำร่อง)',
    subtitleTh: 'หลักสูตรปฐมวัย 2568: ประเมินความสามารถผู้เรียน 4 ด้าน 33 องค์ประกอบ ราย อ.1/อ.2/อ.3 ภาคเรียนที่ 1–2',
    group: 'OB',
    badgeColor: 'bg-purple-100 text-purple-800',
  },
  {
    type: 'OB2_2568',
    code: 'อบ.2 (2568)',
    titleTh: 'อบ.2 (2568) — สมุดรายงานประจำตัวเด็ก (หลักสูตร 2568)',
    subtitleTh: 'รายงานผลผู้ปกครองครบ 33 องค์ประกอบ + การเจริญเติบโต + จุดเด่น/จุดควรพัฒนา สร้างทั้งห้องคลิกเดียว',
    group: 'OB',
    badgeColor: 'bg-pink-100 text-pink-800',
  },
  {
    type: 'OB3_2568',
    code: 'อบ.3 (2568)',
    titleTh: 'อบ.3 (2568) — แบบสรุปผลการประเมินความสามารถผู้เรียนระดับชั้น',
    subtitleTh: 'สรุปจำนวนและร้อยละเด็กแต่ละระดับคุณภาพ รายองค์ประกอบและรายด้าน สำหรับรายงานฝ่ายวิชาการ',
    group: 'OB',
    badgeColor: 'bg-indigo-100 text-indigo-800',
  },
];

export const SCORE_RATIO_PRESETS = [
  { shortCode: '60:20:20', label: '60 : 20 : 20 (ระหว่างเรียน 60 : กลางภาค 20 : ปลายภาค 20)', formative: 60, midterm: 20, final: 20 },
  { shortCode: '70:10:20', label: '70 : 10 : 20 (ระหว่างเรียน 70 : กลางภาค 10 : ปลายภาค 20)', formative: 70, midterm: 10, final: 20 },
  { shortCode: '70:0:30', label: '70 : 0 : 30 (ระหว่างเรียน 70 : ปลายภาค 30 — ประถม/ไม่มีกลางภาค)', formative: 70, midterm: 0, final: 30 },
  { shortCode: '80:20', label: '80 : 20 (ระหว่างเรียน 80 : ปลายภาค 20 — เน้นปฏิบัติ/ตัวชี้วัด)', formative: 80, midterm: 0, final: 20 },
  { shortCode: '80:10:10', label: '80 : 10 : 10 (ระหว่างเรียน 80 : กลางภาค 10 : ปลายภาค 10)', formative: 80, midterm: 10, final: 10 },
  { shortCode: '50:20:30', label: '50 : 20 : 30 (ระหว่างเรียน 50 : กลางภาค 20 : ปลายภาค 30)', formative: 50, midterm: 20, final: 30 },
];

/**
 * Distributes a formative score total (e.g. 60, 70, 80) into `count` clean integer weights
 * whose sum ALWAYS equals `formativeTotal`. Prefers neat multiples of 5 whenever possible
 * (e.g. 80 ÷ 5 -> [20, 15, 15, 15, 15], 70 ÷ 4 -> [20, 20, 15, 15], 60 ÷ 4 -> [15, 15, 15, 15]).
 */
export function distributeFormativeScore(formativeTotal: number, count: number): number[] {
  const n = Math.max(1, Math.floor(count));
  const total = Math.max(0, Math.round(formativeTotal));
  if (total === 0) return Array.from({ length: n }, () => 0);

  // Use clean multiples of 5 when total is a multiple of 5 and >= 5 * n
  if (total % 5 === 0 && total >= n * 5) {
    const units = total / 5;
    const baseUnits = Math.floor(units / n);
    const remUnits = units % n;
    return Array.from({ length: n }, (_, i) => (baseUnits + (i < remUnits ? 1 : 0)) * 5);
  }

  const base = Math.floor(total / n);
  const rem = total % n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

export const OBEC_8_TRAITS_LABELS = [
  '1. รักชาติ ศาสน์ กษัตริย์',
  '2. ซื่อสัตย์สุจริต',
  '3. มีวินัย',
  '4. ใฝ่เรียนรู้',
  '5. อยู่อย่างพอเพียง',
  '6. มุ่งมั่นในการทำงาน',
  '7. รักความเป็นไทย',
  '8. มีจิตสาธารณะ',
];

export const OBEC_5_COMPETENCIES_LABELS = [
  '1. ความสามารถในการสื่อสาร',
  '2. ความสามารถในการคิด',
  '3. ความสามารถในการแก้ปัญหา',
  '4. ความสามารถในการใช้ทักษะชีวิต',
  '5. ความสามารถในการใช้เทคโนโลยี',
];

export function normalizeThaiStudentLine(line: string): {
  studentCode: string;
  fullName: string;
} {
  let clean = line.trim().replace(/\t+/g, ' ').replace(/\s+/g, ' ');
  let studentCode = '';

  // Leading student code (e.g., "2717 ด.ช.ธนกร มาอินทร์" or "1 2717 ด.ช.ธนกร")
  const codeMatch = clean.match(/^(?:\d{1,2}\s+)?(\d{4,10})\s+(.+)$/);
  if (codeMatch) {
    studentCode = codeMatch[1];
    clean = codeMatch[2].trim();
  } else {
    clean = clean.replace(/^\d{1,2}\.?\s+/, '').trim();
  }

  // Expand Thai prefixes automatically as shown in user screenshot
  clean = clean
    .replace(/^ด\.ช\.\s*/u, 'เด็กชาย')
    .replace(/^ด\.ญ\.\s*/u, 'เด็กหญิง')
    .replace(/^น\.ส\.\s*/u, 'นางสาว');

  return { studentCode, fullName: clean };
}

export function calculatePp5Grade(params: {
  totalScore: number;
  attendancePct: number;
  roundingPolicy?: RoundingPolicy;
  specialStatus?: '' | 'ร' | 'มส' | 'มผ';
}): string {
  if (params.specialStatus === 'ร' || params.specialStatus === 'มผ') {
    return params.specialStatus;
  }
  if (params.specialStatus === 'มส' || params.attendancePct < 80) {
    return 'มส';
  }
  const score =
    params.roundingPolicy === 'ROUND_HALF_UP'
      ? Math.round(params.totalScore)
      : params.totalScore;
  if (score >= 80) return '4';
  if (score >= 75) return '3.5';
  if (score >= 70) return '3';
  if (score >= 65) return '2.5';
  if (score >= 60) return '2';
  if (score >= 55) return '1.5';
  if (score >= 50) return '1';
  return '0';
}

export function formatQualityLevelTh(level: number): string {
  if (level >= 3) return 'ดีเยี่ยม';
  if (level === 2) return 'ดี';
  if (level === 1) return 'ผ่าน';
  return 'ไม่ผ่าน';
}
