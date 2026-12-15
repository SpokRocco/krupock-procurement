import { Router } from 'express';
import { z } from 'zod';
import {
  OBEC_TALENT_DOMAIN_MAP,
  OBEC_TALENT_DOMAINS,
  type ObecTalentDomainKey,
} from '@obec/shared';
import { authenticateJwt as requireAuth, AuthenticatedRequest } from '../middleware/authRbac.js';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AUTHENTIC_HADKET_SCHOOL_DB,
  DEFAULT_SCHOOL_GIS_CENTER,
  extractMooFromAddress,
  SERVICE_VILLAGE_ZONES,
  syncAuthenticSchoolGisDatabase,
  VILLAGE_ZONE_MAP,
} from '../store/homeVisitGisDefaults.js';
import { resolveTeacherAccessScope } from '../utils/levelScopeHelper.js';
import type { StudentHomeVisitGisEntity } from '../types/storeTypes.js';

export const homeVisitGisRouter = Router();

const CLUSTER_COLORS = [
  '#10b981',
  '#0ea5e9',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#6366f1',
  '#84cc16',
  '#e11d48',
];

/** Haversine distance between two WGS84 coordinates in kilometers */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/** Compass bearing in degrees (0 = N, 90 = E, 180 = S, 270 = W) */
function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function bearingToThaiDir(deg: number): string {
  const dirs = ['เหนือ', 'ตะวันออกเฉียงเหนือ', 'ตะวันออก', 'ตะวันออกเฉียงใต้', 'ใต้', 'ตะวันตกเฉียงใต้', 'ตะวันตก', 'ตะวันตกเฉียงเหนือ'];
  return dirs[Math.round(deg / 45) % 8];
}

/** Extract latitude & longitude from a pasted Google Maps URL or raw "lat, lng" string */
function parseLatLngFromGoogleMapsUrl(input?: string): { lat: number; lng: number } | null {
  if (!input || !input.trim()) return null;
  const raw = input.trim();

  // Pattern 1: !3dLAT!4dLNG (Google Maps Place embed/pin exact coord)
  const bang = raw.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (bang) {
    const lat = Number(bang[1]);
    const lng = Number(bang[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Pattern 2: @LAT,LNG
  const at = raw.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/);
  if (at) {
    const lat = Number(at[1]);
    const lng = Number(at[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Pattern 3: ?q=LAT,LNG or &ll=LAT,LNG or destination=LAT,LNG
  const q = raw.match(/[?&](?:q|ll|query|destination)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i);
  if (q) {
    const lat = Number(q[1]);
    const lng = Number(q[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Pattern 4: Plain "18.8214, 100.8352"
  const plain = raw.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (plain) {
    const lat = Number(plain[1]);
    const lng = Number(plain[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/** Mask Thai 13-digit national ID for PDPA preview card */
function maskNationalId(nid?: string): string {
  if (!nid) return '-';
  const digits = nid.replace(/\D/g, '');
  if (digits.length !== 13) return nid;
  return `${digits[0]}-${digits.slice(1, 5)}-XXXXX-${digits.slice(10, 12)}-${digits[12]}`;
}

/** Nearest-neighbor greedy ordering for optimal Google Maps multi-stop home visit route */
function buildGoogleMapsRouteUrl(
  originLat: number,
  originLng: number,
  points: Array<{ latitude: number; longitude: number }>
): string {
  if (points.length === 0) {
    return `https://www.google.com/maps?q=${originLat},${originLng}`;
  }
  const remaining = [...points];
  const ordered: Array<{ latitude: number; longitude: number }> = [];
  let curLat = originLat;
  let curLng = originLng;

  // Limit to 10 stops per Google Maps URL spec (9 waypoints + 1 final destination)
  while (remaining.length > 0 && ordered.length < 10) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const d = haversineKm(curLat, curLng, remaining[i].latitude, remaining[i].longitude);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    curLat = next.latitude;
    curLng = next.longitude;
  }

  const dest = ordered[ordered.length - 1];
  const waypoints = ordered.slice(0, -1);
  const base = `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${dest.latitude},${dest.longitude}&travelmode=driving`;
  if (waypoints.length === 0) return base;
  const wpStr = waypoints.map((p) => `${p.latitude},${p.longitude}`).join('|');
  return `${base}&waypoints=${encodeURIComponent(wpStr)}`;
}

const GRADE_ORDER = ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];

type ServiceAreaKey = 'muang_luang_m1' | 'had_ket' | 'mai_samakkhi' | 'sop_yao' | 'other';

const SCHOOL_SERVICE_AREA_DEFS: ReadonlyArray<{
  key: ServiceAreaKey;
  order: number;
  labelTh: string;
  shortTh: string;
  color: string;
  description: string;
}> = [
  {
    key: 'muang_luang_m1',
    order: 1,
    labelTh: '1. บ้านเมืองหลวง หมู่ 1',
    shortTh: 'บ้านเมืองหลวง หมู่ 1',
    color: '#8b5cf6',
    description: 'พื้นที่บริการหลักที่ 1 · บ้านเมืองหลวง หมู่ 1 ต.เมืองจัง',
  },
  {
    key: 'had_ket',
    order: 2,
    labelTh: '2. บ้านหาดเค็ด',
    shortTh: 'บ้านหาดเค็ด',
    color: '#10b981',
    description: 'พื้นที่บริการหลักที่ 2 · บ้านหาดเค็ด (บริเวณรอบโรงเรียน)',
  },
  {
    key: 'mai_samakkhi',
    order: 3,
    labelTh: '3. บ้านใหม่สามัคคี',
    shortTh: 'บ้านใหม่สามัคคี',
    color: '#ec4899',
    description: 'พื้นที่บริการหลักที่ 3 · บ้านใหม่สามัคคี ต.เมืองจัง',
  },
  {
    key: 'sop_yao',
    order: 4,
    labelTh: '4. บ้านสบยาว',
    shortTh: 'บ้านสบยาว',
    color: '#f59e0b',
    description: 'พื้นที่บริการหลักที่ 4 · บ้านสบยาว ต.เมืองจัง',
  },
  {
    key: 'other',
    order: 5,
    labelTh: '5. อื่น ๆ (นอก 4 หมู่บ้านหลัก)',
    shortTh: 'หมู่บ้านอื่น ๆ',
    color: '#0ea5e9',
    description: 'นักเรียนนอก 4 หมู่บ้านบริการหลัก แยกตามรายหมู่บ้านสำหรับวางแผน',
  },
];

const SERVICE_AREA_DEF_MAP = new Map(SCHOOL_SERVICE_AREA_DEFS.map((d) => [d.key, d]));

function extractVillageDisplayName(rawVillage: string, rawAddress: string, mooNo: string): string {
  const combined = `${rawVillage || ''} ${rawAddress || ''}`;
  const banMatch = combined.match(/(บ้าน[^\s,()0-9]+(?:\s*หมู่(?:ที่)?\s*\d+)?)/);
  if (banMatch) return banMatch[1].trim();
  if (rawVillage && rawVillage.trim()) return rawVillage.trim();
  return mooNo ? `หมู่ที่ ${mooNo}` : 'ไม่ระบุชื่อหมู่บ้าน';
}

function classifyStudentServiceArea(
  explicitKey: ServiceAreaKey | undefined,
  explicitOtherName: string | undefined,
  mooNo: string,
  villageName: string,
  addressText: string
): { key: ServiceAreaKey; labelTh: string; shortTh: string; color: string; subVillageName: string } {
  if (explicitKey && SERVICE_AREA_DEF_MAP.has(explicitKey)) {
    const def = SERVICE_AREA_DEF_MAP.get(explicitKey)!;
    const sub =
      explicitKey === 'other'
        ? (explicitOtherName || '').trim() || extractVillageDisplayName(villageName, addressText, mooNo)
        : def.shortTh;
    return {
      key: def.key,
      labelTh: def.labelTh,
      shortTh: def.shortTh,
      color: def.color,
      subVillageName: sub,
    };
  }

  const hay = `${villageName || ''} ${addressText || ''}`;
  let key: ServiceAreaKey = 'other';
  if (/เมืองหลวง/.test(hay) || mooNo === '4') {
    key = 'muang_luang_m1';
  } else if (/หาดเค็ด/.test(hay) || (mooNo === '1' && !/หาดผาขน|เมืองหลวง|ใหม่สามัคคี|สบยาว/.test(hay))) {
    key = 'had_ket';
  } else if (/ใหม่สามัคคี/.test(hay) || mooNo === '9') {
    key = 'mai_samakkhi';
  } else if (/สบยาว/.test(hay) || mooNo === '7') {
    key = 'sop_yao';
  } else {
    key = 'other';
  }

  const def = SERVICE_AREA_DEF_MAP.get(key)!;
  const subVillageName =
    key === 'other'
      ? (explicitOtherName || '').trim() || extractVillageDisplayName(villageName, addressText, mooNo)
      : def.shortTh;
  return {
    key: def.key,
    labelTh: def.labelTh,
    shortTh: def.shortTh,
    color: def.color,
    subVillageName,
  };
}

/**
 * GET /api/home-visits-gis/overview
 * Query params:
 *  - mode: 'village' | 'proximity' (default: 'village')
 *  - radiusKm: number (0.2..3.0, default: school center default 0.65)
 *  - grade: optional grade filter (e.g. 'ป.3' or 'ALL')
 */
homeVisitGisRouter.get('/overview', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const center = db.schoolGisCenter || DEFAULT_SCHOOL_GIS_CENTER;

  const mode = req.query.mode === 'proximity' ? 'proximity' : 'village';
  const rawRadius = Number(req.query.radiusKm);
  const radiusKm =
    Number.isFinite(rawRadius) && rawRadius >= 0.15 && rawRadius <= 5
      ? rawRadius
      : center.default_cluster_radius_km || 0.65;
  const gradeFilter = typeof req.query.grade === 'string' ? req.query.grade.trim() : 'ALL';

  const gisMap = new Map<string, StudentHomeVisitGisEntity>(
    (db.studentHomeVisitGis || []).map((g) => [g.student_id, g])
  );

  // Pull latest OBEC 8-Domain Multiple Intelligence / Talent Screening profiles per student
  const talentSessions = [...(db.talentScreeningSessions || [])].sort((a, b) =>
    (b.updated_at || '').localeCompare(a.updated_at || '')
  );
  const studentMiMap = new Map<
    string,
    {
      assessed: boolean;
      topDomainKey: ObecTalentDomainKey | null;
      topPct: number;
      passedDomains: ObecTalentDomainKey[];
    }
  >();
  for (const sess of talentSessions) {
    const existing = studentMiMap.get(sess.student_id) || {
      assessed: false,
      topDomainKey: null,
      topPct: 0,
      passedDomains: [],
    };
    existing.assessed = true;
    if (sess.form_kind === 'PRELIMINARY' && sess.prelim_result) {
      for (const dk of sess.prelim_result.passedDomains || []) {
        if (!existing.passedDomains.includes(dk)) existing.passedDomains.push(dk);
      }
      const best = [...(sess.prelim_result.domains || [])].sort((a, b) => b.pct - a.pct)[0];
      if (best && best.pct > existing.topPct) {
        existing.topDomainKey = best.domainKey;
        existing.topPct = best.pct;
      }
    } else if (sess.form_kind === 'SPECIFIC' && sess.specific_result) {
      const dk = sess.specific_result.domainKey;
      if (sess.specific_result.totalPct >= 50 && !existing.passedDomains.includes(dk)) {
        existing.passedDomains.push(dk);
      }
      if (sess.specific_result.totalPct > existing.topPct) {
        existing.topDomainKey = dk;
        existing.topPct = sess.specific_result.totalPct;
      }
    }
    studentMiMap.set(sess.student_id, existing);
  }

  // Scoped strictly to teacher RBAC allowed grades (Super Admin sees all active students)
  const scopedMaster = (db.schoolMasterStudents || [])
    .filter(
      (s) =>
        s.status === 'ACTIVE' &&
        s.grade_level !== 'อ.2' &&
        access.allowedGradeSet.has(s.grade_level)
    )
    .sort((a, b) => {
      const ga = GRADE_ORDER.indexOf(a.grade_level);
      const gb = GRADE_ORDER.indexOf(b.grade_level);
      if (ga !== gb) return ga - gb;
      return a.student_number - b.student_number;
    });

  const filteredMaster =
    gradeFilter && gradeFilter !== 'ALL'
      ? scopedMaster.filter((s) => s.grade_level === gradeFilter)
      : scopedMaster;

  const enrichedStudents = filteredMaster.map((st) => {
    const g = gisMap.get(st.id);
    const lat = g?.latitude ?? center.latitude;
    const lng = g?.longitude ?? center.longitude;
    const dist = Number(haversineKm(center.latitude, center.longitude, lat, lng).toFixed(2));
    const bear = Math.round(bearingDeg(center.latitude, center.longitude, lat, lng));
    const mooNo = g?.moo_no || extractMooFromAddress(st.address) || '1';
    const zone = VILLAGE_ZONE_MAP.get(mooNo);
    const villageName = g?.village_name || zone?.village_name || `หมู่ที่ ${mooNo} ต.${center.subdistrict}`;
    const addressText =
      g?.address_text || st.address || `หมู่ที่ ${mooNo} ต.${center.subdistrict} อ.${center.district} จ.${center.province}`;

    const svcArea = classifyStudentServiceArea(
      g?.service_village_key,
      g?.other_village_name,
      mooNo,
      villageName,
      addressText
    );

    const mi = studentMiMap.get(st.id);
    const topMeta = mi?.topDomainKey ? OBEC_TALENT_DOMAIN_MAP[mi.topDomainKey] : null;
    const inferredGender: 'M' | 'F' =
      st.gender === 'F' || /^(เด็กหญิง|ด\.ญ\.|นางสาว|น\.ส\.|นาง)/.test(st.prefix || st.full_name)
        ? 'F'
        : 'M';

    return {
      student_id: st.id,
      student_code: st.student_code,
      national_id_masked: maskNationalId(st.national_id),
      prefix: st.prefix,
      first_name: st.first_name,
      last_name: st.last_name,
      full_name: st.full_name,
      gender: inferredGender,
      birth_date_th: st.birth_date_th || '',
      grade_level: st.grade_level,
      room_number: st.room_number || '1',
      student_number: st.student_number,
      phone: st.phone || st.guardian_phone || '',
      guardian_name: st.guardian_name || '',
      guardian_phone: st.guardian_phone || st.phone || '',
      photo_url: st.photo_url || '',
      // GIS + Home Visit fields
      latitude: lat,
      longitude: lng,
      coordinate_source: g?.coordinate_source || 'ESTIMATED',
      moo_no: mooNo,
      village_name: villageName,
      service_village_key: svcArea.key,
      service_village_label: svcArea.labelTh,
      service_village_short: svcArea.shortTh,
      service_village_color: svcArea.color,
      other_village_name: svcArea.key === 'other' ? svcArea.subVillageName : '',
      address_text: addressText,
      google_maps_url: g?.google_maps_url || `https://www.google.com/maps?q=${lat},${lng}`,
      google_maps_nav_url: `https://www.google.com/maps/dir/?api=1&origin=${center.latitude},${center.longitude}&destination=${lat},${lng}&travelmode=driving`,
      google_street_view_url: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
      google_maps_3d_url: `https://www.google.com/maps/@${lat},${lng},260a,35y,0h,55t/data=!3m1!1e3`,
      house_photo_url: g?.house_photo_url || '',
      visit_status: g?.visit_status || 'PENDING',
      visit_date: g?.visit_date || '',
      visitor_name: g?.visitor_name || '',
      sdq_risk_level: g?.sdq_risk_level || 'NORMAL',
      sdq_score: g?.sdq_score ?? 0,
      questionnaire_url: g?.questionnaire_url || '',
      questionnaire_completed: Boolean(g?.questionnaire_completed),
      living_with: g?.living_with || '',
      housing_type: g?.housing_type || '',
      travel_mode: g?.travel_mode || '',
      household_income_band: g?.household_income_band || '',
      internet_access: g?.internet_access || '',
      support_needs: g?.support_needs || '',
      family_note: g?.family_note || '',
      summary_note: g?.summary_note || '',
      updated_at: g?.updated_at || st.updated_at,
      // Multiple Intelligence (OBEC 8 Domains) Enrichment
      mi_assessed: Boolean(mi?.assessed),
      mi_top_domain_key: mi?.topDomainKey || null,
      mi_top_domain_label: topMeta ? topMeta.nameTh : 'ยังไม่ได้ทำแบบวัดแวว 8 ด้าน',
      mi_top_domain_short: topMeta ? topMeta.shortTh : 'รอประเมินวัดแวว',
      mi_top_domain_emoji: topMeta ? topMeta.emoji : '🔎',
      mi_top_domain_color: topMeta ? topMeta.colorHex : '#64748b',
      mi_top_pct: mi?.topPct ?? 0,
      mi_passed_domains: mi?.passedDomains || [],
      mi_activity_suggestion:
        topMeta?.guide?.enrichmentActivities?.[0] ||
        topMeta?.guide?.recommendedToolsAndClubs?.[0] ||
        'จัดกิจกรรมค้นหาความถนัดและส่งเสริมพหุปัญญาในชั่วโมงโฮมรูม',
      // Computed GIS metrics
      distance_km: dist,
      bearing_deg: bear,
      direction_th: bearingToThaiDir(bear),
      cluster_id: '',
      cluster_color: zone?.color || '#10b981',
      cluster_label: zone?.short_label || `หมู่ ${mooNo}`,
    };
  });

  // Build Clusters (by Village OR Haversine Proximity Radius)
  interface ClusterBucket {
    id: string;
    label: string;
    subtitle: string;
    moo_no: string;
    color: string;
    members: typeof enrichedStudents;
  }

  const buckets: ClusterBucket[] = [];

  if (mode === 'village') {
    const byMoo = new Map<string, typeof enrichedStudents>();
    for (const s of enrichedStudents) {
      const list = byMoo.get(s.moo_no) || [];
      list.push(s);
      byMoo.set(s.moo_no, list);
    }
    const sortedMoos = Array.from(byMoo.keys()).sort((a, b) => Number(a) - Number(b));
    sortedMoos.forEach((moo, idx) => {
      const members = byMoo.get(moo) || [];
      const zone = VILLAGE_ZONE_MAP.get(moo);
      const color = zone?.color || CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
      const cid = `cluster-moo-${moo}`;
      const label = zone?.short_label || `หมู่ ${moo} ต.${center.subdistrict}`;
      members.forEach((m) => {
        m.cluster_id = cid;
        m.cluster_color = color;
        m.cluster_label = label;
      });
      buckets.push({
        id: cid,
        label,
        subtitle: zone?.direction_label || `ต.${center.subdistrict} อ.${center.district}`,
        moo_no: moo,
        color,
        members,
      });
    });
  } else {
    // Connected-component / Greedy centroid proximity clustering using exact Haversine radius
    const unvisited = [...enrichedStudents].sort((a, b) => a.distance_km - b.distance_km);
    let idx = 0;
    while (unvisited.length > 0) {
      const seed = unvisited.shift()!;
      const group: typeof enrichedStudents = [seed];
      let cLat = seed.latitude;
      let cLng = seed.longitude;

      let changed = true;
      while (changed) {
        changed = false;
        for (let i = unvisited.length - 1; i >= 0; i -= 1) {
          const cand = unvisited[i];
          if (haversineKm(cLat, cLng, cand.latitude, cand.longitude) <= radiusKm) {
            group.push(cand);
            unvisited.splice(i, 1);
            cLat = group.reduce((acc, p) => acc + p.latitude, 0) / group.length;
            cLng = group.reduce((acc, p) => acc + p.longitude, 0) / group.length;
            changed = true;
          }
        }
      }

      const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
      const cid = `cluster-prox-${idx + 1}`;
      // Find dominant moo inside this proximity group
      const mooFreq = new Map<string, number>();
      group.forEach((m) => mooFreq.set(m.moo_no, (mooFreq.get(m.moo_no) || 0) + 1));
      const dominantMoo = Array.from(mooFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '1';
      const label = `สายเยี่ยมที่ ${idx + 1} (หมู่ ${dominantMoo})`;
      const bear = bearingDeg(center.latitude, center.longitude, cLat, cLng);
      const distC = haversineKm(center.latitude, center.longitude, cLat, cLng);

      group.forEach((m) => {
        m.cluster_id = cid;
        m.cluster_color = color;
        m.cluster_label = label;
      });
      buckets.push({
        id: cid,
        label,
        subtitle: `รัศมี ≤ ${radiusKm.toFixed(2)} กม. · ทิศ${bearingToThaiDir(bear)} (${distC.toFixed(2)} กม.)`,
        moo_no: dominantMoo,
        color,
        members: group,
      });
      idx += 1;
    }
  }

  const clusters = buckets.map((b) => {
    const count = b.members.length;
    const cLat = Number((b.members.reduce((sum, m) => sum + m.latitude, 0) / Math.max(1, count)).toFixed(6));
    const cLng = Number((b.members.reduce((sum, m) => sum + m.longitude, 0) / Math.max(1, count)).toFixed(6));
    const avgDist = Number((b.members.reduce((sum, m) => sum + m.distance_km, 0) / Math.max(1, count)).toFixed(2));
    const maxDist = Number(Math.max(0, ...b.members.map((m) => m.distance_km)).toFixed(2));
    const spreadKm = Number(
      Math.max(0.18, ...b.members.map((m) => haversineKm(cLat, cLng, m.latitude, m.longitude))).toFixed(2)
    );

    const gradeMap: Record<string, number> = {};
    b.members.forEach((m) => {
      gradeMap[m.grade_level] = (gradeMap[m.grade_level] || 0) + 1;
    });

    return {
      id: b.id,
      label: b.label,
      subtitle: b.subtitle,
      moo_no: b.moo_no,
      color: b.color,
      centroid_lat: cLat,
      centroid_lng: cLng,
      spread_km: spreadKm,
      avg_distance_km: avgDist,
      max_distance_km: maxDist,
      student_count: count,
      visited_count: b.members.filter((m) => m.visit_status === 'VISITED').length,
      pending_count: b.members.filter((m) => m.visit_status === 'PENDING').length,
      follow_up_count: b.members.filter((m) => m.visit_status === 'FOLLOW_UP').length,
      sdq_normal: b.members.filter((m) => m.sdq_risk_level === 'NORMAL').length,
      sdq_risk: b.members.filter((m) => m.sdq_risk_level === 'RISK').length,
      sdq_problem: b.members.filter((m) => m.sdq_risk_level === 'PROBLEM').length,
      grade_breakdown: gradeMap,
      student_ids: b.members.map((m) => m.student_id),
      google_maps_route_url: buildGoogleMapsRouteUrl(center.latitude, center.longitude, b.members),
    };
  });

  // Grade counts across full RBAC scope
  const gradeCounts: Record<string, number> = {};
  scopedMaster.forEach((s) => {
    gradeCounts[s.grade_level] = (gradeCounts[s.grade_level] || 0) + 1;
  });

  const totalStudents = enrichedStudents.length;
  const visitedCount = enrichedStudents.filter((s) => s.visit_status === 'VISITED').length;
  const followUpCount = enrichedStudents.filter((s) => s.visit_status === 'FOLLOW_UP').length;
  const pendingCount = enrichedStudents.filter((s) => s.visit_status === 'PENDING').length;
  const verifiedGpsCount = enrichedStudents.filter((s) => s.coordinate_source === 'VERIFIED_GPS').length;
  const withHousePhotoCount = enrichedStudents.filter((s) => Boolean(s.house_photo_url)).length;
  const withStudentPhotoCount = enrichedStudents.filter((s) => Boolean(s.photo_url)).length;
  const sdqNormal = enrichedStudents.filter((s) => s.sdq_risk_level === 'NORMAL').length;
  const sdqRisk = enrichedStudents.filter((s) => s.sdq_risk_level === 'RISK').length;
  const sdqProblem = enrichedStudents.filter((s) => s.sdq_risk_level === 'PROBLEM').length;
  const avgDistanceKm = totalStudents
    ? Number((enrichedStudents.reduce((acc, s) => acc + s.distance_km, 0) / totalStudents).toFixed(2))
    : 0;
  const maxDistanceKm = totalStudents
    ? Number(Math.max(...enrichedStudents.map((s) => s.distance_km)).toFixed(2))
    : 0;

  const totalSchoolStudents = (db.schoolMasterStudents || []).filter(
    (s) => s.status === 'ACTIVE' && s.grade_level !== 'อ.2'
  ).length;
  const totalSchoolTeachers = (db.schoolMasterTeachers || []).filter(
    (t) => t.status === 'ACTIVE'
  ).length;

  // ---------------------------------------------------------------------------
  // 5 SERVICE AREA VILLAGES BREAKDOWN (1. บ้านเมืองหลวง หมู่ 1, 2. บ้านหาดเค็ด,
  // 3. บ้านใหม่สามัคคี, 4. บ้านสบยาว, 5. อื่น ๆ แยกตามรายหมู่บ้าน)
  // ---------------------------------------------------------------------------
  const serviceAreaGroups = SCHOOL_SERVICE_AREA_DEFS.map((def) => {
    const members = enrichedStudents.filter((s) => s.service_village_key === def.key);
    const maleCount = members.filter((m) => m.gender === 'M').length;
    const femaleCount = members.filter((m) => m.gender === 'F').length;
    const visitedCnt = members.filter((m) => m.visit_status === 'VISITED').length;
    const sdqRiskCnt = members.filter((m) => m.sdq_risk_level === 'RISK').length;
    const sdqProblemCnt = members.filter((m) => m.sdq_risk_level === 'PROBLEM').length;
    const miTallies: Record<string, number> = {};
    members.forEach((m) => {
      if (m.mi_top_domain_key) {
        miTallies[m.mi_top_domain_key] = (miTallies[m.mi_top_domain_key] || 0) + 1;
      }
    });
    const topMiEntry = Object.entries(miTallies).sort((a, b) => b[1] - a[1])[0];
    const topMiMeta = topMiEntry
      ? OBEC_TALENT_DOMAIN_MAP[topMiEntry[0] as ObecTalentDomainKey]
      : null;

    // For bucket 5 (อื่น ๆ), split distinctly by each individual outside village name!
    const subVillages: Array<{
      village_name: string;
      student_count: number;
      male_count: number;
      female_count: number;
      visited_count: number;
      sdq_attention_count: number;
      student_ids: string[];
      google_maps_route_url: string;
    }> = [];
    if (def.key === 'other') {
      const bySub = new Map<string, typeof members>();
      for (const m of members) {
        const subName = m.other_village_name || m.village_name || 'ไม่ระบุชื่อหมู่บ้าน';
        const arr = bySub.get(subName) || [];
        arr.push(m);
        bySub.set(subName, arr);
      }
      for (const [vName, list] of Array.from(bySub.entries()).sort((a, b) => b[1].length - a[1].length)) {
        subVillages.push({
          village_name: vName,
          student_count: list.length,
          male_count: list.filter((x) => x.gender === 'M').length,
          female_count: list.filter((x) => x.gender === 'F').length,
          visited_count: list.filter((x) => x.visit_status === 'VISITED').length,
          sdq_attention_count: list.filter((x) => x.sdq_risk_level !== 'NORMAL').length,
          student_ids: list.map((x) => x.student_id),
          google_maps_route_url: buildGoogleMapsRouteUrl(center.latitude, center.longitude, list),
        });
      }
    }

    return {
      key: def.key,
      order: def.order,
      labelTh: def.labelTh,
      shortTh: def.shortTh,
      color: def.color,
      description: def.description,
      student_count: members.length,
      male_count: maleCount,
      female_count: femaleCount,
      visited_count: visitedCnt,
      pending_count: members.filter((m) => m.visit_status === 'PENDING').length,
      follow_up_count: members.filter((m) => m.visit_status === 'FOLLOW_UP').length,
      sdq_normal: members.filter((m) => m.sdq_risk_level === 'NORMAL').length,
      sdq_risk: sdqRiskCnt,
      sdq_problem: sdqProblemCnt,
      top_mi_label: topMiMeta ? `${topMiMeta.emoji} ${topMiMeta.shortTh} (${topMiEntry[1]} คน)` : 'รอประเมินวัดแววเพิ่มเติม',
      student_ids: members.map((m) => m.student_id),
      google_maps_route_url: buildGoogleMapsRouteUrl(center.latitude, center.longitude, members),
      sub_villages: subVillages,
    };
  });

  // ---------------------------------------------------------------------------
  // OBEC 8-DOMAIN MULTIPLE INTELLIGENCE × AREA ACTIVITY & HOMEROOM PLANNER
  // ---------------------------------------------------------------------------
  const miActivityGroups = OBEC_TALENT_DOMAINS.map((dom) => {
    const members = enrichedStudents.filter(
      (s) => s.mi_top_domain_key === dom.key || s.mi_passed_domains.includes(dom.key)
    );
    const byVillage: Record<string, number> = {};
    members.forEach((m) => {
      const k = m.service_village_key === 'other' && m.other_village_name ? m.other_village_name : m.service_village_short;
      byVillage[k] = (byVillage[k] || 0) + 1;
    });
    const topVillages = Object.entries(byVillage)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => ({ name, count }));

    return {
      domain_key: dom.key,
      nameTh: dom.nameTh,
      shortTh: dom.shortTh,
      emoji: dom.emoji,
      colorHex: dom.colorHex,
      student_count: members.length,
      sdq_care_count: members.filter((m) => m.sdq_risk_level !== 'NORMAL').length,
      top_villages: topVillages,
      recommended_area_activity:
        dom.guide?.enrichmentActivities?.[0] ||
        dom.guide?.recommendedToolsAndClubs?.[0] ||
        `จัดชุมนุม/กลุ่มกิจกรรมพื้นที่${dom.shortTh}`,
      recommended_homeroom_action:
        dom.guide?.parentHomeSupport?.[0] ||
        dom.guide?.classroomStrategiesPrimary?.[0] ||
        `ใช้จุดเด่น${dom.shortTh} เสริมความภาคภูมิใจและจับคู่เพื่อนช่วยเพื่อนในคาบโฮมรูม`,
      student_ids: members.map((m) => m.student_id),
    };
  });

  const homeroomPlans = serviceAreaGroups
    .filter((sa) => sa.student_count > 0)
    .map((sa) => {
      const members = enrichedStudents.filter((s) => s.service_village_key === sa.key);
      const sdqNeedCare = members.filter((m) => m.sdq_risk_level !== 'NORMAL');
      const miCountMap = new Map<ObecTalentDomainKey, number>();
      members.forEach((m) => {
        if (m.mi_top_domain_key) {
          miCountMap.set(m.mi_top_domain_key, (miCountMap.get(m.mi_top_domain_key) || 0) + 1);
        }
      });
      const dominantDomains = Array.from(miCountMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([dk, cnt]) => {
          const dm = OBEC_TALENT_DOMAIN_MAP[dk];
          return {
            key: dk,
            label: `${dm.emoji} ${dm.shortTh}`,
            count: cnt,
            activity: dm.guide?.enrichmentActivities?.[0] || dm.guide?.recommendedToolsAndClubs?.[0] || '',
          };
        });
      const buddyStrategy =
        sdqNeedCare.length > 0
          ? `จับคู่เพื่อนช่วยเพื่อน (Peer Buddy) ในพื้นที่ ${sa.shortTh} เพื่อดูแลนักเรียนกลุ่ม SDQ เสี่ยง/มีปัญหา (${sdqNeedCare.length} คน) ผ่านกิจกรรมพหุปัญญาที่เด็กถนัด`
          : `ส่งเสริมบทบาทผู้นำและกิจกรรมกลุ่มอาสาพัฒนาในชุมชน ${sa.shortTh} ในชั่วโมงโฮมรูม`;

      return {
        area_key: sa.key,
        area_label: sa.labelTh,
        color: sa.color,
        student_count: sa.student_count,
        sdq_attention_count: sdqNeedCare.length,
        assessed_mi_count: members.filter((m) => m.mi_assessed).length,
        dominant_domains: dominantDomains,
        homeroom_activity_plan:
          dominantDomains.length > 0
            ? `จัดกลุ่มกิจกรรมพื้นที่ ${sa.shortTh} เน้น ${dominantDomains.map((d) => d.label).join(' และ ')} (${dominantDomains[0].activity || 'กิจกรรมฐานความสนใจ'})`
            : `จัดกิจกรรมโฮมรูมคัดกรองความสนใจและประเมินวัดแวว 8 ด้าน สพฐ. สำหรับนักเรียนพื้นที่ ${sa.shortTh}`,
        buddy_care_strategy: buddyStrategy,
      };
    });

  res.json({
    ok: true,
    access: {
      isSuperAdmin: access.isSuperAdmin,
      role: access.role,
      allowedGrades: access.allowedGrades,
      totalInScope: scopedMaster.length,
    },
    mode,
    radiusKm,
    schoolCenter: center,
    schoolDatabaseProfile: {
      schoolName: db.settings?.schoolName || center.school_name || AUTHENTIC_HADKET_SCHOOL_DB.school_name,
      schoolCodeObec:
        db.settings?.schoolCode && db.settings.schoolCode !== '1055010042'
          ? db.settings.schoolCode
          : AUTHENTIC_HADKET_SCHOOL_DB.school_code_obec,
      schoolCodeSmis: AUTHENTIC_HADKET_SCHOOL_DB.school_code_smis,
      affiliation:
        db.academicSchoolConfig?.affiliation || AUTHENTIC_HADKET_SCHOOL_DB.affiliation,
      address: db.settings?.address || center.address || AUTHENTIC_HADKET_SCHOOL_DB.address,
      directorName: db.academicSchoolConfig?.director_name || '',
      academicYear: db.academicSchoolConfig?.academic_year || '2569',
      semester: db.academicSchoolConfig?.semester || '1',
      totalSchoolStudents,
      totalSchoolTeachers,
      serviceVillageCount: SERVICE_VILLAGE_ZONES.length,
      googleMapsSchoolUrl: `https://www.google.com/maps?q=${center.latitude},${center.longitude}`,
      googleMaps3dUrl: `https://www.google.com/maps/@${center.latitude},${center.longitude},350a,35y,0h,55t/data=!3m1!1e3`,
    },
    serviceVillages: SERVICE_VILLAGE_ZONES,
    serviceAreaGroups,
    miActivityGroups,
    homeroomPlans,
    distanceRingsKm: [0.5, 1.0, 1.5, 2.0, 2.5],
    gradeCounts,
    summary: {
      totalStudents,
      visitedCount,
      followUpCount,
      pendingCount,
      visitedPct: totalStudents ? Math.round((visitedCount / totalStudents) * 100) : 0,
      verifiedGpsCount,
      withHousePhotoCount,
      withStudentPhotoCount,
      sdqNormal,
      sdqRisk,
      sdqProblem,
      miAssessedCount: enrichedStudents.filter((s) => s.mi_assessed).length,
      maleCount: enrichedStudents.filter((s) => s.gender === 'M').length,
      femaleCount: enrichedStudents.filter((s) => s.gender === 'F').length,
      clusterCount: clusters.length,
      avgDistanceKm,
      maxDistanceKm,
    },
    clusters,
    students: enrichedStudents,
  });
});

const updateStudentGisSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  google_maps_url: z.string().max(1000).optional(),
  coordinate_source: z.enum(['VERIFIED_GPS', 'ADDRESS_MOOBAN', 'ESTIMATED']).optional(),
  moo_no: z.string().max(10).optional(),
  village_name: z.string().max(160).optional(),
  service_village_key: z.enum(['muang_luang_m1', 'had_ket', 'mai_samakkhi', 'sop_yao', 'other']).optional(),
  other_village_name: z.string().max(160).optional(),
  address_text: z.string().max(400).optional(),
  house_photo_url: z.string().max(2_000_000).optional(),
  student_photo_url: z.string().max(2_000_000).optional(),
  phone: z.string().max(60).optional(),
  guardian_name: z.string().max(120).optional(),
  visit_status: z.enum(['PENDING', 'VISITED', 'FOLLOW_UP']).optional(),
  visit_date: z.string().max(40).optional(),
  visitor_name: z.string().max(120).optional(),
  sdq_risk_level: z.enum(['NORMAL', 'RISK', 'PROBLEM']).optional(),
  sdq_score: z.number().min(0).max(40).optional(),
  questionnaire_url: z.string().max(1000).optional(),
  questionnaire_completed: z.boolean().optional(),
  living_with: z.string().max(120).optional(),
  housing_type: z.string().max(120).optional(),
  travel_mode: z.string().max(120).optional(),
  household_income_band: z.string().max(120).optional(),
  internet_access: z.string().max(160).optional(),
  support_needs: z.string().max(500).optional(),
  family_note: z.string().max(1000).optional(),
  summary_note: z.string().max(1500).optional(),
});

/**
 * PUT /api/home-visits-gis/student/:studentId
 * Updates a student's GPS pin (or extracts lat/lng from a pasted Google Maps URL),
 * house photo, optional student portrait, visit status, SDQ, and questionnaire link/data.
 */
homeVisitGisRouter.put('/student/:studentId', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = updateStudentGisSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: 'ข้อมูลพิกัด/เยี่ยมบ้านไม่ถูกต้อง', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  const studentId = String(req.params.studentId);

  const masterStudent = (db.schoolMasterStudents || []).find((s) => s.id === studentId);
  if (!masterStudent) {
    res.status(404).json({ ok: false, error: 'ไม่พบข้อมูลนักเรียนในฐานข้อมูลกลาง' });
    return;
  }

  if (!access.isSuperAdmin && !access.allowedGradeSet.has(masterStudent.grade_level)) {
    res.status(403).json({ ok: false, error: 'ไม่มีสิทธิ์แก้ไขข้อมูลเยี่ยมบ้านของนักเรียนนอกช่วงชั้นที่รับผิดชอบ' });
    return;
  }

  const p = parsed.data;
  const center = db.schoolGisCenter || DEFAULT_SCHOOL_GIS_CENTER;
  if (!Array.isArray(db.studentHomeVisitGis)) db.studentHomeVisitGis = [];

  let found = db.studentHomeVisitGis.find((r) => r.student_id === studentId);
  if (!found) {
    found = {
      student_id: studentId,
      latitude: center.latitude,
      longitude: center.longitude,
      coordinate_source: 'ESTIMATED',
      moo_no: extractMooFromAddress(masterStudent.address) || '1',
      village_name: 'บ้านหาดเค็ด (หมู่ที่ 1 ต.เมืองจัง)',
      address_text: masterStudent.address || '',
      visit_status: 'PENDING',
      sdq_risk_level: 'NORMAL',
      updated_at: new Date().toISOString(),
    };
    db.studentHomeVisitGis.push(found);
  }
  const rec: StudentHomeVisitGisEntity = found;

  // Extract coordinates from pasted Google Maps URL if explicit lat/lng not changed
  const parsedFromUrl = parseLatLngFromGoogleMapsUrl(p.google_maps_url);
  if (typeof p.latitude === 'number' && typeof p.longitude === 'number') {
    rec.latitude = Number(p.latitude.toFixed(6));
    rec.longitude = Number(p.longitude.toFixed(6));
    rec.coordinate_source = p.coordinate_source || 'VERIFIED_GPS';
  } else if (parsedFromUrl) {
    rec.latitude = Number(parsedFromUrl.lat.toFixed(6));
    rec.longitude = Number(parsedFromUrl.lng.toFixed(6));
    rec.coordinate_source = 'VERIFIED_GPS';
  } else if (p.coordinate_source) {
    rec.coordinate_source = p.coordinate_source;
  }

  if (p.google_maps_url !== undefined) {
    rec.google_maps_url = p.google_maps_url.trim() || `https://www.google.com/maps?q=${rec.latitude},${rec.longitude}`;
  } else if (typeof p.latitude === 'number' && typeof p.longitude === 'number') {
    rec.google_maps_url = `https://www.google.com/maps?q=${rec.latitude},${rec.longitude}`;
  }

  if (p.moo_no !== undefined && p.moo_no.trim()) {
    rec.moo_no = p.moo_no.trim();
    const zone = VILLAGE_ZONE_MAP.get(rec.moo_no);
    if (!p.village_name && zone) {
      rec.village_name = zone.village_name;
    }
  }
  if (p.service_village_key !== undefined) {
    rec.service_village_key = p.service_village_key;
    const svcDef = SERVICE_AREA_DEF_MAP.get(p.service_village_key);
    if (p.service_village_key === 'other') {
      rec.other_village_name = (p.other_village_name || '').trim();
      if (rec.other_village_name && !p.village_name) rec.village_name = rec.other_village_name;
    } else if (svcDef) {
      rec.other_village_name = '';
      if (!p.village_name) rec.village_name = svcDef.shortTh;
    }
  } else if (p.other_village_name !== undefined) {
    rec.other_village_name = p.other_village_name.trim();
  }
  if (p.village_name !== undefined && p.village_name.trim()) {
    rec.village_name = p.village_name.trim();
  }
  if (p.address_text !== undefined) {
    rec.address_text = p.address_text.trim();
    masterStudent.address = rec.address_text;
  }
  if (p.house_photo_url !== undefined) rec.house_photo_url = p.house_photo_url;
  if (p.student_photo_url !== undefined) masterStudent.photo_url = p.student_photo_url;
  if (p.phone !== undefined) {
    masterStudent.phone = p.phone.trim();
    masterStudent.guardian_phone = p.phone.trim();
  }
  if (p.guardian_name !== undefined) masterStudent.guardian_name = p.guardian_name.trim();
  if (p.visit_status !== undefined) rec.visit_status = p.visit_status;
  if (p.visit_date !== undefined) rec.visit_date = p.visit_date;
  if (p.visitor_name !== undefined) rec.visitor_name = p.visitor_name;
  if (p.sdq_risk_level !== undefined) rec.sdq_risk_level = p.sdq_risk_level;
  if (p.sdq_score !== undefined) rec.sdq_score = p.sdq_score;
  if (p.questionnaire_url !== undefined) rec.questionnaire_url = p.questionnaire_url.trim();
  if (p.questionnaire_completed !== undefined) rec.questionnaire_completed = p.questionnaire_completed;
  if (p.living_with !== undefined) rec.living_with = p.living_with;
  if (p.housing_type !== undefined) rec.housing_type = p.housing_type;
  if (p.travel_mode !== undefined) rec.travel_mode = p.travel_mode;
  if (p.household_income_band !== undefined) rec.household_income_band = p.household_income_band;
  if (p.internet_access !== undefined) rec.internet_access = p.internet_access;
  if (p.support_needs !== undefined) rec.support_needs = p.support_needs;
  if (p.family_note !== undefined) rec.family_note = p.family_note;
  if (p.summary_note !== undefined) rec.summary_note = p.summary_note;

  const nowIso = new Date().toISOString();
  rec.updated_at = nowIso;
  masterStudent.updated_at = nowIso;

  saveDb(db);
  logAudit(
    req.authUser!,
    'UPDATE',
    'CLASSROOM',
    'home_visit_gis',
    `อัปเดตพิกัด GIS/เยี่ยมบ้าน ${masterStudent.full_name} (${masterStudent.grade_level}) [${rec.latitude}, ${rec.longitude}]`,
    studentId
  );

  res.json({ ok: true, record: rec, extractedFromUrl: Boolean(parsedFromUrl) });
});

const updateCenterSchema = z.object({
  school_name: z.string().min(2).max(160),
  address: z.string().max(300).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  default_cluster_radius_km: z.number().min(0.15).max(5).optional(),
});

/**
 * PUT /api/home-visits-gis/school-center
 * Super Admin can update the school landmark name & center GPS coordinate.
 */
homeVisitGisRouter.put('/school-center', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const access = resolveTeacherAccessScope(req, db);
  if (!access.isSuperAdmin) {
    res.status(403).json({ ok: false, error: 'เฉพาะ Super Admin เท่านั้นที่แก้ไขจุดศูนย์กลางโรงเรียนได้' });
    return;
  }

  const parsed = updateCenterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: 'ข้อมูลพิกัดโรงเรียนไม่ถูกต้อง' });
    return;
  }

  const prev = db.schoolGisCenter || DEFAULT_SCHOOL_GIS_CENTER;
  db.schoolGisCenter = {
    ...prev,
    school_name: parsed.data.school_name.trim(),
    address: parsed.data.address?.trim() ?? prev.address,
    latitude: Number(parsed.data.latitude.toFixed(6)),
    longitude: Number(parsed.data.longitude.toFixed(6)),
    default_cluster_radius_km:
      parsed.data.default_cluster_radius_km ?? prev.default_cluster_radius_km,
    updated_at: new Date().toISOString(),
  };

  saveDb(db);
  logAudit(
    req.authUser!,
    'UPDATE',
    'CLASSROOM',
    'school_gis_center',
    `ปรับจุดศูนย์กลาง GIS: ${db.schoolGisCenter.school_name} (${db.schoolGisCenter.latitude}, ${db.schoolGisCenter.longitude})`
  );

  res.json({ ok: true, schoolCenter: db.schoolGisCenter });
});

/**
 * POST /api/home-visits-gis/autofetch-school-db
 * Auto-fetches & syncs the authentic โรงเรียนบ้านหาดเค็ด school profile (18.888579, 100.824166,
 * OBEC code 1055250417) and aligns all active students from the master school DB onto the
 * 5 authentic ต.เมืองจัง service villages without overwriting manually verified GPS pins.
 */
homeVisitGisRouter.post('/autofetch-school-db', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const result = syncAuthenticSchoolGisDatabase(db);
  saveDb(db);
  logAudit(
    req.authUser!,
    'UPDATE',
    'CLASSROOM',
    'home_visit_gis_autofetch',
    `Auto-Fetch ฐานข้อมูลโรงเรียนจริง ${AUTHENTIC_HADKET_SCHOOL_DB.school_name} (${AUTHENTIC_HADKET_SCHOOL_DB.school_code_obec}) · ซิงค์นักเรียน ${result.totalSyncedStudents} คน`
  );
  res.json({
    ok: true,
    schoolCenter: db.schoolGisCenter,
    schoolCodeObec: AUTHENTIC_HADKET_SCHOOL_DB.school_code_obec,
    schoolCodeSmis: AUTHENTIC_HADKET_SCHOOL_DB.school_code_smis,
    reanchoredCount: result.reanchoredCount,
    totalSyncedStudents: result.totalSyncedStudents,
  });
});
