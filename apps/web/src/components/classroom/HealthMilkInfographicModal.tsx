import React, { useMemo, useRef, useState } from 'react';
import { resolveObecAcademicYearFromMonthKey } from '@obec/shared';
import { FileDown, FileText, Loader2, Printer, X } from 'lucide-react';
import {
  buildA4AutoFitScript,
  generateA4PdfFromIframe,
  OFFICIAL_TH_SARABUN_FONT_CSS,
  triggerBlobDownload,
} from '../../lib/pdfGenerator';
import { downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { formatThaiMonthKey } from './HomeroomSetupBar';
import {
  loadSavedReportTemplateConfig,
  ReportTemplateSettingsPanel,
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

export interface HealthInfographicData {
  scopeTitle: string;
  monthKey: string;
  summary: {
    totalStudents: number;
    measuredCount: number;
    meetsMophCount: number;
    meetsMophPct: number;
    avgBmi: number;
    bmiNormalPct: number;
    heightGoodPct: number;
    milkCompliancePct: number;
    milkDaysRecorded: number;
  };
  spiderWeb: Array<{ axis: string; actual: number; mophTarget: number }>;
  wfhDistribution: Array<{ label: string; count: number; pct: number }>;
  hfaDistribution: Array<{ label: string; count: number; pct: number }>;
  divisionComparison?: Array<{
    key: string;
    labelTh: string;
    student_count: number;
    normal_pct: number;
    meets_moph_pct: number;
    milk_pct: number;
  }>;
  riskCount: number;
}

interface HealthMilkInfographicModalProps {
  open: boolean;
  onClose: () => void;
  data: HealthInfographicData | null;
  schoolName: string;
  affiliation: string;
  teacherName: string;
  directorName?: string;
  onToast?: (msg: string) => void;
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSpiderSvg(spiderWeb: Array<{ axis: string; actual: number; mophTarget: number }>): string {
  const cx = 145;
  const cy = 112;
  const maxR = 76;
  const count = Math.max(3, spiderWeb.length);

  const pt = (idx: number, val: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };

  const rings = [25, 50, 75, 100]
    .map((pct) => {
      const pts = Array.from({ length: count }, (_, i) => pt(i, pct))
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#cbd5e1" stroke-width="0.9" />`;
    })
    .join('');

  const spokes = Array.from({ length: count }, (_, i) => {
    const p = pt(i, 100);
    return `<line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.9" />`;
  }).join('');

  const targetPoly = spiderWeb
    .map((d, i) => pt(i, d.mophTarget))
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const actualPoly = spiderWeb
    .map((d, i) => pt(i, d.actual))
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const labels = spiderWeb
    .map((d, i) => {
      const p = pt(i, 122);
      const anchor = p.x < cx - 12 ? 'end' : p.x > cx + 12 ? 'start' : 'middle';
      return `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="${anchor}" font-size="9" font-weight="700" fill="#1e293b">${esc(d.axis)} (${d.actual}%)</text>`;
    })
    .join('');

  return `<svg width="290" height="224" viewBox="0 0 290 224" xmlns="http://www.w3.org/2000/svg">
    ${rings}${spokes}
    <polygon points="${targetPoly}" fill="#10b981" fill-opacity="0.16" stroke="#10b981" stroke-width="1.8" stroke-dasharray="4,3" />
    <polygon points="${actualPoly}" fill="#ff5200" fill-opacity="0.34" stroke="#ff5200" stroke-width="2.2" />
    ${labels}
  </svg>`;
}

function buildHealthInfographicA4Html(params: {
  data: HealthInfographicData;
  schoolName: string;
  affiliation: string;
  teacherName: string;
  teacherPosition?: string;
  directorName?: string;
  directorPosition?: string;
  reportDateThai?: string;
  showReportDate?: boolean;
  showDirectorSign?: boolean;
  customHeaderText?: string;
  customFooterText?: string;
  forWord?: boolean;
}): string {
  const {
    data,
    schoolName,
    affiliation,
    teacherName,
    teacherPosition = 'ผู้รายงาน / ครูประจำชั้น',
    directorName,
    directorPosition = 'ผู้อำนวยการสถานศึกษา',
    reportDateThai = '',
    showReportDate = true,
    showDirectorSign = true,
    customHeaderText = '',
    customFooterText = '',
    forWord = false,
  } = params;
  const thaiMonth = formatThaiMonthKey(data.monthKey);
  const obecMeta = resolveObecAcademicYearFromMonthKey(data.monthKey);
  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const wfhBars = data.wfhDistribution
    .map((r) => {
      const color =
        r.label === 'สมส่วน'
          ? '#10b981'
          : r.label === 'ผอม' || r.label === 'อ้วน'
          ? '#f43f5e'
          : '#f59e0b';
      return `<div class="bar-row">
        <div class="bar-lbl"><span>${esc(r.label)}</span><b>${r.count} คน (${r.pct}%)</b></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, r.pct)}%;background:${color};"></div></div>
      </div>`;
    })
    .join('');

  const divRows = (data.divisionComparison || [])
    .map(
      (d) => `<tr>
        <td style="text-align:left;font-weight:700;">${esc(d.labelTh)}</td>
        <td>${d.student_count} คน</td>
        <td style="color:#059669;font-weight:700;">${d.normal_pct}%</td>
        <td style="color:#0284c7;font-weight:700;">${d.meets_moph_pct}%</td>
        <td style="color:#ea580c;font-weight:700;">${d.milk_pct}%</td>
      </tr>`
    )
    .join('');

  const directorLine = directorName?.trim()
    ? `(${esc(directorName.trim())})`
    : '(...........................................)';

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>รายงานอินโฟกราฟิกสุขภาพและการดื่มนม ${esc(data.scopeTitle)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 landscape; margin: 0; }
    @page WordSection1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 0.6cm 0.8cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
      font-size: 14pt;
      color: #0f172a;
      margin: 0;
      padding: ${forWord ? '0' : '10px'};
      background: ${forWord ? '#fff' : '#e2e8f0'};
    }
    .a4-page {
      background: #ffffff;
      ${
        forWord
          ? 'width: 100%;'
          : 'width: 297mm; height: 210mm; margin: 0 auto; padding: 6mm 8mm; box-shadow: 0 8px 28px rgba(15,23,42,0.16); border-radius: 3px; overflow: hidden;'
      }
    }
    .a4-fit-content {
      min-height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .banner {
      background: linear-gradient(135deg, #059669 0%, #0d9488 50%, #0284c7 100%);
      color: #ffffff;
      border-radius: 10px;
      padding: 8pt 14pt;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .b-title { font-size: 18pt; font-weight: 700; line-height: 1.15; }
    .b-sub { font-size: 12.5pt; opacity: 0.94; margin-top: 2pt; }
    .b-badge {
      background: rgba(255,255,255,0.2);
      border: 1px solid rgba(255,255,255,0.45);
      border-radius: 99px;
      padding: 3pt 10pt;
      font-size: 12pt;
      font-weight: 700;
      text-align: right;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8pt;
      margin-top: 8pt;
    }
    .kpi-card {
      border-radius: 10px;
      padding: 6pt 10pt;
      color: #ffffff;
    }
    .kpi-lbl { font-size: 11pt; opacity: 0.92; font-weight: 600; }
    .kpi-val { font-size: 20pt; font-weight: 700; line-height: 1.1; margin-top: 1pt; }
    .kpi-sub { font-size: 10.5pt; opacity: 0.92; }
    .main-grid {
      display: grid;
      grid-template-columns: 1.1fr 1fr;
      gap: 10pt;
      margin-top: 8pt;
    }
    .panel {
      border: 1pt solid #e2e8f0;
      border-radius: 10px;
      padding: 8pt 10pt;
      background: #f8fafc;
    }
    .panel-title { font-size: 13pt; font-weight: 700; color: #0f172a; margin-bottom: 4pt; }
    .legend { font-size: 10.5pt; display: flex; gap: 12pt; justify-content: center; margin-top: 2pt; }
    .bar-row { margin-bottom: 4pt; }
    .bar-lbl { display: flex; justify-content: space-between; font-size: 11pt; margin-bottom: 1pt; }
    .bar-track { height: 7pt; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; }
    table.div-tbl { width: 100%; border-collapse: collapse; margin-top: 6pt; background: #fff; }
    table.div-tbl th, table.div-tbl td {
      border: 0.7pt solid #cbd5e1;
      padding: 3pt 5pt;
      text-align: center;
      font-size: 11pt;
    }
    table.div-tbl th { background: #e0f2fe; color: #0369a1; font-weight: 700; }
    table.sig-table { width: 100%; border-collapse: collapse; margin-top: 8pt; }
    table.sig-table td { border: none; text-align: center; font-size: 12.5pt; line-height: 1.25; width: 33.33%; }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { box-shadow: none !important; margin: 0 !important; padding: 0 !important; min-height: auto !important; }
    }
  </style>
</head>
<body data-orientation="landscape">
  <div class="${forWord ? 'WordSection1' : 'a4-page timetable-a4-landscape'}" data-orientation="landscape" data-auto-fit="true">
    <div class="a4-fit-content">
    <div>
      <div class="banner">
        <div>
          <div class="b-title">${esc(customHeaderText.trim() || 'รายงานอินโฟกราฟิกสุขภาวะนักเรียน & การดื่มนมโรงเรียน (เกณฑ์กรมอนามัย สธ.)')}</div>
          <div class="b-sub">${esc(schoolName)} · ${esc(affiliation)} · ขอบเขต: ${esc(data.scopeTitle)} · ${esc(obecMeta.termFullLabel)}</div>
        </div>
        <div class="b-badge">ประจำเดือน ${esc(thaiMonth)}${showReportDate && reportDateThai ? `<div style="font-size:11pt;font-weight:600;">วันที่ ${esc(reportDateThai)}</div>` : ''}</div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card" style="background:linear-gradient(135deg,#059669,#10b981);">
          <div class="kpi-lbl">ผ่านเกณฑ์กรมอนามัย (สมส่วน+สูงดี)</div>
          <div class="kpi-val">${data.summary.meetsMophPct}%</div>
          <div class="kpi-sub">${data.summary.meetsMophCount} จาก ${data.summary.measuredCount} คน</div>
        </div>
        <div class="kpi-card" style="background:linear-gradient(135deg,#0284c7,#4f46e5);">
          <div class="kpi-lbl">สมส่วนตามเกณฑ์ BMI สธ.</div>
          <div class="kpi-val">${data.summary.bmiNormalPct}%</div>
          <div class="kpi-sub">BMI เฉลี่ย ${data.summary.avgBmi} kg/m²</div>
        </div>
        <div class="kpi-card" style="background:linear-gradient(135deg,#ea580c,#f59e0b);">
          <div class="kpi-lbl">วินัยการดื่มนมรายวัน</div>
          <div class="kpi-val">${data.summary.milkCompliancePct}%</div>
          <div class="kpi-sub">บันทึกแล้ว ${data.summary.milkDaysRecorded} วันเรียน</div>
        </div>
        <div class="kpi-card" style="background:linear-gradient(135deg,#e11d48,#ec4899);">
          <div class="kpi-lbl">กลุ่มเฝ้าระวังโภชนาการ</div>
          <div class="kpi-val">${data.riskCount} คน</div>
          <div class="kpi-sub">ติดตามดูแลโภชนาการเชิงรุก</div>
        </div>
      </div>

      <div class="main-grid">
        <div class="panel" style="text-align:center;">
          <div class="panel-title">กราฟ Spider Web 6 มิติ เทียบเกณฑ์มาตรฐานกระทรวงสาธารณสุข</div>
          ${buildSpiderSvg(data.spiderWeb)}
          <div class="legend">
            <span style="color:#ff5200;font-weight:700;">■ ผลจริง (${esc(data.scopeTitle)})</span>
            <span style="color:#10b981;font-weight:700;">--- เกณฑ์เป้าหมายกรมอนามัย (%)</span>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title">ภาวะโภชนาการตามเกณฑ์น้ำหนัก/ส่วนสูง (6 ระดับ กรมอนามัย)</div>
          ${wfhBars}
          ${
            divRows
              ? `<div class="panel-title" style="margin-top:6pt;">เปรียบเทียบระดับปฐมวัย · ประถมศึกษา · มัธยมศึกษา</div>
                 <table class="div-tbl">
                   <thead><tr><th>ระดับการศึกษา</th><th>นักเรียน</th><th>สมส่วน</th><th>ผ่าน สธ.</th><th>ดื่มนม</th></tr></thead>
                   <tbody>${divRows}</tbody>
                 </table>`
              : ''
          }
        </div>
      </div>
    </div>

    <div>
      <table class="sig-table">
        <tr>
          <td>ลงชื่อ ...........................................<br/>(${esc(teacherName)})<br/>${esc(teacherPosition)}${showReportDate && reportDateThai ? `<br/><span style="font-size:11.5pt;color:#475569;">วันที่ ${esc(reportDateThai)}</span>` : ''}</td>
          <td>ลงชื่อ ...........................................<br/>(...........................................)<br/>หัวหน้างานอนามัยและโภชนาการโรงเรียน</td>
          ${showDirectorSign ? `<td>ลงชื่อ ...........................................<br/>${directorLine}<br/>${esc(directorPosition)}</td>` : ''}
        </tr>
      </table>
      ${
        customFooterText.trim() || (showReportDate && reportDateThai)
          ? `<div style="display:flex;justify-content:space-between;font-size:10.5pt;color:#64748b;border-top:0.5pt solid #cbd5e1;padding-top:2pt;margin-top:3pt;">
              <span>${esc(customFooterText.trim() || `${schoolName} · งานอนามัยและโภชนาการโรงเรียน`)}</span>
              <span>${showReportDate && reportDateThai ? `วันที่ออกรายงาน: ${esc(reportDateThai)}` : ''}</span>
            </div>`
          : ''
      }
    </div>
    </div>
  </div>
  ${forWord ? '' : buildA4AutoFitScript()}
</body>
</html>`;
}

export const HealthMilkInfographicModal: React.FC<HealthMilkInfographicModalProps> = ({
  open,
  onClose,
  data,
  schoolName,
  affiliation,
  teacherName,
  directorName,
  onToast,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [tpl, setTpl] = useState<ReportTemplateConfig>(() =>
    loadSavedReportTemplateConfig('health_infographic', {
      schoolName,
      affiliation,
      teacherName,
      teacherPosition: 'ผู้รายงาน / ครูประจำชั้น',
      directorName: directorName || '',
      directorPosition: `ผู้อำนวยการ${schoolName}`,
      showDirectorSign: true,
      showReportDate: true,
    })
  );

  const effDate = resolveEffectiveReportDateThai(tpl);

  const previewHtml = useMemo(() => {
    if (!data) return '';
    return buildHealthInfographicA4Html({
      data,
      schoolName: tpl.schoolName.trim() || schoolName,
      affiliation: tpl.affiliation.trim() || affiliation,
      teacherName: tpl.teacherName.trim() || teacherName,
      teacherPosition: tpl.teacherPosition.trim() || 'ผู้รายงาน / ครูประจำชั้น',
      directorName: tpl.directorName.trim() || directorName,
      directorPosition: tpl.directorPosition.trim() || `ผู้อำนวยการ${tpl.schoolName || schoolName}`,
      reportDateThai: effDate,
      showReportDate: tpl.showReportDate,
      showDirectorSign: tpl.showDirectorSign,
      customHeaderText: tpl.headerText,
      customFooterText: tpl.footerText,
      forWord: false,
    });
  }, [data, tpl, effDate, schoolName, affiliation, teacherName, directorName]);

  if (!open || !data) return null;

  const baseName = `รายงานอินโฟกราฟิกสุขภาพ_ดื่มนม_${data.monthKey}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${baseName}.pdf`);
      triggerBlobDownload(res.blob, `${baseName}.pdf`);
      onToast?.('ดาวน์โหลดรายงานอินโฟกราฟิกสุขภาพ PDF (A4 แนวนอน) สำเร็จ!');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadWord = async () => {
    const html = buildHealthInfographicA4Html({
      data,
      schoolName: tpl.schoolName.trim() || schoolName,
      affiliation: tpl.affiliation.trim() || affiliation,
      teacherName: tpl.teacherName.trim() || teacherName,
      teacherPosition: tpl.teacherPosition.trim() || 'ผู้รายงาน / ครูประจำชั้น',
      directorName: tpl.directorName.trim() || directorName,
      directorPosition: tpl.directorPosition.trim() || `ผู้อำนวยการ${tpl.schoolName || schoolName}`,
      reportDateThai: effDate,
      showReportDate: tpl.showReportDate,
      showDirectorSign: tpl.showDirectorSign,
      customHeaderText: tpl.headerText,
      customFooterText: tpl.footerText,
      forWord: true,
    });
    try {
      await downloadGenuineDocxFromHtml(html, baseName, 'landscape');
      onToast?.('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx) เรียบร้อย!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word (.docx) ไม่สำเร็จ');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring"
      >
        <div className="px-5 py-3.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black">
              รายงานอินโฟกราฟิกสุขภาพ · Spider Web &amp; การดื่มนม (A4 แนวนอน PDF)
            </h3>
            <p className="text-[11px] text-white/90">
              {data.scopeTitle} · ประจำเดือน {formatThaiMonthKey(data.monthKey)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              <span>{pdfBusy ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF (.pdf)'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadWord()}
              className="px-4 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Word 365 / Docs (.docx)
            </button>
            <button
              type="button"
              onClick={() => iframeRef.current?.contentWindow?.print()}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ A4 แนวนอน
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <ReportTemplateSettingsPanel
          value={tpl}
          onChange={setTpl}
          storageKey="health_infographic"
          teacherSuggestions={teacherName ? [teacherName] : []}
          showCoverFields={false}
          onSavedToast={onToast}
        />

        <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-3 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="รายงานอินโฟกราฟิกสุขภาพ A4 แนวนอน"
            srcDoc={previewHtml}
            className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
          />
        </div>
      </div>
    </div>
  );
};
