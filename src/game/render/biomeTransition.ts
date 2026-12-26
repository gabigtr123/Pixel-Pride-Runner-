import { type BackdropId } from '../artAssets';
import { BACKDROP_CROSSFADE_SECONDS, BIOMES, DISTANCE_PER_ZONE } from '../constants';
import type { BiomePalette } from '../types';

export type VisualBackdropId = BackdropId | 'plastic';

export interface BiomeTransitionFrame {
  activeId: VisualBackdropId;
  prevId: VisualBackdropId | null;
  activeZoneIndex: number;
  prevZoneIndex: number;
  isTransitioning: boolean;
  rawT: number;
  paletteT: number;
  skyT: number;
  farT: number;
  midT: number;
  nearT: number;
  moteT: number;
  bridgeMistAlpha: number;
  palette: BiomePalette;
  fromPalette: BiomePalette;
  toPalette: BiomePalette;
}

/**
 * C2-continuous quintic smootherstep (zero velocity and acceleration kink at endpoints).
 */
export function smootherstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [128, 128, 128];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/**
 * Perceptual gamma-2.0 linear-light color interpolation so cross-biome skies
 * stay luminous and vibrant instead of dipping into muddy gray midpoints.
 */
export function lerpColorPerceptual(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0.001) return hexA;
  if (clamped >= 0.999) return hexB;
  const [ar, ag, ab] = parseHexRgb(hexA);
  const [br, bg, bb] = parseHexRgb(hexB);
  const inv = 1 - clamped;
  const r = Math.round(Math.sqrt(ar * ar * inv + br * br * clamped));
  const g = Math.round(Math.sqrt(ag * ag * inv + bg * bg * clamped));
  const b = Math.round(Math.sqrt(ab * ab * inv + bb * bb * clamped));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function blendBiomePalette(
  from: BiomePalette,
  to: BiomePalette,
  t: number,
): BiomePalette {
  const s = Math.max(0, Math.min(1, t));
  if (s <= 0.001) return from;
  if (s >= 0.999) return to;
  return {
    name: s < 0.5 ? from.name : to.name,
    skyTop: lerpColorPerceptual(from.skyTop, to.skyTop, s),
    skyMid: lerpColorPerceptual(from.skyMid, to.skyMid, s),
    skyHorizon: lerpColorPerceptual(from.skyHorizon, to.skyHorizon, s),
    celestialType: s < 0.5 ? from.celestialType : to.celestialType,
    celestialColor: lerpColorPerceptual(from.celestialColor, to.celestialColor, s),
    starAlpha: from.starAlpha + (to.starAlpha - from.starAlpha) * s,
    cloudMain: lerpColorPerceptual(from.cloudMain, to.cloudMain, s),
    cloudShadow: lerpColorPerceptual(from.cloudShadow, to.cloudShadow, s),
    farMountain: lerpColorPerceptual(from.farMountain, to.farMountain, s),
    nearHill: lerpColorPerceptual(from.nearHill, to.nearHill, s),
    ruinColor: lerpColorPerceptual(from.ruinColor, to.ruinColor, s),
    ruinHighlight: lerpColorPerceptual(from.ruinHighlight, to.ruinHighlight, s),
    grassTop: lerpColorPerceptual(from.grassTop, to.grassTop, s),
    grassTrim: lerpColorPerceptual(from.grassTrim, to.grassTrim, s),
    dirtMain: lerpColorPerceptual(from.dirtMain, to.dirtMain, s),
    dirtDark: lerpColorPerceptual(from.dirtDark, to.dirtDark, s),
    dirtAccent: lerpColorPerceptual(from.dirtAccent, to.dirtAccent, s),
    weather: s < 0.5 ? from.weather : to.weather,
  };
}

export interface BiomeTransitionUpdateInput {
  elapsed: number;
  targetId: VisualBackdropId;
  targetPalette: BiomePalette;
  zoneIndex: number;
  isTitle: boolean;
  distance: number;
  allowAnticipation: boolean;
}

/**
 * Stateful smooth biome transition controller:
 * - Pre-warms/cools upcoming biome horizon gently over zoneProgress 0.78..1.00
 * - Snapshots exact currently-rendered palette on boundary/theme change (zero single-frame jump!)
 * - Drives staggered depth-wave crossfade (Far 0.08x -> Mid 0.24x -> Near 0.52x) with quintic easing
 * - Emits atmospheric horizon bridge mist alpha peaking at midpoint
 */
export class BiomeTransitionController {
  private activeId: VisualBackdropId | null = null;
  private prevId: VisualBackdropId | null = null;
  private activeZoneIndex = 0;
  private prevZoneIndex = 0;
  private fromPalette: BiomePalette | null = null;
  private discreteFromPalette: BiomePalette | null = null;
  private lastRenderedPalette: BiomePalette | null = null;
  private transitionStartElapsed = 0;
  private transitionDuration = BACKDROP_CROSSFADE_SECONDS;
  private lastObservedElapsed = 0;

  public reset(): void {
    this.activeId = null;
    this.prevId = null;
    this.activeZoneIndex = 0;
    this.prevZoneIndex = 0;
    this.fromPalette = null;
    this.discreteFromPalette = null;
    this.lastRenderedPalette = null;
    this.transitionStartElapsed = 0;
    this.transitionDuration = BACKDROP_CROSSFADE_SECONDS;
    this.lastObservedElapsed = 0;
  }

  public update(input: BiomeTransitionUpdateInput): BiomeTransitionFrame {
    const { elapsed, targetId, targetPalette, zoneIndex, isTitle, distance, allowAnticipation } =
      input;

    // Reset smoothly if simulation clock rewound (new run or test reset)
    if (elapsed < this.lastObservedElapsed - 1e-4) {
      this.activeId = targetId;
      this.prevId = null;
      this.activeZoneIndex = zoneIndex;
      this.prevZoneIndex = zoneIndex;
      this.fromPalette = targetPalette;
      this.discreteFromPalette = targetPalette;
      this.lastRenderedPalette = targetPalette;
      this.transitionStartElapsed = elapsed;
    }
    this.lastObservedElapsed = elapsed;

    // Gentle pre-arrival anticipation on the last 22% of a classic distance zone
    let effectiveTarget = targetPalette;
    if (allowAnticipation && !isTitle) {
      const zoneProgress = (distance % DISTANCE_PER_ZONE) / DISTANCE_PER_ZONE;
      if (zoneProgress > 0.78) {
        const preFrac = smootherstep((zoneProgress - 0.78) / 0.22);
        const upcoming = BIOMES[(zoneIndex + 1) % BIOMES.length];
        effectiveTarget = blendBiomePalette(targetPalette, upcoming, preFrac * 0.36);
      }
    }

    if (this.activeId === null) {
      this.activeId = targetId;
      this.activeZoneIndex = zoneIndex;
      this.prevZoneIndex = zoneIndex;
      this.fromPalette = effectiveTarget;
      this.discreteFromPalette = targetPalette;
      this.lastRenderedPalette = effectiveTarget;
    } else if (
      this.activeId !== targetId ||
      (allowAnticipation && this.activeZoneIndex !== zoneIndex)
    ) {
      this.prevId = this.activeId;
      this.prevZoneIndex = this.activeZoneIndex;
      this.fromPalette = this.lastRenderedPalette ?? effectiveTarget;
      this.discreteFromPalette = this.lastRenderedPalette ?? this.fromPalette;
      this.activeId = targetId;
      this.activeZoneIndex = zoneIndex;
      this.transitionStartElapsed = elapsed;
      this.transitionDuration = isTitle ? 0.65 : BACKDROP_CROSSFADE_SECONDS;
    } else if (this.activeZoneIndex !== zoneIndex) {
      // Fixed theme override (plastic/neon/winter/christmas): keep zoneIndex synced without ghost self-crossfade
      this.activeZoneIndex = zoneIndex;
      this.prevZoneIndex = zoneIndex;
    }

    let rawT = 1;
    if (this.prevId !== null) {
      const dt = Math.max(0, elapsed - this.transitionStartElapsed);
      rawT = Math.min(1, dt / Math.max(0.05, this.transitionDuration));
      if (rawT >= 1) {
        this.prevId = null;
        this.prevZoneIndex = this.activeZoneIndex;
        this.fromPalette = effectiveTarget;
        this.discreteFromPalette = targetPalette;
      }
    }

    const isTransitioning = this.prevId !== null && rawT < 1;
    const paletteT = isTransitioning ? smootherstep(rawT) : 1;
    const skyT = isTransitioning ? smootherstep(rawT / 0.82) : 1;
    const farT = isTransitioning ? smootherstep(rawT / 0.62) : 1;
    const midT = isTransitioning ? smootherstep((rawT - 0.16) / 0.66) : 1;
    const nearT = isTransitioning ? smootherstep((rawT - 0.32) / 0.68) : 1;
    const moteT = isTransitioning ? smootherstep((rawT - 0.12) / 0.76) : 1;
    const bridgeMistAlpha = isTransitioning ? Math.sin(rawT * Math.PI) * 0.22 : 0;

    const startPal = this.fromPalette ?? effectiveTarget;
    const palette = isTransitioning
      ? blendBiomePalette(startPal, effectiveTarget, paletteT)
      : effectiveTarget;
    this.lastRenderedPalette = palette;

    const fromDiscrete = isTransitioning
      ? (this.discreteFromPalette ?? startPal)
      : targetPalette;
    if (!isTransitioning) {
      this.discreteFromPalette = targetPalette;
    }

    return {
      activeId: this.activeId,
      prevId: isTransitioning ? this.prevId : null,
      activeZoneIndex: this.activeZoneIndex,
      prevZoneIndex: this.prevZoneIndex,
      isTransitioning,
      rawT,
      paletteT,
      skyT,
      farT,
      midT,
      nearT,
      moteT,
      bridgeMistAlpha,
      palette,
      fromPalette: fromDiscrete,
      toPalette: targetPalette,
    };
  }
}

export const sharedBiomeTransition = new BiomeTransitionController();
