import { OBEC_TALENT_QUESTIONS, type ObecTalentFormKey } from './obecTalentQuestions.js';

export { OBEC_TALENT_QUESTIONS, type ObecTalentFormKey };

export type ObecTalentLevelBand = 'PRIMARY' | 'SECONDARY';

export type ObecTalentDomainKey =
  | 'linguistic'
  | 'math'
  | 'science'
  | 'mechanical'
  | 'art_spatial'
  | 'auditory'
  | 'bodily'
  | 'social_emotional';

export type ObecTalentFormKind = 'PRELIMINARY' | 'SPECIFIC';

export type ObecTalentRespondentMode =
  | 'STUDENT_SELF'
  | 'TEACHER_OBSERVER'
  | 'PARENT_GUARDIAN';

export type ObecSpecificVerdict =
  | 'CONFIRMED_TALENT'
  | 'EMERGING_INTEREST'
  | 'TYPICAL';

export interface ObecTalentDevelopmentGuide {
  summaryTh: string;
  classroomStrategiesPrimary: string[];
  classroomStrategiesSecondary: string[];
  enrichmentActivities: string[];
  parentHomeSupport: string[];
  recommendedToolsAndClubs: string[];
  careerPathways: string[];
}

export interface ObecTalentDomainMeta {
  key: ObecTalentDomainKey;
  order: number;
  nameTh: string;
  shortTh: string;
  nameEn: string;
  groupLabelTh: string;
  definitionTh: string;
  keyTraitsTh: string[];
  colorHex: string;
  softBgHex: string;
  emoji: string;
  guide: ObecTalentDevelopmentGuide;
}

export const OBEC_MANUAL_CITATION =
  'คู่มือแนวทางการใช้แบบสำรวจแววความสามารถพิเศษ สำนักวิชาการและมาตรฐานการศึกษา สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.) พ.ศ. 2564 (ISBN 978-616-564-108-1) · พัฒนาโดย ผศ.ดร.อุษณีย์ อนุรุทธ์วงศ์ และคณะ มหาวิทยาลัยศรีนครินทรวิโรฒ';

export const OBEC_ETHICAL_CAUTION_TH =
  'แบบสำรวจแววความสามารถพิเศษนี้ไม่ใช่แบบทดสอบที่จะนำไปตีตราเด็กว่าคนนี้เป็นหรือไม่เป็น "เด็กที่มีความสามารถพิเศษ" ไม่ควรนำผลการสำรวจไปใช้ตีตราหรือเรียกเด็ก แต่ใช้เป็นข้อมูลเชิงสร้างสรรค์เพื่อออกแบบการเรียนรู้และส่งเสริมศักยภาพรายบุคคลอย่างเหมาะสม';

export const OBEC_TALENT_DOMAINS: readonly ObecTalentDomainMeta[] = [
  {
    key: 'linguistic',
    order: 1,
    nameTh: 'ความสามารถพิเศษด้านภาษา',
    shortTh: 'ด้านภาษา',
    nameEn: 'Verbal/Linguistic Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านภาษาและการสื่อสาร',
    definitionTh:
      'ความสามารถในการฟัง พูด อ่าน เขียน สามารถใช้ภาษาในการถ่ายทอดความรู้ ความคิด อารมณ์ และจินตนาการ ได้อย่างมีประสิทธิภาพเหนือกว่าบุคคลในวัยเดียวกัน',
    keyTraitsTh: [
      'มีความสนใจเกี่ยวกับเรื่องภาษาอย่างจริงจัง',
      'มีทักษะการฟัง พูด อ่าน เขียน โดดเด่นกว่าวัย',
      'มีความสามารถในการจดจำคำศัพท์และบทประพันธ์ได้แม่นยำ',
      'เข้าใจกฎเกณฑ์ทางภาษาและใช้คำศัพท์ได้หลากหลาย',
      'คิดวิเคราะห์ วิจารณ์ และถักทอภาษาอย่างสร้างสรรค์มีเอกลักษณ์',
    ],
    colorHex: '#e11d48',
    softBgHex: '#fff1f2',
    emoji: '📚',
    guide: {
      summaryTh:
        'ส่งเสริมทักษะการสื่อสารขั้นสูง การเขียนเชิงสร้างสรรค์ การเล่าเรื่อง การโต้วาที และการสร้างสรรค์สื่อดิจิทัลทางภาษา',
      classroomStrategiesPrimary: [
        'จัดมุมหนังสือสร้างสรรค์และเปิดโอกาสให้นักเรียนเล่านิทาน/สรุปเรื่องหน้าชั้นเรียนเป็นประจำ',
        'มอบหมายงานเขียนบันทึกประสบการณ์ แต่งนิทานภาพ หรือกลอนสั้นจากเรื่องที่สนใจ',
        'ใช้คำถามปลายเปิดฝึกการวิเคราะห์และแสดงความคิดเห็นจากเรื่องที่อ่านหรือฟัง',
        'ฝึกเล่นเกมคำศัพท์ ต่อคำ ปริศนาคำทาย และสรุปใจความสำคัญเป็นแผนผังความคิด',
      ],
      classroomStrategiesSecondary: [
        'มอบบทบาทพิธีกร นักข่าวโรงเรียน ผู้ดำเนินรายการเสียงตามสาย หรือเขียนบทความเผยแพร่',
        'จัดกิจกรรมการอภิปราย โต้วาที การเขียนเชิงวิเคราะห์-วิจารณ์ และการทำพอดแคสต์/สคริปต์วิดีโอ',
        'ส่งเสริมการเรียนรู้ภาษาต่างประเทศเพิ่มเติมควบคู่กับการแต่งวรรณกรรม/เรื่องสั้น',
        'ใช้โครงงานบูรณาการการสื่อสาร เช่น การจัดทำจุลสารดิจิทัลหรือคอนเทนต์ประชาสัมพันธ์ชุมชน',
      ],
      enrichmentActivities: [
        'ชมรมนักเขียนรุ่นเยาว์ / ชมรมพิธีกรและยุวทูตการสื่อสาร',
        'ส่งประกวดการเล่านิทาน ท่องอาขยาน แต่งคำประพันธ์ และสุนทรพจน์ เวทีศิลปหัตถกรรม สพฐ.',
        'จัดทำหนังสือเล่มเล็ก / E-Book นิทานท้องถิ่นจังหวัดน่าน',
        'โครงการพี่สอนน้องรักการอ่านในห้องสมุดโรงเรียน',
      ],
      parentHomeSupport: [
        'จัดหาหนังสือที่หลากหลายตามความสนใจ (นิทาน สารคดี นวนิยายเยาวชน) และพูดคุยแลกเปลี่ยนหลังอ่าน',
        'รับฟังความคิดเห็นของลูกอย่างตั้งใจและชวนตั้งคำถามต่อยอดในชีวิตประจำวัน',
        'สนับสนุนการจดบันทึกประจำวันหรือการเขียนเรื่องราวจากกิจกรรมในครอบครัว',
      ],
      recommendedToolsAndClubs: [
        'ห้องสมุดมีชีวิต / แพลตฟอร์ม E-Book / แอปสร้างนิทานภาพ',
        'ชมรมนักข่าวรุ่นเยาว์ / เสียงตามสายโรงเรียน / Podcast นักเรียน',
      ],
      careerPathways: [
        'นักเขียน นักข่าว บรรณาธิการ พิธีกร นักสื่อสารมวลชน',
        'นักภาษาศาสตร์ ล่าม นักแปล ครูภาษา นักกฎหมาย นักการทูต',
      ],
    },
  },
  {
    key: 'math',
    order: 2,
    nameTh: 'ความสามารถพิเศษด้านคณิตศาสตร์',
    shortTh: 'ด้านคณิตศาสตร์',
    nameEn: 'Mathematical/Symbolic Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านคณิตศาสตร์และตรรกะ',
    definitionTh:
      'ความสามารถในการคิดคำนวณ การเข้าใจในจำนวน ตัวเลข สัญลักษณ์ทั้งรูปธรรมและนามธรรม การคิดเชิงเหตุผล ทั้งการคิดเชิงอุปนัยและนิรนัย การมองเห็นแบบแผนและความสัมพันธ์เชื่อมโยงการแก้ปัญหาต่าง ๆ ที่เป็นไปตามหลักตรรกศาสตร์',
    keyTraitsTh: [
      'มีความสนใจเกี่ยวกับเรื่องจำนวน ตัวเลข และสัญลักษณ์ทางคณิตศาสตร์',
      'มีความรู้สึกเชิงจำนวน (Number Sense) ที่ฉับไว',
      'มีความสามารถในการใช้เหตุผล การวิเคราะห์ จัดลำดับ และจำแนกประเภท',
      'มีกลยุทธ์การคิดและแก้โจทย์ปัญหาซับซ้อนได้หลายวิธีอย่างมีหลักการ',
    ],
    colorHex: '#0284c7',
    softBgHex: '#f0f9ff',
    emoji: '🔢',
    guide: {
      summaryTh:
        'ต่อยอดศักยภาพด้วยโจทย์ปัญหาท้าทายระดับสูง การคิดเชิงตรรกะ การเขียนโปรแกรมคอมพิวเตอร์ และการวิเคราะห์ข้อมูลจริง',
      classroomStrategiesPrimary: [
        'จัดชุดโจทย์ท้าทาย (Challenge Problems) และเกมคณิตศาสตร์ เช่น ซูโดกุ A-Math เกม 24 ต่อยอดเมื่อทำงานเสร็จเร็ว',
        'เปิดโอกาสให้นักเรียนนำเสนอวิธีแก้โจทย์ที่หลากหลายกว่า 1 วิธี และอธิบายเหตุผลให้เพื่อนฟัง',
        'เชื่อมโยงคณิตศาสตร์กับชีวิตจริง เช่น การวางแผนออมเงิน การคำนวณงบประมาณสหกรณ์โรงเรียน',
        'ใช้สื่อรูปธรรมควบคู่สัญลักษณ์ เช่น บล็อกเศษส่วน แผนภูมิ และการถอดรหัสแบบรูป (Pattern)',
      ],
      classroomStrategiesSecondary: [
        'บูรณาการคณิตศาสตร์กับวิทยาการคำนวณ การเขียนโค้ด (Scratch/Python) และอัลกอริทึมแก้ปัญหา',
        'ฝึกการพิสูจน์เชิงเหตุผล โครงงานคณิตศาสตร์ประยุกต์ และการใช้สถิติวิเคราะห์ข้อมูลในโรงเรียน/ชุมชน',
        'มอบหมายบทบาทผู้ช่วยติวเพื่อน (Peer Tutor) เพื่อฝึกการสื่อสารแนวคิดทางคณิตศาสตร์อย่างแจ่มแจ้ง',
        'ส่งเสริมการทำโจทย์แข่งขันระดับเขตพื้นที่และระดับชาติ (สพฐ. / สสวท. / คณิตศาสตร์โอลิมปิก)',
      ],
      enrichmentActivities: [
        'ชมรมคณิตคิดเร็ว / ชมรม A-Math & Sudoku / ชมรม Coding & Logic',
        'ประกวดโครงงานคณิตศาสตร์ และแข่งขันคิดเลขเร็ว/อัจฉริยภาพทางคณิตศาสตร์ สพฐ.',
        'ค่ายพัฒนาอัจฉริยภาพทางคณิตศาสตร์ร่วมกับ สสวท. หรือมหาวิทยาลัยในพื้นที่',
        'กิจกรรมธนาคารโรงเรียนและนักวิเคราะห์สถิติรุ่นเยาว์',
      ],
      parentHomeSupport: [
        'ชวนเล่นบอร์ดเกมเชิงกลยุทธ์และเกมปริศนาตัวเลขในครอบครัว',
        'ให้มีส่วนร่วมวางแผนรายรับ-รายจ่าย การชั่ง ตวง วัด หรือเปรียบเทียบความคุ้มค่าเมื่อซื้อของ',
        'ชื่นชมกระบวนการคิดและวิธีแก้ปัญหาที่แปลกใหม่ ไม่ใช่แค่คำตอบสุดท้าย',
      ],
      recommendedToolsAndClubs: [
        'GeoGebra / Scratch / Python / บอร์ดเกม A-Math, หมากรุก, ซูโดกุ',
        'คลังข้อสอบท้าทาย สสวท. และโครงการโอลิมปิกวิชาการ',
      ],
      careerPathways: [
        'นักคณิตศาสตร์ นักวิทยาศาสตร์ข้อมูล (Data Scientist) วิศวกรซอฟต์แวร์/AI',
        'นักคณิตศาสตร์ประกันภัย นักเศรษฐศาสตร์ สถาปนิก นักการเงินการลงทุน',
      ],
    },
  },
  {
    key: 'science',
    order: 3,
    nameTh: 'ความสามารถพิเศษด้านวิทยาศาสตร์',
    shortTh: 'ด้านวิทยาศาสตร์',
    nameEn: 'Science/Realistic Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านวิทยาศาสตร์และการสืบเสาะ',
    definitionTh:
      'ความสามารถในการเข้าใจและอธิบายปรากฏการณ์ทางธรรมชาติ มีความสามารถในการสังเกต เปรียบเทียบข้อเหมือนและข้อแตกต่าง จัดหมวดหมู่และเรียงลำดับ สามารถคิดวิเคราะห์ สังเคราะห์ หาเหตุผล รวมทั้งการทดลองพิสูจน์ความจริงได้อย่างมีประสิทธิภาพเหนือกว่าบุคคลในวัยเดียวกัน',
    keyTraitsTh: [
      'มีความสนใจและช่างสงสัย ชอบตั้งคำถามต่อปรากฏการณ์ธรรมชาติ',
      'สามารถสังเกต เปรียบเทียบ จัดลำดับ และจัดหมวดหมู่สิ่งต่าง ๆ อย่างเป็นระบบ',
      'เห็นความสัมพันธ์ระหว่างเหตุและผลในหลายมิติ',
      'ชอบทดลองพิสูจน์สมมติฐานและสร้างสรรค์โครงงาน/สิ่งประดิษฐ์ทางวิทยาศาสตร์',
    ],
    colorHex: '#059669',
    softBgHex: '#ecfdf5',
    emoji: '🔬',
    guide: {
      summaryTh:
        'ส่งเสริมการเรียนรู้แบบสืบเสาะหาความรู้ (Inquiry-Based Learning) การตั้งสมมติฐาน การทดลองจริง และโครงงานวิทยาศาสตร์บูรณาการสิ่งแวดล้อมชุมชน',
      classroomStrategiesPrimary: [
        'ใช้การสอนแบบสืบเสาะ (5E) ให้นักเรียนตั้งคำถาม คาดคะเน และทดลองพิสูจน์ด้วยตนเอง',
        'จัดกิจกรรมสำรวจธรรมชาติรอบโรงเรียน (พืช แมลง ดิน น้ำ สภาพอากาศ) พร้อมสมุดบันทึกนักวิทยาศาสตร์น้อย',
        'ฝึกทักษะการจัดจำแนก เปรียบเทียบ และนำเสนอผลการสังเกตด้วยตารางหรือแผนภาพ',
        'เปิดพื้นที่ให้ลองผิดลองถูกอย่างปลอดภัยและสะท้อนคิดจากผลการทดลอง',
      ],
      classroomStrategiesSecondary: [
        'ส่งเสริมการทำโครงงานวิทยาศาสตร์ประเภททดลองและสิ่งประดิษฐ์ที่ใช้กระบวนการวิจัยจริง',
        'บูรณาการ STEM / IoT เซนเซอร์วัดความชื้น-อุณหภูมิ-คุณภาพน้ำ เพื่อแก้ปัญหาชุมชนท้องถิ่น',
        'ฝึกการอ่านบทความวิทยาศาสตร์สมัยใหม่ การวิเคราะห์ข้อมูล และนำเสนอโครงงานเชิงวิชาการ',
        'เชื่อมโยงกับนักวิจัย/ปราชญ์ชาวบ้าน/ศูนย์วิทยาศาสตร์ในจังหวัดเพื่อเรียนรู้จากแหล่งเรียนรู้จริง',
      ],
      enrichmentActivities: [
        'ชมรมนักวิทยาศาสตร์รุ่นเยาว์ / ค่าย STEM & นักสืบธรรมชาติ',
        'การแข่งขันโครงงานวิทยาศาสตร์และอัจฉริยภาพทางวิทยาศาสตร์ ศิลปหัตถกรรม สพฐ.',
        'โครงการเกษตรอัจฉริยะและสิ่งแวดล้อมโรงเรียน (Eco-School / Smart Farm)',
        'นิทรรศการสัปดาห์วิทยาศาสตร์แห่งชาติและการแสดง Science Show',
      ],
      parentHomeSupport: [
        'ส่งเสริมความช่างสงสัยด้วยการร่วมหาคำตอบจากการทดลองง่าย ๆ ในบ้านหรือสารคดีวิทยาศาสตร์',
        'พาท่องเที่ยวแหล่งเรียนรู้ธรรมชาติ พิพิธภัณฑ์วิทยาศาสตร์ สวนพฤกษศาสตร์ หรือท้องฟ้าจำลอง',
        'จัดหาวัสดุพื้นฐาน เช่น แว่นขยาย กล้องจุลทรรศน์เล็ก หรือชุดทดลองปลอดภัยให้ทดลองเล่น',
      ],
      recommendedToolsAndClubs: [
        'ชุดทดลอง STEM / กล้องจุลทรรศน์ / เซนเซอร์ KidBright วิทยาศาสตร์',
        'สมุดบันทึกนักวิทยาศาสตร์ (Lab Notebook) / สารคดีธรรมชาติ',
      ],
      careerPathways: [
        'นักวิทยาศาสตร์ นักวิจัย แพทย์ เภสัชกร สัตวแพทย์',
        'นักเทคโนโลยีชีวภาพ นักสิ่งแวดล้อม นักดาราศาสตร์ นักนิติวิทยาศาสตร์',
      ],
    },
  },
  {
    key: 'mechanical',
    order: 4,
    nameTh: 'ความสามารถพิเศษด้านเครื่องกลและอิเล็กทรอนิกส์',
    shortTh: 'ด้านเครื่องกล-อิเล็กฯ',
    nameEn: 'Mechanical/Electronics Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านเครื่องกล อิเล็กทรอนิกส์ และนวัตกรรม',
    definitionTh:
      'ความสามารถในการรับรู้ เรียนรู้ เกี่ยวกับเรื่องพลังงาน กลไก หรือการทำงานของเครื่องยนต์ ระบบควบคุมอิเล็กทรอนิกส์ หรืออุปกรณ์ต่าง ๆ มีความสามารถในเชิงมิติสัมพันธ์และเชิงกล รวมทั้งสามารถคิดสร้างสรรค์สิ่งประดิษฐ์ได้อย่างมีประสิทธิภาพเหนือกว่าบุคคลในวัยเดียวกัน',
    keyTraitsTh: [
      'มีความสนใจเรื่องพลังงาน กลไก เครื่องจักรกล และอุปกรณ์อิเล็กทรอนิกส์',
      'เข้าใจกลไกการทำงานและองค์ประกอบของเครื่องมือ/สิ่งประดิษฐ์ได้อย่างรวดเร็ว',
      'ทำงานประสานสัมพันธ์ระหว่างสายตากับมือในการประกอบ/ซ่อมแซมได้ดี',
      'คิดเชิงจินตภาพและดัดแปลงสร้างสรรค์สิ่งประดิษฐ์ใหม่ได้อย่างโดดเด่น',
    ],
    colorHex: '#d97706',
    softBgHex: '#fffbeb',
    emoji: '⚙️',
    guide: {
      summaryTh:
        'เปิดพื้นที่ Makerspace ลงมือถอด-ประกอบ-ออกแบบกลไก วงจรอิเล็กทรอนิกส์ หุ่นยนต์ และระบบ IoT KidBright เพื่อแก้ปัญหาจริง',
      classroomStrategiesPrimary: [
        'จัดกิจกรรมประดิษฐ์ของเล่นเชิงกลจากวัสดุเหลือใช้ (รอก เฟือง พลังงานลม/ยางยืด)',
        'ใช้ชุดตัวต่อวิศวกรรม (Lego/Blocks) และวงจรไฟฟ้าอย่างง่ายฝึกการออกแบบและแก้ปัญหา',
        'ฝึกให้สังเกตและอธิบายหลักการทำงานของอุปกรณ์ใกล้ตัว พร้อมวาดแบบร่างก่อนลงมือสร้าง',
        'ส่งเสริมการทำงานเป็นทีมแบบ Design Thinking เพื่อสร้างต้นแบบสิ่งประดิษฐ์ง่าย ๆ',
      ],
      classroomStrategiesSecondary: [
        'พัฒนาโครงงานสมองกลฝังตัว KidBright / Arduino / Micro:bit เช่น ระบบรดน้ำผักอัตโนมัติ IoT',
        'จัดห้องปฏิบัติการ Makerspace สอนการอ่านวงจร บัดกรี การสร้างหุ่นยนต์ และออกแบบ 3D CAD',
        'มอบบทบาททีมช่างเทคนิคดูแลอุปกรณ์โสตฯ/คอมพิวเตอร์/ระบบควบคุมของโรงเรียนภายใต้การดูแลของครู',
        'ส่งเสริมการประกวดสิ่งประดิษฐ์นวัตกรรมและการแข่งขันหุ่นยนต์ระดับเขตพื้นที่และระดับชาติ',
      ],
      enrichmentActivities: [
        'ชมรมหุ่นยนต์ & IoT KidBright / ชมรมนักประดิษฐ์รุ่นเยาว์ (Makerspace)',
        'การแข่งขันหุ่นยนต์ สพฐ. (OBEC Robotics) และประกวดสิ่งประดิษฐ์ทางวิทยาศาสตร์',
        'โครงการซ่อมบำรุงอุปกรณ์สร้างอาชีพและนวัตกรรมพลังงานทดแทนในโรงเรียน',
        'ค่ายวิศวกรรมเยาวชนและโครงงานระบบอัตโนมัติเพื่อการเกษตรชุมชน',
      ],
      parentHomeSupport: [
        'เปิดโอกาสให้ถอด-ประกอบหรือช่วยซ่อมแซมอุปกรณ์เล็ก ๆ ในบ้านอย่างปลอดภัยภายใต้การดูแล',
        'จัดหาวัสดุช่างเบื้องต้น ชุดต่อกลไก หรือบอร์ดทดลองอิเล็กทรอนิกส์ตามช่วงวัย',
        'ชื่นชมความคิดสร้างสรรค์ในการดัดแปลงสิ่งของและสนับสนุนให้ต่อยอดเป็นชิ้นงานจริง',
      ],
      recommendedToolsAndClubs: [
        'บอร์ด KidBright / Arduino / Micro:bit / ชุดหุ่นยนต์ / โปรแกรม Tinkercad 3D',
        'มุม Makerspace และเครื่องมือช่างปลอดภัยสำหรับเยาวชน',
      ],
      careerPathways: [
        'วิศวกรเครื่องกล วิศวกรไฟฟ้า-อิเล็กทรอนิกส์ วิศวกรหุ่นยนต์และเมคคาทรอนิกส์',
        'นักออกแบบผลิตภัณฑ์อุตสาหกรรม นักพัฒนาระบบ IoT ช่างเทคนิคขั้นสูง',
      ],
    },
  },
  {
    key: 'art_spatial',
    order: 5,
    nameTh: 'ความสามารถพิเศษด้านศิลปะ/มิติสัมพันธ์',
    shortTh: 'ด้านศิลปะ/มิติฯ',
    nameEn: 'Artistic/Spatial Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านศิลปะและการออกแบบมิติสัมพันธ์',
    definitionTh:
      'ความสามารถในการสร้างมิติจากการเห็นในรูปแบบต่าง ๆ ในความคิด เช่น ความสามารถในการพลิก หมุนภาพที่เห็นเป็นมุมต่าง ๆ มองเห็นภาพต่าง ๆ อย่างทะลุปรุโปร่ง หรือมีความสามารถรังสรรค์ผลงานที่เป็นนามธรรม ความงดงาม ที่เป็นตัวแทนของความรู้สึกนึกคิด เช่น การวาดภาพ ปั้น แกะสลัก แสดงละคร',
    keyTraitsTh: [
      'มีความรัก ความสนใจ และความสุขในการสร้างสรรค์งานศิลปะอย่างต่อเนื่อง',
      'มีจินตนาการกว้างไกล มองเห็นภาพและองค์ประกอบได้หลายมิติ',
      'ถ่ายทอดความคิดและอารมณ์ออกมาเป็นชิ้นงานศิลปะได้โดดเด่นเป็นเอกลักษณ์',
      'สามารถวิพากษ์ วิจารณ์ และประเมินสุนทรียภาพของงานศิลปะได้อย่างมีหลักการ',
    ],
    colorHex: '#7c3aed',
    softBgHex: '#f5f3ff',
    emoji: '🎨',
    guide: {
      summaryTh:
        'เปิดพื้นที่แสดงออกทางทัศนศิลป์ การออกแบบกราฟิก/ดิจิทัลอาร์ต งานปั้น-ประติมากรรม และการใช้ภาพสื่อสารในทุกกลุ่มสาระ',
      classroomStrategiesPrimary: [
        'เปิดโอกาสให้สรุปบทเรียนด้วยภาพวาด แผนภาพ Mind Map นิทานภาพ หรือโมเดลจำลอง',
        'จัดเตรียมวัสดุศิลปะหลากหลาย (สีน้ำ สีชอล์ก ดินปั้น วัสดุธรรมชาติท้องถิ่น) ให้ทดลองเทคนิคใหม่ ๆ',
        'จัดมุมแกลเลอรีแสดงผลงานนักเรียนและฝึกการเล่าเรื่อง/ชื่นชมผลงานของตนเองและเพื่อน',
        'ใช้เกมต่อจิ๊กซอว์ พับกระดาษโอริกามิ และสร้างรูปทรง 3 มิติฝึกมิติสัมพันธ์',
      ],
      classroomStrategiesSecondary: [
        'ต่อยอดสู่ศิลปะดิจิทัล (Digital Painting, Graphic Design, Infographic, ตัดต่อวิดีโอ, ออกแบบ 3D)',
        'มอบหมายออกแบบป้ายนิทรรศการ โปสเตอร์ประชาสัมพันธ์ ฉากละคร และสื่อการเรียนรู้ของโรงเรียน',
        'ส่งเสริมการศึกษาศิลปะพื้นบ้านและอัตลักษณ์ท้องถิ่นน่านเพื่อสร้างสรรค์งานศิลปะร่วมสมัย',
        'ฝึกการจัดทำแฟ้มสะสมผลงานศิลปะ (Art Portfolio) และการวิจารณ์งานศิลป์อย่างมีหลักการ',
      ],
      enrichmentActivities: [
        'ชมรมศิลปะสร้างสรรค์ / ชมรมกราฟิกดีไซน์และการถ่ายภาพ',
        'ประกวดวาดภาพระบายสี ปั้นดิน ประติมากรรม และออกแบบสื่อดิจิทัล เวที สพฐ.',
        'นิทรรศการศิลปะประจำภาคเรียนและการออกแบบบรรจุภัณฑ์สินค้าชุมชน',
        'เวิร์กชอปร่วมกับศิลปินท้องถิ่นหรือหอศิลป์ในจังหวัด',
      ],
      parentHomeSupport: [
        'จัดมุมศิลปะเล็ก ๆ ในบ้านพร้อมกระดาษ สี และวัสดุสร้างสรรค์โดยไม่ปิดกั้นจินตนาการ',
        'พาชมพิพิธภัณฑ์ หอศิลป์ สถาปัตยกรรม หรือทิวทัศน์ธรรมชาติเพื่อสร้างแรงบันดาลใจ',
        'เก็บสะสมและชื่นชมผลงานของลูกเพื่อสร้างความภาคภูมิใจและแรงจูงใจต่อเนื่อง',
      ],
      recommendedToolsAndClubs: [
        'ชุดสี/ดินปั้น/อุปกรณ์งานประดิษฐ์ · Canva / Procreate / Blender 3D / กล้องถ่ายภาพ',
        'แกลเลอรีผลงานนักเรียนและชมรมออกแบบสื่อสร้างสรรค์',
      ],
      careerPathways: [
        'ศิลปิน จิตรกร นักออกแบบกราฟิก/UX-UI สถาปนิก มัณฑนากร',
        'นักแอนิเมชัน ผู้กำกับศิลป์ ช่างภาพ นักออกแบบแฟชั่นและผลิตภัณฑ์',
      ],
    },
  },
  {
    key: 'auditory',
    order: 6,
    nameTh: 'ความสามารถพิเศษด้านการได้ยิน',
    shortTh: 'ด้านการได้ยิน/ดนตรี',
    nameEn: 'Sonance/Auditory Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านการได้ยิน ดนตรี และเสียง',
    definitionTh:
      'ความสามารถในการรับรู้ เรียนรู้จากการได้ยินอย่างฉับไวและเฉียบคม ทั้งด้านความสูง/ต่ำ ความถี่ และจังหวะของเสียง ซึ่งนำไปสู่การสร้างอารมณ์ ความรู้สึก แล้วนำมาถักทอเพื่อแสดงออกซึ่งความสามารถที่เกี่ยวข้องกับเสียง ได้เหนือกว่าบุคคลในวัยเดียวกัน',
    keyTraitsTh: [
      'มีความไวและเฉียบคมในการรับรู้ระดับเสียง จังหวะ และความถี่ของเสียง',
      'จดจำเนื้อเพลง ทำนอง หรือข้อมูลจากการฟังได้ดีกว่าการอ่าน',
      'เลียนแบบเสียง ร้องเพลง เล่นดนตรี หรือประดิษฐ์เสียงประกอบได้โดดเด่น',
      'วิเคราะห์และถ่ายทอดอารมณ์ผ่านเสียงดนตรีหรือการแต่งเพลงได้อย่างลึกซึ้ง',
    ],
    colorHex: '#db2777',
    softBgHex: '#fdf2f8',
    emoji: '🎵',
    guide: {
      summaryTh:
        'พัฒนาทักษะทางดนตรี การขับร้อง การประพันธ์เพลง การผลิตสื่อเสียง และประยุกต์ใช้จังหวะ/เสียงเพลงช่วยเพิ่มประสิทธิภาพการเรียนรู้',
      classroomStrategiesPrimary: [
        'ใช้เพลง คำคล้องจอง และจังหวะประกอบการเรียนรู้เนื้อหาวิชาหลัก (คณิต ภาษาไทย อังกฤษ)',
        'เปิดโอกาสให้ประดิษฐ์เครื่องดนตรีอย่างง่ายจากวัสดุเหลือใช้และทดลองสร้างเสียงประกอบนิทาน',
        'ฝึกฟังแยกแยะเสียงเครื่องดนตรี จังหวะช้า-เร็ว เสียงสูง-ต่ำ ผ่านเกมดนตรีสนุกสนาน',
        'ให้มีบทบาทนำร้องเพลงหรือกำกับจังหวะในกิจกรรมหน้าเสาธงและกิจกรรมกลุ่ม',
      ],
      classroomStrategiesSecondary: [
        'ส่งเสริมการฝึกเครื่องดนตรีที่ถนัด (ดนตรีไทย ดนตรีพื้นบ้านล้านนา/น่าน หรือดนตรีสากล) และการขับร้อง',
        'ต่อยอดสู่การแต่งเพลง การเรียบเรียงดนตรีดิจิทัล (DAW/GarageBand/BandLab) และการควบคุมระบบเสียง',
        'มอบหมายทำสื่อเสียงพอดแคสต์ พากย์เสียงสารคดี หรือประพันธ์เพลงประกอบโครงงาน/หนังสั้น',
        'ฝึกการฟังเชิงวิเคราะห์ (Critical Listening) และการแสดงออกทางดนตรีบนเวทีโรงเรียน/ชุมชน',
      ],
      enrichmentActivities: [
        'วงดนตรีโรงเรียน (วงสะล้อซอซึงพื้นบ้านน่าน / วงดนตรีสากล / วงขับร้องประสานเสียง)',
        'แข่งขันขับร้องเพลงไทยลูกทุ่ง เพลงสากล และบรรเลงดนตรี ศิลปหัตถกรรม สพฐ.',
        'ชมรมนักจัดรายการวิทยุ-พอดแคสต์ และทีมเทคนิคระบบเสียงงานโรงเรียน',
        'กิจกรรมสร้างสรรค์เพลงรณรงค์คุณธรรม/สิ่งแวดล้อมของสถานศึกษา',
      ],
      parentHomeSupport: [
        'เปิดเพลงหลากหลายแนวให้ฟังและชวนพูดคุยถึงอารมณ์ เครื่องดนตรี และจังหวะในเพลง',
        'สนับสนุนการฝึกซ้อมดนตรีหรือขับร้องอย่างสม่ำเสมอตามความสนใจของเด็ก',
        'จัดหาเครื่องดนตรีเริ่มต้นหรือพาชมการแสดงดนตรีสดเพื่อเปิดประสบการณ์ทางเสียง',
      ],
      recommendedToolsAndClubs: [
        'เครื่องดนตรีพื้นบ้าน/สากล · แอปทำเพลง BandLab / GarageBand / Metronome',
        'ห้องซ้อมดนตรีและชมรมสื่อเสียงโรงเรียน',
      ],
      careerPathways: [
        'นักดนตรี นักร้อง นักแต่งเพลง โปรดิวเซอร์เพลง วาทยกร',
        'วิศวกรเสียง (Sound Engineer) นักพากย์ นักบำบัดด้วยดนตรี ครูสอนดนตรี',
      ],
    },
  },
  {
    key: 'bodily',
    order: 7,
    nameTh: 'ความสามารถพิเศษด้านการเคลื่อนไหวกล้ามเนื้อ',
    shortTh: 'ด้านร่างกาย/กีฬา',
    nameEn: 'Somatic/Bodily Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านการเคลื่อนไหว กีฬา และนาฏศิลป์',
    definitionTh:
      'ความสามารถในการควบคุมกล้ามเนื้อ ทั้งกล้ามเนื้อมัดเล็กและกล้ามเนื้อมัดใหญ่ สามารถควบคุมร่างกายให้เป็นไปตามความต้องการ ซึ่งแสดงออกให้เห็นประจักษ์ในด้านความเร็ว ความยืดหยุ่น ความสมดุล และความแข็งแรงของสมรรถนะทางร่างกาย รวมถึงการแสดงออกทางความคิดและความรู้สึกผ่านการเคลื่อนไหว',
    keyTraitsTh: [
      'ควบคุมกล้ามเนื้อมัดเล็ก-มัดใหญ่ ความสมดุล และความคล่องแคล่วได้เกินวัย',
      'มีความสุขและเรียนรู้ได้ดีที่สุดผ่านการเคลื่อนไหวและการลงมือปฏิบัติจริง',
      'มีความอดทน มุ่งมั่นในการฝึกฝนทักษะกีฬา นาฏศิลป์ หรือการแสดง',
      'คิดสร้างสรรค์ท่าทาง การเคลื่อนไหว หรือเทคนิคการเล่นที่เป็นเอกลักษณ์เฉพาะตัว',
    ],
    colorHex: '#ea580c',
    softBgHex: '#fff7ed',
    emoji: '🏃',
    guide: {
      summaryTh:
        'ส่งเสริมการเรียนรู้แบบลงมือปฏิบัติ (Active / Kinesthetic Learning) การฝึกทักษะกีฬาเฉพาะทาง นาฏศิลป์ และศิลปะการแสดงอย่างเป็นระบบ',
      classroomStrategiesPrimary: [
        'ออกแบบบทเรียนแบบ Active Learning ใช้เกมฐานกิจกรรม บทบาทสมมติ และการเคลื่อนไหวประกอบการเรียนรู้',
        'พัฒนาทักษะกล้ามเนื้อมัดใหญ่-เล็กผ่านกีฬาพื้นฐาน กรีฑา ยิมนาสติกเบา ๆ นาฏศิลป์ และงานฝีมือ',
        'เปิดโอกาสให้เป็นผู้นำการอบอุ่นร่างกาย ผู้นำท่าเต้น หรือผู้สาธิตทักษะการเคลื่อนไหวในชั้นเรียน',
        'สอดแทรกความรู้ด้านโภชนาการ การยืดเหยียด และความปลอดภัยในการออกกำลังกาย',
      ],
      classroomStrategiesSecondary: [
        'วางแผนฝึกซ้อมกีฬาเฉพาะทางที่โดดเด่น (ฟุตบอล วอลเลย์บอล ตะกร้อ แบดมินตัน กรีฑา ฯลฯ) หรือนาฏศิลป์/ละครเวทีอย่างเป็นระบบ',
        'ส่งเสริมความรู้วิทยาศาสตร์การกีฬา การวางแผนกลยุทธ์การแข่งขัน และภาวะผู้นำทีมกีฬา',
        'เปิดโอกาสให้ช่วยออกแบบท่าเต้น การแสดงพิธีเปิดงานโรงเรียน หรือเป็นกรรมการช่วยตัดสินกีฬาสี',
        'พัฒนาควบคู่กับวินัย น้ำใจนักกีฬา และการจัดการเวลาเรียนกับการฝึกซ้อมให้สมดุล',
      ],
      enrichmentActivities: [
        'ชมรมกีฬาโรงเรียน / ทีมนักกีฬาตัวแทนแข่งขันระดับเขตพื้นที่และจังหวัด',
        'ชมรมนาฏศิลป์พื้นเมืองล้านนา / แอโรบิก / ศิลปะการแสดงและละครเวที',
        'กิจกรรมกีฬาสีสานสัมพันธ์และการทดสอบสมรรถภาพทางกายตามเกณฑ์มาตรฐาน',
        'ค่ายฝึกทักษะกีฬาร่วมกับโค้ชหรือโรงเรียนกีฬาในพื้นที่',
      ],
      parentHomeSupport: [
        'ส่งเสริมกิจกรรมกลางแจ้ง ออกกำลังกายร่วมกันในครอบครัว และสนับสนุนอุปกรณ์กีฬาที่ปลอดภัย',
        'ดูแลโภชนาการ การพักผ่อน และการดื่มน้ำให้เพียงพอสำหรับการเจริญเติบโตของกล้ามเนื้อ',
        'ให้กำลังใจเมื่อฝึกซ้อมหรือแข่งขัน เน้นพัฒนาการของตนเองและน้ำใจนักกีฬา',
      ],
      recommendedToolsAndClubs: [
        'สนามกีฬา/อุปกรณ์ฝึกสมรรถภาพ/นาฬิกาจับเวลา · โปรแกรมบันทึกวิดีโอวิเคราะห์ท่าทาง',
        'ชมรมกีฬา นาฏศิลป์ และกลุ่มกิจกรรมลูกเสือ-ผจญภัย',
      ],
      careerPathways: [
        'นักกีฬาอาชีพ ผู้ฝึกสอนกีฬา นักวิทยาศาสตร์การกีฬา นักกายภาพบำบัด',
        'นักแสดง นักเต้น นาฏศิลปิน นักออกแบบท่าเต้น ครูพลศึกษา',
      ],
    },
  },
  {
    key: 'social_emotional',
    order: 8,
    nameTh: 'ความสามารถพิเศษด้านสังคมและอารมณ์',
    shortTh: 'ด้านสังคมและอารมณ์',
    nameEn: 'Social and Emotional Abilities',
    groupLabelTh: 'กลุ่มแววความสามารถพิเศษด้านสังคม อารมณ์ และภาวะผู้นำ',
    definitionTh:
      'ความสามารถของบุคคลในการวิเคราะห์ สังเคราะห์และสร้างความสัมพันธ์ด้านสังคม มีความไวต่อการรับรู้และการตอบสนองความรู้สึกและความต้องการของตนเองและผู้อื่น ตลอดจนสามารถบริหารจัดการและควบคุมอารมณ์ของตนเองได้อย่างโดดเด่นกว่าบุคคลในวัยเดียวกัน',
    keyTraitsTh: [
      'มีมนุษยสัมพันธ์ดี มีความสุขในการทำงานร่วมกับผู้อื่นและส่วนรวม',
      'มีภาวะผู้นำ สามารถวางแผน สื่อสาร และไกล่เกลี่ยแก้ไขปัญหาความขัดแย้งได้ดี',
      'รับรู้ เข้าใจ และตอบสนองความรู้สึกของผู้อื่นได้อย่างเหมาะสมตามกาลเทศะ',
      'ควบคุมอารมณ์ตนเองได้ดี และให้ความสำคัญกับคุณธรรม ความยุติธรรม และความถูกต้อง',
    ],
    colorHex: '#0d9488',
    softBgHex: '#f0fdfa',
    emoji: '🤝',
    guide: {
      summaryTh:
        'พัฒนาภาวะผู้นำเชิงสร้างสรรค์ ทักษะการไกล่เกลี่ย การทำงานจิตอาสาเพื่อสังคม และการบริหารโครงการร่วมกับชุมชน',
      classroomStrategiesPrimary: [
        'มอบบทบาทผู้นำกิจกรรมกลุ่ม หัวหน้าเวร เพื่อนคู่คิด (Buddy) คอยช่วยเหลือเพื่อนที่เรียนช้าหรือเพื่อนใหม่',
        'จัดกิจกรรมแลกเปลี่ยนความรู้สึก วงกลมรับฟัง (Circle Time) และฝึกแก้ปัญหาสถานการณ์จำลองร่วมกัน',
        'ส่งเสริมการคิดริเริ่มกิจกรรมจิตอาสาเล็ก ๆ ในห้องเรียน เช่น แบ่งปันอุปกรณ์ ดูแลความสะอาด',
        'เปิดโอกาสให้ฝึกการประนีประนอมและสรุปข้อตกลงร่วมกันของชั้นเรียนอย่างเป็นประชาธิปไตย',
      ],
      classroomStrategiesSecondary: [
        'ส่งเสริมบทบาทสภานักเรียน ประธานชมรม ผู้นำค่ายเยาวชน หรือผู้จัดกิจกรรมสาธารณประโยชน์',
        'ฝึกทักษะการบริหารโครงการ (Project Management) การพูดในที่สาธารณะ และการเจรจาไกล่เกลี่ยอย่างสันติ',
        'จัดโครงงานจิตอาสาพัฒนาชุมชนหรือโครงการเพื่อนที่ปรึกษา (YC: Youth Counselor)',
        'ส่งเสริมการคิดวิเคราะห์ประเด็นทางสังคม คุณธรรม จริยธรรม และสิทธิหน้าที่พลเมืองโลก',
      ],
      enrichmentActivities: [
        'คณะกรรมการสภานักเรียน / ชมรมเพื่อนที่ปรึกษา (Youth Counselor)',
        'โครงการจิตอาสาพัฒนาชุมชนและกิจกรรมค่ายผู้นำเยาวชน สพฐ.',
        'กิจกรรมโต้วาที/เสวนาประเด็นสังคมและโครงการโรงเรียนสุจริต',
        'การเป็นยุวทูตต้อนรับผู้มาเยือนและประสานงานกิจกรรมสำคัญของโรงเรียน',
      ],
      parentHomeSupport: [
        'เปิดพื้นที่พูดคุยรับฟังความคิดเห็นและให้ลูกมีส่วนร่วมตัดสินใจเรื่องต่าง ๆ ในครอบครัว',
        'ชวนทำกิจกรรมช่วยเหลือสังคม จิตอาสา หรือร่วมกิจกรรมในชุมชน',
        'ฝึกทักษะการดูแลใจตนเอง (Self-care) เพื่อไม่ให้แบกรับความเครียดของผู้อื่นมากเกินไป',
      ],
      recommendedToolsAndClubs: [
        'สภานักเรียน / ชมรม YC เพื่อนที่ปรึกษา / โครงงานจิตอาสา (Service Learning)',
        'เครื่องมือวางแผนกิจกรรมและบอร์ดสื่อสารความรู้สึกในชั้นเรียน',
      ],
      careerPathways: [
        'นักจิตวิทยา นักสังคมสงเคราะห์ นักบริหารทรัพยากรมนุษย์ ผู้ประกอบการ',
        'นักการทูต ผู้นำองค์กร ครูแนะแนว นักพัฒนาชุมชน ผู้พิพากษา/นักกฎหมาย',
      ],
    },
  },
];

export const OBEC_TALENT_DOMAIN_MAP: Record<ObecTalentDomainKey, ObecTalentDomainMeta> =
  Object.fromEntries(OBEC_TALENT_DOMAINS.map((d) => [d.key, d])) as Record<
    ObecTalentDomainKey,
    ObecTalentDomainMeta
  >;

/**
 * ตาราง 2: การให้คะแนนและเกณฑ์การแปลผลคะแนนแบบสำรวจแววความสามารถพิเศษขั้นต้น ระดับประถมศึกษา (56 ข้อ)
 * หน้า 12 ของคู่มือ สพฐ. พ.ศ. 2564 (เกณฑ์ผ่าน ≥ ร้อยละ 50)
 */
export const PRIMARY_PRELIM_TABLE2: Record<
  ObecTalentDomainKey,
  { items: readonly number[]; maxScore: number; passScore: number }
> = {
  linguistic: {
    items: [1, 2, 15, 16, 17, 18, 21, 33, 38, 39, 43, 45, 53, 54, 55, 56],
    maxScore: 16,
    passScore: 8,
  },
  math: {
    items: [3, 4, 19, 20, 21, 22, 26, 40, 41, 45, 53, 54, 55, 56],
    maxScore: 14,
    passScore: 7,
  },
  science: {
    items: [3, 5, 6, 21, 22, 26, 40, 42, 43, 45, 53, 54, 55, 56],
    maxScore: 14,
    passScore: 7,
  },
  mechanical: {
    items: [5, 7, 8, 21, 23, 24, 25, 26, 43, 44, 45, 53, 54, 55, 56],
    maxScore: 15,
    passScore: 8,
  },
  art_spatial: {
    items: [9, 10, 15, 21, 25, 26, 27, 45, 53, 54, 55, 56],
    maxScore: 12,
    passScore: 6,
  },
  auditory: {
    items: [11, 15, 21, 28, 29, 30, 43, 45, 46, 47, 53, 54, 55, 56],
    maxScore: 14,
    passScore: 7,
  },
  bodily: {
    items: [12, 21, 25, 31, 32, 45, 48, 49, 53, 54, 55, 56],
    maxScore: 12,
    passScore: 6,
  },
  social_emotional: {
    items: [13, 14, 21, 33, 34, 35, 36, 37, 45, 50, 51, 52, 53, 54, 55, 56],
    maxScore: 16,
    passScore: 8,
  },
};

/**
 * ตาราง 3: การให้คะแนนและเกณฑ์การแปลผลคะแนนแบบสำรวจแววความสามารถพิเศษขั้นต้น ระดับมัธยมศึกษา (58 ข้อ)
 * หน้า 13 ของคู่มือ สพฐ. พ.ศ. 2564 (เกณฑ์ผ่าน ≥ ร้อยละ 50)
 */
export const SECONDARY_PRELIM_TABLE3: Record<
  ObecTalentDomainKey,
  { items: readonly number[]; maxScore: number; passScore: number }
> = {
  linguistic: {
    items: [1, 2, 18, 19, 20, 21, 24, 34, 39, 40, 43, 48, 55, 56, 57, 58],
    maxScore: 16,
    passScore: 8,
  },
  math: {
    items: [3, 4, 22, 23, 24, 25, 28, 41, 42, 43, 48, 55, 56, 57, 58],
    maxScore: 15,
    passScore: 8,
  },
  science: {
    items: [3, 5, 6, 24, 25, 28, 41, 43, 44, 55, 56, 57, 58],
    maxScore: 13,
    passScore: 7,
  },
  mechanical: {
    items: [7, 8, 24, 26, 27, 28, 45, 46, 48, 55, 56, 57, 58],
    maxScore: 13,
    passScore: 7,
  },
  art_spatial: {
    items: [9, 10, 18, 24, 27, 28, 29, 47, 48, 55, 56, 57, 58],
    maxScore: 13,
    passScore: 7,
  },
  auditory: {
    items: [11, 12, 18, 24, 30, 31, 32, 48, 49, 50, 55, 56, 57, 58],
    maxScore: 14,
    passScore: 7,
  },
  bodily: {
    items: [13, 14, 24, 27, 33, 48, 51, 52, 55, 56, 57, 58],
    maxScore: 12,
    passScore: 6,
  },
  social_emotional: {
    items: [15, 16, 17, 24, 34, 35, 36, 37, 38, 43, 48, 53, 54, 55, 56, 57, 58],
    maxScore: 17,
    passScore: 9,
  },
};

export interface SpecificDomainScoringRule {
  totalMax: number;
  totalPass: number;
  interestRange: [number, number];
  interestMax: number;
  interestPass: number;
  abilityRange: [number, number];
  abilityMax: number;
  abilityPass: number;
}

/** ตาราง 4: เกณฑ์แบบสำรวจเฉพาะด้าน ระดับประถมศึกษา (หน้า 14 คู่มือ สพฐ.) */
export const PRIMARY_SPECIFIC_TABLE4: Record<ObecTalentDomainKey, SpecificDomainScoringRule> = {
  linguistic: { totalMax: 48, totalPass: 24, interestRange: [1, 12], interestMax: 12, interestPass: 6, abilityRange: [13, 33], abilityMax: 21, abilityPass: 11 },
  math: { totalMax: 47, totalPass: 24, interestRange: [1, 11], interestMax: 11, interestPass: 6, abilityRange: [12, 25], abilityMax: 14, abilityPass: 7 },
  science: { totalMax: 38, totalPass: 19, interestRange: [1, 14], interestMax: 14, interestPass: 7, abilityRange: [15, 28], abilityMax: 14, abilityPass: 7 },
  mechanical: { totalMax: 38, totalPass: 19, interestRange: [1, 11], interestMax: 11, interestPass: 6, abilityRange: [12, 22], abilityMax: 11, abilityPass: 6 },
  art_spatial: { totalMax: 45, totalPass: 23, interestRange: [1, 12], interestMax: 12, interestPass: 6, abilityRange: [13, 32], abilityMax: 20, abilityPass: 10 },
  auditory: { totalMax: 34, totalPass: 17, interestRange: [1, 12], interestMax: 12, interestPass: 6, abilityRange: [13, 24], abilityMax: 12, abilityPass: 6 },
  bodily: { totalMax: 46, totalPass: 23, interestRange: [1, 10], interestMax: 10, interestPass: 5, abilityRange: [11, 29], abilityMax: 19, abilityPass: 10 },
  social_emotional: { totalMax: 36, totalPass: 18, interestRange: [1, 7], interestMax: 7, interestPass: 4, abilityRange: [8, 28], abilityMax: 21, abilityPass: 11 },
};

/** ตาราง 5: เกณฑ์แบบสำรวจเฉพาะด้าน ระดับมัธยมศึกษา (หน้า 14 คู่มือ สพฐ.) */
export const SECONDARY_SPECIFIC_TABLE5: Record<ObecTalentDomainKey, SpecificDomainScoringRule> = {
  linguistic: { totalMax: 46, totalPass: 23, interestRange: [1, 13], interestMax: 13, interestPass: 7, abilityRange: [14, 32], abilityMax: 19, abilityPass: 10 },
  math: { totalMax: 48, totalPass: 24, interestRange: [1, 11], interestMax: 11, interestPass: 6, abilityRange: [12, 25], abilityMax: 14, abilityPass: 7 },
  science: { totalMax: 34, totalPass: 17, interestRange: [1, 11], interestMax: 11, interestPass: 6, abilityRange: [12, 24], abilityMax: 13, abilityPass: 7 },
  mechanical: { totalMax: 33, totalPass: 17, interestRange: [1, 9], interestMax: 9, interestPass: 5, abilityRange: [10, 19], abilityMax: 10, abilityPass: 5 },
  art_spatial: { totalMax: 47, totalPass: 24, interestRange: [1, 12], interestMax: 12, interestPass: 6, abilityRange: [13, 32], abilityMax: 20, abilityPass: 10 },
  auditory: { totalMax: 39, totalPass: 20, interestRange: [1, 14], interestMax: 14, interestPass: 7, abilityRange: [15, 27], abilityMax: 13, abilityPass: 7 },
  bodily: { totalMax: 39, totalPass: 20, interestRange: [1, 7], interestMax: 7, interestPass: 4, abilityRange: [8, 22], abilityMax: 15, abilityPass: 8 },
  social_emotional: { totalMax: 46, totalPass: 23, interestRange: [1, 7], interestMax: 7, interestPass: 4, abilityRange: [8, 34], abilityMax: 27, abilityPass: 14 },
};

export function resolveTalentLevelBand(gradeLevel: string): ObecTalentLevelBand {
  const g = String(gradeLevel || '').trim();
  if (g.startsWith('ม.')) return 'SECONDARY';
  return 'PRIMARY';
}

export function resolveTalentFormKey(
  levelBand: ObecTalentLevelBand,
  formKind: ObecTalentFormKind,
  specificDomain?: ObecTalentDomainKey
): ObecTalentFormKey {
  const prefix = levelBand === 'SECONDARY' ? 'secondary' : 'primary';
  if (formKind === 'PRELIMINARY' || !specificDomain) {
    return `${prefix}_prelim` as ObecTalentFormKey;
  }
  return `${prefix}_${specificDomain}` as ObecTalentFormKey;
}

export function getObecTalentQuestions(
  levelBand: ObecTalentLevelBand,
  formKind: ObecTalentFormKind,
  specificDomain?: ObecTalentDomainKey
): {
  formKey: ObecTalentFormKey;
  titleTh: string;
  levelBandLabelTh: string;
  items: Array<{ no: number; text: string }>;
} {
  const formKey = resolveTalentFormKey(levelBand, formKind, specificDomain);
  const raw = OBEC_TALENT_QUESTIONS[formKey] || [];
  const levelBandLabelTh =
    levelBand === 'SECONDARY' ? 'ระดับมัธยมศึกษา (ม.1–ม.3)' : 'ระดับประถมศึกษา (อ.3 / ป.1–ป.6)';
  const domainMeta = specificDomain ? OBEC_TALENT_DOMAIN_MAP[specificDomain] : null;
  const titleTh =
    formKind === 'PRELIMINARY' || !domainMeta
      ? `แบบสำรวจแววความสามารถพิเศษขั้นต้น ${levelBand === 'SECONDARY' ? 'ระดับมัธยมศึกษา' : 'ระดับประถมศึกษา'}`
      : `แบบสำรวจแวว${domainMeta.nameTh} ${levelBand === 'SECONDARY' ? 'ระดับมัธยมศึกษา' : 'ระดับประถมศึกษา'}`;
  return {
    formKey,
    titleTh,
    levelBandLabelTh,
    items: raw.map((text, idx) => ({ no: idx + 1, text })),
  };
}

export interface PrelimDomainScoreItem {
  domainKey: ObecTalentDomainKey;
  nameTh: string;
  shortTh: string;
  colorHex: string;
  score: number;
  maxScore: number;
  passScore: number;
  pct: number; // 0..100
  passed: boolean;
  levelLabelTh: 'มีแววโดดเด่นสูง' | 'ผ่านเกณฑ์มีแววความสามารถพิเศษ' | 'มีแนวโน้มน่าส่งเสริม' | 'พัฒนาการตามวัย';
}

export interface PrelimScoringResult {
  levelBand: ObecTalentLevelBand;
  totalItems: number;
  yesCount: number;
  domains: PrelimDomainScoreItem[];
  passedDomains: ObecTalentDomainKey[];
  topDomainKey: ObecTalentDomainKey | null;
}

export function scoreObecPreliminary(
  levelBand: ObecTalentLevelBand,
  answers: Record<string, boolean> | Record<number, boolean>
): PrelimScoringResult {
  const table = levelBand === 'SECONDARY' ? SECONDARY_PRELIM_TABLE3 : PRIMARY_PRELIM_TABLE2;
  const totalItems = levelBand === 'SECONDARY' ? 58 : 56;
  const isYes = (n: number): boolean =>
    Boolean((answers as Record<string, boolean>)[String(n)] ?? (answers as Record<number, boolean>)[n]);

  let yesCount = 0;
  for (let i = 1; i <= totalItems; i++) {
    if (isYes(i)) yesCount += 1;
  }

  const domains: PrelimDomainScoreItem[] = OBEC_TALENT_DOMAINS.map((meta) => {
    const rule = table[meta.key];
    let score = 0;
    for (const qNo of rule.items) {
      if (isYes(qNo)) score += 1;
    }
    const pct = rule.maxScore > 0 ? Number(((score / rule.maxScore) * 100).toFixed(1)) : 0;
    const passed = score >= rule.passScore;
    let levelLabelTh: PrelimDomainScoreItem['levelLabelTh'] = 'พัฒนาการตามวัย';
    if (pct >= 75) levelLabelTh = 'มีแววโดดเด่นสูง';
    else if (passed) levelLabelTh = 'ผ่านเกณฑ์มีแววความสามารถพิเศษ';
    else if (pct >= 35) levelLabelTh = 'มีแนวโน้มน่าส่งเสริม';

    return {
      domainKey: meta.key,
      nameTh: meta.nameTh,
      shortTh: meta.shortTh,
      colorHex: meta.colorHex,
      score,
      maxScore: rule.maxScore,
      passScore: rule.passScore,
      pct,
      passed,
      levelLabelTh,
    };
  });

  const sorted = [...domains].sort((a, b) => b.pct - a.pct || b.score - a.score);
  const passedDomains = sorted.filter((d) => d.passed).map((d) => d.domainKey);
  const topDomainKey = sorted[0] && sorted[0].score > 0 ? sorted[0].domainKey : null;

  return {
    levelBand,
    totalItems,
    yesCount,
    domains,
    passedDomains,
    topDomainKey,
  };
}

export interface SpecificScoringResult {
  levelBand: ObecTalentLevelBand;
  domainKey: ObecTalentDomainKey;
  totalScore: number;
  totalMax: number;
  totalPass: number;
  totalPct: number;
  totalPassed: boolean;
  interestScore: number;
  interestMax: number;
  interestPass: number;
  interestPct: number;
  interestPassed: boolean;
  abilityScore: number;
  abilityMax: number;
  abilityPass: number;
  abilityPct: number;
  abilityPassed: boolean;
  thinkingCommitScore: number;
  thinkingCommitMax: number;
  thinkingCommitPct: number;
  verdict: ObecSpecificVerdict;
  verdictLabelTh: string;
  verdictDetailTh: string;
}

export function scoreObecSpecificDomain(
  levelBand: ObecTalentLevelBand,
  domainKey: ObecTalentDomainKey,
  answers: Record<string, boolean> | Record<number, boolean>
): SpecificScoringResult {
  const rule = (levelBand === 'SECONDARY' ? SECONDARY_SPECIFIC_TABLE5 : PRIMARY_SPECIFIC_TABLE4)[
    domainKey
  ];
  const isYes = (n: number): boolean =>
    Boolean((answers as Record<string, boolean>)[String(n)] ?? (answers as Record<number, boolean>)[n]);

  let totalScore = 0;
  let interestScore = 0;
  let abilityScore = 0;
  let thinkingCommitScore = 0;

  for (let i = 1; i <= rule.totalMax; i++) {
    const y = isYes(i) ? 1 : 0;
    totalScore += y;
    if (i >= rule.interestRange[0] && i <= rule.interestRange[1]) {
      interestScore += y;
    } else if (i >= rule.abilityRange[0] && i <= rule.abilityRange[1]) {
      abilityScore += y;
    } else {
      thinkingCommitScore += y;
    }
  }

  const thinkingCommitMax = Math.max(0, rule.totalMax - rule.interestMax - rule.abilityMax);
  const totalPct = rule.totalMax > 0 ? Number(((totalScore / rule.totalMax) * 100).toFixed(1)) : 0;
  const interestPct =
    rule.interestMax > 0 ? Number(((interestScore / rule.interestMax) * 100).toFixed(1)) : 0;
  const abilityPct =
    rule.abilityMax > 0 ? Number(((abilityScore / rule.abilityMax) * 100).toFixed(1)) : 0;
  const thinkingCommitPct =
    thinkingCommitMax > 0
      ? Number(((thinkingCommitScore / thinkingCommitMax) * 100).toFixed(1))
      : 0;

  const totalPassed = totalScore >= rule.totalPass;
  const interestPassed = interestScore >= rule.interestPass;
  const abilityPassed = abilityScore >= rule.abilityPass;

  let verdict: ObecSpecificVerdict = 'TYPICAL';
  let verdictLabelTh = 'พัฒนาการตามวัยทั่วไป';
  let verdictDetailTh =
    'คะแนนรวมยังไม่ถึงเกณฑ์ร้อยละ 50 สามารถจัดกิจกรรมเรียนรู้ตามปกติและสังเกตความสนใจอย่างต่อเนื่อง';

  if (totalPassed && interestPassed && abilityPassed) {
    verdict = 'CONFIRMED_TALENT';
    verdictLabelTh = 'มีแววความสามารถพิเศษด้านนี้ชัดเจน';
    verdictDetailTh =
      'ผ่านเกณฑ์ทั้ง 2 ข้อของ สพฐ. (คะแนนรวมทั้งฉบับ ≥ 50% และผ่านเกณฑ์ทั้งด้านความชอบและความสามารถเฉพาะด้าน ≥ 50%) ควรจัดแผนส่งเสริมศักยภาพเฉพาะทาง';
  } else if (totalPassed) {
    verdict = 'EMERGING_INTEREST';
    verdictLabelTh = 'มีความสนใจและความสามารถ (ควรส่งเสริมกระตุ้น)';
    verdictDetailTh =
      'ผ่านเกณฑ์คะแนนรวมทั้งฉบับ ≥ 50% (แต่ยังผ่านไม่ครบทั้งองค์ประกอบความชอบและความสามารถเฉพาะด้าน) หากได้รับการกระตุ้นส่งเสริมอย่างเหมาะสมมีโอกาสพัฒนาสู่ความสามารถพิเศษได้ในอนาคต';
  }

  return {
    levelBand,
    domainKey,
    totalScore,
    totalMax: rule.totalMax,
    totalPass: rule.totalPass,
    totalPct,
    totalPassed,
    interestScore,
    interestMax: rule.interestMax,
    interestPass: rule.interestPass,
    interestPct,
    interestPassed,
    abilityScore,
    abilityMax: rule.abilityMax,
    abilityPass: rule.abilityPass,
    abilityPct,
    abilityPassed,
    thinkingCommitScore,
    thinkingCommitMax,
    thinkingCommitPct,
    verdict,
    verdictLabelTh,
    verdictDetailTh,
  };
}

/**
 * ตรวจสอบความสอดคล้องระหว่างผลการประเมินของครูกับนักเรียน (หัวข้อ 3.1 หน้า 11 คู่มือ สพฐ.)
 * หากผลต่างของจำนวนข้อความการประเมินแต่ละด้านไม่เกินร้อยละ 10 (หรือไม่เกิน 2 ข้อความ) => สอดคล้องกัน
 */
export function computeTeacherStudentConsistency(
  levelBand: ObecTalentLevelBand,
  teacherAnswers: Record<string, boolean>,
  studentAnswers: Record<string, boolean>
) {
  const teacherScored = scoreObecPreliminary(levelBand, teacherAnswers);
  const studentScored = scoreObecPreliminary(levelBand, studentAnswers);

  const byDomain = OBEC_TALENT_DOMAINS.map((meta) => {
    const t = teacherScored.domains.find((d) => d.domainKey === meta.key)!;
    const s = studentScored.domains.find((d) => d.domainKey === meta.key)!;
    const diffItems = Math.abs(t.score - s.score);
    const diffPct = Number(Math.abs(t.pct - s.pct).toFixed(1));
    const isConsistent = diffItems <= 2 || diffPct <= 10;
    return {
      domainKey: meta.key,
      nameTh: meta.nameTh,
      shortTh: meta.shortTh,
      teacherScore: t.score,
      studentScore: s.score,
      maxScore: t.maxScore,
      teacherPct: t.pct,
      studentPct: s.pct,
      diffItems,
      diffPct,
      isConsistent,
    };
  });

  const consistentCount = byDomain.filter((x) => x.isConsistent).length;
  return {
    consistentCount,
    totalDomains: byDomain.length,
    overallConsistent: consistentCount >= 6,
    byDomain,
  };
}
