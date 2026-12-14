/**
 * OBEC (สพฐ.) Official Thai Academic Year & Semester Calendar Utilities
 *
 * อ้างอิงระเบียบกระทรวงศึกษาธิการว่าด้วยปีการศึกษา การเปิดและปิดสถานศึกษา:
 *  - ปีการศึกษา (Academic Year `AY`): เริ่มวันที่ 16 พฤษภาคม พ.ศ. `AY` ถึง 15 พฤษภาคม พ.ศ. `AY + 1`
 *    (ในระดับเดือนของงานธุรการชั้นเรียน: พฤษภาคม พ.ศ. `AY` ถึง เมษายน พ.ศ. `AY + 1`)
 *  - ภาคเรียนที่ 1 (Semester 1): พฤษภาคม – ตุลาคม พ.ศ. `AY` (เปิด 16 พ.ค. – ปิด 10 ต.ค.)
 *  - ภาคเรียนที่ 2 (Semester 2): พฤศจิกายน พ.ศ. `AY` – เมษายน พ.ศ. `AY + 1` (เปิด 1 พ.ย. – ปิด 31 มี.ค. / เม.ย.)
 *  - รอบการประเมิน ว PA (ว 9/2564): 1 ตุลาคม – 30 กันยายน ของปีงบประมาณ
 */

export interface ObecMonthDef {
  num: string; // '01'..'12'
  monthInt: number; // 1..12
  label: string; // Full Thai month name
  short: string; // Short Thai month name
}

export const OBEC_THAI_MONTHS: readonly ObecMonthDef[] = [
  { num: '01', monthInt: 1, label: 'มกราคม', short: 'ม.ค.' },
  { num: '02', monthInt: 2, label: 'กุมภาพันธ์', short: 'ก.พ.' },
  { num: '03', monthInt: 3, label: 'มีนาคม', short: 'มี.ค.' },
  { num: '04', monthInt: 4, label: 'เมษายน', short: 'เม.ย.' },
  { num: '05', monthInt: 5, label: 'พฤษภาคม', short: 'พ.ค.' },
  { num: '06', monthInt: 6, label: 'มิถุนายน', short: 'มิ.ย.' },
  { num: '07', monthInt: 7, label: 'กรกฎาคม', short: 'ก.ค.' },
  { num: '08', monthInt: 8, label: 'สิงหาคม', short: 'ส.ค.' },
  { num: '09', monthInt: 9, label: 'กันยายน', short: 'ก.ย.' },
  { num: '10', monthInt: 10, label: 'ตุลาคม', short: 'ต.ค.' },
  { num: '11', monthInt: 11, label: 'พฤศจิกายน', short: 'พ.ย.' },
  { num: '12', monthInt: 12, label: 'ธันวาคม', short: 'ธ.ค.' },
] as const;

export interface ObecAcademicYearInfo {
  /** OBEC Academic Year in Buddhist Era, e.g. '2569' (Jan-Apr 2570 -> '2569') */
  academicYear: string;
  /** '1' (May-Oct) or '2' (Nov-Apr) */
  semester: '1' | '2';
  /** Calendar Buddhist Era year of that specific date/month, e.g. '2570' */
  calendarBeYear: string;
  /** 2-digit month string '01'..'12' */
  monthNum: string;
  /** 1..12 */
  monthInt: number;
  /** Full Thai month name */
  monthName: string;
  /** Short Thai month name */
  monthShort: string;
  /** Canonical month key 'YYYY-MM' in BE, e.g. '2570-02' */
  monthKey: string;
  /** OBEC PA / Fiscal year (Oct-Sep: month >= 10 -> BE + 1, else BE) */
  paFiscalYear: string;
  /** e.g. 'ภาคเรียนที่ 2/2569' */
  termShortLabel: string;
  /** e.g. 'ภาคเรียนที่ 2 ปีการศึกษา 2569' */
  termFullLabel: string;
  /** e.g. 'กุมภาพันธ์ พ.ศ. 2570 (ภาคเรียนที่ 2 ปีการศึกษา 2569)' */
  monthWithAcademicLabel: string;
}

/**
 * Computes exact OBEC Academic Year & Semester from any JS Date (defaults to today).
 * - May 16 .. Oct 31 => Semester 1, Academic Year = BE
 * - Nov 1  .. Dec 31 => Semester 2, Academic Year = BE
 * - Jan 1  .. May 15 => Semester 2, Academic Year = BE - 1
 */
export function resolveObecAcademicInfoFromDate(date: Date = new Date()): ObecAcademicYearInfo {
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const ceYear = safe.getFullYear();
  const monthInt = safe.getMonth() + 1; // 1..12
  const day = safe.getDate();
  const beYearNum = ceYear + 543;

  // Before May 16 still belongs to Semester 2 of the previous OBEC academic year
  const isBeforeNewAcademicYear = monthInt < 5 || (monthInt === 5 && day < 16);
  const academicYearNum = isBeforeNewAcademicYear ? beYearNum - 1 : beYearNum;
  const semester: '1' | '2' =
    !isBeforeNewAcademicYear && monthInt >= 5 && monthInt <= 10 ? '1' : '2';

  // Thai fiscal / ว PA evaluation cycle (1 Oct .. 30 Sep)
  const paFiscalYearNum = monthInt >= 10 ? beYearNum + 1 : beYearNum;

  const monthDef = OBEC_THAI_MONTHS[monthInt - 1] || OBEC_THAI_MONTHS[0];
  const academicYear = String(academicYearNum);
  const calendarBeYear = String(beYearNum);
  const monthKey = `${calendarBeYear}-${monthDef.num}`;

  return {
    academicYear,
    semester,
    calendarBeYear,
    monthNum: monthDef.num,
    monthInt,
    monthName: monthDef.label,
    monthShort: monthDef.short,
    monthKey,
    paFiscalYear: String(paFiscalYearNum),
    termShortLabel: `ภาคเรียนที่ ${semester}/${academicYear}`,
    termFullLabel: `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`,
    monthWithAcademicLabel: `${monthDef.label} พ.ศ. ${calendarBeYear} (ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear})`,
  };
}

/**
 * Computes OBEC Academic Year & Semester from a Thai BE `monthKey` (`YYYY-MM`, e.g. `'2570-02'`).
 * - Months 05..10 => Semester 1 of `YYYY`
 * - Months 11..12 => Semester 2 of `YYYY`
 * - Months 01..04 => Semester 2 of `YYYY - 1` (crucial OBEC rule!)
 */
export function resolveObecAcademicYearFromMonthKey(monthKey: string): ObecAcademicYearInfo {
  const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey || '').trim());
  if (!m) {
    return resolveObecAcademicInfoFromDate(new Date());
  }
  const beYearNum = Number(m[1]) || resolveObecAcademicInfoFromDate(new Date()).calendarBeYear as unknown as number;
  const monthInt = Math.min(12, Math.max(1, Number(m[2]) || 5));

  const academicYearNum = monthInt <= 4 ? beYearNum - 1 : beYearNum;
  const semester: '1' | '2' = monthInt >= 5 && monthInt <= 10 ? '1' : '2';
  const paFiscalYearNum = monthInt >= 10 ? beYearNum + 1 : beYearNum;

  const monthDef = OBEC_THAI_MONTHS[monthInt - 1] || OBEC_THAI_MONTHS[4];
  const academicYear = String(academicYearNum);
  const calendarBeYear = String(beYearNum);

  return {
    academicYear,
    semester,
    calendarBeYear,
    monthNum: monthDef.num,
    monthInt,
    monthName: monthDef.label,
    monthShort: monthDef.short,
    monthKey: `${calendarBeYear}-${monthDef.num}`,
    paFiscalYear: String(paFiscalYearNum),
    termShortLabel: `ภาคเรียนที่ ${semester}/${academicYear}`,
    termFullLabel: `ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear}`,
    monthWithAcademicLabel: `${monthDef.label} พ.ศ. ${calendarBeYear} (ภาคเรียนที่ ${semester} ปีการศึกษา ${academicYear})`,
  };
}

/**
 * Computes OBEC Academic Year & Semester from an ISO date string `YYYY-MM-DD` (CE or BE).
 */
export function resolveObecAcademicFromIsoDate(isoDate: string): ObecAcademicYearInfo {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || '').trim());
  if (!m) return resolveObecAcademicInfoFromDate(new Date());
  let yr = Number(m[1]);
  if (yr > 2400) yr -= 543; // tolerate BE string
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  return resolveObecAcademicInfoFromDate(new Date(yr, mo, d));
}

export interface ObecAcademicMonthSlice {
  monthKey: string; // '2569-05' .. '2570-04'
  calendarBeYear: string;
  ceYear: number;
  monthNum: string;
  monthInt: number;
  monthName: string;
  monthShort: string;
  academicYear: string;
  semester: '1' | '2';
}

/**
 * Returns the 12 months of an OBEC Academic Year in true school curriculum sequence:
 *  - Semester 1: May, Jun, Jul, Aug, Sep, Oct (BE = AY)
 *  - Semester 2: Nov, Dec (BE = AY), Jan, Feb, Mar, Apr (BE = AY + 1)
 */
export function getObecAcademicYearMonths(academicYear: string): ObecAcademicMonthSlice[] {
  const ayNum = Number(academicYear) || Number(resolveObecAcademicInfoFromDate().academicYear);
  const seq: Array<{ monthInt: number; beOffset: number; semester: '1' | '2' }> = [
    { monthInt: 5, beOffset: 0, semester: '1' },
    { monthInt: 6, beOffset: 0, semester: '1' },
    { monthInt: 7, beOffset: 0, semester: '1' },
    { monthInt: 8, beOffset: 0, semester: '1' },
    { monthInt: 9, beOffset: 0, semester: '1' },
    { monthInt: 10, beOffset: 0, semester: '1' },
    { monthInt: 11, beOffset: 0, semester: '2' },
    { monthInt: 12, beOffset: 0, semester: '2' },
    { monthInt: 1, beOffset: 1, semester: '2' },
    { monthInt: 2, beOffset: 1, semester: '2' },
    { monthInt: 3, beOffset: 1, semester: '2' },
    { monthInt: 4, beOffset: 1, semester: '2' },
  ];

  return seq.map((item) => {
    const beYear = ayNum + item.beOffset;
    const mDef = OBEC_THAI_MONTHS[item.monthInt - 1];
    return {
      monthKey: `${beYear}-${mDef.num}`,
      calendarBeYear: String(beYear),
      ceYear: beYear - 543,
      monthNum: mDef.num,
      monthInt: item.monthInt,
      monthName: mDef.label,
      monthShort: mDef.short,
      academicYear: String(ayNum),
      semester: item.semester,
    };
  });
}

export type ObecRangePreset = 'TERM_1' | 'TERM_2' | 'FULL_YEAR';

/**
 * Returns canonical startMonth / endMonth (`YYYY-MM` in BE) and Thai label for an OBEC Academic Year preset.
 */
export function getObecTermMonthRange(
  academicYear: string,
  preset: ObecRangePreset
): {
  academicYear: string;
  startMonth: string;
  endMonth: string;
  termRangeLabel: string;
  academicYearLabel: string;
} {
  const ayNum = Number(academicYear) || Number(resolveObecAcademicInfoFromDate().academicYear);
  const nextBe = ayNum + 1;
  const shortAy = String(ayNum).slice(-2);
  const shortNext = String(nextBe).slice(-2);

  if (preset === 'TERM_1') {
    return {
      academicYear: String(ayNum),
      startMonth: `${ayNum}-05`,
      endMonth: `${ayNum}-10`,
      termRangeLabel: `ภาคเรียนที่ 1 ปีการศึกษา ${ayNum} (พ.ค. – ต.ค. ${shortAy})`,
      academicYearLabel: `ปีการศึกษา ${ayNum}`,
    };
  }
  if (preset === 'TERM_2') {
    return {
      academicYear: String(ayNum),
      startMonth: `${ayNum}-11`,
      endMonth: `${nextBe}-03`,
      termRangeLabel: `ภาคเรียนที่ 2 ปีการศึกษา ${ayNum} (พ.ย. ${shortAy} – มี.ค. ${shortNext})`,
      academicYearLabel: `ปีการศึกษา ${ayNum}`,
    };
  }
  return {
    academicYear: String(ayNum),
    startMonth: `${ayNum}-05`,
    endMonth: `${nextBe}-03`,
    termRangeLabel: `ตลอดปีการศึกษา ${ayNum} (พ.ค. ${shortAy} – มี.ค. ${shortNext})`,
    academicYearLabel: `ปีการศึกษา ${ayNum}`,
  };
}

/**
 * Generates dynamic OBEC academic year options around an anchor year (never hardcoded to a single year).
 */
export function getObecAcademicYearOptions(anchorYear?: string, past = 2, future = 5): string[] {
  const base =
    Number(anchorYear) || Number(resolveObecAcademicInfoFromDate(new Date()).academicYear);
  const out: string[] = [];
  for (let y = base - past; y <= base + future; y += 1) {
    out.push(String(y));
  }
  return out;
}

/**
 * Parses a display term string like "ภาคเรียนที่ 2/2569" or "2/2569" into `{ semester, academicYear }`.
 */
export function parseObecTermString(termStr: string): { semester: '1' | '2'; academicYear: string } {
  const m = /([12])\s*\/\s*(\d{4})/.exec(String(termStr || ''));
  if (m) {
    return { semester: m[1] === '1' ? '1' : '2', academicYear: m[2] };
  }
  const now = resolveObecAcademicInfoFromDate(new Date());
  return { semester: now.semester, academicYear: now.academicYear };
}
