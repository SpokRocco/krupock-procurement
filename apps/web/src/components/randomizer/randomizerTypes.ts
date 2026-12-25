export interface PublicRosterStudent {
  id: string;
  student_number: number;
  student_code: string;
  prefix: string;
  first_name: string;
  last_name: string;
  full_name: string;
  grade_level: string;
  room_number: string;
  gender: 'M' | 'F' | string;
  level_group: 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY';
  photo_url: string;
}

export interface PublicRosterGradeSummary {
  grade_level: string;
  level_group: string;
  level_label_th: string;
  total: number;
  male: number;
  female: number;
}

export interface PublicRosterLevelGroup {
  key: 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY';
  labelTh: string;
  shortTh: string;
  grades: string[];
}

export interface PublicRandomizerSampleGroupDto {
  id: string;
  name: string;
  activity_tag: string;
  description: string;
  source_kind: 'DB_SUBSET' | 'CUSTOM' | 'MIXED';
  student_ids: string[];
  custom_items: Array<{ id: string; name: string; grade_level?: string }>;
  append_grade: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicRandomizerStudentsResponse {
  ok: boolean;
  school_name: string;
  affiliation: string;
  academic_year: string;
  semester: string;
  show_room_number: boolean;
  total_students: number;
  level_groups: PublicRosterLevelGroup[];
  grades: PublicRosterGradeSummary[];
  students: PublicRosterStudent[];
  gift_presets: string[];
  sample_groups?: PublicRandomizerSampleGroupDto[];
}

export interface RandomizerParticipant {
  id: string;
  name: string;
  displayLabel: string;
  gradeLevel?: string;
  studentNumber?: number;
  gender?: string;
  photoUrl?: string;
  source: 'DB' | 'CUSTOM';
}

export interface SampleGroupPreset {
  id: string;
  name: string;
  activityTag: string;
  description?: string;
  sourceKind: 'DB_SUBSET' | 'CUSTOM' | 'MIXED';
  studentIds: string[];
  customItems?: Array<{ id: string; name: string; gradeLevel?: string }>;
  appendGrade?: boolean;
  createdAt: string;
  updatedAt?: string;
  syncedToServer?: boolean;
}

export type ChristmasEffectPreset = 'FULL' | 'SNOW_ONLY' | 'LIGHTS_STARS';

export const ACTIVITY_TAG_PRESETS: ReadonlyArray<string> = [
  '🎄 กิจกรรมวันคริสต์มาส',
  '🎆 ฉลองปีใหม่ 2570',
  '🎁 จับสลากของขวัญ',
  '📚 ตอบคำถามในชั้นเรียน',
  '🎈 วันเด็กแห่งชาติ',
  '🏆 กีฬาสีโรงเรียน',
  '✨ กิจกรรมพิเศษอื่นๆ',
];

export interface CustomClassGroup {
  id: string;
  className: string;
  members: Array<{
    id: string;
    name: string;
    studentNumber?: number;
    checked: boolean;
  }>;
}

export type HolidaySceneId =
  | 'slot'
  | 'letter'
  | 'gifts'
  | 'wheel'
  | 'tree'
  | 'snowglobe'
  | 'box3d'
  | 'sleigh'
  | 'stockings'
  | 'bells'
  | 'snowman_elim'
  | 'fireworks'
  | 'lanterns'
  | 'angpao';

export type ClassroomVisualSceneId = 'class_wheel' | 'gacha' | 'cards' | 'duck_race';

export type AnyStageEngineId = HolidaySceneId | ClassroomVisualSceneId;

export interface SceneDefinition {
  id: AnyStageEngineId;
  emoji: string;
  labelTh: string;
  category: 'christmas' | 'newyear' | 'classroom';
  hintTh: string;
  stageIdleBadge: string;
  winnerHeadingTh: string;
  isNewYear?: boolean;
}

export type CustomParticleStyle = 'snow' | 'confetti' | 'stars' | 'hearts' | 'petals';

export interface CustomRandomizerTheme {
  id: string;
  nameTh: string;
  eventBannerTh: string;
  emoji: string;
  engine: 'slot' | 'wheel' | 'box3d' | 'cards' | 'gacha' | 'duck_race' | 'lanterns' | 'fireworks';
  gradientFrom: string;
  gradientVia: string;
  gradientTo: string;
  accentHex: string;
  particleStyle: CustomParticleStyle;
  defaultPrizeLabel?: string;
  createdAt: string;
}

export interface DrawHistoryEntry {
  id: string;
  sceneEmoji: string;
  sceneLabel: string;
  winnerName: string;
  gradeLevel?: string;
  photoUrl?: string;
  prizeLabel?: string;
  drawnAt: string;
}

export const HOLIDAY_SCENES: ReadonlyArray<SceneDefinition> = [
  // Christmas 11 Scenes
  {
    id: 'slot',
    emoji: '🎰',
    labelTh: 'สล็อตคริสต์มาส',
    category: 'christmas',
    hintTh:
      'โยกคันโยกลูกกวาด รูปสองข้างหยุดตรงกัน แล้วชื่อที่หยุดตรงกลางคือผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'สล็อตคริสต์มาส',
    winnerHeadingTh: '🎰 สล็อตคริสต์มาสหยุดที่',
  },
  {
    id: 'letter',
    emoji: '💌',
    labelTh: 'จดหมายจากซานต้า',
    category: 'christmas',
    hintTh:
      'ซานต้าขี่รถเลื่อนกวางเรนเดียร์มาส่งจดหมายที่โรงเรียนบ้านหาดเค็ด เปิดซองดูว่าเป็นชื่อใคร · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'ซานต้าพร้อมส่งจดหมาย',
    winnerHeadingTh: '💌 จดหมายจากซานต้าส่งถึง',
  },
  {
    id: 'gifts',
    emoji: '🎅',
    labelTh: 'ซานต้าแจกของขวัญ',
    category: 'christmas',
    hintTh:
      'ซานต้าโปรยละอองดาวใส่กล่องของขวัญ กล่องที่เปิดออกคือผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'ซานต้าพร้อมแจกของขวัญแล้ว',
    winnerHeadingTh: '🎅 ซานต้ามอบของขวัญให้',
  },
  {
    id: 'wheel',
    emoji: '🎡',
    labelTh: 'วงล้อซานต้า',
    category: 'christmas',
    hintTh:
      'วงล้อลูกกวาดคริสต์มาสพร้อมไฟประดับ ดาวบนยอดชี้ผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'วงล้อซานต้า',
    winnerHeadingTh: '🎡 วงล้อซานต้าหยุดที่',
  },
  {
    id: 'tree',
    emoji: '🎄',
    labelTh: 'ต้นคริสต์มาส',
    category: 'christmas',
    hintTh:
      'ไฟวิ่งไล่ทั่วต้นคริสต์มาสโรงเรียนบ้านหาดเค็ด ลูกบอลที่สว่างลูกสุดท้ายคือผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'รายชื่อแขวนอยู่บนต้นแล้ว',
    winnerHeadingTh: '🎄 ลูกบอลไฟคริสต์มาสส่องที่',
  },
  {
    id: 'snowglobe',
    emoji: '⛄',
    labelTh: 'ลูกแก้วหิมะ',
    category: 'christmas',
    hintTh:
      'เขย่าลูกแก้วหิมะ รอหิมะจาง แล้วอ่านชื่อบนป้ายของตุ๊กตาหิมะ · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'กดเริ่มเพื่อเขย่าลูกแก้วหิมะ',
    winnerHeadingTh: '⛄ ตุ๊กตาหิมะชูป้ายชื่อ',
  },
  {
    id: 'box3d',
    emoji: '🎁',
    labelTh: 'จับสลากกล่อง 3D',
    category: 'christmas',
    hintTh:
      'เขย่ากล่องของขวัญ 3 มิติ แล้วดึงสลากชื่อผู้โชคดีขึ้นมาคลี่เปิดท่ามกลางหิมะตก · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'กดเริ่มเพื่อจับสลาก 3D',
    winnerHeadingTh: '🎁 สลากจากกล่อง 3D ได้แก่',
  },
  {
    id: 'sleigh',
    emoji: '🦌',
    labelTh: 'แข่งรถเลื่อนซานต้า',
    category: 'christmas',
    hintTh:
      'กวางเรนเดียร์ลากรถเลื่อนแข่งเข้าเส้นชัยใต้แสงจันทร์ · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'รถเลื่อนเข้าแถวพร้อมแข่ง',
    winnerHeadingTh: '🦌 รถเลื่อนเข้าเส้นชัยอันดับ 1',
  },
  {
    id: 'stockings',
    emoji: '🧦',
    labelTh: 'ถุงเท้าคริสต์มาส',
    category: 'christmas',
    hintTh:
      'ถุงเท้าถักแขวนหน้าเตาผิง ลุ้นว่าใบไหนมีชื่อผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'ถุงเท้าแขวนรอซานต้าแล้ว',
    winnerHeadingTh: '🧦 ถุงเท้าคริสต์มาสใบโชคดีคือ',
  },
  {
    id: 'bells',
    emoji: '🔔',
    labelTh: 'ระฆังจิงเกิลเบลล์',
    category: 'christmas',
    hintTh:
      'ระฆังทองแกว่งส่งเสียงกังวาน หยุดที่ใบไหนคนนั้นถูกเลือก · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'ระฆังพร้อมส่งเสียงแล้ว',
    winnerHeadingTh: '🔔 ระฆังจิงเกิลเบลล์กังวานที่',
  },
  {
    id: 'snowman_elim',
    emoji: '☃️',
    labelTh: 'ตุ๊กตาหิมะตัวสุดท้าย',
    category: 'christmas',
    hintTh:
      'ตุ๊กตาหิมะจะละลายหายไปทีละตัว คนสุดท้ายที่ยืนอยู่คือผู้ชนะ · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'ตุ๊กตาหิมะใครจะอยู่ถึงคนสุดท้าย',
    winnerHeadingTh: '☃️ ตุ๊กตาหิมะผู้รอดชีวิตคนสุดท้าย',
  },
  // New Year 2570 — 3 Scenes
  {
    id: 'fireworks',
    emoji: '🎆',
    labelTh: 'พลุปีใหม่ 2570',
    category: 'newyear',
    isNewYear: true,
    hintTh:
      'นับถอยหลังพร้อมกัน แล้วรอดูพลุลูกสุดท้ายเขียนชื่อบนท้องฟ้าบ้านหาดเค็ด · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'พร้อมฉลองปีใหม่ 2570 หรือยัง',
    winnerHeadingTh: '🎆 พลุปีใหม่ 2570 จุดชื่อ',
  },
  {
    id: 'lanterns',
    emoji: '🏮',
    labelTh: 'โคมลอยขอพร',
    category: 'newyear',
    isNewYear: true,
    hintTh:
      'โคมลอยล้านนาทุกดวงมีชื่อ ดวงที่ลอยเข้ามาหาเราคือผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'โคมทุกดวงพร้อมลอยแล้ว',
    winnerHeadingTh: '🏮 โคมลอยขอพรส่องสว่างที่',
  },
  {
    id: 'angpao',
    emoji: '🧧',
    labelTh: 'ซองนำโชคปีใหม่',
    category: 'newyear',
    isNewYear: true,
    hintTh:
      'ซองสีแดงทองนำโชค สุ่มเปิดรับชื่อผู้โชคดีรับปีใหม่ 2570 · แตะที่ภาพหรือกด Space เพื่อเริ่ม',
    stageIdleBadge: 'ซองนำโชครับปีใหม่ 2570',
    winnerHeadingTh: '🧧 ซองนำโชคปีใหม่เปิดพบชื่อ',
  },
];

export const CLASSROOM_VISUAL_SCENES: ReadonlyArray<SceneDefinition> = [
  {
    id: 'class_wheel',
    emoji: '🎡',
    labelTh: 'วงล้อห้องเรียนสีสัน',
    category: 'classroom',
    hintTh:
      'วงล้อสุ่มรายชื่อสีสันสดใสสำหรับเรียกตอบคำถามและกิจกรรมในชั้นเรียน · แตะที่ภาพหรือกด Space เพื่อหมุน',
    stageIdleBadge: 'วงล้อห้องเรียนหาดเค็ด',
    winnerHeadingTh: '🎡 วงล้อห้องเรียนหยุดที่',
  },
  {
    id: 'gacha',
    emoji: '🥚',
    labelTh: 'ตู้กาชาปองหาดเค็ด',
    category: 'classroom',
    hintTh:
      'หมุนคันโยกตู้กาชาปอง ลุ้นลูกบอลแคปซูลเด้งเปิดชื่อผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อหมุน',
    stageIdleBadge: 'ตู้กาชาปองพร้อมหมุน',
    winnerHeadingTh: '🥚 แคปซูลกาชาปองเปิดพบ',
  },
  {
    id: 'cards',
    emoji: '🃏',
    labelTh: 'เปิดการ์ดปริศนา',
    category: 'classroom',
    hintTh:
      'สับการ์ดปริศนาแล้วพลิกเปิดการ์ดทองเพื่อเผยชื่อผู้โชคดี · แตะที่ภาพหรือกด Space เพื่อสุ่ม',
    stageIdleBadge: 'การ์ดปริศนาพร้อมสับ',
    winnerHeadingTh: '🃏 การ์ดปริศนาพลิกเปิดชื่อ',
  },
  {
    id: 'duck_race',
    emoji: '🦆',
    labelTh: 'แข่งเป็ดน้อยเข้าเส้นชัย',
    category: 'classroom',
    hintTh:
      'ฝูงเป็ดน้อยว่ายน้ำแข่งกันเข้าเส้นชัย เป็ดตัวที่เข้าเส้นชัยก่อนคือผู้ชนะ · แตะที่ภาพหรือกด Space เพื่อปล่อยตัว',
    stageIdleBadge: 'เป็ดน้อยพร้อมออกตัวแล้ว',
    winnerHeadingTh: '🦆 เป็ดน้อยแชมป์เข้าเส้นชัยคือ',
  },
];

export const DEFAULT_BAN_HADKET_GIFTS: string[] = [
  'ตุ๊กตาหมีคริสต์มาสบ้านหาดเค็ด',
  'ชุดเครื่องเขียนพรีเมียม สพฐ.',
  'กระติกน้ำเก็บความเย็นสุดน่ารัก',
  'กล่องขนมช็อกโกแลตซานต้า',
  'คูปองรางวัลพิเศษจากผู้อำนวยการ',
  'สมุดโน้ตปีใหม่ 2570',
  'หมวกซานต้าคริสต์มาส',
  'แก้วน้ำลายเกล็ดหิมะ',
  'ชุดสีไม้ระบายสี 24 สี',
  'อุปกรณ์กีฬาหรรษา',
];

export const CUSTOM_THEME_PRESET_STARTERS: ReadonlyArray<
  Omit<CustomRandomizerTheme, 'id' | 'createdAt'>
> = [
  {
    nameTh: 'วันเด็กแห่งชาติบ้านหาดเค็ด',
    eventBannerTh: '🎈 สุขสันต์วันเด็กแห่งชาติ · โรงเรียนบ้านหาดเค็ด',
    emoji: '🎈',
    engine: 'gacha',
    gradientFrom: '#0ea5e9',
    gradientVia: '#6366f1',
    gradientTo: '#ec4899',
    accentHex: '#facc15',
    particleStyle: 'confetti',
    defaultPrizeLabel: 'ของขวัญวันเด็กแห่งชาติ',
  },
  {
    nameTh: 'กีฬาสี & จับสลากของรางวัล',
    eventBannerTh: '🏆 กีฬาสีโรงเรียนบ้านหาดเค็ด · ลุ้นรางวัลใหญ่',
    emoji: '🏆',
    engine: 'wheel',
    gradientFrom: '#f97316',
    gradientVia: '#ef4444',
    gradientTo: '#991b1b',
    accentHex: '#fde047',
    particleStyle: 'stars',
    defaultPrizeLabel: 'รางวัลพิเศษกีฬาสี',
  },
  {
    nameTh: 'วันสงกรานต์ & สืบสานล้านนา',
    eventBannerTh: '🌸 สืบสานประเพณีล้านนา · โรงเรียนบ้านหาดเค็ด จ.น่าน',
    emoji: '🌸',
    engine: 'lanterns',
    gradientFrom: '#db2777',
    gradientVia: '#9333ea',
    gradientTo: '#4c1d95',
    accentHex: '#fbcfe8',
    particleStyle: 'petals',
    defaultPrizeLabel: 'ของที่ระลึกวันสงกรานต์',
  },
];
