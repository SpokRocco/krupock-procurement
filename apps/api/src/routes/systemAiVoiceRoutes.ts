import { Router } from 'express';
import {
  authenticateJwt,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/authRbac.js';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  clearAudioSynthesisCache,
  ensureAiVoicePlatformDefaults,
  getEffectiveBotnoiToken,
  getEffectiveElevenLabsApiKey,
  getEffectiveGeminiApiKey,
  isVoiceProviderReady,
  maskSecretKey,
  replicateGeminiVoiceFromAudio,
  synthesizePlatformSpeech,
  THAI_GEMINI_CONSENT_PHRASE,
} from '../services/aiVoicePlatformService.js';
import type { AiVoiceProviderType } from '../types/storeTypes.js';

export const systemAiVoiceRouter = Router();

const VALID_PROVIDERS: ReadonlySet<string> = new Set<AiVoiceProviderType>([
  'BROWSER_THAI',
  'GEMINI_VOICE_CLONE',
  'ELEVENLABS_VOICE_CLONE',
  'BOTNOI_VOICE',
]);

function normalizeProvider(v: unknown, fallback: AiVoiceProviderType): AiVoiceProviderType {
  const s = String(v || '').trim().toUpperCase();
  return VALID_PROVIDERS.has(s) ? (s as AiVoiceProviderType) : fallback;
}

// ============================================================================
// 1. PUBLIC STATUS & SAFE SERVER-SIDE TTS PLAYBACK (ZERO SECRETS EXPOSED)
// ============================================================================
systemAiVoiceRouter.get('/public-status', (_req, res) => {
  const db = getDb();
  ensureAiVoicePlatformDefaults(db);
  const talent = isVoiceProviderReady(db, 'talent');
  const lychee = isVoiceProviderReady(db, 'lychee');
  res.json({
    ok: true,
    gemini_configured: Boolean(getEffectiveGeminiApiKey(db)),
    elevenlabs_configured: Boolean(getEffectiveElevenLabsApiKey(db)),
    botnoi_configured: Boolean(getEffectiveBotnoiToken(db)),
    talent,
    lychee,
  });
});

systemAiVoiceRouter.post('/speak', async (req, res) => {
  const db = getDb();
  const text = String(req.body?.text || '').trim();
  const target: 'talent' | 'lychee' = req.body?.target === 'lychee' ? 'lychee' : 'talent';

  if (!text) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุข้อความที่ต้องการให้อ่านออกเสียง' });
    return;
  }

  const audio = await synthesizePlatformSpeech({
    db,
    text: text.slice(0, 600),
    target,
    styleOverride: req.body?.style ? String(req.body.style).slice(0, 240) : undefined,
  });

  res.json({ ok: true, audio });
});

// ============================================================================
// 2. SUPER ADMIN BACKOFFICE: API KEYS & VOICE CLONING (TALENT + NONG LYCHEE)
// ============================================================================
systemAiVoiceRouter.get(
  '/config',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (_req, res) => {
    const db = getDb();
    ensureAiVoicePlatformDefaults(db);
    const cfg = db.aiVoiceConfig!;
    const envGemini = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
    const envEleven = Boolean(process.env.ELEVENLABS_API_KEY);
    const envBotnoi = Boolean(process.env.BOTNOI_TOKEN);

    res.json({
      ok: true,
      consent_phrase_th: THAI_GEMINI_CONSENT_PHRASE,
      config: {
        has_gemini_api_key: Boolean(cfg.gemini_api_key || envGemini),
        gemini_api_key_source: cfg.gemini_api_key ? 'SUPER_ADMIN_DB' : envGemini ? 'SERVER_ENV' : 'NONE',
        gemini_api_key_masked: maskSecretKey(cfg.gemini_api_key),
        gemini_chat_model: cfg.gemini_chat_model,
        gemini_tts_model: cfg.gemini_tts_model,

        has_elevenlabs_api_key: Boolean(cfg.elevenlabs_api_key || envEleven),
        elevenlabs_api_key_source: cfg.elevenlabs_api_key
          ? 'SUPER_ADMIN_DB'
          : envEleven
          ? 'SERVER_ENV'
          : 'NONE',
        elevenlabs_api_key_masked: maskSecretKey(cfg.elevenlabs_api_key),
        elevenlabs_model: cfg.elevenlabs_model,

        has_botnoi_token: Boolean(cfg.botnoi_token || envBotnoi),
        botnoi_token_source: cfg.botnoi_token ? 'SUPER_ADMIN_DB' : envBotnoi ? 'SERVER_ENV' : 'NONE',
        botnoi_token_masked: maskSecretKey(cfg.botnoi_token),

        talent_voice_provider: cfg.talent_voice_provider,
        talent_gemini_voice_id: cfg.talent_gemini_voice_id,
        talent_elevenlabs_voice_id: cfg.talent_elevenlabs_voice_id,
        talent_botnoi_speaker_id: cfg.talent_botnoi_speaker_id,
        talent_voice_style_th: cfg.talent_voice_style_th,

        lychee_use_central_key: cfg.lychee_use_central_key,
        lychee_voice_provider: cfg.lychee_voice_provider,
        lychee_gemini_voice_id: cfg.lychee_gemini_voice_id,
        lychee_elevenlabs_voice_id: cfg.lychee_elevenlabs_voice_id,
        lychee_botnoi_speaker_id: cfg.lychee_botnoi_speaker_id,
        lychee_voice_style_th: cfg.lychee_voice_style_th,

        updated_by: cfg.updated_by,
        updated_at: cfg.updated_at,
      },
      status: {
        talent: isVoiceProviderReady(db, 'talent'),
        lychee: isVoiceProviderReady(db, 'lychee'),
      },
    });
  }
);

systemAiVoiceRouter.put(
  '/config',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    ensureAiVoicePlatformDefaults(db);
    const cur = db.aiVoiceConfig!;
    const b = req.body || {};

    // Update secrets ONLY when a non-empty string is explicitly submitted or explicit clear flag is true
    if (b.clear_gemini_api_key === true) cur.gemini_api_key = '';
    else if (typeof b.gemini_api_key === 'string' && b.gemini_api_key.trim()) {
      cur.gemini_api_key = b.gemini_api_key.trim();
    }

    if (b.clear_elevenlabs_api_key === true) cur.elevenlabs_api_key = '';
    else if (typeof b.elevenlabs_api_key === 'string' && b.elevenlabs_api_key.trim()) {
      cur.elevenlabs_api_key = b.elevenlabs_api_key.trim();
    }

    if (b.clear_botnoi_token === true) cur.botnoi_token = '';
    else if (typeof b.botnoi_token === 'string' && b.botnoi_token.trim()) {
      cur.botnoi_token = b.botnoi_token.trim();
    }

    if (typeof b.gemini_chat_model === 'string' && b.gemini_chat_model.trim()) {
      cur.gemini_chat_model = b.gemini_chat_model.trim();
    }
    if (typeof b.gemini_tts_model === 'string' && b.gemini_tts_model.trim()) {
      cur.gemini_tts_model = b.gemini_tts_model.trim();
    }
    if (typeof b.elevenlabs_model === 'string' && b.elevenlabs_model.trim()) {
      cur.elevenlabs_model = b.elevenlabs_model.trim();
    }

    if (b.talent_voice_provider !== undefined) {
      cur.talent_voice_provider = normalizeProvider(
        b.talent_voice_provider,
        cur.talent_voice_provider
      );
    }
    if (typeof b.talent_gemini_voice_id === 'string') {
      cur.talent_gemini_voice_id = b.talent_gemini_voice_id.trim();
    }
    if (typeof b.talent_elevenlabs_voice_id === 'string') {
      cur.talent_elevenlabs_voice_id = b.talent_elevenlabs_voice_id.trim();
    }
    if (typeof b.talent_botnoi_speaker_id === 'string') {
      cur.talent_botnoi_speaker_id = b.talent_botnoi_speaker_id.trim();
    }
    if (typeof b.talent_voice_style_th === 'string') {
      cur.talent_voice_style_th = b.talent_voice_style_th.trim();
    }

    if (typeof b.lychee_use_central_key === 'boolean') {
      cur.lychee_use_central_key = b.lychee_use_central_key;
    }
    if (b.lychee_voice_provider !== undefined) {
      cur.lychee_voice_provider = normalizeProvider(
        b.lychee_voice_provider,
        cur.lychee_voice_provider
      );
    }
    if (typeof b.lychee_gemini_voice_id === 'string') {
      cur.lychee_gemini_voice_id = b.lychee_gemini_voice_id.trim();
    }
    if (typeof b.lychee_elevenlabs_voice_id === 'string') {
      cur.lychee_elevenlabs_voice_id = b.lychee_elevenlabs_voice_id.trim();
    }
    if (typeof b.lychee_botnoi_speaker_id === 'string') {
      cur.lychee_botnoi_speaker_id = b.lychee_botnoi_speaker_id.trim();
    }
    if (typeof b.lychee_voice_style_th === 'string') {
      cur.lychee_voice_style_th = b.lychee_voice_style_th.trim();
    }

    cur.updated_by = req.authUser!.id;
    cur.updated_at = new Date().toISOString();

    // Automatically synchronize Nong Lychee config so both modules share the updated voice & style
    if (db.lycheeConfig) {
      if (cur.lychee_voice_provider === 'BROWSER_THAI') {
        db.lycheeConfig.voice_provider = 'BROWSER_THAI';
      } else {
        db.lycheeConfig.voice_provider = 'GEMINI_TTS';
      }
      if (cur.lychee_gemini_voice_id) {
        if (cur.lychee_gemini_voice_id.startsWith('voice_')) {
          db.lycheeConfig.custom_voice_id = cur.lychee_gemini_voice_id;
        } else {
          db.lycheeConfig.gemini_voice_name = cur.lychee_gemini_voice_id;
          db.lycheeConfig.custom_voice_id = '';
        }
      }
      if (cur.lychee_voice_style_th) {
        db.lycheeConfig.voice_style_prompt = cur.lychee_voice_style_th;
      }
      db.lycheeConfig.updated_by = req.authUser!.id;
      db.lycheeConfig.updated_at = cur.updated_at;
    }

    clearAudioSynthesisCache();
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'SYSTEM_AI_VOICE',
      'AiVoicePlatformConfig',
      `อัปเดตการตั้งค่า API Key & เสียงพากย์ AI (วัดแวว: ${cur.talent_voice_provider} · น้องลิ้นจี่: ${cur.lychee_voice_provider})`
    );

    res.json({
      ok: true,
      status: {
        talent: isVoiceProviderReady(db, 'talent'),
        lychee: isVoiceProviderReady(db, 'lychee'),
      },
      message: 'บันทึกการตั้งค่า API Key และเสียงพากย์สำหรับระบบวัดแวว + น้องลิ้นจี่ ลงฐานข้อมูลเรียบร้อย',
    });
  }
);

systemAiVoiceRouter.post(
  '/replicate-gemini-voice',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    ensureAiVoicePlatformDefaults(db);
    const b = req.body || {};

    const result = await replicateGeminiVoiceFromAudio({
      db,
      displayName: String(b.display_name || 'เสียงคุณครูโรงเรียนบ้านหาดเค็ด').trim(),
      sourceAudioBase64: String(b.source_audio_base64 || ''),
      sourceMimeType: String(b.source_mime_type || 'audio/wav'),
      consentAudioBase64: String(b.consent_audio_base64 || ''),
      consentMimeType: String(b.consent_mime_type || 'audio/wav'),
    });

    if (!result.ok || !result.voiceId) {
      res.status(400).json(result);
      return;
    }

    const assignTo = String(b.assign_to || 'talent').toLowerCase();
    const cur = db.aiVoiceConfig!;
    if (assignTo === 'talent' || assignTo === 'both') {
      cur.talent_gemini_voice_id = result.voiceId;
      cur.talent_voice_provider = 'GEMINI_VOICE_CLONE';
    }
    if (assignTo === 'lychee' || assignTo === 'both') {
      cur.lychee_gemini_voice_id = result.voiceId;
      cur.lychee_voice_provider = 'GEMINI_VOICE_CLONE';
      if (db.lycheeConfig) {
        db.lycheeConfig.custom_voice_id = result.voiceId;
        db.lycheeConfig.voice_provider = 'GEMINI_TTS';
      }
    }
    cur.updated_by = req.authUser!.id;
    cur.updated_at = new Date().toISOString();
    clearAudioSynthesisCache();
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'SYSTEM_AI_VOICE',
      'GeminiReplicatedVoice',
      `สร้างเสียงโคลน Gemini 3.8 Flash TTS (${result.voiceId}) และกำหนดให้ ${assignTo}`
    );

    res.json({
      ok: true,
      voiceId: result.voiceId,
      assignedTo: assignTo,
    });
  }
);

systemAiVoiceRouter.post(
  '/test-tts',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req, res) => {
    const db = getDb();
    const target: 'talent' | 'lychee' = req.body?.target === 'lychee' ? 'lychee' : 'talent';
    const sampleText =
      String(req.body?.text || '').trim() ||
      (target === 'talent'
        ? 'สวัสดีค่ะนักเรียน วันนี้คุณครูจะพาหนูมาลองสำรวจแววความสามารถพิเศษทั้ง 8 ด้านไปด้วยกันนะคะ'
        : 'สวัสดีค่ะ หนูชื่อน้องลิ้นจี่ ประจำโรงเรียนบ้านหาดเค็ด พร้อมช่วยตอบคำถามและดูแลทุกคนแล้วนะคะ');

    const audio = await synthesizePlatformSpeech({
      db,
      text: sampleText,
      target,
      skipCache: true,
    });

    res.json({ ok: true, audio });
  }
);
