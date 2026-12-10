import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LycheeKnowledgeSource, LycheeVoiceProvider } from '@obec/shared';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  FileUp,
  History,
  KeyRound,
  MessageSquareHeart,
  Plus,
  Save,
  Sparkles,
  ThumbsUp,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  apiRequest,
  LycheeAgentConfigDto,
  LycheeAudioPayloadDto,
  LycheeChatLogDto,
  LycheeKnowledgeDocDto,
} from '../lib/apiClient';
import { getSavedGeminiKey, setSavedGeminiKey } from '../components/procurement/procurementTypes';
import { pickThaiBrightVoice } from '../components/NongLycheePopupWindow';

type StudioTab = 'VOICE' | 'KNOWLEDGE' | 'DRIVE' | 'CHATS';

const GEMINI_VOICE_CHOICES = [
  { name: 'Leda', label: 'Leda · เสียงเยาวชนสดใส น่ารัก (แนะนำสำหรับน้องลิ้นจี่)' },
  { name: 'Zephyr', label: 'Zephyr · เสียงสดใส ร่าเริง กระฉับกระเฉง' },
  { name: 'Aoede', label: 'Aoede · เสียงอ่อนโยน เป็นกันเอง' },
  { name: 'Autonoe', label: 'Autonoe · เสียงแจ่มใส ชัดถ้อยชัดคำ' },
  { name: 'Kore', label: 'Kore · เสียงชัดเจน เหมาะนำเสนอข้อมูล' },
];

const SOURCE_LABELS: Record<LycheeKnowledgeSource, { label: string; cls: string }> = {
  SCHOOL_CORE: { label: 'ข้อมูลพื้นฐานโรงเรียน', cls: 'bg-indigo-100 text-indigo-800' },
  CREATOR_INFO: { label: 'ข้อมูลผู้จัดทำ', cls: 'bg-amber-100 text-amber-800' },
  ADMIN_UPLOAD: { label: 'แอดมินอัปโหลด', cls: 'bg-violet-100 text-violet-800' },
  GOOGLE_DRIVE: { label: 'Google Drive', cls: 'bg-emerald-100 text-emerald-800' },
  CONVERSATION_QA: { label: 'เรียนรู้จากการคุย', cls: 'bg-pink-100 text-pink-800' },
};

const SCHOOL_DRIVE_PRESETS = [
  {
    title: 'รายงานข้อมูลพื้นฐานและ SAR โรงเรียนบ้านหาดเค็ด',
    category: 'ข้อมูลพื้นฐานโรงเรียน (Drive)',
    url: 'https://docs.google.com/document/d/1yEZ_XPMgL8oQD-OspiYlRvzU0POmUXp3UabhCY_OXQs/edit',
  },
  {
    title: 'ปฏิทินการศึกษาและงาน 4 ฝ่าย โรงเรียนบ้านหาดเค็ด 2026',
    category: 'ปฏิทินและกิจกรรม (Drive)',
    url: 'https://docs.google.com/spreadsheets/d/1XZlAH5lRe5mQhjtA6QAWd53KFTFsBH6WtUWdqhBiEfc/edit',
  },
  {
    title: 'ฐานข้อมูลวิชาการ DB_SmartAcademic โรงเรียนบ้านหาดเค็ด',
    category: 'งานวิชาการ (Drive)',
    url: 'https://docs.google.com/spreadsheets/d/13OlBcxEv9SPfl2pc3RBteUcindeVP_-8pDAd9zW5tvg/edit',
  },
];

export const LycheeStudioPage: React.FC<{ onNavigate?: (route: string) => void }> = ({
  onNavigate,
}) => {
  const { effectiveRole } = useAuth();
  const qc = useQueryClient();
  const canEdit = ['SUPER_ADMIN', 'MODULE_LEAD', 'TEACHER_STAFF'].includes(effectiveRole);
  const canManageConfig = ['SUPER_ADMIN', 'MODULE_LEAD'].includes(effectiveRole);

  const [activeTab, setActiveTab] = useState<StudioTab>('VOICE');
  const [toast, setToast] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState(() => getSavedGeminiKey());
  const [testingAudio, setTestingAudio] = useState(false);

  // Config draft
  const [cfgDraft, setCfgDraft] = useState<LycheeAgentConfigDto>({
    mascot_name_th: 'น้องลิ้นจี่',
    mascot_role_th: 'AI มาสคอตประจำโรงเรียนบ้านหาดเค็ด (สพป.น่าน เขต 1)',
    avatar_url: '/nong-lychee-avatar.jpg',
    greeting_th: '',
    system_prompt_th: '',
    voice_provider: 'AUTO',
    gemini_voice_name: 'Leda',
    custom_voice_id: '',
    voice_style_prompt:
      'cheerful, bright, cute, polite young Thai elementary school girl student voice, warm and clear pronunciation',
    speech_pitch: 1.32,
    speech_rate: 1.04,
    auto_speak: true,
    siri_general_mode: true,
    google_drive_folder_url: '',
  });

  // Add knowledge form
  const [kbTitle, setKbTitle] = useState('');
  const [kbCategory, setKbCategory] = useState('ข้อมูลโรงเรียน');
  const [kbKeywords, setKbKeywords] = useState('');
  const [kbContent, setKbContent] = useState('');

  // Drive import form
  const [driveUrl, setDriveUrl] = useState('');
  const [driveTitle, setDriveTitle] = useState('');
  const [driveCategory, setDriveCategory] = useState('เอกสาร Google Drive');
  const [driveError, setDriveError] = useState('');

  // Promote chat inline draft
  const [promotingChatId, setPromotingChatId] = useState<string | null>(null);
  const [refinedAnswer, setRefinedAnswer] = useState('');

  const configQuery = useQuery({
    queryKey: ['lychee-admin-config'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        config: LycheeAgentConfigDto;
        geminiConfigured: boolean;
        centralVoice?: { ready: boolean; provider: string; voiceLabel: string };
      }>('/lychee/config'),
  });

  const kbQuery = useQuery({
    queryKey: ['lychee-admin-knowledge'],
    queryFn: () => apiRequest<{ ok: boolean; items: LycheeKnowledgeDocDto[] }>('/lychee/knowledge'),
  });

  const chatsQuery = useQuery({
    queryKey: ['lychee-admin-chats'],
    queryFn: () => apiRequest<{ ok: boolean; items: LycheeChatLogDto[] }>('/lychee/chats'),
  });

  useEffect(() => {
    if (configQuery.data?.config) {
      setCfgDraft(configQuery.data.config);
    }
  }, [configQuery.data]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  const invalidateAll = async () => {
    await qc.invalidateQueries({ queryKey: ['lychee-admin-config'] });
    await qc.invalidateQueries({ queryKey: ['lychee-admin-knowledge'] });
    await qc.invalidateQueries({ queryKey: ['lychee-admin-chats'] });
    await qc.invalidateQueries({ queryKey: ['lychee-public-bootstrap'] });
  };

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      apiRequest('/lychee/config', {
        method: 'PUT',
        body: JSON.stringify({
          mascot_name_th: cfgDraft.mascot_name_th,
          mascot_role_th: cfgDraft.mascot_role_th,
          greeting_th: cfgDraft.greeting_th,
          system_prompt_th: cfgDraft.system_prompt_th,
          voice_provider: cfgDraft.voice_provider,
          gemini_voice_name: cfgDraft.gemini_voice_name,
          custom_voice_id: cfgDraft.custom_voice_id,
          voice_style_prompt: cfgDraft.voice_style_prompt,
          speech_pitch: Number(cfgDraft.speech_pitch),
          speech_rate: Number(cfgDraft.speech_rate),
          auto_speak: cfgDraft.auto_speak,
          siri_general_mode: cfgDraft.siri_general_mode,
          google_drive_folder_url: cfgDraft.google_drive_folder_url,
        }),
      }),
    onSuccess: async () => {
      await invalidateAll();
      showToast('บันทึกบุคลิกและเสียงของน้องลิ้นจี่เรียบร้อยแล้วค่ะ!');
    },
  });

  const voiceDesignMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        voiceId?: string;
        sampleAudioBase64?: string;
        mimeType?: string;
        error?: string;
      }>('/lychee/voice-design', {
        method: 'POST',
        body: JSON.stringify({
          displayName: `${cfgDraft.mascot_name_th} โรงเรียนบ้านหาดเค็ด`,
          personaDescription: cfgDraft.voice_style_prompt,
          apiKey: apiKeyInput.trim() || undefined,
        }),
      }),
    onSuccess: async (res) => {
      await invalidateAll();
      showToast(`สร้างเสียงเฉพาะตัวน้องลิ้นจี่สำเร็จ (${res.voiceId})`);
      if (res.sampleAudioBase64) {
        const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.sampleAudioBase64}`);
        void audio.play();
      }
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'สร้างเสียงไม่สำเร็จ');
    },
  });

  const addKbMutation = useMutation({
    mutationFn: () =>
      apiRequest('/lychee/knowledge', {
        method: 'POST',
        body: JSON.stringify({
          source_type: 'ADMIN_UPLOAD',
          category: kbCategory,
          title: kbTitle,
          content: kbContent,
          keywords: kbKeywords
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
          is_active: true,
          priority: 85,
        }),
      }),
    onSuccess: async () => {
      setKbTitle('');
      setKbKeywords('');
      setKbContent('');
      await invalidateAll();
      showToast('เพิ่มข้อมูลเข้าคลังความรู้น้องลิ้นจี่เรียบร้อยค่ะ!');
    },
  });

  const deleteKbMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/lychee/knowledge/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await invalidateAll();
      showToast('ลบเอกสารออกจากคลังแล้ว');
    },
  });

  const importDriveMutation = useMutation({
    mutationFn: () => {
      setDriveError('');
      return apiRequest<{ ok: boolean; item: LycheeKnowledgeDocDto; charCount: number; method: string }>(
        '/lychee/knowledge/import-drive',
        {
          method: 'POST',
          body: JSON.stringify({
            urlOrFileId: driveUrl,
            title: driveTitle || undefined,
            category: driveCategory,
          }),
        }
      );
    },
    onSuccess: async (res) => {
      setDriveUrl('');
      setDriveTitle('');
      await invalidateAll();
      showToast(
        `ดึงเอกสารจาก Google Drive สำเร็จ (${res.charCount.toLocaleString()} ตัวอักษร) น้องลิ้นจี่เรียนรู้แล้วค่ะ!`
      );
    },
    onError: (err) => {
      setDriveError(err instanceof Error ? err.message : 'ดึงข้อมูลจาก Google Drive ไม่สำเร็จ');
    },
  });

  const promoteChatMutation = useMutation({
    mutationFn: ({ id, answer }: { id: string; answer: string }) =>
      apiRequest(`/lychee/chats/${id}/promote`, {
        method: 'POST',
        body: JSON.stringify({ refinedAnswer: answer }),
      }),
    onSuccess: async () => {
      setPromotingChatId(null);
      setRefinedAnswer('');
      await invalidateAll();
      showToast('บันทึกคำตอบจากการสนทนาจริงเข้าคลังความรู้น้องลิ้นจี่แล้วค่ะ!');
    },
  });

  const handleTestVoice = async () => {
    setTestingAudio(true);
    const sampleText =
      cfgDraft.greeting_th ||
      'สวัสดีค่ะ หนูชื่อน้องลิ้นจี่ AI มาสคอตประจำโรงเรียนบ้านหาดเค็ดค่ะ ยินดีที่ได้พูดคุยกับทุกคนนะคะ';
    try {
      const res = await apiRequest<{ ok: boolean; audio: LycheeAudioPayloadDto }>('/lychee/tts', {
        method: 'POST',
        body: JSON.stringify({
          text: sampleText,
          voiceName: cfgDraft.custom_voice_id || cfgDraft.gemini_voice_name,
          stylePrompt: cfgDraft.voice_style_prompt,
          apiKey: apiKeyInput.trim() || undefined,
        }),
      });
      if (res.audio.mode !== 'browser-tts' && res.audio.audioBase64) {
        const el = new Audio(`data:${res.audio.mimeType || 'audio/wav'};base64,${res.audio.audioBase64}`);
        await el.play();
        showToast(`กำลังเล่นเสียงสตูดิโอ ${res.audio.voiceUsed}`);
      } else if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(sampleText);
        utter.lang = 'th-TH';
        utter.pitch = cfgDraft.speech_pitch;
        utter.rate = cfgDraft.speech_rate;
        const thVoice = pickThaiBrightVoice();
        if (thVoice) utter.voice = thVoice;
        window.speechSynthesis.speak(utter);
        showToast('กำลังทดสอบเสียงน้องลิ้นจี่ภาษาไทย (โหมดเสียงเบราว์เซอร์)');
      }
    } finally {
      setTestingAudio(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setKbTitle(file.name.replace(/\.[^.]+$/, ''));
    setKbContent(text.slice(0, 24_000));
    showToast(`อ่านไฟล์ "${file.name}" เรียบร้อย กดปุ่มบันทึกเพื่อเพิ่มเข้าคลังน้องลิ้นจี่ค่ะ`);
  };

  const knowledgeList = kbQuery.data?.items || [];
  const chatLogs = chatsQuery.data?.items || [];

  const tabs: Array<{ id: StudioTab; label: string; badge: string; icon: React.ReactNode }> = [
    { id: 'VOICE', label: 'บุคลิก & เจนเสียงเด็กประถม', badge: cfgDraft.gemini_voice_name, icon: <Volume2 className="w-4 h-4" /> },
    { id: 'KNOWLEDGE', label: 'คลังความรู้ & อัปโหลด', badge: `${knowledgeList.length} เรื่อง`, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'DRIVE', label: 'เชื่อมต่อ Google Drive', badge: 'Drive Sync', icon: <CloudDownload className="w-4 h-4" /> },
    { id: 'CHATS', label: 'ประวัติคุย & เรียนรู้คำตอบ', badge: `${chatLogs.length} แชท`, icon: <History className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Banner with Nong Lychee 3D Mascot & Folder Tabs */}
      <div className="rounded-[28px] bg-gradient-to-br from-[#FF4D6D] via-[#7C3AED] to-[#FF6B2B] text-white p-5 pb-3 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <div className="absolute -inset-1.5 rounded-full bg-amber-300/60 blur-sm animate-pulse" />
              <img
                src={cfgDraft.avatar_url || '/nong-lychee-avatar.jpg'}
                alt="น้องลิ้นจี่"
                className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-3 border-white shadow-xl"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 backdrop-blur text-[11px] font-extrabold">
                <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                นวัตกรรมลิ้นจี่โมเดล · Sub-AI Agent มาสคอตโรงเรียนบ้านหาดเค็ด
              </span>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                {cfgDraft.mascot_name_th} AI Studio · พูดภาษาไทย 100% สไตล์ผู้ช่วย Siri
              </h1>
              <p className="text-xs text-white/90">
                รวมงานนวัตกรรมน้องลิ้นจี่ ข้อมูลโรงเรียนบ้านหาดเค็ด (รหัส 1055010228) ผู้จัดทำ เอกสาร Google Drive และคลังเรียนรู้จากการสนทนาไว้ในที่เดียว
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {effectiveRole === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() =>
                  onNavigate
                    ? onNavigate('/system/cms?tab=AI_VOICE')
                    : (window.location.href = '/system/cms?tab=AI_VOICE')
                }
                className="px-4 py-2.5 rounded-full bg-slate-900/80 hover:bg-slate-900 border border-amber-300/70 text-amber-200 text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer transition"
              >
                <KeyRound className="w-4 h-4" /> ตั้งค่า API Key &amp; เสียงโคลน (Super Admin)
              </button>
            )}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('krupock:open-lychee'))}
              className="px-4 py-2.5 rounded-full bg-white text-violet-800 hover:bg-amber-50 text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer transition"
            >
              <MessageSquareHeart className="w-4 h-4 text-[#FF4D6D]" /> เปิดป๊อปอัปคุยกับน้องลิ้นจี่
            </button>
            <button
              type="button"
              onClick={() =>
                window.open(
                  '/lychee',
                  'NongLycheeMascotWindow',
                  'width=460,height=780,menubar=no,toolbar=no'
                )
              }
              className="px-4 py-2.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              <ExternalLink className="w-3.5 h-3.5" /> เปิดแยกหน้าต่างใหม่
            </button>
          </div>
        </div>

        {/* 4 Swiggy Folder Tabs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`swiggy-folder-tab -mb-3 pb-4 pt-2.5 px-3 text-left transition cursor-pointer flex flex-col gap-1 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white/95'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  {tab.icon}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      active
                        ? 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300'
                        : 'bg-black/20 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                </div>
                <span className="text-xs font-extrabold truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: VOICE & PERSONA */}
      {activeTab === 'VOICE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold flex items-center gap-2">
                <Bot className="w-4 h-4 text-violet-600" /> ตั้งค่าบุคลิกและคำสั่งพื้นฐานน้องลิ้นจี่ (ไทย 100%)
              </h2>
              {canManageConfig && (
                <button
                  type="button"
                  disabled={saveConfigMutation.isPending}
                  onClick={() => saveConfigMutation.mutate()}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#FF4D6D] to-violet-600 text-white font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saveConfigMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">ชื่อมาสคอต (mascot_name_th)</span>
                <input
                  value={cfgDraft.mascot_name_th}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, mascot_name_th: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">บทบาทประจำโรงเรียน</span>
                <input
                  value={cfgDraft.mascot_role_th}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, mascot_role_th: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="font-bold">คำทักทายแรกเมื่อเปิดหน้าต่างน้องลิ้นจี่</span>
              <textarea
                rows={2}
                value={cfgDraft.greeting_th}
                onChange={(e) => setCfgDraft({ ...cfgDraft, greeting_th: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold">System Prompt (บุคลิกเด็กนักเรียนประถม + ตอบภาษาไทย 100%)</span>
              <textarea
                rows={5}
                value={cfgDraft.system_prompt_th || ''}
                onChange={(e) => setCfgDraft({ ...cfgDraft, system_prompt_th: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 leading-relaxed"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <span className="font-bold">พูดออกเสียงภาษาไทยอัตโนมัติ</span>
                <input
                  type="checkbox"
                  checked={cfgDraft.auto_speak}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, auto_speak: e.target.checked })}
                  className="w-4 h-4 accent-[#FF4D6D]"
                />
              </label>
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <span className="font-bold">โหมดตอบความรู้ทั่วไป (สไตล์ Siri)</span>
                <input
                  type="checkbox"
                  checked={cfgDraft.siri_general_mode}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, siri_general_mode: e.target.checked })
                  }
                  className="w-4 h-4 accent-violet-600"
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[24px] border border-pink-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#FF4D6D]" /> ระบบเจนเสียงเด็กนักเรียนประถม (Gemini 3.8 TTS + ไทย)
            </h2>

            {/* Live Central Super Admin API Key & Voice Sync Card */}
            <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="space-y-0.5">
                <div className="font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                  สถานะ API Key &amp; เสียงพากย์กลางจาก Super Admin:
                </div>
                <div className="text-slate-600 dark:text-slate-300 font-bold">
                  Gemini AI: {configQuery.data?.geminiConfigured ? '✓ เชื่อมต่อแล้ว' : 'ยังไม่ตั้งค่า'} · เสียงปัจจุบัน:{' '}
                  <span className="text-indigo-700 dark:text-indigo-300">
                    {configQuery.data?.centralVoice?.voiceLabel || 'เสียงภาษาไทยเบราว์เซอร์'}
                  </span>
                </div>
              </div>
              {effectiveRole === 'SUPER_ADMIN' && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate
                      ? onNavigate('/system/cms?tab=AI_VOICE')
                      : (window.location.href = '/system/cms?tab=AI_VOICE')
                  }
                  className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10.5px] cursor-pointer"
                >
                  ปรับแต่ง API Key / เสียงโคลน →
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="space-y-1 block">
                <span className="font-bold">โหมดระบบเสียงพูด (voice_provider)</span>
                <select
                  value={cfgDraft.voice_provider}
                  onChange={(e) =>
                    setCfgDraft({
                      ...cfgDraft,
                      voice_provider: e.target.value as LycheeVoiceProvider,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
                >
                  <option value="AUTO">อัตโนมัติ (ใช้ Gemini 3.8 TTS เมื่อมีคีย์ / สลับเสียงไทยเบราว์เซอร์)</option>
                  <option value="GEMINI_TTS">Gemini 3.8 Flash TTS (เสียง AI สตูดิโอ)</option>
                  <option value="BROWSER_THAI">เสียงภาษาไทยในเบราว์เซอร์ (เร็ว ไม่ใช้คีย์)</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-bold">เสียงต้นแบบ Gemini 3.8 TTS</span>
                <select
                  value={cfgDraft.gemini_voice_name}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, gemini_voice_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  {GEMINI_VOICE_CHOICES.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-bold">คำบรรยายน้ำเสียง AI (Voice Style Prompt)</span>
                <input
                  value={cfgDraft.voice_style_prompt || ''}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, voice_style_prompt: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-[11px]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1">
                  <span className="font-bold">โทนเสียงสูงใส (Pitch: {cfgDraft.speech_pitch})</span>
                  <input
                    type="range"
                    min="0.9"
                    max="1.7"
                    step="0.02"
                    value={cfgDraft.speech_pitch}
                    onChange={(e) =>
                      setCfgDraft({ ...cfgDraft, speech_pitch: Number(e.target.value) })
                    }
                    className="w-full accent-[#FF4D6D]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">ความเร็วพูด (Rate: {cfgDraft.speech_rate})</span>
                  <input
                    type="range"
                    min="0.8"
                    max="1.35"
                    step="0.02"
                    value={cfgDraft.speech_rate}
                    onChange={(e) =>
                      setCfgDraft({ ...cfgDraft, speech_rate: Number(e.target.value) })
                    }
                    className="w-full accent-violet-600"
                  />
                </label>
              </div>

              {/* Optional Gemini API Key */}
              <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5" /> Gemini API Key (สำหรับโหมด Siri เต็มรูปแบบ &amp; TTS)
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700">
                    {configQuery.data?.geminiConfigured || apiKeyInput
                      ? 'พร้อมใช้งาน AI'
                      : 'โหมดออฟไลน์/คลังความรู้'}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="วาง AIza... (เก็บเฉพาะในเบราว์เซอร์เครื่องนี้)"
                    className="flex-1 rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSavedGeminiKey(apiKeyInput);
                      showToast('บันทึก Gemini API Key ในเบราว์เซอร์แล้ว');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                  >
                    เก็บคีย์
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={testingAudio}
                  onClick={() => void handleTestVoice()}
                  className="px-4 py-2.5 rounded-2xl bg-pink-600 hover:bg-pink-700 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Volume2 className="w-4 h-4" /> {testingAudio ? 'กำลังเจนเสียง...' : 'ทดสอบฟังเสียงไทย'}
                </button>
                {canManageConfig && (
                  <button
                    type="button"
                    disabled={voiceDesignMutation.isPending}
                    onClick={() => voiceDesignMutation.mutate()}
                    className="px-4 py-2.5 rounded-2xl bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200 hover:bg-violet-200 font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Wand2 className="w-4 h-4" />
                    {voiceDesignMutation.isPending ? 'กำลังออกแบบเสียง...' : 'Voice Design 3.8'}
                  </button>
                )}
              </div>

              {cfgDraft.custom_voice_id && (
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  Custom Voice Design ID: {cfgDraft.custom_voice_id}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KNOWLEDGE BASE & ADMIN FILE UPLOAD */}
      {activeTab === 'KNOWLEDGE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {canEdit && (
            <div className="lg:col-span-5 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5 shadow-xs h-fit">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#FF4D6D]" /> สอนความรู้ใหม่ / อัปโหลดเอกสาร
                </h2>
                <label className="px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer hover:bg-indigo-100 flex items-center gap-1">
                  <FileUp className="w-3.5 h-3.5" /> อัปโหลด .txt/.md/.csv
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.json"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e)}
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="font-bold">หัวข้อความรู้ / เอกสาร *</span>
                <input
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  placeholder="เช่น ตารางกิจกรรมวันเด็ก หรือ ประวัติโรงเรียนบ้านหาดเค็ด"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold">หมวดหมู่</span>
                  <input
                    value={kbCategory}
                    onChange={(e) => setKbCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">คำสำคัญ (คั่นด้วย ,)</span>
                  <input
                    value={kbKeywords}
                    onChange={(e) => setKbKeywords(e.target.value)}
                    placeholder="กิจกรรม, ป.1-ม.3, ห้องสมุด"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="font-bold">เนื้อหาที่ต้องการให้น้องลิ้นจี่นำไปตอบ *</span>
                <textarea
                  rows={6}
                  value={kbContent}
                  onChange={(e) => setKbContent(e.target.value)}
                  placeholder="วางข้อความข้อมูลโรงเรียน ระเบียบ คู่มือ หรืออัปโหลดไฟล์ .txt/.md เพื่อให้ AI ศึกษา..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 leading-relaxed"
                />
              </label>

              <button
                type="button"
                disabled={!kbTitle.trim() || !kbContent.trim() || addKbMutation.isPending}
                onClick={() => addKbMutation.mutate()}
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#FF4D6D] to-violet-600 text-white font-extrabold shadow-md cursor-pointer disabled:opacity-50"
              >
                {addKbMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกเข้าคลังความรู้น้องลิ้นจี่'}
              </button>
            </div>
          )}

          <div className={`${canEdit ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
            {knowledgeList.map((doc) => {
              const badge = SOURCE_LABELS[doc.source_type];
              return (
                <div
                  key={doc.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                        {doc.category}
                      </span>
                      <span className="text-[10.5px] text-slate-400">
                        ถูกนำไปตอบแล้ว {doc.hit_count} ครั้ง
                      </span>
                    </div>
                    {canManageConfig && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`ลบคลังความรู้ "${doc.title}" หรือไม่?`)) {
                            deleteKbMutation.mutate(doc.id);
                          }
                        }}
                        className="text-rose-500 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> ลบ
                      </button>
                    )}
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {doc.title}
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                    {doc.content}
                  </p>
                  {doc.keywords.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {doc.keywords.slice(0, 10).map((kw, i) => (
                        <span
                          key={`${kw}-${i}`}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          #{kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: GOOGLE DRIVE KNOWLEDGE IMPORT */}
      {activeTab === 'DRIVE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 rounded-[24px] border border-emerald-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <h2 className="text-sm font-extrabold flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
              <CloudDownload className="w-4 h-4" /> เชื่อมต่อและดึงเอกสารจาก Google Drive ให้น้องลิ้นจี่ศึกษา
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              วางลิงก์ Google Docs, Google Sheets หรือไฟล์ข้อความใน Google Drive (ตั้งค่าแชร์แบบทุกคนที่มีลิงก์อ่านได้ หรือใช้บัญชี Google Drive ที่เชื่อมต่อบนเครื่อง) ระบบจะดึงข้อความเข้ามาจัดเก็บในฐานข้อมูลและให้น้องลิ้นจี่นำไปตอบนักเรียนได้ทันทีค่ะ
            </p>

            <label className="space-y-1 block">
              <span className="font-bold">ลิงก์ Google Drive / Google Docs / Sheets หรือ File ID *</span>
              <input
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://docs.google.com/document/d/... หรือ https://docs.google.com/spreadsheets/d/..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 font-mono text-[11px]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">ชื่อเอกสารในคลังน้องลิ้นจี่ (ไม่บังคับ)</span>
                <input
                  value={driveTitle}
                  onChange={(e) => setDriveTitle(e.target.value)}
                  placeholder="ปล่อยว่างเพื่อใช้ชื่อไฟล์จาก Drive"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">หมวดหมู่เอกสาร</span>
                <input
                  value={driveCategory}
                  onChange={(e) => setDriveCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
            </div>

            {driveError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-rose-700 dark:text-rose-300 font-semibold">
                {driveError}
              </div>
            )}

            <button
              type="button"
              disabled={!driveUrl.trim() || importDriveMutation.isPending}
              onClick={() => importDriveMutation.mutate()}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 text-white font-extrabold shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CloudDownload className="w-4 h-4" />
              {importDriveMutation.isPending
                ? 'กำลังดึงและวิเคราะห์เอกสาร...'
                : 'ดึงข้อมูลจาก Google Drive เข้าคลังทันที'}
            </button>
          </div>

          <div className="lg:col-span-5 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold">ไฟล์โรงเรียนบ้านหาดเค็ดใน Google Drive ของคุณครู</h3>
            <p className="text-[11px] text-slate-500">
              คลิกเพื่อกรอกลิงก์อัตโนมัติและซิงค์เข้าคลังน้องลิ้นจี่ได้ทันที:
            </p>
            <div className="space-y-2.5">
              {SCHOOL_DRIVE_PRESETS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => {
                    setDriveUrl(preset.url);
                    setDriveTitle(preset.title);
                    setDriveCategory(preset.category);
                  }}
                  className="w-full text-left p-3 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-emerald-400 bg-slate-50/70 dark:bg-slate-950/60 transition cursor-pointer space-y-1"
                >
                  <div className="font-extrabold text-slate-900 dark:text-white">{preset.title}</div>
                  <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    {preset.category}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SELF-LEARNING CONVERSATION ARCHIVE */}
      {activeTab === 'CHATS' && (
        <div className="space-y-3 text-xs">
          <div className="rounded-2xl border border-pink-200/80 dark:border-slate-800 bg-pink-50/50 dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                คลังประวัติการสนทนาของนักเรียนและผู้เยี่ยมชม ({chatLogs.length} รายการ)
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                ทุกการพูดคุยจะถูกบันทึกลงฐานข้อมูลอัตโนมัติ คุณครูสามารถกด &quot;บันทึกเป็นคลังคำตอบถาวร&quot; เพื่อสอนน้องลิ้นจี่ให้เลือกคำตอบที่ดีที่สุดในครั้งถัดไปค่ะ
              </p>
            </div>
          </div>

          {chatLogs.map((log) => (
            <div
              key={log.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-extrabold text-[10px]">
                    {log.student_grade}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                    {log.match_source} · ความมั่นใจ {Math.round(log.confidence * 100)}%
                  </span>
                  {log.helpful_rating === 'UP' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                      <ThumbsUp className="w-3 h-3" /> ถูกใจ
                    </span>
                  )}
                  {log.promoted_to_kb && (
                    <span className="px-2 py-0.5 rounded-full bg-pink-100 text-pink-800 text-[10px] font-extrabold">
                      บันทึกเข้าคลังความรู้แล้ว
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] text-slate-400">
                  {new Date(log.created_at).toLocaleString('th-TH')}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                <div>
                  <span className="font-extrabold text-indigo-700 dark:text-indigo-400">คำถาม: </span>
                  <span className="font-semibold">{log.question_th}</span>
                </div>
                <div>
                  <span className="font-extrabold text-[#FF4D6D]">น้องลิ้นจี่ตอบ: </span>
                  <span className="text-slate-700 dark:text-slate-300">{log.answer_th}</span>
                </div>
              </div>

              {canEdit && !log.promoted_to_kb && (
                <div>
                  {promotingChatId === log.id ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={3}
                        value={refinedAnswer}
                        onChange={(e) => setRefinedAnswer(e.target.value)}
                        className="w-full rounded-xl border border-pink-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setPromotingChatId(null)}
                          className="px-3 py-1.5 rounded-full border border-slate-200 font-bold cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            promoteChatMutation.mutate({ id: log.id, answer: refinedAnswer })
                          }
                          className="px-4 py-1.5 rounded-full bg-[#FF4D6D] text-white font-extrabold cursor-pointer"
                        >
                          ยืนยันเก็บเข้าคลังคำตอบถาวร
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPromotingChatId(log.id);
                        setRefinedAnswer(log.answer_th);
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 text-pink-700 dark:text-pink-300 font-extrabold cursor-pointer hover:bg-pink-100 transition"
                    >
                      + อนุมัติ/ปรับแก้เพื่อบันทึกเข้าคลังคำตอบถาวร (Promote to KB)
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
