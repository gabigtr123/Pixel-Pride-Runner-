import { wrapIndex } from './codec';
import { JUKEBOX_STORAGE_KEY } from './constants';
import type { AudioEvent, MusicTrackId } from './types';

export { JUKEBOX_STORAGE_KEY } from './constants';

export interface JukeboxTrackInfo {
  id: MusicTrackId;
  label: string;
  mood: string;
}

export const JUKEBOX_TRACKS: readonly JukeboxTrackInfo[] = [
  { id: 'auto', label: 'AUTO (DYNAMIC)', mood: 'Matches World & Boss' },
  { id: 'highlands', label: 'SUNLIT HIGHLANDS', mood: 'Upbeat C-Maj' },
  { id: 'canyon', label: 'AMBER CANYON', mood: 'Desert Groove' },
  { id: 'starlight', label: 'STARLIGHT CITADEL', mood: 'Night Synth Arp' },
  { id: 'peaks', label: 'DAWN PEAKS', mood: 'Heroic Climb' },
  { id: 'cyber', label: 'CYBER SKYWAY', mood: 'Neon Synthwave' },
  { id: 'atlantis', label: 'SUNKEN ATLANTIS', mood: 'Deep Sea Dorian' },
  { id: 'clockwork', label: 'CLOCKWORK SKYSHIP', mood: 'Steampunk Gears' },
  { id: 'astral', label: 'ASTRAL CITADEL', mood: 'Cosmic Cascade' },
  { id: 'xmas', label: 'FESTIVE VILLAGE', mood: 'Holiday 8-Bit' },
  { id: 'boss', label: 'MINI-BOSS DUEL', mood: 'Boss Battle' },
  { id: 'omegaBoss', label: 'OMEGA ECLIPSE', mood: 'Final Boss Anthem' },
] as const;

const VALID_TRACK_IDS = new Set<MusicTrackId>(JUKEBOX_TRACKS.map((t) => t.id));

export function loadJukeboxTrack(): MusicTrackId {
  try {
    const raw = window.localStorage.getItem(JUKEBOX_STORAGE_KEY);
    if (raw && VALID_TRACK_IDS.has(raw as MusicTrackId)) {
      return raw as MusicTrackId;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function saveJukeboxTrack(track: MusicTrackId): void {
  try {
    const safe: MusicTrackId = VALID_TRACK_IDS.has(track) ? track : 'auto';
    window.localStorage.setItem(JUKEBOX_STORAGE_KEY, safe);
  } catch {
    // Ignore storage failures
  }
}

interface ChiptuneTheme {
  lead: number[];
  bass: number[];
  leadWave?: OscillatorType;
  leadGain?: number;
  bassGain?: number;
}

const BIOME_TO_TRACK_ID: readonly Exclude<MusicTrackId, 'auto'>[] = [
  'highlands',
  'canyon',
  'starlight',
  'peaks',
  'peaks',
  'canyon',
  'cyber',
  'atlantis',
  'clockwork',
  'astral',
];

// Authentic 8-bit NES-inspired Web Audio API chiptune SFX & music loop engine
export class ChiptuneAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  private biomeIndex = 0;
  private bossMode = false;
  private omegaBossMode = false;
  private christmasMode = false;
  private neonMode = false;
  private musicTrackOverride: MusicTrackId = 'auto';

  // Distinct 16-step retro chiptune lead/bass themes per biome (0..9 matching BIOMES)
  private readonly biomeThemes: ChiptuneTheme[] = [
    // 0: Sunlit Highlands (Upbeat C-major adventure)
    {
      lead: [523.25, 0, 659.25, 783.99, 659.25, 0, 880.0, 783.99, 659.25, 587.33, 523.25, 0, 587.33, 659.25, 783.99, 0],
      bass: [130.81, 130.81, 196.0, 130.81, 174.61, 174.61, 220.0, 174.61, 146.83, 146.83, 220.0, 146.83, 196.0, 196.0, 246.94, 196.0],
    },
    // 1: Amber Canyon (Driving D-minor desert groove)
    {
      lead: [587.33, 0, 659.25, 698.46, 880.0, 0, 698.46, 659.25, 587.33, 523.25, 587.33, 0, 698.46, 659.25, 523.25, 0],
      bass: [146.83, 146.83, 220.0, 146.83, 174.61, 174.61, 220.0, 174.61, 130.81, 130.81, 196.0, 130.81, 164.81, 164.81, 220.0, 164.81],
    },
    // 2: Starlight Citadel (Mysterious A-minor synth arp)
    {
      lead: [440.0, 523.25, 659.25, 880.0, 783.99, 0, 659.25, 523.25, 493.88, 587.33, 783.99, 0, 659.25, 587.33, 523.25, 0],
      bass: [110.0, 110.0, 164.81, 110.0, 130.81, 130.81, 196.0, 130.81, 123.47, 123.47, 185.0, 123.47, 164.81, 164.81, 220.0, 164.81],
    },
    // 3: Dawn Peaks (Bright G-major heroic climb)
    {
      lead: [392.0, 0, 493.88, 587.33, 783.99, 0, 659.25, 587.33, 523.25, 587.33, 659.25, 0, 783.99, 659.25, 587.33, 0],
      bass: [196.0, 196.0, 146.83, 196.0, 164.81, 164.81, 246.94, 164.81, 130.81, 130.81, 196.0, 130.81, 146.83, 146.83, 220.0, 146.83],
    },
    // 4: Frost Tundra (Crystalline F-major sparkle)
    {
      lead: [698.46, 0, 880.0, 1046.5, 880.0, 0, 783.99, 698.46, 659.25, 0, 783.99, 880.0, 698.46, 0, 523.25, 0],
      bass: [174.61, 174.61, 261.63, 174.61, 146.83, 146.83, 220.0, 146.83, 130.81, 130.81, 196.0, 130.81, 174.61, 174.61, 220.0, 174.61],
    },
    // 5: Volcanic Forge (Intense E-minor boss energy)
    {
      lead: [659.25, 659.25, 0, 783.99, 739.99, 659.25, 0, 587.33, 659.25, 0, 987.77, 880.0, 783.99, 739.99, 659.25, 0],
      bass: [164.81, 164.81, 164.81, 246.94, 146.83, 146.83, 146.83, 220.0, 130.81, 130.81, 196.0, 130.81, 146.83, 164.81, 196.0, 246.94],
    },
    // 6: Cyber Neon Skyway (High-energy C-minor synthwave arp)
    {
      lead: [523.25, 622.25, 783.99, 1046.5, 932.33, 783.99, 622.25, 0, 587.33, 698.46, 880.0, 932.33, 783.99, 622.25, 523.25, 0],
      bass: [130.81, 130.81, 196.0, 130.81, 155.56, 155.56, 233.08, 155.56, 174.61, 174.61, 261.63, 174.61, 196.0, 196.0, 233.08, 196.0],
    },
    // 7: Sunken Atlantis (Shimmering D-dorian underwater cascade)
    {
      lead: [587.33, 659.25, 698.46, 880.0, 987.77, 880.0, 698.46, 0, 659.25, 783.99, 880.0, 1046.5, 880.0, 698.46, 587.33, 0],
      bass: [146.83, 220.0, 146.83, 220.0, 174.61, 261.63, 174.61, 220.0, 196.0, 293.66, 196.0, 246.94, 164.81, 220.0, 146.83, 196.0],
      leadWave: 'triangle',
      leadGain: 0.032,
    },
    // 8: Clockwork Skyship (Crisp G-minor mechanical tick-tock)
    {
      lead: [392.0, 466.16, 587.33, 0, 622.25, 587.33, 466.16, 0, 523.25, 587.33, 698.46, 783.99, 698.46, 587.33, 523.25, 466.16],
      bass: [196.0, 146.83, 196.0, 233.08, 155.56, 196.0, 155.56, 233.08, 130.81, 196.0, 146.83, 220.0, 196.0, 185.0, 196.0, 146.83],
    },
    // 9: Astral Citadel (Ethereal F#-minor cosmic synth cascade)
    {
      lead: [739.99, 880.0, 1108.73, 987.77, 880.0, 739.99, 659.25, 0, 739.99, 987.77, 1174.66, 1318.51, 1108.73, 987.77, 739.99, 0],
      bass: [185.0, 185.0, 277.18, 185.0, 146.83, 146.83, 220.0, 146.83, 164.81, 164.81, 246.94, 164.81, 138.59, 185.0, 220.0, 277.18],
    },
  ];

  private readonly bossTheme: ChiptuneTheme = {
    lead: [440, 466.16, 523.25, 0, 587.33, 523.25, 466.16, 440, 659.25, 0, 587.33, 523.25, 466.16, 440, 392, 0],
    bass: [110, 110, 146.83, 110, 130.81, 130.81, 164.81, 130.81, 116.54, 116.54, 146.83, 116.54, 110, 130.81, 146.83, 164.81],
    leadWave: 'sawtooth',
    leadGain: 0.028,
    bassGain: 0.048,
  };

  // 32-step climactic E-minor Omega Eclipse final boss anthem
  private readonly omegaBossTheme: ChiptuneTheme = {
    lead: [
      659.25, 659.25, 783.99, 987.77, 932.33, 783.99, 659.25, 587.33,
      659.25, 739.99, 783.99, 1046.5, 987.77, 880.0, 783.99, 0,
      1318.51, 1174.66, 987.77, 880.0, 987.77, 1046.5, 1174.66, 0,
      987.77, 880.0, 783.99, 739.99, 659.25, 783.99, 987.77, 1318.51,
    ],
    bass: [
      164.81, 164.81, 246.94, 164.81, 155.56, 155.56, 233.08, 155.56,
      146.83, 146.83, 220.0, 146.83, 130.81, 130.81, 196.0, 246.94,
      164.81, 196.0, 246.94, 164.81, 174.61, 220.0, 261.63, 174.61,
      146.83, 185.0, 220.0, 146.83, 123.47, 164.81, 196.0, 246.94,
    ],
    leadWave: 'sawtooth',
    leadGain: 0.032,
    bassGain: 0.052,
  };

  // 32-step festive C-major Jingle Bells-inspired 8-bit chiptune loop
  private readonly christmasTheme: ChiptuneTheme = {
    lead: [
      659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0,
      659.25, 783.99, 523.25, 587.33, 659.25, 0, 0, 0,
      698.46, 698.46, 698.46, 698.46, 698.46, 659.25, 659.25, 659.25,
      659.25, 587.33, 587.33, 659.25, 587.33, 0, 783.99, 0,
    ],
    bass: [
      130.81, 196.0, 130.81, 196.0, 130.81, 196.0, 130.81, 196.0,
      130.81, 196.0, 130.81, 196.0, 130.81, 164.81, 196.0, 130.81,
      174.61, 220.0, 174.61, 220.0, 130.81, 196.0, 130.81, 196.0,
      146.83, 196.0, 146.83, 196.0, 196.0, 246.94, 196.0, 146.83,
    ],
  };

  private resolveThemeById(trackId: Exclude<MusicTrackId, 'auto'>): ChiptuneTheme {
    switch (trackId) {
      case 'highlands':
        return this.biomeThemes[0];
      case 'canyon':
        return this.biomeThemes[1];
      case 'starlight':
        return this.biomeThemes[2];
      case 'peaks':
        return this.biomeThemes[3];
      case 'cyber':
        return this.biomeThemes[6];
      case 'atlantis':
        return this.biomeThemes[7];
      case 'clockwork':
        return this.biomeThemes[8];
      case 'astral':
        return this.biomeThemes[9];
      case 'xmas':
        return this.christmasTheme;
      case 'boss':
        return this.bossTheme;
      case 'omegaBoss':
        return this.omegaBossTheme;
    }
  }

  public getActiveThemeId(): Exclude<MusicTrackId, 'auto'> {
    if (this.musicTrackOverride !== 'auto') {
      return this.musicTrackOverride;
    }
    if (this.omegaBossMode) return 'omegaBoss';
    if (this.bossMode) return 'boss';
    if (this.christmasMode) return 'xmas';
    if (this.neonMode) return 'cyber';
    return BIOME_TO_TRACK_ID[this.biomeIndex] ?? 'highlands';
  }

  private getActiveTheme(): ChiptuneTheme {
    if (this.musicTrackOverride !== 'auto') {
      return this.resolveThemeById(this.musicTrackOverride);
    }
    if (this.omegaBossMode) return this.omegaBossTheme;
    if (this.bossMode) return this.bossTheme;
    if (this.christmasMode) return this.christmasTheme;
    if (this.neonMode) return this.biomeThemes[6];
    return this.biomeThemes[this.biomeIndex] ?? this.biomeThemes[0];
  }

  public getThemeNoteCount(track: Exclude<MusicTrackId, 'auto'>): number {
    return this.resolveThemeById(track).lead.length;
  }

  public setMusicTrack(track: MusicTrackId): void {
    this.musicTrackOverride = VALID_TRACK_IDS.has(track) ? track : 'auto';
  }

  public getMusicTrack(): MusicTrackId {
    return this.musicTrackOverride;
  }

  public setBiome(zoneIndex: number): void {
    this.biomeIndex = wrapIndex(zoneIndex, this.biomeThemes.length);
  }

  public setBossMode(active: boolean): void {
    this.bossMode = active;
    if (!active) {
      this.omegaBossMode = false;
    }
  }

  public setOmegaBossMode(active: boolean): void {
    this.omegaBossMode = active;
    if (active) {
      this.bossMode = true;
    }
  }

  public setChristmasMode(active: boolean): void {
    this.christmasMode = active;
  }

  public setNeonMode(active: boolean): void {
    this.neonMode = active;
  }

  private plasticMode = false;
  private musicIntensity: 0 | 1 | 2 = 0;

  public setPlasticMode(active: boolean): void {
    this.plasticMode = active;
  }

  public isPlasticMode(): boolean {
    return this.plasticMode;
  }

  /**
   * Adaptive vertical music layering (0 = normal, 1 = high Trick Chain / Boss hi-hat pulse,
   * 2 = Apex Flow Overdrive hi-hat + sparkling octave arpeggio stem).
   */
  public setIntensity(level: 0 | 1 | 2): void {
    this.musicIntensity = level;
  }

  public getIntensity(): 0 | 1 | 2 {
    return this.musicIntensity;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Synchronously unlocks or resumes AudioContext inside a user gesture handler. */
  public unlock(): void {
    this.ensureContext();
  }

  /** Suspends AudioContext and halts music timer when the page goes to the background. */
  public suspend(): void {
    this.stopMusic();
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        this.ctx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.45));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playTone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'closed') return;
    const safeStart = Number.isFinite(freqStart) ? Math.max(24, Math.min(18000, freqStart)) : 440;
    const safeEnd = Number.isFinite(freqEnd) ? Math.max(24, Math.min(18000, freqEnd)) : safeStart;
    const safeDur = Math.max(0.015, Number.isFinite(duration) ? duration : 0.05);
    const safeGain = Math.max(0.0002, Math.min(0.5, Number.isFinite(gainPeak) ? gainPeak : 0.05));
    const safeDelay = Math.max(0, Number.isFinite(delay) ? delay : 0);
    try {
      const now = ctx.currentTime + safeDelay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeStart, now);
      if (safeEnd !== safeStart) {
        osc.frequency.exponentialRampToValueAtTime(safeEnd, now + safeDur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(safeGain, now + Math.min(0.008, safeDur * 0.4));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + safeDur + 0.02);
    } catch {
      // Ignore Web Audio scheduling errors in restricted environments
    }
  }

  private playNoise(duration: number, gainPeak: number): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'closed') return;
    const safeDur = Math.max(0.015, Number.isFinite(duration) ? duration : 0.05);
    const safeGain = Math.max(0.0002, Math.min(0.5, Number.isFinite(gainPeak) ? gainPeak : 0.04));
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(safeGain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
      src.connect(gain);
      gain.connect(ctx.destination);
      src.onended = () => {
        src.disconnect();
        gain.disconnect();
      };
      src.start(now);
      src.stop(now + safeDur + 0.02);
    } catch {
      // Ignore Web Audio scheduling errors in restricted environments
    }
  }

  public startMusic(): void {
    if (this.muted || this.musicPlaying || typeof window === 'undefined') return;
    this.musicPlaying = true;
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.musicPlaying) return;
      if (this.ctx && this.ctx.state !== 'running') return;
      const theme = this.getActiveTheme();
      const lead = theme.lead[this.musicStep % theme.lead.length];
      const bass = theme.bass[this.musicStep % theme.bass.length];
      if (lead > 0) {
        this.playTone(
          theme.leadWave ?? 'square',
          lead,
          lead,
          0.09,
          theme.leadGain ?? 0.022,
        );
      }
      if (bass > 0) {
        this.playTone('triangle', bass, bass, 0.12, theme.bassGain ?? 0.04);
      }
      // Adaptive Vertical Music Layering (Winifred Phillips technique: instant, beat-locked energy!)
      if (this.musicIntensity >= 1 && this.musicStep % 2 === 1) {
        // Crisp 8th-note driving chiptune hi-hat pulse during Trick Chains / Boss / Flow
        this.playNoise(0.022, this.musicIntensity >= 2 ? 0.024 : 0.016);
      }
      if (this.musicIntensity >= 2 && lead > 0 && this.musicStep % 2 === 0) {
        // Sparkling high-octave arpeggio shimmer layer during Apex Flow Overdrive!
        this.playTone('triangle', lead * 1.5, lead * 2.0, 0.07, 0.018, 0.035);
      }
      this.musicStep += 1;
    }, 145);
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playEvents(events: AudioEvent[]): void {
    if (events.length === 0) return;
    if (this.muted) {
      events.length = 0;
      return;
    }
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];

      switch (ev.type) {
        case 'jump':
          this.playTone('square', 220 * ev.pitchScale, 540 * ev.pitchScale, 0.11, 0.07);
          if (this.plasticMode) {
            this.playTone('triangle', 1480, 980, 0.024, 0.04);
          }
          break;
        case 'doubleJump':
          this.playTone('square', 360 * ev.pitchScale, 780 * ev.pitchScale, 0.12, 0.065);
          this.playTone('triangle', 520 * ev.pitchScale, 920 * ev.pitchScale, 0.09, 0.05, 0.03);
          break;
        case 'land':
          if (this.plasticMode) {
            // Crisp LEGO brick click-snap on landing
            this.playTone('triangle', 1320, 620, 0.025, 0.055);
            this.playTone('square', 860, 420, 0.022, 0.03, 0.012);
          } else {
            this.playTone('triangle', 120, 62, 0.055, 0.05);
          }
          break;
        case 'slide':
          this.playNoise(0.065, 0.035);
          break;
        case 'dash':
          this.playTone('sawtooth', 380, 920, 0.095, 0.065);
          this.playTone('triangle', 640, 1180, 0.075, 0.045, 0.02);
          this.playNoise(0.06, 0.04);
          break;
        case 'slam':
          this.playTone('triangle', 175, 42, 0.19, 0.11);
          this.playTone('sawtooth', 125, 48, 0.14, 0.075);
          this.playNoise(0.11, 0.075);
          if (this.plasticMode) {
            this.playTone('triangle', 1640, 720, 0.03, 0.05, 0.01);
            this.playTone('square', 1120, 540, 0.03, 0.04, 0.035);
          }
          break;
        case 'relic':
          this.playTone('square', 523.25, 523.25, 0.065, 0.06, 0);
          this.playTone('square', 659.25, 659.25, 0.065, 0.06, 0.055);
          this.playTone('square', 783.99, 783.99, 0.07, 0.065, 0.11);
          this.playTone('triangle', 1046.5, 1318.51, 0.18, 0.075, 0.165);
          break;
        case 'coin': {
          // Musical C-major Pentatonic ascending scale so coin rows play a sparkling melody!
          const PENTATONIC = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
          const idx = Math.max(0, Math.min(PENTATONIC.length - 1, Math.floor((Number.isFinite(ev.combo) ? ev.combo : 1) - 1)));
          const root = PENTATONIC[idx];
          const fifth = root * 1.498;
          this.playTone('square', root, root, 0.048, 0.056);
          this.playTone('triangle', fifth, fifth, 0.105, 0.062, 0.042);
          if (this.plasticMode) {
            // Iconic bright stud-pickup plastic clink
            this.playTone('triangle', root * 2.2, root * 1.6, 0.028, 0.045, 0.015);
          }
          break;
        }
        case 'boostRing': {
          // Lush ascending harmonic triad chord + shimmering air whoosh!
          this.playNoise(0.11, 0.042);
          this.playTone('triangle', 523.25, 783.99, 0.09, 0.07, 0);
          this.playTone('square', 659.25, 1046.5, 0.1, 0.058, 0.035);
          this.playTone('triangle', 1046.5, 1567.98, 0.18, 0.075, 0.075);
          break;
        }
        case 'graze': {
          // Razor-sharp electric near-miss spark-zip escalating with Trick Chain!
          const mult = 1 + Math.min(6, Math.max(0, (Number.isFinite(ev.chain) ? ev.chain : 1) - 1)) * 0.09;
          this.playTone('sawtooth', 740 * mult, 1680 * mult, 0.075, 0.052);
          this.playTone('triangle', 1180 * mult, 2120 * mult, 0.08, 0.048, 0.025);
          break;
        }
        case 'starCoin': {
          const clampedCount = Math.max(1, Math.min(10, Number.isFinite(ev.count) ? ev.count : 1));
          const pitch = 1 + (clampedCount - 1) * 0.08;
          this.playTone('square', 587.33 * pitch, 587.33 * pitch, 0.06, 0.065, 0);
          this.playTone('square', 783.99 * pitch, 783.99 * pitch, 0.06, 0.065, 0.055);
          this.playTone('square', 1046.5 * pitch, 1046.5 * pitch, 0.07, 0.07, 0.11);
          this.playTone('triangle', 1567.98 * pitch, 1567.98 * pitch, 0.18, 0.075, 0.17);
          break;
        }
        case 'grind':
          this.playTone('sawtooth', 760, 1240, 0.065, 0.045);
          this.playNoise(0.055, 0.032);
          break;
        case 'wind':
          this.playNoise(0.22, 0.04);
          this.playTone(
            'triangle',
            ev.direction > 0 ? 220 : 520,
            ev.direction > 0 ? 540 : 190,
            0.22,
            0.045,
          );
          break;
        case 'thunder':
          this.playNoise(0.36, 0.095);
          this.playTone('sawtooth', 140, 42, 0.34, 0.09);
          this.playTone('triangle', 92, 34, 0.42, 0.075, 0.04);
          break;
        case 'splash':
          this.playNoise(0.14, 0.055);
          this.playTone('triangle', 420, 920, 0.09, 0.045);
          break;
        case 'vault':
          this.playTone('triangle', 320, 880, 0.11, 0.07);
          this.playTone('square', 640, 1280, 0.08, 0.045, 0.03);
          break;
        case 'flowStart':
          this.playTone('triangle', 523.25, 523.25, 0.07, 0.07, 0);
          this.playTone('square', 659.25, 659.25, 0.07, 0.06, 0.05);
          this.playTone('square', 783.99, 783.99, 0.08, 0.065, 0.1);
          this.playTone('triangle', 1046.5, 1318.51, 0.22, 0.075, 0.15);
          break;
        case 'victory':
          this.stopMusic();
          this.playTone('square', 523.25, 523.25, 0.08, 0.07, 0);
          this.playTone('square', 659.25, 659.25, 0.08, 0.07, 0.08);
          this.playTone('square', 783.99, 783.99, 0.08, 0.07, 0.16);
          this.playTone('square', 1046.5, 1046.5, 0.1, 0.075, 0.24);
          this.playTone('triangle', 1318.51, 1318.51, 0.12, 0.075, 0.34);
          this.playTone('square', 1567.98, 1567.98, 0.28, 0.08, 0.44);
          break;
        case 'powerup':
          this.playTone('square', 523.25, 523.25, 0.07, 0.065, 0);
          this.playTone('square', 659.25, 659.25, 0.07, 0.065, 0.06);
          this.playTone('square', 783.99, 783.99, 0.07, 0.065, 0.12);
          this.playTone('square', 1046.5, 1046.5, 0.15, 0.07, 0.18);
          break;
        case 'stomp':
          this.playTone('square', 190, 520, 0.1, 0.08);
          this.playNoise(0.06, 0.05);
          if (this.plasticMode) {
            // Cascading loose-brick scatter clack!
            this.playTone('triangle', 1760, 1080, 0.025, 0.045, 0.02);
            this.playTone('triangle', 1420, 820, 0.025, 0.04, 0.05);
            this.playTone('triangle', 1980, 1240, 0.022, 0.035, 0.08);
          }
          break;
        case 'telegraph':
          this.playTone('square', 620, 860, 0.07, 0.035);
          break;
        case 'shieldBreak':
          this.playTone('sawtooth', 720, 180, 0.18, 0.075);
          this.playNoise(0.11, 0.05);
          break;
        case 'hurt':
          this.playTone('sawtooth', 240, 74, 0.22, 0.09);
          this.playNoise(0.14, 0.07);
          break;
        case 'gameOver':
          this.stopMusic();
          this.playTone('square', 440, 440, 0.14, 0.075, 0);
          this.playTone('square', 392, 392, 0.14, 0.075, 0.14);
          this.playTone('square', 349.23, 349.23, 0.14, 0.075, 0.28);
          this.playTone('square', 261.63, 196, 0.34, 0.08, 0.42);
          break;
        case 'start':
          this.musicStep = 0;
          this.playTone('square', 523.25, 523.25, 0.06, 0.06, 0);
          this.playTone('square', 659.25, 659.25, 0.06, 0.06, 0.06);
          this.playTone('square', 1046.5, 1046.5, 0.14, 0.07, 0.12);
          break;
        case 'zoneUp':
          this.playTone('square', 587.33, 587.33, 0.07, 0.055, 0);
          this.playTone('square', 880.0, 880.0, 0.14, 0.06, 0.07);
          break;
      }
    }
    events.length = 0;
  }

  public dispose(): void {
    this.stopMusic();
    this.noiseBuffer = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
