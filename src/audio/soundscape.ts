import type { AudioEvent, RoomTemplate } from '../core/types.ts';

type BiomeTone = RoomTemplate['biomeTone'];

/**
 * Dynamic 124 BPM Electronic-Orchestral Citadel Soundtrack & Combat SFX:
 *   - Title / Shrine / Paused: Serene analog pad chords
 *   - Active Exploration & Combat: Driving bassline, percussion & melodic arps
 */

const WORLD_SCALES: Record<BiomeTone, number[]> = {
  sunset: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77],
  sanctum: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66],
  twilight: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0],
  throne: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99],
};

const WORLD_PAD_CHORDS: Record<BiomeTone, number[][]> = {
  sunset: [
    [146.83, 220.0, 293.66, 369.99],
    [123.47, 185.0, 246.94, 329.63],
    [196.0, 246.94, 293.66, 369.99],
    [164.81, 220.0, 277.18, 329.63],
  ],
  sanctum: [
    [174.61, 220.0, 261.63, 329.63],
    [146.83, 220.0, 261.63, 349.23],
    [196.0, 233.08, 293.66, 349.23],
    [130.81, 196.0, 261.63, 329.63],
  ],
  twilight: [
    [123.47, 185.0, 246.94, 293.66],
    [146.83, 220.0, 277.18, 369.99],
    [164.81, 246.94, 293.66, 369.99],
    [185.0, 220.0, 277.18, 329.63],
  ],
  throne: [
    [110.0, 164.81, 220.0, 261.63],
    [130.81, 196.0, 261.63, 329.63],
    [146.83, 220.0, 293.66, 349.23],
    [123.47, 185.0, 246.94, 329.63],
  ],
};

const ARP_PATTERN = [0, 2, 4, 5, 7, 5, 4, 2];
const BASS_STEPS = new Set([0, 2, 3, 6, 8, 10, 12, 14]);
const STEP_MS = 121;

export class AmbientSoundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private worldId: BiomeTone = 'sunset';
  private stepTimer: number | null = null;
  private stepIndex = 0;
  private chordIndex = 0;
  private flowLevel = 0.45;
  private overdrive = false;
  private playing = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this.buildPinkishNoise(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildPinkishNoise(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 1.2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.82 + white * 0.18;
      data[i] = last * 2.4;
    }
    return buf;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.stepTimer === null) {
      this.stepIndex = 0;
      this.playAmbientChord();
      this.stepTimer = window.setInterval(() => this.onSequencerStep(), STEP_MS);
    }
  }

  setBiome(tone: BiomeTone): void {
    this.worldId = tone;
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  setFlow(flow: number, overdrive = false): void {
    this.flowLevel = Math.max(0, Math.min(1, flow));
    this.overdrive = overdrive;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private onSequencerStep(): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const stepInBar = this.stepIndex % 16;
    const stepInTwoBars = this.stepIndex % 32;

    // Layer 1: Lush analog chord pad every 2 bars (~3.87s)
    if (stepInTwoBars === 0) {
      this.chordIndex = (this.chordIndex + 1) % 4;
      this.playAmbientChord();
    }

    if (!this.playing) {
      // Serene sparse chime shimmer on Title / Pause screens
      if (stepInBar === 0 || stepInBar === 8) {
        const scale = WORLD_SCALES[this.worldId];
        const freq = scale[ARP_PATTERN[(this.stepIndex >> 3) % ARP_PATTERN.length] % scale.length];
        this.playBellTone(freq, 0.018, 0.9);
      }
      this.stepIndex++;
      return;
    }

    const chords = WORLD_PAD_CHORDS[this.worldId];
    const chord = chords[this.chordIndex % chords.length];
    const scale = WORLD_SCALES[this.worldId];

    // Layer 2: Driving warm synth bassline (octave below pad root, alternating 5th on upbeat)
    if (BASS_STEPS.has(stepInBar)) {
      const root = chord[0] * 0.5;
      const bassFreq = stepInBar === 6 || stepInBar === 14 ? root * 1.5 : root;
      const accent = stepInBar % 4 === 0 ? 1.0 : 0.72;
      this.playSynthBass(bassFreq, (0.095 + this.flowLevel * 0.04) * accent, 0.14);
    }

    // Layer 3: Punchy 124 BPM rhythmic drums (Kick + Snare + Crisp Hi-Hats)
    if (stepInBar % 4 === 0) {
      this.playKick(this.overdrive ? 0.20 : 0.15 + this.flowLevel * 0.04);
    }
    if ((stepInBar === 4 || stepInBar === 12) && (this.flowLevel > 0.22 || this.overdrive)) {
      this.playSnare(this.overdrive ? 0.11 : 0.065 + this.flowLevel * 0.035);
    }
    if (stepInBar % 2 === 1 || (this.overdrive && stepInBar % 2 === 0)) {
      const hatGain = stepInBar % 4 === 2 ? 0.048 : 0.028;
      this.playHiHat(hatGain * (0.65 + this.flowLevel * 0.55), stepInBar % 4 === 2 ? 0.055 : 0.028);
    }

    // Layer 4: Sparkling 8th-note melodic arpeggiator
    if (stepInBar % 2 === 0 && (this.flowLevel > 0.18 || this.overdrive)) {
      const arpIdx = ARP_PATTERN[(this.stepIndex >> 1) % ARP_PATTERN.length];
      const freq = scale[arpIdx % scale.length];
      this.playBellTone(freq, 0.026 + this.flowLevel * 0.03, 0.34);

      // Layer 5: Celestial octave shimmer in Solar Overdrive
      if (this.overdrive && stepInBar % 4 === 2) {
        this.playBellTone(freq * 2, 0.026, 0.52);
      }
    }

    this.stepIndex++;
  }

  private playAmbientChord(): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const chords = WORLD_PAD_CHORDS[this.worldId];
    const chord = chords[this.chordIndex % chords.length];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600 + this.flowLevel * 820 + (this.overdrive ? 520 : 0);
    filter.connect(this.master);

    for (let i = 0; i < chord.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(chord[i], now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.042 / (1 + i * 0.24), now + 0.85);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + 4.2);
    }

    // Expressive soaring melodic lead during elevated Flow or Solar Overdrive
    if (this.playing && (this.flowLevel > 0.42 || this.overdrive)) {
      const scale = WORLD_SCALES[this.worldId];
      const leadFreq = scale[(this.chordIndex * 2 + 4) % scale.length];
      const nextFreq = scale[(this.chordIndex * 2 + 6) % scale.length];
      const lead = this.ctx.createOscillator();
      const lGain = this.ctx.createGain();
      lead.type = 'triangle';
      lead.frequency.setValueAtTime(leadFreq, now + 0.24);
      lead.frequency.exponentialRampToValueAtTime(nextFreq, now + 1.9);
      lGain.gain.setValueAtTime(0.0001, now + 0.24);
      lGain.gain.linearRampToValueAtTime(0.048 * Math.max(0.6, this.flowLevel), now + 0.75);
      lGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
      lead.connect(lGain);
      lGain.connect(filter);
      lead.start(now + 0.24);
      lead.stop(now + 3.5);
    }
  }

  private playSynthBass(freq: number, peakGain: number, duration: number): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    const cutoff = 320 + this.flowLevel * 580 + (this.overdrive ? 420 : 0);
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(125, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playKick(peakGain: number): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(138, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playSnare(peakGain: number): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1650, now);
    hp.Q.value = 1.1;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + 0.12);
  }

  private playHiHat(peakGain: number, duration: number): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.015);
  }

  private playSubThump(freq: number, peakGain: number, duration: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private playBellTone(freq: number, peakGain: number, duration: number, startTime?: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const now = startTime ?? ctx.currentTime;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.linearRampToValueAtTime(peakGain * 0.24, now + 0.012);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.55);

    osc.connect(gain);
    overtone.connect(overGain);
    gain.connect(this.master);
    overGain.connect(this.master);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.05);
    overtone.stop(now + duration + 0.05);
  }

  private playAirWhoosh(freqStart: number, freqEnd: number, gainPeak: number, duration: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || !this.noiseBuf) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.04);
  }

  processEvents(events: AudioEvent[]): void {
    if (events.length === 0) return;
    if (this.muted) {
      events.length = 0;
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      events.length = 0;
      return;
    }

    const scale = WORLD_SCALES[this.worldId];
    const now = ctx.currentTime;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'jump') {
        this.playAirWhoosh(420, 1100, 0.11, 0.15);
        this.playBellTone(scale[3], 0.05, 0.22);
      } else if (ev.type === 'land') {
        this.playAirWhoosh(240, 95, 0.12, 0.10);
      } else if (ev.type === 'dodge') {
        this.playAirWhoosh(560, 2100, 0.22, 0.20);
        this.playBellTone(scale[5], 0.09, 0.28);
      } else if (ev.type === 'slash') {
        const pitch = 1550 + ev.combo * 240;
        this.playAirWhoosh(pitch, 380, 0.22, 0.14);
        this.playBellTone(scale[6 + Math.min(3, ev.combo)], 0.06, 0.16);
      } else if (ev.type === 'hit') {
        this.playSubThump(ev.crit ? 82 : 112, ev.crit ? 0.28 : 0.18, 0.20);
        if (ev.crit) this.playBellTone(scale[8] * 1.25, 0.12, 0.36);
      } else if (ev.type === 'parry') {
        this.playSubThump(105, 0.28, 0.30);
        this.playBellTone(scale[7] * 1.5, 0.16, 0.72, now);
        this.playBellTone(scale[9] * 1.5, 0.14, 0.92, now + 0.03);
      } else if (ev.type === 'hurt') {
        this.playSubThump(72, 0.30, 0.32);
        this.playAirWhoosh(900, 220, 0.22, 0.22);
      } else if (ev.type === 'heal') {
        this.playBellTone(scale[2], 0.12, 0.75, now);
        this.playBellTone(scale[5], 0.12, 0.85, now + 0.06);
        this.playBellTone(scale[7], 0.11, 1.0, now + 0.12);
      } else if (ev.type === 'kill') {
        this.playSubThump(ev.isBoss ? 58 : 82, ev.isBoss ? 0.38 : 0.22, 0.28);
        this.playBellTone(scale[6], 0.13, 0.55, now);
        this.playBellTone(scale[8], 0.12, 0.7, now + 0.05);
        if (ev.isBoss) {
          [0, 2, 4, 6, 8].forEach((idx, n) => {
            this.playBellTone(scale[idx], 0.15, 1.6, now + 0.1 + n * 0.09);
          });
        }
      } else if (ev.type === 'chest' || ev.type === 'shrine') {
        [1, 3, 5, 7].forEach((idx, n) => {
          this.playBellTone(scale[idx], 0.12, 0.95, now + n * 0.06);
        });
      } else if (ev.type === 'bossRoar') {
        this.playSubThump(52, 0.42, 0.65);
        this.playAirWhoosh(320, 880, 0.28, 0.55);
      }
    }
    events.length = 0;
  }

  dispose(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
