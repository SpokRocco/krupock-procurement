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
 * Generates Official A4 Landscape Report of Academic Calendar & Teacher PA Evidence (TH Sarabun New 16pt)
 * Ready for school reporting & ว PA evaluation planning.
 */
export function buildAcademicCalendarPaA4Html(params: {
  academicYear: string;
  semesterFilter: string;
  events: AcademicCalendarEventDto[];
  tpl: ReportTemplateConfig;
  logoUrl?: string;
  includePhotoAppendix?: boolean;
  forWord?: boolean;
}): string {
  const {
    academicYear,
    semesterFilter,
    events,
    tpl,
    logoUrl = '',
    includePhotoAppendix = true,
    forWord = false,
  } = params;

  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';
  const effectiveDate = resolveEffectiveReportDateThai(tpl);

  const sorted = [...events].sort((a, b) => a.event_date.localeCompare(b.event_date));
  const totalHours = sorted.reduce((s, e) => s + (Number(e.hours_count) || 0), 0);
  const completedCount = sorted.filter((e) => e.status === 'COMPLETED').length;

  const allPhotos: Array<{
    url: string;
    caption: string;
    eventTitle: string;
    eventDateTh: string;
    paDomainLabel: string;
  }> = [];
  if (includePhotoAppendix) {
    for (const ev of sorted) {
      for (const ph of ev.photos_json || []) {
        if (!ph.url) continue;
        allPhotos.push({
          url: ph.url,
          caption: ph.caption || ev.title,
          eventTitle: ev.title,
          eventDateTh: formatThaiShortDate(ev.event_date),
          paDomainLabel: PA_DOMAIN_LABELS_TH[ev.pa_domain] || ev.pa_domain,
        });
      }
    }
  }

  // Paginate main event log table (11 rows per landscape A4 page)
  const rowsPerPage = 11;
  const tableChunks: AcademicCalendarEventDto[][] = [];
  if (sorted.length === 0) {
    tableChunks.push([]);
  } else {
    for (let i = 0; i < sorted.length; i += rowsPerPage) {
      tableChunks.push(sorted.slice(i, i + rowsPerPage));
    }
  }

  // Paginate photo evidence appendix (4 photos in 2x2 grid per landscape A4 page)
  const photoChunks: Array<typeof allPhotos> = [];
  for (let i = 0; i < allPhotos.length; i += 4) {
    photoChunks.push(allPhotos.slice(i, i + 4));
  }

  const totalPages = tableChunks.length + photoChunks.length;
  const termText =
    semesterFilter === '1'
      ? `ภาคเรียนที่ 1 ปีการศึกษา ${academicYear}`
      : semesterFilter === '2'
      ? `ภาคเรียนที่ 2 ปีการศึกษา ${academicYear}`
      : `ตลอดปีการศึกษา ${academicYear} (พ.ค. ${academicYear} – เม.ย. ${Number(academicYear) + 1})`;

  const sigHtml = `<div class="sig-row">
    <div class="sig-box">
      <div>ลงชื่อ......................................................</div>
      <div class="b">${tpl.teacherName.trim() ? `(${esc(tpl.teacherName.trim())})` : '(...................................................)'}</div>
      <div>${esc(tpl.teacherPosition.trim() || 'ครูผู้ปฏิบัติงาน / ผู้รายงาน')}</div>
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

  const tablePagesHtml = tableChunks
    .map((chunk, cIdx) => {
      const pageNum = cIdx + 1;
      const isFirst = cIdx === 0;
      const isLast = cIdx === tableChunks.length - 1;
      const startIndex = cIdx * rowsPerPage;

      const bodyRows =
        chunk.length === 0
          ? `<tr><td colspan="7" class="c" style="padding:14pt;">ยังไม่มีรายการบันทึกในปฏิทินปีการศึกษา ${esc(academicYear)}</td></tr>`
          : chunk
              .map((ev, idx) => {
                const dateDisp = ev.end_date && ev.end_date !== ev.event_date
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

      return `<div class="a4-page" data-orientation="landscape">
        <div>
          <div class="hdr-row">
            ${logoUrl ? `<img src="${esc(logoUrl)}" crossorigin="anonymous" style="width:44px;height:44px;object-fit:contain;" />` : '<div style="width:44px;"></div>'}
            <div class="lhdr" style="flex:1;">
              <div class="lh1">${esc(tpl.headerText.trim() || 'แบบสรุปปฏิทินการปฏิบัติงาน การประชุมอบรม และหลักฐานประกอบการประเมิน ว PA')}</div>
              <div class="lh2">${esc(tpl.schoolName)} สังกัด${esc(tpl.affiliation)} · ${esc(termText)}</div>
              <div class="lh3">ผู้ปฏิบัติงาน: <b>${esc(tpl.teacherName || '........................................')}</b> (${esc(tpl.teacherPosition || 'ครู')})</div>
            </div>
            <div style="width:44px;text-align:right;font-size:11.5pt;color:#475569;">หน้า ${pageNum}/${totalPages}</div>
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
      </div>`;
    })
    .join('');

  const photoPagesHtml = photoChunks
    .map((chunk, pIdx) => {
      const pageNum = tableChunks.length + pIdx + 1;
      const isLast = pIdx === photoChunks.length - 1;
      return `<div class="a4-page" data-orientation="landscape">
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
                    <div style="font-size:11.5pt;color:#334155;">${esc(ph.caption)} (${esc(ph.paDomainLabel)})</div>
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
      </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>ปฏิทินปีการศึกษาและหลักฐาน ว PA ${esc(academicYear)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 0; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.8cm 1cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body { font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif; font-size: 16pt; margin: 0; padding: ${forWord ? '0' : '12px'}; background: ${forWord ? '#fff' : '#cbd5e1'}; color: #111; }
    .a4-page {
      width: ${forWord ? '100%' : '297mm'}; height: ${forWord ? 'auto' : '210mm'};
      margin: 0 auto 14px; padding: 8mm 10mm 7mm; background: #fff;
      box-shadow: ${forWord ? 'none' : '0 10px 30px rgba(15,23,42,0.22)'};
      display: flex; flex-direction: column; justify-content: space-between;
      page-break-after: always; overflow: hidden;
    }
    .a4-page:last-child { page-break-after: auto; }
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
    ${tablePagesHtml}
    ${photoPagesHtml}
  </div>
</body>
</html>`;
}
