import type {
  PlatformDatabase,
  SchoolGisCenterConfig,
  StudentHomeVisitGisEntity,
} from '../types/storeTypes.js';

export interface ServiceVillageZone {
  moo_no: string;
  village_name: string;
  short_label: string;
  center_lat: number;
  center_lng: number;
  spread_lat: number;
  spread_lng: number;
  color: string;
  direction_label: string;
}

export const AUTHENTIC_HADKET_SCHOOL_DB = {
  school_name: 'โรงเรียนบ้านหาดเค็ด',
  school_code_obec: '1055250417',
  school_code_smis: '55010228',
  affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
  address: '207 หมู่ที่ 1 บ้านหาดเค็ด ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน 55000',
  subdistrict: 'เมืองจัง',
  district: 'ภูเพียง',
  province: 'น่าน',
  postal_code: '55000',
  latitude: 18.888579,
  longitude: 100.824166,
} as const;

/**
 * Default GIS Center — โรงเรียนบ้านหาดเค็ด (พิกัดจริง Google Maps / สพฐ. 1055250417)
 * 207 หมู่ที่ 1 บ้านหาดเค็ด ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน 55000
 */
export const DEFAULT_SCHOOL_GIS_CENTER: SchoolGisCenterConfig = {
  school_name: AUTHENTIC_HADKET_SCHOOL_DB.school_name,
  address: AUTHENTIC_HADKET_SCHOOL_DB.address,
  subdistrict: AUTHENTIC_HADKET_SCHOOL_DB.subdistrict,
  district: AUTHENTIC_HADKET_SCHOOL_DB.district,
  province: AUTHENTIC_HADKET_SCHOOL_DB.province,
  postal_code: AUTHENTIC_HADKET_SCHOOL_DB.postal_code,
  latitude: AUTHENTIC_HADKET_SCHOOL_DB.latitude,
  longitude: AUTHENTIC_HADKET_SCHOOL_DB.longitude,
  default_cluster_radius_km: 0.65,
  updated_at: '2026-12-08T08:00:00.000Z',
};

/**
 * 5 Authentic Service-Area Village Zones in ต.เมืองจัง อ.ภูเพียง จ.น่าน
 * Centered on real GPS of โรงเรียนบ้านหาดเค็ด (18.888579, 100.824166)
 * Matched directly to the real student addresses in masterDirectoryDefaults (หมู่ที่ 1, 3, 4, 7, 9).
 */
export const SERVICE_VILLAGE_ZONES: ServiceVillageZone[] = [
  {
    moo_no: '1',
    village_name: 'บ้านหาดเค็ด (หมู่ที่ 1 ต.เมืองจัง)',
    short_label: 'หมู่ 1 บ้านหาดเค็ด',
    center_lat: 18.8888,
    center_lng: 100.8245,
    spread_lat: 0.0030,
    spread_lng: 0.0034,
    color: '#10b981', // Emerald
    direction_label: 'รอบโรงเรียนบ้านหาดเค็ด (ศูนย์กลาง)',
  },
  {
    moo_no: '3',
    village_name: 'บ้านหาดผาขน (หมู่ที่ 3 ต.เมืองจัง)',
    short_label: 'หมู่ 3 บ้านหาดผาขน',
    center_lat: 18.8815,
    center_lng: 100.8185,
    spread_lat: 0.0032,
    spread_lng: 0.0036,
    color: '#0ea5e9', // Sky
    direction_label: 'ทิศตะวันตกเฉียงใต้ (~1.0 กม.)',
  },
  {
    moo_no: '4',
    village_name: 'บ้านเมืองหลวง (หมู่ที่ 4 ต.เมืองจัง)',
    short_label: 'หมู่ 4 บ้านเมืองหลวง',
    center_lat: 18.8962,
    center_lng: 100.8178,
    spread_lat: 0.0032,
    spread_lng: 0.0035,
    color: '#8b5cf6', // Violet
    direction_label: 'ทิศตะวันตกเฉียงเหนือ (~1.1 กม.)',
  },
  {
    moo_no: '7',
    village_name: 'บ้านสบยาว (หมู่ที่ 7 ต.เมืองจัง)',
    short_label: 'หมู่ 7 บ้านสบยาว',
    center_lat: 18.8832,
    center_lng: 100.8365,
    spread_lat: 0.0034,
    spread_lng: 0.0037,
    color: '#f59e0b', // Amber
    direction_label: 'ทิศตะวันออกเฉียงใต้ (~1.4 กม.)',
  },
  {
    moo_no: '9',
    village_name: 'บ้านใหม่สามัคคี (หมู่ที่ 9 ต.เมืองจัง)',
    short_label: 'หมู่ 9 บ้านใหม่สามัคคี',
    center_lat: 18.8975,
    center_lng: 100.8352,
    spread_lat: 0.0035,
    spread_lng: 0.0038,
    color: '#ec4899', // Pink
    direction_label: 'ทิศตะวันออกเฉียงเหนือ (~1.5 กม.)',
  },
];

export const VILLAGE_ZONE_MAP = new Map<string, ServiceVillageZone>(
  SERVICE_VILLAGE_ZONES.map((z) => [z.moo_no, z])
);

/** Deterministic hash string -> unsigned 32-bit int */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Extract Thai village number (`หมู่ที่ X` or `หมู่ X` or `ม.X`) from address string */
export function extractMooFromAddress(address?: string): string | null {
  if (!address) return null;
  const m = address.match(/(?:หมู่ที่|หมู่|ม\.)\s*(\d{1,2})/);
  return m ? String(Number(m[1])) : null;
}

/** Generate clean deterministic non-overlapping coordinate within a village zone (golden-angle spiral) */
function computeSeededCoord(
  zone: ServiceVillageZone,
  slotIndex: number,
  seedKey: string
): { lat: number; lng: number } {
  const h = hashString(seedKey);
  const goldenAngle = 2.399963229728653; // ~137.508 deg
  const angle = slotIndex * goldenAngle + ((h % 360) * Math.PI) / 1800;
  // Minimum radius so pins don't collapse right on school marker or each other
  const normR = Math.min(1, 0.24 + Math.sqrt((slotIndex + 1) / 22) * 0.78);
  const jitterLat = (((h >> 8) % 100) / 100 - 0.5) * 0.0005;
  const jitterLng = (((h >> 16) % 100) / 100 - 0.5) * 0.0005;

  const lat = Number((zone.center_lat + Math.sin(angle) * zone.spread_lat * normR + jitterLat).toFixed(6));
  const lng = Number((zone.center_lng + Math.cos(angle) * zone.spread_lng * normR + jitterLng).toFixed(6));
  return { lat, lng };
}

/**
 * Weighted distribution across the 5 service-area villages for students whose
 * addresses are not yet filled in the master directory (heaviest in หมู่ 1 & หมู่ 9).
 */
const WEIGHTED_MOO_POOL = ['1', '1', '1', '9', '9', '3', '3', '4', '4', '7'];

const TRAVEL_MODES = ['เดินเท้า', 'รถจักรยานยนต์ผู้ปกครอง', 'รถจักรยาน', 'รถรับ-ส่งนักเรียน', 'รถยนต์ผู้ปกครอง'];
const LIVING_WITH_OPTS = ['บิดาและมารดา', 'บิดาและมารดา', 'ปู่ย่า/ตายาย', 'มารดา', 'ญาติ/ผู้ปกครอง'];
const HOUSING_OPTS = ['บ้านปูนชั้นเดียว', 'บ้านไม้ยกพื้นสูง', 'บ้านครึ่งปูนครึ่งไม้', 'บ้านปูนสองชั้น'];

export function ensureHomeVisitGisDefaults(db: PlatformDatabase): void {
  // Normalize placeholder OBEC school code to authentic โรงเรียนบ้านหาดเค็ด (1055250417)
  if (db.settings && (!db.settings.schoolCode || db.settings.schoolCode === '1055010042')) {
    db.settings.schoolCode = AUTHENTIC_HADKET_SCHOOL_DB.school_code_obec;
  }

  const isLegacyPlaceholderCenter =
    !db.schoolGisCenter ||
    (Math.abs(db.schoolGisCenter.latitude - 18.8214) < 0.004 &&
      Math.abs(db.schoolGisCenter.longitude - 100.8352) < 0.004);

  if (isLegacyPlaceholderCenter) {
    db.schoolGisCenter = {
      ...DEFAULT_SCHOOL_GIS_CENTER,
      school_name: db.settings?.schoolName || DEFAULT_SCHOOL_GIS_CENTER.school_name,
      address: db.settings?.address || DEFAULT_SCHOOL_GIS_CENTER.address,
      updated_at: new Date().toISOString(),
    };
  }

  if (!Array.isArray(db.studentHomeVisitGis)) {
    db.studentHomeVisitGis = [];
  }

  const activeStudents = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && s.grade_level !== 'อ.2'
  );

  // Purge records for deprecated อ.2 or removed mock students if any
  const activeIdSet = new Set(activeStudents.map((s) => s.id));
  db.studentHomeVisitGis = db.studentHomeVisitGis.filter((r) => activeIdSet.has(r.student_id));

  // Re-anchor legacy placeholder-zone non-verified pins (~18.80-18.85) to authentic ต.เมืองจัง zones around 18.888579, 100.824166
  const reanchorCounters: Record<string, number> = {};
  const studentById = new Map(activeStudents.map((s) => [s.id, s]));
  for (const r of db.studentHomeVisitGis) {
    const zone = VILLAGE_ZONE_MAP.get(r.moo_no) || SERVICE_VILLAGE_ZONES[0];
    const inOldPlaceholderBand = r.latitude < 18.855 && r.latitude > 18.79;
    if (r.coordinate_source !== 'VERIFIED_GPS' && inOldPlaceholderBand) {
      const st = studentById.get(r.student_id);
      const slotIdx = reanchorCounters[zone.moo_no] || 0;
      reanchorCounters[zone.moo_no] = slotIdx + 1;
      const { lat, lng } = computeSeededCoord(zone, slotIdx, `${st?.student_code || ''}-${r.student_id}`);
      r.latitude = lat;
      r.longitude = lng;
      r.village_name = zone.village_name;
      r.google_maps_url = `https://www.google.com/maps?q=${lat},${lng}`;
      r.updated_at = new Date().toISOString();
    } else if (zone && r.village_name.startsWith('หมู่ที่ ')) {
      r.village_name = zone.village_name;
    }
  }

  const existingMap = new Map<string, StudentHomeVisitGisEntity>(
    db.studentHomeVisitGis.map((r) => [r.student_id, r])
  );

  // Track count per moo_no so spiral spreads evenly without overlap
  const mooCounters: Record<string, number> = {};
  for (const r of db.studentHomeVisitGis) {
    mooCounters[r.moo_no] = (mooCounters[r.moo_no] || 0) + 1;
  }

  // Group siblings sharing the same last name in the same village zone (realistic!)
  const lastNameMoo = new Map<string, string>();
  for (const s of activeStudents) {
    const parsedMoo = extractMooFromAddress(s.address);
    if (parsedMoo && s.last_name?.trim()) {
      lastNameMoo.set(s.last_name.trim(), parsedMoo);
    }
  }

  const nowIso = '2026-12-01T08:00:00.000Z';

  for (const st of activeStudents) {
    if (existingMap.has(st.id)) continue;

    const h = hashString(`${st.id}:${st.student_code}`);
    const parsedMoo = extractMooFromAddress(st.address);
    const siblingMoo = st.last_name?.trim() ? lastNameMoo.get(st.last_name.trim()) : undefined;
    const mooNo =
      parsedMoo ||
      siblingMoo ||
      WEIGHTED_MOO_POOL[h % WEIGHTED_MOO_POOL.length];

    const zone = VILLAGE_ZONE_MAP.get(mooNo) || SERVICE_VILLAGE_ZONES[0];
    const slotIdx = mooCounters[zone.moo_no] || 0;
    mooCounters[zone.moo_no] = slotIdx + 1;

    const { lat, lng } = computeSeededCoord(zone, slotIdx, `${st.student_code}-${st.id}`);

    // Realistic initial visit/SDQ status across the 74 students
    const mod = h % 12;
    const visitStatus: StudentHomeVisitGisEntity['visit_status'] =
      mod < 5 ? 'VISITED' : mod === 5 ? 'FOLLOW_UP' : 'PENDING';
    const sdqRisk: StudentHomeVisitGisEntity['sdq_risk_level'] =
      mod === 5 ? 'RISK' : mod === 11 ? 'PROBLEM' : 'NORMAL';
    const sdqScore =
      sdqRisk === 'NORMAL' ? 6 + (h % 8) : sdqRisk === 'RISK' ? 16 + (h % 3) : 20 + (h % 5);

    const addressText =
      st.address && st.address.trim().length > 0
        ? st.address.trim()
        : `${zone.village_name} อ.ภูเพียง จ.น่าน 55000`;

    db.studentHomeVisitGis.push({
      student_id: st.id,
      latitude: lat,
      longitude: lng,
      coordinate_source: parsedMoo ? 'ADDRESS_MOOBAN' : 'ESTIMATED',
      moo_no: zone.moo_no,
      village_name: zone.village_name,
      address_text: addressText,
      google_maps_url: `https://www.google.com/maps?q=${lat},${lng}`,
      visit_status: visitStatus,
      visit_date: visitStatus !== 'PENDING' ? `2026-11-${String(10 + (h % 18)).padStart(2, '0')}` : undefined,
      visitor_name: visitStatus !== 'PENDING' ? 'ครูประจำชั้น' : undefined,
      sdq_risk_level: sdqRisk,
      sdq_score: sdqScore,
      questionnaire_url: '',
      questionnaire_completed: visitStatus === 'VISITED',
      living_with: LIVING_WITH_OPTS[h % LIVING_WITH_OPTS.length],
      housing_type: HOUSING_OPTS[(h >> 3) % HOUSING_OPTS.length],
      travel_mode:
        zone.moo_no === '1' && h % 2 === 0
          ? 'เดินเท้า'
          : TRAVEL_MODES[(h >> 5) % TRAVEL_MODES.length],
      household_income_band: h % 3 === 0 ? 'ต่ำกว่า 10,000 บาท/เดือน' : '10,000–20,000 บาท/เดือน',
      internet_access: h % 4 === 0 ? 'อินเทอร์เน็ตมือถือ (บางเวลา)' : 'มีอินเทอร์เน็ตบ้าน/มือถือพร้อมใช้',
      support_needs:
        sdqRisk === 'PROBLEM'
          ? 'ติดตามดูแลใกล้ชิดและประสานทุนการศึกษา/เยี่ยมซ้ำ'
          : sdqRisk === 'RISK'
          ? 'ให้คำปรึกษารายบุคคลและเสริมกิจกรรมเพื่อนช่วยเพื่อน'
          : 'ดูแลส่งเสริมการเรียนและวินัยการออมตามปกติ',
      family_note: parsedMoo
        ? 'อ้างอิงที่อยู่จริงจากทะเบียนนักเรียนกลาง (สามารถปักหมุด GPS หน้าบ้านจริงเพิ่มเติมได้)'
        : 'พิกัดประมาณการตามหมู่บ้านในเขตบริการ (กดปักหมุด GPS หรือวางลิงก์ Google Maps เพื่ออัปเดตได้)',
      summary_note:
        visitStatus === 'VISITED'
          ? 'เยี่ยมบ้านเรียบร้อย ผู้ปกครองให้ความร่วมมือดี สภาพแวดล้อมเหมาะสมต่อการเรียนรู้'
          : visitStatus === 'FOLLOW_UP'
          ? 'นัดเยี่ยมติดตามเพิ่มเติมร่วมกับผู้ปกครองและครูแนะแนว'
          : 'รอวางแผนออกเยี่ยมบ้านตามสายหมู่บ้าน',
      updated_at: nowIso,
    });
  }
}

/**
 * Force-sync authentic โรงเรียนบ้านหาดเค็ด school DB & student GIS coordinates
 * while preserving any manually verified (VERIFIED_GPS) student home pins & visit records.
 */
export function syncAuthenticSchoolGisDatabase(db: PlatformDatabase): {
  reanchoredCount: number;
  totalSyncedStudents: number;
} {
  if (db.settings) {
    db.settings.schoolCode = AUTHENTIC_HADKET_SCHOOL_DB.school_code_obec;
    if (!db.settings.schoolName) db.settings.schoolName = AUTHENTIC_HADKET_SCHOOL_DB.school_name;
    if (!db.settings.address) db.settings.address = AUTHENTIC_HADKET_SCHOOL_DB.address;
  }

  db.schoolGisCenter = {
    ...DEFAULT_SCHOOL_GIS_CENTER,
    school_name: db.settings?.schoolName || AUTHENTIC_HADKET_SCHOOL_DB.school_name,
    address: db.settings?.address || AUTHENTIC_HADKET_SCHOOL_DB.address,
    default_cluster_radius_km: db.schoolGisCenter?.default_cluster_radius_km || 0.65,
    updated_at: new Date().toISOString(),
  };

  ensureHomeVisitGisDefaults(db);

  const activeStudents = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && s.grade_level !== 'อ.2'
  );
  const studentById = new Map(activeStudents.map((s) => [s.id, s]));
  const mooCounters: Record<string, number> = {};
  let reanchoredCount = 0;

  for (const r of db.studentHomeVisitGis || []) {
    const st = studentById.get(r.student_id);
    const parsedMoo = extractMooFromAddress(st?.address);
    if (parsedMoo && VILLAGE_ZONE_MAP.has(parsedMoo)) {
      r.moo_no = parsedMoo;
    }
    const zone = VILLAGE_ZONE_MAP.get(r.moo_no) || SERVICE_VILLAGE_ZONES[0];
    r.village_name = zone.village_name;

    if (r.coordinate_source !== 'VERIFIED_GPS') {
      const slotIdx = mooCounters[zone.moo_no] || 0;
      mooCounters[zone.moo_no] = slotIdx + 1;
      const { lat, lng } = computeSeededCoord(zone, slotIdx, `${st?.student_code || ''}-${r.student_id}`);
      r.latitude = lat;
      r.longitude = lng;
      r.google_maps_url = `https://www.google.com/maps?q=${lat},${lng}`;
      if (st?.address?.trim()) r.address_text = st.address.trim();
      r.updated_at = new Date().toISOString();
      reanchoredCount += 1;
    }
  }

  return {
    reanchoredCount,
    totalSyncedStudents: (db.studentHomeVisitGis || []).length,
  };
}
