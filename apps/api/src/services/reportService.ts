import ExcelJS from 'exceljs';
import QRCode from 'qrcode';
import type { PlatformDatabase } from '../types/storeTypes.js';

export type ReportTemplateCode =
  | 'OBEC_MEMO'
  | 'PP5_SUMMARY'
  | 'ASSET_REGISTER'
  | 'PROJECT_EVAL_3STD';

const GARUDA_SVG_15MM = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 110" width="56" height="52" style="display:inline-block;vertical-align:middle;">
  <g fill="none" stroke="#111827" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
    <path d="M60 12 L68 24 L60 32 L52 24 Z" fill="#f8fafc"/>
    <path d="M52 28 C34 20, 16 28, 12 48 C22 46, 34 48, 44 56"/>
    <path d="M68 28 C86 20, 104 28, 108 48 C98 46, 86 48, 76 56"/>
    <path d="M16 40 C26 38, 36 42, 46 50"/>
    <path d="M104 40 C94 38, 84 42, 74 50"/>
    <path d="M46 34 C46 54, 48 68, 60 88 C72 68, 74 54, 74 34"/>
    <path d="M44 68 L34 86 L46 80"/>
    <path d="M76 68 L86 86 L74 80"/>
    <path d="M54 88 L50 100 M60 88 L60 102 M66 88 L70 100"/>
  </g>
</svg>
`;

export function toThaiNumerals(val: string | number): string {
  const th = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
  return String(val).replace(/[0-9]/g, (d) => th[Number(d)]);
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function generateObecReportHtml(
  db: PlatformDatabase,
  options: {
    templateCode: ReportTemplateCode;
    numeralStyle?: 'thai' | 'arabic';
    includeGaruda?: boolean;
  }
): Promise<string> {
  const useThai = options.numeralStyle === 'thai';
  const fmt = (v: string | number) => (useThai ? toThaiNumerals(v) : String(v));
  const fmtMoney = (n: number) =>
    fmt(n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  const directorDisplay = db.settings.directorName.trim()
    ? db.settings.directorName.trim()
    : '......................................................';

  const qrDataUrl = await QRCode.toDataURL(
    `KRUPOCK.COM|OBEC|${options.templateCode}|${db.settings.schoolCode}|${new Date().toISOString().slice(0, 10)}`,
    { width: 84, margin: 1 }
  );

  const signatureBlock = `
    <table style="width:100%;border:none;margin-top:26px;font-size:14pt;">
      <tr>
        <td style="width:50%;border:none;text-align:center;vertical-align:top;padding:6px;">
          ลงชื่อ......................................................<br/>
          (${escapeHtml(db.settings.creatorName)})<br/>
          ครู วิทยฐานะครูชำนาญการ / ผู้จัดทำ
        </td>
        <td style="width:50%;border:none;text-align:center;vertical-align:top;padding:6px;">
          ลงชื่อ......................................................<br/>
          (${escapeHtml(directorDisplay)})<br/>
          ${escapeHtml(db.settings.directorTitle)}
        </td>
      </tr>
    </table>
    <div style="margin-top:16px;padding-top:8px;border-top:1px dashed #94a3b8;display:flex;justify-content:space-between;align-items:center;font-size:10.5pt;color:#475569;">
      <span>รับรองเอกสารโดยแพลตฟอร์ม KRUPOCK.COM • ${escapeHtml(db.settings.schoolName)} (${escapeHtml(db.settings.affiliation)})</span>
      <img src="${qrDataUrl}" alt="Verification QR" style="width:54px;height:54px;" />
    </div>
  `;

  let innerBody = '';

  if (options.templateCode === 'OBEC_MEMO') {
    const latestProc = db.procurements[1] || db.procurements[0];
    innerBody = `
      <div style="display:flex;align-items:flex-end;gap:16px;margin-bottom:8px;">
        ${options.includeGaruda !== false ? `<div>${GARUDA_SVG_15MM}</div>` : ''}
        <div style="font-size:22pt;font-weight:700;flex:1;text-align:center;padding-right:48px;">บันทึกข้อความ</div>
      </div>
      <div style="font-size:14.5pt;line-height:1.45;">
        <strong>ส่วนราชการ</strong> ${escapeHtml(db.settings.schoolName)} (${escapeHtml(db.settings.affiliation)})<br/>
        <strong>ที่</strong> ${escapeHtml(fmt(latestProc?.memoSeries || '23-26/2570'))} &nbsp;&nbsp;&nbsp;&nbsp; <strong>วันที่</strong> ${escapeHtml(fmt('26 พฤศจิกายน 2569'))}<br/>
        <strong>เรื่อง</strong> ขออนุมัติดำเนินการจัดซื้อจัดจ้างและขอความเห็นชอบโครงการ ${escapeHtml(latestProc?.title || '')}
      </div>
      <hr style="border:none;border-top:1.5px solid #000;margin:8px 0 12px 0;" />
      <p style="margin:0 0 8px 0;"><strong>เรียน</strong> ${escapeHtml(db.settings.directorTitle)}</p>
      <p style="text-indent:28px;margin:0 0 10px 0;">
        ด้วย ${escapeHtml(db.settings.schoolName)} มีความประสงค์ขออนุมัติจัดซื้อจัดจ้างตามแผนปฏิบัติการ ประจำปีงบประมาณ ${escapeHtml(fmt(db.settings.fiscalYear))} รายการ <strong>${escapeHtml(latestProc?.title || '')}</strong> วงเงิน <strong>${fmtMoney(latestProc?.totalAmount || 0)}</strong> บาท เชื่อมโยงระบบ e-GP เลขที่โครงการ <strong>${escapeHtml(fmt(latestProc?.egpProjectNo || '-'))}</strong> แฟ้มเล่มที่ ${escapeHtml(fmt(latestProc?.bookVolume || '01/2570'))} หน้า ${escapeHtml(fmt(latestProc?.pageRange || '11-20'))}
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13pt;margin:10px 0;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="border:1px solid #000;padding:5px;">รายการ</th>
            <th style="border:1px solid #000;padding:5px;text-align:center;">จำนวน</th>
            <th style="border:1px solid #000;padding:5px;text-align:right;">จำนวนเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${(latestProc?.itemsJson || [])
            .map(
              (it) => `<tr>
              <td style="border:1px solid #000;padding:5px;">${escapeHtml(it.itemName)}</td>
              <td style="border:1px solid #000;padding:5px;text-align:center;">${escapeHtml(fmt(it.qty))} ${escapeHtml(it.unit)}</td>
              <td style="border:1px solid #000;padding:5px;text-align:right;">${fmtMoney(it.qty * it.unitPrice)}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
      ${signatureBlock}
    `;
  } else if (options.templateCode === 'PP5_SUMMARY') {
    const course = db.courses[0];
    const rows = db.students
      .map((st, idx) => {
        const sc = db.gradebookScores.find((g) => g.studentId === st.id);
        return `
          <tr>
            <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(fmt(idx + 1))}</td>
            <td style="border:1px solid #000;padding:4px;">${escapeHtml(st.studentCode)}</td>
            <td style="border:1px solid #000;padding:4px;">${escapeHtml(`${st.prefix}${st.firstName} ${st.lastName}`)}</td>
            <td style="border:1px solid #000;padding:4px;text-align:right;">${escapeHtml(fmt(sc?.formativeTotal ?? 0))}</td>
            <td style="border:1px solid #000;padding:4px;text-align:right;">${escapeHtml(fmt((sc?.midtermScore ?? 0) + (sc?.finalScore ?? 0)))}</td>
            <td style="border:1px solid #000;padding:4px;text-align:right;font-weight:700;">${escapeHtml(fmt(sc?.totalScore ?? 0))}</td>
            <td style="border:1px solid #000;padding:4px;text-align:center;font-weight:700;">${escapeHtml(fmt(sc?.grade ?? '-'))}</td>
          </tr>
        `;
      })
      .join('');

    innerBody = `
      <div style="text-align:center;margin-bottom:10px;">
        <div style="font-size:17pt;font-weight:700;">แบบสรุปผลสัมฤทธิ์ทางการเรียนรายวิชา (ปพ.๕)</div>
        <div style="font-size:14pt;">${escapeHtml(db.settings.schoolName)} • ภาคเรียนที่ ${escapeHtml(fmt(db.settings.semester))} ปีการศึกษา ${escapeHtml(fmt(db.settings.academicYear))}</div>
        <div style="font-size:13pt;">รายวิชา ${escapeHtml(course?.subjectCode || '')} ${escapeHtml(course?.subjectName || '')}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13pt;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="border:1px solid #000;padding:5px;">เลขที่</th>
            <th style="border:1px solid #000;padding:5px;">รหัสนักเรียน</th>
            <th style="border:1px solid #000;padding:5px;text-align:left;">ชื่อ - สกุล</th>
            <th style="border:1px solid #000;padding:5px;text-align:right;">ระหว่างเรียน</th>
            <th style="border:1px solid #000;padding:5px;text-align:right;">กลาง/ปลายภาค</th>
            <th style="border:1px solid #000;padding:5px;text-align:right;">รวม</th>
            <th style="border:1px solid #000;padding:5px;text-align:center;">ระดับผลการเรียน</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      ${signatureBlock}
    `;
  } else if (options.templateCode === 'ASSET_REGISTER') {
    const totalVal = db.assets.reduce((s, a) => s + a.totalValue, 0);
    const rows = db.assets
      .map(
        (a, idx) => `
      <tr>
        <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(fmt(idx + 1))}</td>
        <td style="border:1px solid #000;padding:4px;font-family:monospace;">${escapeHtml(fmt(a.assetCode))}</td>
        <td style="border:1px solid #000;padding:4px;">${escapeHtml(a.name)}</td>
        <td style="border:1px solid #000;padding:4px;">${escapeHtml(a.location)}</td>
        <td style="border:1px solid #000;padding:4px;">${escapeHtml(a.custodianName)}</td>
        <td style="border:1px solid #000;padding:4px;text-align:right;">${fmtMoney(a.totalValue)}</td>
      </tr>`
      )
      .join('');

    innerBody = `
      <div style="text-align:center;margin-bottom:10px;">
        ${options.includeGaruda !== false ? GARUDA_SVG_15MM : ''}
        <div style="font-size:17pt;font-weight:700;">ทะเบียนคุมทรัพย์สินและรายงานตรวจนับพัสดุประจำปี (รหัส หค.)</div>
        <div style="font-size:13.5pt;">${escapeHtml(db.settings.schoolName)} • ปีงบประมาณ ${escapeHtml(fmt(db.settings.fiscalYear))}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12.5pt;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="border:1px solid #000;padding:5px;">ที่</th>
            <th style="border:1px solid #000;padding:5px;text-align:left;">รหัสครุภัณฑ์</th>
            <th style="border:1px solid #000;padding:5px;text-align:left;">รายการ</th>
            <th style="border:1px solid #000;padding:5px;text-align:left;">สถานที่ตั้ง</th>
            <th style="border:1px solid #000;padding:5px;text-align:left;">ผู้รับผิดชอบ</th>
            <th style="border:1px solid #000;padding:5px;text-align:right;">มูลค่า (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr style="background:#f8fafc;font-weight:700;">
            <td colspan="5" style="border:1px solid #000;padding:5px;text-align:right;">รวมมูลค่าทั้งสิ้น</td>
            <td style="border:1px solid #000;padding:5px;text-align:right;">${fmtMoney(totalVal)}</td>
          </tr>
        </tbody>
      </table>
      ${signatureBlock}
    `;
  } else {
    // PROJECT_EVAL_3STD
    const taskRows = db.generalTasks
      .filter((t) => t.pillarTag !== 'CUSTOM_PAGE')
      .map(
        (t, i) => `
      <tr>
        <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(fmt(i + 1))}</td>
        <td style="border:1px solid #000;padding:4px;">${escapeHtml(t.pillarTag)}</td>
        <td style="border:1px solid #000;padding:4px;"><strong>${escapeHtml(t.title)}</strong><br/><span style="font-size:11pt;">${escapeHtml(t.description)}</span></td>
        <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(t.obecStandard)}</td>
        <td style="border:1px solid #000;padding:4px;text-align:right;">${fmtMoney(t.spentAmount)} / ${fmtMoney(t.budgetAmount)}</td>
      </tr>`
      )
      .join('');

    const innoRows = db.innovations
      .map(
        (inno, i) => `
      <tr>
        <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(fmt(i + 1))}</td>
        <td style="border:1px solid #000;padding:4px;">${escapeHtml(inno.code)}</td>
        <td style="border:1px solid #000;padding:4px;">${escapeHtml(inno.title)}</td>
        <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(fmt(inno.pdcaProgress))}%</td>
      </tr>`
      )
      .join('');

    innerBody = `
      <div style="text-align:center;margin-bottom:10px;">
        ${options.includeGaruda !== false ? GARUDA_SVG_15MM : ''}
        <div style="font-size:17pt;font-weight:700;">รายงานผลการดำเนินงานโครงการและนวัตกรรมตามมาตรฐานการศึกษา ๓ ด้าน</div>
        <div style="font-size:13.5pt;">${escapeHtml(db.settings.schoolName)} • ระบบ KRUPOCK.COM (รวม น้องลิ้นจี่ & Sony TFP)</div>
      </div>
      <div style="font-size:14pt;font-weight:700;margin:8px 0 4px 0;">๑. ผลการดำเนินงานโครงการสถานศึกษา &amp; งาน Sony TFP</div>
      <table style="width:100%;border-collapse:collapse;font-size:12.5pt;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="border:1px solid #000;padding:5px;">ที่</th>
            <th style="border:1px solid #000;padding:5px;">ประเภท</th>
            <th style="border:1px solid #000;padding:5px;text-align:left;">ชื่อโครงการ / งาน</th>
            <th style="border:1px solid #000;padding:5px;">มาตรฐาน</th>
            <th style="border:1px solid #000;padding:5px;text-align:right;">ใช้จ่าย / งบประมาณ</th>
          </tr>
        </thead>
        <tbody>${taskRows}</tbody>
      </table>
      <div style="font-size:14pt;font-weight:700;margin:14px 0 4px 0;">๒. นวัตกรรมสถานศึกษา (รวมโปรเจกต์ "น้องลิ้นจี่")</div>
      <table style="width:100%;border-collapse:collapse;font-size:12.5pt;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="border:1px solid #000;padding:5px;">ที่</th>
            <th style="border:1px solid #000;padding:5px;">รหัส</th>
            <th style="border:1px solid #000;padding:5px;text-align:left;">ชื่อนวัตกรรม / โครงงาน</th>
            <th style="border:1px solid #000;padding:5px;">ความก้าวหน้า PDCA</th>
          </tr>
        </thead>
        <tbody>${innoRows}</tbody>
      </table>
      ${signatureBlock}
    `;
  }

  return `<!DOCTYPE html>
<html lang="th">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(options.templateCode)} — KRUPOCK.COM</title>
    <style>
      @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
      @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
      @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
      @font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
      @page { size: A4 portrait; margin: 2.5cm 2cm 2cm 3cm; }
      body { font-family: 'TH Sarabun New', 'TH SarabunPSK', sans-serif; font-size: 16pt; line-height: 1.5; color: #000; margin: 0; padding: 24px; background: #fff; }
      @media print { body { padding: 0; } }
    </style>
  </head>
  <body>
    <div style="max-width:210mm;margin:0 auto;">
      ${innerBody}
    </div>
  </body>
</html>`;
}

export async function generateObecExcelBuffer(
  db: PlatformDatabase,
  templateCode: ReportTemplateCode
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = `${db.settings.creatorName} (${db.settings.brandName})`;
  wb.created = new Date();

  const sheet = wb.addWorksheet(templateCode);
  sheet.addRow([`${db.settings.brandName} — ${db.settings.schoolName} (${db.settings.affiliation})`]);
  sheet.addRow([`จัดทำโดย: ${db.settings.creatorName}`, `รายงาน: ${templateCode}`]);
  sheet.addRow([]);

  if (templateCode === 'PP5_SUMMARY') {
    sheet.addRow(['เลขที่', 'รหัสนักเรียน', 'ชื่อ - สกุล', 'คะแนนระหว่างเรียน', 'กลาง/ปลายภาค', 'รวม', 'เกรด']);
    db.students.forEach((st, idx) => {
      const sc = db.gradebookScores.find((g) => g.studentId === st.id);
      sheet.addRow([
        idx + 1,
        st.studentCode,
        `${st.prefix}${st.firstName} ${st.lastName}`,
        sc?.formativeTotal ?? 0,
        (sc?.midtermScore ?? 0) + (sc?.finalScore ?? 0),
        sc?.totalScore ?? 0,
        sc?.grade ?? '-',
      ]);
    });
  } else if (templateCode === 'ASSET_REGISTER') {
    sheet.addRow(['รหัสครุภัณฑ์', 'ชื่อรายการ', 'หมวดหมู่', 'สถานที่ตั้ง', 'ผู้รับผิดชอบ', 'มูลค่า (บาท)', 'สภาพ']);
    db.assets.forEach((a) => {
      sheet.addRow([a.assetCode, a.name, a.category, a.location, a.custodianName, a.totalValue, a.conditionStatus]);
    });
  } else if (templateCode === 'OBEC_MEMO') {
    sheet.addRow(['เลข PO', 'บันทึกข้อความ', 'รายการจัดซื้อ', 'ผู้ขาย', 'วงเงิน (บาท)', 'e-GP', 'สถานะ']);
    db.procurements.forEach((p) => {
      sheet.addRow([p.poNumber, p.memoSeries, p.title, p.vendorName, p.totalAmount, p.egpProjectNo, p.workflowStatus]);
    });
  } else {
    sheet.addRow(['รหัส', 'ประเภท', 'ชื่อโครงการ / งาน', 'มาตรฐาน สพฐ.', 'งบประมาณ', 'ใช้จ่ายจริง', 'สถานะ']);
    db.generalTasks
      .filter((t) => t.pillarTag !== 'CUSTOM_PAGE')
      .forEach((t) => {
        sheet.addRow([t.code, t.pillarTag, t.title, t.obecStandard, t.budgetAmount, t.spentAmount, t.kanbanStatus]);
      });
  }

  sheet.columns.forEach((col) => {
    col.width = 22;
  });

  const arrayBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}
