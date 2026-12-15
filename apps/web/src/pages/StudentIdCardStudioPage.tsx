import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  Building2,
  Camera,
  CheckCircle2,
  CreditCard,
  FileDown,
  Image as ImageIcon,
  Loader2,
  Palette,
  Printer,
  RotateCcw,
  Ruler,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { resizeImageFileToDataUrl } from '../lib/imageResizeHelper';
import { uploadImageToGoogleDrive } from '../services/googleDriveUpload';
import { generateA4PdfFromHtmlString, OFFICIAL_TH_SARABUN_FONT_CSS, triggerBlobDownload } from '../lib/pdfGenerator';
import { useSiteSettings } from '../context/SiteSettingsContext';

interface StudentRowDto {
  id: string;
  student_code: string;
  national_id?: string;
  full_name: string;
  gender: 'M' | 'F';
  birth_date_th?: string;
  grade_level: string;
  room_number: string;
  student_number: number;
  address?: string;
  phone?: string;
  photo_url?: string;
  status: string;
}

interface SavedTemplateDto {
  id: string;
  name_th: string;
  project_title: string;
  school_name_th?: string;
  school_subtitle_th?: string;
  footer_text?: string;
  orientation: 'LANDSCAPE' | 'PORTRAIT';
  card_width_mm?: number;
  card_height_mm?: number;
  border_radius_mm?: number;
  theme_key: string;
  custom_primary_color?: string;
  custom_accent_color?: string;
  custom_badge_bg?: string;
  school_logo_url?: string;
  logo_size_mm?: number;
  custom_bg_data_url?: string;
  academic_year: string;
  expiry_label: string;
  fields_config: {
    showLogo?: boolean;
    showPhoto: boolean;
    showStudentCode: boolean;
    showNationalId: boolean;
    maskNationalIdPdpa: boolean;
    showBirthDate: boolean;
    showPhone: boolean;
    showAddress: boolean;
    showQrCode: boolean;
    showDirectorSign?: boolean;
  };
}

const CARD_THEMES: Record<
  string,
  { label: string; primary: string; headerBg: string; accent: string; badgeBg: string; dot: string }
> = {
  emerald_school: {
    label: 'เขียวมรกต (มาตรฐาน ร.ร.)',
    primary: '#065f46',
    headerBg: 'linear-gradient(135deg, #065f46, #0d9488)',
    accent: '#059669',
    badgeBg: '#d1fae5',
    dot: 'bg-emerald-600',
  },
  navy_official: {
    label: 'กรมท่าทางการ (สพฐ.)',
    primary: '#0f172a',
    headerBg: 'linear-gradient(135deg, #0f172a, #1d4ed8)',
    accent: '#1e3a8a',
    badgeBg: '#dbeafe',
    dot: 'bg-blue-900',
  },
  royal_gold: {
    label: 'ทองราชการ (ธนาคารโรงเรียน)',
    primary: '#78350f',
    headerBg: 'linear-gradient(135deg, #78350f, #d97706)',
    accent: '#b45309',
    badgeBg: '#fef3c7',
    dot: 'bg-amber-600',
  },
  indigo_obec: {
    label: 'น้ำเงินอินดิโก้ (ค่าย/วิชาการ)',
    primary: '#1e1b4b',
    headerBg: 'linear-gradient(135deg, #1e1b4b, #4f46e5)',
    accent: '#4338ca',
    badgeBg: '#e0e7ff',
    dot: 'bg-indigo-600',
  },
  teal_modern: {
    label: 'ฟ้าเทอร์ควอยซ์ (ทัศนศึกษา/คล้องคอ)',
    primary: '#115e59',
    headerBg: 'linear-gradient(135deg, #0f766e, #0284c7)',
    accent: '#0d9488',
    badgeBg: '#ccfbf1',
    dot: 'bg-teal-600',
  },
  sunset_orange: {
    label: 'ส้มสดใส (กิจกรรม/กีฬา)',
    primary: '#c2410c',
    headerBg: 'linear-gradient(135deg, #c2410c, #f97316)',
    accent: '#ea580c',
    badgeBg: '#ffedd5',
    dot: 'bg-orange-500',
  },
  rose_health: {
    label: 'ชมพู-โรส (รับนม/สุขภาพ)',
    primary: '#9f1239',
    headerBg: 'linear-gradient(135deg, #9f1239, #ec4899)',
    accent: '#be123c',
    badgeBg: '#ffe4e6',
    dot: 'bg-rose-500',
  },
  violet_smart: {
    label: 'ม่วงสมาร์ต (นวัตกรรม/หุ่นยนต์)',
    primary: '#4c1d95',
    headerBg: 'linear-gradient(135deg, #4c1d95, #9333ea)',
    accent: '#7c3aed',
    badgeBg: '#f3e8ff',
    dot: 'bg-purple-600',
  },
};

const SIZE_PRESETS: ReadonlyArray<{
  key: string;
  label: string;
  widthMm: number;
  heightMm: number;
  orientation: 'LANDSCAPE' | 'PORTRAIT';
}> = [
  { key: 'cr80_l', label: 'CR80 แนวนอน (85.6×54)', widthMm: 85.6, heightMm: 54, orientation: 'LANDSCAPE' },
  { key: 'cr80_p', label: 'CR80 แนวตั้ง (54×85.6)', widthMm: 54, heightMm: 85.6, orientation: 'PORTRAIT' },
  { key: 'lanyard_l', label: 'คล้องคอ แนวนอน (90×60)', widthMm: 90, heightMm: 60, orientation: 'LANDSCAPE' },
  { key: 'lanyard_p', label: 'คล้องคอ แนวตั้ง (65×95)', widthMm: 65, heightMm: 95, orientation: 'PORTRAIT' },
  { key: 'camp_p', label: 'บัตรค่าย/แข่งขัน (70×100)', widthMm: 70, heightMm: 100, orientation: 'PORTRAIT' },
  { key: 'a7_p', label: 'ป้ายชื่อใหญ่ A7 (74×105)', widthMm: 74, heightMm: 105, orientation: 'PORTRAIT' },
];

const PRESETS: ReadonlyArray<{
  label: string;
  project_title: string;
  school_name_th: string;
  school_subtitle_th: string;
  footer_text: string;
  orientation: 'LANDSCAPE' | 'PORTRAIT';
  card_width_mm: number;
  card_height_mm: number;
  theme_key: string;
  showDirectorSign?: boolean;
}> = [
  {
    label: '1. บัตรนักเรียนมาตรฐาน (แนวนอน)',
    project_title: 'บัตรประจำตัวนักเรียน โรงเรียนบ้านหาดเค็ด',
    school_name_th: 'โรงเรียนบ้านหาดเค็ด',
    school_subtitle_th: 'สังกัด สพป.น่าน เขต 1',
    footer_text: 'KRUPOCK.COM · Student Smart ID',
    orientation: 'LANDSCAPE',
    card_width_mm: 85.6,
    card_height_mm: 54,
    theme_key: 'emerald_school',
    showDirectorSign: false,
  },
  {
    label: '2. บัตรธนาคารโรงเรียน / ออมทรัพย์',
    project_title: 'บัตรสมาชิกโครงการธนาคารโรงเรียน (ออมทรัพย์)',
    school_name_th: 'โรงเรียนบ้านหาดเค็ด',
    school_subtitle_th: 'โครงการธนาคารโรงเรียน สพป.น่าน เขต 1',
    footer_text: 'ธนาคารโรงเรียนบ้านหาดเค็ด · ปลูกฝังวินัยการออม',
    orientation: 'LANDSCAPE',
    card_width_mm: 85.6,
    card_height_mm: 54,
    theme_key: 'royal_gold',
    showDirectorSign: false,
  },
  {
    label: '3. บัตรค่ายวิชาการ / โครงการ (แนวตั้ง)',
    project_title: 'บัตรประจำตัวผู้เข้าร่วมโครงการ / ค่ายวิชาการ',
    school_name_th: 'โรงเรียนบ้านหาดเค็ด',
    school_subtitle_th: 'สังกัด สพป.น่าน เขต 1',
    footer_text: 'KRUPOCK.COM · Project Pass',
    orientation: 'PORTRAIT',
    card_width_mm: 54,
    card_height_mm: 85.6,
    theme_key: 'indigo_obec',
    showDirectorSign: false,
  },
  {
    label: '4. บัตรรับนมโรงเรียน / ห้องสมุด',
    project_title: 'บัตรสมาชิกห้องสมุด & โครงการนมโรงเรียน',
    school_name_th: 'โรงเรียนบ้านหาดเค็ด',
    school_subtitle_th: 'งานอนามัยและห้องสมุดโรงเรียนบ้านหาดเค็ด',
    footer_text: 'ดื่มนมทุกวัน รักการอ่าน · โรงเรียนบ้านหาดเค็ด',
    orientation: 'LANDSCAPE',
    card_width_mm: 85.6,
    card_height_mm: 54,
    theme_key: 'rose_health',
    showDirectorSign: false,
  },
  {
    label: '5. บัตรทางการโรงเรียน (แนวตั้ง + ลายเซ็น ผอ.)',
    project_title: 'บัตรประจำตัวนักเรียน (แบบทางการ)',
    school_name_th: 'โรงเรียนบ้านหาดเค็ด',
    school_subtitle_th: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    footer_text: 'บัตรประจำตัวนักเรียนอย่างเป็นทางการ',
    orientation: 'PORTRAIT',
    card_width_mm: 54,
    card_height_mm: 85.6,
    theme_key: 'navy_official',
    showDirectorSign: true,
  },
  {
    label: '6. บัตรคล้องคอแข่งขัน / ทัศนศึกษา (70×100 มม.)',
    project_title: 'บัตรประจำตัวผู้เข้าร่วมกิจกรรม / ทัศนศึกษา',
    school_name_th: 'โรงเรียนบ้านหาดเค็ด',
    school_subtitle_th: 'สังกัด สพป.น่าน เขต 1 · โทร 084-949-3448',
    footer_text: 'หากพบบัตรกรุณาส่งคืน โรงเรียนบ้านหาดเค็ด',
    orientation: 'PORTRAIT',
    card_width_mm: 70,
    card_height_mm: 100,
    theme_key: 'teal_modern',
    showDirectorSign: false,
  },
];

function computeA4Packing(widthMm: number, heightMm: number): { cols: number; rows: number; perPage: number } {
  const gapMm = 4;
  const cellPadMm = 2.8;
  const cols = Math.max(1, Math.floor((194 + gapMm) / (widthMm + cellPadMm + gapMm)));
  const rows = Math.max(1, Math.floor((272 + gapMm) / (heightMm + cellPadMm + gapMm)));
  return { cols, rows, perPage: cols * rows };
}

function formatNid(raw?: string, mask = true): string {
  const s = String(raw || '').trim();
  if (!s) return '-';
  if (!mask) return s;
  const digits = s.replace(/\D/g, '');
  if (digits.length === 13) {
    return `${digits[0]}-${digits.slice(1, 5)}-XXXXX-${digits.slice(10, 12)}-${digits[12]}`;
  }
  return s;
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const StudentIdCardStudioPage: React.FC = () => {
  const qc = useQueryClient();
  const { formatGrade, siteSettings } = useSiteSettings();
  const [gradeFilter, setGradeFilter] = useState<string>('ป.4');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewStudentId, setPreviewStudentId] = useState<string>('');
  const [previewQr, setPreviewQr] = useState<string>('');
  const [busyPdf, setBusyPdf] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [toast, setToast] = useState('');

  // Template designer state (flexible size, logo, texts, custom theme colors)
  const [tplName, setTplName] = useState('ต้นแบบบัตรนักเรียน 2569');
  const [projectTitle, setProjectTitle] = useState('บัตรประจำตัวนักเรียน โรงเรียนบ้านหาดเค็ด');
  const [schoolNameTh, setSchoolNameTh] = useState('โรงเรียนบ้านหาดเค็ด');
  const [schoolSubtitleTh, setSchoolSubtitleTh] = useState('สังกัด สพป.น่าน เขต 1');
  const [footerText, setFooterText] = useState('KRUPOCK.COM · Student Smart ID');
  const [orientation, setOrientation] = useState<'LANDSCAPE' | 'PORTRAIT'>('LANDSCAPE');
  const [cardWidthMm, setCardWidthMm] = useState<number>(85.6);
  const [cardHeightMm, setCardHeightMm] = useState<number>(54);
  const [borderRadiusMm, setBorderRadiusMm] = useState<number>(2.5);
  const [themeKey, setThemeKey] = useState<string>('emerald_school');
  const [useCustomColors, setUseCustomColors] = useState<boolean>(false);
  const [customPrimaryColor, setCustomPrimaryColor] = useState<string>('#065f46');
  const [customAccentColor, setCustomAccentColor] = useState<string>('#059669');
  const [customBadgeBg, setCustomBadgeBg] = useState<string>('#d1fae5');
  const [schoolLogoUrl, setSchoolLogoUrl] = useState<string>('');
  const [logoSizeMm, setLogoSizeMm] = useState<number>(10);
  const [customBgUrl, setCustomBgUrl] = useState<string>('');
  const [academicYear, setAcademicYear] = useState('2569');
  const [expiryLabel, setExpiryLabel] = useState('31 มีนาคม 2570');
  const [fields, setFields] = useState({
    showLogo: true,
    showPhoto: true,
    showStudentCode: true,
    showNationalId: true,
    maskNationalIdPdpa: true,
    showBirthDate: false,
    showPhone: true,
    showAddress: false,
    showQrCode: true,
    showDirectorSign: false,
  });

  // Auto-populate school logo from Site Settings if teacher hasn't uploaded a custom one yet
  useEffect(() => {
    if (!schoolLogoUrl && siteSettings?.logo_light_url) {
      setSchoolLogoUrl(siteSettings.logo_light_url);
    }
  }, [siteSettings?.logo_light_url]);

  const applyThemePreset = (key: string) => {
    const preset = CARD_THEMES[key] || CARD_THEMES.emerald_school;
    setThemeKey(key);
    setUseCustomColors(false);
    setCustomPrimaryColor(preset.primary);
    setCustomAccentColor(preset.accent);
    setCustomBadgeBg(preset.badgeBg);
  };

  const applyCardDimensions = (w: number, h: number) => {
    const clampedW = Math.min(155, Math.max(45, Number(w.toFixed(1))));
    const clampedH = Math.min(175, Math.max(45, Number(h.toFixed(1))));
    setCardWidthMm(clampedW);
    setCardHeightMm(clampedH);
    setOrientation(clampedH > clampedW ? 'PORTRAIT' : 'LANDSCAPE');
  };

  const swapOrientation = () => {
    const nextW = cardHeightMm;
    const nextH = cardWidthMm;
    setCardWidthMm(nextW);
    setCardHeightMm(nextH);
    setOrientation(nextH > nextW ? 'PORTRAIT' : 'LANDSCAPE');
  };

  const handleUploadSchoolLogo = async (file?: File) => {
    if (!file) return;
    setLogoUploading(true);
    try {
      const uploaded = await uploadImageToGoogleDrive(file, {
        subFolder: 'branding',
        maxWidth: 512,
        maxHeight: 512,
        quality: 0.9,
      });
      setSchoolLogoUrl(uploaded.directUrl);
      setFields((prev) => ({ ...prev, showLogo: true }));
      showToast('อัปโหลดโลโก้โรงเรียนลงบัตรประจำตัวเรียบร้อย!');
    } catch {
      const fallback = await resizeImageFileToDataUrl(file, 512, 512, 0.9, 'branding');
      setSchoolLogoUrl(fallback);
      setFields((prev) => ({ ...prev, showLogo: true }));
      showToast('นำเข้าโลโก้โรงเรียนลงบัตรเรียบร้อย!');
    } finally {
      setLogoUploading(false);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };

  const dirQuery = useQuery({
    queryKey: ['master-directory-overview-idcards'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        grades: string[];
        students: StudentRowDto[];
      }>('/master-directory/overview'),
  });

  const tplQuery = useQuery({
    queryKey: ['student-id-card-templates'],
    queryFn: () =>
      apiRequest<{ ok: boolean; items: SavedTemplateDto[] }>('/master-directory/id-card-templates'),
  });

  const allActive = useMemo(
    () => (dirQuery.data?.students || []).filter((s) => s.status === 'ACTIVE'),
    [dirQuery.data?.students]
  );

  const visibleStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allActive.filter((s) => {
      if (gradeFilter !== 'ALL' && s.grade_level !== gradeFilter) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        (s.national_id || '').toLowerCase().includes(q)
      );
    });
  }, [allActive, gradeFilter, search]);

  useEffect(() => {
    setSelectedIds(visibleStudents.map((s) => s.id));
    if (visibleStudents[0] && !visibleStudents.some((s) => s.id === previewStudentId)) {
      setPreviewStudentId(visibleStudents[0].id);
    }
  }, [gradeFilter, allActive.length]);

  const previewStu = useMemo(
    () => allActive.find((s) => s.id === previewStudentId) || visibleStudents[0] || allActive[0] || null,
    [allActive, previewStudentId, visibleStudents]
  );

  useEffect(() => {
    if (!previewStu) return;
    const payload = `KRUPOCK|${previewStu.student_code}|${previewStu.grade_level}|${previewStu.full_name}`;
    QRCode.toDataURL(payload, { width: 120, margin: 1 })
      .then(setPreviewQr)
      .catch(() => setPreviewQr(''));
  }, [previewStu?.id]);

  // Quick photo upload directly into Master Student DB
  const uploadPhotoMutation = useMutation({
    mutationFn: ({ id, photo_url }: { id: string; photo_url: string }) =>
      apiRequest(`/master-directory/students/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ photo_url }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['master-directory-overview-idcards'] });
      await qc.invalidateQueries({ queryKey: ['master-directory-overview'] });
      showToast('อัปโหลดรูปถ่ายนักเรียนลงฐานข้อมูลกลางเรียบร้อย!');
    },
  });

  const saveTplMutation = useMutation({
    mutationFn: () =>
      apiRequest('/master-directory/id-card-templates', {
        method: 'POST',
        body: JSON.stringify({
          name_th: tplName,
          project_title: projectTitle,
          school_name_th: schoolNameTh,
          school_subtitle_th: schoolSubtitleTh,
          footer_text: footerText,
          orientation,
          card_width_mm: cardWidthMm,
          card_height_mm: cardHeightMm,
          border_radius_mm: borderRadiusMm,
          theme_key: useCustomColors ? 'custom' : themeKey,
          custom_primary_color: useCustomColors ? customPrimaryColor : '',
          custom_accent_color: useCustomColors ? customAccentColor : '',
          custom_badge_bg: useCustomColors ? customBadgeBg : '',
          school_logo_url: schoolLogoUrl,
          logo_size_mm: logoSizeMm,
          custom_bg_data_url: customBgUrl,
          academic_year: academicYear,
          expiry_label: expiryLabel,
          fields_config: fields,
        }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['student-id-card-templates'] });
      showToast(`บันทึกต้นแบบบัตร "${tplName}" ลงฐานข้อมูลแล้ว!`);
    },
  });

  const deleteTplMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/master-directory/id-card-templates/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['student-id-card-templates'] });
      showToast('ลบต้นแบบบัตรเรียบร้อย');
    },
  });

  // Readiness stats
  const withPhotoCount = allActive.filter((s) => Boolean(s.photo_url)).length;
  const withPhoneCount = allActive.filter((s) => Boolean(s.phone?.trim())).length;
  const withNidCount = allActive.filter((s) => Boolean(s.national_id?.trim())).length;

  const baseTh = CARD_THEMES[themeKey] || CARD_THEMES.emerald_school;
  const th = useCustomColors
    ? {
        label: 'กำหนดสีเอง',
        primary: customPrimaryColor,
        headerBg: `linear-gradient(135deg, ${customPrimaryColor}, ${customAccentColor})`,
        accent: customAccentColor,
        badgeBg: customBadgeBg,
        dot: '',
      }
    : baseTh;

  const packing = useMemo(() => computeA4Packing(cardWidthMm, cardHeightMm), [cardWidthMm, cardHeightMm]);
  const directorLabel = siteSettings?.director_name_th || 'ผู้อำนวยการโรงเรียนบ้านหาดเค็ด';

  // Build crisp multi-page A4 batch printout HTML with flexible custom mm dimensions & school logo
  const buildBatchPrintHtml = async (studentsToPrint: StudentRowDto[]): Promise<string> => {
    const qrMap: Record<string, string> = {};
    if (fields.showQrCode) {
      await Promise.all(
        studentsToPrint.map(async (s) => {
          const txt = `KRUPOCK|${s.student_code}|${s.grade_level}|${s.full_name}`;
          qrMap[s.id] = await QRCode.toDataURL(txt, { width: 130, margin: 1 });
        })
      );
    }

    const { cols, perPage } = computeA4Packing(cardWidthMm, cardHeightMm);
    const pages: StudentRowDto[][] = [];
    for (let i = 0; i < studentsToPrint.length; i += perPage) {
      pages.push(studentsToPrint.slice(i, i + perPage));
    }

    const baseW = orientation === 'PORTRAIT' ? 54 : 85.6;
    const baseH = orientation === 'PORTRAIT' ? 85.6 : 54;
    const scale = Math.min(1.45, Math.max(0.75, Math.min(cardWidthMm / baseW, cardHeightMm / baseH)));
    const photoW = Number((19 * scale).toFixed(1));
    const photoH = Number((24 * scale).toFixed(1));
    const qrSize = Number(((orientation === 'PORTRAIT' ? 13 : 15) * scale).toFixed(1));
    const logoMm = Number(logoSizeMm.toFixed(1));

    const logoHtml =
      fields.showLogo && schoolLogoUrl
        ? `<img src="${schoolLogoUrl}" class="clogo" style="width:${logoMm}mm;height:${logoMm}mm;" />`
        : '';

    const cardHtml = (s: StudentRowDto) => {
      const gradeTxt = formatGrade(s.grade_level, s.room_number);
      const photoBox = fields.showPhoto
        ? s.photo_url
          ? `<img src="${s.photo_url}" class="photo" />`
          : `<div class="photo-placeholder">${s.gender === 'M' ? 'รูป นร. ชาย' : 'รูป นร. หญิง'}<br/>(1 นิ้ว)</div>`
        : '';
      const qrBox =
        fields.showQrCode && qrMap[s.id]
          ? `<img src="${qrMap[s.id]}" class="qr" />`
          : '';
      const bgStyle = customBgUrl
        ? `background-image:url('${customBgUrl}');background-size:cover;background-position:center;`
        : 'background:#ffffff;';
      const directorHtml = fields.showDirectorSign
        ? `<div class="csign">ลงชื่อ........................................<br/>(${esc(directorLabel)})</div>`
        : '';

      if (orientation === 'PORTRAIT') {
        return `<div class="card card-dyn" style="${bgStyle}">
          <div class="chdr" style="background:${th.headerBg};">
            ${logoHtml ? `<div class="chdr-logo-wrap">${logoHtml}</div>` : ''}
            <div style="font-size:${(8.8 * scale).toFixed(1)}pt;font-weight:800;line-height:1.1;">${esc(schoolNameTh)}</div>
            <div style="font-size:${(6.8 * scale).toFixed(1)}pt;opacity:0.95;line-height:1.15;">${esc(projectTitle)}</div>
          </div>
          <div class="cbody-p">
            ${photoBox}
            <div class="cname" style="font-size:${(10.2 * scale).toFixed(1)}pt;margin-top:2.5pt;">${esc(s.full_name)}</div>
            <div class="cgrade" style="background:${th.badgeBg};color:${th.accent};">ชั้น ${esc(gradeTxt)} · เลขที่ ${s.student_number}</div>
            <div class="cmeta">
              ${fields.showStudentCode ? `<div>รหัส นร.: <b>${esc(s.student_code)}</b></div>` : ''}
              ${fields.showNationalId ? `<div>เลข 13 หลัก: <b>${esc(formatNid(s.national_id, fields.maskNationalIdPdpa))}</b></div>` : ''}
              ${fields.showBirthDate && s.birth_date_th ? `<div>เกิด: ${esc(s.birth_date_th)}</div>` : ''}
              ${fields.showPhone && s.phone ? `<div>โทร: ${esc(s.phone)}</div>` : ''}
              ${fields.showAddress && s.address ? `<div style="font-size:${(6.2 * scale).toFixed(1)}pt;">${esc(s.address)}</div>` : ''}
            </div>
            ${directorHtml}
            ${qrBox}
          </div>
          <div class="cftr" style="background:${th.accent};">ปีการศึกษา ${esc(academicYear)} · หมดอายุ ${esc(expiryLabel)}</div>
        </div>`;
      }

      return `<div class="card card-dyn" style="${bgStyle}">
        <div class="chdr-l" style="background:${th.headerBg};">
          <div style="display:flex;align-items:center;gap:2mm;min-width:0;">
            ${logoHtml}
            <div style="min-width:0;">
              <div style="font-size:${(9.2 * scale).toFixed(1)}pt;font-weight:800;line-height:1.05;">${esc(projectTitle)}</div>
              <div style="font-size:${(7.0 * scale).toFixed(1)}pt;opacity:0.92;">${esc(schoolNameTh)} ${esc(schoolSubtitleTh)}</div>
            </div>
          </div>
          <div style="font-size:${(6.8 * scale).toFixed(1)}pt;font-weight:800;background:rgba(255,255,255,0.22);padding:1.5pt 5pt;border-radius:99px;flex-shrink:0;">ปี ${esc(academicYear)}</div>
        </div>
        <div class="cbody-l">
          ${photoBox}
          <div style="flex:1;min-width:0;">
            <div class="cname">${esc(s.full_name)}</div>
            <div class="cgrade" style="background:${th.badgeBg};color:${th.accent};display:inline-block;margin:2pt 0;">
              ชั้น ${esc(gradeTxt)} · เลขที่ ${s.student_number}
            </div>
            <div class="cmeta">
              ${fields.showStudentCode ? `<div>เลขประจำตัวนักเรียน: <b>${esc(s.student_code)}</b></div>` : ''}
              ${fields.showNationalId ? `<div>เลข 13 หลัก: <b>${esc(formatNid(s.national_id, fields.maskNationalIdPdpa))}</b></div>` : ''}
              ${fields.showBirthDate && s.birth_date_th ? `<div>วันเกิด: ${esc(s.birth_date_th)}</div>` : ''}
              ${fields.showPhone && s.phone ? `<div>โทร: ${esc(s.phone)}</div>` : ''}
              ${fields.showAddress && s.address ? `<div style="font-size:${(6.3 * scale).toFixed(1)}pt;">ที่อยู่: ${esc(s.address)}</div>` : ''}
            </div>
            ${directorHtml}
          </div>
          ${qrBox}
        </div>
        <div class="cftr" style="background:${th.accent};display:flex;justify-content:space-between;padding:2pt 7pt;">
          <span>${esc(footerText)}</span>
          <span>หมดอายุ: ${esc(expiryLabel)}</span>
        </div>
      </div>`;
    };

    const pagesHtml = pages
      .map(
        (chunk, idx) => `<div class="a4-page" data-orientation="portrait">
          <div class="pnote">แผ่นพิมพ์บัตรประจำตัวนักเรียน (${idx + 1}/${pages.length}) · ${esc(projectTitle)} · ขนาด ${cardWidthMm}×${cardHeightMm} มม. (${perPage} ใบ/แผ่น A4) · ตัดตามเส้นประ</div>
          <div class="card-grid">
            ${chunk.map((s) => `<div class="cut-cell">${cardHtml(s)}</div>`).join('')}
          </div>
        </div>`
      )
      .join('');

    return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>
    <title>พิมพ์บัตรประจำตัวนักเรียน (${studentsToPrint.length} ใบ)</title>
    <style>
      ${OFFICIAL_TH_SARABUN_FONT_CSS}
      @page { size: A4 portrait; margin: 7mm; }
      * { box-sizing: border-box; }
      body { font-family: "TH Sarabun New","TH SarabunPSK",sans-serif; margin: 0; padding: 8px; background: #cbd5e1; color: #0f172a; }
      .a4-page { width: 210mm; min-height: 297mm; margin: 0 auto 12px; background: #fff; padding: 7mm 8mm; page-break-after: always; }
      .a4-page:last-child { page-break-after: auto; }
      .pnote { font-size: 8.5pt; color: #475569; text-align: center; margin-bottom: 4mm; font-weight: 700; }
      .card-grid { display: grid; grid-template-columns: repeat(${cols}, ${(cardWidthMm + 2.8).toFixed(1)}mm); gap: 4mm; justify-content: center; }
      .cut-cell { border: 0.6pt dashed #94a3b8; padding: 1.2mm; border-radius: ${(borderRadiusMm + 0.6).toFixed(1)}mm; display: flex; align-items: center; justify-content: center; }
      .card { border-radius: ${borderRadiusMm}mm; overflow: hidden; border: 0.7pt solid #cbd5e1; display: flex; flex-direction: column; justify-content: space-between; }
      .card-dyn { width: ${cardWidthMm}mm; height: ${cardHeightMm}mm; }
      .clogo { object-fit: contain; background: rgba(255,255,255,0.92); border-radius: 50%; padding: 0.6mm; flex-shrink: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.18); }
      .chdr-logo-wrap { display: flex; justify-content: center; margin-bottom: 1mm; }
      .chdr-l { color: #fff; padding: ${(2.2 * scale).toFixed(1)}mm ${(2.8 * scale).toFixed(1)}mm; display: flex; justify-content: space-between; align-items: center; gap: 2mm; }
      .chdr { color: #fff; padding: ${(2.2 * scale).toFixed(1)}mm 2mm; text-align: center; }
      .cbody-l { display: flex; align-items: center; gap: ${(2.6 * scale).toFixed(1)}mm; padding: ${(2.0 * scale).toFixed(1)}mm ${(2.8 * scale).toFixed(1)}mm; flex: 1; background: rgba(255,255,255,0.88); }
      .cbody-p { display: flex; flex-direction: column; align-items: center; text-align: center; padding: ${(2.0 * scale).toFixed(1)}mm; flex: 1; background: rgba(255,255,255,0.90); }
      .photo { width: ${photoW}mm; height: ${photoH}mm; object-fit: cover; border-radius: 2mm; border: 0.8pt solid #94a3b8; flex-shrink: 0; }
      .photo-placeholder { width: ${photoW}mm; height: ${photoH}mm; border-radius: 2mm; border: 0.8pt dashed #94a3b8; background: #f1f5f9; color: #64748b; font-size: ${(6 * scale).toFixed(1)}pt; display: flex; align-items: center; justify-content: center; text-align: center; flex-shrink: 0; font-weight: 700; }
      .qr { width: ${qrSize}mm; height: ${qrSize}mm; flex-shrink: 0; border-radius: 1mm; background: #fff; padding: 0.5mm; }
      .cbody-p .qr { margin-top: auto; }
      .cname { font-size: ${(9.5 * scale).toFixed(1)}pt; font-weight: 800; color: #0f172a; line-height: 1.15; }
      .cgrade { font-size: ${(7.5 * scale).toFixed(1)}pt; font-weight: 800; padding: 0.8pt 5pt; border-radius: 99px; }
      .cmeta { font-size: ${(7 * scale).toFixed(1)}pt; color: #334155; line-height: 1.28; margin-top: 1pt; }
      .csign { font-size: ${(5.8 * scale).toFixed(1)}pt; color: #475569; margin-top: 2pt; line-height: 1.15; }
      .cftr { color: #fff; font-size: ${(6.2 * scale).toFixed(1)}pt; font-weight: 700; text-align: center; padding: 1.4pt 4pt; }
      @media print { body { background: #fff; padding: 0; } .a4-page { margin: 0; padding: 0; } }
    </style></head>
    <body data-orientation="portrait">${pagesHtml}</body></html>`;
  };

  const chosenStudents = useMemo(
    () => allActive.filter((s) => selectedIds.includes(s.id)),
    [allActive, selectedIds]
  );

  const handlePrintBatch = async () => {
    if (chosenStudents.length === 0) return;
    const html = await buildBatchPrintHtml(chosenStudents);
    const w = window.open('', '_blank', 'width=960,height=800');
    if (!w) return;
    w.document.write(html + '<script>window.onload=()=>window.print();</script>');
    w.document.close();
  };

  const handleDownloadBatchPdf = async () => {
    if (chosenStudents.length === 0) return;
    setBusyPdf(true);
    try {
      const html = await buildBatchPrintHtml(chosenStudents);
      const out = await generateA4PdfFromHtmlString(
        html,
        `บัตรประจำตัวนักเรียน_${gradeFilter}_${chosenStudents.length}ใบ.pdf`
      );
      triggerBlobDownload(out.blob, out.file.name);
      showToast(`สร้าง PDF บัตรประจำตัว ${chosenStudents.length} ใบ (${out.pageCount} หน้า A4) สำเร็จ!`);
    } catch {
      showToast('สร้างไฟล์ PDF ไม่สำเร็จ กรุณาใช้ปุ่มสั่งพิมพ์ A4');
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-700 text-white p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              ดึงข้อมูลอัตโนมัติจากฐานข้อมูลกลาง ({allActive.length} คน · อ.3–ม.3) · ปรับขนาดอิสระ ({cardWidthMm}×{cardHeightMm} มม. · {packing.perPage} ใบ/แผ่น A4)
            </span>
            <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-amber-300" />
              สตูดิโอทำบัตรประจำตัวนักเรียน &amp; บัตรโครงการ (Batch Print A4)
            </h1>
            <p className="text-xs text-emerald-50">
              กำหนดขนาดบัตรยืดหยุ่นตามงาน อัปโหลดโลโก้โรงเรียนและพื้นหลังต้นแบบได้เอง ปรับแต่งข้อความ-สีธีม-เทมเพลตแนวนอน/แนวตั้ง/แบบทางการ พร้อม QR Code และสั่งพิมพ์จัดหน้าอัตโนมัติบนกระดาษ A4 มีเส้นประตัดบัตร
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={chosenStudents.length === 0 || busyPdf}
              onClick={() => void handleDownloadBatchPdf()}
              className="px-4 py-2.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
            >
              {busyPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              PDF ({chosenStudents.length} ใบ)
            </button>
            <button
              type="button"
              disabled={chosenStudents.length === 0}
              onClick={() => void handlePrintBatch()}
              className="px-4 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" /> สั่งพิมพ์ A4 ({chosenStudents.length} ใบ)
            </button>
          </div>
        </div>

        {/* Data Readiness Analysis Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/15 backdrop-blur-xs px-3.5 py-2.5">
            <div className="text-[10.5px] opacity-85 font-bold">นักเรียนในสิทธิ์การเข้าถึง</div>
            <div className="text-lg font-black">{allActive.length} คน</div>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-xs px-3.5 py-2.5">
            <div className="text-[10.5px] opacity-85 font-bold">มีรูปถ่ายประจำตัวแล้ว</div>
            <div className="text-lg font-black text-amber-200">
              {withPhotoCount}/{allActive.length} คน
            </div>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-xs px-3.5 py-2.5">
            <div className="text-[10.5px] opacity-85 font-bold">มีเลขประจำตัว 13 หลัก</div>
            <div className="text-lg font-black text-emerald-200">
              {withNidCount}/{allActive.length} คน
            </div>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-xs px-3.5 py-2.5">
            <div className="text-[10.5px] opacity-85 font-bold">มีเบอร์โทรศัพท์ติดต่อ</div>
            <div className="text-lg font-black">
              {withPhoneCount}/{allActive.length} คน
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Left Designer & Live Card Preview | Right Student Roster + Quick Photo Upload */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Template Designer + Live Card Preview */}
        <div className="xl:col-span-6 space-y-4">
          {/* Live Flexible Card Preview */}
          <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-5 flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-black text-slate-600 dark:text-slate-300">
              <span data-testid="idcard-live-size-badge">
                ตัวอย่างบัตรจริง ({orientation === 'LANDSCAPE' ? 'แนวนอน' : 'แนวตั้ง'} · {cardWidthMm} × {cardHeightMm} มม.)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200">
                จัดวางได้ {packing.perPage} ใบ / แผ่น A4 ({packing.cols}×{packing.rows})
              </span>
            </div>

            {previewStu && orientation === 'LANDSCAPE' && (
              <div
                data-testid="idcard-live-preview"
                className="w-full max-w-[400px] overflow-hidden shadow-2xl border border-slate-300 flex flex-col justify-between bg-white transition-all"
                style={{
                  aspectRatio: `${cardWidthMm} / ${cardHeightMm}`,
                  borderRadius: `${Math.round(borderRadiusMm * 4.5)}px`,
                  ...(customBgUrl
                    ? { backgroundImage: `url(${customBgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : {}),
                }}
              >
                <div
                  className="px-3.5 py-2 text-white flex items-center justify-between gap-2"
                  style={{ background: th.headerBg }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {fields.showLogo && schoolLogoUrl && (
                      <img
                        src={schoolLogoUrl}
                        alt="โลโก้โรงเรียน"
                        className="rounded-full bg-white/95 p-0.5 object-contain shadow-xs shrink-0"
                        style={{
                          width: `${Math.round(logoSizeMm * 3.6)}px`,
                          height: `${Math.round(logoSizeMm * 3.6)}px`,
                        }}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-black leading-tight truncate">{projectTitle}</div>
                      <div className="text-[9.5px] opacity-90 truncate">
                        {schoolNameTh} {schoolSubtitleTh}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-[9.5px] font-black shrink-0">
                    ปี {academicYear}
                  </span>
                </div>
                <div className="flex-1 px-3.5 py-2 flex items-center gap-3 bg-white/88">
                  {fields.showPhoto &&
                    (previewStu.photo_url ? (
                      <img
                        src={previewStu.photo_url}
                        alt={previewStu.full_name}
                        className="w-[72px] h-[92px] rounded-xl object-cover border border-slate-300 shadow-xs shrink-0"
                      />
                    ) : (
                      <div className="w-[72px] h-[92px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[9px] text-slate-400 font-bold text-center px-1 shrink-0">
                        <Camera className="w-4 h-4 mb-0.5" />
                        ยังไม่มีรูป
                      </div>
                    ))}
                  <div className="flex-1 min-w-0 space-y-0.5 text-slate-900">
                    <div className="text-sm font-black leading-tight truncate">{previewStu.full_name}</div>
                    <span
                      className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black"
                      style={{ background: th.badgeBg, color: th.accent }}
                    >
                      ชั้น {formatGrade(previewStu.grade_level, previewStu.room_number)} · เลขที่{' '}
                      {previewStu.student_number}
                    </span>
                    <div className="text-[10px] text-slate-600 space-y-0.5 pt-0.5">
                      {fields.showStudentCode && (
                        <div>
                          รหัสประจำตัว: <b className="font-mono">{previewStu.student_code}</b>
                        </div>
                      )}
                      {fields.showNationalId && (
                        <div>
                          เลข 13 หลัก:{' '}
                          <b className="font-mono">
                            {formatNid(previewStu.national_id, fields.maskNationalIdPdpa)}
                          </b>
                        </div>
                      )}
                      {fields.showBirthDate && previewStu.birth_date_th && (
                        <div>เกิด: {previewStu.birth_date_th}</div>
                      )}
                      {fields.showPhone && previewStu.phone && <div>โทร: {previewStu.phone}</div>}
                      {fields.showAddress && previewStu.address && (
                        <div className="text-[9px] truncate">ที่อยู่: {previewStu.address}</div>
                      )}
                    </div>
                    {fields.showDirectorSign && (
                      <div className="pt-1 text-[8.5px] text-slate-500 leading-tight">
                        ลงชื่อ.................................. ({directorLabel})
                      </div>
                    )}
                  </div>
                  {fields.showQrCode && previewQr && (
                    <img
                      src={previewQr}
                      alt="QR"
                      className="w-14 h-14 rounded-lg border border-slate-200 bg-white p-0.5 shrink-0"
                    />
                  )}
                </div>
                <div
                  className="px-3.5 py-1 text-white text-[9px] font-bold flex justify-between gap-2"
                  style={{ background: th.accent }}
                >
                  <span className="truncate">{footerText}</span>
                  <span className="shrink-0">หมดอายุ: {expiryLabel}</span>
                </div>
              </div>
            )}

            {previewStu && orientation === 'PORTRAIT' && (
              <div
                data-testid="idcard-live-preview"
                className="w-[245px] overflow-hidden shadow-2xl border border-slate-300 flex flex-col justify-between bg-white transition-all"
                style={{
                  aspectRatio: `${cardWidthMm} / ${cardHeightMm}`,
                  borderRadius: `${Math.round(borderRadiusMm * 4.5)}px`,
                  ...(customBgUrl
                    ? { backgroundImage: `url(${customBgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : {}),
                }}
              >
                <div className="px-3 py-2 text-white text-center flex flex-col items-center gap-1" style={{ background: th.headerBg }}>
                  {fields.showLogo && schoolLogoUrl && (
                    <img
                      src={schoolLogoUrl}
                      alt="โลโก้โรงเรียน"
                      className="rounded-full bg-white/95 p-0.5 object-contain shadow-xs"
                      style={{
                        width: `${Math.round(logoSizeMm * 3.4)}px`,
                        height: `${Math.round(logoSizeMm * 3.4)}px`,
                      }}
                    />
                  )}
                  <div className="text-[11px] font-black leading-tight">{schoolNameTh}</div>
                  <div className="text-[8.5px] opacity-95 leading-tight">{projectTitle}</div>
                </div>
                <div className="flex-1 p-3 flex flex-col items-center text-center gap-1 bg-white/90 text-slate-900">
                  {fields.showPhoto &&
                    (previewStu.photo_url ? (
                      <img
                        src={previewStu.photo_url}
                        alt={previewStu.full_name}
                        className="w-[78px] h-[96px] rounded-xl object-cover border border-slate-300"
                      />
                    ) : (
                      <div className="w-[78px] h-[96px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[9px] text-slate-400 font-bold">
                        <Camera className="w-4 h-4 mb-0.5" />
                        ยังไม่มีรูป
                      </div>
                    ))}
                  <div className="text-xs font-black leading-tight">{previewStu.full_name}</div>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[9.5px] font-black"
                    style={{ background: th.badgeBg, color: th.accent }}
                  >
                    ชั้น {formatGrade(previewStu.grade_level, previewStu.room_number)} · เลขที่{' '}
                    {previewStu.student_number}
                  </span>
                  <div className="text-[9.5px] text-slate-600 space-y-0.5">
                    {fields.showStudentCode && (
                      <div>
                        รหัส นร.: <b className="font-mono">{previewStu.student_code}</b>
                      </div>
                    )}
                    {fields.showNationalId && (
                      <div className="font-mono text-[8.5px]">
                        {formatNid(previewStu.national_id, fields.maskNationalIdPdpa)}
                      </div>
                    )}
                    {fields.showBirthDate && previewStu.birth_date_th && (
                      <div>เกิด: {previewStu.birth_date_th}</div>
                    )}
                    {fields.showPhone && previewStu.phone && <div>โทร: {previewStu.phone}</div>}
                  </div>
                  {fields.showDirectorSign && (
                    <div className="text-[8px] text-slate-500 leading-tight pt-0.5">
                      ลงชื่อ....................................
                      <div>({directorLabel})</div>
                    </div>
                  )}
                  {fields.showQrCode && previewQr && (
                    <img src={previewQr} alt="QR" className="w-12 h-12 mt-auto rounded border border-slate-200" />
                  )}
                </div>
                <div className="py-1 px-2 text-white text-[8.5px] font-bold text-center truncate" style={{ background: th.accent }}>
                  ปีการศึกษา {academicYear} · หมดอายุ {expiryLabel}
                </div>
              </div>
            )}
          </div>

          {/* Template Config Card */}
          <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5 shadow-xs">
            <h2 className="font-black text-sm flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-indigo-600" /> เลือกโครงสร้าง / เทมเพลตบัตร (แนวนอน · แนวตั้ง · แบบโรงเรียน)
            </h2>

            {/* Presets (Original 4 + 2 Official School Presets) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5" data-testid="idcard-presets-grid">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setProjectTitle(p.project_title);
                    setSchoolNameTh(p.school_name_th);
                    setSchoolSubtitleTh(p.school_subtitle_th);
                    setFooterText(p.footer_text);
                    setOrientation(p.orientation);
                    setCardWidthMm(p.card_width_mm);
                    setCardHeightMm(p.card_height_mm);
                    applyThemePreset(p.theme_key);
                    setFields((prev) => ({
                      ...prev,
                      showDirectorSign: Boolean(p.showDirectorSign),
                    }));
                    showToast(`ใช้เทมเพลต "${p.label}" (${p.card_width_mm}×${p.card_height_mm} มม.)`);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-left font-bold text-[11px] hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Flexible Card Dimensions Panel */}
            <div
              data-testid="idcard-size-panel"
              className="p-3 rounded-2xl border border-sky-200 dark:border-sky-900 bg-sky-50/50 dark:bg-sky-950/20 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-black text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                  <Ruler className="w-4 h-4 text-sky-600" />
                  กำหนดขนาดบัตรแบบยืดหยุ่น (มม.) · จัดวางอัตโนมัติ {packing.perPage} ใบ/แผ่น A4
                </div>
                <button
                  type="button"
                  onClick={swapOrientation}
                  className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200 font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer hover:bg-sky-100"
                >
                  <ArrowLeftRight className="w-3 h-3" /> สลับแนวนอน ↔ แนวตั้ง
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SIZE_PRESETS.map((sp) => {
                  const active =
                    Math.abs(cardWidthMm - sp.widthMm) < 0.2 && Math.abs(cardHeightMm - sp.heightMm) < 0.2;
                  return (
                    <button
                      key={sp.key}
                      type="button"
                      onClick={() => applyCardDimensions(sp.widthMm, sp.heightMm)}
                      className={`px-2.5 py-1 rounded-full border text-[10.5px] font-bold cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                      }`}
                    >
                      {sp.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="space-y-1">
                  <div className="flex justify-between font-bold text-[11px]">
                    <span>ความกว้าง (มม.)</span>
                    <span className="font-mono text-sky-700 dark:text-sky-300">{cardWidthMm}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="range"
                      min={45}
                      max={150}
                      step={0.5}
                      value={cardWidthMm}
                      onChange={(e) => applyCardDimensions(Number(e.target.value), cardHeightMm)}
                      className="flex-1 accent-sky-600"
                    />
                    <input
                      type="number"
                      min={45}
                      max={155}
                      step={0.5}
                      value={cardWidthMm}
                      onChange={(e) => applyCardDimensions(Number(e.target.value) || 85.6, cardHeightMm)}
                      className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-center font-mono font-bold"
                    />
                  </div>
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between font-bold text-[11px]">
                    <span>ความสูง (มม.)</span>
                    <span className="font-mono text-sky-700 dark:text-sky-300">{cardHeightMm}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="range"
                      min={45}
                      max={160}
                      step={0.5}
                      value={cardHeightMm}
                      onChange={(e) => applyCardDimensions(cardWidthMm, Number(e.target.value))}
                      className="flex-1 accent-sky-600"
                    />
                    <input
                      type="number"
                      min={45}
                      max={175}
                      step={0.5}
                      value={cardHeightMm}
                      onChange={(e) => applyCardDimensions(cardWidthMm, Number(e.target.value) || 54)}
                      className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-center font-mono font-bold"
                    />
                  </div>
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between font-bold text-[11px]">
                    <span>ความโค้งมุม (มม.)</span>
                    <span className="font-mono text-sky-700 dark:text-sky-300">{borderRadiusMm}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={0.5}
                    value={borderRadiusMm}
                    onChange={(e) => setBorderRadiusMm(Number(e.target.value))}
                    className="w-full accent-indigo-600 mt-1.5"
                  />
                </label>
              </div>
            </div>

            {/* School Logo Uploader Panel */}
            <div
              data-testid="idcard-logo-upload-box"
              className="p-3 rounded-2xl border border-dashed border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {schoolLogoUrl ? (
                    <img
                      src={schoolLogoUrl}
                      alt="โลโก้โรงเรียน"
                      className="w-10 h-10 rounded-full object-contain bg-white border border-emerald-300 p-0.5 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-black text-emerald-900 dark:text-emerald-200">
                      อัปโหลดโลโก้โรงเรียนลงบนบัตร (รองรับ PNG พื้นหลังโปร่งใส)
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {schoolLogoUrl ? 'แสดงโลโก้บนหัวบัตรแล้ว · ปรับขนาดได้ด้านล่าง' : 'ยังไม่ได้อัปโหลดโลโก้โรงเรียน'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer">
                    {logoUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    {logoUploading ? 'กำลังอัปโหลด...' : schoolLogoUrl ? 'เปลี่ยนโลโก้' : 'อัปโหลดโลโก้โรงเรียน'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadSchoolLogo(e.target.files?.[0])}
                    />
                  </label>
                  {schoolLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setSchoolLogoUrl('')}
                      className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-rose-200 text-rose-600 font-bold text-[10.5px] cursor-pointer"
                    >
                      ลบโลโก้
                    </button>
                  )}
                </div>
              </div>
              {schoolLogoUrl && (
                <div className="flex items-center gap-3 pt-1">
                  <span className="font-bold text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                    ขนาดโลโก้ ({logoSizeMm} มม.)
                  </span>
                  <input
                    type="range"
                    min={6}
                    max={18}
                    step={0.5}
                    value={logoSizeMm}
                    onChange={(e) => setLogoSizeMm(Number(e.target.value))}
                    className="flex-1 accent-emerald-600"
                  />
                </div>
              )}
            </div>

            {/* Customizable Texts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">ชื่อโครงการ / หัวบัตร</span>
                <input
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ชื่อโรงเรียนบนบัตร</span>
                <input
                  value={schoolNameTh}
                  onChange={(e) => setSchoolNameTh(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">สังกัด / ข้อความรอง</span>
                <input
                  value={schoolSubtitleTh}
                  onChange={(e) => setSchoolSubtitleTh(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ข้อความแถบท้ายบัตร</span>
                <input
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ปีการศึกษา / วันหมดอายุ</span>
                <div className="flex gap-1.5">
                  <input
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-16 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-center font-bold"
                  />
                  <input
                    value={expiryLabel}
                    onChange={(e) => setExpiryLabel(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                </div>
              </label>
            </div>

            {/* Theme Color Presets + Custom Color Pickers */}
            <div className="space-y-2" data-testid="idcard-theme-section">
              <div className="flex items-center justify-between">
                <span className="font-black text-slate-700 dark:text-slate-200">เลือกสีธีมบัตร (8 ธีมมาตรฐาน + กำหนดสีเอง)</span>
                {useCustomColors && (
                  <button
                    type="button"
                    onClick={() => applyThemePreset(themeKey)}
                    className="text-[10.5px] font-bold text-indigo-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> กลับไปใช้สีธีมเดิม
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(CARD_THEMES).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => applyThemePreset(k)}
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      !useCustomColors && themeKey === k
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${v.dot}`} />
                    {v.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <label className="flex items-center gap-2 font-bold text-[11px] cursor-pointer">
                  <input
                    type="color"
                    value={customPrimaryColor}
                    onChange={(e) => {
                      setCustomPrimaryColor(e.target.value);
                      setUseCustomColors(true);
                    }}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <span>สีหัวบัตรหลัก</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-[11px] cursor-pointer">
                  <input
                    type="color"
                    value={customAccentColor}
                    onChange={(e) => {
                      setCustomAccentColor(e.target.value);
                      setUseCustomColors(true);
                    }}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <span>สีรอง / แถบท้าย</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-[11px] cursor-pointer">
                  <input
                    type="color"
                    value={customBadgeBg}
                    onChange={(e) => {
                      setCustomBadgeBg(e.target.value);
                      setUseCustomColors(true);
                    }}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <span>สีพื้นป้ายชั้น</span>
                </label>
              </div>
            </div>

            {/* Custom Background Template Upload (ตามต้นแบบที่ครูส่งให้) */}
            <div className="p-3 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                <ImageIcon className="w-4 h-4 text-indigo-600" />
                <span>อัปโหลดภาพพื้นหลัง/กรอบต้นแบบบัตรของครู (ไม่บังคับ)</span>
              </div>
              <div className="flex items-center gap-2">
                <label className="px-3 py-1 rounded-full bg-indigo-600 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3" /> เลือกไฟล์ภาพ
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await resizeImageFileToDataUrl(f, 1200, 800, 0.8, 'id_cards');
                      setCustomBgUrl(url);
                      showToast('นำเข้าภาพพื้นหลังต้นแบบบัตรเรียบร้อย!');
                    }}
                  />
                </label>
                {customBgUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomBgUrl('')}
                    className="text-rose-600 font-bold text-[11px] cursor-pointer"
                  >
                    ล้างพื้นหลัง
                  </button>
                )}
              </div>
            </div>

            {/* Field Toggles */}
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {[
                { k: 'showLogo' as const, l: 'แสดงโลโก้โรงเรียนบนบัตร' },
                { k: 'showPhoto' as const, l: 'แสดงรูปถ่ายประจำตัว' },
                { k: 'showStudentCode' as const, l: 'แสดงรหัสประจำตัว นร.' },
                { k: 'showNationalId' as const, l: 'แสดงเลข 13 หลัก' },
                { k: 'maskNationalIdPdpa' as const, l: 'ปิดบังเลข 13 หลัก (PDPA)' },
                { k: 'showBirthDate' as const, l: 'แสดงวัน/เดือน/ปีเกิด' },
                { k: 'showPhone' as const, l: 'แสดงเบอร์โทรศัพท์' },
                { k: 'showAddress' as const, l: 'แสดงที่อยู่ปัจจุบัน' },
                { k: 'showQrCode' as const, l: 'แสดง QR Code ประจำตัว' },
                { k: 'showDirectorSign' as const, l: 'แสดงช่องลงชื่อ ผอ. (ทางการ)' },
              ].map((f) => (
                <label key={f.k} className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fields[f.k]}
                    onChange={(e) => setFields({ ...fields, [f.k]: e.target.checked })}
                    className="accent-emerald-600"
                  />
                  <span>{f.l}</span>
                </label>
              ))}
            </div>

            {/* Save Template to DB */}
            <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="ตั้งชื่อต้นแบบเพื่อบันทึกเก็บไว้ใช้ครั้งถัดไป"
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
              />
              <button
                type="button"
                disabled={saveTplMutation.isPending}
                onClick={() => saveTplMutation.mutate()}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> บันทึกต้นแบบ
              </button>
            </div>

            {(tplQuery.data?.items || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tplQuery.data!.items.map((t) => (
                  <div
                    key={t.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[10.5px] font-bold"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTplName(t.name_th);
                        setProjectTitle(t.project_title);
                        setSchoolNameTh(t.school_name_th || 'โรงเรียนบ้านหาดเค็ด');
                        setSchoolSubtitleTh(t.school_subtitle_th || 'สังกัด สพป.น่าน เขต 1');
                        setFooterText(t.footer_text || 'KRUPOCK.COM · Student Smart ID');
                        setOrientation(t.orientation);
                        setCardWidthMm(t.card_width_mm || (t.orientation === 'PORTRAIT' ? 54 : 85.6));
                        setCardHeightMm(t.card_height_mm || (t.orientation === 'PORTRAIT' ? 85.6 : 54));
                        setBorderRadiusMm(t.border_radius_mm ?? 2.5);
                        if (t.theme_key === 'custom' && t.custom_primary_color) {
                          setUseCustomColors(true);
                          setCustomPrimaryColor(t.custom_primary_color);
                          setCustomAccentColor(t.custom_accent_color || '#059669');
                          setCustomBadgeBg(t.custom_badge_bg || '#d1fae5');
                        } else {
                          applyThemePreset(t.theme_key);
                        }
                        if (t.school_logo_url !== undefined) setSchoolLogoUrl(t.school_logo_url);
                        if (t.logo_size_mm) setLogoSizeMm(t.logo_size_mm);
                        setCustomBgUrl(t.custom_bg_data_url || '');
                        setAcademicYear(t.academic_year);
                        setExpiryLabel(t.expiry_label);
                        setFields({
                          showLogo: t.fields_config?.showLogo !== false,
                          showPhoto: t.fields_config?.showPhoto !== false,
                          showStudentCode: t.fields_config?.showStudentCode !== false,
                          showNationalId: Boolean(t.fields_config?.showNationalId ?? true),
                          maskNationalIdPdpa: Boolean(t.fields_config?.maskNationalIdPdpa ?? true),
                          showBirthDate: Boolean(t.fields_config?.showBirthDate ?? false),
                          showPhone: Boolean(t.fields_config?.showPhone ?? true),
                          showAddress: Boolean(t.fields_config?.showAddress ?? false),
                          showQrCode: t.fields_config?.showQrCode !== false,
                          showDirectorSign: Boolean(t.fields_config?.showDirectorSign ?? false),
                        });
                        showToast(`โหลดต้นแบบ "${t.name_th}" แล้ว`);
                      }}
                      className="cursor-pointer hover:text-indigo-600"
                    >
                      📄 {t.name_th}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTplMutation.mutate(t.id)}
                      className="text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Student Selector & Inline Quick Photo Upload */}
        <div className="xl:col-span-6 rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-black text-sm">
              เลือกนักเรียนที่จะพิมพ์บัตร ({selectedIds.length} คน) &amp; อัปโหลดรูปด่วน
            </h2>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === visibleStudents.length
                    ? []
                    : visibleStudents.map((s) => s.id)
                )
              }
              className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 font-black text-[11px] cursor-pointer"
            >
              {selectedIds.length === visibleStudents.length ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งชั้นนี้'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGradeFilter('ALL')}
              className={`px-2.5 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                gradeFilter === 'ALL' ? 'bg-slate-900 text-amber-300' : 'bg-slate-100 text-slate-700'
              }`}
            >
              ทุกชั้น ({allActive.length})
            </button>
            {(dirQuery.data?.grades || ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3']).map(
              (g) => {
                const cnt = allActive.filter((s) => s.grade_level === g).length;
                if (cnt === 0) return null;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradeFilter(g)}
                    className={`px-2.5 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                      gradeFilter === g ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {g} ({cnt})
                  </button>
                );
              }
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ / รหัสนักเรียน..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 font-bold"
            />
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {visibleStudents.map((s) => {
              const checked = selectedIds.includes(s.id);
              const isPreview = previewStu?.id === s.id;
              return (
                <div
                  key={s.id}
                  onClick={() => setPreviewStudentId(s.id)}
                  className={`py-2 px-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer transition ${
                    isPreview ? 'bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-emerald-400' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setSelectedIds(
                          e.target.checked
                            ? [...selectedIds, s.id]
                            : selectedIds.filter((x) => x !== s.id)
                        )
                      }
                      className="w-4 h-4 accent-emerald-600 shrink-0"
                    />
                    {s.photo_url ? (
                      <img
                        src={s.photo_url}
                        alt={s.full_name}
                        className="w-9 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-11 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[9px] text-slate-400 font-bold shrink-0">
                        ไม่มีรูป
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-black text-slate-900 dark:text-white truncate">
                        {s.full_name}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        ชั้น {formatGrade(s.grade_level, s.room_number)} · เลขที่ {s.student_number} · รหัส{' '}
                        <span className="font-mono">{s.student_code}</span>
                      </div>
                    </div>
                  </div>
                  <label
                    onClick={(e) => e.stopPropagation()}
                    className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-indigo-300 text-indigo-700 font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-50 shrink-0"
                  >
                    <Camera className="w-3 h-3" /> {s.photo_url ? 'เปลี่ยนรูป' : '+ รูปถ่าย'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const dataUrl = await resizeImageFileToDataUrl(f, 600, 750, 0.8, 'students');
                        uploadPhotoMutation.mutate({ id: s.id, photo_url: dataUrl });
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
