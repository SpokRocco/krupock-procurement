import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Home,
  MapPin,
  Navigation,
  Phone,
  School,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { useSiteSettings } from '../../context/SiteSettingsContext';

export interface StudentQuickViewProfile {
  id: string;
  student_code: string;
  full_name: string;
  prefix?: string;
  first_name?: string;
  last_name?: string;
  gender?: 'M' | 'F';
  national_id?: string;
  national_id_masked?: string;
  birth_date_th?: string;
  grade_level: string;
  room_number?: string;
  student_number?: number;
  academic_year?: string;
  status?: 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED' | string;
  address?: string;
  phone?: string;
  guardian_name?: string;
  guardian_phone?: string;
  photo_url?: string;
  // Optional pre-loaded GIS/SDQ fields
  latitude?: number;
  longitude?: number;
  moo_no?: string;
  village_name?: string;
  distance_km?: number;
  direction_th?: string;
  visit_status?: 'PENDING' | 'VISITED' | 'FOLLOW_UP';
  sdq_risk_level?: 'NORMAL' | 'RISK' | 'PROBLEM';
  sdq_score?: number;
  house_photo_url?: string;
  google_maps_url?: string;
  google_maps_nav_url?: string;
  google_street_view_url?: string;
}

interface GisEnrichStudent {
  student_id: string;
  student_code: string;
  national_id_masked?: string;
  full_name: string;
  photo_url?: string;
  phone?: string;
  guardian_name?: string;
  guardian_phone?: string;
  address_text?: string;
  latitude: number;
  longitude: number;
  moo_no: string;
  village_name: string;
  distance_km: number;
  direction_th: string;
  visit_status: 'PENDING' | 'VISITED' | 'FOLLOW_UP';
  sdq_risk_level: 'NORMAL' | 'RISK' | 'PROBLEM';
  sdq_score: number;
  house_photo_url?: string;
  google_maps_url: string;
  google_maps_nav_url: string;
  google_street_view_url: string;
}

interface StudentIdQuickViewModalProps {
  open: boolean;
  student: StudentQuickViewProfile | null;
  studentsList?: StudentQuickViewProfile[];
  onSelectStudent?: (s: StudentQuickViewProfile) => void;
  onClose: () => void;
  onEdit?: (s: StudentQuickViewProfile) => void;
  onOpenGisMap?: (s: StudentQuickViewProfile) => void;
  onOpenIdCardStudio?: () => void;
}

function maskThaiNationalId(nid?: string): string {
  if (!nid) return '-';
  const d = nid.replace(/\D/g, '');
  if (d.length !== 13) return nid;
  return `${d[0]}-${d.slice(1, 5)}-XXXXX-${d.slice(10, 12)}-${d[12]}`;
}

const VISIT_LABEL: Record<string, { text: string; cls: string }> = {
  VISITED: { text: 'เยี่ยมบ้านแล้ว', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' },
  FOLLOW_UP: { text: 'ติดตามซ้ำ', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' },
  PENDING: { text: 'รอเยี่ยมบ้าน', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200' },
};

const SDQ_LABEL: Record<string, { text: string; cls: string }> = {
  NORMAL: { text: 'SDQ ปกติ', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300' },
  RISK: { text: 'SDQ กลุ่มเสี่ยง', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300' },
  PROBLEM: { text: 'SDQ มีปัญหา', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300' },
};

export const StudentIdQuickViewModal: React.FC<StudentIdQuickViewModalProps> = ({
  open,
  student,
  studentsList,
  onSelectStudent,
  onClose,
  onEdit,
  onOpenGisMap,
  onOpenIdCardStudio,
}) => {
  const { siteSettings, formatGrade } = useSiteSettings();
  const [revealNationalId, setRevealNationalId] = useState(false);

  // Auto-fetch live GIS/SDQ & authentic school DB record when modal opens
  const gisQuery = useQuery({
    queryKey: ['home-visits-gis', 'ALL', 'village', 0.65],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        schoolCenter?: {
          school_name: string;
          address: string;
          latitude: number;
          longitude: number;
        };
        students: GisEnrichStudent[];
      }>('/home-visits-gis/overview?grade=ALL&mode=village&radiusKm=0.65'),
    enabled: open && Boolean(student),
    staleTime: 30_000,
  });

  useEffect(() => {
    setRevealNationalId(false);
  }, [student?.id, open]);

  const currentIdx = useMemo(() => {
    if (!student || !studentsList?.length) return -1;
    return studentsList.findIndex(
      (x) =>
        x.id === student.id ||
        (student.student_code && x.student_code === student.student_code)
    );
  }, [student, studentsList]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (
        e.key === 'ArrowLeft' &&
        studentsList &&
        onSelectStudent &&
        currentIdx > 0
      ) {
        onSelectStudent(studentsList[currentIdx - 1]);
      }
      if (
        e.key === 'ArrowRight' &&
        studentsList &&
        onSelectStudent &&
        currentIdx >= 0 &&
        currentIdx < studentsList.length - 1
      ) {
        onSelectStudent(studentsList[currentIdx + 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, studentsList, onSelectStudent, currentIdx]);

  const gisMatch = useMemo(() => {
    if (!student || !gisQuery.data?.students) return null;
    return (
      gisQuery.data.students.find(
        (g) =>
          g.student_id === student.id ||
          (student.student_code && g.student_code === student.student_code) ||
          g.full_name.replace(/\s+/g, '') === student.full_name.replace(/\s+/g, '')
      ) || null
    );
  }, [student, gisQuery.data]);

  if (!open || !student) return null;

  const schoolName =
    gisQuery.data?.schoolCenter?.school_name ||
    siteSettings.organization_name_th ||
    'โรงเรียนบ้านหาดเค็ด';
  const photoUrl = student.photo_url || gisMatch?.photo_url || '';
  const lat = student.latitude ?? gisMatch?.latitude;
  const lng = student.longitude ?? gisMatch?.longitude;
  const addressText = student.address || gisMatch?.address_text || '-';
  const phoneText =
    student.phone ||
    student.guardian_phone ||
    gisMatch?.phone ||
    gisMatch?.guardian_phone ||
    '-';
  const visitStatus = student.visit_status || gisMatch?.visit_status;
  const sdqRisk = student.sdq_risk_level || gisMatch?.sdq_risk_level;
  const sdqScore = student.sdq_score ?? gisMatch?.sdq_score;
  const distKm = student.distance_km ?? gisMatch?.distance_km;
  const dirTh = student.direction_th || gisMatch?.direction_th;
  const villageName = student.village_name || gisMatch?.village_name;
  const housePhoto = student.house_photo_url || gisMatch?.house_photo_url;
  const gMapsUrl =
    student.google_maps_url ||
    gisMatch?.google_maps_url ||
    (lat != null && lng != null ? `https://www.google.com/maps?q=${lat},${lng}` : '');
  const gMapsNavUrl =
    student.google_maps_nav_url ||
    gisMatch?.google_maps_nav_url ||
    (lat != null && lng != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`
      : '');
  const gMaps3dUrl =
    lat != null && lng != null
      ? `https://www.google.com/maps/@${lat},${lng},260a,35y,0h,55t/data=!3m1!1e3`
      : '';

  const nationalIdDisplay = revealNationalId
    ? student.national_id || student.national_id_masked || gisMatch?.national_id_masked || '-'
    : student.national_id
    ? maskThaiNationalId(student.national_id)
    : student.national_id_masked || gisMatch?.national_id_masked || '-';

  const initialChar = (student.first_name || student.full_name || 'น')
    .replace(/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)/, '')
    .charAt(0);

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
      >
        {/* Authentic Smart Student ID Card Header */}
        <div className="shrink-0 relative bg-gradient-to-r from-indigo-700 via-blue-700 to-violet-700 text-white px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur border border-white/30 flex items-center justify-center shrink-0">
                <School className="w-6 h-6 text-amber-300" />
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black tracking-wide">
                  <CreditCard className="w-3 h-3" /> บัตรประจำตัวนักเรียน · QUICK VIEW
                </div>
                <h3 className="text-sm sm:text-base font-black tracking-tight mt-0.5 truncate">
                  {schoolName}
                </h3>
                <p className="text-[10.5px] text-white/85 truncate">
                  สพป.น่าน เขต 1 (รหัส สพฐ. 1055250417) · ปีการศึกษา {student.academic_year || '2569'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างบัตรนักเรียน"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Card Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* Smart ID Card Face */}
          <div className="rounded-2xl border-2 border-indigo-100 dark:border-indigo-900/70 bg-gradient-to-br from-indigo-50/60 via-white to-sky-50/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-900 p-4 shadow-sm">
            <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
              {/* Student Portrait Photo & Code */}
              <div className="flex flex-col items-center gap-2 shrink-0">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={student.full_name}
                    className="w-[104px] h-[132px] rounded-2xl object-cover border-2 border-indigo-200 dark:border-indigo-800 shadow-md bg-white"
                  />
                ) : (
                  <div
                    className="w-[104px] h-[132px] rounded-2xl flex flex-col items-center justify-center text-white shadow-md border-2 border-white/80"
                    style={{
                      background:
                        student.gender === 'F'
                          ? 'linear-gradient(145deg,#ec4899,#8b5cf6)'
                          : 'linear-gradient(145deg,#0ea5e9,#4f46e5)',
                    }}
                  >
                    <span className="text-4xl font-black drop-shadow-xs">{initialChar}</span>
                    <span className="text-[10px] font-bold opacity-85 mt-1">
                      {student.gender === 'F' ? 'นักเรียนหญิง' : 'นักเรียนชาย'}
                    </span>
                  </div>
                )}
                <div className="px-3 py-1 rounded-full bg-indigo-600 text-white font-mono font-black text-[11px] shadow-xs">
                  ID: {student.student_code || '-'}
                </div>
              </div>

              {/* Official Student Metadata */}
              <div className="flex-1 min-w-0 space-y-2 w-full">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-black text-[11px]">
                    ชั้น {formatGrade(student.grade_level, student.room_number || '1')}
                  </span>
                  {student.student_number != null && (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[11px]">
                      เลขที่ {student.student_number}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      student.status === 'GRADUATED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : student.status === 'TRANSFERRED'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {student.status === 'GRADUATED'
                      ? 'จบการศึกษา'
                      : student.status === 'TRANSFERRED'
                      ? 'ย้ายออก'
                      : 'กำลังศึกษา (ACTIVE)'}
                  </span>
                </div>

                <h4 className="text-lg font-black text-slate-900 dark:text-white leading-snug">
                  {student.full_name}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11.5px]">
                  <div className="rounded-xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
                    <div className="text-[10px] text-slate-400 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-indigo-500" /> เลขประจำตัวประชาชน (PDPA)
                      </span>
                      {student.national_id && (
                        <button
                          type="button"
                          onClick={() => setRevealNationalId((v) => !v)}
                          className="text-indigo-600 hover:underline inline-flex items-center gap-0.5 font-bold cursor-pointer"
                        >
                          {revealNationalId ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {revealNationalId ? 'ซ่อน' : 'แสดง'}
                        </button>
                      )}
                    </div>
                    <div className="font-mono font-black text-slate-800 dark:text-slate-100 mt-0.5">
                      {nationalIdDisplay}
                    </div>
                  </div>

                  <div className="rounded-xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
                    <div className="text-[10px] text-slate-400">วัน/เดือน/ปีเกิด</div>
                    <div className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                      {student.birth_date_th || '-'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
                    <div className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-emerald-600" /> เบอร์โทรศัพท์ติดต่อ
                    </div>
                    <div className="font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                      {phoneText}
                    </div>
                  </div>

                  <div className="rounded-xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
                    <div className="text-[10px] text-slate-400 flex items-center gap-1">
                      <User className="w-3 h-3 text-violet-600" /> ผู้ปกครอง
                    </div>
                    <div className="font-bold text-slate-800 dark:text-slate-100 mt-0.5 truncate">
                      {student.guardian_name || gisMatch?.guardian_name || '-'}
                    </div>
                  </div>

                  <div className="sm:col-span-2 rounded-xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
                    <div className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Home className="w-3 h-3 text-amber-600" /> ที่อยู่ปัจจุบัน
                    </div>
                    <div className="font-bold text-slate-800 dark:text-slate-100 mt-0.5 leading-snug">
                      {addressText}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Auto-Fetched GIS Google Maps & Home Visit / SDQ Card */}
          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-600" />
                ข้อมูลพิกัดบ้าน (Google Maps GIS) &amp; ประเมิน SDQ
              </div>
              <div className="flex flex-wrap gap-1.5">
                {visitStatus && VISIT_LABEL[visitStatus] && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${VISIT_LABEL[visitStatus].cls}`}>
                    {VISIT_LABEL[visitStatus].text}
                  </span>
                )}
                {sdqRisk && SDQ_LABEL[sdqRisk] && (
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${SDQ_LABEL[sdqRisk].cls}`}>
                    {SDQ_LABEL[sdqRisk].text}
                    {sdqScore != null ? ` (${sdqScore})` : ''}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {housePhoto ? (
                <img
                  src={housePhoto}
                  alt="บ้านนักเรียน"
                  className="w-24 h-16 rounded-xl object-cover border border-emerald-200 shrink-0"
                />
              ) : (
                <div className="w-24 h-16 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-emerald-300 dark:border-slate-700 flex flex-col items-center justify-center text-emerald-700 dark:text-slate-400 shrink-0">
                  <Home className="w-4 h-4" />
                  <span className="text-[9.5px] font-bold">รูปบ้าน GIS</span>
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {villageName || 'เขตบริการโรงเรียนบ้านหาดเค็ด ต.เมืองจัง อ.ภูเพียง จ.น่าน'}
                </div>
                {distKm != null && (
                  <div className="text-slate-600 dark:text-slate-300">
                    ระยะห่างจากโรงเรียน <b className="text-indigo-700 dark:text-indigo-300">{Number(distKm).toFixed(2)} กม.</b>
                    {dirTh ? ` · ทิศ${dirTh}` : ''}
                  </div>
                )}
                {lat != null && lng != null && (
                  <div className="font-mono text-[10px] text-slate-500">
                    GPS (WGS84): {lat.toFixed(6)}, {lng.toFixed(6)}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {gMapsUrl && (
                <a
                  href={gMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" /> Google Maps
                </a>
              )}
              {gMapsNavUrl && (
                <a
                  href={gMapsNavUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1"
                >
                  <Navigation className="w-3 h-3" /> นำทางไปบ้าน
                </a>
              )}
              {gMaps3dUrl && (
                <a
                  href={gMaps3dUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-black text-[11px] inline-flex items-center gap-1"
                >
                  <Globe className="w-3 h-3" /> Google Maps 3D
                </a>
              )}
              {onOpenGisMap && (
                <button
                  type="button"
                  onClick={() => onOpenGisMap(student)}
                  className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer hover:bg-emerald-50"
                >
                  <MapPin className="w-3 h-3" /> บันทึกเยี่ยมบ้าน / SDQ
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Footer: Flip Cards (Prev / Next) + Quick Actions */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95">
          <div className="flex items-center gap-1.5">
            {studentsList && onSelectStudent && currentIdx >= 0 && (
              <>
                <button
                  type="button"
                  disabled={currentIdx <= 0}
                  onClick={() => onSelectStudent(studentsList[currentIdx - 1])}
                  className="px-2.5 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
                </button>
                <span className="text-[11px] font-bold text-slate-500 tabular-nums px-1">
                  {currentIdx + 1} / {studentsList.length}
                </span>
                <button
                  type="button"
                  disabled={currentIdx >= studentsList.length - 1}
                  onClick={() => onSelectStudent(studentsList[currentIdx + 1])}
                  className="px-2.5 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  ถัดไป <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onOpenIdCardStudio && (
              <button
                type="button"
                onClick={onOpenIdCardStudio}
                className="px-3 py-1.5 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200 text-xs font-black inline-flex items-center gap-1 cursor-pointer hover:bg-violet-200"
              >
                <CreditCard className="w-3.5 h-3.5" /> พิมพ์บัตร นร.
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(student);
                }}
                className="px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> แก้ไขข้อมูล
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              ปิด
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
