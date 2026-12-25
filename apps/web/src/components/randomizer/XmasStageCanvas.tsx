import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Maximize2,
  Minimize2,
  Music,
  Play,
  Snowflake,
  Sparkles,
  Timer,
  VolumeX,
  X,
} from 'lucide-react';
import {
  HOLIDAY_SCENES,
  type AnyStageEngineId,
  type CustomParticleStyle,
  type CustomRandomizerTheme,
  type RandomizerParticipant,
  type SceneDefinition,
} from './randomizerTypes';
import { xmasAudio } from './xmasAudioEngine';

export interface XmasStageCanvasProps {
  scene: SceneDefinition;
  customTheme?: CustomRandomizerTheme | null;
  schoolName: string;
  eventBannerTh: string;
  activeSampleGroupLabel?: string;
  participants: RandomizerParticipant[];
  isDrawing: boolean;
  drawRequestId: number;
  pendingWinners: RandomizerParticipant[];
  revealedWinners: RandomizerParticipant[] | null;
  prizeLabel?: string;
  /** Configurable spin animation duration in seconds (1.5 .. 15s) */
  spinDurationSec: number;
  /** Configurable suspense delay after spin ends before revealing winner (0 .. 10s) */
  revealDelaySec: number;
  /** Controlled Super Full Screen state */
  superFullscreen: boolean;
  onToggleSuperFullscreen: () => void;
  /** Toggleable Christmas screen effects (shown in Super Full Screen dock too) */
  christmasEffectsEnabled: boolean;
  onToggleChristmasEffects: () => void;
  /** Quick scene switching inside Super Full Screen */
  onQuickSwitchScene?: (sceneId: SceneDefinition['id']) => void;
  sfxEnabled: boolean;
  musicPlaying: boolean;
  onToggleMusic: () => void;
  onRequestDraw: () => void;
  onAnimationFinished: (winners: RandomizerParticipant[]) => void;
  onRemoveAndDrawAgain: () => void;
  onKeepAndDrawAgain: () => void;
  onCloseWinnerModal: () => void;
}

const SLOT_SYMBOLS = ['🔔', '🎁', '🎄', '⛄', '⭐', '🎅', '🦌', '❄️'];

const SANTA_WHEEL_COLORS = ['#DC2626', '#15803D', '#FEF3C7', '#B91C1C', '#166534', '#FDE68A'];
const CLASS_WHEEL_COLORS = [
  '#EF4444',
  '#F97316',
  '#F59E0B',
  '#10B981',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
];

const GIFT_BOX_PALETTES = [
  { bg: 'from-red-500 to-rose-700', ribbon: 'bg-amber-300' },
  { bg: 'from-emerald-500 to-green-700', ribbon: 'bg-red-400' },
  { bg: 'from-blue-500 to-indigo-700', ribbon: 'bg-amber-200' },
  { bg: 'from-purple-500 to-fuchsia-700', ribbon: 'bg-yellow-300' },
  { bg: 'from-amber-500 to-orange-600', ribbon: 'bg-red-500' },
  { bg: 'from-teal-500 to-cyan-700', ribbon: 'bg-pink-300' },
];

function shortLabel(name: string, maxLen = 16): string {
  const cleaned = name.replace(/^(เด็กชาย|เด็กหญิง|นาย|นางสาว|ด\.ช\.|ด\.ญ\.)\s*/u, '').trim();
  const base = cleaned || name;
  return base.length > maxLen ? `${base.slice(0, maxLen - 1)}…` : base;
}

function buildDisplaySubset(
  pool: RandomizerParticipant[],
  winner: RandomizerParticipant | null,
  maxItems: number
): RandomizerParticipant[] {
  if (pool.length <= maxItems) return pool;
  const others = winner ? pool.filter((p) => p.id !== winner.id) : [...pool];
  const copy = [...others];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  const picked = copy.slice(0, winner ? maxItems - 1 : maxItems);
  if (winner) {
    const pos = Math.floor(Math.random() * (picked.length + 1));
    picked.splice(pos, 0, winner);
  }
  return picked;
}

/** Generate normalized easing timestamps summing exactly to targetMs */
function buildEasedScheduleMs(steps: number, targetMs: number, power = 2.2): number[] {
  const weights: number[] = [];
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const progress = steps <= 1 ? 1 : i / (steps - 1);
    const w = 0.25 + Math.pow(progress, power);
    weights.push(w);
    sum += w;
  }
  const times: number[] = [];
  let acc = 0;
  for (let i = 0; i < steps; i++) {
    acc += (weights[i] / sum) * targetMs;
    times.push(Math.round(acc));
  }
  return times;
}

export const XmasStageCanvas: React.FC<XmasStageCanvasProps> = ({
  scene,
  customTheme,
  schoolName,
  eventBannerTh,
  activeSampleGroupLabel,
  participants,
  isDrawing,
  drawRequestId,
  pendingWinners,
  revealedWinners,
  prizeLabel,
  spinDurationSec,
  revealDelaySec,
  superFullscreen,
  onToggleSuperFullscreen,
  christmasEffectsEnabled,
  onToggleChristmasEffects,
  onQuickSwitchScene,
  sfxEnabled,
  musicPlaying,
  onToggleMusic,
  onRequestDraw,
  onAnimationFinished,
  onRemoveAndDrawAgain,
  onKeepAndDrawAgain,
  onCloseWinnerModal,
}) => {
  const primaryWinner = pendingWinners[0] || null;
  const engine: AnyStageEngineId = customTheme ? customTheme.engine : scene.id;

  const spinMs = Math.max(1500, Math.min(15000, Math.round(spinDurationSec * 1000)));
  const delayMs = Math.max(0, Math.min(10000, Math.round(revealDelaySec * 1000)));

  // Animation states across all engines
  const [phase, setPhase] = useState<'idle' | 'running' | 'suspense' | 'climax'>('idle');
  const [suspenseLeftSec, setSuspenseLeftSec] = useState<number>(0);

  const [slotIndex, setSlotIndex] = useState(0);
  const [slotLeftSym, setSlotLeftSym] = useState(0);
  const [slotRightSym, setSlotRightSym] = useState(1);
  const [leverPulled, setLeverPulled] = useState(false);

  const [wheelRotation, setWheelRotation] = useState(0);
  const [wheelTransitionMs, setWheelTransitionMs] = useState(3200);
  const [wheelSliceList, setWheelSliceList] = useState<RandomizerParticipant[]>([]);

  const [gridDisplayList, setGridDisplayList] = useState<RandomizerParticipant[]>([]);
  const [activeGridIdx, setActiveGridIdx] = useState<number>(-1);
  const [eliminatedIds, setEliminatedIds] = useState<Set<string>>(new Set());

  const [raceProgress, setRaceProgress] = useState<number[]>([]);
  const [fireworkStep, setFireworkStep] = useState<string>('');
  const [globeShaking, setGlobeShaking] = useState(false);
  const [globeRevealedName, setGlobeRevealedName] = useState<string>('');
  const [sleighFlyProgress, setSleighFlyProgress] = useState(0);
  const [gachaCrankDeg, setGachaCrankDeg] = useState(0);
  const [gachaDropped, setGachaDropped] = useState(false);

  const timersRef = useRef<number[]>([]);
  const intervalRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearAnimHandles = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearAnimHandles();
  }, []);

  // ESC key exits Super Full Screen cleanly
  useEffect(() => {
    if (!superFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (revealedWinners) onCloseWinnerModal();
        else onToggleSuperFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [superFullscreen, revealedWinners, onCloseWinnerModal, onToggleSuperFullscreen]);

  // Keep idle stage items synced with current participants
  useEffect(() => {
    if (isDrawing) return;
    setWheelSliceList(participants.slice(0, 24));
    const maxGrid =
      engine === 'sleigh' || engine === 'duck_race'
        ? 8
        : engine === 'tree' || engine === 'lanterns'
        ? 10
        : 12;
    setGridDisplayList(participants.slice(0, maxGrid));
    setRaceProgress(new Array(Math.min(participants.length, 8)).fill(6));
    setActiveGridIdx(-1);
    setEliminatedIds(new Set());
    setPhase('idle');
    setSuspenseLeftSec(0);
    setGlobeRevealedName('');
    setFireworkStep('');
    setSleighFlyProgress(0);
    setGachaDropped(false);
  }, [participants, engine, isDrawing]);

  // Run engine-specific animation whenever drawRequestId increments
  useEffect(() => {
    if (!isDrawing || !primaryWinner || drawRequestId === 0) return;
    clearAnimHandles();
    setPhase('running');
    setSuspenseLeftSec(0);

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    const completeWithSuspense = (onClimaxReveal?: () => void) => {
      const doFinalReveal = () => {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        setSuspenseLeftSec(0);
        setPhase('climax');
        if (onClimaxReveal) onClimaxReveal();
        if (sfxEnabled) xmasAudio.playWinnerFanfare();
        schedule(() => {
          onAnimationFinished(pendingWinners);
        }, 360);
      };

      if (delayMs <= 50) {
        doFinalReveal();
        return;
      }

      // Dramatic Suspense Countdown Phase!
      setPhase('suspense');
      const endAt = performance.now() + delayMs;
      setSuspenseLeftSec(Math.ceil(delayMs / 1000));
      if (sfxEnabled) xmasAudio.playSuspenseBeat(0.2);

      let beatTick = 0;
      intervalRef.current = window.setInterval(() => {
        const rem = Math.max(0, endAt - performance.now());
        setSuspenseLeftSec(Number((rem / 1000).toFixed(1)));
        beatTick += 1;
        if (beatTick % 4 === 0 && rem > 180 && sfxEnabled) {
          xmasAudio.playSuspenseBeat(Math.min(1, 1 - rem / delayMs));
        }
      }, 100);

      schedule(doFinalReveal, delayMs);
    };

    // 1. SLOT MACHINE
    if (engine === 'slot') {
      setLeverPulled(true);
      schedule(() => setLeverPulled(false), Math.min(700, spinMs * 0.25));
      const targetIdx = Math.max(
        0,
        participants.findIndex((p) => p.id === primaryWinner.id)
      );
      const totalSteps = Math.max(18, Math.min(64, Math.round(spinDurationSec * 8)));
      const times = buildEasedScheduleMs(totalSteps, spinMs, 2.3);
      const winSym = Math.floor(Math.random() * SLOT_SYMBOLS.length);

      times.forEach((atMs, i) => {
        const progress = i / Math.max(1, totalSteps - 1);
        schedule(() => {
          if (i === totalSteps - 1) {
            setSlotLeftSym(winSym);
            setSlotRightSym(winSym);
            if (delayMs > 50) {
              // Keep target locked right as suspense finishes
              completeWithSuspense(() => setSlotIndex(targetIdx));
            } else {
              setSlotIndex(targetIdx);
              completeWithSuspense();
            }
          } else {
            setSlotIndex((targetIdx + totalSteps - i) % Math.max(1, participants.length));
            setSlotLeftSym((winSym + i) % SLOT_SYMBOLS.length);
            setSlotRightSym((winSym + i + 2) % SLOT_SYMBOLS.length);
            if (sfxEnabled) xmasAudio.playTick(0.9 + progress * 0.4);
          }
        }, atMs);
      });
      return clearAnimHandles;
    }

    // 2. WHEEL (SANTA WHEEL & CLASSROOM WHEEL)
    if (engine === 'wheel' || engine === 'class_wheel') {
      const slices = buildDisplaySubset(participants, primaryWinner, 20);
      setWheelSliceList(slices);
      setWheelTransitionMs(spinMs);

      const winIdx = Math.max(
        0,
        slices.findIndex((p) => p.id === primaryWinner.id)
      );
      const sliceDeg = 360 / Math.max(1, slices.length);
      const sliceCenterFromTop = winIdx * sliceDeg + sliceDeg / 2;
      const desiredMod = (360 - sliceCenterFromTop + 360) % 360;
      const jitter = (Math.random() - 0.5) * sliceDeg * 0.42;
      const extraFullSpins = Math.max(4, Math.min(18, Math.round(spinDurationSec * 1.8)));

      setWheelRotation((prev) => {
        const baseSpins = prev + 360 * extraFullSpins;
        const currentMod = ((baseSpins % 360) + 360) % 360;
        const delta = (desiredMod - currentMod + 360) % 360;
        return baseSpins + delta + jitter;
      });

      const tickCount = Math.max(12, Math.min(48, Math.round(spinDurationSec * 5)));
      const tickTimes = buildEasedScheduleMs(tickCount, spinMs * 0.94, 2.1);
      tickTimes.forEach((atMs, t) => {
        const ratio = t / Math.max(1, tickCount - 1);
        schedule(() => {
          if (sfxEnabled) xmasAudio.playTick(1.15 - ratio * 0.35);
        }, atMs);
      });

      schedule(() => completeWithSuspense(), spinMs + 60);
      return clearAnimHandles;
    }

    // 3. SLEIGH RACE & DUCK RACE
    if (engine === 'sleigh' || engine === 'duck_race') {
      const racers = buildDisplaySubset(participants, primaryWinner, 8);
      setGridDisplayList(racers);
      const winIdx = Math.max(
        0,
        racers.findIndex((p) => p.id === primaryWinner.id)
      );
      const startTime = performance.now();
      const seeds = racers.map(() => 0.7 + Math.random() * 0.6);
      const phases = racers.map(() => Math.random() * Math.PI * 2);
      let lastTickAt = 0;

      const stepFrame = (now: number) => {
        const t = Math.min(1, (now - startTime) / spinMs);
        if (sfxEnabled && now - lastTickAt > 220 && t < 0.96) {
          lastTickAt = now;
          xmasAudio.playTick(0.85 + t * 0.5);
        }
        const nextProg = racers.map((_, idx) => {
          const wobble = Math.sin(t * 10 * seeds[idx] + phases[idx]) * 4 * (1 - t * 0.5);
          if (idx === winIdx) {
            const ease = t < 0.6 ? t * 0.85 : 0.51 + ((t - 0.6) / 0.4) * 0.49;
            return Math.min(96, Math.max(6, 6 + ease * 90 + wobble * 0.4));
          }
          const maxCap = 72 + (idx % 3) * 6;
          return Math.min(maxCap, Math.max(6, 6 + t * (maxCap - 6) + wobble));
        });
        setRaceProgress(nextProg);

        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(stepFrame);
        } else {
          completeWithSuspense(() => setActiveGridIdx(winIdx));
        }
      };
      rafRef.current = window.requestAnimationFrame(stepFrame);
      return clearAnimHandles;
    }

    // 4. LAST SNOWMAN STANDING (ELIMINATION)
    if (engine === 'snowman_elim') {
      const snowmen = buildDisplaySubset(participants, primaryWinner, 12);
      setGridDisplayList(snowmen);
      setEliminatedIds(new Set());
      const losers = snowmen.filter((s) => s.id !== primaryWinner.id);
      const elimOrder = [...losers].sort(() => Math.random() - 0.5);
      const stepMs = Math.max(120, Math.floor(spinMs / Math.max(1, elimOrder.length + 1)));

      elimOrder.forEach((stu, i) => {
        schedule(() => {
          setEliminatedIds((prev) => {
            const next = new Set(prev);
            next.add(stu.id);
            return next;
          });
          if (sfxEnabled) xmasAudio.playPop();
        }, (i + 1) * stepMs);
      });

      const winIdx = snowmen.findIndex((s) => s.id === primaryWinner.id);
      schedule(() => {
        completeWithSuspense(() => setActiveGridIdx(winIdx));
      }, spinMs);
      return clearAnimHandles;
    }

    // 5. SNOWGLOBE & 3D GIFT BOX & GACHA & SANTA LETTER & FIREWORKS
    if (engine === 'snowglobe' || engine === 'box3d') {
      setGlobeShaking(true);
      setGlobeRevealedName('');
      const shakes = Math.max(6, Math.min(30, Math.round(spinDurationSec * 3.5)));
      const gap = Math.floor(spinMs / shakes);
      for (let i = 0; i < shakes; i++) {
        schedule(() => {
          if (sfxEnabled) xmasAudio.playTick(0.88 + (i / shakes) * 0.45);
        }, i * gap);
      }
      schedule(() => {
        setGlobeShaking(false);
        completeWithSuspense(() => setGlobeRevealedName(primaryWinner.displayLabel));
      }, spinMs);
      return clearAnimHandles;
    }

    if (engine === 'gacha') {
      setGachaDropped(false);
      setGlobeRevealedName('');
      setGachaCrankDeg((prev) => prev + Math.max(720, Math.round(spinDurationSec * 240)));
      const clicks = Math.max(6, Math.min(28, Math.round(spinDurationSec * 3.5)));
      const gap = Math.floor((spinMs * 0.8) / clicks);
      for (let i = 0; i < clicks; i++) {
        schedule(() => {
          if (sfxEnabled) xmasAudio.playTick(0.9 + (i % 3) * 0.15);
        }, i * gap);
      }
      schedule(() => {
        setGachaDropped(true);
        if (sfxEnabled) xmasAudio.playPop();
      }, Math.round(spinMs * 0.82));
      schedule(() => {
        completeWithSuspense(() => setGlobeRevealedName(primaryWinner.displayLabel));
      }, spinMs);
      return clearAnimHandles;
    }

    if (engine === 'letter') {
      setSleighFlyProgress(0);
      setGlobeRevealedName('');
      const start = performance.now();
      const tickFly = (now: number) => {
        const p = Math.min(1, (now - start) / spinMs);
        setSleighFlyProgress(p);
        if (p < 1) {
          rafRef.current = window.requestAnimationFrame(tickFly);
        } else {
          if (sfxEnabled) xmasAudio.playBellChime();
          completeWithSuspense(() => setGlobeRevealedName(primaryWinner.displayLabel));
        }
      };
      if (sfxEnabled) xmasAudio.playBellChime();
      rafRef.current = window.requestAnimationFrame(tickFly);
      return clearAnimHandles;
    }

    if (engine === 'fireworks') {
      setGlobeRevealedName('');
      const steps = ['3', '2', '1'];
      const slot = Math.floor(spinMs / steps.length);
      steps.forEach((lbl, idx) => {
        schedule(() => {
          setFireworkStep(lbl);
          if (sfxEnabled) xmasAudio.playTick(0.9 + idx * 0.18);
        }, idx * slot);
      });
      schedule(() => {
        completeWithSuspense(() => {
          setFireworkStep('BOOM');
          setGlobeRevealedName(primaryWinner.displayLabel);
        });
      }, spinMs);
      return clearAnimHandles;
    }

    // 6. SPOTLIGHT / GRID ENGINES (gifts, tree, stockings, bells, lanterns, angpao, cards)
    const maxItems = engine === 'tree' || engine === 'lanterns' ? 10 : 12;
    const items = buildDisplaySubset(participants, primaryWinner, maxItems);
    setGridDisplayList(items);
    const winIdx = Math.max(
      0,
      items.findIndex((p) => p.id === primaryWinner.id)
    );
    const totalHops = Math.max(16, Math.min(54, Math.round(spinDurationSec * 6.5)));
    const hopTimes = buildEasedScheduleMs(totalHops, spinMs, 2.2);

    hopTimes.forEach((atMs, h) => {
      const ratio = h / Math.max(1, totalHops - 1);
      schedule(() => {
        if (h === totalHops - 1) {
          if (delayMs > 50) {
            setActiveGridIdx(-1);
            completeWithSuspense(() => setActiveGridIdx(winIdx));
          } else {
            setActiveGridIdx(winIdx);
            completeWithSuspense();
          }
        } else {
          const idx = (winIdx + totalHops - h) % Math.max(1, items.length);
          setActiveGridIdx(idx);
          if (sfxEnabled) {
            if (engine === 'bells') xmasAudio.playBellChime();
            else xmasAudio.playTick(0.95 + ratio * 0.35);
          }
        }
      }, atMs);
    });

    return clearAnimHandles;
  }, [drawRequestId]);

  // Decorative floating particles inside the stage canvas (independent of global effects toggle)
  const particles = useMemo(() => {
    const style: CustomParticleStyle = customTheme
      ? customTheme.particleStyle
      : scene.isNewYear
      ? 'stars'
      : scene.category === 'classroom'
      ? 'confetti'
      : 'snow';
    const symbols =
      style === 'snow'
        ? ['❄️', '❅', '•', '•']
        : style === 'confetti'
        ? ['🎊', '✨', '•', '★']
        : style === 'stars'
        ? ['✨', '⭐', '•', '✦']
        : style === 'hearts'
        ? ['💖', '💛', '✨', '•']
        : ['🌸', '🌺', '✨', '•'];

    return Array.from({ length: 22 }).map((_, i) => ({
      id: i,
      left: `${(i * 4.5 + (i % 3) * 2) % 98}%`,
      delay: `${(i * 0.47) % 6}s`,
      duration: `${6 + (i % 5) * 1.8}s`,
      size: i % 3 === 0 ? 'text-sm' : 'text-[10px]',
      symbol: symbols[i % symbols.length],
    }));
  }, [customTheme, scene.isNewYear, scene.category]);

  const stageBgStyle = useMemo<React.CSSProperties>(() => {
    if (customTheme) {
      return {
        background: `linear-gradient(135deg, ${customTheme.gradientFrom}, ${customTheme.gradientVia}, ${customTheme.gradientTo})`,
      };
    }
    if (engine === 'fireworks' || engine === 'lanterns') {
      return {
        background: 'linear-gradient(180deg, #120b2e 0%, #261556 50%, #4c1d6e 100%)',
      };
    }
    if (engine === 'angpao') {
      return {
        background: 'linear-gradient(145deg, #450a0a 0%, #7f1d1d 55%, #450a0a 100%)',
      };
    }
    if (engine === 'stockings' || engine === 'tree') {
      return {
        background: 'linear-gradient(180deg, #1b1218 0%, #2e1a18 55%, #451a12 100%)',
      };
    }
    if (engine === 'duck_race') {
      return {
        background: 'linear-gradient(180deg, #0369a1 0%, #0284c7 45%, #0c4a6e 100%)',
      };
    }
    if (engine === 'class_wheel' || engine === 'gacha' || engine === 'cards') {
      return {
        background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4c1d95 100%)',
      };
    }
    return {
      background: 'linear-gradient(180deg, #0b1635 0%, #152b5e 58%, #1e3a75 100%)',
    };
  }, [customTheme, engine]);

  const statusPillText = useMemo(() => {
    const countLabel = `${participants.length} รายชื่อ`;
    const baseTitle = customTheme ? `${customTheme.emoji} ${customTheme.nameTh}` : scene.stageIdleBadge;
    if (phase === 'suspense') {
      return `🥁 ลุ้นระทึก! กำลังเปิดเผยผลใน ${suspenseLeftSec.toFixed(1)} วิ...`;
    }
    if (isDrawing) {
      if (engine === 'wheel' || engine === 'class_wheel') return `หมุนไปเลย... (${spinDurationSec} วิ)`;
      if (engine === 'sleigh' || engine === 'duck_race') return 'กำลังแข่งขันเข้าเส้นชัย...';
      if (engine === 'snowman_elim') return 'กำลังลุ้นตุ๊กตาหิมะตัวสุดท้าย...';
      if (engine === 'fireworks') return 'นับถอยหลังสู่ปีใหม่ 2570!';
      return `กำลังสุ่ม... (${countLabel})`;
    }
    return `${baseTitle} · ${countLabel}`;
  }, [
    participants.length,
    customTheme,
    scene.stageIdleBadge,
    phase,
    suspenseLeftSec,
    isDrawing,
    engine,
    spinDurationSec,
  ]);

  const slotCenterList = useMemo(() => {
    if (participants.length === 0) {
      return ['เพิ่มรายชื่อก่อนเริ่มสุ่ม', 'โรงเรียนบ้านหาดเค็ด', 'Christmas Day'];
    }
    if (phase === 'suspense') {
      return ['✨ ใครเอ่ย... ✨', '🥁 กำลังลุ้นผู้โชคดี... 🥁', '✨ เตรียมเฮ! ✨'];
    }
    const len = participants.length;
    const prev = participants[(slotIndex - 1 + len) % len]?.displayLabel || '';
    const curr = participants[slotIndex % len]?.displayLabel || '';
    const next = participants[(slotIndex + 1) % len]?.displayLabel || '';
    return [prev, curr, next];
  }, [participants, slotIndex, phase]);

  const wheelPalette = engine === 'class_wheel' ? CLASS_WHEEL_COLORS : SANTA_WHEEL_COLORS;

  return (
    <div
      data-testid="randomizer-stage-canvas"
      data-super-fullscreen={superFullscreen ? 'true' : 'false'}
      onClick={() => {
        if (!isDrawing && !revealedWinners && participants.length > 0) {
          onRequestDraw();
        }
      }}
      style={stageBgStyle}
      className={`relative w-full overflow-hidden select-none border border-white/15 shadow-2xl transition-all cursor-pointer flex flex-col justify-between ${
        superFullscreen
          ? 'fixed inset-0 z-[150] rounded-none h-screen w-screen pb-20 sm:pb-24'
          : 'rounded-[26px] min-h-[460px] sm:min-h-[500px] pb-14'
      }`}
    >
      <style>{`
        @keyframes xmasFloatDown {
          0% { transform: translateY(-12%) translateX(0px) rotate(0deg); opacity: 0; }
          15% { opacity: 0.85; }
          85% { opacity: 0.75; }
          100% { transform: translateY(115%) translateX(18px) rotate(180deg); opacity: 0; }
        }
        @keyframes xmasShake {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          20% { transform: translate(-7px, -4px) rotate(-4deg); }
          40% { transform: translate(7px, 3px) rotate(4deg); }
          60% { transform: translate(-5px, 2px) rotate(-3deg); }
          80% { transform: translate(5px, -3px) rotate(3deg); }
        }
      `}</style>

      {/* Ambient Stage Backdrop (Moon + Stage Particles only when Christmas Effects are ON) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className={`absolute top-6 right-10 rounded-full bg-amber-100/90 blur-[1px] shadow-[0_0_55px_rgba(254,243,199,0.6)] opacity-80 ${
            superFullscreen ? 'w-24 h-24' : 'w-16 h-16'
          }`}
        />
        {christmasEffectsEnabled &&
          particles.map((pt) => (
            <span
              key={pt.id}
              style={{
                left: pt.left,
                animation: `xmasFloatDown ${pt.duration} linear ${pt.delay} infinite`,
              }}
              className={`absolute -top-6 text-white/75 ${superFullscreen ? 'text-lg' : pt.size}`}
            >
              {pt.symbol}
            </span>
          ))}
        <svg
          viewBox="0 0 1200 140"
          preserveAspectRatio="none"
          className={`absolute bottom-0 inset-x-0 w-full opacity-25 ${
            superFullscreen ? 'h-24 sm:h-32' : 'h-16 sm:h-20'
          }`}
        >
          <path d="M0,90 Q180,30 380,82 T780,70 T1200,88 L1200,140 L0,140 Z" fill="#ffffff" />
          <path d="M0,112 Q260,65 540,104 T1020,90 T1200,105 L1200,140 L0,140 Z" fill="#e0f2fe" />
        </svg>
      </div>

      {/* Top School Event Badge + Status Pill + Super Full Screen Top Exit */}
      <div
        className={`relative z-20 flex flex-col items-center gap-1.5 ${
          superFullscreen ? 'pt-8 sm:pt-9 px-4 sm:px-60' : 'pt-3 sm:pt-4 px-4'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-2 pointer-events-none">
          <span
            className={`rounded-full bg-slate-950/75 border border-white/20 backdrop-blur-md text-white font-black shadow-lg ${
              superFullscreen ? 'px-5 py-1.5 text-sm sm:text-lg' : 'px-3.5 py-1 text-xs sm:text-sm'
            }`}
          >
            {statusPillText}
          </span>
          {activeSampleGroupLabel && (
            <span
              className={`rounded-full bg-amber-400/95 text-slate-950 font-black shadow ${
                superFullscreen ? 'px-4 py-1.5 text-xs sm:text-base' : 'px-2.5 py-1 text-[11px]'
              }`}
            >
              ⭐ กลุ่มตัวอย่าง: {activeSampleGroupLabel}
            </span>
          )}
          <span
            className={`rounded-full bg-indigo-950/80 border border-indigo-400/40 text-indigo-100 font-bold inline-flex items-center gap-1 ${
              superFullscreen ? 'px-3.5 py-1.5 text-xs sm:text-sm' : 'px-2.5 py-1 text-[10.5px]'
            }`}
          >
            <Timer className="w-3.5 h-3.5 text-amber-300" />
            <span>
              หมุน {spinDurationSec}วิ · ดีเลย์ {revealDelaySec}วิ
            </span>
          </span>
        </div>

        <div
          className={`font-bold text-amber-200/95 drop-shadow pointer-events-none text-center ${
            superFullscreen ? 'text-sm sm:text-lg' : 'text-[11px]'
          }`}
        >
          {eventBannerTh || `🎄 Christmas Day · ${schoolName}`}
        </div>

        {/* Super Full Screen Top-Right Exit Button */}
        {superFullscreen && (
          <button
            type="button"
            data-testid="exit-super-fullscreen-top-btn"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSuperFullscreen();
            }}
            className="absolute top-6 right-5 px-3.5 py-2 rounded-full bg-rose-600/90 hover:bg-rose-500 border border-white/30 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-xl cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
            <span>ออกจาก Super Full Screen (ESC)</span>
          </button>
        )}
      </div>

      {/* ================= STAGE CENTER VISUAL ENGINES ================= */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-3">
        {participants.length === 0 ? (
          <div className="text-center bg-slate-950/65 backdrop-blur-md border border-white/15 rounded-3xl px-8 py-7 max-w-md">
            <div className="text-4xl mb-2">🎄</div>
            <div className="text-white font-black text-base">ยังไม่มีรายชื่อในกล่องสุ่ม</div>
            <p className="text-slate-300 text-xs mt-1">
              กดเลือกนักเรียนจากฐานข้อมูลโรงเรียนบ้านหาดเค็ด หรือเลือกกลุ่มตัวอย่างเพื่อเริ่มสุ่มได้ทันที
            </p>
          </div>
        ) : engine === 'slot' ? (
          /* ---------- 1. CHRISTMAS SLOT MACHINE ---------- */
          <div
            className={`relative flex items-center justify-center w-full ${
              superFullscreen ? 'max-w-[960px]' : 'max-w-[600px]'
            }`}
          >
            <div
              className={`relative w-full shadow-[0_24px_60px_rgba(0,0,0,0.65)] border-4 border-amber-300/90 ${
                superFullscreen ? 'rounded-[36px] p-4 sm:p-5' : 'rounded-[28px] p-2.5 sm:p-3'
              }`}
              style={{
                background:
                  'repeating-linear-gradient(135deg, #dc2626 0px, #dc2626 14px, #ffffff 14px, #ffffff 28px)',
              }}
            >
              <div
                className={`bg-gradient-to-b from-[#991b1b] via-[#7f1d1d] to-[#450a0a] border-2 border-amber-400/70 ${
                  superFullscreen ? 'rounded-[28px] p-5 sm:p-7' : 'rounded-[20px] p-3 sm:p-4'
                }`}
              >
                {/* Slot Header Plaque */}
                <div
                  className={`flex items-center justify-between bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-900 border-2 border-amber-300/80 rounded-2xl shadow-inner ${
                    superFullscreen ? 'px-7 py-3.5 mb-5' : 'px-4 py-2 mb-3'
                  }`}
                >
                  <span className={superFullscreen ? 'text-4xl sm:text-5xl' : 'text-xl sm:text-2xl'}>
                    🔔
                  </span>
                  <span
                    className={`text-amber-200 font-black tracking-wide drop-shadow text-center ${
                      superFullscreen ? 'text-2xl sm:text-4xl' : 'text-base sm:text-xl'
                    }`}
                  >
                    {customTheme ? customTheme.nameTh : 'สล็อตคริสต์มาสบ้านหาดเค็ด'}
                  </span>
                  <span className={superFullscreen ? 'text-4xl sm:text-5xl' : 'text-xl sm:text-2xl'}>
                    🔔
                  </span>
                </div>

                {/* 3 Reels Container */}
                <div
                  className={`grid grid-cols-12 items-stretch ${
                    superFullscreen ? 'gap-4 sm:gap-5' : 'gap-2 sm:gap-3'
                  }`}
                >
                  {/* Left Holiday Reel */}
                  <div className="col-span-3 rounded-2xl bg-gradient-to-b from-amber-50 via-white to-amber-100 border-2 border-amber-500/80 flex flex-col items-center justify-around py-2 shadow-inner">
                    <span className={`opacity-45 ${superFullscreen ? 'text-4xl' : 'text-xl sm:text-2xl'}`}>
                      {SLOT_SYMBOLS[(slotLeftSym + 7) % SLOT_SYMBOLS.length]}
                    </span>
                    <span
                      className={`scale-110 drop-shadow ${
                        superFullscreen ? 'text-6xl sm:text-7xl' : 'text-3xl sm:text-4xl'
                      }`}
                    >
                      {SLOT_SYMBOLS[slotLeftSym]}
                    </span>
                    <span className={`opacity-45 ${superFullscreen ? 'text-4xl' : 'text-xl sm:text-2xl'}`}>
                      {SLOT_SYMBOLS[(slotLeftSym + 1) % SLOT_SYMBOLS.length]}
                    </span>
                  </div>

                  {/* Center Student Name Reel */}
                  <div
                    className={`col-span-6 relative rounded-2xl bg-gradient-to-b from-amber-100/90 via-white to-amber-100/90 border-2 border-amber-500 flex flex-col justify-between py-2.5 px-3 overflow-hidden shadow-inner ${
                      superFullscreen ? 'min-h-[250px] sm:min-h-[300px]' : 'min-h-[126px] sm:min-h-[148px]'
                    }`}
                  >
                    <div
                      className={`text-center font-bold text-emerald-900/50 truncate px-2 ${
                        superFullscreen ? 'text-lg sm:text-2xl' : 'text-xs sm:text-sm'
                      }`}
                    >
                      {slotCenterList[0]}
                    </div>
                    <div
                      className={`relative my-1 rounded-xl bg-gradient-to-r from-amber-200/90 via-yellow-100 to-amber-200/90 border-2 border-amber-500 shadow-sm flex items-center justify-center ${
                        superFullscreen ? 'py-5 px-5' : 'py-2.5 px-3'
                      }`}
                    >
                      <span
                        className={`absolute left-1.5 text-amber-600 font-black ${
                          superFullscreen ? 'text-xl' : 'text-xs'
                        }`}
                      >
                        ▶
                      </span>
                      <span
                        className={`text-center font-black text-slate-900 truncate px-4 ${
                          superFullscreen ? 'text-2xl sm:text-4xl' : 'text-sm sm:text-lg'
                        }`}
                      >
                        {slotCenterList[1]}
                      </span>
                      <span
                        className={`absolute right-1.5 text-amber-600 font-black ${
                          superFullscreen ? 'text-xl' : 'text-xs'
                        }`}
                      >
                        ◀
                      </span>
                    </div>
                    <div
                      className={`text-center font-bold text-rose-900/50 truncate px-2 ${
                        superFullscreen ? 'text-lg sm:text-2xl' : 'text-xs sm:text-sm'
                      }`}
                    >
                      {slotCenterList[2]}
                    </div>
                  </div>

                  {/* Right Holiday Reel */}
                  <div className="col-span-3 rounded-2xl bg-gradient-to-b from-amber-50 via-white to-amber-100 border-2 border-amber-500/80 flex flex-col items-center justify-around py-2 shadow-inner">
                    <span className={`opacity-45 ${superFullscreen ? 'text-4xl' : 'text-xl sm:text-2xl'}`}>
                      {SLOT_SYMBOLS[(slotRightSym + 7) % SLOT_SYMBOLS.length]}
                    </span>
                    <span
                      className={`scale-110 drop-shadow ${
                        superFullscreen ? 'text-6xl sm:text-7xl' : 'text-3xl sm:text-4xl'
                      }`}
                    >
                      {SLOT_SYMBOLS[slotRightSym]}
                    </span>
                    <span className={`opacity-45 ${superFullscreen ? 'text-4xl' : 'text-xl sm:text-2xl'}`}>
                      {SLOT_SYMBOLS[(slotRightSym + 1) % SLOT_SYMBOLS.length]}
                    </span>
                  </div>
                </div>

                {/* Bottom Festive Plaque */}
                <div className={superFullscreen ? 'mt-5 text-center' : 'mt-3 text-center'}>
                  <span
                    className={`inline-block rounded-full bg-amber-300/95 text-red-950 font-black shadow ${
                      superFullscreen ? 'px-7 py-2 text-base sm:text-lg' : 'px-4 py-1 text-[11px] sm:text-xs'
                    }`}
                  >
                    🎄 สุขสันต์วันคริสต์มาส · {schoolName} 🎄
                  </span>
                </div>
              </div>
            </div>

            {/* Candy-Cane Pull Lever */}
            <div className="hidden sm:flex flex-col items-center -ml-1 z-20">
              <div
                className={`rounded-full border-2 border-amber-300 shadow-lg transition-transform duration-300 origin-bottom ${
                  superFullscreen ? 'w-6 h-36' : 'w-4 h-24'
                } ${leverPulled ? 'scale-y-50 translate-y-8' : 'scale-y-100'}`}
                style={{
                  background:
                    'repeating-linear-gradient(45deg, #ef4444 0px, #ef4444 6px, #ffffff 6px, #ffffff 12px)',
                }}
              />
              <div
                className={`rounded-full bg-gradient-to-br from-red-400 to-red-700 border-2 border-amber-200 shadow-xl transition-transform duration-300 ${
                  superFullscreen ? 'w-14 h-14 -mt-44' : 'w-9 h-9 -mt-28'
                } ${leverPulled ? 'translate-y-20' : 'translate-y-0'}`}
              />
            </div>
          </div>
        ) : engine === 'wheel' || engine === 'class_wheel' ? (
          /* ---------- 2. SANTA WHEEL / CLASSROOM COLOR WHEEL ---------- */
          <div className="relative flex items-center justify-center">
            <div
              className={`absolute left-1/2 -translate-x-1/2 z-30 flex flex-col items-center drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)] ${
                superFullscreen ? '-top-6' : '-top-3.5'
              }`}
            >
              <span className={superFullscreen ? 'text-5xl leading-none' : 'text-2xl sm:text-3xl leading-none'}>
                ⭐
              </span>
              <div
                className={`w-0 h-0 border-l-transparent border-r-transparent border-t-amber-400 -mt-1 ${
                  superFullscreen
                    ? 'border-l-[16px] border-r-[16px] border-t-[24px]'
                    : 'border-l-[10px] border-r-[10px] border-t-[16px]'
                }`}
              />
            </div>

            <div
              className={`relative rounded-full shadow-[0_24px_65px_rgba(0,0,0,0.65)] border-4 border-amber-300 ${
                superFullscreen ? 'p-4 sm:p-5' : 'p-3'
              }`}
              style={{
                background:
                  engine === 'wheel'
                    ? 'repeating-linear-gradient(45deg, #dc2626 0px, #dc2626 10px, #ffffff 10px, #ffffff 20px)'
                    : 'linear-gradient(135deg, #f59e0b, #ec4899, #6366f1)',
              }}
            >
              <div
                style={{
                  transform: `rotate(${wheelRotation}deg)`,
                  transition:
                    phase === 'running'
                      ? `transform ${wheelTransitionMs}ms cubic-bezier(0.12, 0.88, 0.14, 1)`
                      : 'none',
                }}
                className={`rounded-full overflow-hidden bg-slate-900 relative ${
                  superFullscreen
                    ? 'w-[min(64vh,560px)] h-[min(64vh,560px)]'
                    : 'w-[260px] h-[260px] sm:w-[325px] sm:h-[325px]'
                }`}
              >
                <svg viewBox="-150 -150 300 300" className="w-full h-full">
                  {wheelSliceList.map((stu, idx) => {
                    const count = Math.max(1, wheelSliceList.length);
                    const angle = (2 * Math.PI) / count;
                    const startAngle = idx * angle - Math.PI / 2;
                    const endAngle = startAngle + angle;
                    const x1 = 150 * Math.cos(startAngle);
                    const y1 = 150 * Math.sin(startAngle);
                    const x2 = 150 * Math.cos(endAngle);
                    const y2 = 150 * Math.sin(endAngle);
                    const largeArc = angle > Math.PI ? 1 : 0;
                    const pathData =
                      count === 1
                        ? 'M 0 -150 A 150 150 0 1 1 -0.1 -150 Z'
                        : `M 0 0 L ${x1} ${y1} A 150 150 0 ${largeArc} 1 ${x2} ${y2} Z`;
                    const midDeg = (idx * 360) / count + 180 / count - 90;
                    const fill = wheelPalette[idx % wheelPalette.length];
                    const isLight = fill === '#FEF3C7' || fill === '#FDE68A' || fill === '#F59E0B';

                    return (
                      <g key={`${stu.id}-${idx}`}>
                        <path d={pathData} fill={fill} stroke="#ffffff" strokeWidth="1.5" />
                        <text
                          x="92"
                          y="4"
                          textAnchor="middle"
                          transform={`rotate(${midDeg})`}
                          fill={isLight ? '#7f1d1d' : '#ffffff'}
                          fontSize={count > 14 ? '8.5' : count > 8 ? '10' : '11.5'}
                          fontWeight="800"
                        >
                          {shortLabel(stu.displayLabel, count > 14 ? 10 : 14)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div
                className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-amber-300 via-yellow-100 to-amber-500 border-4 border-red-700 shadow-lg flex items-center justify-center ${
                  superFullscreen ? 'w-20 h-20 text-4xl' : 'w-14 h-14 text-2xl'
                }`}
              >
                {engine === 'wheel' ? '❄️' : '🎓'}
              </div>
            </div>
          </div>
        ) : engine === 'sleigh' || engine === 'duck_race' ? (
          /* ---------- 3. REINDEER SLEIGH RACE / DUCK RACE ---------- */
          <div
            className={`w-full bg-slate-950/55 backdrop-blur-md border border-white/15 rounded-3xl space-y-2.5 ${
              superFullscreen ? 'max-w-6xl p-6' : 'max-w-[660px] p-3 sm:p-4'
            }`}
          >
            <div
              className={`flex items-center justify-between font-black text-amber-200 px-1 ${
                superFullscreen ? 'text-base' : 'text-[11px]'
              }`}
            >
              <span>{engine === 'sleigh' ? '🦌 จุดปล่อยตัวรถเลื่อนซานต้า' : '🦆 จุดปล่อยตัวเป็ดน้อย'}</span>
              <span>🏁 เส้นชัย</span>
            </div>
            {gridDisplayList.map((stu, idx) => {
              const prog = raceProgress[idx] ?? 6;
              const isWin = phase === 'climax' && activeGridIdx === idx;
              return (
                <div
                  key={`${stu.id}-${idx}`}
                  className={`relative rounded-xl border overflow-hidden flex items-center px-3 ${
                    superFullscreen ? 'h-12 sm:h-14' : 'h-8 sm:h-9'
                  } ${
                    isWin
                      ? 'bg-amber-400/25 border-amber-300 ring-2 ring-amber-300'
                      : engine === 'duck_race'
                      ? 'bg-sky-900/55 border-sky-300/25'
                      : 'bg-slate-900/65 border-white/15'
                  }`}
                >
                  <div className="absolute right-2 inset-y-0 w-2.5 bg-[repeating-linear-gradient(180deg,#fff_0px,#fff_5px,#000_5px,#000_10px)] opacity-75" />
                  <span
                    className={`relative z-10 font-extrabold text-white drop-shadow truncate ${
                      superFullscreen ? 'text-base sm:text-lg max-w-[300px]' : 'text-[11px] sm:text-xs max-w-[160px]'
                    }`}
                  >
                    {idx + 1}. {shortLabel(stu.displayLabel, superFullscreen ? 24 : 18)}
                  </span>
                  <div
                    style={{ left: `${prog}%` }}
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-[left] duration-75 drop-shadow ${
                      superFullscreen ? 'text-3xl sm:text-4xl' : 'text-lg sm:text-xl'
                    }`}
                  >
                    {engine === 'sleigh' ? '🛷🦌' : '🦆'}
                  </div>
                </div>
              );
            })}
          </div>
        ) : engine === 'snowglobe' ? (
          /* ---------- 4. SNOW GLOBE ---------- */
          <div className={`flex flex-col items-center ${superFullscreen ? 'scale-125 sm:scale-150' : ''}`}>
            <div
              style={globeShaking ? { animation: 'xmasShake 0.25s ease-in-out infinite' } : undefined}
              className="relative w-56 h-56 sm:w-64 sm:h-64 rounded-full border-4 border-sky-200/70 bg-gradient-to-b from-sky-900/70 via-blue-900/75 to-white/20 shadow-[inset_0_0_45px_rgba(255,255,255,0.45),0_20px_50px_rgba(0,0,0,0.5)] flex flex-col items-center justify-center overflow-hidden"
            >
              <div className="text-6xl sm:text-7xl drop-shadow-lg">⛄</div>
              <div className="mt-2 px-4 py-1.5 rounded-xl bg-amber-100 border-2 border-amber-600 text-slate-900 font-black text-xs sm:text-sm max-w-[85%] truncate shadow">
                {globeShaking
                  ? '❄️ กำลังเขย่า... ❄️'
                  : phase === 'suspense'
                  ? '🥁 กำลังลุ้นชื่อ...'
                  : globeRevealedName || '? ใครจะเป็นผู้โชคดี ?'}
              </div>
              {globeShaking && (
                <div className="absolute inset-0 bg-white/30 backdrop-blur-[1px] flex items-center justify-center text-3xl animate-pulse">
                  ❄️ ❅ ❄️
                </div>
              )}
            </div>
            <div className="w-44 h-9 -mt-3 rounded-b-2xl rounded-t-md bg-gradient-to-b from-amber-700 to-amber-950 border-2 border-amber-400/70 shadow-xl flex items-center justify-center text-[10px] font-black text-amber-200">
              {schoolName}
            </div>
          </div>
        ) : engine === 'box3d' ? (
          /* ---------- 5. 3D GIFT BOX ---------- */
          <div
            className={`flex flex-col items-center justify-center gap-3 ${
              superFullscreen ? 'scale-125 sm:scale-150' : ''
            }`}
          >
            {globeRevealedName && !globeShaking && phase === 'climax' && (
              <motion.div
                initial={{ y: 30, opacity: 0, scale: 0.7 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-200 border-2 border-amber-500 text-red-900 font-black text-lg sm:text-2xl shadow-2xl"
              >
                🎟️ {globeRevealedName}
              </motion.div>
            )}
            <div
              style={globeShaking ? { animation: 'xmasShake 0.22s ease-in-out infinite' } : undefined}
              className="relative w-44 h-44 sm:w-52 sm:h-52 flex flex-col items-center justify-center"
            >
              <div
                className={`w-48 sm:w-56 h-11 rounded-xl bg-gradient-to-r from-red-500 via-red-600 to-rose-700 border-2 border-amber-300 shadow-lg flex items-center justify-center transition-transform duration-500 ${
                  globeRevealedName && !globeShaking && phase === 'climax'
                    ? '-translate-y-7 -rotate-12'
                    : ''
                }`}
              >
                <span className="text-3xl -mt-7">🎀</span>
              </div>
              <div className="relative w-44 sm:w-48 h-32 rounded-b-2xl bg-gradient-to-b from-red-600 to-red-900 border-2 border-amber-300/80 shadow-[0_20px_40px_rgba(0,0,0,0.6)] flex items-center justify-center overflow-hidden">
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-8 bg-amber-300/90" />
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-6 bg-amber-300/90" />
                <span className="relative z-10 px-4 py-1.5 rounded-full bg-emerald-600 border-2 border-amber-200 text-white font-black text-xs sm:text-sm shadow-lg">
                  {globeShaking ? 'กำลังจับสลาก...' : phase === 'suspense' ? 'กำลังเปิดกล่อง!' : 'จับสลาก 3D'}
                </span>
              </div>
            </div>
          </div>
        ) : engine === 'letter' ? (
          /* ---------- 6. SANTA LETTER DELIVERY ---------- */
          <div className="relative w-full h-full flex flex-col items-center justify-center">
            <div
              style={{
                left: `${10 + sleighFlyProgress * 76}%`,
                top: `${14 - Math.sin(sleighFlyProgress * Math.PI) * 10}%`,
              }}
              className={`absolute -translate-x-1/2 drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)] transition-all duration-75 ${
                superFullscreen ? 'text-6xl sm:text-7xl' : 'text-3xl sm:text-5xl'
              }`}
            >
              🛷🎅🦌🦌🦌
            </div>
            <motion.div
              animate={
                globeRevealedName
                  ? { scale: [0.9, 1.08, 1], rotate: [0, -2, 0] }
                  : { y: [0, -6, 0] }
              }
              transition={{ duration: 1.4, repeat: globeRevealedName ? 0 : Infinity }}
              className={`mt-16 rounded-3xl bg-gradient-to-br from-amber-50 to-orange-100 border-4 border-red-600 shadow-2xl text-center ${
                superFullscreen ? 'px-12 py-9 max-w-xl' : 'px-7 py-5 max-w-sm'
              }`}
            >
              <div className={superFullscreen ? 'text-6xl mb-2' : 'text-3xl mb-1'}>
                {globeRevealedName ? '💌✨' : '✉️'}
              </div>
              <div className={`font-bold text-red-700 ${superFullscreen ? 'text-lg' : 'text-xs'}`}>
                จดหมายด่วนพิเศษจากซานต้า
              </div>
              <div
                className={`font-black text-slate-900 mt-1 ${
                  superFullscreen ? 'text-3xl sm:text-4xl' : 'text-base sm:text-xl'
                }`}
              >
                {phase === 'suspense'
                  ? '🥁 กำลังแกะซองจดหมาย...'
                  : globeRevealedName || 'แตะเพื่อเรียกซานต้ามาส่งจดหมาย'}
              </div>
            </motion.div>
          </div>
        ) : engine === 'fireworks' ? (
          /* ---------- 7. NEW YEAR 2570 FIREWORKS ---------- */
          <div className="flex flex-col items-center justify-center text-center">
            {fireworkStep && fireworkStep !== 'BOOM' ? (
              <motion.div
                key={fireworkStep}
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1.2, opacity: 1 }}
                className={`font-black text-amber-300 drop-shadow-[0_0_30px_rgba(251,191,36,0.9)] ${
                  superFullscreen ? 'text-9xl' : 'text-7xl sm:text-8xl'
                }`}
              >
                {fireworkStep}
              </motion.div>
            ) : fireworkStep === 'BOOM' && globeRevealedName ? (
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="space-y-3"
              >
                <div className={superFullscreen ? 'text-8xl animate-bounce' : 'text-5xl sm:text-6xl animate-bounce'}>
                  🎆✨🎇
                </div>
                <div
                  className={`rounded-3xl bg-amber-400/20 border-2 border-amber-300 text-amber-200 font-black drop-shadow-[0_0_24px_rgba(251,191,36,0.9)] ${
                    superFullscreen ? 'px-10 py-5 text-4xl sm:text-6xl' : 'px-6 py-3 text-2xl sm:text-4xl'
                  }`}
                >
                  {globeRevealedName}
                </div>
              </motion.div>
            ) : (
              <div className="space-y-2">
                <div className={superFullscreen ? 'text-8xl' : 'text-6xl'}>🎆</div>
                <div
                  className={`font-black text-amber-200 drop-shadow ${
                    superFullscreen ? 'text-4xl sm:text-5xl' : 'text-xl sm:text-2xl'
                  }`}
                >
                  สวัสดีปีใหม่ 2570 · {schoolName}
                </div>
                <div className={`text-purple-200 ${superFullscreen ? 'text-base' : 'text-xs'}`}>
                  กดเริ่มเพื่อร่วมกันนับถอยหลัง 3 - 2 - 1 จุดพลุเฉลิมฉลอง!
                </div>
              </div>
            )}
          </div>
        ) : engine === 'gacha' ? (
          /* ---------- 8. BAN HADKET GACHA CAPSULE MACHINE ---------- */
          <div className={`flex flex-col items-center ${superFullscreen ? 'scale-125 sm:scale-150' : ''}`}>
            <div className="w-48 sm:w-56 h-36 rounded-t-full bg-gradient-to-b from-white/30 to-sky-100/20 border-4 border-pink-400 backdrop-blur-xs relative overflow-hidden flex flex-wrap items-end justify-center gap-1 p-3 shadow-inner">
              {['🔴', '🟡', '🔵', '🟢', '🟣', '🟠', '🩷', '🟡', '🔵', '🔴'].map((ball, i) => (
                <span
                  key={i}
                  className={`text-2xl sm:text-3xl ${
                    isDrawing && !gachaDropped ? 'animate-bounce' : ''
                  }`}
                  style={{ animationDelay: `${i * 75}ms` }}
                >
                  {ball}
                </span>
              ))}
            </div>
            <div className="w-52 sm:w-60 h-28 rounded-b-3xl bg-gradient-to-b from-rose-500 to-pink-700 border-4 border-pink-300 shadow-2xl flex items-center justify-between px-5">
              <div className="w-16 h-16 rounded-2xl bg-slate-950/75 border-2 border-pink-200 flex items-center justify-center text-3xl">
                {gachaDropped ? '🥚✨' : '🎁'}
              </div>
              <div
                style={{
                  transform: `rotate(${gachaCrankDeg}deg)`,
                  transition: `transform ${Math.round(spinMs * 0.8)}ms cubic-bezier(0.25, 0.9, 0.3, 1)`,
                }}
                className="w-16 h-16 rounded-full bg-amber-300 border-4 border-white shadow-lg flex items-center justify-center"
              >
                <div className="w-11 h-3 rounded-full bg-rose-600" />
              </div>
            </div>
            {globeRevealedName && phase === 'climax' && (
              <div className="mt-2 px-4 py-1 rounded-full bg-amber-300 text-slate-950 font-black text-sm shadow">
                🎉 {globeRevealedName}
              </div>
            )}
          </div>
        ) : (
          /* ---------- 9. SPOTLIGHT / GRID SCENES ---------- */
          <div className={`w-full ${superFullscreen ? 'max-w-6xl' : 'max-w-[680px]'}`}>
            {engine === 'gifts' && (
              <div
                className={`text-center mb-3 animate-pulse font-black ${
                  superFullscreen ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-3xl'
                }`}
              >
                🛷🎅✨ โปรยละอองดาวแห่งความสุข ✨
              </div>
            )}
            <div
              className={`grid ${superFullscreen ? 'gap-3.5 sm:gap-4' : 'gap-2 sm:gap-2.5'} ${
                gridDisplayList.length <= 6
                  ? 'grid-cols-2 sm:grid-cols-3'
                  : 'grid-cols-3 sm:grid-cols-4'
              }`}
            >
              {gridDisplayList.map((stu, idx) => {
                const isLit = activeGridIdx === idx;
                const isElim = engine === 'snowman_elim' && eliminatedIds.has(stu.id);
                const pal = GIFT_BOX_PALETTES[idx % GIFT_BOX_PALETTES.length];

                const itemIcon =
                  engine === 'gifts'
                    ? isLit && phase === 'climax'
                      ? '🎉'
                      : '🎁'
                    : engine === 'tree'
                    ? isLit
                      ? '🌟'
                      : '🔮'
                    : engine === 'stockings'
                    ? '🧦'
                    : engine === 'bells'
                    ? '🔔'
                    : engine === 'snowman_elim'
                    ? isElim
                      ? '💧'
                      : isLit
                      ? '👑⛄'
                      : '⛄'
                    : engine === 'lanterns'
                    ? '🏮'
                    : engine === 'angpao'
                    ? '🧧'
                    : isLit && phase === 'climax'
                    ? '🃏✨'
                    : '🂠';

                return (
                  <div
                    key={`${stu.id}-${idx}`}
                    className={`relative rounded-2xl text-center border transition-all duration-150 ${
                      superFullscreen ? 'p-4 sm:p-5' : 'p-2 sm:p-2.5'
                    } ${
                      isElim
                        ? 'opacity-25 scale-90 bg-slate-900/40 border-white/10'
                        : isLit
                        ? 'scale-105 bg-gradient-to-br from-amber-300 via-yellow-200 to-amber-400 text-slate-950 border-white shadow-[0_0_32px_rgba(251,191,36,0.95)] z-10'
                        : engine === 'angpao'
                        ? 'bg-gradient-to-b from-red-600 to-red-800 text-amber-100 border-amber-400/70'
                        : engine === 'gifts'
                        ? `bg-gradient-to-br ${pal.bg} text-white border-white/25`
                        : engine === 'lanterns'
                        ? 'bg-gradient-to-b from-amber-500/80 to-orange-700/80 text-white border-amber-200/60'
                        : 'bg-slate-950/60 text-white border-white/15 backdrop-blur-xs'
                    }`}
                  >
                    <div
                      className={`leading-none mb-1.5 ${
                        superFullscreen ? 'text-5xl sm:text-6xl' : 'text-2xl sm:text-3xl'
                      } ${isLit && engine === 'bells' ? 'animate-bounce' : ''}`}
                    >
                      {itemIcon}
                    </div>
                    <div
                      className={`font-extrabold truncate ${
                        superFullscreen ? 'text-sm sm:text-lg' : 'text-[10.5px] sm:text-xs'
                      }`}
                    >
                      {engine === 'cards' && !isLit && isDrawing
                        ? `การ์ด #${idx + 1}`
                        : shortLabel(stu.displayLabel, superFullscreen ? 18 : 14)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ================= SUSPENSE DELAY COUNTDOWN OVERLAY ================= */}
      <AnimatePresence>
        {phase === 'suspense' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.15 }}
            data-testid="randomizer-suspense-overlay"
            className="absolute inset-0 z-30 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center pointer-events-none px-4"
          >
            <div
              className={`rounded-full bg-gradient-to-br from-amber-400 via-rose-500 to-red-600 p-1.5 shadow-[0_0_60px_rgba(251,191,36,0.9)] animate-pulse ${
                superFullscreen ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-32 h-32 sm:w-36 sm:h-36'
              }`}
            >
              <div className="w-full h-full rounded-full bg-slate-950/90 flex flex-col items-center justify-center text-center">
                <span className={superFullscreen ? 'text-4xl' : 'text-2xl'}>🥁</span>
                <span
                  className={`font-black text-amber-300 leading-none mt-1 ${
                    superFullscreen ? 'text-5xl sm:text-6xl' : 'text-3xl sm:text-4xl'
                  }`}
                >
                  {Math.max(0.1, suspenseLeftSec).toFixed(1)}
                </span>
                <span className="text-[10px] font-bold text-rose-200 mt-1">วินาที</span>
              </div>
            </div>
            <div
              className={`mt-4 px-5 py-2 rounded-full bg-amber-300 text-red-950 font-black shadow-xl ${
                superFullscreen ? 'text-xl sm:text-2xl' : 'text-sm sm:text-base'
              }`}
            >
              ✨ เตรียมลุ้น! ผู้โชคดีกำลังจะปรากฏตัว ✨
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= BOTTOM STAGE CONTROLS / SUPER FULL SCREEN DOCK ================= */}
      {superFullscreen ? (
        <div
          onClick={(e) => e.stopPropagation()}
          data-testid="super-fullscreen-dock"
          className="absolute bottom-4 inset-x-4 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-950/85 border border-white/20 backdrop-blur-xl px-4 py-2.5 shadow-2xl"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="super-fs-draw-btn"
              disabled={isDrawing || participants.length === 0}
              onClick={onRequestDraw}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-amber-500 hover:brightness-110 disabled:opacity-45 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isDrawing ? 'กำลังสุ่ม...' : 'เริ่มสุ่ม (Space)'}</span>
            </button>

            {onQuickSwitchScene && !customTheme && (
              <select
                aria-label="เปลี่ยนฉากใน Super Full Screen"
                value={scene.id}
                onChange={(e) => onQuickSwitchScene(e.target.value as SceneDefinition['id'])}
                className="rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-xs font-black text-amber-200 cursor-pointer"
              >
                {HOLIDAY_SCENES.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.emoji} {sc.labelTh}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="super-fs-effects-toggle"
              onClick={onToggleChristmasEffects}
              className={`px-3 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border cursor-pointer ${
                christmasEffectsEnabled
                  ? 'bg-sky-500/85 border-sky-200 text-white'
                  : 'bg-slate-900 border-white/20 text-slate-300'
              }`}
            >
              <Snowflake className="w-3.5 h-3.5" />
              <span>เอฟเฟกต์คริสต์มาส: {christmasEffectsEnabled ? 'เปิด' : 'ปิด'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMusic}
              className={`px-3 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border cursor-pointer ${
                musicPlaying
                  ? 'bg-emerald-600 border-emerald-300 text-white'
                  : 'bg-slate-900 border-white/20 text-slate-300'
              }`}
            >
              {musicPlaying ? <Music className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{musicPlaying ? 'เพลง: เปิด' : 'เพลง: ปิด'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleSuperFullscreen}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>ย่อหน้าจอ</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between pointer-events-none gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMusic();
            }}
            aria-label="เปิดหรือหยุดเพลงจิงเกิลเบลส์"
            title={musicPlaying ? 'หยุดเพลง' : 'เปิดเพลงจิงเกิลเบลส์'}
            className={`pointer-events-auto w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-md transition cursor-pointer shadow-lg ${
              musicPlaying
                ? 'bg-emerald-500/90 border-emerald-200 text-white'
                : 'bg-slate-950/70 border-white/25 text-white/85 hover:bg-slate-900'
            }`}
          >
            {musicPlaying ? <Music className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <span className="hidden sm:inline-block px-3 py-1 rounded-full bg-black/40 text-white/80 text-[10.5px] font-bold backdrop-blur-xs">
            แตะที่เวที หรือกด Spacebar เพื่อเริ่มสุ่ม
          </span>

          <button
            type="button"
            data-testid="stage-super-fullscreen-btn"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSuperFullscreen();
            }}
            aria-label="Super Full Screen"
            title="เปิด Super Full Screen ขยายเต็มจอ 100%"
            className="pointer-events-auto px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] inline-flex items-center gap-1.5 shadow-lg transition cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Super Full Screen</span>
          </button>
        </div>
      )}

      {/* ================= WINNER CELEBRATION MODAL OVERLAY ================= */}
      <AnimatePresence>
        {revealedWinners && revealedWinners.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            data-testid="randomizer-winner-modal"
            className="absolute inset-0 z-40 bg-slate-950/78 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.78, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className={`relative w-full rounded-[30px] overflow-hidden bg-white dark:bg-slate-900 shadow-[0_30px_80px_rgba(0,0,0,0.75)] border-2 border-amber-300 ${
                superFullscreen ? 'max-w-2xl' : 'max-w-md'
              }`}
            >
              <div
                className="h-4 w-full"
                style={{
                  background:
                    'repeating-linear-gradient(135deg, #dc2626 0px, #dc2626 12px, #ffffff 12px, #ffffff 24px, #16a34a 24px, #16a34a 36px)',
                }}
              />

              <button
                type="button"
                onClick={onCloseWinnerModal}
                aria-label="ปิดหน้าต่างผู้โชคดี"
                className="absolute top-6 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className={`${superFullscreen ? 'p-8 sm:p-10' : 'p-6'} text-center space-y-4`}>
                <div
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 font-black ${
                    superFullscreen ? 'text-base' : 'text-xs'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {customTheme ? `${customTheme.emoji} ${customTheme.nameTh}` : scene.winnerHeadingTh}
                  </span>
                </div>

                {prizeLabel?.trim() && (
                  <div
                    className={`inline-block px-3.5 py-1 rounded-full bg-amber-100 text-amber-900 font-black ml-1 ${
                      superFullscreen ? 'text-base' : 'text-xs'
                    }`}
                  >
                    🎁 รางวัล: {prizeLabel.trim()}
                  </div>
                )}

                {revealedWinners.length === 1 ? (
                  <div className="flex flex-col items-center gap-3 py-2">
                    {revealedWinners[0].photoUrl ? (
                      <img
                        src={revealedWinners[0].photoUrl}
                        alt={revealedWinners[0].name}
                        className={`rounded-3xl object-cover border-4 border-amber-400 shadow-lg ${
                          superFullscreen ? 'w-36 h-36' : 'w-24 h-24'
                        }`}
                      />
                    ) : (
                      <div
                        className={`rounded-3xl bg-gradient-to-br from-rose-500 via-red-500 to-amber-500 text-white flex items-center justify-center shadow-lg border-4 border-amber-200 ${
                          superFullscreen ? 'w-28 h-28 text-6xl' : 'w-20 h-20 text-4xl'
                        }`}
                      >
                        🎁
                      </div>
                    )}
                    <h3
                      data-testid="randomizer-winner-name"
                      className={`font-black text-slate-900 dark:text-white leading-tight px-2 ${
                        superFullscreen ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-3xl'
                      }`}
                    >
                      {revealedWinners[0].name}
                    </h3>
                    {(revealedWinners[0].gradeLevel || revealedWinners[0].studentNumber) && (
                      <div
                        className={`flex items-center gap-2 font-bold text-indigo-700 dark:text-indigo-300 ${
                          superFullscreen ? 'text-base' : 'text-xs'
                        }`}
                      >
                        {revealedWinners[0].gradeLevel && (
                          <span className="px-3 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800">
                            ชั้น {revealedWinners[0].gradeLevel}
                          </span>
                        )}
                        {revealedWinners[0].studentNumber ? (
                          <span className="px-3 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200">
                            เลขที่ {revealedWinners[0].studentNumber}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto px-1">
                    {revealedWinners.map((w, i) => (
                      <div
                        key={`${w.id}-${i}`}
                        className="flex items-center gap-3 p-2.5 rounded-2xl bg-amber-50/90 dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-left"
                      >
                        <span className="w-8 h-8 rounded-full bg-rose-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        {w.photoUrl ? (
                          <img
                            src={w.photoUrl}
                            alt={w.name}
                            className="w-11 h-11 rounded-xl object-cover border border-amber-300 shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div
                            className={`font-black text-slate-900 dark:text-white truncate ${
                              superFullscreen ? 'text-xl' : 'text-sm'
                            }`}
                          >
                            {w.name}
                          </div>
                          {w.gradeLevel && (
                            <div className="text-[11px] font-bold text-slate-500">
                              ชั้น {w.gradeLevel}
                              {w.studentNumber ? ` · เลขที่ ${w.studentNumber}` : ''}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    data-testid="winner-remove-and-spin-btn"
                    onClick={onRemoveAndDrawAgain}
                    className={`flex-1 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:brightness-110 text-white font-black shadow-md cursor-pointer ${
                      superFullscreen ? 'px-5 py-3.5 text-sm' : 'px-4 py-2.5 text-xs'
                    }`}
                  >
                    ✂️ คัดออกแล้วสุ่มต่อ
                  </button>
                  <button
                    type="button"
                    data-testid="winner-keep-and-spin-btn"
                    onClick={onKeepAndDrawAgain}
                    className={`flex-1 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-black shadow-md cursor-pointer ${
                      superFullscreen ? 'px-5 py-3.5 text-sm' : 'px-4 py-2.5 text-xs'
                    }`}
                  >
                    🔁 คงชื่อไว้แล้วสุ่มต่อ
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="winner-close-btn"
                  onClick={onCloseWinnerModal}
                  className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
