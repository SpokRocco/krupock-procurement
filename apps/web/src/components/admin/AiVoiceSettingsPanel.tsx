import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Mic,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { pickThaiBrightVoice } from '../NongLycheePopupWindow';

type AiVoiceProviderType =
  | 'BROWSER_THAI'
  | 'GEMINI_VOICE_CLONE'
  | 'ELEVENLABS_VOICE_CLONE'
  | 'BOTNOI_VOICE';

interface AdminAiVoiceConfigResponse {
  ok: boolean;
  consent_phrase_th: string;
  config: {
    has_gemini_api_key: boolean;
    gemini_api_key_source: 'SUPER_ADMIN_DB' | 'SERVER_ENV' | 'NONE';
    gemini_api_key_masked: string;
    gemini_chat_model: string;
    gemini_tts_model: string;
    has_elevenlabs_api_key: boolean;
    elevenlabs_api_key_source: 'SUPER_ADMIN_DB' | 'SERVER_ENV' | 'NONE';
    elevenlabs_api_key_masked: string;
    elevenlabs_model: string;
    has_botnoi_token: boolean;
    botnoi_token_source: 'SUPER_ADMIN_DB' | 'SERVER_ENV' | 'NONE';
    botnoi_token_masked: string;
    talent_voice_provider: AiVoiceProviderType;
    talent_gemini_voice_id: string;
    talent_elevenlabs_voice_id: string;
    talent_botnoi_speaker_id: string;
    talent_voice_style_th: string;
    lychee_use_central_key: boolean;
    lychee_voice_provider: AiVoiceProviderType;
    lychee_gemini_voice_id: string;
    lychee_elevenlabs_voice_id: string;
    lychee_botnoi_speaker_id: string;
    lychee_voice_style_th: string;
    updated_at: string;
  };
  status: {
    talent: { ready: boolean; provider: AiVoiceProviderType; voiceLabel: string };
    lychee: { ready: boolean; provider: AiVoiceProviderType; voiceLabel: string };
  };
}

function readFileAsBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve({ base64, mimeType: file.type || 'audio/wav' });
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์เสียงได้'));
    reader.readAsDataURL(file);
  });
}

export const AiVoiceSettingsPanel: React.FC<{ onToast?: (msg: string) => void }> = ({
  onToast,
}) => {
  const qc = useQueryClient();

  // Secret input fields (empty = keep saved value on server)
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [elevenKeyInput, setElevenKeyInput] = useState('');
  const [botnoiTokenInput, setBotnoiTokenInput] = useState('');

  // Editable config fields
  const [geminiChatModel, setGeminiChatModel] = useState('gemini-4-hydrogen');
  const [geminiTtsModel, setGeminiTtsModel] = useState('gemini-3.8-flash-tts');
  const [elevenModel, setElevenModel] = useState('eleven_multilingual_v2');

  const [talentProvider, setTalentProvider] = useState<AiVoiceProviderType>('BROWSER_THAI');
  const [talentGeminiVoiceId, setTalentGeminiVoiceId] = useState('');
  const [talentElevenVoiceId, setTalentElevenVoiceId] = useState('');
  const [talentBotnoiSpeakerId, setTalentBotnoiSpeakerId] = useState('1');
  const [talentStyle, setTalentStyle] = useState(
    'warm, gentle, encouraging Thai school teacher reading a question clearly and slowly for elementary students'
  );

  const [lycheeUseCentralKey, setLycheeUseCentralKey] = useState(true);
  const [lycheeProvider, setLycheeProvider] = useState<AiVoiceProviderType>('BROWSER_THAI');
  const [lycheeGeminiVoiceId, setLycheeGeminiVoiceId] = useState('Leda');
  const [lycheeElevenVoiceId, setLycheeElevenVoiceId] = useState('');
  const [lycheeBotnoiSpeakerId, setLycheeBotnoiSpeakerId] = useState('1');
  const [lycheeStyle, setLycheeStyle] = useState(
    'cheerful, bright, cute, polite young Thai elementary school girl student voice, warm and clear pronunciation'
  );

  // Gemini Voice Replication studio state
  const [cloneDisplayName, setCloneDisplayName] = useState('เสียงคุณครูปิยะพันธุ์ โรงเรียนบ้านหาดเค็ด');
  const [cloneAssignTo, setCloneAssignTo] = useState<'talent' | 'lychee' | 'both'>('talent');
  const [sourceAudio, setSourceAudio] = useState<{ name: string; base64: string; mimeType: string } | null>(null);
  const [consentAudio, setConsentAudio] = useState<{ name: string; base64: string; mimeType: string } | null>(null);

  const [testingTarget, setTestingTarget] = useState<'talent' | 'lychee' | null>(null);
  const [localBanner, setLocalBanner] = useState('');

  const notify = (msg: string) => {
    setLocalBanner(msg);
    onToast?.(msg);
    window.setTimeout(() => setLocalBanner(''), 4800);
  };

  const configQuery = useQuery({
    queryKey: ['super-admin-ai-voice-config'],
    queryFn: () => apiRequest<AdminAiVoiceConfigResponse>('/system/ai-voice/config'),
  });

  useEffect(() => {
    const c = configQuery.data?.config;
    if (!c) return;
    setGeminiChatModel(c.gemini_chat_model || 'gemini-4-hydrogen');
    setGeminiTtsModel(c.gemini_tts_model || 'gemini-3.8-flash-tts');
    setElevenModel(c.elevenlabs_model || 'eleven_multilingual_v2');
    setTalentProvider(c.talent_voice_provider || 'BROWSER_THAI');
    setTalentGeminiVoiceId(c.talent_gemini_voice_id || '');
    setTalentElevenVoiceId(c.talent_elevenlabs_voice_id || '');
    setTalentBotnoiSpeakerId(c.talent_botnoi_speaker_id || '1');
    setTalentStyle(c.talent_voice_style_th || '');
    setLycheeUseCentralKey(c.lychee_use_central_key !== false);
    setLycheeProvider(c.lychee_voice_provider || 'BROWSER_THAI');
    setLycheeGeminiVoiceId(c.lychee_gemini_voice_id || 'Leda');
    setLycheeElevenVoiceId(c.lychee_elevenlabs_voice_id || '');
    setLycheeBotnoiSpeakerId(c.lychee_botnoi_speaker_id || '1');
    setLycheeStyle(c.lychee_voice_style_th || '');
  }, [configQuery.data]);

  const invalidateAll = async () => {
    await qc.invalidateQueries({ queryKey: ['super-admin-ai-voice-config'] });
    await qc.invalidateQueries({ queryKey: ['system-ai-voice-public-status'] });
    await qc.invalidateQueries({ queryKey: ['lychee-admin-config'] });
    await qc.invalidateQueries({ queryKey: ['lychee-public-bootstrap'] });
  };

  const saveMutation = useMutation({
    mutationFn: (extra?: Record<string, unknown>) =>
      apiRequest<{ ok: boolean; message: string }>('/system/ai-voice/config', {
        method: 'PUT',
        body: JSON.stringify({
          ...(geminiKeyInput.trim() ? { gemini_api_key: geminiKeyInput.trim() } : {}),
          ...(elevenKeyInput.trim() ? { elevenlabs_api_key: elevenKeyInput.trim() } : {}),
          ...(botnoiTokenInput.trim() ? { botnoi_token: botnoiTokenInput.trim() } : {}),
          gemini_chat_model: geminiChatModel,
          gemini_tts_model: geminiTtsModel,
          elevenlabs_model: elevenModel,
          talent_voice_provider: talentProvider,
          talent_gemini_voice_id: talentGeminiVoiceId,
          talent_elevenlabs_voice_id: talentElevenVoiceId,
          talent_botnoi_speaker_id: talentBotnoiSpeakerId,
          talent_voice_style_th: talentStyle,
          lychee_use_central_key: lycheeUseCentralKey,
          lychee_voice_provider: lycheeProvider,
          lychee_gemini_voice_id: lycheeGeminiVoiceId,
          lychee_elevenlabs_voice_id: lycheeElevenVoiceId,
          lychee_botnoi_speaker_id: lycheeBotnoiSpeakerId,
          lychee_voice_style_th: lycheeStyle,
          ...extra,
        }),
      }),
    onSuccess: (res) => {
      setGeminiKeyInput('');
      setElevenKeyInput('');
      setBotnoiTokenInput('');
      void invalidateAll();
      notify(res.message || 'บันทึกการตั้งค่า API Key และเสียงพากย์ AI เรียบร้อย!');
    },
    onError: (err: unknown) => {
      notify(err instanceof Error ? err.message : 'บันทึกการตั้งค่าไม่สำเร็จ');
    },
  });

  const cloneMutation = useMutation({
    mutationFn: () => {
      if (!sourceAudio || !consentAudio) {
        throw new Error('กรุณาอัปโหลดทั้งไฟล์เสียงตัวอย่าง (10–30 วิ) และไฟล์เสียงยืนยันตัวตน');
      }
      return apiRequest<{ ok: boolean; voiceId: string; assignedTo: string }>(
        '/system/ai-voice/replicate-gemini-voice',
        {
          method: 'POST',
          body: JSON.stringify({
            display_name: cloneDisplayName,
            source_audio_base64: sourceAudio.base64,
            source_mime_type: sourceAudio.mimeType,
            consent_audio_base64: consentAudio.base64,
            consent_mime_type: consentAudio.mimeType,
            assign_to: cloneAssignTo,
          }),
        }
      );
    },
    onSuccess: (res) => {
      void invalidateAll();
      notify(`สร้างเสียงโคลนสำเร็จ! Voice ID: ${res.voiceId} (เชื่อมต่ออัตโนมัติแล้ว)`);
    },
    onError: (err: unknown) => {
      notify(err instanceof Error ? err.message : 'สร้างเสียงโคลน Gemini ไม่สำเร็จ');
    },
  });

  const handleTestSpeech = async (target: 'talent' | 'lychee') => {
    setTestingTarget(target);
    try {
      const res = await apiRequest<{
        ok: boolean;
        audio: {
          mode: string;
          audioBase64?: string;
          mimeType?: string;
          voiceUsed: string;
          note?: string;
        };
      }>('/system/ai-voice/test-tts', {
        method: 'POST',
        body: JSON.stringify({ target }),
      });

      if (res.audio?.audioBase64) {
        const el = new Audio(
          `data:${res.audio.mimeType || 'audio/wav'};base64,${res.audio.audioBase64}`
        );
        await el.play();
        notify(`กำลังเล่นเสียงทดสอบจาก ${res.audio.voiceUsed}`);
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const txt =
          target === 'talent'
            ? 'สวัสดีค่ะนักเรียน วันนี้คุณครูจะพาหนูมาลองสำรวจแววความสามารถพิเศษทั้ง 8 ด้านไปด้วยกันนะคะ'
            : 'สวัสดีค่ะ หนูชื่อน้องลิ้นจี่ ประจำโรงเรียนบ้านหาดเค็ด พร้อมช่วยดูแลทุกคนแล้วนะคะ';
        const utter = new SpeechSynthesisUtterance(txt);
        utter.lang = 'th-TH';
        utter.rate = target === 'talent' ? 0.92 : 1.04;
        const th = pickThaiBrightVoice();
        if (th) utter.voice = th;
        window.speechSynthesis.speak(utter);
        notify(res.audio?.note || 'เล่นเสียงทดสอบผ่านเบราว์เซอร์ภาษาไทย');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'ทดสอบเสียงไม่สำเร็จ');
    } finally {
      setTestingTarget(null);
    }
  };

  const cfg = configQuery.data?.config;
  const st = configQuery.data?.status;
  const consentPhrase =
    configQuery.data?.consent_phrase_th ||
    'ฉันเป็นเจ้าของเสียงนี้ และฉันยินยอมให้ Google ใช้เสียงนี้เพื่อสร้างแบบจำลองเสียงสังเคราะห์';

  if (configQuery.isLoading) {
    return (
      <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
        กำลังโหลดการตั้งค่า API Key และระบบเสียง AI ฝั่ง Super Admin...
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs">
      {localBanner && (
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-4 py-3 font-black text-indigo-900 dark:text-indigo-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{localBanner}</span>
        </div>
      )}

      {/* Top Live Status Overview */}
      <div className="rounded-[24px] bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-950 text-white p-5 shadow-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-amber-300 text-[10.5px] font-black">
              <ShieldCheck className="w-3.5 h-3.5" />
              Super Admin Only · ศูนย์กลาง API Key &amp; เสียงโคลนคุณครู (ซิงค์ลงฐานข้อมูล Supabase ทันที)
            </div>
            <h2 className="text-base sm:text-lg font-black mt-1">
              ตั้งค่า AI API Key &amp; เสียงพากย์อัตโนมัติ (ระบบวัดแววความสามารถพิเศษ + น้องลิ้นจี่ AI)
            </h2>
            <p className="text-[11.5px] text-white/80">
              บันทึก API Key เพียงครั้งเดียวในฝั่งหลังบ้าน Super Admin — ปลอดภัยไม่เปิดเผยคีย์ไปยังเบราว์เซอร์นักเรียน และใช้ร่วมกันได้ทั้งเสียงอ่านข้อคำถามวัดแวว 778 ข้อ + น้องลิ้นจี่ AI + แผนพัฒนาเด็ก 4 สัปดาห์
            </p>
          </div>
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(undefined)}
            className="px-5 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>บันทึกการตั้งค่า AI &amp; เสียงทั้งหมด</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <div className="text-[10.5px] text-indigo-200 font-bold">Gemini API (LLM + Voice Clone ไทย)</div>
            <div className="text-sm font-black mt-0.5">
              {cfg?.has_gemini_api_key ? `✓ เชื่อมต่อแล้ว (${cfg.gemini_api_key_masked || 'Env'})` : 'ยังไม่ตั้งค่า'}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <div className="text-[10.5px] text-emerald-200 font-bold">เสียงอ่านข้อคำถามระบบวัดแวว สพฐ.</div>
            <div className="text-sm font-black mt-0.5 truncate">
              {st?.talent.voiceLabel || 'เสียงภาษาไทยเบราว์เซอร์'}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <div className="text-[10.5px] text-pink-200 font-bold">เสียง &amp; สมองกลน้องลิ้นจี่ AI</div>
            <div className="text-sm font-black mt-0.5 truncate">
              {st?.lychee.voiceLabel || 'เสียงภาษาไทยเบราว์เซอร์'}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 1: CENTRAL API KEYS */}
      <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-600" />
            1. คลัง API Key กลางของระบบ (กรอกเฉพาะคีย์ที่ต้องการอัปเดต · เว้นว่างไว้เพื่อคงคีย์เดิม)
          </h3>
          <a
            href="https://aistudio.google.com/generate-speech"
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-black text-indigo-600 hover:underline inline-flex items-center gap-1"
          >
            เปิด Google AI Studio (Voice Replication) <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Gemini API Key */}
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-indigo-900 dark:text-indigo-200">
                Google Gemini API Key (แนะนำหลัก)
              </span>
              {cfg?.has_gemini_api_key && (
                <button
                  type="button"
                  onClick={() => saveMutation.mutate({ clear_gemini_api_key: true })}
                  className="text-[10.5px] text-rose-600 hover:underline font-bold inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> ล้างคีย์
                </button>
              )}
            </div>
            <input
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder={
                cfg?.has_gemini_api_key
                  ? `บันทึกแล้ว: ${cfg.gemini_api_key_masked || 'Server Env'} (พิมพ์ใหม่เพื่อเปลี่ยน)`
                  : 'วาง GEMINI_API_KEY (AIza...)'
              }
              className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[10.5px] font-bold text-slate-500">โมเดลแชต AI</span>
                <select
                  value={geminiChatModel}
                  onChange={(e) => setGeminiChatModel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-[11px] font-bold"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (แนะนำ)</option>
                  <option value="gemini-4-argon">gemini-4-argon</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[10.5px] font-bold text-slate-500">โมเดลเสียงไทย (TTS)</span>
                <select
                  value={geminiTtsModel}
                  onChange={(e) => setGeminiTtsModel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-[11px] font-bold"
                >
                  <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts (รองรับไทย ✓)</option>
                </select>
              </label>
            </div>
            <p className="text-[10.5px] text-slate-500">
              ใช้ได้ทั้งเสียงโคลนคุณครู (Voice Replication) + น้องลิ้นจี่ AI + แผนพัฒนาเด็ก 4 สัปดาห์
            </p>
          </div>

          {/* ElevenLabs API Key */}
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-emerald-900 dark:text-emerald-200">
                ElevenLabs API Key (ทางเลือกโคลนเสียงไทย)
              </span>
              {cfg?.has_elevenlabs_api_key && (
                <button
                  type="button"
                  onClick={() => saveMutation.mutate({ clear_elevenlabs_api_key: true })}
                  className="text-[10.5px] text-rose-600 hover:underline font-bold inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> ล้างคีย์
                </button>
              )}
            </div>
            <input
              type="password"
              value={elevenKeyInput}
              onChange={(e) => setElevenKeyInput(e.target.value)}
              placeholder={
                cfg?.has_elevenlabs_api_key
                  ? `บันทึกแล้ว: ${cfg.elevenlabs_api_key_masked || 'Server Env'}`
                  : 'วาง ELEVENLABS_API_KEY (sk_...)'
              }
              className="w-full rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
            />
            <label className="space-y-0.5 block">
              <span className="text-[10.5px] font-bold text-slate-500">โมเดลเสียง ElevenLabs</span>
              <select
                value={elevenModel}
                onChange={(e) => setElevenModel(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-[11px] font-bold"
              >
                <option value="eleven_multilingual_v2">eleven_multilingual_v2 (ภาษาไทยแนะนำ)</option>
                <option value="eleven_flash_v2_5">eleven_flash_v2_5 (ตอบสนองไว)</option>
                <option value="eleven_v3">eleven_v3</option>
              </select>
            </label>
            <p className="text-[10.5px] text-slate-500">
              สร้าง Instant Voice Clone บน elevenlabs.io แล้วนำ Voice ID มาวางด้านล่างได้เลย
            </p>
          </div>

          {/* Botnoi Token */}
          <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-amber-900 dark:text-amber-200">
                Botnoi Voice Token (แพลตฟอร์มไทย)
              </span>
              {cfg?.has_botnoi_token && (
                <button
                  type="button"
                  onClick={() => saveMutation.mutate({ clear_botnoi_token: true })}
                  className="text-[10.5px] text-rose-600 hover:underline font-bold inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> ล้างคีย์
                </button>
              )}
            </div>
            <input
              type="password"
              value={botnoiTokenInput}
              onChange={(e) => setBotnoiTokenInput(e.target.value)}
              placeholder={
                cfg?.has_botnoi_token
                  ? `บันทึกแล้ว: ${cfg.botnoi_token_masked || 'Server Env'}`
                  : 'วาง Botnoi-Token'
              }
              className="w-full rounded-xl border border-amber-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
            />
            <p className="text-[10.5px] text-slate-500">
              ใช้ Speaker ID จาก Botnoi Voice Studio (รองรับเสียงโคลนภาษาไทยโดยเฉพาะ)
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 2: VOICE CONFIGURATION FOR (A) SPECIAL TALENT SCREENING & (B) NONG LYCHEE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* (A) Special Talent Screening Voice Settings */}
        <div className="rounded-[24px] border-2 border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
              <Mic className="w-4 h-4 text-indigo-600" />
              2A. เสียงพากย์ข้อคำถาม — ระบบวัดแววความสามารถพิเศษ สพฐ.
            </h3>
            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => void handleTestSpeech('talent')}
              className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {testingTarget === 'talent' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>ทดสอบเสียงอ่านข้อคำถาม</span>
            </button>
          </div>

          <label className="space-y-1 block">
            <span className="font-black text-slate-700 dark:text-slate-200">
              แหล่งเสียงอ่านข้อคำถาม (โหมดนักเรียน Interactive)
            </span>
            <select
              value={talentProvider}
              onChange={(e) => setTalentProvider(e.target.value as AiVoiceProviderType)}
              className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-indigo-50/40 dark:bg-slate-950 px-3 py-2 font-black"
            >
              <option value="BROWSER_THAI">เสียงภาษาไทยเบราว์เซอร์ (ฟรี 100%)</option>
              <option value="GEMINI_VOICE_CLONE">เสียงโคลนคุณครู / Gemini 3.8 Flash TTS (แนะนำ)</option>
              <option value="ELEVENLABS_VOICE_CLONE">เสียงโคลนคุณครู ElevenLabs</option>
              <option value="BOTNOI_VOICE">เสียงภาษาไทย Botnoi Voice</option>
            </select>
          </label>

          {talentProvider === 'GEMINI_VOICE_CLONE' && (
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Gemini Voice ID (วางรหัส `voice_...` จากเสียงโคลนคุณครู หรือชื่อเสียงมาตรฐาน เช่น Aoede, Leda)
              </span>
              <input
                type="text"
                value={talentGeminiVoiceId}
                onChange={(e) => setTalentGeminiVoiceId(e.target.value)}
                placeholder="เช่น voice_abc123... หรือ Aoede"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
              />
            </label>
          )}

          {talentProvider === 'ELEVENLABS_VOICE_CLONE' && (
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                ElevenLabs Voice ID (เสียงคุณครู)
              </span>
              <input
                type="text"
                value={talentElevenVoiceId}
                onChange={(e) => setTalentElevenVoiceId(e.target.value)}
                placeholder="วาง ElevenLabs Voice ID"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
              />
            </label>
          )}

          {talentProvider === 'BOTNOI_VOICE' && (
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Botnoi Speaker ID
              </span>
              <input
                type="text"
                value={talentBotnoiSpeakerId}
                onChange={(e) => setTalentBotnoiSpeakerId(e.target.value)}
                placeholder="เช่น 1 หรือรหัสเสียงโคลนของคุณครู"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
              />
            </label>
          )}

          <label className="space-y-1 block">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              คำสั่งสไตล์น้ำเสียงคุณครู (สำหรับ Gemini 3.8 TTS)
            </span>
            <textarea
              rows={2}
              value={talentStyle}
              onChange={(e) => setTalentStyle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
          </label>
        </div>

        {/* (B) Nong Lychee AI Brain & Voice Settings */}
        <div className="rounded-[24px] border-2 border-pink-200 dark:border-pink-900 bg-white dark:bg-slate-900 p-5 space-y-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-pink-900 dark:text-pink-200 flex items-center gap-2">
              <Bot className="w-4 h-4 text-pink-600" />
              2B. สมองกล AI &amp; เสียงพูด — น้องลิ้นจี่ AI มาสคอต
            </h3>
            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => void handleTestSpeech('lychee')}
              className="px-3 py-1.5 rounded-full bg-pink-600 hover:bg-pink-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {testingTarget === 'lychee' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>ทดสอบเสียงน้องลิ้นจี่</span>
            </button>
          </div>

          <label className="flex items-center gap-2 rounded-xl bg-pink-50/70 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-900 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={lycheeUseCentralKey}
              onChange={(e) => setLycheeUseCentralKey(e.target.checked)}
              className="w-4 h-4 accent-pink-600"
            />
            <span className="font-black text-pink-900 dark:text-pink-200">
              ให้น้องลิ้นจี่ใช้ API Key กลางจาก Super Admin อัตโนมัติ (ใช้งานได้ทุกเครื่องโดยไม่ต้องกรอกซ้ำ)
            </span>
          </label>

          <label className="space-y-1 block">
            <span className="font-black text-slate-700 dark:text-slate-200">
              แหล่งเสียงพูดของน้องลิ้นจี่ AI
            </span>
            <select
              value={lycheeProvider}
              onChange={(e) => setLycheeProvider(e.target.value as AiVoiceProviderType)}
              className="w-full rounded-xl border border-pink-200 dark:border-slate-700 bg-pink-50/30 dark:bg-slate-950 px-3 py-2 font-black"
            >
              <option value="BROWSER_THAI">เสียงภาษาไทยเบราว์เซอร์ (ฟรี 100%)</option>
              <option value="GEMINI_VOICE_CLONE">Gemini 3.8 Flash TTS (เสียง Leda / Voice Design / เสียงโคลน)</option>
              <option value="ELEVENLABS_VOICE_CLONE">เสียงโคลน ElevenLabs</option>
              <option value="BOTNOI_VOICE">เสียงภาษาไทย Botnoi Voice</option>
            </select>
          </label>

          {lycheeProvider === 'GEMINI_VOICE_CLONE' && (
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Gemini Voice ID / ชื่อเสียงน้องลิ้นจี่ (เช่น Leda, Zephyr หรือ `voice_...`)
              </span>
              <input
                type="text"
                value={lycheeGeminiVoiceId}
                onChange={(e) => setLycheeGeminiVoiceId(e.target.value)}
                placeholder="เช่น Leda หรือ voice_..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
              />
            </label>
          )}

          {lycheeProvider === 'ELEVENLABS_VOICE_CLONE' && (
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                ElevenLabs Voice ID (สำหรับน้องลิ้นจี่)
              </span>
              <input
                type="text"
                value={lycheeElevenVoiceId}
                onChange={(e) => setLycheeElevenVoiceId(e.target.value)}
                placeholder="วาง ElevenLabs Voice ID"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
              />
            </label>
          )}

          {lycheeProvider === 'BOTNOI_VOICE' && (
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Botnoi Speaker ID (สำหรับน้องลิ้นจี่)
              </span>
              <input
                type="text"
                value={lycheeBotnoiSpeakerId}
                onChange={(e) => setLycheeBotnoiSpeakerId(e.target.value)}
                placeholder="เช่น 1"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
              />
            </label>
          )}

          <label className="space-y-1 block">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              คำสั่งสไตล์น้ำเสียงน้องลิ้นจี่ (สำหรับ Gemini 3.8 TTS)
            </span>
            <textarea
              rows={2}
              value={lycheeStyle}
              onChange={(e) => setLycheeStyle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
          </label>
        </div>
      </div>

      {/* SECTION 3: GEMINI VOICE REPLICATION STUDIO (CLONE TEACHER VOICE DIRECTLY!) */}
      <div className="rounded-[24px] border border-violet-200 dark:border-violet-900 bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/50 dark:from-slate-900 dark:to-violet-950/30 p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-violet-900 dark:text-violet-200 flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-violet-600" />
              3. สตูดิโอโคลนเสียงคุณครูด้วย Gemini 3.8 Flash TTS (Voice Replication)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              บันทึก GEMINI_API_KEY ด้านบนก่อน แล้วอัปโหลดคลิปเสียงคุณครู 2 ไฟล์ (.wav 24kHz mono แนะนำ) เพื่อสร้างรหัสเสียง `voice_...` ใช้งานได้ทันทีทั้งเว็บ
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200 text-[10.5px] font-black">
            <Sparkles className="w-3 h-3" /> รองรับภาษาไทย `th-TH`
          </span>
        </div>

        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11.5px] text-amber-900 dark:text-amber-200">
            <b>ประโยคยืนยันตัวตนภาษาไทยที่ต้องอ่านในไฟล์ Consent Audio:</b>{' '}
            <span className="font-black">“{consentPhrase}”</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(consentPhrase);
              notify('คัดลอกประโยคยืนยันตัวตนภาษาไทยแล้ว!');
            }}
            className="px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" /> คัดลอกประโยค
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-200">ชื่อเสียงโคลน</span>
            <input
              type="text"
              value={cloneDisplayName}
              onChange={(e) => setCloneDisplayName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
            />
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              ไฟล์เสียงตัวอย่าง 10–30 วิ (.wav)
            </span>
            <label className="w-full rounded-xl border-2 border-dashed border-violet-300 dark:border-violet-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-violet-50">
              <Upload className="w-3.5 h-3.5 text-violet-600 shrink-0" />
              <span className="truncate">{sourceAudio ? sourceAudio.name : 'เลือกไฟล์ Reference'}</span>
              <input
                type="file"
                accept="audio/wav,audio/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const parsed = await readFileAsBase64(f);
                  setSourceAudio({ name: f.name, ...parsed });
                }}
              />
            </label>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              ไฟล์เสียงอ่านคำยินยอม (.wav)
            </span>
            <label className="w-full rounded-xl border-2 border-dashed border-violet-300 dark:border-violet-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-violet-50">
              <Upload className="w-3.5 h-3.5 text-violet-600 shrink-0" />
              <span className="truncate">{consentAudio ? consentAudio.name : 'เลือกไฟล์ Consent'}</span>
              <input
                type="file"
                accept="audio/wav,audio/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const parsed = await readFileAsBase64(f);
                  setConsentAudio({ name: f.name, ...parsed });
                }}
              />
            </label>
          </label>

          <div className="space-y-1.5">
            <select
              value={cloneAssignTo}
              onChange={(e) => setCloneAssignTo(e.target.value as 'talent' | 'lychee' | 'both')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-black"
            >
              <option value="talent">กำหนดให้: ระบบวัดแวว สพฐ.</option>
              <option value="lychee">กำหนดให้: น้องลิ้นจี่ AI</option>
              <option value="both">กำหนดให้: ทั้งระบบวัดแวว + น้องลิ้นจี่</option>
            </select>
            <button
              type="button"
              disabled={cloneMutation.isPending || !sourceAudio || !consentAudio}
              onClick={() => cloneMutation.mutate()}
              className="w-full py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-105 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {cloneMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>สร้างเสียงโคลน &amp; เชื่อมระบบ</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
