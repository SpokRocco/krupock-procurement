import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';
import type { LycheeMatchSource } from '@obec/shared';
import type {
  LycheeAgentConfigEntity,
  LycheeChatLogEntity,
  LycheeKnowledgeDocEntity,
  PlatformDatabase,
} from '../types/storeTypes.js';

import {
  getEffectiveGeminiApiKey,
  synthesizePlatformSpeech,
} from './aiVoicePlatformService.js';

const execFileAsync = promisify(execFile);

const GEMINI_CHAT_MODEL = 'gemini-4-hydrogen';
// gemini-3.8-flash-tts supports Thai (th-TH) + Voice Replication + Voice Design
const GEMINI_TTS_PRIMARY = 'gemini-3.8-flash-tts';
const GEMINI_TTS_FALLBACK = 'gemini-3.8-flash-tts';

function resolveGeminiKey(userApiKey?: string, db?: PlatformDatabase): string {
  return getEffectiveGeminiApiKey(db, userApiKey);
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.+-/*×÷]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildCharNgrams(text: string, n = 3): Set<string> {
  const compact = normalizeText(text).replace(/\s+/g, '');
  const grams = new Set<string>();
  if (compact.length <= n) {
    if (compact) grams.add(compact);
    return grams;
  }
  for (let i = 0; i <= compact.length - n; i += 1) {
    grams.add(compact.slice(i, i + n));
  }
  return grams;
}

export interface ScoredKnowledgeMatch {
  doc: LycheeKnowledgeDocEntity;
  score: number;
}

export function retrieveLycheeKnowledge(
  db: PlatformDatabase,
  question: string,
  topK = 4
): ScoredKnowledgeMatch[] {
  const normQ = normalizeText(question);
  const compactQ = normQ.replace(/\s+/g, '');
  const qGrams = buildCharNgrams(question, 3);

  const activeDocs = (db.lycheeKnowledgeDocs || []).filter((d) => d.is_active);

  // Also inject a live virtual sync doc from CMS siteSettings so updated director/address/tagline are ALWAYS live
  const s = db.siteSettings;
  const virtualDocs: LycheeKnowledgeDocEntity[] = [];
  if (s) {
    const directorLine = s.director_name_th
      ? `ผู้อำนวยการสถานศึกษา คือ ${s.director_name_th}`
      : 'ชื่อผู้อำนวยการสถานศึกษาอยู่ระหว่างอัปเดตโดยผู้ดูแลระบบค่ะ';
    virtualDocs.push({
      id: 'virtual-live-site-settings',
      source_type: 'SCHOOL_CORE',
      category: 'ข้อมูลสดจากระบบ CMS',
      title: `ข้อมูลสดเว็บไซต์ ${s.site_name_th}`,
      content: `${s.site_name_th} (${s.organization_name_th}) คำขวัญ: ${s.tagline_th} ที่อยู่: ${s.footer_config.address} เบอร์โทร: ${s.footer_config.phone || '-'} ${directorLine} ผู้พัฒนา: ${s.footer_config.authorCredit.authorName} (${s.footer_config.authorCredit.authorRole})`,
      keywords: [
        'ผู้อำนวยการ',
        'ผอ',
        'เบอร์โทร',
        'ติดต่อ',
        'ที่อยู่',
        'คำขวัญ',
        'เว็บไซต์',
        s.organization_name_th,
        s.footer_config.authorCredit.authorName,
      ],
      source_url: '',
      drive_file_id: '',
      is_active: true,
      priority: 92,
      hit_count: 0,
      created_by: null,
      created_at: s.updated_at,
      updated_at: s.updated_at,
    });
  }

  const allCandidates = [...activeDocs, ...virtualDocs];

  const scored: ScoredKnowledgeMatch[] = allCandidates.map((doc) => {
    let score = 0;

    // 1. Direct keyword matches (strongest signal for Thai queries without spaces)
    for (const kw of doc.keywords || []) {
      const kNorm = normalizeText(kw).replace(/\s+/g, '');
      if (kNorm.length >= 2 && compactQ.includes(kNorm)) {
        score += 22 + Math.min(kNorm.length, 12);
      }
    }

    // 2. Title overlap
    const titleCompact = normalizeText(doc.title).replace(/\s+/g, '');
    if (compactQ.length >= 3 && titleCompact.includes(compactQ)) {
      score += 30;
    }

    // 3. Character 3-gram similarity against title + content
    const docGrams = buildCharNgrams(`${doc.title} ${doc.content.slice(0, 800)}`, 3);
    let overlap = 0;
    for (const g of qGrams) {
      if (docGrams.has(g)) overlap += 1;
    }
    const ratio = qGrams.size > 0 ? overlap / qGrams.size : 0;
    score += ratio * 45;

    // 4. Priority tie-breaker (small boost only when there is already semantic overlap)
    if (score > 8) {
      score += (doc.priority || 50) * 0.08;
    }

    return { doc, score };
  });

  return scored
    .filter((x) => x.score >= 12)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function trySiriLocalUtility(question: string): { answer: string; matchSource: LycheeMatchSource } | null {
  const q = question.trim();
  const lower = q.toLowerCase();

  // 1. Live Thailand date / time (Siri-style)
  if (/กี่โมง|เวลาเท่า|เวลาตอน|เวลาปัจจุบัน|วันนี้วันอะไร|วันที่เท่า|พ\.ศ\./.test(lower)) {
    const now = new Date();
    const thDate = new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);
    const thTime = new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    return {
      answer: `ตอนนี้เวลา ${thTime} น. ของ${thDate} ค่ะ น้องลิ้นจี่ขอให้วันนี้เป็นวันที่สดใสและสนุกกับการเรียนนะคะ`,
      matchSource: 'SIRI_GENERAL',
    };
  }

  // 2. Simple math helper for elementary/middle school students
  const mathNormalized = q
    .replace(/บวก/g, '+')
    .replace(/ลบ/g, '-')
    .replace(/คูณ|x|X|×/g, '*')
    .replace(/หาร|÷/g, '/');
  const mathMatch = mathNormalized.match(/(\d+(?:\.\d+)?)\s*([+\-*/])\s*(\d+(?:\.\d+)?)/);
  if (mathMatch) {
    const a = Number(mathMatch[1]);
    const op = mathMatch[2];
    const b = Number(mathMatch[3]);
    let result: number | null = null;
    let opTh = '';
    if (op === '+') {
      result = a + b;
      opTh = 'บวก';
    } else if (op === '-') {
      result = a - b;
      opTh = 'ลบ';
    } else if (op === '*') {
      result = a * b;
      opTh = 'คูณ';
    } else if (op === '/') {
      if (b === 0) {
        return {
          answer: 'อุ๊ย! เลขหารด้วยศูนย์ไม่ได้นะคะ ลองเปลี่ยนตัวหารเป็นเลขอื่นแล้วถามน้องลิ้นจี่ใหม่ได้เลยค่ะ',
          matchSource: 'SIRI_GENERAL',
        };
      }
      result = Number((a / b).toFixed(4));
      opTh = 'หารด้วย';
    }
    if (result !== null && Number.isFinite(result)) {
      const formatted = Number.isInteger(result) ? result.toLocaleString('th-TH') : String(result);
      return {
        answer: `${a} ${opTh} ${b} เท่ากับ ${formatted} ค่ะ เก่งมากเลยที่หมั่นฝึกคิดเลข ถ้ามีโจทย์ข้ออื่นถามน้องลิ้นจี่ได้อีกนะคะ`,
        matchSource: 'SIRI_GENERAL',
      };
    }
  }

  // 3. Friendly greeting / thanks
  if (/^(สวัสดี|หวัดดี|ดีจ้า|ฮัลโหล|ทักทาย|น้องลิ้นจี่)\s*[คะค่ะครับจ้า!?]*$/i.test(q)) {
    return {
      answer:
        'สวัสดีค่ะ! น้องลิ้นจี่ดีใจจังเลยที่ได้คุยกันค่ะ วันนี้อยากถามเรื่องโรงเรียนบ้านหาดเค็ด ถามเรื่องเรียน หรือชวนน้องลิ้นจี่คุยเล่นเรื่องอะไรดีคะ',
      matchSource: 'SIRI_GENERAL',
    };
  }

  if (/ขอบคุณ|เก่งมาก|น่ารัก/.test(lower) && q.length <= 40) {
    return {
      answer:
        'ยินดีมาก ๆ เลยค่ะ น้องลิ้นจี่ดีใจที่ได้ช่วยนะคะ ถ้ามีคำถามอะไรอีกเรียกหาน้องลิ้นจี่ได้ตลอดเวลาเลยค่ะ',
      matchSource: 'SIRI_GENERAL',
    };
  }

  return null;
}

export async function generateLycheeReply(params: {
  db: PlatformDatabase;
  question: string;
  sessionId: string;
  speakerName: string;
  studentGrade: string;
  apiKey?: string;
}): Promise<{
  answerTh: string;
  matchedDocs: LycheeKnowledgeDocEntity[];
  matchSource: LycheeMatchSource;
  confidence: number;
}> {
  const { db, question, sessionId, studentGrade, apiKey } = params;
  const config = db.lycheeConfig!;

  // 1. Check Siri local utilities (instant live clock, date, math)
  const localUtil = trySiriLocalUtility(question);
  if (localUtil) {
    return {
      answerTh: localUtil.answer,
      matchedDocs: [],
      matchSource: localUtil.matchSource,
      confidence: 0.98,
    };
  }

  // 2. Retrieve matching Knowledge Base docs + past approved conversations
  const matches = retrieveLycheeKnowledge(db, question, 4);
  const matchedDocs = matches.map((m) => m.doc);
  const topScore = matches[0]?.score || 0;

  // Also grab last 3 turns from this session for conversational continuity
  const recentTurns = (db.lycheeChatLogs || [])
    .filter((l) => l.session_id === sessionId)
    .slice(0, 3)
    .reverse();

  // 3. If Gemini API key is configured (Super Admin DB, user override, or env), use Gemini 4 Hydrogen
  const resolvedKey = resolveGeminiKey(apiKey, db);
  if (resolvedKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: resolvedKey });
      const chatModel = db.aiVoiceConfig?.gemini_chat_model || GEMINI_CHAT_MODEL;
      const kbContext =
        matchedDocs.length > 0
          ? matchedDocs
              .map((d, i) => `[แหล่งข้อมูลที่ ${i + 1}: ${d.title} (${d.category})]\n${d.content}`)
              .join('\n\n')
          : 'ไม่พบเอกสารโรงเรียนที่ตรงโดยตรง (สามารถตอบความรู้ทั่วไปสไตล์ผู้ช่วย Siri สำหรับนักเรียน ป.1–ม.3 ได้เลย)';

      const historyBlock =
        recentTurns.length > 0
          ? recentTurns
              .map((t) => `นักเรียน: ${t.question_th}\nน้องลิ้นจี่: ${t.answer_th}`)
              .join('\n')
          : 'ยังไม่มีประวัติการคุยก่อนหน้าในรอบนี้';

      const promptInput = [
        `ระดับชั้น/บทบาทผู้ถาม: ${studentGrade}`,
        `ข้อมูลพื้นฐานโรงเรียนจากคลังความรู้:\n${kbContext}`,
        `บทสนทนาล่าสุด:\n${historyBlock}`,
        `คำถามล่าสุดจากผู้ใช้งาน: ${question}`,
        `กรุณาตอบเป็นภาษาไทย 100% ด้วยน้ำเสียงสดใสแบบเด็กนักเรียนประถมศึกษา กระชับ ชัดเจน และอบอุ่น`,
      ].join('\n\n');

      const interaction = await ai.interactions.create({
        model: chatModel,
        system_instruction: config.system_prompt_th,
        input: promptInput,
      });

      const outText = (interaction.output_text || '').trim();
      if (outText) {
        const matchSource: LycheeMatchSource =
          matchedDocs.length > 0 && topScore >= 18 ? 'GEMINI_RAG' : 'SIRI_GENERAL';
        return {
          answerTh: outText,
          matchedDocs,
          matchSource,
          confidence: matchedDocs.length > 0 ? Math.min(0.99, 0.72 + topScore / 150) : 0.88,
        };
      }
    } catch (err) {
      console.warn('Lychee Gemini 4 Hydrogen call failed, falling back to KB engine:', err);
    }
  }

  // 4. Deterministic Smart Knowledge Base Fallback (works 100% offline / without API key!)
  if (matches.length > 0 && topScore >= 16) {
    const best = matches[0].doc;
    const cleaned = best.content.trim();
    const politeAnswer = cleaned.endsWith('ค่ะ') || cleaned.endsWith('นะคะ')
      ? cleaned
      : `${cleaned} ค่ะ`;
    return {
      answerTh: politeAnswer,
      matchedDocs,
      matchSource: 'KNOWLEDGE_BASE',
      confidence: Math.min(0.95, 0.65 + topScore / 140),
    };
  }

  // 5. Friendly Thai Elementary Fallback when question is broad and no Gemini API key is set yet
  return {
    answerTh:
      `ขอบคุณที่ถามน้องลิ้นจี่นะคะ เรื่อง "${question.slice(0, 70)}" น้องลิ้นจี่ได้บันทึกคำถามนี้ลงในฐานข้อมูลคลังการเรียนรู้แล้วค่ะ เพื่อให้คุณครูเพิ่มคำตอบเข้าคลังหรือเปิดเชื่อม Gemini AI (โหมด Siri เต็มรูปแบบ) ตอนนี้น้องลิ้นจี่ตอบข้อมูลโรงเรียนบ้านหาดเค็ด ข้อมูลคุณครูปิยะพันธุ์ ขันไร่ โครงงานน้องลิ้นจี่ คิดเลข และบอกวันเวลาได้แม่นยำเลยนะคะ ลองถามดูได้เลยค่ะ!`,
    matchedDocs,
    matchSource: 'SMART_FALLBACK',
    confidence: 0.55,
  };
}

export interface LycheeTtsResult {
  mode: 'gemini-3.8-tts' | 'elevenlabs-tts' | 'botnoi-tts' | 'browser-tts';
  audioBase64?: string;
  mimeType?: string;
  voiceUsed: string;
  pitch: number;
  rate: number;
  note?: string;
}

export async function synthesizeLycheeSpeech(params: {
  text: string;
  config: LycheeAgentConfigEntity;
  db?: PlatformDatabase;
  voiceOverride?: string;
  styleOverride?: string;
  apiKey?: string;
}): Promise<LycheeTtsResult> {
  const { text, config, db, voiceOverride, styleOverride, apiKey } = params;

  // If Super Admin configured a central Voice Provider for Nong Lychee (Gemini Clone / ElevenLabs / Botnoi), use it first!
  if (
    db?.aiVoiceConfig &&
    db.aiVoiceConfig.lychee_use_central_key !== false &&
    db.aiVoiceConfig.lychee_voice_provider !== 'BROWSER_THAI'
  ) {
    const centralRes = await synthesizePlatformSpeech({
      db,
      text,
      target: 'lychee',
      voiceOverride,
      styleOverride,
      apiKeyOverride: apiKey,
    });
    if (centralRes.audioBase64) {
      return {
        mode: centralRes.mode,
        audioBase64: centralRes.audioBase64,
        mimeType: centralRes.mimeType,
        voiceUsed: centralRes.voiceUsed,
        pitch: config.speech_pitch,
        rate: config.speech_rate,
        note: centralRes.note,
      };
    }
  }

  const resolvedKey = resolveGeminiKey(apiKey, db);
  const voiceTarget = (
    voiceOverride ||
    db?.aiVoiceConfig?.lychee_gemini_voice_id ||
    config.custom_voice_id ||
    config.gemini_voice_name ||
    'Leda'
  ).trim();
  const stylePrompt = (styleOverride || config.voice_style_prompt).trim();

  if (config.voice_provider === 'BROWSER_THAI' || !resolvedKey) {
    return {
      mode: 'browser-tts',
      voiceUsed: 'th-TH (Browser SpeechSynthesis)',
      pitch: config.speech_pitch,
      rate: config.speech_rate,
      note: !resolvedKey
        ? 'ใช้เสียงพูดภาษาไทยในเบราว์เซอร์ (ตั้งค่า API Key ในเมนูหลังบ้าน Super Admin เพื่อเปิดเสียง AI)'
        : 'ตั้งค่าให้ใช้เสียงภาษาไทยในเบราว์เซอร์',
    };
  }

  const ai = new GoogleGenAI({ apiKey: resolvedKey, httpOptions: { apiVersion: 'v1beta' } });
  const cleanText = text.replace(/[*#_`]/g, '').trim().slice(0, 1200);
  const models = Array.from(
    new Set([db?.aiVoiceConfig?.gemini_tts_model || GEMINI_TTS_PRIMARY, GEMINI_TTS_FALLBACK])
  );

  for (const model of models) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: cleanText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: stylePrompt,
                  },
                ],
              },
            ],
          },
        ] as never,
        response_format: { type: 'audio' } as never,
        generation_config: {
          speech_config: [{ voice: voiceTarget, language: 'th-TH' }],
        } as never,
      });

      const outAudio = interaction.output_audio;
      if (outAudio?.data) {
        return {
          mode: 'gemini-3.8-tts',
          audioBase64: outAudio.data,
          mimeType: outAudio.mime_type || 'audio/wav',
          voiceUsed: `${model} · ${voiceTarget}`,
          pitch: config.speech_pitch,
          rate: config.speech_rate,
        };
      }
    } catch (err) {
      console.warn(`Gemini TTS failed on ${model}:`, err);
    }
  }

  return {
    mode: 'browser-tts',
    voiceUsed: 'th-TH (Fallback)',
    pitch: config.speech_pitch,
    rate: config.speech_rate,
    note: 'สลับมาใช้เสียงภาษาไทยของเบราว์เซอร์อัตโนมัติ',
  };
}

export async function designLycheeCustomVoice(params: {
  db?: PlatformDatabase;
  displayName?: string;
  personaDescription?: string;
  apiKey?: string;
}): Promise<{
  ok: boolean;
  voiceId?: string;
  sampleAudioBase64?: string;
  mimeType?: string;
  error?: string;
}> {
  const resolvedKey = resolveGeminiKey(params.apiKey, params.db);
  if (!resolvedKey) {
    return {
      ok: false,
      error: 'กรุณาตั้งค่า GEMINI_API_KEY ในระบบหรือกรอก API Key ก่อนสร้างเสียง Voice Design ค่ะ',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: resolvedKey, httpOptions: { apiVersion: 'v1beta' } });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const voicesApi = (ai as any).voices;
    if (!voicesApi || typeof voicesApi.create !== 'function') {
      return {
        ok: false,
        error: 'SDK ปัจจุบันไม่รองรับ voices.create กรุณาใช้เสียง Leda หรือ Zephyr บน Gemini 3.8 TTS ค่ะ',
      };
    }

    const created = await voicesApi.create({
      store: true,
      voice: {
        model: GEMINI_TTS_FALLBACK,
        type: 'prompted',
        display_name: params.displayName || 'Nong Lychee Ban Hat Khet School',
        gender: 'female',
        language_code: 'th-TH',
        prompted: {
          input:
            params.personaDescription ||
            'A bright, cheerful, warm 10-year-old Thai elementary school girl mascot speaking clear, friendly, polite Thai with joyful curiosity.',
        },
      },
    });

    return {
      ok: true,
      voiceId: created?.id || '',
      sampleAudioBase64: created?.sample_audio?.data || '',
      mimeType: created?.sample_audio?.mime_type || 'audio/wav',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถสร้างเสียง Voice Design ได้ในขณะนี้',
    };
  }
}

export function extractGoogleDriveFileId(urlOrId: string): string {
  const raw = urlOrId.trim();
  const dMatch = raw.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (dMatch) return dMatch[1];
  const idParam = raw.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (idParam) return idParam[1];
  const folderMatch = raw.match(/\/folders\/([a-zA-Z0-9_-]{15,})/);
  if (folderMatch) return folderMatch[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(raw)) return raw;
  return '';
}

export async function fetchGoogleDriveDocumentText(urlOrId: string): Promise<{
  fileId: string;
  detectedTitle: string;
  content: string;
  sourceUrl: string;
  method: 'public-export' | 'gdrive-cli';
}> {
  const fileId = extractGoogleDriveFileId(urlOrId);
  if (!fileId) {
    throw new Error('ไม่พบรหัสไฟล์ (File ID) จากลิงก์ Google Drive ที่ระบุ');
  }

  const isSheet = /spreadsheets/i.test(urlOrId);
  const candidateUrls = isSheet
    ? [
        `https://docs.google.com/spreadsheets/d/${fileId}/export?format=csv`,
        `https://docs.google.com/document/d/${fileId}/export?format=txt`,
        `https://drive.google.com/uc?export=download&id=${fileId}`,
      ]
    : [
        `https://docs.google.com/document/d/${fileId}/export?format=txt`,
        `https://docs.google.com/spreadsheets/d/${fileId}/export?format=csv`,
        `https://drive.google.com/uc?export=download&id=${fileId}`,
      ];

  for (const targetUrl of candidateUrls) {
    try {
      const resp = await fetch(targetUrl, {
        redirect: 'follow',
        headers: { 'User-Agent': 'KRUPOCK-NongLychee-Bot/1.0' },
      });
      if (!resp.ok) continue;
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) continue; // Login/permission HTML wall
      const text = (await resp.text()).replace(/^\uFEFF/, '').trim();
      if (text.length >= 20 && !text.startsWith('<!DOCTYPE html')) {
        return {
          fileId,
          detectedTitle: `เอกสาร Google Drive (${fileId.slice(0, 8)})`,
          content: text.slice(0, 24_000),
          sourceUrl: urlOrId.startsWith('http')
            ? urlOrId
            : `https://drive.google.com/file/d/${fileId}/view`,
          method: 'public-export',
        };
      }
    } catch {
      // try next URL
    }
  }

  // Local fallback using connected gdrive CLI (supports user's private Google Drive files!)
  if (!process.env.VERCEL) {
    try {
      const infoRes = await execFileAsync('gdrive', ['readonly', 'info', fileId, '--json'], {
        timeout: 12_000,
      });
      const meta = JSON.parse(infoRes.stdout || '{}') as { name?: string; mimeType?: string };
      const tmpOut = path.join(os.tmpdir(), `lychee-drive-${fileId}-${Date.now()}.txt`);
      const isGoogleDoc = meta.mimeType === 'application/vnd.google-apps.document';
      const isGoogleSheet = meta.mimeType === 'application/vnd.google-apps.spreadsheet';

      if (isGoogleDoc) {
        await execFileAsync('gdrive', ['readonly', 'export', fileId, tmpOut, '--format', 'txt'], {
          timeout: 15_000,
        });
      } else if (isGoogleSheet) {
        await execFileAsync('gdrive', ['readonly', 'export', fileId, tmpOut, '--format', 'csv'], {
          timeout: 15_000,
        });
      } else {
        await execFileAsync('gdrive', ['readonly', 'download', fileId, '--out', tmpOut], {
          timeout: 15_000,
        });
      }

      const text = (await fs.readFile(tmpOut, 'utf8')).replace(/^\uFEFF/, '').trim();
      await fs.unlink(tmpOut).catch(() => {});

      if (text.length >= 10) {
        return {
          fileId,
          detectedTitle: meta.name || `เอกสาร Google Drive (${fileId.slice(0, 8)})`,
          content: text.slice(0, 24_000),
          sourceUrl: urlOrId.startsWith('http')
            ? urlOrId
            : `https://drive.google.com/file/d/${fileId}/view`,
          method: 'gdrive-cli',
        };
      }
    } catch (err) {
      console.warn('Local gdrive CLI fallback failed:', err);
    }
  }

  throw new Error(
    'ไม่สามารถดึงเนื้อหาจากลิงก์ Google Drive นี้ได้ (กรุณาตั้งค่าแชร์ไฟล์เป็น "ทุกคนที่มีลิงก์สามารถอ่านได้" หรือคัดลอกข้อความ/อัปโหลดไฟล์ .txt/.md เข้ามาโดยตรงค่ะ)'
  );
}
