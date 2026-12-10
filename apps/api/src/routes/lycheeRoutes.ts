import { Router } from 'express';
import {
  CreateLycheeKnowledgeSchema,
  LycheeChatRequestSchema,
  LycheeDriveImportSchema,
  LycheeTtsRequestSchema,
  UpdateLycheeConfigSchema,
  UpdateLycheeKnowledgeSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requireRole,
} from '../middleware/authRbac.js';
import {
  designLycheeCustomVoice,
  fetchGoogleDriveDocumentText,
  generateLycheeReply,
  synthesizeLycheeSpeech,
} from '../services/lycheeAiService.js';
import {
  getEffectiveGeminiApiKey,
  isVoiceProviderReady,
} from '../services/aiVoicePlatformService.js';
import type {
  LycheeChatLogEntity,
  LycheeKnowledgeDocEntity,
} from '../types/storeTypes.js';

export const lycheeRouter = Router();

// ---------------------------------------------------------------------------
// PUBLIC ENDPOINTS (Students, Teachers, Parents, Public Visitors)
// ---------------------------------------------------------------------------

lycheeRouter.get('/public', (_req, res) => {
  const db = getDb();
  const cfg = db.lycheeConfig!;
  const activeDocs = (db.lycheeKnowledgeDocs || []).filter((d) => d.is_active);
  const logs = db.lycheeChatLogs || [];

  res.json({
    ok: true,
    config: {
      mascot_name_th: cfg.mascot_name_th,
      mascot_role_th: cfg.mascot_role_th,
      avatar_url: cfg.avatar_url,
      greeting_th: cfg.greeting_th,
      voice_provider: cfg.voice_provider,
      gemini_voice_name: cfg.gemini_voice_name,
      custom_voice_id: cfg.custom_voice_id,
      speech_pitch: cfg.speech_pitch,
      speech_rate: cfg.speech_rate,
      auto_speak: cfg.auto_speak,
      siri_general_mode: cfg.siri_general_mode,
    },
    stats: {
      knowledgeCount: activeDocs.length,
      conversationCount: logs.length,
      driveDocsCount: activeDocs.filter((d) => d.source_type === 'GOOGLE_DRIVE').length,
      geminiConfigured: Boolean(getEffectiveGeminiApiKey(db)),
      centralVoice: isVoiceProviderReady(db, 'lychee'),
    },
    quickPrompts: [
      'แนะนำโรงเรียนบ้านหาดเค็ดหน่อยค่ะ',
      'ผู้จัดทำระบบ KRUPOCK.COM คือใครคะ',
      'น้องลิ้นจี่ทำอะไรได้บ้างคะ',
      'วันนี้วันอะไร กี่โมงแล้วคะ',
      'ช่วยคิดเลข 15 คูณ 12 ให้หน่อยค่ะ',
    ],
  });
});

lycheeRouter.post('/chat', async (req, res) => {
  const parsed = LycheeChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      error: parsed.error.issues[0]?.message || 'คำถามไม่ถูกต้อง',
    });
    return;
  }

  const db = getDb();
  const cfg = db.lycheeConfig!;
  const sessionId = parsed.data.sessionId || `lychee-sess-${Date.now()}`;

  const result = await generateLycheeReply({
    db,
    question: parsed.data.message,
    sessionId,
    speakerName: parsed.data.speakerName,
    studentGrade: parsed.data.studentGrade,
    apiKey: parsed.data.apiKey,
  });

  // Increment hit count on real matched docs
  const matchedIds = result.matchedDocs
    .filter((d) => !d.id.startsWith('virtual-'))
    .map((d) => d.id);
  for (const doc of db.lycheeKnowledgeDocs || []) {
    if (matchedIds.includes(doc.id)) {
      doc.hit_count = (doc.hit_count || 0) + 1;
    }
  }

  let audio = null;
  if (parsed.data.includeAudio) {
    audio = await synthesizeLycheeSpeech({
      db,
      text: result.answerTh,
      config: cfg,
      apiKey: parsed.data.apiKey,
    });
  }

  const chatLog: LycheeChatLogEntity = {
    id: `lychee-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    session_id: sessionId,
    speaker_name: parsed.data.speakerName,
    student_grade: parsed.data.studentGrade,
    question_th: parsed.data.message,
    answer_th: result.answerTh,
    matched_doc_ids: matchedIds,
    match_source: result.matchSource,
    confidence: Number(result.confidence.toFixed(2)),
    helpful_rating: null,
    promoted_to_kb: false,
    audio_generated: Boolean(audio && audio.mode !== 'browser-tts'),
    created_at: new Date().toISOString(),
  };

  db.lycheeChatLogs = [chatLog, ...(db.lycheeChatLogs || [])].slice(0, 300);
  saveDb(db);

  res.json({
    ok: true,
    sessionId,
    chatLog,
    replyText: result.answerTh,
    matchSource: result.matchSource,
    matchedDocs: result.matchedDocs.map((d) => ({
      id: d.id,
      title: d.title,
      category: d.category,
      source_type: d.source_type,
    })),
    audio,
  });
});

lycheeRouter.post('/tts', async (req, res) => {
  const parsed = LycheeTtsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: 'ข้อความสำหรับสร้างเสียงไม่ถูกต้อง' });
    return;
  }
  const db = getDb();
  const audio = await synthesizeLycheeSpeech({
    db,
    text: parsed.data.text,
    config: db.lycheeConfig!,
    voiceOverride: parsed.data.voiceName,
    styleOverride: parsed.data.stylePrompt,
    apiKey: parsed.data.apiKey,
  });
  res.json({ ok: true, audio });
});

lycheeRouter.post('/chats/:id/feedback', (req, res) => {
  const rating = req.body?.rating === 'UP' ? 'UP' : req.body?.rating === 'DOWN' ? 'DOWN' : null;
  if (!rating) {
    res.status(400).json({ ok: false, error: 'ต้องระบุ rating เป็น UP หรือ DOWN' });
    return;
  }
  const db = getDb();
  const item = (db.lycheeChatLogs || []).find((c) => c.id === req.params.id);
  if (!item) {
    res.status(404).json({ ok: false, error: 'ไม่พบประวัติบทสนทนา' });
    return;
  }
  item.helpful_rating = rating;
  saveDb(db);
  res.json({ ok: true, item });
});

// ---------------------------------------------------------------------------
// ADMIN / TEACHER STUDIO ENDPOINTS (Config, Voice Design, Knowledge, Drive, Logs)
// ---------------------------------------------------------------------------

lycheeRouter.get('/config', authenticateJwt, (_req, res) => {
  const db = getDb();
  res.json({
    ok: true,
    config: db.lycheeConfig,
    geminiConfigured: Boolean(getEffectiveGeminiApiKey(db)),
    centralVoice: isVoiceProviderReady(db, 'lychee'),
  });
});

lycheeRouter.put(
  '/config',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpdateLycheeConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลตั้งค่าน้องลิ้นจี่ไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    db.lycheeConfig = {
      ...db.lycheeConfig!,
      ...parsed.data,
      id: 1,
      updated_by: req.authUser!.id,
      updated_at: new Date().toISOString(),
    };
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'LYCHEE_AI',
      'LycheeAgentConfig',
      `อัปเดตบุคลิกและเสียงของ ${db.lycheeConfig.mascot_name_th}`,
      '1'
    );

    res.json({ ok: true, config: db.lycheeConfig });
  }
);

lycheeRouter.post(
  '/voice-design',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const result = await designLycheeCustomVoice({
      db,
      displayName: req.body?.displayName,
      personaDescription: req.body?.personaDescription,
      apiKey: req.body?.apiKey,
    });

    if (!result.ok || !result.voiceId) {
      res.status(400).json(result);
      return;
    }

    db.lycheeConfig!.custom_voice_id = result.voiceId;
    db.lycheeConfig!.voice_provider = 'GEMINI_TTS';
    db.lycheeConfig!.updated_by = req.authUser!.id;
    db.lycheeConfig!.updated_at = new Date().toISOString();
    if (db.aiVoiceConfig) {
      db.aiVoiceConfig.lychee_gemini_voice_id = result.voiceId;
      db.aiVoiceConfig.lychee_voice_provider = 'GEMINI_VOICE_CLONE';
    }
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'LYCHEE_AI',
      'LycheeCustomVoice',
      `สร้างเสียงเฉพาะตัวน้องลิ้นจี่ผ่าน Gemini 3.8 Voice Design (${result.voiceId})`,
      result.voiceId
    );

    res.json({
      ok: true,
      voiceId: result.voiceId,
      sampleAudioBase64: result.sampleAudioBase64,
      mimeType: result.mimeType,
      config: db.lycheeConfig,
    });
  }
);

lycheeRouter.get('/knowledge', authenticateJwt, (_req, res) => {
  const db = getDb();
  const items = [...(db.lycheeKnowledgeDocs || [])].sort(
    (a, b) => b.priority - a.priority || b.updated_at.localeCompare(a.updated_at)
  );
  res.json({ ok: true, items });
});

lycheeRouter.post(
  '/knowledge',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD', 'TEACHER_STAFF'),
  (req: AuthenticatedRequest, res) => {
    const parsed = CreateLycheeKnowledgeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลคลังความรู้ไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const created: LycheeKnowledgeDocEntity = {
      id: `lychee-kb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      source_type: parsed.data.source_type,
      category: parsed.data.category,
      title: parsed.data.title,
      content: parsed.data.content,
      keywords: parsed.data.keywords,
      source_url: parsed.data.source_url || '',
      drive_file_id: parsed.data.drive_file_id || '',
      is_active: parsed.data.is_active,
      priority: parsed.data.priority,
      hit_count: 0,
      created_by: req.authUser!.id,
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.lycheeKnowledgeDocs = [created, ...(db.lycheeKnowledgeDocs || [])];
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'LYCHEE_AI',
      'LycheeKnowledgeDoc',
      `เพิ่มคลังความรู้น้องลิ้นจี่: ${created.title}`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

lycheeRouter.patch(
  '/knowledge/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD', 'TEACHER_STAFF'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpdateLycheeKnowledgeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลแก้ไขไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const list = db.lycheeKnowledgeDocs || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารในคลังความรู้' });
      return;
    }

    const updated: LycheeKnowledgeDocEntity = {
      ...list[idx],
      ...parsed.data,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    db.lycheeKnowledgeDocs = list;
    saveDb(db);

    res.json({ ok: true, item: updated });
  }
);

lycheeRouter.delete(
  '/knowledge/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.lycheeKnowledgeDocs || [];
    const target = list.find((d) => d.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบเอกสารในคลังความรู้' });
      return;
    }

    db.lycheeKnowledgeDocs = list.filter((d) => d.id !== req.params.id);
    saveDb(db);

    logAudit(
      req.authUser!,
      'DELETE',
      'LYCHEE_AI',
      'LycheeKnowledgeDoc',
      `ลบคลังความรู้น้องลิ้นจี่: ${target.title}`,
      target.id
    );

    res.json({ ok: true, deletedId: target.id });
  }
);

lycheeRouter.post(
  '/knowledge/import-drive',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD', 'TEACHER_STAFF'),
  async (req: AuthenticatedRequest, res) => {
    const parsed = LycheeDriveImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ลิงก์ Google Drive ไม่ถูกต้อง',
      });
      return;
    }

    try {
      const fetched = await fetchGoogleDriveDocumentText(parsed.data.urlOrFileId);
      const db = getDb();
      const nowIso = new Date().toISOString();

      const finalTitle = parsed.data.title?.trim() || fetched.detectedTitle;
      const autoKeywords = Array.from(
        new Set([
          ...parsed.data.keywords,
          ...finalTitle
            .split(/[\s\-_|/(),]+/)
            .map((w) => w.trim())
            .filter((w) => w.length >= 2)
            .slice(0, 8),
        ])
      );

      // Update existing doc if same drive_file_id was imported earlier
      const list = db.lycheeKnowledgeDocs || [];
      const existingIdx = list.findIndex((d) => d.drive_file_id === fetched.fileId);

      let savedDoc: LycheeKnowledgeDocEntity;
      if (existingIdx >= 0) {
        savedDoc = {
          ...list[existingIdx],
          title: finalTitle,
          category: parsed.data.category,
          content: fetched.content,
          keywords: autoKeywords,
          source_url: fetched.sourceUrl,
          is_active: true,
          updated_at: nowIso,
        };
        list[existingIdx] = savedDoc;
        db.lycheeKnowledgeDocs = list;
      } else {
        savedDoc = {
          id: `lychee-drive-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          source_type: 'GOOGLE_DRIVE',
          category: parsed.data.category,
          title: finalTitle,
          content: fetched.content,
          keywords: autoKeywords,
          source_url: fetched.sourceUrl,
          drive_file_id: fetched.fileId,
          is_active: true,
          priority: 88,
          hit_count: 0,
          created_by: req.authUser!.id,
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.lycheeKnowledgeDocs = [savedDoc, ...list];
      }

      saveDb(db);

      logAudit(
        req.authUser!,
        'CREATE',
        'LYCHEE_AI',
        'LycheeDriveImport',
        `ดึงเอกสารจาก Google Drive เข้าคลังน้องลิ้นจี่: ${savedDoc.title} (${fetched.method})`,
        savedDoc.id
      );

      res.status(201).json({
        ok: true,
        item: savedDoc,
        method: fetched.method,
        charCount: fetched.content.length,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'ดึงข้อมูลจาก Google Drive ไม่สำเร็จ',
      });
    }
  }
);

lycheeRouter.get('/chats', authenticateJwt, (_req, res) => {
  const db = getDb();
  res.json({
    ok: true,
    items: db.lycheeChatLogs || [],
  });
});

lycheeRouter.post(
  '/chats/:id/promote',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD', 'TEACHER_STAFF'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const chat = (db.lycheeChatLogs || []).find((c) => c.id === req.params.id);
    if (!chat) {
      res.status(404).json({ ok: false, error: 'ไม่พบประวัติบทสนทนา' });
      return;
    }

    const customAnswer =
      typeof req.body?.refinedAnswer === 'string' && req.body.refinedAnswer.trim()
        ? req.body.refinedAnswer.trim()
        : chat.answer_th;
    const customKeywords: string[] = Array.isArray(req.body?.keywords)
      ? req.body.keywords.filter((x: unknown) => typeof x === 'string' && x.trim())
      : chat.question_th
          .split(/[\s?!.,]+/)
          .map((w) => w.trim())
          .filter((w) => w.length >= 2)
          .slice(0, 8);

    const nowIso = new Date().toISOString();
    const kbDoc: LycheeKnowledgeDocEntity = {
      id: `lychee-qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      source_type: 'CONVERSATION_QA',
      category: `เรียนรู้จากการคุย (${chat.student_grade})`,
      title: `คำถามนักเรียน: ${chat.question_th.slice(0, 120)}`,
      content: customAnswer,
      keywords: customKeywords.length > 0 ? customKeywords : [chat.question_th.slice(0, 40)],
      source_url: '',
      drive_file_id: '',
      is_active: true,
      priority: 96,
      hit_count: 1,
      created_by: req.authUser!.id,
      created_at: nowIso,
      updated_at: nowIso,
    };

    chat.promoted_to_kb = true;
    chat.answer_th = customAnswer;
    db.lycheeKnowledgeDocs = [kbDoc, ...(db.lycheeKnowledgeDocs || [])];
    saveDb(db);

    logAudit(
      req.authUser!,
      'APPROVE',
      'LYCHEE_AI',
      'LycheeKnowledgeDoc',
      `บันทึกคำถาม-คำตอบจากการคุยจริงเข้าคลังน้องลิ้นจี่: ${chat.question_th.slice(0, 60)}`,
      kbDoc.id
    );

    res.status(201).json({ ok: true, chat, knowledgeDoc: kbDoc });
  }
);

lycheeRouter.delete(
  '/chats/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD'),
  (req, res) => {
    const db = getDb();
    db.lycheeChatLogs = (db.lycheeChatLogs || []).filter((c) => c.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true, deletedId: req.params.id });
  }
);
