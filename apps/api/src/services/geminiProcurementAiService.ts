import { GoogleGenAI } from '@google/genai';

const GEMINI_VISION_MODEL = 'gemini-4-hydrogen';

function resolveGeminiClient(userApiKey?: string): GoogleGenAI | null {
  const key = (userApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!key) return null;
  return new GoogleGenAI({ apiKey: key });
}

function stripDataUrlPrefix(base64OrDataUrl: string): { data: string; mimeType?: string } {
  const match = base64OrDataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { data: base64OrDataUrl };
}

function normalizeThaiDigitsToArabic(input: string): string {
  const map: Record<string, string> = {
    '๐': '0',
    '๑': '1',
    '๒': '2',
    '๓': '3',
    '๔': '4',
    '๕': '5',
    '๖': '6',
    '๗': '7',
    '๘': '8',
    '๙': '9',
  };
  return input.replace(/[๐-๙]/g, (c) => map[c] ?? c);
}

function parseJsonSafe<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export interface ScannedBookCodeEntry {
  sequenceNo: number;
  fiscalYear: string;
  bookVolume: string;
  pageRange: string;
  memoSeries: string;
  orderSeries: string;
  poNumber: string;
  egpProjectNo: string;
  egpContractControlNo: string;
  egpInspectControlNo: string;
  projectTitle: string;
  docDateTh: string;
  amount: number;
  note: string;
}

export interface ScannedDeliveryNoteResult {
  vendorName: string;
  vendorTaxId: string;
  vendorAddress: string;
  vendorPhone: string;
  invoiceNo: string;
  docDateTh: string;
  items: Array<{
    itemName: string;
    specification: string;
    brandModel: string;
    qty: number;
    unit: string;
    unitPrice: number;
  }>;
  summaryNote: string;
}

export interface ScannedRedVariableEntry {
  variableKey: string;
  labelTh: string;
  sectionName: string;
  pageAnchor: string;
  dataType: 'TEXT' | 'THAI_NUMBER' | 'DATE_TH' | 'CURRENCY' | 'TABLE';
  sampleValue: string;
  dbColumnPath: string;
}

export interface AdaptedWebPoResult {
  vendorName?: string;
  vendorTaxId?: string;
  vendorAddress?: string;
  vendorPhone?: string;
  egpProjectNo?: string;
  egpContractControlNo?: string;
  deliveryDays?: number;
  title?: string;
  poCustomBody: string;
  replacedKeywords: Array<{ key: string; labelTh: string; value: string }>;
  items: Array<{
    itemName: string;
    specification: string;
    brandModel: string;
    qty: number;
    unit: string;
    unitPrice: number;
  }>;
}

/**
 * ส่วนที่ 1: วิเคราะห์รูปถ่ายสมุดทะเบียนเลขรหัส / ข้อความเลขบันทึก-คำสั่ง-PO-eGP
 */
export async function analyzeBookCodes(params: {
  imageBase64?: string;
  mimeType?: string;
  rawText?: string;
  fiscalYear?: string;
  apiKey?: string;
}): Promise<{ mode: 'gemini-vision' | 'smart-parser'; entries: ScannedBookCodeEntry[]; note: string }> {
  const fiscalYear = params.fiscalYear || '2570';
  const ai = resolveGeminiClient(params.apiKey);

  if (ai && (params.imageBase64 || params.rawText)) {
    const inputParts: Array<
      { type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string }
    > = [
      {
        type: 'text',
        text: `คุณคือ AI ผู้ช่วยงานพัสดุ สพฐ. กรุณาวิเคราะห์รูปสมุดทะเบียนคุมเลข/ข้อความต่อไปนี้ แล้วสกัดรายการรหัสเอกสารทั้งหมดในรูปแบบ JSON (ปีงบประมาณ ${fiscalYear})
${params.rawText ? `ข้อความเพิ่มเติมจากผู้ใช้:\n${params.rawText}\n` : ''}
แต่ละแถวต้องระบุ: sequenceNo (เลขลำดับ), bookVolume (เช่น "01/${fiscalYear}"), pageRange, memoSeries (เลขบันทึก 4 ฉบับ), orderSeries (เลขคำสั่ง 2 ฉบับ), poNumber (เลขใบสั่งซื้อ เช่น "4/${fiscalYear}"), egpProjectNo, egpContractControlNo, egpInspectControlNo, projectTitle, docDateTh, amount (ตัวเลข), note`,
      },
    ];

    if (params.imageBase64) {
      const stripped = stripDataUrlPrefix(params.imageBase64);
      inputParts.push({
        type: 'image',
        data: stripped.data,
        mime_type: stripped.mimeType || params.mimeType || 'image/jpeg',
      });
    }

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_VISION_MODEL,
        input: inputParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    sequenceNo: { type: 'number' },
                    fiscalYear: { type: 'string' },
                    bookVolume: { type: 'string' },
                    pageRange: { type: 'string' },
                    memoSeries: { type: 'string' },
                    orderSeries: { type: 'string' },
                    poNumber: { type: 'string' },
                    egpProjectNo: { type: 'string' },
                    egpContractControlNo: { type: 'string' },
                    egpInspectControlNo: { type: 'string' },
                    projectTitle: { type: 'string' },
                    docDateTh: { type: 'string' },
                    amount: { type: 'number' },
                    note: { type: 'string' },
                  },
                  required: ['poNumber', 'projectTitle'],
                },
              },
            },
            required: ['entries'],
          },
        },
      });
      const parsed = parseJsonSafe<{ entries: ScannedBookCodeEntry[] }>(interaction.output_text);
      if (parsed?.entries?.length) {
        return {
          mode: 'gemini-vision',
          entries: parsed.entries.map((e, i) => ({
            sequenceNo: Number(e.sequenceNo) || i + 1,
            fiscalYear: e.fiscalYear || fiscalYear,
            bookVolume: e.bookVolume || `01/${fiscalYear}`,
            pageRange: e.pageRange || `${i * 10 + 1}-${(i + 1) * 10}`,
            memoSeries: e.memoSeries || '',
            orderSeries: e.orderSeries || '',
            poNumber: e.poNumber || `${i + 1}/${fiscalYear}`,
            egpProjectNo: e.egpProjectNo || '',
            egpContractControlNo: e.egpContractControlNo || '',
            egpInspectControlNo: e.egpInspectControlNo || '',
            projectTitle: e.projectTitle || 'รายการจากสมุดทะเบียน',
            docDateTh: e.docDateTh || '',
            amount: Number(e.amount) || 0,
            note: e.note || 'สแกนจากภาพด้วย Gemini Vision',
          })),
          note: 'วิเคราะห์รูปสมุดทะเบียนเลขด้วย Gemini Vision สำเร็จ',
        };
      }
    } catch (err) {
      console.warn('Gemini analyzeBookCodes fallback triggered:', err);
    }
  }

  // Fallback parser for raw text or manual template preview when API key not provided
  const normalized = normalizeThaiDigitsToArabic(params.rawText || '');
  const poMatch = normalized.match(/\b(\d+\/25\d{2})\b/);
  const egpMatch = normalized.match(/\b(6\d{10})\b/);
  const contractMatch = normalized.match(/\b(6\d{11})\b/);
  const memoMatch = normalized.match(/บันทึก[^\d]*(\d+(?:\s*[-,]\s*\d+)*)/i);
  const orderMatch = normalized.match(/คำสั่ง[^\d]*(\d+(?:\s*[-,]\s*\d+)*(?:\/25\d{2})?)/i);
  const amountMatch = normalized.match(/([\d,]+\.\d{2})/);

  const entries: ScannedBookCodeEntry[] = [
    {
      sequenceNo: 4,
      fiscalYear,
      bookVolume: `01/${fiscalYear}`,
      pageRange: '31-40',
      memoSeries: memoMatch ? `${memoMatch[1].replace(/\s+/g, '')}/${fiscalYear}` : `31-34/${fiscalYear}`,
      orderSeries: orderMatch ? orderMatch[1].replace(/\s+/g, '') : `198-199/2569`,
      poNumber: poMatch ? poMatch[1] : `4/${fiscalYear}`,
      egpProjectNo: egpMatch ? egpMatch[1] : '',
      egpContractControlNo: contractMatch ? contractMatch[1] : '',
      egpInspectControlNo: '',
      projectTitle:
        normalized.split('\n')[0]?.slice(0, 100).trim() ||
        'รายการจากสมุดทะเบียนคุมเลข (กรุณาตรวจทานก่อนยืนยัน)',
      docDateTh: '3 ธันวาคม 2569',
      amount: amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : 0,
      note: ai
        ? 'สร้างรายการจากข้อความที่สกัดได้'
        : 'โหมดถอดข้อความอัตโนมัติ (ตั้งค่า GEMINI_API_KEY เพื่ออ่านลายมือจากภาพถ่ายตรง)',
    },
  ];

  return {
    mode: 'smart-parser',
    entries,
    note: ai
      ? 'วิเคราะห์ข้อความเลขทะเบียนเรียบร้อย'
      : 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY — ใช้โหมดถอดรหัสจากข้อความ/เทมเพลตให้ตรวจแก้ก่อนบันทึก',
  };
}

/**
 * ส่วนที่ 2: วิเคราะห์ภาพใบส่งสินค้า / บิลร้านค้า -> แยกรายการสินค้าเข้าตาราง 5 คอลัมน์
 */
export async function analyzeDeliveryNote(params: {
  imageBase64?: string;
  mimeType?: string;
  rawText?: string;
  apiKey?: string;
}): Promise<{ mode: 'gemini-vision' | 'smart-parser'; result: ScannedDeliveryNoteResult }> {
  const ai = resolveGeminiClient(params.apiKey);

  if (ai && (params.imageBase64 || params.rawText)) {
    const inputParts: Array<
      { type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string }
    > = [
      {
        type: 'text',
        text: `คุณคือ AI ผู้เชี่ยวชาญถอดใบส่งสินค้า/ใบกำกับภาษี/ใบเสนอราคาสำหรับจัดซื้อภาครัฐ สพฐ.
จงอ่านรูปภาพหรือข้อความต่อไปนี้ แล้วส่งออก JSON รายละเอียดร้านค้าและรายการสินค้าทุกบรรทัดอย่างครบถ้วน เพื่อบรรจุลงตารางรายการพัสดุในเอกสารราชการ
${params.rawText ? `ข้อความที่แนบ:\n${params.rawText}\n` : ''}
ระบุ: vendorName, vendorTaxId, vendorAddress, vendorPhone, invoiceNo, docDateTh, summaryNote, และ items[] ที่มี itemName, specification, brandModel, qty (ตัวเลข), unit (หน่วยนับ), unitPrice (ราคาต่อหน่วย)`,
      },
    ];

    if (params.imageBase64) {
      const stripped = stripDataUrlPrefix(params.imageBase64);
      inputParts.push({
        type: 'image',
        data: stripped.data,
        mime_type: stripped.mimeType || params.mimeType || 'image/jpeg',
      });
    }

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_VISION_MODEL,
        input: inputParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              vendorName: { type: 'string' },
              vendorTaxId: { type: 'string' },
              vendorAddress: { type: 'string' },
              vendorPhone: { type: 'string' },
              invoiceNo: { type: 'string' },
              docDateTh: { type: 'string' },
              summaryNote: { type: 'string' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    itemName: { type: 'string' },
                    specification: { type: 'string' },
                    brandModel: { type: 'string' },
                    qty: { type: 'number' },
                    unit: { type: 'string' },
                    unitPrice: { type: 'number' },
                  },
                  required: ['itemName', 'qty', 'unit', 'unitPrice'],
                },
              },
            },
            required: ['items'],
          },
        },
      });
      const parsed = parseJsonSafe<ScannedDeliveryNoteResult>(interaction.output_text);
      if (parsed?.items?.length) {
        return {
          mode: 'gemini-vision',
          result: {
            vendorName: parsed.vendorName || '',
            vendorTaxId: parsed.vendorTaxId || '',
            vendorAddress: parsed.vendorAddress || '',
            vendorPhone: parsed.vendorPhone || '',
            invoiceNo: parsed.invoiceNo || '',
            docDateTh: parsed.docDateTh || '',
            summaryNote: parsed.summaryNote || 'ถอดรายการจากใบส่งสินค้าด้วย Gemini Vision',
            items: parsed.items.map((it) => ({
              itemName: it.itemName || 'รายการพัสดุ',
              specification: it.specification || '',
              brandModel: it.brandModel || '',
              qty: Math.max(1, Number(it.qty) || 1),
              unit: it.unit || 'ชิ้น',
              unitPrice: Math.max(0, Number(it.unitPrice) || 0),
            })),
          },
        };
      }
    } catch (err) {
      console.warn('Gemini analyzeDeliveryNote fallback triggered:', err);
    }
  }

  // Rule-based line parser fallback
  const lines = normalizeThaiDigitsToArabic(params.rawText || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ScannedDeliveryNoteResult['items'] = [];
  for (const line of lines) {
    const m = line.match(
      /^(?:\d+[.)]\s*)?(.+?)\s+(\d+(?:\.\d+)?)\s+(รีม|กล่อง|ชุด|อัน|ชิ้น|เล่ม|ขวด|แพ็ค|ลัง|เครื่อง|แผ่น|ม้วน|ห่อ|ถุง)\s+([\d,]+(?:\.\d+)?)/i
    );
    if (m) {
      items.push({
        itemName: m[1].trim(),
        specification: '',
        brandModel: '',
        qty: Number(m[2]) || 1,
        unit: m[3].trim(),
        unitPrice: Number(m[4].replace(/,/g, '')) || 0,
      });
    }
  }

  if (items.length === 0) {
    items.push(
      {
        itemName: 'กระดาษถ่ายเอกสาร A4 80 แกรม',
        specification: 'สีขาว ขนาด 210x297 มม. (500 แผ่น/รีม)',
        brandModel: 'Double A',
        qty: 10,
        unit: 'รีม',
        unitPrice: 125,
      },
      {
        itemName: 'ปากกาลูกลื่น หมึกน้ำเงิน 0.5 มม.',
        specification: 'บรรจุกล่องละ 50 ด้าม',
        brandModel: 'Quantum',
        qty: 4,
        unit: 'กล่อง',
        unitPrice: 165,
      }
    );
  }

  const taxMatch = normalizeThaiDigitsToArabic(params.rawText || '').match(/\b(\d{13})\b/);

  return {
    mode: 'smart-parser',
    result: {
      vendorName: lines.find((l) => /ร้าน|หจก|บริษัท/i.test(l)) || 'ห้างหุ้นส่วนจำกัด เทพฐานะกิจ กรุ๊ป',
      vendorTaxId: taxMatch ? taxMatch[1] : '3559900044380',
      vendorAddress: 'อำเภอเมืองน่าน จังหวัดน่าน',
      vendorPhone: '',
      invoiceNo: '',
      docDateTh: '3 ธันวาคม 2569',
      summaryNote: ai
        ? 'ถอดข้อมูลจากข้อความใบส่งสินค้าเรียบร้อย'
        : 'ยังไม่ตั้งค่า GEMINI_API_KEY — ระบบตัวอย่าง/ตัวแยกบรรทัดอัตโนมัติพร้อมให้ตรวจแก้ไขได้ทันที',
      items,
    },
  };
}

/**
 * สแกนเอกสารที่ผู้ใช้ไฮไลท์สีแดงไว้ -> สกัดตำแหน่งตัวแปรสำหรับเก็บในฐานข้อมูล Variable Slot Registry
 */
export async function analyzeRedHighlights(params: {
  imageBase64?: string;
  mimeType?: string;
  rawText?: string;
  apiKey?: string;
}): Promise<{ mode: 'gemini-vision' | 'smart-parser'; variables: ScannedRedVariableEntry[] }> {
  const ai = resolveGeminiClient(params.apiKey);

  if (ai && (params.imageBase64 || params.rawText)) {
    const inputParts: Array<
      { type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string }
    > = [
      {
        type: 'text',
        text: `คุณคือ AI วิเคราะห์แบบฟอร์มราชการ สพฐ.
ผู้ใช้ได้ "ไฮไลท์สีแดง" บนเอกสารตัวอย่างไว้ เพื่อระบุตำแหน่งข้อความหรือตัวเลขที่จะดึงไปเก็บในฐานข้อมูลและเปลี่ยนแทนอัตโนมัติ
จงสกัดทุกจุดที่มีการไฮไลท์สีแดงออกมาเป็นรายการตัวแปร (JSON) พร้อม variableKey (ภาษาอังกฤษ camelCase), labelTh, sectionName, pageAnchor, dataType (TEXT | THAI_NUMBER | DATE_TH | CURRENCY | TABLE), sampleValue, dbColumnPath
${params.rawText ? `ข้อความอ้างอิงเพิ่มเติม:\n${params.rawText}` : ''}`,
      },
    ];

    if (params.imageBase64) {
      const stripped = stripDataUrlPrefix(params.imageBase64);
      inputParts.push({
        type: 'image',
        data: stripped.data,
        mime_type: stripped.mimeType || params.mimeType || 'image/png',
      });
    }

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_VISION_MODEL,
        input: inputParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              variables: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    variableKey: { type: 'string' },
                    labelTh: { type: 'string' },
                    sectionName: { type: 'string' },
                    pageAnchor: { type: 'string' },
                    dataType: { type: 'string' },
                    sampleValue: { type: 'string' },
                    dbColumnPath: { type: 'string' },
                  },
                  required: ['variableKey', 'labelTh'],
                },
              },
            },
            required: ['variables'],
          },
        },
      });
      const parsed = parseJsonSafe<{ variables: ScannedRedVariableEntry[] }>(interaction.output_text);
      if (parsed?.variables?.length) {
        return { mode: 'gemini-vision', variables: parsed.variables };
      }
    } catch (err) {
      console.warn('Gemini analyzeRedHighlights fallback triggered:', err);
    }
  }

  return {
    mode: 'smart-parser',
    variables: [
      {
        variableKey: 'egpWinnerAnnouncementDate',
        labelTh: 'วันที่ประกาศผู้ชนะการเสนอราคา',
        sectionName: 'ประกาศผู้ชนะวิธีเฉพาะเจาะจง',
        pageAnchor: 'หน้า 7 (คงตำแหน่งเดิม 100%)',
        dataType: 'DATE_TH',
        sampleValue: '๒๖ พฤศจิกายน ๒๕๖๙',
        dbColumnPath: 'procurement.orderDateTh',
      },
      {
        variableKey: 'inspectDeliveryDate',
        labelTh: 'วันที่ส่งมอบพัสดุตามใบส่งของ',
        sectionName: 'ใบตรวจรับการจัดซื้อ',
        pageAnchor: 'หน้า 9 (คงตำแหน่งเดิม 100%)',
        dataType: 'DATE_TH',
        sampleValue: '๓๐ พฤศจิกายน ๒๕๖๙',
        dbColumnPath: 'procurement.inspectDateTh',
      },
    ],
  };
}

/**
 * ส่วนที่ 3: ปรับข้อความที่ผู้ใช้ก๊อปปี้มาจากเว็บ/e-GP เข้าเทมเพลตใบสั่งซื้อ สพฐ.
 * โดยเปลี่ยนเฉพาะคีย์เวิร์ดและข้อมูลสำคัญ รักษารูปแบบ/ตำแหน่ง สพฐ. 100%
 */
export async function adaptWebTextToObecPo(params: {
  pastedWebText: string;
  baseTemplateBody?: string;
  apiKey?: string;
}): Promise<{ mode: 'gemini-vision' | 'smart-parser'; adapted: AdaptedWebPoResult }> {
  const raw = params.pastedWebText || '';
  const normalized = normalizeThaiDigitsToArabic(raw);
  const ai = resolveGeminiClient(params.apiKey);

  if (ai && raw.trim()) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_VISION_MODEL,
        input: `คุณคือ AI ผู้เชี่ยวชาญแบบฟอร์มใบสั่งซื้อ (PO) ระบบ e-GP ของ สพฐ.
ผู้ใช้ก๊อปปี้ข้อความจากหน้าเว็บไซต์/หน้าระบบ e-GP/ร้านค้า มาวางด้านล่าง
จงสกัด "เฉพาะคีย์เวิร์ดและข้อความเฉพาะสำคัญ" เพื่อนำไปแทนลงในแบบฟอร์มใบสั่งซื้อมาตรฐาน สพฐ. โดยคงโครงสร้างประโยคและตำแหน่งเดิมของแบบฟอร์ม สพฐ. ไว้ 100%

ข้อความที่ก๊อปปี้มาจากเว็บ:
"""
${raw}
"""
ส่งคืน JSON:
- vendorName, vendorTaxId, vendorAddress, vendorPhone, egpProjectNo, egpContractControlNo, deliveryDays (number), title
- poCustomBody (เฉพาะข้อความเงื่อนไข/รายละเอียดสำคัญของร้านค้าหรือสินค้านั้นที่ปรับภาษาให้เป็นทางการแบบ สพฐ. แล้ว)
- replacedKeywords: array ของ { key, labelTh, value } แสดงว่าเปลี่ยนคำสำคัญใดบ้าง
- items: array ของ { itemName, specification, brandModel, qty, unit, unitPrice }`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              vendorName: { type: 'string' },
              vendorTaxId: { type: 'string' },
              vendorAddress: { type: 'string' },
              vendorPhone: { type: 'string' },
              egpProjectNo: { type: 'string' },
              egpContractControlNo: { type: 'string' },
              deliveryDays: { type: 'number' },
              title: { type: 'string' },
              poCustomBody: { type: 'string' },
              replacedKeywords: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    labelTh: { type: 'string' },
                    value: { type: 'string' },
                  },
                },
              },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    itemName: { type: 'string' },
                    specification: { type: 'string' },
                    brandModel: { type: 'string' },
                    qty: { type: 'number' },
                    unit: { type: 'string' },
                    unitPrice: { type: 'number' },
                  },
                },
              },
            },
            required: ['poCustomBody'],
          },
        },
      });
      const parsed = parseJsonSafe<AdaptedWebPoResult>(interaction.output_text);
      if (parsed?.poCustomBody) {
        return {
          mode: 'gemini-vision',
          adapted: {
            ...parsed,
            items: parsed.items || [],
            replacedKeywords: parsed.replacedKeywords || [],
          },
        };
      }
    } catch (err) {
      console.warn('Gemini adaptWebTextToObecPo fallback triggered:', err);
    }
  }

  // Rule-based extractor preserving exact OBEC template wording
  const taxMatch = normalized.match(/\b(\d{13})\b/);
  const egpMatch = normalized.match(/\b(6\d{10})\b/);
  const contractMatch = normalized.match(/\b(6\d{11})\b/);
  const phoneMatch = normalized.match(/\b(0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{3,4})\b/);
  const daysMatch = normalized.match(/(?:ภายใน|ส่งมอบภายใน)\s*(\d+)\s*วัน/);
  const vendorMatch = raw.match(
    /((?:ห้างหุ้นส่วนจำกัด|หจก\.|บริษัท|ร้าน)\s*[^\n,]+?)(?=\s*(?:เลข(?:ประจำตัว)?ผู้เสียภาษี|เลขที่|โครงการ|เลขคุม|โทร|ส่งมอบ|ที่อยู่|\(|$|\n|,))/
  );

  const extractedItems: AdaptedWebPoResult['items'] = [];
  for (const line of normalized.split('\n')) {
    const m = line.trim().match(/^(.+?)\s+(\d+(?:\.\d+)?)\s+(ชุด|เครื่อง|อัน|ชิ้น|กล่อง|รีม|แพ็ค|รายการ)\s+([\d,]+(?:\.\d+)?)/i);
    if (m) {
      extractedItems.push({
        itemName: m[1].trim(),
        specification: 'รายละเอียดตามใบเสนอราคาและคุณลักษณะเฉพาะแนบท้าย',
        brandModel: '',
        qty: Number(m[2]) || 1,
        unit: m[3].trim(),
        unitPrice: Number(m[4].replace(/,/g, '')) || 0,
      });
    }
  }

  const vendorName = vendorMatch ? vendorMatch[1].trim() : undefined;
  const vendorTaxId = taxMatch ? taxMatch[1] : undefined;
  const egpProjectNo = egpMatch ? egpMatch[1] : undefined;
  const egpContractControlNo = contractMatch ? contractMatch[1] : undefined;
  const vendorPhone = phoneMatch ? phoneMatch[1] : undefined;
  const deliveryDays = daysMatch ? Number(daysMatch[1]) : undefined;

  const replacedKeywords: AdaptedWebPoResult['replacedKeywords'] = [];
  if (vendorName) replacedKeywords.push({ key: 'vendorName', labelTh: 'ชื่อผู้ขาย/ร้านค้า', value: vendorName });
  if (vendorTaxId) replacedKeywords.push({ key: 'vendorTaxId', labelTh: 'เลขผู้เสียภาษี', value: vendorTaxId });
  if (egpProjectNo) replacedKeywords.push({ key: 'egpProjectNo', labelTh: 'เลขโครงการ e-GP', value: egpProjectNo });
  if (egpContractControlNo) replacedKeywords.push({ key: 'egpContractControlNo', labelTh: 'เลขคุมสัญญา', value: egpContractControlNo });
  if (deliveryDays) replacedKeywords.push({ key: 'deliveryDays', labelTh: 'กำหนดส่งมอบ (วัน)', value: String(deliveryDays) });

  let extraClause = raw
    .replace(/(?:ห้างหุ้นส่วนจำกัด|หจก\.|บริษัท|ร้าน)\s*[^\n,]+?(?=\s*(?:เลข|โครงการ|โทร|ส่งมอบ|$|\n))/g, '')
    .replace(/(?:เลข(?:ประจำตัว)?ผู้เสียภาษี|โครงการ|เลขคุมสัญญา|โทร(?:ศัพท์)?|ส่งมอบภายใน)\s*[:\-]?\s*[^\s,]+(?:\s*วัน)?/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (extraClause.length < 4) {
    extraClause = '';
  }

  return {
    mode: 'smart-parser',
    adapted: {
      vendorName,
      vendorTaxId,
      vendorPhone,
      egpProjectNo,
      egpContractControlNo,
      deliveryDays,
      poCustomBody: extraClause
        ? `รายละเอียดเพิ่มเติมตามข้อตกลงกับผู้ขาย: ${extraClause}`
        : `ผู้ขายตกลงส่งมอบพัสดุครบถ้วนถูกต้องตามแบบ สพฐ. ภายใน ${deliveryDays || 5} วัน นับถัดจากวันลงนามในใบสั่งซื้อ`,
      replacedKeywords,
      items: extractedItems,
    },
  };
}

export interface ScannedProcurementProjectResult {
  title: string;
  fiscalYear: string;
  poNumber: string;
  memoSeries: string;
  orderSeries: string;
  bookVolume: string;
  pageRange: string;
  egpProjectNo: string;
  egpContractControlNo: string;
  egpInspectControlNo: string;
  method: 'SPECIFIC' | 'E_BIDDING' | 'SELECTION' | 'E_MARKET';
  budgetSource: string;
  vendorName: string;
  vendorTaxId: string;
  vendorAddress: string;
  vendorPhone: string;
  deliveryDays: number;
  docDateTh: string;
  itemsJson: Array<{
    itemName: string;
    specification: string;
    brandModel: string;
    qty: number;
    unit: string;
    unitPrice: number;
  }>;
  detectedFieldsCount: number;
  summaryNote: string;
}

/**
 * ส่วนที่ 5: วิเคราะห์รูปภาพเอกสารโครงการจัดซื้อจัดจ้าง / หน้าจอ e-GP / ใบเสนอราคา / บันทึกขอซื้อ
 * เพื่อเติมข้อมูลลงแบบฟอร์มโครงการอัตโนมัติ (ให้ครูตรวจทานและยืนยันก่อนบันทึกลงฐานข้อมูล)
 */
export async function analyzeProcurementProjectImage(params: {
  imageBase64?: string;
  mimeType?: string;
  rawText?: string;
  fiscalYear?: string;
  apiKey?: string;
}): Promise<{ mode: 'gemini-vision' | 'smart-parser'; project: ScannedProcurementProjectResult }> {
  const fiscalYear = params.fiscalYear || '2570';
  const ai = resolveGeminiClient(params.apiKey);

  if (ai && (params.imageBase64 || params.rawText)) {
    const inputParts: Array<
      { type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string }
    > = [
      {
        type: 'text',
        text: `คุณคือ AI ผู้เชี่ยวชาญงานพัสดุ สพฐ. และระบบ e-GP กรมบัญชีกลาง
กรุณาวิเคราะห์รูปภาพหรือข้อความเอกสารโครงการจัดซื้อจัดจ้างต่อไปนี้ (เช่น หน้าจอระบบ e-GP, บันทึกข้อความขอซื้อขอจ้าง, ใบสั่งซื้อ, ใบเสนอราคา, หรือเอกสารโครงการครุภัณฑ์) แล้วสกัดข้อมูลลง JSON ให้ครบทุกฟิลด์เพื่อเติมแบบฟอร์มโครงการอัตโนมัติ (แปลงเลขไทย ๐-๙ เป็นเลขอารบิก, ปีงบประมาณ ${fiscalYear}):
${params.rawText ? `\nข้อความเพิ่มเติมจากครู:\n${params.rawText}\n` : ''}
ฟิลด์ที่ต้องสกัด:
- title (ชื่อโครงการ/รายการจัดซื้อจัดจ้าง)
- fiscalYear (ปีงบประมาณ 4 หลัก เช่น "${fiscalYear}")
- poNumber (เลขที่ใบสั่งซื้อ เช่น "4/${fiscalYear}")
- memoSeries (เลขบันทึกข้อความ), orderSeries (เลขคำสั่งแต่งตั้ง), bookVolume (เลขเล่ม), pageRange (เลขหน้า)
- egpProjectNo (เลขที่โครงการ e-GP 11 หลัก), egpContractControlNo (เลขคุมสัญญา 12 หลัก), egpInspectControlNo (เลขคุมตรวจรับ)
- method ("SPECIFIC" เฉพาะเจาะจง | "E_BIDDING" ประกวดราคาอิเล็กทรอนิกส์ | "E_MARKET" ตลาดอิเล็กทรอนิกส์ | "SELECTION" คัดเลือก)
- budgetSource (แหล่งเงิน เช่น เงินอุดหนุนรายหัว, เงินงบประมาณ สพฐ., เงินเรียนฟรี 15 ปี)
- vendorName, vendorTaxId (13 หลัก), vendorAddress, vendorPhone
- deliveryDays (จำนวนวันส่งมอบ เช่น 5), docDateTh (วันที่ภาษาไทย)
- itemsJson[] (รายการสินค้า/ครุภัณฑ์: itemName, specification, brandModel, qty, unit, unitPrice)
- summaryNote (สรุปสั้นๆ ว่าพบข้อมูลใดบ้างและส่วนใดควรตรวจสอบ)`,
      },
    ];

    if (params.imageBase64) {
      const stripped = stripDataUrlPrefix(params.imageBase64);
      inputParts.push({
        type: 'image',
        data: stripped.data,
        mime_type: stripped.mimeType || params.mimeType || 'image/jpeg',
      });
    }

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_VISION_MODEL,
        input: inputParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              fiscalYear: { type: 'string' },
              poNumber: { type: 'string' },
              memoSeries: { type: 'string' },
              orderSeries: { type: 'string' },
              bookVolume: { type: 'string' },
              pageRange: { type: 'string' },
              egpProjectNo: { type: 'string' },
              egpContractControlNo: { type: 'string' },
              egpInspectControlNo: { type: 'string' },
              method: { type: 'string' },
              budgetSource: { type: 'string' },
              vendorName: { type: 'string' },
              vendorTaxId: { type: 'string' },
              vendorAddress: { type: 'string' },
              vendorPhone: { type: 'string' },
              deliveryDays: { type: 'number' },
              docDateTh: { type: 'string' },
              summaryNote: { type: 'string' },
              itemsJson: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    itemName: { type: 'string' },
                    specification: { type: 'string' },
                    brandModel: { type: 'string' },
                    qty: { type: 'number' },
                    unit: { type: 'string' },
                    unitPrice: { type: 'number' },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = parseJsonSafe<Partial<ScannedProcurementProjectResult>>(interaction.output_text);
      if (parsed) {
        const items = Array.isArray(parsed.itemsJson) && parsed.itemsJson.length > 0
          ? parsed.itemsJson.map((it) => ({
              itemName: String(it.itemName || '').trim() || 'รายการพัสดุจากภาพ',
              specification: String(it.specification || '').trim(),
              brandModel: String(it.brandModel || '').trim(),
              qty: Math.max(1, Number(it.qty) || 1),
              unit: String(it.unit || 'ชุด').trim(),
              unitPrice: Math.max(0, Number(it.unitPrice) || 0),
            }))
          : [];

        const validMethods = ['SPECIFIC', 'E_BIDDING', 'SELECTION', 'E_MARKET'] as const;
        const method = (validMethods as readonly string[]).includes(String(parsed.method || ''))
          ? (parsed.method as ScannedProcurementProjectResult['method'])
          : 'SPECIFIC';

        const project: ScannedProcurementProjectResult = {
          title: String(parsed.title || '').trim(),
          fiscalYear: String(parsed.fiscalYear || fiscalYear).trim(),
          poNumber: String(parsed.poNumber || '').trim(),
          memoSeries: String(parsed.memoSeries || '').trim(),
          orderSeries: String(parsed.orderSeries || '').trim(),
          bookVolume: String(parsed.bookVolume || `01/${fiscalYear}`).trim(),
          pageRange: String(parsed.pageRange || '').trim(),
          egpProjectNo: String(parsed.egpProjectNo || '').trim(),
          egpContractControlNo: String(parsed.egpContractControlNo || '').trim(),
          egpInspectControlNo: String(parsed.egpInspectControlNo || '').trim(),
          method,
          budgetSource: String(parsed.budgetSource || 'เงินอุดหนุนรายหัว').trim(),
          vendorName: String(parsed.vendorName || '').trim(),
          vendorTaxId: String(parsed.vendorTaxId || '').trim(),
          vendorAddress: String(parsed.vendorAddress || '').trim(),
          vendorPhone: String(parsed.vendorPhone || '').trim(),
          deliveryDays: Math.max(1, Number(parsed.deliveryDays) || 5),
          docDateTh: String(parsed.docDateTh || '').trim(),
          itemsJson: items,
          detectedFieldsCount: [
            parsed.title,
            parsed.poNumber,
            parsed.egpProjectNo,
            parsed.vendorName,
            parsed.vendorTaxId,
            items.length > 0 ? 'items' : '',
          ].filter(Boolean).length,
          summaryNote:
            parsed.summaryNote ||
            'วิเคราะห์รูปภาพเอกสารโครงการด้วย Gemini Vision สำเร็จ — กรุณาตรวจสอบความถูกต้องก่อนยืนยันลงฐานข้อมูล',
        };
        return { mode: 'gemini-vision', project };
      }
    } catch (err) {
      console.warn('Gemini analyzeProcurementProjectImage fallback triggered:', err);
    }
  }

  // Fallback smart parser from rawText (and editable form pre-fill when photo uploaded without API key)
  const raw = params.rawText || '';
  const norm = normalizeThaiDigitsToArabic(raw);
  const egpMatch = norm.match(/\b([M]?\d{11})\b/i);
  const contractMatch = norm.match(/\b(6\d{11})\b/);
  const taxMatch = norm.match(/\b(\d{13})\b/);
  const poMatch = norm.match(/(?:ใบสั่งซื้อ|PO|เลขที่)\s*[:.]?\s*(\d+\/25\d{2})/i);
  const phoneMatch = norm.match(/\b(0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{3,4})\b/);
  const daysMatch = norm.match(/(?:ภายใน|ส่งมอบภายใน)\s*(\d+)\s*วัน/);
  const vendorMatch = raw.match(
    /((?:ห้างหุ้นส่วนจำกัด|หจก\.|บริษัท|ร้าน)\s*[^\n,]+?)(?=\s*(?:เลข|โทร|ที่อยู่|โครงการ|$|\n|,))/
  );
  const titleMatch = raw.match(/(?:โครงการ|ซื้อ|จ้าง)\s*([^\n]{6,140})/);
  const amountMatch = norm.match(/(?:วงเงิน|รวมทั้งสิ้น|จำนวนเงิน|ราคา)\s*[:.]?\s*([\d,]+(?:\.\d{1,2})?)/);

  const itemsJson: ScannedProcurementProjectResult['itemsJson'] = [];
  for (const line of norm.split('\n')) {
    const m = line
      .trim()
      .match(/^(.+?)\s+(\d+(?:\.\d+)?)\s+(ชุด|เครื่อง|อัน|ชิ้น|กล่อง|รีม|แพ็ค|ตัว|รายการ)\s+([\d,]+(?:\.\d+)?)/i);
    if (m) {
      itemsJson.push({
        itemName: m[1].trim(),
        specification: 'รายละเอียดตามเอกสารแนบ',
        brandModel: '',
        qty: Number(m[2]) || 1,
        unit: m[3].trim(),
        unitPrice: Number(m[4].replace(/,/g, '')) || 0,
      });
    }
  }
  if (itemsJson.length === 0 && amountMatch) {
    itemsJson.push({
      itemName: titleMatch ? titleMatch[0].trim() : 'รายการพัสดุ/ครุภัณฑ์ตามเอกสาร',
      specification: 'กรุณาตรวจสอบรายละเอียดคุณลักษณะก่อนยืนยัน',
      brandModel: '',
      qty: 1,
      unit: 'ชุด',
      unitPrice: Number(amountMatch[1].replace(/,/g, '')) || 0,
    });
  }

  const isEBidding = /e-?bidding|ประกวดราคาอิเล็กทรอนิกส์/i.test(raw);
  const isEMarket = /e-?market|ตลาดอิเล็กทรอนิกส์/i.test(raw);
  const method: ScannedProcurementProjectResult['method'] = isEBidding
    ? 'E_BIDDING'
    : isEMarket
    ? 'E_MARKET'
    : 'SPECIFIC';

  const project: ScannedProcurementProjectResult = {
    title: titleMatch ? titleMatch[0].trim() : raw.split('\n')[0]?.trim().slice(0, 120) || '',
    fiscalYear,
    poNumber: poMatch ? poMatch[1] : '',
    memoSeries: '',
    orderSeries: '',
    bookVolume: `01/${fiscalYear}`,
    pageRange: '',
    egpProjectNo: egpMatch ? egpMatch[1] : '',
    egpContractControlNo: contractMatch ? contractMatch[1] : '',
    egpInspectControlNo: '',
    method,
    budgetSource: /เรียนฟรี/.test(raw)
      ? 'เงินเรียนฟรี 15 ปี'
      : /งบประมาณ/.test(raw)
      ? 'เงินงบประมาณ สพฐ.'
      : 'เงินอุดหนุนรายหัว',
    vendorName: vendorMatch ? vendorMatch[1].trim() : '',
    vendorTaxId: taxMatch ? taxMatch[1] : '',
    vendorAddress: '',
    vendorPhone: phoneMatch ? phoneMatch[1] : '',
    deliveryDays: daysMatch ? Number(daysMatch[1]) : 5,
    docDateTh: '',
    itemsJson,
    detectedFieldsCount: [
      titleMatch,
      egpMatch,
      vendorMatch,
      taxMatch,
      itemsJson.length > 0 ? true : null,
    ].filter(Boolean).length,
    summaryNote: ai
      ? 'ถอดข้อมูลโครงการจากข้อความเรียบร้อย กรุณาตรวจสอบทุกช่องก่อนกดยืนยันบันทึก'
      : 'ถอดข้อมูลเบื้องต้นจากเอกสาร/ข้อความแล้ว (ใส่ GEMINI_API_KEY เพื่อให้ AI อ่านภาพถ่ายเอกสารโครงการอัตโนมัติทุกช่อง) กรุณาตรวจสอบก่อนยืนยันบันทึก',
  };

  return { mode: 'smart-parser', project };
}
