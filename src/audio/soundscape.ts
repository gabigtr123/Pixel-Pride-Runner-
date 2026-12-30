import type { AudioEvent, WorldId } from '../core/types.ts';

/**
 * Serene Web Audio ambient soundscape inspired by Alto's Odyssey & Monument Valley.
 * Warm filtered triangle/sine pads, pentatonic crystalline chimes, soft airy wind swells,
 * and gentle resonant stone/sand foley — zero harsh chiptune buzz.
 */

const WORLD_SCALES: Record<WorldId, number[]> = {
  // D major pentatonic / Lydian shimmer (warm desert sunrise)
  dunes: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77],
  // F major pentatonic (airy Mediterranean marble)
  sanctum: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66],
  // B minor 9th / D major starlight (serene twilight)
  observatory: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0],
};

const WORLD_PAD_CHORDS: Record<WorldId, number[][]> = {
  dunes: [
    [146.83, 220.0, 293.66, 369.99], // Dmaj
    [123.47, 185.0, 246.94, 329.63], // Bm7
    [196.0, 246.94, 293.66, 369.99], // Gmaj7
    [164.81, 220.0, 277.18, 329.63], // A6
  ],
  sanctum: [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [146.83, 220.0, 261.63, 349.23], // Dm7
    [196.0, 233.08, 293.66, 349.23], // Gm7
    [130.81, 196.0, 261.63, 329.63], // Cmaj
  ],
  observatory: [
    [123.47, 185.0, 246.94, 293.66], // Bm
    [146.83, 220.0, 277.18, 369.99], // Dmaj7
    [164.81, 246.94, 293.66, 369.99], // Em9
    [185.0, 220.0, 277.18, 329.63],  // F#m7
  ],
};

export class AmbientSoundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private worldId: WorldId = 'dunes';
  private padTimer: number | null = null;
  private chordStep = 0;
  private flowLevel = 0.2;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.36;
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
      this.padTimer = window.setInterval(() => this.playAmbientChord(), 4200);
    }
  }

  setWorld(worldId: WorldId): void {
    this.worldId = worldId;
  }

  setFlow(flow: number): void {
    this.flowLevel = Math.max(0, Math.min(1, flow));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.36, this.ctx.currentTime, 0.08);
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
    filter.frequency.value = 540 + this.flowLevel * 620;
    filter.connect(this.master);

    for (let i = 0; i < chord.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(chord[i], now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.042 / (1 + i * 0.25), now + 1.1);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + 4.5);
    }

    // Subtle high harmonic shimmer when player enters high Flow
    if (this.flowLevel > 0.48) {
      const scale = WORLD_SCALES[this.worldId];
      const shimmerFreq = scale[(this.chordStep * 2 + 5) % scale.length];
      this.playBellTone(shimmerFreq, 0.045 * this.flowLevel, 1.5, now + 0.4);
    }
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
    overGain.gain.linearRampToValueAtTime(peakGain * 0.22, now + 0.012);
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
        this.playAirWhoosh(520, 1950, 0.22, 0.24);
        this.playBellTone(scale[5], 0.10, 0.36);
      } else if (ev.type === 'gate') {
        const now = ctx.currentTime;
        this.playBellTone(scale[3], 0.14, 0.9, now);
        this.playBellTone(scale[5], 0.12, 1.0, now + 0.05);
        this.playBellTone(scale[7], 0.11, 1.15, now + 0.11);
      } else if (ev.type === 'shatter') {
        const now = ctx.currentTime;
        this.playAirWhoosh(1400, 420, 0.18, 0.18);
        this.playBellTone(scale[6], 0.12, 0.42, now);
        this.playBellTone(scale[8], 0.10, 0.5, now + 0.04);
      } else if (ev.type === 'wallKick') {
        this.playBellTone(scale[4], 0.12, 0.38);
        this.playAirWhoosh(440, 1300, 0.14, 0.18);
      } else if (ev.type === 'grindStart') {
        this.playBellTone(scale[6], 0.09, 0.45);
      } else if (ev.type === 'somersault') {
        const now = ctx.currentTime;
        this.playBellTone(scale[5], 0.13, 0.72, now);
        this.playBellTone(scale[7], 0.12, 0.85, now + 0.06);
        this.playBellTone(scale[9], 0.10, 0.95, now + 0.12);
      } else if (ev.type === 'updraft') {
        this.playAirWhoosh(280, 1250, 0.18, 0.55);
        this.playBellTone(scale[4], 0.08, 0.65);
      } else if (ev.type === 'bridgeCrumble') {
        this.playAirWhoosh(180, 72, 0.14, 0.32);
      } else if (ev.type === 'zenRescue') {
        const now = ctx.currentTime;
        this.playBellTone(scale[2], 0.12, 1.1, now);
        this.playBellTone(scale[4], 0.11, 1.25, now + 0.08);
        this.playBellTone(scale[6], 0.10, 1.4, now + 0.16);
      } else if (ev.type === 'complete') {
        const now = ctx.currentTime;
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
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
