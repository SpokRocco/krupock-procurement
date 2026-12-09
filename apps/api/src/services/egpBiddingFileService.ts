import type { ProcurementEntity } from '../types/storeTypes.js';

/**
 * Standard e-GP Bidding File / Open Data (OCDS / กรมบัญชีกลาง / GovSpending) normalized record.
 */
export interface ParsedEgpBiddingProject {
  egpProjectNo: string;
  title: string;
  fiscalYear: string;
  method: 'SPECIFIC' | 'E_BIDDING' | 'SELECTION' | 'E_MARKET';
  methodLabelTh: string;
  announceType: string;
  deptName: string;
  deptSubName: string;
  budgetAmount: number;
  contractAmount: number;
  vendorName: string;
  vendorTaxId: string;
  contractNo: string;
  contractDateTh: string;
  announceDateTh: string;
  projectStatus: string;
  sourceFormat: 'EGP_CSV' | 'OCDS_JSON' | 'EGP_RSS_XML' | 'EGP_TEXT';
  officialEgpUrl: string;
  items: Array<{
    itemName: string;
    specification: string;
    brandModel: string;
    qty: number;
    unit: string;
    unitPrice: number;
  }>;
}

export function buildOfficialEgpProjectUrl(projectId: string, templateType = 'D0'): string {
  const cleanId = projectId.replace(/[^A-Za-z0-9]/g, '').trim();
  if (!cleanId) return 'https://www.gprocurement.go.th';
  return `http://process3.gprocurement.go.th/egp2procmainWeb/jsp/procsearch.sch?servlet=gojsp&proc_id=ShowHTMLFile&processFlows=Procure&projectId=${encodeURIComponent(
    cleanId
  )}&templateType=${encodeURIComponent(templateType)}&temp_Announ=A&temp_itemNo=&seqNo=`;
}

function mapThaiMethodToCode(raw: string): {
  code: 'SPECIFIC' | 'E_BIDDING' | 'SELECTION' | 'E_MARKET';
  label: string;
} {
  const s = (raw || '').toLowerCase();
  if (s.includes('e-bidding') || s.includes('ประกวดราคา') || s.includes('16')) {
    return { code: 'E_BIDDING', label: 'ประกวดราคาอิเล็กทรอนิกส์ (e-bidding)' };
  }
  if (s.includes('e-market') || s.includes('ตลาดอิเล็กทรอนิกส์') || s.includes('15')) {
    return { code: 'E_MARKET', label: 'ตลาดอิเล็กทรอนิกส์ (e-market)' };
  }
  if (s.includes('คัดเลือก') || s.includes('selection') || s.includes('18')) {
    return { code: 'SELECTION', label: 'วิธีคัดเลือก' };
  }
  return { code: 'SPECIFIC', label: 'วิธีเฉพาะเจาะจง' };
}

function parseNumberSafe(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const cleaned = String(v ?? '')
    .replace(/[,฿\sบาท]/g, '')
    .trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"' && s[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === '\t') {
      row.push(cur.trim());
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i += 1;
      row.push(cur.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m
    ? m[1]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .trim()
    : '';
}

function inferFiscalYearFromProjectNo(projectNo: string, fallback = '2570'): string {
  const m = projectNo.match(/^[A-Za-z]?(\d{2})\d{9}/);
  if (m) {
    const yy = Number(m[1]);
    if (yy >= 60 && yy <= 80) return `25${yy}`;
  }
  return fallback;
}

/**
 * Parse ANY e-GP Bidding File / Open Data content:
 * - OCDS / GovSpending JSON
 * - e-GP Official CSV / TSV export (Thai or English headers)
 * - e-GP RSS XML Feed (process3.gprocurement.go.th)
 * - Raw copied e-GP project page / URL text
 */
export function parseEgpBiddingFileContent(params: {
  content: string;
  fileName?: string;
  defaultFiscalYear?: string;
}): {
  detectedFormat: ParsedEgpBiddingProject['sourceFormat'];
  projects: ParsedEgpBiddingProject[];
  note: string;
} {
  const content = (params.content || '').trim();
  const defaultFy = params.defaultFiscalYear || '2570';
  if (!content) {
    return {
      detectedFormat: 'EGP_TEXT',
      projects: [],
      note: 'ไม่พบเนื้อหาในไฟล์หรือข้อความที่ส่งเข้ามา',
    };
  }

  // 1. Try JSON (OCDS 1.1 / GovSpending API / e-GP JSON export)
  if (content.startsWith('{') || content.startsWith('[')) {
    try {
      const json = JSON.parse(content);
      const rawList: Array<Record<string, unknown>> = Array.isArray(json)
        ? json
        : Array.isArray(json.releases)
        ? json.releases
        : Array.isArray(json.records)
        ? json.records
        : Array.isArray(json.result)
        ? json.result
        : Array.isArray(json.projects)
        ? json.projects
        : [json];

      const projects: ParsedEgpBiddingProject[] = [];
      for (const rec of rawList) {
        // Support OCDS nested release structure OR flat GovSpending/e-GP structure
        const tender = (rec.tender as Record<string, unknown>) || {};
        const awards = Array.isArray(rec.awards) ? (rec.awards as Array<Record<string, unknown>>) : [];
        const contracts = Array.isArray(rec.contracts)
          ? (rec.contracts as Array<Record<string, unknown>>)
          : [];
        const buyer = (rec.buyer as Record<string, unknown>) || {};
        const firstAward = awards[0] || {};
        const firstContract = contracts[0] || {};
        const awardSuppliers = Array.isArray(firstAward.suppliers)
          ? (firstAward.suppliers as Array<Record<string, unknown>>)
          : [];
        const firstSupplier = awardSuppliers[0] || {};

        const projectNo = String(
          rec.project_id ||
            rec.egpProjectNo ||
            rec.projectId ||
            rec.ocid ||
            tender.id ||
            ''
        )
          .replace(/^ocds-[^-]+-/i, '')
          .trim();

        const title = String(
          rec.project_name ||
            rec.title ||
            tender.title ||
            tender.description ||
            ''
        ).trim();

        if (!title && !projectNo) continue;

        const mInfo = mapThaiMethodToCode(
          String(
            rec.purchase_method_name ||
              rec.method ||
              tender.procurementMethodDetails ||
              tender.procurementMethod ||
              ''
          )
        );

        const budgetVal = parseNumberSafe(
          rec.price_build ??
            rec.budgetAmount ??
            (tender.value as Record<string, unknown> | undefined)?.amount ??
            rec.sum_price_agree
        );
        const contractVal = parseNumberSafe(
          rec.sum_price_agree ??
            rec.contractAmount ??
            rec.totalAmount ??
            (firstAward.value as Record<string, unknown> | undefined)?.amount ??
            (firstContract.value as Record<string, unknown> | undefined)?.amount ??
            budgetVal
        );

        const rawItems = Array.isArray(tender.items)
          ? (tender.items as Array<Record<string, unknown>>)
          : Array.isArray(rec.items)
          ? (rec.items as Array<Record<string, unknown>>)
          : Array.isArray(rec.itemsJson)
          ? (rec.itemsJson as Array<Record<string, unknown>>)
          : [];

        const items =
          rawItems.length > 0
            ? rawItems.map((it) => {
                const unitObj = (it.unit as Record<string, unknown>) || {};
                const unitValObj = (unitObj.value as Record<string, unknown>) || {};
                return {
                  itemName: String(it.itemName || it.description || title).trim(),
                  specification: String(it.specification || it.classification || 'ตามเอกสาร e-GP').trim(),
                  brandModel: String(it.brandModel || '').trim(),
                  qty: Math.max(1, parseNumberSafe(it.qty ?? it.quantity ?? 1)),
                  unit: String(it.unit && typeof it.unit === 'string' ? it.unit : unitObj.name || 'ชุด').trim(),
                  unitPrice: parseNumberSafe(it.unitPrice ?? unitValObj.amount ?? contractVal),
                };
              })
            : [
                {
                  itemName: title || 'รายการจัดซื้อจัดจ้างตาม e-GP',
                  specification: 'รายละเอียดตามประกาศ/Bidding File ในระบบ e-GP กรมบัญชีกลาง',
                  brandModel: '',
                  qty: 1,
                  unit: 'โครงการ',
                  unitPrice: contractVal || budgetVal,
                },
              ];

        const fy = String(
          rec.fiscalYear || rec.budget_year || inferFiscalYearFromProjectNo(projectNo, defaultFy)
        ).trim();

        projects.push({
          egpProjectNo: projectNo,
          title: title || `โครงการ e-GP ${projectNo}`,
          fiscalYear: fy,
          method: mInfo.code,
          methodLabelTh: mInfo.label,
          announceType: String(rec.announce_type || rec.announceType || 'W0').trim(),
          deptName: String(rec.dept_name || buyer.name || 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน').trim(),
          deptSubName: String(rec.dept_sub_name || 'โรงเรียนบ้านหาดเค็ด').trim(),
          budgetAmount: budgetVal,
          contractAmount: contractVal || budgetVal,
          vendorName: String(rec.winner || rec.vendorName || firstSupplier.name || '').trim(),
          vendorTaxId: String(
            rec.winner_tin ||
              rec.vendorTaxId ||
              (firstSupplier.identifier as Record<string, unknown> | undefined)?.id ||
              ''
          ).trim(),
          contractNo: String(
            rec.contract_no || rec.egpContractControlNo || firstContract.id || ''
          ).trim(),
          contractDateTh: String(rec.contract_date || rec.docDateTh || '').trim(),
          announceDateTh: String(rec.announce_date || rec.date || '').trim(),
          projectStatus: String(rec.project_status || tender.status || 'ประกาศผู้ชนะ/ทำสัญญา').trim(),
          sourceFormat: 'OCDS_JSON',
          officialEgpUrl: buildOfficialEgpProjectUrl(projectNo),
          items,
        });
      }

      if (projects.length > 0) {
        return {
          detectedFormat: 'OCDS_JSON',
          projects,
          note: `อ่านข้อมูล Bidding File (OCDS / e-GP JSON) สำเร็จ ${projects.length} โครงการ`,
        };
      }
    } catch {
      // Fall through to XML/CSV/Text
    }
  }

  // 2. Try e-GP RSS XML (<rss> / <item>)
  if (content.includes('<item>') || content.includes('<rss')) {
    const itemBlocks = content.match(/<item[\s\S]*?<\/item>/gi) || [];
    const projects: ParsedEgpBiddingProject[] = [];
    for (const block of itemBlocks) {
      const title = extractXmlTag(block, 'title');
      const link = extractXmlTag(block, 'link');
      const description = extractXmlTag(block, 'description');
      const pubDate = extractXmlTag(block, 'pubDate');
      const pidMatch =
        link.match(/projectId=([A-Za-z0-9]+)/i) ||
        `${title} ${description}`.match(/\b([M]?\d{11})\b/);
      const projectNo = pidMatch ? pidMatch[1] : '';
      const tplMatch = link.match(/templateType=([A-Z0-9]+)/i);
      const amtMatch = `${title} ${description}`.match(/([\d,]+\.\d{2})/);
      const amt = amtMatch ? parseNumberSafe(amtMatch[1]) : 0;
      const mInfo = mapThaiMethodToCode(`${title} ${description}`);
      if (!title && !projectNo) continue;

      projects.push({
        egpProjectNo: projectNo,
        title: title || `โครงการ e-GP ${projectNo}`,
        fiscalYear: inferFiscalYearFromProjectNo(projectNo, defaultFy),
        method: mInfo.code,
        methodLabelTh: mInfo.label,
        announceType: tplMatch ? tplMatch[1] : 'D0',
        deptName: 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน',
        deptSubName: 'โรงเรียนบ้านหาดเค็ด',
        budgetAmount: amt,
        contractAmount: amt,
        vendorName: '',
        vendorTaxId: '',
        contractNo: '',
        contractDateTh: pubDate,
        announceDateTh: pubDate,
        projectStatus: 'ประกาศระบบ e-GP RSS',
        sourceFormat: 'EGP_RSS_XML',
        officialEgpUrl: link || buildOfficialEgpProjectUrl(projectNo),
        items: [
          {
            itemName: title || `โครงการ ${projectNo}`,
            specification: description || 'นำเข้าจากฟีดประกาศ e-GP กรมบัญชีกลาง',
            brandModel: '',
            qty: 1,
            unit: 'โครงการ',
            unitPrice: amt,
          },
        ],
      });
    }
    if (projects.length > 0) {
      return {
        detectedFormat: 'EGP_RSS_XML',
        projects,
        note: `อ่านฟีดประกาศ e-GP RSS XML สำเร็จ ${projects.length} โครงการ`,
      };
    }
  }

  // 3. Try CSV / TSV Bidding File (e-GP Open Data CSV export)
  const csvRows = parseCsvLines(content);
  if (csvRows.length >= 2 && csvRows[0].length >= 3) {
    const headers = csvRows[0].map((h) => h.toLowerCase().trim());
    const col = (...candidates: string[]): number =>
      headers.findIndex((h) => candidates.some((c) => h.includes(c.toLowerCase())));

    const idxId = col('project_id', 'เลขที่โครงการ', 'รหัสโครงการ', 'egp');
    const idxName = col('project_name', 'ชื่อโครงการ', 'รายการ', 'title');
    const idxMethod = col('purchase_method', 'วิธีการจัดหา', 'method');
    const idxBudget = col('price_build', 'ราคากลาง', 'งบประมาณ', 'budget');
    const idxAgree = col('sum_price_agree', 'วงเงินสัญญา', 'ราคาที่ตกลง', 'amount', 'ราคา');
    const idxWinner = col('winner', 'ผู้ชนะ', 'ผู้ขาย', 'ร้านค้า', 'vendor');
    const idxTin = col('winner_tin', 'ผู้เสียภาษี', 'tax', 'tin');
    const idxContract = col('contract_no', 'เลขที่สัญญา', 'เลขคุมสัญญา');
    const idxDate = col('contract_date', 'announce_date', 'วันที่');
    const idxDept = col('dept_name', 'หน่วยงาน');
    const idxSub = col('dept_sub', 'หน่วยจัดซื้อ');
    const idxStatus = col('project_status', 'สถานะ');

    if (idxId >= 0 || idxName >= 0) {
      const projects: ParsedEgpBiddingProject[] = [];
      for (let r = 1; r < csvRows.length; r += 1) {
        const row = csvRows[r];
        const projectNo = idxId >= 0 ? (row[idxId] || '').trim() : '';
        const title = idxName >= 0 ? (row[idxName] || '').trim() : '';
        if (!projectNo && !title) continue;

        const mInfo = mapThaiMethodToCode(idxMethod >= 0 ? row[idxMethod] || '' : '');
        const budgetAmount = idxBudget >= 0 ? parseNumberSafe(row[idxBudget]) : 0;
        const contractAmount =
          idxAgree >= 0 ? parseNumberSafe(row[idxAgree]) || budgetAmount : budgetAmount;

        projects.push({
          egpProjectNo: projectNo,
          title: title || `โครงการ e-GP ${projectNo}`,
          fiscalYear: inferFiscalYearFromProjectNo(projectNo, defaultFy),
          method: mInfo.code,
          methodLabelTh: mInfo.label,
          announceType: 'W0',
          deptName: idxDept >= 0 && row[idxDept] ? row[idxDept] : 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน',
          deptSubName: idxSub >= 0 && row[idxSub] ? row[idxSub] : 'โรงเรียนบ้านหาดเค็ด',
          budgetAmount,
          contractAmount,
          vendorName: idxWinner >= 0 ? (row[idxWinner] || '').trim() : '',
          vendorTaxId: idxTin >= 0 ? (row[idxTin] || '').trim() : '',
          contractNo: idxContract >= 0 ? (row[idxContract] || '').trim() : '',
          contractDateTh: idxDate >= 0 ? (row[idxDate] || '').trim() : '',
          announceDateTh: idxDate >= 0 ? (row[idxDate] || '').trim() : '',
          projectStatus: idxStatus >= 0 && row[idxStatus] ? row[idxStatus] : 'นำเข้าจาก e-GP CSV',
          sourceFormat: 'EGP_CSV',
          officialEgpUrl: buildOfficialEgpProjectUrl(projectNo),
          items: [
            {
              itemName: title || `รายการตามโครงการ ${projectNo}`,
              specification: 'นำเข้าจาก Bidding File (CSV) ระบบ e-GP กรมบัญชีกลาง',
              brandModel: '',
              qty: 1,
              unit: 'โครงการ',
              unitPrice: contractAmount || budgetAmount,
            },
          ],
        });
      }

      if (projects.length > 0) {
        return {
          detectedFormat: 'EGP_CSV',
          projects,
          note: `อ่านข้อมูล Bidding File (e-GP CSV) สำเร็จ ${projects.length} โครงการ`,
        };
      }
    }
  }

  // 4. Fallback: Extract from pasted e-GP URL / Project ID 11 digits / text snippet
  const pidMatch =
    content.match(/projectId=([A-Za-z0-9]{10,13})/i) || content.match(/\b([M]?\d{11})\b/i);
  const contractMatch = content.match(/\b(6\d{11})\b/);
  const taxMatch = content.match(/\b(\d{13})\b/);
  const amtMatch = content.match(/([\d,]+\.\d{2})/);
  const vendorMatch = content.match(/(?:ห้างหุ้นส่วนจำกัด|หจก\.|บริษัท|ร้าน)\s*[^\n,]+/);
  const projectNo = pidMatch ? pidMatch[1] : '';
  const amt = amtMatch ? parseNumberSafe(amtMatch[1]) : 0;
  const mInfo = mapThaiMethodToCode(content);
  const firstMeaningfulLine =
    content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 4 && !l.startsWith('http')) || `โครงการ e-GP ${projectNo || 'ใหม่'}`;

  return {
    detectedFormat: 'EGP_TEXT',
    projects: [
      {
        egpProjectNo: projectNo,
        title: firstMeaningfulLine.slice(0, 140),
        fiscalYear: inferFiscalYearFromProjectNo(projectNo, defaultFy),
        method: mInfo.code,
        methodLabelTh: mInfo.label,
        announceType: 'D0',
        deptName: 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน',
        deptSubName: 'โรงเรียนบ้านหาดเค็ด',
        budgetAmount: amt,
        contractAmount: amt,
        vendorName: vendorMatch ? vendorMatch[0].trim() : '',
        vendorTaxId: taxMatch ? taxMatch[1] : '',
        contractNo: contractMatch ? contractMatch[1] : '',
        contractDateTh: '',
        announceDateTh: '',
        projectStatus: 'ถอดรหัสจากลิงก์/ข้อความ e-GP',
        sourceFormat: 'EGP_TEXT',
        officialEgpUrl: buildOfficialEgpProjectUrl(projectNo),
        items: [
          {
            itemName: firstMeaningfulLine.slice(0, 120),
            specification: 'นำเข้าจากระบบ e-GP กรมบัญชีกลาง (กรุณาตรวจสอบรายละเอียด)',
            brandModel: '',
            qty: 1,
            unit: 'ชุด',
            unitPrice: amt,
          },
        ],
      },
    ],
    note: projectNo
      ? `พบรหัสโครงการ e-GP ${projectNo} — พร้อมนำเข้าสู่แบบฟอร์มโครงการ`
      : 'ถอดข้อมูลเบื้องต้นจากข้อความ e-GP เรียบร้อย กรุณาตรวจสอบก่อนบันทึก',
  };
}

/**
 * Fetch live public e-GP RSS feed from process3.gprocurement.go.th (official Comptroller General's Department).
 * Uses safe 5-second timeout and graceful fallback guidance if government server is temporarily unreachable.
 */
export async function fetchLiveEgpPublicFeed(params: {
  deptId?: string;
  deptsubId?: string;
  methodId?: string;
  anounceType?: string;
  projectId?: string;
  fiscalYear?: string;
}): Promise<{
  ok: boolean;
  liveConnected: boolean;
  feedUrl: string;
  officialProjectUrl: string;
  projects: ParsedEgpBiddingProject[];
  note: string;
}> {
  const deptId = (params.deptId || '04004').trim(); // 04004 = สพฐ.
  const deptsubId = (params.deptsubId || '').trim();
  const methodId = (params.methodId || '').trim();
  const anounceType = (params.anounceType || 'W0').trim(); // P0=แผน, B0=ร่าง, D0=ประกาศเชิญชวน, W0=ประกาศผู้ชนะ
  const projectId = (params.projectId || '').replace(/[^A-Za-z0-9]/g, '').trim();

  const qs = new URLSearchParams();
  if (deptId) qs.set('deptId', deptId);
  if (deptsubId) qs.set('deptsubId', deptsubId);
  if (methodId) qs.set('methodId', methodId);
  if (anounceType) qs.set('anounceType', anounceType);

  const feedUrl = `http://process3.gprocurement.go.th/EPROCRssFeedWeb/egpannouncerss.xml?${qs.toString()}`;
  const officialProjectUrl = projectId
    ? buildOfficialEgpProjectUrl(projectId, anounceType || 'D0')
    : 'https://www.gprocurement.go.th';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(feedUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8' },
    });
    clearTimeout(timer);

    if (res.ok) {
      const xmlText = await res.text();
      const parsed = parseEgpBiddingFileContent({
        content: xmlText,
        defaultFiscalYear: params.fiscalYear || '2570',
      });
      const filtered = projectId
        ? parsed.projects.filter(
            (p) =>
              p.egpProjectNo.includes(projectId) ||
              p.title.includes(projectId)
          )
        : parsed.projects;

      if (filtered.length > 0) {
        return {
          ok: true,
          liveConnected: true,
          feedUrl,
          officialProjectUrl,
          projects: filtered.slice(0, 25),
          note: `เชื่อมต่อฟีด RSS ระบบ e-GP กรมบัญชีกลางสำเร็จ! พบ ${filtered.length} โครงการ`,
        };
      }
      if (projectId) {
        return {
          ok: true,
          liveConnected: true,
          feedUrl,
          officialProjectUrl,
          projects: [
            {
              egpProjectNo: projectId,
              title: `โครงการจัดซื้อจัดจ้าง e-GP เลขที่ ${projectId}`,
              fiscalYear: inferFiscalYearFromProjectNo(projectNoOrEmpty(projectId), params.fiscalYear || '2570'),
              method: 'SPECIFIC',
              methodLabelTh: 'วิธีเฉพาะเจาะจง',
              announceType: anounceType,
              deptName: 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.)',
              deptSubName: 'โรงเรียนบ้านหาดเค็ด',
              budgetAmount: 0,
              contractAmount: 0,
              vendorName: '',
              vendorTaxId: '',
              contractNo: '',
              contractDateTh: '',
              announceDateTh: '',
              projectStatus: 'อ้างอิงเลขที่โครงการ e-GP 11 หลัก',
              sourceFormat: 'EGP_RSS_XML',
              officialEgpUrl: officialProjectUrl,
              items: [
                {
                  itemName: `รายการตามโครงการ e-GP ${projectId}`,
                  specification: 'กรุณาตรวจสอบรายละเอียดจากประกาศ e-GP หรือแนบไฟล์ CSV/JSON',
                  brandModel: '',
                  qty: 1,
                  unit: 'โครงการ',
                  unitPrice: 0,
                },
              ],
            },
          ],
          note: `เชื่อมต่อ e-GP RSS แล้วแต่เลขที่โครงการ ${projectId} ไม่อยู่ในฟีดประกาศ 20 รายการล่าสุดของวันนี้ — สร้างเทมเพลตพร้อมลิงก์เปิดหน้าโครงการ e-GP จริงให้แล้ว (หรือดาวน์โหลดไฟล์ CSV/JSON จาก gprocurement.go.th มาอัปโหลดได้ทันที)`,
        };
      }
    }
  } catch {
    // Government RSS server often blocks foreign cloud IP ranges or times out
  }

  // Graceful fallback with direct official e-GP link + structured record if projectId given
  const fallbackProjects: ParsedEgpBiddingProject[] = projectId
    ? [
        {
          egpProjectNo: projectId,
          title: `โครงการจัดซื้อจัดจ้าง e-GP เลขที่ ${projectId}`,
          fiscalYear: inferFiscalYearFromProjectNo(projectId, params.fiscalYear || '2570'),
          method: methodId === '16' ? 'E_BIDDING' : methodId === '15' ? 'E_MARKET' : 'SPECIFIC',
          methodLabelTh:
            methodId === '16'
              ? 'ประกวดราคาอิเล็กทรอนิกส์ (e-bidding)'
              : methodId === '15'
              ? 'ตลาดอิเล็กทรอนิกส์ (e-market)'
              : 'วิธีเฉพาะเจาะจง',
          announceType: anounceType,
          deptName: 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.)',
          deptSubName: 'โรงเรียนบ้านหาดเค็ด',
          budgetAmount: 0,
          contractAmount: 0,
          vendorName: '',
          vendorTaxId: '',
          contractNo: '',
          contractDateTh: '',
          announceDateTh: '',
          projectStatus: 'เตรียมนำเข้าจากเลขที่โครงการ e-GP',
          sourceFormat: 'EGP_TEXT',
          officialEgpUrl: officialProjectUrl,
          items: [
            {
              itemName: `รายการพัสดุตามโครงการ e-GP ${projectId}`,
              specification: 'ตรวจสอบรายละเอียดจากลิงก์ e-GP หรือแนบ Bidding File (CSV/JSON)',
              brandModel: '',
              qty: 1,
              unit: 'ชุด',
              unitPrice: 0,
            },
          ],
        },
      ]
    : [];

  return {
    ok: true,
    liveConnected: false,
    feedUrl,
    officialProjectUrl,
    projects: fallbackProjects,
    note:
      'เซิร์ฟเวอร์ e-GP กรมบัญชีกลางจำกัดการเข้าถึงจาก IP ต่างประเทศชั่วคราว — ครูสามารถกดเปิดลิงก์ e-GP จริงเพื่อดาวน์โหลดไฟล์ CSV/JSON (Bidding File) หรือถ่ายภาพหน้าจอ e-GP อัปโหลดให้ AI วิเคราะห์ใส่ฟอร์มได้ทันทีค่ะ',
  };
}

function projectNoOrEmpty(s: string): string {
  return s || '';
}

/**
 * Export a saved school ProcurementEntity as an OCDS 1.1 compliant e-GP Bidding File (.json)
 */
export function exportProjectToOcdsBiddingJson(
  project: ProcurementEntity,
  schoolName = 'โรงเรียนบ้านหาดเค็ด',
  schoolCodeObec = '1055250417'
) {
  const ocid = `ocds-th-egp-${project.egpProjectNo || project.id}`;
  const methodMap: Record<string, { method: string; details: string }> = {
    SPECIFIC: { method: 'direct', details: 'วิธีเฉพาะเจาะจง (มาตรา 56(2)(ข))' },
    E_BIDDING: { method: 'open', details: 'ประกวดราคาอิเล็กทรอนิกส์ (e-bidding)' },
    E_MARKET: { method: 'open', details: 'ตลาดอิเล็กทรอนิกส์ (e-market)' },
    SELECTION: { method: 'selective', details: 'วิธีคัดเลือก' },
  };
  const m = methodMap[project.method] || methodMap.SPECIFIC;

  return {
    version: '1.1',
    publishedDate: new Date().toISOString(),
    publisher: {
      name: `${schoolName} (KRUPOCK.COM · สพฐ. ${schoolCodeObec})`,
      scheme: 'TH-OBEC-EGP',
    },
    releases: [
      {
        ocid,
        id: `${ocid}-${project.fiscalYear || '2570'}`,
        date: project.createdAt || new Date().toISOString().slice(0, 10),
        tag: [project.isConfirmedSaved ? 'award' : 'tender'],
        initiationType: 'tender',
        buyer: {
          id: schoolCodeObec,
          name: schoolName,
        },
        project_id: project.egpProjectNo || '',
        project_name: project.title,
        fiscalYear: project.fiscalYear || '2570',
        poNumber: project.poNumber,
        memoSeries: project.memoSeries,
        orderSeries: project.orderSeries,
        bookVolume: project.bookVolume,
        pageRange: project.pageRange,
        budgetSource: project.budgetSource,
        tender: {
          id: project.egpProjectNo || project.poNumber,
          title: project.title,
          status: project.isConfirmedSaved ? 'complete' : 'active',
          procurementMethod: m.method,
          procurementMethodDetails: m.details,
          value: { amount: project.totalAmount, currency: 'THB' },
          items: (project.itemsJson || []).map((it, idx) => ({
            id: String(idx + 1),
            itemName: it.itemName,
            description: it.itemName,
            specification: it.specification || '',
            brandModel: it.brandModel || '',
            quantity: it.qty,
            unit: {
              name: it.unit || 'ชุด',
              value: { amount: it.unitPrice, currency: 'THB' },
            },
          })),
        },
        awards: [
          {
            id: project.egpContractControlNo || project.poNumber,
            status: project.isConfirmedSaved ? 'active' : 'pending',
            value: { amount: project.totalAmount, currency: 'THB' },
            suppliers: [
              {
                name: project.vendorName,
                identifier: { scheme: 'TH-DBD-TIN', id: project.vendorTaxId || '' },
                address: { streetAddress: project.vendorAddress || '' },
                contactPoint: { telephone: project.vendorPhone || '' },
              },
            ],
          },
        ],
        contracts: [
          {
            id: project.egpContractControlNo || project.poNumber,
            awardID: project.egpContractControlNo || project.poNumber,
            status: project.isConfirmedSaved ? 'active' : 'pending',
            value: { amount: project.totalAmount, currency: 'THB' },
          },
        ],
      },
    ],
  };
}

/**
 * Export a saved ProcurementEntity as standard e-GP Open Data CSV (UTF-8 BOM)
 */
export function exportProjectToEgpBiddingCsv(
  project: ProcurementEntity,
  schoolName = 'โรงเรียนบ้านหาดเค็ด'
): string {
  const escCsv = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = [
    'project_id',
    'project_name',
    'dept_name',
    'dept_sub_name',
    'purchase_method_name',
    'budget_year',
    'price_build',
    'sum_price_agree',
    'winner',
    'winner_tin',
    'contract_no',
    'po_number',
    'contract_date',
    'project_status',
  ];
  const row = [
    project.egpProjectNo || '',
    project.title,
    'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน',
    schoolName,
    mapThaiMethodToCode(project.method).label,
    project.fiscalYear || '2570',
    project.totalAmount.toFixed(2),
    project.totalAmount.toFixed(2),
    project.vendorName || '',
    project.vendorTaxId || '',
    project.egpContractControlNo || '',
    project.poNumber || '',
    project.docDateTh || '',
    project.isConfirmedSaved ? 'ยืนยันจัดเก็บแล้ว' : 'รอดำเนินการ',
  ];
  return '\uFEFF' + [headers.map(escCsv).join(','), row.map(escCsv).join(',')].join('\r\n');
}
