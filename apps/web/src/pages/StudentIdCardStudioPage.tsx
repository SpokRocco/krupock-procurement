import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  FileDown,
  Image as ImageIcon,
  Loader2,
  Palette,
  Printer,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { resizeImageFileToDataUrl } from '../lib/imageResizeHelper';
import { generateA4PdfFromHtmlString, triggerBlobDownload } from '../lib/pdfGenerator';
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
  orientation: 'LANDSCAPE' | 'PORTRAIT';
  theme_key: string;
  custom_bg_data_url?: string;
  academic_year: string;
  expiry_label: string;
  fields_config: {
    showPhoto: boolean;
    showStudentCode: boolean;
    showNationalId: boolean;
    maskNationalIdPdpa: boolean;
    showBirthDate: boolean;
    showPhone: boolean;
    showAddress: boolean;
    showQrCode: boolean;
  };
}

const CARD_THEMES: Record<
  string,
  { label: string; headerBg: string; accent: string; badgeBg: string; dot: string }
> = {
  emerald_school: {
    label: 'เขียวมรกต (มาตรฐาน ร.ร.)',
    headerBg: 'linear-gradient(135deg, #065f46, #0d9488)',
    accent: '#059669',
    badgeBg: '#d1fae5',
    dot: 'bg-emerald-600',
  },
  royal_gold: {
    label: 'ทองราชการ (ธนาคารโรงเรียน)',
    headerBg: 'linear-gradient(135deg, #78350f, #d97706)',
    accent: '#b45309',
    badgeBg: '#fef3c7',
    dot: 'bg-amber-600',
  },
  indigo_obec: {
    label: 'น้ำเงินอินดิโก้ (ค่าย/วิชาการ)',
    headerBg: 'linear-gradient(135deg, #1e1b4b, #4f46e5)',
    accent: '#4338ca',
    badgeBg: '#e0e7ff',
    dot: 'bg-indigo-600',
  },
  sunset_orange: {
    label: 'ส้มสดใส (กิจกรรม/กีฬา)',
    headerBg: 'linear-gradient(135deg, #c2410c, #f97316)',
    accent: '#ea580c',
    badgeBg: '#ffedd5',
    dot: 'bg-orange-500',
  },
  rose_health: {
    label: 'ชมพู-โรส (รับนม/สุขภาพ)',
    headerBg: 'linear-gradient(135deg, #9f1239, #ec4899)',
    accent: '#be123c',
    badgeBg: '#ffe4e6',
    dot: 'bg-rose-500',
  },
};

const PRESETS = [
  {
    label: '1. บัตรนักเรียนมาตรฐาน (แนวนอน)',
    project_title: 'บัตรประจำตัวนักเรียน โรงเรียนบ้านหาดเค็ด',
    orientation: 'LANDSCAPE' as const,
    theme_key: 'emerald_school',
  },
  {
    label: '2. บัตรธนาคารโรงเรียน / ออมทรัพย์',
    project_title: 'บัตรสมาชิกโครงการธนาคารโรงเรียน (ออมทรัพย์)',
    orientation: 'LANDSCAPE' as const,
    theme_key: 'royal_gold',
  },
  {
    label: '3. บัตรค่ายวิชาการ / โครงการ (แนวตั้ง)',
    project_title: 'บัตรประจำตัวผู้เข้าร่วมโครงการ / ค่ายวิชาการ',
    orientation: 'PORTRAIT' as const,
    theme_key: 'indigo_obec',
  },
  {
    label: '4. บัตรรับนมโรงเรียน / ห้องสมุด',
    project_title: 'บัตรสมาชิกห้องสมุด & โครงการนมโรงเรียน',
    orientation: 'LANDSCAPE' as const,
    theme_key: 'rose_health',
  },
];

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
  const { formatGrade } = useSiteSettings();
  const [gradeFilter, setGradeFilter] = useState<string>('ป.4');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewStudentId, setPreviewStudentId] = useState<string>('');
  const [previewQr, setPreviewQr] = useState<string>('');
  const [busyPdf, setBusyPdf] = useState(false);
  const [toast, setToast] = useState('');

  // Template designer state
  const [tplName, setTplName] = useState('ต้นแบบบัตรนักเรียน 2569');
  const [projectTitle, setProjectTitle] = useState('บัตรประจำตัวนักเรียน โรงเรียนบ้านหาดเค็ด');
  const [orientation, setOrientation] = useState<'LANDSCAPE' | 'PORTRAIT'>('LANDSCAPE');
  const [themeKey, setThemeKey] = useState<string>('emerald_school');
  const [customBgUrl, setCustomBgUrl] = useState<string>('');
  const [academicYear, setAcademicYear] = useState('2569');
  const [expiryLabel, setExpiryLabel] = useState('31 มีนาคม 2570');
  const [fields, setFields] = useState({
    showPhoto: true,
    showStudentCode: true,
    showNationalId: true,
    maskNationalIdPdpa: true,
    showBirthDate: false,
    showPhone: true,
    showAddress: false,
    showQrCode: true,
  });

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
          orientation,
          theme_key: themeKey,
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

  const th = CARD_THEMES[themeKey] || CARD_THEMES.emerald_school;

  // Build crisp multi-page A4 batch printout HTML (CR80: 85.6mm x 54mm landscape / 54mm x 85.6mm portrait)
  const buildBatchPrintHtml = async (studentsToPrint: StudentRowDto[]): Promise<string> => {
    const qrMap: Record<string, string> = {};
    if (fields.showQrCode) {
      await Promise.all(
        studentsToPrint.map(async (s) => {
          const txt = `KRUPOCK|${s.student_code}|${s.grade_level}|${s.full_name}`;
          qrMap[s.id] = await QRCode.toDataURL(txt, { width: 110, margin: 1 });
        })
      );
    }

    const perPage = orientation === 'LANDSCAPE' ? 8 : 9;
    const pages: StudentRowDto[][] = [];
    for (let i = 0; i < studentsToPrint.length; i += perPage) {
      pages.push(studentsToPrint.slice(i, i + perPage));
    }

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

      if (orientation === 'PORTRAIT') {
        return `<div class="card card-p" style="${bgStyle}">
          <div class="chdr" style="background:${th.headerBg};">
            <div style="font-size:8.5pt;font-weight:800;">โรงเรียนบ้านหาดเค็ด</div>
            <div style="font-size:7pt;opacity:0.95;">${esc(projectTitle)}</div>
          </div>
          <div class="cbody-p">
            ${photoBox}
            <div class="cname" style="font-size:10.5pt;margin-top:3pt;">${esc(s.full_name)}</div>
            <div class="cgrade" style="background:${th.badgeBg};color:${th.accent};">ชั้น ${esc(gradeTxt)} · เลขที่ ${s.student_number}</div>
            <div class="cmeta">
              ${fields.showStudentCode ? `<div>รหัส นร.: <b>${esc(s.student_code)}</b></div>` : ''}
              ${fields.showNationalId ? `<div>เลข 13 หลัก: <b>${esc(formatNid(s.national_id, fields.maskNationalIdPdpa))}</b></div>` : ''}
              ${fields.showBirthDate && s.birth_date_th ? `<div>เกิด: ${esc(s.birth_date_th)}</div>` : ''}
              ${fields.showPhone && s.phone ? `<div>โทร: ${esc(s.phone)}</div>` : ''}
            </div>
            ${qrBox}
          </div>
          <div class="cftr" style="background:${th.accent};">ปีการศึกษา ${esc(academicYear)} · หมดอายุ ${esc(expiryLabel)}</div>
        </div>`;
      }

      return `<div class="card card-l" style="${bgStyle}">
        <div class="chdr-l" style="background:${th.headerBg};">
          <div>
            <div style="font-size:9.5pt;font-weight:800;line-height:1.05;">${esc(projectTitle)}</div>
            <div style="font-size:7.2pt;opacity:0.92;">โรงเรียนบ้านหาดเค็ด สังกัด สพป.น่าน เขต 1</div>
          </div>
          <div style="font-size:7pt;font-weight:800;background:rgba(255,255,255,0.2);padding:1.5pt 5pt;border-radius:99px;">ปี ${esc(academicYear)}</div>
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
              ${fields.showAddress && s.address ? `<div style="font-size:6.5pt;">ที่อยู่: ${esc(s.address)}</div>` : ''}
            </div>
          </div>
          ${qrBox}
        </div>
        <div class="cftr" style="background:${th.accent};display:flex;justify-content:space-between;padding:2pt 7pt;">
          <span>KRUPOCK.COM · Student Smart ID</span>
          <span>หมดอายุ: ${esc(expiryLabel)}</span>
        </div>
      </div>`;
    };

    const pagesHtml = pages
      .map(
        (chunk, idx) => `<div class="a4-page" data-orientation="portrait">
          <div class="pnote">แผ่นพิมพ์บัตรประจำตัวนักเรียน (${idx + 1}/${pages.length}) · ${esc(projectTitle)} · ขนาดมาตรฐาน CR80 (${orientation === 'LANDSCAPE' ? '85.6×54mm' : '54×85.6mm'}) · ตัดตามเส้นประ</div>
          <div class="card-grid ${orientation === 'PORTRAIT' ? 'grid-p' : 'grid-l'}">
            ${chunk.map((s) => `<div class="cut-cell">${cardHtml(s)}</div>`).join('')}
          </div>
        </div>`
      )
      .join('');

    return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>
    <title>พิมพ์บัตรประจำตัวนักเรียน (${studentsToPrint.length} ใบ)</title>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap');
      @page { size: A4 portrait; margin: 7mm; }
      * { box-sizing: border-box; }
      body { font-family: "Sarabun","TH SarabunPSK",sans-serif; margin: 0; padding: 8px; background: #cbd5e1; color: #0f172a; }
      .a4-page { width: 210mm; min-height: 297mm; margin: 0 auto 12px; background: #fff; padding: 7mm 8mm; page-break-after: always; }
      .a4-page:last-child { page-break-after: auto; }
      .pnote { font-size: 8.5pt; color: #475569; text-align: center; margin-bottom: 4mm; font-weight: 700; }
      .card-grid { display: grid; gap: 5mm; justify-content: center; }
      .grid-l { grid-template-columns: repeat(2, 85.6mm); }
      .grid-p { grid-template-columns: repeat(3, 54mm); gap: 4mm; }
      .cut-cell { border: 0.6pt dashed #94a3b8; padding: 1.2mm; border-radius: 3mm; }
      .card { border-radius: 2.5mm; overflow: hidden; border: 0.7pt solid #cbd5e1; display: flex; flex-direction: column; justify-content: space-between; }
      .card-l { width: 85.6mm; height: 54mm; }
      .card-p { width: 54mm; height: 85.6mm; }
      .chdr-l { color: #fff; padding: 2.5mm 3mm; display: flex; justify-content: space-between; align-items: center; }
      .chdr { color: #fff; padding: 2.5mm 2mm; text-align: center; }
      .cbody-l { display: flex; align-items: center; gap: 2.8mm; padding: 2.2mm 3mm; flex: 1; background: rgba(255,255,255,0.86); }
      .cbody-p { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 2mm; flex: 1; background: rgba(255,255,255,0.88); }
      .photo { width: 19mm; height: 24mm; object-fit: cover; border-radius: 2mm; border: 0.8pt solid #94a3b8; flex-shrink: 0; }
      .photo-placeholder { width: 19mm; height: 24mm; border-radius: 2mm; border: 0.8pt dashed #94a3b8; background: #f1f5f9; color: #64748b; font-size: 6pt; display: flex; align-items: center; justify-content: center; text-align: center; flex-shrink: 0; font-weight: 700; }
      .qr { width: 15mm; height: 15mm; flex-shrink: 0; border-radius: 1mm; background: #fff; padding: 0.5mm; }
      .card-p .qr { width: 13mm; height: 13mm; margin-top: auto; }
      .cname { font-size: 9.5pt; font-weight: 800; color: #0f172a; line-height: 1.15; }
      .cgrade { font-size: 7.5pt; font-weight: 800; padding: 0.8pt 5pt; border-radius: 99px; }
      .cmeta { font-size: 7pt; color: #334155; line-height: 1.3; margin-top: 1pt; }
      .cftr { color: #fff; font-size: 6.2pt; font-weight: 700; text-align: center; padding: 1.4pt 4pt; }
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
              ดึงข้อมูลอัตโนมัติจากฐานข้อมูลกลาง ({allActive.length} คน · อ.3–ม.3) · ขนาดมาตรฐาน CR80
            </span>
            <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-amber-300" />
              สตูดิโอทำบัตรประจำตัวนักเรียน &amp; บัตรโครงการ (Batch Print A4)
            </h1>
            <p className="text-xs text-emerald-50">
              วิเคราะห์ความพร้อมรูปถ่าย/ข้อมูล อัปโหลดต้นแบบกรอบบัตรของครูเองได้ ปิดบังเลข 13 หลักตาม PDPA พร้อม QR Code และสั่งพิมพ์ชุดละ 8–9 ใบ/แผ่น A4 มีเส้นประตัดบัตร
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
          {/* Live CR80 Card Preview */}
          <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-5 flex flex-col items-center gap-3">
            <div className="text-[11px] font-black text-slate-500">
              ตัวอย่างบัตรจริง (Live CR80 Preview · {orientation === 'LANDSCAPE' ? '85.6 × 54 mm' : '54 × 85.6 mm'})
            </div>
            {previewStu && orientation === 'LANDSCAPE' && (
              <div
                className="w-full max-w-[380px] aspect-[85.6/54] rounded-2xl overflow-hidden shadow-2xl border border-slate-300 flex flex-col justify-between bg-white"
                style={
                  customBgUrl
                    ? { backgroundImage: `url(${customBgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : undefined
                }
              >
                <div
                  className="px-4 py-2.5 text-white flex items-center justify-between"
                  style={{ background: th.headerBg }}
                >
                  <div>
                    <div className="text-xs font-black leading-tight">{projectTitle}</div>
                    <div className="text-[9.5px] opacity-90">โรงเรียนบ้านหาดเค็ด สังกัด สพป.น่าน เขต 1</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-[9.5px] font-black shrink-0">
                    ปี {academicYear}
                  </span>
                </div>
                <div className="flex-1 px-4 py-2.5 flex items-center gap-3 bg-white/88">
                  {fields.showPhoto &&
                    (previewStu.photo_url ? (
                      <img
                        src={previewStu.photo_url}
                        alt={previewStu.full_name}
                        className="w-[74px] h-[94px] rounded-xl object-cover border border-slate-300 shadow-xs shrink-0"
                      />
                    ) : (
                      <div className="w-[74px] h-[94px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[9px] text-slate-400 font-bold text-center px-1 shrink-0">
                        <Camera className="w-4 h-4 mb-0.5" />
                        ยังไม่มีรูป
                      </div>
                    ))}
                  <div className="flex-1 min-w-0 space-y-1 text-slate-900">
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
                    </div>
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
                  className="px-4 py-1 text-white text-[9px] font-bold flex justify-between"
                  style={{ background: th.accent }}
                >
                  <span>KRUPOCK.COM · Student Smart ID</span>
                  <span>หมดอายุ: {expiryLabel}</span>
                </div>
              </div>
            )}

            {previewStu && orientation === 'PORTRAIT' && (
              <div
                className="w-[235px] aspect-[54/85.6] rounded-2xl overflow-hidden shadow-2xl border border-slate-300 flex flex-col justify-between bg-white"
                style={
                  customBgUrl
                    ? { backgroundImage: `url(${customBgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : undefined
                }
              >
                <div className="px-3 py-2.5 text-white text-center" style={{ background: th.headerBg }}>
                  <div className="text-[11px] font-black">โรงเรียนบ้านหาดเค็ด</div>
                  <div className="text-[8.5px] opacity-95 leading-tight">{projectTitle}</div>
                </div>
                <div className="flex-1 p-3 flex flex-col items-center text-center gap-1.5 bg-white/90 text-slate-900">
                  {fields.showPhoto &&
                    (previewStu.photo_url ? (
                      <img
                        src={previewStu.photo_url}
                        alt={previewStu.full_name}
                        className="w-[82px] h-[102px] rounded-xl object-cover border border-slate-300"
                      />
                    ) : (
                      <div className="w-[82px] h-[102px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[9px] text-slate-400 font-bold">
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
                    {fields.showPhone && previewStu.phone && <div>โทร: {previewStu.phone}</div>}
                  </div>
                  {fields.showQrCode && previewQr && (
                    <img src={previewQr} alt="QR" className="w-14 h-14 mt-auto rounded border border-slate-200" />
                  )}
                </div>
                <div className="py-1 text-white text-[8.5px] font-bold text-center" style={{ background: th.accent }}>
                  ปีการศึกษา {academicYear} · หมดอายุ {expiryLabel}
                </div>
              </div>
            )}
          </div>

          {/* Template Config Card */}
          <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
            <h2 className="font-black text-sm flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-indigo-600" /> เลือกโครงสร้าง / ต้นแบบบัตรโครงการของครู
            </h2>

            {/* Presets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setProjectTitle(p.project_title);
                    setOrientation(p.orientation);
                    setThemeKey(p.theme_key);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-left font-bold text-[11px] hover:border-emerald-400 hover:bg-emerald-50/40 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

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
                <span className="font-bold">แนวบัตร</span>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'LANDSCAPE' | 'PORTRAIT')}
                  className="w-full rounded-xl border border-slate-300 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
                >
                  <option value="LANDSCAPE">แนวนอน CR80 (8 ใบ/แผ่น A4)</option>
                  <option value="PORTRAIT">แนวตั้ง CR80 (9 ใบ/แผ่น A4)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">วันหมดอายุ / ปีการศึกษา</span>
                <div className="flex gap-1.5">
                  <input
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-16 rounded-xl border border-slate-300 px-2 py-1.5 text-center font-bold"
                  />
                  <input
                    value={expiryLabel}
                    onChange={(e) => setExpiryLabel(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
              </label>
            </div>

            {/* Theme Color Picker */}
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(CARD_THEMES).map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setThemeKey(k)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    themeKey === k ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${v.dot}`} />
                  {v.label}
                </button>
              ))}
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
                      const url = await resizeImageFileToDataUrl(f, 900, 600, 0.85);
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
                { k: 'showPhoto' as const, l: 'แสดงรูปถ่ายประจำตัว' },
                { k: 'showStudentCode' as const, l: 'แสดงรหัสประจำตัว นร.' },
                { k: 'showNationalId' as const, l: 'แสดงเลข 13 หลัก' },
                { k: 'maskNationalIdPdpa' as const, l: 'ปิดบังเลข 13 หลัก (PDPA)' },
                { k: 'showBirthDate' as const, l: 'แสดงวัน/เดือน/ปีเกิด' },
                { k: 'showPhone' as const, l: 'แสดงเบอร์โทรศัพท์' },
                { k: 'showAddress' as const, l: 'แสดงที่อยู่ปัจจุบัน' },
                { k: 'showQrCode' as const, l: 'แสดง QR Code ประจำตัว' },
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
                className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 font-bold"
              />
              <button
                type="button"
                disabled={saveTplMutation.isPending}
                onClick={() => saveTplMutation.mutate()}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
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
                        setOrientation(t.orientation);
                        setThemeKey(t.theme_key);
                        setCustomBgUrl(t.custom_bg_data_url || '');
                        setAcademicYear(t.academic_year);
                        setExpiryLabel(t.expiry_label);
                        setFields(t.fields_config);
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
                        const dataUrl = await resizeImageFileToDataUrl(f, 320, 400, 0.85);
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
