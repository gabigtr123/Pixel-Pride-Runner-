import type { WorldId } from '../core/types.ts';

/**
 * Hand-tuned indie pixel-art palettes (inspired by Celeste, Dead Cells & Katana ZERO).
 * Every color ramp uses hue-shifted shadows (cooler/deeper) and highlights (warmer/brighter)
 * so sky, parallax ruins, autotiled stone, props, and characters share one cohesive world.
 */
export interface PixelBiomePalette {
  id: WorldId;
  // 6-stop dithered sky gradient (top -> horizon)
  sky: [string, string, string, string, string, string];
  // Celestial disc
  sunCore: string;
  sunHalo: string;
  sunYFrac: number;
  // Clouds
  cloudLight: string;
  cloudMid: string;
  cloudShadow: string;
  // 3 Parallax silhouette layers (far -> mid -> near)
  farMountain: string;
  farHighlight: string;
  midRuins: string;
  midWindow: string;
  nearRuins: string;
  mistColor: string;
  // Autotiled terrain & platform stone ramp
  outline: string;
  capLight: string;
  capMid: string;
  capShadow: string;
  brickLight: string;
  brickMid: string;
  brickDark: string;
  mortar: string;
  deepVoid: string;
  trimAccent: string;
  foliageLight: string;
  foliageDark: string;
  // Props, torches, portals, particles
  torchCore: string;
  torchMid: string;
  torchGlow: string;
  crystalLight: string;
  crystalMid: string;
  crystalDark: string;
  ribbonGlow: string;
  portalCore: string;
  portalRing: string;
  emberColor: string;
  waterColor: string;
  waterFoam: string;
  hasStars: boolean;
  hasWaterfalls: boolean;
}

export const PIXEL_BIOMES: Record<WorldId, PixelBiomePalette> = {
  // GOLDEN DUSK CITADEL (Dead Cells Ramparts + Katana ZERO Sunset)
  dunes: {
    id: 'dunes',
    sky: ['#1e132d', '#3a1d3d', '#6e2c44', '#b04842', '#e07a47', '#f7be6d'],
    sunCore: '#fff6d6',
    sunHalo: '#ffbe6b',
    sunYFrac: 0.44,
    cloudLight: '#ffd89b',
    cloudMid: '#d96b52',
    cloudShadow: '#6b2a45',
    farMountain: '#4d233d',
    farHighlight: '#8c3b4a',
    midRuins: '#331930',
    midWindow: '#ffae52',
    nearRuins: '#221124',
    mistColor: 'rgba(247, 174, 98, 0.20)',
    outline: '#120917',
    capLight: '#f5c77e',
    capMid: '#cf824c',
    capShadow: '#874338',
    brickLight: '#73383a',
    brickMid: '#4f2431',
    brickDark: '#301524',
    mortar: '#1a0c19',
    deepVoid: '#120814',
    trimAccent: '#e69d50',
    foliageLight: '#d97a41',
    foliageDark: '#6e2b36',
    torchCore: '#fff7d6',
    torchMid: '#ff9e3d',
    torchGlow: 'rgba(255, 168, 68, 0.26)',
    crystalLight: '#fff0a6',
    crystalMid: '#ff9642',
    crystalDark: '#a82c42',
    ribbonGlow: '#ffcf6b',
    portalCore: '#fff8d6',
    portalRing: '#ffad42',
    emberColor: '#ffd275',
    waterColor: '#5c3c5c',
    waterFoam: '#f5c77e',
    hasStars: false,
    hasWaterfalls: false,
  },

  // MOONLIT SUNKEN SANCTUM (Celeste Reflection + Dead Cells Promenade)
  sanctum: {
    id: 'sanctum',
    sky: ['#0b1526', '#12263d', '#1c4059', '#2b6175', '#4c8f99', '#8cc7bd'],
    sunCore: '#e8fff9',
    sunHalo: '#7be8d8',
    sunYFrac: 0.34,
    cloudLight: '#c2f2e8',
    cloudMid: '#589da6',
    cloudShadow: '#234a61',
    farMountain: '#1b3d54',
    farHighlight: '#3a7585',
    midRuins: '#132a3d',
    midWindow: '#6ef7e4',
    nearRuins: '#0c1c2b',
    mistColor: 'rgba(122, 224, 214, 0.18)',
    outline: '#070f1a',
    capLight: '#9be0c8',
    capMid: '#4f998b',
    capShadow: '#28575c',
    brickLight: '#335d6e',
    brickMid: '#1f3d4f',
    brickDark: '#122636',
    mortar: '#091421',
    deepVoid: '#060c14',
    trimAccent: '#5cf2d6',
    foliageLight: '#59bf96',
    foliageDark: '#1f5e53',
    torchCore: '#e3fffc',
    torchMid: '#42e8d5',
    torchGlow: 'rgba(72, 240, 218, 0.26)',
    crystalLight: '#d4fffc',
    crystalMid: '#3be3e3',
    crystalDark: '#176b87',
    ribbonGlow: '#6bf7eb',
    portalCore: '#e8fffc',
    portalRing: '#3ee8d8',
    emberColor: '#8cfce9',
    waterColor: '#2e869c',
    waterFoam: '#b8f7f0',
    hasStars: true,
    hasWaterfalls: true,
  },

  // NEON-ASTRAL OBSERVATORY (Katana ZERO Chinatown + Celeste Old Site)
  observatory: {
    id: 'observatory',
    sky: ['#070612', '#100c26', '#1e1440', '#361c5c', '#5e2775', '#9c3d82'],
    sunCore: '#fff0f8',
    sunHalo: '#ff70c8',
    sunYFrac: 0.30,
    cloudLight: '#e384b8',
    cloudMid: '#6d2e78',
    cloudShadow: '#2b1547',
    farMountain: '#241442',
    farHighlight: '#5c2b78',
    midRuins: '#170d2e',
    midWindow: '#ff5eb8',
    nearRuins: '#0e081f',
    mistColor: 'rgba(176, 78, 204, 0.18)',
    outline: '#06040d',
    capLight: '#d98ee6',
    capMid: '#7d4499',
    capShadow: '#422061',
    brickLight: '#3c265e',
    brickMid: '#241640',
    brickDark: '#150c29',
    mortar: '#0a0617',
    deepVoid: '#05030c',
    trimAccent: '#6ef3ff',
    foliageLight: '#ff66b5',
    foliageDark: '#691b5c',
    torchCore: '#fff0fa',
    torchMid: '#ff4da6',
    torchGlow: 'rgba(255, 77, 166, 0.28)',
    crystalLight: '#d6fcff',
    crystalMid: '#5ce6ff',
    crystalDark: '#363ea8',
    ribbonGlow: '#73f4ff',
    portalCore: '#ffffff',
    portalRing: '#ff5ec4',
    emberColor: '#78f5ff',
    waterColor: '#482873',
    waterFoam: '#e699ff',
    hasStars: true,
    hasWaterfalls: false,
  },
};
