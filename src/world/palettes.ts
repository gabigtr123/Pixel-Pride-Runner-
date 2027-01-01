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
    subtitle: 'Golden ruins & obsidian sentinels',
    skyTop: '#1A1635',
    skyMid: '#C84B31',
    skyHorizon: '#FFAE42',
    celestial: '#FFF6D6',
    celestialGlow: '#FF9E2C',
    mist: '#D96B38',
    farLayer: '#6E2E35',
    midLayer: '#421C26',
    terrainCrest: '#F2B872',
    terrainMain: '#784430',
    terrainDeep: '#1D1014',
    archTop: '#F5CA8C',
    archFace: '#9E5D3F',
    archShade: '#3D201B',
    heroBody: '#16131E',
    scarfBase: '#D92638',
    scarfFlow: '#FFB703',
    accent: '#FFBE0B',
    accentGlow: '#FFF0A8',
    hazard: '#1E0A10',
    hazardGlow: '#FF4D4D',
    sunDir: [-0.45, 0.55, 0.70],
    starAlpha: 0.15,
    defaultSkyCycle: 0.15,
  },
  sanctum: {
    id: 'sanctum',
    title: 'Azure Sanctum',
    subtitle: 'Cobalt viaducts & winged guardians',
    skyTop: '#0E3B59',
    skyMid: '#2D7D9A',
    skyHorizon: '#F9C784',
    celestial: '#FFF8E7',
    celestialGlow: '#FFD08A',
    mist: '#4E8FA3',
    farLayer: '#285970',
    midLayer: '#1B3F52',
    terrainCrest: '#EFE5D1',
    terrainMain: '#475D6E',
    terrainDeep: '#13212B',
    archTop: '#F5EFE2',
    archFace: '#8C9AA3',
    archShade: '#2F4352',
    heroBody: '#141D2B',
    scarfBase: '#F25C3B',
    scarfFlow: '#FFA62B',
    accent: '#FF9F1C',
    accentGlow: '#FFE699',
    hazard: '#191626',
    hazardGlow: '#FF4D6D',
    sunDir: [-0.38, 0.68, 0.62],
    starAlpha: 0.0,
    defaultSkyCycle: 0.45,
  },
  observatory: {
    id: 'observatory',
    title: 'Twilight Observatory',
    subtitle: 'Astral marble, aurora & monoliths',
    skyTop: '#060A1C',
    skyMid: '#122447',
    skyHorizon: '#2D6B7E',
    celestial: '#E8F7FF',
    celestialGlow: '#6BF0E8',
    mist: '#16314A',
    farLayer: '#162542',
    midLayer: '#0E182E',
    terrainCrest: '#92ADC9',
    terrainMain: '#242F47',
    terrainDeep: '#090D1A',
    archTop: '#B5C8DE',
    archFace: '#384663',
    archShade: '#141C2E',
    heroBody: '#0C101E',
    scarfBase: '#00E5FF',
    scarfFlow: '#8CF7FF',
    accent: '#38F2FF',
    accentGlow: '#C9FFF9',
    hazard: '#18091F',
    hazardGlow: '#FF3CAC',
    sunDir: [-0.32, 0.62, 0.72],
    starAlpha: 0.92,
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
