import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Home,
  Loader2,
  RotateCcw,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BRAND_CREATOR_INFO,
  getObecTalentQuestions,
  OBEC_ETHICAL_CAUTION_TH,
  OBEC_TALENT_DOMAIN_MAP,
  OBEC_TALENT_DOMAINS,
  PRIMARY_PRELIM_TABLE2,
  SECONDARY_PRELIM_TABLE3,
  type ObecTalentDomainKey,
  type ObecTalentFormKind,
  type ObecTalentLevelBand,
  type PrelimScoringResult,
  type SpecificScoringResult,
} from '@obec/shared';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { TalentSpiderWebChart } from './TalentSpiderWebChart';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

interface KioskStudentItem {
  id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  grade_level: string;
  room_number: string;
  level_group: string;
  level_band: ObecTalentLevelBand;
  photo_url: string;
  has_prelim_done: boolean;
  passed_domains: ObecTalentDomainKey[];
  cleared_domains?: ObecTalentDomainKey[];
  domain_pcts?: Record<string, number>;
  specific_done: ObecTalentDomainKey[];
}

interface KioskRosterResponse {
  ok: boolean;
  school_name: string;
  affiliation: string;
  default_academic_year?: string;
  academic_year: string;
  available_years?: string[];
  semester: string;
  grades: Array<{
    grade_level: string;
    level_group: string;
    level_band: ObecTalentLevelBand;
    total: number;
    assessed: number;
  }>;
  students: KioskStudentItem[];
}

interface AiVoicePublicStatus {
  ok: boolean;
  talent?: {
    ready: boolean;
    provider: string;
    voiceLabel: string;
  };
}

interface StudentInteractiveTalentKioskProps {
  /** Standalone full-screen tablet kiosk mode (/talent-kiosk) vs embedded tab inside Innovation Hub */
  standalone?: boolean;
  academicYear?: string;
  onCompleted?: () => void;
  onExitStandalone?: () => void;
}

const ENCOURAGE_TH = [
  'เก่งมากเลย! ตอบตามความจริงของหนูได้เลยนะ',
  'เยี่ยมมาก! ไปต่อข้อถัดไปกันเลย',
  'ใกล้เสร็จแล้ว ตั้งใจฟังแล้วเลือก ใช่ หรือ ไม่ใช่ นะครับ/คะ',
  'สุดยอดเลย! ทุกคำตอบช่วยให้คุณครูรู้จักจุดเด่นของหนูมากขึ้น',
];

function speakThaiText(
  text: string,
  rate: number,
  onStart?: () => void,
  onEnd?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'th-TH';
    utter.rate = rate;
    utter.pitch = 1.05;
    const voices = window.speechSynthesis.getVoices();
    const thaiVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('th')) ||
      voices.find((v) => /thai|kanya|narisa|niwat|premwadee/i.test(v.name));
    if (thaiVoice) utter.voice = thaiVoice;
    utter.onstart = () => onStart?.();
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

export const StudentInteractiveTalentKiosk: React.FC<StudentInteractiveTalentKioskProps> = ({
  standalone = false,
  academicYear: externalAcademicYear,
  onCompleted,
  onExitStandalone,
}) => {
  const { siteSettings } = useSiteSettings();
  const creatorCredit = siteSettings.footer_config?.authorCredit;
  const creatorName = creatorCredit?.authorName || BRAND_CREATOR_INFO.creatorName;
  const creatorRole =
    creatorCredit?.authorRole ||
    'ครูชำนาญการ โรงเรียนบ้านหาดเค็ด · ผู้วิจัยและพัฒนาระบบวัดแววความสามารถพิเศษ สพฐ.';
  const creatorOrg = siteSettings.organization_name_th || 'โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1 (สพฐ.)';

  const [stage, setStage] = useState<'pick_student' | 'choose_form' | 'quiz' | 'result'>(
    'pick_student'
  );
  const [selectedYear, setSelectedYear] = useState<string>(externalAcademicYear || '');
  const [selectedGrade, setSelectedGrade] = useState<string>('ป.4');
  const [selectedStudent, setSelectedStudent] = useState<KioskStudentItem | null>(null);
  const [formKind, setFormKind] = useState<ObecTalentFormKind>('PRELIMINARY');
  const [specificDomain, setSpecificDomain] = useState<ObecTalentDomainKey | undefined>(undefined);
  const [partialDomain, setPartialDomain] = useState<ObecTalentDomainKey | undefined>(undefined);
  const activeDomainMeta =
    (formKind === 'SPECIFIC' && specificDomain ? OBEC_TALENT_DOMAIN_MAP[specificDomain] : null) ||
    (formKind === 'PRELIMINARY' && partialDomain ? OBEC_TALENT_DOMAIN_MAP[partialDomain] : null);

  // Interactive audio reader state (ON by default so non-fluent readers hear every question automatically!)
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [speechRate, setSpeechRate] = useState<number>(0.92);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);

  // Quiz state
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [flashChoice, setFlashChoice] = useState<'yes' | 'no' | null>(null);
  const [startedAtMs, setStartedAtMs] = useState<number>(Date.now());
  const [savedResult, setSavedResult] = useState<{
    prelim?: PrelimScoringResult;
    specific?: SpecificScoringResult;
    recommendedDomains: ObecTalentDomainKey[];
    justCompletedDomain?: ObecTalentDomainKey;
    justCompletedFormKind: ObecTalentFormKind;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const advanceTimerRef = useRef<number | null>(null);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlCacheRef = useRef<Map<string, string>>(new Map());
  const speakSeqRef = useRef<number>(0);

  useEffect(() => {
    if (externalAcademicYear && externalAcademicYear !== 'ALL') {
      setSelectedYear(externalAcademicYear);
    }
  }, [externalAcademicYear]);

  const voiceStatusQuery = useQuery({
    queryKey: ['system-ai-voice-public-status'],
    queryFn: async (): Promise<AiVoicePublicStatus> => {
      const res = await fetch(`${API_BASE}/system/ai-voice/public-status`);
      if (!res.ok) return { ok: false };
      return res.json();
    },
    staleTime: 60_000,
  });

  const useServerAiVoice = Boolean(
    voiceStatusQuery.data?.talent?.ready &&
      voiceStatusQuery.data?.talent?.provider &&
      voiceStatusQuery.data.talent.provider !== 'BROWSER_THAI'
  );

  const rosterQuery = useQuery({
    queryKey: ['talent-kiosk-roster', selectedYear],
    queryFn: async (): Promise<KioskRosterResponse> => {
      const qs = selectedYear ? `?academic_year=${encodeURIComponent(selectedYear)}` : '';
      const res = await fetch(`${API_BASE}/talent-screening/kiosk/roster${qs}`);
      if (!res.ok) throw new Error('ไม่สามารถโหลดรายชื่อนักเรียนได้');
      return res.json();
    },
  });

  const effectiveAcademicYear = selectedYear || rosterQuery.data?.academic_year || '2569';
  const availableYears = rosterQuery.data?.available_years || [effectiveAcademicYear];

  const grades = rosterQuery.data?.grades || [];
  const studentsInGrade = useMemo(
    () => (rosterQuery.data?.students || []).filter((s) => s.grade_level === selectedGrade),
    [rosterQuery.data?.students, selectedGrade]
  );

  // Keep selectedStudent fresh after refetch (e.g. after completing a cleared domain)
  useEffect(() => {
    if (!selectedStudent || !rosterQuery.data?.students) return;
    const latest = rosterQuery.data.students.find((s) => s.id === selectedStudent.id);
    if (latest) setSelectedStudent(latest);
  }, [rosterQuery.data?.students, selectedStudent?.id]);

  // Pick a valid initial grade once loaded
  useEffect(() => {
    if (grades.length > 0 && !grades.some((g) => g.grade_level === selectedGrade)) {
      setSelectedGrade(grades[0].grade_level);
    }
  }, [grades, selectedGrade]);

  const activeForm = useMemo(() => {
    if (!selectedStudent) return null;
    const base = getObecTalentQuestions(selectedStudent.level_band, formKind, specificDomain);
    if (formKind === 'PRELIMINARY' && partialDomain) {
      const table =
        selectedStudent.level_band === 'SECONDARY'
          ? SECONDARY_PRELIM_TABLE3
          : PRIMARY_PRELIM_TABLE2;
      const allowed = new Set(table[partialDomain].items);
      const filteredItems = base.items.filter((it) => allowed.has(it.no));
      return {
        ...base,
        titleTh: `ตอบใหม่เฉพาะ${OBEC_TALENT_DOMAIN_MAP[partialDomain].nameTh} (${filteredItems.length} ข้อ)`,
        items: filteredItems,
      };
    }
    return base;
  }, [selectedStudent, formKind, specificDomain, partialDomain]);

  const questions = activeForm?.items || [];
  const currentQuestion = questions[currentIndex] || null;
  const answeredCount = Object.keys(answers).length;
  const allAnswered = questions.length > 0 && answeredCount >= questions.length;

  const stopAllAudio = useCallback(() => {
    speakSeqRef.current += 1;
    if (activeAudioElRef.current) {
      try {
        activeAudioElRef.current.pause();
        activeAudioElRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  // Stop speech when leaving or unmounting
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      stopAllAudio();
    };
  }, [stopAllAudio]);

  const playInteractiveSpeech = useCallback(
    async (spokenText: string) => {
      stopAllAudio();
      const mySeq = speakSeqRef.current;

      if (!useServerAiVoice) {
        speakThaiText(
          spokenText,
          speechRate,
          () => setIsSpeaking(true),
          () => setIsSpeaking(false)
        );
        return;
      }

      try {
        setIsSpeaking(true);
        let objUrl = audioUrlCacheRef.current.get(spokenText);
        if (!objUrl) {
          const resp = await fetch(`${API_BASE}/system/ai-voice/speak`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: spokenText, target: 'talent' }),
          });
          const json = (await resp.json()) as {
            ok?: boolean;
            audio?: { mode?: string; audioBase64?: string; mimeType?: string };
          };
          if (mySeq !== speakSeqRef.current) return;

          if (json?.audio?.audioBase64) {
            const bytes = Uint8Array.from(atob(json.audio.audioBase64), (c) => c.charCodeAt(0));
            const blob = new Blob([bytes], { type: json.audio.mimeType || 'audio/wav' });
            objUrl = URL.createObjectURL(blob);
            audioUrlCacheRef.current.set(spokenText, objUrl);
          } else {
            // Graceful fallback to browser Thai TTS
            speakThaiText(
              spokenText,
              speechRate,
              () => setIsSpeaking(true),
              () => setIsSpeaking(false)
            );
            return;
          }
        }

        if (mySeq !== speakSeqRef.current) return;
        const audio = new Audio(objUrl);
        audio.playbackRate = Math.max(0.75, Math.min(1.25, speechRate));
        activeAudioElRef.current = audio;
        audio.onended = () => {
          if (mySeq === speakSeqRef.current) setIsSpeaking(false);
        };
        audio.onerror = () => {
          if (mySeq === speakSeqRef.current) {
            speakThaiText(
              spokenText,
              speechRate,
              () => setIsSpeaking(true),
              () => setIsSpeaking(false)
            );
          }
        };
        await audio.play();
      } catch {
        if (mySeq === speakSeqRef.current) {
          speakThaiText(
            spokenText,
            speechRate,
            () => setIsSpeaking(true),
            () => setIsSpeaking(false)
          );
        }
      }
    },
    [speechRate, stopAllAudio, useServerAiVoice]
  );

  const readCurrentQuestionAloud = useCallback(() => {
    if (!currentQuestion) return;
    const spoken = `ข้อที่ ${currentQuestion.no} ... ${currentQuestion.text} ... ตอบว่า ใช่ หรือ ไม่ใช่ คะ`;
    void playInteractiveSpeech(spoken);
  }, [currentQuestion, playInteractiveSpeech]);

  // Automatically read each question aloud whenever question index changes in quiz stage!
  useEffect(() => {
    if (stage !== 'quiz' || !audioEnabled || !currentQuestion) return;
    const t = window.setTimeout(() => {
      readCurrentQuestionAloud();
    }, 180);
    return () => {
      window.clearTimeout(t);
    };
  }, [stage, currentIndex, audioEnabled, currentQuestion, readCurrentQuestionAloud]);

  const submitMutation = useMutation({
    mutationFn: async (finalAnswers: Record<string, boolean>) => {
      if (!selectedStudent) throw new Error('ยังไม่ได้เลือกนักเรียน');
      const durationSeconds = Math.max(5, Math.round((Date.now() - startedAtMs) / 1000));
      const res = await fetch(`${API_BASE}/talent-screening/kiosk/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: selectedStudent.id,
          form_kind: formKind,
          specific_domain: formKind === 'SPECIFIC' ? specificDomain : undefined,
          partial_domain: formKind === 'PRELIMINARY' ? partialDomain : undefined,
          academic_year: effectiveAcademicYear,
          respondent_name: selectedStudent.full_name,
          used_audio_reader: audioEnabled,
          answers: finalAnswers,
          duration_seconds: durationSeconds,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'บันทึกคำตอบไม่สำเร็จ');
      }
      return data as {
        ok: boolean;
        session: {
          prelim_result?: PrelimScoringResult;
          specific_result?: SpecificScoringResult;
        };
      };
    },
    onSuccess: (data) => {
      const prelim = data.session.prelim_result;
      const specific = data.session.specific_result;
      const completedDomKey = specific?.domainKey || partialDomain;
      const completedKind = formKind;

      // Optimistically update selectedStudent immediately so the result screen shows
      // accurate completed vs remaining 8 OBEC domains with zero delay!
      let nextRemainingCount = OBEC_TALENT_DOMAINS.length;
      setSelectedStudent((prev) => {
        if (!prev) return prev;
        const nextSpecificDone =
          completedKind === 'SPECIFIC' && completedDomKey
            ? Array.from(new Set([...(prev.specific_done || []), completedDomKey]))
            : prev.specific_done || [];
        const nextCleared =
          completedKind === 'PRELIMINARY' && partialDomain
            ? (prev.cleared_domains || []).filter((dk) => dk !== partialDomain)
            : completedKind === 'PRELIMINARY'
            ? []
            : prev.cleared_domains || [];
        const nextPassed = prelim?.passedDomains ?? prev.passed_domains;
        nextRemainingCount = OBEC_TALENT_DOMAINS.filter(
          (d) => !nextSpecificDone.includes(d.key)
        ).length;
        return {
          ...prev,
          has_prelim_done: completedKind === 'PRELIMINARY' ? true : prev.has_prelim_done,
          passed_domains: nextPassed,
          cleared_domains: nextCleared,
          specific_done: nextSpecificDone,
        };
      });

      setSavedResult({
        prelim,
        specific,
        recommendedDomains: prelim?.passedDomains || [],
        justCompletedDomain: completedDomKey,
        justCompletedFormKind: completedKind,
      });
      setStage('result');
      void rosterQuery.refetch();
      onCompleted?.();
      if (audioEnabled && selectedStudent) {
        const nextHint =
          nextRemainingCount > 0
            ? ` ยังเหลืออีก ${nextRemainingCount} ด้าน หนูสามารถกดปุ่มทำด้านถัดไปด้านล่างได้เลยนะคะ`
            : ' สุดยอดมากเลย หนูทำครบทั้ง 8 ด้านเรียบร้อยแล้วค่ะ';
        void playInteractiveSpeech(
          `เก่งมากเลยค่ะ ${selectedStudent.full_name} บันทึกผลแบบสำรวจแววความสามารถพิเศษเรียบร้อยแล้วค่ะ${nextHint}`
        );
      }
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกคำตอบไม่สำเร็จ');
    },
  });

  const handleStartForm = (
    kind: ObecTalentFormKind,
    domain?: ObecTalentDomainKey,
    partialPrelimDomain?: ObecTalentDomainKey
  ) => {
    setFormKind(kind);
    setSpecificDomain(kind === 'SPECIFIC' ? domain : undefined);
    setPartialDomain(kind === 'PRELIMINARY' ? partialPrelimDomain : undefined);
    setAnswers({});
    setCurrentIndex(0);
    setErrorMsg('');
    setStartedAtMs(Date.now());
    setSavedResult(null);
    setStage('quiz');
  };

  const handleAnswer = (val: boolean) => {
    if (!currentQuestion || submitMutation.isPending) return;
    stopAllAudio();
    setFlashChoice(val ? 'yes' : 'no');
    const nextAnswers = { ...answers, [String(currentQuestion.no)]: val };
    setAnswers(nextAnswers);

    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = window.setTimeout(() => {
      setFlashChoice(null);
      if (currentIndex + 1 < questions.length) {
        setCurrentIndex(currentIndex + 1);
      } else {
        // Reached the final question -> automatically submit!
        submitMutation.mutate(nextAnswers);
      }
    }, 180);
  };

  // Keyboard shortcuts during quiz (Y = Yes, N = No, Space = Replay Audio)
  useEffect(() => {
    if (stage !== 'quiz') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'y' || e.key === 'Y') handleAnswer(true);
      else if (e.key === 'n' || e.key === 'N') handleAnswer(false);
      else if (e.code === 'Space') {
        e.preventDefault();
        readCurrentQuestionAloud();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const resetForNextStudent = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSelectedStudent(null);
    setAnswers({});
    setCurrentIndex(0);
    setSavedResult(null);
    setStage('pick_student');
  };

  const wrapperCls = standalone
    ? 'min-h-screen bg-gradient-to-br from-sky-50 via-indigo-50 to-amber-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950 p-3 sm:p-6'
    : '';

  return (
    <div className={wrapperCls}>
      <div className={standalone ? 'max-w-5xl mx-auto space-y-4' : 'space-y-4'}>
        {/* Top Interactive Banner */}
        <div className="rounded-[26px] bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white p-4 sm:p-5 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-black text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              โหมดนักเรียนประเมินตนเองแบบ Interactive · ปีการศึกษา {effectiveAcademicYear}
              {useServerAiVoice && (
                <span className="ml-1 px-2 py-0.2 rounded-full bg-emerald-400 text-slate-950 text-[10px]">
                  🎙️ {voiceStatusQuery.data?.talent?.voiceLabel || 'เสียงพากย์คุณครู AI'}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-black">
              แบบสำรวจแววความสามารถพิเศษ สพฐ. 8 ด้าน — {rosterQuery.data?.school_name || 'โรงเรียนบ้านหาดเค็ด'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="ปีการศึกษา"
              value={effectiveAcademicYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setSelectedStudent(null);
                setStage('pick_student');
              }}
              className="rounded-full bg-white/20 hover:bg-white/30 text-white px-3 py-2 font-black text-xs cursor-pointer border border-white/30"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr} className="text-slate-900">
                  ปีการศึกษา {yr}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const next = !audioEnabled;
                setAudioEnabled(next);
                if (!next) stopAllAudio();
              }}
              className={`px-3.5 py-2 rounded-full font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition ${
                audioEnabled
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-white/20 text-white hover:bg-white/30'
              }`}
            >
              {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{audioEnabled ? 'อ่านคำถามอัตโนมัติ: เปิด' : 'ปิดเสียงอ่าน'}</span>
            </button>

            <select
              aria-label="ความเร็วเสียงอ่าน"
              value={String(speechRate)}
              onChange={(e) => setSpeechRate(Number(e.target.value))}
              className="rounded-full bg-white/95 text-slate-900 px-3 py-2 font-black text-xs cursor-pointer"
            >
              <option value="0.78">เสียงช้ามาก (อนุบาล/ป.ต้น)</option>
              <option value="0.92">เสียงช้าพอดี (แนะนำ)</option>
              <option value="1.05">เสียงปกติ</option>
            </select>

            {standalone && onExitStandalone && (
              <button
                type="button"
                onClick={onExitStandalone}
                className="px-4 py-2 rounded-full bg-white hover:bg-amber-50 text-indigo-800 font-black text-xs inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
              >
                <Home className="w-3.5 h-3.5" />
                <span>กลับไปยังหน้าต่างหลัก</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 text-rose-700 dark:text-rose-200 font-bold text-xs">
            {errorMsg}
          </div>
        )}

        {/* ================================================================= */}
        {/* STAGE 1: PICK GRADE & STUDENT FROM SCHOOL DATABASE                */}
        {/* ================================================================= */}
        {stage === 'pick_student' && (
          <div className="rounded-[26px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-sm space-y-5">
            <div className="space-y-2">
              <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center">
                  1
                </span>
                หนูอยู่ชั้นไหนเอ่ย? กดเลือกชั้นเรียนของตนเองได้เลย
              </div>
              <div className="flex flex-wrap gap-2">
                {grades.map((g) => {
                  const active = g.grade_level === selectedGrade;
                  return (
                    <button
                      key={g.grade_level}
                      type="button"
                      onClick={() => setSelectedGrade(g.grade_level)}
                      className={`px-4 py-2.5 rounded-2xl border-2 font-black text-sm transition cursor-pointer flex items-center gap-2 ${
                        active
                          ? 'border-indigo-600 bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md scale-[1.03]'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:border-indigo-300'
                      }`}
                    >
                      <span>ชั้น {g.grade_level}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] ${
                          active ? 'bg-white/25 text-white' : 'bg-white dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {g.assessed}/{g.total}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center">
                  2
                </span>
                แตะเลือกรูปและชื่อของหนูในชั้น {selectedGrade} (ดึงจากฐานข้อมูลโรงเรียน)
              </div>

              {rosterQuery.isLoading ? (
                <div className="py-10 text-center text-slate-500 font-bold flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                  กำลังโหลดรายชื่อนักเรียน...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {studentsInGrade.map((stu) => (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => {
                        setSelectedStudent(stu);
                        setStage('choose_form');
                        if (audioEnabled) {
                          speakThaiText(
                            `สวัสดีค่ะ ${stu.full_name} กดปุ่มสีเขียวเพื่อเริ่มทำแบบสำรวจแววความสามารถพิเศษได้เลยค่ะ`,
                            speechRate
                          );
                        }
                      }}
                      className="group rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-indigo-500 bg-gradient-to-br from-white to-indigo-50/40 dark:from-slate-900 dark:to-slate-950 p-3.5 text-left transition hover:shadow-md cursor-pointer flex items-center gap-3"
                    >
                      {stu.photo_url ? (
                        <img
                          src={stu.photo_url}
                          alt={stu.full_name}
                          className="w-14 h-14 rounded-2xl object-cover border-2 border-indigo-200 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white font-black text-lg flex items-center justify-center shrink-0 shadow-xs">
                          {stu.student_number}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10.5px] font-black">
                            เลขที่ {stu.student_number}
                          </span>
                          {stu.has_prelim_done && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black inline-flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" /> ประเมินแล้ว
                            </span>
                          )}
                        </div>
                        <div className="font-black text-sm text-slate-900 dark:text-white truncate group-hover:text-indigo-700">
                          {stu.full_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          ชั้น {stu.grade_level} ·{' '}
                          {stu.level_band === 'SECONDARY'
                            ? 'แบบชุดมัธยมศึกษา (58 ข้อ)'
                            : 'แบบชุดประถมศึกษา (56 ข้อ)'}
                        </div>
                      </div>
                      <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STAGE 2: CHOOSE PRELIMINARY OR SPECIFIC-DOMAIN FORM               */}
        {/* ================================================================= */}
        {stage === 'choose_form' && selectedStudent && (
          <div className="rounded-[26px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                {selectedStudent.photo_url ? (
                  <img
                    src={selectedStudent.photo_url}
                    alt={selectedStudent.full_name}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-indigo-300"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-black text-xl flex items-center justify-center">
                    {selectedStudent.student_number}
                  </div>
                )}
                <div>
                  <div className="text-xs font-black text-indigo-600">
                    สวัสดีจ้า! กำลังเลือกแบบสำรวจสำหรับ
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {selectedStudent.full_name} (ชั้น {selectedStudent.grade_level} เลขที่{' '}
                    {selectedStudent.student_number})
                  </h3>
                  <div className="text-xs text-slate-500">
                    ระบบเลือกชุดคำถามมาตรฐาน สพฐ.:{' '}
                    <b>
                      {selectedStudent.level_band === 'SECONDARY'
                        ? 'ระดับมัธยมศึกษา'
                        : 'ระดับประถมศึกษา'}
                    </b>{' '}
                    ให้อัตโนมัติ
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStage('pick_student')}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> เปลี่ยนชื่อนักเรียน
              </button>
            </div>

            {/* Highlighted Banner when Teacher Cleared Specific Domain(s) for Retake */}
            {(selectedStudent.cleared_domains || []).length > 0 && (
              <div className="rounded-[22px] border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2.5">
                <div className="font-black text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  คุณครูเปิดสิทธิ์ให้หนูตอบคำถามใหม่เฉพาะด้านต่อไปนี้ (ปีการศึกษา {effectiveAcademicYear}):
                </div>
                <div className="flex flex-wrap gap-2">
                  {(selectedStudent.cleared_domains || []).map((dk) => {
                    const dom = OBEC_TALENT_DOMAIN_MAP[dk];
                    const itemCnt = (
                      selectedStudent.level_band === 'SECONDARY'
                        ? SECONDARY_PRELIM_TABLE3
                        : PRIMARY_PRELIM_TABLE2
                    )[dk].items.length;
                    return (
                      <button
                        key={dk}
                        type="button"
                        onClick={() => handleStartForm('PRELIMINARY', undefined, dk)}
                        className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs inline-flex items-center gap-2 shadow-md cursor-pointer transition"
                      >
                        <span>{dom.emoji}</span>
                        <span>ตอบใหม่เฉพาะ{dom.shortTh} ({itemCnt} ข้อ)</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary CTA: Preliminary Screening (56 or 58 items) */}
            <button
              type="button"
              onClick={() => handleStartForm('PRELIMINARY')}
              className="w-full rounded-[24px] bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-600 hover:brightness-105 text-white p-5 sm:p-6 text-left shadow-lg transition cursor-pointer flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-black">
                  ⭐ ขั้นตอนที่ 1 ({selectedStudent.has_prelim_done ? 'ทำใหม่ทั้งหมดได้ทุกเมื่อ' : 'แนะนำสำหรับทุกคน'})
                </div>
                <div className="text-xl sm:text-2xl font-black">
                  {selectedStudent.has_prelim_done
                    ? 'เริ่มตอบแบบสำรวจขั้นต้นใหม่ทั้งหมด'
                    : 'เริ่มทำแบบสำรวจแววความสามารถพิเศษขั้นต้น'}{' '}
                  ({selectedStudent.level_band === 'SECONDARY' ? '58 ข้อ' : '56 ข้อ'})
                </div>
                <p className="text-xs sm:text-sm text-white/90">
                  ครอบคลุมความสามารถพิเศษทั้ง 8 ด้าน · ระบบอ่านข้อคำถามภาษาไทยให้ฟังทีละข้ออัตโนมัติ แค่กดปุ่ม{' '}
                  <b>"ใช่"</b> หรือ <b>"ไม่ใช่"</b>
                </p>
              </div>
              <div className="px-6 py-3 rounded-full bg-white text-emerald-700 font-black text-base inline-flex items-center gap-2 shadow-md">
                <span>เริ่มเลย!</span>
                <ArrowRight className="w-5 h-5" />
              </div>
            </button>

            {/* Quick Single-Domain Preliminary Retake Strip */}
            {selectedStudent.has_prelim_done && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
                <div className="text-xs font-black text-slate-700 dark:text-slate-200">
                  หรือเลือกตอบคำถามขั้นต้นใหม่เฉพาะ 1 ด้าน (เพื่อความชัดเจนโดยไม่กระทบด้านอื่น):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {OBEC_TALENT_DOMAINS.map((dom) => {
                    const isCleared = (selectedStudent.cleared_domains || []).includes(dom.key);
                    const pct = selectedStudent.domain_pcts?.[dom.key] ?? 0;
                    const cnt = (
                      selectedStudent.level_band === 'SECONDARY'
                        ? SECONDARY_PRELIM_TABLE3
                        : PRIMARY_PRELIM_TABLE2
                    )[dom.key].items.length;
                    return (
                      <button
                        key={`re-${dom.key}`}
                        type="button"
                        onClick={() => handleStartForm('PRELIMINARY', undefined, dom.key)}
                        className={`px-3 py-1.5 rounded-xl border text-[11px] font-black cursor-pointer transition inline-flex items-center gap-1 ${
                          isCleared
                            ? 'border-amber-400 bg-amber-100 text-amber-900'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                        }`}
                      >
                        <span>{dom.emoji}</span>
                        <span>{dom.shortTh}</span>
                        <span className="text-[10px] opacity-75">
                          ({isCleared ? 'รอตอบใหม่' : `${Math.round(pct)}%`} · {cnt} ข้อ)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Stage 2 Specific-Domain Deep Dive (8 Official OBEC Specific Forms) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-black text-sm text-slate-800 dark:text-slate-100">
                  หรือเลือกทำแบบสำรวจเจาะลึกเฉพาะด้าน (ขั้นตอนที่ 2 — ครบทั้ง 8 ด้านตามคู่มือ สพฐ.)
                </div>
                <span className="px-3 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-xs font-black">
                  ทำแล้ว {selectedStudent.specific_done.length} / {OBEC_TALENT_DOMAINS.length} ด้าน
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {OBEC_TALENT_DOMAINS.map((dom, domIdx) => {
                  const isSuggested = selectedStudent.passed_domains.includes(dom.key);
                  const isDone = selectedStudent.specific_done.includes(dom.key);
                  const formMeta = getObecTalentQuestions(
                    selectedStudent.level_band,
                    'SPECIFIC',
                    dom.key
                  );
                  return (
                    <button
                      key={dom.key}
                      type="button"
                      onClick={() => handleStartForm('SPECIFIC', dom.key)}
                      className={`rounded-2xl border-2 p-3.5 text-left transition cursor-pointer space-y-1.5 ${
                        isDone
                          ? 'border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 hover:border-emerald-500'
                          : isSuggested
                          ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/30 shadow-xs hover:shadow-md'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-indigo-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-2xl flex items-center gap-1">
                          <span>{dom.emoji}</span>
                          <span className="text-[10px] font-black text-slate-400">#{domIdx + 1}</span>
                        </span>
                        <div className="flex items-center gap-1">
                          {isSuggested && !isDone && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                              แนะนำต่อ!
                            </span>
                          )}
                          {isDone ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              ✓ ทำแล้ว
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                              ยังไม่ได้ทำ
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="font-black text-xs text-slate-900 dark:text-white">
                        {dom.shortTh}
                      </div>
                      <div className="text-[11px] font-bold text-slate-500">
                        {formMeta.items.length} ข้อ (ใช่ / ไม่ใช่)
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STAGE 3: INTERACTIVE VOICE-READER YES / NO QUESTION CARD          */}
        {/* ================================================================= */}
        {stage === 'quiz' && selectedStudent && activeForm && currentQuestion && (
          <div className="rounded-[28px] border-2 border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-xl space-y-6">
            {/* Top Progress Strip */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-black">
                    {selectedStudent.full_name} (ชั้น {selectedStudent.grade_level})
                  </span>
                  <span className="font-bold text-slate-500 hidden sm:inline">
                    {activeForm.titleTh}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-indigo-700 dark:text-indigo-300 text-sm tabular-nums">
                    ข้อที่ {currentQuestion.no} / {questions.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStage('choose_form')}
                    className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold cursor-pointer"
                  >
                    ออก
                  </button>
                </div>
              </div>

              <div className="w-full h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${Math.round(((currentIndex + 1) / questions.length) * 100)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 font-bold">
                <span>
                  {ENCOURAGE_TH[Math.floor(currentIndex / 12) % ENCOURAGE_TH.length]}
                </span>
                <span>ตอบแล้ว {answeredCount} ข้อ</span>
              </div>
            </div>

            {/* Big Readable Question Display + Replay Audio Button */}
            <div className="rounded-[26px] bg-gradient-to-br from-indigo-50 via-white to-sky-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/40 border-2 border-indigo-100 dark:border-indigo-900 p-6 sm:p-8 text-center space-y-5">
              <div className="flex items-center justify-center gap-3">
                <span className="px-4 py-1.5 rounded-full bg-indigo-600 text-white font-black text-sm shadow-xs">
                  ข้อที่ {currentQuestion.no}
                </span>
                <button
                  type="button"
                  onClick={readCurrentQuestionAloud}
                  className={`px-4 py-1.5 rounded-full font-black text-xs inline-flex items-center gap-1.5 cursor-pointer transition shadow-sm ${
                    isSpeaking
                      ? 'bg-amber-400 text-slate-950 animate-pulse'
                      : 'bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-50'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{isSpeaking ? 'กำลังอ่านให้ฟัง...' : 'ฟังคำถามอีกครั้ง (Space)'}</span>
                </button>
              </div>

              <p className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white leading-relaxed max-w-3xl mx-auto">
                “{currentQuestion.text}”
              </p>

              <p className="text-xs text-slate-500 font-bold">
                ถ้าหนูแสดงพฤติกรรมนี้บ่อยครั้ง หรือเคยแสดงให้เห็นอย่างน้อย 1 ครั้ง ให้กด{' '}
                <span className="text-emerald-600 font-black">“ใช่”</span> · ถ้าไม่เคยหรือไม่ตรงกับหนู ให้กด{' '}
                <span className="text-rose-600 font-black">“ไม่ใช่”</span>
              </p>
            </div>

            {/* HUGE Touch-Friendly YES / NO Interactive Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                disabled={submitMutation.isPending}
                onClick={() => handleAnswer(true)}
                className={`rounded-[24px] p-6 sm:p-7 border-4 text-white font-black transition cursor-pointer flex items-center justify-center gap-4 shadow-lg active:scale-[0.98] ${
                  flashChoice === 'yes' || answers[String(currentQuestion.no)] === true
                    ? 'border-emerald-300 bg-gradient-to-r from-emerald-500 to-teal-600 scale-[1.02] ring-4 ring-emerald-400/40'
                    : 'border-emerald-400/60 bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105'
                }`}
              >
                <span className="w-14 h-14 rounded-full bg-white/25 flex items-center justify-center shrink-0">
                  <Check className="w-9 h-9 stroke-[3.2]" />
                </span>
                <div className="text-left">
                  <div className="text-2xl sm:text-3xl leading-none">ใช่</div>
                  <div className="text-xs sm:text-sm font-bold text-emerald-50 mt-1">
                    หนูเป็นแบบนี้ / ชอบทำแบบนี้
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={submitMutation.isPending}
                onClick={() => handleAnswer(false)}
                className={`rounded-[24px] p-6 sm:p-7 border-4 text-white font-black transition cursor-pointer flex items-center justify-center gap-4 shadow-lg active:scale-[0.98] ${
                  flashChoice === 'no' || answers[String(currentQuestion.no)] === false
                    ? 'border-rose-300 bg-gradient-to-r from-rose-500 to-pink-600 scale-[1.02] ring-4 ring-rose-400/40'
                    : 'border-rose-400/60 bg-gradient-to-r from-rose-500 to-orange-500 hover:brightness-105'
                }`}
              >
                <span className="w-14 h-14 rounded-full bg-white/25 flex items-center justify-center shrink-0">
                  <X className="w-9 h-9 stroke-[3.2]" />
                </span>
                <div className="text-left">
                  <div className="text-2xl sm:text-3xl leading-none">ไม่ใช่</div>
                  <div className="text-xs sm:text-sm font-bold text-rose-50 mt-1">
                    หนูยังไม่ค่อยทำ / ไม่ตรงกับหนู
                  </div>
                </div>
              </button>
            </div>

            {/* Bottom Navigation Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <ArrowLeft className="w-4 h-4" /> ย้อนกลับข้อก่อนหน้า
              </button>

              {submitMutation.isPending ? (
                <div className="inline-flex items-center gap-2 text-indigo-600 font-black text-sm">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  กำลังวิเคราะห์คะแนนทั้ง 8 ด้านและบันทึกลงฐานข้อมูล...
                </div>
              ) : allAnswered ? (
                <button
                  type="button"
                  onClick={() => submitMutation.mutate(answers)}
                  className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 text-white font-black text-sm inline-flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> ส่งคำตอบ &amp; ดูแผนผัง Spider Web!
                </button>
              ) : (
                <span className="text-[11px] font-bold text-slate-400">
                  กดปุ่ม ใช่ หรือ ไม่ใช่ ระบบจะเลื่อนข้อถัดไปและอ่านให้อัตโนมัติ
                </span>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STAGE 4: CELEBRATION & INSTANT 8-AXIS SPIDER WEB RESULT           */}
        {/* ================================================================= */}
        {stage === 'result' && selectedStudent && savedResult && (
          <div className="rounded-[28px] border-2 border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-xl space-y-5">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-lg">
                <Award className="w-9 h-9" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                เก่งมากเลย! บันทึกผลของ {selectedStudent.full_name} เรียบร้อยแล้ว
              </h3>
              <p className="text-xs text-slate-500 max-w-2xl mx-auto">
                ระบบได้บันทึกคำตอบลงถังข้อมูลความสามารถพิเศษทั้ง 8 ด้านในฐานข้อมูลโรงเรียนบ้านหาดเค็ดเรียบร้อยแล้ว
              </p>
            </div>

            {savedResult.prelim && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                <div className="lg:col-span-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                  <div className="font-black text-center text-sm text-indigo-800 dark:text-indigo-200 mb-2">
                    แผนผังใยแมงมุม (Spider Web) แววความสามารถพิเศษ 8 ด้าน
                  </div>
                  <TalentSpiderWebChart
                    primaryLabel={selectedStudent.full_name}
                    axes={savedResult.prelim.domains.map((d) => ({
                      domainKey: d.domainKey,
                      shortTh: d.shortTh,
                      colorHex: d.colorHex,
                      pct: d.pct,
                      passed: d.passed,
                    }))}
                  />
                </div>

                <div className="lg:col-span-6 space-y-3">
                  <div className="font-black text-sm text-slate-900 dark:text-white">
                    สรุปแววความสามารถที่โดดเด่น (ผ่านเกณฑ์ สพฐ. ≥ 50%)
                  </div>
                  {savedResult.recommendedDomains.length === 0 ? (
                    <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 p-4 text-xs font-bold text-sky-900 dark:text-sky-200">
                      หนูมีพัฒนาการสมวัยที่สมดุลทุกด้าน คุณครูจะช่วยจัดกิจกรรมที่หลากหลายเพื่อค้นหาสิ่งที่หนูรักและถนัดต่อไปนะครับ/คะ
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {savedResult.recommendedDomains.map((dk) => {
                        const meta = OBEC_TALENT_DOMAIN_MAP[dk];
                        const scoreObj = savedResult.prelim!.domains.find((x) => x.domainKey === dk);
                        return (
                          <div
                            key={dk}
                            className="rounded-2xl border-2 border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-black text-sm text-slate-900 dark:text-white">
                                {meta.emoji} {meta.nameTh} ({scoreObj?.score}/{scoreObj?.maxScore}{' '}
                                คะแนน · {scoreObj?.pct}%)
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                {meta.guide.summaryTh}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleStartForm('SPECIFIC', dk)}
                              className="px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <span>ทำชุดเจาะลึกด้านนี้ต่อ</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {savedResult.specific && (
              <div className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-lg font-black text-indigo-900 dark:text-indigo-200">
                    {OBEC_TALENT_DOMAIN_MAP[savedResult.specific.domainKey].emoji} ผลแบบสำรวจเฉพาะ
                    {OBEC_TALENT_DOMAIN_MAP[savedResult.specific.domainKey].nameTh}
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black ${
                      savedResult.specific.verdict === 'CONFIRMED_TALENT'
                        ? 'bg-emerald-600 text-white'
                        : savedResult.specific.verdict === 'EMERGING_INTEREST'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {savedResult.specific.verdictLabelTh}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500 font-bold">คะแนนรวมทั้งฉบับ</div>
                    <div className="text-lg font-black text-indigo-700">
                      {savedResult.specific.totalScore}/{savedResult.specific.totalMax} (
                      {savedResult.specific.totalPct}%)
                    </div>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500 font-bold">องค์ประกอบความชอบ/สนใจ</div>
                    <div className="text-lg font-black text-rose-600">
                      {savedResult.specific.interestScore}/{savedResult.specific.interestMax} (
                      {savedResult.specific.interestPct}%)
                    </div>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500 font-bold">องค์ประกอบความสามารถเฉพาะด้าน</div>
                    <div className="text-lg font-black text-emerald-600">
                      {savedResult.specific.abilityScore}/{savedResult.specific.abilityMax} (
                      {savedResult.specific.abilityPct}%)
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
                  {savedResult.specific.verdictDetailTh}
                </p>
              </div>
            )}

            {/* ================================================================= */}
            {/* SEAMLESS NEXT DOMAIN & REMAINING 8 OBEC DOMAINS PANEL             */}
            {/* (Click directly to continue without returning to main menu!)      */}
            {/* ================================================================= */}
            {(() => {
              const completedSpecificSet = new Set<ObecTalentDomainKey>([
                ...(selectedStudent.specific_done || []),
                ...(savedResult.specific?.domainKey ? [savedResult.specific.domainKey] : []),
              ]);
              const passedSet = new Set<ObecTalentDomainKey>([
                ...(selectedStudent.passed_domains || []),
                ...(savedResult.recommendedDomains || []),
              ]);
              const remainingDomains = OBEC_TALENT_DOMAINS.filter(
                (d) => !completedSpecificSet.has(d.key)
              );
              const remainingCleared = selectedStudent.cleared_domains || [];
              const completedCount = completedSpecificSet.size;
              const progressPct = Math.round((completedCount / OBEC_TALENT_DOMAINS.length) * 100);

              // Pick smart next domain:
              // - After SPECIFIC domain #k: pick next uncompleted domain in OBEC order (k+1..8, then wrap 1..k-1)
              // - After PRELIMINARY: prioritize first uncompleted passed domain, else first uncompleted domain
              let nextDomain = remainingDomains[0] || null;
              if (remainingDomains.length > 0) {
                if (savedResult.justCompletedFormKind === 'SPECIFIC' && savedResult.justCompletedDomain) {
                  const curIdx = OBEC_TALENT_DOMAINS.findIndex(
                    (d) => d.key === savedResult.justCompletedDomain
                  );
                  if (curIdx >= 0) {
                    const orderedAfter = [
                      ...OBEC_TALENT_DOMAINS.slice(curIdx + 1),
                      ...OBEC_TALENT_DOMAINS.slice(0, curIdx),
                    ];
                    nextDomain =
                      orderedAfter.find((d) => !completedSpecificSet.has(d.key)) || remainingDomains[0];
                  }
                } else {
                  nextDomain =
                    remainingDomains.find((d) => passedSet.has(d.key)) || remainingDomains[0];
                }
              }

              const nextDomainQuestionsCount = nextDomain
                ? getObecTalentQuestions(selectedStudent.level_band, 'SPECIFIC', nextDomain.key)
                    .items.length
                : 0;

              return (
                <div
                  data-testid="talent-next-domain-panel"
                  className="rounded-[24px] border-2 border-violet-200 dark:border-violet-800 bg-gradient-to-br from-violet-50/70 via-white to-sky-50/70 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/40 p-4 sm:p-5 space-y-4 shadow-sm"
                >
                  {/* Header + 8-Domain Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-xs">
                          <Sparkles className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                            {remainingDomains.length > 0
                              ? 'ทำแบบประเมินด้านถัดไปได้เลย! (ไม่ต้องกลับหน้าหลัก)'
                              : 'ยอดเยี่ยมมาก! ทำแบบวัดแววครบทั้ง 8 ด้าน สพฐ. แล้ว!'}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500">
                            ความคืบหน้าของ {selectedStudent.full_name} · ปีการศึกษา {effectiveAcademicYear}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-black ${
                          remainingDomains.length === 0
                            ? 'bg-emerald-600 text-white'
                            : 'bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200'
                        }`}
                      >
                        เสร็จแล้ว {completedCount} / {OBEC_TALENT_DOMAINS.length} ด้าน ({progressPct}%)
                      </span>
                    </div>

                    <div className="w-full h-3 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-600 via-indigo-500 to-emerald-500 transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Remaining Teacher-Cleared Retake Strip (if any) */}
                  {remainingCleared.length > 0 && (
                    <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3.5 space-y-2">
                      <div className="text-xs font-black text-amber-900 dark:text-amber-200">
                        ยังมีด้านที่คุณครูเปิดสิทธิ์ให้ตอบคำถามขั้นต้นใหม่อีก {remainingCleared.length} ด้าน (คลิกทำต่อได้เลย):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {remainingCleared.map((dk) => {
                          const dom = OBEC_TALENT_DOMAIN_MAP[dk];
                          return (
                            <button
                              key={`next-clear-${dk}`}
                              type="button"
                              onClick={() => handleStartForm('PRELIMINARY', undefined, dk)}
                              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
                            >
                              <span>{dom.emoji}</span>
                              <span>ตอบใหม่ด้าน{dom.shortTh}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Primary 1-Click Hero Button: Next Uncompleted Domain */}
                  {nextDomain ? (
                    <button
                      type="button"
                      data-testid="talent-start-next-domain-btn"
                      onClick={() => handleStartForm('SPECIFIC', nextDomain!.key)}
                      className="w-full rounded-[22px] bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:brightness-105 text-white p-4 sm:p-5 text-left shadow-lg shadow-indigo-500/20 transition cursor-pointer flex flex-wrap items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-3xl shrink-0 shadow-inner">
                          {nextDomain.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-black mb-1">
                            ⚡ ทำด้านถัดไปทันที · เหลืออีก {remainingDomains.length} ด้าน
                            {passedSet.has(nextDomain.key) ? ' · ⭐ ด้านที่หนูมีแววเด่น' : ''}
                          </div>
                          <div className="text-base sm:text-xl font-black truncate">
                            ทำต่อ: {nextDomain.nameTh} ({nextDomainQuestionsCount} ข้อ)
                          </div>
                          <div className="text-xs text-white/90">
                            กดปุ่มนี้เพื่อเริ่มตอบคำถามทันที ไม่ต้องกลับไปเลือกชื่อหรือหน้าหลักใหม่
                          </div>
                        </div>
                      </div>
                      <span className="px-5 py-2.5 rounded-full bg-white text-indigo-700 font-black text-sm inline-flex items-center gap-1.5 shadow-md group-hover:translate-x-0.5 transition shrink-0">
                        <span>เริ่มทำด้านนี้เลย</span>
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white p-4 text-center space-y-1 shadow-md">
                      <div className="text-lg sm:text-xl font-black">
                        🏆 สุดยอดมาก! {selectedStudent.full_name} ทำครบทั้ง 8 ด้านของ สพฐ. เรียบร้อยแล้ว!
                      </div>
                      <div className="text-xs text-emerald-50">
                        ข้อมูลทั้ง 8 ด้านถูกบันทึกครบถ้วนในฐานข้อมูลโรงเรียนแล้ว สามารถเลือกทำทบทวนด้านใดก็ได้ หรือให้เพื่อนคนต่อไปเข้าประเมินได้เลย
                      </div>
                    </div>
                  )}

                  {/* Interactive 8-Domain Grid: Uncompleted (Click to start!) vs Completed */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-black text-slate-800 dark:text-slate-100">
                        เลือกคลิกด้านที่ยังไม่ได้ทำได้ทันที (ครบทั้ง 8 ด้าน สพฐ.):
                      </span>
                      <div className="flex items-center gap-2 text-[10.5px] font-bold">
                        <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                          <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> ยังไม่ได้ทำ ({remainingDomains.length})
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> ทำเสร็จแล้ว ({completedCount})
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {OBEC_TALENT_DOMAINS.map((dom, domIdx) => {
                        const isDone = completedSpecificSet.has(dom.key);
                        const isJustDone =
                          savedResult.justCompletedFormKind === 'SPECIFIC' &&
                          savedResult.justCompletedDomain === dom.key;
                        const isSuggested = passedSet.has(dom.key);
                        const isNextPick = nextDomain?.key === dom.key;
                        const itemCount = getObecTalentQuestions(
                          selectedStudent.level_band,
                          'SPECIFIC',
                          dom.key
                        ).items.length;

                        return (
                          <button
                            key={`result-dom-${dom.key}`}
                            type="button"
                            data-testid={`talent-result-domain-${dom.key}`}
                            onClick={() => handleStartForm('SPECIFIC', dom.key)}
                            className={`group rounded-2xl border-2 p-3 text-left transition cursor-pointer space-y-1.5 relative ${
                              isJustDone
                                ? 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/40 shadow-xs'
                                : isDone
                                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 hover:border-emerald-400'
                                : isNextPick
                                ? 'border-indigo-500 bg-indigo-50/90 dark:bg-indigo-950/50 shadow-md ring-2 ring-indigo-300/60 hover:scale-[1.01]'
                                : isSuggested
                                ? 'border-amber-400 bg-amber-50/80 dark:bg-amber-950/30 hover:border-indigo-500 hover:shadow-md'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 hover:shadow-md'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xl flex items-center gap-1">
                                <span>{dom.emoji}</span>
                                <span className="text-[10px] font-black text-slate-400">
                                  #{domIdx + 1}
                                </span>
                              </span>
                              {isJustDone ? (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] font-black">
                                  ✓ เพิ่งทำเสร็จ
                                </span>
                              ) : isDone ? (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 text-[9.5px] font-black">
                                  ✓ ทำแล้ว
                                </span>
                              ) : isNextPick ? (
                                <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[9.5px] font-black">
                                  ด้านถัดไป →
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 text-[9.5px] font-black">
                                  ยังไม่ได้ทำ
                                </span>
                              )}
                            </div>

                            <div className="font-black text-xs text-slate-900 dark:text-white leading-snug">
                              {dom.shortTh}
                            </div>

                            <div className="flex items-center justify-between text-[10.5px] font-bold">
                              <span className="text-slate-500">
                                {itemCount} ข้อ{isSuggested && !isDone ? ' · ⭐ แนะนำ' : ''}
                              </span>
                              <span
                                className={`inline-flex items-center gap-0.5 font-black ${
                                  isDone
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-indigo-600 dark:text-indigo-300 group-hover:translate-x-0.5 transition'
                                }`}
                              >
                                {isDone ? 'ทำซ้ำได้' : 'คลิกทำเลย'}
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3.5 py-2.5 text-[11px] text-amber-900 dark:text-amber-200">
              <b>หมายเหตุจริยธรรมการวัดผล สพฐ.:</b> {OBEC_ETHICAL_CAUTION_TH}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStage('choose_form')}
                className="px-5 py-2.5 rounded-full border-2 border-indigo-300 bg-indigo-50 text-indigo-800 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> ดูหน้ารวมแบบประเมินของคนนี้
              </button>
              <button
                type="button"
                onClick={resetForNextStudent}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <UserCheck className="w-4 h-4" /> ให้เพื่อนคนต่อไปเข้าประเมิน
              </button>
              {standalone && onExitStandalone && (
                <button
                  type="button"
                  onClick={onExitStandalone}
                  className="px-5 py-2.5 rounded-full border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" /> กลับไปยังหน้าต่างหลัก
                </button>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* CREATOR / RESEARCHER ATTRIBUTION FOOTER (ALL STAGES & DOMAINS)    */}
        {/* ================================================================= */}
        <footer
          data-testid="talent-kiosk-creator-footer"
          className="rounded-[24px] border border-indigo-200/80 dark:border-slate-800 bg-white/92 dark:bg-slate-900/92 backdrop-blur-md px-5 py-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {siteSettings.logo_light_url ? (
                <img
                  src={siteSettings.logo_light_url}
                  alt={creatorName}
                  className="w-11 h-11 rounded-2xl object-cover border-2 border-indigo-200 dark:border-indigo-800 shrink-0 shadow-xs"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm">
                  KP
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10px] font-black">
                    ข้อมูลผู้จัดทำ / ผู้วิจัยพัฒนาแพลตฟอร์ม
                  </span>
                  {activeDomainMeta && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-black">
                      {activeDomainMeta.emoji}{' '}
                      {activeDomainMeta.key === 'auditory'
                        ? 'แบบประเมินแววความสามารถพิเศษด้านดนตรีและการได้ยิน'
                        : `แบบประเมินแววความสามารถพิเศษ${activeDomainMeta.nameTh}`}
                    </span>
                  )}
                </div>
                <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white mt-0.5">
                  ผู้จัดทำ: {creatorName}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {creatorRole} · {creatorOrg}
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
              <div className="font-black text-indigo-700 dark:text-indigo-300">
                {BRAND_CREATOR_INFO.brandName} · นวัตกรรมระบบวัดแววความสามารถพิเศษ สพฐ. 8 ด้าน (รวมด้านดนตรี)
              </div>
              <div>
                อ้างอิงคู่มือและแบบสำรวจแววความสามารถพิเศษ สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.) ·{' '}
                {creatorCredit?.copyrightText || `© ${new Date().getFullYear() + 543} KRUPOCK.COM`}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
