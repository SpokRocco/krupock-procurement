import { resolveObecAcademicInfoFromDate } from '@obec/shared';

export interface ProjectBudgetLine {
  received: number;
  spent: number;
}

export interface ProjectObjectiveOutcome {
  text: string;
  achieved: boolean;
  resultText: string;
}

export interface ProjectTargetOutcome {
  text: string;
  achieved: boolean;
  resultText: string;
}

export interface ProjectAppendixPhoto {
  id: string;
  url: string;
  caption: string;
}

export interface ProjectSummaryImpactItem {
  code: string;
  score: 1 | 2 | 3;
  note: string;
}

export interface ProjectSupervisionItem {
  code: string;
  score: 1 | 2 | 3 | 4 | 5;
  note: string;
}

export interface ProjectProgressItem {
  id: string;
  title: string;
  status: 'เสร็จแล้ว' | 'กำลังดำเนินการ' | 'ยังไม่ได้ดำเนินการ';
  comparison: 'สูงกว่าเป้าหมาย' | 'เท่ากับเป้าหมาย' | 'ต่ำกว่าเป้าหมาย';
  cost: string;
}

export interface ProjectEvalItem {
  no: number;
  hasItem: 'มี' | 'ไม่มี';
  quality: 1 | 2 | 3;
  note: string;
}

export interface ProjectReportPayload {
  // ส่วนที่ 1: ข้อมูลหน้าปก & คำนำ
  projectName: string;
  subActivityName: string;
  projectCode: string;
  semester: string;
  academicYear: string;
  departmentGroup: string;
  planName: string;
  schoolName: string;
  district: string;
  province: string;
  educationArea: string;
  coverImageUrl: string;
  schoolLogoUrl: string;
  prefacePurpose: string;
  prefaceDeveloped: string;
  prefaceImpact: string;
  prefaceSignerName: string;
  prefaceSignerPosition: string;

  // ส่วนที่ 2: บันทึกข้อความ
  garudaImageUrl: string;
  memoDocNo: string;
  memoDay: string;
  memoMonth: string;
  memoYear: string;
  memoOrganizer: string;
  memoDetail: string;
  responsibleName: string;
  headName: string;
  headComment: string;
  deputyGroup: string;
  deputyName: string;
  deputyComment: string;
  directorName: string;
  directorComment: string;

  // ส่วนที่ 3: แบบรายงานการดำเนินงาน/กิจกรรม/โครงการ (13 ข้อ)
  activityType: 'งาน/กิจกรรมตามแผน' | 'งาน/กิจกรรมเพิ่มเติม';
  startDateText: string;
  endDateText: string;
  reportSummaryDateText: string;
  q1Status: 'ดำเนินการเสร็จสิ้นแล้ว' | 'อยู่ในระหว่างดำเนินการ' | 'ยังไม่ได้ดำเนินการ';
  q2QuantityResult: 'สูงกว่าเป้าหมาย' | 'เท่ากับเป้าหมาย' | 'ต่ำกว่าเป้าหมาย';
  q2QuantityPct: string;
  q3QualityResult: 'สูงกว่าเป้าหมาย' | 'เท่ากับเป้าหมาย' | 'ต่ำกว่าเป้าหมาย';
  q3QualityReason: string;
  q4StaffFit: 'มากเกินไป' | 'เหมาะสมดี' | 'ยังต้องปรับปรุง';
  q5Cooperation: 'ได้รับความร่วมมือดีมาก' | 'ได้รับความร่วมมือพอควร' | 'ได้รับความร่วมมือน้อย';
  q6ActivityFit: 'ดี' | 'พอใช้' | 'ต้องปรับปรุง';
  q7VenueFit: 'มาก' | 'ปานกลาง' | 'น้อย';
  q8Timeline: 'ตามที่ระบุไว้ในแผน' | 'เร็วกว่าที่ระบุไว้ในแผน' | 'ช้ากว่าที่ระบุไว้ในแผน';
  q9CostCompare: 'สูงกว่าเป้าหมาย' | 'เท่ากับเป้าหมาย' | 'ต่ำกว่าเป้าหมาย';
  q10Tools: string[]; // ['แบบประเมินผล', 'แบบสังเกต', 'ผลการประชุมสรุปงาน']
  q11Problems: string[];
  q11StepReason: string;
  q11TimeReason: string;
  q11OtherDetail: string;
  q12Suggestions: string;
  q13Continuity: string;

  // ส่วนที่ 4: รายงานผลการดำเนินโครงการ (หัวข้อ 1 - 5)
  rationale: string;
  objectives: ProjectObjectiveOutcome[];
  targets: ProjectTargetOutcome[];
  procedures: string[];
  budget: {
    subsidy: ProjectBudgetLine;
    revenue: ProjectBudgetLine;
    free15: ProjectBudgetLine;
    other: ProjectBudgetLine;
  };

  // ส่วนที่ 5: การประเมินโครงการ & สรุปผล (หัวข้อ 6 - 8)
  populationText: string;
  sampleText: string;
  respondentsTeachers: number;
  respondentsStudents: number;
  satisfactionScores: number[]; // 12 items (1.0 - 5.0)
  evalSuggestions: [string, string, string];
  finalRecommendations: string;

  // ส่วนที่ 6: ภาคผนวก (ภาพกิจกรรม)
  appendixVenue: string;
  appendixDateText: string;
  appendixPhotos: ProjectAppendixPhoto[];

  // ส่วนที่ 7: แบบสรุปผล (15 ข้อ / 45 คะแนน) & แบบกำกับติดตามนิเทศ (13 ข้อ / 65 คะแนน)
  summaryImpactItems: ProjectSummaryImpactItem[];
  supervisionRound: string;
  supervisionDateText: string;
  supervisorName: string;
  supervisionItems: ProjectSupervisionItem[];

  // ส่วนที่ 8: รายงานความก้าวหน้า & แบบประเมินโครงการ (10 ข้อ / 30 คะแนน)
  progressRound: string;
  progressDateText: string;
  progressItems: ProjectProgressItem[];
  progressHeadName: string;
  progressHeadComment: string;
  progressDirectorComment: string;
  projectEvalRound: string;
  projectEvalDateText: string;
  projectEvaluatorName: string;
  projectEvalItems: ProjectEvalItem[];
}

export interface ProjectReportRecordDto {
  id: string;
  project_code: string;
  project_name: string;
  sub_activity_name: string;
  department_group: string;
  plan_name: string;
  semester: string;
  academic_year: string;
  school_name: string;
  district: string;
  province: string;
  education_area: string;
  responsible_name: string;
  director_name: string;
  status: 'DRAFT' | 'SUBMITTED' | 'COMPLETED';
  budget_received: number;
  budget_spent: number;
  budget_remaining: number;
  satisfaction_avg: number;
  satisfaction_level: string;
  summary_score_45: number;
  supervision_score_65: number;
  evaluation_score_30: number;
  photos_count: number;
  report_payload?: ProjectReportPayload;
  created_by_user_id: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// EXACT REFERENCE RUBRIC DEFINITIONS (100% MATCH TO UPLOADED PDF & SCREENSHOTS)
// ============================================================================

export const SATISFACTION_CRITERIA_12 = [
  { group: '1. ด้านทรัพยากรที่ใช้', code: '1.1', label: 'ความเหมาะสมของงบประมาณ' },
  { group: '1. ด้านทรัพยากรที่ใช้', code: '1.2', label: 'ความเหมาะสมของโครงการกับสภาพการดำเนินการจริง' },
  { group: '1. ด้านทรัพยากรที่ใช้', code: '1.3', label: 'ความร่วมมือของบุคลากร ผู้เกี่ยวข้องในการปฏิบัติงาน /โครงการ' },
  { group: '1. ด้านทรัพยากรที่ใช้', code: '1.4', label: 'ปริมาณวัสดุอุปกรณ์เพียงพอสำหรับการดำเนินงาน/โครงการ' },
  { group: '1. ด้านทรัพยากรที่ใช้', code: '1.5', label: 'ความเหมาะสมของสถานที่ที่ใช้ในการดำเนินงาน/ โครงการ' },
  { group: '2. ประเมินกระบวนการดำเนินงานตามกระบวนการ', code: '2.1', label: 'โครงการมีการดำเนินงานตามขั้นตอนและวิธีการดำเนินโครงการ' },
  { group: '2. ประเมินกระบวนการดำเนินงานตามกระบวนการ', code: '2.2', label: 'ความเหมาะสมของกิจกรรมและขั้นตอนวิธีการดำเนินโครงการ' },
  {
    group: '2. ประเมินกระบวนการดำเนินงานตามกระบวนการ',
    code: '2.3',
    label: 'ขั้นตอนและวิธีการในการดำเนินโครงการสามารถส่งผลให้ผู้เข้าร่วมโครงการมีคุณลักษณะที่พึงประสงค์ ได้ตามวัตถุประสงค์ และ เป้าหมาย เชิงคุณภาพ',
  },
  {
    group: '2. ประเมินกระบวนการดำเนินงานตามกระบวนการ',
    code: '2.4',
    label: 'ขั้นตอนและวิธีการดำเนินโครงการมีการส่งเสริมการมีส่วนร่วมระหว่าง ผู้รับผิดชอบโครงการ /วิทยากร/ผู้เข้าร่วมโครงการ',
  },
  { group: '3. ประเมินผลการดำเนินงาน', code: '3.1', label: 'ผลการดำเนินงานเป็นไปตามวัตถุประสงค์ที่กำหนดไว้มากน้อยเพียงใด' },
  { group: '3. ประเมินผลการดำเนินงาน', code: '3.2', label: 'ผลการดำเนินงานเป็นไปตามเป้าหมายเชิงคุณภาพที่กำหนดไว้มากน้อยเพียงใด' },
  { group: '3. ประเมินผลการดำเนินงาน', code: '3.3', label: 'ผลการดำเนินงานเป็นไปตามเป้าหมายเชิงปริมาณที่กำหนดไว้มากน้อยเพียงใด' },
] as const;

export const SUMMARY_IMPACT_CRITERIA_15 = [
  { group: '1. ผลที่นักเรียนได้รับ', groupNo: '1.', code: '1.1', label: 'มีความเข้าใจในเนื้อหาวิชามากขึ้น' },
  { group: '1. ผลที่นักเรียนได้รับ', groupNo: '1.', code: '1.2', label: 'มีการทำงานเป็นหมู่คณะ รักเพื่อน รู้จักเสียสละ' },
  { group: '1. ผลที่นักเรียนได้รับ', groupNo: '1.', code: '1.3', label: 'กล้าแสดงออกในทางที่สร้างสรรค์' },
  { group: '1. ผลที่นักเรียนได้รับ', groupNo: '1.', code: '1.4', label: 'มีคุณธรรม จริยธรรม' },
  { group: '1. ผลที่นักเรียนได้รับ', groupNo: '1.', code: '1.5', label: 'มีความภูมิใจในท้องถิ่นตนเอง' },
  { group: '2. ผลที่ครูได้รับ', groupNo: '2.', code: '2.1', label: 'สามารถนำความรู้มาพัฒนาปรับปรุงแก้ไข การเรียนรู้ของผู้เรียน' },
  { group: '2. ผลที่ครูได้รับ', groupNo: '2.', code: '2.2', label: 'สร้างความสัมพันธ์อันดีระหว่างโรงเรียน ชุมชนและคณะครู' },
  { group: '2. ผลที่ครูได้รับ', groupNo: '2.', code: '2.3', label: 'มีความภาคภูมิใจในหน้าที่ที่ปฏิบัติ' },
  { group: '2. ผลที่ครูได้รับ', groupNo: '2.', code: '2.4', label: 'ช่วยส่งเสริมในการปฏิบัติงานให้มีความเจริญก้าวหน้า' },
  { group: '2. ผลที่ครูได้รับ', groupNo: '2.', code: '2.5', label: 'ชื่อเสียงของโรงเรียน และคณะครูเป็นที่ยอมรับของชุมชน' },
  { group: '3. ผลที่ชุมชนได้รับ', groupNo: '3.', code: '3.1', label: 'ชุมชนมีความเชื่อมั่นและศรัทธาต่อโรงเรียน' },
  { group: '3. ผลที่ชุมชนได้รับ', groupNo: '3.', code: '3.2', label: 'ชุมชนได้เข้ามามีส่วนร่วมในการจัดการเรียนการสอนและกิจกรรมต่าง ๆ' },
  { group: '3. ผลที่ชุมชนได้รับ', groupNo: '3.', code: '3.3', label: 'ชุมชนได้ให้ความร่วมมือสนับสนุนทางวิชาการและด้านงบประมาณ' },
  { group: '3. ผลที่ชุมชนได้รับ', groupNo: '3.', code: '3.4', label: 'ชุมชนได้เข้ามามีส่วนร่วมในการบริหารงานของโรงเรียน' },
  { group: '3. ผลที่ชุมชนได้รับ', groupNo: '3.', code: '3.5', label: 'ชุมชนมีความเชื่อมั่นในคุณภาพของนักเรียน' },
] as const;

export const SUPERVISION_CRITERIA_13 = [
  { group: 'หลักการและเหตุผล', code: 'sup-1', label: '1. มีความสอดคล้องกับนโยบายโรงเรียน' },
  { group: 'หลักการและเหตุผล', code: 'sup-2', label: '2. มีความสอดคล้องกับความต้องการบุคลากร' },
  { group: 'วัตถุประสงค์', code: 'sup-3', label: '1. สอดคล้องกับหลักการและเหตุผล' },
  { group: 'วัตถุประสงค์', code: 'sup-4', label: '2. ระบุสิ่งที่ต้องการชัดเจน' },
  { group: 'เป้าหมาย', code: 'sup-5', label: '1. ระบุสิ่งที่ต้องการทั้งปริมาณและคุณค่า' },
  { group: 'เป้าหมาย', code: 'sup-6', label: '2. สามารถตรวจรับและประเมินผลได้' },
  { group: 'กิจกรรม', code: 'sup-7', label: '1. กำหนดไว้ชัดเจนจนสามารถปฏิบัติงานได้' },
  { group: 'กิจกรรม', code: 'sup-8', label: '2. ทุกกิจกรรมสอดคล้องกับวัตถุประสงค์' },
  { group: 'กิจกรรม', code: 'sup-9', label: '3. ชุมชนเข้ามามีส่วนร่วมในการดำเนินการ' },
  { group: 'งบประมาณ', code: 'sup-10', label: '1. ความเหมาะสมของค่าใช้จ่ายกับผลตอบแทน' },
  { group: 'งบประมาณ', code: 'sup-11', label: '2. กำหนดค่าใช้จ่ายสอดคล้องกับกิจกรรม' },
  { group: 'ประเมินผล', code: 'sup-12', label: '1. มีเครื่องมือระบุไว้ชัดเจน' },
  { group: 'ประเมินผล', code: 'sup-13', label: '2. มีการประเมินผลอย่างต่อเนื่อง' },
] as const;

export const PROJECT_EVAL_CRITERIA_10 = [
  { no: 1, label: 'มีแผนงาน/โครงการ/คณะกรรมการดำเนินงานชัดเจนและเหมาะสม' },
  { no: 2, label: 'มีความสอดคล้องต่อความต้องการของโรงเรียนและผู้เรียน' },
  { no: 3, label: 'ระบุเกณฑ์ความสำเร็จ(ตัวชี้วัด)/ระยะเวลาชัดเจน' },
  { no: 4, label: 'ระบุกิจกรรมไว้ชัดเจน/สามารถปฏิบัติได้ (มีความเป็นไปได้)' },
  { no: 5, label: 'ระบุวิธีประเมินผลชัดเจน' },
  { no: 6, label: 'นักเรียนและชุมชนเข้ามามีส่วนร่วม' },
  { no: 7, label: 'ความเหมาะสมและสอดคล้องของค่าใช้จ่าย' },
  { no: 8, label: 'ความก้าวหน้าของโครงการ' },
  { no: 9, label: 'ความร่วมมือของผู้ร่วมโครงการ' },
  { no: 10, label: 'มีการนิเทศกำกับติดตาม' },
] as const;

export const PROBLEM_OPTIONS_Q11 = [
  { key: 'mismatch', label: 'กิจกรรมไม่สอดคล้องกับความต้องการหรือปัญหา' },
  { key: 'coord', label: 'ขาดการประสานงานระหว่างคณะดำเนินการหรือผู้ที่เกี่ยวข้อง' },
  { key: 'equipment', label: 'อุปกรณ์ที่ใช้ในการทำงานขัดข้อง / ทำงานได้ไม่ตรงต่อความต้องการ' },
  { key: 'step', label: 'ขั้นตอนในการปฏิบัติงานของกิจกรรม/งาน/โครงการ เนื่องจาก...', detailField: 'q11StepReason' as const },
  { key: 'time', label: 'ขั้นตอนในการปฏิบัติงานไม่เป็นไปตามเวลาที่กำหนดเพราะ...', detailField: 'q11TimeReason' as const },
  { key: 'budget', label: 'งบประมาณที่ใช้ในการดำเนินการขัดข้องทำให้การเบิกจ่าย ล่าช้าหรือเบิกไม่ได้' },
  { key: 'other', label: 'อื่นๆ...', detailField: 'q11OtherDetail' as const },
] as const;

export const SCHOOL_DEPARTMENT_PRESETS = [
  'กลุ่มบริหารวิชาการ',
  'กลุ่มบริหารงบประมาณและแผนงาน',
  'กลุ่มบริหารงานบุคคล',
  'กลุ่มบริหารทั่วไป',
  'งานธุรการชั้นเรียนและระบบดูแลช่วยเหลือนักเรียน',
  'กลุ่มสาระการเรียนรู้ภาษาไทย',
  'กลุ่มสาระการเรียนรู้คณิตศาสตร์',
  'กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี',
  'กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม',
  'กลุ่มสาระการเรียนรู้สุขศึกษาและพลศึกษา',
  'กลุ่มสาระการเรียนรู้ศิลปะ',
  'กลุ่มสาระการเรียนรู้การงานอาชีพ',
  'กลุ่มสาระการเรียนรู้ภาษาต่างประเทศ',
  'กิจกรรมพัฒนาผู้เรียน',
] as const;

export const SCHOOL_PLAN_PRESETS = [
  'แผนงานบริหารจัดการศึกษา',
  'แผนงานพัฒนาคุณภาพผู้เรียนตามหลักสูตรสถานศึกษา',
  'แผนงานส่งเสริมคุณธรรม จริยธรรม และคุณลักษณะอันพึงประสงค์',
  'แผนงานส่งเสริมระบบดูแลช่วยเหลือนักเรียนและอนามัยโรงเรียน',
  'แผนงานพัฒนาสื่อนวัตกรรมและเทคโนโลยีดิจิทัลเพื่อการเรียนรู้',
  'แผนงานพัฒนาอาคารสถานที่ สิ่งแวดล้อม และแหล่งเรียนรู้',
] as const;

// ============================================================================
// REAL-TIME COMPUTATION ENGINE (100% FAITHFUL TO REFERENCE FORMULAS)
// ============================================================================
export function computeProjectReportMetrics(data: ProjectReportPayload) {
  const b = data.budget;
  const subRem = Number(((b.subsidy.received || 0) - (b.subsidy.spent || 0)).toFixed(2));
  const revRem = Number(((b.revenue.received || 0) - (b.revenue.spent || 0)).toFixed(2));
  const f15Rem = Number(((b.free15.received || 0) - (b.free15.spent || 0)).toFixed(2));
  const othRem = Number(((b.other.received || 0) - (b.other.spent || 0)).toFixed(2));
  const totalReceived = Number(
    ((b.subsidy.received || 0) + (b.revenue.received || 0) + (b.free15.received || 0) + (b.other.received || 0)).toFixed(2)
  );
  const totalSpent = Number(
    ((b.subsidy.spent || 0) + (b.revenue.spent || 0) + (b.free15.spent || 0) + (b.other.spent || 0)).toFixed(2)
  );
  const totalRemaining = Number((totalReceived - totalSpent).toFixed(2));

  const tCnt = Math.max(0, Number(data.respondentsTeachers || 0));
  const sCnt = Math.max(0, Number(data.respondentsStudents || 0));
  const totalResp = tCnt + sCnt;
  const teacherPct = totalResp > 0 ? Number(((tCnt / totalResp) * 100).toFixed(2)) : 0;
  const studentPct = totalResp > 0 ? Number(((sCnt / totalResp) * 100).toFixed(2)) : 0;

  const scores = Array.from({ length: 12 }, (_, i) => {
    const v = Number(data.satisfactionScores?.[i] ?? 4.5);
    return Number.isFinite(v) ? Math.max(1, Math.min(5, v)) : 4.5;
  });
  const avgDomain1 = Number((scores.slice(0, 5).reduce((a, x) => a + x, 0) / 5).toFixed(2));
  const avgDomain2 = Number((scores.slice(5, 9).reduce((a, x) => a + x, 0) / 4).toFixed(2));
  const avgDomain3 = Number((scores.slice(9, 12).reduce((a, x) => a + x, 0) / 3).toFixed(2));
  const avgSatisfaction = Number((scores.reduce((a, x) => a + x, 0) / 12).toFixed(2));
  const satisfactionLevel =
    avgSatisfaction >= 4.5
      ? 'ดีเยี่ยม'
      : avgSatisfaction >= 3.5
      ? 'ดี'
      : avgSatisfaction >= 2.5
      ? 'ปานกลาง'
      : avgSatisfaction >= 1.5
      ? 'พอใช้'
      : 'ปรับปรุง';
  const isSatisfactory = avgSatisfaction >= 4.0;

  const summaryScore45 = data.summaryImpactItems.reduce((acc, it) => acc + Number(it.score || 0), 0);
  const supervisionScore65 = data.supervisionItems.reduce((acc, it) => acc + Number(it.score || 0), 0);
  const supervisionPct = Number(((supervisionScore65 / 65) * 100).toFixed(2));
  const supervisionLevel =
    supervisionPct >= 90
      ? 'ดีเยี่ยม'
      : supervisionPct >= 80
      ? 'ดี'
      : supervisionPct >= 60
      ? 'ปานกลาง'
      : supervisionPct >= 40
      ? 'พอใช้'
      : 'ปรับปรุง';
  const supervisionPass = supervisionPct >= 60;

  const evalScore30 = data.projectEvalItems.reduce((acc, it) => acc + Number(it.quality || 0), 0);
  const evalPct = Number(((evalScore30 / 30) * 100).toFixed(2));
  const evalVerdict: 'GOOD' | 'IMPROVE' | 'STOP' =
    evalScore30 >= 22 ? 'GOOD' : evalScore30 >= 15 ? 'IMPROVE' : 'STOP';

  return {
    subRem,
    revRem,
    f15Rem,
    othRem,
    totalReceived,
    totalSpent,
    totalRemaining,
    tCnt,
    sCnt,
    totalResp,
    teacherPct,
    studentPct,
    scores,
    avgDomain1,
    avgDomain2,
    avgDomain3,
    avgSatisfaction,
    satisfactionLevel,
    isSatisfactory,
    summaryScore45,
    supervisionScore65,
    supervisionPct,
    supervisionLevel,
    supervisionPass,
    evalScore30,
    evalPct,
    evalVerdict,
  };
}

// ============================================================================
// DEFAULT EMPTY FORM (PRE-FILLED WITH BAN HAT KHET SCHOOL CONTEXT!)
// ============================================================================
export function createEmptyProjectReport(defaults?: {
  schoolName?: string;
  district?: string;
  province?: string;
  educationArea?: string;
  academicYear?: string;
  semester?: string;
  directorName?: string;
  responsibleName?: string;
  logoUrl?: string;
  projectCode?: string;
}): ProjectReportPayload {
  const now = new Date();
  const obecNow = resolveObecAcademicInfoFromDate(now);
  const thaiMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ];
  const todayDay = String(now.getDate());
  const todayMonth = thaiMonths[now.getMonth()];
  const todayBeYear = String(now.getFullYear() + 543);
  const todayFullTh = `${todayDay} ${todayMonth} ${todayBeYear}`;
  const defaultAy = defaults?.academicYear || obecNow.academicYear;
  const defaultSem = defaults?.semester || obecNow.semester;

  return {
    projectName: '',
    subActivityName: '',
    projectCode: defaults?.projectCode || '01',
    semester: defaultSem,
    academicYear: defaultAy,
    departmentGroup: 'กลุ่มบริหารวิชาการ',
    planName: 'แผนงานบริหารจัดการศึกษา',
    schoolName: defaults?.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    district: defaults?.district || 'ภูเพียง',
    province: defaults?.province || 'น่าน',
    educationArea: defaults?.educationArea || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    coverImageUrl: '',
    schoolLogoUrl: defaults?.logoUrl || '',
    prefacePurpose: '',
    prefaceDeveloped: '',
    prefaceImpact: '',
    prefaceSignerName: defaults?.responsibleName || '',
    prefaceSignerPosition: 'หัวหน้ากลุ่มสาระฯ/งาน/โครงการ',

    garudaImageUrl: '',
    memoDocNo: `พิเศษ/${defaultAy}`,
    memoDay: todayDay,
    memoMonth: todayMonth,
    memoYear: todayBeYear,
    memoOrganizer: 'กลุ่มบริหารวิชาการ ร่วมกับคณะครูโรงเรียนบ้านหาดเค็ด',
    memoDetail: '',
    responsibleName: defaults?.responsibleName || '',
    headName: '',
    headComment: '',
    deputyGroup: 'วิชาการ',
    deputyName: '',
    deputyComment: '',
    directorName: defaults?.directorName || '',
    directorComment: '',

    activityType: 'งาน/กิจกรรมตามแผน',
    startDateText: '',
    endDateText: '',
    reportSummaryDateText: todayFullTh,
    q1Status: 'ดำเนินการเสร็จสิ้นแล้ว',
    q2QuantityResult: 'สูงกว่าเป้าหมาย',
    q2QuantityPct: '',
    q3QualityResult: 'สูงกว่าเป้าหมาย',
    q3QualityReason: '',
    q4StaffFit: 'เหมาะสมดี',
    q5Cooperation: 'ได้รับความร่วมมือดีมาก',
    q6ActivityFit: 'ดี',
    q7VenueFit: 'มาก',
    q8Timeline: 'ตามที่ระบุไว้ในแผน',
    q9CostCompare: 'เท่ากับเป้าหมาย',
    q10Tools: ['แบบประเมินผล'],
    q11Problems: [],
    q11StepReason: '',
    q11TimeReason: '',
    q11OtherDetail: '',
    q12Suggestions: '',
    q13Continuity: '',

    rationale: '',
    objectives: [
      { text: '', achieved: true, resultText: 'บรรลุตามวัตถุประสงค์' },
      { text: '', achieved: true, resultText: 'บรรลุตามวัตถุประสงค์' },
      { text: '', achieved: true, resultText: 'บรรลุตามวัตถุประสงค์' },
    ],
    targets: [
      { text: '', achieved: true, resultText: 'สูงกว่าเป้าหมายที่กำหนด' },
      { text: '', achieved: true, resultText: 'เป็นไปตามเป้าหมายที่กำหนด' },
    ],
    procedures: ['', '', '', '', ''],
    budget: {
      subsidy: { received: 0, spent: 0 },
      revenue: { received: 0, spent: 0 },
      free15: { received: 0, spent: 0 },
      other: { received: 0, spent: 0 },
    },

    populationText: '',
    sampleText: '',
    respondentsTeachers: 0,
    respondentsStudents: 0,
    satisfactionScores: Array.from({ length: 12 }, () => 4.5),
    evalSuggestions: ['', '', ''],
    finalRecommendations: '',

    appendixVenue: 'โรงเรียนบ้านหาดเค็ด อำเภอภูเพียง จังหวัดน่าน',
    appendixDateText: `วันที่ ${todayDay} เดือน ${todayMonth} พ.ศ. ${todayBeYear}`,
    appendixPhotos: [],

    summaryImpactItems: SUMMARY_IMPACT_CRITERIA_15.map((c) => ({
      code: c.code,
      score: 3,
      note: '',
    })),
    supervisionRound: '1',
    supervisionDateText: todayFullTh,
    supervisorName: '',
    supervisionItems: SUPERVISION_CRITERIA_13.map((c) => ({
      code: c.code,
      score: 5,
      note: '',
    })),

    progressRound: '1',
    progressDateText: todayFullTh,
    progressItems: [
      { id: 'pg-1', title: '', status: 'เสร็จแล้ว', comparison: 'เท่ากับเป้าหมาย', cost: '' },
      { id: 'pg-2', title: '', status: 'เสร็จแล้ว', comparison: 'เท่ากับเป้าหมาย', cost: '' },
      { id: 'pg-3', title: '', status: 'เสร็จแล้ว', comparison: 'เท่ากับเป้าหมาย', cost: '' },
    ],
    progressHeadName: '',
    progressHeadComment: '',
    progressDirectorComment: '',
    projectEvalRound: '1',
    projectEvalDateText: todayFullTh,
    projectEvaluatorName: '',
    projectEvalItems: PROJECT_EVAL_CRITERIA_10.map((c) => ({
      no: c.no,
      hasItem: 'มี',
      quality: 3,
      note: '',
    })),
  };
}

// ============================================================================
// AUTHENTIC BAN HAT KHET SCHOOL SAMPLE PROJECT ("ข้อมูลตัวอย่าง")
// ============================================================================
export function createBanHatKhetSampleProject(defaults?: {
  schoolName?: string;
  directorName?: string;
  responsibleName?: string;
  logoUrl?: string;
  academicYear?: string;
}): ProjectReportPayload {
  const base = createEmptyProjectReport({
    schoolName: defaults?.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    directorName: defaults?.directorName || '',
    responsibleName: defaults?.responsibleName || 'นายปิยะพันธุ์ ขันไร่',
    logoUrl: defaults?.logoUrl || '',
    academicYear: defaults?.academicYear || '2569',
    projectCode: '01',
  });

  return {
    ...base,
    projectName: 'โครงการยกระดับผลสัมฤทธิ์ทางการเรียนและส่งเสริมทักษะการเรียนรู้ในศตวรรษที่ 21 (Coding & Active Learning)',
    subActivityName: 'กิจกรรมค่ายบูรณาการวิทยาการคำนวณ สะเต็มศึกษา และนวัตกรรมห้องเรียนดิจิทัล',
    departmentGroup: 'กลุ่มบริหารวิชาการ / กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี',
    planName: 'แผนงานพัฒนาคุณภาพผู้เรียนตามหลักสูตรสถานศึกษา',
    prefacePurpose:
      'ส่งเสริมและยกระดับผลสัมฤทธิ์ทางการเรียนของนักเรียนระดับชั้นประถมศึกษาปีที่ 1 ถึงมัธยมศึกษาปีที่ 3 ให้มีทักษะการคิดวิเคราะห์ การแก้ปัญหาอย่างเป็นระบบ และสามารถประยุกต์ใช้เทคโนโลยีดิจิทัลอย่างสร้างสรรค์',
    prefaceDeveloped:
      'กระบวนการจัดการเรียนรู้เชิงรุก (Active Learning) สื่อนวัตกรรมห้องเรียนอัจฉริยะ และสมรรถนะด้านวิทยาการคำนวณของผู้เรียนครบทุกระดับชั้น',
    prefaceImpact:
      'นักเรียนโรงเรียนบ้านหาดเค็ดมีผลสัมฤทธิ์ทางการเรียนสูงขึ้นตามค่าเป้าหมายของสถานศึกษา มีความสุขในการเรียนรู้ และมีผลงานนวัตกรรมเป็นที่ยอมรับของชุมชนและผู้ปกครอง',
    memoOrganizer: 'กลุ่มบริหารวิชาการ ร่วมกับคณะครูโรงเรียนบ้านหาดเค็ด',
    memoDetail:
      'ดำเนินการจัดกิจกรรมค่ายบูรณาการวิทยาการคำนวณและ Active Learning ระหว่างวันที่ 15 – 28 พฤศจิกายน 2569 ณ อาคารอเนกประสงค์และห้องปฏิบัติการคอมพิวเตอร์ โรงเรียนบ้านหาดเค็ด โดยมีคณะครูและนักเรียนระดับชั้น ป.1 – ม.3 เข้าร่วมครบทุกชั้นเรียน',
    startDateText: '1 พฤศจิกายน 2569',
    endDateText: '30 พฤศจิกายน 2569',
    q2QuantityPct: '96.50',
    q3QualityReason: 'นักเรียนร้อยละ 92.40 มีผลการประเมินสมรรถนะและชิ้นงานสร้างสรรค์อยู่ในระดับดีถึงดีเยี่ยม สูงกว่าเป้าหมายที่กำหนดไว้ร้อยละ 85',
    q10Tools: ['แบบประเมินผล', 'แบบสังเกต', 'ผลการประชุมสรุปงาน'],
    q12Suggestions:
      'ควรขยายระยะเวลาฝึกปฏิบัติการสร้างโครงงานนวัตกรรมเพิ่มเติมในภาคเรียนถัดไป และเชิญวิทยากรจากชุมชนร่วมแลกเปลี่ยนเรียนรู้',
    q13Continuity:
      'โครงการมีความเหมาะสมสอดคล้องกับบริบทและแผนพัฒนาคุณภาพการศึกษาของโรงเรียนบ้านหาดเค็ดอย่างยิ่ง ควรดำเนินการต่อเนื่องในปีการศึกษาต่อไป',
    rationale:
      'ตามนโยบายสำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.) และสำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1 ที่มุ่งเน้นการพัฒนาคุณภาพผู้เรียนให้มีสมรรถนะสำคัญในศตวรรษที่ 21 โดยเฉพาะทักษะการคิดเชิงคำนวณ การใช้เทคโนโลยีดิจิทัลอย่างรู้เท่าทัน และการเรียนรู้แบบลงมือปฏิบัติจริง โรงเรียนบ้านหาดเค็ดจึงจัดทำโครงการยกระดับผลสัมฤทธิ์ทางการเรียนและส่งเสริมทักษะ Coding & Active Learning เพื่อเปิดโอกาสให้นักเรียนได้พัฒนาศักยภาพอย่างเต็มที่',
    objectives: [
      {
        text: 'เพื่อยกระดับผลสัมฤทธิ์ทางการเรียนของนักเรียนในกลุ่มสาระหลักให้สูงขึ้นตามค่าเป้าหมายสถานศึกษา',
        achieved: true,
        resultText: 'บรรลุตามวัตถุประสงค์ (ผลสัมฤทธิ์เพิ่มขึ้นเฉลี่ยร้อยละ 6.8)',
      },
      {
        text: 'เพื่อส่งเสริมทักษะการคิดวิเคราะห์ การแก้ปัญหา และการใช้เทคโนโลยีดิจิทัลอย่างสร้างสรรค์',
        achieved: true,
        resultText: 'บรรลุตามวัตถุประสงค์ (นักเรียนสร้างชิ้นงานครบ 100%)',
      },
      {
        text: 'เพื่อพัฒนาสื่อนวัตกรรมและกระบวนการจัดการเรียนรู้เชิงรุก (Active Learning) ของคณะครู',
        achieved: true,
        resultText: 'บรรลุตามวัตถุประสงค์ (ครูมีสื่อนวัตกรรมอย่างน้อยคนละ 1 เรื่อง)',
      },
    ],
    targets: [
      {
        text: 'เชิงปริมาณ: นักเรียนชั้น ป.1 – ม.3 เข้าร่วมกิจกรรมไม่น้อยกว่าร้อยละ 90 ของจำนวนนักเรียนทั้งหมด',
        achieved: true,
        resultText: 'สูงกว่าเป้าหมายที่กำหนด (เข้าร่วมร้อยละ 96.50)',
      },
      {
        text: 'เชิงคุณภาพ: นักเรียนและครูมีความพึงพอใจต่อการจัดกิจกรรมอยู่ในระดับดีขึ้นไป (ค่าเฉลี่ย ≥ 4.00)',
        achieved: true,
        resultText: 'สูงกว่าเป้าหมายที่กำหนด (ค่าเฉลี่ย 4.71 ระดับดีเยี่ยม)',
      },
    ],
    procedures: [
      'ขั้นวางแผน (Plan): ประชุมคณะครูวิเคราะห์สภาพปัญหา จัดทำโครงการ และเสนอขออนุมัติต่อผู้บริหารสถานศึกษา',
      'ขั้นเตรียมการ: แต่งตั้งคณะกรรมการดำเนินงาน จัดซื้อจัดหาวัสดุอุปกรณ์การเรียนรู้ และประสานงานผู้เกี่ยวข้อง',
      'ขั้นดำเนินการ (Do): จัดกิจกรรมค่ายบูรณาการ Active Learning และฐานการเรียนรู้วิทยาการคำนวณสำหรับนักเรียนทุกระดับชั้น',
      'ขั้นติดตามและประเมินผล (Check): นิเทศกำกับติดตามระหว่างจัดกิจกรรม เก็บแบบประเมินความพึงพอใจและตรวจประเมินผลงานนักเรียน',
      'ขั้นสรุปและปรับปรุง (Act): วิเคราะห์ข้อมูล สรุปผลรายงานโครงการเสนอผู้บริหาร และนำข้อเสนอแนะไปพัฒนาแผนงานปีการศึกษาต่อไป',
    ],
    budget: {
      subsidy: { received: 8500, spent: 8250 },
      revenue: { received: 0, spent: 0 },
      free15: { received: 3500, spent: 3500 },
      other: { received: 0, spent: 0 },
    },
    populationText: 'คณะครู บุคลากรทางการศึกษา และนักเรียนโรงเรียนบ้านหาดเค็ด ระดับชั้น ป.1 – ม.3',
    sampleText: 'ผู้เข้าร่วมโครงการและตอบแบบประเมินความพึงพอใจ จำนวน 48 คน (ครู 8 คน นักเรียน 40 คน)',
    respondentsTeachers: 8,
    respondentsStudents: 40,
    satisfactionScores: [4.75, 4.8, 4.85, 4.6, 4.7, 4.75, 4.8, 4.65, 4.7, 4.65, 4.7, 4.6],
    evalSuggestions: [
      'นักเรียนสนุกกับฐานกิจกรรมลงมือปฏิบัติจริง อยากให้จัดเพิ่มทุกภาคเรียน',
      'ควรจัดแสดงนิทรรศการผลงานนักเรียนให้ผู้ปกครองและชุมชนเข้าชมร่วมด้วย',
      'ควรจัดสรรสื่ออุปกรณ์ดิจิทัลและชุดทดลองให้เพียงพอกับกลุ่มย่อยมากขึ้น',
    ],
    finalRecommendations:
      'ควรจัดสรรงบประมาณสนับสนุนต่อเนื่องในแผนปฏิบัติการประจำปีถัดไป และขยายผลนำรูปแบบการเรียนรู้เชิงรุกบูรณาการร่วมกับทุกกลุ่มสาระการเรียนรู้',
    appendixVenue: 'อาคารอเนกประสงค์และห้องปฏิบัติการคอมพิวเตอร์ โรงเรียนบ้านหาดเค็ด อ.ภูเพียง จ.น่าน',
    progressItems: [
      {
        id: 'pg-1',
        title: 'ประชุมวางแผน จัดทำโครงการ และขออนุมัติงบประมาณ',
        status: 'เสร็จแล้ว',
        comparison: 'เท่ากับเป้าหมาย',
        cost: '0.00',
      },
      {
        id: 'pg-2',
        title: 'จัดซื้อวัสดุอุปกรณ์การเรียนรู้และสื่อกิจกรรมฐาน Active Learning',
        status: 'เสร็จแล้ว',
        comparison: 'เท่ากับเป้าหมาย',
        cost: '8,250.00',
      },
      {
        id: 'pg-3',
        title: 'จัดค่ายบูรณาการวิทยาการคำนวณและสรุปผลนิทรรศการผลงานนักเรียน',
        status: 'เสร็จแล้ว',
        comparison: 'สูงกว่าเป้าหมาย',
        cost: '3,500.00',
      },
    ],
  };
}
