import React, { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Gift,
  Palette,
  Printer,
  Shuffle,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  CUSTOM_THEME_PRESET_STARTERS,
  type CustomParticleStyle,
  type CustomRandomizerTheme,
  type RandomizerParticipant,
} from './randomizerTypes';

/* ============================================================================
 * 1. BALANCED CLASSROOM GROUP / TEAM SPLITTER
 * ============================================================================ */
export const ClassroomGroupSplitterPanel: React.FC<{
  participants: RandomizerParticipant[];
  schoolName: string;
}> = ({ participants, schoolName }) => {
  const [splitBy, setSplitBy] = useState<'GROUP_COUNT' | 'PER_GROUP'>('GROUP_COUNT');
  const [targetNum, setTargetNum] = useState(4);
  const [groups, setGroups] = useState<RandomizerParticipant[][]>([]);
  const [copied, setCopied] = useState(false);

  const handleSplit = () => {
    if (participants.length === 0) return;
    const shuffled = [...participants];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const numGroups =
      splitBy === 'GROUP_COUNT'
        ? Math.max(1, Math.min(shuffled.length, targetNum))
        : Math.max(1, Math.ceil(shuffled.length / Math.max(1, targetNum)));

    const buckets: RandomizerParticipant[][] = Array.from({ length: numGroups }, () => []);
    shuffled.forEach((stu, idx) => {
      buckets[idx % numGroups].push(stu);
    });
    setGroups(buckets);
  };

  const handleCopy = async () => {
    const text = groups
      .map(
        (g, idx) =>
          `กลุ่มที่ ${idx + 1} (${g.length} คน):\n` +
          g.map((m, i) => `  ${i + 1}. ${m.displayLabel}`).join('\n')
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback noop
    }
  };

  const GROUP_COLORS = [
    'from-rose-500 to-red-600',
    'from-emerald-500 to-teal-600',
    'from-indigo-500 to-blue-600',
    'from-amber-500 to-orange-600',
    'from-violet-500 to-purple-600',
    'from-cyan-500 to-sky-600',
  ];

  return (
    <div className="rounded-[26px] border border-white/15 bg-slate-900/80 backdrop-blur-md p-5 space-y-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-400" />
            <span>สุ่มแบ่งกลุ่มนักเรียนแบบจำนวนสมดุล · {schoolName}</span>
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            ใช้รายชื่อหรือกลุ่มตัวอย่างที่เลือกอยู่ ({participants.length} คน) กระจายสมาชิกเท่ากันทุกกลุ่ม
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-white/10 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSplitBy('GROUP_COUNT')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                splitBy === 'GROUP_COUNT' ? 'bg-indigo-600 text-white' : 'text-slate-300'
              }`}
            >
              ตามจำนวนกลุ่ม
            </button>
            <button
              type="button"
              onClick={() => setSplitBy('PER_GROUP')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                splitBy === 'PER_GROUP' ? 'bg-indigo-600 text-white' : 'text-slate-300'
              }`}
            >
              ตามคนต่อกลุ่ม
            </button>
          </div>
          <input
            type="number"
            min={1}
            max={Math.max(1, participants.length)}
            value={targetNum}
            onChange={(e) => setTargetNum(Math.max(1, Number(e.target.value) || 1))}
            className="w-16 text-center rounded-xl bg-slate-950 border border-white/20 px-2 py-2 font-black text-sm text-amber-300"
          />
          <button
            type="button"
            data-testid="group-splitter-run-btn"
            disabled={participants.length < 2}
            onClick={handleSplit}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-lg disabled:opacity-40 cursor-pointer"
          >
            <Shuffle className="w-4 h-4" /> สุ่มแบ่งกลุ่ม
          </button>
        </div>
      </div>

      {groups.length > 0 && (
        <>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกผลแบ่งกลุ่ม'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ใบแบ่งกลุ่ม
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {groups.map((members, idx) => (
              <div
                key={idx}
                className="rounded-2xl overflow-hidden border border-white/15 bg-slate-950/75"
              >
                <div
                  className={`px-4 py-2 bg-gradient-to-r ${
                    GROUP_COLORS[idx % GROUP_COLORS.length]
                  } flex items-center justify-between font-black text-sm`}
                >
                  <span>กลุ่มที่ {idx + 1}</span>
                  <span className="text-xs bg-black/25 px-2 py-0.5 rounded-full">
                    {members.length} คน
                  </span>
                </div>
                <ul className="p-3 space-y-1.5 text-xs">
                  {members.map((m, mIdx) => (
                    <li
                      key={m.id}
                      className="flex items-center gap-2 px-2 py-1 rounded-lg bg-white/5"
                    >
                      <span className="w-5 h-5 rounded-full bg-white/10 text-[10px] font-black flex items-center justify-center shrink-0">
                        {mIdx + 1}
                      </span>
                      <span className="font-bold truncate">{m.displayLabel}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

/* ============================================================================
 * 2. BAN HADKET CHRISTMAS / NEW YEAR SECRET GIFT EXCHANGE
 * ============================================================================ */
export const ChristmasGiftExchangePanel: React.FC<{
  participants: RandomizerParticipant[];
  schoolName: string;
}> = ({ participants, schoolName }) => {
  const [theme, setTheme] = useState<'christmas' | 'newyear'>('christmas');
  const [ringChain, setRingChain] = useState(true);
  const [exclusionsText, setExclusionsText] = useState('');
  const [slipGreeting, setSlipGreeting] = useState(
    `สุขสันต์วันคริสต์มาสและสวัสดีปีใหม่ · ${schoolName}`
  );
  const [pairs, setPairs] = useState<
    Array<{ giver: RandomizerParticipant; receiver: RandomizerParticipant }>
  >([]);
  const [revealMode, setRevealMode] = useState<'ONE_BY_ONE' | 'ALL_ORGANIZER'>('ONE_BY_ONE');
  const [revealedSet, setRevealedSet] = useState<Set<number>>(new Set());
  const [errorMsg, setErrorMsg] = useState('');

  const handleGeneratePairs = () => {
    setErrorMsg('');
    if (participants.length < 2) {
      setErrorMsg('ต้องมีรายชื่ออย่างน้อย 2 คนจึงจะจับคู่แลกของขวัญได้');
      return;
    }

    const forbidden = exclusionsText
      .split(/\r?\n/)
      .map((l) => l.split('-').map((x) => x.trim().toLowerCase()))
      .filter((arr) => arr.length === 2 && arr[0] && arr[1]);

    const isForbidden = (a: string, b: string) => {
      const al = a.toLowerCase();
      const bl = b.toLowerCase();
      return forbidden.some(
        ([x, y]) => (al.includes(x) && bl.includes(y)) || (al.includes(y) && bl.includes(x))
      );
    };

    for (let attempt = 0; attempt < 150; attempt++) {
      const shuffled = [...participants];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      if (ringChain) {
        // Single cycle: everyone gives to next person in ring (no mutual 2-person swaps when n >= 3)
        let ok = true;
        const candidate: Array<{ giver: RandomizerParticipant; receiver: RandomizerParticipant }> = [];
        for (let i = 0; i < shuffled.length; i++) {
          const giver = shuffled[i];
          const receiver = shuffled[(i + 1) % shuffled.length];
          if (isForbidden(giver.name, receiver.name)) {
            ok = false;
            break;
          }
          candidate.push({ giver, receiver });
        }
        if (ok) {
          setPairs(candidate);
          setRevealedSet(new Set());
          return;
        }
      } else {
        // Random derangement
        const receivers = [...shuffled];
        for (let i = receivers.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [receivers[i], receivers[j]] = [receivers[j], receivers[i]];
        }
        let ok = true;
        const candidate: Array<{ giver: RandomizerParticipant; receiver: RandomizerParticipant }> = [];
        for (let i = 0; i < shuffled.length; i++) {
          if (
            shuffled[i].id === receivers[i].id ||
            isForbidden(shuffled[i].name, receivers[i].name)
          ) {
            ok = false;
            break;
          }
          candidate.push({ giver: shuffled[i], receiver: receivers[i] });
        }
        if (ok) {
          setPairs(candidate);
          setRevealedSet(new Set());
          return;
        }
      }
    }

    setErrorMsg('ไม่สามารถจัดคู่ตามเงื่อนไขห้ามจับคู่ที่ระบุได้ ลองลดคู่ห้ามลงแล้วกดสุ่มใหม่');
  };

  return (
    <div className="rounded-[26px] border border-white/15 bg-slate-900/80 backdrop-blur-md p-5 space-y-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
            <Gift className="w-5 h-5 text-rose-400" />
            <span>จับคู่แลกของขวัญคริสต์มาส & ปีใหม่ (Secret Santa)</span>
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            จับคู่จากรายชื่อ/กลุ่มตัวอย่างปัจจุบัน ({participants.length} คน) พร้อมเปิดดูทีละคนหรือพิมพ์สลิปผู้จัด
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTheme('christmas')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
              theme === 'christmas' ? 'bg-red-600 text-white' : 'bg-white/10 text-slate-300'
            }`}
          >
            🎄 คริสต์มาส
          </button>
          <button
            type="button"
            onClick={() => setTheme('newyear')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
              theme === 'newyear' ? 'bg-purple-600 text-white' : 'bg-white/10 text-slate-300'
            }`}
          >
            🎆 ปีใหม่ 2570
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="space-y-2">
          <label className="flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={ringChain}
              onChange={(e) => setRingChain(e.target.checked)}
              className="w-4 h-4 accent-rose-500"
            />
            <span>ส่งต่อเป็นวงเดียวกันทั้งหมด (ไม่มีใครแลกกันเองเป็นคู่)</span>
          </label>
          <label className="block space-y-1">
            <span className="font-bold text-slate-300">ข้อความบนสลิปของขวัญ</span>
            <input
              value={slipGreeting}
              onChange={(e) => setSlipGreeting(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white"
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="font-bold text-slate-300">
            ห้ามจับคู่กัน (บรรทัดละคู่ เช่น สมชาย - สมศรี · ไม่บังคับ)
          </span>
          <textarea
            rows={2}
            value={exclusionsText}
            onChange={(e) => setExclusionsText(e.target.value)}
            placeholder="ชื่อ A - ชื่อ B"
            className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white"
          />
        </label>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-950/80 border border-rose-500/60 px-3 py-2 text-xs text-rose-200 font-bold">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="gift-exchange-run-btn"
          onClick={handleGeneratePairs}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-amber-500 hover:brightness-110 text-white font-black text-xs shadow-lg cursor-pointer inline-flex items-center gap-2"
        >
          <Gift className="w-4 h-4" /> จับคู่แลกของขวัญทันที
        </button>

        {pairs.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setRevealMode('ONE_BY_ONE')}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1 ${
                revealMode === 'ONE_BY_ONE' ? 'bg-amber-400 text-slate-950' : 'bg-white/10'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" /> เปิดดูทีละคน
            </button>
            <button
              type="button"
              onClick={() => setRevealMode('ALL_ORGANIZER')}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1 ${
                revealMode === 'ALL_ORGANIZER' ? 'bg-amber-400 text-slate-950' : 'bg-white/10'
              }`}
            >
              <Eye className="w-3.5 h-3.5" /> ดูทั้งหมด (สำหรับผู้จัด)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์สลิป
            </button>
          </div>
        )}
      </div>

      {pairs.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {pairs.map((p, idx) => {
            const isOpen = revealMode === 'ALL_ORGANIZER' || revealedSet.has(idx);
            return (
              <div
                key={idx}
                className={`rounded-2xl p-3.5 border space-y-2 ${
                  theme === 'christmas'
                    ? 'bg-gradient-to-br from-red-950/90 to-emerald-950/90 border-amber-400/50'
                    : 'bg-gradient-to-br from-indigo-950/90 to-purple-950/90 border-amber-300/50'
                }`}
              >
                <div className="text-[10px] font-bold text-amber-300/90 truncate">
                  {theme === 'christmas' ? '🎄' : '🎆'} {slipGreeting}
                </div>
                <div className="text-xs font-black text-white">
                  ผู้ให้: <span className="text-amber-200">{p.giver.displayLabel}</span>
                </div>
                {isOpen ? (
                  <div className="rounded-xl bg-amber-300/20 border border-amber-300/70 px-3 py-2 text-xs font-black text-amber-100">
                    🎁 มอบของขวัญให้ → {p.receiver.displayLabel}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedSet((prev) => {
                        const next = new Set(prev);
                        next.add(idx);
                        return next;
                      })
                    }
                    className="w-full py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-black cursor-pointer"
                  >
                    🔒 แตะเพื่อเปิดดูผู้รับของขวัญ
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. CUSTOM RANDOMIZER MODE BUILDER MODAL (CREATE YOUR OWN THEMES!)
 * ============================================================================ */
export const CustomRandomizerBuilderModal: React.FC<{
  open: boolean;
  onClose: () => void;
  schoolName: string;
  onCreateTheme: (theme: CustomRandomizerTheme) => void;
}> = ({ open, onClose, schoolName, onCreateTheme }) => {
  const [nameTh, setNameTh] = useState('');
  const [eventBannerTh, setEventBannerTh] = useState(`✨ กิจกรรมพิเศษ · ${schoolName}`);
  const [emoji, setEmoji] = useState('🎉');
  const [engine, setEngine] = useState<CustomRandomizerTheme['engine']>('wheel');
  const [gradientFrom, setGradientFrom] = useState('#0ea5e9');
  const [gradientVia, setGradientVia] = useState('#6366f1');
  const [gradientTo, setGradientTo] = useState('#ec4899');
  const [particleStyle, setParticleStyle] = useState<CustomParticleStyle>('confetti');
  const [defaultPrizeLabel, setDefaultPrizeLabel] = useState('');

  if (!open) return null;

  const handleSave = () => {
    const clean = nameTh.trim();
    if (!clean) return;
    onCreateTheme({
      id: `custom-rnd-${Date.now().toString(36)}`,
      nameTh: clean,
      eventBannerTh: eventBannerTh.trim() || `${emoji} ${clean} · ${schoolName}`,
      emoji: emoji.trim() || '✨',
      engine,
      gradientFrom,
      gradientVia,
      gradientTo,
      accentHex: '#fde047',
      particleStyle,
      defaultPrizeLabel: defaultPrizeLabel.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setNameTh('');
    setDefaultPrizeLabel('');
    onClose();
  };

  return (
    <div
      data-testid="custom-randomizer-builder-modal"
      className="fixed inset-0 z-[115] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 via-violet-600 to-pink-600 text-white flex items-center justify-between">
          <div>
            <h3 className="text-base font-black flex items-center gap-2">
              <Palette className="w-5 h-5 text-amber-300" />
              <span>ออกแบบและสร้างตัวสุ่มรายชื่อธีมของฉันเอง</span>
            </h3>
            <p className="text-[11px] text-indigo-100 mt-0.5">
              สร้างโหมดสุ่มสำหรับงานโรงเรียนได้ไม่จำกัด เช่น วันเด็ก กีฬาสี วันสุนทรภู่ ตอบปัญหาวิชาการ
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {/* Starter Templates */}
          <div className="space-y-1.5">
            <span className="font-black text-slate-700 dark:text-slate-200">
              เลือกต้นแบบด่วน (ปรับแก้ต่อได้):
            </span>
            <div className="flex flex-wrap gap-2">
              {CUSTOM_THEME_PRESET_STARTERS.map((st, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setNameTh(st.nameTh);
                    setEventBannerTh(st.eventBannerTh);
                    setEmoji(st.emoji);
                    setEngine(st.engine);
                    setGradientFrom(st.gradientFrom);
                    setGradientVia(st.gradientVia);
                    setGradientTo(st.gradientTo);
                    setParticleStyle(st.particleStyle);
                    setDefaultPrizeLabel(st.defaultPrizeLabel || '');
                  }}
                  className="px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 font-black cursor-pointer hover:bg-indigo-100"
                >
                  {st.emoji} {st.nameTh}
                </button>
              ))}
            </div>
          </div>

          {/* Live Preview Banner */}
          <div
            style={{
              background: `linear-gradient(135deg, ${gradientFrom}, ${gradientVia}, ${gradientTo})`,
            }}
            className="rounded-2xl p-4 text-white text-center shadow-inner border border-white/20"
          >
            <div className="text-3xl mb-1">{emoji || '✨'}</div>
            <div className="font-black text-base">
              {nameTh.trim() || 'ชื่อตัวสุ่มธีมใหม่ของคุณ'}
            </div>
            <div className="text-[11px] text-white/85 mt-0.5">{eventBannerTh}</div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-bold">ชื่อตัวสุ่มใหม่ *</span>
              <input
                data-testid="custom-theme-name-input"
                value={nameTh}
                onChange={(e) => setNameTh(e.target.value)}
                placeholder="เช่น สุ่มรางวัลวันเด็กบ้านหาดเค็ด"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold">ไอคอน Emoji</span>
              <div className="flex gap-1.5 flex-wrap">
                {['🎉', '🎈', '🏆', '🌸', '🎁', '🎓', '🚀', '⭐', '🎄', '🎵'].map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={`w-8 h-8 rounded-lg text-base cursor-pointer border ${
                      emoji === em
                        ? 'bg-indigo-100 border-indigo-500 scale-110'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold">ข้อความแถบชื่อกิจกรรมบนเวที</span>
              <input
                value={eventBannerTh}
                onChange={(e) => setEventBannerTh(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold">กลไกแอนิเมชันการสุ่ม</span>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value as CustomRandomizerTheme['engine'])}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
              >
                <option value="wheel">🎡 วงล้อหมุน (Wheel)</option>
                <option value="slot">🎰 ตู้สล็อต 3 ช่อง (Slot Machine)</option>
                <option value="gacha">🥚 ตู้กาชาปอง (Gacha Machine)</option>
                <option value="box3d">🎁 กล่องสุ่ม 3 มิติ (3D Gift Box)</option>
                <option value="cards">🃏 เปิดการ์ดปริศนา (Flip Cards)</option>
                <option value="duck_race">🦆 แข่งเป็ดน้อย (Race Lanes)</option>
                <option value="lanterns">🏮 โคมลอยขอพร (Sky Lanterns)</option>
                <option value="fireworks">🎆 นับถอยหลังจุดพลุ (Fireworks)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-bold">เอฟเฟกต์ฉากหลัง (Particles)</span>
              <select
                value={particleStyle}
                onChange={(e) => setParticleStyle(e.target.value as CustomParticleStyle)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
              >
                <option value="confetti">🎊 กระดาษสีฉลอง (Confetti)</option>
                <option value="snow">❄️ หิมะโปรย (Snow)</option>
                <option value="stars">✨ ดวงดาวระยิบระยับ (Stars)</option>
                <option value="petals">🌸 กลีบดอกไม้ (Petals)</option>
                <option value="hearts">💖 หัวใจแห่งความสุข (Hearts)</option>
              </select>
            </label>

            <div className="sm:col-span-2 grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="font-bold">สีพื้นหลังเริ่มต้น</span>
                <input
                  type="color"
                  value={gradientFrom}
                  onChange={(e) => setGradientFrom(e.target.value)}
                  className="w-full h-9 rounded-xl cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">สีกลาง</span>
                <input
                  type="color"
                  value={gradientVia}
                  onChange={(e) => setGradientVia(e.target.value)}
                  className="w-full h-9 rounded-xl cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">สีปลายทาง</span>
                <input
                  type="color"
                  value={gradientTo}
                  onChange={(e) => setGradientTo(e.target.value)}
                  className="w-full h-9 rounded-xl cursor-pointer"
                />
              </label>
            </div>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold">ชื่อของรางวัลเริ่มต้น (ไม่บังคับ)</span>
              <input
                value={defaultPrizeLabel}
                onChange={(e) => setDefaultPrizeLabel(e.target.value)}
                placeholder="เช่น ของขวัญพิเศษวันเด็ก"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            data-testid="custom-theme-save-btn"
            disabled={!nameTh.trim()}
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-pink-600 hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md disabled:opacity-40 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" /> บันทึกและเปิดใช้งานตัวสุ่มนี้
          </button>
        </div>
      </div>
    </div>
  );
};
