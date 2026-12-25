/**
 * Zero-dependency Web Audio synthesizer for Ban Hadket Christmas & Classroom Randomizer.
 * Plays music-box Jingle Bells, gentle New Year chime loop, and interactive draw SFX.
 */

type MusicTrack = 'jingle_bells' | 'new_year';

const NOTE_FREQ: Record<string, number> = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
};

// Classic Jingle Bells chorus in music-box register (note, beats)
const JINGLE_BELLS_MELODY: ReadonlyArray<[string | null, number]> = [
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
  ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
  ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
];

// Gentle New Year celebratory chime melody (Auld Lang Syne inspired pentatonic)
const NEW_YEAR_MELODY: ReadonlyArray<[string | null, number]> = [
  ['G4', 1], ['C5', 1.5], ['C5', 0.5], ['C5', 1], ['E5', 1],
  ['D5', 1.5], ['C5', 0.5], ['D5', 1], ['E5', 1],
  ['C5', 1.5], ['C5', 0.5], ['E5', 1], ['G5', 1], ['A5', 3], [null, 1],
  ['A5', 1], ['G5', 1.5], ['E5', 0.5], ['E5', 1], ['C5', 1],
  ['D5', 1.5], ['C5', 0.5], ['D5', 1], ['E5', 1],
  ['C5', 1.5], ['A4', 0.5], ['A4', 1], ['G4', 1], ['C5', 3], [null, 1],
];

class XmasAudioEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private playing = false;
  private currentTrack: MusicTrack = 'jingle_bells';
  private stepIdx = 0;
  private volume = 0.6; // 0..1

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!this.ctx) {
        this.ctx = new Ctx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setVolume(percent: number): void {
    this.volume = Math.max(0, Math.min(1, percent / 100));
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public startMusic(track: MusicTrack = 'jingle_bells'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.playing && this.currentTrack === track) return;
    this.stopMusic();

    this.playing = true;
    this.currentTrack = track;
    this.stepIdx = 0;
    this.scheduleNextNote();
  }

  public stopMusic(): void {
    this.playing = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleNextNote(): void {
    if (!this.playing) return;
    const melody =
      this.currentTrack === 'new_year' ? NEW_YEAR_MELODY : JINGLE_BELLS_MELODY;
    const beatMs = this.currentTrack === 'new_year' ? 340 : 250;
    const [note, beats] = melody[this.stepIdx % melody.length];
    this.stepIdx = (this.stepIdx + 1) % melody.length;

    if (note && NOTE_FREQ[note] && this.volume > 0.01) {
      this.playMusicBoxTone(NOTE_FREQ[note], beats * (beatMs / 1000));
    }

    this.musicTimer = window.setTimeout(() => {
      this.scheduleNextNote();
    }, beats * beatMs);
  }

  private playMusicBoxTone(freq: number, durationSec: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const hGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, now);

      const peak = 0.14 * this.volume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.18, durationSec * 1.15));

      hGain.gain.setValueAtTime(0.0001, now);
      hGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.25), now + 0.01);
      hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      harmonic.connect(hGain);
      hGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      harmonic.start(now);
      const stopAt = now + Math.max(0.22, durationSec * 1.25);
      osc.stop(stopAt);
      harmonic.stop(stopAt);
    } catch {
      // ignore audio scheduling edge cases
    }
  }

  public playTick(pitchFactor = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620 * pitchFactor, now);
      osc.frequency.exponentialRampToValueAtTime(280 * pitchFactor, now + 0.045);

      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch {
      // noop
    }
  }

  public playBellChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      [1046.5, 1318.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        gain.gain.setValueAtTime(0.09, now + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.38);
      });
    } catch {
      // noop
    }
  }

  public playPop(): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // noop
    }
  }

  public playSuspenseBeat(progress01 = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const baseFreq = 110 + progress01 * 120;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.13);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // noop
    }
  }

  public playWinnerFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
        const t0 = now + i * 0.075;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (i === notes.length - 1 ? 0.75 : 0.32));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.8);
      });
    } catch {
      // noop
    }
  }
}

export const xmasAudio = new XmasAudioEngine();
