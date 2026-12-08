import type {
  PlatformDatabase,
  SchoolCurriculumSubjectEntity,
  SchoolReportActivityRow,
  SchoolReportHeaderFooterConfig,
  TimetableColorKey,
} from '../types/storeTypes.js';

export interface ObecIndicatorSeed {
  code: string;
  description: string;
  maxScore: number;
}

interface SubjectSeedTuple {
  code: string;
  name: string;
  area: string;
  kind: 'CORE' | 'ADDITIONAL' | 'ACTIVITY';
  hrsSem: number;
  hrsYear: number;
  credits: number;
  color: TimetableColorKey;
  obecIndicators?: ObecIndicatorSeed[];
}

/**
 * Official OBEC Core Curriculum B.E. 2551 (Revised 2560) — Science & Technology Strand 4 (Technology):
 * - Standard ว 4.2 (วิทยาการคำนวณ / Computing Science): ป.1 – ม.3 (ALL 9 grades!)
 * - Standard ว 4.1 (การออกแบบและเทคโนโลยี / Design and Technology): ม.1 – ม.3
 * Each subject carries authentic OBEC indicator codes summing to 60 formative points
 * for instant 1-click syncing into ปพ.5 (AcademicDocumentEntity).
 */
export const OBEC_TECHNOLOGY_SUBJECTS_BY_GRADE: Record<string, SubjectSeedTuple[]> = {
  'ป.1': [
    {
      code: 'ว 11102',
      name: 'วิทยาการคำนวณ (ป.1)',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 1.0,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ป.1/1', description: 'แก้ปัญหาอย่างง่ายโดยใช้การลองผิดลองถูก การเปรียบเทียบ', maxScore: 12 },
        { code: 'ว 4.2 ป.1/2', description: 'แสดงลำดับขั้นตอนการทำงานหรือการแก้ปัญหาอย่างง่ายโดยใช้ภาพ สัญลักษณ์ หรือข้อความ', maxScore: 12 },
        { code: 'ว 4.2 ป.1/3', description: 'เขียนโปรแกรมอย่างง่ายโดยใช้ซอฟต์แวร์หรือสื่อ (Unplugged / Code.org)', maxScore: 12 },
        { code: 'ว 4.2 ป.1/4', description: 'ใช้เทคโนโลยีในการสร้าง จัดเก็บ เรียกใช้ข้อมูลตามวัตถุประสงค์', maxScore: 12 },
        { code: 'ว 4.2 ป.1/5', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย ปฏิบัติตามข้อตกลงในการใช้คอมพิวเตอร์ร่วมกัน', maxScore: 12 },
      ],
    },
  ],
  'ป.2': [
    {
      code: 'ว 12102',
      name: 'วิทยาการคำนวณ (ป.2)',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 1.0,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ป.2/1', description: 'แสดงลำดับขั้นตอนการทำงานหรือการแก้ปัญหาอย่างง่ายโดยใช้ภาพ สัญลักษณ์ หรือข้อความ', maxScore: 15 },
        { code: 'ว 4.2 ป.2/2', description: 'เขียนโปรแกรมอย่างง่ายโดยใช้ซอฟต์แวร์หรือสื่อ และตรวจหาข้อผิดพลาดของโปรแกรม', maxScore: 15 },
        { code: 'ว 4.2 ป.2/3', description: 'ใช้เทคโนโลยีในการสร้าง จัดหมวดหมู่ ค้นหา จัดเก็บ เรียกใช้ข้อมูลตามวัตถุประสงค์', maxScore: 15 },
        { code: 'ว 4.2 ป.2/4', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย ปฏิบัติตามข้อตกลงในการใช้คอมพิวเตอร์ร่วมกันและดูแลรักษาอุปกรณ์เบื้องต้น', maxScore: 15 },
      ],
    },
  ],
  'ป.3': [
    {
      code: 'ว 13102',
      name: 'วิทยาการคำนวณ (ป.3)',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 1.0,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ป.3/1', description: 'แสดงอัลกอริทึมในการทำงานหรือการแก้ปัญหาอย่างง่ายโดยใช้ภาพ สัญลักษณ์ หรือข้อความ', maxScore: 12 },
        { code: 'ว 4.2 ป.3/2', description: 'เขียนโปรแกรมอย่างง่ายโดยใช้ซอฟต์แวร์หรือสื่อ และตรวจหาข้อผิดพลาดของโปรแกรม (แบบวนซ้ำ)', maxScore: 12 },
        { code: 'ว 4.2 ป.3/3', description: 'ใช้อินเทอร์เน็ตค้นหาความรู้ตามหัวข้อที่กำหนด', maxScore: 12 },
        { code: 'ว 4.2 ป.3/4', description: 'รวบรวม ประมวลผล และนำเสนอข้อมูลโดยใช้ซอฟต์แวร์ตามวัตถุประสงค์', maxScore: 12 },
        { code: 'ว 4.2 ป.3/5', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย ปฏิบัติตามข้อตกลงในการใช้อินเทอร์เน็ต', maxScore: 12 },
      ],
    },
  ],
  'ป.4': [
    {
      code: 'ว 14102',
      name: 'วิทยาการคำนวณ (ป.4)',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 1.0,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ป.4/1', description: 'ใช้เหตุผลเชิงตรรกะในการแก้ปัญหา การอธิบายการทำงาน การคาดการณ์ผลลัพธ์จากปัญหาอย่างง่าย', maxScore: 12 },
        { code: 'ว 4.2 ป.4/2', description: 'ออกแบบและเขียนโปรแกรมอย่างง่ายโดยใช้ซอฟต์แวร์หรือสื่อ (Scratch) และตรวจหาข้อผิดพลาดและแก้ไข', maxScore: 12 },
        { code: 'ว 4.2 ป.4/3', description: 'ใช้อินเทอร์เน็ตค้นหาความรู้และประเมินความน่าเชื่อถือของข้อมูล', maxScore: 12 },
        { code: 'ว 4.2 ป.4/4', description: 'รวบรวม ประเมิน นำเสนอข้อมูลและสารสนเทศโดยใช้ซอฟต์แวร์ที่หลากหลายเพื่อแก้ปัญหาในชีวิตประจำวัน', maxScore: 12 },
        { code: 'ว 4.2 ป.4/5', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย เข้าใจสิทธิและหน้าที่ของตน เคารพในสิทธิของผู้อื่น', maxScore: 12 },
      ],
    },
  ],
  'ป.5': [
    {
      code: 'ว 15102',
      name: 'วิทยาการคำนวณ (ป.5)',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 1.0,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ป.5/1', description: 'ใช้เหตุผลเชิงตรรกะในการแก้ปัญหา การอธิบายการทำงาน การคาดการณ์ผลลัพธ์จากปัญหาอย่างง่าย', maxScore: 12 },
        { code: 'ว 4.2 ป.5/2', description: 'ออกแบบและเขียนโปรแกรมที่มีการใช้เหตุผลเชิงตรรกะอย่างง่าย ตรวจหาข้อผิดพลาดและแก้ไข', maxScore: 12 },
        { code: 'ว 4.2 ป.5/3', description: 'ใช้อินเทอร์เน็ตค้นหาข้อมูล ติดต่อสื่อสารและทำงานร่วมกัน ประเมินความน่าเชื่อถือของข้อมูล', maxScore: 12 },
        { code: 'ว 4.2 ป.5/4', description: 'รวบรวม ประเมิน นำเสนอข้อมูลและสารสนเทศตามวัตถุประสงค์โดยใช้ซอฟต์แวร์หรือบริการบนอินเทอร์เน็ต', maxScore: 12 },
        { code: 'ว 4.2 ป.5/5', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย มีมารยาท เข้าใจสิทธิและหน้าที่ของตน เคารพในสิทธิของผู้อื่น', maxScore: 12 },
      ],
    },
  ],
  'ป.6': [
    {
      code: 'ว 16102',
      name: 'วิทยาการคำนวณ (ป.6)',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 1.0,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ป.6/1', description: 'ใช้เหตุผลเชิงตรรกะในการอธิบายและออกแบบวิธีการแก้ปัญหาที่พบในชีวิตประจำวัน', maxScore: 15 },
        { code: 'ว 4.2 ป.6/2', description: 'ออกแบบและเขียนโปรแกรมอย่างง่ายเพื่อแก้ปัญหาในชีวิตประจำวัน ตรวจหาข้อผิดพลาดของโปรแกรมและแก้ไข', maxScore: 15 },
        { code: 'ว 4.2 ป.6/3', description: 'ใช้อินเทอร์เน็ตในการค้นหาข้อมูลอย่างมีประสิทธิภาพและประเมินความน่าเชื่อถือ', maxScore: 15 },
        { code: 'ว 4.2 ป.6/4', description: 'ใช้เทคโนโลยีสารสนเทศทำงานร่วมกันอย่างปลอดภัย เข้าใจสิทธิและหน้าที่ของตน เคารพในสิทธิของผู้อื่น', maxScore: 15 },
      ],
    },
  ],
  'ม.1': [
    {
      code: 'ว 21103',
      name: 'การออกแบบและเทคโนโลยี 1',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 0.5,
      color: 'indigo',
      obecIndicators: [
        { code: 'ว 4.1 ม.1/1', description: 'อธิบายแนวคิดหลักของเทคโนโลยีในชีวิตประจำวันและวิเคราะห์สาเหตุหรือปัจจัยที่ส่งผลต่อการเปลี่ยนแปลงของเทคโนโลยี', maxScore: 12 },
        { code: 'ว 4.1 ม.1/2', description: 'ระบุปัญหาหรือความต้องการในชีวิตประจำวัน รวบรวม วิเคราะห์ข้อมูลและแนวคิดที่เกี่ยวข้องกับปัญหา', maxScore: 12 },
        { code: 'ว 4.1 ม.1/3', description: 'ออกแบบวิธีการแก้ปัญหาโดยวิเคราะห์เปรียบเทียบและตัดสินใจเลือกข้อมูลที่จำเป็น ถ่ายทอดความคิดเป็นภาพร่างหรือแบบจำลอง', maxScore: 12 },
        { code: 'ว 4.1 ม.1/4', description: 'ทดสอบ ประเมินผล และระบุข้อบกพร่องที่เกิดขึ้น พร้อมทั้งหาแนวทางการปรับปรุงแก้ไขและนำเสนอผลการแก้ปัญหา', maxScore: 12 },
        { code: 'ว 4.1 ม.1/5', description: 'ใช้ความรู้และทักษะเกี่ยวกับวัสดุ อุปกรณ์ เครื่องมือ กลไก ไฟฟ้า หรืออิเล็กทรอนิกส์เพื่อแก้ปัญหาได้อย่างถูกต้อง เหมาะสม และปลอดภัย', maxScore: 12 },
      ],
    },
    {
      code: 'ว 21104',
      name: 'วิทยาการคำนวณ 1',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 0.5,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ม.1/1', description: 'ออกแบบอัลกอริทึมที่ใช้แนวคิดเชิงนามธรรมเพื่อแก้ปัญหาหรืออธิบายการทำงานที่พบในชีวิตจริง', maxScore: 15 },
        { code: 'ว 4.2 ม.1/2', description: 'ออกแบบและเขียนโปรแกรมอย่างง่าย (Python / Scratch) เพื่อแก้ปัญหาทางคณิตศาสตร์หรือวิทยาศาสตร์', maxScore: 15 },
        { code: 'ว 4.2 ม.1/3', description: 'รวบรวมข้อมูลปฐมภูมิ ประมวลผล ประเมินผล นำเสนอข้อมูลและสารสนเทศตามวัตถุประสงค์โดยใช้ซอฟต์แวร์หรือบริการบนอินเทอร์เน็ต', maxScore: 15 },
        { code: 'ว 4.2 ม.1/4', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย ใช้สื่อและแหล่งข้อมูลตามข้อกำหนดและข้อตกลง', maxScore: 15 },
      ],
    },
  ],
  'ม.2': [
    {
      code: 'ว 22103',
      name: 'การออกแบบและเทคโนโลยี 2',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 0.5,
      color: 'indigo',
      obecIndicators: [
        { code: 'ว 4.1 ม.2/1', description: 'คาดการณ์แนวโน้มเทคโนโลยีที่จะเกิดขึ้นโดยพิจารณาจากสาเหตุหรือปัจจัยที่ส่งผลต่อการเปลี่ยนแปลงของเทคโนโลยี และวิเคราะห์ผลกระทบ', maxScore: 12 },
        { code: 'ว 4.1 ม.2/2', description: 'ระบุปัญหาหรือความต้องการในชุมชนหรือท้องถิ่น สรุปกรอบของปัญหา รวบรวม วิเคราะห์ข้อมูลและแนวคิดที่เกี่ยวข้องกับปัญหา', maxScore: 12 },
        { code: 'ว 4.1 ม.2/3', description: 'ออกแบบวิธีการแก้ปัญหาโดยวิเคราะห์เปรียบเทียบและตัดสินใจเลือกข้อมูลที่จำเป็นภายใต้เงื่อนไขและทรัพยากรที่มีอยู่', maxScore: 12 },
        { code: 'ว 4.1 ม.2/4', description: 'ทดสอบ ประเมินผล และอธิบายปัญหาหรือข้อบกพร่องที่เกิดขึ้นภายใต้กรอบเงื่อนไข พร้อมหาแนวทางการปรับปรุงแก้ไขและนำเสนอ', maxScore: 12 },
        { code: 'ว 4.1 ม.2/5', description: 'ใช้ความรู้และทักษะเกี่ยวกับวัสดุ อุปกรณ์ เครื่องมือ กลไก ไฟฟ้า และอิเล็กทรอนิกส์เพื่อแก้ปัญหาหรือพัฒนางานได้อย่างถูกต้อง เหมาะสม และปลอดภัย', maxScore: 12 },
      ],
    },
    {
      code: 'ว 22104',
      name: 'วิทยาการคำนวณ 2',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 0.5,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ม.2/1', description: 'ออกแบบอัลกอริทึมที่ใช้แนวคิดเชิงคำนวณในการแก้ปัญหาหรือการทำงานที่พบในชีวิตจริง', maxScore: 15 },
        { code: 'ว 4.2 ม.2/2', description: 'ออกแบบและเขียนโปรแกรมที่ใช้ตรรกะและฟังก์ชันในการแก้ปัญหา', maxScore: 15 },
        { code: 'ว 4.2 ม.2/3', description: 'อภิปรายองค์ประกอบและหลักการทำงานของระบบคอมพิวเตอร์และเทคโนโลยีการสื่อสารเพื่อประยุกต์ใช้งานหรือแก้ปัญหาเบื้องต้น', maxScore: 15 },
        { code: 'ว 4.2 ม.2/4', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัย มีความรับผิดชอบ สร้างและแสดงสิทธิในการเผยแพร่ผลงาน', maxScore: 15 },
      ],
    },
  ],
  'ม.3': [
    {
      code: 'ว 23103',
      name: 'การออกแบบและเทคโนโลยี 3',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 0.5,
      color: 'indigo',
      obecIndicators: [
        { code: 'ว 4.1 ม.3/1', description: 'วิเคราะห์สาเหตุหรือปัจจัยที่ส่งผลต่อการเปลี่ยนแปลงของเทคโนโลยีและความสัมพันธ์ของเทคโนโลยีกับศาสตร์อื่นโดยเฉพาะวิทยาศาสตร์หรือคณิตศาสตร์', maxScore: 12 },
        { code: 'ว 4.1 ม.3/2', description: 'ระบุปัญหาหรือความต้องการของชุมชนหรือท้องถิ่นเพื่อพัฒนางานอาชีพ สรุปกรอบของปัญหา รวบรวม วิเคราะห์ข้อมูลและแนวคิดที่เกี่ยวข้อง', maxScore: 12 },
        { code: 'ว 4.1 ม.3/3', description: 'ออกแบบวิธีการแก้ปัญหาโดยวิเคราะห์เปรียบเทียบและตัดสินใจเลือกข้อมูลที่จำเป็นภายใต้เงื่อนไขและทรัพยากรที่มีอยู่', maxScore: 12 },
        { code: 'ว 4.1 ม.3/4', description: 'ทดสอบ ประเมินผล วิเคราะห์และให้เหตุผลของปัญหาหรือข้อบกพร่องที่เกิดขึ้นภายใต้กรอบเงื่อนไข พร้อมหาแนวทางปรับปรุงและนำเสนอ', maxScore: 12 },
        { code: 'ว 4.1 ม.3/5', description: 'ใช้ความรู้และทักษะเกี่ยวกับวัสดุ อุปกรณ์ เครื่องมือ กลไก ไฟฟ้าและอิเล็กทรอนิกส์ (รวมถึง KidBright/IoT) เพื่อแก้ปัญหาหรือพัฒนางานอย่างปลอดภัย', maxScore: 12 },
      ],
    },
    {
      code: 'ว 23104',
      name: 'วิทยาการคำนวณ 3',
      area: 'วิทยาศาสตร์และเทคโนโลยี',
      kind: 'CORE',
      hrsSem: 20,
      hrsYear: 40,
      credits: 0.5,
      color: 'teal',
      obecIndicators: [
        { code: 'ว 4.2 ม.3/1', description: 'พัฒนาแอปพลิเคชันที่มีการบูรณาการกับวิชาอื่นอย่างสร้างสรรค์ (Web / Mobile / IoT)', maxScore: 15 },
        { code: 'ว 4.2 ม.3/2', description: 'รวบรวมข้อมูล ประมวลผล ประเมินผล นำเสนอข้อมูลและสารสนเทศตามวัตถุประสงค์โดยใช้ซอฟต์แวร์หรือบริการบนอินเทอร์เน็ตที่หลากหลาย', maxScore: 15 },
        { code: 'ว 4.2 ม.3/3', description: 'ประเมินความน่าเชื่อถือของข้อมูล วิเคราะห์สื่อและผลกระทบจากการให้ข่าวสารที่ผิดเพื่อการใช้งานอย่างรู้เท่าทัน', maxScore: 15 },
        { code: 'ว 4.2 ม.3/4', description: 'ใช้เทคโนโลยีสารสนเทศอย่างปลอดภัยและมีความรับผิดชอบต่อสังคม ปฏิบัติตามกฎหมายเกี่ยวกับคอมพิวเตอร์ ใช้ลิขสิทธิ์ของผู้อื่นโดยชอบธรรม', maxScore: 15 },
      ],
    },
  ],
};

function buildGradeSubjects(
  grade: string,
  tuples: SubjectSeedTuple[]
): SchoolCurriculumSubjectEntity[] {
  const nowIso = new Date().toISOString();
  return tuples.map((t, idx) => ({
    id: `cur-${grade.replace('.', '')}-${t.code.replace(/\s+/g, '').toLowerCase()}`,
    grade_level: grade,
    subject_code: t.code,
    subject_name: t.name,
    learning_area: t.area,
    subject_kind: t.kind,
    hours_per_semester: t.hrsSem,
    hours_per_year: t.hrsYear,
    credits: t.credits,
    color_key: t.color,
    sort_order: (idx + 1) * 10,
    is_school_standard: true,
    obec_indicators: t.obecIndicators,
    created_by: 'usr-super-admin',
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  }));
}

/**
 * Authentic Ban Hat Khet School Curriculum Subject Structure (OBEC B.E. 2551 Revised 2560):
 *  - ป.1–ป.3: Official core subjects + วิทยาการคำนวณ (ว 11102 / ว 12102 / ว 13102 · มาตรฐาน ว 4.2)
 *  - ป.4–ป.6: Official core subjects + วิทยาการคำนวณ (ว 14102 / ว 15102 / ว 16102 · มาตรฐาน ว 4.2) + หน้าที่พลเมือง + รักษ์ป่าน่าน
 *  - ม.1–ม.3: OBEC Extended-Opportunity Lower Secondary + การออกแบบและเทคโนโลยี (ว 21103–ว 23103 · ว 4.1) + วิทยาการคำนวณ (ว 21104–ว 23104 · ว 4.2) + ว 21201–ว 23201
 */
export function createDefaultCurriculumSubjects(): SchoolCurriculumSubjectEntity[] {
  const all: SchoolCurriculumSubjectEntity[] = [];

  for (const [grade, d] of [
    ['ป.1', '1'],
    ['ป.2', '2'],
    ['ป.3', '3'],
  ] as const) {
    all.push(
      ...buildGradeSubjects(grade, [
        { code: `ท 1${d}101`, name: 'ภาษาไทย', area: 'ภาษาไทย', kind: 'CORE', hrsSem: 100, hrsYear: 200, credits: 5.0, color: 'rose' },
        { code: `ค 1${d}101`, name: 'คณิตศาสตร์', area: 'คณิตศาสตร์', kind: 'CORE', hrsSem: 100, hrsYear: 200, credits: 5.0, color: 'sky' },
        { code: `ว 1${d}101`, name: 'วิทยาศาสตร์และเทคโนโลยี', area: 'วิทยาศาสตร์และเทคโนโลยี', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'emerald' },
        ...(OBEC_TECHNOLOGY_SUBJECTS_BY_GRADE[grade] || []),
        { code: `ส 1${d}101`, name: 'สังคมศึกษา ฯ', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'amber' },
        { code: `ส 1${d}102`, name: 'ประวัติศาสตร์', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'amber' },
        { code: `พ 1${d}101`, name: 'สุข พลศึกษา', area: 'สุขศึกษาและพลศึกษา', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'orange' },
        { code: `ศ 1${d}101`, name: 'ศิลปะ', area: 'ศิลปะ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'orange' },
        { code: `ง 1${d}101`, name: 'การงานอาชีพ', area: 'การงานอาชีพ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'teal' },
        { code: `อ 1${d}101`, name: 'ภาษาอังกฤษ', area: 'ภาษาต่างประเทศ', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 3.0, color: 'violet' },
        { code: `อ 1${d}201`, name: 'ภาษาอังกฤษเพื่อการสื่อสาร', area: 'ภาษาต่างประเทศ', kind: 'ADDITIONAL', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'violet' },
      ])
    );
  }

  for (const [grade, d, civicCode] of [
    ['ป.4', '4', 'ส 14234'],
    ['ป.5', '5', 'ส 15235'],
    ['ป.6', '6', 'ส 16236'],
  ] as const) {
    all.push(
      ...buildGradeSubjects(grade, [
        { code: `ท 1${d}101`, name: 'ภาษาไทย', area: 'ภาษาไทย', kind: 'CORE', hrsSem: 80, hrsYear: 160, credits: 4.0, color: 'rose' },
        { code: `ค 1${d}101`, name: 'คณิตศาสตร์', area: 'คณิตศาสตร์', kind: 'CORE', hrsSem: 80, hrsYear: 160, credits: 4.0, color: 'sky' },
        { code: `ว 1${d}101`, name: 'วิทยาศาสตร์และเทคโนโลยี', area: 'วิทยาศาสตร์และเทคโนโลยี', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 3.0, color: 'emerald' },
        ...(OBEC_TECHNOLOGY_SUBJECTS_BY_GRADE[grade] || []),
        { code: `ส 1${d}101`, name: 'สังคมศึกษา ฯ', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'amber' },
        { code: `ส 1${d}102`, name: 'ประวัติศาสตร์', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'amber' },
        { code: `พ 1${d}101`, name: 'สุขศึกษาพลศึกษา', area: 'สุขศึกษาและพลศึกษา', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 2.0, color: 'orange' },
        { code: `ศ 1${d}101`, name: 'ศิลปะ', area: 'ศิลปะ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'orange' },
        { code: `ง 1${d}101`, name: 'การงานอาชีพ', area: 'การงานอาชีพ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'teal' },
        { code: `อ 1${d}101`, name: 'ภาษาต่างประเทศ', area: 'ภาษาต่างประเทศ', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 3.0, color: 'violet' },
        { code: civicCode, name: 'หน้าที่พลเมือง', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'ADDITIONAL', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'amber' },
        { code: `ส 1${d}201`, name: 'รักษ์ป่าน่าน', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'ADDITIONAL', hrsSem: 20, hrsYear: 40, credits: 1.0, color: 'teal' },
      ])
    );
  }

  for (const [grade, d] of [
    ['ม.1', '1'],
    ['ม.2', '2'],
    ['ม.3', '3'],
  ] as const) {
    all.push(
      ...buildGradeSubjects(grade, [
        { code: `ท 2${d}101`, name: 'ภาษาไทย', area: 'ภาษาไทย', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'rose' },
        { code: `ค 2${d}101`, name: 'คณิตศาสตร์', area: 'คณิตศาสตร์', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'sky' },
        { code: `ว 2${d}101`, name: 'วิทยาศาสตร์และเทคโนโลยี', area: 'วิทยาศาสตร์และเทคโนโลยี', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'emerald' },
        ...(OBEC_TECHNOLOGY_SUBJECTS_BY_GRADE[grade] || []),
        {
          code: `ว 2${d}201`,
          name: `วิทยาการคำนวณเพิ่มเติม (ม.${d})`,
          area: 'วิทยาศาสตร์และเทคโนโลยี',
          kind: 'ADDITIONAL',
          hrsSem: 20,
          hrsYear: 40,
          credits: 0.5,
          color: 'emerald',
          obecIndicators: OBEC_TECHNOLOGY_SUBJECTS_BY_GRADE[grade]?.[1]?.obecIndicators,
        },
        { code: `ส 2${d}101`, name: 'สังคมศึกษา ศาสนา และวัฒนธรรม', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'amber' },
        { code: `ส 2${d}102`, name: 'ประวัติศาสตร์', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 0.5, color: 'amber' },
        { code: `พ 2${d}101`, name: 'สุขศึกษาและพลศึกษา', area: 'สุขศึกษาและพลศึกษา', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 1.0, color: 'orange' },
        { code: `ศ 2${d}101`, name: 'ศิลปะ (ศ)', area: 'ศิลปะ', kind: 'CORE', hrsSem: 40, hrsYear: 80, credits: 1.0, color: 'orange' },
        { code: `ง 2${d}101`, name: 'การงานอาชีพ', area: 'การงานอาชีพ', kind: 'CORE', hrsSem: 20, hrsYear: 40, credits: 0.5, color: 'teal' },
        { code: `อ 2${d}101`, name: 'ภาษาอังกฤษ', area: 'ภาษาต่างประเทศ', kind: 'CORE', hrsSem: 60, hrsYear: 120, credits: 1.5, color: 'violet' },
        { code: `ส 2${d}201`, name: 'รักษ์ป่าน่าน', area: 'สังคมศึกษา ศาสนา และวัฒนธรรม', kind: 'ADDITIONAL', hrsSem: 20, hrsYear: 40, credits: 0.5, color: 'teal' },
      ])
    );
  }

  return all;
}

/**
 * Finds official OBEC Computing Science / Design & Technology indicators for any subject
 * by grade + subject_code or subject_name keywords so ปพ.5 creation always populates real indicators.
 */
export function resolveObecIndicatorsForSubject(
  gradeLevel: string,
  subjectCode: string,
  subjectName: string,
  matchedCur?: SchoolCurriculumSubjectEntity | null
): ObecIndicatorSeed[] | null {
  if (matchedCur?.obec_indicators && matchedCur.obec_indicators.length > 0) {
    return matchedCur.obec_indicators;
  }
  const gradeSeeds = OBEC_TECHNOLOGY_SUBJECTS_BY_GRADE[gradeLevel] || [];
  const normCode = (subjectCode || '').replace(/\s+/g, '').toLowerCase();
  const normName = (subjectName || '').toLowerCase();

  for (const s of gradeSeeds) {
    if (normCode && s.code.replace(/\s+/g, '').toLowerCase() === normCode && s.obecIndicators) {
      return s.obecIndicators;
    }
  }
  if (normName.includes('ออกแบบและเทคโนโลยี') || normName.includes('ออกแบบเทคโนโลยี')) {
    const dt = gradeSeeds.find((s) => s.name.includes('ออกแบบและเทคโนโลยี'));
    if (dt?.obecIndicators) return dt.obecIndicators;
  }
  if (normName.includes('วิทยาการคำนวณ') || normName.includes('computing') || /^ว\s*[12][1-6][12]0[24]$/i.test(subjectCode.trim())) {
    const cs = gradeSeeds.find((s) => s.name.includes('วิทยาการคำนวณ'));
    if (cs?.obecIndicators) return cs.obecIndicators;
  }
  return null;
}

export function createDefaultSchoolReportActivities(): SchoolReportActivityRow[] {
  return [
    { id: 'act-guidance', title: '1. กิจกรรมแนะแนว', hours_label: '40 ชม./ปี', term1_pass: true, term2_pass: true },
    { id: 'act-scout', title: '2. กิจกรรมลูกเสือ-เนตรนารี', hours_label: '40 ชม./ปี', term1_pass: true, term2_pass: true },
    { id: 'act-club', title: '3. กิจกรรมชุมนุม / เพื่อสังคมฯ', hours_label: '40 ชม./ปี', term1_pass: true, term2_pass: true },
  ];
}

export function createDefaultSchoolReportHeaderFooter(
  db?: PlatformDatabase
): SchoolReportHeaderFooterConfig {
  const cfg = db?.academicSchoolConfig;
  const schoolName = cfg?.school_name || db?.settings?.schoolName || 'โรงเรียนบ้านหาดเค็ด';
  const affiliation =
    cfg?.affiliation ||
    db?.settings?.affiliation ||
    'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1';
  const year = cfg?.academic_year || '2569';
  const sem = cfg?.semester || '2';
  const dirName = cfg?.director_name || db?.settings?.directorName || '';

  return {
    header_title: `รายงานผลการเรียน ${schoolName}`,
    header_subtitle: `สังกัด ${affiliation}`,
    header_term_line: `ภาคเรียนที่ ${sem}   ปีการศึกษา ${year}`,
    show_logo: true,
    teacher_comment:
      'นักเรียนมีความตั้งใจในการเรียนรู้และมีพัฒนาการที่ดี ขอให้ผู้ปกครองร่วมส่งเสริมการอ่านและทบทวนบทเรียนอย่างสม่ำเสมอ',
    footer_note:
      'แบบรายงานผลการเรียนตามหลักสูตรสถานศึกษา โรงเรียนบ้านหาดเค็ด (หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551)',
    reporter1_name: 'นายปิยะพันธุ์ ขันไร่',
    reporter1_title: 'ครูประจำชั้น / ผู้สอน',
    reporter2_name: '',
    reporter2_title: 'ครูประจำชั้นร่วม',
    registrar_name: cfg?.registrar_name || '',
    registrar_title: 'นายทะเบียน / หัวหน้างานวัดผล',
    certifier_name: dirName,
    certifier_title: `ผู้อำนวยการ${schoolName}`,
    show_parent_ack: true,
    font_size_pt: cfg?.default_report_font_size_pt || 16,
  };
}

export function ensureCurriculumReportDefaults(db: PlatformDatabase): void {
  if (!Array.isArray(db.schoolCurriculumSubjects) || db.schoolCurriculumSubjects.length === 0) {
    db.schoolCurriculumSubjects = createDefaultCurriculumSubjects();
    db.obecComputing2560Synced = true;
  } else {
    // Always ensure OBEC Computing Science (ป.1–ม.3) & Design Technology (ม.1–ม.3) exist & carry indicators
    const nowIso = new Date().toISOString();
    const existingKeys = new Set(
      db.schoolCurriculumSubjects.map(
        (s) => `${s.grade_level}__${s.subject_code.replace(/\s+/g, '').toLowerCase()}`
      )
    );
    for (const [grade, list] of Object.entries(OBEC_TECHNOLOGY_SUBJECTS_BY_GRADE)) {
      list.forEach((t, idx) => {
        const key = `${grade}__${t.code.replace(/\s+/g, '').toLowerCase()}`;
        if (!existingKeys.has(key)) {
          db.schoolCurriculumSubjects!.push({
            id: `cur-${grade.replace('.', '')}-${t.code.replace(/\s+/g, '').toLowerCase()}`,
            grade_level: grade,
            subject_code: t.code,
            subject_name: t.name,
            learning_area: t.area,
            subject_kind: t.kind,
            hours_per_semester: t.hrsSem,
            hours_per_year: t.hrsYear,
            credits: t.credits,
            color_key: t.color,
            sort_order: 35 + idx * 2,
            is_school_standard: true,
            obec_indicators: t.obecIndicators,
            created_by: 'usr-super-admin',
            is_active: true,
            created_at: nowIso,
            updated_at: nowIso,
          });
          existingKeys.add(key);
        } else {
          // Hydrate obec_indicators if missing on an existing entry
          const existing = db.schoolCurriculumSubjects!.find(
            (s) => `${s.grade_level}__${s.subject_code.replace(/\s+/g, '').toLowerCase()}` === key
          );
          if (existing && (!existing.obec_indicators || existing.obec_indicators.length === 0) && t.obecIndicators) {
            existing.obec_indicators = t.obecIndicators;
          }
        }
      });
    }
    db.obecComputing2560Synced = true;
  }

  if (!Array.isArray(db.schoolStudentReportCards)) {
    db.schoolStudentReportCards = [];
  }
  if (!db.schoolReportDefaultHeaderFooter) {
    db.schoolReportDefaultHeaderFooter = createDefaultSchoolReportHeaderFooter(db);
  }

  const nowIso = new Date().toISOString();
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-cls-school-report' || m.route_path === '/classroom/school-report'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-cls-school-report',
      parent_id: 'menu-cls-root',
      pillar_group: 'CLASSROOM',
      title_th: 'รายงานผลโรงเรียน (รูปแบบสถานศึกษา)',
      title_en: 'School Report Card (1-Page A4)',
      slug: 'classroom-school-report',
      route_path: '/classroom/school-report',
      icon_name: 'Award',
      sort_order: 12,
      is_visible: true,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: {
        subtitle: 'รายงานผลการเรียนรายคน 1 แผ่น A4 · TH Sarabun 16pt · แก้ไขหัว-ท้ายก่อนพิมพ์',
        fields: [],
      },
      updatedAt: nowIso,
    });
  }
}
