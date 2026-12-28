import { BIOMES, GROUND_Y, MAX_PARTICLES } from '../../constants';
import { buildCustomSpriteSet } from '../../creator';
import {
  BOSS_AUTOMATON_PALETTE,
  BOSS_AUTOMATON_SPRITE,
  BOSS_BEETLE_PALETTE,
  BOSS_BEETLE_SPRITE,
  BOSS_DRONE_PALETTE,
  BOSS_DRONE_SPRITE,
  BOSS_GOLEM_PALETTE,
  BOSS_GOLEM_SPRITE,
  BOSS_KRAKEN_PALETTE,
  BOSS_KRAKEN_SPRITE,
  BOSS_KRAMPUS_PALETTE,
  BOSS_KRAMPUS_SPRITE,
  BOSS_OMEGA_PALETTE,
  BOSS_OMEGA_SPRITE,
  BOSS_WYRM_PALETTE,
  BOSS_WYRM_SPRITE,
  CHARACTER_SPRITES,
  DOUBLE_STAR_PALETTE,
  DOUBLE_STAR_SPRITE,
  GIFT_PALETTE,
  GIFT_SPRITE,
  HEART_PALETTE,
  HEART_SPRITE,
  HOPPER_CROUCH,
  HOPPER_IDLE,
  HOPPER_PALETTE,
  MAGNET_PALETTE,
  MAGNET_SPRITE,
  PET_CYBER_CAT_PALETTE,
  PET_CYBER_CAT_SPRITE,
  PET_DRAGON_PALETTE,
  PET_DRAGON_SPRITE,
  PET_FOX_PALETTE,
  PET_FOX_SPRITE,
  PET_OWL_PALETTE,
  PET_OWL_SPRITE,
  PET_PHOENIX_PALETTE,
  PET_PHOENIX_SPRITE,
  PET_REINDEER_PALETTE,
  PET_REINDEER_SPRITE,
  SHIELD_PALETTE,
  SHIELD_SPRITE,
  SLOWMO_PALETTE,
  SLOWMO_SPRITE,
  SWOOPER_DOWN,
  SWOOPER_PALETTE,
  SWOOPER_UP,
  TURBO_DASH_PALETTE,
  TURBO_DASH_SPRITE,
  XMAS_HOPPER_CROUCH,
  XMAS_HOPPER_IDLE,
  XMAS_HOPPER_PALETTE,
  XMAS_SWOOPER_DOWN,
  XMAS_SWOOPER_PALETTE,
  XMAS_SWOOPER_UP,
  type PixelGrid,
} from '../../sprites';
import type { BiomePalette, BossKind, GameState } from '../../types';
import { getSmoothWorldScroll } from '../backdropRenderer';
import {
  mixRgb,
  mixRgbInto,
  parseHexRgb,
  scaleRgb,
  scaleRgbInto,
  worldYFrom2D,
  type RGB,
} from './math3d';
import {
  BOSS_VOXEL_PROFILE,
  buildVoxelSpriteModel,
  HAZARD_VOXEL_PROFILE,
  HERO_VOXEL_PROFILE,
  PET_VOXEL_PROFILE,
  PICKUP_VOXEL_PROFILE,
  type VoxelExtrudeProfile,
} from './voxelizer';
import type { Sky3DParams, VoxelBatchWriter } from './webgl3dRenderer';

export interface Scene3DFlags {
  winterTheme: boolean;
  christmasTheme: boolean;
  neonTheme: boolean;
  plasticTheme: boolean;
  nightFactor: number;
}

const PLASTIC_PALETTE: ReadonlyArray<RGB> = [
  parseHexRgb('#E42A2A'), // Classic Red
  parseHexRgb('#1E6CE0'), // Classic Royal Blue
  parseHexRgb('#F8C818'), // Classic Yellow
  parseHexRgb('#24B444'), // Classic Green
  parseHexRgb('#F47818'), // Bright Orange
  parseHexRgb('#F2F5FA'), // Crisp White
];

const NEON_HOPPER_PALETTE: Record<string, string> = {
  K: '#0A051E',
  G: '#00F5FF',
  g: '#0088C8',
  L: '#B8FFFF',
  W: '#FFFFFF',
  R: '#FF2E97',
  Y: '#FFE848',
};

const NEON_SWOOPER_PALETTE: Record<string, string> = {
  K: '#0A051E',
  P: '#C838FF',
  p: '#5C14A8',
  L: '#FF6CE6',
  E: '#00F5FF',
  R: '#FF2E97',
};

const PLASTIC_HOPPER_PALETTE: Record<string, string> = {
  K: '#142038',
  G: '#24C448',
  g: '#189634',
  L: '#78F48C',
  W: '#FFFFFF',
  R: '#E82C2C',
  Y: '#F8C818',
};

const PLASTIC_SWOOPER_PALETTE: Record<string, string> = {
  K: '#142038',
  P: '#1E6CE0',
  p: '#1248A0',
  L: '#68B4FF',
  E: '#F8C818',
  R: '#E82C2C',
};

const GHOST_HOLO_PALETTE: Record<string, string> = {
  K: '#0E4878',
  H: '#48E8FF',
  h: '#B8FFFF',
  V: '#FFFFFF',
  S: '#78F4FF',
  R: '#38C8FF',
  r: '#1E88C8',
  T: '#98FAFF',
  t: '#48C8F0',
  B: '#2078B8',
  O: '#68F0FF',
  o: '#2888C8',
};

// Scratch RGB structs for zero-allocation hot loops
const SCRATCH_RGB_A: RGB = { r: 0, g: 0, b: 0 };
const SCRATCH_RGB_B: RGB = { r: 0, g: 0, b: 0 };
const SNOW_WHITE: RGB = { r: 0.94, g: 0.97, b: 1.0 };
const CLOUD_NIGHT: RGB = { r: 0.32, g: 0.40, b: 0.62 };
const CLOUD_SUNSET: RGB = { r: 1.0, g: 0.86, b: 0.74 };
const CLOUD_DAY_BRIGHT: RGB = { r: 0.99, g: 0.99, b: 1.0 };

function hashInt(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

function getBossVisual(kind: BossKind): { grid: PixelGrid; palette: Record<string, string> } {
  switch (kind) {
    case 'golem':
      return { grid: BOSS_GOLEM_SPRITE, palette: BOSS_GOLEM_PALETTE };
    case 'drone':
      return { grid: BOSS_DRONE_SPRITE, palette: BOSS_DRONE_PALETTE };
    case 'wyrm':
      return { grid: BOSS_WYRM_SPRITE, palette: BOSS_WYRM_PALETTE };
    case 'krampus':
      return { grid: BOSS_KRAMPUS_SPRITE, palette: BOSS_KRAMPUS_PALETTE };
    case 'kraken':
      return { grid: BOSS_KRAKEN_SPRITE, palette: BOSS_KRAKEN_PALETTE };
    case 'automaton':
      return { grid: BOSS_AUTOMATON_SPRITE, palette: BOSS_AUTOMATON_PALETTE };
    case 'omega':
      return { grid: BOSS_OMEGA_SPRITE, palette: BOSS_OMEGA_PALETTE };
    default:
      return { grid: BOSS_BEETLE_SPRITE, palette: BOSS_BEETLE_PALETTE };
  }
}

function getPetVisual(petId: GameState['petId']): { grid: PixelGrid; palette: Record<string, string> } | null {
  switch (petId) {
    case 'fox':
      return { grid: PET_FOX_SPRITE, palette: PET_FOX_PALETTE };
    case 'owl':
      return { grid: PET_OWL_SPRITE, palette: PET_OWL_PALETTE };
    case 'dragon':
      return { grid: PET_DRAGON_SPRITE, palette: PET_DRAGON_PALETTE };
    case 'reindeer':
      return { grid: PET_REINDEER_SPRITE, palette: PET_REINDEER_PALETTE };
    case 'cyberCat':
      return { grid: PET_CYBER_CAT_SPRITE, palette: PET_CYBER_CAT_PALETTE };
    case 'phoenix':
      return { grid: PET_PHOENIX_SPRITE, palette: PET_PHOENIX_PALETTE };
    default:
      return null;
  }
}

/**
 * Resolves the active 3D diorama biome archetype, strictly matching `BIOMES` in `constants.ts`:
 * 0: Highland Meadows, 1: Pyramid Canyon, 2: Starlight Citadel, 3: Crystal Peaks,
 * 4: Frost Tundra, 5: Volcanic Forge, 6: Cyber Skyway, 7: Sunken Atlantis,
 * 8: Clockwork Skyship, 9: Astral Citadel.
 */
export function getBiomeArchetype(state: GameState, flags: Scene3DFlags): string {
  if (flags.plasticTheme) return 'plastic';
  if (flags.neonTheme) return 'neon';
  if (flags.christmasTheme) return 'christmas';
  if (flags.winterTheme) return 'winter';
  const biomeIdx = ((state.zoneIndex % BIOMES.length) + BIOMES.length) % BIOMES.length;
  switch (biomeIdx) {
    case 0:
      return 'highlands';
    case 1:
      return 'canyon';
    case 2:
      return 'starlight';
    case 3:
      return 'peaks';
    case 4:
      return 'frost';
    case 5:
      return 'volcanic';
    case 6:
      return 'cyber';
    case 7:
      return 'atlantis';
    case 8:
      return 'clockwork';
    case 9:
      return 'astral';
    default:
      return 'highlands';
  }
}

/**
 * Computes rich atmospheric sky, sun/moon arc, cool sky-tinted hemisphere bounce,
 * dynamic Hero/Boss local lights, bloom/tilt-shift tuning, and distance fog.
 */
export function computeSky3DParams(
  state: GameState,
  biome: BiomePalette,
  flags: Scene3DFlags,
): Sky3DParams {
  const { winterTheme, christmasTheme, neonTheme, plasticTheme, nightFactor } = flags;
  const nf = Math.max(0, Math.min(1, nightFactor));
  const flash = Math.max(0, Math.min(1, state.weather.lightningFlash));
  const archetype = getBiomeArchetype(state, flags);
  const isVolcanic = archetype === 'volcanic';
  const isNeon = archetype === 'neon' || archetype === 'cyber';
  const isSnowy = archetype === 'winter' || archetype === 'christmas' || archetype === 'frost' || archetype === 'peaks';

  const nightTop = parseHexRgb('#060A1E');
  const nightMid = parseHexRgb('#101C42');
  const nightHor = parseHexRgb('#1E3264');

  let skyTop = neonTheme
    ? parseHexRgb('#050214')
    : mixRgb(parseHexRgb(biome.skyTop), nightTop, nf * 0.80);
  let skyMid = neonTheme
    ? parseHexRgb('#16083C')
    : mixRgb(parseHexRgb(biome.skyMid), nightMid, nf * 0.76);
  let skyHorizon = neonTheme
    ? parseHexRgb('#460E74')
    : mixRgb(parseHexRgb(biome.skyHorizon), nightHor, nf * 0.66);

  // Warm golden-hour sunset glow around nf = 0.5
  const sunsetBell = Math.sin(nf * Math.PI);
  if (!neonTheme && !christmasTheme && sunsetBell > 0.1) {
    const duskGlow = parseHexRgb('#FF8E52');
    skyHorizon = mixRgb(skyHorizon, duskGlow, sunsetBell * 0.38);
    skyMid = mixRgb(skyMid, parseHexRgb('#9C446C'), sunsetBell * 0.22);
  }

  // Storm/fog atmospheric softening
  if (state.weather.fogDensity > 0.05) {
    const fogTint = mixRgb(parseHexRgb('#B8D0E4'), parseHexRgb('#22304C'), nf * 0.75);
    skyHorizon = mixRgb(skyHorizon, fogTint, state.weather.fogDensity * 0.52);
  }
  if (flash > 0.02) {
    const boltWhite = { r: 0.94, g: 0.97, b: 1.0 };
    skyTop = mixRgb(skyTop, boltWhite, flash * 0.55);
    skyMid = mixRgb(skyMid, boltWhite, flash * 0.65);
    skyHorizon = mixRgb(skyHorizon, boltWhite, flash * 0.72);
  }

  // Crisp 48-degree diorama sun arc — casts distinct miniature shadows across the track
  const sunAngle = nf * Math.PI;
  const sunX = 0.38 - Math.sin(sunAngle) * 0.16;
  const sunY = neonTheme ? 0.76 : 0.86 - sunsetBell * 0.20;
  const sunZ = 0.32;

  const daySunCol = plasticTheme
    ? { r: 1.06, g: 1.03, b: 0.96 }
    : mixRgb({ r: 1.08, g: 1.00, b: 0.86 }, { r: 1.08, g: 0.68, b: 0.40 }, sunsetBell * 0.68);
  const moonSunCol = { r: 0.60, g: 0.78, b: 1.08 };
  let sunColor = neonTheme
    ? { r: 0.94, g: 0.70, b: 1.12 }
    : mixRgb(daySunCol, moonSunCol, nf);
  if (flash > 0.02) {
    sunColor = mixRgb(sunColor, { r: 1.35, g: 1.42, b: 1.55 }, flash * 0.7);
  }

  // Cool luminous sky-tinted hemisphere bounce + clean harmonized ground bounce (zero muddy brown shadows!)
  const ambientSky = isNeon
    ? { r: 0.38, g: 0.32, b: 0.78 }
    : mixRgb(skyMid, { r: 0.64, g: 0.82, b: 1.0 }, 0.48);
  const ambientGround = isNeon
    ? { r: 0.24, g: 0.10, b: 0.44 }
    : isVolcanic
      ? { r: 0.72, g: 0.28, b: 0.14 }
      : mixRgb(parseHexRgb(biome.grassTop), skyHorizon, 0.45);

  const flowActive = state.flowOverdriveTimer > 0;
  const rimColor = flowActive
    ? parseHexRgb('#FFE05C')
    : isNeon
      ? parseHexRgb('#00F5FF')
      : isVolcanic
        ? parseHexRgb('#FF7838')
        : christmasTheme || winterTheme || archetype === 'frost'
          ? parseHexRgb('#A8EEFF')
          : mixRgb(parseHexRgb(biome.celestialColor), parseHexRgb('#78C8FF'), nf * 0.7);
  const rimStrength = flowActive ? 0.68 : isNeon ? 0.56 : plasticTheme ? 0.34 : 0.38;

  const biomeIdx = ((state.zoneIndex % BIOMES.length) + BIOMES.length) % BIOMES.length;
  const showAurora =
    winterTheme || christmasTheme || biomeIdx === 3 || biomeIdx === 4 || biomeIdx === 9
      ? Math.max(winterTheme || christmasTheme || biomeIdx === 4 ? 0.62 : 0.35, nf * 0.92)
      : 0;

  const celestialMode = neonTheme
    ? 3
    : biome.celestialType === 'moon' || nf > 0.65
      ? 2
      : biome.celestialType === 'sunset' || sunsetBell > 0.55
        ? 1
        : 0;

  // Gate night-cycle star fade-in cleanly so bright blue daytime skies never show stray stars!
  const nightStarFade = nf > 0.36 ? Math.min(1, (nf - 0.36) / 0.42) * 0.95 : 0;
  const starAlpha = Math.max(biome.starAlpha, neonTheme ? 0.92 : nightStarFade);
  const fogDensity =
    0.0019 + state.weather.fogDensity * 0.0042 + (isNeon ? 0.0005 : 0);

  // Dynamic Hero local point light (illuminates nearby track/platforms during Flow, Dash, Shield, Night, Neon!)
  const p = state.player;
  const heroX = p.x + p.width * 0.5;
  const heroY = worldYFrom2D(p.y - p.height * 0.55);
  const heroGlowActive =
    flowActive ||
    p.dashTimer > 0 ||
    p.turboDashTimer > 0 ||
    p.shieldActive ||
    isNeon ||
    nf > 0.45;
  const heroLightColor = flowActive || p.turboDashTimer > 0
    ? { r: 1.0, g: 0.85, b: 0.32 }
    : p.dashTimer > 0 || p.shieldActive || isNeon
      ? { r: 0.28, g: 0.92, b: 1.0 }
      : { r: 1.0, g: 0.88, b: 0.65 };
  const heroLightRadius = flowActive
    ? 68
    : p.dashTimer > 0 || p.turboDashTimer > 0
      ? 58
      : heroGlowActive
        ? 44
        : 0;

  // Dynamic Accent point light (Boss cosmic/lava aura OR glowing foreground Volcanic magma)
  let accentLightPos: { x: number; y: number; z: number } | undefined;
  let accentLightColor: RGB | undefined;
  let accentLightRadius = 0;
  if (state.boss) {
    const b = state.boss;
    accentLightPos = {
      x: b.x + b.width * 0.5,
      y: worldYFrom2D(b.y + b.height * 0.5),
      z: 6,
    };
    accentLightColor =
      b.kind === 'omega'
        ? { r: 0.95, g: 0.28, b: 1.0 }
        : b.kind === 'krampus'
          ? { r: 0.45, g: 0.88, b: 1.0 }
          : b.enraged
            ? { r: 1.0, g: 0.26, b: 0.38 }
            : { r: 1.0, g: 0.58, b: 0.24 };
    accentLightRadius = b.kind === 'omega' || b.enraged ? 96 : 68;
  } else if (isVolcanic) {
    accentLightPos = { x: heroX + 60, y: -10, z: 22 };
    accentLightColor = { r: 1.0, g: 0.42, b: 0.12 };
    accentLightRadius = 82;
  }

  const bloomStrength = isNeon
    ? 0.54
    : isVolcanic || archetype === 'astral'
      ? 0.44
      : flowActive
        ? 0.46
        : 0.28 + nf * 0.14;
  const tiltShiftStrength = isNeon ? 0.34 : 0.42;
  const waterShimmer = !isNeon && !plasticTheme && !isVolcanic && !isSnowy ? 1.0 : archetype === 'atlantis' ? 1.0 : 0.0;

  return {
    skyTop,
    skyMid,
    skyHorizon,
    fogColor: skyHorizon,
    celestialColor: parseHexRgb(biome.celestialColor),
    celestialMode,
    starAlpha,
    auroraAlpha: showAurora,
    nightFactor: nf,
    elapsed: state.elapsed,
    sunDir: { x: sunX, y: sunY, z: sunZ },
    sunColor,
    ambientSky,
    ambientGround,
    rimColor,
    rimStrength,
    fogDensity,
    heroLightPos: heroGlowActive ? { x: heroX, y: heroY, z: 8 } : undefined,
    heroLightColor: heroGlowActive ? heroLightColor : undefined,
    heroLightRadius,
    accentLightPos,
    accentLightColor,
    accentLightRadius,
    bloomStrength,
    tiltShiftStrength,
    chromaticFlash: Math.max(0, Math.min(1, state.camera.chromaticFlash)),
    waterShimmer,
  };
}

/**
 * Emits a cached sculpted 3D voxel sprite model into the batch at world position (baseX, baseY, baseZ),
 * using flat scalar parameters for zero per-call heap allocations.
 */
function emitVoxelSprite(
  batch: VoxelBatchWriter,
  grid: PixelGrid,
  palette: Record<string, string>,
  profile: VoxelExtrudeProfile,
  baseX: number,
  baseY: number,
  baseZ: number,
  pixelScaleX: number,
  pixelScaleY: number,
  depthScale: number,
  rotY = 0,
  rotZ = 0,
  whiteFlash = false,
  emissiveBoost = 0,
  glossBoost = 0,
): void {
  const model = buildVoxelSpriteModel(grid, palette, profile);
  const halfW = model.width * 0.5;

  const cosZ = rotZ !== 0 ? Math.cos(rotZ) : 1;
  const sinZ = rotZ !== 0 ? Math.sin(rotZ) : 0;
  const cosY = rotY !== 0 ? Math.cos(rotY) : 1;
  const sinY = rotY !== 0 ? Math.sin(rotY) : 0;
  const pivotY = model.height * pixelScaleY * 0.45;

  const spans = model.spans;
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i];
    const lx = (s.cx - halfW) * pixelScaleX;
    const ly = s.cy * pixelScaleY - pivotY;
    const lz = s.cz * depthScale;

    // Rotate local span center around Z (tilt/ko) then Y (spin)
    const rx = lx * cosZ - ly * sinZ;
    const ry = lx * sinZ + ly * cosZ;
    const fx = rx * cosY + lz * sinY;
    const fz = -rx * sinY + lz * cosY;

    const r = whiteFlash ? 1.0 : s.r;
    const g = whiteFlash ? 1.0 : s.g;
    const b = whiteFlash ? 1.0 : s.b;
    const em = whiteFlash ? 0.92 : Math.min(1, s.emissive + emissiveBoost);
    const gl = Math.min(0.95, s.gloss + glossBoost);

    batch.addBox(
      baseX + fx,
      baseY + pivotY + ry,
      baseZ + fz,
      s.sx * pixelScaleX * 1.01,
      s.sy * pixelScaleY * 1.01,
      s.sz * depthScale,
      r,
      g,
      b,
      em,
      gl,
      rotY,
      rotZ,
      0,
    );
  }
}

/**
 * Rotates a local hero-head offset (lx, ly) around the hero's center pivot (px, pivotY) by rotZ,
 * ensuring hats and Plastic minifigure head studs stay locked onto the hero during jumps, tilts, and KO spins!
 */
function addRotatedHeroPiece(
  batch: VoxelBatchWriter,
  kind: 'box' | 'pyramid' | 'prism',
  px: number,
  pivotY: number,
  lx: number,
  ly: number,
  lz: number,
  sx: number,
  sy: number,
  sz: number,
  r: number,
  g: number,
  b: number,
  emissive: number,
  gloss: number,
  rotZ: number,
  rotY = 0,
): void {
  const cosZ = rotZ !== 0 ? Math.cos(rotZ) : 1;
  const sinZ = rotZ !== 0 ? Math.sin(rotZ) : 0;
  const wx = px + lx * cosZ - ly * sinZ;
  const wy = pivotY + lx * sinZ + ly * cosZ;
  if (kind === 'pyramid') {
    batch.addPyramid(wx, wy, lz, sx, sy, sz, r, g, b, emissive, gloss, rotY, rotZ, 0);
  } else if (kind === 'prism') {
    batch.addPrism(wx, wy, lz, sx, sy, sz, r, g, b, emissive, gloss, rotY, rotZ, 0);
  } else {
    batch.addBox(wx, wy, lz, sx, sy, sz, r, g, b, emissive, gloss, rotY, rotZ, 0);
  }
}

function emitTrackAndDiorama(
  batch: VoxelBatchWriter,
  state: GameState,
  biome: BiomePalette,
  flags: Scene3DFlags,
  smoothScroll: number,
): void {
  const archetype = getBiomeArchetype(state, flags);
  const grass = parseHexRgb(biome.grassTop);
  const trim = parseHexRgb(biome.grassTrim);
  const dirt = parseHexRgb(biome.dirtMain);
  const dirtDark = parseHexRgb(biome.dirtDark);
  const dirtAccent = parseHexRgb(biome.dirtAccent);
  const farMtn = parseHexRgb(biome.farMountain);
  const nearHill = parseHexRgb(biome.nearHill);
  const ruin = parseHexRgb(biome.ruinColor);
  const ruinHi = parseHexRgb(biome.ruinHighlight);
  const cloudMain = parseHexRgb(biome.cloudMain);

  const isNeon = archetype === 'neon' || archetype === 'cyber';
  const isPlastic = archetype === 'plastic';
  const isSnowy = archetype === 'winter' || archetype === 'christmas' || archetype === 'frost' || archetype === 'peaks';
  const isAtlantis = archetype === 'atlantis';
  const isVolcanic = archetype === 'volcanic';
  const isAstral = archetype === 'astral';

  const topGloss = isPlastic ? 0.84 : isSnowy || state.weather.wetness > 0.25 ? 0.72 : isNeon ? 0.65 : 0.18;

  // ---- 1. Continuous 3D Elevated Causeway / Highway Track (z in [-16, +16]) ----
  // Extended far along +X so Chase view never sees an abrupt track cutoff!
  const tileW = 28;
  const baseTrackTile = Math.floor(smoothScroll / tileW);
  const tileOffset = -(smoothScroll - baseTrackTile * tileW);

  for (let i = -7; i <= 36; i++) {
    const worldTile = baseTrackTile + i;
    const cx = i * tileW + tileOffset + tileW * 0.5;
    const alt = (worldTile & 1) === 0;

    if (isPlastic) {
      // Interlocking glossy ABS toy-brick highway with cylindrical LEGO studs!
      const brickCol = PLASTIC_PALETTE[((worldTile % 6) + 6) % 6];
      const topCol = alt ? parseHexRgb('#28B848') : parseHexRgb('#22A640');
      batch.addBox(cx, -1.6, 0, tileW - 0.3, 3.2, 32, topCol.r, topCol.g, topCol.b, 0, 0.85);
      batch.addBox(cx, -10.5, 0, tileW - 0.5, 14.5, 31.2, brickCol.r, brickCol.g, brickCol.b, 0, 0.78);
      const lowerCol = PLASTIC_PALETTE[(((worldTile + 2) % 6) + 6) % 6];
      batch.addBox(cx, -26.5, 0, tileW - 0.5, 17.5, 30.4, lowerCol.r, lowerCol.g, lowerCol.b, 0, 0.72);
      for (let s = -1; s <= 1; s += 2) {
        batch.addPrism(cx - 7, 0.7, s * 12.2, 4.6, 1.5, 4.6, topCol.r * 1.06, topCol.g * 1.06, topCol.b * 1.06, 0, 0.9);
        batch.addPrism(cx + 7, 0.7, s * 12.2, 4.6, 1.5, 4.6, topCol.r * 1.06, topCol.g * 1.06, topCol.b * 1.06, 0, 0.9);
      }
    } else {
      const topShade = alt ? 1.0 : 0.94;
      const snowBlend = Math.min(1, state.weather.snowAccumulation * 0.7 + (archetype === 'frost' ? 0.5 : 0));
      const surfCol = snowBlend > 0.05 ? mixRgbInto(SCRATCH_RGB_A, grass, SNOW_WHITE, snowBlend) : grass;
      batch.addBox(
        cx,
        -1.6,
        0,
        tileW + 0.15,
        3.2,
        32,
        surfCol.r * topShade,
        surfCol.g * topShade,
        surfCol.b * topShade,
        isNeon ? 0.08 : 0,
        topGloss,
      );

      // Front & Back beveled curb rails
      const curbEmissive = isNeon ? 0.85 : isAstral ? 0.35 : isVolcanic ? 0.25 : 0;
      const curbCol = isNeon ? parseHexRgb('#00F5FF') : isVolcanic ? parseHexRgb('#FF5A24') : trim;
      batch.addBox(cx, -2.4, 16.4, tileW + 0.15, 3.6, 1.8, curbCol.r, curbCol.g, curbCol.b, curbEmissive, 0.5);
      batch.addBox(cx, -2.4, -16.4, tileW + 0.15, 3.6, 1.8, curbCol.r, curbCol.g, curbCol.b, curbEmissive, 0.5);

      // Deep stratified cliff body below the running lane
      const bodyCol = alt ? dirt : scaleRgbInto(SCRATCH_RGB_B, dirt, 0.93);
      batch.addBox(cx, -12.5, 0, tileW + 0.15, 18.5, 31.0, bodyCol.r, bodyCol.g, bodyCol.b, 0, 0.14);
      batch.addBox(cx, -29.0, 0, tileW + 0.15, 16.0, 30.2, dirtDark.r, dirtDark.g, dirtDark.b, 0, 0.1);

      // Architectural masonry brick accents on the front cliff face
      if (alt) {
        batch.addBox(
          cx - 5,
          -9.5,
          15.7,
          10.5,
          4.2,
          1.0,
          dirtAccent.r,
          dirtAccent.g,
          dirtAccent.b,
          isNeon ? 0.45 : isVolcanic ? 0.45 : 0,
          0.25,
        );
      } else {
        batch.addBox(
          cx + 5,
          -15.5,
          15.7,
          9.5,
          3.8,
          1.0,
          isNeon ? 1.0 : dirtAccent.r,
          isNeon ? 0.18 : dirtAccent.g,
          isNeon ? 0.59 : dirtAccent.b,
          isNeon ? 0.72 : 0,
          0.35,
        );
      }

      // Animated shoreline white foam voxels hugging the river edge along the viaduct!
      if (!isNeon && !isPlastic && !isVolcanic && !isSnowy && (worldTile & 1) === 0) {
        const foamPulse = Math.sin(state.elapsed * 3.4 + worldTile * 1.3) * 1.1;
        batch.addBox(cx, -26.8, 37.8 + foamPulse, 14 + foamPulse, 1.1, 2.8, 0.88, 0.97, 1.0, 0.18, 0.85);
      }

      // Road lane dashes / flowers
      if (isNeon) {
        batch.addBox(cx, 0.15, 0, 12, 0.4, 1.4, 1.0, 0.22, 0.62, 0.9, 0.8);
      } else if (!isSnowy && !isVolcanic && (worldTile % 3) === 0) {
        const flCol = (worldTile & 1) === 0 ? parseHexRgb('#FFE868') : parseHexRgb('#FF84B4');
        batch.addBox(cx + 4, 0.8, -13.5, 2.4, 1.8, 2.4, flCol.r, flCol.g, flCol.b, 0.14, 0.3);
      }
    }
  }

  // ---- 2. Extended Receding Valley / River / Lava / Synthwave Floor Planes ----
  // Wide enough (2400x260) to cover the ENTIRE Chase & Diorama FOV with zero void-triangle cutoff!
  if (isNeon) {
    const gridFloor = parseHexRgb('#060318');
    batch.addBox(420, -18, -130, 2400, 2, 240, gridFloor.r, gridFloor.g, gridFloor.b, 0, 0.5);
    batch.addBox(420, -24, 130, 2400, 2, 240, gridFloor.r, gridFloor.g, gridFloor.b, 0, 0.5);
    const gridSpacing = 36;
    const gridOff = -(smoothScroll % gridSpacing);
    for (let g = -6; g <= 34; g++) {
      const gx = g * gridSpacing + gridOff;
      batch.addBox(gx, -16.8, -110, 1.2, 0.4, 195, 0.62, 0.18, 1.0, 0.90, 0.8);
      batch.addBox(gx, -22.8, 110, 1.2, 0.4, 195, 0.0, 0.92, 1.0, 0.80, 0.8);
    }
    for (let z = -34; z >= -190; z -= 24) {
      batch.addBox(420, -16.8, z, 2200, 0.4, 1.2, 0.0, 0.96, 1.0, 0.92, 0.8);
    }
    for (let z = 34; z <= 190; z += 24) {
      batch.addBox(420, -22.8, z, 2200, 0.4, 1.2, 1.0, 0.18, 0.6, 0.84, 0.8);
    }
  } else if (isAtlantis) {
    const seaCol = parseHexRgb('#0E6888');
    batch.addBox(420, -19, -130, 2400, 2, 240, seaCol.r, seaCol.g, seaCol.b, 0.12, 0.94);
    batch.addBox(420, -24, 130, 2400, 2, 240, seaCol.r * 0.86, seaCol.g * 0.94, seaCol.b, 0.10, 0.95);
  } else if (isVolcanic) {
    const lavaCol = parseHexRgb('#FF5418');
    batch.addBox(420, -21, -130, 2400, 2, 240, lavaCol.r, lavaCol.g, lavaCol.b, 0.72, 0.6);
    batch.addBox(420, -25, 130, 2400, 2, 240, lavaCol.r * 0.92, lavaCol.g * 0.78, lavaCol.b, 0.58, 0.6);
  } else if (isPlastic) {
    const baseBlue = parseHexRgb('#1E6CE0');
    batch.addBox(420, -22, -130, 2400, 3, 240, baseBlue.r * 0.86, baseBlue.g * 0.92, baseBlue.b, 0, 0.84);
    batch.addBox(420, -26, 130, 2400, 3, 240, baseBlue.r * 0.78, baseBlue.g * 0.88, baseBlue.b, 0, 0.88);
  } else {
    const valleyCol = scaleRgb(nearHill, 0.80);
    const riverCol = isSnowy ? parseHexRgb('#92D2F2') : parseHexRgb('#2B8BC4');
    batch.addBox(420, -24, -130, 2400, 3, 240, valleyCol.r, valleyCol.g, valleyCol.b, 0, 0.12);
    // Stepped lower terrace hugging the front cliff + expansive shimmering river extending past Chase FOV!
    batch.addBox(420, -26, 26, 2400, 4, 24, valleyCol.r * 0.90, valleyCol.g * 0.94, valleyCol.b * 0.90, 0, 0.14);
    batch.addBox(420, -28.5, 146, 2400, 3, 224, riverCol.r, riverCol.g, riverCol.b, 0.04, 0.94);
  }

  // ---- 3. Mid-Ground 3D Trackside Biome Landmarks (z in [-56, -20]) ----
  const propSpan = 56;
  const basePropTile = Math.floor(smoothScroll / propSpan);
  const propOffset = -(smoothScroll - basePropTile * propSpan);

  for (let i = -4; i <= 18; i++) {
    const tileId = basePropTile + i;
    const px = i * propSpan + propOffset;
    const r1 = hashInt(tileId * 13 + 7);
    const r2 = hashInt(tileId * 29 + 17);
    const pz = -26 - r1 * 24;

    if (archetype === 'plastic') {
      const c1 = PLASTIC_PALETTE[Math.floor(r1 * 6) % 6];
      const c2 = PLASTIC_PALETTE[Math.floor(r2 * 6) % 6];
      const h = 18 + r2 * 28;
      batch.addBox(px, h * 0.5 - 12, pz, 16, h, 14, c1.r, c1.g, c1.b, 0, 0.86);
      batch.addBox(px, h - 7, pz, 12, 10, 12, c2.r, c2.g, c2.b, 0, 0.86);
      batch.addPrism(px - 3, h - 1.2, pz, 3.6, 1.8, 3.6, c2.r * 1.06, c2.g * 1.06, c2.b * 1.06, 0, 0.92);
      batch.addPrism(px + 3, h - 1.2, pz, 3.6, 1.8, 3.6, c2.r * 1.06, c2.g * 1.06, c2.b * 1.06, 0, 0.92);
    } else if (isNeon) {
      const h = 36 + r2 * 62;
      const w = 16 + r1 * 12;
      const bCol = parseHexRgb('#160C36');
      batch.addBox(px, h * 0.5 - 18, pz - 10, w, h, w * 0.9, bCol.r, bCol.g, bCol.b, 0, 0.45);
      const neonCol = r2 > 0.5 ? parseHexRgb('#00F5FF') : parseHexRgb('#FF2E97');
      batch.addBox(px, h * 0.5 - 16, pz - 10 + w * 0.47, 2.0, h * 0.82, 0.9, neonCol.r, neonCol.g, neonCol.b, 0.94, 0.85);
      batch.addBox(px, h - 17.5, pz - 10, w * 1.04, 1.6, w * 0.94, neonCol.r, neonCol.g, neonCol.b, 0.90, 0.85);
    } else if (archetype === 'canyon') {
      if (r2 > 0.45) {
        const base = 24 + r1 * 14;
        const h = 22 + r2 * 22;
        batch.addBox(px, -16, pz - 10, base * 1.08, 6, base * 1.08, ruin.r * 0.86, ruin.g * 0.86, ruin.b * 0.86, 0, 0.16);
        batch.addPyramid(px, h * 0.5 - 13, pz - 10, base, h, base, ruin.r, ruin.g, ruin.b, 0, 0.18);
      } else {
        const cac = parseHexRgb('#2E9848');
        batch.addBox(px, 6, pz + 4, 4.5, 22, 4.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px - 5.5, 9, pz + 4, 6, 3.5, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px - 7.5, 13, pz + 4, 3.5, 8, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px + 5.5, 6, pz + 4, 6, 3.5, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px + 7.5, 10, pz + 4, 3.5, 8, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
      }
    } else if (archetype === 'starlight') {
      const h = 34 + r2 * 52;
      const w = 18 + r1 * 10;
      batch.addBox(px, h * 0.5 - 18, pz - 8, w, h, w * 0.85, ruin.r, ruin.g, ruin.b, 0, 0.3);
      for (let wy = 4; wy < h - 18; wy += 10) {
        batch.addBox(px - 3.5, wy - 12, pz - 8 + w * 0.44, 3.2, 3.6, 0.8, 1.0, 0.88, 0.45, 0.88, 0.5);
        batch.addBox(px + 3.5, wy - 12, pz - 8 + w * 0.44, 3.2, 3.6, 0.8, 1.0, 0.88, 0.45, 0.88, 0.5);
      }
    } else if (archetype === 'peaks') {
      const crysCol = r2 > 0.5 ? parseHexRgb('#48E8FF') : parseHexRgb('#C878FF');
      const h = 24 + r2 * 30;
      batch.addPyramid(px, h * 0.5 - 12, pz, 11, h, 11, crysCol.r, crysCol.g, crysCol.b, 0.36, 0.92, r1 * 1.2);
      batch.addPyramid(px + 8, h * 0.32 - 12, pz + 4, 7, h * 0.65, 7, crysCol.r * 1.1, crysCol.g * 1.1, crysCol.b * 1.1, 0.32, 0.92, 0.4);
    } else if (archetype === 'frost') {
      // Frost Tundra: shimmering ice glaciers & snow-laden Arctic pines!
      if (r2 > 0.58) {
        const iceCol = parseHexRgb('#7CE4FF');
        const iceHi = parseHexRgb('#E4FAFF');
        const h = 20 + r1 * 24;
        batch.addBox(px, h * 0.4 - 14, pz, 16, h * 0.8, 13, iceCol.r, iceCol.g, iceCol.b, 0.16, 0.92);
        batch.addPyramid(px + 2, h * 0.82 - 12, pz, 12, h * 0.55, 11, iceHi.r, iceHi.g, iceHi.b, 0.22, 0.94, r1);
      } else {
        const trunk = parseHexRgb('#5C3B28');
        const pine = parseHexRgb('#1D6B52');
        batch.addBox(px, -3, pz, 4.2, 13, 4.2, trunk.r, trunk.g, trunk.b, 0, 0.14);
        batch.addPyramid(px, 8, pz, 17, 15, 17, pine.r, pine.g, pine.b, 0, 0.22);
        batch.addPyramid(px, 16.5, pz, 13.5, 13, 13.5, 0.90, 0.97, 1.0, 0.04, 0.65);
        batch.addPyramid(px, 24, pz, 8.5, 10, 8.5, 0.96, 0.99, 1.0, 0.06, 0.72);
      }
    } else if (archetype === 'volcanic') {
      // Volcanic Forge: obsidian basalt columns, magma fissures & glowing ember chimneys!
      const basalt = parseHexRgb('#2B1D26');
      const magma = parseHexRgb('#FF5A18');
      const h = 22 + r2 * 28;
      if (r2 > 0.52) {
        batch.addPrism(px, h * 0.45 - 14, pz, 11, h, 11, basalt.r, basalt.g, basalt.b, 0, 0.35);
        batch.addBox(px, h * 0.45 - 14, pz + 5.2, 2.2, h * 0.72, 1.0, magma.r, magma.g, magma.b, 0.85, 0.5);
        batch.addPrism(px + 9, h * 0.28 - 14, pz + 3, 7.5, h * 0.62, 7.5, basalt.r * 1.15, basalt.g * 1.15, basalt.b * 1.15, 0, 0.32);
      } else {
        batch.addPyramid(px, 4, pz, 18, 22, 18, basalt.r, basalt.g, basalt.b, 0, 0.25);
        batch.addBox(px, 14.5, pz, 6.2, 3.5, 6.2, magma.r, magma.g, magma.b, 0.92, 0.6);
      }
    } else if (archetype === 'atlantis') {
      const colRgb = parseHexRgb('#C8E4EA');
      const h = 26 + r2 * 20;
      batch.addPrism(px, h * 0.5 - 14, pz, 7.5, h, 7.5, colRgb.r, colRgb.g, colRgb.b, 0, 0.42);
      batch.addBox(px, h - 14, pz, 11, 3.2, 11, colRgb.r, colRgb.g, colRgb.b, 0, 0.42);
      const coral = r1 > 0.5 ? parseHexRgb('#FF5898') : parseHexRgb('#38F0C8');
      batch.addBox(px + 9, -6, pz + 6, 4.5, 11, 4.5, coral.r, coral.g, coral.b, 0.42, 0.35);
    } else if (archetype === 'clockwork') {
      const brass = parseHexRgb('#B88438');
      const gold = parseHexRgb('#FFE068');
      const h = 28 + r2 * 26;
      batch.addBox(px, h * 0.5 - 14, pz - 4, 13, h, 13, brass.r, brass.g, brass.b, 0, 0.68);
      const spin = state.elapsed * (tileId % 2 === 0 ? 1.1 : -0.9);
      batch.addPrism(px, h - 10, pz + 4, 15, 3.0, 15, gold.r, gold.g, gold.b, 0.18, 0.82, 0, spin, Math.PI * 0.5);
    } else if (archetype === 'astral') {
      const bob = Math.sin(state.elapsed * 1.6 + tileId) * 4.5;
      const obs = parseHexRgb('#221646');
      const aura = parseHexRgb('#C868FF');
      batch.addBox(px, 16 + bob, pz - 6, 12, 24, 12, obs.r, obs.g, obs.b, 0, 0.55);
      batch.addPyramid(px, 32 + bob, pz - 6, 10, 10, 10, aura.r, aura.g, aura.b, 0.78, 0.9, state.elapsed * 0.8);
    } else if (archetype === 'christmas' || archetype === 'winter') {
      if (archetype === 'christmas' && r2 > 0.62) {
        const wall = parseHexRgb('#A42834');
        const snow = parseHexRgb('#F4FAFF');
        batch.addBox(px, 4, pz, 18, 16, 14, wall.r, wall.g, wall.b, 0, 0.2);
        batch.addPyramid(px, 18, pz, 22, 13, 18, snow.r, snow.g, snow.b, 0, 0.65);
        batch.addBox(px, 4, pz + 7.2, 5.5, 5.5, 0.8, 1.0, 0.9, 0.42, 0.92, 0.5);
      } else {
        const trunk = parseHexRgb('#6C3E24');
        const pine = parseHexRgb('#1E7848');
        const snow = parseHexRgb('#F2FAFF');
        batch.addBox(px, -2, pz, 4.2, 12, 4.2, trunk.r, trunk.g, trunk.b, 0, 0.12);
        batch.addPyramid(px, 10, pz, 16, 16, 16, pine.r, pine.g, pine.b, 0, 0.25);
        batch.addPyramid(px, 19, pz, 12, 14, 12, snow.r, snow.g, snow.b, 0, 0.6);
      }
    } else {
      // Highland Meadows: handcrafted multi-tier voxel oaks, 3-tier pines, ancient arches & glowing lanterns!
      if (r2 > 0.78) {
        batch.addBox(px - 7.5, 4, pz, 5.5, 22, 6, ruin.r, ruin.g, ruin.b, 0, 0.22);
        batch.addBox(px + 7.5, 4, pz, 5.5, 22, 6, ruin.r, ruin.g, ruin.b, 0, 0.22);
        batch.addBox(px, 16.5, pz, 21, 4.8, 7, ruinHi.r, ruinHi.g, ruinHi.b, 0, 0.24);
        batch.addBox(px, 19.8, pz, 7.5, 3.2, 6.2, ruinHi.r, ruinHi.g, ruinHi.b, 0, 0.24);
      } else if (r2 > 0.44) {
        // Multi-tier sculpted MagicaVoxel Oak tree + roadside glowing wooden lantern
        const trunk = parseHexRgb('#6E3E22');
        batch.addBox(px, -1, pz, 4.6, 16, 4.6, trunk.r, trunk.g, trunk.b, 0, 0.12);
        batch.addBox(px, 9.5, pz, 17, 9, 15, nearHill.r * 0.92, nearHill.g * 0.94, nearHill.b * 0.92, 0, 0.16);
        batch.addBox(px - 2.2, 15.5, pz + 1.2, 13, 7.5, 11.5, grass.r, grass.g, grass.b, 0, 0.20);
        batch.addBox(px + 1.8, 20.5, pz - 0.5, 7.5, 4.5, 7.5, trim.r, trim.g, trim.b, 0, 0.22);
        // Warm roadside lantern post seated cleanly on the back cliff shoulder
        batch.addBox(px + 12, 3.5, -18.5, 2.0, 10, 2.0, trunk.r, trunk.g, trunk.b, 0, 0.2);
        batch.addBox(px + 12, 9.2, -18.5, 3.8, 3.8, 3.8, 1.0, 0.90, 0.45, 0.52 + flags.nightFactor * 0.46, 0.8);
      } else {
        // 3-tier lush voxel conifer pine
        const trunk = parseHexRgb('#6E3E22');
        const hScale = 0.88 + r1 * 0.42;
        batch.addBox(px, -3, pz, 4.5, 14 * hScale, 4.5, trunk.r, trunk.g, trunk.b, 0, 0.12);
        batch.addPyramid(px, 7.5 * hScale, pz, 17.5, 13 * hScale, 17.5, nearHill.r * 0.88, nearHill.g * 0.92, nearHill.b * 0.9, 0, 0.18);
        batch.addPyramid(px, 14.5 * hScale, pz, 13.5, 12 * hScale, 13.5, nearHill.r, nearHill.g, nearHill.b, 0, 0.20);
        batch.addPyramid(px, 21.5 * hScale, pz, 9.0, 10.5 * hScale, 9.0, grass.r, grass.g, grass.b, 0, 0.24);
      }
    }

    // ---- 4. Grounded Foreground Cliff-Outcrop Props (NEVER floating in mid-air!) ----
    // Each foreground prop sits solidly on a rock/brick buttress pier anchored down into the river terrace!
    if ((tileId & 1) === 0) {
      const fz = 21 + r2 * 4.5;
      const fx = px + 14;
      if (isNeon) {
        // Grounded glowing neon pylon anchored to the lower synthwave deck
        batch.addBox(fx, -11.5, fz, 3.8, 22, 3.8, 0.10, 0.06, 0.24, 0, 0.5);
        batch.addBox(fx, 1.5, fz, 2.4, 6.2, 2.4, 0.0, 0.96, 1.0, 0.90, 0.85);
      } else if (isPlastic) {
        // Grounded stacked ABS brick pillar + top stud
        const sc = PLASTIC_PALETTE[((tileId + 3) % 6 + 6) % 6];
        const baseCol = PLASTIC_PALETTE[((tileId + 1) % 6 + 6) % 6];
        batch.addBox(fx, -13.5, fz, 8.2, 24, 8.2, baseCol.r, baseCol.g, baseCol.b, 0, 0.82);
        batch.addBox(fx, 0.2, fz, 7.2, 4.0, 7.2, sc.r, sc.g, sc.b, 0, 0.88);
        batch.addPrism(fx, 2.9, fz, 4.2, 1.4, 4.2, sc.r * 1.05, sc.g * 1.05, sc.b * 1.05, 0, 0.92);
      } else if (archetype === 'christmas') {
        batch.addBox(fx, -14.5, fz, 7.5, 22, 7.5, dirt.r, dirt.g, dirt.b, 0, 0.16);
        batch.addBox(fx, -3.0, fz, 8.2, 2.4, 8.2, 0.94, 0.98, 1.0, 0, 0.65);
        batch.addPrism(fx, 1.5, fz, 2.2, 7.5, 2.2, 0.96, 0.22, 0.28, 0.25, 0.65);
        batch.addBox(fx, 5.8, fz, 3.2, 2.4, 3.2, 1.0, 0.92, 0.48, 0.88, 0.6);
      } else {
        // Grounded stepped cliffside rock outcrop extending down to the terrace + low bush/moss cap!
        batch.addBox(fx, -15.5, fz, 9.6, 20, 8.0, dirtDark.r, dirtDark.g, dirtDark.b, 0, 0.14);
        batch.addBox(fx, -5.2, fz, 9.0, 3.0, 7.4, dirt.r, dirt.g, dirt.b, 0, 0.16);
        batch.addBox(fx, -2.0, fz, 7.8, 3.8, 6.2, trim.r, trim.g, trim.b, isVolcanic ? 0.35 : 0, 0.18);
      }
    }
  }

  // ---- 5. Layered Terraced 3D MagicaVoxel Mountain Range / Horizon Monuments (0.16x parallax) ----
  const mtnSpan = 104;
  const mtnScroll = smoothScroll * 0.16;
  const baseMtn = Math.floor(mtnScroll / mtnSpan);
  const mtnOff = -(mtnScroll - baseMtn * mtnSpan);
  for (let i = -3; i <= 11; i++) {
    const id = baseMtn + i;
    const mx = i * mtnSpan + mtnOff;
    const h = 64 + hashInt(id * 41 + 3) * 58;
    const w = 72 + hashInt(id * 17 + 9) * 44;
    const mz = -114 - hashInt(id * 53 + 11) * 36;

    if (isNeon) {
      batch.addBox(mx, h * 0.45 - 20, mz, w * 0.48, h, w * 0.42, farMtn.r, farMtn.g, farMtn.b, 0, 0.4);
      batch.addBox(mx, h * 0.9 - 20, mz + w * 0.22, w * 0.48, 2.2, 1.5, 1.0, 0.18, 0.6, 0.90, 0.8);
      batch.addBox(mx, h * 0.55 - 20, mz + w * 0.22, w * 0.48, 1.6, 1.5, 0.0, 0.95, 1.0, 0.82, 0.8);
    } else if (isPlastic) {
      const mc = PLASTIC_PALETTE[((id % 6) + 6) % 6];
      batch.addBox(mx, h * 0.35 - 20, mz, w * 0.55, h * 0.72, w * 0.45, mc.r, mc.g, mc.b, 0, 0.84);
      batch.addPrism(mx - 12, h * 0.71 - 18, mz, 14, 5, 14, mc.r * 1.05, mc.g * 1.05, mc.b * 1.05, 0, 0.90);
      batch.addPrism(mx + 12, h * 0.71 - 18, mz, 14, 5, 14, mc.r * 1.05, mc.g * 1.05, mc.b * 1.05, 0, 0.90);
    } else {
      // Stepped MagicaVoxel mountain: broad dark-rock foothill terrace + main peak + crisp snowy cap!
      batch.addBox(mx, h * 0.18 - 24, mz + 6, w * 0.86, h * 0.36, w * 0.68, farMtn.r * 0.84, farMtn.g * 0.86, farMtn.b * 0.92, 0, 0.10);
      batch.addBox(mx - w * 0.12, h * 0.40 - 24, mz + 2, w * 0.56, h * 0.34, w * 0.52, farMtn.r * 0.94, farMtn.g * 0.96, farMtn.b * 1.0, 0, 0.12);
      batch.addPyramid(mx, h * 0.52 - 24, mz, w * 0.92, h, w * 0.82, farMtn.r, farMtn.g, farMtn.b, 0, 0.14);
      if (isSnowy || archetype === 'highlands') {
        batch.addPyramid(mx, h * 0.85 - 24, mz, w * 0.34, h * 0.35, w * 0.30, 0.95, 0.98, 1.0, 0.04, 0.55);
      } else if (isVolcanic) {
        // Glowing caldera rim on volcanic horizon peaks!
        batch.addBox(mx, h * 0.86 - 24, mz, w * 0.18, 4.5, w * 0.18, 1.0, 0.42, 0.12, 0.88, 0.5);
      }
    }
  }

  // ---- 6. Bright Puffy Multi-Tier Sunlit Cumulus Voxel Clouds ----
  const cloudSpan = 138;
  const cloudScroll = smoothScroll * 0.09 + state.elapsed * 7.5;
  const baseCloud = Math.floor(cloudScroll / cloudSpan);
  const cloudOff = -(cloudScroll - baseCloud * cloudSpan);
  const sunsetBell = Math.sin(flags.nightFactor * Math.PI);
  const baseCloudRgb = isNeon
    ? parseHexRgb('#34165E')
    : mixRgbInto(
        SCRATCH_RGB_A,
        mixRgbInto(SCRATCH_RGB_B, CLOUD_DAY_BRIGHT, cloudMain, 0.25),
        CLOUD_SUNSET,
        sunsetBell * 0.42,
      );
  const finalCloudCol = mixRgb(baseCloudRgb, CLOUD_NIGHT, flags.nightFactor * 0.52);
  const cloudEmissive = isNeon ? 0.22 : 0.08 * (1 - flags.nightFactor * 0.6);

  for (let i = -2; i <= 8; i++) {
    const id = baseCloud + i;
    const cx = i * cloudSpan + cloudOff;
    const cy = 114 + hashInt(id * 31 + 5) * 32;
    const cz = -52 - hashInt(id * 19 + 13) * 48;
    const cw = 32 + hashInt(id * 11 + 2) * 22;
    // Fluffy 3-tier sculpted cumulus puff (bright sunlit cream/white, never flat grey!)
    batch.addBox(cx, cy, cz, cw, 7.2, 16, finalCloudCol.r, finalCloudCol.g, finalCloudCol.b, cloudEmissive, 0.08);
    batch.addBox(cx - cw * 0.16, cy + 5.2, cz + 0.8, cw * 0.58, 6.8, 13.5, Math.min(1, finalCloudCol.r * 1.04), Math.min(1, finalCloudCol.g * 1.04), Math.min(1, finalCloudCol.b * 1.04), cloudEmissive + 0.04, 0.10);
    batch.addBox(cx + cw * 0.22, cy + 3.8, cz - 1.2, cw * 0.42, 5.2, 11.5, finalCloudCol.r, finalCloudCol.g, finalCloudCol.b, cloudEmissive, 0.08);
  }
}

function emitSurfacePatchesAndGeysers(
  batch: VoxelBatchWriter,
  state: GameState,
  flags: Scene3DFlags,
): void {
  for (let i = 0; i < state.weather.puddlesAndPatches.length; i++) {
    const patch = state.weather.puddlesAndPatches[i];
    const cx = patch.x + patch.width * 0.5;
    if (patch.kind === 'puddle') {
      batch.addBox(cx, 0.18, 0, patch.width, 0.45, 22, 0.34, 0.78, 1.0, 0.12, 0.96);
    } else if (patch.kind === 'ice') {
      batch.addBox(cx, 0.28, 0, patch.width, 0.65, 24, 0.72, 0.94, 1.0, 0.18, 0.96);
    } else {
      batch.addBox(cx, 1.1, 0, patch.width, 2.2, 23, 0.94, 0.98, 1.0, 0.05, 0.55);
    }
  }

  for (let i = 0; i < state.geysers.length; i++) {
    const g = state.geysers[i];
    const cx = g.x + g.width * 0.5;
    batch.addPrism(cx, 1.0, 0, g.width * 0.9, 2.2, g.width * 0.9, 0.24, 0.58, 0.72, 0.15, 0.5);
    if (g.active) {
      const steps = 6;
      for (let s = 0; s < steps; s++) {
        const frac = (state.elapsed * 2.4 + s / steps) % 1;
        const by = frac * g.height;
        const wobX = Math.sin(state.elapsed * 7 + s * 1.9) * 3.2;
        const wobZ = Math.cos(state.elapsed * 6 + s * 2.1) * 3.0;
        const sz = 4.2 + (1 - frac) * 3.5;
        batch.addBox(cx + wobX, by, wobZ, sz, sz, sz, 0.56, 0.96, 1.0, 0.58, 0.9, state.elapsed * 2 + s);
      }
    }
  }

  for (let i = 0; i < state.weather.thermals.length; i++) {
    const th = state.weather.thermals[i];
    const cx = th.x + th.width * 0.5;
    for (let s = 0; s < 5; s++) {
      const frac = (state.elapsed * 1.8 + th.phase + s * 0.2) % 1;
      const ty = frac * th.height;
      const sx = Math.sin(state.elapsed * 5 + s) * 4;
      batch.addBox(cx + sx, ty, (s - 2) * 2.5, 2.2, 9.0, 2.2, 1.0, 0.56, 0.22, 0.80, 0.5);
    }
  }

  // Best Distance Flag on the back edge of the track (turns radiant emerald when beaten!)
  if (state.phase === 'playing' && state.runStartBestDistance >= 25) {
    const flagScreenX = 76 + (state.runStartBestDistance - state.distance) * 10;
    if (flagScreenX > -60 && flagScreenX < 560) {
      const beaten = state.distance >= state.runStartBestDistance;
      batch.addPrism(flagScreenX, 17, -11, 2.0, 34, 2.0, 0.95, 0.85, 0.35, 0.2, 0.8);
      const wave = Math.sin(state.elapsed * 8) * 1.4;
      batch.addBox(
        flagScreenX + 8,
        29 + wave * 0.3,
        -11,
        15,
        8.5,
        1.4,
        beaten ? 0.30 : 1.0,
        beaten ? 0.98 : 0.82,
        beaten ? 0.52 : 0.22,
        beaten ? 0.72 : 0.55,
        0.6,
        wave * 0.08,
      );
      if (flags.plasticTheme) {
        batch.addPrism(flagScreenX, 34.5, -11, 3.6, 2.0, 3.6, 1.0, 0.22, 0.22, 0.2, 0.9);
      }
    }
  }
}

function emitPlatforms(
  batch: VoxelBatchWriter,
  state: GameState,
  biome: BiomePalette,
  flags: Scene3DFlags,
): void {
  const grass = parseHexRgb(biome.grassTop);
  const dirt = parseHexRgb(biome.dirtMain);
  const trim = parseHexRgb(biome.grassTrim);

  for (let i = 0; i < state.platforms.length; i++) {
    const plat = state.platforms[i];
    if (plat.collapsed && plat.y > GROUND_Y + 60) continue;

    const kind = plat.kind ?? 'solid';
    const topY = worldYFrom2D(plat.y);
    const cx = plat.x + plat.width * 0.5;
    const jitterX = plat.crumbling ? Math.sin(state.elapsed * 55 + plat.id) * 1.5 : 0;

    if (kind === 'zipRail') {
      const railCol = flags.neonTheme ? parseHexRgb('#00F5FF') : parseHexRgb('#78F0FF');
      batch.addBox(cx, topY - 1.4, 0, plat.width, 3.2, 4.6, railCol.r, railCol.g, railCol.b, 0.76, 0.92);
      batch.addBox(cx - plat.width * 0.42, topY * 0.5, -5.5, 3.0, Math.max(4, topY), 3.0, 0.35, 0.42, 0.56, 0, 0.6);
      batch.addBox(cx + plat.width * 0.42, topY * 0.5, -5.5, 3.0, Math.max(4, topY), 3.0, 0.35, 0.42, 0.56, 0, 0.6);
      continue;
    }

    const bodyH = Math.max(7, plat.height);
    const platDepth = 20;

    if (flags.plasticTheme) {
      const brickCol = PLASTIC_PALETTE[plat.id % PLASTIC_PALETTE.length];
      batch.addBox(cx + jitterX, topY - bodyH * 0.5, 0, plat.width, bodyH, platDepth, brickCol.r, brickCol.g, brickCol.b, 0, 0.86);
      const studCount = Math.max(2, Math.min(8, Math.floor(plat.width / 11)));
      const step = plat.width / studCount;
      for (let s = 0; s < studCount; s++) {
        const sx = plat.x + (s + 0.5) * step + jitterX;
        batch.addPrism(sx, topY + 0.85, -4.5, 4.2, 1.7, 4.2, brickCol.r * 1.07, brickCol.g * 1.07, brickCol.b * 1.07, 0, 0.92);
        batch.addPrism(sx, topY + 0.85, 4.5, 4.2, 1.7, 4.2, brickCol.r * 1.07, brickCol.g * 1.07, brickCol.b * 1.07, 0, 0.92);
      }
    } else if (kind === 'spring') {
      const springBounce = (plat.springAnimTimer ?? 0) > 0 ? Math.sin((plat.springAnimTimer ?? 0) * 28) * 3.5 : 0;
      batch.addBox(cx, topY - bodyH * 0.6, 0, plat.width, bodyH * 0.6, platDepth, 0.28, 0.34, 0.46, 0, 0.55);
      batch.addPrism(cx, topY - 2.0 + springBounce * 0.5, 0, plat.width * 0.52, 4.5 + Math.abs(springBounce), plat.width * 0.52, 0.82, 0.88, 0.96, 0.1, 0.88);
      batch.addBox(cx, topY + 1.2 + springBounce, 0, plat.width * 0.94, 3.2, platDepth * 0.82, 1.0, 0.26, 0.34, 0.35, 0.78);
      batch.addBox(cx, topY + 2.9 + springBounce, 0, plat.width * 0.55, 1.0, platDepth * 0.45, 1.0, 0.88, 0.3, 0.68, 0.85);
    } else if (kind === 'crumbling') {
      const glow = plat.crumbling ? 0.72 : 0.18;
      batch.addBox(cx + jitterX, topY - bodyH * 0.5, 0, plat.width, bodyH, platDepth, 0.52, 0.34, 0.28, 0, 0.2);
      batch.addBox(cx + jitterX, topY - 1.2, 0, plat.width * 0.85, 2.0, platDepth * 0.92, 1.0, 0.55, 0.22, glow, 0.4);
    } else if (kind === 'moving') {
      batch.addBox(cx, topY - bodyH * 0.5, 0, plat.width, bodyH, platDepth, 0.24, 0.36, 0.58, 0, 0.55);
      batch.addBox(cx, topY - 1.0, 0, plat.width + 0.8, 2.4, platDepth + 0.8, 0.35, 0.92, 1.0, 0.62, 0.85);
      batch.addPyramid(cx - plat.width * 0.28, topY - bodyH - 3.5, 0, 4.5, 6.5, 4.5, 0.4, 0.92, 1.0, 0.88, 0.8, 0, Math.PI);
      batch.addPyramid(cx + plat.width * 0.28, topY - bodyH - 3.5, 0, 4.5, 6.5, 4.5, 0.4, 0.92, 1.0, 0.88, 0.8, 0, Math.PI);
    } else {
      batch.addBox(cx, topY - 1.4, 0, plat.width + 0.6, 2.8, platDepth + 0.6, grass.r, grass.g, grass.b, flags.neonTheme ? 0.5 : 0, 0.42);
      batch.addBox(cx, topY - 2.8 - (bodyH - 2.8) * 0.5, 0, plat.width, Math.max(3, bodyH - 2.8), platDepth, dirt.r, dirt.g, dirt.b, 0, 0.18);
      batch.addBox(cx, topY - 2.9, platDepth * 0.5 + 0.4, plat.width, 1.8, 1.0, trim.r, trim.g, trim.b, flags.neonTheme ? 0.65 : 0, 0.35);
    }
  }
}

function emitPickups(
  batch: VoxelBatchWriter,
  state: GameState,
  flags: Scene3DFlags,
): void {
  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    if (pk.collected) continue;

    const bob = Math.sin(state.elapsed * 4.8 + pk.bobOffset) * 2.8;
    const cx = pk.x + pk.width * 0.5;
    const cy = worldYFrom2D(pk.y + pk.height * 0.5) + bob;
    const spin = state.elapsed * 3.8 + pk.bobOffset;

    if (pk.kind === 'coin') {
      if (flags.plasticTheme) {
        batch.addPrism(cx, cy, 0, 8.2, 3.2, 8.2, 1.0, 0.82, 0.14, 0.28, 0.94, spin, 0, Math.PI * 0.5);
        batch.addPrism(cx, cy, 0, 4.8, 4.6, 4.8, 1.0, 0.92, 0.42, 0.38, 0.96, spin, 0, Math.PI * 0.5);
      } else {
        batch.addPrism(cx, cy, 0, 8.6, 2.6, 8.6, 1.0, 0.84, 0.16, 0.38, 0.94, spin, 0, Math.PI * 0.5);
        batch.addBox(cx, cy, 0, 2.2, 4.6, 3.1, 1.0, 0.97, 0.68, 0.76, 0.95, spin);
      }
    } else if (pk.kind === 'starCoin') {
      batch.addPrism(cx, cy, 0, 14.0, 3.6, 14.0, 1.0, 0.88, 0.18, 0.68, 0.96, spin * 1.1, 0, Math.PI * 0.5);
      batch.addBox(cx, cy, 0, 6.2, 6.2, 5.0, 1.0, 1.0, 0.82, 0.92, 0.98, spin * 1.1, Math.PI * 0.25);
    } else {
      let grid: PixelGrid = SHIELD_SPRITE;
      let palette: Record<string, string> = SHIELD_PALETTE;
      if (pk.kind === 'gift') {
        grid = GIFT_SPRITE;
        palette = GIFT_PALETTE;
      } else if (pk.kind === 'heart') {
        grid = HEART_SPRITE;
        palette = HEART_PALETTE;
      } else if (pk.kind === 'magnet') {
        grid = MAGNET_SPRITE;
        palette = MAGNET_PALETTE;
      } else if (pk.kind === 'doubleScore') {
        grid = DOUBLE_STAR_SPRITE;
        palette = DOUBLE_STAR_PALETTE;
      } else if (pk.kind === 'slowMo') {
        grid = SLOWMO_SPRITE;
        palette = SLOWMO_PALETTE;
      } else if (pk.kind === 'turboDash') {
        grid = TURBO_DASH_SPRITE;
        palette = TURBO_DASH_PALETTE;
      }
      const scale = pk.kind === 'gift' ? 1.05 : 1.0;
      emitVoxelSprite(
        batch,
        grid,
        palette,
        PICKUP_VOXEL_PROFILE,
        cx,
        cy - pk.height * 0.45,
        0,
        scale,
        scale,
        1.1,
        spin * 0.75,
        0,
        false,
        0.24,
        0,
      );
    }
  }
}

function emitHazards(
  batch: VoxelBatchWriter,
  state: GameState,
  flags: Scene3DFlags,
): void {
  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    const cx = h.x + h.width * 0.5;
    const baseY = worldYFrom2D(h.y + h.height);
    const koSpin = h.stomped ? h.koTimer * 12 : 0;

    if (h.kind === 'spike') {
      const baseCol = flags.neonTheme
        ? parseHexRgb('#220C48')
        : flags.plasticTheme
          ? parseHexRgb('#344256')
          : parseHexRgb('#2E364E');
      const tipCol = flags.neonTheme
        ? parseHexRgb('#FF2E97')
        : flags.christmasTheme
          ? parseHexRgb('#FF3848')
          : flags.plasticTheme
            ? parseHexRgb('#FF4818')
            : parseHexRgb('#DCE8F8');
      const em = flags.neonTheme ? 0.82 : flags.plasticTheme ? 0.25 : 0.08;
      batch.addBox(cx, baseY + 1.4, 0, h.width, 2.8, 12, baseCol.r, baseCol.g, baseCol.b, 0, 0.45);
      const count = 3;
      const step = h.width / count;
      for (let s = 0; s < count; s++) {
        const sx = h.x + (s + 0.5) * step;
        const sh = s === 1 ? h.height - 1.5 : h.height - 4.2;
        batch.addPyramid(sx, baseY + 2.4 + sh * 0.5, 0, step * 0.96, sh, 9.5, tipCol.r, tipCol.g, tipCol.b, em, 0.85);
      }
    } else if (h.kind === 'flame') {
      // Base brazier ALWAYS visible, while fire column strictly communicates dormant vs telegraph vs active!
      const isTelegraph = !h.isActive && h.telegraphTimer > 0;
      const brazierGlow = isTelegraph ? 0.4 + 0.45 * Math.sin(state.elapsed * 32) : h.isActive ? 0.5 : 0.05;
      batch.addPrism(cx, baseY + 1.8, 0, h.width * 0.95, 3.6, h.width * 0.95, 0.28, 0.22, 0.30, 0, 0.45);
      batch.addBox(cx, baseY + 3.8, 0, h.width * 0.65, 1.0, h.width * 0.65, 1.0, 0.48, 0.14, brazierGlow, 0.5);
      if (h.isActive) {
        const fh = h.height;
        const flick = Math.sin(state.elapsed * 26 + h.id) * 1.8;
        batch.addPyramid(cx, baseY + 3.2 + fh * 0.45, 0, h.width * 0.86, fh, h.width * 0.86, 1.0, 0.32, 0.1, 0.88, 0.4, state.elapsed * 3);
        batch.addPyramid(cx + flick * 0.3, baseY + 3.2 + fh * 0.38, 0, h.width * 0.48, fh * 0.75, h.width * 0.48, 1.0, 0.92, 0.34, 0.98, 0.5, -state.elapsed * 4);
      } else if (isTelegraph) {
        // Distinct pulsing amber warning spark before eruption!
        const pulse = 0.55 + 0.45 * Math.sin(state.elapsed * 34 + h.id);
        const th = 5.5 + pulse * 4.5;
        batch.addPyramid(cx, baseY + 3.6 + th * 0.45, 0, h.width * 0.48, th, h.width * 0.48, 1.0, 0.84, 0.24, 0.92, 0.5, state.elapsed * 6);
      }
    } else if (h.kind === 'hopper') {
      const crouch = !h.isActive && h.telegraphTimer > 0;
      const grid = flags.christmasTheme
        ? crouch
          ? XMAS_HOPPER_CROUCH
          : XMAS_HOPPER_IDLE
        : crouch
          ? HOPPER_CROUCH
          : HOPPER_IDLE;
      const pal = flags.neonTheme
        ? NEON_HOPPER_PALETTE
        : flags.christmasTheme
          ? XMAS_HOPPER_PALETTE
          : flags.plasticTheme
            ? PLASTIC_HOPPER_PALETTE
            : HOPPER_PALETTE;
      const sx = crouch ? 1.15 : 1.0;
      const sy = crouch ? 0.85 : 1.0;
      const telegraphBlink = crouch && Math.floor(state.elapsed * 18) % 2 === 0;
      emitVoxelSprite(
        batch,
        grid,
        pal,
        HAZARD_VOXEL_PROFILE,
        cx,
        baseY,
        0,
        sx,
        sy,
        1.15,
        0,
        koSpin,
        h.hitFlash > 0 || telegraphBlink,
        flags.neonTheme ? 0.3 : 0,
        flags.plasticTheme ? 0.42 : 0,
      );
      if (flags.plasticTheme && !h.stomped) {
        batch.addPrism(cx, baseY + h.height * sy + 0.8, 0, 4.0, 1.5, 4.0, 0.22, 0.82, 0.34, 0, 0.92);
      }
    } else {
      // Swooper — do not render sprite prematurely during telegraph (overlay3dRenderer draws flashing '!' badge)
      if (h.telegraphTimer > 0 && !h.stomped) continue;
      const wingUp = Math.floor(state.elapsed * 9 + h.id) % 2 === 0;
      const grid = flags.christmasTheme
        ? wingUp
          ? XMAS_SWOOPER_UP
          : XMAS_SWOOPER_DOWN
        : wingUp
          ? SWOOPER_UP
          : SWOOPER_DOWN;
      const pal = flags.neonTheme
        ? NEON_SWOOPER_PALETTE
        : flags.christmasTheme
          ? XMAS_SWOOPER_PALETTE
          : flags.plasticTheme
            ? PLASTIC_SWOOPER_PALETTE
            : SWOOPER_PALETTE;
      emitVoxelSprite(
        batch,
        grid,
        pal,
        HAZARD_VOXEL_PROFILE,
        cx,
        baseY,
        0,
        1.05,
        1.05,
        1.15,
        0,
        koSpin + Math.sin(state.elapsed * 8 + h.id) * 0.12,
        h.hitFlash > 0,
        flags.neonTheme ? 0.35 : 0,
        flags.plasticTheme ? 0.42 : 0,
      );
    }
  }
}

function emitPlayerPetGhostAndBoss(
  batch: VoxelBatchWriter,
  state: GameState,
  flags: Scene3DFlags,
): void {
  const p = state.player;
  const heroSet =
    state.characterId === 'custom' && state.customCharacter
      ? buildCustomSpriteSet(state.customCharacter)
      : (CHARACTER_SPRITES[state.characterId === 'custom' ? 'stride' : state.characterId] ??
        CHARACTER_SPRITES.stride);

  // Pick exact animation frame
  let grid: PixelGrid;
  if (p.isDucking) {
    grid = heroSet.frames.duck;
  } else if (!p.onGround) {
    grid = heroSet.frames.jump;
  } else {
    const runIdx = Math.floor(p.runCycleDist * 0.11) % heroSet.frames.run.length;
    grid = heroSet.frames.run[Math.abs(runIdx)];
  }

  const blinkHide = p.invulnTimer > 0 && p.hurtAnimationTimer > 0 && Math.floor(state.elapsed * 18) % 2 === 1 && !p.koActive;
  const px = p.x + p.width * 0.5;
  const py = worldYFrom2D(p.y);
  const scaleX = p.scaleX * 1.12;
  const scaleY = p.scaleY * 1.12;
  const emoteSpin = p.emoteTimer > 0 && p.activeEmote === 'backflip' ? p.emoteTimer * Math.PI * 4 : 0;
  const rotZ = (p.koActive ? -p.koRot : -p.tiltAngle) + emoteSpin;
  const whiteFlash = p.hitFlashTimer > 0 || p.hurtAnimationTimer > 0.12;
  const heroH = (p.isDucking ? p.duckHeight : p.standHeight) * scaleY;
  const pivotY = py + heroH * 0.45;

  if (!blinkHide) {
    // 1. Hero Sculpted 3D Voxel Figurine
    emitVoxelSprite(
      batch,
      grid,
      heroSet.palette,
      HERO_VOXEL_PROFILE,
      px,
      py,
      0,
      scaleX,
      scaleY,
      1.2,
      0,
      rotZ,
      whiteFlash,
      state.flowOverdriveTimer > 0 || p.turboDashTimer > 0 ? 0.22 : 0,
      flags.plasticTheme ? 0.45 : 0,
    );

    // Plastic Brick minifigure head stud (only when no tall hat covers the head, rotated with hero!)
    const tallHat = state.hatId === 'crown' || state.hatId === 'wizard' || state.hatId === 'santa';
    if (flags.plasticTheme && !p.isDucking && !tallHat && !p.koActive) {
      addRotatedHeroPiece(
        batch,
        'prism',
        px,
        pivotY,
        0,
        heroH * 0.55 + 1.0,
        0,
        4.6,
        1.8,
        4.6,
        1.0,
        0.85,
        0.2,
        0,
        0.94,
        rotZ,
      );
    }

    // 2. Articulated 5-Node Verlet 3D Cloth Cape!
    if (state.capeId !== 'none' && p.cloth.length >= 2) {
      const capeCol =
        state.capeId === 'hero'
          ? parseHexRgb('#E83848')
          : state.capeId === 'jetpack'
            ? parseHexRgb('#58E8FF')
            : parseHexRgb('#FFF2A8');
      const capeEm = state.capeId === 'jetpack' ? 0.65 : state.capeId === 'wings' ? 0.35 : 0.05;
      for (let c = 0; c < p.cloth.length - 1; c++) {
        const a = p.cloth[c];
        const b = p.cloth[c + 1];
        const mx = (a.x + b.x) * 0.5;
        const my = worldYFrom2D((a.y + b.y) * 0.5);
        const dx = b.x - a.x;
        const dy = worldYFrom2D(b.y) - worldYFrom2D(a.y);
        const segLen = Math.max(2.6, Math.hypot(dx, dy) + 1.0);
        const ang = Math.atan2(dy, dx);
        const flutterZ = Math.sin(state.elapsed * 14 + c * 1.1) * 1.1;
        batch.addBox(mx, my, -2.8 + flutterZ, segLen, 2.8, 6.2 - c * 0.5, capeCol.r, capeCol.g, capeCol.b, capeEm, 0.35, 0, ang);
      }
    }

    // 3. 3D Hats locked to Hero head pivot (rotate cleanly with tilt & hide/tumble cleanly during KO!)
    if (!p.koActive) {
      const headLocalY = heroH * 0.55 + 1.5;
      const crownFlashBoost = p.emoteTimer > 0 && p.activeEmote === 'crownFlash' ? 0.45 : 0;
      if (state.hatId === 'crown') {
        addRotatedHeroPiece(batch, 'box', px, pivotY, 0, headLocalY, 0, 9.5, 3.0, 7.5, 1.0, 0.84, 0.16, 0.38 + crownFlashBoost, 0.92, rotZ);
        addRotatedHeroPiece(batch, 'pyramid', px, pivotY, -3, headLocalY + 2.8, 0, 2.8, 3.2, 2.8, 1.0, 0.90, 0.25, 0.48 + crownFlashBoost, 0.95, rotZ);
        addRotatedHeroPiece(batch, 'pyramid', px, pivotY, 0, headLocalY + 3.4, 0, 3.0, 4.0, 3.0, 1.0, 0.90, 0.25, 0.52 + crownFlashBoost, 0.95, rotZ);
        addRotatedHeroPiece(batch, 'pyramid', px, pivotY, 3, headLocalY + 2.8, 0, 2.8, 3.2, 2.8, 1.0, 0.90, 0.25, 0.48 + crownFlashBoost, 0.95, rotZ);
      } else if (state.hatId === 'wizard') {
        addRotatedHeroPiece(batch, 'prism', px, pivotY, 0, headLocalY - 0.5, 0, 12.5, 1.6, 12.5, 0.32, 0.22, 0.78, 0.18, 0.4, rotZ);
        addRotatedHeroPiece(batch, 'pyramid', px, pivotY, -0.8, headLocalY + 5.2, 0, 8.6, 10.5, 8.6, 0.38, 0.26, 0.88, 0.22, 0.45, rotZ);
      } else if (state.hatId === 'santa') {
        addRotatedHeroPiece(batch, 'box', px, pivotY, 0, headLocalY, 0, 11.0, 2.2, 8.5, 0.96, 0.98, 1.0, 0.05, 0.45, rotZ);
        addRotatedHeroPiece(batch, 'pyramid', px, pivotY, -1.2, headLocalY + 4.5, 0, 8.5, 8.0, 7.5, 0.90, 0.16, 0.24, 0.08, 0.35, rotZ);
        addRotatedHeroPiece(batch, 'box', px, pivotY, -4.8, headLocalY + 7.2, 0, 3.0, 3.0, 3.0, 1.0, 1.0, 1.0, 0.22, 0.5, rotZ);
      } else if (state.hatId === 'visor') {
        // Seated flush across front of hero face (z = 1.6)
        addRotatedHeroPiece(batch, 'box', px, pivotY, 2.2, headLocalY - 4.4, 1.6, 8.2, 2.5, 5.4, 0.0, 0.96, 1.0, 0.90, 0.95, rotZ);
      } else if (state.hatId === 'halo') {
        const hover = Math.sin(state.elapsed * 6) * 1.2;
        for (let a = 0; a < 6; a++) {
          const ang = state.elapsed * 2.5 + (a / 6) * Math.PI * 2;
          addRotatedHeroPiece(
            batch,
            'box',
            px,
            pivotY,
            Math.cos(ang) * 5.8,
            headLocalY + 4.8 + hover,
            Math.sin(ang) * 5.8,
            2.4,
            1.4,
            2.4,
            1.0,
            0.94,
            0.45,
            0.95,
            0.95,
            rotZ,
          );
        }
      }
    }

    // 4. Air Dash / Turbo Dash 3D Holographic Afterimages & Golden Aura
    if (p.dashTimer > 0 || p.smokeDashTimer > 0 || p.turboDashTimer > 0) {
      const afterCol =
        p.turboDashTimer > 0
          ? parseHexRgb('#FFE05C')
          : p.smokeDashTimer > 0
            ? parseHexRgb('#C878FF')
            : parseHexRgb('#58F0FF');
      for (let t = 1; t <= 3; t++) {
        batch.addBox(px - t * 11, py + p.height * 0.5, 0, 8.5 - t, p.height * 0.8, 6.0, afterCol.r, afterCol.g, afterCol.b, 0.78, 0.8);
      }
    }

    // 5. Orbiting 3D Energy Shield Ring
    if (p.shieldActive) {
      for (let s = 0; s < 8; s++) {
        const ang = state.elapsed * 3.4 + (s / 8) * Math.PI * 2;
        batch.addBox(
          px + Math.cos(ang) * 15,
          py + p.height * 0.52 + Math.sin(ang * 2) * 2.4,
          Math.sin(ang) * 15,
          2.6,
          2.6,
          2.6,
          0.35,
          0.92,
          1.0,
          0.94,
          0.95,
          ang,
        );
      }
    }

    // 6. Magnet Pulsing 3D Attraction Ring
    if (p.magnetTimer > 0) {
      const rad = 18 + Math.sin(state.elapsed * 9) * 3.2;
      for (let m = 0; m < 6; m++) {
        const ang = -state.elapsed * 4.2 + (m / 6) * Math.PI * 2;
        batch.addBox(px + Math.cos(ang) * rad, py + p.height * 0.5, Math.sin(ang) * rad * 0.6, 2.0, 2.0, 2.0, 1.0, 0.35, 0.72, 0.88, 0.9, ang);
      }
    }

    // 7. Ground Slam Expanding 3D Shockwave Ring
    if (p.slamShockwaveTimer > 0 && p.slamShockwaveRadius > 2) {
      const segs = 12;
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        batch.addBox(
          px + Math.cos(ang) * p.slamShockwaveRadius,
          1.4,
          Math.sin(ang) * p.slamShockwaveRadius * 0.42,
          4.2,
          2.2,
          2.8,
          1.0,
          0.78,
          0.25,
          0.94,
          0.8,
          -ang,
        );
      }
    }

    // 8. Hero Victory Emote Sparkles
    if (p.emoteTimer > 0 && (p.activeEmote === 'sparkle' || p.activeEmote === 'crownFlash')) {
      for (let k = 0; k < 5; k++) {
        const ang = state.elapsed * 6 + (k / 5) * Math.PI * 2;
        batch.addBox(px + Math.cos(ang) * 16, py + heroH * 0.7 + Math.sin(ang * 2) * 6, Math.sin(ang) * 10, 2.5, 2.5, 2.5, 1.0, 0.95, 0.45, 0.98, 0.95, ang);
      }
    }
  }

  // 9. Volt Spark Chain-Lightning 3D Arc!
  if (state.voltArcTimer > 0) {
    const startY = py + p.height * 0.55;
    const endY = worldYFrom2D(state.voltArcTargetY);
    const segs = 6;
    for (let s = 0; s < segs; s++) {
      const f = (s + 0.5) / segs;
      const ax = px + (state.voltArcTargetX - px) * f;
      const ay = startY + (endY - startY) * f + Math.sin(state.elapsed * 40 + s * 2.1) * 4.5;
      batch.addBox(ax, ay, 2, 7.5, 2.2, 2.2, 0.55, 0.96, 1.0, 0.98, 0.9, 0, Math.sin(s * 3) * 0.4);
    }
  }

  // 10. 3D Voxel Pet Companion
  const petVis = getPetVisual(state.petId);
  if (petVis) {
    const petBob = Math.sin(state.elapsed * 5.4) * 3.4;
    emitVoxelSprite(
      batch,
      petVis.grid,
      petVis.palette,
      PET_VOXEL_PROFILE,
      px - 22,
      py + 20 + petBob,
      -7.5,
      1.05,
      1.05,
      1.1,
      Math.sin(state.elapsed * 2.4) * 0.14,
      0,
      false,
      0,
      0,
    );
  }

  // 11. 3D Holographic Ghost Runner (racing alongside at z = -9.5!)
  if (state.phase === 'playing' && state.activeGhost && state.ghostState) {
    const gx = 76 + (state.ghostState.distanceMeters - state.distance) * 10;
    if (gx > -40 && gx < 520) {
      const gy = worldYFrom2D(state.ghostState.feetY);
      const gGrid = state.ghostState.ducking
        ? heroSet.frames.duck
        : heroSet.frames.run[Math.floor(state.elapsed * 10) % heroSet.frames.run.length];
      emitVoxelSprite(
        batch,
        gGrid,
        GHOST_HOLO_PALETTE,
        HERO_VOXEL_PROFILE,
        gx,
        gy,
        -9.5,
        1.0,
        1.0,
        1.0,
        0,
        0,
        false,
        0.65,
        0,
      );
    }
  }

  // 12. Towering 3D Voxel Boss (2D-parity scale, charge telegraph aura & Omega 3-phase rings!)
  if (state.boss) {
    const boss = state.boss;
    const vis = getBossVisual(boss.kind);
    const bx = boss.x + boss.width * 0.5;
    const by = worldYFrom2D(boss.y + boss.height);
    const pScale = boss.kind === 'omega' ? 2.0 : 1.82;
    const telegraphing = boss.attackTimer > 0 && boss.attackTimer < 0.45;
    emitVoxelSprite(
      batch,
      vis.grid,
      vis.palette,
      BOSS_VOXEL_PROFILE,
      bx,
      by,
      0,
      pScale,
      pScale,
      1.6,
      Math.sin(state.elapsed * 2.2) * 0.14,
      0,
      boss.hitFlash > 0 || (telegraphing && Math.floor(state.elapsed * 20) % 2 === 0),
      boss.enraged || telegraphing ? 0.30 : 0.10,
      0,
    );

    // Charge telegraph warning ring around boss
    if (telegraphing) {
      const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 28);
      for (let r = 0; r < 6; r++) {
        const ang = state.elapsed * 6.5 + (r / 6) * Math.PI * 2;
        batch.addBox(bx + Math.cos(ang) * 28, by + boss.height * 0.5 + Math.sin(ang) * 22, 6, 3.6 * pulse, 3.6 * pulse, 3.6, 1.0, 0.22, 0.28, 0.96, 0.9, ang);
      }
    }

    // Omega Eclipse 3-phase escalating cosmic aura / enraged boss ring
    if (boss.enraged || boss.kind === 'omega') {
      const phaseCount = boss.kind === 'omega' ? 4 + Math.max(1, state.omegaPhase) * 3 : 6;
      const orbR = boss.kind === 'omega' ? 26 + state.omegaPhase * 3.5 : 26;
      for (let r = 0; r < phaseCount; r++) {
        const ang = state.elapsed * (3.8 + state.omegaPhase * 0.9) + (r / phaseCount) * Math.PI * 2;
        const isGold = boss.kind === 'omega' && state.omegaPhase >= 3 && (r & 1) === 0;
        batch.addBox(
          bx + Math.cos(ang) * orbR,
          by + boss.height * 0.5 + Math.sin(ang) * (orbR * 0.78),
          Math.sin(ang) * 14,
          3.6,
          3.6,
          3.6,
          isGold ? 1.0 : 1.0,
          isGold ? 0.88 : 0.26,
          isGold ? 0.28 : 0.86,
          0.96,
          0.92,
          ang,
        );
      }
    }
  }

  // 13. Distinct 3D Boss Projectiles (Krampus ice shards, Kraken plasma orbs, Automaton/Omega brass saw-gears!)
  const bossKind = state.boss?.kind;
  for (let i = 0; i < state.bossProjectiles.length; i++) {
    const pr = state.bossProjectiles[i];
    const py3 = worldYFrom2D(pr.y);
    const spin = state.elapsed * 8 + pr.id;
    if (pr.returning) {
      batch.addPrism(pr.x, py3, 0, pr.size * 1.25, 3.2, pr.size * 1.25, 1.0, 0.90, 0.34, 0.96, 0.94, 0, spin, Math.PI * 0.5);
    } else if (bossKind === 'krampus') {
      batch.addPyramid(pr.x, py3, 0, pr.size * 0.9, pr.size * 1.45, pr.size * 0.9, 0.58, 0.95, 1.0, 0.88, 0.96, spin, Math.PI * 0.5);
    } else if (bossKind === 'automaton' || bossKind === 'omega') {
      const col = bossKind === 'omega' ? parseHexRgb('#FF38B8') : parseHexRgb('#FFD248');
      batch.addPrism(pr.x, py3, 0, pr.size * 1.3, 3.0, pr.size * 1.3, col.r, col.g, col.b, 0.92, 0.92, 0, spin, Math.PI * 0.5);
      batch.addBox(pr.x, py3, 0, pr.size * 0.65, pr.size * 0.65, 4.2, 1.0, 0.96, 0.82, 0.95, 0.94, 0, spin);
    } else {
      const col = bossKind === 'kraken' ? parseHexRgb('#38F4D8') : parseHexRgb('#FF4098');
      batch.addBox(pr.x, py3, 0, pr.size * 1.15, pr.size * 1.15, pr.size * 1.15, col.r, col.g, col.b, 0.94, 0.92, spin, state.elapsed * 5);
    }
  }
}

function emitParticlesDebrisAndWeather3D(
  batch: VoxelBatchWriter,
  state: GameState,
  biome: BiomePalette,
  flags: Scene3DFlags,
): void {
  // 1. Pooled Particles as glowing 3D micro-voxels
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const pt = state.particles[i];
    if (!pt || !pt.active) continue;
    const c = parseHexRgb(pt.color);
    const sz = Math.max(1.6, pt.size * 1.15);
    const zJitter = ((i % 7) - 3) * 1.6;
    batch.addBox(
      pt.x,
      worldYFrom2D(pt.y),
      zJitter,
      sz,
      sz,
      sz,
      c.r,
      c.g,
      c.b,
      0.52,
      0.6,
      state.elapsed * 5 + i,
      state.elapsed * 4 + i,
    );
  }

  // 2. Scientific Rigid-Body Bouncing Debris (tumbling 3D shards / LEGO bricks!)
  for (let i = 0; i < state.debris.length; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    const c = parseHexRgb(d.color);
    const zOff = ((i % 5) - 2) * 2.4;
    const sx = flags.plasticTheme ? d.size * 1.8 : d.size * 1.25;
    const sy = d.size * 1.1;
    const sz = d.size * 1.25;
    batch.addBox(
      d.x,
      worldYFrom2D(d.y),
      zOff,
      sx,
      sy,
      sz,
      c.r,
      c.g,
      c.b,
      d.shape === 'spark' ? 0.88 : 0.1,
      flags.plasticTheme ? 0.88 : 0.45,
      d.rotation * 0.7,
      -d.rotation,
    );
  }

  // 3. Expanding Ground Shockwave Rings projected flat onto the 3D ground plane!
  const rings = state.camera.impactRings;
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    if (!ring.active) continue;
    const c = parseHexRgb(ring.color);
    const segs = 10;
    const y3 = Math.max(0.6, worldYFrom2D(ring.y));
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      batch.addBox(
        ring.x + Math.cos(ang) * ring.radius,
        y3,
        Math.sin(ang) * ring.radius * 0.45,
        3.2,
        1.2,
        2.2,
        c.r,
        c.g,
        c.b,
        0.92,
        0.8,
        -ang,
      );
    }
  }

  // 4. 3D Weather Precipitation + Biome-Inherent Ambient Motes (Snow, Embers, Bubbles, Fireflies!)
  const w = state.weather;
  const reg = w.current;
  const intensity = w.intensity;
  const t = state.elapsed;
  const archetype = getBiomeArchetype(state, flags);

  if (intensity > 0.08 && (reg === 'rain' || reg === 'storm' || reg === 'snow' || reg === 'heat')) {
    const count = reg === 'snow' ? Math.round(44 * intensity) : Math.round(54 * intensity);
    for (let i = 0; i < count; i++) {
      const rx = hashInt(i * 19 + 1);
      const ry = hashInt(i * 37 + 5);
      const rz = hashInt(i * 53 + 9);
      const z = -26 + rz * 50;
      if (reg === 'rain' || reg === 'storm') {
        const fallSpeed = reg === 'storm' ? 250 : 195;
        const px = ((rx * 560 - t * (state.speed * 0.45 - w.windVx * 0.4)) % 560 + 560) % 560 - 40;
        const py = 185 - ((ry * 190 + t * fallSpeed) % 190);
        const tilt = Math.atan2(-(w.windVx * 0.35 - 35), fallSpeed);
        batch.addBox(px, py, z, 0.75, 9.5, 0.75, 0.74, 0.92, 1.0, 0.68, 0.8, 0, tilt);
      } else if (reg === 'snow') {
        const px = ((rx * 560 - t * (34 - w.windVx * 0.25) + Math.sin(t * 2 + i) * 14) % 560 + 560) % 560 - 40;
        const py = 180 - ((ry * 185 + t * 44) % 185);
        batch.addBox(px, py, z, 2.2, 2.2, 2.2, 0.96, 0.99, 1.0, 0.58, 0.5, t * 2 + i);
      } else if (reg === 'heat') {
        const px = ((rx * 540 - t * 38) % 540 + 540) % 540 - 30;
        const py = (ry * 160 + t * 38) % 160;
        batch.addBox(px, py, z, 1.8, 1.8, 1.8, 1.0, 0.52, 0.16, 0.92, 0.6, t * 4 + i);
      }
    }
  } else if (
    flags.christmasTheme ||
    flags.winterTheme ||
    biome.weather === 'snow' ||
    biome.weather === 'embers' ||
    archetype === 'atlantis' ||
    archetype === 'highlands' ||
    archetype === 'astral'
  ) {
    // Biome-inherent ambient 3D atmosphere particles even in clear weather!
    const count = biome.weather === 'snow' || flags.christmasTheme || flags.winterTheme ? 26 : 16;
    for (let i = 0; i < count; i++) {
      const rx = hashInt(i * 23 + 3);
      const ry = hashInt(i * 41 + 7);
      const z = -22 + hashInt(i * 61 + 11) * 44;
      if (biome.weather === 'snow' || flags.christmasTheme || flags.winterTheme) {
        const px = ((rx * 520 - t * 28 + Math.sin(t * 1.8 + i) * 12) % 520 + 520) % 520 - 30;
        const py = 165 - ((ry * 170 + t * 34) % 170);
        batch.addBox(px, py, z, 1.9, 1.9, 1.9, 0.96, 0.99, 1.0, 0.52, 0.5, t * 2 + i);
      } else if (biome.weather === 'embers') {
        const px = ((rx * 520 - t * 34) % 520 + 520) % 520 - 30;
        const py = (ry * 150 + t * 32) % 150;
        batch.addBox(px, py, z, 1.7, 1.7, 1.7, 1.0, 0.54, 0.16, 0.94, 0.6, t * 4 + i);
      } else if (archetype === 'atlantis') {
        const px = ((rx * 500 - t * 22 + Math.sin(t * 2.5 + i) * 6) % 500 + 500) % 500 - 20;
        const py = (ry * 140 + t * 26) % 140;
        batch.addBox(px, py, z, 2.2, 2.2, 2.2, 0.58, 0.96, 1.0, 0.68, 0.94, t * 2 + i);
      } else {
        // Gentle golden fireflies / sunlit pollen motes drifting above the meadows or astral stars
        const px = ((rx * 480 - t * 18 + Math.sin(t * 1.5 + i) * 10) % 480 + 480) % 480 - 20;
        const py = 14 + ((ry * 88 + Math.sin(t * 2.2 + i * 1.7) * 8) % 88);
        const col = archetype === 'astral' ? parseHexRgb('#D288FF') : parseHexRgb('#FFF088');
        batch.addBox(px, py, z, 1.5, 1.5, 1.5, col.r, col.g, col.b, 0.88, 0.8, t * 2 + i);
      }
    }
  }
}

/**
 * Populates a VoxelSceneBatch with the complete 3D diorama world for the current frame.
 * Gameplay-critical entities (Hero, Boss, Hazards, Pickups, Platforms) are emitted BEFORE
 * decorative scenery so instance caps can never truncate active gameplay objects!
 */
export function buildScene3D(
  batch: VoxelBatchWriter,
  state: GameState,
  biome: BiomePalette,
  flags: Scene3DFlags,
): Sky3DParams {
  batch.reset();
  const smoothScroll = getSmoothWorldScroll(state);
  const sky = computeSky3DParams(state, biome, flags);

  // 1. Gameplay-critical entities first (guaranteed never dropped by buffer caps!)
  emitPlayerPetGhostAndBoss(batch, state, flags);
  emitHazards(batch, state, flags);
  emitPickups(batch, state, flags);
  emitPlatforms(batch, state, biome, flags);
  emitSurfacePatchesAndGeysers(batch, state, flags);

  // 2. Elevated diorama track, rivers/valleys, landmarks, terraced mountains & puffy clouds
  emitTrackAndDiorama(batch, state, biome, flags, smoothScroll);

  // 3. Particles, rigid-body debris, shockwaves & 3D weather precipitation
  emitParticlesDebrisAndWeather3D(batch, state, biome, flags);

  return sky;
}
