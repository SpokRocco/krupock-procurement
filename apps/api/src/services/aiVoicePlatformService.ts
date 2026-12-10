import { GoogleGenAI } from '@google/genai';
import type {
  AiVoicePlatformConfigEntity,
  AiVoiceProviderType,
  PlatformDatabase,
} from '../types/storeTypes.js';

export const THAI_GEMINI_CONSENT_PHRASE =
  'ฉันเป็นเจ้าของเสียงนี้ และฉันยินยอมให้ Google ใช้เสียงนี้เพื่อสร้างแบบจำลองเสียงสังเคราะห์';

export function ensureAiVoicePlatformDefaults(db: PlatformDatabase): boolean {
  if (db.aiVoiceConfig) {
    let patched = false;
    if (!db.aiVoiceConfig.gemini_chat_model) {
      db.aiVoiceConfig.gemini_chat_model = 'gemini-4-hydrogen';
      patched = true;
    }
    if (!db.aiVoiceConfig.gemini_tts_model) {
      db.aiVoiceConfig.gemini_tts_model = 'gemini-3.8-flash-tts';
      patched = true;
    }
    if (!db.aiVoiceConfig.elevenlabs_model) {
      db.aiVoiceConfig.elevenlabs_model = 'eleven_multilingual_v2';
      patched = true;
    }
    return patched;
  }

  const nowIso = new Date().toISOString();
  db.aiVoiceConfig = {
    gemini_api_key: '',
    gemini_chat_model: 'gemini-4-hydrogen',
    gemini_tts_model: 'gemini-3.8-flash-tts',
    elevenlabs_api_key: '',
    elevenlabs_model: 'eleven_multilingual_v2',
    botnoi_token: '',
    talent_voice_provider: 'BROWSER_THAI',
    talent_gemini_voice_id: '',
    talent_elevenlabs_voice_id: '',
    talent_botnoi_speaker_id: '1',
    talent_voice_style_th:
      'warm, gentle, encouraging Thai school teacher reading a question clearly and slowly for elementary students',
    lychee_use_central_key: true,
    lychee_voice_provider: 'BROWSER_THAI',
    lychee_gemini_voice_id: db.lycheeConfig?.custom_voice_id || db.lycheeConfig?.gemini_voice_name || 'Leda',
    lychee_elevenlabs_voice_id: '',
    lychee_botnoi_speaker_id: '1',
    lychee_voice_style_th:
      db.lycheeConfig?.voice_style_prompt ||
      'cheerful, bright, cute, polite young Thai elementary school girl student voice, warm and clear pronunciation',
    updated_by: null,
    updated_at: nowIso,
  };
  return true;
}

export function getEffectiveGeminiApiKey(
  db?: PlatformDatabase,
  overrideApiKey?: string
): string {
  const fromOverride = (overrideApiKey || '').trim();
  if (fromOverride) return fromOverride;
  const fromDb = (db?.aiVoiceConfig?.gemini_api_key || '').trim();
  if (fromDb) return fromDb;
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export function getEffectiveElevenLabsApiKey(db?: PlatformDatabase): string {
  return (
    (db?.aiVoiceConfig?.elevenlabs_api_key || '').trim() ||
    (process.env.ELEVENLABS_API_KEY || '').trim()
  );
}

export function getEffectiveBotnoiToken(db?: PlatformDatabase): string {
  return (
    (db?.aiVoiceConfig?.botnoi_token || '').trim() ||
    (process.env.BOTNOI_TOKEN || '').trim()
  );
}

export function maskSecretKey(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••••••${s.slice(-4)}`;
}

// Lightweight in-memory LRU audio cache so repeated OBEC question reads cost 0 repeat API calls
interface CachedAudioClip {
  audioBase64: string;
  mimeType: string;
  provider: string;
  voiceUsed: string;
  createdAt: number;
}

const AUDIO_CACHE = new Map<string, CachedAudioClip>();
const MAX_AUDIO_CACHE_ITEMS = 220;

function getCachedClip(key: string): CachedAudioClip | null {
  const hit = AUDIO_CACHE.get(key);
  if (!hit) return null;
  // Move to MRU position
  AUDIO_CACHE.delete(key);
  AUDIO_CACHE.set(key, hit);
  return hit;
}

function setCachedClip(key: string, clip: CachedAudioClip): void {
  if (AUDIO_CACHE.size >= MAX_AUDIO_CACHE_ITEMS) {
    const oldestKey = AUDIO_CACHE.keys().next().value;
    if (oldestKey) AUDIO_CACHE.delete(oldestKey);
  }
  AUDIO_CACHE.set(key, clip);
}

export function clearAudioSynthesisCache(): void {
  AUDIO_CACHE.clear();
}

export interface PlatformSpeechResult {
  mode: 'gemini-3.8-tts' | 'elevenlabs-tts' | 'botnoi-tts' | 'browser-tts';
  provider: AiVoiceProviderType;
  audioBase64?: string;
  mimeType?: string;
  voiceUsed: string;
  cached?: boolean;
  note?: string;
}

export function isVoiceProviderReady(
  db: PlatformDatabase,
  target: 'talent' | 'lychee'
): { ready: boolean; provider: AiVoiceProviderType; voiceLabel: string } {
  ensureAiVoicePlatformDefaults(db);
  const cfg = db.aiVoiceConfig!;
  const provider = target === 'talent' ? cfg.talent_voice_provider : cfg.lychee_voice_provider;

  if (provider === 'GEMINI_VOICE_CLONE') {
    const key = getEffectiveGeminiApiKey(db);
    const voiceId = (
      target === 'talent'
        ? cfg.talent_gemini_voice_id || 'Aoede'
        : cfg.lychee_gemini_voice_id || 'Leda'
    ).trim();
    return {
      ready: Boolean(key && voiceId),
      provider,
      voiceLabel: voiceId.startsWith('voice_')
        ? `เสียงโคลน Gemini (${voiceId.slice(0, 14)}…)`
        : `Gemini 3.8 TTS (${voiceId})`,
    };
  }
  if (provider === 'ELEVENLABS_VOICE_CLONE') {
    const key = getEffectiveElevenLabsApiKey(db);
    const voiceId = (
      target === 'talent' ? cfg.talent_elevenlabs_voice_id : cfg.lychee_elevenlabs_voice_id
    ).trim();
    return {
      ready: Boolean(key && voiceId),
      provider,
      voiceLabel: voiceId ? `เสียงโคลน ElevenLabs (${voiceId.slice(0, 10)}…)` : 'ElevenLabs',
    };
  }
  if (provider === 'BOTNOI_VOICE') {
    const token = getEffectiveBotnoiToken(db);
    const speaker = (
      target === 'talent' ? cfg.talent_botnoi_speaker_id : cfg.lychee_botnoi_speaker_id
    ).trim();
    return {
      ready: Boolean(token && speaker),
      provider,
      voiceLabel: `Botnoi Voice (Speaker ${speaker || '1'})`,
    };
  }
  return {
    ready: true,
    provider: 'BROWSER_THAI',
    voiceLabel: 'เสียงภาษาไทยเบราว์เซอร์ (ฟรี)',
  };
}

export async function synthesizePlatformSpeech(params: {
  db: PlatformDatabase;
  text: string;
  target: 'talent' | 'lychee';
  voiceOverride?: string;
  styleOverride?: string;
  apiKeyOverride?: string;
  skipCache?: boolean;
}): Promise<PlatformSpeechResult> {
  const { db, target, voiceOverride, styleOverride, apiKeyOverride, skipCache } = params;
  ensureAiVoicePlatformDefaults(db);
  const cfg = db.aiVoiceConfig!;
  const cleanText = String(params.text || '')
    .replace(/[*#_`]/g, '')
    .trim()
    .slice(0, 800);

  if (!cleanText) {
    return {
      mode: 'browser-tts',
      provider: 'BROWSER_THAI',
      voiceUsed: 'th-TH (Empty)',
    };
  }

  const provider: AiVoiceProviderType =
    target === 'talent' ? cfg.talent_voice_provider : cfg.lychee_voice_provider;

  if (provider === 'BROWSER_THAI') {
    return {
      mode: 'browser-tts',
      provider: 'BROWSER_THAI',
      voiceUsed: 'th-TH (Browser SpeechSynthesis)',
      note: 'ใช้เสียงภาษาไทยของเบราว์เซอร์ (ตั้งค่า API Key ฝั่ง Super Admin เพื่อใช้เสียงโคลนคุณครู)',
    };
  }

  // 1) GOOGLE GEMINI 3.8 FLASH TTS (Supports Thai + Replicated voice_... ID!)
  if (provider === 'GEMINI_VOICE_CLONE') {
    const apiKey = getEffectiveGeminiApiKey(db, apiKeyOverride);
    const voiceId = (
      voiceOverride ||
      (target === 'talent'
        ? cfg.talent_gemini_voice_id || 'Aoede'
        : cfg.lychee_gemini_voice_id || db.lycheeConfig?.custom_voice_id || db.lycheeConfig?.gemini_voice_name || 'Leda')
    ).trim();
    const stylePrompt = (
      styleOverride ||
      (target === 'talent' ? cfg.talent_voice_style_th : cfg.lychee_voice_style_th)
    ).trim();
    // Always prefer gemini-3.8-flash-tts because it supports Thai (th-TH) + Voice Replication
    const model = (cfg.gemini_tts_model || 'gemini-3.8-flash-tts').trim();

    if (!apiKey) {
      return {
        mode: 'browser-tts',
        provider: 'BROWSER_THAI',
        voiceUsed: 'th-TH (Fallback)',
        note: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในเมนูหลังบ้าน Super Admin',
      };
    }

    const cacheKey = `gem:${model}:${voiceId}:${stylePrompt}:${cleanText}`;
    if (!skipCache) {
      const hit = getCachedClip(cacheKey);
      if (hit) {
        return {
          mode: 'gemini-3.8-tts',
          provider: 'GEMINI_VOICE_CLONE',
          audioBase64: hit.audioBase64,
          mimeType: hit.mimeType,
          voiceUsed: hit.voiceUsed,
          cached: true,
        };
      }
    }

    try {
      const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
      const interaction = await ai.interactions.create({
        model,
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: cleanText,
                annotations: stylePrompt
                  ? [{ type: 'speech_metadata', style: stylePrompt }]
                  : undefined,
              },
            ],
          },
        ] as never,
        response_format: { type: 'audio' } as never,
        generation_config: {
          speech_config: [{ voice: voiceId, language: 'th-TH' }],
        } as never,
      });

      const outAudio = interaction.output_audio;
      if (outAudio?.data) {
        const mimeType = outAudio.mime_type || 'audio/wav';
        const voiceUsed = `${model} · ${voiceId}`;
        setCachedClip(cacheKey, {
          audioBase64: outAudio.data,
          mimeType,
          provider: 'GEMINI_VOICE_CLONE',
          voiceUsed,
          createdAt: Date.now(),
        });
        return {
          mode: 'gemini-3.8-tts',
          provider: 'GEMINI_VOICE_CLONE',
          audioBase64: outAudio.data,
          mimeType,
          voiceUsed,
          cached: false,
        };
      }
    } catch (err) {
      console.warn('Gemini 3.8 Flash TTS synthesis failed:', err);
      return {
        mode: 'browser-tts',
        provider: 'BROWSER_THAI',
        voiceUsed: 'th-TH (Fallback)',
        note: `เรียกเสียง Gemini 3.8 TTS ไม่สำเร็จ (${
          err instanceof Error ? err.message.slice(0, 120) : 'Error'
        }) — สลับมาใช้เสียงเบราว์เซอร์อัตโนมัติ`,
      };
    }
  }

  // 2) ELEVENLABS INSTANT VOICE CLONING (eleven_multilingual_v2 / eleven_v3)
  if (provider === 'ELEVENLABS_VOICE_CLONE') {
    const apiKey = getEffectiveElevenLabsApiKey(db);
    const voiceId = (
      voiceOverride ||
      (target === 'talent' ? cfg.talent_elevenlabs_voice_id : cfg.lychee_elevenlabs_voice_id)
    ).trim();
    const modelId = (cfg.elevenlabs_model || 'eleven_multilingual_v2').trim();

    if (!apiKey || !voiceId) {
      return {
        mode: 'browser-tts',
        provider: 'BROWSER_THAI',
        voiceUsed: 'th-TH (Fallback)',
        note: 'กรุณาตั้งค่า ElevenLabs API Key และ Voice ID ในเมนูหลังบ้าน Super Admin',
      };
    }

    const cacheKey = `el:${modelId}:${voiceId}:${cleanText}`;
    if (!skipCache) {
      const hit = getCachedClip(cacheKey);
      if (hit) {
        return {
          mode: 'elevenlabs-tts',
          provider: 'ELEVENLABS_VOICE_CLONE',
          audioBase64: hit.audioBase64,
          mimeType: hit.mimeType,
          voiceUsed: hit.voiceUsed,
          cached: true,
        };
      }
    }

    try {
      const resp = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: cleanText,
            model_id: modelId,
            voice_settings: {
              stability: 0.52,
              similarity_boost: 0.82,
              style: 0.2,
              use_speaker_boost: true,
            },
          }),
        }
      );

      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => '');
        throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 120)}`);
      }
      const arrBuf = await resp.arrayBuffer();
      const audioBase64 = Buffer.from(arrBuf).toString('base64');
      const voiceUsed = `ElevenLabs (${modelId} · ${voiceId.slice(0, 10)})`;
      setCachedClip(cacheKey, {
        audioBase64,
        mimeType: 'audio/mpeg',
        provider: 'ELEVENLABS_VOICE_CLONE',
        voiceUsed,
        createdAt: Date.now(),
      });
      return {
        mode: 'elevenlabs-tts',
        provider: 'ELEVENLABS_VOICE_CLONE',
        audioBase64,
        mimeType: 'audio/mpeg',
        voiceUsed,
        cached: false,
      };
    } catch (err) {
      console.warn('ElevenLabs TTS failed:', err);
      return {
        mode: 'browser-tts',
        provider: 'BROWSER_THAI',
        voiceUsed: 'th-TH (Fallback)',
        note: `เรียกเสียง ElevenLabs ไม่สำเร็จ (${
          err instanceof Error ? err.message.slice(0, 120) : 'Error'
        }) — สลับมาใช้เสียงเบราว์เซอร์อัตโนมัติ`,
      };
    }
  }

  // 3) BOTNOI VOICE (Thai Native Voice Cloning)
  if (provider === 'BOTNOI_VOICE') {
    const token = getEffectiveBotnoiToken(db);
    const speaker = (
      voiceOverride ||
      (target === 'talent' ? cfg.talent_botnoi_speaker_id : cfg.lychee_botnoi_speaker_id) ||
      '1'
    ).trim();

    if (!token) {
      return {
        mode: 'browser-tts',
        provider: 'BROWSER_THAI',
        voiceUsed: 'th-TH (Fallback)',
        note: 'กรุณาตั้งค่า Botnoi Token ในเมนูหลังบ้าน Super Admin',
      };
    }

    const cacheKey = `bn:${speaker}:${cleanText}`;
    if (!skipCache) {
      const hit = getCachedClip(cacheKey);
      if (hit) {
        return {
          mode: 'botnoi-tts',
          provider: 'BOTNOI_VOICE',
          audioBase64: hit.audioBase64,
          mimeType: hit.mimeType,
          voiceUsed: hit.voiceUsed,
          cached: true,
        };
      }
    }

    try {
      const resp = await fetch('https://api-voice.botnoi.ai/openapi/v1/generate_audio', {
        method: 'POST',
        headers: {
          'Botnoi-Token': token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: cleanText,
          speaker,
          volume: 1,
          speed: 1,
          type_media: 'mp3',
          save_file: 'true',
          language: 'th',
        }),
      });
      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => '');
        throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 120)}`);
      }
      const data = (await resp.json()) as { audio_url?: string; message?: string };
      if (!data.audio_url) throw new Error(data.message || 'Botnoi ไม่ได้ส่ง audio_url กลับมา');
      const audioResp = await fetch(data.audio_url);
      if (!audioResp.ok) throw new Error(`ดาวน์โหลดเสียง Botnoi ไม่สำเร็จ (${audioResp.status})`);
      const arrBuf = await audioResp.arrayBuffer();
      const audioBase64 = Buffer.from(arrBuf).toString('base64');
      const voiceUsed = `Botnoi Voice (Speaker ${speaker})`;
      setCachedClip(cacheKey, {
        audioBase64,
        mimeType: 'audio/mpeg',
        provider: 'BOTNOI_VOICE',
        voiceUsed,
        createdAt: Date.now(),
      });
      return {
        mode: 'botnoi-tts',
        provider: 'BOTNOI_VOICE',
        audioBase64,
        mimeType: 'audio/mpeg',
        voiceUsed,
        cached: false,
      };
    } catch (err) {
      console.warn('Botnoi TTS failed:', err);
      return {
        mode: 'browser-tts',
        provider: 'BROWSER_THAI',
        voiceUsed: 'th-TH (Fallback)',
        note: `เรียกเสียง Botnoi ไม่สำเร็จ (${
          err instanceof Error ? err.message.slice(0, 120) : 'Error'
        }) — สลับมาใช้เสียงเบราว์เซอร์อัตโนมัติ`,
      };
    }
  }

  return {
    mode: 'browser-tts',
    provider: 'BROWSER_THAI',
    voiceUsed: 'th-TH (Fallback)',
  };
}

/**
 * Replicates a real human speaker's voice (e.g. Teacher's own voice) using Gemini 3.8 Flash TTS
 * Voice Replication API (POST /v1beta/voices with store=true).
 */
export async function replicateGeminiVoiceFromAudio(params: {
  db: PlatformDatabase;
  displayName: string;
  sourceAudioBase64: string;
  sourceMimeType: string;
  consentAudioBase64: string;
  consentMimeType: string;
}): Promise<{ ok: boolean; voiceId?: string; error?: string }> {
  const apiKey = getEffectiveGeminiApiKey(params.db);
  if (!apiKey) {
    return {
      ok: false,
      error: 'กรุณาบันทึก GEMINI_API_KEY (Paid Tier 1 ขึ้นไป) ในเมนูหลังบ้าน Super Admin ก่อนสร้างเสียงโคลนครับ',
    };
  }

  const cleanSource = params.sourceAudioBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const cleanConsent = params.consentAudioBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanSource || !cleanConsent) {
    return {
      ok: false,
      error: 'กรุณาแนบทั้งไฟล์เสียงตัวอย่าง (10–30 วินาที) และไฟล์เสียงอ่านประโยคยืนยันตัวตนภาษาไทยครับ',
    };
  }

  try {
    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/voices', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        store: true,
        voice: {
          model: 'gemini-3.8-flash-tts',
          type: 'replicated',
          display_name: params.displayName || 'KRUPOCK Teacher Custom Voice',
          replicated: {
            source_audio: {
              mime_type: params.sourceMimeType || 'audio/wav',
              data: cleanSource,
            },
            consent_audio: {
              mime_type: params.consentMimeType || 'audio/wav',
              data: cleanConsent,
            },
          },
        },
      }),
    });

    const json = (await resp.json().catch(() => ({}))) as {
      id?: string;
      name?: string;
      error?: { message?: string };
    };
    if (!resp.ok) {
      return {
        ok: false,
        error:
          json?.error?.message ||
          `Gemini Voice Replication ตอบกลับ HTTP ${resp.status} (ตรวจสอบว่าเป็นไฟล์ WAV 24kHz mono และ Paid Tier 1 ขึ้นไป)`,
      };
    }

    const voiceId = json.id || json.name || '';
    if (!voiceId) {
      return { ok: false, error: 'ไม่ได้รับ voice_id จาก Google Gemini API' };
    }

    return { ok: true, voiceId };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Gemini Voice Replication API ได้',
    };
  }
}
