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

type MultimodalContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mime_type: string }
  | { type: 'document'; data: string; mime_type: string };

function buildMultimodalFilePart(
  base64OrDataUrl: string,
  fallbackMime?: string
): MultimodalContentPart {
  const stripped = stripDataUrlPrefix(base64OrDataUrl);
  const resolvedMime = (stripped.mimeType || fallbackMime || 'image/jpeg').toLowerCase();
  if (resolvedMime.startsWith('image/')) {
    return {
      type: 'image',
      data: stripped.data,
      mime_type: resolvedMime,
    };
  }
  return {
    type: 'document',
    data: stripped.data,
    mime_type: resolvedMime,
  };
}

function normalizeThaiDigits(input: string): string {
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

function normalizeNameForMatch(name: string): string {
  return name
    .replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นาย|นางสาว|น\.ส\.)\s*/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

export interface RosterStudentRef {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  prev_weight_kg?: number | null;
  prev_height_cm?: number | null;
}

export interface AnalyzedGrowthRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  weight_kg: number | null;
  height_cm: number | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

export interface AnalyzedSavingsRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  daily_entries: Array<{ day: number; amount: number }>;
  monthly_total: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

function matchStudentFromRoster(
  roster: RosterStudentRef[],
  hintNumber?: number | null,
  hintCode?: string,
  hintName?: string
): RosterStudentRef | null {
  if (hintCode) {
    const codeNorm = hintCode.trim();
    const byCode = roster.find((r) => r.student_code && r.student_code.trim() === codeNorm);
    if (byCode) return byCode;
  }
  if (hintName && hintName.trim().length >= 2) {
    const target = normalizeNameForMatch(hintName);
    if (target.length >= 2) {
      const exact = roster.find((r) => normalizeNameForMatch(r.full_name) === target);
      if (exact) return exact;
      const partial = roster.find((r) => {
        const rn = normalizeNameForMatch(r.full_name);
        if (rn.includes(target) || target.includes(rn.slice(0, Math.min(5, rn.length)))) {
          return true;
        }
        const rawTokens = r.full_name
          .replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นาย|นางสาว|น\.ส\.)\s*/g, '')
          .split(/\s+/)
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t.length >= 3);
        return rawTokens.some((tok) => target.includes(tok));
      });
      if (partial) return partial;
    }
  }
  if (hintNumber && Number.isFinite(hintNumber)) {
    const byNo = roster.find((r) => r.student_number === Number(hintNumber));
    if (byNo) return byNo;
  }
  return null;
}

/**
 * Analyze a photo of a teacher's monthly Weight & Height notebook page.
 * Uses Gemini Vision (gemini-4-hydrogen) with structured JSON schema, falling back to
 * an intelligent Thai line parser + editable review grid when API key is not configured.
 */
export async function analyzeGrowthNotebookImage(params: {
  imageBase64?: string;
  mimeType?: string;
  rawText?: string;
  monthKey: string;
  gradeLevel: string;
  roster: RosterStudentRef[];
  apiKey?: string;
}): Promise<{
  mode: 'gemini-vision' | 'smart-parser';
  detectedMonthKey: string;
  rows: AnalyzedGrowthRow[];
  matchedCount: number;
  note: string;
}> {
  const { imageBase64, mimeType, rawText, monthKey, gradeLevel, roster, apiKey } = params;
  const ai = resolveGeminiClient(apiKey);

  const rosterPromptText = roster
    .map((r) => `เลขที่ ${r.student_number} | รหัส ${r.student_code} | ${r.full_name} (id=${r.student_id})`)
    .join('\n');

  if (ai && (imageBase64 || rawText)) {
    const inputParts: MultimodalContentPart[] = [
      {
        type: 'text',
        text: `คุณคือ AI ผู้ช่วยครูประจำชั้นโรงเรียนบ้านหาดเค็ด เชี่ยวชาญการอ่านสมุดจดบันทึกน้ำหนักและส่วนสูงนักเรียนภาษาไทย (ลายมือ ตารางพิมพ์ และไฟล์สแกน PDF/CSV)
กรุณาวิเคราะห์เอกสาร/ภาพถ่ายหน้าสมุดบันทึกน้ำหนัก–ส่วนสูงประจำเดือน ${monthKey} ชั้น ${gradeLevel} ต่อไปนี้ แล้วสกัดตัวเลขน้ำหนัก (กิโลกรัม เช่น 24.5) และส่วนสูง (เซนติเมตร เช่น 128.0) ของนักเรียนแต่ละคน โดยจับคู่กับรายชื่อในห้องด้านล่างอย่างแม่นยำ (แปลงเลขไทย ๐-๙ เป็นเลขอารบิกทั้งหมด):

รายชื่อนักเรียนในห้อง ${gradeLevel}:
${rosterPromptText}
${rawText ? `\nข้อความเพิ่มเติมที่ครูพิมพ์แนบ:\n${rawText}\n` : ''}
ข้อกำหนด:
- ถ้านักเรียนคนใดอ่านค่าได้ไม่ชัดให้ระบุ confidence="LOW" และใส่หมายเหตุให้ครูตรวจสอบ
- น้ำหนักปกติอยู่ช่วง 10–120 กก., ส่วนสูงอยู่ช่วง 75–200 ซม.
- ส่งผลลัพธ์เป็น JSON ตาม Schema เท่านั้น`,
      },
    ];

    if (imageBase64) {
      inputParts.push(buildMultimodalFilePart(imageBase64, mimeType));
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
              detectedMonthKey: { type: 'string' },
              summaryNote: { type: 'string' },
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    student_id: { type: 'string' },
                    student_number: { type: 'number' },
                    student_name: { type: 'string' },
                    weight_kg: { type: 'number' },
                    height_cm: { type: 'number' },
                    confidence: { type: 'string' },
                    note: { type: 'string' },
                  },
                },
              },
            },
            required: ['entries'],
          },
        },
      });

      const parsed = parseJsonSafe<{
        detectedMonthKey?: string;
        summaryNote?: string;
        entries: Array<{
          student_id?: string;
          student_number?: number;
          student_name?: string;
          weight_kg?: number;
          height_cm?: number;
          confidence?: string;
          note?: string;
        }>;
      }>(interaction.output_text);

      if (parsed?.entries && parsed.entries.length > 0) {
        const byId = new Map<string, AnalyzedGrowthRow>();
        for (const e of parsed.entries) {
          const matched =
            roster.find((r) => e.student_id && r.student_id === e.student_id) ||
            matchStudentFromRoster(roster, e.student_number, undefined, e.student_name);
          if (!matched) continue;
          const w = Number(e.weight_kg);
          const h = Number(e.height_cm);
          const validW = Number.isFinite(w) && w >= 5 && w <= 160 ? Number(w.toFixed(1)) : null;
          const validH = Number.isFinite(h) && h >= 60 && h <= 220 ? Number(h.toFixed(1)) : null;
          const conf =
            e.confidence === 'HIGH' || e.confidence === 'MEDIUM' || e.confidence === 'LOW'
              ? e.confidence
              : validW && validH
              ? 'HIGH'
              : 'LOW';
          byId.set(matched.student_id, {
            student_id: matched.student_id,
            student_number: matched.student_number,
            student_code: matched.student_code,
            full_name: matched.full_name,
            weight_kg: validW,
            height_cm: validH,
            confidence: conf,
            matched_from: e.student_name || `เลขที่ ${matched.student_number}`,
            note: e.note || 'อ่านจากภาพด้วย Gemini Vision',
            selected: Boolean(validW && validH),
          });
        }

        const fullRows: AnalyzedGrowthRow[] = roster.map((r) => {
          const hit = byId.get(r.student_id);
          if (hit) return hit;
          return {
            student_id: r.student_id,
            student_number: r.student_number,
            student_code: r.student_code,
            full_name: r.full_name,
            weight_kg: r.prev_weight_kg ?? null,
            height_cm: r.prev_height_cm ?? null,
            confidence: 'LOW',
            matched_from: 'ไม่พบในภาพ (ดึงค่าเดือนก่อนให้ตรวจสอบ)',
            note: 'กรุณาตรวจสอบหรือกรอกเพิ่มเติม',
            selected: false,
          };
        });

        return {
          mode: 'gemini-vision',
          detectedMonthKey: parsed.detectedMonthKey || monthKey,
          rows: fullRows,
          matchedCount: byId.size,
          note:
            parsed.summaryNote ||
            `วิเคราะห์ภาพถ่ายสมุดน้ำหนัก–ส่วนสูงด้วย Gemini Vision สำเร็จ (จับคู่ได้ ${byId.size}/${roster.length} คน) กรุณาตรวจทานก่อนกดยืนยันบันทึก`,
        };
      }
    } catch (err) {
      console.warn('Gemini analyzeGrowthNotebookImage fallback triggered:', err);
    }
  }

  // Smart Parser Fallback (parses pasted/OCR text lines like "1 สมชาย 32.5 138" OR pre-fills editable review sheet from previous month for teacher confirmation)
  const parsedMap = new Map<string, AnalyzedGrowthRow>();
  const lines = normalizeThaiDigits(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  lines.forEach((line, lineIdx) => {
    const nums = (line.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    // Find weight (typically 10-95) and height (typically 80-200)
    let weight: number | null = null;
    let height: number | null = null;
    let hintNo: number | null = null;

    if (nums.length >= 3 && nums[0] <= roster.length + 2) {
      hintNo = Math.round(nums[0]);
      const rest = nums.slice(1);
      height = rest.find((n) => n >= 80 && n <= 210) ?? null;
      weight = rest.find((n) => n >= 10 && n <= 130 && n !== height) ?? null;
    } else if (nums.length >= 2) {
      height = nums.find((n) => n >= 80 && n <= 210) ?? null;
      weight = nums.find((n) => n >= 10 && n <= 130 && n !== height) ?? null;
    }

    const textOnly = line.replace(/[\d.,/:\-|]+/g, ' ').trim();
    const matched =
      matchStudentFromRoster(roster, hintNo ?? lineIdx + 1, undefined, textOnly) ||
      roster[lineIdx];

    if (matched && (weight || height)) {
      parsedMap.set(matched.student_id, {
        student_id: matched.student_id,
        student_number: matched.student_number,
        student_code: matched.student_code,
        full_name: matched.full_name,
        weight_kg: weight ? Number(weight.toFixed(1)) : matched.prev_weight_kg ?? null,
        height_cm: height ? Number(height.toFixed(1)) : matched.prev_height_cm ?? null,
        confidence: weight && height ? 'MEDIUM' : 'LOW',
        matched_from: line.slice(0, 60),
        note: 'ถอดตัวเลขจากข้อความ/ภาพสมุด — กรุณาตรวจสอบก่อนบันทึก',
        selected: Boolean(weight && height),
      });
    }
  });

  const rows: AnalyzedGrowthRow[] = roster.map((r) => {
    const hit = parsedMap.get(r.student_id);
    if (hit) return hit;
    return {
      student_id: r.student_id,
      student_number: r.student_number,
      student_code: r.student_code,
      full_name: r.full_name,
      weight_kg: r.prev_weight_kg ?? null,
      height_cm: r.prev_height_cm ?? null,
      confidence: 'LOW',
      matched_from: imageBase64 ? 'รอตรวจทานจากภาพด้านซ้าย' : 'อ้างอิงเดือนก่อนหน้า',
      note: ai
        ? 'ไม่พบตัวเลขชัดเจนในภาพ กรุณาตรวจกรอกเพิ่ม'
        : 'โหมดตรวจทานข้างภาพสมุด (ตั้งค่า GEMINI_API_KEY เพื่ออ่านลายมืออัตโนมัติ)',
      selected: Boolean(r.prev_weight_kg && r.prev_height_cm),
    };
  });

  return {
    mode: 'smart-parser',
    detectedMonthKey: monthKey,
    rows,
    matchedCount: parsedMap.size,
    note: ai
      ? `ถอดข้อมูลได้ ${parsedMap.size} รายการ กรุณาตรวจสอบเทียบกับภาพสมุดก่อนกดยืนยันบันทึก`
      : 'พร้อมเทียบภาพสมุดบันทึกแบบเคียงข้างแล้ว (ใส่ GEMINI_API_KEY ในระบบหรือช่องเสริมเพื่อให้ AI อ่านตัวเลขลายมือจากภาพอัตโนมัติ 100%)',
  };
}

/**
 * Analyze a photo of a teacher's Student Savings notebook page (either daily column grid or monthly totals).
 */
export async function analyzeSavingsNotebookImage(params: {
  imageBase64?: string;
  mimeType?: string;
  rawText?: string;
  monthKey: string;
  gradeLevel: string;
  daysInMonth: number;
  defaultDay: number;
  roster: RosterStudentRef[];
  apiKey?: string;
}): Promise<{
  mode: 'gemini-vision' | 'smart-parser';
  detectedMonthKey: string;
  rows: AnalyzedSavingsRow[];
  matchedCount: number;
  totalDetectedBaht: number;
  note: string;
}> {
  const { imageBase64, mimeType, rawText, monthKey, gradeLevel, daysInMonth, defaultDay, roster, apiKey } = params;
  const ai = resolveGeminiClient(apiKey);

  const rosterPromptText = roster
    .map((r) => `เลขที่ ${r.student_number} | รหัส ${r.student_code} | ${r.full_name} (id=${r.student_id})`)
    .join('\n');

  if (ai && (imageBase64 || rawText)) {
    const inputParts: MultimodalContentPart[] = [
      {
        type: 'text',
        text: `คุณคือ AI ผู้ช่วยครูประจำชั้นโรงเรียนบ้านหาดเค็ด เชี่ยวชาญการอ่านสมุดจดบันทึกและเอกสารเปเปอร์การออมเงินนักเรียน (ธนาคารโรงเรียน) ทั้งแบบตารางรายวัน (วันที่ 1–${daysInMonth}) ไฟล์สแกน PDF/CSV และแบบยอดรวมรายเดือน
กรุณาวิเคราะห์เอกสาร/ภาพถ่ายสมุดบันทึกเงินออมประจำเดือน ${monthKey} ชั้น ${gradeLevel} แล้วสกัดยอดฝาก/ถอน (บาท) รายวันของนักเรียนแต่ละคนโดยจับคู่กับรายชื่อในห้องด้านล่าง (แปลงเลขไทย ๐-๙ เป็นเลขอารบิก):

รายชื่อนักเรียนในห้อง ${gradeLevel}:
${rosterPromptText}
${rawText ? `\nข้อความเพิ่มเติมจากครู:\n${rawText}\n` : ''}
ข้อกำหนด:
- หากในเอกสารเป็นตารางแยกวันที่ (1–${daysInMonth}) ให้ใส่ทุกวันที่มียอดเงินใน daily_entries[] = [{ day: 1..${daysInMonth}, amount: จำนวนเงินบาท }]
- หากในภาพมียอดรวมรายเดือนหรือยอดวันเดียวไม่ระบุวัน ให้ใส่ใน daily_entries = [{ day: ${defaultDay}, amount: ยอดเงิน }] และระบุ monthly_total
- ยอดถอนให้ใส่เป็นจำนวนติดลบ (เช่น -50)
- ส่งออกเป็น JSON ตาม Schema เท่านั้น`,
      },
    ];

    if (imageBase64) {
      inputParts.push(buildMultimodalFilePart(imageBase64, mimeType));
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
              detectedMonthKey: { type: 'string' },
              summaryNote: { type: 'string' },
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    student_id: { type: 'string' },
                    student_number: { type: 'number' },
                    student_name: { type: 'string' },
                    monthly_total: { type: 'number' },
                    daily_entries: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          day: { type: 'number' },
                          amount: { type: 'number' },
                        },
                      },
                    },
                    confidence: { type: 'string' },
                    note: { type: 'string' },
                  },
                },
              },
            },
            required: ['entries'],
          },
        },
      });

      const parsed = parseJsonSafe<{
        detectedMonthKey?: string;
        summaryNote?: string;
        entries: Array<{
          student_id?: string;
          student_number?: number;
          student_name?: string;
          monthly_total?: number;
          daily_entries?: Array<{ day: number; amount: number }>;
          confidence?: string;
          note?: string;
        }>;
      }>(interaction.output_text);

      if (parsed?.entries && parsed.entries.length > 0) {
        const byId = new Map<string, AnalyzedSavingsRow>();
        for (const e of parsed.entries) {
          const matched =
            roster.find((r) => e.student_id && r.student_id === e.student_id) ||
            matchStudentFromRoster(roster, e.student_number, undefined, e.student_name);
          if (!matched) continue;

          const validDaily = Array.isArray(e.daily_entries)
            ? e.daily_entries
                .filter(
                  (d) =>
                    Number.isFinite(Number(d.day)) &&
                    Number(d.day) >= 1 &&
                    Number(d.day) <= daysInMonth &&
                    Number.isFinite(Number(d.amount)) &&
                    Number(d.amount) !== 0
                )
                .map((d) => ({ day: Math.round(Number(d.day)), amount: Number(Number(d.amount).toFixed(2)) }))
            : [];

          const fallbackTotal = Number(e.monthly_total) || 0;
          const finalDaily =
            validDaily.length > 0
              ? validDaily
              : fallbackTotal !== 0
              ? [{ day: defaultDay, amount: Number(fallbackTotal.toFixed(2)) }]
              : [];

          const monthlyTotal = finalDaily.reduce((s, x) => s + x.amount, 0);
          const conf =
            e.confidence === 'HIGH' || e.confidence === 'MEDIUM' || e.confidence === 'LOW'
              ? e.confidence
              : finalDaily.length > 0
              ? 'HIGH'
              : 'LOW';

          byId.set(matched.student_id, {
            student_id: matched.student_id,
            student_number: matched.student_number,
            student_code: matched.student_code,
            full_name: matched.full_name,
            daily_entries: finalDaily,
            monthly_total: Number(monthlyTotal.toFixed(2)),
            confidence: conf,
            matched_from: e.student_name || `เลขที่ ${matched.student_number}`,
            note: e.note || 'อ่านจากภาพสมุดออมเงินด้วย Gemini Vision',
            selected: monthlyTotal !== 0,
          });
        }

        const fullRows: AnalyzedSavingsRow[] = roster.map((r) => {
          const hit = byId.get(r.student_id);
          if (hit) return hit;
          return {
            student_id: r.student_id,
            student_number: r.student_number,
            student_code: r.student_code,
            full_name: r.full_name,
            daily_entries: [],
            monthly_total: 0,
            confidence: 'LOW',
            matched_from: 'ไม่พบยอดออมในภาพ',
            note: 'สามารถกรอกยอดเพิ่มเติมได้',
            selected: false,
          };
        });

        const totalDetectedBaht = fullRows.reduce((s, x) => s + x.monthly_total, 0);
        return {
          mode: 'gemini-vision',
          detectedMonthKey: parsed.detectedMonthKey || monthKey,
          rows: fullRows,
          matchedCount: byId.size,
          totalDetectedBaht,
          note:
            parsed.summaryNote ||
            `วิเคราะห์ภาพสมุดออมเงินด้วย Gemini Vision สำเร็จ (${byId.size} คน · ยอดรวม ${totalDetectedBaht.toLocaleString('th-TH')} บาท) กรุณาตรวจสอบก่อนกดยืนยันบันทึก`,
        };
      }
    } catch (err) {
      console.warn('Gemini analyzeSavingsNotebookImage fallback triggered:', err);
    }
  }

  // Smart Parser Fallback (parses lines like "1 สมชาย 120" or "2 สมหญิง วันที่ 5: 20, วันที่ 12: 30")
  const parsedMap = new Map<string, AnalyzedSavingsRow>();
  const lines = normalizeThaiDigits(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Detect optional CSV / TSV header containing day column numbers (e.g. "เลขที่,ชื่อ,2,3,4,9,16")
  let csvDayCols: Array<{ colIdx: number; day: number }> = [];
  let startLineIdx = 0;
  if (lines.length >= 2 && /[,\t]/.test(lines[0])) {
    const headerCells = lines[0].split(/[,\t]/).map((c) => c.trim());
    const foundCols: Array<{ colIdx: number; day: number }> = [];
    headerCells.forEach((cell, cIdx) => {
      const dm = /^(?:วันที่|ว\.|d)?\s*(\d{1,2})$/i.exec(cell);
      if (dm) {
        const dNum = Number(dm[1]);
        if (dNum >= 1 && dNum <= daysInMonth) foundCols.push({ colIdx: cIdx, day: dNum });
      }
    });
    if (foundCols.length >= 2) {
      csvDayCols = foundCols;
      startLineIdx = 1;
    }
  }

  lines.slice(startLineIdx).forEach((line, idx) => {
    const dayPairs: Array<{ day: number; amount: number }> = [];
    let hintNo: number | null = null;
    let textOnly = '';

    if (csvDayCols.length > 0 && /[,\t]/.test(line)) {
      const cells = line.split(/[,\t]/).map((c) => c.trim());
      const firstNum = Number(cells[0]);
      if (Number.isFinite(firstNum) && firstNum > 0 && firstNum <= roster.length + 5) {
        hintNo = Math.round(firstNum);
      }
      textOnly = cells[1] || cells[0] || '';
      for (const col of csvDayCols) {
        const rawCell = (cells[col.colIdx] || '').replace(/[^\d.-]/g, '');
        const amt = Number(rawCell);
        if (rawCell !== '' && Number.isFinite(amt) && amt !== 0) {
          dayPairs.push({ day: col.day, amount: Number(amt.toFixed(2)) });
        }
      }
    } else {
      const pairRe = /(?:วันที่|ว\.|d)?\s*(\d{1,2})\s*[:=]\s*(-?\d+(?:\.\d+)?)/gi;
      let m: RegExpExecArray | null;
      while ((m = pairRe.exec(line)) !== null) {
        const d = Number(m[1]);
        const amt = Number(m[2]);
        if (d >= 1 && d <= daysInMonth && Number.isFinite(amt) && amt !== 0) {
          dayPairs.push({ day: d, amount: Number(amt.toFixed(2)) });
        }
      }

      const nums = (line.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      if (dayPairs.length === 0 && nums.length > 0) {
        if (nums.length >= 2 && nums[0] > 0 && nums[0] <= roster.length + 2) {
          hintNo = Math.round(nums[0]);
          const amt = nums[nums.length - 1];
          if (amt !== 0) dayPairs.push({ day: defaultDay, amount: Number(amt.toFixed(2)) });
        } else {
          const amt = nums[nums.length - 1];
          if (amt !== 0) dayPairs.push({ day: defaultDay, amount: Number(amt.toFixed(2)) });
        }
      } else if (dayPairs.length > 0) {
        const leadMatch = /^(\d{1,2})(?:\s|[.)]|$)/.exec(line);
        if (leadMatch) hintNo = Number(leadMatch[1]);
      }
      textOnly = line.replace(/[-?\d.,:/=]+/g, ' ').trim();
    }

    const matched =
      matchStudentFromRoster(roster, hintNo ?? idx + 1, undefined, textOnly) || roster[idx];

    if (matched && dayPairs.length > 0) {
      const total = dayPairs.reduce((s, x) => s + x.amount, 0);
      parsedMap.set(matched.student_id, {
        student_id: matched.student_id,
        student_number: matched.student_number,
        student_code: matched.student_code,
        full_name: matched.full_name,
        daily_entries: dayPairs,
        monthly_total: Number(total.toFixed(2)),
        confidence: csvDayCols.length > 0 ? 'HIGH' : 'MEDIUM',
        matched_from: line.slice(0, 60),
        note: 'ถอดตัวเลขจากเอกสาร/ภาพสมุด — กรุณาตรวจสอบก่อนบันทึก',
        selected: true,
      });
    }
  });

  const rows: AnalyzedSavingsRow[] = roster.map((r) => {
    const hit = parsedMap.get(r.student_id);
    if (hit) return hit;
    return {
      student_id: r.student_id,
      student_number: r.student_number,
      student_code: r.student_code,
      full_name: r.full_name,
      daily_entries: [],
      monthly_total: 0,
      confidence: 'LOW',
      matched_from: imageBase64 ? 'รอตรวจกรอกจากภาพด้านซ้าย' : '-',
      note: 'กรอกยอดหรือปรับแก้ไขได้ก่อนยืนยัน',
      selected: false,
    };
  });

  const totalDetectedBaht = rows.reduce((s, x) => s + x.monthly_total, 0);
  return {
    mode: 'smart-parser',
    detectedMonthKey: monthKey,
    rows,
    matchedCount: parsedMap.size,
    totalDetectedBaht,
    note: ai
      ? `ถอดยอดออมได้ ${parsedMap.size} คน รวม ${totalDetectedBaht.toLocaleString('th-TH')} บาท กรุณาตรวจสอบก่อนยืนยันบันทึก`
      : 'พร้อมเทียบภาพสมุดบันทึกเงินออมแบบเคียงข้างแล้ว (ใส่ GEMINI_API_KEY เพื่อให้ AI อ่านลายมือตัวเลขจากภาพอัตโนมัติ 100%)',
  };
}


export interface AnalyzedMilkBrushingRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  days: Record<
    number,
    {
      milk: 'DRANK_FULL' | 'DRANK_PARTIAL' | 'NOT_DRANK' | 'ABSENT';
      brushing: 'BRUSHED' | 'NOT_BRUSHED' | 'ABSENT';
    }
  >;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

/**
 * Analyze a scanned monthly paper sheet (photo / PDF / CSV / text) for School Milk & Brushing Teeth logs.
 * Auto-fills day-by-day statuses for the selected month so teachers verify & confirm before DB save.
 */
export async function analyzeMilkBrushingMonthlyDocument(params: {
  imageBase64?: string;
  mimeType?: string;
  rawText?: string;
  monthKey: string;
  gradeLevel: string;
  daysInMonth: number;
  defaultWeekdays: number[];
  roster: RosterStudentRef[];
  apiKey?: string;
}): Promise<{
  mode: 'gemini-vision' | 'smart-parser';
  detectedMonthKey: string;
  detectedDays: number[];
  rows: AnalyzedMilkBrushingRow[];
  matchedCount: number;
  note: string;
}> {
  const {
    imageBase64,
    mimeType,
    rawText,
    monthKey,
    gradeLevel,
    daysInMonth,
    defaultWeekdays,
    roster,
    apiKey,
  } = params;
  const ai = resolveGeminiClient(apiKey);
  const rosterPromptText = roster
    .map((r) => `เลขที่ ${r.student_number} | รหัส ${r.student_code} | ${r.full_name} (id=${r.student_id})`)
    .join('\n');

  const normMilk = (v: unknown): 'DRANK_FULL' | 'DRANK_PARTIAL' | 'NOT_DRANK' | 'ABSENT' => {
    const s = String(v || '').toUpperCase().trim();
    if (s === 'DRANK_PARTIAL' || /บางส่วน|ครึ่ง|½|0\.5/.test(s)) return 'DRANK_PARTIAL';
    if (s === 'NOT_DRANK' || /ไม่ดื่ม|แพ้นม|✗|✘|X|0/.test(s)) return 'NOT_DRANK';
    if (s === 'ABSENT' || /ขาด|ลา|ข/.test(s)) return 'ABSENT';
    return 'DRANK_FULL';
  };
  const normBrush = (v: unknown): 'BRUSHED' | 'NOT_BRUSHED' | 'ABSENT' => {
    const s = String(v || '').toUpperCase().trim();
    if (s === 'NOT_BRUSHED' || /ไม่แปรง|✗|✘|X|0/.test(s)) return 'NOT_BRUSHED';
    if (s === 'ABSENT' || /ขาด|ลา|ข/.test(s)) return 'ABSENT';
    return 'BRUSHED';
  };

  if (ai && (imageBase64 || rawText)) {
    const inputParts: MultimodalContentPart[] = [
      {
        type: 'text',
        text: `คุณคือ AI ผู้ช่วยครูประจำชั้นโรงเรียนบ้านหาดเค็ด เชี่ยวชาญการอ่านแบบบันทึกการดื่มนมโรงเรียนและการแปรงฟันหลังอาหารกลางวันรายเดือน (เอกสารเปเปอร์ ภาพถ่าย PDF หรือ CSV)
กรุณาวิเคราะห์เอกสารประจำเดือน ${monthKey} ชั้น ${gradeLevel} (มีวันที่ 1–${daysInMonth}) แล้วถอดสถานะรายวันของนักเรียนแต่ละคนโดยจับคู่กับรายชื่อในห้อง:

รายชื่อนักเรียนชั้น ${gradeLevel}:
${rosterPromptText}
${rawText ? `\nข้อความ/ตารางที่ครูแนบ:\n${rawText}\n` : ''}
ข้อกำหนด:
- milk ใช้ค่า: "DRANK_FULL" (ดื่มหมด/✓), "DRANK_PARTIAL" (ดื่มบางส่วน), "NOT_DRANK" (ไม่ดื่ม/✗), "ABSENT" (ขาดเรียน/ข)
- brushing ใช้ค่า: "BRUSHED" (แปรงฟัน/✓), "NOT_BRUSHED" (ไม่แปรง/✗), "ABSENT" (ขาดเรียน/ข) — หากเอกสารบันทึกเฉพาะดื่มนมและมาเรียน ให้ตั้ง brushing="BRUSHED" หรือ "ABSENT" ตามสถานะมาเรียนเพื่อให้ครูตรวจยืนยัน
- ส่งออก JSON ตาม Schema เท่านั้น`,
      },
    ];
    if (imageBase64) inputParts.push(buildMultimodalFilePart(imageBase64, mimeType));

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
              detectedMonthKey: { type: 'string' },
              detectedDays: { type: 'array', items: { type: 'number' } },
              summaryNote: { type: 'string' },
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    student_id: { type: 'string' },
                    student_number: { type: 'number' },
                    student_name: { type: 'string' },
                    daily_logs: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          day: { type: 'number' },
                          milk: { type: 'string' },
                          brushing: { type: 'string' },
                        },
                      },
                    },
                    confidence: { type: 'string' },
                    note: { type: 'string' },
                  },
                },
              },
            },
            required: ['entries'],
          },
        },
      });

      const parsed = parseJsonSafe<{
        detectedMonthKey?: string;
        detectedDays?: number[];
        summaryNote?: string;
        entries: Array<{
          student_id?: string;
          student_number?: number;
          student_name?: string;
          daily_logs?: Array<{ day: number; milk?: string; brushing?: string }>;
          confidence?: string;
          note?: string;
        }>;
      }>(interaction.output_text);

      if (parsed?.entries && parsed.entries.length > 0) {
        const daySet = new Set<number>();
        const byId = new Map<string, AnalyzedMilkBrushingRow>();
        for (const e of parsed.entries) {
          const matched =
            roster.find((r) => e.student_id && r.student_id === e.student_id) ||
            matchStudentFromRoster(roster, e.student_number, undefined, e.student_name);
          if (!matched) continue;
          const daysObj: AnalyzedMilkBrushingRow['days'] = {};
          for (const dl of e.daily_logs || []) {
            const d = Math.round(Number(dl.day));
            if (d >= 1 && d <= daysInMonth) {
              daySet.add(d);
              daysObj[d] = {
                milk: normMilk(dl.milk),
                brushing: normBrush(
                  dl.brushing ?? (normMilk(dl.milk) === 'ABSENT' ? 'ABSENT' : 'BRUSHED')
                ),
              };
            }
          }
          if (Object.keys(daysObj).length > 0) {
            byId.set(matched.student_id, {
              student_id: matched.student_id,
              student_number: matched.student_number,
              student_code: matched.student_code,
              full_name: matched.full_name,
              days: daysObj,
              confidence: e.confidence === 'LOW' ? 'LOW' : 'HIGH',
              matched_from: e.student_name || `เลขที่ ${matched.student_number}`,
              note: e.note || 'ถอดข้อมูลจากเอกสารด้วย Gemini Vision',
              selected: true,
            });
          }
        }
        const detectedDays = Array.from(daySet).sort((a, b) => a - b);
        const finalDays = detectedDays.length > 0 ? detectedDays : defaultWeekdays.slice(0, 5);
        const rows: AnalyzedMilkBrushingRow[] = roster.map((r) => {
          const hit = byId.get(r.student_id);
          if (hit) return hit;
          const fill: AnalyzedMilkBrushingRow['days'] = {};
          for (const d of finalDays) fill[d] = { milk: 'DRANK_FULL', brushing: 'BRUSHED' };
          return {
            student_id: r.student_id,
            student_number: r.student_number,
            student_code: r.student_code,
            full_name: r.full_name,
            days: fill,
            confidence: 'MEDIUM',
            matched_from: 'เติมค่าตั้งต้นเพื่อให้ครูตรวจทาน',
            note: 'กรุณาตรวจสอบเทียบเอกสารจริงก่อนยืนยัน',
            selected: true,
          };
        });
        return {
          mode: 'gemini-vision',
          detectedMonthKey: parsed.detectedMonthKey || monthKey,
          detectedDays: finalDays,
          rows,
          matchedCount: byId.size,
          note:
            parsed.summaryNote ||
            `วิเคราะห์เอกสารดื่มนม–แปรงฟันด้วย Gemini Vision สำเร็จ (${byId.size} คน · ${finalDays.length} วัน) กรุณาตรวจสอบก่อนยืนยัน`,
        };
      }
    } catch (err) {
      console.warn('Gemini analyzeMilkBrushingMonthlyDocument fallback triggered:', err);
    }
  }

  // Smart Parser Fallback for CSV / Text Paper Records
  const lines = normalizeThaiDigits(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const daySet = new Set<number>();
  const parsedMap = new Map<string, AnalyzedMilkBrushingRow>();

  let csvDayCols: Array<{ colIdx: number; day: number }> = [];
  let startIdx = 0;
  if (lines.length >= 2 && /[,\t]/.test(lines[0])) {
    const headerCells = lines[0].split(/[,\t]/).map((c) => c.trim());
    headerCells.forEach((cell, cIdx) => {
      const dm = /^(?:วันที่|ว\.|d)?\s*(\d{1,2})$/i.exec(cell);
      if (dm) {
        const dNum = Number(dm[1]);
        if (dNum >= 1 && dNum <= daysInMonth) {
          csvDayCols.push({ colIdx: cIdx, day: dNum });
          daySet.add(dNum);
        }
      }
    });
    if (csvDayCols.length >= 1) startIdx = 1;
  }

  lines.slice(startIdx).forEach((line, idx) => {
    const daysObj: AnalyzedMilkBrushingRow['days'] = {};
    let hintNo: number | null = null;
    let textOnly = '';

    if (csvDayCols.length > 0 && /[,\t]/.test(line)) {
      const cells = line.split(/[,\t]/).map((c) => c.trim());
      const fNum = Number(cells[0]);
      if (Number.isFinite(fNum) && fNum > 0 && fNum <= roster.length + 5) hintNo = Math.round(fNum);
      textOnly = cells[1] || cells[0] || '';
      for (const col of csvDayCols) {
        const val = (cells[col.colIdx] || '').trim();
        if (!val) continue;
        const [milkToken, brushToken] = val.includes('/') ? val.split('/') : [val, val];
        const mStatus = normMilk(milkToken);
        const bStatus = val.includes('/')
          ? normBrush(brushToken)
          : mStatus === 'ABSENT'
          ? 'ABSENT'
          : normBrush(brushToken);
        daysObj[col.day] = { milk: mStatus, brushing: bStatus };
      }
    } else {
      const lead = /^(\d{1,2})(?:\s|[.)]|$)/.exec(line);
      if (lead) hintNo = Number(lead[1]);
      textOnly = line.replace(/\d+/g, ' ').trim();

      const tokenRe =
        /(?:วันที่|ว\.|d)?\s*(\d{1,2})\s*[:=]?\s*(ดื่มหมด|บางส่วน|ไม่ดื่ม|ไม่แปรง|ขาด|✓|✔|✗|✘|ข|ป|½|1|0)/gi;
      let m: RegExpExecArray | null;
      while ((m = tokenRe.exec(line)) !== null) {
        const d = Number(m[1]);
        const sym = m[2];
        if (d >= 1 && d <= daysInMonth) {
          daySet.add(d);
          const mStatus = /ไม่แปรง/.test(sym) ? 'DRANK_FULL' : normMilk(sym);
          const bStatus = /ไม่แปรง/.test(sym)
            ? 'NOT_BRUSHED'
            : mStatus === 'ABSENT'
            ? 'ABSENT'
            : /ไม่ดื่ม/.test(sym)
            ? 'BRUSHED'
            : normBrush(sym);
          daysObj[d] = { milk: mStatus, brushing: bStatus };
        }
      }
    }

    const matched =
      matchStudentFromRoster(roster, hintNo ?? idx + 1, undefined, textOnly) || roster[idx];
    if (matched && Object.keys(daysObj).length > 0) {
      parsedMap.set(matched.student_id, {
        student_id: matched.student_id,
        student_number: matched.student_number,
        student_code: matched.student_code,
        full_name: matched.full_name,
        days: daysObj,
        confidence: csvDayCols.length > 0 ? 'HIGH' : 'MEDIUM',
        matched_from: line.slice(0, 60),
        note: 'ถอดข้อมูลจากเอกสารรายเดือน — กรุณาตรวจสอบก่อนยืนยัน',
        selected: true,
      });
    }
  });

  const detectedDays =
    daySet.size > 0
      ? Array.from(daySet).sort((a, b) => a - b)
      : defaultWeekdays.slice(0, Math.min(5, defaultWeekdays.length));

  const rows: AnalyzedMilkBrushingRow[] = roster.map((r) => {
    const hit = parsedMap.get(r.student_id);
    const mergedDays: AnalyzedMilkBrushingRow['days'] = {};
    for (const d of detectedDays) {
      mergedDays[d] = hit?.days[d] || { milk: 'DRANK_FULL', brushing: 'BRUSHED' };
    }
    return {
      student_id: r.student_id,
      student_number: r.student_number,
      student_code: r.student_code,
      full_name: r.full_name,
      days: mergedDays,
      confidence: hit ? hit.confidence : 'MEDIUM',
      matched_from: hit ? hit.matched_from : 'เติมค่าตั้งต้น (ดื่มหมด + แปรงฟัน) ให้ครูตรวจแก้ได้ทุกช่อง',
      note: hit ? hit.note : 'คลิกเปลี่ยนสถานะรายวันก่อนยืนยัน',
      selected: true,
    };
  });

  return {
    mode: 'smart-parser',
    detectedMonthKey: monthKey,
    detectedDays,
    rows,
    matchedCount: parsedMap.size > 0 ? parsedMap.size : rows.length,
    note:
      parsedMap.size > 0
        ? `ถอดข้อมูลดื่มนม & แปรงฟันจากเอกสารได้ ${parsedMap.size} คน (${detectedDays.length} วัน) กรุณาตรวจสอบและปรับแก้ก่อนกดยืนยัน`
        : `เตรียมตารางดื่มนม & แปรงฟันรายเดือน (${detectedDays.length} วันเรียน) คู่กับไฟล์เอกสารแล้ว — ครูสามารถคลิกปรับแก้ทุกช่องก่อนยืนยันบันทึก (ใส่ GEMINI_API_KEY เพื่ออ่านลายมือจากภาพ/PDF อัตโนมัติ 100%)`,
  };
}
