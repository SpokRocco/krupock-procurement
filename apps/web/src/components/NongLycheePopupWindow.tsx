import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { LycheeMatchSource } from '@obec/shared';
import {
  Bot,
  ExternalLink,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  apiRequest,
  LycheeAgentConfigDto,
  LycheeAudioPayloadDto,
} from '../lib/apiClient';
import { getSavedGeminiKey } from './procurement/procurementTypes';

interface PublicLycheeBootstrap {
  ok: boolean;
  config: LycheeAgentConfigDto;
  stats: {
    knowledgeCount: number;
    conversationCount: number;
    driveDocsCount: number;
    geminiConfigured: boolean;
  };
  quickPrompts: string[];
}

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  chatLogId?: string;
  matchSource?: LycheeMatchSource;
  matchedDocs?: Array<{ id: string; title: string; category: string }>;
  audio?: LycheeAudioPayloadDto | null;
  rating?: 'UP' | 'DOWN' | null;
}

const GRADE_OPTIONS = ['ป.1–ป.3', 'ป.4–ป.6', 'ม.1–ม.3', 'ครู/ผู้เยี่ยมชม'];

const SOURCE_BADGE: Record<LycheeMatchSource, { label: string; cls: string }> = {
  KNOWLEDGE_BASE: {
    label: 'คลังข้อมูลโรงเรียน',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200',
  },
  GEMINI_RAG: {
    label: 'Gemini + คลังโรงเรียน',
    cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200',
  },
  SIRI_GENERAL: {
    label: 'ผู้ช่วย Siri ไทย',
    cls: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/70 dark:text-fuchsia-200',
  },
  SMART_FALLBACK: {
    label: 'บันทึกเพื่อเรียนรู้',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200',
  },
};

// Minimal Web Speech Recognition interface for cross-browser TypeScript safety
interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onresult:
    | ((ev: {
        results: ArrayLike<{
          isFinal: boolean;
          0: { transcript: string };
        }>;
      }) => void)
    | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function pickThaiBrightVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const thaiVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('th'));
  if (thaiVoices.length === 0) return null;
  // Prefer Kanya / Premwadee / Google Thai female voices
  const preferred = thaiVoices.find((v) =>
    /kanya|premwadee|google|female|narisa|niwat/i.test(v.name)
  );
  return preferred || thaiVoices[0];
}

export const NongLycheeAssistantCard: React.FC<{
  standalone?: boolean;
  onClose?: () => void;
}> = ({ standalone = false, onClose }) => {
  const { data } = useQuery({
    queryKey: ['lychee-public-bootstrap'],
    queryFn: () => apiRequest<PublicLycheeBootstrap>('/lychee/public'),
    staleTime: 30_000,
  });

  const cfg = data?.config || {
    mascot_name_th: 'น้องลิ้นจี่',
    mascot_role_th: 'AI มาสคอตประจำโรงเรียนบ้านหาดเค็ด (สพป.น่าน เขต 1)',
    avatar_url: '/nong-lychee-avatar.jpg',
    greeting_th:
      'สวัสดีค่ะ หนูชื่อน้องลิ้นจี่ AI มาสคอตประจำโรงเรียนบ้านหาดเค็ดค่ะ ถามเรื่องโรงเรียนบ้านหาดเค็ด ถามเรื่องเรียน หรือชวนน้องลิ้นจี่คุยได้ทุกเรื่องเลยนะคะ',
    voice_provider: 'AUTO',
    gemini_voice_name: 'Leda',
    custom_voice_id: '',
    speech_pitch: 1.32,
    speech_rate: 1.04,
    auto_speak: true,
    siri_general_mode: true,
  };

  const [sessionId] = useState(() => `lychee-web-${Date.now()}`);
  const [studentGrade, setStudentGrade] = useState('ป.4–ป.6');
  const [inputText, setInputText] = useState('');
  const [interimVoice, setInterimVoice] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (messages.length === 0 && cfg.greeting_th) {
      setMessages([
        {
          id: 'lychee-greeting',
          role: 'assistant',
          text: cfg.greeting_th,
          timestamp: new Date().toLocaleTimeString('th-TH', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          matchSource: 'KNOWLEDGE_BASE',
        },
      ]);
    }
  }, [cfg.greeting_th, messages.length]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking, interimVoice]);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stopSpeaking();
      recognitionRef.current?.stop();
    };
  }, [stopSpeaking]);

  const speakThai = useCallback(
    async (text: string, audioPayload?: LycheeAudioPayloadDto | null) => {
      stopSpeaking();

      // 1. Play server-side AI voice audio (Gemini 3.8 TTS / ElevenLabs / Botnoi) if provided
      if (audioPayload && audioPayload.mode !== 'browser-tts' && audioPayload.audioBase64) {
        try {
          const src = `data:${audioPayload.mimeType || 'audio/wav'};base64,${audioPayload.audioBase64}`;
          const el = new Audio(src);
          audioRef.current = el;
          setIsSpeaking(true);
          el.onended = () => setIsSpeaking(false);
          el.onerror = () => setIsSpeaking(false);
          await el.play();
          return;
        } catch {
          setIsSpeaking(false);
        }
      }

      // 2. Bright Thai Elementary Web Speech Synthesis fallback (works 100% offline!)
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const utter = new SpeechSynthesisUtterance(text.replace(/[*#_`]/g, ''));
          utter.lang = 'th-TH';
          utter.pitch = audioPayload?.pitch ?? cfg.speech_pitch ?? 1.32;
          utter.rate = audioPayload?.rate ?? cfg.speech_rate ?? 1.04;
          const thaiVoice = pickThaiBrightVoice();
          if (thaiVoice) utter.voice = thaiVoice;
          utter.onstart = () => setIsSpeaking(true);
          utter.onend = () => setIsSpeaking(false);
          utter.onerror = () => setIsSpeaking(false);
          window.speechSynthesis.speak(utter);
        } catch {
          setIsSpeaking(false);
        }
      }
    },
    [cfg.speech_pitch, cfg.speech_rate, stopSpeaking]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || isThinking) return;

      setInputText('');
      setInterimVoice('');
      setVoiceNotice('');
      stopSpeaking();

      const nowStr = new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const userMsg: ChatMessageItem = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: cleaned,
        timestamp: nowStr,
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);

      try {
        const res = await apiRequest<{
          ok: boolean;
          chatLog: { id: string };
          replyText: string;
          matchSource: LycheeMatchSource;
          matchedDocs: Array<{ id: string; title: string; category: string }>;
          audio: LycheeAudioPayloadDto | null;
        }>('/lychee/chat', {
          method: 'POST',
          body: JSON.stringify({
            sessionId,
            message: cleaned,
            speakerName: `ผู้ใช้งาน (${studentGrade})`,
            studentGrade,
            includeAudio: autoSpeak,
            apiKey: getSavedGeminiKey() || undefined,
          }),
        });

        const botMsg: ChatMessageItem = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.replyText,
          timestamp: new Date().toLocaleTimeString('th-TH', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          chatLogId: res.chatLog?.id,
          matchSource: res.matchSource,
          matchedDocs: res.matchedDocs,
          audio: res.audio,
          rating: null,
        };
        setMessages((prev) => [...prev, botMsg]);

        if (autoSpeak) {
          void speakThai(res.replyText, res.audio);
        }
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text:
              err instanceof Error
                ? `อุ๊ย! น้องลิ้นจี่เชื่อมต่อระบบไม่ได้ชั่วคราวค่ะ (${err.message})`
                : 'อุ๊ย! น้องลิ้นจี่เชื่อมต่อระบบไม่ได้ชั่วคราวค่ะ ลองถามใหม่อีกครั้งนะคะ',
            timestamp: nowStr,
            matchSource: 'SMART_FALLBACK',
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [autoSpeak, isThinking, sessionId, speakThai, stopSpeaking, studentGrade]
  );

  const toggleMicrophone = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setVoiceNotice('เบราว์เซอร์นี้ไม่รองรับไมโครโฟนเสียงพูด กรุณาพิมพ์ถามภาษาไทยด้านล่างได้เลยค่ะ');
      return;
    }

    stopSpeaking();
    setVoiceNotice('');
    const recog = new SpeechCtor();
    recog.lang = 'th-TH';
    recog.continuous = false;
    recog.interimResults = true;

    let finalTranscript = '';

    recog.onstart = () => {
      setIsListening(true);
      setInterimVoice('');
    };

    recog.onresult = (ev) => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }
      setInterimVoice(finalTranscript || interim);
    };

    recog.onerror = (ev) => {
      setIsListening(false);
      if (ev.error === 'not-allowed') {
        setVoiceNotice('กรุณาอนุญาตการใช้ไมโครโฟนที่เบราว์เซอร์เพื่อคุยด้วยเสียงกับน้องลิ้นจี่ค่ะ');
      } else {
        setVoiceNotice('ไม่ได้ยินเสียงชัดเจน ลองกดไมค์พูดใหม่อีกครั้งนะคะ');
      }
    };

    recog.onend = () => {
      setIsListening(false);
      const spoken = finalTranscript.trim();
      if (spoken) {
        void sendMessage(spoken);
      }
    };

    recognitionRef.current = recog;
    recog.start();
  };

  const handleRating = async (msgId: string, chatLogId: string, rating: 'UP' | 'DOWN') => {
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, rating } : m)));
    try {
      await apiRequest(`/lychee/chats/${chatLogId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating }),
      });
    } catch {
      // ignore non-fatal
    }
  };

  const handleReplayAudio = async (msg: ChatMessageItem) => {
    if (msg.audio) {
      void speakThai(msg.text, msg.audio);
      return;
    }
    try {
      const res = await apiRequest<{ ok: boolean; audio: LycheeAudioPayloadDto }>('/lychee/tts', {
        method: 'POST',
        body: JSON.stringify({
          text: msg.text,
          apiKey: getSavedGeminiKey() || undefined,
        }),
      });
      void speakThai(msg.text, res.audio);
    } catch {
      void speakThai(msg.text, null);
    }
  };

  const openPopoutWindow = () => {
    window.open(
      '/lychee',
      'NongLycheeMascotWindow',
      'width=460,height=780,menubar=no,toolbar=no,location=no,status=no'
    );
  };

  const statusText = isListening
    ? 'กำลังรับฟังเสียงภาษาไทยของคุณค่ะ...'
    : isThinking
    ? 'น้องลิ้นจี่กำลังค้นหาคลังข้อมูลและคิดคำตอบค่ะ...'
    : isSpeaking
    ? 'น้องลิ้นจี่กำลังพูดภาษาไทยให้ฟังค่ะ...'
    : 'พร้อมพูดคุยภาษาไทย 100% · สไตล์ผู้ช่วย Siri';

  return (
    <div
      className={`flex flex-col bg-white dark:bg-slate-900 overflow-hidden ${
        standalone
          ? 'min-h-screen w-full'
          : 'w-full max-w-[460px] h-[85vh] max-h-[760px] rounded-t-[32px] sm:rounded-[32px] shadow-2xl border border-pink-200/80 dark:border-violet-800/70 animate-popup-spring'
      }`}
    >
      {/* Apple Siri-Style Mascot Header with Glowing Aura */}
      <div className="bg-gradient-to-br from-[#FF4D6D] via-[#8B5CF6] to-[#FF6B2B] text-white px-5 pt-4 pb-5 relative overflow-hidden shrink-0">
        <div className="flex items-center justify-between gap-2 relative z-10 mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur text-[10.5px] font-extrabold">
            <Sparkles className="w-3 h-3 text-amber-200" />
            ลิ้นจี่โมเดล · AI มาสคอตพูดไทย 100%
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) stopSpeaking();
                setAutoSpeak((v) => !v);
              }}
              title={autoSpeak ? 'ปิดเสียงพูดอัตโนมัติ' : 'เปิดเสียงพูดอัตโนมัติ'}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer transition"
            >
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {!standalone && (
              <button
                type="button"
                onClick={openPopoutWindow}
                title="เปิดแยกหน้าต่างใหม่ (Pop-out Window)"
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}

            {onClose && (
              <button
                type="button"
                aria-label="ปิดหน้าต่างน้องลิ้นจี่"
                onClick={() => {
                  stopSpeaking();
                  onClose();
                }}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Avatar + Siri Soundwave Visualizer */}
        <div className="flex items-center gap-3.5 relative z-10">
          <div className="relative shrink-0">
            <div
              className={`absolute -inset-1.5 rounded-full bg-gradient-to-tr from-amber-300 via-pink-400 to-cyan-300 blur-sm transition-opacity ${
                isListening || isSpeaking || isThinking
                  ? 'opacity-100 lychee-orb-pulse'
                  : 'opacity-55'
              }`}
            />
            <img
              src={cfg.avatar_url || '/nong-lychee-avatar.jpg'}
              alt={cfg.mascot_name_th}
              className="relative w-16 h-16 rounded-full object-cover border-2 border-white shadow-lg"
            />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-black tracking-tight flex items-center gap-1.5">
              <span>{cfg.mascot_name_th}</span>
              <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold">
                ป.1–ม.3
              </span>
            </h2>
            <p className="text-[11px] text-white/90 truncate">{cfg.mascot_role_th}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex items-end gap-0.5 h-3.5">
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1 rounded-full bg-white/90 transition-all ${
                      isListening || isSpeaking
                        ? 'lychee-voice-bar'
                        : isThinking
                        ? 'h-2 animate-pulse'
                        : 'h-1.5 opacity-60'
                    }`}
                    style={{ animationDelay: `${bar * 120}ms` }}
                  />
                ))}
              </div>
              <span className="text-[11px] font-bold text-amber-100 truncate">{statusText}</span>
            </div>
          </div>
        </div>

        {/* Grade Level Switcher */}
        <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto relative z-10">
          {GRADE_OPTIONS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setStudentGrade(g)}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold whitespace-nowrap cursor-pointer transition ${
                studentGrade === g
                  ? 'bg-white text-violet-700 shadow-xs'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Starter Chips */}
      {data?.quickPrompts && data.quickPrompts.length > 0 && (
        <div className="px-4 py-2.5 bg-pink-50/70 dark:bg-slate-950/70 border-b border-pink-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {data.quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={isThinking}
              onClick={() => void sendMessage(qp)}
              className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-pink-200/80 dark:border-slate-700 hover:border-violet-400 text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer shadow-2xs transition"
            >
              {qp}
            </button>
          ))}
        </div>
      )}

      {/* Messages Conversation Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#FAF8FC] dark:bg-slate-950">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const badge = msg.matchSource ? SOURCE_BADGE[msg.matchSource] : null;
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <img
                  src={cfg.avatar_url || '/nong-lychee-avatar.jpg'}
                  alt="น้องลิ้นจี่"
                  className="w-8 h-8 rounded-full object-cover border border-pink-200 shrink-0 mt-0.5"
                />
              )}

              <div className={`max-w-[82%] space-y-1.5 ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                    isUser
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-br-sm font-semibold'
                      : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>

                {!isUser && (
                  <div className="flex flex-wrap items-center gap-1.5 px-1 text-[10px] text-slate-400">
                    {badge && (
                      <span className={`px-2 py-0.5 rounded-full font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleReplayAudio(msg)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pink-50 dark:bg-slate-800 text-pink-700 dark:text-pink-300 font-bold hover:bg-pink-100 cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" /> ฟังเสียง
                    </button>
                    {msg.chatLogId && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleRating(msg.id, msg.chatLogId!, 'UP')}
                          className={`p-1 rounded-full cursor-pointer ${
                            msg.rating === 'UP'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                          title="คำตอบดีมาก"
                        >
                          <ThumbsUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRating(msg.id, msg.chatLogId!, 'DOWN')}
                          className={`p-1 rounded-full cursor-pointer ${
                            msg.rating === 'DOWN'
                              ? 'bg-rose-100 text-rose-700'
                              : 'hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                          title="ควรปรับปรุงคำตอบ"
                        >
                          <ThumbsDown className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    <span>{msg.timestamp}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isListening && (
          <div className="rounded-2xl border border-pink-300 dark:border-pink-800 bg-pink-50 dark:bg-pink-950/40 px-3.5 py-2.5 text-xs text-pink-800 dark:text-pink-200 font-bold flex items-center gap-2">
            <Mic className="w-4 h-4 animate-pulse shrink-0" />
            <span>{interimVoice || 'พูดภาษาไทยได้เลยค่ะ น้องลิ้นจี่กำลังตั้งใจฟัง...'}</span>
          </div>
        )}

        {isThinking && (
          <div className="flex items-center gap-2 text-xs text-violet-600 dark:text-violet-300 font-bold px-2">
            <Bot className="w-4 h-4 animate-bounce" />
            <span>น้องลิ้นจี่กำลังเรียบเรียงคำตอบภาษาไทยค่ะ...</span>
          </div>
        )}

        {voiceNotice && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
            {voiceNotice}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Siri-Style Voice + Text Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(inputText);
        }}
        className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-2 shrink-0"
      >
        <button
          type="button"
          onClick={toggleMicrophone}
          title="กดเพื่อพูดภาษาไทยกับน้องลิ้นจี่"
          className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer shadow-md transition ${
            isListening
              ? 'bg-rose-600 text-white ring-4 ring-rose-300/60 animate-pulse'
              : 'bg-gradient-to-br from-[#FF4D6D] via-violet-600 to-[#FF6B2B] text-white hover:brightness-110'
          }`}
        >
          {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <input
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="พิมพ์หรือกดไมค์ถามน้องลิ้นจี่เป็นภาษาไทย..."
          className="flex-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-xs focus:outline-none focus:border-violet-500"
        />

        {isSpeaking ? (
          <button
            type="button"
            onClick={stopSpeaking}
            title="หยุดเสียงพูด"
            className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 hover:bg-rose-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!inputText.trim() || isThinking}
            aria-label="ส่งคำถาม"
            className="w-10 h-10 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition"
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </form>
    </div>
  );
};

export const NongLycheeFloatingLauncher: React.FC = () => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpenEvent = () => setOpen(true);
    window.addEventListener('krupock:open-lychee', onOpenEvent);
    return () => window.removeEventListener('krupock:open-lychee', onOpenEvent);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="เปิดผู้ช่วย AI น้องลิ้นจี่"
          className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 group flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-gradient-to-r from-[#FF4D6D] via-violet-600 to-[#FF6B2B] text-white shadow-xl shadow-pink-500/30 hover:scale-105 transition cursor-pointer"
        >
          <span className="relative flex shrink-0">
            <span className="absolute -inset-0.5 rounded-full bg-amber-300/70 blur-xs group-hover:opacity-100 opacity-75 animate-pulse" />
            <img
              src="/nong-lychee-avatar.jpg"
              alt="น้องลิ้นจี่ AI"
              className="relative w-11 h-11 rounded-full object-cover border-2 border-white"
            />
          </span>
          <span className="text-left leading-tight">
            <span className="block text-xs font-black">น้องลิ้นจี่ AI</span>
            <span className="block text-[10px] text-white/90 font-semibold">
              คุยด้วยเสียงไทย 100%
            </span>
          </span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-end sm:items-end sm:justify-end p-0 sm:p-5"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:w-auto flex justify-center sm:justify-end"
          >
            <NongLycheeAssistantCard onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
};
