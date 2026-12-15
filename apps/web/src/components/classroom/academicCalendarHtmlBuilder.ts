import { resolveObecAcademicFromIsoDate } from '@obec/shared';
import { OFFICIAL_TH_SARABUN_FONT_CSS } from '../../lib/pdfGenerator';
import {
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

export interface AcademicCalendarPhotoDto {
  id: string;
  url: string;
  caption: string;
  uploadedAt?: string;
}

export type CalendarCategoryKey =
  | 'MEETING'
  | 'TRAINING'
  | 'ACTIVITY'
  | 'TEACHING'
  | 'DUTY'
  | 'OTHER';

export type PaDomainKey = 'PA_1' | 'PA_2' | 'PA_3' | 'PA_CHALLENGE' | 'GENERAL';

export type PaCoverThemeKey =
  | 'obec_pa_official'
  | 'royal_navy_gold'
  | 'emerald_school'
  | 'indigo_innovation'
  | 'maroon_obec';

export type PaDocumentPresetKey = 'PA_AGREEMENT' | 'SALARY_PROMOTION' | 'ANNUAL_PORTFOLIO';

export interface PaBookConfig {
  includeCover: boolean;
  includePrefaceAndPaSummary: boolean;
  includeEventTable: boolean;
  includePhotoAppendix: boolean;
  coverTheme: PaCoverThemeKey;
  docPreset: PaDocumentPresetKey;
  paCycleLabel: string;
  academicStanding: string;
  expectedLevel: string;
  learningArea: string;
  teachingHoursPerWeek: string;
  challengeTitle: string;
  prefaceText: string;
  coverPhotoUrl: string;
}

export interface AcademicCalendarEventDto {
  id: string;
  teacher_id: string | null;
  teacher_name: string;
  teacher_position: string;
  academic_year: string;
  semester: string;
  pa_fiscal_year: string;
  event_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  title: string;
  category: CalendarCategoryKey;
  pa_domain: PaDomainKey;
  pa_indicator: string;
  location: string;
  organizer: string;
  command_ref: string;
  hours_count: number;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
  description: string;
  student_outcome: string;
  photos_json: AcademicCalendarPhotoDto[];
  created_at: string;
  updated_at: string;
}

export const CATEGORY_LABELS_TH: Record<CalendarCategoryKey, string> = {
  MEETING: 'ประชุม / นิเทศ / PLC',
  TRAINING: 'อบรม / สัมมนา / พัฒนาตนเอง',
  ACTIVITY: 'จัดกิจกรรม / โครงการ',
  TEACHING: 'การจัดการเรียนรู้ / สื่อนวัตกรรม',
  DUTY: 'ปฏิบัติหน้าที่พิเศษ / ตามคำสั่ง',
  OTHER: 'งานอื่น ๆ',
};

export const PA_DOMAIN_LABELS_TH: Record<PaDomainKey, string> = {
  PA_1: 'ด้านที่ 1 ด้านการจัดการเรียนรู้',
  PA_2: 'ด้านที่ 2 ด้านการส่งเสริมและสนับสนุนฯ',
  PA_3: 'ด้านที่ 3 ด้านการพัฒนาตนเองและวิชาชีพ',
  PA_CHALLENGE: 'ส่วนที่ 2 ประเด็นท้าทาย (ว PA)',
  GENERAL: 'งานบริหารทั่วไป / อื่น ๆ',
};

export const PA_PRESET_META: Record<
  PaDocumentPresetKey,
  { badge: string; title: string; subtitle: string; preface: string }
> = {
  PA_AGREEMENT: {
    badge: 'เอกสารประกอบการประเมิน ว PA (ก.ค.ศ. ว9/2564)',
    title: 'รายงานผลการปฏิบัติงานตามข้อตกลงในการพัฒนางาน (PA)',
    subtitle: 'สำหรับข้าราชการครูและบุคลากรทางการศึกษา ตำแหน่งครู · 3 ด้าน 15 ตัวชี้วัด และประเด็นท้าทาย',
    preface:
      'รายงานผลการปฏิบัติงานตามข้อตกลงในการพัฒนางาน (Performance Agreement : PA) ฉบับนี้ จัดทำขึ้นเพื่อรวบรวมผลการปฏิบัติหน้าที่ตามมาตรฐานตำแหน่งครูทั้ง 3 ด้าน 15 ตัวชี้วัด ผลการดำเนินงานตามประเด็นท้าทาย ตลอดจนปฏิทินการปฏิบัติงาน การประชุม อบรม สัมมนา และหลักฐานร่องรอยเชิงประจักษ์ เพื่อเสนอต่อผู้บังคับบัญชาและคณะกรรมการประเมินผลการพัฒนางาน',
  },
  SALARY_PROMOTION: {
    badge: 'เอกสารประกอบการพิจารณาเลื่อนเงินเดือนข้าราชการครู (สพฐ.)',
    title: 'รายงานผลการปฏิบัติงานเพื่อประกอบการพิจารณาเลื่อนเงินเดือน',
    subtitle: 'สรุปผลการจัดการเรียนรู้ งานส่งเสริมสนับสนุน การพัฒนาตนเอง PLC และภาระงานตามคำสั่งสถานศึกษา',
    preface:
      'รายงานฉบับนี้จัดทำขึ้นเพื่อสรุปผลการปฏิบัติราชการและผลสัมฤทธิ์ของงานตามภาระหน้าที่ความรับผิดชอบในรอบการประเมิน สอดคล้องตามหลักเกณฑ์และวิธีการประเมินผลการปฏิบัติงานของข้าราชการครูและบุคลากรทางการศึกษา สังกัดสำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน',
  },
  ANNUAL_PORTFOLIO: {
    badge: 'แฟ้มปฏิทินการปฏิบัติงานและผลงานครูประจำปีการศึกษา',
    title: 'สมุดบันทึกปฏิทินปีการศึกษาและแฟ้มสะสมผลงานครูผู้สอน',
    subtitle: 'รวบรวมตารางกิจกรรม การประชุม อบรมพัฒนาตนเอง นิเทศการสอน และภาพถ่ายหลักฐานตลอดปีการศึกษา',
    preface:
      'แฟ้มสะสมผลงานและปฏิทินการปฏิบัติงานประจำปีการศึกษาฉบับนี้ จัดทำขึ้นเพื่อจัดเก็บข้อมูลการปฏิบัติงาน การพัฒนาตนเอง และการจัดกิจกรรมพัฒนาผู้เรียนอย่างเป็นระบบ พร้อมต่อยอดสู่การจัดทำเอกสาร ว PA และรายงาน SAR ของสถานศึกษา',
  },
};

const COLOR_PA_THEMES: Record<
  Exclude<PaCoverThemeKey, 'obec_pa_official'>,
  { bg: string; accent: string; pill: string; border: string }
> = {
  royal_navy_gold: {
    bg: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 52%, #1d4ed8 100%)',
    accent: '#fde047',
    pill: 'rgba(255,255,255,0.16)',
    border: '#facc15',
  },
  emerald_school: {
    bg: 'linear-gradient(135deg, #064e3b 0%, #047857 52%, #0f766e 100%)',
    accent: '#fde68a',
    pill: 'rgba(255,255,255,0.16)',
    border: '#fcd34d',
  },
  indigo_innovation: {
    bg: 'linear-gradient(135deg, #1e1b4b 0%, #4338ca 50%, #7c3aed 100%)',
    accent: '#fde047',
    pill: 'rgba(255,255,255,0.18)',
    border: '#c4b5fd',
  },
  maroon_obec: {
    bg: 'linear-gradient(135deg, #450a0a 0%, #991b1b 52%, #b91c1c 100%)',
    accent: '#fef08a',
    pill: 'rgba(255,255,255,0.16)',
    border: '#fde047',
  },
};

export function createDefaultPaBookConfig(
  academicYear: string,
  teacher?: {
    academicStanding?: string;
    learningArea?: string;
    avatarUrl?: string;
  }
): PaBookConfig {
  const prevBe = String(Number(academicYear) - 1);
  return {
    includeCover: true,
    includePrefaceAndPaSummary: true,
    includeEventTable: true,
    includePhotoAppendix: true,
    coverTheme: 'obec_pa_official',
    docPreset: 'PA_AGREEMENT',
    paCycleLabel: `รอบการประเมินปีงบประมาณ พ.ศ. ${academicYear} (1 ต.ค. ${prevBe} – 30 ก.ย. ${academicYear})`,
    academicStanding: teacher?.academicStanding || 'ครู วิทยฐานะครูชำนาญการ',
    expectedLevel: 'แก้ไขปัญหา / ริเริ่ม พัฒนา คุณภาพการจัดการเรียนรู้',
    learningArea: teacher?.learningArea || 'วิทยาศาสตร์และเทคโนโลยี',
    teachingHoursPerWeek: '18 ชั่วโมง/สัปดาห์',
    challengeTitle:
      'การพัฒนาทักษะการเรียนรู้เชิงรุกและนวัตกรรมดิจิทัลเพื่อยกระดับผลสัมฤทธิ์ทางการเรียนของผู้เรียน',
    prefaceText: PA_PRESET_META.PA_AGREEMENT.preface,
    coverPhotoUrl: teacher?.avatarUrl || '',
  };
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatThaiShortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '').trim());
  if (!m) return iso || '-';
  const ob = resolveObecAcademicFromIsoDate(iso);
  return `${Number(m[3])} ${ob.monthShort} ${ob.calendarBeYear.slice(-2)}`;
}

/**
 * Generates Official A4 Landscape Book of Academic Calendar & Teacher PA Portfolio (TH Sarabun New 16/18/20pt)
 * Includes customizable Cover Page, Preface & TOC, 3-Domain 15-Indicator ว PA Compliance Summary,
 * Activity Log Table, and Photo Evidence Appendix.
 */
export function buildAcademicCalendarPaA4Html(params: {
  academicYear: string;
  semesterFilter: string;
  events: AcademicCalendarEventDto[];
  tpl: ReportTemplateConfig;
  logoUrl?: string;
  includePhotoAppendix?: boolean;
  paBook?: Partial<PaBookConfig>;
  forWord?: boolean;
}): string {
  const {
    academicYear,
    semesterFilter,
    events,
    tpl,
    logoUrl = '',
    includePhotoAppendix = true,
    paBook: rawPaBook,
    forWord = false,
  } = params;

  const paBook: PaBookConfig = {
    ...createDefaultPaBookConfig(academicYear),
    ...(rawPaBook || {}),
    includePhotoAppendix: rawPaBook?.includePhotoAppendix ?? includePhotoAppendix,
  };

  const presetMeta = PA_PRESET_META[paBook.docPreset] || PA_PRESET_META.PA_AGREEMENT;
  const coverTitle = tpl.coverTitle.trim() || presetMeta.title;
  const coverSubtitle = tpl.coverSubtitle.trim() || presetMeta.subtitle;
  const isOfficialCover = paBook.coverTheme === 'obec_pa_official';
  const colorTh =
    paBook.coverTheme === 'obec_pa_official'
      ? COLOR_PA_THEMES.royal_navy_gold
      : COLOR_PA_THEMES[paBook.coverTheme] || COLOR_PA_THEMES.royal_navy_gold;

  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';
  const effectiveDate = resolveEffectiveReportDateThai(tpl);

  const sorted = [...events].sort((a, b) => a.event_date.localeCompare(b.event_date));
  const totalHours = sorted.reduce((s, e) => s + (Number(e.hours_count) || 0), 0);
  const completedCount = sorted.filter((e) => e.status === 'COMPLETED').length;

  // Tally by PA domain
  const domainOrder: PaDomainKey[] = ['PA_1', 'PA_2', 'PA_3', 'PA_CHALLENGE', 'GENERAL'];
  const domainStats = domainOrder.map((dk) => {
    const matched = sorted.filter((e) => e.pa_domain === dk);
    const hrs = matched.reduce((sum, e) => sum + (Number(e.hours_count) || 0), 0);
    const photos = matched.reduce((sum, e) => sum + (e.photos_json?.length || 0), 0);
    const comp = matched.filter((e) => e.status === 'COMPLETED').length;
    const indicators = Array.from(
      new Set(matched.map((e) => e.pa_indicator).filter(Boolean))
    ).slice(0, 3);
    return {
      key: dk,
      label: PA_DOMAIN_LABELS_TH[dk],
      count: matched.length,
      completed: comp,
      hours: hrs,
      photos,
      indicators,
    };
  });

  const allPhotos: Array<{
    url: string;
    caption: string;
    eventTitle: string;
    eventDateTh: string;
    paDomainLabel: string;
    paIndicator: string;
  }> = [];
  if (paBook.includePhotoAppendix) {
    for (const ev of sorted) {
      for (const ph of ev.photos_json || []) {
        if (!ph.url) continue;
        allPhotos.push({
          url: ph.url,
          caption: ph.caption || ev.title,
          eventTitle: ev.title,
          eventDateTh: formatThaiShortDate(ev.event_date),
          paDomainLabel: PA_DOMAIN_LABELS_TH[ev.pa_domain] || ev.pa_domain,
          paIndicator: ev.pa_indicator || '',
        });
      }
    }
  }

  const rowsPerPage = 10;
  const tableChunks: AcademicCalendarEventDto[][] = [];
  if (paBook.includeEventTable) {
    if (sorted.length === 0) {
      tableChunks.push([]);
    } else {
      for (let i = 0; i < sorted.length; i += rowsPerPage) {
        tableChunks.push(sorted.slice(i, i + rowsPerPage));
      }
    }
  }

  const photoChunks: Array<typeof allPhotos> = [];
  if (paBook.includePhotoAppendix) {
    for (let i = 0; i < allPhotos.length; i += 4) {
      photoChunks.push(allPhotos.slice(i, i + 4));
    }
  }

  const coverPagesCount = paBook.includeCover ? 1 : 0;
  const prefacePagesCount = paBook.includePrefaceAndPaSummary ? 1 : 0;
  const totalPages = Math.max(
    1,
    coverPagesCount + prefacePagesCount + tableChunks.length + photoChunks.length
  );

  const termText =
    semesterFilter === '1'
      ? `ภาคเรียนที่ 1 ปีการศึกษา ${academicYear}`
      : semesterFilter === '2'
      ? `ภาคเรียนที่ 2 ปีการศึกษา ${academicYear}`
      : `ปีการศึกษา ${academicYear} (พ.ค. ${academicYear} – เม.ย. ${Number(academicYear) + 1})`;

  const sigHtml = `<div class="sig-row">
    <div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="b">${tpl.teacherName.trim() ? `(${esc(tpl.teacherName.trim())})` : '(...................................................)'}</div>
      <div>${esc(tpl.teacherPosition.trim() || paBook.academicStanding || 'ครูผู้ปฏิบัติงาน / ผู้รายงาน')}</div>
      ${tpl.showReportDate ? `<div style="font-size:12pt;color:#334155;">วันที่ ${esc(effectiveDate)}</div>` : ''}
    </div>
    ${
      tpl.showDirectorSign
        ? `<div class="sig-box">
            <div>ลงชื่อ......................................................</div>
            <div class="b">${tpl.directorName.trim() ? `(${esc(tpl.directorName.trim())})` : '(...................................................)'}</div>
            <div>${esc(tpl.directorPosition.trim() || 'ผู้อำนวยการสถานศึกษา')}</div>
            ${tpl.showReportDate ? `<div style="font-size:12pt;color:#334155;">วันที่ ${esc(effectiveDate)}</div>` : ''}
          </div>`
        : ''
    }
  </div>`;

  const pagesHtml: string[] = [];

  // =========================================================================
  // PAGE 1: DESIGNED วPA COVER PAGE
  // =========================================================================
  if (paBook.includeCover) {
    if (isOfficialCover) {
      pagesHtml.push(`<div class="a4-page pa-official-cover" data-orientation="landscape">
        <div class="pa-official-frame">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.2pt solid #1e3a8a;padding-bottom:6pt;">
            <div style="display:flex;align-items:center;gap:10pt;">
              ${
                logoUrl
                  ? `<img src="${esc(logoUrl)}" crossorigin="anonymous" style="width:58pt;height:58pt;object-fit:contain;" />`
                  : `<div style="width:58pt;height:58pt;border:1.2pt dashed #64748b;border-radius:8pt;display:flex;align-items:center;justify-content:center;font-size:11pt;color:#475569;">ตราโรงเรียน</div>`
              }
              <div style="text-align:left;">
                <div style="font-size:17pt;font-weight:700;color:#1e3a8a;">${esc(tpl.schoolName)}</div>
                <div style="font-size:14pt;color:#334155;">${esc(tpl.affiliation)} · สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.)</div>
              </div>
            </div>
            <div style="border:1.2pt solid #1e3a8a;border-radius:999px;padding:3pt 12pt;font-size:13pt;font-weight:700;color:#1e3a8a;background:#eff6ff;">
              ${esc(presetMeta.badge)}
            </div>
          </div>

          <div style="display:grid;grid-template-columns:${paBook.coverPhotoUrl ? '1.65fr 0.75fr' : '1fr'};gap:16pt;align-items:center;margin:8pt 0;">
            <div style="text-align:${paBook.coverPhotoUrl ? 'left' : 'center'};">
              <div style="font-size:25pt;font-weight:700;line-height:1.14;color:#0f172a;">${esc(coverTitle)}</div>
              <div style="font-size:15.5pt;color:#334155;margin-top:4pt;">${esc(coverSubtitle)}</div>
              <div style="display:inline-block;margin-top:6pt;padding:3pt 14pt;border-radius:6pt;background:#1e3a8a;color:#fff;font-size:14.5pt;font-weight:700;">
                ${esc(paBook.paCycleLabel || termText)}
              </div>
              <div style="margin-top:8pt;border:1pt solid #cbd5e1;border-radius:8pt;padding:7pt 12pt;background:#f8fafc;font-size:14pt;line-height:1.38;text-align:left;">
                <div><b>ผู้จัดทำ / ผู้ขอรับการประเมิน:</b> ${esc(tpl.teacherName || '........................................')}</div>
                <div><b>ตำแหน่ง / วิทยฐานะ:</b> ${esc(tpl.teacherPosition || 'ครู')} · ${esc(paBook.academicStanding)}</div>
                <div><b>กลุ่มสาระการเรียนรู้:</b> ${esc(paBook.learningArea)} · <b>ภาระงานสอน:</b> ${esc(paBook.teachingHoursPerWeek)}</div>
                <div><b>ระดับการปฏิบัติที่คาดหวัง (ว PA):</b> ${esc(paBook.expectedLevel)}</div>
                ${
                  paBook.challengeTitle.trim()
                    ? `<div><b>ประเด็นท้าทาย (ส่วนที่ 2):</b> ${esc(paBook.challengeTitle)}</div>`
                    : ''
                }
              </div>
            </div>
            ${
              paBook.coverPhotoUrl
                ? `<div style="text-align:center;">
                    <div style="display:inline-block;padding:4pt;border:2pt solid #1e3a8a;border-radius:12pt;background:#fff;box-shadow:0 6px 18px rgba(15,23,42,0.12);">
                      <img src="${esc(paBook.coverPhotoUrl)}" crossorigin="anonymous" style="width:140pt;height:175pt;object-fit:cover;border-radius:8pt;display:block;" />
                    </div>
                  </div>`
                : ''
            }
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;border-top:1.2pt solid #1e3a8a;padding-top:6pt;font-size:13.5pt;color:#1e293b;">
            <div><b>สรุปผลงานในเล่ม:</b> ${sorted.length} รายการ · เสร็จสิ้น ${completedCount} รายการ · ชั่วโมงอบรม/PLC ${totalHours.toFixed(1)} ชม. · ภาพหลักฐาน ${allPhotos.length} ภาพ</div>
            <div><b>ผู้บังคับบัญชา:</b> ${esc(tpl.directorName || 'ผู้อำนวยการสถานศึกษา')}</div>
          </div>
        </div>
      </div>`);
    } else {
      pagesHtml.push(`<div class="a4-page pa-color-cover" data-orientation="landscape">
        <div class="pa-color-frame">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:10pt;">
              ${
                logoUrl
                  ? `<img src="${esc(logoUrl)}" crossorigin="anonymous" style="width:52pt;height:52pt;object-fit:contain;background:#fff;border-radius:10pt;padding:3pt;" />`
                  : ''
              }
              <div>
                <div style="font-size:17pt;font-weight:700;color:${colorTh.accent};">${esc(tpl.schoolName)}</div>
                <div style="font-size:13.5pt;opacity:0.92;">${esc(tpl.affiliation)}</div>
              </div>
            </div>
            <span class="pa-pill">${esc(presetMeta.badge)}</span>
          </div>

          <div style="display:grid;grid-template-columns:${paBook.coverPhotoUrl ? '1.65fr 0.72fr' : '1fr'};gap:16pt;align-items:center;">
            <div style="text-align:${paBook.coverPhotoUrl ? 'left' : 'center'};">
              <div style="font-size:28pt;font-weight:800;line-height:1.12;text-shadow:0 3px 12px rgba(0,0,0,0.3);">${esc(coverTitle)}</div>
              <div style="font-size:15.5pt;opacity:0.94;margin-top:4pt;">${esc(coverSubtitle)}</div>
              <div style="display:inline-block;margin-top:7pt;padding:3.5pt 16pt;border-radius:999px;background:#fff;color:#0f172a;font-size:15pt;font-weight:800;">
                ${esc(paBook.paCycleLabel || termText)}
              </div>

              <div style="margin-top:9pt;background:rgba(255,255,255,0.94);color:#0f172a;border-radius:10pt;padding:8pt 12pt;font-size:13.5pt;line-height:1.35;text-align:left;">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:2pt 12pt;">
                  <div><b>ผู้จัดทำ:</b> ${esc(tpl.teacherName || '................................')}</div>
                  <div><b>วิทยฐานะ:</b> ${esc(paBook.academicStanding)}</div>
                  <div><b>กลุ่มสาระฯ:</b> ${esc(paBook.learningArea)}</div>
                  <div><b>ภาระงานสอน:</b> ${esc(paBook.teachingHoursPerWeek)}</div>
                </div>
                <div style="margin-top:2pt;"><b>ระดับการปฏิบัติที่คาดหวัง:</b> ${esc(paBook.expectedLevel)}</div>
                ${
                  paBook.challengeTitle.trim()
                    ? `<div style="margin-top:2pt;"><b>ประเด็นท้าทาย (ส่วนที่ 2):</b> ${esc(paBook.challengeTitle)}</div>`
                    : ''
                }
              </div>
            </div>
            ${
              paBook.coverPhotoUrl
                ? `<div style="text-align:center;">
                    <div style="display:inline-block;padding:4pt;border:2.5pt solid ${colorTh.border};border-radius:14pt;background:rgba(255,255,255,0.16);">
                      <img src="${esc(paBook.coverPhotoUrl)}" crossorigin="anonymous" style="width:138pt;height:172pt;object-fit:cover;border-radius:10pt;display:block;" />
                    </div>
                  </div>`
                : ''
            }
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;border-top:1pt solid rgba(255,255,255,0.3);padding-top:6pt;font-size:13.5pt;">
            <div>รายการบันทึก <b>${sorted.length}</b> งาน · อบรม/PLC <b>${totalHours.toFixed(1)} ชม.</b> · ภาพหลักฐาน <b>${allPhotos.length}</b> ภาพ</div>
            <div>วันที่จัดทำ: <b>${esc(effectiveDate)}</b></div>
          </div>
        </div>
      </div>`);
    }
  }

  // =========================================================================
  // PAGE 2: PREFACE, TABLE OF CONTENTS & วPA 3-DOMAIN 15-INDICATOR SUMMARY
  // =========================================================================
  if (paBook.includePrefaceAndPaSummary) {
    const pageNum = pagesHtml.length + 1;
    const tocItems: string[] = [];
    let pCounter = coverPagesCount + 1;
    tocItems.push(`คำนำ และสรุปความสอดคล้องตามมาตรฐานตำแหน่ง ว PA (3 ด้าน 15 ตัวชี้วัด) .......... หน้า ${pCounter}`);
    pCounter += 1;
    if (tableChunks.length > 0) {
      tocItems.push(
        `บันทึกปฏิทินการปฏิบัติงาน การประชุม อบรม PLC และผลลัพธ์ผู้เรียน (${sorted.length} รายการ) .......... หน้า ${pCounter}${tableChunks.length > 1 ? `–${pCounter + tableChunks.length - 1}` : ''}`
      );
      pCounter += tableChunks.length;
    }
    if (photoChunks.length > 0) {
      tocItems.push(
        `ภาคผนวก: ภาพถ่ายหลักฐานประกอบการปฏิบัติงานและการประเมิน ว PA (${allPhotos.length} ภาพ) .......... หน้า ${pCounter}${photoChunks.length > 1 ? `–${pCounter + photoChunks.length - 1}` : ''}`
      );
    }

    pagesHtml.push(`<div class="a4-page" data-orientation="landscape">
      <div>
        <div class="lhdr" style="margin-bottom:6pt;">
          <div class="lh1">คำนำ สารบัญ และสรุปผลการปฏิบัติงานตามโครงสร้าง ว PA (ก.ค.ศ. / สพฐ.)</div>
          <div class="lh2">${esc(tpl.schoolName)} · ${esc(paBook.paCycleLabel || termText)}</div>
        </div>

        <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:10pt;margin-bottom:8pt;">
          <div style="border:0.9pt solid #334155;border-radius:6pt;padding:7pt 10pt;background:#f8fafc;">
            <div class="b" style="font-size:15pt;color:#1e3a8a;margin-bottom:2pt;">คำนำ</div>
            <p style="margin:0;font-size:13.5pt;line-height:1.34;text-indent:24pt;text-align:justify;">
              ${esc(paBook.prefaceText || presetMeta.preface)}
            </p>
          </div>
          <div style="border:0.9pt solid #334155;border-radius:6pt;padding:7pt 10pt;background:#fff;">
            <div class="b" style="font-size:15pt;color:#1e3a8a;margin-bottom:3pt;">สารบัญเอกสารในเล่ม</div>
            <div style="font-size:13pt;line-height:1.45;">
              ${tocItems.map((it, idx) => `<div><b>${idx + 1}.</b> ${esc(it)}</div>`).join('')}
            </div>
            <div style="margin-top:6pt;padding-top:4pt;border-top:0.6pt dashed #94a3b8;font-size:12.5pt;color:#334155;">
              <b>ประเด็นท้าทาย (ส่วนที่ 2):</b> ${esc(paBook.challengeTitle || '-')}
            </div>
          </div>
        </div>

        <div class="b" style="font-size:15pt;color:#0f172a;margin-bottom:3pt;">
          ตารางสรุปผลการปฏิบัติงานจำแนกตามองค์ประกอบการประเมิน ว PA (3 ด้าน 15 ตัวชี้วัด และประเด็นท้าทาย)
        </div>
        <table class="gov-tbl">
          <thead>
            <tr>
              <th style="width:27%;">องค์ประกอบ / ด้านตามมาตรฐาน ว PA</th>
              <th style="width:10%;">จำนวนงาน</th>
              <th style="width:10%;">เสร็จสิ้น</th>
              <th style="width:11%;">ชั่วโมงสะสม</th>
              <th style="width:10%;">ภาพหลักฐาน</th>
              <th style="width:32%;">ตัวชี้วัด ว PA ที่ปรากฏหลักฐานในเล่มนี้</th>
            </tr>
          </thead>
          <tbody>
            ${domainStats
              .map(
                (st) => `<tr>
                  <td class="l b" style="padding-left:5pt;">${esc(st.label)}</td>
                  <td class="c b">${st.count}</td>
                  <td class="c">${st.completed}</td>
                  <td class="c b">${st.hours.toFixed(1)} ชม.</td>
                  <td class="c">${st.photos} ภาพ</td>
                  <td class="l" style="padding-left:5pt;font-size:11.8pt;">${
                    st.indicators.length > 0 ? esc(st.indicators.join(' · ')) : 'รอเพิ่มเติมหลักฐานในด้านนี้'
                  }</td>
                </tr>`
              )
              .join('')}
            <tr style="background:#f1f5f9;">
              <td class="c b">รวมผลการปฏิบัติงานทั้งหมดในรอบรายงาน</td>
              <td class="c b">${sorted.length}</td>
              <td class="c b">${completedCount}</td>
              <td class="c b">${totalHours.toFixed(1)} ชม.</td>
              <td class="c b">${allPhotos.length} ภาพ</td>
              <td class="l b" style="padding-left:5pt;">ระดับการปฏิบัติที่คาดหวัง: ${esc(paBook.expectedLevel)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        ${tableChunks.length === 0 && photoChunks.length === 0 ? sigHtml : ''}
        <div class="page-foot">
          <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · เอกสารรายงานผลการปฏิบัติงาน ว PA`)}</span>
          <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)} · ` : ''}หน้า ${pageNum}/${totalPages}</span>
        </div>
      </div>
    </div>`);
  }

  // =========================================================================
  // PAGES 3+: ACTIVITY LOG TABLE
  // =========================================================================
  tableChunks.forEach((chunk, cIdx) => {
    const pageNum = pagesHtml.length + 1;
    const isFirst = cIdx === 0;
    const isLast = cIdx === tableChunks.length - 1;
    const startIndex = cIdx * rowsPerPage;

    const bodyRows =
      chunk.length === 0
        ? `<tr><td colspan="7" class="c" style="padding:14pt;">ยังไม่มีรายการบันทึกในปฏิทินปีการศึกษา ${esc(academicYear)}</td></tr>`
        : chunk
            .map((ev, idx) => {
              const dateDisp =
                ev.end_date && ev.end_date !== ev.event_date
                  ? `${formatThaiShortDate(ev.event_date)} – ${formatThaiShortDate(ev.end_date)}`
                  : formatThaiShortDate(ev.event_date);
              const statusTh =
                ev.status === 'COMPLETED'
                  ? 'เสร็จสิ้น'
                  : ev.status === 'IN_PROGRESS'
                  ? 'กำลังดำเนินการ'
                  : 'วางแผนไว้';
              return `<tr>
                <td class="c">${startIndex + idx + 1}</td>
                <td class="c" style="white-space:nowrap;">${esc(dateDisp)}${ev.start_time ? `<div style="font-size:10.5pt;color:#475569;">${esc(ev.start_time)}${ev.end_time ? `–${esc(ev.end_time)}` : ''}</div>` : ''}</td>
                <td class="l" style="padding-left:5pt;">
                  <b>${esc(ev.title)}</b>
                  ${ev.location ? `<div style="font-size:11pt;color:#334155;">สถานที่: ${esc(ev.location)}${ev.command_ref ? ` · คำสั่ง/อ้างอิง: ${esc(ev.command_ref)}` : ''}</div>` : ev.command_ref ? `<div style="font-size:11pt;color:#334155;">คำสั่ง/อ้างอิง: ${esc(ev.command_ref)}</div>` : ''}
                </td>
                <td class="c" style="font-size:11.5pt;">${esc(CATEGORY_LABELS_TH[ev.category] || ev.category)}</td>
                <td class="l" style="padding-left:4pt;font-size:11.5pt;">
                  <b>${esc(PA_DOMAIN_LABELS_TH[ev.pa_domain] || ev.pa_domain)}</b>
                  ${ev.pa_indicator ? `<div style="color:#334155;">${esc(ev.pa_indicator)}</div>` : ''}
                </td>
                <td class="c">${Number(ev.hours_count || 0) > 0 ? `${ev.hours_count} ชม.` : '-'}<div style="font-size:10.5pt;color:#475569;">${ev.photos_json?.length ? `ภาพ ${ev.photos_json.length} รูป` : ''}</div></td>
                <td class="l" style="padding-left:4pt;font-size:11.5pt;">${esc(ev.student_outcome || ev.description || '-')} <span style="font-weight:700;color:#065f46;">[${statusTh}]</span></td>
              </tr>`;
            })
            .join('');

    pagesHtml.push(`<div class="a4-page" data-orientation="landscape">
      <div>
        <div class="hdr-row">
          ${logoUrl ? `<img src="${esc(logoUrl)}" crossorigin="anonymous" style="width:42px;height:42px;object-fit:contain;" />` : '<div style="width:42px;"></div>'}
          <div class="lhdr" style="flex:1;">
            <div class="lh1">${esc(tpl.headerText.trim() || 'แบบสรุปปฏิทินการปฏิบัติงาน การประชุมอบรม และหลักฐานประกอบการประเมิน ว PA')}</div>
            <div class="lh2">${esc(tpl.schoolName)} สังกัด${esc(tpl.affiliation)} · ${esc(termText)}</div>
            <div class="lh3">ผู้ปฏิบัติงาน: <b>${esc(tpl.teacherName || '........................................')}</b> (${esc(paBook.academicStanding || tpl.teacherPosition || 'ครู')})</div>
          </div>
          <div style="width:52px;text-align:right;font-size:11.5pt;color:#475569;">หน้า ${pageNum}/${totalPages}</div>
        </div>

        ${
          isFirst
            ? `<div class="kpi-strip">
                <div class="kpi-box"><div class="kpi-l">รายการงาน/กิจกรรม</div><div class="kpi-v">${sorted.length} รายการ</div></div>
                <div class="kpi-box"><div class="kpi-l">ดำเนินการเสร็จสิ้น</div><div class="kpi-v">${completedCount} รายการ</div></div>
                <div class="kpi-box"><div class="kpi-l">ชั่วโมงอบรม / PLC สะสม</div><div class="kpi-v">${totalHours.toFixed(1)} ชม.</div></div>
                <div class="kpi-box"><div class="kpi-l">ภาพถ่ายหลักฐาน PA</div><div class="kpi-v">${allPhotos.length} ภาพ</div></div>
              </div>`
            : ''
        }

        <table class="gov-tbl">
          <thead>
            <tr>
              <th style="width:4%;">ที่</th>
              <th style="width:11%;">วัน/เดือน/ปี</th>
              <th style="width:24%;">เรื่อง / โครงการ / การประชุมอบรม</th>
              <th style="width:12%;">ประเภทงาน</th>
              <th style="width:18%;">องค์ประกอบ ว PA สพฐ.</th>
              <th style="width:8%;">ชม. / ภาพ</th>
              <th style="width:23%;">ผลลัพธ์ที่เกิดกับผู้เรียน / หลักฐาน</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>

      <div>
        ${isLast && photoChunks.length === 0 ? sigHtml : ''}
        <div class="page-foot">
          <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · ปฏิทินปีการศึกษาและคลังหลักฐาน ว PA (สพฐ.)`)}</span>
          <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)} · ` : ''}หน้า ${pageNum}/${totalPages}</span>
        </div>
      </div>
    </div>`);
  });

  // =========================================================================
  // PHOTO EVIDENCE APPENDIX PAGES
  // =========================================================================
  photoChunks.forEach((chunk, pIdx) => {
    const pageNum = pagesHtml.length + 1;
    const isLast = pIdx === photoChunks.length - 1;
    pagesHtml.push(`<div class="a4-page" data-orientation="landscape">
      <div>
        <div class="lhdr" style="margin-bottom:5pt;">
          <div class="lh1">ภาคผนวก: ภาพถ่ายหลักฐานประกอบการปฏิบัติงานและการประเมิน ว PA (${pIdx + 1}/${photoChunks.length})</div>
          <div class="lh2">${esc(tpl.schoolName)} · ${esc(termText)} · ผู้รายงาน ${esc(tpl.teacherName || '')}</div>
        </div>
        <div class="photo-grid">
          ${chunk
            .map(
              (ph) => `<div class="photo-card">
                <div class="photo-box"><img src="${esc(ph.url)}" crossorigin="anonymous" alt="${esc(ph.caption)}" /></div>
                <div class="photo-cap">
                  <div class="b" style="font-size:12.5pt;">${esc(ph.eventDateTh)} · ${esc(ph.eventTitle)}</div>
                  <div style="font-size:11.5pt;color:#334155;">${esc(ph.caption)} (${esc(ph.paDomainLabel)}${ph.paIndicator ? ` · ${esc(ph.paIndicator)}` : ''})</div>
                </div>
              </div>`
            )
            .join('')}
        </div>
      </div>
      <div>
        ${isLast ? sigHtml : ''}
        <div class="page-foot">
          <span>${esc(tpl.footerText.trim() || `${tpl.schoolName} · ภาคผนวกภาพหลักฐาน ว PA (สพฐ.)`)}</span>
          <span>${tpl.showReportDate ? `วันที่ออกรายงาน: ${esc(effectiveDate)} · ` : ''}หน้า ${pageNum}/${totalPages}</span>
        </div>
      </div>
    </div>`);
  });

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>${esc(coverTitle)} ${esc(academicYear)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 0; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.8cm 1cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body { font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif; font-size: 16pt; margin: 0; padding: ${forWord ? '0' : '12px'}; background: ${forWord ? '#fff' : '#cbd5e1'}; color: #111; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .a4-page {
      width: ${forWord ? '100%' : '297mm'}; height: ${forWord ? 'auto' : '210mm'};
      margin: 0 auto 14px; padding: 8mm 10mm 7mm; background: #fff;
      box-shadow: ${forWord ? 'none' : '0 10px 30px rgba(15,23,42,0.22)'};
      display: flex; flex-direction: column; justify-content: space-between;
      page-break-after: always; overflow: hidden;
    }
    .a4-page:last-child { page-break-after: auto; }
    .pa-official-cover { padding: 10mm 12mm; }
    .pa-official-frame { border: 2.5pt double #1e3a8a; border-radius: 6pt; padding: 12pt 18pt; height: 100%; display: flex; flex-direction: column; justify-content: space-between; background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); }
    .pa-color-cover { background: ${colorTh.bg}; color: #fff; padding: 11mm 14mm; }
    .pa-color-frame { border: 2.4pt solid ${colorTh.border}; border-radius: 14pt; padding: 11mm 14mm; height: 100%; display: flex; flex-direction: column; justify-content: space-between; background: rgba(0,0,0,0.12); }
    .pa-pill { background: ${colorTh.pill}; border: 1pt solid rgba(255,255,255,0.35); border-radius: 999px; padding: 3pt 12pt; font-size: 13pt; font-weight: 700; }
    .b { font-weight: 700; } .c { text-align: center; } .l { text-align: left; }
    .hdr-row { display: flex; align-items: center; gap: 8pt; margin-bottom: 5pt; }
    .lhdr { text-align: center; line-height: 1.22; }
    .lh1 { font-size: 18pt; font-weight: 700; }
    .lh2 { font-size: 15.5pt; font-weight: 700; }
    .lh3 { font-size: 14.5pt; }
    .kpi-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7pt; margin-bottom: 5pt; }
    .kpi-box { border: 0.9pt solid #334155; border-radius: 6pt; padding: 3.5pt 6pt; text-align: center; background: #f8fafc; }
    .kpi-l { font-size: 12pt; font-weight: 700; color: #475569; }
    .kpi-v { font-size: 17pt; font-weight: 700; color: #1e293b; line-height: 1.05; }
    table.gov-tbl { width: 100%; border-collapse: collapse; }
    table.gov-tbl th, table.gov-tbl td { border: 0.75pt solid #222; padding: 2.5pt 4pt; font-size: 12.8pt; line-height: 1.16; vertical-align: top; }
    table.gov-tbl thead th { background: #efefef; font-weight: 700; text-align: center; vertical-align: middle; }
    .photo-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; }
    .photo-card { border: 0.9pt solid #334155; border-radius: 6pt; padding: 5pt; text-align: center; background: #fff; }
    .photo-box { height: 54mm; overflow: hidden; border: 0.5pt solid #cbd5e1; background: #f8fafc; display: flex; align-items: center; justify-content: center; }
    .photo-box img { width: 100%; height: 100%; object-fit: cover; }
    .photo-cap { margin-top: 3pt; line-height: 1.18; }
    .sig-row { display: flex; justify-content: space-around; margin-top: 8pt; padding: 0 20mm; }
    .sig-box { text-align: center; font-size: 14pt; line-height: 1.3; min-width: 190pt; }
    .page-foot { display: flex; justify-content: space-between; font-size: 11pt; color: #64748b; border-top: 0.5pt solid #cbd5e1; padding-top: 2pt; margin-top: 3pt; }
    @media print { body { background: #fff !important; padding: 0 !important; } .a4-page { margin: 0 !important; box-shadow: none !important; } }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : ''}">
    ${pagesHtml.join('\n') || '<div class="a4-page"><div class="c b" style="margin:auto;">กรุณาเลือกอย่างน้อย 1 ส่วนในเล่ม</div></div>'}
  </div>
</body>
</html>`;
}
