import { type BackdropId } from '../artAssets';
import { BACKDROP_CROSSFADE_SECONDS, BIOMES, DISTANCE_PER_ZONE } from '../constants';
import type { BiomePalette } from '../types';
import { lerpColorPerceptual } from './colorUtils';

export { lerpColorPerceptual };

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

function copyBiomePaletteInto(src: BiomePalette, out: BiomePalette): BiomePalette {
  out.name = src.name;
  out.skyTop = src.skyTop;
  out.skyMid = src.skyMid;
  out.skyHorizon = src.skyHorizon;
  out.celestialType = src.celestialType;
  out.celestialColor = src.celestialColor;
  out.starAlpha = src.starAlpha;
  out.cloudMain = src.cloudMain;
  out.cloudShadow = src.cloudShadow;
  out.farMountain = src.farMountain;
  out.nearHill = src.nearHill;
  out.ruinColor = src.ruinColor;
  out.ruinHighlight = src.ruinHighlight;
  out.grassTop = src.grassTop;
  out.grassTrim = src.grassTrim;
  out.dirtMain = src.dirtMain;
  out.dirtDark = src.dirtDark;
  out.dirtAccent = src.dirtAccent;
  out.weather = src.weather;
  return out;
}

function blendBiomePaletteInto(
  from: BiomePalette,
  to: BiomePalette,
  t: number,
  out: BiomePalette,
): BiomePalette {
  const s = Math.max(0, Math.min(1, t));
  if (s <= 0.001) return copyBiomePaletteInto(from, out);
  if (s >= 0.999) return copyBiomePaletteInto(to, out);
  out.name = s < 0.5 ? from.name : to.name;
  out.skyTop = lerpColorPerceptual(from.skyTop, to.skyTop, s);
  out.skyMid = lerpColorPerceptual(from.skyMid, to.skyMid, s);
  out.skyHorizon = lerpColorPerceptual(from.skyHorizon, to.skyHorizon, s);
  out.celestialType = s < 0.5 ? from.celestialType : to.celestialType;
  out.celestialColor = lerpColorPerceptual(from.celestialColor, to.celestialColor, s);
  out.starAlpha = from.starAlpha + (to.starAlpha - from.starAlpha) * s;
  out.cloudMain = lerpColorPerceptual(from.cloudMain, to.cloudMain, s);
  out.cloudShadow = lerpColorPerceptual(from.cloudShadow, to.cloudShadow, s);
  out.farMountain = lerpColorPerceptual(from.farMountain, to.farMountain, s);
  out.nearHill = lerpColorPerceptual(from.nearHill, to.nearHill, s);
  out.ruinColor = lerpColorPerceptual(from.ruinColor, to.ruinColor, s);
  out.ruinHighlight = lerpColorPerceptual(from.ruinHighlight, to.ruinHighlight, s);
  out.grassTop = lerpColorPerceptual(from.grassTop, to.grassTop, s);
  out.grassTrim = lerpColorPerceptual(from.grassTrim, to.grassTrim, s);
  out.dirtMain = lerpColorPerceptual(from.dirtMain, to.dirtMain, s);
  out.dirtDark = lerpColorPerceptual(from.dirtDark, to.dirtDark, s);
  out.dirtAccent = lerpColorPerceptual(from.dirtAccent, to.dirtAccent, s);
  out.weather = s < 0.5 ? from.weather : to.weather;
  return out;
}

export function blendBiomePalette(
  from: BiomePalette,
  to: BiomePalette,
  t: number,
): BiomePalette {
  const s = Math.max(0, Math.min(1, t));
  if (s <= 0.001) return from;
  if (s >= 0.999) return to;
  return blendBiomePaletteInto(from, to, s, { ...from });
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
 * - Reuses pre-allocated palette & frame scratch buffers to eliminate per-frame GC allocations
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

  // Dedicated scratch buffers so steady-state and crossfade frames allocate zero objects.
  private readonly fromPaletteScratch: BiomePalette = { ...BIOMES[0] };
  private readonly preTargetScratch: BiomePalette = { ...BIOMES[0] };
  private readonly renderedPaletteScratch: BiomePalette = { ...BIOMES[0] };
  private readonly frameScratch: BiomeTransitionFrame = {
    activeId: 'highlands',
    prevId: null,
    activeZoneIndex: 0,
    prevZoneIndex: 0,
    isTransitioning: false,
    rawT: 1,
    paletteT: 1,
    skyT: 1,
    farT: 1,
    midT: 1,
    nearT: 1,
    moteT: 1,
    bridgeMistAlpha: 0,
    palette: BIOMES[0],
    fromPalette: BIOMES[0],
    toPalette: BIOMES[0],
  };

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
    let effectiveTarget: BiomePalette = targetPalette;
    if (allowAnticipation && !isTitle) {
      const zoneProgress = (distance % DISTANCE_PER_ZONE) / DISTANCE_PER_ZONE;
      if (zoneProgress > 0.78) {
        const preFrac = smootherstep((zoneProgress - 0.78) / 0.22);
        const upcoming = BIOMES[(zoneIndex + 1) % BIOMES.length];
        effectiveTarget = blendBiomePaletteInto(
          targetPalette,
          upcoming,
          preFrac * 0.36,
          this.preTargetScratch,
        );
      }
    }

    if (this.activeId === null) {
      this.activeId = targetId;
      this.activeZoneIndex = zoneIndex;
      this.prevZoneIndex = zoneIndex;
      this.fromPalette = copyBiomePaletteInto(effectiveTarget, this.fromPaletteScratch);
      this.discreteFromPalette = targetPalette;
      this.lastRenderedPalette = copyBiomePaletteInto(effectiveTarget, this.renderedPaletteScratch);
    } else if (
      this.activeId !== targetId ||
      (allowAnticipation && this.activeZoneIndex !== zoneIndex)
    ) {
      this.prevId = this.activeId;
      this.prevZoneIndex = this.activeZoneIndex;
      const snapshotSource = this.lastRenderedPalette ?? effectiveTarget;
      this.fromPalette = copyBiomePaletteInto(snapshotSource, this.fromPaletteScratch);
      this.discreteFromPalette = this.fromPalette;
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
        this.fromPalette = copyBiomePaletteInto(effectiveTarget, this.fromPaletteScratch);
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
      ? blendBiomePaletteInto(startPal, effectiveTarget, paletteT, this.renderedPaletteScratch)
      : effectiveTarget === targetPalette
        ? targetPalette
        : copyBiomePaletteInto(effectiveTarget, this.renderedPaletteScratch);
    this.lastRenderedPalette = palette;

    const fromDiscrete = isTransitioning
      ? (this.discreteFromPalette ?? startPal)
      : targetPalette;
    if (!isTransitioning) {
      this.discreteFromPalette = targetPalette;
    }

    const out = this.frameScratch;
    out.activeId = this.activeId;
    out.prevId = isTransitioning ? this.prevId : null;
    out.activeZoneIndex = this.activeZoneIndex;
    out.prevZoneIndex = this.prevZoneIndex;
    out.isTransitioning = isTransitioning;
    out.rawT = rawT;
    out.paletteT = paletteT;
    out.skyT = skyT;
    out.farT = farT;
    out.midT = midT;
    out.nearT = nearT;
    out.moteT = moteT;
    out.bridgeMistAlpha = bridgeMistAlpha;
    out.palette = palette;
    out.fromPalette = fromDiscrete;
    out.toPalette = targetPalette;
    return out;
  }
}

export const sharedBiomeTransition = new BiomeTransitionController();
