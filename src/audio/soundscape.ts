import type { AudioEvent, WorldId } from '../core/types.ts';

/**
 * 4-Layer Dynamic Cinematic Synth Orchestra inspired by Journey & Alto's Odyssey:
 *   Layer 1: Lush warm analog pad chords + deep sub-bass foundation
 *   Layer 2: Soft plucked harp / kalimba rhythmic arpeggio
 *   Layer 3 (Flow > 0.45): Expressive soaring lead cello/flute melody
 *   Layer 4 (Solar Overdrive): Shimmering octave celestial bells + gentle pulse
 */

const WORLD_SCALES: Record<WorldId, number[]> = {
  dunes: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77],
  sanctum: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66],
  observatory: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0],
};

const WORLD_PAD_CHORDS: Record<WorldId, number[][]> = {
  dunes: [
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
  observatory: [
    [123.47, 185.0, 246.94, 293.66],
    [146.83, 220.0, 277.18, 369.99],
    [164.81, 246.94, 293.66, 369.99],
    [185.0, 220.0, 277.18, 329.63],
  ],
};

const ARP_PATTERN = [0, 2, 4, 5, 4, 2, 3, 6];

export class AmbientSoundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private worldId: WorldId = 'dunes';
  private padTimer: number | null = null;
  private arpTimer: number | null = null;
  private chordStep = 0;
  private arpStep = 0;
  private flowLevel = 0.2;
  private overdrive = false;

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
      this.master.gain.value = 0.38;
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
      last = last * 0.86 + white * 0.14;
      data[i] = last * 2.2;
    }
    return buf;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.padTimer === null) {
      this.playAmbientChord();
      this.padTimer = window.setInterval(() => this.playAmbientChord(), 4000);
      this.arpTimer = window.setInterval(() => this.playHarpPulse(), 500);
    }
  }

  setWorld(worldId: WorldId): void {
    this.worldId = worldId;
  }

  setFlow(flow: number, overdrive = false): void {
    this.flowLevel = Math.max(0, Math.min(1, flow));
    this.overdrive = overdrive;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.38, this.ctx.currentTime, 0.08);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playAmbientChord(): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const chords = WORLD_PAD_CHORDS[this.worldId];
    const chord = chords[this.chordStep % chords.length];
    this.chordStep++;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 560 + this.flowLevel * 760 + (this.overdrive ? 480 : 0);
    filter.connect(this.master);

    // Layer 1: Warm lush pad + sub-bass root
    for (let i = 0; i < chord.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(chord[i], now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.046 / (1 + i * 0.24), now + 1.0);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.3);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + 4.4);
    }

    // Layer 3: Expressive soaring melodic voice at elevated Flow
    if (this.flowLevel > 0.45) {
      const scale = WORLD_SCALES[this.worldId];
      const leadFreq = scale[(this.chordStep * 2 + 4) % scale.length];
      const lead = this.ctx.createOscillator();
      const lGain = this.ctx.createGain();
      lead.type = 'sine';
      lead.frequency.setValueAtTime(leadFreq, now + 0.35);
      lead.frequency.exponentialRampToValueAtTime(
        scale[(this.chordStep * 2 + 5) % scale.length],
        now + 2.2
      );
      lGain.gain.setValueAtTime(0.0001, now + 0.35);
      lGain.gain.linearRampToValueAtTime(0.045 * this.flowLevel, now + 1.1);
      lGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
      lead.connect(lGain);
      lGain.connect(filter);
      lead.start(now + 0.35);
      lead.stop(now + 3.7);
    }
  }

  private playHarpPulse(): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    if (this.flowLevel < 0.2) return;
    const scale = WORLD_SCALES[this.worldId];
    const idx = ARP_PATTERN[this.arpStep % ARP_PATTERN.length];
    this.arpStep++;

    // Layer 2: Soft plucked harp / kalimba arpeggiator
    const freq = scale[idx % scale.length];
    this.playBellTone(freq, 0.028 + this.flowLevel * 0.032, 0.65);

    // Layer 4: Radiant octave choir bell + subtle heartbeat during Solar Overdrive
    if (this.overdrive && this.arpStep % 2 === 0) {
      this.playBellTone(freq * 2, 0.032, 0.9);
      this.playSubThump(68, 0.09, 0.16);
    }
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
      if (ev.type === 'shard') {
        const freq = scale[Math.min(scale.length - 1, Math.max(0, ev.streak - 1))];
        this.playBellTone(freq, 0.14, 0.55);
      } else if (ev.type === 'jump') {
        this.playAirWhoosh(ev.second ? 620 : 380, ev.second ? 1400 : 880, 0.12, 0.16);
        this.playBellTone(scale[ev.second ? 4 : 2], 0.06, 0.24);
      } else if (ev.type === 'land') {
        this.playAirWhoosh(240, 110, 0.08 + ev.impact * 0.12, 0.11);
      } else if (ev.type === 'dash') {
        this.playAirWhoosh(520, 2100, 0.24, 0.24);
        this.playBellTone(scale[5], 0.11, 0.36);
      } else if (ev.type === 'bounce') {
        this.playSubThump(110, 0.22, 0.28);
        this.playBellTone(scale[4], 0.15, 0.85, now);
        this.playBellTone(scale[7], 0.13, 1.0, now + 0.06);
      } else if (ev.type === 'ring') {
        const idx = Math.min(scale.length - 2, 2 + ev.chain);
        this.playBellTone(scale[idx], 0.15, 0.72, now);
        this.playBellTone(scale[idx + 1] * 1.5, 0.09, 0.85, now + 0.04);
      } else if (ev.type === 'graze') {
        this.playAirWhoosh(1800, 700, 0.14, 0.14);
        this.playBellTone(scale[8], 0.12, 0.35);
      } else if (ev.type === 'banner') {
        this.playBellTone(scale[6], 0.05, 0.4);
      } else if (ev.type === 'overdrive') {
        this.playSubThump(92, 0.22, 0.4);
        [0, 3, 5, 7, 9].forEach((idx, n) => {
          this.playBellTone(scale[idx], 0.14, 1.6, now + n * 0.065);
        });
      } else if (ev.type === 'gate') {
        this.playBellTone(scale[3], 0.14, 0.9, now);
        this.playBellTone(scale[5], 0.12, 1.0, now + 0.05);
        this.playBellTone(scale[7], 0.11, 1.15, now + 0.11);
      } else if (ev.type === 'shatter') {
        this.playAirWhoosh(1400, 420, 0.20, 0.18);
        this.playBellTone(scale[6], 0.13, 0.45, now);
        this.playBellTone(scale[8], 0.11, 0.55, now + 0.04);
      } else if (ev.type === 'wallKick') {
        this.playBellTone(scale[4], 0.12, 0.38);
        this.playAirWhoosh(440, 1300, 0.14, 0.18);
      } else if (ev.type === 'grindStart') {
        this.playBellTone(scale[6], 0.09, 0.45);
      } else if (ev.type === 'somersault') {
        const boost = Math.min(2, ev.flips - 1);
        this.playBellTone(scale[5 + boost], 0.14, 0.78, now);
        this.playBellTone(scale[7 + boost], 0.12, 0.9, now + 0.06);
      } else if (ev.type === 'updraft') {
        this.playAirWhoosh(280, 1250, 0.18, 0.55);
        this.playBellTone(scale[4], 0.08, 0.65);
      } else if (ev.type === 'bridgeCrumble') {
        this.playAirWhoosh(180, 72, 0.14, 0.32);
      } else if (ev.type === 'zenRescue') {
        this.playBellTone(scale[2], 0.12, 1.1, now);
        this.playBellTone(scale[4], 0.11, 1.25, now + 0.08);
        this.playBellTone(scale[6], 0.10, 1.4, now + 0.16);
      } else if (ev.type === 'complete') {
        [0, 2, 4, 5, 7].forEach((idx, n) => {
          this.playBellTone(scale[idx], 0.14, 1.8, now + n * 0.11);
        });
      } else if (ev.type === 'fall') {
        this.playBellTone(scale[0] * 0.5, 0.15, 0.7);
      }
    }
    events.length = 0;
  }

  dispose(): void {
    if (this.padTimer !== null) {
      window.clearInterval(this.padTimer);
      this.padTimer = null;
    }
    if (this.arpTimer !== null) {
      window.clearInterval(this.arpTimer);
      this.arpTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
