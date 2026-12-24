import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Minimize2, Music, VolumeX, Sparkles, X } from 'lucide-react';
import type {
  AnyStageEngineId,
  CustomParticleStyle,
  CustomRandomizerTheme,
  RandomizerParticipant,
  SceneDefinition,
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
  // Deterministic-feeling shuffle without mutating source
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
  sfxEnabled,
  musicPlaying,
  onToggleMusic,
  onRequestDraw,
  onAnimationFinished,
  onRemoveAndDrawAgain,
  onKeepAndDrawAgain,
  onCloseWinnerModal,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const primaryWinner = pendingWinners[0] || null;
  const engine: AnyStageEngineId = customTheme ? customTheme.engine : scene.id;

  // Animation states across all engines
  const [phase, setPhase] = useState<'idle' | 'running' | 'climax'>('idle');
  const [slotIndex, setSlotIndex] = useState(0);
  const [slotLeftSym, setSlotLeftSym] = useState(0);
  const [slotRightSym, setSlotRightSym] = useState(1);
  const [leverPulled, setLeverPulled] = useState(false);

  const [wheelRotation, setWheelRotation] = useState(0);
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
  const rafRef = useRef<number | null>(null);

  const clearAnimHandles = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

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
    setGlobeRevealedName('');
    setFireworkStep('');
    setSleighFlyProgress(0);
    setGachaDropped(false);
  }, [participants, engine, isDrawing]);

  // Listen to browser fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      clearAnimHandles();
    };
  }, []);

  const toggleFullscreen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (!document.fullscreenElement && stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  // Run engine-specific animation whenever drawRequestId increments
  useEffect(() => {
    if (!isDrawing || !primaryWinner || drawRequestId === 0) return;
    clearAnimHandles();
    setPhase('running');

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    const finishDraw = () => {
      setPhase('climax');
      if (sfxEnabled) xmasAudio.playWinnerFanfare();
      schedule(() => {
        onAnimationFinished(pendingWinners);
      }, 420);
    };

    // 1. SLOT MACHINE
    if (engine === 'slot') {
      setLeverPulled(true);
      schedule(() => setLeverPulled(false), 550);
      const targetIdx = Math.max(
        0,
        participants.findIndex((p) => p.id === primaryWinner.id)
      );
      const totalSteps = 28;
      let elapsed = 0;
      const winSym = Math.floor(Math.random() * SLOT_SYMBOLS.length);

      for (let i = 0; i < totalSteps; i++) {
        const progress = i / (totalSteps - 1);
        const stepDelay = 55 + Math.pow(progress, 2.3) * 230;
        elapsed += stepDelay;
        const stepIdx = i;
        schedule(() => {
          if (stepIdx === totalSteps - 1) {
            setSlotIndex(targetIdx);
            setSlotLeftSym(winSym);
            setSlotRightSym(winSym);
            finishDraw();
          } else {
            setSlotIndex((targetIdx + totalSteps - stepIdx) % Math.max(1, participants.length));
            setSlotLeftSym((winSym + stepIdx) % SLOT_SYMBOLS.length);
            setSlotRightSym((winSym + stepIdx + 2) % SLOT_SYMBOLS.length);
            if (sfxEnabled) xmasAudio.playTick(0.9 + progress * 0.4);
          }
        }, elapsed);
      }
      return clearAnimHandles;
    }

    // 2. WHEEL (SANTA WHEEL & CLASSROOM WHEEL)
    if (engine === 'wheel' || engine === 'class_wheel') {
      const slices = buildDisplaySubset(participants, primaryWinner, 20);
      setWheelSliceList(slices);
      const winIdx = Math.max(
        0,
        slices.findIndex((p) => p.id === primaryWinner.id)
      );
      const sliceDeg = 360 / Math.max(1, slices.length);
      // Pointer is at top (-90deg / 0deg top). Slice `i` center is at `i * sliceDeg + sliceDeg/2` clockwise from top.
      const sliceCenterFromTop = winIdx * sliceDeg + sliceDeg / 2;
      const desiredMod = (360 - sliceCenterFromTop + 360) % 360;
      const jitter = (Math.random() - 0.5) * sliceDeg * 0.45;
      setWheelRotation((prev) => {
        const baseSpins = prev + 360 * 6;
        const currentMod = ((baseSpins % 360) + 360) % 360;
        const delta = (desiredMod - currentMod + 360) % 360;
        return baseSpins + delta + jitter;
      });

      // Audio ticks accelerating then slowing
      for (let t = 0; t < 18; t++) {
        const ratio = t / 17;
        const at = 120 + Math.pow(ratio, 1.9) * 2850;
        schedule(() => {
          if (sfxEnabled) xmasAudio.playTick(1.1 - ratio * 0.35);
        }, at);
      }
      schedule(() => finishDraw(), 3350);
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
      const durationMs = 3100;
      const seeds = racers.map(() => 0.7 + Math.random() * 0.6);
      const phases = racers.map(() => Math.random() * Math.PI * 2);
      let lastTickAt = 0;

      const stepFrame = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        if (sfxEnabled && now - lastTickAt > 210 && t < 0.96) {
          lastTickAt = now;
          xmasAudio.playTick(0.85 + t * 0.5);
        }
        const nextProg = racers.map((_, idx) => {
          const wobble = Math.sin(t * 10 * seeds[idx] + phases[idx]) * 4 * (1 - t * 0.5);
          if (idx === winIdx) {
            // Exciting late surge to 96%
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
          setActiveGridIdx(winIdx);
          finishDraw();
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
      // Shuffle elimination order
      const elimOrder = [...losers].sort(() => Math.random() - 0.5);
      const stepMs = Math.max(180, Math.min(340, Math.floor(2600 / Math.max(1, elimOrder.length))));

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
        setActiveGridIdx(winIdx);
        finishDraw();
      }, (elimOrder.length + 1) * stepMs + 280);
      return clearAnimHandles;
    }

    // 5. SNOWGLOBE & 3D GIFT BOX & GACHA & SANTA LETTER & FIREWORKS
    if (engine === 'snowglobe') {
      setGlobeShaking(true);
      setGlobeRevealedName('');
      for (let i = 0; i < 8; i++) {
        schedule(() => {
          if (sfxEnabled) xmasAudio.playTick(1.2 - i * 0.05);
        }, i * 240);
      }
      schedule(() => {
        setGlobeShaking(false);
        setGlobeRevealedName(primaryWinner.displayLabel);
        finishDraw();
      }, 2200);
      return clearAnimHandles;
    }

    if (engine === 'box3d') {
      setGlobeShaking(true);
      setGlobeRevealedName('');
      for (let i = 0; i < 9; i++) {
        schedule(() => {
          if (sfxEnabled) xmasAudio.playTick(0.85 + i * 0.07);
        }, i * 210);
      }
      schedule(() => {
        setGlobeShaking(false);
        setGlobeRevealedName(primaryWinner.displayLabel);
        finishDraw();
      }, 2150);
      return clearAnimHandles;
    }

    if (engine === 'gacha') {
      setGachaDropped(false);
      setGachaCrankDeg((prev) => prev + 720);
      for (let i = 0; i < 7; i++) {
        schedule(() => {
          if (sfxEnabled) xmasAudio.playTick(0.9 + (i % 3) * 0.15);
        }, i * 230);
      }
      schedule(() => {
        setGachaDropped(true);
        if (sfxEnabled) xmasAudio.playPop();
      }, 1750);
      schedule(() => {
        setGlobeRevealedName(primaryWinner.displayLabel);
        finishDraw();
      }, 2400);
      return clearAnimHandles;
    }

    if (engine === 'letter') {
      setSleighFlyProgress(0);
      setGlobeRevealedName('');
      const start = performance.now();
      const flyMs = 1900;
      const tickFly = (now: number) => {
        const p = Math.min(1, (now - start) / flyMs);
        setSleighFlyProgress(p);
        if (p < 1) {
          rafRef.current = window.requestAnimationFrame(tickFly);
        } else {
          if (sfxEnabled) xmasAudio.playBellChime();
          setGlobeRevealedName(primaryWinner.displayLabel);
          schedule(() => finishDraw(), 500);
        }
      };
      if (sfxEnabled) xmasAudio.playBellChime();
      rafRef.current = window.requestAnimationFrame(tickFly);
      return clearAnimHandles;
    }

    if (engine === 'fireworks') {
      setGlobeRevealedName('');
      setFireworkStep('3');
      if (sfxEnabled) xmasAudio.playTick(0.9);
      schedule(() => {
        setFireworkStep('2');
        if (sfxEnabled) xmasAudio.playTick(1.05);
      }, 650);
      schedule(() => {
        setFireworkStep('1');
        if (sfxEnabled) xmasAudio.playTick(1.25);
      }, 1300);
      schedule(() => {
        setFireworkStep('BOOM');
        setGlobeRevealedName(primaryWinner.displayLabel);
        finishDraw();
      }, 1950);
      return clearAnimHandles;
    }

    // 6. HIGHLIGHT SPOTLIGHT GRID ENGINES: gifts, tree, stockings, bells, lanterns, angpao, cards
    const maxItems = engine === 'tree' || engine === 'lanterns' ? 10 : 12;
    const items = buildDisplaySubset(participants, primaryWinner, maxItems);
    setGridDisplayList(items);
    const winIdx = Math.max(
      0,
      items.findIndex((p) => p.id === primaryWinner.id)
    );
    const totalHops = 22;
    let elapsed = 0;
    for (let h = 0; h < totalHops; h++) {
      const ratio = h / (totalHops - 1);
      const delay = 65 + Math.pow(ratio, 2.2) * 240;
      elapsed += delay;
      const hop = h;
      schedule(() => {
        if (hop === totalHops - 1) {
          setActiveGridIdx(winIdx);
          finishDraw();
        } else {
          const idx = (winIdx + totalHops - hop) % Math.max(1, items.length);
          setActiveGridIdx(idx);
          if (sfxEnabled) {
            if (engine === 'bells') xmasAudio.playBellChime();
            else xmasAudio.playTick(0.95 + ratio * 0.35);
          }
        }
      }, elapsed);
    }

    return clearAnimHandles;
  }, [drawRequestId]);

  // Decorative floating particles (memoized for 60fps smoothness)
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

    return Array.from({ length: 24 }).map((_, i) => ({
      id: i,
      left: `${(i * 4.3 + (i % 3) * 2) % 98}%`,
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
    // Classic Ban Hadket Snowy Christmas Night Sky
    return {
      background: 'linear-gradient(180deg, #0b1635 0%, #152b5e 58%, #1e3a75 100%)',
    };
  }, [customTheme, engine]);

  const statusPillText = useMemo(() => {
    const countLabel = `${participants.length} รายชื่อ`;
    const baseTitle = customTheme ? `${customTheme.emoji} ${customTheme.nameTh}` : scene.stageIdleBadge;
    if (isDrawing) {
      if (engine === 'wheel' || engine === 'class_wheel') return 'หมุนไปเลย... ลุ้นผู้โชคดี!';
      if (engine === 'sleigh' || engine === 'duck_race') return 'กำลังแข่งขันเข้าเส้นชัย...';
      if (engine === 'snowman_elim') return 'กำลังลุ้นตุ๊กตาหิมะตัวสุดท้าย...';
      if (engine === 'fireworks') return 'นับถอยหลังสู่ปีใหม่ 2570!';
      return `กำลังสุ่ม... (${countLabel})`;
    }
    return `${baseTitle} · ${countLabel}`;
  }, [participants.length, customTheme, scene.stageIdleBadge, isDrawing, engine]);

  const slotCenterList = useMemo(() => {
    if (participants.length === 0) {
      return ['เพิ่มรายชื่อก่อนเริ่มสุ่ม', 'โรงเรียนบ้านหาดเค็ด', 'Christmas Day'];
    }
    const len = participants.length;
    const prev = participants[(slotIndex - 1 + len) % len]?.displayLabel || '';
    const curr = participants[slotIndex % len]?.displayLabel || '';
    const next = participants[(slotIndex + 1) % len]?.displayLabel || '';
    return [prev, curr, next];
  }, [participants, slotIndex]);

  const wheelPalette = engine === 'class_wheel' ? CLASS_WHEEL_COLORS : SANTA_WHEEL_COLORS;

  return (
    <div
      ref={stageRef}
      data-testid="randomizer-stage-canvas"
      onClick={() => {
        if (!isDrawing && !revealedWinners && participants.length > 0) {
          onRequestDraw();
        }
      }}
      style={stageBgStyle}
      className={`relative w-full overflow-hidden select-none border border-white/15 shadow-2xl transition-all cursor-pointer ${
        isFullscreen
          ? 'fixed inset-0 z-[120] rounded-none h-screen flex flex-col justify-center'
          : 'rounded-[26px] min-h-[450px] sm:min-h-[490px] flex flex-col justify-between pb-14'
      }`}
    >
      {/* Inline Keyframes for gentle drifting snow/particles */}
      <style>{`
        @keyframes xmasFloatDown {
          0% { transform: translateY(-12%) translateX(0px) rotate(0deg); opacity: 0; }
          15% { opacity: 0.85; }
          85% { opacity: 0.75; }
          100% { transform: translateY(115%) translateX(18px) rotate(180deg); opacity: 0; }
        }
        @keyframes xmasCandyStripe {
          0% { background-position: 0 0; }
          100% { background-position: 40px 0; }
        }
        @keyframes xmasShake {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          20% { transform: translate(-6px, -4px) rotate(-4deg); }
          40% { transform: translate(6px, 3px) rotate(4deg); }
          60% { transform: translate(-5px, 2px) rotate(-3deg); }
          80% { transform: translate(5px, -3px) rotate(3deg); }
        }
      `}</style>

      {/* Ambient Moon & Stars */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-6 right-10 w-16 h-16 rounded-full bg-amber-100/90 blur-[1px] shadow-[0_0_45px_rgba(254,243,199,0.55)] opacity-80" />
        {particles.map((pt) => (
          <span
            key={pt.id}
            style={{
              left: pt.left,
              animation: `xmasFloatDown ${pt.duration} linear ${pt.delay} infinite`,
            }}
            className={`absolute -top-6 text-white/75 ${pt.size}`}
          >
            {pt.symbol}
          </span>
        ))}
        {/* Snowy Hills Silhouette at bottom */}
        <svg
          viewBox="0 0 1200 140"
          preserveAspectRatio="none"
          className="absolute bottom-0 inset-x-0 w-full h-16 sm:h-20 opacity-25"
        >
          <path
            d="M0,90 Q180,30 380,82 T780,70 T1200,88 L1200,140 L0,140 Z"
            fill="#ffffff"
          />
          <path
            d="M0,112 Q260,65 540,104 T1020,90 T1200,105 L1200,140 L0,140 Z"
            fill="#e0f2fe"
          />
        </svg>
      </div>

      {/* Top School Event Badge + Status Pill */}
      <div className="relative z-10 flex flex-col items-center pt-3 sm:pt-4 px-3 gap-1.5 pointer-events-none">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="px-3.5 py-1 rounded-full bg-slate-950/75 border border-white/20 backdrop-blur-md text-white text-xs sm:text-sm font-black shadow-lg">
            {statusPillText}
          </span>
          {activeSampleGroupLabel && (
            <span className="px-2.5 py-1 rounded-full bg-amber-400/95 text-slate-950 text-[11px] font-black shadow">
              กลุ่มตัวอย่าง: {activeSampleGroupLabel}
            </span>
          )}
        </div>
        <div className="text-[11px] font-bold text-amber-200/90 drop-shadow">
          {eventBannerTh || `🎄 Christmas Day · ${schoolName}`}
        </div>
      </div>

      {/* ================= STAGE CENTER VISUAL ENGINES ================= */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-3">
        {participants.length === 0 ? (
          <div className="text-center bg-slate-950/65 backdrop-blur-md border border-white/15 rounded-3xl px-8 py-7 max-w-md">
            <div className="text-4xl mb-2">🎄</div>
            <div className="text-white font-black text-base">ยังไม่มีรายชื่อในกล่องสุ่ม</div>
            <p className="text-slate-300 text-xs mt-1">
              กดเลือกนักเรียนจากฐานข้อมูลโรงเรียนบ้านหาดเค็ด หรือพิมพ์รายชื่อด้านขวาเพื่อเริ่มสุ่มได้ทันที
            </p>
          </div>
        ) : engine === 'slot' ? (
          /* ---------- 1. CHRISTMAS SLOT MACHINE ---------- */
          <div className="relative flex items-center justify-center w-full max-w-[600px]">
            {/* Candy-Cane Border Frame */}
            <div
              className="relative w-full rounded-[28px] p-2.5 sm:p-3 shadow-[0_24px_60px_rgba(0,0,0,0.65)] border-4 border-amber-300/90"
              style={{
                background:
                  'repeating-linear-gradient(135deg, #dc2626 0px, #dc2626 14px, #ffffff 14px, #ffffff 28px)',
              }}
            >
              <div className="rounded-[20px] bg-gradient-to-b from-[#991b1b] via-[#7f1d1d] to-[#450a0a] p-3 sm:p-4 border-2 border-amber-400/70">
                {/* Slot Header Plaque */}
                <div className="flex items-center justify-between bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-900 border-2 border-amber-300/80 rounded-2xl px-4 py-2 mb-3 shadow-inner">
                  <span className="text-xl sm:text-2xl">🔔</span>
                  <span className="text-amber-200 font-black text-base sm:text-xl tracking-wide drop-shadow">
                    {customTheme ? customTheme.nameTh : 'สล็อตคริสต์มาสบ้านหาดเค็ด'}
                  </span>
                  <span className="text-xl sm:text-2xl">🔔</span>
                </div>

                {/* 3 Reels Container */}
                <div className="grid grid-cols-12 gap-2 sm:gap-3 items-stretch">
                  {/* Left Holiday Reel */}
                  <div className="col-span-3 rounded-2xl bg-gradient-to-b from-amber-50 via-white to-amber-100 border-2 border-amber-500/80 flex flex-col items-center justify-around py-2 shadow-inner">
                    <span className="text-xl sm:text-2xl opacity-45">
                      {SLOT_SYMBOLS[(slotLeftSym + 7) % SLOT_SYMBOLS.length]}
                    </span>
                    <span className="text-3xl sm:text-4xl scale-110 drop-shadow">
                      {SLOT_SYMBOLS[slotLeftSym]}
                    </span>
                    <span className="text-xl sm:text-2xl opacity-45">
                      {SLOT_SYMBOLS[(slotLeftSym + 1) % SLOT_SYMBOLS.length]}
                    </span>
                  </div>

                  {/* Center Student Name Reel */}
                  <div className="col-span-6 relative rounded-2xl bg-gradient-to-b from-amber-100/90 via-white to-amber-100/90 border-2 border-amber-500 flex flex-col justify-between py-2 px-2 overflow-hidden shadow-inner min-h-[126px] sm:min-h-[148px]">
                    <div className="text-center text-xs sm:text-sm font-bold text-emerald-900/50 truncate px-2">
                      {slotCenterList[0]}
                    </div>
                    <div className="relative my-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-200/80 via-yellow-100 to-amber-200/80 border-2 border-amber-500 shadow-sm flex items-center justify-center">
                      <span className="absolute -left-1 text-amber-600 text-xs font-black">▶</span>
                      <span className="text-center text-sm sm:text-lg font-black text-slate-900 truncate px-2">
                        {slotCenterList[1]}
                      </span>
                      <span className="absolute -right-1 text-amber-600 text-xs font-black">◀</span>
                    </div>
                    <div className="text-center text-xs sm:text-sm font-bold text-rose-900/50 truncate px-2">
                      {slotCenterList[2]}
                    </div>
                  </div>

                  {/* Right Holiday Reel */}
                  <div className="col-span-3 rounded-2xl bg-gradient-to-b from-amber-50 via-white to-amber-100 border-2 border-amber-500/80 flex flex-col items-center justify-around py-2 shadow-inner">
                    <span className="text-xl sm:text-2xl opacity-45">
                      {SLOT_SYMBOLS[(slotRightSym + 7) % SLOT_SYMBOLS.length]}
                    </span>
                    <span className="text-3xl sm:text-4xl scale-110 drop-shadow">
                      {SLOT_SYMBOLS[slotRightSym]}
                    </span>
                    <span className="text-xl sm:text-2xl opacity-45">
                      {SLOT_SYMBOLS[(slotRightSym + 1) % SLOT_SYMBOLS.length]}
                    </span>
                  </div>
                </div>

                {/* Bottom Festive Plaque */}
                <div className="mt-3 text-center">
                  <span className="inline-block px-4 py-1 rounded-full bg-amber-300/95 text-red-950 font-black text-[11px] sm:text-xs shadow">
                    🎄 สุขสันต์วันคริสต์มาส · {schoolName} 🎄
                  </span>
                </div>
              </div>
            </div>

            {/* Candy-Cane Pull Lever */}
            <div className="hidden sm:flex flex-col items-center -ml-1 z-20">
              <div
                className={`w-4 h-24 rounded-full border-2 border-amber-300 shadow-lg transition-transform duration-300 origin-bottom ${
                  leverPulled ? 'scale-y-50 translate-y-6' : 'scale-y-100'
                }`}
                style={{
                  background:
                    'repeating-linear-gradient(45deg, #ef4444 0px, #ef4444 6px, #ffffff 6px, #ffffff 12px)',
                }}
              />
              <div
                className={`w-9 h-9 rounded-full bg-gradient-to-br from-red-400 to-red-700 border-2 border-amber-200 shadow-xl -mt-28 transition-transform duration-300 ${
                  leverPulled ? 'translate-y-16' : 'translate-y-0'
                }`}
              />
            </div>
          </div>
        ) : engine === 'wheel' || engine === 'class_wheel' ? (
          /* ---------- 2. SANTA WHEEL / CLASSROOM COLOR WHEEL ---------- */
          <div className="relative flex items-center justify-center">
            {/* Top Gold Star Pointer */}
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]">
              <span className="text-2xl sm:text-3xl leading-none">⭐</span>
              <div className="w-0 h-0 border-l-[10px] border-r-[10px] border-t-[16px] border-l-transparent border-r-transparent border-t-amber-400 -mt-1" />
            </div>

            {/* Outer Festive Rim */}
            <div
              className="relative p-3 rounded-full shadow-[0_20px_55px_rgba(0,0,0,0.6)] border-4 border-amber-300"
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
                  transition: isDrawing
                    ? 'transform 3.25s cubic-bezier(0.12, 0.86, 0.14, 1)'
                    : 'none',
                }}
                className="w-[260px] h-[260px] sm:w-[320px] sm:h-[320px] rounded-full overflow-hidden bg-slate-900 relative"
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

              {/* Center Hub */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-gradient-to-br from-amber-300 via-yellow-100 to-amber-500 border-4 border-red-700 shadow-lg flex items-center justify-center text-2xl">
                {engine === 'wheel' ? '❄️' : '🎓'}
              </div>
            </div>
          </div>
        ) : engine === 'sleigh' || engine === 'duck_race' ? (
          /* ---------- 3. REINDEER SLEIGH RACE / DUCK RACE ---------- */
          <div className="w-full max-w-[660px] bg-slate-950/50 backdrop-blur-md border border-white/15 rounded-2xl p-3 sm:p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-black text-amber-200 px-1">
              <span>{engine === 'sleigh' ? '🦌 จุดปล่อยตัวรถเลื่อนซานต้า' : '🦆 จุดปล่อยตัวเป็ดน้อย'}</span>
              <span>🏁 เส้นชัย</span>
            </div>
            {gridDisplayList.map((stu, idx) => {
              const prog = raceProgress[idx] ?? 6;
              const isWin = phase === 'climax' && activeGridIdx === idx;
              return (
                <div
                  key={`${stu.id}-${idx}`}
                  className={`relative h-8 sm:h-9 rounded-xl border overflow-hidden flex items-center px-2.5 ${
                    isWin
                      ? 'bg-amber-400/25 border-amber-300 ring-2 ring-amber-300'
                      : engine === 'duck_race'
                      ? 'bg-sky-900/55 border-sky-300/25'
                      : 'bg-slate-900/65 border-white/15'
                  }`}
                >
                  {/* Finish Line Checker */}
                  <div className="absolute right-2 inset-y-0 w-2 bg-[repeating-linear-gradient(180deg,#fff_0px,#fff_5px,#000_5px,#000_10px)] opacity-75" />
                  <span className="relative z-10 text-[11px] sm:text-xs font-extrabold text-white drop-shadow truncate max-w-[160px]">
                    {idx + 1}. {shortLabel(stu.displayLabel, 18)}
                  </span>
                  <div
                    style={{ left: `${prog}%` }}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 text-lg sm:text-xl transition-[left] duration-75 drop-shadow"
                  >
                    {engine === 'sleigh' ? '🛷🦌' : '🦆'}
                  </div>
                </div>
              );
            })}
          </div>
        ) : engine === 'snowglobe' ? (
          /* ---------- 4. SNOW GLOBE ---------- */
          <div className="flex flex-col items-center">
            <div
              style={globeShaking ? { animation: 'xmasShake 0.25s ease-in-out infinite' } : undefined}
              className="relative w-56 h-56 sm:w-64 sm:h-64 rounded-full border-4 border-sky-200/70 bg-gradient-to-b from-sky-900/70 via-blue-900/75 to-white/20 shadow-[inset_0_0_45px_rgba(255,255,255,0.45),0_20px_50px_rgba(0,0,0,0.5)] flex flex-col items-center justify-center overflow-hidden"
            >
              <div className="text-6xl sm:text-7xl drop-shadow-lg">⛄</div>
              <div className="mt-2 px-4 py-1.5 rounded-xl bg-amber-100 border-2 border-amber-600 text-slate-900 font-black text-xs sm:text-sm max-w-[85%] truncate shadow">
                {globeShaking ? '❄️ กำลังเขย่า... ❄️' : globeRevealedName || '? ใครจะเป็นผู้โชคดี ?'}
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
          <div className="flex flex-col items-center justify-center gap-3">
            {globeRevealedName && !globeShaking && (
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
              {/* Lid */}
              <div
                className={`w-48 sm:w-56 h-11 rounded-xl bg-gradient-to-r from-red-500 via-red-600 to-rose-700 border-2 border-amber-300 shadow-lg flex items-center justify-center transition-transform duration-500 ${
                  globeRevealedName && !globeShaking ? '-translate-y-7 -rotate-12' : ''
                }`}
              >
                <span className="text-3xl -mt-7">🎀</span>
              </div>
              {/* Box Body */}
              <div className="relative w-44 sm:w-48 h-32 rounded-b-2xl bg-gradient-to-b from-red-600 to-red-900 border-2 border-amber-300/80 shadow-[0_20px_40px_rgba(0,0,0,0.6)] flex items-center justify-center overflow-hidden">
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-8 bg-amber-300/90" />
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-6 bg-amber-300/90" />
                <span className="relative z-10 px-4 py-1.5 rounded-full bg-emerald-600 border-2 border-amber-200 text-white font-black text-xs sm:text-sm shadow-lg">
                  {globeShaking ? 'กำลังจับสลาก...' : 'จับสลาก 3D'}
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
                top: `${16 - Math.sin(sleighFlyProgress * Math.PI) * 10}%`,
              }}
              className="absolute -translate-x-1/2 text-3xl sm:text-5xl drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)] transition-all duration-75"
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
              className="mt-16 px-7 py-5 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-100 border-4 border-red-600 shadow-2xl text-center max-w-sm"
            >
              <div className="text-3xl mb-1">{globeRevealedName ? '💌✨' : '✉️'}</div>
              <div className="text-xs font-bold text-red-700">จดหมายด่วนพิเศษจากซานต้า</div>
              <div className="text-base sm:text-xl font-black text-slate-900 mt-1">
                {globeRevealedName || 'แตะเพื่อเรียกซานต้ามาส่งจดหมาย'}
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
                className="text-7xl sm:text-8xl font-black text-amber-300 drop-shadow-[0_0_30px_rgba(251,191,36,0.9)]"
              >
                {fireworkStep}
              </motion.div>
            ) : fireworkStep === 'BOOM' && globeRevealedName ? (
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="space-y-2"
              >
                <div className="text-5xl sm:text-6xl animate-bounce">🎆✨🎇</div>
                <div className="px-6 py-3 rounded-2xl bg-amber-400/20 border-2 border-amber-300 text-amber-200 font-black text-2xl sm:text-4xl drop-shadow-[0_0_24px_rgba(251,191,36,0.9)]">
                  {globeRevealedName}
                </div>
              </motion.div>
            ) : (
              <div className="space-y-2">
                <div className="text-6xl">🎆</div>
                <div className="text-xl sm:text-2xl font-black text-amber-200 drop-shadow">
                  สวัสดีปีใหม่ 2570 · {schoolName}
                </div>
                <div className="text-xs text-purple-200">
                  กดเริ่มเพื่อร่วมกันนับถอยหลัง 3 - 2 - 1 จุดพลุเฉลิมฉลอง!
                </div>
              </div>
            )}
          </div>
        ) : engine === 'gacha' ? (
          /* ---------- 8. BAN HADKET GACHA CAPSULE MACHINE ---------- */
          <div className="flex flex-col items-center">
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
                  transition: 'transform 1.7s cubic-bezier(0.25, 0.9, 0.3, 1)',
                }}
                className="w-16 h-16 rounded-full bg-amber-300 border-4 border-white shadow-lg flex items-center justify-center"
              >
                <div className="w-11 h-3 rounded-full bg-rose-600" />
              </div>
            </div>
            {globeRevealedName && (
              <div className="mt-2 px-4 py-1 rounded-full bg-amber-300 text-slate-950 font-black text-sm shadow">
                🎉 {globeRevealedName}
              </div>
            )}
          </div>
        ) : (
          /* ---------- 9. SPOTLIGHT / GRID SCENES (gifts, tree, stockings, bells, snowman_elim, lanterns, angpao, cards) ---------- */
          <div className="w-full max-w-[680px]">
            {engine === 'gifts' && (
              <div className="text-center text-2xl sm:text-3xl mb-2 animate-pulse">
                🛷🎅✨ โปรยละอองดาวแห่งความสุข ✨
              </div>
            )}
            <div
              className={`grid gap-2 sm:gap-2.5 ${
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
                    className={`relative rounded-2xl p-2 sm:p-2.5 text-center border transition-all duration-150 ${
                      isElim
                        ? 'opacity-25 scale-90 bg-slate-900/40 border-white/10'
                        : isLit
                        ? 'scale-105 bg-gradient-to-br from-amber-300 via-yellow-200 to-amber-400 text-slate-950 border-white shadow-[0_0_28px_rgba(251,191,36,0.9)] z-10'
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
                      className={`text-2xl sm:text-3xl leading-none mb-1 ${
                        isLit && engine === 'bells' ? 'animate-bounce' : ''
                      }`}
                    >
                      {itemIcon}
                    </div>
                    <div className="text-[10.5px] sm:text-xs font-extrabold truncate">
                      {engine === 'cards' && !isLit && isDrawing
                        ? `การ์ด #${idx + 1}`
                        : shortLabel(stu.displayLabel, 14)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Stage Controls: Music Toggle (left) & Fullscreen Toggle (right) */}
      <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between pointer-events-none">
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

        <span className="hidden sm:inline-block px-3 py-1 rounded-full bg-black/40 text-white/75 text-[10.5px] font-bold backdrop-blur-xs">
          แตะที่เวที หรือกด Spacebar เพื่อเริ่มสุ่ม
        </span>

        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label="เต็มจอ"
          title={isFullscreen ? 'ออกจากเต็มจอ' : 'ขยายเต็มจอ (สำหรับขึ้นโปรเจกเตอร์)'}
          className="pointer-events-auto w-9 h-9 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/25 text-white flex items-center justify-center backdrop-blur-md transition cursor-pointer shadow-lg"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* ================= WINNER CELEBRATION MODAL OVERLAY ================= */}
      <AnimatePresence>
        {revealedWinners && revealedWinners.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            data-testid="randomizer-winner-modal"
            className="absolute inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.78, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="relative w-full max-w-md rounded-[28px] overflow-hidden bg-white dark:bg-slate-900 shadow-[0_30px_80px_rgba(0,0,0,0.7)] border-2 border-amber-300"
            >
              {/* Candy-Cane Festive Top Strip */}
              <div
                className="h-3.5 w-full"
                style={{
                  background:
                    'repeating-linear-gradient(135deg, #dc2626 0px, #dc2626 12px, #ffffff 12px, #ffffff 24px, #16a34a 24px, #16a34a 36px)',
                }}
              />

              <button
                type="button"
                onClick={onCloseWinnerModal}
                aria-label="ปิดหน้าต่างผู้โชคดี"
                className="absolute top-5 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="p-6 text-center space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-black">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{customTheme ? `${customTheme.emoji} ${customTheme.nameTh}` : scene.winnerHeadingTh}</span>
                </div>

                {prizeLabel?.trim() && (
                  <div className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black ml-1">
                    🎁 รางวัล: {prizeLabel.trim()}
                  </div>
                )}

                {revealedWinners.length === 1 ? (
                  <div className="flex flex-col items-center gap-2.5 py-1">
                    {revealedWinners[0].photoUrl ? (
                      <img
                        src={revealedWinners[0].photoUrl}
                        alt={revealedWinners[0].name}
                        className="w-24 h-24 rounded-3xl object-cover border-4 border-amber-400 shadow-lg"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-rose-500 via-red-500 to-amber-500 text-white flex items-center justify-center text-4xl shadow-lg border-4 border-amber-200">
                        🎁
                      </div>
                    )}
                    <h3
                      data-testid="randomizer-winner-name"
                      className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white leading-tight px-2"
                    >
                      {revealedWinners[0].name}
                    </h3>
                    {(revealedWinners[0].gradeLevel || revealedWinners[0].studentNumber) && (
                      <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                        {revealedWinners[0].gradeLevel && (
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800">
                            ชั้น {revealedWinners[0].gradeLevel}
                          </span>
                        )}
                        {revealedWinners[0].studentNumber ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200">
                            เลขที่ {revealedWinners[0].studentNumber}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto px-1">
                    {revealedWinners.map((w, i) => (
                      <div
                        key={`${w.id}-${i}`}
                        className="flex items-center gap-3 p-2.5 rounded-2xl bg-amber-50/90 dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-left"
                      >
                        <span className="w-7 h-7 rounded-full bg-rose-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        {w.photoUrl ? (
                          <img
                            src={w.photoUrl}
                            alt={w.name}
                            className="w-10 h-10 rounded-xl object-cover border border-amber-300 shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="font-black text-sm text-slate-900 dark:text-white truncate">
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

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    data-testid="winner-remove-and-spin-btn"
                    onClick={onRemoveAndDrawAgain}
                    className="flex-1 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:brightness-110 text-white font-black text-xs shadow-md cursor-pointer"
                  >
                    ✂️ คัดออกแล้วสุ่มต่อ
                  </button>
                  <button
                    type="button"
                    data-testid="winner-keep-and-spin-btn"
                    onClick={onKeepAndDrawAgain}
                    className="flex-1 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-black text-xs shadow-md cursor-pointer"
                  >
                    🔁 คงชื่อไว้แล้วสุ่มต่อ
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="winner-close-btn"
                  onClick={onCloseWinnerModal}
                  className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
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
