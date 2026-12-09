import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Database, FileDown, FileText, Loader2, Printer, QrCode, X } from 'lucide-react';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../../lib/pdfGenerator';
import { downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { buildAssetQrPublicUrl } from './AssetQrDetailPopupModal';

export interface AssetRegistryItemDto {
  id: string;
  assetCode: string;
  assetName: string;
  modelBrand: string;
  assetType: string;
  assetAcquisitionDate: string;
  assetPrice: number;
  purchaseFundType: string;
  assetLocation: string;
  assetCustodian: string;
  assetStatus: string;
  usefulLife: number;
  amount: number;
  unit: string;
  specifications: string;
  transferLogs: string[];
  images: string[];
  sellerName: string;
  sellerAddress: string;
  sellerPhone: string;
  acquisitionMethod: string;
}

export interface DepreciationRowDto {
  date: string;
  description: string;
  quantity: number;
  itemValue: number;
  totalValue: number;
  usefulLife: string;
  rate: string;
  annualDepreciation: number;
  accumulated: number;
  netBookValue: number;
  remainingYears: number;
  remarks: string;
}

interface AssetReportA4PortraitModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'SCHOOL_OVERVIEW_A4' | 'INDIVIDUAL_LEDGER_A4' | 'QR_STICKER_SHEET_A4';
  titleTh: string;
  reportCode?: string;
  fiscalYear: string;
  filterSummary?: string;
  schoolName: string;
  affiliation: string;
  officerName: string;
  directorName?: string;
  items: AssetRegistryItemDto[];
  singleAsset?: AssetRegistryItemDto | null;
  depreciationRows?: DepreciationRowDto[];
  onSaveToDatabase?: () => void;
  isSavingDb?: boolean;
  onToast?: (msg: string) => void;
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtMoney(n: number): string {
  return (Number(n) || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtThaiDate(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}/${d.getFullYear() + 543}`;
}

/**
 * Official Thai Government A4 Portrait Asset Report HTML
 * - Font: TH SarabunPSK / TH Sarabun New (TH Sarabun TH)
 * - Body / Details: 16pt Normal (400)
 * - Headings / Titles: 18pt Bold (700)
 */
export function buildOfficialAssetA4PortraitHtml(params: {
  mode: 'SCHOOL_OVERVIEW_A4' | 'INDIVIDUAL_LEDGER_A4' | 'QR_STICKER_SHEET_A4';
  titleTh: string;
  reportCode: string;
  fiscalYear: string;
  filterSummary: string;
  schoolName: string;
  affiliation: string;
  officerName: string;
  directorName?: string;
  items: AssetRegistryItemDto[];
  singleAsset?: AssetRegistryItemDto | null;
  depreciationRows?: DepreciationRowDto[];
  qrMap?: Record<string, string>;
  includePhotos?: boolean;
  includeQr?: boolean;
  forWord?: boolean;
}): string {
  const {
    mode,
    titleTh,
    reportCode,
    fiscalYear,
    filterSummary,
    schoolName,
    affiliation,
    officerName,
    directorName,
    items,
    singleAsset,
    depreciationRows = [],
    qrMap = {},
    includePhotos = true,
    includeQr = true,
    forWord = false,
  } = params;

  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';
  const directorLine = directorName?.trim()
    ? `(${esc(directorName.trim())})`
    : '(...........................................)';

  const baseCss = `
    @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap');
    @page { size: A4 portrait; margin: 12mm 12mm 12mm 14mm; }
    @page WordSection1 { size: 595.3pt 841.9pt; mso-page-orientation: portrait; margin: 1.2cm 1.2cm 1.2cm 1.4cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH SarabunPSK", "TH Sarabun New", "Sarabun", sans-serif;
      font-size: 16pt;
      font-weight: 400;
      line-height: 1.26;
      color: #111827;
      margin: 0;
      padding: ${forWord ? '0' : '12px'};
      background: ${forWord ? '#fff' : '#e2e8f0'};
    }
    .a4-page {
      background: #ffffff;
      ${
        forWord
          ? 'width: 100%;'
          : 'width: 210mm; min-height: 297mm; margin: 0 auto 14px auto; padding: 11mm 12mm 11mm 14mm; box-shadow: 0 6px 24px rgba(15,23,42,0.16); border-radius: 2px;'
      }
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
    }
    .a4-page:last-child { page-break-after: auto; break-after: auto; }
    .h1-official { font-size: 18pt; font-weight: 700; text-align: center; line-height: 1.2; margin: 0; color: #0f172a; }
    .h2-official { font-size: 18pt; font-weight: 700; line-height: 1.2; margin: 8pt 0 4pt; color: #0f172a; border-bottom: 1.2pt solid #1e293b; padding-bottom: 2pt; }
    .sub-official { font-size: 16pt; font-weight: 400; text-align: center; margin: 2pt 0 0; color: #1e293b; }
    .meta-bar {
      margin-top: 6pt;
      padding: 4pt 8pt;
      border: 0.9pt solid #334155;
      background: #f8fafc;
      font-size: 15pt;
      display: flex;
      justify-content: space-between;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6pt;
      margin-top: 6pt;
    }
    .kpi-box {
      border: 0.9pt solid #334155;
      border-radius: 4pt;
      padding: 4pt 6pt;
      text-align: center;
      background: #f8fafc;
    }
    .kpi-lbl { font-size: 13.5pt; color: #334155; }
    .kpi-val { font-size: 17pt; font-weight: 700; color: #0f172a; }
    table.gov-tbl { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 5pt; }
    table.gov-tbl th, table.gov-tbl td {
      border: 0.75pt solid #1e293b;
      padding: 2.2pt 3.5pt;
      font-size: 13.5pt;
      line-height: 1.18;
      vertical-align: top;
      word-wrap: break-word;
    }
    table.gov-tbl thead th {
      background: #e2e8f0;
      font-weight: 700;
      text-align: center;
      font-size: 14pt;
    }
    .c { text-align: center; }
    .r { text-align: right; }
    .l { text-align: left; }
    .b { font-weight: 700; }
    .info-grid {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6pt;
    }
    .info-grid td {
      border: 0.75pt solid #475569;
      padding: 3pt 6pt;
      font-size: 15pt;
      line-height: 1.22;
      vertical-align: top;
    }
    .lbl-cell { background: #f1f5f9; font-weight: 700; width: 22%; }
    table.sig-table { width: 100%; border-collapse: collapse; margin-top: 12pt; }
    table.sig-table td { border: none; text-align: center; vertical-align: top; font-size: 15pt; line-height: 1.3; width: 33.33%; }
    .page-foot { font-size: 12.5pt; color: #475569; text-align: right; margin-top: 4pt; border-top: 0.6pt solid #cbd5e1; padding-top: 2pt; }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { box-shadow: none !important; margin: 0 !important; padding: 0 !important; min-height: auto !important; }
    }
  `;

  // MODE 3: AUTO-GENERATED QR CODE STICKER SHEET (A4 PORTRAIT · 15 STICKERS / PAGE)
  if (mode === 'QR_STICKER_SHEET_A4') {
    const PER_PAGE = 15;
    const stickerPages: AssetRegistryItemDto[][] = [];
    for (let i = 0; i < items.length; i += PER_PAGE) {
      stickerPages.push(items.slice(i, i + PER_PAGE));
    }
    if (stickerPages.length === 0) stickerPages.push([]);
    const totalPages = stickerPages.length;

    const stickerCss = `
      .sticker-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6pt; margin-top: 8pt; }
      .sticker-card {
        border: 1.1pt dashed #334155;
        border-radius: 6pt;
        padding: 5pt 6pt;
        text-align: center;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        min-height: 128pt;
      }
      .st-school { font-size: 11.5pt; font-weight: 700; color: #1e3a8a; border-bottom: 0.6pt solid #cbd5e1; width: 100%; padding-bottom: 1.5pt; }
      .st-qr { width: 56pt; height: 56pt; margin: 3pt auto; display: block; }
      .st-code { font-size: 12pt; font-weight: 700; color: #0f172a; line-height: 1.1; }
      .st-name { font-size: 10.5pt; color: #334155; line-height: 1.1; max-height: 24pt; overflow: hidden; }
      .st-loc { font-size: 9.5pt; color: #475569; }
    `;

    const pagesHtml = stickerPages
      .map((chunk, pIdx) => {
        const cardsHtml = chunk
          .map((item) => {
            const qrSrc = qrMap[item.assetCode] || qrMap[item.id] || '';
            return `<div class="sticker-card">
              <div class="st-school">${esc(schoolName)} (สพฐ.)</div>
              ${
                qrSrc
                  ? `<img class="st-qr" src="${qrSrc}" alt="QR ${esc(item.assetCode)}" />`
                  : `<div style="height:56pt;display:flex;align-items:center;justify-content:center;font-size:10pt;color:#94a3b8;">QR</div>`
              }
              <div class="st-code">${esc(item.assetCode)}</div>
              <div class="st-name">${esc(item.assetName)}</div>
              <div class="st-loc">${esc(item.assetLocation || '-')} · สแกนดูข้อมูล</div>
            </div>`;
          })
          .join('');

        return `<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
          <div>
            <div class="h1-official">แผ่นสติกเกอร์ QR Code ครุภัณฑ์ (${esc(schoolName)})</div>
            <div class="sub-official">${esc(affiliation)} · สแกนด้วยมือถือเพื่อแสดงป๊อปอัปข้อมูลครุภัณฑ์ทันที · หน้า ${pIdx + 1}/${totalPages}</div>
            <div class="sticker-grid">${cardsHtml}</div>
          </div>
          <div class="page-foot">ระบบสติกเกอร์ QR ครุภัณฑ์อัตโนมัติ KRUPOCK.COM · ทั้งหมด ${items.length} ชิ้น · หน้า ${pIdx + 1}/${totalPages}</div>
        </div>`;
      })
      .join('');

    return `<!DOCTYPE html><html lang="th" ${wordNs}><head><meta charset="utf-8" />
      <title>สติกเกอร์ QR Code ครุภัณฑ์ ${esc(schoolName)}</title>
      <style>${baseCss}${stickerCss}</style></head>
      <body data-orientation="portrait">${pagesHtml}</body></html>`;
  }

  // MODE 2: INDIVIDUAL ASSET LEDGER + DEPRECIATION SCHEDULE + PHOTOS + QR CODE (1 PAGE A4 PORTRAIT)
  if (mode === 'INDIVIDUAL_LEDGER_A4' && singleAsset) {
    const a = singleAsset;
    const qrSrc = qrMap[a.assetCode] || qrMap[a.id] || '';
    const photosHtml =
      includePhotos && a.images && a.images.length > 0
        ? `<div style="display:flex;gap:6pt;align-items:center;margin-top:6pt;">
            ${a.images
              .slice(0, 3)
              .map(
                (src) =>
                  `<img src="${src}" alt="" style="height:62pt;max-width:110pt;object-fit:cover;border:0.8pt solid #94a3b8;border-radius:4pt;" />`
              )
              .join('')}
            ${
              qrSrc
                ? `<div style="margin-left:auto;text-align:center;border:0.8pt solid #475569;border-radius:4pt;padding:3pt 6pt;background:#fff;">
                    <img src="${qrSrc}" alt="QR" style="width:48pt;height:48pt;display:block;margin:0 auto;" />
                    <div style="font-size:10pt;font-weight:700;">สแกน QR ครุภัณฑ์</div>
                  </div>`
                : ''
            }
          </div>`
        : qrSrc
        ? `<div style="display:flex;justify-content:flex-end;margin-top:4pt;">
            <div style="text-align:center;border:0.8pt solid #475569;border-radius:4pt;padding:3pt 6pt;background:#fff;">
              <img src="${qrSrc}" alt="QR" style="width:48pt;height:48pt;display:block;margin:0 auto;" />
              <div style="font-size:10pt;font-weight:700;">สแกน QR ครุภัณฑ์</div>
            </div>
          </div>`
        : '';
    const depRowsHtml = depreciationRows
      .map(
        (r) => `<tr>
          <td class="c">${esc(r.date)}</td>
          <td class="l">${esc(r.description)}</td>
          <td class="r">${r.annualDepreciation ? fmtMoney(r.annualDepreciation) : '-'}</td>
          <td class="r">${r.accumulated ? fmtMoney(r.accumulated) : '-'}</td>
          <td class="r b">${fmtMoney(r.netBookValue)}</td>
          <td class="l">${esc(r.remarks || '-')}</td>
        </tr>`
      )
      .join('');

    const logsHtml =
      a.transferLogs && a.transferLogs.length > 0
        ? a.transferLogs.map((l) => `<div>• ${esc(l)}</div>`).join('')
        : '<div>- ไม่มีประวัติการโอนย้าย -</div>';

    return `<!DOCTYPE html><html lang="th" ${wordNs}><head><meta charset="utf-8" />
      <title>ทะเบียนคุมทรัพย์สิน ${esc(a.assetCode)}</title>
      <style>${baseCss}</style></head>
      <body data-orientation="portrait">
        <div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
          <div>
            <div class="h1-official">ทะเบียนคุมทรัพย์สิน (แบบราชการ สพฐ.)</div>
            <div class="sub-official">${esc(schoolName)} · ${esc(affiliation)}</div>
            <div class="meta-bar">
              <span><b>เลขที่เอกสาร:</b> ${esc(reportCode)}</span>
              <span><b>ปีงบประมาณ:</b> ${esc(fiscalYear)}</span>
              <span><b>รหัสครุภัณฑ์:</b> ${esc(a.assetCode)}</span>
            </div>

            <div class="h2-official">ส่วนที่ 1 ข้อมูลทะเบียนครุภัณฑ์</div>
            <table class="info-grid">
              <tr>
                <td class="lbl-cell">รหัสครุภัณฑ์</td><td style="width:28%;"><b>${esc(a.assetCode)}</b></td>
                <td class="lbl-cell">สถานะปัจจุบัน</td><td>${esc(a.assetStatus)}</td>
              </tr>
              <tr>
                <td class="lbl-cell">ชื่อครุภัณฑ์</td><td colspan="3"><b>${esc(a.assetName)}</b> ${a.modelBrand ? `(${esc(a.modelBrand)})` : ''}</td>
              </tr>
              <tr>
                <td class="lbl-cell">ประเภทครุภัณฑ์</td><td colspan="3">${esc(a.assetType || '-')}</td>
              </tr>
              <tr>
                <td class="lbl-cell">วันที่ได้มา</td><td>${fmtThaiDate(a.assetAcquisitionDate)}</td>
                <td class="lbl-cell">ราคาทุนต่อหน่วย</td><td><b>${fmtMoney(a.assetPrice)} บาท</b> (จำนวน ${a.amount || 1})</td>
              </tr>
              <tr>
                <td class="lbl-cell">ประเภทเงินจัดซื้อ</td><td>${esc(a.purchaseFundType || '-')}</td>
                <td class="lbl-cell">วิธีได้มา / อายุใช้งาน</td><td>${esc(a.acquisitionMethod || '-')} / ${a.usefulLife || 3} ปี</td>
              </tr>
              <tr>
                <td class="lbl-cell">สถานที่ตั้ง</td><td>${esc(a.assetLocation || '-')}</td>
                <td class="lbl-cell">ผู้รับผิดชอบ</td><td>${esc(a.assetCustodian || '-')}</td>
              </tr>
              <tr>
                <td class="lbl-cell">ผู้ขาย / ผู้บริจาค</td><td colspan="3">${esc(a.sellerName || '-')} ${a.sellerAddress ? `· ${esc(a.sellerAddress)}` : ''} ${a.sellerPhone ? `โทร. ${esc(a.sellerPhone)}` : ''}</td>
              </tr>
              <tr>
                <td class="lbl-cell">ลักษณะ / คุณสมบัติ</td><td colspan="3">${esc(a.specifications || '-')}</td>
              </tr>
            </table>
            ${photosHtml}

            <div class="h2-official">ส่วนที่ 2 ตารางคำนวณค่าเสื่อมราคาสะสม (วิธีเส้นตรงตามปีงบประมาณ)</div>
            <table class="gov-tbl">
              <thead>
                <tr>
                  <th style="width:14%;">วัน เดือน ปี</th>
                  <th style="width:32%;">รายการ</th>
                  <th style="width:14%;">ค่าเสื่อม/ปี</th>
                  <th style="width:14%;">ค่าเสื่อมสะสม</th>
                  <th style="width:14%;">มูลค่าสุทธิ</th>
                  <th style="width:12%;">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>${depRowsHtml || '<tr><td colspan="6" class="c">- ยังไม่ได้คำนวณค่าเสื่อมราคา -</td></tr>'}</tbody>
            </table>

            <div class="h2-official">ส่วนที่ 3 ประวัติการรับเข้า / โอนย้าย</div>
            <div style="font-size:14.5pt;padding:3pt 6pt;border:0.7pt solid #cbd5e1;background:#f8fafc;">${logsHtml}</div>
          </div>

          <div>
            <table class="sig-table">
              <tr>
                <td>ลงชื่อ .......................................<br/>(${esc(officerName)})<br/>เจ้าหน้าที่พัสดุ</td>
                <td>ลงชื่อ .......................................<br/>(.......................................)<br/>หัวหน้าเจ้าหน้าที่พัสดุ</td>
                <td>ลงชื่อ .......................................<br/>${directorLine}<br/>ผู้อำนวยการ${esc(schoolName)}</td>
              </tr>
            </table>
            <div class="page-foot">ระบบฐานข้อมูลทะเบียนครุภัณฑ์ ${esc(schoolName)} · ฟอนต์ TH Sarabun 16pt / หัวเรื่อง 18pt หนา · หน้า 1/1</div>
          </div>
        </div>
      </body></html>`;
  }

  // MODE 1: SCHOOL-WIDE A4 PORTRAIT OVERVIEW DATABASE REPORT (MULTI-PAGE A4 PORTRAIT)
  const totalValue = items.reduce(
    (s, i) => s + (Number(i.assetPrice) || 0) * (Number(i.amount) || 1),
    0
  );
  const normalCnt = items.filter((i) => i.assetStatus === 'ใช้งานปกติ').length;
  const damagedCnt = items.filter((i) => i.assetStatus === 'ชำรุด').length;
  const repairCnt = items.filter((i) => i.assetStatus === 'อยู่ระหว่างซ่อม').length;

  const ROWS_PAGE_1 = includePhotos || includeQr ? 7 : 11;
  const ROWS_NEXT_PAGE = includePhotos || includeQr ? 11 : 16;
  const pages: AssetRegistryItemDto[][] = [];
  let cursor = 0;
  pages.push(items.slice(0, ROWS_PAGE_1));
  cursor = ROWS_PAGE_1;
  while (cursor < items.length) {
    pages.push(items.slice(cursor, cursor + ROWS_NEXT_PAGE));
    cursor += ROWS_NEXT_PAGE;
  }
  const totalPages = pages.length;

  // Group summary by location for executive overview on Page 1
  const locSummaryMap = new Map<string, { count: number; value: number }>();
  for (const it of items) {
    const k = it.assetLocation || 'ไม่ระบุสถานที่';
    const cur = locSummaryMap.get(k) || { count: 0, value: 0 };
    cur.count += 1;
    cur.value += (Number(it.assetPrice) || 0) * (Number(it.amount) || 1);
    locSummaryMap.set(k, cur);
  }
  const topLocSummaryHtml = Array.from(locSummaryMap.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6)
    .map(
      ([loc, st]) =>
        `<span style="display:inline-block;margin-right:8pt;">• <b>${esc(loc)}</b>: ${st.count} ชิ้น (${fmtMoney(st.value)} ฿)</span>`
    )
    .join('');

  let runningNo = 1;
  const pagesHtml = pages
    .map((chunk, pIdx) => {
      const isFirst = pIdx === 0;
      const isLast = pIdx === totalPages - 1;

      const rowsHtml = chunk
        .map((item) => {
          const no = runningNo++;
          const imgSrc = item.images?.[0] || '';
          const qrSrc = qrMap[item.assetCode] || qrMap[item.id] || '';
          return `<tr>
            <td class="c">${no}</td>
            ${
              includePhotos
                ? `<td class="c" style="vertical-align:middle;">${
                    imgSrc
                      ? `<img src="${imgSrc}" alt="" style="width:28pt;height:28pt;object-fit:cover;border-radius:3pt;border:0.5pt solid #94a3b8;" />`
                      : '<span style="font-size:10pt;color:#94a3b8;">-</span>'
                  }</td>`
                : ''
            }
            <td class="l"><b>${esc(item.assetCode)}</b></td>
            <td class="l">${esc(item.assetName)}${item.modelBrand ? ` (${esc(item.modelBrand)})` : ''}</td>
            <td class="l">${esc(item.assetLocation || '-')}<br/><span style="font-size:11.5pt;color:#475569;">${esc(item.assetCustodian || '-')}</span></td>
            <td class="r">${fmtMoney(item.assetPrice)}</td>
            <td class="c">${esc(item.assetStatus)}</td>
            ${
              includeQr
                ? `<td class="c" style="vertical-align:middle;">${
                    qrSrc
                      ? `<img src="${qrSrc}" alt="QR" style="width:26pt;height:26pt;display:block;margin:0 auto;" />`
                      : '-'
                  }</td>`
                : ''
            }
          </tr>`;
        })
        .join('');

      const headerBlock = isFirst
        ? `
          <div class="h1-official">${esc(titleTh)}</div>
          <div class="sub-official">${esc(schoolName)} · ${esc(affiliation)}</div>
          <div class="meta-bar">
            <span><b>เลขที่รายงาน:</b> ${esc(reportCode)}</span>
            <span><b>ปีงบประมาณ:</b> ${esc(fiscalYear)}</span>
            <span><b>ขอบเขต:</b> ${esc(filterSummary)}</span>
          </div>
          <div class="kpi-grid">
            <div class="kpi-box"><div class="kpi-lbl">จำนวนครุภัณฑ์ทั้งหมด</div><div class="kpi-val">${items.length} รายการ</div></div>
            <div class="kpi-box"><div class="kpi-lbl">มูลค่ารวมทั้งสิ้น</div><div class="kpi-val">${fmtMoney(totalValue)} ฿</div></div>
            <div class="kpi-box"><div class="kpi-lbl">ใช้งานปกติ</div><div class="kpi-val">${normalCnt} รายการ</div></div>
            <div class="kpi-box"><div class="kpi-lbl">ชำรุด / ซ่อม</div><div class="kpi-val">${damagedCnt + repairCnt} รายการ</div></div>
          </div>
          ${
            topLocSummaryHtml
              ? `<div style="margin-top:5pt;padding:3pt 6pt;border:0.7pt solid #cbd5e1;background:#f8fafc;font-size:12.5pt;"><b>สรุปแยกตามสถานที่ตั้ง:</b> ${topLocSummaryHtml}</div>`
              : ''
          }
          <div class="h2-official">บัญชีรายละเอียดครุภัณฑ์ภาพรวมทั้งหมด (${items.length} รายการ)</div>
        `
        : `<div class="h2-official">${esc(titleTh)} (ต่อ — หน้า ${pIdx + 1}/${totalPages})</div>`;

      const footerBlock = isLast
        ? `
          <table class="sig-table">
            <tr>
              <td>ลงชื่อ .......................................<br/>(${esc(officerName)})<br/>เจ้าหน้าที่พัสดุ / ผู้จัดทำรายงาน</td>
              <td>ลงชื่อ .......................................<br/>(.......................................)<br/>หัวหน้าเจ้าหน้าที่พัสดุ</td>
              <td>ลงชื่อ .......................................<br/>${directorLine}<br/>ผู้อำนวยการ${esc(schoolName)}</td>
            </tr>
          </table>
          <div class="page-foot">เลขที่รายงาน ${esc(reportCode)} · รวมทั้งสิ้น ${items.length} รายการ มูลค่า ${fmtMoney(totalValue)} บาท · หน้า ${pIdx + 1}/${totalPages}</div>
        `
        : `<div class="page-foot">เลขที่รายงาน ${esc(reportCode)} · ${esc(schoolName)} · หน้า ${pIdx + 1}/${totalPages}</div>`;

      return `<div class="${forWord ? 'WordSection1' : 'a4-page school-report-a4'}" data-orientation="portrait">
        <div>
          ${headerBlock}
          <table class="gov-tbl">
            <thead>
              <tr>
                <th style="width:5%;">ที่</th>
                ${includePhotos ? '<th style="width:9%;">รูป</th>' : ''}
                <th style="width:19%;">รหัสครุภัณฑ์</th>
                <th style="width:${includePhotos && includeQr ? '22%' : '28%'};">ชื่อครุภัณฑ์ / รุ่น</th>
                <th style="width:17%;">สถานที่ / ผู้รับผิดชอบ</th>
                <th style="width:11%;">ราคา (บาท)</th>
                <th style="width:9%;">สถานะ</th>
                ${includeQr ? '<th style="width:8%;">QR</th>' : ''}
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div>${footerBlock}</div>
      </div>`;
    })
    .join('');

  return `<!DOCTYPE html><html lang="th" ${wordNs}><head><meta charset="utf-8" />
    <title>${esc(titleTh)}</title>
    <style>${baseCss}</style></head>
    <body data-orientation="portrait">${pagesHtml}</body></html>`;
}

export const AssetReportA4PortraitModal: React.FC<AssetReportA4PortraitModalProps> = ({
  open,
  onClose,
  mode,
  titleTh,
  reportCode = 'หค.พด.01/2569',
  fiscalYear,
  filterSummary = 'ครุภัณฑ์ทั้งหมดในโรงเรียน',
  schoolName,
  affiliation,
  officerName,
  directorName,
  items,
  singleAsset,
  depreciationRows,
  onSaveToDatabase,
  isSavingDb,
  onToast,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [includeQr, setIncludeQr] = useState(true);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const targets =
      mode === 'INDIVIDUAL_LEDGER_A4' && singleAsset ? [singleAsset] : items;
    void (async () => {
      const next: Record<string, string> = {};
      for (const it of targets) {
        try {
          const url = buildAssetQrPublicUrl(it.assetCode);
          next[it.assetCode] = await QRCode.toDataURL(url, { width: 160, margin: 1 });
        } catch {
          /* skip */
        }
      }
      if (alive) setQrMap(next);
    })();
    return () => {
      alive = false;
    };
  }, [open, mode, items, singleAsset]);

  const previewHtml = useMemo(
    () =>
      buildOfficialAssetA4PortraitHtml({
        mode,
        titleTh,
        reportCode,
        fiscalYear,
        filterSummary,
        schoolName,
        affiliation,
        officerName,
        directorName,
        items,
        singleAsset,
        depreciationRows,
        qrMap,
        includePhotos,
        includeQr,
        forWord: false,
      }),
    [
      mode,
      titleTh,
      reportCode,
      fiscalYear,
      filterSummary,
      schoolName,
      affiliation,
      officerName,
      directorName,
      items,
      singleAsset,
      depreciationRows,
      qrMap,
      includePhotos,
      includeQr,
    ]
  );

  if (!open) return null;

  const fileBase =
    mode === 'QR_STICKER_SHEET_A4'
      ? `สติกเกอร์_QR_ครุภัณฑ์ทั้งหมด_${fiscalYear}`
      : mode === 'INDIVIDUAL_LEDGER_A4' && singleAsset
      ? `ทะเบียนคุมทรัพย์สิน_${singleAsset.assetCode.replace(/[/\\]/g, '_')}`
      : `รายงานครุภัณฑ์ภาพรวม_A4แนวตั้ง_${fiscalYear}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${fileBase}.pdf`);
      triggerBlobDownload(res.blob, `${fileBase}.pdf`);
      onToast?.(`ดาวน์โหลด PDF (${res.pageCount} หน้า A4 แนวตั้ง · TH Sarabun 16/18pt) สำเร็จ!`);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadWord = async () => {
    const html = buildOfficialAssetA4PortraitHtml({
      mode,
      titleTh,
      reportCode,
      fiscalYear,
      filterSummary,
      schoolName,
      affiliation,
      officerName,
      directorName,
      items,
      singleAsset,
      depreciationRows,
      qrMap,
      includePhotos,
      includeQr,
      forWord: true,
    });
    try {
      await downloadGenuineDocxFromHtml(html, fileBase, 'portrait');
      onToast?.('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx · A4 แนวตั้ง) เรียบร้อย!');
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
        className="w-full max-w-5xl h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring"
      >
        <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-indigo-900 to-blue-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black flex items-center gap-1.5">
              {mode === 'QR_STICKER_SHEET_A4' && <QrCode className="w-4 h-4 text-amber-300" />}
              {mode === 'QR_STICKER_SHEET_A4'
                ? `แผ่นสติกเกอร์ QR Code ครุภัณฑ์พร้อมพิมพ์ติดอุปกรณ์ (${items.length} ชิ้น)`
                : mode === 'INDIVIDUAL_LEDGER_A4'
                ? `ทะเบียนคุมทรัพย์สินรายชิ้น A4 แนวตั้ง (${singleAsset?.assetCode || ''})`
                : 'รายงานทะเบียนครุภัณฑ์ภาพรวมทั้งหมด A4 แนวตั้ง (รูปแบบราชการ สพฐ.)'}
            </h3>
            <p className="text-[11px] text-white/85 flex flex-wrap items-center gap-3">
              <span>กระดาษ A4 แนวตั้ง · ฟอนต์ TH Sarabun 16pt / 18pt หนา · เลขที่ {reportCode}</span>
              {mode === 'SCHOOL_OVERVIEW_A4' && (
                <>
                  <label className="inline-flex items-center gap-1 cursor-pointer font-bold text-amber-200">
                    <input
                      type="checkbox"
                      checked={includePhotos}
                      onChange={(e) => setIncludePhotos(e.target.checked)}
                    />
                    แสดงรูปครุภัณฑ์
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer font-bold text-emerald-200">
                    <input
                      type="checkbox"
                      checked={includeQr}
                      onChange={(e) => setIncludeQr(e.target.checked)}
                    />
                    แสดง QR Code
                  </label>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onSaveToDatabase && (
              <button
                type="button"
                disabled={isSavingDb}
                onClick={onSaveToDatabase}
                className="px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{isSavingDb ? 'กำลังบันทึก...' : 'บันทึกลงฐานข้อมูลรีพอร์ต'}</span>
              </button>
            )}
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
              className="px-3.5 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Word 365 / Docs (.docx)
            </button>
            <button
              type="button"
              onClick={() => iframeRef.current?.contentWindow?.print()}
              className="px-3.5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-3 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="รายงานทะเบียนครุภัณฑ์ A4 แนวตั้ง"
            srcDoc={previewHtml}
            className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
          />
        </div>
      </div>
    </div>
  );
};
