import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckSquare,
  Copy,
  Database,
  Edit3,
  Gift,
  Home,
  LayoutGrid,
  Maximize2,
  Music,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Shuffle,
  Snowflake,
  Sparkles,
  Timer,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { SiteFooter } from '../components/SiteFooter';
import {
  CLASSROOM_VISUAL_SCENES,
  DEFAULT_BAN_HADKET_GIFTS,
  HOLIDAY_SCENES,
  type ChristmasEffectPreset,
  type CustomClassGroup,
  type CustomRandomizerTheme,
  type DrawHistoryEntry,
  type PublicRandomizerSampleGroupDto,
  type PublicRandomizerStudentsResponse,
  type RandomizerParticipant,
  type SampleGroupPreset,
  type SceneDefinition,
} from '../components/randomizer/randomizerTypes';
import { xmasAudio } from '../components/randomizer/xmasAudioEngine';
import { XmasStageCanvas } from '../components/randomizer/XmasStageCanvas';
import { ChristmasScreenEffects } from '../components/randomizer/ChristmasScreenEffects';
import {
  StudentPoolSamplerPanel,
  type SaveSampleGroupInput,
} from '../components/randomizer/StudentPoolSamplerPanel';
import {
  ChristmasGiftExchangePanel,
  ClassroomGroupSplitterPanel,
  CustomRandomizerBuilderModal,
} from '../components/randomizer/ClassroomExtraTools';

const LS_SAMPLE_GROUPS_KEY = 'hadket_randomizer_sample_groups_v2';
const LS_CUSTOM_CLASSES_KEY = 'hadket_randomizer_custom_classes_v1';
const LS_CUSTOM_THEMES_KEY = 'hadket_randomizer_custom_themes_v1';
const LS_PREFS_KEY = 'hadket_randomizer_prefs_v2';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
}

function mapDtoToSampleGroup(dto: PublicRandomizerSampleGroupDto): SampleGroupPreset {
  return {
    id: dto.id,
    name: dto.name,
    activityTag: dto.activity_tag || '🎄 กิจกรรมวันคริสต์มาส',
    description: dto.description || '',
    sourceKind: dto.source_kind || 'DB_SUBSET',
    studentIds: Array.isArray(dto.student_ids) ? dto.student_ids : [],
    customItems: Array.isArray(dto.custom_items)
      ? dto.custom_items.map((c) => ({
          id: c.id,
          name: c.name,
          ...(c.grade_level ? { gradeLevel: c.grade_level } : {}),
        }))
      : [],
    appendGrade: dto.append_grade ?? true,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    syncedToServer: true,
  };
}

interface RandomizerSavedPrefs {
  spinDurationSec: number;
  revealDelaySec: number;
  christmasEffectsEnabled: boolean;
  christmasEffectPreset: ChristmasEffectPreset;
}

const DEFAULT_PREFS: RandomizerSavedPrefs = {
  spinDurationSec: 4,
  revealDelaySec: 1.5,
  christmasEffectsEnabled: true,
  christmasEffectPreset: 'FULL',
};

interface PublicRandomizerPageProps {
  onNavigate?: (route: string) => void;
  onReturnHome?: () => void;
}

export const PublicRandomizerPage: React.FC<PublicRandomizerPageProps> = ({
  onNavigate,
  onReturnHome,
}) => {
  const qc = useQueryClient();
  const { siteSettings } = useSiteSettings();

  const rosterQuery = useQuery({
    queryKey: ['public-randomizer-students'],
    queryFn: () => apiRequest<PublicRandomizerStudentsResponse>('/public/randomizer/students'),
    staleTime: 60_000,
  });

  const rosterData = rosterQuery.data;
  const schoolName =
    rosterData?.school_name ||
    siteSettings.organization_name_th?.split(' ')[0] ||
    'โรงเรียนบ้านหาดเค็ด';
  const affiliation =
    rosterData?.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1';
  const academicYear = rosterData?.academic_year || siteSettings.active_academic_year || '2569';

  // --- Saved Preferences (Spin Duration, Reveal Delay, Christmas Effects) ---
  const initialPrefs = useMemo(
    () => ({ ...DEFAULT_PREFS, ...readLocalJson<Partial<RandomizerSavedPrefs>>(LS_PREFS_KEY, {}) }),
    []
  );
  const [spinDurationSec, setSpinDurationSec] = useState<number>(initialPrefs.spinDurationSec);
  const [revealDelaySec, setRevealDelaySec] = useState<number>(initialPrefs.revealDelaySec);
  const [christmasEffectsEnabled, setChristmasEffectsEnabled] = useState<boolean>(
    initialPrefs.christmasEffectsEnabled
  );
  const [christmasEffectPreset, setChristmasEffectPreset] = useState<ChristmasEffectPreset>(
    initialPrefs.christmasEffectPreset
  );
  const [superFullscreen, setSuperFullscreen] = useState<boolean>(false);

  useEffect(() => {
    writeLocalJson(LS_PREFS_KEY, {
      spinDurationSec,
      revealDelaySec,
      christmasEffectsEnabled,
      christmasEffectPreset,
    });
  }, [spinDurationSec, revealDelaySec, christmasEffectsEnabled, christmasEffectPreset]);

  // Keep native browser fullscreen in sync with Super Full Screen toggle
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // Keep superFullscreen synced if user pressed browser ESC out of native fullscreen
        setSuperFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleSuperFullscreen = useCallback(() => {
    setSuperFullscreen((prev) => {
      const next = !prev;
      if (next) {
        try {
          if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            void document.documentElement.requestFullscreen().catch(() => {});
          }
        } catch {
          // CSS fixed viewport super full screen still activates cleanly!
        }
      } else {
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            void document.exitFullscreen().catch(() => {});
          }
        } catch {
          // noop
        }
      }
      return next;
    });
  }, []);

  // --- Workspace Mode & Active Scene ---
  const [workspaceSection, setWorkspaceSection] = useState<'HOLIDAY_14' | 'CLASSROOM_EXTRA'>(
    'HOLIDAY_14'
  );
  const [classroomUtilityView, setClassroomUtilityView] = useState<
    'STAGE' | 'GROUP_SPLITTER' | 'GIFT_EXCHANGE'
  >('STAGE');
  const [activeSceneId, setActiveSceneId] = useState<SceneDefinition['id']>('slot');
  const [customThemes, setCustomThemes] = useState<CustomRandomizerTheme[]>(() =>
    readLocalJson<CustomRandomizerTheme[]>(LS_CUSTOM_THEMES_KEY, [])
  );
  const [activeCustomThemeId, setActiveCustomThemeId] = useState<string | null>(null);
  const [builderModalOpen, setBuilderModalOpen] = useState(false);

  // --- Participants, Persistent Sample Groups & Custom Lists ---
  const [participants, setParticipants] = useState<RandomizerParticipant[]>([]);
  const [removedParticipants, setRemovedParticipants] = useState<RandomizerParticipant[]>([]);
  const [activePoolLabel, setActivePoolLabel] = useState<string>('');
  const [activeSampleGroupId, setActiveSampleGroupId] = useState<string | null>(null);
  const [selectedQuickGrade, setSelectedQuickGrade] = useState<string>('ALL');
  const [dbRosterLoadedOnce, setDbRosterLoadedOnce] = useState(false);

  const [samplerModalOpen, setSamplerModalOpen] = useState(false);
  const [editingSampleGroup, setEditingSampleGroup] = useState<SampleGroupPreset | null>(null);
  const [isSavingSampleGroup, setIsSavingSampleGroup] = useState(false);
  const [sampleGroups, setSampleGroups] = useState<SampleGroupPreset[]>(() =>
    readLocalJson<SampleGroupPreset[]>(LS_SAMPLE_GROUPS_KEY, [])
  );
  const [customClasses, setCustomClasses] = useState<CustomClassGroup[]>(() =>
    readLocalJson<CustomClassGroup[]>(LS_CUSTOM_CLASSES_KEY, [])
  );

  // Merge server-saved sample groups from Supabase when rosterQuery resolves
  useEffect(() => {
    if (!rosterData?.sample_groups) return;
    const serverGroups = rosterData.sample_groups.map(mapDtoToSampleGroup);
    setSampleGroups((prev) => {
      const serverIds = new Set(serverGroups.map((g) => g.id));
      const localOnly = prev.filter((g) => !g.syncedToServer && !serverIds.has(g.id));
      const merged = [...serverGroups, ...localOnly];
      writeLocalJson(LS_SAMPLE_GROUPS_KEY, merged);
      return merged;
    });
  }, [rosterData?.sample_groups]);

  // --- Draw Options ---
  const [removeAfterDraw, setRemoveAfterDraw] = useState<boolean>(false);
  const [drawCountPerRound, setDrawCountPerRound] = useState<number>(1);
  const [prizeLabel, setPrizeLabel] = useState<string>('');
  const [showNumberRangeBox, setShowNumberRangeBox] = useState(false);
  const [numberRangeMax, setNumberRangeMax] = useState(30);

  // --- Audio State ---
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicUserMuted, setMusicUserMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState(60);
  const [sfxEnabled, setSfxEnabled] = useState(true);

  // --- Draw Execution & History ---
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawRequestId, setDrawRequestId] = useState(0);
  const [pendingWinners, setPendingWinners] = useState<RandomizerParticipant[]>([]);
  const [revealedWinners, setRevealedWinners] = useState<RandomizerParticipant[] | null>(null);
  const [history, setHistory] = useState<DrawHistoryEntry[]>([]);
  const [copiedHistory, setCopiedHistory] = useState(false);

  const studentByLabelRef = useRef<Map<string, RandomizerParticipant>>(new Map());

  useEffect(() => {
    return () => {
      xmasAudio.stopMusic();
    };
  }, []);

  useEffect(() => {
    xmasAudio.setVolume(musicVolume);
  }, [musicVolume]);

  const buildParticipantsFromDb = useCallback(
    (gradeFilter: string, appendGradeOnMulti = true): RandomizerParticipant[] => {
      const list = rosterData?.students || [];
      const filtered =
        gradeFilter === 'ALL' ? list : list.filter((s) => s.grade_level === gradeFilter);
      const distinctGrades = new Set(filtered.map((s) => s.grade_level));
      const useSuffix = appendGradeOnMulti && distinctGrades.size > 1;
      const mapped = filtered.map<RandomizerParticipant>((s) => ({
        id: s.id,
        name: s.full_name,
        displayLabel: useSuffix ? `${s.full_name} (${s.grade_level})` : s.full_name,
        gradeLevel: s.grade_level,
        studentNumber: s.student_number,
        gender: s.gender,
        photoUrl: s.photo_url || '',
        source: 'DB',
      }));
      mapped.forEach((p) => {
        studentByLabelRef.current.set(p.displayLabel.trim(), p);
        studentByLabelRef.current.set(p.name.trim(), p);
      });
      return mapped;
    },
    [rosterData]
  );

  useEffect(() => {
    if (!dbRosterLoadedOnce && rosterData?.students) {
      if (rosterData.students.length > 0) {
        const mapped = buildParticipantsFromDb('ALL', true);
        setParticipants(mapped);
        setActivePoolLabel(`ทั้งโรงเรียน (${mapped.length} คน)`);
        setSelectedQuickGrade('ALL');
      } else {
        const fallback = DEFAULT_BAN_HADKET_GIFTS.map<RandomizerParticipant>((g, i) => ({
          id: `gift-init-${i}`,
          name: g,
          displayLabel: g,
          source: 'CUSTOM',
        }));
        setParticipants(fallback);
        setActivePoolLabel('ตัวอย่างของขวัญคริสต์มาส');
      }
      setDbRosterLoadedOnce(true);
    }
  }, [dbRosterLoadedOnce, rosterData, buildParticipantsFromDb]);

  const activeCustomTheme = useMemo(
    () => customThemes.find((t) => t.id === activeCustomThemeId) || null,
    [customThemes, activeCustomThemeId]
  );

  const activeScene: SceneDefinition = useMemo(() => {
    const all = [...HOLIDAY_SCENES, ...CLASSROOM_VISUAL_SCENES];
    return all.find((s) => s.id === activeSceneId) || HOLIDAY_SCENES[0];
  }, [activeSceneId]);

  useEffect(() => {
    if (!musicPlaying) return;
    if (activeScene.isNewYear && !activeCustomTheme) {
      xmasAudio.startMusic('new_year');
    } else {
      xmasAudio.startMusic('jingle_bells');
    }
  }, [activeScene.isNewYear, activeCustomTheme, musicPlaying]);

  const handleToggleMusic = useCallback(() => {
    if (musicPlaying) {
      xmasAudio.stopMusic();
      setMusicPlaying(false);
      setMusicUserMuted(true);
    } else {
      xmasAudio.setVolume(musicVolume);
      xmasAudio.startMusic(activeScene.isNewYear && !activeCustomTheme ? 'new_year' : 'jingle_bells');
      setMusicPlaying(true);
      setMusicUserMuted(false);
    }
  }, [musicPlaying, musicVolume, activeScene.isNewYear, activeCustomTheme]);

  const triggerDrawWithPool = useCallback(
    (pool: RandomizerParticipant[]) => {
      if (isDrawing || pool.length === 0) return;

      if (!musicPlaying && !musicUserMuted && activeScene.category === 'christmas' && !activeCustomTheme) {
        xmasAudio.setVolume(musicVolume);
        xmasAudio.startMusic('jingle_bells');
        setMusicPlaying(true);
      }

      const pickCount = Math.max(1, Math.min(drawCountPerRound, pool.length));
      const shuffled = [...pool];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const chosen = shuffled.slice(0, pickCount);

      setRevealedWinners(null);
      setPendingWinners(chosen);
      setIsDrawing(true);
      setDrawRequestId((prev) => prev + 1);
    },
    [
      isDrawing,
      musicPlaying,
      musicUserMuted,
      activeScene.category,
      activeCustomTheme,
      musicVolume,
      drawCountPerRound,
    ]
  );

  const handleRequestDraw = useCallback(() => {
    triggerDrawWithPool(participants);
  }, [triggerDrawWithPool, participants]);

  // Spacebar shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || samplerModalOpen || builderModalOpen) return;
      if (workspaceSection === 'CLASSROOM_EXTRA' && classroomUtilityView !== 'STAGE') return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      e.preventDefault();
      if (!isDrawing && !revealedWinners && participants.length > 0) {
        handleRequestDraw();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    samplerModalOpen,
    builderModalOpen,
    workspaceSection,
    classroomUtilityView,
    isDrawing,
    revealedWinners,
    participants.length,
    handleRequestDraw,
  ]);

  const handleAnimationFinished = useCallback(
    (winners: RandomizerParticipant[]) => {
      setIsDrawing(false);
      setRevealedWinners(winners);

      const emoji = activeCustomTheme ? activeCustomTheme.emoji : activeScene.emoji;
      const label = activeCustomTheme ? activeCustomTheme.nameTh : activeScene.labelTh;
      const nowStr = new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
      });

      setHistory((prev) => [
        ...winners.map<DrawHistoryEntry>((w, idx) => ({
          id: `hist-${Date.now().toString(36)}-${idx}`,
          sceneEmoji: emoji,
          sceneLabel: label,
          winnerName: w.displayLabel,
          gradeLevel: w.gradeLevel,
          photoUrl: w.photoUrl,
          prizeLabel: prizeLabel.trim() || undefined,
          drawnAt: nowStr,
        })),
        ...prev,
      ]);

      if (removeAfterDraw && winners.length > 0) {
        const winIds = new Set(winners.map((w) => w.id));
        setParticipants((prev) => prev.filter((p) => !winIds.has(p.id)));
        setRemovedParticipants((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          return [...winners.filter((w) => !existingIds.has(w.id)), ...prev];
        });
      }
    },
    [activeCustomTheme, activeScene, prizeLabel, removeAfterDraw]
  );

  const handleRemoveAndDrawAgain = () => {
    if (!revealedWinners || revealedWinners.length === 0) return;
    const winIds = new Set(revealedWinners.map((w) => w.id));
    let nextPool = participants;
    if (!removeAfterDraw) {
      nextPool = participants.filter((p) => !winIds.has(p.id));
      setParticipants(nextPool);
      setRemovedParticipants((prev) => {
        const existingIds = new Set(prev.map((x) => x.id));
        return [...revealedWinners.filter((w) => !existingIds.has(w.id)), ...prev];
      });
    }
    setRevealedWinners(null);
    if (nextPool.length > 0) {
      window.setTimeout(() => triggerDrawWithPool(nextPool), 80);
    }
  };

  const handleKeepAndDrawAgain = () => {
    if (!revealedWinners || revealedWinners.length === 0) return;
    let nextPool = participants;
    if (removeAfterDraw) {
      const winIds = new Set(revealedWinners.map((w) => w.id));
      const existingPoolIds = new Set(participants.map((p) => p.id));
      const toRestore = revealedWinners.filter((w) => !existingPoolIds.has(w.id));
      nextPool = [...toRestore, ...participants];
      setParticipants(nextPool);
      setRemovedParticipants((prev) => prev.filter((x) => !winIds.has(x.id)));
    }
    setRevealedWinners(null);
    if (nextPool.length > 0) {
      window.setTimeout(() => triggerDrawWithPool(nextPool), 80);
    }
  };

  // --- Sample Group Persistence (Supabase + LocalStorage Fallback) ---
  const handleSaveSampleGroup = async (
    input: SaveSampleGroupInput
  ): Promise<SampleGroupPreset | null> => {
    setIsSavingSampleGroup(true);
    try {
      const payload = {
        name: input.name,
        activity_tag: input.activityTag,
        description: input.description || '',
        student_ids: input.studentIds,
        custom_items: input.customItems.map((c) => ({
          id: c.id,
          name: c.name,
          ...(c.gradeLevel ? { grade_level: c.gradeLevel } : {}),
        })),
        append_grade: input.appendGrade,
      };

      const isUpdate = Boolean(input.id && sampleGroups.some((g) => g.id === input.id && g.syncedToServer));
      const res = await apiRequest<{
        ok: boolean;
        sample_group: PublicRandomizerSampleGroupDto;
        sample_groups: PublicRandomizerSampleGroupDto[];
      }>(
        isUpdate
          ? `/public/randomizer/sample-groups/${encodeURIComponent(input.id!)}`
          : '/public/randomizer/sample-groups',
        {
          method: isUpdate ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        }
      );

      const savedMapped = mapDtoToSampleGroup(res.sample_group);
      const allMapped = (res.sample_groups || []).map(mapDtoToSampleGroup);
      setSampleGroups(allMapped);
      writeLocalJson(LS_SAMPLE_GROUPS_KEY, allMapped);
      void qc.invalidateQueries({ queryKey: ['public-randomizer-students'] });
      return savedMapped;
    } catch {
      // Offline / local fallback
      const now = new Date().toISOString();
      const localGroup: SampleGroupPreset = {
        id: input.id || `sg-local-${Date.now().toString(36)}`,
        name: input.name,
        activityTag: input.activityTag,
        description: input.description,
        sourceKind: input.sourceKind,
        studentIds: input.studentIds,
        customItems: input.customItems,
        appendGrade: input.appendGrade,
        createdAt: now,
        updatedAt: now,
        syncedToServer: false,
      };
      setSampleGroups((prev) => {
        const exists = prev.some((g) => g.id === localGroup.id);
        const next = exists
          ? prev.map((g) => (g.id === localGroup.id ? localGroup : g))
          : [localGroup, ...prev];
        writeLocalJson(LS_SAMPLE_GROUPS_KEY, next);
        return next;
      });
      return localGroup;
    } finally {
      setIsSavingSampleGroup(false);
    }
  };

  const handleDeleteSampleGroup = async (id: string) => {
    const target = sampleGroups.find((g) => g.id === id);
    const nextLocal = sampleGroups.filter((g) => g.id !== id);
    setSampleGroups(nextLocal);
    writeLocalJson(LS_SAMPLE_GROUPS_KEY, nextLocal);
    if (activeSampleGroupId === id) setActiveSampleGroupId(null);

    if (target?.syncedToServer) {
      try {
        await apiRequest(`/public/randomizer/sample-groups/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        void qc.invalidateQueries({ queryKey: ['public-randomizer-students'] });
      } catch {
        // already removed locally
      }
    }
  };

  const handleLoadSampleGroup = useCallback(
    (sg: SampleGroupPreset) => {
      const dbStudents = rosterData?.students || [];
      const idSet = new Set(sg.studentIds || []);
      const matchedDb = dbStudents.filter((s) => idSet.has(s.id));
      const distinctGrades = new Set(matchedDb.map((s) => s.grade_level));
      const useSuffix = Boolean(sg.appendGrade ?? true) && distinctGrades.size > 1;

      const dbParticipants: RandomizerParticipant[] = matchedDb.map((s) => ({
        id: s.id,
        name: s.full_name,
        displayLabel: useSuffix ? `${s.full_name} (${s.grade_level})` : s.full_name,
        gradeLevel: s.grade_level,
        studentNumber: s.student_number,
        gender: s.gender,
        photoUrl: s.photo_url || '',
        source: 'DB',
      }));

      const customParticipants: RandomizerParticipant[] = (sg.customItems || []).map((c, idx) => ({
        id: c.id,
        name: c.name,
        displayLabel: c.gradeLevel ? `${c.name} (${c.gradeLevel})` : c.name,
        gradeLevel: c.gradeLevel,
        studentNumber: idx + 1,
        source: 'CUSTOM',
      }));

      const combined = [...dbParticipants, ...customParticipants];
      if (combined.length === 0) return;

      combined.forEach((p) => {
        studentByLabelRef.current.set(p.displayLabel.trim(), p);
        studentByLabelRef.current.set(p.name.trim(), p);
      });

      setParticipants(combined);
      setRemovedParticipants([]);
      setSelectedQuickGrade('');
      setActiveSampleGroupId(sg.id);
      setActivePoolLabel(`${sg.name} · ${sg.activityTag || 'กลุ่มตัวอย่าง'}`);
    },
    [rosterData]
  );

  // Textarea live editing synced with participant metadata
  const textareaValue = useMemo(
    () => participants.map((p) => p.displayLabel).join('\n'),
    [participants]
  );

  const handleTextareaChange = (rawText: string) => {
    const lines = rawText.split(/\r?\n/);
    const next: RandomizerParticipant[] = [];
    lines.forEach((rawLine, idx) => {
      const trimmed = rawLine.trim();
      if (!trimmed) return;
      const matched = studentByLabelRef.current.get(trimmed);
      if (matched) {
        next.push(matched);
      } else {
        next.push({
          id: `txt-${idx}-${trimmed}`,
          name: trimmed,
          displayLabel: trimmed,
          source: 'CUSTOM',
        });
      }
    });
    setParticipants(next);
    setActiveSampleGroupId(null);
    setActivePoolLabel('แก้ไขรายชื่อเอง');
  };

  const handleQuickSelectDbGrade = (grade: string) => {
    const mapped = buildParticipantsFromDb(grade, true);
    setParticipants(mapped);
    setRemovedParticipants([]);
    setSelectedQuickGrade(grade);
    setActiveSampleGroupId(null);
    setActivePoolLabel(
      grade === 'ALL' ? `ทั้งโรงเรียน (${mapped.length} คน)` : `ชั้น ${grade} (${mapped.length} คน)`
    );
  };

  const handleLoadGiftPresets = () => {
    const gifts = rosterData?.gift_presets?.length
      ? rosterData.gift_presets
      : DEFAULT_BAN_HADKET_GIFTS;
    setParticipants(
      gifts.map((g, idx) => ({
        id: `gift-${idx}`,
        name: g,
        displayLabel: g,
        source: 'CUSTOM',
      }))
    );
    setRemovedParticipants([]);
    setSelectedQuickGrade('');
    setActiveSampleGroupId(null);
    setActivePoolLabel('ตัวอย่างของขวัญคริสต์มาสบ้านหาดเค็ด');
  };

  const handleApplyNumberRange = () => {
    const maxN = Math.max(2, Math.min(500, Number(numberRangeMax) || 30));
    const nums: RandomizerParticipant[] = Array.from({ length: maxN }, (_, i) => ({
      id: `num-${i + 1}`,
      name: `หมายเลข ${i + 1}`,
      displayLabel: String(i + 1),
      studentNumber: i + 1,
      source: 'CUSTOM',
    }));
    setParticipants(nums);
    setRemovedParticipants([]);
    setSelectedQuickGrade('');
    setActiveSampleGroupId(null);
    setActivePoolLabel(`ตัวเลข 1–${maxN}`);
    setShowNumberRangeBox(false);
  };

  const handleShufflePool = () => {
    setParticipants((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
  };

  const handleRestoreOne = (stu: RandomizerParticipant) => {
    setRemovedParticipants((prev) => prev.filter((x) => x.id !== stu.id));
    setParticipants((prev) => (prev.some((x) => x.id === stu.id) ? prev : [...prev, stu]));
  };

  const handleRestoreAllRemoved = () => {
    if (removedParticipants.length === 0) return;
    setParticipants((prev) => {
      const ids = new Set(prev.map((x) => x.id));
      return [...prev, ...removedParticipants.filter((x) => !ids.has(x.id))];
    });
    setRemovedParticipants([]);
  };

  const handleChangeCustomClasses = (next: CustomClassGroup[]) => {
    setCustomClasses(next);
    writeLocalJson(LS_CUSTOM_CLASSES_KEY, next);
  };

  const handleCreateCustomTheme = (theme: CustomRandomizerTheme) => {
    const next = [theme, ...customThemes];
    setCustomThemes(next);
    writeLocalJson(LS_CUSTOM_THEMES_KEY, next);
    setWorkspaceSection('CLASSROOM_EXTRA');
    setClassroomUtilityView('STAGE');
    setActiveCustomThemeId(theme.id);
    if (theme.defaultPrizeLabel) setPrizeLabel(theme.defaultPrizeLabel);
  };

  const handleDeleteCustomTheme = (id: string) => {
    const next = customThemes.filter((t) => t.id !== id);
    setCustomThemes(next);
    writeLocalJson(LS_CUSTOM_THEMES_KEY, next);
    if (activeCustomThemeId === id) {
      setActiveCustomThemeId(null);
      setActiveSceneId('class_wheel');
    }
  };

  const handleCopyHistory = async () => {
    const text = history
      .map(
        (h, i) =>
          `${i + 1}. ${h.winnerName}${h.prizeLabel ? ` — รางวัล: ${h.prizeLabel}` : ''} (${h.sceneLabel} · ${h.drawnAt})`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedHistory(true);
      window.setTimeout(() => setCopiedHistory(false), 2000);
    } catch {
      // noop
    }
  };

  const musicStatusCaption = useMemo(() => {
    if (activeScene.isNewYear && !activeCustomTheme) {
      return 'ฉากปีใหม่มีทำนองของตัวเอง เพลงจิงเกิลเบลส์จะเล่นในฉากคริสต์มาส';
    }
    if (musicPlaying) {
      return 'บรรเลงแบบกล่องดนตรี เล่นวนจนกว่าจะกดหยุดหรือออกจากหน้านี้';
    }
    if (musicUserMuted) {
      return 'ปิดเพลงไว้ กดปุ่มเพื่อเปิดอีกครั้ง';
    }
    return 'เพลงจะเริ่มเองเมื่อกดเริ่มสุ่ม';
  }, [activeScene.isNewYear, activeCustomTheme, musicPlaying, musicUserMuted]);

  const currentHint = activeCustomTheme
    ? `${activeCustomTheme.eventBannerTh} · แตะที่ภาพหรือกด Space เพื่อเริ่มสุ่ม`
    : activeScene.hintTh;

  return (
    <div
      data-testid="public-randomizer-page"
      className="min-h-screen bg-[#0c1120] text-white flex flex-col relative"
    >
      {/* Toggleable Full-Screen Christmas Snowfall, Fairy String Lights & Gliding Santa */}
      <ChristmasScreenEffects
        enabled={christmasEffectsEnabled}
        preset={christmasEffectPreset}
        elevated={superFullscreen}
      />

      {/* ================= TOP BAN HADKET FESTIVE HEADER ================= */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="randomizer-back-showcase-btn"
              onClick={() => {
                if (onNavigate) onNavigate('/showcase');
                else window.location.href = '/showcase';
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">คลังนวัตกรรมสาธารณะ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (onReturnHome) onReturnHome();
                else if (onNavigate) onNavigate('/');
                else window.location.href = '/';
              }}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              title="กลับหน้าหลัก KRUPOCK.COM"
            >
              <Home className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-lg">🎄</span>
                <h1 className="text-sm sm:text-base font-black truncate bg-gradient-to-r from-amber-200 via-white to-rose-200 bg-clip-text text-transparent">
                  Christmas Day & ศูนย์สุ่มรายชื่อ · {schoolName}
                </h1>
              </div>
              <p className="text-[10.5px] text-slate-400 truncate">
                {affiliation} · ปีการศึกษา {academicYear} · สาธารณะใช้งานได้ทันทีไม่ต้องล็อกอิน
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Christmas Screen Effects */}
            <button
              type="button"
              data-testid="header-xmas-effects-toggle"
              onClick={() => setChristmasEffectsEnabled((prev) => !prev)}
              className={`px-3 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border transition cursor-pointer ${
                christmasEffectsEnabled
                  ? 'bg-sky-600/90 hover:bg-sky-500 border-sky-300/60 text-white shadow'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-slate-300'
              }`}
              title="เปิดหรือปิดเอฟเฟกต์หิมะตกและไฟประดับคริสต์มาสบนหน้าจอ"
            >
              <Snowflake className={`w-3.5 h-3.5 ${christmasEffectsEnabled ? 'animate-spin' : ''}`} />
              <span>เอฟเฟกต์หิมะ: {christmasEffectsEnabled ? 'เปิด' : 'ปิด'}</span>
            </button>

            {/* Super Full Screen Trigger */}
            <button
              type="button"
              data-testid="header-super-fullscreen-btn"
              onClick={() => {
                if (workspaceSection === 'CLASSROOM_EXTRA' && classroomUtilityView !== 'STAGE') {
                  setClassroomUtilityView('STAGE');
                }
                handleToggleSuperFullscreen();
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Super Full Screen</span>
            </button>

            {/* Create / Manage Sample Groups */}
            <button
              type="button"
              data-testid="open-student-sampler-btn"
              onClick={() => {
                setEditingSampleGroup(null);
                setSamplerModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <CheckSquare className="w-4 h-4 text-amber-300" />
              <span>กลุ่มตัวอย่าง ({participants.length} คน)</span>
            </button>

            <button
              type="button"
              data-testid="open-custom-theme-builder-btn"
              onClick={() => setBuilderModalOpen(true)}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-amber-200 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden md:inline">+ สร้างตัวสุ่มเอง</span>
            </button>
          </div>
        </div>
      </header>

      {/* ================= MAIN WORKSPACE ================= */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4">
        {/* Top Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-2xl bg-slate-900 border border-white/10 p-1 gap-1">
            <button
              type="button"
              data-testid="randomizer-tab-holiday"
              onClick={() => {
                setWorkspaceSection('HOLIDAY_14');
                setClassroomUtilityView('STAGE');
                setActiveCustomThemeId(null);
                if (!HOLIDAY_SCENES.some((s) => s.id === activeSceneId)) {
                  setActiveSceneId('slot');
                }
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                workspaceSection === 'HOLIDAY_14'
                  ? 'bg-gradient-to-r from-red-600 via-rose-600 to-purple-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span>🎄</span>
              <span>สุ่มคริสต์มาส & ปีใหม่ (14 ฉาก)</span>
            </button>
            <button
              type="button"
              data-testid="randomizer-tab-classroom"
              onClick={() => {
                setWorkspaceSection('CLASSROOM_EXTRA');
                setClassroomUtilityView('STAGE');
                if (!activeCustomThemeId && !CLASSROOM_VISUAL_SCENES.some((s) => s.id === activeSceneId)) {
                  setActiveSceneId('class_wheel');
                }
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                workspaceSection === 'CLASSROOM_EXTRA'
                  ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-pink-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>ตัวสุ่มแบบอื่น ๆ & สร้างธีมเอง ({6 + customThemes.length} แบบ)</span>
            </button>
          </div>

          <div className="text-[11px] font-bold text-slate-400 flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              ฐานข้อมูล{schoolName}: {rosterData?.total_students ?? 0} คน · ปัจจุบันสุ่มจาก:{' '}
              <strong className="text-amber-300">{activePoolLabel || `${participants.length} รายการ`}</strong>
            </span>
          </div>
        </div>

        {/* ================= SCENE SELECTOR CARD ================= */}
        {workspaceSection === 'HOLIDAY_14' ? (
          <section
            aria-label="เลือกรูปแบบการสุ่มคริสต์มาสและปีใหม่"
            className="rounded-[24px] p-3.5 sm:p-4 border border-white/15 shadow-xl"
            style={{
              background:
                'linear-gradient(120deg, #7f1d1d 0%, #991b1b 35%, #581c87 72%, #312e81 100%)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm sm:text-base font-black text-amber-200">
                  เลือกฉากฉลอง Christmas Day {schoolName}
                </span>
                <span className="text-xs font-bold text-rose-100/85">
                  คริสต์มาส 11 ฉาก · ปีใหม่ 2570 3 ฉาก
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-black/25 text-amber-200 text-[10.5px] font-black border border-amber-300/30">
                KRUPOCK.COM PUBLIC SHOWCASE
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {HOLIDAY_SCENES.map((sc) => {
                const isActive = !activeCustomThemeId && activeSceneId === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    data-testid={`scene-btn-${sc.id}`}
                    onClick={() => {
                      setActiveCustomThemeId(null);
                      setActiveSceneId(sc.id);
                      setRevealedWinners(null);
                    }}
                    className={`rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-1 text-center transition cursor-pointer border ${
                      isActive
                        ? 'bg-gradient-to-b from-amber-100 via-yellow-50 to-amber-200 text-red-950 border-amber-300 shadow-[0_6px_20px_rgba(251,191,36,0.45)] scale-[1.02]'
                        : 'bg-slate-950/65 hover:bg-slate-900/85 text-white/90 border-white/10 hover:border-amber-300/40'
                    }`}
                  >
                    <span className="text-xl sm:text-2xl leading-none">{sc.emoji}</span>
                    <span className="text-[11px] font-black leading-tight line-clamp-2">
                      {sc.labelTh}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="rounded-[24px] p-3.5 sm:p-4 border border-white/15 bg-gradient-to-r from-indigo-950 via-violet-950 to-fuchsia-950 shadow-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm sm:text-base font-black text-amber-200">
                ตัวสุ่มห้องเรียน & กิจกรรมโรงเรียน (6 โหมดมาตรฐาน + สร้างธีมเองได้ไม่จำกัด)
              </span>
              <button
                type="button"
                data-testid="create-custom-mode-inline-btn"
                onClick={() => setBuilderModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1 shadow cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> สร้างตัวสุ่มธีมของฉันเอง
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {CLASSROOM_VISUAL_SCENES.map((sc) => {
                const isActive =
                  classroomUtilityView === 'STAGE' && !activeCustomThemeId && activeSceneId === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    data-testid={`extra-scene-btn-${sc.id}`}
                    onClick={() => {
                      setClassroomUtilityView('STAGE');
                      setActiveCustomThemeId(null);
                      setActiveSceneId(sc.id);
                      setRevealedWinners(null);
                    }}
                    className={`rounded-2xl px-2.5 py-2.5 flex flex-col items-center justify-center gap-1 text-center transition cursor-pointer border ${
                      isActive
                        ? 'bg-amber-100 text-indigo-950 border-amber-300 shadow-lg scale-[1.02]'
                        : 'bg-slate-950/65 hover:bg-slate-900 text-white border-white/10'
                    }`}
                  >
                    <span className="text-2xl leading-none">{sc.emoji}</span>
                    <span className="text-[11px] font-black leading-tight">{sc.labelTh}</span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="extra-mode-group-splitter"
                onClick={() => setClassroomUtilityView('GROUP_SPLITTER')}
                className={`rounded-2xl px-2.5 py-2.5 flex flex-col items-center justify-center gap-1 text-center transition cursor-pointer border ${
                  classroomUtilityView === 'GROUP_SPLITTER'
                    ? 'bg-emerald-300 text-slate-950 border-emerald-200 shadow-lg scale-[1.02]'
                    : 'bg-slate-950/65 hover:bg-slate-900 text-white border-white/10'
                }`}
              >
                <span className="text-2xl leading-none">👥</span>
                <span className="text-[11px] font-black leading-tight">แบ่งกลุ่มสมดุล</span>
              </button>

              <button
                type="button"
                data-testid="extra-mode-gift-exchange"
                onClick={() => setClassroomUtilityView('GIFT_EXCHANGE')}
                className={`rounded-2xl px-2.5 py-2.5 flex flex-col items-center justify-center gap-1 text-center transition cursor-pointer border ${
                  classroomUtilityView === 'GIFT_EXCHANGE'
                    ? 'bg-rose-300 text-slate-950 border-rose-200 shadow-lg scale-[1.02]'
                    : 'bg-slate-950/65 hover:bg-slate-900 text-white border-white/10'
                }`}
              >
                <span className="text-2xl leading-none">🎁</span>
                <span className="text-[11px] font-black leading-tight">จับคู่แลกของขวัญ</span>
              </button>
            </div>

            {customThemes.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] font-bold text-amber-200">
                  ✨ ตัวสุ่มธีมที่สร้างเอง ({customThemes.length} แบบ):
                </div>
                <div className="flex flex-wrap gap-2">
                  {customThemes.map((ct) => {
                    const isActive =
                      classroomUtilityView === 'STAGE' && activeCustomThemeId === ct.id;
                    return (
                      <div
                        key={ct.id}
                        className={`inline-flex items-center gap-1.5 rounded-xl border pl-3 pr-1.5 py-1.5 ${
                          isActive
                            ? 'bg-amber-200 text-slate-950 border-amber-300 shadow'
                            : 'bg-slate-950/70 text-white border-white/15'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setClassroomUtilityView('STAGE');
                            setActiveCustomThemeId(ct.id);
                            if (ct.defaultPrizeLabel) setPrizeLabel(ct.defaultPrizeLabel);
                          }}
                          className="text-xs font-black cursor-pointer flex items-center gap-1.5"
                        >
                          <span>{ct.emoji}</span>
                          <span>{ct.nameTh}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomTheme(ct.id)}
                          className="p-0.5 rounded hover:bg-black/15 cursor-pointer"
                          title="ลบธีมนี้"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Dynamic Scene Hint Line */}
        {!(workspaceSection === 'CLASSROOM_EXTRA' && classroomUtilityView !== 'STAGE') && (
          <p className="text-xs sm:text-sm text-slate-300 font-medium px-1">{currentHint}</p>
        )}

        {/* ================= 2-COLUMN MAIN STAGE + RIGHT CONTROL SIDEBAR ================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT (8 cols): STAGE + ACTIVITY SAMPLE GROUPS + QUICK SCHOOL GRADES */}
          <div className="lg:col-span-8 space-y-3">
            {workspaceSection === 'CLASSROOM_EXTRA' && classroomUtilityView === 'GROUP_SPLITTER' ? (
              <ClassroomGroupSplitterPanel participants={participants} schoolName={schoolName} />
            ) : workspaceSection === 'CLASSROOM_EXTRA' &&
              classroomUtilityView === 'GIFT_EXCHANGE' ? (
              <ChristmasGiftExchangePanel participants={participants} schoolName={schoolName} />
            ) : (
              <XmasStageCanvas
                scene={activeScene}
                customTheme={activeCustomTheme}
                schoolName={schoolName}
                eventBannerTh={
                  activeCustomTheme
                    ? activeCustomTheme.eventBannerTh
                    : activeScene.isNewYear
                    ? `🎆 สวัสดีปีใหม่ 2570 · ${schoolName} (${affiliation})`
                    : `🎄 Christmas Day · ${schoolName} (${affiliation})`
                }
                activeSampleGroupLabel={activePoolLabel}
                participants={participants}
                isDrawing={isDrawing}
                drawRequestId={drawRequestId}
                pendingWinners={pendingWinners}
                revealedWinners={revealedWinners}
                prizeLabel={prizeLabel}
                spinDurationSec={spinDurationSec}
                revealDelaySec={revealDelaySec}
                superFullscreen={superFullscreen}
                onToggleSuperFullscreen={handleToggleSuperFullscreen}
                christmasEffectsEnabled={christmasEffectsEnabled}
                onToggleChristmasEffects={() => setChristmasEffectsEnabled((prev) => !prev)}
                onQuickSwitchScene={(nextId) => {
                  setActiveCustomThemeId(null);
                  setActiveSceneId(nextId);
                  setRevealedWinners(null);
                }}
                sfxEnabled={sfxEnabled}
                musicPlaying={musicPlaying}
                onToggleMusic={handleToggleMusic}
                onRequestDraw={handleRequestDraw}
                onAnimationFinished={handleAnimationFinished}
                onRemoveAndDrawAgain={handleRemoveAndDrawAgain}
                onKeepAndDrawAgain={handleKeepAndDrawAgain}
                onCloseWinnerModal={() => setRevealedWinners(null)}
              />
            )}

            {/* DEDICATED ACTIVITY SAMPLE GROUPS PANEL (PERSISTENT IN SUPABASE) */}
            <div
              data-testid="activity-sample-groups-panel"
              className="rounded-2xl border border-amber-400/30 bg-gradient-to-br from-slate-900/95 via-indigo-950/60 to-slate-900/95 p-4 space-y-3 text-xs shadow-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-amber-200 flex items-center gap-1.5 text-sm">
                    <BookmarkPlus className="w-4 h-4 text-amber-300" />
                    <span>กลุ่มตัวอย่างนักเรียนเฉพาะกิจกรรม (บันทึกเก็บไว้ใช้ซ้ำได้ทุกครั้ง)</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    สร้างกลุ่มตัวอย่างแยกตามแต่ละกิจกรรม (เช่น จับรางวัลคริสต์มาส, ตอบปัญหา ป.4–ป.6) บันทึกลงฐานข้อมูลโรงเรียนและกดเรียกใช้ได้ทุกเครื่อง
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="create-new-sample-group-btn"
                  onClick={() => {
                    setEditingSampleGroup(null);
                    setSamplerModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>สร้างกลุ่มตัวอย่างใหม่</span>
                </button>
              </div>

              {sampleGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-slate-950/40 px-4 py-3 text-center text-slate-400">
                  ยังไม่มีกลุ่มตัวอย่างกิจกรรมที่บันทึกไว้ — กดปุ่ม{' '}
                  <strong className="text-amber-200">“+ สร้างกลุ่มตัวอย่างใหม่”</strong> เพื่อติ๊กเลือกนักเรียนและบันทึกไว้ใช้ซ้ำได้เลย
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {sampleGroups.map((sg) => {
                    const count =
                      (sg.studentIds?.length || 0) + (sg.customItems?.length || 0);
                    const isActive = activeSampleGroupId === sg.id;
                    return (
                      <div
                        key={sg.id}
                        data-testid={`saved-sample-group-card-${sg.id}`}
                        className={`rounded-2xl p-3 border transition flex items-start justify-between gap-2 ${
                          isActive
                            ? 'bg-amber-400/20 border-amber-300 ring-2 ring-amber-300/70'
                            : 'bg-slate-950/70 border-white/12 hover:border-amber-300/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadSampleGroup(sg)}
                          className="text-left min-w-0 flex-1 cursor-pointer space-y-0.5"
                        >
                          <span className="inline-block px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/40 text-rose-200 text-[10px] font-black">
                            {sg.activityTag || '✨ กิจกรรมโรงเรียน'}
                          </span>
                          <div className="font-black text-white text-xs truncate pt-0.5">
                            ⭐ {sg.name}
                          </div>
                          <div className="text-[10.5px] text-slate-300 font-bold">
                            {count} คน {isActive ? '· ✅ กำลังใช้งาน' : '· คลิกเพื่อใช้สุ่ม'}
                          </div>
                        </button>
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSampleGroup(sg);
                              setSamplerModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-indigo-600 text-slate-200 cursor-pointer"
                            title="แก้ไขกลุ่มตัวอย่าง"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSampleGroup(sg.id)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-600 text-rose-300 hover:text-white cursor-pointer"
                            title="ลบกลุ่มตัวอย่าง"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick 1-Click Ban Hadket School Grade Chips */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-slate-200 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-indigo-400" />
                  เลือกด่วนจากฐานข้อมูล{schoolName} (ทั้งโรงเรียน หรือ แยกรายชั้น)
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="quick-grade-ALL"
                  onClick={() => handleQuickSelectDbGrade('ALL')}
                  className={`px-3 py-1.5 rounded-xl font-black cursor-pointer transition ${
                    selectedQuickGrade === 'ALL'
                      ? 'bg-rose-600 text-white shadow'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  ทั้งโรงเรียน ({rosterData?.total_students ?? 0})
                </button>
                {(rosterData?.grades || []).map((g) => (
                  <button
                    key={g.grade_level}
                    type="button"
                    data-testid={`quick-grade-${g.grade_level}`}
                    onClick={() => handleQuickSelectDbGrade(g.grade_level)}
                    className={`px-2.5 py-1.5 rounded-xl font-black cursor-pointer transition ${
                      selectedQuickGrade === g.grade_level
                        ? 'bg-indigo-600 text-white shadow'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {g.grade_level} ({g.total})
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT (4 cols): CONTROL SIDEBAR */}
          <aside className="lg:col-span-4 rounded-[24px] border border-white/12 bg-slate-900/90 p-4 space-y-4 shadow-xl text-xs">
            {/* Primary Draw Trigger */}
            <button
              type="button"
              data-testid="randomizer-start-btn"
              disabled={
                isDrawing ||
                participants.length === 0 ||
                (workspaceSection === 'CLASSROOM_EXTRA' && classroomUtilityView !== 'STAGE')
              }
              onClick={handleRequestDraw}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:brightness-110 disabled:opacity-45 text-white font-black text-base shadow-[0_12px_30px_rgba(220,38,38,0.45)] flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>{isDrawing ? 'กำลังสุ่มผู้โชคดี...' : 'เริ่มสุ่ม'}</span>
            </button>

            {/* SPIN DURATION & REVEAL SUSPENSE DELAY CONTROLS */}
            <div
              data-testid="timing-suspense-controls"
              className="rounded-2xl bg-gradient-to-br from-indigo-950/90 to-slate-950 border border-indigo-500/35 p-3.5 space-y-3"
            >
              <div className="font-black text-amber-200 flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-amber-300" />
                <span>ตั้งเวลาการหมุน & ดีเลย์ลุ้นผล</span>
              </div>

              {/* Spin Duration */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-200">ระยะเวลาหมุน / สุ่ม</span>
                  <span data-testid="spin-duration-value" className="text-amber-300 font-black">
                    {spinDurationSec.toFixed(1)} วินาที
                  </span>
                </div>
                <input
                  data-testid="spin-duration-slider"
                  type="range"
                  min={1.5}
                  max={15}
                  step={0.5}
                  value={spinDurationSec}
                  onChange={(e) => setSpinDurationSec(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { v: 2, label: '⚡ 2วิ' },
                    { v: 4, label: '🎯 4วิ' },
                    { v: 7, label: '🔥 7วิ' },
                    { v: 12, label: '🥁 12วิ' },
                  ].map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      data-testid={`spin-preset-${opt.v}`}
                      onClick={() => setSpinDurationSec(opt.v)}
                      className={`py-1 rounded-lg text-[10.5px] font-black cursor-pointer border ${
                        spinDurationSec === opt.v
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:border-amber-400/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Suspense Reveal Delay */}
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-200">ดีเลย์ลุ้นก่อนแสดงชื่อผู้โชคดี</span>
                  <span data-testid="reveal-delay-value" className="text-rose-300 font-black">
                    {revealDelaySec === 0 ? 'ทันที (0 วิ)' : `${revealDelaySec.toFixed(1)} วินาที`}
                  </span>
                </div>
                <input
                  data-testid="reveal-delay-slider"
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={revealDelaySec}
                  onChange={(e) => setRevealDelaySec(Number(e.target.value))}
                  className="w-full accent-rose-500 cursor-pointer"
                />
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { v: 0, label: 'ทันที' },
                    { v: 1.5, label: '1.5วิ' },
                    { v: 3, label: '🥁 3วิ' },
                    { v: 5, label: '🔥 5วิ' },
                  ].map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      data-testid={`delay-preset-${opt.v}`}
                      onClick={() => setRevealDelaySec(opt.v)}
                      className={`py-1 rounded-lg text-[10.5px] font-black cursor-pointer border ${
                        revealDelaySec === opt.v
                          ? 'bg-rose-500 text-white border-rose-300'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:border-rose-400/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* CHRISTMAS SCREEN EFFECTS TOGGLE & STYLE */}
            <div className="rounded-2xl bg-slate-950/80 border border-sky-500/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-sky-200 flex items-center gap-1.5">
                  <Snowflake className="w-4 h-4 text-sky-300" />
                  <span>เอฟเฟกต์คริสต์มาสบนหน้าจอ</span>
                </span>
                <button
                  type="button"
                  data-testid="sidebar-xmas-effects-toggle"
                  onClick={() => setChristmasEffectsEnabled((prev) => !prev)}
                  className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer transition ${
                    christmasEffectsEnabled
                      ? 'bg-sky-500 text-white shadow'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {christmasEffectsEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
                </button>
              </div>
              {christmasEffectsEnabled && (
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'FULL', label: '❄️ ครบชุด' },
                      { id: 'SNOW_ONLY', label: '🌨️ หิมะตก' },
                      { id: 'LIGHTS_STARS', label: '✨ ไฟ+ดาว' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setChristmasEffectPreset(p.id)}
                      className={`py-1.5 rounded-lg text-[10.5px] font-black cursor-pointer border ${
                        christmasEffectPreset === p.id
                          ? 'bg-sky-600 text-white border-sky-300'
                          : 'bg-slate-900 text-slate-300 border-white/10'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Multi-Winner Count & Prize Label */}
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-5 space-y-1">
                <span className="font-bold text-slate-300 block text-[11px]">สุ่มครั้งละ</span>
                <select
                  value={drawCountPerRound}
                  onChange={(e) => setDrawCountPerRound(Number(e.target.value) || 1)}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 font-black text-amber-200"
                >
                  <option value={1}>1 คน</option>
                  <option value={2}>2 คน</option>
                  <option value={3}>3 คน</option>
                  <option value={5}>5 คน</option>
                </select>
              </div>
              <div className="col-span-7 space-y-1">
                <span className="font-bold text-slate-300 block text-[11px]">
                  ของรางวัลรอบนี้ (ไม่บังคับ)
                </span>
                <input
                  value={prizeLabel}
                  onChange={(e) => setPrizeLabel(e.target.value)}
                  placeholder="เช่น ตุ๊กตาหมีซานต้า"
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Music Box & SFX Card */}
            <div className="rounded-2xl bg-slate-950/80 border border-white/10 p-3 space-y-2.5">
              <button
                type="button"
                data-testid="toggle-jingle-bells-btn"
                onClick={handleToggleMusic}
                className={`w-full py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer border ${
                  musicPlaying
                    ? 'bg-emerald-600/90 hover:bg-emerald-600 border-emerald-400 text-white shadow'
                    : 'bg-slate-900 hover:bg-slate-800 border-white/15 text-slate-200'
                }`}
              >
                {musicPlaying ? (
                  <>
                    <Music className="w-4 h-4 animate-bounce" />
                    <span>หยุดเพลงจิงเกิลเบลส์</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-4 h-4" />
                    <span>เปิดเพลงจิงเกิลเบลส์</span>
                  </>
                )}
              </button>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300 font-bold">
                  <span className="inline-flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5 text-amber-300" /> ความดังเพลง
                  </span>
                  <span>{musicVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(Number(e.target.value))}
                  aria-label="ความดังเพลง"
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <p className="text-[10.5px] text-slate-400 leading-relaxed">{musicStatusCaption}</p>
              </div>

              <label className="flex items-center gap-2 pt-1 border-t border-white/10 font-bold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sfxEnabled}
                  onChange={(e) => setSfxEnabled(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                <span>เสียงประกอบตอนสุ่ม & เสียงกลองลุ้นผล</span>
              </label>
            </div>

            {/* Post-Draw Behavior: Keep vs Remove */}
            <div className="space-y-1.5">
              <div className="font-black text-slate-300">เมื่อสุ่มได้แล้ว</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="mode-keep-winner-btn"
                  onClick={() => setRemoveAfterDraw(false)}
                  className={`py-2 px-3 rounded-xl font-black text-xs border transition cursor-pointer ${
                    !removeAfterDraw
                      ? 'bg-emerald-600 border-emerald-400 text-white shadow'
                      : 'bg-slate-950 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  🔁 คงชื่อไว้
                </button>
                <button
                  type="button"
                  data-testid="mode-remove-winner-btn"
                  onClick={() => setRemoveAfterDraw(true)}
                  className={`py-2 px-3 rounded-xl font-black text-xs border transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                    removeAfterDraw
                      ? 'bg-rose-600 border-rose-400 text-white shadow'
                      : 'bg-slate-950 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" /> คัดชื่อออก
                </button>
              </div>
            </div>

            {/* Editable Items List + Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-black text-slate-200">
                  รายการที่จะสุ่ม ({participants.length})
                </span>
                <button
                  type="button"
                  onClick={handleShufflePool}
                  className="text-[11px] font-bold text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" /> สลับลำดับ
                </button>
              </div>

              <textarea
                data-testid="randomizer-items-textarea"
                rows={5}
                value={textareaValue}
                onChange={(e) => handleTextareaChange(e.target.value)}
                placeholder="บรรทัดละ 1 รายการ (พิมพ์เพิ่มเองได้ทันที)"
                className="w-full rounded-2xl bg-slate-950 border border-white/15 p-3 text-xs text-white placeholder:text-slate-500 leading-relaxed focus:outline-none focus:border-amber-400"
              />

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="preset-school-students-btn"
                  onClick={() => handleQuickSelectDbGrade('ALL')}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-600/85 hover:bg-indigo-600 text-white font-bold text-[11px] cursor-pointer"
                >
                  ใช้รายชื่อนักเรียน
                </button>
                <button
                  type="button"
                  data-testid="preset-gifts-btn"
                  onClick={handleLoadGiftPresets}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white font-bold text-[11px] cursor-pointer inline-flex items-center gap-1"
                >
                  <Gift className="w-3 h-3" /> ตัวอย่างของขวัญ
                </button>
                <button
                  type="button"
                  data-testid="preset-number-range-btn"
                  onClick={() => setShowNumberRangeBox((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-200 font-bold text-[11px] cursor-pointer"
                >
                  1–N
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSampleGroup(null);
                    setSamplerModalOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 text-white font-bold text-[11px] cursor-pointer"
                >
                  + กลุ่มตัวอย่าง
                </button>
              </div>

              {showNumberRangeBox && (
                <div className="rounded-xl bg-slate-950 border border-amber-400/40 p-2.5 flex items-center gap-2">
                  <span className="text-[11px] font-bold text-amber-200 shrink-0">สุ่มเลข 1 ถึง:</span>
                  <input
                    type="number"
                    min={2}
                    max={500}
                    value={numberRangeMax}
                    onChange={(e) => setNumberRangeMax(Number(e.target.value) || 30)}
                    className="w-20 rounded-lg bg-slate-900 border border-white/20 px-2 py-1 text-center font-black text-white"
                  />
                  <button
                    type="button"
                    onClick={handleApplyNumberRange}
                    className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-black cursor-pointer"
                  >
                    สร้างเลย
                  </button>
                </div>
              )}
            </div>

            {/* Removed Pool */}
            {removedParticipants.length > 0 && (
              <div
                data-testid="randomizer-removed-section"
                className="rounded-2xl bg-rose-950/40 border border-rose-500/30 p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-rose-200">
                    คัดออกแล้ว ({removedParticipants.length})
                  </span>
                  <button
                    type="button"
                    data-testid="restore-all-removed-btn"
                    onClick={handleRestoreAllRemoved}
                    className="text-[11px] font-black text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> คืนทั้งหมด
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {removedParticipants.map((rm) => (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => handleRestoreOne(rm)}
                      title="คลิกเพื่อคืนชื่อเข้าสู่กล่องสุ่ม"
                      className="px-2.5 py-1 rounded-full bg-slate-900 hover:bg-emerald-700 border border-rose-400/40 text-rose-100 font-bold text-[11px] cursor-pointer transition"
                    >
                      {rm.displayLabel} ↩
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Draw History */}
            <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-black text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  ประวัติการสุ่ม ({history.length})
                </span>
                {history.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyHistory()}
                      className="text-[10.5px] font-bold text-emerald-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      {copiedHistory ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedHistory ? 'คัดลอกแล้ว' : 'คัดลอก'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistory([])}
                      className="text-[10.5px] font-bold text-rose-400 hover:underline cursor-pointer"
                    >
                      ล้าง
                    </button>
                  </div>
                )}
              </div>

              {history.length === 0 ? (
                <div className="text-[11px] text-slate-500 py-2 text-center">
                  ยังไม่มีประวัติการสุ่ม — กดปุ่ม “เริ่มสุ่ม” เพื่อเริ่มต้น!
                </div>
              ) : (
                <ul
                  data-testid="randomizer-history-list"
                  className="space-y-1.5 max-h-40 overflow-y-auto pr-1"
                >
                  {history.map((h, idx) => (
                    <li
                      key={h.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/5"
                    >
                      <div className="min-w-0 flex-1 truncate font-bold text-slate-100">
                        <span className="text-slate-400 mr-1">{history.length - idx}.</span>
                        <span>{h.sceneEmoji} · </span>
                        <span>{h.winnerName}</span>
                        {h.prizeLabel && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 text-[10px]">
                            🎁 {h.prizeLabel}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{h.drawnAt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Modals */}
      <StudentPoolSamplerPanel
        open={samplerModalOpen}
        onClose={() => {
          setSamplerModalOpen(false);
          setEditingSampleGroup(null);
        }}
        rosterData={rosterData}
        isLoadingRoster={rosterQuery.isLoading}
        sampleGroups={sampleGroups}
        editingGroup={editingSampleGroup}
        isSavingGroup={isSavingSampleGroup}
        onSaveSampleGroup={handleSaveSampleGroup}
        onDeleteSampleGroup={handleDeleteSampleGroup}
        onLoadSampleGroup={handleLoadSampleGroup}
        customClasses={customClasses}
        onChangeCustomClasses={handleChangeCustomClasses}
        onApplyParticipants={(nextList, label, groupId) => {
          setParticipants(nextList);
          setRemovedParticipants([]);
          setSelectedQuickGrade('');
          setActiveSampleGroupId(groupId ?? null);
          setActivePoolLabel(label || `${nextList.length} รายชื่อ`);
          nextList.forEach((p) => {
            studentByLabelRef.current.set(p.displayLabel.trim(), p);
            studentByLabelRef.current.set(p.name.trim(), p);
          });
        }}
      />

      <CustomRandomizerBuilderModal
        open={builderModalOpen}
        onClose={() => setBuilderModalOpen(false)}
        schoolName={schoolName}
        onCreateTheme={handleCreateCustomTheme}
      />

      <div className="mt-8 border-t border-white/10">
        <SiteFooter compact />
      </div>
    </div>
  );
};
