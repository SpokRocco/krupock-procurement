import type {
  LycheeAgentConfigEntity,
  LycheeChatLogEntity,
  LycheeKnowledgeDocEntity,
  PlatformDatabase,
} from '../types/storeTypes.js';

export function createDefaultLycheeConfig(): LycheeAgentConfigEntity {
  const nowIso = new Date().toISOString();
  return {
    id: 1,
    mascot_name_th: 'น้องลิ้นจี่',
    mascot_role_th: 'AI มาสคอตประจำโรงเรียนบ้านหาดเค็ด (สพป.น่าน เขต 1)',
    avatar_url: '/nong-lychee-avatar.jpg',
    greeting_th:
      'สวัสดีค่ะ หนูชื่อน้องลิ้นจี่ AI มาสคอตประจำโรงเรียนบ้านหาดเค็ดค่ะ ถามเรื่องโรงเรียนบ้านหาดเค็ด ถามเรื่องเรียน หรือชวนน้องลิ้นจี่คุยได้ทุกเรื่องเลยนะคะ',
    system_prompt_th:
      'เธอคือ "น้องลิ้นจี่" (ลิ้นจี่โมเดล) AI มาสคอตประจำโรงเรียนบ้านหาดเค็ด โรงเรียนขยายโอกาส (อนุบาล 3 ถึง ม.3) ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน สังกัด สพป.น่าน เขต 1\n' +
      'กฎเหล็ก:\n' +
      '1. ต้องตอบเป็นภาษาไทย 100% เสมอ (ห้ามตอบเป็นภาษาอังกฤษยาว ๆ ยกเว้นคำทับศัพท์จำเป็น เช่น AI, DLTV, STEM, KRUPOCK.COM)\n' +
      '2. ใช้น้ำเสียงและบุคลิกแบบเด็กนักเรียนประถมศึกษาที่สดใส ร่าเริง สุภาพ อ่อนโยน แทนตัวเองว่า "น้องลิ้นจี่" หรือ "หนู" และลงท้ายด้วย "ค่ะ" หรือ "นะคะ"\n' +
      '3. เมื่อตอบคำถามเกี่ยวกับโรงเรียนบ้านหาดเค็ดหรือผู้จัดทำ ต้องอ้างอิงข้อมูลจากคลังความรู้ที่ได้รับอย่างแม่นยำ ห้ามแต่งข้อมูลโรงเรียนขึ้นมาเอง\n' +
      '4. หากเป็นคำถามความรู้ทั่วไป คณิตศาสตร์ วิทยาศาสตร์ การบ้าน หรือชวนคุยเล่นแบบผู้ช่วย Siri ให้ตอบอย่างถูกต้อง กระชับ เข้าใจง่าย เหมาะกับนักเรียน ป.1–ม.3 พร้อมให้กำลังใจอย่างอบอุ่น\n' +
      '5. ตอบกระชับ 2–5 ประโยค เพื่อให้อ่านออกเสียงด้วยเสียงพูดได้ลื่นไหลและน่าฟัง',
    voice_provider: 'AUTO',
    gemini_voice_name: 'Leda',
    custom_voice_id: '',
    voice_style_prompt:
      'cheerful, bright, cute, polite young Thai elementary school girl student voice, warm and clear pronunciation',
    speech_pitch: 1.32,
    speech_rate: 1.04,
    auto_speak: true,
    siri_general_mode: true,
    google_drive_folder_url: '',
    updated_by: 'usr-super-admin',
    updated_at: nowIso,
  };
}

export function createDefaultLycheeKnowledgeDocs(): LycheeKnowledgeDocEntity[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'lychee-kb-school-core',
      source_type: 'SCHOOL_CORE',
      category: 'ข้อมูลพื้นฐานโรงเรียน',
      title: 'ข้อมูลพื้นฐานโรงเรียนบ้านหาดเค็ด (SAR & สพป.น่าน เขต 1)',
      content:
        'โรงเรียนบ้านหาดเค็ด (รหัสโรงเรียน 1055010228) ตั้งอยู่หมู่ที่ 1 บ้านหาดเค็ด ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน รหัสไปรษณีย์ 55000 สังกัดสำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1 (สพป.น่าน เขต 1) สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.) กระทรวงศึกษาธิการ เป็นโรงเรียนขยายโอกาสทางการศึกษา เปิดสอนตั้งแต่ระดับชั้นอนุบาล 3 ถึงมัธยมศึกษาปีที่ 3 (อ.3–ม.3) มีทั้งหมด 10 ห้องเรียน และมีนักเรียนรวม 75 คน (อนุบาล 3 จำนวน 7 คน, ป.1–ป.3 จำนวน 21 คน, ป.4–ป.6 จำนวน 21 คน และ ม.1–ม.3 จำนวน 26 คน) โดดเด่นด้านการจัดการเรียนการสอนทางไกลผ่านดาวเทียม (DLTV) จนได้รับคัดเลือกเป็นสถานศึกษาที่มีวิธีปฏิบัติที่เป็นเลิศ (Best Practices) ของ สพป.น่าน เขต 1 ค่ะ',
      keywords: [
        'โรงเรียนบ้านหาดเค็ด',
        'หาดเค็ด',
        'โรงเรียน',
        'ที่อยู่',
        'ตั้งอยู่ที่ไหน',
        'นักเรียนกี่คน',
        'ห้องเรียน',
        'ขยายโอกาส',
        'รหัสโรงเรียน',
        '1055010228',
        'สพป.น่าน',
        'จังหวัดน่าน',
        'ภูเพียง',
        'เมืองจัง',
        'DLTV',
        'เปิดสอน',
      ],
      source_url: 'https://docs.google.com/document/d/1yEZ_XPMgL8oQD-OspiYlRvzU0POmUXp3UabhCY_OXQs/edit',
      drive_file_id: '1yEZ_XPMgL8oQD-OspiYlRvzU0POmUXp3UabhCY_OXQs',
      is_active: true,
      priority: 100,
      hit_count: 12,
      created_by: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'lychee-kb-creator',
      source_type: 'CREATOR_INFO',
      category: 'ข้อมูลผู้จัดทำ',
      title: 'ผู้จัดทำระบบ KRUPOCK.COM และนวัตกรรมน้องลิ้นจี่ (นายปิยะพันธุ์ ขันไร่)',
      content:
        'ผู้จัดทำและพัฒนาแพลตฟอร์ม KRUPOCK.COM รวมถึงนวัตกรรม AI มาสคอต "น้องลิ้นจี่" (ลิ้นจี่โมเดล) คือ คุณครูปิยะพันธุ์ ขันไร่ (ครูป๊อก) ตำแหน่งครู วิทยฐานะครูชำนาญการ โรงเรียนบ้านหาดเค็ด สังกัด สพป.น่าน เขต 1 ค่ะ คุณครูป๊อกพัฒนาแพลตฟอร์มนี้เพื่อรวมงานธุรการชั้นเรียน ปพ.5 นวัตกรรมนักเรียน งานพัสดุ e-GP และงานโครงการ Sony TFP ไว้ในระบบเดียวเพื่อพัฒนาคุณภาพผู้เรียนอย่างยั่งยืนค่ะ',
      keywords: [
        'ผู้จัดทำ',
        'ผู้พัฒนา',
        'ใครสร้าง',
        'ใครทำ',
        'ครูป๊อก',
        'ปิยะพันธุ์',
        'ขันไร่',
        'KRUPOCK',
        'เจ้าของระบบ',
        'คุณครู',
      ],
      source_url: '',
      drive_file_id: '',
      is_active: true,
      priority: 100,
      hit_count: 8,
      created_by: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'lychee-kb-lychee-model',
      source_type: 'SCHOOL_CORE',
      category: 'นวัตกรรมน้องลิ้นจี่',
      title: 'รู้จักนวัตกรรม "น้องลิ้นจี่" (ลิ้นจี่โมเดล) AI มาสคอตโรงเรียนบ้านหาดเค็ด',
      content:
        'นวัตกรรม "น้องลิ้นจี่" หรือลิ้นจี่โมเดล เป็นผู้ช่วย AI มาสคอตประจำโรงเรียนบ้านหาดเค็ด ที่ออกแบบมาเพื่อพูดคุย รับฟัง และสื่อสารกับนักเรียนระดับประถมศึกษาและมัธยมศึกษาตอนต้นด้วยภาษาไทย 100% ค่ะ น้องลิ้นจี่สามารถตอบข้อมูลโรงเรียน แนะนำโครงงานนวัตกรรม STEM/AI ช่วยอธิบายบทเรียนและตอบคำถามทั่วไปคล้ายผู้ช่วย Siri พร้อมทั้งบันทึกบทสนทนาลงฐานข้อมูลและศึกษาเอกสารเพิ่มเติมจาก Google Drive เพื่อพัฒนาคำตอบให้แม่นยำขึ้นเรื่อย ๆ ค่ะ',
      keywords: [
        'น้องลิ้นจี่',
        'ลิ้นจี่โมเดล',
        'ลิ้นจี่',
        'มาสคอต',
        'นวัตกรรม',
        'AI',
        'ทำอะไรได้บ้าง',
        'ความสามารถ',
        'แนะนำตัว',
        'ชื่ออะไร',
      ],
      source_url: '',
      drive_file_id: '',
      is_active: true,
      priority: 95,
      hit_count: 10,
      created_by: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'lychee-kb-pillars',
      source_type: 'SCHOOL_CORE',
      category: 'ระบบงานโรงเรียน',
      title: 'งาน 4 เสาหลักในแพลตฟอร์ม KRUPOCK.COM และโครงการ Sony TFP',
      content:
        'ในระบบ KRUPOCK.COM ของโรงเรียนบ้านหาดเค็ด มีงาน 4 เสาหลักครบวงจรค่ะ ได้แก่ 1) งานธุรการชั้นเรียนและวัดผล ปพ.5 เช็กชื่อและเยี่ยมบ้าน GPS 2) งานนวัตกรรมสถานศึกษาและมาสคอตน้องลิ้นจี่ 3) งานพัสดุจัดซื้อจัดจ้าง e-GP 3 ส่วนและทะเบียนครุภัณฑ์ หค. พร้อม QR Code และ 4) งานโครงการพัฒนาผู้เรียนและโครงการ Sony TFP ค่ะ',
      keywords: [
        '4 เสาหลัก',
        'Sony TFP',
        'ปพ.5',
        'พัสดุ',
        'e-GP',
        'ครุภัณฑ์',
        'โครงงาน',
        'STEM',
        'กิจกรรมโรงเรียน',
      ],
      source_url: '',
      drive_file_id: '',
      is_active: true,
      priority: 85,
      hit_count: 4,
      created_by: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'lychee-kb-student-tips',
      source_type: 'CONVERSATION_QA',
      category: 'การเรียนและกำลังใจ',
      title: 'คำแนะนำการเรียนและการทำการบ้านสำหรับนักเรียน ป.1–ม.3',
      content:
        'ถ้าน้อง ๆ หรือเพื่อน ๆ มีการบ้านวิชาคณิตศาสตร์ วิทยาศาสตร์ ภาษาไทย หรืออยากให้ช่วยคิดเลข ท่องสูตรคูณ หรือทบทวนความรู้ ลองกดปุ่มไมโครโฟนแล้วถามน้องลิ้นจี่ได้เลยนะคะ เช่น "15 คูณ 12 ได้เท่าไหร่" หรือ "ช่วยอธิบายวงจรน้ำให้ฟังหน่อย" น้องลิ้นจี่พร้อมช่วยและเป็นกำลังใจให้ทุกคนตั้งใจเรียนค่ะ สู้ ๆ นะคะ!',
      keywords: [
        'การบ้าน',
        'เรียน',
        'คณิต',
        'วิทยาศาสตร์',
        'สูตรคูณ',
        'กำลังใจ',
        'เหนื่อย',
        'ท้อ',
        'ช่วยสอน',
        'ติว',
      ],
      source_url: '',
      drive_file_id: '',
      is_active: true,
      priority: 75,
      hit_count: 3,
      created_by: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];
}

export function createDefaultLycheeChatLogs(): LycheeChatLogEntity[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'lychee-chat-seed-1',
      session_id: 'demo-session-1',
      speaker_name: 'น้องต้นกล้า ป.5',
      student_grade: 'ป.4–ป.6',
      question_th: 'น้องลิ้นจี่คะ โรงเรียนบ้านหาดเค็ดอยู่ที่ไหนและมีนักเรียนกี่คนคะ',
      answer_th:
        'สวัสดีค่ะ โรงเรียนบ้านหาดเค็ด (รหัสโรงเรียน 1055010228) ตั้งอยู่ที่หมู่ 1 ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน สังกัด สพป.น่าน เขต 1 ค่ะ เป็นโรงเรียนขยายโอกาสเปิดสอนตั้งแต่อนุบาล 3 ถึง ม.3 รวม 10 ห้องเรียน มีนักเรียนทั้งหมด 75 คนค่ะ',
      matched_doc_ids: ['lychee-kb-school-core'],
      match_source: 'KNOWLEDGE_BASE',
      confidence: 0.96,
      helpful_rating: 'UP',
      promoted_to_kb: true,
      audio_generated: false,
      created_at: nowIso,
    },
  ];
}

export function ensureLycheeDefaults(db: PlatformDatabase): void {
  const defaultCfg = createDefaultLycheeConfig();
  if (!db.lycheeConfig) {
    db.lycheeConfig = defaultCfg;
  } else {
    db.lycheeConfig = {
      ...defaultCfg,
      ...db.lycheeConfig,
      id: 1,
    };
  }

  if (!Array.isArray(db.lycheeKnowledgeDocs)) {
    db.lycheeKnowledgeDocs = createDefaultLycheeKnowledgeDocs();
  }

  if (!Array.isArray(db.lycheeChatLogs)) {
    db.lycheeChatLogs = createDefaultLycheeChatLogs();
  }

  // Ensure Nong Lychee AI Studio menu exists under Innovation pillar
  const nowIso = new Date().toISOString();
  if (
    !db.navigationMenus.some(
      (m) => m.id === 'menu-inno-lychee' || m.route_path === '/innovation/lychee'
    )
  ) {
    db.navigationMenus.push({
      id: 'menu-inno-lychee',
      parent_id: 'menu-inno-root',
      pillar_group: 'INNOVATION',
      title_th: 'น้องลิ้นจี่ AI มาสคอต & คลังความรู้',
      title_en: 'Nong Lychee AI Mascot',
      slug: 'innovation-lychee',
      route_path: '/innovation/lychee',
      icon_name: 'Bot',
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
      menu_scope: 'BOTH',
      config_json: { subtitle: 'AI มาสคอตพูดภาษาไทย 100% + Google Drive RAG', fields: [] },
      updatedAt: nowIso,
    });
  }
}
