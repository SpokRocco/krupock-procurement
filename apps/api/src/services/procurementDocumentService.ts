import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  formatThaiMoney,
  thaiBahtText,
  toThaiDigits,
} from '@obec/shared';
import type {
  PlatformDatabase,
  PoTemplateEntity,
  ProcurementCodeEntity,
  ProcurementEntity,
} from '../types/storeTypes.js';

export type ProcurementDocMode =
  | 'FULL_EGP_BUNDLE'
  | 'USED_CODES_REPORT'
  | 'SPEC_AND_ITEMS_DOC'
  | 'PO_OBEC_TEMPLATE';

export interface A4PageSection {
  pageNumber: number;
  sectionCode: string;
  title: string;
  isContinuationTablePage: boolean;
  html: string;
  docxParagraphs: Array<Paragraph | Table>;
}

const DOCX_FONT = 'TH SarabunIT๙';
const BODY_SIZE_HP = 32; // 16pt
const TABLE_SIZE_HP = 28; // 14pt
const TITLE_SIZE_HP = 40; // 20pt

function esc(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtThai(val: unknown, useThaiNumerals = true): string {
  const s = String(val ?? '');
  return useThaiNumerals ? toThaiDigits(s) : s;
}

function chunkItems<T>(items: T[], firstPageMax = 8, nextPageMax = 14): T[][] {
  if (!items || items.length === 0) return [[]];
  if (items.length <= firstPageMax) return [items];
  const pages: T[][] = [items.slice(0, firstPageMax)];
  let cursor = firstPageMax;
  while (cursor < items.length) {
    pages.push(items.slice(cursor, cursor + nextPageMax));
    cursor += nextPageMax;
  }
  return pages;
}

function makeDocxRun(text: string, opts?: { bold?: boolean; size?: number }): TextRun {
  return new TextRun({
    text,
    bold: opts?.bold,
    size: opts?.size ?? BODY_SIZE_HP,
    font: {
      ascii: DOCX_FONT,
      hAnsi: DOCX_FONT,
      cs: DOCX_FONT,
      eastAsia: DOCX_FONT,
    },
  });
}

function makeDocxPara(
  text: string,
  opts?: {
    bold?: boolean;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    indentTwips?: number;
    spacingAfter?: number;
    pageBreakBefore?: boolean;
  }
): Paragraph {
  return new Paragraph({
    alignment: opts?.align ?? AlignmentType.LEFT,
    pageBreakBefore: opts?.pageBreakBefore,
    indent: opts?.indentTwips ? { firstLine: opts.indentTwips } : undefined,
    spacing: { after: opts?.spacingAfter ?? 80, line: 276 },
    children: [makeDocxRun(text, { bold: opts?.bold, size: opts?.size })],
  });
}

function makeDocxTable(
  headers: string[],
  rows: string[][],
  widthsPct: number[]
): Table {
  const border = { style: BorderStyle.SINGLE, size: 6, color: '0F172A' };
  const cellBorders = { top: border, bottom: border, left: border, right: border };

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h, i) =>
      new TableCell({
        width: { size: widthsPct[i] ?? 20, type: WidthType.PERCENTAGE },
        borders: cellBorders,
        shading: { fill: 'F1F5F9' },
        children: [
          new Paragraph({
            alignment: i === 0 ? AlignmentType.CENTER : AlignmentType.LEFT,
            spacing: { before: 40, after: 40 },
            children: [makeDocxRun(h, { bold: true, size: TABLE_SIZE_HP })],
          }),
        ],
      })
    ),
  });

  const dataRows = rows.map(
    (cells) =>
      new TableRow({
        children: cells.map((val, i) => {
          const isNumericCol = i >= 2;
          return new TableCell({
            width: { size: widthsPct[i] ?? 20, type: WidthType.PERCENTAGE },
            borders: cellBorders,
            children: [
              new Paragraph({
                alignment:
                  i === 0
                    ? AlignmentType.CENTER
                    : isNumericCol
                    ? AlignmentType.RIGHT
                    : AlignmentType.LEFT,
                spacing: { before: 35, after: 35 },
                children: [makeDocxRun(val, { size: TABLE_SIZE_HP })],
              }),
            ],
          });
        }),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows],
  });
}

function buildItemsTableHtmlAndDocx(
  items: ProcurementEntity['itemsJson'],
  useThai: boolean,
  startIndex: number,
  includeGrandTotal: boolean,
  grandTotalAmount: number,
  includeVatBreakdown: boolean
): { html: string; docxTable: Table } {
  const rowsHtml = items
    .map((it, idx) => {
      const no = fmtThai(startIndex + idx + 1, useThai);
      const qtyUnit = `${fmtThai(it.qty, useThai)} ${esc(it.unit)}`;
      const lineTotal = it.qty * it.unitPrice;
      const specLine = it.specification
        ? `<div style="font-size:12.5pt;color:#334155;">${esc(fmtThai(it.specification, useThai))}</div>`
        : '';
      return `
        <tr>
          <td style="text-align:center;width:8%;">${no}</td>
          <td style="width:46%;"><strong>${esc(fmtThai(it.itemName, useThai))}</strong>${specLine}</td>
          <td style="text-align:center;width:14%;">${qtyUnit}</td>
          <td style="text-align:right;width:15%;">${formatThaiMoney(it.unitPrice, useThai)}</td>
          <td style="text-align:right;width:17%;">${formatThaiMoney(lineTotal, useThai)}</td>
        </tr>
      `;
    })
    .join('');

  const beforeVat = Number((grandTotalAmount / 1.07).toFixed(2));
  const vat = Number((grandTotalAmount - beforeVat).toFixed(2));

  const footerRowsHtml = includeGrandTotal
    ? includeVatBreakdown
      ? `
        <tr>
          <td colspan="4" style="text-align:right;">รวมเป็นเงิน (ก่อนภาษีมูลค่าเพิ่ม ๗%)</td>
          <td style="text-align:right;">${formatThaiMoney(beforeVat, useThai)}</td>
        </tr>
        <tr>
          <td colspan="4" style="text-align:right;">ภาษีมูลค่าเพิ่ม ๗%</td>
          <td style="text-align:right;">${formatThaiMoney(vat, useThai)}</td>
        </tr>
        <tr style="background:#f8fafc;font-weight:700;">
          <td colspan="4" style="text-align:right;">รวมเป็นเงินทั้งสิ้น (${esc(thaiBahtText(grandTotalAmount))})</td>
          <td style="text-align:right;">${formatThaiMoney(grandTotalAmount, useThai)}</td>
        </tr>
      `
      : `
        <tr style="background:#f8fafc;font-weight:700;">
          <td colspan="4" style="text-align:center;">รวมทั้งสิ้น (${esc(thaiBahtText(grandTotalAmount))})</td>
          <td style="text-align:right;">${formatThaiMoney(grandTotalAmount, useThai)}</td>
        </tr>
      `
    : `
      <tr>
        <td colspan="5" style="text-align:right;font-style:italic;color:#475569;">
          (มีรายการต่อหน้าถัดไป — แยกหน้าอัตโนมัติเพื่อคงตำแหน่งหัวเรื่องเดิม ๑๐๐%)
        </td>
      </tr>
    `;

  const html = `
    <table class="obec-table">
      <thead>
        <tr>
          <th style="text-align:center;width:8%;">ลำดับที่</th>
          <th style="text-align:left;width:46%;">รายการ / คุณลักษณะเฉพาะ</th>
          <th style="text-align:center;width:14%;">จำนวน</th>
          <th style="text-align:right;width:15%;">ราคาต่อหน่วย</th>
          <th style="text-align:right;width:17%;">จำนวนเงิน</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        ${footerRowsHtml}
      </tbody>
    </table>
  `;

  const docxRows: string[][] = items.map((it, idx) => [
    fmtThai(startIndex + idx + 1, useThai),
    it.specification
      ? `${fmtThai(it.itemName, useThai)} (${fmtThai(it.specification, useThai)})`
      : fmtThai(it.itemName, useThai),
    `${fmtThai(it.qty, useThai)} ${it.unit}`,
    formatThaiMoney(it.unitPrice, useThai),
    formatThaiMoney(it.qty * it.unitPrice, useThai),
  ]);

  if (includeGrandTotal) {
    if (includeVatBreakdown) {
      docxRows.push(['', 'รวมเป็นเงิน (ก่อนภาษีมูลค่าเพิ่ม ๗%)', '-', '-', formatThaiMoney(beforeVat, useThai)]);
      docxRows.push(['', 'ภาษีมูลค่าเพิ่ม ๗%', '-', '-', formatThaiMoney(vat, useThai)]);
    }
    docxRows.push([
      '',
      `รวมเป็นเงินทั้งสิ้น (${thaiBahtText(grandTotalAmount)})`,
      '',
      '',
      formatThaiMoney(grandTotalAmount, useThai),
    ]);
  }

  const docxTable = makeDocxTable(
    ['ลำดับที่', 'รายการ / คุณลักษณะเฉพาะ', 'จำนวน', 'ราคาต่อหน่วย', 'จำนวนเงิน'],
    docxRows,
    [8, 46, 14, 15, 17]
  );

  return { html, docxTable };
}

function buildMemoHeaderHtml(
  schoolName: string,
  affiliation: string,
  memoNo: string,
  dateTh: string,
  subject: string
): string {
  return `
    <div style="display:flex;align-items:flex-end;gap:14px;margin-bottom:6px;">
      <svg width="48" height="52" viewBox="0 0 120 128" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M60 8C53 8 48 13 48 20C48 24 50 28 53 30C42 29 31 24 22 14C19 25 22 36 28 45C19 42 12 37 6 29C7 42 14 54 24 62C17 62 11 59 7 55C10 67 19 76 31 80C26 84 23 88 22 95C29 91 37 89 43 90C41 99 42 109 47 118C51 111 55 104 60 99C65 104 69 111 73 118C78 109 79 99 77 90C83 89 91 91 98 95C97 88 94 84 89 80C101 76 110 67 113 55C109 59 103 62 96 62C106 54 113 42 114 29C108 37 101 42 92 45C98 36 101 25 98 14C89 24 78 29 67 30C70 28 72 24 72 20C72 13 67 8 60 8Z" stroke="#000" stroke-width="2.5"/>
      </svg>
      <div style="font-size:22pt;font-weight:700;flex:1;text-align:center;padding-right:42px;">บันทึกข้อความ</div>
    </div>
    <div style="font-size:15pt;line-height:1.4;">
      <strong>ส่วนราชการ</strong> ${esc(schoolName)} (${esc(affiliation)})<br/>
      <strong>ที่</strong> ${esc(memoNo)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <strong>วันที่</strong> ${esc(dateTh)}<br/>
      <strong>เรื่อง</strong> ${esc(subject)}
    </div>
    <hr style="border:none;border-top:1.25px solid #000;margin:6px 0 10px 0;" />
  `;
}

function buildUsedCodesPages(
  db: PlatformDatabase,
  codes: ProcurementCodeEntity[],
  useThai: boolean
): A4PageSection[] {
  const rowsPerPage = 16;
  const chunks = chunkItems(codes, rowsPerPage, rowsPerPage);
  return chunks.map((chunk, chunkIdx) => {
    const startIdx = chunkIdx * rowsPerPage;
    const rowsHtml = chunk
      .map(
        (c, idx) => `
      <tr>
        <td style="text-align:center;">${fmtThai(c.sequenceNo || startIdx + idx + 1, useThai)}</td>
        <td style="text-align:center;">${esc(fmtThai(c.bookVolume, useThai))}<br/><span style="font-size:11.5pt;">น.${esc(fmtThai(c.pageRange || '-', useThai))}</span></td>
        <td>${esc(fmtThai(c.memoSeries || '-', useThai))}</td>
        <td>${esc(fmtThai(c.orderSeries || '-', useThai))}</td>
        <td style="text-align:center;font-weight:700;">${esc(fmtThai(c.poNumber || '-', useThai))}</td>
        <td>${esc(fmtThai(c.egpProjectNo || '-', useThai))}<br/><span style="font-size:11.5pt;">คุม: ${esc(fmtThai(c.egpContractControlNo || '-', useThai))}</span></td>
        <td>${esc(fmtThai(c.projectTitle, useThai))}</td>
        <td style="text-align:right;">${formatThaiMoney(c.amount, useThai)}</td>
      </tr>
    `
      )
      .join('');

    const title = `รายงานเลขรหัสที่ใช้ไปแล้ว (ทะเบียนคุมเลขและ e-GP)${chunks.length > 1 ? ` — แผ่นที่ ${fmtThai(chunkIdx + 1, useThai)}/${fmtThai(chunks.length, useThai)}` : ''}`;
    const html = `
      <div class="ref-strip">
        <span><strong>${esc(db.settings.schoolName)}</strong> (${esc(db.settings.affiliation)})</span>
        <span>ปีงบประมาณ ${fmtThai(db.settings.fiscalYear || '2570', useThai)} · แผ่นที่ ${fmtThai(chunkIdx + 1, useThai)}/${fmtThai(chunks.length, useThai)}</span>
      </div>
      <h2 class="doc-heading">${esc(title)}</h2>
      <p style="margin:0 0 8px 0;font-size:14.5pt;">
        สรุปรายการจองและใช้งานเลขที่บันทึกข้อความ เลขคำสั่งโรงเรียน ใบสั่งซื้อ (PO) เล่ม/หน้า และเลขโครงการ e-GP เพื่อใช้ควบคุมและอ้างอิงในการสร้างแบบฟอร์มเอกสารราชการ
      </p>
      <table class="obec-table" style="font-size:12.5pt;">
        <thead>
          <tr>
            <th style="width:6%;text-align:center;">ลำดับ</th>
            <th style="width:12%;text-align:center;">เล่ม/หน้า</th>
            <th style="width:12%;">เลขบันทึก ๔ ฉบับ</th>
            <th style="width:12%;">เลขคำสั่ง ๒ ฉบับ</th>
            <th style="width:9%;text-align:center;">ใบสั่งซื้อ</th>
            <th style="width:15%;">รหัส e-GP</th>
            <th style="width:23%;">ชื่อโครงการ / รายการ</th>
            <th style="width:11%;text-align:right;">วงเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="margin-top:20px;display:flex;justify-content:flex-end;font-size:14.5pt;">
        <div style="text-align:center;min-width:260px;">
          ลงชื่อ......................................................เจ้าหน้าที่พัสดุ<br/>
          (${esc(db.settings.creatorName)})
        </div>
      </div>
    `;

    const docxTable = makeDocxTable(
      ['ลำดับ', 'เล่ม/หน้า', 'บันทึก 4 ฉบับ', 'คำสั่ง 2 ฉบับ', 'PO', 'e-GP', 'โครงการ/รายการ', 'วงเงิน'],
      chunk.map((c, idx) => [
        fmtThai(c.sequenceNo || startIdx + idx + 1, useThai),
        `${fmtThai(c.bookVolume, useThai)} น.${fmtThai(c.pageRange || '-', useThai)}`,
        fmtThai(c.memoSeries || '-', useThai),
        fmtThai(c.orderSeries || '-', useThai),
        fmtThai(c.poNumber || '-', useThai),
        fmtThai(c.egpProjectNo || '-', useThai),
        fmtThai(c.projectTitle, useThai),
        formatThaiMoney(c.amount, useThai),
      ]),
      [6, 12, 12, 12, 9, 15, 23, 11]
    );

    const docxParagraphs: Array<Paragraph | Table> = [
      makeDocxPara(title, { bold: true, size: 36, align: AlignmentType.CENTER, pageBreakBefore: chunkIdx > 0 }),
      makeDocxPara(
        `${db.settings.schoolName} (${db.settings.affiliation}) ปีงบประมาณ ${fmtThai(db.settings.fiscalYear || '2570', useThai)}`,
        { align: AlignmentType.CENTER, spacingAfter: 120 }
      ),
      docxTable,
      makeDocxPara(`\nลงชื่อ......................................................เจ้าหน้าที่พัสดุ (${db.settings.creatorName})`, {
        align: AlignmentType.RIGHT,
        spacingAfter: 60,
      }),
    ];

    return {
      pageNumber: chunkIdx + 1,
      sectionCode: 'USED_CODES_REPORT',
      title,
      isContinuationTablePage: chunkIdx > 0,
      html,
      docxParagraphs,
    };
  });
}

function buildPoBodyParagraphs(
  db: PlatformDatabase,
  proc: ProcurementEntity,
  poTpl: PoTemplateEntity | undefined,
  useThai: boolean
): string[] {
  const directorDisplay = db.settings.directorName.trim() || '......................................................';
  const totalAmountThaiNumerals = formatThaiMoney(proc.totalAmount, useThai);
  const totalAmountThaiText = thaiBahtText(proc.totalAmount);
  const customBody =
    proc.poCustomBody?.trim() ||
    'ผู้ขายตกลงขายและส่งมอบพัสดุตามรายละเอียดคุณลักษณะเฉพาะที่กำหนดไว้ถูกต้องครบถ้วนทุกประการ';

  const vars: Record<string, string> = {
    poNumber: fmtThai(proc.poNumber, useThai),
    poDateTh: fmtThai(proc.poDateTh || proc.docDateTh || '๒๖ พฤศจิกายน ๒๕๖๙', useThai),
    egpProjectNo: fmtThai(proc.egpProjectNo || '-', useThai),
    egpContractControlNo: fmtThai(proc.egpContractControlNo || '-', useThai),
    schoolName: db.settings.schoolName,
    affiliation: db.settings.affiliation,
    schoolAddress: fmtThai(db.settings.address, useThai),
    vendorName: fmtThai(proc.vendorName, useThai),
    vendorTaxId: fmtThai(proc.vendorTaxId || '-', useThai),
    vendorAddress: fmtThai(proc.vendorAddress || 'อำเภอภูเพียง จังหวัดน่าน', useThai),
    vendorPhone: fmtThai(proc.vendorPhone || '-', useThai),
    title: fmtThai(proc.title, useThai),
    totalAmountThaiNumerals,
    totalAmountThaiText,
    poCustomBody: fmtThai(customBody, useThai),
    deliveryDaysThai: fmtThai(proc.deliveryDays || 5, useThai),
    directorName: directorDisplay,
    itemsTable: '',
  };

  const baseText =
    poTpl?.templateBody ||
    'ใบสั่งซื้อเลขที่ {{poNumber}} ลงวันที่ {{poDateTh}}\nเลขที่โครงการ e-GP : {{egpProjectNo}}\nผู้ขาย : {{vendorName}} ({{vendorTaxId}})';

  return baseText
    .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] ?? '')
    .split('\n')
    .filter((l) => l.trim().length > 0);
}

/**
 * สร้างชุดหน้า A4 แบบตรึงตำแหน่งหัวเรื่องคงที่ 100%
 * - ตารางรายการสินค้าหากเกินหน้าแรก จะแตกเป็น 2 หน้าแยกออกไปทันที
 * - หัวเรื่องถัดไปขึ้นหน้าใหม่ (Explicit Page Break) เสมอ
 */
export function buildProcurementA4Pages(
  db: PlatformDatabase,
  procurement: ProcurementEntity,
  options: {
    mode?: ProcurementDocMode;
    useThaiNumerals?: boolean;
    itemsPerFirstPage?: number;
    itemsPerContPage?: number;
  } = {}
): A4PageSection[] {
  const mode = options.mode || 'FULL_EGP_BUNDLE';
  const useThai = options.useThaiNumerals !== false;
  const firstMax = Math.max(4, options.itemsPerFirstPage ?? 8);
  const contMax = Math.max(6, options.itemsPerContPage ?? 14);

  if (mode === 'USED_CODES_REPORT') {
    const codes = db.procurementCodes || [];
    return buildUsedCodesPages(db, codes, useThai);
  }

  const pages: A4PageSection[] = [];
  const schoolName = db.settings.schoolName;
  const affiliation = db.settings.affiliation;
  const directorName = db.settings.directorName.trim() || '......................................................';
  const docDate = fmtThai(procurement.docDateTh || '๒๖ พฤศจิกายน ๒๕๖๙', useThai);
  const poDate = fmtThai(procurement.poDateTh || docDate, useThai);
  const items = procurement.itemsJson || [];
  const itemChunks = chunkItems(items, firstMax, contMax);

  const pushPage = (
    sectionCode: string,
    title: string,
    htmlBody: string,
    docxParagraphs: Array<Paragraph | Table>,
    isContinuationTablePage = false
  ) => {
    const pageNumber = pages.length + 1;
    const refBar = `
      <div class="ref-strip">
        <span>ลำดับโครงการ ${fmtThai(procurement.sequenceNo || 1, useThai)} · เล่มที่ ${esc(fmtThai(procurement.bookVolume, useThai))} หน้า ${esc(fmtThai(procurement.pageRange, useThai))} · แผ่นที่ ${fmtThai(pageNumber, useThai)}</span>
        <span>e-GP: <strong>${esc(fmtThai(procurement.egpProjectNo || '-', useThai))}</strong> · PO: <strong>${esc(fmtThai(procurement.poNumber, useThai))}</strong></span>
      </div>
    `;
    pages.push({
      pageNumber,
      sectionCode,
      title,
      isContinuationTablePage,
      html: `${refBar}${htmlBody}`,
      docxParagraphs:
        pageNumber > 1
          ? [new Paragraph({ children: [new PageBreak()] }), ...docxParagraphs]
          : docxParagraphs,
    });
  };

  if (mode === 'FULL_EGP_BUNDLE') {
    const mBase = fmtThai(procurement.memoSeries || '๒๓-๒๖/๒๕๗๐', useThai);
    const oBase = fmtThai(procurement.orderSeries || '๑๙๒-๑๙๓/๒๕๖๙', useThai);

    // หน้า 1: บันทึกข้อความขออนุมัติแต่งตั้งผู้กำหนดสเปก + คำสั่ง 1
    pushPage(
      'MEMO_1_AND_ORDER_1',
      'บันทึกข้อความขอแต่งตั้งผู้กำหนดคุณลักษณะ และคำสั่งโรงเรียน (ฉบับที่ ๑)',
      `
      ${buildMemoHeaderHtml(
        schoolName,
        affiliation,
        mBase,
        docDate,
        `ขออนุมัติแต่งตั้งผู้กำหนดคุณลักษณะเฉพาะพัสดุและราคากลาง (${procurement.title})`
      )}
      <p><strong>เรียน</strong> ผู้อำนวยการ${esc(schoolName)}</p>
      <p style="text-indent:36px;">
        ด้วย ${esc(schoolName)} ได้รับจัดสรรงบประมาณ (${esc(procurement.budgetSource)}) เพื่อดำเนินการจัดซื้อ <strong>${esc(fmtThai(procurement.title, useThai))}</strong> จำนวน ${fmtThai(items.length, useThai)} รายการ วงเงินงบประมาณ <strong>${formatThaiMoney(procurement.totalAmount, useThai)}</strong> บาท (${esc(thaiBahtText(procurement.totalAmount))}) จึงขอแต่งตั้ง <strong>${esc(procurement.committeeJson.specMaker || 'นางสาวเสาวนีย์ เทพคำ')}</strong> เป็นผู้กำหนดคุณลักษณะเฉพาะพัสดุและราคากลาง
      </p>
      <div style="margin:14px 0;display:flex;justify-content:space-between;font-size:14.5pt;">
        <div style="text-align:center;width:48%;">ลงชื่อ........................................เจ้าหน้าที่<br/>(นางสาวกานดา แจ้งสว่าง)</div>
        <div style="text-align:center;width:48%;">ลงชื่อ........................................หัวหน้าเจ้าหน้าที่<br/>(${esc(db.settings.creatorName)})</div>
      </div>
      <div style="text-align:center;margin:10px 0 18px 0;">
        - เห็นชอบ &nbsp;&nbsp;&nbsp;&nbsp; - อนุมัติ<br/><br/>
        ลงชื่อ....................................................<br/>
        (${esc(directorName)}) ผู้อำนวยการ${esc(schoolName)}
      </div>
      <hr style="border:none;border-top:1px dashed #64748b;margin:12px 0;" />
      <div style="text-align:center;font-weight:700;font-size:16.5pt;">
        คำสั่ง${esc(schoolName)} ที่ ${esc(oBase)}<br/>
        เรื่อง แต่งตั้งผู้กำหนดคุณลักษณะเฉพาะพัสดุและราคากลาง (${esc(fmtThai(procurement.title, useThai))})
      </div>
      <p style="text-indent:36px;">
        อาศัยอำนาจตาม พ.ร.บ.การจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ แต่งตั้งให้ <strong>${esc(procurement.committeeJson.specMaker || 'นางสาวเสาวนีย์ เทพคำ')}</strong> ปฏิบัติหน้าที่จัดทำรายละเอียดคุณลักษณะเฉพาะและราคากลางให้แล้วเสร็จภายในกำหนด สั่ง ณ วันที่ ${esc(docDate)}
      </p>
      `,
      [
        makeDocxPara('บันทึกข้อความขอแต่งตั้งผู้กำหนดคุณลักษณะ และคำสั่งโรงเรียน (ฉบับที่ ๑)', {
          bold: true,
          size: TITLE_SIZE_HP,
          align: AlignmentType.CENTER,
        }),
        makeDocxPara(`ส่วนราชการ ${schoolName} (${affiliation}) | ที่ ${mBase} | วันที่ ${docDate}`),
        makeDocxPara(`เรื่อง ขออนุมัติแต่งตั้งผู้กำหนดคุณลักษณะเฉพาะพัสดุ (${fmtThai(procurement.title, useThai)})`, {
          bold: true,
        }),
        makeDocxPara(
          `ด้วย ${schoolName} ขอแต่งตั้ง ${procurement.committeeJson.specMaker || 'นางสาวเสาวนีย์ เทพคำ'} เป็นผู้กำหนดคุณลักษณะเฉพาะพัสดุ วงเงิน ${formatThaiMoney(procurement.totalAmount, useThai)} บาท (${thaiBahtText(procurement.totalAmount)})`,
          { indentTwips: 720 }
        ),
        makeDocxPara(`คำสั่ง${schoolName} ที่ ${oBase} เรื่อง แต่งตั้งผู้กำหนดคุณลักษณะเฉพาะพัสดุ`, {
          bold: true,
          align: AlignmentType.CENTER,
        }),
      ]
    );
  }

  // ส่วนที่ 2: ตารางรายการสินค้า & คุณลักษณะเฉพาะ (บังคับแบ่งหน้า 2 หน้าเมื่อรายการเกิน + ขึ้นหน้าใหม่ก่อนเรื่องถัดไป)
  if (mode === 'FULL_EGP_BUNDLE' || mode === 'SPEC_AND_ITEMS_DOC') {
    let runningOffset = 0;
    itemChunks.forEach((chunk, cIdx) => {
      const isLastChunk = cIdx === itemChunks.length - 1;
      const isCont = cIdx > 0;
      const heading = isCont
        ? `รายละเอียดคุณลักษณะเฉพาะพัสดุ (ต่อ แผ่นที่ ${fmtThai(cIdx + 1, useThai)}/${fmtThai(itemChunks.length, useThai)})`
        : `รายละเอียดคุณลักษณะเฉพาะพัสดุที่จัดซื้อ (${fmtThai(procurement.title, useThai)})`;

      const { html: tableHtml, docxTable } = buildItemsTableHtmlAndDocx(
        chunk,
        useThai,
        runningOffset,
        isLastChunk,
        procurement.totalAmount,
        false
      );
      runningOffset += chunk.length;

      pushPage(
        isCont ? 'SPEC_ITEMS_PAGE_2' : 'SPEC_ITEMS_PAGE_1',
        heading,
        `
        <h2 class="doc-heading">${esc(heading)}</h2>
        ${
          !isCont
            ? `<p style="margin:0 0 6px 0;"><strong>๑. รายละเอียดของพัสดุที่ต้องการ</strong> (โครงการ e-GP: ${esc(fmtThai(procurement.egpProjectNo || '-', useThai))})</p>`
            : `<p style="margin:0 0 6px 0;font-style:italic;">ต่อจากแผ่นที่ ๑ — รายการลำดับที่ ${fmtThai(firstMax + (cIdx - 1) * contMax + 1, useThai)} เป็นต้นไป</p>`
        }
        ${tableHtml}
        ${
          isLastChunk
            ? `
            <p style="margin:10px 0 4px 0;"><strong>๒. เกณฑ์การพิจารณาคัดเลือกข้อเสนอ:</strong> ใช้เกณฑ์ราคา</p>
            <p style="margin:4px 0;"><strong>๓. ระยะเวลาส่งมอบ:</strong> ภายใน ${fmtThai(procurement.deliveryDays || 5, useThai)} วัน นับถัดจากวันลงนามในใบสั่งซื้อ</p>
            <p style="margin:4px 0;"><strong>๔. วงเงินงบประมาณ:</strong> ${formatThaiMoney(procurement.totalAmount, useThai)} บาท (${esc(thaiBahtText(procurement.totalAmount))})</p>
            <div style="margin-top:20px;text-align:right;font-size:14.5pt;">
              (ลงชื่อ)......................................................ผู้จัดทำคุณลักษณะฯ<br/>
              (${esc(procurement.committeeJson.specMaker || 'นางสาวเสาวนีย์ เทพคำ')})
            </div>
            `
            : ''
        }
        `,
        [
          makeDocxPara(heading, { bold: true, size: 34, align: AlignmentType.CENTER }),
          makeDocxPara(
            `๑. รายละเอียดพัสดุ (${fmtThai(procurement.title, useThai)}) — โครงการ e-GP: ${fmtThai(procurement.egpProjectNo || '-', useThai)}`
          ),
          docxTable,
          ...(isLastChunk
            ? [
                makeDocxPara(
                  `๒. เกณฑ์การพิจารณา: เกณฑ์ราคา | ๓. ส่งมอบภายใน ${fmtThai(procurement.deliveryDays || 5, useThai)} วัน | ๔. วงเงิน ${formatThaiMoney(procurement.totalAmount, useThai)} บาท (${thaiBahtText(procurement.totalAmount)})`
                ),
              ]
            : [makeDocxPara('(มีรายการต่อในแผ่นที่ ๒ — แยกหน้าอัตโนมัติ)', { align: AlignmentType.RIGHT })]),
        ],
        isCont
      );
    });
  }

  // เรื่องถัดไปหลังตาราง (ตัดขึ้นหน้าใหม่ทันที!)
  if (mode === 'FULL_EGP_BUNDLE') {
    pushPage(
      'PURCHASE_REPORT_AND_WINNER',
      'รายงานขอซื้อขอจ้าง คำสั่งแต่งตั้งผู้ตรวจรับ และประกาศผู้ชนะการเสนอราคา',
      `
      ${buildMemoHeaderHtml(
        schoolName,
        affiliation,
        fmtThai(procurement.memoSeries || '๒๓-๒๖/๒๕๗๐', useThai),
        docDate,
        `รายงานขอซื้อขอจ้างและแต่งตั้งผู้ตรวจรับพัสดุ (${procurement.title})`
      )}
      <p style="text-indent:36px;">
        ด้วย ${esc(schoolName)} มีความประสงค์จัดซื้อโดยวิธีเฉพาะเจาะจง ตามมาตรา ๕๖ วรรคหนึ่ง (๒) (ข) แห่ง พ.ร.บ.จัดซื้อจัดจ้างฯ พ.ศ. ๒๕๖๐ รายการ <strong>${esc(fmtThai(procurement.title, useThai))}</strong> จาก <strong>${esc(fmtThai(procurement.vendorName, useThai))}</strong> วงเงิน <strong>${formatThaiMoney(procurement.totalAmount, useThai)}</strong> บาท (${esc(thaiBahtText(procurement.totalAmount))}) และแต่งตั้ง <strong>${esc(procurement.committeeJson.inspectorChair || 'นางสาวอนุสรา อนันต์')}</strong> เป็นผู้ตรวจรับพัสดุ
      </p>
      <hr style="border:none;border-top:1px dashed #64748b;margin:14px 0;" />
      <div style="text-align:center;font-weight:700;font-size:17pt;">ประกาศ${esc(schoolName)}</div>
      <div style="text-align:center;font-weight:700;font-size:15.5pt;">เรื่อง ประกาศผู้ชนะการเสนอราคา ${esc(fmtThai(procurement.title, useThai))} โดยวิธีเฉพาะเจาะจง</div>
      <p style="text-indent:36px;margin-top:10px;">
        ผู้ได้รับการคัดเลือก ได้แก่ <strong>${esc(fmtThai(procurement.vendorName, useThai))}</strong> (เลขประจำตัวผู้เสียภาษี ${esc(fmtThai(procurement.vendorTaxId || '-', useThai))}) โดยเสนอราคาเป็นเงินทั้งสิ้น <strong>${formatThaiMoney(procurement.totalAmount, useThai)}</strong> บาท (${esc(thaiBahtText(procurement.totalAmount))}) รวมภาษีมูลค่าเพิ่มและค่าใช้จ่ายอื่นทั้งปวงแล้ว
      </p>
      <div style="margin-top:26px;text-align:center;font-size:15pt;">
        ประกาศ ณ วันที่ ${esc(docDate)}<br/><br/>
        (${esc(directorName)})<br/>
        ผู้อำนวยการ${esc(schoolName)}
      </div>
      `,
      [
        makeDocxPara('รายงานขอซื้อขอจ้าง และประกาศผู้ชนะการเสนอราคา', {
          bold: true,
          size: TITLE_SIZE_HP,
          align: AlignmentType.CENTER,
        }),
        makeDocxPara(
          `ผู้ชนะการเสนอราคา: ${fmtThai(procurement.vendorName, useThai)} (${fmtThai(procurement.vendorTaxId || '-', useThai)}) วงเงิน ${formatThaiMoney(procurement.totalAmount, useThai)} บาท (${thaiBahtText(procurement.totalAmount)})`,
          { indentTwips: 720 }
        ),
        makeDocxPara(`ผู้ตรวจรับพัสดุ: ${procurement.committeeJson.inspectorChair || 'นางสาวอนุสรา อนันต์'}`),
      ]
    );
  }

  // ส่วนที่ 3: ใบสั่งซื้อ (PO) ตามเทมเพลต สพฐ. 100% + แนบท้ายหากรายการเยอะ
  if (mode === 'FULL_EGP_BUNDLE' || mode === 'PO_OBEC_TEMPLATE') {
    const poTpl = db.poTemplates?.[0];
    const poLines = buildPoBodyParagraphs(db, procurement, poTpl, useThai);
    const poBodyTextHtml = poLines
      .filter((l) => !l.includes('ตารางรายละเอียดรายการพัสดุ'))
      .map((l) => `<p style="margin:3px 0;">${esc(l)}</p>`)
      .join('');

    let poRunningOffset = 0;
    itemChunks.forEach((chunk, cIdx) => {
      const isLastChunk = cIdx === itemChunks.length - 1;
      const isCont = cIdx > 0;
      const title = isCont
        ? `รายละเอียดแนบท้ายใบสั่งซื้อเลขที่ ${fmtThai(procurement.poNumber, useThai)} (ต่อ แผ่นที่ ${fmtThai(cIdx + 1, useThai)})`
        : `ใบสั่งซื้อ (วิธีเฉพาะเจาะจง — แบบมาตรฐาน สพฐ.) เลขที่ ${fmtThai(procurement.poNumber, useThai)}`;
      const { html: poTableHtml, docxTable: poDocxTable } = buildItemsTableHtmlAndDocx(
        chunk,
        useThai,
        poRunningOffset,
        isLastChunk,
        procurement.totalAmount,
        true
      );
      poRunningOffset += chunk.length;

      pushPage(
        isCont ? 'PO_OBEC_CONT' : 'PO_OBEC_PAGE',
        title,
        `
        <h2 class="doc-heading">${esc(title)}</h2>
        ${!isCont ? `<div style="font-size:14.5pt;margin-bottom:8px;">${poBodyTextHtml}</div>` : `<p style="font-style:italic;">ตารางรายการสินค้าแนบท้ายใบสั่งซื้อ (ต่อจากแผ่นที่ ๑)</p>`}
        ${poTableHtml}
        ${
          isLastChunk
            ? `
          <div style="margin-top:22px;display:flex;justify-content:space-between;font-size:14.5pt;">
            <div style="text-align:center;width:48%;">
              ลงชื่อ........................................ผู้สั่งซื้อ<br/>
              (${esc(directorName)})<br/>
              ผู้อำนวยการ${esc(schoolName)} · วันที่ ${esc(poDate)}
            </div>
            <div style="text-align:center;width:48%;">
              ลงชื่อ........................................ผู้รับใบสั่งซื้อ<br/>
              (${esc(fmtThai(procurement.vendorName, useThai))})<br/>
              วันที่ ${esc(poDate)}
            </div>
          </div>
          `
            : ''
        }
        `,
        [
          makeDocxPara(title, { bold: true, size: TITLE_SIZE_HP, align: AlignmentType.CENTER }),
          ...(!isCont ? poLines.map((l) => makeDocxPara(l, { spacingAfter: 40 })) : []),
          poDocxTable,
          ...(isLastChunk
            ? [
                makeDocxPara(
                  `ลงชื่อ........................................ผู้สั่งซื้อ (${directorName})    |    ผู้รับใบสั่งซื้อ (${fmtThai(procurement.vendorName, useThai)})`,
                  { align: AlignmentType.CENTER, spacingAfter: 80 }
                ),
              ]
            : []),
        ],
        isCont
      );
    });
  }

  // ใบตรวจรับและเช็กลิสต์ส่งเบิก (หน้าใหม่เสมอ)
  if (mode === 'FULL_EGP_BUNDLE') {
    const inspectDate = fmtThai(procurement.inspectDateTh || docDate, useThai);
    const isEgpRequired = procurement.totalAmount >= 5000;
    const inspectHeading = 'ใบตรวจรับการจัดซื้อ และรายการเอกสารส่งเบิก (e-GP)';
    pushPage(
      'INSPECTION_AND_CHECKLIST',
      inspectHeading,
      `
      <h2 class="doc-heading">ใบตรวจรับการจัดซื้อจัดจ้าง (วิธีเฉพาะเจาะจง)</h2>
      <p style="text-indent:36px;">
        ตามใบสั่งซื้อเลขที่ <strong>${esc(fmtThai(procurement.poNumber, useThai))}</strong> เลขที่โครงการ e-GP <strong>${esc(fmtThai(procurement.egpProjectNo || '-', useThai))}</strong> เลขคุมตรวจรับ <strong>${esc(fmtThai(procurement.egpInspectControlNo || '-', useThai))}</strong> ${esc(schoolName)} ได้ตรวจรับพัสดุรายการ <strong>${esc(fmtThai(procurement.title, useThai))}</strong> จาก <strong>${esc(fmtThai(procurement.vendorName, useThai))}</strong> จำนวน ${fmtThai(items.length, useThai)} รายการ เป็นจำนวนเงิน <strong>${formatThaiMoney(procurement.totalAmount, useThai)}</strong> บาท (${esc(thaiBahtText(procurement.totalAmount))}) ณ วันที่ ${esc(inspectDate)} ถูกต้องครบถ้วนตามสัญญาเรียบร้อยแล้ว
      </p>
      <div style="margin:18px 0;display:flex;justify-content:space-between;font-size:14.5pt;">
        <div style="text-align:center;width:48%;">ลงชื่อ........................................ผู้ตรวจรับพัสดุ<br/>(${esc(procurement.committeeJson.inspectorChair || 'นางสาวอนุสรา อนันต์')})</div>
        <div style="text-align:center;width:48%;">ลงชื่อ........................................หัวหน้าเจ้าหน้าที่<br/>(${esc(db.settings.creatorName)})</div>
      </div>
      <div style="padding:10px 12px;border:1px solid #0f172a;background:#f8fafc;font-size:13.5pt;">
        <strong>เงื่อนไขการส่งเบิกเงิน:</strong> ${
          isEgpRequired
            ? 'ตั้งแต่ ๕,๐๐๐ บาทขึ้นไป: เอกสารใบสั่งซื้อและใบตรวจรับสำหรับส่งเบิกให้ใช้ชุดที่พิมพ์จากระบบ e-GP เป็นหลักฐานประกอบ'
            : 'ต่ำกว่า ๕,๐๐๐ บาท: สามารถใช้ชุดเอกสารของสถานศึกษาประกอบการเบิกจ่ายได้'
        }
      </div>
      `,
      [
        makeDocxPara(inspectHeading, { bold: true, size: TITLE_SIZE_HP, align: AlignmentType.CENTER }),
        makeDocxPara(
          `ใบสั่งซื้อเลขที่ ${fmtThai(procurement.poNumber, useThai)} | โครงการ e-GP: ${fmtThai(procurement.egpProjectNo || '-', useThai)} | เลขคุมตรวจรับ: ${fmtThai(procurement.egpInspectControlNo || '-', useThai)}`,
          { bold: true }
        ),
        makeDocxPara(
          `ผู้ตรวจรับ (${procurement.committeeJson.inspectorChair || 'นางสาวอนุสรา อนันต์'}) ได้ตรวจรับ ${fmtThai(procurement.title, useThai)} วงเงิน ${formatThaiMoney(procurement.totalAmount, useThai)} บาท (${thaiBahtText(procurement.totalAmount)}) วันที่ ${inspectDate} ถูกต้องครบถ้วน`,
          { indentTwips: 720 }
        ),
      ]
    );
  }

  return pages;
}

export function renderProcurementA4DocumentHtml(
  db: PlatformDatabase,
  procurement: ProcurementEntity,
  options: {
    mode?: ProcurementDocMode;
    useThaiNumerals?: boolean;
    itemsPerFirstPage?: number;
  } = {}
): { pages: A4PageSection[]; fullHtml: string } {
  const pages = buildProcurementA4Pages(db, procurement, options);
  const pagesMarkup = pages
    .map(
      (p) => `
      <section class="a4-sheet" data-page="${p.pageNumber}" data-section="${esc(p.sectionCode)}">
        ${p.html}
      </section>
    `
    )
    .join('\n');

  const fullHtml = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>KRUPOCK.COM — ${esc(procurement.title)}</title>
  <style>
    @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
    @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
    @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
    @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
    @font-face { font-family: "TH SarabunIT๙"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
    @font-face { font-family: "TH SarabunIT๙"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
    @page { size: A4 portrait; margin: 18mm 18mm 18mm 22mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'TH Sarabun New', 'TH SarabunPSK', 'TH SarabunIT๙', sans-serif;
      font-size: 16pt;
      line-height: 1.45;
      color: #000;
      margin: 0;
      padding: 0;
      background: #e2e8f0;
    }
    .a4-sheet {
      width: 210mm;
      min-height: 297mm;
      margin: 14px auto;
      padding: 18mm 18mm 18mm 22mm;
      background: #fff;
      box-shadow: 0 8px 28px rgba(15,23,42,0.12);
      page-break-after: always;
      break-after: page;
    }
    .a4-sheet:last-child { page-break-after: auto; break-after: auto; }
    .ref-strip {
      display: flex;
      justify-content: space-between;
      font-size: 11.5pt;
      border-bottom: 1px solid #94a3b8;
      padding-bottom: 4px;
      margin-bottom: 10px;
      color: #334155;
    }
    .doc-heading {
      font-size: 18pt;
      font-weight: 700;
      text-align: center;
      margin: 6px 0 10px 0;
    }
    .obec-table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0;
      font-size: 14pt;
    }
    .obec-table th, .obec-table td {
      border: 1px solid #000;
      padding: 4px 6px;
      vertical-align: top;
    }
    .obec-table th { background: #f8fafc; font-weight: 700; }
    p { margin: 4px 0; }
    @media print {
      body { background: #fff; }
      .a4-sheet {
        width: auto;
        min-height: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>${pagesMarkup}</body>
</html>`;

  return { pages, fullHtml };
}

export async function generateProcurementDocxBuffer(
  db: PlatformDatabase,
  procurement: ProcurementEntity,
  options: {
    mode?: ProcurementDocMode;
    useThaiNumerals?: boolean;
    itemsPerFirstPage?: number;
  } = {}
): Promise<Buffer> {
  const pages = buildProcurementA4Pages(db, procurement, options);
  const children: Array<Paragraph | Table> = [];
  pages.forEach((p, idx) => {
    p.docxParagraphs.forEach((el, elIdx) => {
      if (idx > 0 && elIdx === 0 && !(el instanceof Paragraph)) {
        children.push(makeDocxPara(p.title, { bold: true, size: BODY_SIZE_HP, pageBreakBefore: true }));
      }
      children.push(el);
    });
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 1134, right: 1020, bottom: 1020, left: 1247 }, // ~2cm / 2.2cm
          },
        },
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
