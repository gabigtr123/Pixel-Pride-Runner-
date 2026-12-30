import type { WorldId } from '../core/types.ts';

/**
 * Curated Alto's Odyssey × Monument Valley minimalist palettes.
 * Every palette enforces strict value separation:
 * - Sky & distant ridges: luminous, soft, low-contrast pastel/jewel mist
 * - Foreground playable terrain & architecture: grounded, crisp, high-contrast solids
 * - Hero & interactive anchors: unmistakable radiant accent
 */
export interface WorldPalette {
  id: WorldId;
  title: string;
  subtitle: string;
  /** Vertical sky gradient (top → mid → horizon) */
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  /** Celestial body (sun or moon) & subtle halo */
  celestial: string;
  celestialGlow: string;
  /** Atmospheric fog / mist tint */
  mist: string;
  /** Distant parallax layers (far → mid) */
  farLayer: string;
  midLayer: string;
  /** Playable foreground terrain (sunlit top edge → body → deep cliff base) */
  terrainCrest: string;
  terrainMain: string;
  terrainDeep: string;
  /** Architectural viaducts, arches & monoliths (lit top → front face → shaded side) */
  archTop: string;
  archFace: string;
  archShade: string;
  /** Hero silhouette & flowing scarf */
  heroBody: string;
  scarfBase: string;
  scarfFlow: string;
  /** Interactive elements */
  accent: string;
  accentGlow: string;
  hazard: string;
  hazardGlow: string;
  /** Sun direction vector (normalized, used by 3D directional lighting & 2D rim cues) */
  sunDir: [number, number, number];
  /** Starfield opacity (0 in daytime, up to 0.85 at twilight/night) */
  starAlpha: number;
  /** Default sky cycle position for stage mode */
  defaultSkyCycle: number;
}

export const WORLD_PALETTES: Record<WorldId, WorldPalette> = {
  dunes: {
    id: 'dunes',
    title: 'Sunlit Dunes',
    subtitle: 'Dawn over ancient sandstone',
    skyTop: '#2E3B59',
    skyMid: '#C97B63',
    skyHorizon: '#F7C99B',
    celestial: '#FFF6DC',
    celestialGlow: '#FFD699',
    mist: '#F3B88C',
    farLayer: '#B9786C',
    midLayer: '#8A5154',
    terrainCrest: '#F2B880',
    terrainMain: '#5C303D',
    terrainDeep: '#2A1724',
    archTop: '#F7D7B2',
    archFace: '#C47D64',
    archShade: '#693B43',
    heroBody: '#1D1420',
    scarfBase: '#F9E6C8',
    scarfFlow: '#FFD06B',
    accent: '#FFE08A',
    accentGlow: '#FFF4C7',
    hazard: '#260E18',
    hazardGlow: '#E85A4F',
    sunDir: [-0.55, 0.72, 0.42],
    starAlpha: 0.12,
    defaultSkyCycle: 0.15,
  },
  sanctum: {
    id: 'sanctum',
    title: 'Azure Sanctum',
    subtitle: 'Marble viaducts above the clouds',
    skyTop: '#1F5C7A',
    skyMid: '#5AA4B8',
    skyHorizon: '#DCEFEA',
    celestial: '#FFFFFF',
    celestialGlow: '#C6F0EE',
    mist: '#C7E7E6',
    farLayer: '#6DAFB8',
    midLayer: '#4B8696',
    terrainCrest: '#F7F3EA',
    terrainMain: '#2C5166',
    terrainDeep: '#172E3D',
    archTop: '#FBF7F0',
    archFace: '#D8CFC2',
    archShade: '#7A8E9E',
    heroBody: '#1A2433',
    scarfBase: '#F47C6A',
    scarfFlow: '#FF9E7D',
    accent: '#FF8570',
    accentGlow: '#FFD4C9',
    hazard: '#1B1A2B',
    hazardGlow: '#E04F5F',
    sunDir: [-0.42, 0.80, 0.43],
    starAlpha: 0.0,
    defaultSkyCycle: 0.45,
  },
  observatory: {
    id: 'observatory',
    title: 'Twilight Observatory',
    subtitle: 'Starlit monoliths & quiet aurora',
    skyTop: '#10142C',
    skyMid: '#372959',
    skyHorizon: '#AD6B87',
    celestial: '#F7F1E1',
    celestialGlow: '#E8D1FF',
    mist: '#754F7D',
    farLayer: '#4B366B',
    midLayer: '#30224C',
    terrainCrest: '#C9A4C7',
    terrainMain: '#1E1836',
    terrainDeep: '#0D0B1C',
    archTop: '#E2D0E8',
    archFace: '#6F588A',
    archShade: '#34274F',
    heroBody: '#0D0B18',
    scarfBase: '#8CE8E0',
    scarfFlow: '#FFE299',
    accent: '#7FEAE0',
    accentGlow: '#D4FFF9',
    hazard: '#12081A',
    hazardGlow: '#FF5E7E',
    sunDir: [-0.36, 0.74, 0.56],
    starAlpha: 0.85,
    defaultSkyCycle: 0.82,
  },
};

export const WORLD_ORDER: WorldId[] = ['dunes', 'sanctum', 'observatory'];

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

export function lerpHex(a: string, b: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round((ar + (br - ar) * clamped) * 255);
  const g = Math.round((ag + (bg - ag) * clamped) * 255);
  const bl = Math.round((ab + (bb - ab) * clamped) * 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/**
 * Smoothly blends between the three curated palettes for Endless Horizon's
 * continuous Dawn → Azure Day → Twilight Starlight cycle.
 */
export function sampleEndlessPalette(cycle: number): WorldPalette {
  const c = ((cycle % 1) + 1) % 1;
  let a: WorldPalette;
  let b: WorldPalette;
  let t: number;

  if (c < 1 / 3) {
    a = WORLD_PALETTES.dunes;
    b = WORLD_PALETTES.sanctum;
    t = c * 3;
  } else if (c < 2 / 3) {
    a = WORLD_PALETTES.sanctum;
    b = WORLD_PALETTES.observatory;
    t = (c - 1 / 3) * 3;
  } else {
    a = WORLD_PALETTES.observatory;
    b = WORLD_PALETTES.dunes;
    t = (c - 2 / 3) * 3;
  }

  // Smooth ease so each time of day lingers pleasantly before transitioning
  const s = t * t * (3 - 2 * t);
  const sunX = a.sunDir[0] + (b.sunDir[0] - a.sunDir[0]) * s;
  const sunY = a.sunDir[1] + (b.sunDir[1] - a.sunDir[1]) * s;
  const sunZ = a.sunDir[2] + (b.sunDir[2] - a.sunDir[2]) * s;
  const sunLen = Math.hypot(sunX, sunY, sunZ) || 1;

  return {
    id: s < 0.5 ? a.id : b.id,
    title: 'Endless Horizon',
    subtitle: 'Infinite sky & flow',
    skyTop: lerpHex(a.skyTop, b.skyTop, s),
    skyMid: lerpHex(a.skyMid, b.skyMid, s),
    skyHorizon: lerpHex(a.skyHorizon, b.skyHorizon, s),
    celestial: lerpHex(a.celestial, b.celestial, s),
    celestialGlow: lerpHex(a.celestialGlow, b.celestialGlow, s),
    mist: lerpHex(a.mist, b.mist, s),
    farLayer: lerpHex(a.farLayer, b.farLayer, s),
    midLayer: lerpHex(a.midLayer, b.midLayer, s),
    terrainCrest: lerpHex(a.terrainCrest, b.terrainCrest, s),
    terrainMain: lerpHex(a.terrainMain, b.terrainMain, s),
    terrainDeep: lerpHex(a.terrainDeep, b.terrainDeep, s),
    archTop: lerpHex(a.archTop, b.archTop, s),
    archFace: lerpHex(a.archFace, b.archFace, s),
    archShade: lerpHex(a.archShade, b.archShade, s),
    heroBody: lerpHex(a.heroBody, b.heroBody, s),
    scarfBase: lerpHex(a.scarfBase, b.scarfBase, s),
    scarfFlow: lerpHex(a.scarfFlow, b.scarfFlow, s),
    accent: lerpHex(a.accent, b.accent, s),
    accentGlow: lerpHex(a.accentGlow, b.accentGlow, s),
    hazard: lerpHex(a.hazard, b.hazard, s),
    hazardGlow: lerpHex(a.hazardGlow, b.hazardGlow, s),
    sunDir: [sunX / sunLen, sunY / sunLen, sunZ / sunLen],
    starAlpha: a.starAlpha + (b.starAlpha - a.starAlpha) * s,
    defaultSkyCycle: c,
  };
}
