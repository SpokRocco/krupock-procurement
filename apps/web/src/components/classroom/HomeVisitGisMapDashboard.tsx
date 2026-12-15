import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Brain,
  Building2,
  Camera,
  ClipboardList,
  Compass,
  CreditCard,
  Crosshair,
  Database,
  ExternalLink,
  Eye,
  Globe,
  HeartHandshake,
  Home,
  Layers,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  PiggyBank,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Route,
  Save,
  School,
  Search,
  Settings2,
  Smile,
  Sparkles,
  Square,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { resizeImageFileToDataUrl } from '../../lib/imageResizeHelper';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { StudentIdQuickViewModal, type StudentQuickViewProfile } from './StudentIdQuickViewModal';

// ============================================================================
// Types (mirror /api/home-visits-gis/overview)
// ============================================================================
type VisitStatus = 'PENDING' | 'VISITED' | 'FOLLOW_UP';
type SdqRisk = 'NORMAL' | 'RISK' | 'PROBLEM';
type CoordSource = 'VERIFIED_GPS' | 'ADDRESS_MOOBAN' | 'ESTIMATED';
type ServiceAreaKey = 'muang_luang_m1' | 'had_ket' | 'mai_samakkhi' | 'sop_yao' | 'other';
type PinIconStyle = 'classic' | 'gender_avatar';

const SERVICE_AREA_OPTIONS: ReadonlyArray<{ key: ServiceAreaKey; label: string; short: string; color: string }> = [
  { key: 'muang_luang_m1', label: '1. บ้านเมืองหลวง หมู่ 1', short: 'บ้านเมืองหลวง หมู่ 1', color: '#8b5cf6' },
  { key: 'had_ket', label: '2. บ้านหาดเค็ด', short: 'บ้านหาดเค็ด', color: '#10b981' },
  { key: 'mai_samakkhi', label: '3. บ้านใหม่สามัคคี', short: 'บ้านใหม่สามัคคี', color: '#ec4899' },
  { key: 'sop_yao', label: '4. บ้านสบยาว', short: 'บ้านสบยาว', color: '#f59e0b' },
  { key: 'other', label: '5. อื่น ๆ (นอก 4 หมู่บ้านหลัก)', short: 'หมู่บ้านอื่น ๆ', color: '#0ea5e9' },
];

interface GisStudent {
  student_id: string;
  student_code: string;
  national_id_masked: string;
  prefix: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: 'M' | 'F';
  birth_date_th: string;
  grade_level: string;
  room_number: string;
  student_number: number;
  phone: string;
  guardian_name: string;
  guardian_phone: string;
  photo_url: string;
  latitude: number;
  longitude: number;
  coordinate_source: CoordSource;
  moo_no: string;
  village_name: string;
  service_village_key?: ServiceAreaKey;
  service_village_label?: string;
  service_village_short?: string;
  service_village_color?: string;
  other_village_name?: string;
  address_text: string;
  google_maps_url: string;
  google_maps_nav_url: string;
  google_street_view_url: string;
  google_maps_3d_url?: string;
  house_photo_url: string;
  visit_status: VisitStatus;
  visit_date: string;
  visitor_name: string;
  sdq_risk_level: SdqRisk;
  sdq_score: number;
  questionnaire_url: string;
  questionnaire_completed: boolean;
  living_with: string;
  housing_type: string;
  travel_mode: string;
  household_income_band: string;
  internet_access: string;
  support_needs: string;
  family_note: string;
  summary_note: string;
  mi_assessed?: boolean;
  mi_top_domain_key?: string | null;
  mi_top_domain_label?: string;
  mi_top_domain_short?: string;
  mi_top_domain_emoji?: string;
  mi_top_domain_color?: string;
  mi_top_pct?: number;
  mi_passed_domains?: string[];
  mi_activity_suggestion?: string;
  distance_km: number;
  bearing_deg: number;
  direction_th: string;
  cluster_id: string;
  cluster_color: string;
  cluster_label: string;
}

interface ServiceAreaSubVillageDto {
  village_name: string;
  student_count: number;
  male_count: number;
  female_count: number;
  visited_count: number;
  sdq_attention_count: number;
  student_ids: string[];
  google_maps_route_url: string;
}

interface ServiceAreaGroupDto {
  key: ServiceAreaKey;
  order: number;
  labelTh: string;
  shortTh: string;
  color: string;
  description: string;
  student_count: number;
  male_count: number;
  female_count: number;
  visited_count: number;
  pending_count: number;
  follow_up_count: number;
  sdq_normal: number;
  sdq_risk: number;
  sdq_problem: number;
  top_mi_label: string;
  student_ids: string[];
  google_maps_route_url: string;
  sub_villages: ServiceAreaSubVillageDto[];
}

interface MiActivityGroupDto {
  domain_key: string;
  nameTh: string;
  shortTh: string;
  emoji: string;
  colorHex: string;
  student_count: number;
  sdq_care_count: number;
  top_villages: Array<{ name: string; count: number }>;
  recommended_area_activity: string;
  recommended_homeroom_action: string;
  student_ids: string[];
}

interface HomeroomPlanDto {
  area_key: ServiceAreaKey;
  area_label: string;
  color: string;
  student_count: number;
  sdq_attention_count: number;
  assessed_mi_count: number;
  dominant_domains: Array<{ key: string; label: string; count: number; activity: string }>;
  homeroom_activity_plan: string;
  buddy_care_strategy: string;
}

interface GisCluster {
  id: string;
  label: string;
  subtitle: string;
  moo_no: string;
  color: string;
  centroid_lat: number;
  centroid_lng: number;
  spread_km: number;
  avg_distance_km: number;
  max_distance_km: number;
  student_count: number;
  visited_count: number;
  pending_count: number;
  follow_up_count: number;
  sdq_normal: number;
  sdq_risk: number;
  sdq_problem: number;
  grade_breakdown: Record<string, number>;
  student_ids: string[];
  google_maps_route_url: string;
}

interface ServiceVillage {
  moo_no: string;
  village_name: string;
  short_label: string;
  center_lat: number;
  center_lng: number;
  color: string;
  direction_label: string;
}

interface SchoolCenter {
  school_name: string;
  address: string;
  subdistrict: string;
  district: string;
  province: string;
  latitude: number;
  longitude: number;
  default_cluster_radius_km: number;
}

interface SchoolDatabaseProfile {
  schoolName: string;
  schoolCodeObec: string;
  schoolCodeSmis: string;
  affiliation: string;
  address: string;
  directorName: string;
  academicYear: string;
  semester: string;
  totalSchoolStudents: number;
  totalSchoolTeachers: number;
  serviceVillageCount: number;
  googleMapsSchoolUrl: string;
  googleMaps3dUrl: string;
}

interface GisOverviewDto {
  ok: boolean;
  access: { isSuperAdmin: boolean; role: string; allowedGrades: string[]; totalInScope: number };
  mode: 'village' | 'proximity';
  radiusKm: number;
  schoolCenter: SchoolCenter;
  schoolDatabaseProfile?: SchoolDatabaseProfile;
  serviceVillages: ServiceVillage[];
  serviceAreaGroups?: ServiceAreaGroupDto[];
  miActivityGroups?: MiActivityGroupDto[];
  homeroomPlans?: HomeroomPlanDto[];
  distanceRingsKm: number[];
  gradeCounts: Record<string, number>;
  summary: {
    totalStudents: number;
    visitedCount: number;
    followUpCount: number;
    pendingCount: number;
    visitedPct: number;
    verifiedGpsCount: number;
    withHousePhotoCount: number;
    withStudentPhotoCount: number;
    sdqNormal: number;
    sdqRisk: number;
    sdqProblem: number;
    miAssessedCount?: number;
    maleCount?: number;
    femaleCount?: number;
    clusterCount: number;
    avgDistanceKm: number;
    maxDistanceKm: number;
  };
  clusters: GisCluster[];
  students: GisStudent[];
}

// ============================================================================
// Constants & GIS math (Web Mercator, same projection as Google Maps)
// ============================================================================
const GRADE_ORDER = ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];
const TILE = 256;
const MAP_Z = 15;
const STAGE = 1280;

const VISIT_META: Record<VisitStatus, { label: string; color: string; cls: string }> = {
  VISITED: { label: 'เยี่ยมแล้ว', color: '#10b981', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' },
  FOLLOW_UP: { label: 'ติดตามซ้ำ', color: '#f59e0b', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' },
  PENDING: { label: 'รอเยี่ยม', color: '#64748b', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200' },
};

const SDQ_META: Record<SdqRisk, { label: string; color: string; cls: string }> = {
  NORMAL: { label: 'SDQ ปกติ', color: '#10b981', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
  RISK: { label: 'SDQ เสี่ยง', color: '#f59e0b', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  PROBLEM: { label: 'SDQ มีปัญหา', color: '#e11d48', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
};

const COORD_META: Record<CoordSource, string> = {
  VERIFIED_GPS: 'GPS ยืนยันแล้ว',
  ADDRESS_MOOBAN: 'อ้างอิงที่อยู่ (หมู่บ้าน)',
  ESTIMATED: 'พิกัดประมาณการ',
};

type Basemap =
  | 'google_hybrid'
  | 'google_satellite'
  | 'google_roadmap'
  | 'google_terrain'
  | 'esri_satellite'
  | 'vector';

const BASEMAP_URL: Record<Exclude<Basemap, 'vector'>, (x: number, y: number, z: number) => string> = {
  google_hybrid: (x, y, z) => `https://mt1.google.com/vt/lyrs=y&hl=th&x=${x}&y=${y}&z=${z}`,
  google_satellite: (x, y, z) => `https://mt1.google.com/vt/lyrs=s&hl=th&x=${x}&y=${y}&z=${z}`,
  google_roadmap: (x, y, z) => `https://mt1.google.com/vt/lyrs=m&hl=th&x=${x}&y=${y}&z=${z}`,
  google_terrain: (x, y, z) => `https://mt1.google.com/vt/lyrs=p&hl=th&x=${x}&y=${y}&z=${z}`,
  esri_satellite: (x, y, z) =>
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
};
const ESRI_FALLBACK_TILE = (x: number, y: number, z: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const LABEL_OVERLAY_URL = (x: number, y: number, z: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${z}/${y}/${x}`;

function toStudentQuickViewProfile(s: GisStudent): StudentQuickViewProfile {
  return {
    id: s.student_id,
    student_code: s.student_code,
    full_name: s.full_name,
    prefix: s.prefix,
    first_name: s.first_name,
    last_name: s.last_name,
    gender: s.gender,
    national_id_masked: s.national_id_masked,
    birth_date_th: s.birth_date_th,
    grade_level: s.grade_level,
    room_number: s.room_number,
    student_number: s.student_number,
    status: 'ACTIVE',
    address: s.address_text,
    phone: s.phone,
    guardian_name: s.guardian_name,
    guardian_phone: s.guardian_phone,
    photo_url: s.photo_url,
    latitude: s.latitude,
    longitude: s.longitude,
    moo_no: s.moo_no,
    village_name: s.village_name,
    distance_km: s.distance_km,
    direction_th: s.direction_th,
    visit_status: s.visit_status,
    sdq_risk_level: s.sdq_risk_level,
    sdq_score: s.sdq_score,
    house_photo_url: s.house_photo_url,
    google_maps_url: s.google_maps_url,
    google_maps_nav_url: s.google_maps_nav_url,
    google_street_view_url: s.google_street_view_url,
  };
}

function projectPx(lat: number, lng: number, z = MAP_Z): { x: number; y: number } {
  const scale = TILE * 2 ** z;
  const sin = Math.sin((lat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function kmPerPx(lat: number, z = MAP_Z): number {
  return (40075.016686 * Math.cos((lat * Math.PI) / 180)) / (TILE * 2 ** z);
}

function parseLatLngInput(input: string): { lat: number; lng: number } | null {
  const raw = input.trim();
  if (!raw) return null;
  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|query|destination)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i,
    /^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat, lng };
      }
    }
  }
  return null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ============================================================================
// Cute Thai Student Boy / Girl SVG Vector Icon + Classic Avatar
// ============================================================================
const GenderPinAvatar: React.FC<{ gender: 'M' | 'F'; size: number; ring?: string }> = ({
  gender,
  size,
  ring,
}) => (
  <div
    className="rounded-full flex items-center justify-center overflow-hidden shrink-0"
    style={{
      width: size,
      height: size,
      background:
        gender === 'F'
          ? 'linear-gradient(145deg, #fce7f3 0%, #fbcfe8 55%, #f472b6 100%)'
          : 'linear-gradient(145deg, #e0f2fe 0%, #bae6fd 55%, #38bdf8 100%)',
      boxShadow: ring ? `0 0 0 2.5px ${ring}` : undefined,
    }}
    title={gender === 'F' ? 'นักเรียนหญิง' : 'นักเรียนชาย'}
  >
    {gender === 'F' ? (
      <svg viewBox="0 0 64 64" width={size} height={size} aria-label="นักเรียนหญิง">
        {/* Hair pigtails + bob */}
        <circle cx="13" cy="28" r="7.5" fill="#1e293b" />
        <circle cx="51" cy="28" r="7.5" fill="#1e293b" />
        <path d="M16 32 C16 14 48 14 48 32 L48 41 C48 44 45 45 42 45 L22 45 C19 45 16 44 16 41 Z" fill="#1e293b" />
        {/* Hair bows */}
        <circle cx="17" cy="22" r="3.4" fill="#ec4899" />
        <circle cx="47" cy="22" r="3.4" fill="#ec4899" />
        {/* Face */}
        <circle cx="32" cy="31" r="13" fill="#fde6d2" />
        {/* Bangs */}
        <path d="M19 28 C21 19 43 19 45 28 C41 24 36 23 32 24 C28 23 23 24 19 28 Z" fill="#1e293b" />
        {/* Eyes & cheeks */}
        <circle cx="27" cy="32" r="1.9" fill="#0f172a" />
        <circle cx="37" cy="32" r="1.9" fill="#0f172a" />
        <circle cx="27.6" cy="31.3" r="0.6" fill="#ffffff" />
        <circle cx="37.6" cy="31.3" r="0.6" fill="#ffffff" />
        <ellipse cx="23.5" cy="35.2" rx="2.4" ry="1.4" fill="#fda4af" opacity="0.85" />
        <ellipse cx="40.5" cy="35.2" rx="2.4" ry="1.4" fill="#fda4af" opacity="0.85" />
        {/* Smile */}
        <path d="M28.5 36.8 Q32 40 35.5 36.8" fill="none" stroke="#be123c" strokeWidth="1.7" strokeLinecap="round" />
        {/* White Thai girl uniform + navy sailor collar & bow */}
        <path d="M15 62 C16 49 23 45 32 45 C41 45 48 49 49 62 Z" fill="#ffffff" />
        <path d="M22 46 L32 54 L42 46 L39 45 L32 50 L25 45 Z" fill="#1d4ed8" />
        <path d="M29 53 L32 51 L35 53 L33.5 56.5 L30.5 56.5 Z" fill="#ec4899" />
      </svg>
    ) : (
      <svg viewBox="0 0 64 64" width={size} height={size} aria-label="นักเรียนชาย">
        {/* Neat short boy hair */}
        <path d="M17 30 C17 14 47 14 47 30 C47 22 40 18 32 18 C24 18 17 22 17 30 Z" fill="#0f172a" />
        {/* Ears */}
        <circle cx="19" cy="32" r="3" fill="#fcd8bc" />
        <circle cx="45" cy="32" r="3" fill="#fcd8bc" />
        {/* Face */}
        <circle cx="32" cy="31" r="13.2" fill="#fde6d2" />
        {/* Top hair tuft */}
        <path d="M19 28 C20 17 44 17 45 28 C41 23 36 22 32 23 C28 21 23 23 19 28 Z" fill="#0f172a" />
        {/* Eyes & cheeks */}
        <circle cx="27" cy="32" r="1.9" fill="#0f172a" />
        <circle cx="37" cy="32" r="1.9" fill="#0f172a" />
        <circle cx="27.6" cy="31.3" r="0.6" fill="#ffffff" />
        <circle cx="37.6" cy="31.3" r="0.6" fill="#ffffff" />
        <ellipse cx="23.5" cy="35.3" rx="2.2" ry="1.3" fill="#fb7185" opacity="0.55" />
        <ellipse cx="40.5" cy="35.3" rx="2.2" ry="1.3" fill="#fb7185" opacity="0.55" />
        {/* Smile */}
        <path d="M28.2 36.8 Q32 40.2 35.8 36.8" fill="none" stroke="#9a3412" strokeWidth="1.7" strokeLinecap="round" />
        {/* Crisp white Thai boy shirt + navy collar & pocket emblem */}
        <path d="M14 62 C15 49 23 45 32 45 C41 45 49 49 50 62 Z" fill="#ffffff" />
        <path d="M25 45 L32 52 L39 45 L36 44.5 L32 48.5 L28 44.5 Z" fill="#0284c7" />
        <line x1="32" y1="52" x2="32" y2="62" stroke="#cbd5e1" strokeWidth="1.2" />
        <rect x="37" y="53" width="6" height="4.5" rx="1" fill="#e0f2fe" stroke="#0284c7" strokeWidth="0.8" />
      </svg>
    )}
  </div>
);

// ============================================================================
// Mini Student Smart ID Card (used in hover popup & drawer header)
// ============================================================================
const StudentAvatar: React.FC<{
  s: GisStudent;
  size: number;
  ring?: string;
  iconStyle?: PinIconStyle;
}> = ({ s, size, ring, iconStyle = 'classic' }) => {
  if (iconStyle === 'gender_avatar') {
    return <GenderPinAvatar gender={s.gender} size={size} ring={ring} />;
  }
  return s.photo_url ? (
    <img
      src={s.photo_url}
      alt={s.full_name}
      className="rounded-full object-cover bg-white shrink-0"
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2.5px ${ring}` : undefined }}
      draggable={false}
    />
  ) : (
    <div
      className="rounded-full flex items-center justify-center font-black text-white shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: s.gender === 'F' ? 'linear-gradient(135deg,#f472b6,#a855f7)' : 'linear-gradient(135deg,#38bdf8,#6366f1)',
        boxShadow: ring ? `0 0 0 2.5px ${ring}` : undefined,
      }}
    >
      {(s.first_name || s.full_name).replace(/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)/, '').charAt(0)}
    </div>
  );
};

const SmartIdMiniCard: React.FC<{ s: GisStudent; schoolName: string; gradeLabel: string }> = ({
  s,
  schoolName,
  gradeLabel,
}) => (
  <div className="w-[300px] rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 text-[11px]">
    <div
      className="px-3 py-2 text-white flex items-center justify-between"
      style={{ background: `linear-gradient(120deg, ${s.cluster_color}, #312e81)` }}
    >
      <div className="font-black leading-tight">
        บัตรประจำตัวนักเรียน
        <div className="text-[9.5px] font-semibold opacity-90">{schoolName}</div>
      </div>
      <span className="px-2 py-0.5 rounded-full bg-white/25 font-black text-[10px]">{s.cluster_label}</span>
    </div>
    <div className="p-3 flex gap-3">
      <div className="flex flex-col items-center gap-1.5">
        {s.photo_url ? (
          <img src={s.photo_url} alt="" className="w-[64px] h-[80px] rounded-lg object-cover border border-slate-200" />
        ) : (
          <div className="w-[64px] h-[80px] rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
            <StudentAvatar s={s} size={46} />
          </div>
        )}
        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">{s.student_code}</span>
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="font-black text-[12.5px] text-slate-900 dark:text-white leading-snug">{s.full_name}</div>
        <div className="text-slate-600 dark:text-slate-300">
          ชั้น <b>{gradeLabel}</b> · เลขที่ {s.student_number}
        </div>
        <div className="text-slate-500 font-mono text-[10px]">ปชช. {s.national_id_masked}</div>
        {s.phone && (
          <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
            <Phone className="w-3 h-3" /> {s.phone}
          </div>
        )}
        <div className="flex flex-wrap gap-1 pt-1">
          <span className={`px-1.5 py-0.5 rounded-full font-bold text-[9.5px] ${VISIT_META[s.visit_status].cls}`}>
            {VISIT_META[s.visit_status].label}
          </span>
          <span className={`px-1.5 py-0.5 rounded-full font-bold text-[9.5px] ${SDQ_META[s.sdq_risk_level].cls}`}>
            {SDQ_META[s.sdq_risk_level].label}
          </span>
          {s.service_village_short && (
            <span
              className="px-1.5 py-0.5 rounded-full font-bold text-[9.5px] text-white"
              style={{ background: s.service_village_color || '#0ea5e9' }}
            >
              {s.service_village_key === 'other' && s.other_village_name
                ? `อื่น ๆ: ${s.other_village_name}`
                : s.service_village_short}
            </span>
          )}
        </div>
        {s.mi_top_domain_short && (
          <div className="pt-1">
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold text-[9.5px] border"
              style={{
                color: s.mi_assessed ? s.mi_top_domain_color || '#4f46e5' : '#64748b',
                borderColor: s.mi_assessed ? `${s.mi_top_domain_color || '#4f46e5'}55` : '#cbd5e1',
                background: s.mi_assessed ? `${s.mi_top_domain_color || '#4f46e5'}12` : '#f8fafc',
              }}
            >
              <span>{s.mi_top_domain_emoji || '🧠'}</span>
              <span>
                {s.mi_assessed
                  ? `เด่น: ${s.mi_top_domain_short} (${s.mi_top_pct || 0}%)`
                  : 'รอประเมินวัดแวว 8 ด้าน'}
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
    <div className="px-3 pb-3 flex gap-2.5">
      {s.house_photo_url ? (
        <img src={s.house_photo_url} alt="บ้านนักเรียน" className="w-[96px] h-[64px] rounded-lg object-cover border border-slate-200" />
      ) : (
        <div className="w-[96px] h-[64px] rounded-lg bg-gradient-to-br from-emerald-50 to-sky-50 dark:from-slate-800 dark:to-slate-800 border border-dashed border-emerald-300 dark:border-slate-600 flex flex-col items-center justify-center text-emerald-700 dark:text-slate-300">
          <Home className="w-5 h-5" />
          <span className="text-[9px] font-bold">ยังไม่มีรูปบ้าน</span>
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-0.5 text-slate-600 dark:text-slate-300">
        <div className="font-bold text-slate-800 dark:text-slate-100 line-clamp-2 leading-snug">{s.address_text}</div>
        <div>
          ห่างโรงเรียน <b className="text-indigo-700 dark:text-indigo-300">{s.distance_km.toFixed(2)} กม.</b> · ทิศ{s.direction_th}
        </div>
        <div className="font-mono text-[9.5px] text-slate-400">
          {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)} · {COORD_META[s.coordinate_source]}
        </div>
      </div>
    </div>
    <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/70 text-[9.5px] text-slate-500 text-center font-bold">
      คลิกที่หมุดเพื่อเปิดข้อมูลเยี่ยมบ้าน · แบบสอบถาม · นำทาง Google Maps
    </div>
  </div>
);

// ============================================================================
// Main Dashboard
// ============================================================================
export const HomeVisitGisMapDashboard: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  const qc = useQueryClient();
  const { formatGrade } = useSiteSettings();

  // Server-side query params
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [clusterMode, setClusterMode] = useState<'village' | 'proximity'>('village');
  const [radiusKm, setRadiusKm] = useState(0.65);

  // Client-side filters
  const [viewMode, setViewMode] = useState<'gis' | 'google' | 'clusters' | 'mi_homeroom' | 'service_villages'>('gis');
  const [colorBy, setColorBy] = useState<'cluster' | 'service_area' | 'mi' | 'visit' | 'sdq'>('cluster');
  const [pinIconStyle, setPinIconStyle] = useState<PinIconStyle>('gender_avatar');
  const [visitFilter, setVisitFilter] = useState<'ALL' | VisitStatus>('ALL');
  const [sdqFilter, setSdqFilter] = useState<'ALL' | SdqRisk>('ALL');
  const [clusterFilter, setClusterFilter] = useState('ALL');
  const [serviceAreaFilter, setServiceAreaFilter] = useState<'ALL' | ServiceAreaKey>('ALL');
  const [miFilter, setMiFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // 2D / 2.5D / 3D Google Maps GIS camera
  const [basemap, setBasemap] = useState<Basemap>('google_hybrid');
  const [showLabels, setShowLabels] = useState(true);
  const [tilt, setTilt] = useState(56);
  const [rotate, setRotate] = useState(-18);
  const [zoom, setZoom] = useState(1.05);
  const [pan, setPan] = useState({ x: 0, y: 36 });
  const [showRings, setShowRings] = useState(true);
  const [showHalos, setShowHalos] = useState(true);
  const [show3dPillars, setShow3dPillars] = useState(true);

  // Interaction
  const [hover, setHover] = useState<{ s: GisStudent; x: number; y: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quickViewStudent, setQuickViewStudent] = useState<StudentQuickViewProfile | null>(null);
  const [googleTarget, setGoogleTarget] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [googleLayer, setGoogleLayer] = useState<'k' | 'm'>('k');
  const [toast, setToast] = useState('');
  const [centerEditOpen, setCenterEditOpen] = useState(false);

  const autofetchSchoolDbMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        schoolCodeObec: string;
        reanchoredCount: number;
        totalSyncedStudents: number;
      }>('/home-visits-gis/autofetch-school-db', { method: 'POST' }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['home-visits-gis'] });
      showToast(
        `Auto-Fetch ฐานข้อมูลจริง โรงเรียนบ้านหาดเค็ด (${res.schoolCodeObec}) สำเร็จ! ซิงค์นักเรียน ${res.totalSyncedStudents} คนครบ 5 หมู่บ้าน ต.เมืองจัง`
      );
    },
    onError: (e: unknown) => showToast(e instanceof Error ? e.message : 'Auto-Fetch ไม่สำเร็จ'),
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ px: number; py: number; mode: 'pan' | 'rotate'; startPan: { x: number; y: number }; startRot: number; startTilt: number } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['home-visits-gis', gradeFilter, clusterMode, radiusKm],
    queryFn: () =>
      apiRequest<GisOverviewDto>(
        `/home-visits-gis/overview?grade=${encodeURIComponent(gradeFilter)}&mode=${clusterMode}&radiusKm=${radiusKm}`
      ),
    placeholderData: (prev) => prev,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const center = data?.schoolCenter;
  const schoolPx = useMemo(
    () => (center ? projectPx(center.latitude, center.longitude) : { x: 0, y: 0 }),
    [center]
  );
  const stageLeft = schoolPx.x - STAGE / 2;
  const stageTop = schoolPx.y - STAGE / 2;
  const pxPerKm = center ? 1 / kmPerPx(center.latitude) : 220;

  const toStage = (lat: number, lng: number) => {
    const p = projectPx(lat, lng);
    return { x: p.x - stageLeft, y: p.y - stageTop };
  };

  const tiles = useMemo(() => {
    if (!center) return [] as Array<{ key: string; x: number; y: number; left: number; top: number }>;
    const list: Array<{ key: string; x: number; y: number; left: number; top: number }> = [];
    const x0 = Math.floor(stageLeft / TILE);
    const x1 = Math.floor((stageLeft + STAGE - 1) / TILE);
    const y0 = Math.floor(stageTop / TILE);
    const y1 = Math.floor((stageTop + STAGE - 1) / TILE);
    for (let tx = x0; tx <= x1; tx += 1) {
      for (let ty = y0; ty <= y1; ty += 1) {
        list.push({ key: `${tx}-${ty}`, x: tx, y: ty, left: tx * TILE - stageLeft, top: ty * TILE - stageTop });
      }
    }
    return list;
  }, [center, stageLeft, stageTop]);

  const students = data?.students || [];
  const visibleStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (visitFilter !== 'ALL' && s.visit_status !== visitFilter) return false;
      if (sdqFilter !== 'ALL' && s.sdq_risk_level !== sdqFilter) return false;
      if (clusterFilter !== 'ALL' && s.cluster_id !== clusterFilter) return false;
      if (serviceAreaFilter !== 'ALL' && s.service_village_key !== serviceAreaFilter) return false;
      if (miFilter !== 'ALL') {
        if (miFilter === 'ASSESSED' && !s.mi_assessed) return false;
        if (miFilter === 'UNASSESSED' && s.mi_assessed) return false;
        if (miFilter !== 'ASSESSED' && miFilter !== 'UNASSESSED') {
          const matchesDomain =
            s.mi_top_domain_key === miFilter || (s.mi_passed_domains || []).includes(miFilter);
          if (!matchesDomain) return false;
        }
      }
      if (q) {
        const hay = `${s.full_name} ${s.student_code} ${s.grade_level} ${s.village_name} ${s.service_village_label || ''} ${s.other_village_name || ''} ${s.mi_top_domain_label || ''} ${s.address_text}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, visitFilter, sdqFilter, clusterFilter, serviceAreaFilter, miFilter, search]);

  const selected = useMemo(
    () => students.find((s) => s.student_id === selectedId) || null,
    [students, selectedId]
  );

  const pinColor = (s: GisStudent) =>
    colorBy === 'visit'
      ? VISIT_META[s.visit_status].color
      : colorBy === 'sdq'
      ? SDQ_META[s.sdq_risk_level].color
      : colorBy === 'mi'
      ? s.mi_top_domain_color || '#64748b'
      : colorBy === 'service_area'
      ? s.service_village_color || '#0ea5e9'
      : s.cluster_color;

  // Reset cluster filter when clustering mode changes
  useEffect(() => {
    setClusterFilter('ALL');
  }, [clusterMode, radiusKm, gradeFilter]);

  // Non-passive wheel zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => clamp(Number((z * (e.deltaY > 0 ? 0.92 : 1.08)).toFixed(3)), 0.6, 2.8));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [viewMode, isLoading]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-map-ui]')) return;
    const mode: 'pan' | 'rotate' = e.shiftKey || e.button === 2 || e.ctrlKey ? 'rotate' : 'pan';
    dragRef.current = { px: e.clientX, py: e.clientY, mode, startPan: pan, startRot: rotate, startTilt: tilt };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setHover(null);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (d.mode === 'pan') {
      setPan({ x: d.startPan.x + dx, y: d.startPan.y + dy });
    } else {
      setRotate(clamp(Math.round(d.startRot + dx * 0.4), -180, 180));
      setTilt(clamp(Math.round(d.startTilt - dy * 0.25), 0, 62));
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  };

  /** Pan camera so a given lat/lng sits at screen center (approx. inverse of rotate+scale+tilt) */
  const focusOn = (lat: number, lng: number, nextZoom?: number) => {
    const p = toStage(lat, lng);
    const vx = p.x - STAGE / 2;
    const vy = p.y - STAGE / 2;
    const r = (rotate * Math.PI) / 180;
    const z = nextZoom ?? zoom;
    const rx = (vx * Math.cos(r) - vy * Math.sin(r)) * z;
    const ry = (vx * Math.sin(r) + vy * Math.cos(r)) * z * Math.cos((tilt * Math.PI) / 180);
    if (nextZoom) setZoom(nextZoom);
    setPan({ x: -rx, y: -ry });
  };

  const resetView = (mode: '2d' | '25d' | '3d') => {
    if (mode === '2d') {
      setTilt(0);
      setRotate(0);
      setZoom(0.9);
      setPan({ x: 0, y: 0 });
    } else if (mode === '25d') {
      setTilt(44);
      setRotate(-12);
      setZoom(0.98);
      setPan({ x: 0, y: 24 });
    } else {
      setTilt(58);
      setRotate(-22);
      setZoom(1.12);
      setPan({ x: 0, y: 42 });
      setShow3dPillars(true);
    }
  };

  const quickViewList = useMemo(
    () => visibleStudents.map(toStudentQuickViewProfile),
    [visibleStudents]
  );

  const openStudent = (s: GisStudent) => {
    setSelectedId(s.student_id);
    setHover(null);
  };

  // ==========================================================================
  // Rendering helpers
  // ==========================================================================
  if (isLoading && !data) {
    return (
      <div className="space-y-3">
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        <div className="h-[560px] rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }
  if (isError || !data || !center) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 p-5 text-sm font-bold text-rose-700 dark:text-rose-200">
        ไม่สามารถโหลดข้อมูลแผนที่ GIS เยี่ยมบ้านได้ กรุณาลองใหม่อีกครั้ง
      </div>
    );
  }

  const sm = data.summary;
  const schoolProfile = data.schoolDatabaseProfile;
  const is3dActive = tilt >= 50 && show3dPillars;
  const schoolStage = toStage(center.latitude, center.longitude);
  const gradeKeys = GRADE_ORDER.filter((g) => data.gradeCounts[g]);
  const selectedStage = selected ? toStage(selected.latitude, selected.longitude) : null;
  const billboard = `rotateZ(${-rotate}deg) rotateX(${-tilt}deg)`;
  const googleLat = googleTarget?.lat ?? selected?.latitude ?? center.latitude;
  const googleLng = googleTarget?.lng ?? selected?.longitude ?? center.longitude;
  const googleZoom = googleTarget || selected ? 17 : 15;
  const google3dDirectUrl = `https://www.google.com/maps/@${googleLat},${googleLng},320a,35y,0h,55t/data=!3m1!1e3`;

  const cw = containerRef.current?.clientWidth || 900;

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed top-5 right-5 z-[80] rounded-2xl bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold shadow-xl">
          {toast}
        </div>
      )}

      {/* ================= HEADER & KPI ================= */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-emerald-50 via-white to-sky-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[11px] font-black">
                Google Maps GIS · 2D / 2.5D / 3D · SDQ
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[11px] font-black inline-flex items-center gap-1">
                <Database className="w-3 h-3" />
                รหัส สพฐ. {schoolProfile?.schoolCodeObec || '1055250417'} · SMIS{' '}
                {schoolProfile?.schoolCodeSmis || '55010228'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black mt-1 text-slate-900 dark:text-white flex items-center gap-2">
              <MapIcon className="w-5 h-5 text-emerald-600" /> แผนที่บ้านนักเรียน {center.school_name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              พิกัดโรงเรียนจริง: {center.address} ({center.latitude.toFixed(6)}, {center.longitude.toFixed(6)}) ·{' '}
              นักเรียนในฐานข้อมูลโรงเรียน {schoolProfile?.totalSchoolStudents ?? sm.totalStudents} คน · ครู{' '}
              {schoolProfile?.totalSchoolTeachers ?? 0} ท่าน ·{' '}
              {data.access.isSuperAdmin ? 'Super Admin เห็นทุกช่วงชั้น' : `แสดงเฉพาะชั้น ${data.access.allowedGrades.join(', ')}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={autofetchSchoolDbMutation.isPending}
              onClick={() => autofetchSchoolDbMutation.mutate()}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-105 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${autofetchSchoolDbMutation.isPending ? 'animate-spin' : ''}`} />
              Auto-Fetch ฐานข้อมูลโรงเรียนจริง
            </button>
            <a
              href={schoolProfile?.googleMaps3dUrl || google3dDirectUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" /> Google Maps 3D
            </a>
            <a
              href={`https://www.google.com/maps?q=${center.latitude},${center.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
            >
              <School className="w-3.5 h-3.5 text-indigo-600" /> พิกัดโรงเรียน
            </a>
            {data.access.isSuperAdmin && (
              <button
                type="button"
                onClick={() => setCenterEditOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50"
              >
                <Settings2 className="w-3.5 h-3.5" /> ตั้งค่าจุดศูนย์กลาง
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { label: 'นักเรียนบนแผนที่', value: `${sm.totalStudents} คน`, sub: `${sm.clusterCount} กลุ่มบ้านใกล้กัน`, color: 'from-indigo-500 to-violet-500' },
            { label: 'เยี่ยมบ้านแล้ว', value: `${sm.visitedCount} คน`, sub: `${sm.visitedPct}% · ติดตาม ${sm.followUpCount}`, color: 'from-emerald-500 to-teal-500' },
            { label: 'รอเยี่ยมบ้าน', value: `${sm.pendingCount} คน`, sub: 'วางแผนตามสายหมู่บ้าน', color: 'from-slate-500 to-slate-600' },
            { label: 'SDQ เสี่ยง / มีปัญหา', value: `${sm.sdqRisk} / ${sm.sdqProblem}`, sub: `ปกติ ${sm.sdqNormal} คน`, color: 'from-amber-500 to-rose-500' },
            { label: 'ระยะทางเฉลี่ย', value: `${sm.avgDistanceKm} กม.`, sub: `ไกลสุด ${sm.maxDistanceKm} กม.`, color: 'from-sky-500 to-cyan-500' },
            { label: 'GPS ยืนยัน / รูปบ้าน', value: `${sm.verifiedGpsCount} / ${sm.withHousePhotoCount}`, sub: `มีรูปนักเรียน ${sm.withStudentPhotoCount}`, color: 'from-pink-500 to-fuchsia-500' },
          ].map((k) => (
            <div key={k.label} className={`rounded-xl p-2.5 text-white bg-gradient-to-br ${k.color} shadow-sm`}>
              <div className="text-[10.5px] font-bold opacity-90">{k.label}</div>
              <div className="text-base sm:text-lg font-black leading-tight">{k.value}</div>
              <div className="text-[10px] opacity-90">{k.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ================= FILTER BAR ================= */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl font-bold">
            {(
              [
                { k: 'gis', label: 'Google Maps GIS 2D / 2.5D / 3D', icon: Box, testId: 'gis-tab-map' },
                { k: 'google', label: 'Google Maps ฝังตรง + บัตร นร.', icon: MapIcon, testId: 'gis-tab-google' },
                { k: 'clusters', label: 'จัดกลุ่มสายเยี่ยมบ้าน', icon: Route, testId: 'gis-tab-clusters' },
                { k: 'mi_homeroom', label: 'พหุปัญญา & แผนโฮมรูม', icon: Brain, testId: 'gis-tab-mi-homeroom' },
                { k: 'service_villages', label: '4 หมู่บ้านบริการ & อื่น ๆ', icon: Building2, testId: 'gis-tab-service-villages' },
              ] as const
            ).map((v) => (
              <button
                key={v.k}
                type="button"
                data-testid={v.testId}
                onClick={() => setViewMode(v.k)}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === v.k ? 'bg-white dark:bg-slate-900 shadow-sm text-emerald-700 dark:text-emerald-300' : 'text-slate-500'
                }`}
              >
                <v.icon className="w-3.5 h-3.5" /> {v.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ รหัส หมู่บ้าน..."
              className="w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1.5"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-black text-slate-500 mr-1">ชั้น:</span>
          <button
            type="button"
            onClick={() => setGradeFilter('ALL')}
            className={`px-2.5 py-1 rounded-full font-bold cursor-pointer border ${
              gradeFilter === 'ALL' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
            }`}
          >
            ทั้งหมด ({data.access.totalInScope})
          </button>
          {gradeKeys.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGradeFilter(g)}
              className={`px-2.5 py-1 rounded-full font-bold cursor-pointer border ${
                gradeFilter === g ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}
            >
              {formatGrade(g, '1')} ({data.gradeCounts[g]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="inline-flex items-center gap-1.5">
            <span className="font-black text-slate-500">จัดกลุ่ม:</span>
            <select
              value={clusterMode}
              onChange={(e) => setClusterMode(e.target.value as 'village' | 'proximity')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
            >
              <option value="village">ตามหมู่บ้านในเขตบริการ</option>
              <option value="proximity">ตามระยะบ้านใกล้กัน (รัศมี)</option>
            </select>
          </label>
          {clusterMode === 'proximity' && (
            <label className="inline-flex items-center gap-1.5">
              <span className="font-bold text-slate-500">รัศมี {radiusKm.toFixed(2)} กม.</span>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="w-28 accent-emerald-600"
              />
            </label>
          )}
          <label className="inline-flex items-center gap-1.5">
            <span className="font-black text-slate-500">สีหมุด:</span>
            <select
              value={colorBy}
              onChange={(e) => setColorBy(e.target.value as 'cluster' | 'service_area' | 'mi' | 'visit' | 'sdq')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
            >
              <option value="cluster">ตามกลุ่มบ้าน/หมู่บ้าน</option>
              <option value="service_area">ตาม 4 หมู่บ้านบริการ &amp; อื่น ๆ</option>
              <option value="mi">ตามพหุปัญญา 8 ด้าน (สพฐ.)</option>
              <option value="visit">ตามสถานะเยี่ยมบ้าน</option>
              <option value="sdq">ตามผลคัดกรอง SDQ</option>
            </select>
          </label>
          <div
            data-testid="gis-pin-style-toggle"
            className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
          >
            <button
              type="button"
              onClick={() => setPinIconStyle('classic')}
              className={`px-2 py-1 rounded-md text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                pinIconStyle === 'classic'
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Users className="w-3 h-3" /> ไอคอนแบบเดิม
            </button>
            <button
              type="button"
              onClick={() => setPinIconStyle('gender_avatar')}
              className={`px-2 py-1 rounded-md text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                pinIconStyle === 'gender_avatar'
                  ? 'bg-white dark:bg-slate-900 text-pink-600 dark:text-pink-300 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Smile className="w-3 h-3" /> ไอคอนชาย/หญิง
            </button>
          </div>
          <select
            value={serviceAreaFilter}
            onChange={(e) => setServiceAreaFilter(e.target.value as 'ALL' | ServiceAreaKey)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
            title="กรองตามพื้นที่บริการ 4 หมู่บ้านหลักและอื่น ๆ"
          >
            <option value="ALL">ทุกหมู่บ้านบริการ (5 กลุ่ม)</option>
            {SERVICE_AREA_OPTIONS.map((opt) => {
              const cnt = (data.serviceAreaGroups || []).find((g) => g.key === opt.key)?.student_count ?? 0;
              return (
                <option key={opt.key} value={opt.key}>
                  {opt.label} ({cnt})
                </option>
              );
            })}
          </select>
          <select
            value={miFilter}
            onChange={(e) => setMiFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
            title="กรองตามความสามารถพหุปัญญา 8 ด้าน (สพฐ.)"
          >
            <option value="ALL">ทุกด้านพหุปัญญา (8 ด้าน)</option>
            <option value="ASSESSED">ประเมินวัดแววแล้ว ({sm.miAssessedCount ?? 0})</option>
            <option value="UNASSESSED">ยังไม่ประเมินวัดแวว</option>
            {(data.miActivityGroups || []).map((dom) => (
              <option key={dom.domain_key} value={dom.domain_key}>
                {dom.emoji} {dom.shortTh} ({dom.student_count})
              </option>
            ))}
          </select>
          <select
            value={clusterFilter}
            onChange={(e) => setClusterFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
          >
            <option value="ALL">ทุกกลุ่ม ({data.clusters.length})</option>
            {data.clusters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.student_count})
              </option>
            ))}
          </select>
          <select
            value={visitFilter}
            onChange={(e) => setVisitFilter(e.target.value as 'ALL' | VisitStatus)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
          >
            <option value="ALL">ทุกสถานะเยี่ยม</option>
            <option value="VISITED">เยี่ยมแล้ว</option>
            <option value="FOLLOW_UP">ติดตามซ้ำ</option>
            <option value="PENDING">รอเยี่ยม</option>
          </select>
          <select
            value={sdqFilter}
            onChange={(e) => setSdqFilter(e.target.value as 'ALL' | SdqRisk)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
          >
            <option value="ALL">ทุกผล SDQ</option>
            <option value="NORMAL">ปกติ</option>
            <option value="RISK">เสี่ยง</option>
            <option value="PROBLEM">มีปัญหา</option>
          </select>
          <span className="text-slate-400 font-bold">แสดง {visibleStudents.length} / {students.length} คน</span>
        </div>
      </div>

      {/* ================= MAIN VIEW ================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-9 space-y-2">
          {viewMode === 'gis' && (
            <div
              ref={containerRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={() => setHover(null)}
              onContextMenu={(e) => e.preventDefault()}
              className="relative h-[600px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 select-none touch-none"
              style={{
                perspective: '1500px',
                perspectiveOrigin: '50% 30%',
                background: 'radial-gradient(ellipse at 50% 0%, #bae6fd 0%, #e0f2fe 30%, #0f172a 140%)',
                cursor: dragRef.current ? 'grabbing' : 'grab',
              }}
            >
              {/* ---------- 3D STAGE ---------- */}
              <div
                className="absolute"
                style={{
                  width: STAGE,
                  height: STAGE,
                  left: '50%',
                  top: '50%',
                  marginLeft: -STAGE / 2,
                  marginTop: -STAGE / 2,
                  transformStyle: 'preserve-3d',
                  transform: `translate(${pan.x}px, ${pan.y}px) rotateX(${tilt}deg) rotateZ(${rotate}deg) scale(${zoom})`,
                  transition: dragRef.current ? 'none' : 'transform 0.35s ease-out',
                }}
              >
                {/* Vector GIS base (always beneath tiles / fallback) */}
                <svg width={STAGE} height={STAGE} className="absolute inset-0" style={{ background: '#ecfdf5' }}>
                  <defs>
                    <pattern id="gis-grid" width="64" height="64" patternUnits="userSpaceOnUse">
                      <path d="M 64 0 L 0 0 0 64" fill="none" stroke="#a7f3d0" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width={STAGE} height={STAGE} fill="url(#gis-grid)" />
                </svg>

                {basemap !== 'vector' &&
                  tiles.map((t) => (
                    <img
                      key={`${basemap}-${t.key}`}
                      src={BASEMAP_URL[basemap](t.x, t.y, MAP_Z)}
                      alt=""
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        if (!img.dataset.fallbackUsed && basemap !== 'esri_satellite') {
                          img.dataset.fallbackUsed = '1';
                          img.src = ESRI_FALLBACK_TILE(t.x, t.y, MAP_Z);
                        } else {
                          img.style.visibility = 'hidden';
                        }
                      }}
                      className="absolute pointer-events-none"
                      style={{ left: t.left, top: t.top, width: TILE, height: TILE }}
                    />
                  ))}
                {(basemap === 'esri_satellite' || basemap === 'google_satellite') &&
                  showLabels &&
                  tiles.map((t) => (
                    <img
                      key={`lbl-${t.key}`}
                      src={LABEL_OVERLAY_URL(t.x, t.y, MAP_Z)}
                      alt=""
                      draggable={false}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                      }}
                      className="absolute pointer-events-none opacity-85"
                      style={{ left: t.left, top: t.top, width: TILE, height: TILE }}
                    />
                  ))}

                {/* Ground overlays: rings, halos, route line */}
                <svg width={STAGE} height={STAGE} className="absolute inset-0 pointer-events-none">
                  {showHalos &&
                    data.clusters
                      .filter((c) => clusterFilter === 'ALL' || c.id === clusterFilter)
                      .map((c) => {
                        const p = toStage(c.centroid_lat, c.centroid_lng);
                        return (
                          <circle
                            key={c.id}
                            cx={p.x}
                            cy={p.y}
                            r={(c.spread_km + 0.07) * pxPerKm}
                            fill={c.color}
                            fillOpacity={0.16}
                            stroke={c.color}
                            strokeWidth={2.5}
                            strokeOpacity={0.85}
                          />
                        );
                      })}
                  {showRings &&
                    data.distanceRingsKm.map((km) => (
                      <g key={km}>
                        <circle
                          cx={schoolStage.x}
                          cy={schoolStage.y}
                          r={km * pxPerKm}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={2}
                          strokeDasharray="10 7"
                          strokeOpacity={0.95}
                        />
                        <circle
                          cx={schoolStage.x}
                          cy={schoolStage.y}
                          r={km * pxPerKm}
                          fill="none"
                          stroke="#4f46e5"
                          strokeWidth={1}
                          strokeDasharray="10 7"
                          strokeOpacity={0.7}
                        />
                        <rect
                          x={schoolStage.x - 26}
                          y={schoolStage.y - km * pxPerKm - 10}
                          width={52}
                          height={18}
                          rx={9}
                          fill="#4f46e5"
                          fillOpacity={0.88}
                        />
                        <text
                          x={schoolStage.x}
                          y={schoolStage.y - km * pxPerKm + 3}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight={800}
                          fill="#fff"
                        >
                          {km} กม.
                        </text>
                      </g>
                    ))}
                  {selectedStage && (
                    <line
                      x1={schoolStage.x}
                      y1={schoolStage.y}
                      x2={selectedStage.x}
                      y2={selectedStage.y}
                      stroke="#f43f5e"
                      strokeWidth={4}
                      strokeDasharray="12 8"
                      strokeLinecap="round"
                    />
                  )}
                </svg>

                {/* Village labels (billboards) */}
                {data.serviceVillages.map((v) => {
                  const p = toStage(v.center_lat, v.center_lng);
                  return (
                    <div
                      key={v.moo_no}
                      className="absolute pointer-events-none"
                      style={{ left: p.x, top: p.y - 46, transformStyle: 'preserve-3d' }}
                    >
                      <div
                        className="px-2.5 py-1 rounded-full text-[11px] font-black text-white whitespace-nowrap shadow-lg border border-white/70"
                        style={{
                          background: v.color,
                          transform: `translate(-50%, -100%) ${billboard}`,
                          transformOrigin: 'bottom center',
                        }}
                      >
                        {v.short_label}
                      </div>
                    </div>
                  );
                })}

                {/* School landmark (center) with 3D extruded beacon in 3D mode */}
                <div className="absolute" style={{ left: schoolStage.x, top: schoolStage.y, transformStyle: 'preserve-3d' }}>
                  {is3dActive && (
                    <div
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-indigo-400/80 bg-indigo-500/25 shadow-lg"
                      style={{ width: 52, height: 52 }}
                    />
                  )}
                  <div
                    className="flex flex-col items-center"
                    style={{
                      transform: `translate(-50%, -100%) ${billboard}`,
                      transformOrigin: 'bottom center',
                    }}
                  >
                    <div className="px-2.5 py-1 rounded-xl bg-indigo-700 text-white text-[11px] font-black shadow-xl whitespace-nowrap border-2 border-white flex items-center gap-1">
                      <School className="w-3.5 h-3.5" /> {center.school_name}
                    </div>
                    <div className="w-11 h-11 mt-1 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 border-[3px] border-white shadow-2xl flex items-center justify-center">
                      <School className="w-5 h-5 text-white" />
                    </div>
                    {is3dActive ? (
                      <div className="w-2.5 h-10 bg-gradient-to-b from-indigo-500 via-violet-500 to-indigo-900/80 rounded-b-full border-x border-white/50 shadow-xl -mt-1" />
                    ) : (
                      <div className="w-0 h-0 border-l-[7px] border-r-[7px] border-t-[11px] border-l-transparent border-r-transparent border-t-violet-600" />
                    )}
                  </div>
                </div>

                {/* Student home pins (billboards + 3D elevation pillars in 3D mode) */}
                {visibleStudents.map((s) => {
                  const p = toStage(s.latitude, s.longitude);
                  const col = pinColor(s);
                  const isSel = s.student_id === selectedId;
                  const pillarH = is3dActive
                    ? isSel
                      ? 38
                      : s.sdq_risk_level === 'PROBLEM'
                      ? 30
                      : s.sdq_risk_level === 'RISK'
                      ? 22
                      : 16
                    : 0;
                  return (
                    <div
                      key={s.student_id}
                      className="absolute"
                      style={{ left: p.x, top: p.y, transformStyle: 'preserve-3d', zIndex: isSel ? 30 : 10 }}
                    >
                      {is3dActive && (
                        <div
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                          style={{
                            width: isSel ? 22 : 14,
                            height: isSel ? 22 : 14,
                            background: `${col}55`,
                            border: `1.5px solid ${col}`,
                          }}
                        />
                      )}
                      <button
                        type="button"
                        data-map-ui="pin"
                        onMouseEnter={(e) => {
                          const cRect = containerRef.current?.getBoundingClientRect();
                          const r = e.currentTarget.getBoundingClientRect();
                          if (!cRect) return;
                          setHover({ s, x: r.left + r.width / 2 - cRect.left, y: r.top - cRect.top });
                        }}
                        onMouseLeave={() => setHover(null)}
                        onClick={() => openStudent(s)}
                        className="flex flex-col items-center cursor-pointer group"
                        style={{
                          transform: `translate(-50%, -100%) ${billboard} scale(${isSel ? 1.25 : 1})`,
                          transformOrigin: 'bottom center',
                        }}
                      >
                        <div
                          className="rounded-full p-[2.5px] shadow-lg group-hover:scale-125 transition-transform"
                          style={{ background: col }}
                        >
                          <StudentAvatar s={s} size={32} ring="#ffffff" iconStyle={pinIconStyle} />
                        </div>
                        {pillarH > 0 ? (
                          <div
                            className="w-[3px] rounded-b-full shadow-md -mt-[1px]"
                            style={{
                              height: pillarH,
                              background: `linear-gradient(to bottom, ${col}, #0f172a)`,
                            }}
                          />
                        ) : (
                          <div
                            className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[8px] border-l-transparent border-r-transparent -mt-[1px]"
                            style={{ borderTopColor: col }}
                          />
                        )}
                        {isSel && (
                          <span className="mt-0.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black whitespace-nowrap">
                            {s.first_name}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* ---------- SCREEN-SPACE UI ---------- */}
              {/* Hover Smart ID popup */}
              {hover && (
                <div
                  className="absolute z-40 pointer-events-none"
                  style={{
                    left: clamp(hover.x, 156, cw - 156),
                    top: hover.y < 330 ? hover.y + 52 : hover.y - 8,
                    transform: hover.y < 330 ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
                  }}
                >
                  <SmartIdMiniCard
                    s={hover.s}
                    schoolName={center.school_name}
                    gradeLabel={formatGrade(hover.s.grade_level, hover.s.room_number)}
                  />
                </div>
              )}

              {/* Camera controls */}
              <div
                data-map-ui="controls"
                className="absolute top-3 left-3 z-30 w-[246px] rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur border border-slate-200 dark:border-slate-700 shadow-xl p-2.5 space-y-2 text-[11px] cursor-default"
              >
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => resetView('2d')}
                    className={`py-1.5 rounded-lg font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                      tilt === 0 ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <Square className="w-3 h-3" /> 2D
                  </button>
                  <button
                    type="button"
                    onClick={() => resetView('25d')}
                    className={`py-1.5 rounded-lg font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                      tilt > 0 && tilt < 52 ? 'bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <Box className="w-3 h-3" /> 2.5D
                  </button>
                  <button
                    type="button"
                    onClick={() => resetView('3d')}
                    className={`py-1.5 rounded-lg font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                      tilt >= 52 ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <Globe className="w-3 h-3" /> 3D
                  </button>
                </div>
                <label className="block">
                  <div className="flex justify-between font-bold"><span>เอียงมุมมอง (Tilt)</span><span>{tilt}°</span></div>
                  <input type="range" min={0} max={64} value={tilt} onChange={(e) => setTilt(Number(e.target.value))} className="w-full accent-emerald-600" />
                </label>
                <label className="block">
                  <div className="flex justify-between font-bold"><span>หมุนแผนที่ (Rotate)</span><span>{rotate}°</span></div>
                  <input type="range" min={-180} max={180} value={rotate} onChange={(e) => setRotate(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
                <label className="block">
                  <div className="flex justify-between font-bold"><span>ซูม</span><span>{zoom.toFixed(2)}×</span></div>
                  <input type="range" min={0.6} max={2.8} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-sky-600" />
                </label>
                <div className="grid grid-cols-4 gap-1">
                  <button type="button" title="หมุนซ้าย" onClick={() => setRotate((r) => clamp(r - 15, -180, 180))} className="py-1 rounded-lg bg-slate-100 dark:bg-slate-800 flex justify-center cursor-pointer"><RotateCcw className="w-3.5 h-3.5" /></button>
                  <button type="button" title="หมุนขวา" onClick={() => setRotate((r) => clamp(r + 15, -180, 180))} className="py-1 rounded-lg bg-slate-100 dark:bg-slate-800 flex justify-center cursor-pointer"><RotateCw className="w-3.5 h-3.5" /></button>
                  <button type="button" title="ซูมเข้า" onClick={() => setZoom((z) => clamp(z * 1.15, 0.6, 2.8))} className="py-1 rounded-lg bg-slate-100 dark:bg-slate-800 flex justify-center cursor-pointer"><ZoomIn className="w-3.5 h-3.5" /></button>
                  <button type="button" title="ซูมออก" onClick={() => setZoom((z) => clamp(z / 1.15, 0.6, 2.8))} className="py-1 rounded-lg bg-slate-100 dark:bg-slate-800 flex justify-center cursor-pointer"><ZoomOut className="w-3.5 h-3.5" /></button>
                </div>
                <div className="flex items-center gap-1 font-bold">
                  <Layers className="w-3.5 h-3.5 text-slate-500" />
                  <select
                    value={basemap}
                    onChange={(e) => setBasemap(e.target.value as Basemap)}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1"
                  >
                    <option value="google_hybrid">Google Maps ดาวเทียม + ชื่อถนน/หมู่บ้าน</option>
                    <option value="google_satellite">Google Maps ดาวเทียมล้วน</option>
                    <option value="google_roadmap">Google Maps แผนที่ถนน (ไทย)</option>
                    <option value="google_terrain">Google Maps ภูมิประเทศ (Terrain)</option>
                    <option value="esri_satellite">Esri World Imagery (สำรอง)</option>
                    <option value="vector">แผนที่เวกเตอร์ GIS</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-1 font-bold">
                  <label className="inline-flex items-center gap-1"><input type="checkbox" checked={showRings} onChange={(e) => setShowRings(e.target.checked)} /> วงระยะทาง</label>
                  <label className="inline-flex items-center gap-1"><input type="checkbox" checked={showHalos} onChange={(e) => setShowHalos(e.target.checked)} /> กลุ่มบ้าน</label>
                  <label className="inline-flex items-center gap-1"><input type="checkbox" checked={show3dPillars} onChange={(e) => setShow3dPillars(e.target.checked)} /> เสา 3D</label>
                  {(basemap === 'esri_satellite' || basemap === 'google_satellite') && (
                    <label className="inline-flex items-center gap-1"><input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} /> ถนน</label>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => focusOn(center.latitude, center.longitude)}
                  className="w-full py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" /> กลับจุดศูนย์กลางโรงเรียน
                </button>
              </div>

              {/* Compass */}
              <button
                type="button"
                data-map-ui="compass"
                title="หันทิศเหนือขึ้น"
                onClick={() => setRotate(0)}
                className="absolute top-3 right-3 z-30 w-14 h-14 rounded-full bg-white/92 dark:bg-slate-900/92 shadow-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
              >
                <div style={{ transform: `rotate(${rotate}deg)`, transition: 'transform .3s' }} className="flex flex-col items-center">
                  <span className="text-[10px] font-black text-rose-600 leading-none">N</span>
                  <Compass className="w-6 h-6 text-slate-700 dark:text-slate-200" />
                </div>
              </button>

              {/* Legend */}
              <div
                data-map-ui="legend"
                className="absolute bottom-3 left-3 z-30 rounded-xl bg-white/92 dark:bg-slate-900/92 backdrop-blur border border-slate-200 dark:border-slate-700 shadow-lg px-2.5 py-2 text-[10.5px] font-bold space-y-1 max-w-[60%] cursor-default"
              >
                <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                  {colorBy === 'cluster' &&
                    data.clusters.map((c) => (
                      <span key={c.id} className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                        {c.label} ({c.student_count})
                      </span>
                    ))}
                  {colorBy === 'service_area' &&
                    (data.serviceAreaGroups || []).map((sa) => (
                      <span key={sa.key} className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: sa.color }} />
                        {sa.labelTh} ({sa.student_count})
                      </span>
                    ))}
                  {colorBy === 'mi' &&
                    (data.miActivityGroups || []).map((dom) => (
                      <span key={dom.domain_key} className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: dom.colorHex }} />
                        {dom.emoji} {dom.shortTh} ({dom.student_count})
                      </span>
                    ))}
                  {colorBy === 'visit' &&
                    (Object.keys(VISIT_META) as VisitStatus[]).map((k) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: VISIT_META[k].color }} />
                        {VISIT_META[k].label}
                      </span>
                    ))}
                  {colorBy === 'sdq' &&
                    (Object.keys(SDQ_META) as SdqRisk[]).map((k) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: SDQ_META[k].color }} />
                        {SDQ_META[k].label}
                      </span>
                    ))}
                  {pinIconStyle === 'gender_avatar' && (
                    <span className="inline-flex items-center gap-1.5 pl-2 border-l border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <GenderPinAvatar gender="M" size={16} /> ชาย {sm.maleCount ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <GenderPinAvatar gender="F" size={16} /> หญิง {sm.femaleCount ?? 0}
                      </span>
                    </span>
                  )}
                </div>
                <div className="text-slate-400 font-semibold">
                  ลาก = เลื่อนแผนที่ · Shift/คลิกขวา + ลาก = หมุน/เอียง · ล้อเมาส์ = ซูม · ชี้หมุด = บัตรนักเรียน
                </div>
              </div>

              <div className="absolute bottom-3 right-3 z-30 text-[9.5px] text-white/95 font-semibold bg-black/50 rounded px-2 py-0.5 pointer-events-none">
                {basemap.startsWith('google_')
                  ? 'Google Maps Direct GIS Tiles (WGS84 · ภาษาไทย) · พิกัดโรงเรียนบ้านหาดเค็ด 18.888579, 100.824166'
                  : 'Tiles © Esri, Maxar · พิกัด WGS84 (เดียวกับ Google Maps)'}
              </div>
            </div>
          )}

          {viewMode === 'google' && (
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                <div className="font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-rose-600" />
                  {googleTarget?.label || (selected ? `บ้าน ${selected.full_name}` : center.school_name)}
                  <span className="font-mono font-semibold text-slate-400">
                    ({googleLat.toFixed(5)}, {googleLng.toFixed(5)})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 font-bold">
                    <button type="button" onClick={() => setGoogleLayer('k')} className={`px-2.5 py-1 rounded-md cursor-pointer ${googleLayer === 'k' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}>ดาวเทียม</button>
                    <button type="button" onClick={() => setGoogleLayer('m')} className={`px-2.5 py-1 rounded-md cursor-pointer ${googleLayer === 'm' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}>ถนน</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGoogleTarget({ lat: center.latitude, lng: center.longitude, label: center.school_name })}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 font-bold cursor-pointer"
                  >
                    โรงเรียน
                  </button>
                  <a
                    href={google3dDirectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-bold inline-flex items-center gap-1"
                  >
                    <Globe className="w-3.5 h-3.5 text-emerald-400" /> เปิด 3D จริง
                  </a>
                  <a
                    href={`https://www.google.com/maps?q=${googleLat},${googleLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Google Maps
                  </a>
                </div>
              </div>
              <div className="relative">
                <iframe
                  key={`${googleLat}-${googleLng}-${googleLayer}`}
                  title="Google Maps บ้านนักเรียน"
                  src={`https://maps.google.com/maps?q=${googleLat},${googleLng}&t=${googleLayer}&z=${googleZoom}&hl=th&output=embed`}
                  className="w-full h-[540px] border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
                {/* Live Auto-Fetched Student ID Card Dock over Google Maps */}
                {(selected || visibleStudents[0]) && (() => {
                  const dockStu = selected || visibleStudents[0];
                  return (
                    <div className="absolute bottom-3 left-3 z-20 max-w-[330px] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-indigo-200 dark:border-indigo-800 shadow-2xl p-2.5 text-[11px] flex items-center gap-2.5">
                      <StudentAvatar s={dockStu} size={42} ring={dockStu.cluster_color} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[9.5px] font-black uppercase text-indigo-600 dark:text-indigo-300">
                          Auto-Fetch บัตรประจำตัวนักเรียน · {dockStu.student_code}
                        </div>
                        <div className="font-black text-xs text-slate-900 dark:text-white truncate">
                          {dockStu.full_name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {formatGrade(dockStu.grade_level, dockStu.room_number)} · {dockStu.distance_km.toFixed(2)} กม. ·{' '}
                          {VISIT_META[dockStu.visit_status].label}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setQuickViewStudent(toStudentQuickViewProfile(dockStu))}
                        className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        title="ขยายบัตรประจำตัวนักเรียน (Quick View)"
                      >
                        <CreditCard className="w-3.5 h-3.5" /> บัตร นร.
                      </button>
                    </div>
                  );
                })()}
              </div>
              <div className="px-3 py-2 text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800">
                เลือกนักเรียนจากรายชื่อด้านขวาเพื่อแสดงตำแหน่งบ้านบน Google Maps จริง พร้อมป๊อปอัป Auto-Fetch บัตรประจำตัวนักเรียน และปุ่มเปิดมุมมอง Google Maps 3D
              </div>
            </div>
          )}

          {viewMode === 'clusters' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.clusters.map((c) => {
                const members = students.filter((s) => s.cluster_id === c.id);
                return (
                  <div key={c.id} className="rounded-2xl border bg-white dark:bg-slate-900 p-3.5 space-y-2.5 text-xs" style={{ borderColor: c.color }}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-black text-sm flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full" style={{ background: c.color }} /> {c.label}
                        </div>
                        <div className="text-slate-500">{c.subtitle}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-white font-black" style={{ background: c.color }}>
                        {c.student_count} คน
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 p-1.5"><div className="font-black text-emerald-700 dark:text-emerald-300">{c.visited_count}</div><div className="text-[10px] text-slate-500">เยี่ยมแล้ว</div></div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-1.5"><div className="font-black">{c.pending_count}</div><div className="text-[10px] text-slate-500">รอเยี่ยม</div></div>
                      <div className="rounded-lg bg-amber-50 dark:bg-amber-950/50 p-1.5"><div className="font-black text-amber-700 dark:text-amber-300">{c.sdq_risk + c.sdq_problem}</div><div className="text-[10px] text-slate-500">SDQ เฝ้าระวัง</div></div>
                      <div className="rounded-lg bg-sky-50 dark:bg-sky-950/50 p-1.5"><div className="font-black text-sky-700 dark:text-sky-300">{c.avg_distance_km}</div><div className="text-[10px] text-slate-500">กม. เฉลี่ย</div></div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(c.grade_breakdown)
                        .sort((a, b) => GRADE_ORDER.indexOf(a[0]) - GRADE_ORDER.indexOf(b[0]))
                        .map(([g, n]) => (
                          <span key={g} className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-200 font-bold">
                            {formatGrade(g, '1')} × {n}
                          </span>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {members.map((m) => (
                        <button
                          key={m.student_id}
                          type="button"
                          onClick={() => openStudent(m)}
                          title={`${m.full_name} · ${m.distance_km} กม.`}
                          className="cursor-pointer hover:scale-110 transition-transform"
                        >
                          <StudentAvatar s={m} size={30} ring={VISIT_META[m.visit_status].color} iconStyle={pinIconStyle} />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <a
                        href={c.google_maps_route_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                      >
                        <Route className="w-3.5 h-3.5" /> เส้นทางสายเยี่ยม (Google Maps)
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setClusterFilter(c.id);
                          setViewMode('gis');
                          window.setTimeout(() => focusOn(c.centroid_lat, c.centroid_lng, 1.4), 30);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> ดูบนแผนที่ 2.5D
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'mi_homeroom' && (
            <div data-testid="gis-mi-homeroom-view" className="space-y-4">
              {/* School Homeroom Analysis & Area Activity Plan */}
              <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900 bg-gradient-to-br from-indigo-50 via-white to-violet-50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[11px] font-black">
                      <HeartHandshake className="w-3.5 h-3.5" /> แผนวิเคราะห์และวางแผนโฮมรูมของสถานศึกษา (MI 8 ด้าน × SDQ × เขตบริการ)
                    </div>
                    <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1">
                      บูรณาการจัดกลุ่มนักเรียนตามความสามารถพหุปัญญาในแต่ละพื้นที่ เพื่อวางแผนกิจกรรมและโฮมรูม
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      ประเมินวัดแวว สพฐ. แล้ว <b>{sm.miAssessedCount ?? 0}</b> / {sm.totalStudents} คน · จับคู่เพื่อนช่วยเพื่อน (Peer Buddy) เชื่อมโยงข้อมูล SDQ และพิกัดบ้านใกล้กัน
                    </p>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/innovation/talent-screening')}
                      className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> เปิดระบบวัดแวว 8 ด้าน สพฐ.
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(data.homeroomPlans || []).map((plan) => (
                    <div
                      key={plan.area_key}
                      className="rounded-2xl bg-white dark:bg-slate-900 border-2 p-3.5 space-y-2 text-xs shadow-xs"
                      style={{ borderColor: `${plan.color}66` }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-black text-sm flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ background: plan.color }} />
                            {plan.area_label}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            นักเรียน {plan.student_count} คน · วัดแววแล้ว {plan.assessed_mi_count} คน · SDQ เฝ้าระวัง{' '}
                            <b className={plan.sdq_attention_count > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                              {plan.sdq_attention_count} คน
                            </b>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setServiceAreaFilter(plan.area_key);
                            setColorBy('mi');
                            setViewMode('gis');
                          }}
                          className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 font-bold text-[11px] cursor-pointer shrink-0 hover:bg-indigo-100"
                        >
                          ดูบนแผนที่
                        </button>
                      </div>

                      {plan.dominant_domains.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {plan.dominant_domains.map((dom) => (
                            <span
                              key={dom.key}
                              className="px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-950/70 text-violet-800 dark:text-violet-200 font-bold text-[10.5px]"
                            >
                              {dom.label} ({dom.count} คน)
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 p-2.5 space-y-1">
                        <div className="text-[10.5px] font-black text-emerald-800 dark:text-emerald-300">
                          แผนกิจกรรมกลุ่มตามพื้นที่และความสนใจ:
                        </div>
                        <div className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                          {plan.homeroom_activity_plan}
                        </div>
                      </div>

                      <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 p-2.5 space-y-1">
                        <div className="text-[10.5px] font-black text-amber-800 dark:text-amber-300">
                          แนวทางวางแผนโฮมรูม &amp; ดูแลช่วยเหลือนักเรียน (SDQ Buddy):
                        </div>
                        <div className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                          {plan.buddy_care_strategy}
                        </div>
                      </div>
                    </div>
                  ))}
                  {(data.homeroomPlans || []).length === 0 && (
                    <div className="col-span-full rounded-xl bg-white/80 dark:bg-slate-900 p-4 text-center text-xs text-slate-500">
                      ยังไม่มีข้อมูลนักเรียนในช่วงชั้นที่เลือกสำหรับจัดทำแผนโฮมรูม
                    </div>
                  )}
                </div>
              </div>

              {/* 8 OBEC Multiple Intelligence Activity Grouping */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Brain className="w-4 h-4 text-violet-600" />
                    กลุ่มความสามารถพหุปัญญา 8 ด้าน (สพฐ.) สำหรับจัดกิจกรรมตามพื้นที่และพัฒนาผู้เรียน
                  </h3>
                  <span className="text-[11px] text-slate-500 font-bold">
                    คลิกชื่อนักเรียนเพื่อเปิดข้อมูลเยี่ยมบ้าน หรือกด &ldquo;ดูกลุ่มนี้บนแผนที่ GIS&rdquo;
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(data.miActivityGroups || []).map((dom) => {
                    const domMembers = students.filter((s) => dom.student_ids.includes(s.student_id));
                    return (
                      <div
                        key={dom.domain_key}
                        className="rounded-2xl border bg-white dark:bg-slate-900 p-3.5 space-y-2.5 text-xs shadow-xs"
                        style={{ borderColor: `${dom.colorHex}77` }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 text-white shadow-xs"
                              style={{ background: dom.colorHex }}
                            >
                              {dom.emoji}
                            </span>
                            <div className="min-w-0">
                              <div className="font-black text-sm text-slate-900 dark:text-white truncate">
                                {dom.nameTh}
                              </div>
                              <div className="text-[10.5px] text-slate-500">
                                กลุ่มเด่น/ผ่านเกณฑ์ {dom.student_count} คน · SDQ เฝ้าระวัง {dom.sdq_care_count} คน
                              </div>
                            </div>
                          </div>
                          <span
                            className="px-2.5 py-0.5 rounded-full text-white font-black shrink-0"
                            style={{ background: dom.colorHex }}
                          >
                            {dom.student_count} คน
                          </span>
                        </div>

                        {dom.top_villages.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10.5px] font-bold text-slate-500">พื้นที่กระจุกตัว:</span>
                            {dom.top_villages.map((v) => (
                              <span
                                key={v.name}
                                className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[10.5px]"
                              >
                                {v.name} ({v.count})
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 space-y-1 text-[11px]">
                          <div>
                            <span className="font-black text-indigo-700 dark:text-indigo-300">กิจกรรมพื้นที่แนะนำ: </span>
                            <span className="text-slate-700 dark:text-slate-200">{dom.recommended_area_activity}</span>
                          </div>
                          <div>
                            <span className="font-black text-emerald-700 dark:text-emerald-300">แนวทางโฮมรูม: </span>
                            <span className="text-slate-700 dark:text-slate-200">{dom.recommended_homeroom_action}</span>
                          </div>
                        </div>

                        {domMembers.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {domMembers.map((m) => (
                              <button
                                key={m.student_id}
                                type="button"
                                onClick={() => openStudent(m)}
                                className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-indigo-400 cursor-pointer transition"
                              >
                                <StudentAvatar s={m} size={22} ring={dom.colorHex} iconStyle={pinIconStyle} />
                                <span className="font-bold text-[11px]">{m.first_name}</span>
                                <span className="text-[10px] text-slate-400">
                                  {formatGrade(m.grade_level, m.room_number)}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400 italic">
                            ยังไม่มีนักเรียนที่ประเมินผ่านเกณฑ์ด้านนี้ในช่วงชั้นที่เลือก
                          </div>
                        )}

                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setMiFilter(dom.domain_key);
                              setColorBy('mi');
                              setViewMode('gis');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-100"
                          >
                            <Eye className="w-3.5 h-3.5" /> ดูกลุ่มนี้บนแผนที่ GIS
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {viewMode === 'service_villages' && (
            <div data-testid="gis-service-villages-view" className="space-y-4">
              <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900 bg-gradient-to-br from-emerald-50 via-white to-sky-50 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[11px] font-black">
                      <Building2 className="w-3.5 h-3.5" /> พื้นที่บริการ 4 หมู่บ้านหลัก และหมู่บ้านอื่น ๆ สำหรับวางแผน
                    </div>
                    <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1">
                      จำแนกนักเรียนตามเขตบริการ 4 หมู่บ้านหลัก + แยกรายหมู่บ้านอื่น ๆ อัตโนมัติ
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      1. บ้านเมืองหลวง หมู่ 1 · 2. บ้านหาดเค็ด · 3. บ้านใหม่สามัคคี · 4. บ้านสบยาว · 5. อื่น ๆ (แยกรายหมู่บ้านย่อย)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200">
                      <GenderPinAvatar gender="M" size={18} /> ชาย {sm.maleCount ?? 0} คน
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-pink-100 dark:bg-pink-950 text-pink-800 dark:text-pink-200">
                      <GenderPinAvatar gender="F" size={18} /> หญิง {sm.femaleCount ?? 0} คน
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(data.serviceAreaGroups || []).map((area) => {
                  const areaMembers = students.filter((s) => s.service_village_key === area.key);
                  const isOther = area.key === 'other';
                  return (
                    <div
                      key={area.key}
                      data-testid={`service-area-card-${area.key}`}
                      className={`rounded-2xl border-2 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs shadow-xs ${
                        isOther ? 'md:col-span-2' : ''
                      }`}
                      style={{ borderColor: `${area.color}88` }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-black text-sm sm:text-base flex items-center gap-2">
                            <span
                              className="w-6 h-6 rounded-full text-white text-xs font-black inline-flex items-center justify-center shrink-0"
                              style={{ background: area.color }}
                            >
                              {area.order}
                            </span>
                            {area.labelTh}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{area.description}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="px-2.5 py-1 rounded-full text-white font-black text-xs"
                            style={{ background: area.color }}
                          >
                            {area.student_count} คน
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 p-2">
                          <div className="font-black text-sky-700 dark:text-sky-300">
                            {area.male_count} / {area.female_count}
                          </div>
                          <div className="text-[10px] text-slate-500">ชาย / หญิง</div>
                        </div>
                        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-2">
                          <div className="font-black text-emerald-700 dark:text-emerald-300">{area.visited_count}</div>
                          <div className="text-[10px] text-slate-500">เยี่ยมแล้ว</div>
                        </div>
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-2">
                          <div className="font-black">{area.pending_count}</div>
                          <div className="text-[10px] text-slate-500">รอเยี่ยม</div>
                        </div>
                        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 p-2">
                          <div className="font-black text-rose-700 dark:text-rose-300">
                            {area.sdq_risk + area.sdq_problem}
                          </div>
                          <div className="text-[10px] text-slate-500">SDQ เฝ้าระวัง</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-slate-500">พหุปัญญาเด่นในพื้นที่:</span>
                        <span className="px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-200 font-bold">
                          {area.top_mi_label}
                        </span>
                      </div>

                      {/* Bucket 5 (อื่น ๆ): Sub-village distinct breakdown for planning */}
                      {isOther && (
                        <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-900 p-3 space-y-2.5">
                          <div className="font-black text-xs text-sky-900 dark:text-sky-200 flex items-center justify-between">
                            <span>จำแนกตามรายหมู่บ้าน (นอก 4 หมู่บ้านบริการหลัก) สำหรับวางแผนเยี่ยมบ้าน &amp; รับ-ส่งนักเรียน</span>
                            <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10.5px]">
                              {area.sub_villages.length} หมู่บ้านย่อย
                            </span>
                          </div>
                          {area.sub_villages.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {area.sub_villages.map((sub) => {
                                const subMembers = students.filter((s) => sub.student_ids.includes(s.student_id));
                                return (
                                  <div
                                    key={sub.village_name}
                                    className="rounded-xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-slate-700 p-2.5 space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="font-black text-slate-900 dark:text-white">
                                        📍 {sub.village_name}
                                      </div>
                                      <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900 text-sky-800 dark:text-sky-200 font-black text-[10.5px]">
                                        {sub.student_count} คน (ช {sub.male_count} · ญ {sub.female_count})
                                      </span>
                                    </div>
                                    <div className="text-[10.5px] text-slate-500">
                                      เยี่ยมแล้ว {sub.visited_count}/{sub.student_count} · SDQ เฝ้าระวัง {sub.sdq_attention_count} คน
                                    </div>
                                    <div className="flex flex-wrap gap-1">
                                      {subMembers.map((m) => (
                                        <button
                                          key={m.student_id}
                                          type="button"
                                          onClick={() => openStudent(m)}
                                          className="inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 hover:border-sky-400 cursor-pointer text-[10.5px]"
                                        >
                                          <StudentAvatar s={m} size={20} ring={area.color} iconStyle={pinIconStyle} />
                                          <span className="font-bold">{m.first_name}</span>
                                          <span className="text-slate-400">{formatGrade(m.grade_level, m.room_number)}</span>
                                        </button>
                                      ))}
                                    </div>
                                    <div className="flex justify-end">
                                      <a
                                        href={sub.google_maps_route_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10.5px] inline-flex items-center gap-1"
                                      >
                                        <Route className="w-3 h-3" /> เส้นทางหมู่บ้านนี้
                                      </a>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500">
                              นักเรียนทั้งหมดอยู่ใน 4 หมู่บ้านหลักแล้ว (สามารถย้ายนักเรียนมาหมู่บ้านอื่น ๆ ได้ในหน้าแก้ไขข้อมูลเยี่ยมบ้าน)
                            </div>
                          )}
                        </div>
                      )}

                      {/* Standard member chips for 4 core villages */}
                      {!isOther && (
                        <div className="flex flex-wrap gap-1.5">
                          {areaMembers.length > 0 ? (
                            areaMembers.map((m) => (
                              <button
                                key={m.student_id}
                                type="button"
                                onClick={() => openStudent(m)}
                                title={`${m.full_name} · ${m.mi_top_domain_short || ''}`}
                                className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:border-indigo-400 cursor-pointer transition"
                              >
                                <StudentAvatar s={m} size={24} ring={VISIT_META[m.visit_status].color} iconStyle={pinIconStyle} />
                                <span className="font-bold text-[11px]">{m.first_name}</span>
                                <span className="text-[10px] text-slate-500">{formatGrade(m.grade_level, m.room_number)}</span>
                                {m.mi_assessed && <span title={m.mi_top_domain_label}>{m.mi_top_domain_emoji}</span>}
                              </button>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">ไม่มีนักเรียนในกลุ่มนี้ตามตัวกรองชั้น</span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {area.student_count > 0 && (
                          <a
                            href={area.google_maps_route_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <Route className="w-3.5 h-3.5" /> เส้นทางสายหมู่บ้าน (Google Maps)
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setServiceAreaFilter(area.key);
                            setColorBy('service_area');
                            setViewMode('gis');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> ดูบนแผนที่ GIS
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ================= SIDEBAR: STUDENTS BY DISTANCE ================= */}
        <div className="xl:col-span-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs flex flex-col max-h-[660px]">
          <div className="font-black text-sm flex items-center gap-1.5 mb-2">
            <Users className="w-4 h-4 text-indigo-600" /> รายชื่อเรียงตามระยะทาง
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 -mx-1">
            {[...visibleStudents]
              .sort((a, b) => a.distance_km - b.distance_km)
              .map((s) => (
                <div
                  key={s.student_id}
                  className={`flex items-center gap-1.5 px-1.5 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 ${
                    s.student_id === selectedId ? 'bg-rose-50 dark:bg-rose-950/40' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      openStudent(s);
                      if (viewMode === 'google') setGoogleTarget({ lat: s.latitude, lng: s.longitude, label: `บ้าน ${s.full_name}` });
                      if (viewMode === 'gis') focusOn(s.latitude, s.longitude);
                    }}
                    className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                  >
                    <StudentAvatar s={s} size={28} ring={pinColor(s)} iconStyle={pinIconStyle} />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate">{s.full_name}</div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {formatGrade(s.grade_level, s.room_number)} · {s.service_village_short || s.cluster_label}
                        {s.mi_assessed && s.mi_top_domain_emoji ? ` · ${s.mi_top_domain_emoji}` : ''}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickViewStudent(toStudentQuickViewProfile(s))}
                    className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 cursor-pointer shrink-0"
                    title="ดูบัตรประจำตัวนักเรียน (Quick View)"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                  </button>
                  <div className="text-right shrink-0 w-9">
                    <div className="font-black text-indigo-700 dark:text-indigo-300">{s.distance_km.toFixed(2)}</div>
                    <div className="text-[9.5px] text-slate-400">กม.</div>
                  </div>
                </div>
              ))}
            {visibleStudents.length === 0 && (
              <div className="p-4 text-center text-slate-400">ไม่พบนักเรียนตามตัวกรอง</div>
            )}
          </div>
        </div>
      </div>

      {selected && (
        <StudentHomeVisitDrawer
          key={selected.student_id}
          s={selected}
          center={center}
          villages={data.serviceVillages}
          gradeLabel={formatGrade(selected.grade_level, selected.room_number)}
          onClose={() => setSelectedId(null)}
          onNavigate={onNavigate}
          onSaved={(msg) => {
            showToast(msg);
            void qc.invalidateQueries({ queryKey: ['home-visits-gis'] });
          }}
          onShowGoogle={() => {
            setGoogleTarget({ lat: selected.latitude, lng: selected.longitude, label: `บ้าน ${selected.full_name}` });
            setViewMode('google');
          }}
          onQuickViewCard={() => setQuickViewStudent(toStudentQuickViewProfile(selected))}
        />
      )}

      {/* Auto-Fetched Smart Student ID Card Quick-View Modal */}
      <StudentIdQuickViewModal
        open={Boolean(quickViewStudent)}
        student={quickViewStudent}
        studentsList={quickViewList}
        onSelectStudent={(st) => setQuickViewStudent(st)}
        onClose={() => setQuickViewStudent(null)}
        onOpenIdCardStudio={
          onNavigate
            ? () => {
                setQuickViewStudent(null);
                onNavigate('/classroom/student-id-cards');
              }
            : undefined
        }
      />

      {centerEditOpen && (
        <SchoolCenterEditModal
          center={center}
          onClose={() => setCenterEditOpen(false)}
          onSaved={() => {
            setCenterEditOpen(false);
            showToast('บันทึกจุดศูนย์กลางโรงเรียนเรียบร้อย');
            void qc.invalidateQueries({ queryKey: ['home-visits-gis'] });
          }}
        />
      )}
    </div>
  );
};

// ============================================================================
// Student Detail / Home Visit Drawer
// ============================================================================
const StudentHomeVisitDrawer: React.FC<{
  s: GisStudent;
  center: SchoolCenter;
  villages: ServiceVillage[];
  gradeLabel: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onNavigate?: (path: string) => void;
  onShowGoogle: () => void;
  onQuickViewCard: () => void;
}> = ({ s, center, villages, gradeLabel, onClose, onSaved, onNavigate, onShowGoogle, onQuickViewCard }) => {
  const [lat, setLat] = useState(String(s.latitude));
  const [lng, setLng] = useState(String(s.longitude));
  const [mapsUrl, setMapsUrl] = useState('');
  const [mooNo, setMooNo] = useState(s.moo_no);
  const [serviceVillageKey, setServiceVillageKey] = useState<ServiceAreaKey>(
    s.service_village_key || 'had_ket'
  );
  const [otherVillageName, setOtherVillageName] = useState(s.other_village_name || '');
  const [address, setAddress] = useState(s.address_text);
  const [phone, setPhone] = useState(s.phone);
  const [guardian, setGuardian] = useState(s.guardian_name);
  const [visitStatus, setVisitStatus] = useState<VisitStatus>(s.visit_status);
  const [visitDate, setVisitDate] = useState(s.visit_date || new Date().toISOString().slice(0, 10));
  const [visitor, setVisitor] = useState(s.visitor_name);
  const [sdqRisk, setSdqRisk] = useState<SdqRisk>(s.sdq_risk_level);
  const [sdqScore, setSdqScore] = useState(String(s.sdq_score || ''));
  const [qUrl, setQUrl] = useState(s.questionnaire_url);
  const [qDone, setQDone] = useState(s.questionnaire_completed);
  const [livingWith, setLivingWith] = useState(s.living_with);
  const [housing, setHousing] = useState(s.housing_type);
  const [travel, setTravel] = useState(s.travel_mode);
  const [income, setIncome] = useState(s.household_income_band);
  const [internet, setInternet] = useState(s.internet_access);
  const [support, setSupport] = useState(s.support_needs);
  const [summary, setSummary] = useState(s.summary_note);
  const [housePhoto, setHousePhoto] = useState<string | undefined>(undefined);
  const [studentPhoto, setStudentPhoto] = useState<string | undefined>(undefined);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [err, setErr] = useState('');

  const latN = Number(lat);
  const lngN = Number(lng);
  const coordValid = Number.isFinite(latN) && Number.isFinite(lngN) && Math.abs(latN) <= 90 && Math.abs(lngN) <= 180;
  const coordChanged = coordValid && (Math.abs(latN - s.latitude) > 1e-7 || Math.abs(lngN - s.longitude) > 1e-7);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/home-visits-gis/student/${encodeURIComponent(s.student_id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...(coordChanged ? { latitude: latN, longitude: lngN, coordinate_source: 'VERIFIED_GPS' } : {}),
          ...(mapsUrl.trim() ? { google_maps_url: mapsUrl.trim() } : {}),
          moo_no: mooNo,
          service_village_key: serviceVillageKey,
          other_village_name: serviceVillageKey === 'other' ? otherVillageName.trim() : '',
          address_text: address,
          phone,
          guardian_name: guardian,
          visit_status: visitStatus,
          visit_date: visitDate,
          visitor_name: visitor,
          sdq_risk_level: sdqRisk,
          ...(sdqScore.trim() && Number.isFinite(Number(sdqScore)) ? { sdq_score: clamp(Number(sdqScore), 0, 40) } : {}),
          questionnaire_url: qUrl,
          questionnaire_completed: qDone,
          living_with: livingWith,
          housing_type: housing,
          travel_mode: travel,
          household_income_band: income,
          internet_access: internet,
          support_needs: support,
          summary_note: summary,
          ...(housePhoto !== undefined ? { house_photo_url: housePhoto } : {}),
          ...(studentPhoto !== undefined ? { student_photo_url: studentPhoto } : {}),
        }),
      }),
    onSuccess: () => onSaved(`บันทึกข้อมูลเยี่ยมบ้าน/พิกัดของ ${s.full_name} เรียบร้อย`),
    onError: (e: unknown) => setErr(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'),
  });

  const pullDeviceGps = () => {
    if (!navigator.geolocation) {
      setErr('อุปกรณ์นี้ไม่รองรับการดึงพิกัด GPS');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGpsBusy(false);
      },
      () => {
        setErr('ไม่สามารถดึงพิกัดได้ กรุณาอนุญาตการเข้าถึงตำแหน่ง');
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleUrlPaste = (v: string) => {
    setMapsUrl(v);
    const p = parseLatLngInput(v);
    if (p) {
      setLat(p.lat.toFixed(6));
      setLng(p.lng.toFixed(6));
    }
  };

  const go = (path: string) => {
    if (onNavigate) onNavigate(path);
    else window.location.href = path;
  };

  const inputCls = 'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5';
  const housePreview = housePhoto !== undefined ? housePhoto : s.house_photo_url;
  const studentPreview = studentPhoto !== undefined ? studentPhoto : s.photo_url;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/50 backdrop-blur-sm flex justify-end" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col text-xs"
      >
        {/* Header */}
        <div
          className="shrink-0 p-4 text-white"
          style={{ background: `linear-gradient(120deg, ${s.cluster_color}, #1e1b4b)` }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex gap-3 items-center min-w-0">
              {studentPreview ? (
                <img src={studentPreview} alt="" className="w-16 h-20 rounded-xl object-cover border-2 border-white/80" />
              ) : (
                <StudentAvatar s={s} size={60} ring="#ffffff" />
              )}
              <div className="min-w-0">
                <div className="text-[10.5px] font-bold opacity-90">บัตรนักเรียน · {s.student_code}</div>
                <div className="text-base font-black leading-tight">{s.full_name}</div>
                <div className="opacity-90">
                  ชั้น {gradeLabel} · เลขที่ {s.student_number} · {s.cluster_label}
                </div>
                <div className="opacity-90">
                  ห่างโรงเรียน {s.distance_km.toFixed(2)} กม. (ทิศ{s.direction_th})
                </div>
              </div>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick links */}
        <div className="shrink-0 grid grid-cols-3 gap-1.5 p-3 border-b border-slate-100 dark:border-slate-800">
          <a href={s.google_maps_nav_url} target="_blank" rel="noreferrer" className="py-2 rounded-xl bg-emerald-600 text-white font-bold flex flex-col items-center gap-0.5">
            <Navigation className="w-4 h-4" /> นำทางไปบ้าน
          </a>
          <a href={s.google_street_view_url} target="_blank" rel="noreferrer" className="py-2 rounded-xl bg-sky-600 text-white font-bold flex flex-col items-center gap-0.5">
            <Eye className="w-4 h-4" /> Street View
          </a>
          <button type="button" onClick={onShowGoogle} className="py-2 rounded-xl bg-indigo-600 text-white font-bold flex flex-col items-center gap-0.5 cursor-pointer">
            <MapIcon className="w-4 h-4" /> ดูดาวเทียม
          </button>
          <button type="button" onClick={onQuickViewCard} className="py-2 rounded-xl bg-amber-500 text-slate-950 font-black flex flex-col items-center gap-0.5 cursor-pointer hover:brightness-105">
            <CreditCard className="w-4 h-4" /> บัตร นร. (Quick View)
          </button>
          <a
            href={s.google_maps_3d_url || `https://www.google.com/maps/@${s.latitude},${s.longitude},260a,35y,0h,55t/data=!3m1!1e3`}
            target="_blank"
            rel="noreferrer"
            className="py-2 rounded-xl bg-slate-900 dark:bg-teal-700 text-white font-bold flex flex-col items-center gap-0.5"
          >
            <Globe className="w-4 h-4 text-emerald-400" /> Google Maps 3D
          </a>
          <button type="button" onClick={() => go('/classroom/savings')} className="py-2 rounded-xl bg-pink-600 text-white font-bold flex flex-col items-center gap-0.5 cursor-pointer">
            <PiggyBank className="w-4 h-4" /> ข้อมูลการออม
          </button>
        </div>

        {/* Scrollable form */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {err && <div className="rounded-lg bg-rose-50 text-rose-700 px-3 py-2 font-bold">{err}</div>}

          {/* Multiple Intelligence & Homeroom Highlight */}
          <div className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/30 p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-violet-800 dark:text-violet-200 flex items-center gap-1.5">
                <Brain className="w-4 h-4" />
                พหุปัญญา (วัดแวว 8 ด้าน สพฐ.): {s.mi_top_domain_emoji || '🔎'}{' '}
                {s.mi_assessed ? `${s.mi_top_domain_label} (${s.mi_top_pct || 0}%)` : 'ยังไม่ได้ประเมิน'}
              </span>
            </div>
            {s.mi_activity_suggestion && (
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                <b>แนวทางส่งเสริม/โฮมรูม:</b> {s.mi_activity_suggestion}
              </div>
            )}
          </div>

          <section className="space-y-2">
            <h4 className="font-black text-sm flex items-center gap-1.5"><MapPin className="w-4 h-4 text-rose-600" /> พิกัดบ้านนักเรียน</h4>
            <div className="text-[10.5px] text-slate-500">
              สถานะพิกัด: <b>{COORD_META[s.coordinate_source]}</b> — แนะนำให้ปักหมุดจริงหน้าบ้านขณะออกเยี่ยม
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5"><span className="font-bold">Latitude</span><input value={lat} onChange={(e) => setLat(e.target.value)} className={`${inputCls} font-mono`} /></label>
              <label className="space-y-0.5"><span className="font-bold">Longitude</span><input value={lng} onChange={(e) => setLng(e.target.value)} className={`${inputCls} font-mono`} /></label>
            </div>
            <input
              value={mapsUrl}
              onChange={(e) => handleUrlPaste(e.target.value)}
              placeholder="หรือวางลิงก์ Google Maps / พิกัด เช่น 18.888579, 100.824166"
              className={inputCls}
            />
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={pullDeviceGps} disabled={gpsBusy} className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50">
                <LocateFixed className="w-3.5 h-3.5" /> {gpsBusy ? 'กำลังดึง GPS...' : 'ดึง GPS ปัจจุบัน (ยืนหน้าบ้าน)'}
              </button>
              {coordValid && (
                <a href={`https://www.google.com/maps?q=${latN},${lngN}`} target="_blank" rel="noreferrer" className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1">
                  <ExternalLink className="w-3.5 h-3.5" /> ตรวจบน Google Maps
                </a>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="font-bold">พื้นที่บริการ 4 หมู่บ้าน &amp; อื่น ๆ</span>
                <select
                  value={serviceVillageKey}
                  onChange={(e) => setServiceVillageKey(e.target.value as ServiceAreaKey)}
                  className={inputCls}
                >
                  {SERVICE_AREA_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="font-bold">หมู่บ้าน (พิกัด GIS)</span>
                <select value={mooNo} onChange={(e) => setMooNo(e.target.value)} className={inputCls}>
                  {villages.map((v) => (
                    <option key={v.moo_no} value={v.moo_no}>{v.short_label}</option>
                  ))}
                  {!villages.some((v) => v.moo_no === mooNo) && <option value={mooNo}>หมู่ {mooNo}</option>}
                </select>
              </label>
            </div>
            {serviceVillageKey === 'other' && (
              <label className="block space-y-0.5">
                <span className="font-bold text-sky-700 dark:text-sky-300">ระบุชื่อหมู่บ้าน (กรณี 5. อื่น ๆ เพื่อแยกกลุ่มวางแผน)</span>
                <input
                  value={otherVillageName}
                  onChange={(e) => setOtherVillageName(e.target.value)}
                  placeholder="เช่น บ้านหาดผาขน หมู่ 3, บ้านดอนมูล..."
                  className={inputCls}
                />
              </label>
            )}
            <label className="block space-y-0.5"><span className="font-bold">เบอร์โทรผู้ปกครอง</span><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} /></label>
            <label className="block space-y-0.5"><span className="font-bold">ที่อยู่</span><input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} /></label>
            <label className="block space-y-0.5"><span className="font-bold">ชื่อผู้ปกครอง</span><input value={guardian} onChange={(e) => setGuardian(e.target.value)} className={inputCls} /></label>
          </section>

          <section className="space-y-2">
            <h4 className="font-black text-sm flex items-center gap-1.5"><Camera className="w-4 h-4 text-sky-600" /> รูปภาพ (ไม่บังคับ)</h4>
            <div className="grid grid-cols-2 gap-2">
              <label className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-2 flex flex-col items-center gap-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                {housePreview ? <img src={housePreview} alt="" className="w-full h-24 object-cover rounded-lg" /> : <Home className="w-8 h-8 text-slate-400 my-6" />}
                <span className="font-bold">อัปโหลดรูปบ้าน</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setHousePhoto(await resizeImageFileToDataUrl(f, 1200, 900, 0.8, 'home_visits'));
                  }}
                />
              </label>
              <label className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-2 flex flex-col items-center gap-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                {studentPreview ? <img src={studentPreview} alt="" className="h-24 object-cover rounded-lg" /> : <Users className="w-8 h-8 text-slate-400 my-6" />}
                <span className="font-bold">รูปนักเรียน (บัตร)</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setStudentPhoto(await resizeImageFileToDataUrl(f, 600, 750, 0.8, 'students'));
                  }}
                />
              </label>
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="font-black text-sm flex items-center gap-1.5"><Home className="w-4 h-4 text-emerald-600" /> บันทึกการเยี่ยมบ้าน</h4>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(VISIT_META) as VisitStatus[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setVisitStatus(k)}
                  className={`py-1.5 rounded-lg font-black border-2 cursor-pointer ${visitStatus === k ? 'text-white' : 'bg-white dark:bg-slate-900'}`}
                  style={{ borderColor: VISIT_META[k].color, background: visitStatus === k ? VISIT_META[k].color : undefined }}
                >
                  {VISIT_META[k].label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5"><span className="font-bold">วันที่เยี่ยม</span><input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className={inputCls} /></label>
              <label className="space-y-0.5"><span className="font-bold">ผู้เยี่ยม</span><input value={visitor} onChange={(e) => setVisitor(e.target.value)} placeholder="ครูประจำชั้น" className={inputCls} /></label>
              <label className="space-y-0.5"><span className="font-bold">อาศัยอยู่กับ</span><input value={livingWith} onChange={(e) => setLivingWith(e.target.value)} className={inputCls} /></label>
              <label className="space-y-0.5"><span className="font-bold">ลักษณะบ้าน</span><input value={housing} onChange={(e) => setHousing(e.target.value)} className={inputCls} /></label>
              <label className="space-y-0.5"><span className="font-bold">การเดินทางมาเรียน</span><input value={travel} onChange={(e) => setTravel(e.target.value)} className={inputCls} /></label>
              <label className="space-y-0.5"><span className="font-bold">รายได้ครัวเรือน</span><input value={income} onChange={(e) => setIncome(e.target.value)} className={inputCls} /></label>
            </div>
            <label className="block space-y-0.5"><span className="font-bold">อินเทอร์เน็ต/อุปกรณ์การเรียน</span><input value={internet} onChange={(e) => setInternet(e.target.value)} className={inputCls} /></label>
            <label className="block space-y-0.5"><span className="font-bold">ความต้องการช่วยเหลือ</span><input value={support} onChange={(e) => setSupport(e.target.value)} className={inputCls} /></label>
            <label className="block space-y-0.5"><span className="font-bold">สรุปผลการเยี่ยมบ้าน</span><textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className={inputCls} /></label>
          </section>

          <section className="space-y-2">
            <h4 className="font-black text-sm flex items-center gap-1.5"><ClipboardList className="w-4 h-4 text-violet-600" /> คัดกรอง SDQ &amp; แบบสอบถามนักเรียน</h4>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(SDQ_META) as SdqRisk[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSdqRisk(k)}
                  className={`py-1.5 rounded-lg font-black border-2 cursor-pointer ${sdqRisk === k ? 'text-white' : 'bg-white dark:bg-slate-900'}`}
                  style={{ borderColor: SDQ_META[k].color, background: sdqRisk === k ? SDQ_META[k].color : undefined }}
                >
                  {SDQ_META[k].label}
                </button>
              ))}
            </div>
            <label className="block space-y-0.5"><span className="font-bold">คะแนน SDQ รวม (0–40)</span><input type="number" min={0} max={40} value={sdqScore} onChange={(e) => setSdqScore(e.target.value)} className={inputCls} /></label>
            <label className="block space-y-0.5">
              <span className="font-bold">ลิงก์แบบสอบถามนักเรียน (เช่น Google Forms)</span>
              <input value={qUrl} onChange={(e) => setQUrl(e.target.value)} placeholder="https://forms.gle/..." className={inputCls} />
            </label>
            <label className="inline-flex items-center gap-1.5 font-bold">
              <input type="checkbox" checked={qDone} onChange={(e) => setQDone(e.target.checked)} /> นักเรียน/ผู้ปกครองตอบแบบสอบถามแล้ว
            </label>
          </section>

          <div className="text-[10.5px] text-slate-400">
            จุดศูนย์กลาง: {center.school_name} · ข้อมูลส่วนบุคคลใช้เพื่อการดูแลช่วยเหลือนักเรียนตาม PDPA เท่านั้น
          </div>
        </div>

        {/* Sticky footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer">
            ปิด
          </button>
          <button
            type="button"
            disabled={saveMutation.isPending || (!coordValid && !mapsUrl.trim())}
            onClick={() => {
              setErr('');
              saveMutation.mutate();
            }}
            className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {saveMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกข้อมูลเยี่ยมบ้าน'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Super Admin: School Center Settings
// ============================================================================
const SchoolCenterEditModal: React.FC<{
  center: SchoolCenter;
  onClose: () => void;
  onSaved: () => void;
}> = ({ center, onClose, onSaved }) => {
  const [name, setName] = useState(center.school_name);
  const [address, setAddress] = useState(center.address);
  const [lat, setLat] = useState(String(center.latitude));
  const [lng, setLng] = useState(String(center.longitude));
  const [radius, setRadius] = useState(String(center.default_cluster_radius_km));
  const [err, setErr] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiRequest('/home-visits-gis/school-center', {
        method: 'PUT',
        body: JSON.stringify({
          school_name: name,
          address,
          latitude: Number(lat),
          longitude: Number(lng),
          default_cluster_radius_km: Number(radius) || 0.65,
        }),
      }),
    onSuccess: onSaved,
    onError: (e: unknown) => setErr(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'),
  });

  const inputCls = 'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5';

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/55 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 shadow-2xl text-xs overflow-hidden">
        <div className="shrink-0 px-4 py-3 border-b border-slate-100 dark:border-slate-800 font-black text-sm flex justify-between items-center">
          ตั้งค่าจุดศูนย์กลางโรงเรียน (GIS)
          <button type="button" onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
          {err && <div className="rounded-lg bg-rose-50 text-rose-700 px-3 py-2 font-bold">{err}</div>}
          <label className="block space-y-0.5"><span className="font-bold">ชื่อโรงเรียน</span><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></label>
          <label className="block space-y-0.5"><span className="font-bold">ที่อยู่</span><input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5"><span className="font-bold">Latitude</span><input value={lat} onChange={(e) => setLat(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-0.5"><span className="font-bold">Longitude</span><input value={lng} onChange={(e) => setLng(e.target.value)} className={`${inputCls} font-mono`} /></label>
          </div>
          <input
            placeholder="วางลิงก์ Google Maps ของโรงเรียนเพื่อดึงพิกัดอัตโนมัติ"
            onChange={(e) => {
              const p = parseLatLngInput(e.target.value);
              if (p) {
                setLat(p.lat.toFixed(6));
                setLng(p.lng.toFixed(6));
              }
            }}
            className={inputCls}
          />
          <label className="block space-y-0.5"><span className="font-bold">รัศมีจัดกลุ่มเริ่มต้น (กม.)</span><input value={radius} onChange={(e) => setRadius(e.target.value)} className={inputCls} /></label>
        </div>
        <div className="shrink-0 flex justify-end gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer">ยกเลิก</button>
          <button type="button" disabled={mutation.isPending} onClick={() => mutation.mutate()} className="px-5 py-2 rounded-full bg-indigo-600 text-white font-black cursor-pointer disabled:opacity-50">
            {mutation.isPending ? 'กำลังบันทึก...' : 'บันทึก'}
          </button>
        </div>
      </div>
    </div>
  );
};
