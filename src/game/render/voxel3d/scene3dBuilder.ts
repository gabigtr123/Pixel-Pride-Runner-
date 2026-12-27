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
import { mixRgb, parseHexRgb, scaleRgb, worldYFrom2D, type RGB } from './math3d';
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
 * Computes rich atmospheric sky, sun/moon arc, hemisphere bounce light, rim light, and distance fog
 * synchronized with Pixel Stride's biome transition, 30s day/night cycle, weather & themes.
 */
export function computeSky3DParams(
  state: GameState,
  biome: BiomePalette,
  flags: Scene3DFlags,
): Sky3DParams {
  const { winterTheme, christmasTheme, neonTheme, plasticTheme, nightFactor } = flags;
  const nf = Math.max(0, Math.min(1, nightFactor));
  const flash = Math.max(0, Math.min(1, state.weather.lightningFlash));

  const nightTop = parseHexRgb('#06091A');
  const nightMid = parseHexRgb('#10193C');
  const nightHor = parseHexRgb('#1D2D5E');

  let skyTop = neonTheme
    ? parseHexRgb('#050214')
    : mixRgb(parseHexRgb(biome.skyTop), nightTop, nf * 0.82);
  let skyMid = neonTheme
    ? parseHexRgb('#150738')
    : mixRgb(parseHexRgb(biome.skyMid), nightMid, nf * 0.78);
  let skyHorizon = neonTheme
    ? parseHexRgb('#3E0D66')
    : mixRgb(parseHexRgb(biome.skyHorizon), nightHor, nf * 0.68);

  // Subtle warm golden-hour sunset glow around nf = 0.5
  const sunsetBell = Math.sin(nf * Math.PI);
  if (!neonTheme && !christmasTheme && sunsetBell > 0.1) {
    const duskGlow = parseHexRgb('#FF8C54');
    skyHorizon = mixRgb(skyHorizon, duskGlow, sunsetBell * 0.36);
    skyMid = mixRgb(skyMid, parseHexRgb('#9C446C'), sunsetBell * 0.2);
  }

  // Storm/fog atmospheric softening
  if (state.weather.fogDensity > 0.05) {
    const fogTint = mixRgb(parseHexRgb('#B4CADC'), parseHexRgb('#22304C'), nf * 0.75);
    skyHorizon = mixRgb(skyHorizon, fogTint, state.weather.fogDensity * 0.5);
  }
  if (flash > 0.02) {
    const boltWhite = { r: 0.92, g: 0.96, b: 1.0 };
    skyTop = mixRgb(skyTop, boltWhite, flash * 0.55);
    skyMid = mixRgb(skyMid, boltWhite, flash * 0.65);
    skyHorizon = mixRgb(skyHorizon, boltWhite, flash * 0.7);
  }

  // Sun/Moon directional arc shifts dynamically with nightFactor so shadows lengthen at dusk/dawn
  // Higher Y and gentle +Z angle drops crisp hero/platform shadows right across the running lane!
  const sunAngle = nf * Math.PI;
  const sunX = 0.36 - Math.sin(sunAngle) * 0.16;
  const sunY = neonTheme ? 0.76 : 0.88 - sunsetBell * 0.22;
  const sunZ = 0.28;

  const daySunCol = plasticTheme
    ? { r: 1.08, g: 1.04, b: 0.96 }
    : mixRgb({ r: 1.08, g: 1.01, b: 0.88 }, { r: 1.05, g: 0.66, b: 0.42 }, sunsetBell * 0.65);
  const moonSunCol = { r: 0.58, g: 0.74, b: 1.02 };
  let sunColor = neonTheme
    ? { r: 0.92, g: 0.68, b: 1.08 }
    : mixRgb(daySunCol, moonSunCol, nf);
  if (flash > 0.02) {
    sunColor = mixRgb(sunColor, { r: 1.35, g: 1.42, b: 1.55 }, flash * 0.7);
  }

  const ambientSky = mixRgb(skyMid, { r: 0.75, g: 0.86, b: 1.0 }, 0.35);
  const ambientGround = mixRgb(parseHexRgb(biome.dirtMain), parseHexRgb(biome.grassTop), 0.35);

  const flowActive = state.flowOverdriveTimer > 0;
  const rimColor = flowActive
    ? parseHexRgb('#FFE05C')
    : neonTheme
      ? parseHexRgb('#00F5FF')
      : christmasTheme || winterTheme
        ? parseHexRgb('#A8EEFF')
        : mixRgb(parseHexRgb(biome.celestialColor), parseHexRgb('#78C8FF'), nf * 0.7);
  const rimStrength = flowActive ? 0.62 : neonTheme ? 0.52 : plasticTheme ? 0.32 : 0.36;

  const biomeIdx = state.zoneIndex % BIOMES.length;
  const showAurora =
    winterTheme || christmasTheme || biomeIdx === 3 || biomeIdx === 9
      ? Math.max(winterTheme || christmasTheme ? 0.65 : 0.35, nf * 0.9)
      : 0;

  const celestialMode = neonTheme
    ? 3
    : biome.celestialType === 'moon' || nf > 0.65
      ? 2
      : biome.celestialType === 'sunset' || sunsetBell > 0.55
        ? 1
        : 0;

  const starAlpha = Math.max(biome.starAlpha, neonTheme ? 0.9 : nf * 0.95);
  const fogDensity =
    0.0022 + state.weather.fogDensity * 0.0042 + (neonTheme ? 0.0005 : 0);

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
  };
}

/**
 * Emits a cached sculpted 3D voxel sprite model into the batch at world position (baseX, baseY, baseZ),
 * supporting squash/stretch, tilt rotation, horizontal/vertical flip, white hit-flash, and emissive override.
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
  opts?: {
    rotY?: number;
    rotZ?: number;
    whiteFlash?: boolean;
    emissiveBoost?: number;
    glossBoost?: number;
  },
): void {
  const model = buildVoxelSpriteModel(grid, palette, profile);
  const halfW = model.width * 0.5;
  const rotY = opts?.rotY ?? 0;
  const rotZ = opts?.rotZ ?? 0;
  const whiteFlash = opts?.whiteFlash ?? false;
  const emissiveBoost = opts?.emissiveBoost ?? 0;
  const glossBoost = opts?.glossBoost ?? 0;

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

function getBiomeArchetype(state: GameState, flags: Scene3DFlags): string {
  if (flags.plasticTheme) return 'plastic';
  if (flags.neonTheme) return 'neon';
  if (flags.christmasTheme) return 'christmas';
  if (flags.winterTheme) return 'winter';
  const biomeIdx = state.zoneIndex % BIOMES.length;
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
      return 'volcanic';
    case 5:
      return 'dawn';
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
  const isSnowy = archetype === 'winter' || archetype === 'christmas' || archetype === 'peaks';
  const isAtlantis = archetype === 'atlantis';
  const isVolcanic = archetype === 'volcanic';
  const isAstral = archetype === 'astral';

  const topGloss = isPlastic ? 0.82 : isSnowy || state.weather.wetness > 0.25 ? 0.72 : isNeon ? 0.65 : 0.18;

  // ---- 1. Continuous 3D Elevated Causeway / Highway Track (z in [-16, +16]) ----
  // Extended far along +X so Chase view never sees an abrupt track cutoff!
  const tileW = 28;
  const tileOffset = -(smoothScroll - Math.floor(smoothScroll / tileW) * tileW);

  for (let i = -7; i <= 34; i++) {
    const worldTile = Math.floor(smoothScroll / tileW) + i;
    const cx = i * tileW + tileOffset + tileW * 0.5;
    const alt = (worldTile & 1) === 0;

    if (isPlastic) {
      // Interlocking glossy ABS toy-brick highway with cylindrical LEGO studs!
      const brickCol = PLASTIC_PALETTE[((worldTile % 6) + 6) % 6];
      const topCol = alt ? parseHexRgb('#28B848') : parseHexRgb('#22A640');
      batch.addBox(cx, -1.6, 0, tileW - 0.3, 3.2, 32, topCol.r, topCol.g, topCol.b, 0, 0.85);
      // Sub-strata interlocking primary ABS bricks
      batch.addBox(cx, -10.5, 0, tileW - 0.5, 14.5, 31.2, brickCol.r, brickCol.g, brickCol.b, 0, 0.78);
      const lowerCol = PLASTIC_PALETTE[(((worldTile + 2) % 6) + 6) % 6];
      batch.addBox(cx, -26.5, 0, tileW - 0.5, 17.5, 30.4, lowerCol.r, lowerCol.g, lowerCol.b, 0, 0.72);
      // 3D cylindrical ABS studs along front & back baseplate borders
      for (let s = -1; s <= 1; s += 2) {
        batch.addPrism(cx - 7, 0.7, s * 12.2, 4.6, 1.5, 4.6, topCol.r * 1.06, topCol.g * 1.06, topCol.b * 1.06, 0, 0.9);
        batch.addPrism(cx + 7, 0.7, s * 12.2, 4.6, 1.5, 4.6, topCol.r * 1.06, topCol.g * 1.06, topCol.b * 1.06, 0, 0.9);
      }
    } else {
      // Top track slab (subtle tile alternation gives unmistakable speed sense in 3D!)
      const topShade = alt ? 1.0 : 0.94;
      const snowBlend = state.weather.snowAccumulation * 0.65;
      const surfCol = snowBlend > 0.05 ? mixRgb(grass, { r: 0.93, g: 0.97, b: 1.0 }, snowBlend) : grass;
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
      const curbEmissive = isNeon ? 0.85 : isAstral ? 0.35 : 0;
      const curbCol = isNeon ? parseHexRgb('#00F5FF') : trim;
      batch.addBox(cx, -2.4, 16.4, tileW + 0.15, 3.6, 1.8, curbCol.r, curbCol.g, curbCol.b, curbEmissive, 0.5);
      batch.addBox(cx, -2.4, -16.4, tileW + 0.15, 3.6, 1.8, curbCol.r, curbCol.g, curbCol.b, curbEmissive, 0.5);

      // Deep stratified cliff body below the running lane
      const bodyCol = alt ? dirt : scaleRgb(dirt, 0.93);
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
          isNeon ? 0.45 : isVolcanic ? 0.38 : 0,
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

      // Neon / Cyber glowing road lane divider dashes
      if (isNeon) {
        batch.addBox(cx, 0.15, 0, 12, 0.4, 1.4, 1.0, 0.22, 0.62, 0.9, 0.8);
      } else if (!isSnowy && (worldTile % 3) === 0) {
        // Subtle sunlit wildflower / pebble tufts along far track shoulder (z = -13.5)
        const flCol = (worldTile & 1) === 0 ? parseHexRgb('#FFE868') : parseHexRgb('#FF84B4');
        batch.addBox(cx + 4, 0.8, -13.5, 2.4, 1.8, 2.4, flCol.r, flCol.g, flCol.b, 0.12, 0.3);
      }
    }
  }

  // ---- 2. Receding Background & Foreground Valley / Riverbed / Synthwave Floor Planes ----
  // Covers BOTH behind (-Z) and in front (+Z) of the cliff so Chase & Diorama views never show an empty abyss!
  if (isNeon) {
    // Classic glowing synthwave perspective grid stretching both behind & in front of the highway!
    const gridFloor = parseHexRgb('#060318');
    batch.addBox(360, -18, -95, 1600, 2, 165, gridFloor.r, gridFloor.g, gridFloor.b, 0, 0.5);
    batch.addBox(360, -24, 78, 1600, 2, 130, gridFloor.r, gridFloor.g, gridFloor.b, 0, 0.5);
    const gridSpacing = 36;
    const gridOff = -(smoothScroll % gridSpacing);
    for (let g = -6; g <= 30; g++) {
      const gx = g * gridSpacing + gridOff;
      batch.addBox(gx, -16.8, -95, 1.2, 0.4, 160, 0.62, 0.18, 1.0, 0.88, 0.8);
      batch.addBox(gx, -22.8, 72, 1.2, 0.4, 116, 0.0, 0.92, 1.0, 0.78, 0.8);
    }
    for (let z = -34; z >= -160; z -= 24) {
      batch.addBox(360, -16.8, z, 1580, 0.4, 1.2, 0.0, 0.96, 1.0, 0.9, 0.8);
    }
    for (let z = 34; z <= 122; z += 24) {
      batch.addBox(360, -22.8, z, 1580, 0.4, 1.2, 1.0, 0.18, 0.6, 0.82, 0.8);
    }
  } else if (isAtlantis) {
    const seaCol = parseHexRgb('#0E5E7C');
    batch.addBox(360, -19, -95, 1600, 2, 165, seaCol.r, seaCol.g, seaCol.b, 0.12, 0.92);
    batch.addBox(360, -24, 78, 1600, 2, 130, seaCol.r * 0.85, seaCol.g * 0.92, seaCol.b, 0.1, 0.94);
  } else if (isVolcanic) {
    const lavaCol = parseHexRgb('#FF5418');
    batch.addBox(360, -21, -95, 1600, 2, 165, lavaCol.r, lavaCol.g, lavaCol.b, 0.68, 0.6);
    batch.addBox(360, -25, 78, 1600, 2, 130, lavaCol.r * 0.9, lavaCol.g * 0.75, lavaCol.b, 0.55, 0.6);
  } else if (isPlastic) {
    const baseBlue = parseHexRgb('#1E6CE0');
    batch.addBox(360, -22, -95, 1600, 3, 165, baseBlue.r * 0.85, baseBlue.g * 0.9, baseBlue.b, 0, 0.82);
    batch.addBox(360, -26, 78, 1600, 3, 130, baseBlue.r * 0.78, baseBlue.g * 0.86, baseBlue.b, 0, 0.86);
  } else {
    const valleyCol = scaleRgb(nearHill, 0.78);
    const riverCol = isSnowy ? parseHexRgb('#8CC8E8') : parseHexRgb('#2C84B8');
    batch.addBox(360, -24, -95, 1600, 3, 165, valleyCol.r, valleyCol.g, valleyCol.b, 0, 0.12);
    // Stepped lower terrace + shimmering foreground river skirting the front cliff!
    batch.addBox(360, -26, 26, 1600, 4, 24, valleyCol.r * 0.88, valleyCol.g * 0.92, valleyCol.b * 0.88, 0, 0.14);
    batch.addBox(360, -28.5, 86, 1600, 3, 112, riverCol.r, riverCol.g, riverCol.b, 0.05, 0.92);
  }

  // ---- 3. Mid-Ground 3D Trackside Biome Landmarks (z in [-56, -20], locked to smoothScroll!) ----
  const propSpan = 56;
  const basePropTile = Math.floor(smoothScroll / propSpan);
  const propOffset = -(smoothScroll - basePropTile * propSpan);

  for (let i = -4; i <= 17; i++) {
    const tileId = basePropTile + i;
    const px = i * propSpan + propOffset;
    const r1 = hashInt(tileId * 13 + 7);
    const r2 = hashInt(tileId * 29 + 17);
    const pz = -26 - r1 * 24;

    if (archetype === 'plastic') {
      // Giant glossy stacked LEGO brick towers & blocky brick trees
      const c1 = PLASTIC_PALETTE[Math.floor(r1 * 6) % 6];
      const c2 = PLASTIC_PALETTE[Math.floor(r2 * 6) % 6];
      const h = 18 + r2 * 28;
      batch.addBox(px, h * 0.5 - 12, pz, 16, h, 14, c1.r, c1.g, c1.b, 0, 0.85);
      batch.addBox(px, h - 7, pz, 12, 10, 12, c2.r, c2.g, c2.b, 0, 0.85);
      batch.addPrism(px - 3, h - 1.2, pz, 3.6, 1.8, 3.6, c2.r * 1.06, c2.g * 1.06, c2.b * 1.06, 0, 0.92);
      batch.addPrism(px + 3, h - 1.2, pz, 3.6, 1.8, 3.6, c2.r * 1.06, c2.g * 1.06, c2.b * 1.06, 0, 0.92);
    } else if (isNeon) {
      // Towering glowing cyberpunk skyscrapers with vertical neon strips
      const h = 36 + r2 * 62;
      const w = 16 + r1 * 12;
      const bCol = parseHexRgb('#160C36');
      batch.addBox(px, h * 0.5 - 18, pz - 10, w, h, w * 0.9, bCol.r, bCol.g, bCol.b, 0, 0.45);
      const neonCol = r2 > 0.5 ? parseHexRgb('#00F5FF') : parseHexRgb('#FF2E97');
      batch.addBox(px, h * 0.5 - 16, pz - 10 + w * 0.47, 2.0, h * 0.82, 0.9, neonCol.r, neonCol.g, neonCol.b, 0.92, 0.85);
      batch.addBox(px, h - 17.5, pz - 10, w * 1.04, 1.6, w * 0.94, neonCol.r, neonCol.g, neonCol.b, 0.88, 0.85);
    } else if (archetype === 'canyon') {
      if (r2 > 0.45) {
        // Stepped sandstone pyramid / mesa
        const base = 24 + r1 * 14;
        const h = 22 + r2 * 22;
        batch.addPyramid(px, h * 0.5 - 16, pz - 10, base, h, base, ruin.r, ruin.g, ruin.b, 0, 0.16);
      } else {
        // 3D Voxel Saguaro Cactus
        const cac = parseHexRgb('#2E9848');
        batch.addBox(px, 6, pz + 4, 4.5, 22, 4.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px - 5.5, 9, pz + 4, 6, 3.5, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px - 7.5, 13, pz + 4, 3.5, 8, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px + 5.5, 6, pz + 4, 6, 3.5, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
        batch.addBox(px + 7.5, 10, pz + 4, 3.5, 8, 3.5, cac.r, cac.g, cac.b, 0, 0.22);
      }
    } else if (archetype === 'starlight') {
      // Illuminated night city skyscrapers with glowing amber windows
      const h = 34 + r2 * 52;
      const w = 18 + r1 * 10;
      batch.addBox(px, h * 0.5 - 18, pz - 8, w, h, w * 0.85, ruin.r, ruin.g, ruin.b, 0, 0.3);
      for (let wy = 4; wy < h - 18; wy += 10) {
        batch.addBox(px - 3.5, wy - 12, pz - 8 + w * 0.44, 3.2, 3.6, 0.8, 1.0, 0.88, 0.45, 0.85, 0.5);
        batch.addBox(px + 3.5, wy - 12, pz - 8 + w * 0.44, 3.2, 3.6, 0.8, 1.0, 0.88, 0.45, 0.85, 0.5);
      }
    } else if (archetype === 'peaks') {
      // Faceted gleaming 3D crystal spires
      const crysCol = r2 > 0.5 ? parseHexRgb('#48E8FF') : parseHexRgb('#C878FF');
      const h = 24 + r2 * 30;
      batch.addPyramid(px, h * 0.5 - 12, pz, 11, h, 11, crysCol.r, crysCol.g, crysCol.b, 0.32, 0.9, r1 * 1.2);
      batch.addPyramid(px + 8, h * 0.32 - 12, pz + 4, 7, h * 0.65, 7, crysCol.r * 1.1, crysCol.g * 1.1, crysCol.b * 1.1, 0.28, 0.9, 0.4);
    } else if (archetype === 'atlantis') {
      // Fluted Greek marble columns + glowing underwater coral
      const colRgb = parseHexRgb('#C8E4EA');
      const h = 26 + r2 * 20;
      batch.addPrism(px, h * 0.5 - 14, pz, 7.5, h, 7.5, colRgb.r, colRgb.g, colRgb.b, 0, 0.42);
      batch.addBox(px, h - 14, pz, 11, 3.2, 11, colRgb.r, colRgb.g, colRgb.b, 0, 0.42);
      const coral = r1 > 0.5 ? parseHexRgb('#FF5898') : parseHexRgb('#38F0C8');
      batch.addBox(px + 9, -6, pz + 6, 4.5, 11, 4.5, coral.r, coral.g, coral.b, 0.38, 0.35);
    } else if (archetype === 'clockwork') {
      // Brass industrial towers + rotating 3D golden gears!
      const brass = parseHexRgb('#B88438');
      const gold = parseHexRgb('#FFE068');
      const h = 28 + r2 * 26;
      batch.addBox(px, h * 0.5 - 14, pz - 4, 13, h, 13, brass.r, brass.g, brass.b, 0, 0.68);
      const spin = state.elapsed * (tileId % 2 === 0 ? 1.1 : -0.9);
      batch.addPrism(px, h - 10, pz + 4, 15, 3.0, 15, gold.r, gold.g, gold.b, 0.15, 0.8, 0, spin, Math.PI * 0.5);
    } else if (archetype === 'astral') {
      // Floating cosmic obsidian obelisks with hovering glowing crystal cores
      const bob = Math.sin(state.elapsed * 1.6 + tileId) * 4.5;
      const obs = parseHexRgb('#221646');
      const aura = parseHexRgb('#C868FF');
      batch.addBox(px, 16 + bob, pz - 6, 12, 24, 12, obs.r, obs.g, obs.b, 0, 0.55);
      batch.addPyramid(px, 32 + bob, pz - 6, 10, 10, 10, aura.r, aura.g, aura.b, 0.72, 0.9, state.elapsed * 0.8);
    } else if (archetype === 'christmas' || archetype === 'winter') {
      if (archetype === 'christmas' && r2 > 0.62) {
        // Festive Holiday Cottage with snow roof & glowing warm windows!
        const wall = parseHexRgb('#A42834');
        const snow = parseHexRgb('#F4FAFF');
        batch.addBox(px, 4, pz, 18, 16, 14, wall.r, wall.g, wall.b, 0, 0.2);
        batch.addPyramid(px, 18, pz, 22, 13, 18, snow.r, snow.g, snow.b, 0, 0.65);
        batch.addBox(px, 4, pz + 7.2, 5.5, 5.5, 0.8, 1.0, 0.9, 0.42, 0.92, 0.5);
      } else {
        // Snow-dusted 3D voxel pine tree
        const trunk = parseHexRgb('#6C3E24');
        const pine = parseHexRgb('#1E7848');
        const snow = parseHexRgb('#F2FAFF');
        batch.addBox(px, -2, pz, 4.2, 12, 4.2, trunk.r, trunk.g, trunk.b, 0, 0.12);
        batch.addPyramid(px, 10, pz, 16, 16, 16, pine.r, pine.g, pine.b, 0, 0.25);
        batch.addPyramid(px, 19, pz, 12, 14, 12, snow.r, snow.g, snow.b, 0, 0.6);
      }
    } else {
      // Highland Meadows / Volcanic / Dawn: varied voxel oak trees, multi-tier pines, ruin arches & warm lanterns!
      if (r2 > 0.76) {
        // Ancient stone ruin archway with keystone & warm lantern
        batch.addBox(px - 7.5, 4, pz, 5.5, 22, 6, ruin.r, ruin.g, ruin.b, 0, 0.22);
        batch.addBox(px + 7.5, 4, pz, 5.5, 22, 6, ruin.r, ruin.g, ruin.b, 0, 0.22);
        batch.addBox(px, 16.5, pz, 21, 4.8, 7, ruinHi.r, ruinHi.g, ruinHi.b, 0, 0.24);
        batch.addBox(px, 19.8, pz, 7.5, 3.2, 6.2, ruinHi.r, ruinHi.g, ruinHi.b, 0, 0.24);
      } else if (r2 > 0.44 && !isVolcanic) {
        // Fluffy layered voxel Oak tree + roadside glowing wooden lantern post
        const trunk = parseHexRgb('#6E3E22');
        batch.addBox(px, -1, pz, 4.6, 16, 4.6, trunk.r, trunk.g, trunk.b, 0, 0.12);
        batch.addBox(px, 10.5, pz, 16, 10, 14, nearHill.r, nearHill.g, nearHill.b, 0, 0.18);
        batch.addBox(px - 2.5, 16.5, pz + 1.2, 11.5, 7.5, 10.5, grass.r, grass.g, grass.b, 0, 0.22);
        // Warm roadside lantern at night / dusk
        batch.addBox(px + 12, 3.5, -18.5, 2.0, 10, 2.0, trunk.r, trunk.g, trunk.b, 0, 0.2);
        batch.addBox(px + 12, 9.2, -18.5, 3.6, 3.6, 3.6, 1.0, 0.9, 0.45, 0.45 + flags.nightFactor * 0.5, 0.8);
      } else {
        const trunk = parseHexRgb('#6E3E22');
        const leaf = isVolcanic ? parseHexRgb('#522428') : nearHill;
        const leafHi = isVolcanic ? parseHexRgb('#FF6828') : grass;
        const hScale = 0.85 + r1 * 0.42;
        batch.addBox(px, -3, pz, 4.5, 14 * hScale, 4.5, trunk.r, trunk.g, trunk.b, 0, 0.12);
        batch.addPyramid(px, 9 * hScale, pz, 16, 16 * hScale, 16, leaf.r, leaf.g, leaf.b, 0, 0.2);
        batch.addPyramid(px, 18 * hScale, pz, 11.5, 13 * hScale, 11.5, leafHi.r, leafHi.g, leafHi.b, isVolcanic ? 0.45 : 0, 0.24);
      }
    }

    // ---- 4. Near Foreground Low Accent Props (z = +22..+29, low height so zero gameplay occlusion!) ----
    if ((tileId & 1) === 0) {
      const fz = 22 + r2 * 6;
      if (isNeon) {
        batch.addBox(px + 12, 2.2, fz, 2.4, 7.5, 2.4, 0.0, 0.96, 1.0, 0.85, 0.85);
      } else if (isPlastic) {
        const sc = PLASTIC_PALETTE[((tileId + 3) % 6 + 6) % 6];
        batch.addBox(px + 14, 1.2, fz, 7, 4.2, 7, sc.r, sc.g, sc.b, 0, 0.88);
        batch.addPrism(px + 14, 4.0, fz, 4.2, 1.4, 4.2, sc.r * 1.05, sc.g * 1.05, sc.b * 1.05, 0, 0.92);
      } else if (archetype === 'christmas') {
        batch.addPrism(px + 14, 3.0, fz, 2.2, 8.5, 2.2, 0.96, 0.22, 0.28, 0.25, 0.65);
        batch.addBox(px + 14, 7.6, fz, 3.2, 2.4, 3.2, 1.0, 0.92, 0.48, 0.85, 0.6);
      } else {
        // Low roadside bush / boulder
        batch.addBox(px + 14, 0.6, fz, 8, 4.5, 6, trim.r, trim.g, trim.b, 0, 0.18);
      }
    }
  }

  // ---- 5. Distant 3D Mountain Range / Horizon Monuments (slow 0.16x parallax!) ----
  const mtnSpan = 104;
  const mtnScroll = smoothScroll * 0.16;
  const baseMtn = Math.floor(mtnScroll / mtnSpan);
  const mtnOff = -(mtnScroll - baseMtn * mtnSpan);
  for (let i = -3; i <= 10; i++) {
    const id = baseMtn + i;
    const mx = i * mtnSpan + mtnOff;
    const h = 62 + hashInt(id * 41 + 3) * 58;
    const w = 68 + hashInt(id * 17 + 9) * 42;
    const mz = -112 - hashInt(id * 53 + 11) * 34;

    if (isNeon) {
      // Giant neon wireframe-accented megatowers on the horizon
      batch.addBox(mx, h * 0.45 - 20, mz, w * 0.48, h, w * 0.42, farMtn.r, farMtn.g, farMtn.b, 0, 0.4);
      batch.addBox(mx, h * 0.9 - 20, mz + w * 0.22, w * 0.48, 2.2, 1.5, 1.0, 0.18, 0.6, 0.85, 0.8);
    } else if (isPlastic) {
      const mc = PLASTIC_PALETTE[((id % 6) + 6) % 6];
      batch.addBox(mx, h * 0.35 - 20, mz, w * 0.55, h * 0.72, w * 0.45, mc.r, mc.g, mc.b, 0, 0.82);
      batch.addPrism(mx - 12, h * 0.71 - 18, mz, 14, 5, 14, mc.r * 1.05, mc.g * 1.05, mc.b * 1.05, 0, 0.88);
      batch.addPrism(mx + 12, h * 0.71 - 18, mz, 14, 5, 14, mc.r * 1.05, mc.g * 1.05, mc.b * 1.05, 0, 0.88);
    } else {
      batch.addPyramid(mx, h * 0.5 - 24, mz, w, h, w * 0.85, farMtn.r, farMtn.g, farMtn.b, 0, 0.12);
      if (isSnowy || archetype === 'highlands') {
        batch.addPyramid(mx, h * 0.84 - 24, mz, w * 0.34, h * 0.34, w * 0.3, 0.94, 0.97, 1.0, 0, 0.5);
      }
    }
  }

  // ---- 6. Volumetric 3D Voxel Clouds drifting overhead ----
  const cloudSpan = 135;
  const cloudScroll = smoothScroll * 0.09 + state.elapsed * 7.5;
  const baseCloud = Math.floor(cloudScroll / cloudSpan);
  const cloudOff = -(cloudScroll - baseCloud * cloudSpan);
  for (let i = -2; i <= 7; i++) {
    const id = baseCloud + i;
    const cx = i * cloudSpan + cloudOff;
    const cy = 114 + hashInt(id * 31 + 5) * 34;
    const cz = -48 - hashInt(id * 19 + 13) * 52;
    const cw = 30 + hashInt(id * 11 + 2) * 22;
    const cCol = mixRgb(cloudMain, { r: 0.25, g: 0.32, b: 0.52 }, flags.nightFactor * 0.55);
    batch.addBox(cx, cy, cz, cw, 7.5, 16, cCol.r, cCol.g, cCol.b, 0, 0.1);
    batch.addBox(cx - cw * 0.18, cy + 5.2, cz, cw * 0.55, 6.2, 13, cCol.r * 1.04, cCol.g * 1.04, cCol.b * 1.04, 0, 0.12);
  }
}

function emitSurfacePatchesAndGeysers(
  batch: VoxelBatchWriter,
  state: GameState,
  flags: Scene3DFlags,
): void {
  // Weather surface patches (glossy puddles, crystalline ice, sculpted snowdrifts)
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

  // Atlantis Bubble Geysers
  for (let i = 0; i < state.geysers.length; i++) {
    const g = state.geysers[i];
    const cx = g.x + g.width * 0.5;
    // Vent ring on ground
    batch.addPrism(cx, 1.0, 0, g.width * 0.9, 2.2, g.width * 0.9, 0.24, 0.58, 0.72, 0.15, 0.5);
    if (g.active) {
      const steps = 6;
      for (let s = 0; s < steps; s++) {
        const frac = ((state.elapsed * 2.4 + s / steps) % 1);
        const by = frac * g.height;
        const wobX = Math.sin(state.elapsed * 7 + s * 1.9) * 3.2;
        const wobZ = Math.cos(state.elapsed * 6 + s * 2.1) * 3.0;
        const sz = 4.2 + (1 - frac) * 3.5;
        batch.addBox(cx + wobX, by, wobZ, sz, sz, sz, 0.56, 0.96, 1.0, 0.55, 0.9, state.elapsed * 2 + s);
      }
    }
  }

  // Heat Thermal Updrafts
  for (let i = 0; i < state.weather.thermals.length; i++) {
    const th = state.weather.thermals[i];
    const cx = th.x + th.width * 0.5;
    for (let s = 0; s < 5; s++) {
      const frac = ((state.elapsed * 1.8 + th.phase + s * 0.2) % 1);
      const ty = frac * th.height;
      const sx = Math.sin(state.elapsed * 5 + s) * 4;
      batch.addBox(cx + sx, ty, (s - 2) * 2.5, 2.2, 9.0, 2.2, 1.0, 0.56, 0.22, 0.78, 0.5);
    }
  }

  // Best Distance Flag on the back edge of the track
  if (state.runStartBestDistance >= 25) {
    const flagScreenX = 76 + (state.runStartBestDistance - state.distance) * 10;
    if (flagScreenX > -60 && flagScreenX < 560) {
      batch.addPrism(flagScreenX, 17, -11, 2.0, 34, 2.0, 0.95, 0.85, 0.35, 0.2, 0.8);
      const wave = Math.sin(state.elapsed * 8) * 1.4;
      batch.addBox(flagScreenX + 8, 29 + wave * 0.3, -11, 15, 8.5, 1.4, 1.0, 0.82, 0.22, 0.55, 0.6, wave * 0.08);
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
      // Sleek 3D metallic glowing Zip-Rail bar with vertical support pylons!
      const railCol = flags.neonTheme ? parseHexRgb('#00F5FF') : parseHexRgb('#78F0FF');
      batch.addBox(cx, topY - 1.4, 0, plat.width, 3.2, 4.6, railCol.r, railCol.g, railCol.b, 0.72, 0.92);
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
      // Coiled metallic spring cylinder + bright crimson-gold launch cap!
      batch.addPrism(cx, topY - 2.0 + springBounce * 0.5, 0, plat.width * 0.52, 4.5 + Math.abs(springBounce), plat.width * 0.52, 0.82, 0.88, 0.96, 0.1, 0.88);
      batch.addBox(cx, topY + 1.2 + springBounce, 0, plat.width * 0.94, 3.2, platDepth * 0.82, 1.0, 0.26, 0.34, 0.32, 0.78);
      batch.addBox(cx, topY + 2.9 + springBounce, 0, plat.width * 0.55, 1.0, platDepth * 0.45, 1.0, 0.88, 0.3, 0.65, 0.85);
    } else if (kind === 'crumbling') {
      const glow = plat.crumbling ? 0.65 : 0.15;
      batch.addBox(cx + jitterX, topY - bodyH * 0.5, 0, plat.width, bodyH, platDepth, 0.52, 0.34, 0.28, 0, 0.2);
      batch.addBox(cx + jitterX, topY - 1.2, 0, plat.width * 0.85, 2.0, platDepth * 0.92, 1.0, 0.55, 0.22, glow, 0.4);
    } else if (kind === 'moving') {
      batch.addBox(cx, topY - bodyH * 0.5, 0, plat.width, bodyH, platDepth, 0.24, 0.36, 0.58, 0, 0.55);
      batch.addBox(cx, topY - 1.0, 0, plat.width + 0.8, 2.4, platDepth + 0.8, 0.35, 0.92, 1.0, 0.58, 0.85);
      // Hover thruster jets underneath
      batch.addPyramid(cx - plat.width * 0.28, topY - bodyH - 3.5, 0, 4.5, 6.5, 4.5, 0.4, 0.92, 1.0, 0.85, 0.8, 0, Math.PI);
      batch.addPyramid(cx + plat.width * 0.28, topY - bodyH - 3.5, 0, 4.5, 6.5, 4.5, 0.4, 0.92, 1.0, 0.85, 0.8, 0, Math.PI);
    } else {
      // Standard solid beveled 3D platform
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
        // Glossy 1x1 golden LEGO round stud coin!
        batch.addPrism(cx, cy, 0, 8.2, 3.2, 8.2, 1.0, 0.82, 0.14, 0.25, 0.94, spin, 0, Math.PI * 0.5);
        batch.addPrism(cx, cy, 0, 4.8, 4.6, 4.8, 1.0, 0.92, 0.42, 0.35, 0.96, spin, 0, Math.PI * 0.5);
      } else {
        // Thick gleaming 3D spinning gold coin
        batch.addPrism(cx, cy, 0, 8.6, 2.6, 8.6, 1.0, 0.84, 0.16, 0.35, 0.94, spin, 0, Math.PI * 0.5);
        batch.addBox(cx, cy, 0, 2.2, 4.6, 3.1, 1.0, 0.97, 0.68, 0.72, 0.95, spin);
      }
    } else if (pk.kind === 'starCoin') {
      // Radiant giant spinning Star Coin!
      batch.addPrism(cx, cy, 0, 14.0, 3.6, 14.0, 1.0, 0.88, 0.18, 0.62, 0.96, spin * 1.1, 0, Math.PI * 0.5);
      batch.addBox(cx, cy, 0, 6.2, 6.2, 5.0, 1.0, 1.0, 0.82, 0.9, 0.98, spin * 1.1, Math.PI * 0.25);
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
        { rotY: spin * 0.75, emissiveBoost: 0.22 },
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
      // Trio of sharp 3D pyramid spikes mounted on a solid baseplate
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
      const em = flags.neonTheme ? 0.78 : flags.plasticTheme ? 0.25 : 0.08;
      batch.addBox(cx, baseY + 1.4, 0, h.width, 2.8, 12, baseCol.r, baseCol.g, baseCol.b, 0, 0.45);
      const count = 3;
      const step = h.width / count;
      for (let s = 0; s < count; s++) {
        const sx = h.x + (s + 0.5) * step;
        const sh = s === 1 ? h.height - 1.5 : h.height - 4.2;
        batch.addPyramid(sx, baseY + 2.4 + sh * 0.5, 0, step * 0.96, sh, 9.5, tipCol.r, tipCol.g, tipCol.b, em, 0.85);
      }
    } else if (h.kind === 'flame') {
      // Base brazier + flickering 3D rising voxel fire column
      batch.addPrism(cx, baseY + 1.8, 0, h.width * 0.95, 3.6, h.width * 0.95, 0.28, 0.22, 0.3, 0, 0.45);
      const activeScale = h.isActive ? 1.0 : 0.34;
      const fh = h.height * activeScale;
      const flick = Math.sin(state.elapsed * 26 + h.id) * 1.8;
      batch.addPyramid(cx, baseY + 3.2 + fh * 0.45, 0, h.width * 0.86, fh, h.width * 0.86, 1.0, 0.32, 0.1, 0.85, 0.4, state.elapsed * 3);
      batch.addPyramid(cx + flick * 0.3, baseY + 3.2 + fh * 0.38, 0, h.width * 0.48, fh * 0.75, h.width * 0.48, 1.0, 0.9, 0.32, 0.96, 0.5, -state.elapsed * 4);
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
          : HOPPER_PALETTE;
      const sx = crouch ? 1.15 : 1.0;
      const sy = crouch ? 0.85 : 1.0;
      emitVoxelSprite(batch, grid, pal, HAZARD_VOXEL_PROFILE, cx, baseY, 0, sx, sy, 1.15, {
        rotZ: koSpin,
        whiteFlash: h.hitFlash > 0,
        emissiveBoost: flags.neonTheme ? 0.3 : 0,
      });
    } else {
      // Swooper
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
          : SWOOPER_PALETTE;
      emitVoxelSprite(batch, grid, pal, HAZARD_VOXEL_PROFILE, cx, baseY, 0, 1.05, 1.05, 1.15, {
        rotZ: koSpin + Math.sin(state.elapsed * 8 + h.id) * 0.12,
        whiteFlash: h.hitFlash > 0,
        emissiveBoost: flags.neonTheme ? 0.35 : 0,
      });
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

  const blinkHide = p.invulnTimer > 0 && Math.floor(state.elapsed * 18) % 2 === 1 && !p.koActive;
  const px = p.x + p.width * 0.5;
  const py = worldYFrom2D(p.y);
  const scaleX = p.scaleX * 1.12;
  const scaleY = p.scaleY * 1.12;
  const rotZ = p.koActive ? -p.koRot : -p.tiltAngle;
  const whiteFlash = p.hitFlashTimer > 0 || p.hurtAnimationTimer > 0.12;

  if (!blinkHide) {
    // 1. Hero Sculpted 3D Voxel Figurine
    emitVoxelSprite(batch, grid, heroSet.palette, HERO_VOXEL_PROFILE, px, py, 0, scaleX, scaleY, 1.2, {
      rotZ,
      whiteFlash,
      emissiveBoost: state.flowOverdriveTimer > 0 ? 0.18 : 0,
      glossBoost: flags.plasticTheme ? 0.45 : 0,
    });

    // Plastic Brick minifigure head stud on top!
    if (flags.plasticTheme && !p.isDucking) {
      batch.addPrism(px, py + p.height * scaleY + 1.0, 0, 4.6, 1.8, 4.6, 1.0, 0.85, 0.2, 0, 0.94);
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

    // 3. 3D Hats perched cleanly atop hero head
    const headY = py + (p.isDucking ? p.duckHeight : p.standHeight) * scaleY + 1.5;
    if (state.hatId === 'crown') {
      batch.addBox(px, headY, 0, 9.5, 3.0, 7.5, 1.0, 0.84, 0.16, 0.35, 0.92, 0, rotZ);
      batch.addPyramid(px - 3, headY + 2.8, 0, 2.8, 3.2, 2.8, 1.0, 0.9, 0.25, 0.45, 0.95);
      batch.addPyramid(px, headY + 3.4, 0, 3.0, 4.0, 3.0, 1.0, 0.9, 0.25, 0.5, 0.95);
      batch.addPyramid(px + 3, headY + 2.8, 0, 2.8, 3.2, 2.8, 1.0, 0.9, 0.25, 0.45, 0.95);
    } else if (state.hatId === 'wizard') {
      batch.addPrism(px, headY - 0.5, 0, 12.5, 1.6, 12.5, 0.32, 0.22, 0.78, 0.15, 0.4);
      batch.addPyramid(px - 0.8, headY + 5.2, 0, 8.6, 10.5, 8.6, 0.38, 0.26, 0.88, 0.2, 0.45);
    } else if (state.hatId === 'santa') {
      batch.addBox(px, headY, 0, 11.0, 2.2, 8.5, 0.96, 0.98, 1.0, 0.05, 0.45);
      batch.addPyramid(px - 1.2, headY + 4.5, 0, 8.5, 8.0, 7.5, 0.9, 0.16, 0.24, 0.08, 0.35);
      batch.addBox(px - 4.8, headY + 7.2, 0, 3.0, 3.0, 3.0, 1.0, 1.0, 1.0, 0.2, 0.5);
    } else if (state.hatId === 'visor') {
      batch.addBox(px + 2.8, headY - 4.2, 2.5, 8.5, 2.6, 6.2, 0.0, 0.96, 1.0, 0.88, 0.95);
    } else if (state.hatId === 'halo') {
      const hover = Math.sin(state.elapsed * 6) * 1.2;
      for (let a = 0; a < 6; a++) {
        const ang = state.elapsed * 2.5 + (a / 6) * Math.PI * 2;
        batch.addBox(px + Math.cos(ang) * 5.8, headY + 4.8 + hover, Math.sin(ang) * 5.8, 2.4, 1.4, 2.4, 1.0, 0.94, 0.45, 0.95, 0.95);
      }
    }

    // 4. Air Dash 3D Holographic Afterimages
    if (p.dashTimer > 0 || p.smokeDashTimer > 0) {
      const afterCol = p.smokeDashTimer > 0 ? parseHexRgb('#C878FF') : parseHexRgb('#58F0FF');
      for (let t = 1; t <= 3; t++) {
        batch.addBox(px - t * 11, py + p.height * 0.5, 0, 8.5 - t, p.height * 0.8, 6.0, afterCol.r, afterCol.g, afterCol.b, 0.72, 0.8);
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
          0.92,
          0.95,
          ang,
        );
      }
    }
  }

  // 6. 3D Voxel Pet Companion (floating cleanly at z = -7 behind/above hero)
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
      { rotY: Math.sin(state.elapsed * 2.4) * 0.14 },
    );
  }

  // 7. 3D Holographic Ghost Runner (racing alongside at z = -9!)
  if (state.activeGhost && state.ghostState) {
    const gx = 76 + (state.ghostState.distanceMeters - state.distance) * 10;
    if (gx > -40 && gx < 520) {
      const gy = worldYFrom2D(state.ghostState.feetY);
      const gGrid = state.ghostState.ducking
        ? heroSet.frames.duck
        : heroSet.frames.run[Math.floor(state.elapsed * 10) % heroSet.frames.run.length];
      emitVoxelSprite(batch, gGrid, GHOST_HOLO_PALETTE, HERO_VOXEL_PROFILE, gx, gy, -9.5, 1.0, 1.0, 1.0, {
        emissiveBoost: 0.65,
      });
    }
  }

  // 8. Towering 3D Voxel Boss & 3D Spinning Energy Projectiles!
  if (state.boss) {
    const boss = state.boss;
    const vis = getBossVisual(boss.kind);
    const bx = boss.x + boss.width * 0.5;
    const by = worldYFrom2D(boss.y + boss.height);
    const pScale = boss.kind === 'omega' ? 1.85 : 1.55;
    emitVoxelSprite(batch, vis.grid, vis.palette, BOSS_VOXEL_PROFILE, bx, by, 0, pScale, pScale, 1.55, {
      rotY: Math.sin(state.elapsed * 2.2) * 0.14,
      whiteFlash: boss.hitFlash > 0,
      emissiveBoost: boss.enraged ? 0.25 : 0.08,
    });

    // Enraged orbiting energy ring for Omega Eclipse / enraged bosses
    if (boss.enraged || boss.kind === 'omega') {
      for (let r = 0; r < 6; r++) {
        const ang = state.elapsed * 4.2 + (r / 6) * Math.PI * 2;
        batch.addBox(
          bx + Math.cos(ang) * 26,
          by + boss.height * 0.5 + Math.sin(ang) * 20,
          Math.sin(ang) * 14,
          3.4,
          3.4,
          3.4,
          1.0,
          0.26,
          0.84,
          0.95,
          0.9,
          ang,
        );
      }
    }
  }

  for (let i = 0; i < state.bossProjectiles.length; i++) {
    const pr = state.bossProjectiles[i];
    const py3 = worldYFrom2D(pr.y);
    const col = pr.returning ? parseHexRgb('#FFE05C') : parseHexRgb('#FF4098');
    batch.addBox(
      pr.x,
      py3,
      0,
      pr.size * 1.15,
      pr.size * 1.15,
      pr.size * 1.15,
      col.r,
      col.g,
      col.b,
      0.92,
      0.9,
      state.elapsed * 7 + pr.id,
      state.elapsed * 5,
    );
  }
}

function emitParticlesDebrisAndWeather3D(
  batch: VoxelBatchWriter,
  state: GameState,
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
      0.45,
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
      d.shape === 'spark' ? 0.85 : 0.1,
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
        0.9,
        0.8,
        -ang,
      );
    }
  }

  // 4. 3D Weather Precipitation (Rain streaks tilted by windVx, drifting 3D snowflakes, rising embers)
  const w = state.weather;
  const reg = w.current;
  const intensity = w.intensity;
  if (intensity > 0.08 && (reg === 'rain' || reg === 'storm' || reg === 'snow' || reg === 'heat')) {
    const count = reg === 'snow' ? Math.round(42 * intensity) : Math.round(52 * intensity);
    const t = state.elapsed;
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
        batch.addBox(px, py, z, 0.75, 9.5, 0.75, 0.72, 0.9, 1.0, 0.65, 0.8, 0, tilt);
      } else if (reg === 'snow') {
        const px = ((rx * 560 - t * (34 - w.windVx * 0.25) + Math.sin(t * 2 + i) * 14) % 560 + 560) % 560 - 40;
        const py = 180 - ((ry * 185 + t * 44) % 185);
        batch.addBox(px, py, z, 2.2, 2.2, 2.2, 0.96, 0.99, 1.0, 0.55, 0.5, t * 2 + i);
      } else if (reg === 'heat') {
        const px = ((rx * 540 - t * 38) % 540 + 540) % 540 - 30;
        const py = (ry * 160 + t * 38) % 160;
        batch.addBox(px, py, z, 1.8, 1.8, 1.8, 1.0, 0.52, 0.16, 0.92, 0.6, t * 4 + i);
      }
    }
  }
}

/**
 * Populates a VoxelSceneBatch with the complete 3D diorama world for the current frame.
 * Returns the synchronized Sky3DParams for the sky dome & lighting shaders.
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

  emitTrackAndDiorama(batch, state, biome, flags, smoothScroll);
  emitSurfacePatchesAndGeysers(batch, state, flags);
  emitPlatforms(batch, state, biome, flags);
  emitPickups(batch, state, flags);
  emitHazards(batch, state, flags);
  emitPlayerPetGhostAndBoss(batch, state, flags);
  emitParticlesDebrisAndWeather3D(batch, state, flags);

  return sky;
}
