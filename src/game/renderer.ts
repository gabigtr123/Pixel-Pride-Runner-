import { getBackdropImage, resolveBackdropId } from './artAssets';
import {
  ASTRO_GLIDE_MAX_FALL,
  BIOMES,
  DISTANCE_PER_ZONE,
  GROUND_Y,
  MAX_FLOATING_TEXTS,
  MAX_PARTICLES,
  NINJA_SMOKE_DASH_DURATION,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './constants';
import { buildCustomSpriteSet } from './creator';
import { getEffectiveHeroPerk } from './engine';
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
  COIN_FRAMES,
  COIN_PALETTE,
  DOUBLE_STAR_PALETTE,
  DOUBLE_STAR_SPRITE,
  drawPixelGrid,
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
  SPIKE_PALETTE,
  SPIKE_SPRITE,
  STAR_COIN_PALETTE,
  STAR_COIN_SPRITE,
  SWOOPER_DOWN,
  SWOOPER_PALETTE,
  SWOOPER_UP,
  TURBO_DASH_PALETTE,
  TURBO_DASH_SPRITE,
  XMAS_HOPPER_CROUCH,
  XMAS_HOPPER_IDLE,
  XMAS_HOPPER_PALETTE,
  XMAS_SPIKE_PALETTE,
  XMAS_SPIKE_SPRITE,
  XMAS_SWOOPER_DOWN,
  XMAS_SWOOPER_PALETTE,
  XMAS_SWOOPER_UP,
  type PixelGrid,
} from './sprites';
import type { BiomePalette, BossKind, GameState, OrientationMode, RenderViewport } from './types';
import {
  CHRISTMAS_BIOME_PALETTE,
  NEON_BIOME_PALETTE,
  WINTER_BIOME_PALETTE,
  type WeatherCondition,
} from './weather';

type ActiveWeather = WeatherCondition | 'embers' | 'bubbles' | null;

const NEON_SPIKE_PALETTE: Record<string, string> = {
  K: '#0A051E',
  M: '#78FFFF',
  m: '#00C8F0',
  d: '#4C1896',
  R: '#FF2E97',
};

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

export interface RenderEnvironment {
  winterTheme?: boolean;
  christmasTheme?: boolean;
  neonTheme?: boolean;
  weatherOverride?: WeatherCondition | null;
  nightFactor?: number;
}

export function getRenderViewport(
  mode: OrientationMode,
  screenWidth?: number,
  screenHeight?: number,
): RenderViewport {
  const hasScreen =
    typeof screenWidth === 'number' &&
    typeof screenHeight === 'number' &&
    screenWidth > 0 &&
    screenHeight > 0;
  if (mode === 'portrait') {
    const width = 300;
    const height = hasScreen
      ? Math.max(420, Math.min(680, Math.round(width * (screenHeight / screenWidth))))
      : 520;
    const worldOffsetY = Math.max(88, Math.min(180, Math.round((height - 270) * 0.48)));
    return {
      mode: 'portrait',
      width,
      height,
      cameraX: 36,
      worldOffsetY,
    };
  }
  const height = VIRTUAL_HEIGHT;
  const width = hasScreen
    ? Math.max(360, Math.min(600, Math.round(height * (screenWidth / screenHeight))))
    : VIRTUAL_WIDTH;
  return {
    mode: 'landscape',
    width,
    height,
    cameraX: 0,
    worldOffsetY: 0,
  };
}

// Deterministic starfield coordinates for night/dawn biomes
const STARS = Array.from({ length: 42 }, (_, idx) => ({
  x: (idx * 73 + 19) % VIRTUAL_WIDTH,
  y: ((idx * 41 + 11) % 210) - 90,
  twinkleOffset: idx * 0.9,
  big: idx % 5 === 0,
}));

// Deterministic pixel cloud shapes
const CLOUDS = [
  { offset: 28, y: 34, w: 44, h: 12 },
  { offset: 158, y: 52, w: 32, h: 10 },
  { offset: 292, y: 26, w: 52, h: 14 },
  { offset: 410, y: 64, w: 36, h: 10 },
];

function parseRgb(color: string): [number, number, number] {
  if (color.startsWith('rgb')) {
    const parts = color.match(/\d+/g);
    if (parts && parts.length >= 3) {
      return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
    }
  }
  const clean = color.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseRgb(a);
  const [br, bg, bb] = parseRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

function getBlendedBiome(state: GameState): BiomePalette {
  const currIdx = state.zoneIndex % BIOMES.length;
  const nextIdx = (currIdx + 1) % BIOMES.length;
  const curr = BIOMES[currIdx];
  const next = BIOMES[nextIdx];

  // Smooth transition during the last 15% of each biome zone
  const zoneProgress = (state.distance % DISTANCE_PER_ZONE) / DISTANCE_PER_ZONE;
  if (zoneProgress < 0.85 || state.phase === 'title') {
    return curr;
  }
  const t = Math.min(1, (zoneProgress - 0.85) / 0.15);
  return {
    name: curr.name,
    celestialType: curr.celestialType,
    starAlpha: curr.starAlpha + (next.starAlpha - curr.starAlpha) * t,
    skyTop: lerpColor(curr.skyTop, next.skyTop, t),
    skyMid: lerpColor(curr.skyMid, next.skyMid, t),
    skyHorizon: lerpColor(curr.skyHorizon, next.skyHorizon, t),
    celestialColor: lerpColor(curr.celestialColor, next.celestialColor, t),
    cloudMain: lerpColor(curr.cloudMain, next.cloudMain, t),
    cloudShadow: lerpColor(curr.cloudShadow, next.cloudShadow, t),
    farMountain: lerpColor(curr.farMountain, next.farMountain, t),
    nearHill: lerpColor(curr.nearHill, next.nearHill, t),
    ruinColor: lerpColor(curr.ruinColor, next.ruinColor, t),
    ruinHighlight: lerpColor(curr.ruinHighlight, next.ruinHighlight, t),
    grassTop: lerpColor(curr.grassTop, next.grassTop, t),
    grassTrim: lerpColor(curr.grassTrim, next.grassTrim, t),
    dirtMain: lerpColor(curr.dirtMain, next.dirtMain, t),
    dirtDark: lerpColor(curr.dirtDark, next.dirtDark, t),
    dirtAccent: lerpColor(curr.dirtAccent, next.dirtAccent, t),
    weather: curr.weather,
  };
}

function getWorldThemeFlags(state: GameState, christmasTheme: boolean, neonTheme = false) {
  if (neonTheme) {
    return {
      classicIdx: 0,
      isCyberSkyway: true,
      isAtlantis: false,
      isClockwork: false,
      isAstral: false,
    };
  }
  const worldIdx = Math.max(0, state.level - 1) % 8;
  const biomeIdx = state.zoneIndex % BIOMES.length;
  const isAtlantis = !christmasTheme && (biomeIdx === 7 || (biomeIdx < 6 && worldIdx === 5));
  const isClockwork =
    !christmasTheme && !isAtlantis && (biomeIdx === 8 || (biomeIdx < 6 && worldIdx === 6));
  const isAstral =
    !christmasTheme &&
    !isAtlantis &&
    !isClockwork &&
    (biomeIdx === 9 || (biomeIdx < 6 && worldIdx === 7));
  const isCyberSkyway =
    !christmasTheme &&
    !isAtlantis &&
    !isClockwork &&
    !isAstral &&
    (biomeIdx === 6 || (biomeIdx < 6 && worldIdx === 4));
  return {
    classicIdx: worldIdx % 4,
    isCyberSkyway,
    isAtlantis,
    isClockwork,
    isAstral,
  };
}

function drawSteppedBrassGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  teeth: number,
  angle: number,
  mainColor: string,
  highlightColor: string,
  darkColor: string,
): void {
  const innerR = Math.max(4, Math.round(outerR * 0.72));
  const toothSize = Math.max(3, Math.round(outerR * 0.24));
  // Rotating stepped gear teeth
  for (let i = 0; i < teeth; i++) {
    const a = angle + (i * Math.PI * 2) / teeth;
    const tx = Math.round(cx + Math.cos(a) * outerR - toothSize * 0.5);
    const ty = Math.round(cy + Math.sin(a) * outerR - toothSize * 0.5);
    ctx.fillStyle = darkColor;
    ctx.fillRect(tx - 1, ty - 1, toothSize + 2, toothSize + 2);
    ctx.fillStyle = i % 2 === 0 ? highlightColor : mainColor;
    ctx.fillRect(tx, ty, toothSize, toothSize);
  }
  // Stepped octagonal gear rim
  ctx.fillStyle = darkColor;
  ctx.fillRect(Math.round(cx - innerR - 1), Math.round(cy - innerR * 0.7 - 1), innerR * 2 + 2, Math.round(innerR * 1.4) + 2);
  ctx.fillRect(Math.round(cx - innerR * 0.7 - 1), Math.round(cy - innerR - 1), Math.round(innerR * 1.4) + 2, innerR * 2 + 2);
  ctx.fillStyle = mainColor;
  ctx.fillRect(Math.round(cx - innerR), Math.round(cy - innerR * 0.7), innerR * 2, Math.round(innerR * 1.4));
  ctx.fillRect(Math.round(cx - innerR * 0.7), Math.round(cy - innerR), Math.round(innerR * 1.4), innerR * 2);
  // Inner hollow cutout & rotating spokes
  const holeR = Math.max(3, Math.round(innerR * 0.52));
  ctx.fillStyle = darkColor;
  ctx.fillRect(Math.round(cx - holeR), Math.round(cy - holeR), holeR * 2, holeR * 2);
  for (let s = 0; s < 4; s++) {
    const sa = angle + (s * Math.PI) / 2;
    const sx = Math.round(cx + Math.cos(sa) * (holeR * 0.65));
    const sy = Math.round(cy + Math.sin(sa) * (holeR * 0.65));
    ctx.fillStyle = highlightColor;
    ctx.fillRect(sx - 1, sy - 1, 3, 3);
  }
  // Center axle hub
  ctx.fillStyle = highlightColor;
  ctx.fillRect(Math.round(cx - 2), Math.round(cy - 2), 4, 4);
}

function applyDayNightCycle(biome: BiomePalette, nightFactor: number): BiomePalette {
  const nf = Math.max(0, Math.min(1, nightFactor));
  if (nf <= 0.01) return biome;

  // Golden sunset/dawn glow peaks around nf = 0.5
  const duskGlow = Math.max(0, 1 - Math.abs(nf - 0.5) * 2.6);
  const skyTopNight = '#0B1028';
  const skyMidNight = '#16224A';
  const skyHorNight = '#283A6E';

  const baseSkyMid = lerpColor(biome.skyMid, skyMidNight, nf * 0.88);
  const baseSkyHor = lerpColor(biome.skyHorizon, skyHorNight, nf * 0.85);

  return {
    ...biome,
    celestialType: nf >= 0.62 ? 'moon' : nf >= 0.34 ? 'sunset' : 'sun',
    celestialColor:
      nf >= 0.62
        ? '#F2F6FF'
        : nf >= 0.34
          ? lerpColor('#FFE478', '#FF9858', duskGlow)
          : biome.celestialColor,
    starAlpha: Math.max(biome.starAlpha, Math.max(0, (nf - 0.35) / 0.65) * 0.92),
    skyTop: lerpColor(biome.skyTop, skyTopNight, nf * 0.9),
    skyMid: duskGlow > 0.05 ? lerpColor(baseSkyMid, '#C86068', duskGlow * 0.42) : baseSkyMid,
    skyHorizon: duskGlow > 0.05 ? lerpColor(baseSkyHor, '#F4A262', duskGlow * 0.55) : baseSkyHor,
    cloudMain: lerpColor(biome.cloudMain, '#485888', nf * 0.68),
    cloudShadow: lerpColor(biome.cloudShadow, '#263056', nf * 0.72),
    farMountain: lerpColor(biome.farMountain, '#1A2446', nf * 0.58),
    nearHill: lerpColor(biome.nearHill, '#1F2C4C', nf * 0.52),
    ruinColor: lerpColor(biome.ruinColor, '#2A3458', nf * 0.52),
    ruinHighlight: lerpColor(biome.ruinHighlight, '#586A9C', nf * 0.45),
  };
}

function drawSkyAndCelestial(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  christmasTheme = false,
  neonTheme = false,
): void {
  const left = view.cameraX - 8;
  const width = view.width + 16;
  const top = -view.worldOffsetY - 8;

  // Stepped retro 8-bit sky bands (extends seamlessly upward in portrait mode)
  ctx.fillStyle = biome.skyTop;
  ctx.fillRect(left, top, width, 74 - top);
  ctx.fillStyle = biome.skyMid;
  ctx.fillRect(left, 74, width, 76);
  ctx.fillStyle = biome.skyHorizon;
  ctx.fillRect(left, 150, width, GROUND_Y - 150);

  // Subtle stepped dither seams between sky bands
  const ditherStart = Math.floor(left / 4) * 4;
  ctx.fillStyle = biome.skyMid;
  for (let x = ditherStart; x < left + width; x += 4) {
    ctx.fillRect(x, 72, 2, 2);
  }
  ctx.fillStyle = biome.skyHorizon;
  for (let x = ditherStart + 2; x < left + width; x += 4) {
    ctx.fillRect(x, 148, 2, 2);
  }

  // Animated 8-bit Aurora Borealis ribbons in Christmas theme
  if (christmasTheme) {
    const auroraStart = Math.floor(left / 8) * 8;
    for (let x = auroraStart, col = 0; x < left + width; x += 8, col++) {
      const wave = Math.sin(state.elapsed * 1.5 + col * 0.32) * 10;
      const ay = Math.round(28 + wave);
      const ah = 18 + Math.round(Math.cos(state.elapsed * 1.1 + col * 0.45) * 6);
      ctx.fillStyle = col % 3 === 0 ? 'rgba(72, 240, 168, 0.28)' : col % 3 === 1 ? 'rgba(88, 216, 255, 0.22)' : 'rgba(200, 120, 255, 0.18)';
      ctx.fillRect(x, ay, 8, ah);
      ctx.fillStyle = 'rgba(180, 255, 224, 0.24)';
      ctx.fillRect(x, ay + ah - 4, 8, 4);
    }
  }

  // Pulsing synthwave horizon equalizer beams in Neon theme
  if (neonTheme) {
    const eqStart = Math.floor(left / 12) * 12;
    for (let x = eqStart, col = 0; x < left + width; x += 12, col++) {
      const h = 14 + Math.round((0.5 + 0.5 * Math.sin(state.elapsed * 3.8 + col * 0.65)) * 22);
      ctx.fillStyle = col % 2 === 0 ? 'rgba(0, 245, 255, 0.14)' : 'rgba(255, 46, 151, 0.16)';
      ctx.fillRect(x, GROUND_Y - 24 - h, 8, h);
    }
  }

  // Twinkling stars
  if (biome.starAlpha > 0.02) {
    ctx.save();
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i];
      if (s.y < top || s.y > 130) continue;
      const twinkle = 0.45 + 0.55 * Math.sin(state.elapsed * 3.2 + s.twinkleOffset);
      ctx.globalAlpha = biome.starAlpha * twinkle;
      ctx.fillStyle = neonTheme
        ? i % 3 === 0
          ? '#78FFFF'
          : i % 3 === 1
            ? '#FF78D8'
            : '#FFFFFF'
        : '#FFF9E0';
      const sz = s.big ? 2 : 1;
      ctx.fillRect(s.x, s.y, sz, sz);
    }
    ctx.restore();
  }

  // Celestial body (pixel sun / sunset disc / crescent moon) anchored to active viewport
  const { isCyberSkyway, isAtlantis, isClockwork, isAstral } = getWorldThemeFlags(
    state,
    christmasTheme,
    neonTheme,
  );

  // World 8: Astral Citadel nebula dither sky bands
  if (isAstral) {
    const nebStart = Math.floor(left / 12) * 12;
    for (let x = nebStart, col = 0; x < left + width; x += 12, col++) {
      const wave = Math.round(Math.sin(state.elapsed * 0.7 + col * 0.45) * 10);
      const ny = 34 + wave;
      ctx.fillStyle =
        col % 3 === 0
          ? 'rgba(216, 88, 248, 0.22)'
          : col % 3 === 1
            ? 'rgba(136, 72, 200, 0.2)'
            : 'rgba(120, 248, 255, 0.14)';
      ctx.fillRect(x, ny, 12, 20);
      // Checkerboard pixel dither fringe
      ctx.fillStyle = 'rgba(255, 136, 244, 0.22)';
      for (let dx = 0; dx < 12; dx += 4) {
        ctx.fillRect(x + dx, ny - 2, 2, 2);
        ctx.fillRect(x + dx + 2, ny + 20, 2, 2);
      }
    }
  }

  // World 6: Sunken Atlantis underwater caustic light rays
  if (isAtlantis) {
    for (let r = 0; r < 6; r++) {
      const sway = Math.round(Math.sin(state.elapsed * 0.85 + r * 1.1) * 10);
      const rayX = Math.round(view.cameraX + ((r * 86 + 24 + sway) % (view.width + 60)) - 20);
      const rayW = 14 + (r % 3) * 6;
      for (let band = 0; band < 7; band++) {
        const y = top + band * 34;
        const slant = band * 5;
        ctx.fillStyle =
          band < 3 ? 'rgba(152, 255, 244, 0.14)' : 'rgba(88, 248, 232, 0.08)';
        ctx.fillRect(rayX + slant, y, rayW, 34);
      }
    }
    // Shimmering ocean surface caustics along upper band
    ctx.fillStyle = 'rgba(152, 255, 244, 0.22)';
    const surfStart = Math.floor(left / 16) * 16;
    for (let x = surfStart, idx = 0; x < left + width; x += 16, idx++) {
      const sy = top + 6 + Math.round(Math.sin(state.elapsed * 2.4 + idx) * 2);
      ctx.fillRect(x, sy, 10, 2);
    }
  }

  const cx = view.cameraX + view.width - (view.mode === 'portrait' ? 54 : 82);
  const cy = neonTheme
    ? view.mode === 'portrait'
      ? 24
      : 66
    : biome.celestialType === 'sunset'
      ? 128
      : view.mode === 'portrait'
        ? 16
        : 54;
  if (neonTheme) {
    // Giant synthwave striped neon sun with outer magenta halo
    ctx.fillStyle = 'rgba(255, 46, 151, 0.22)';
    ctx.fillRect(cx - 22, cy - 22, 44, 44);
    ctx.fillStyle = '#FFE848';
    ctx.fillRect(cx - 12, cy - 18, 24, 9);
    ctx.fillRect(cx - 16, cy - 14, 32, 7);
    ctx.fillStyle = '#FF7B28';
    ctx.fillRect(cx - 18, cy - 7, 36, 10);
    ctx.fillStyle = '#FF2E97';
    ctx.fillRect(cx - 16, cy + 3, 32, 11);
    ctx.fillRect(cx - 12, cy + 14, 24, 4);
    // Horizontal scanline slits across the lower half of the synthwave sun
    ctx.fillStyle = biome.skyMid;
    ctx.fillRect(cx - 18, cy - 1, 36, 2);
    ctx.fillRect(cx - 18, cy + 4, 36, 2);
    ctx.fillRect(cx - 16, cy + 9, 32, 2);
    ctx.fillRect(cx - 14, cy + 13, 28, 2);
    // Electric magenta & cyan horizon glow bands
    ctx.fillStyle = 'rgba(255, 46, 151, 0.28)';
    ctx.fillRect(left, GROUND_Y - 40, width, 18);
    ctx.fillStyle = 'rgba(0, 245, 255, 0.28)';
    ctx.fillRect(left, GROUND_Y - 22, width, 22);
  } else {
    ctx.fillStyle = biome.celestialColor;
    ctx.fillRect(cx - 10, cy - 14, 20, 28);
    ctx.fillRect(cx - 14, cy - 10, 28, 20);
    if (isCyberSkyway) {
      // Retro synthwave scanline slits across the neon moon/disc + magenta horizon glow
      ctx.fillStyle = biome.skyTop;
      ctx.fillRect(cx - 14, cy - 2, 28, 2);
      ctx.fillRect(cx - 14, cy + 3, 28, 2);
      ctx.fillRect(cx - 12, cy + 8, 24, 2);
      ctx.fillStyle = 'rgba(255, 88, 200, 0.22)';
      ctx.fillRect(left, GROUND_Y - 38, width, 16);
      ctx.fillStyle = 'rgba(72, 240, 255, 0.25)';
      ctx.fillRect(left, GROUND_Y - 22, width, 22);
    } else if (isAstral) {
      // Cosmic ringed eclipse disc
      ctx.fillStyle = '#08041C';
      ctx.fillRect(cx - 8, cy - 8, 16, 16);
      ctx.fillStyle = '#FFE858';
      ctx.fillRect(cx - 22, cy - 1, 44, 2);
      ctx.fillStyle = '#FF88F4';
      ctx.fillRect(cx - 18, cy + 1, 36, 1);
    } else if (isAtlantis) {
      // Soft luminous ocean sun-glow disc
      ctx.fillStyle = 'rgba(152, 255, 244, 0.24)';
      ctx.fillRect(cx - 18, cy - 18, 36, 36);
    } else if (biome.celestialType === 'moon') {
      ctx.fillStyle = biome.skyTop;
      ctx.fillRect(cx - 4, cy - 12, 14, 22);
      ctx.fillRect(cx - 8, cy - 8, 14, 14);
    }
  }

  // World 7: Clockwork Skyship distant dirigible airship silhouettes
  if (isClockwork) {
    for (let s = 0; s < 2; s++) {
      const span = view.width + 180;
      const dir = s === 0 ? 1 : -1;
      const ax = Math.round(
        view.cameraX -
          70 +
          ((((s * 210 + state.elapsed * (s === 0 ? 12 : 8) * dir) % span) + span) % span),
      );
      const ay = (s === 0 ? 46 : 74) + Math.round(Math.sin(state.elapsed * 1.4 + s * 2) * 3);
      // Dirigible envelope
      ctx.fillStyle = '#361E14';
      ctx.fillRect(ax + 4, ay, 30, 12);
      ctx.fillRect(ax, ay + 2, 38, 8);
      ctx.fillStyle = '#9C5C30';
      ctx.fillRect(ax + 6, ay + 2, 26, 4);
      ctx.fillStyle = '#F4C860';
      ctx.fillRect(ax + 2, ay + 6, 34, 2);
      // Tail fin & spinning propeller
      ctx.fillStyle = '#6C4828';
      ctx.fillRect(ax - 4, ay + 1, 5, 4);
      ctx.fillRect(ax - 4, ay + 7, 5, 4);
      if (Math.floor(state.elapsed * 16 + s) % 2 === 0) {
        ctx.fillStyle = '#FFF0A0';
        ctx.fillRect(ax - 5, ay + 3, 2, 6);
      }
      // Gondola cabin underneath
      ctx.fillStyle = '#4A2818';
      ctx.fillRect(ax + 13, ay + 13, 12, 5);
      ctx.fillStyle = '#FFE070';
      ctx.fillRect(ax + 15, ay + 14, 2, 2);
      ctx.fillRect(ax + 19, ay + 14, 2, 2);
      ctx.fillRect(ax + 23, ay + 14, 2, 2);
    }
  }

  // Santa's Sleigh & 2 Reindeer silhouette gliding across the Christmas sky
  if (christmasTheme) {
    const span = view.width + 160;
    const sx = Math.round(view.cameraX - 60 + ((state.elapsed * 18) % span));
    const sy = Math.round(44 + Math.sin(state.elapsed * 2.1) * 4);
    // Gold stardust trail behind sleigh
    for (let t = 1; t <= 4; t++) {
      if ((Math.floor(state.elapsed * 10) + t) % 2 === 0) {
        ctx.fillStyle = t % 2 === 0 ? '#FFE05C' : '#FFFFFF';
        ctx.fillRect(sx - t * 7, sy + 4 + (t % 2) * 2, 2, 2);
      }
    }
    // Sleigh runners & body
    ctx.fillStyle = '#FFE05C';
    ctx.fillRect(sx, sy + 7, 15, 1);
    ctx.fillRect(sx + 14, sy + 5, 2, 2);
    ctx.fillStyle = '#E83044';
    ctx.fillRect(sx + 1, sy + 3, 12, 4);
    ctx.fillRect(sx + 1, sy + 1, 5, 3);
    // Santa silhouette
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(sx + 6, sy, 3, 3);
    ctx.fillStyle = '#E83044';
    ctx.fillRect(sx + 6, sy - 2, 3, 2);
    // Reins + 2 Reindeer silhouettes
    ctx.fillStyle = 'rgba(255, 224, 92, 0.75)';
    ctx.fillRect(sx + 13, sy + 3, 22, 1);
    for (let r = 0; r < 2; r++) {
      const rx = sx + 20 + r * 11;
      const ry = sy + 2 + ((Math.floor(state.elapsed * 8) + r) % 2);
      ctx.fillStyle = '#181E38';
      ctx.fillRect(rx, ry, 7, 3);
      ctx.fillRect(rx + 5, ry - 2, 3, 3);
      ctx.fillRect(rx + 1, ry + 3, 1, 2);
      ctx.fillRect(rx + 5, ry + 3, 1, 2);
      // Lead reindeer Rudolph blinking red nose!
      if (r === 1) {
        ctx.fillStyle = Math.floor(state.elapsed * 8) % 2 === 0 ? '#FF2838' : '#FF8890';
        ctx.fillRect(rx + 8, ry - 1, 2, 2);
      }
    }
  }
}

function drawParallaxWorld(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  winterTheme = false,
  christmasTheme = false,
  neonTheme = false,
): void {
  const scroll = state.worldScroll;
  const viewRight = view.cameraX + view.width;

  // 1. Pixel clouds (slow parallax)
  const cloudScroll = scroll * 0.1;
  for (let i = 0; i < CLOUDS.length; i++) {
    const c = CLOUDS[i];
    const span = VIRTUAL_WIDTH + 90;
    const x = Math.round(((c.offset - cloudScroll) % span + span) % span) - 60;
    ctx.fillStyle = biome.cloudShadow;
    ctx.fillRect(x + 2, c.y + 4, c.w, c.h - 2);
    ctx.fillStyle = biome.cloudMain;
    ctx.fillRect(x, c.y + 2, c.w, c.h - 4);
    ctx.fillRect(x + 6, c.y - 4, c.w - 14, 8);
    ctx.fillRect(x + 12, c.y - 8, Math.max(10, c.w - 26), 6);
    if (neonTheme) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 245, 255, 0.55)' : 'rgba(255, 46, 151, 0.55)';
      ctx.fillRect(x, c.y + c.h - 3, c.w, 1);
    }
  }

  const {
    classicIdx: landscapeIdx,
    isCyberSkyway,
    isAtlantis,
    isClockwork,
    isAstral,
  } = getWorldThemeFlags(state, christmasTheme, neonTheme);

  // 2. Far parallax silhouettes (unique architecture per landscape level)
  const mtnScroll = scroll * 0.2;
  const mtnTile = 120;
  const mtnOffset = -((mtnScroll % mtnTile + mtnTile) % mtnTile);
  for (let base = mtnOffset - mtnTile; base < viewRight + mtnTile; base += mtnTile) {
    const bx = Math.round(base);
    if (christmasTheme) {
      // North Pole snow-capped alpine peak + candy-striped North Pole beacon tower
      for (let step = 0; step < 14; step++) {
        const w = 66 - step * 4;
        ctx.fillStyle = step >= 9 ? '#F4FAFF' : biome.farMountain;
        ctx.fillRect(bx + 6 + step * 2, GROUND_Y - 12 - step * 5, w, 6);
      }
      // North Pole candy-striped lighthouse beacon
      for (let y = 0; y < 44; y += 6) {
        ctx.fillStyle = (y / 6) % 2 === 0 ? '#E83044' : '#FFFDF5';
        ctx.fillRect(bx + 88, GROUND_Y - 44 + y, 10, 6);
      }
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(bx + 86, GROUND_Y - 50, 14, 6);
      if (Math.floor(state.elapsed * 4) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 224, 92, 0.35)';
        ctx.fillRect(bx + 82, GROUND_Y - 54, 22, 12);
      }
    } else if (isAtlantis) {
      // World 6 / BIOMES[7]: Sunken Atlantis — distant domed temple silhouettes & deep coral spires
      ctx.fillStyle = biome.farMountain;
      ctx.fillRect(bx + 8, GROUND_Y - 52, 46, 52);
      ctx.fillRect(bx + 14, GROUND_Y - 64, 34, 12);
      ctx.fillRect(bx + 22, GROUND_Y - 72, 18, 8);
      // Glowing cyan trident spire
      ctx.fillStyle = '#58F8E8';
      ctx.fillRect(bx + 30, GROUND_Y - 82, 2, 10);
      ctx.fillRect(bx + 26, GROUND_Y - 80, 10, 2);
      // Temple archways
      ctx.fillStyle = biome.skyHorizon;
      ctx.fillRect(bx + 16, GROUND_Y - 32, 8, 22);
      ctx.fillRect(bx + 36, GROUND_Y - 32, 8, 22);
      // Tall coral spire silhouettes
      ctx.fillStyle = '#12506A';
      ctx.fillRect(bx + 72, GROUND_Y - 60, 8, 60);
      ctx.fillRect(bx + 66, GROUND_Y - 44, 6, 4);
      ctx.fillRect(bx + 80, GROUND_Y - 50, 8, 4);
      ctx.fillRect(bx + 96, GROUND_Y - 40, 12, 40);
      ctx.fillStyle = '#38E8C8';
      ctx.fillRect(bx + 74, GROUND_Y - 62, 4, 4);
      ctx.fillRect(bx + 100, GROUND_Y - 42, 4, 4);
    } else if (isClockwork) {
      // World 7 / BIOMES[8]: Clockwork Skyship — giant rotating stepped brass gears & copper cloud towers
      drawSteppedBrassGear(
        ctx,
        bx + 34,
        GROUND_Y - 46,
        24,
        10,
        state.elapsed * 0.45,
        '#9E622C',
        '#F4C860',
        '#462414',
      );
      drawSteppedBrassGear(
        ctx,
        bx + 86,
        GROUND_Y - 30,
        17,
        8,
        -state.elapsed * 0.65 + 0.4,
        '#8A5226',
        '#E8B44C',
        '#3C1E12',
      );
      // Copper skyship cloud bank at horizon
      ctx.fillStyle = '#C48448';
      ctx.fillRect(bx, GROUND_Y - 12, 120, 12);
      ctx.fillStyle = '#E8A854';
      ctx.fillRect(bx + 10, GROUND_Y - 16, 44, 6);
      ctx.fillRect(bx + 68, GROUND_Y - 14, 38, 4);
    } else if (isAstral) {
      // World 8 / BIOMES[9]: Astral Citadel — floating obsidian monoliths with glowing rune slits
      const bob1 = Math.round(Math.sin(state.elapsed * 1.3 + base * 0.03) * 4);
      const bob2 = Math.round(Math.cos(state.elapsed * 1.1 + base * 0.05) * 3);
      // Tall hovering monolith
      ctx.fillStyle = '#180A34';
      ctx.fillRect(bx + 14, GROUND_Y - 94 + bob1, 22, 62);
      ctx.fillRect(bx + 18, GROUND_Y - 102 + bob1, 14, 8);
      ctx.fillRect(bx + 18, GROUND_Y - 32 + bob1, 14, 6);
      ctx.fillStyle = '#FF78E8';
      ctx.fillRect(bx + 23, GROUND_Y - 86 + bob1, 4, 40);
      ctx.fillStyle = '#78F8FF';
      ctx.fillRect(bx + 24, GROUND_Y - 80 + bob1, 2, 28);
      // Secondary floating crystal obelisk
      ctx.fillStyle = '#24104A';
      ctx.fillRect(bx + 72, GROUND_Y - 76 + bob2, 26, 44);
      ctx.fillRect(bx + 78, GROUND_Y - 84 + bob2, 14, 8);
      ctx.fillStyle = '#B878FF';
      ctx.fillRect(bx + 72, GROUND_Y - 76 + bob2, 2, 44);
      ctx.fillRect(bx + 82, GROUND_Y - 68 + bob2, 6, 4);
      ctx.fillRect(bx + 82, GROUND_Y - 56 + bob2, 6, 4);
      ctx.fillStyle = '#FFE858';
      ctx.fillRect(bx + 84, GROUND_Y - 46 + bob2, 2, 8);
    } else if (isCyberSkyway) {
      // Level 5 / BIOMES[6]: Cyber Neon Skyway — cyberpunk neon skyline spires & holograms
      const cyberTowers = [
        { ox: 4, w: 22, h: 78, accent: '#58F0FF' },
        { ox: 30, w: 28, h: 96, accent: '#FF58C8' },
        { ox: 62, w: 20, h: 66, accent: '#C878FF' },
        { ox: 86, w: 28, h: 84, accent: '#58F0FF' },
      ];
      for (let ti = 0; ti < cyberTowers.length; ti++) {
        const t = cyberTowers[ti];
        ctx.fillStyle = '#140C30';
        ctx.fillRect(bx + t.ox, GROUND_Y - t.h, t.w, t.h);
        // Glowing neon vertical rim
        ctx.fillStyle = t.accent;
        ctx.fillRect(bx + t.ox, GROUND_Y - t.h, 2, t.h);
        ctx.fillRect(bx + t.ox, GROUND_Y - t.h, t.w, 2);
        // Spire antenna + pulsing beacon
        const antX = bx + t.ox + Math.floor(t.w / 2);
        ctx.fillStyle = '#58F0FF';
        ctx.fillRect(antX, GROUND_Y - t.h - 12, 2, 12);
        if ((Math.floor(state.elapsed * 4) + ti) % 2 === 0) {
          ctx.fillStyle = '#FF58C8';
          ctx.fillRect(antX - 1, GROUND_Y - t.h - 14, 4, 3);
        }
        // Horizontal synthwave window strips
        ctx.fillStyle = ti % 2 === 0 ? 'rgba(88, 240, 255, 0.72)' : 'rgba(255, 88, 200, 0.68)';
        for (let wy = GROUND_Y - t.h + 8; wy < GROUND_Y - 14; wy += 8) {
          ctx.fillRect(bx + t.ox + 5, wy, t.w - 9, 2);
        }
      }
    } else if (landscapeIdx === 1) {
      // Level 2: Pyramid Canyon — stepped desert mesas & distant twin pyramids
      ctx.fillStyle = biome.farMountain;
      ctx.fillRect(bx + 6, GROUND_Y - 46, 48, 46);
      ctx.fillRect(bx + 12, GROUND_Y - 56, 36, 10);
      ctx.fillStyle = winterTheme ? '#F4FAFF' : biome.cloudShadow;
      ctx.fillRect(bx + 12, GROUND_Y - 56, 36, 4);
      // Giant far pyramid
      for (let step = 0; step < 13; step++) {
        const w = 54 - step * 4;
        ctx.fillStyle = step >= 10 && winterTheme ? '#F4FAFF' : biome.farMountain;
        ctx.fillRect(bx + 62 + step * 2, GROUND_Y - 8 - step * 5, w, 5);
        ctx.fillStyle = biome.cloudShadow;
        ctx.fillRect(bx + 62 + step * 2, GROUND_Y - 8 - step * 5, Math.max(2, Math.floor(w * 0.35)), 5);
      }
    } else if (landscapeIdx === 2) {
      // Level 3: Starlight City — distant retro pixel skyline towers
      const towers = [
        { ox: 6, w: 22, h: 68 },
        { ox: 32, w: 28, h: 86 },
        { ox: 64, w: 20, h: 58 },
        { ox: 88, w: 26, h: 74 },
      ];
      for (const t of towers) {
        ctx.fillStyle = biome.farMountain;
        ctx.fillRect(bx + t.ox, GROUND_Y - t.h, t.w, t.h);
        if (winterTheme) {
          ctx.fillStyle = '#F4FAFF';
          ctx.fillRect(bx + t.ox, GROUND_Y - t.h - 2, t.w, 3);
        }
        // Rooftop antenna
        ctx.fillStyle = biome.ruinHighlight;
        ctx.fillRect(bx + t.ox + Math.floor(t.w / 2), GROUND_Y - t.h - 10, 2, 10);
        // Glowing pixel windows
        ctx.fillStyle = biome.starAlpha > 0.3 ? '#FFE478' : biome.cloudShadow;
        for (let wy = GROUND_Y - t.h + 6; wy < GROUND_Y - 12; wy += 9) {
          for (let wx = bx + t.ox + 4; wx < bx + t.ox + t.w - 4; wx += 6) {
            ctx.fillRect(wx, wy, 3, 4);
          }
        }
      }
    } else if (landscapeIdx === 3) {
      // Level 4: Crystal Peaks — jagged twin crystal/volcanic spires
      for (let step = 0; step < 16; step++) {
        const w = Math.max(4, 34 - step * 2);
        ctx.fillStyle = step >= 12 ? '#78E8FF' : biome.farMountain;
        ctx.fillRect(bx + 12 + step, GROUND_Y - 10 - step * 5, w, 6);
      }
      for (let step = 0; step < 13; step++) {
        const w = Math.max(4, 28 - step * 2);
        ctx.fillStyle = step >= 9 ? '#E878FF' : biome.farMountain;
        ctx.fillRect(bx + 68 + step, GROUND_Y - 10 - step * 5, w, 6);
      }
    } else {
      // Level 1: Highland Meadows — stepped mountain peaks
      for (let step = 0; step < 14; step++) {
        const w = 64 - step * 4;
        ctx.fillStyle =
          step >= (winterTheme ? 9 : 11)
            ? winterTheme
              ? '#F4FAFF'
              : biome.cloudShadow
            : biome.farMountain;
        ctx.fillRect(bx + 8 + step * 2, GROUND_Y - 12 - step * 5, w, 6);
      }
      for (let step = 0; step < 10; step++) {
        const w = 52 - step * 4;
        ctx.fillStyle =
          step >= (winterTheme ? 6 : 8)
            ? winterTheme
              ? '#F4FAFF'
              : biome.cloudShadow
            : biome.farMountain;
        ctx.fillRect(bx + 62 + step * 2, GROUND_Y - 12 - step * 5, w, 6);
      }
    }
  }

  // 3. Midground pixel scenery (distinct landmarks for each landscape level)
  const hillScroll = scroll * 0.42;
  const hillTile = 160;
  const hillOffset = -((hillScroll % hillTile + hillTile) % hillTile);
  const blinkPhase = Math.floor(state.elapsed * 3.5);
  const lightPalette = ['#FF3848', '#FFE05C', '#58E8FF', '#48F088'];
  for (let base = hillOffset - hillTile; base < viewRight + hillTile; base += hillTile) {
    const bx = Math.round(base);
    if (christmasTheme) {
      // Snowy rolling hill
      ctx.fillStyle = biome.nearHill;
      ctx.fillRect(bx, GROUND_Y - 22, 100, 22);
      ctx.fillRect(bx + 14, GROUND_Y - 30, 72, 8);
      ctx.fillStyle = '#F4FAFF';
      ctx.fillRect(bx + 14, GROUND_Y - 30, 72, 3);
      ctx.fillRect(bx, GROUND_Y - 22, 14, 2);

      // Decorated 8-bit Christmas Tree with star topper & blinking fairy lights
      ctx.fillStyle = '#5A3018';
      ctx.fillRect(bx + 20, GROUND_Y - 10, 6, 10);
      ctx.fillStyle = '#1C6E42';
      ctx.fillRect(bx + 10, GROUND_Y - 18, 26, 8);
      ctx.fillRect(bx + 13, GROUND_Y - 26, 20, 8);
      ctx.fillRect(bx + 17, GROUND_Y - 33, 12, 7);
      ctx.fillRect(bx + 20, GROUND_Y - 38, 6, 5);
      // Snow frosting on tree tips
      ctx.fillStyle = '#F4FAFF';
      ctx.fillRect(bx + 13, GROUND_Y - 26, 20, 2);
      ctx.fillRect(bx + 17, GROUND_Y - 33, 12, 2);
      // Golden star topper
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(bx + 21, GROUND_Y - 43, 4, 4);
      ctx.fillRect(bx + 22, GROUND_Y - 45, 2, 7);
      // Blinking multicolor fairy lights
      const bulbs: [number, number][] = [
        [15, 14], [23, 15], [30, 14], [17, 22], [26, 22], [21, 29],
      ];
      for (let bi = 0; bi < bulbs.length; bi++) {
        ctx.fillStyle = lightPalette[(blinkPhase + bi) % lightPalette.length];
        ctx.fillRect(bx + bulbs[bi][0], GROUND_Y - bulbs[bi][1], 2, 2);
      }

      // Festive Snowman wearing Santa Hat
      ctx.fillStyle = '#F4FAFF';
      ctx.fillRect(bx + 54, GROUND_Y - 8, 8, 8);
      ctx.fillRect(bx + 55, GROUND_Y - 14, 6, 6);
      ctx.fillStyle = '#E83044';
      ctx.fillRect(bx + 54, GROUND_Y - 9, 8, 2); // scarf
      ctx.fillRect(bx + 55, GROUND_Y - 17, 6, 3); // Santa hat
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx + 54, GROUND_Y - 15, 8, 2); // hat brim
      ctx.fillRect(bx + 60, GROUND_Y - 18, 2, 2); // pom-pom
      ctx.fillStyle = '#FF8820';
      ctx.fillRect(bx + 60, GROUND_Y - 12, 3, 1); // carrot nose

      // Santa's Workshop / Gingerbread Cabin with warm glowing windows & rising chimney smoke
      ctx.fillStyle = '#7C3E24';
      ctx.fillRect(bx + 94, GROUND_Y - 34, 46, 34);
      // Candy-cane corner trim
      for (let cy = 0; cy < 32; cy += 4) {
        ctx.fillStyle = (cy / 4) % 2 === 0 ? '#E83044' : '#FFFDF5';
        ctx.fillRect(bx + 94, GROUND_Y - 32 + cy, 3, 4);
        ctx.fillRect(bx + 137, GROUND_Y - 32 + cy, 3, 4);
      }
      // Pitched snow-laden roof
      ctx.fillStyle = '#A41E34';
      ctx.fillRect(bx + 90, GROUND_Y - 40, 54, 6);
      ctx.fillRect(bx + 98, GROUND_Y - 46, 38, 6);
      ctx.fillRect(bx + 106, GROUND_Y - 50, 22, 4);
      ctx.fillStyle = '#F4FAFF';
      ctx.fillRect(bx + 90, GROUND_Y - 41, 54, 3);
      ctx.fillRect(bx + 98, GROUND_Y - 47, 38, 3);
      ctx.fillRect(bx + 106, GROUND_Y - 51, 22, 3);
      // Brick chimney + animated pixel smoke puffs
      ctx.fillStyle = '#8A2834';
      ctx.fillRect(bx + 126, GROUND_Y - 56, 7, 12);
      const smokeLift = Math.floor((state.elapsed * 12) % 14);
      ctx.fillStyle = 'rgba(232, 244, 255, 0.55)';
      ctx.fillRect(bx + 128, GROUND_Y - 60 - smokeLift, 4, 4);
      ctx.fillRect(bx + 131, GROUND_Y - 66 - ((smokeLift + 7) % 14), 5, 4);
      // Warm glowing golden windows & festive wreath over door
      ctx.fillStyle = '#FFE068';
      ctx.fillRect(bx + 102, GROUND_Y - 26, 8, 8);
      ctx.fillRect(bx + 124, GROUND_Y - 26, 8, 8);
      ctx.fillStyle = '#7C3E24';
      ctx.fillRect(bx + 105, GROUND_Y - 26, 2, 8);
      ctx.fillRect(bx + 102, GROUND_Y - 23, 8, 2);
      ctx.fillRect(bx + 127, GROUND_Y - 26, 2, 8);
      ctx.fillRect(bx + 124, GROUND_Y - 23, 8, 2);
      // Door + green wreath
      ctx.fillStyle = '#4A2212';
      ctx.fillRect(bx + 113, GROUND_Y - 18, 8, 18);
      ctx.fillStyle = '#38C868';
      ctx.fillRect(bx + 114, GROUND_Y - 26, 6, 5);
      ctx.fillStyle = '#FF3848';
      ctx.fillRect(bx + 116, GROUND_Y - 24, 2, 2);
    } else if (isAtlantis) {
      // World 6 / BIOMES[7]: Sunken Atlantis — coral arches, bioluminescent pillars & kelp
      ctx.fillStyle = biome.nearHill;
      ctx.fillRect(bx + 6, GROUND_Y - 18, 86, 18);
      ctx.fillRect(bx + 18, GROUND_Y - 26, 60, 8);
      // Vibrant coral arch
      ctx.fillStyle = '#E85888';
      ctx.fillRect(bx + 18, GROUND_Y - 42, 8, 42);
      ctx.fillRect(bx + 54, GROUND_Y - 42, 8, 42);
      ctx.fillRect(bx + 22, GROUND_Y - 48, 36, 8);
      ctx.fillStyle = '#FF98B8';
      ctx.fillRect(bx + 24, GROUND_Y - 48, 32, 3);
      ctx.fillRect(bx + 18, GROUND_Y - 36, 3, 28);
      // Bioluminescent sunken Atlantean obelisk
      ctx.fillStyle = biome.ruinColor;
      ctx.fillRect(bx + 104, GROUND_Y - 50, 18, 50);
      ctx.fillRect(bx + 100, GROUND_Y - 54, 26, 5);
      ctx.fillStyle = blinkPhase % 2 === 0 ? '#58F8E8' : '#98FFF4';
      ctx.fillRect(bx + 111, GROUND_Y - 44, 4, 26);
      // Swaying pixel kelp fronds
      const kelpSway = Math.round(Math.sin(state.elapsed * 2.8 + bx * 0.05) * 2);
      ctx.fillStyle = '#18A888';
      ctx.fillRect(bx + 84, GROUND_Y - 14, 3, 14);
      ctx.fillRect(bx + 84 + kelpSway, GROUND_Y - 28, 3, 14);
      ctx.fillRect(bx + 136, GROUND_Y - 16, 3, 16);
      ctx.fillRect(bx + 136 - kelpSway, GROUND_Y - 30, 3, 14);
    } else if (isClockwork) {
      // World 7 / BIOMES[8]: Clockwork Skyship — interlocking brass cogs, riveted iron girders & steam puffs
      ctx.fillStyle = '#4A2A1A';
      ctx.fillRect(bx, GROUND_Y - 16, 160, 16);
      // Riveted skyship railing
      ctx.fillStyle = '#B87834';
      ctx.fillRect(bx, GROUND_Y - 22, 160, 3);
      for (let rx = 8; rx < 160; rx += 16) {
        ctx.fillStyle = '#784820';
        ctx.fillRect(bx + rx, GROUND_Y - 22, 3, 22);
        ctx.fillStyle = '#F4C860';
        ctx.fillRect(bx + rx + 1, GROUND_Y - 21, 1, 2);
      }
      // Interlocking midground cogs
      drawSteppedBrassGear(
        ctx,
        bx + 42,
        GROUND_Y - 28,
        14,
        8,
        state.elapsed * 0.9,
        '#C88838',
        '#FFF098',
        '#4A2412',
      );
      drawSteppedBrassGear(
        ctx,
        bx + 68,
        GROUND_Y - 20,
        10,
        6,
        -state.elapsed * 1.2 + 0.5,
        '#A86428',
        '#F4C860',
        '#3C1C10',
      );
      // Brass boiler stack + rising steam puffs
      ctx.fillStyle = '#6C4224';
      ctx.fillRect(bx + 112, GROUND_Y - 46, 16, 46);
      ctx.fillStyle = '#F4C860';
      ctx.fillRect(bx + 110, GROUND_Y - 48, 20, 4);
      const steamLift = Math.floor((state.elapsed * 16 + bx) % 18);
      ctx.fillStyle = 'rgba(255, 236, 200, 0.52)';
      ctx.fillRect(bx + 116, GROUND_Y - 54 - steamLift, 6, 5);
      ctx.fillRect(bx + 120, GROUND_Y - 62 - ((steamLift + 9) % 18), 7, 5);
    } else if (isAstral) {
      // World 8 / BIOMES[9]: Astral Citadel — floating islands & glowing starlight bridges
      ctx.fillStyle = biome.nearHill;
      ctx.fillRect(bx + 6, GROUND_Y - 36, 44, 36);
      ctx.fillRect(bx + 106, GROUND_Y - 42, 46, 42);
      // Glowing magenta spire tips
      ctx.fillStyle = '#FF78E8';
      ctx.fillRect(bx + 24, GROUND_Y - 46, 6, 10);
      ctx.fillRect(bx + 126, GROUND_Y - 54, 6, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx + 26, GROUND_Y - 48, 2, 4);
      ctx.fillRect(bx + 128, GROUND_Y - 56, 2, 4);
      // Starlight energy bridge spanning between islands
      ctx.fillStyle = 'rgba(184, 120, 255, 0.45)';
      ctx.fillRect(bx + 50, GROUND_Y - 28, 56, 6);
      ctx.fillStyle = blinkPhase % 2 === 0 ? '#78F8FF' : '#FF88F4';
      ctx.fillRect(bx + 50, GROUND_Y - 28, 56, 2);
      for (let sx = 54; sx < 104; sx += 10) {
        ctx.fillStyle = '#FFE858';
        ctx.fillRect(bx + sx, GROUND_Y - 31, 2, 3);
      }
    } else if (isCyberSkyway) {
      // Level 5 / BIOMES[6]: Cyber Neon Skyway — synthwave neon grid & holographic skyway arches
      ctx.fillStyle = '#181038';
      ctx.fillRect(bx, GROUND_Y - 24, 160, 24);
      // Horizontal neon synthwave grid lines
      ctx.fillStyle = 'rgba(184, 72, 232, 0.45)';
      ctx.fillRect(bx, GROUND_Y - 22, 160, 1);
      ctx.fillRect(bx, GROUND_Y - 15, 160, 1);
      ctx.fillStyle = 'rgba(72, 240, 255, 0.52)';
      ctx.fillRect(bx, GROUND_Y - 7, 160, 1);
      // Perspective vertical grid struts
      for (let gx = 0; gx < 160; gx += 20) {
        ctx.fillStyle = gx % 40 === 0 ? 'rgba(72, 240, 255, 0.42)' : 'rgba(255, 88, 200, 0.35)';
        ctx.fillRect(bx + gx, GROUND_Y - 24, 2, 24);
      }
      // Cybernetic skyway pylon arch + holo billboard
      ctx.fillStyle = '#241450';
      ctx.fillRect(bx + 26, GROUND_Y - 54, 10, 54);
      ctx.fillRect(bx + 94, GROUND_Y - 54, 10, 54);
      ctx.fillRect(bx + 22, GROUND_Y - 60, 86, 8);
      ctx.fillStyle = '#58F0FF';
      ctx.fillRect(bx + 26, GROUND_Y - 54, 2, 54);
      ctx.fillRect(bx + 102, GROUND_Y - 54, 2, 54);
      ctx.fillRect(bx + 22, GROUND_Y - 60, 86, 2);
      // Pulsing holo sign inside arch
      const holoColor = blinkPhase % 2 === 0 ? '#FF58C8' : '#58F0FF';
      ctx.fillStyle = 'rgba(255, 88, 200, 0.25)';
      ctx.fillRect(bx + 42, GROUND_Y - 50, 46, 14);
      ctx.fillStyle = holoColor;
      ctx.fillRect(bx + 44, GROUND_Y - 48, 42, 2);
      ctx.fillRect(bx + 48, GROUND_Y - 43, 18, 2);
      ctx.fillRect(bx + 70, GROUND_Y - 43, 12, 2);
      ctx.fillRect(bx + 44, GROUND_Y - 38, 42, 2);
    } else if (landscapeIdx === 1) {
      // Level 2: Pyramid Canyon — sand dune, pixel cacti & sandstone obelisk
      ctx.fillStyle = biome.nearHill;
      ctx.fillRect(bx, GROUND_Y - 20, 102, 20);
      ctx.fillRect(bx + 16, GROUND_Y - 28, 70, 8);
      ctx.fillStyle = winterTheme ? '#F4FAFF' : biome.grassTrim;
      ctx.fillRect(bx + 16, GROUND_Y - 28, 70, 2);

      // Pixel cacti
      ctx.fillStyle = winterTheme ? '#489890' : '#2C8848';
      ctx.fillRect(bx + 26, GROUND_Y - 22, 4, 22);
      ctx.fillRect(bx + 20, GROUND_Y - 16, 6, 3);
      ctx.fillRect(bx + 20, GROUND_Y - 20, 3, 5);
      ctx.fillRect(bx + 30, GROUND_Y - 14, 6, 3);
      ctx.fillRect(bx + 33, GROUND_Y - 19, 3, 6);

      // Sandstone obelisk landmark
      ctx.fillStyle = biome.ruinColor;
      ctx.fillRect(bx + 114, GROUND_Y - 46, 14, 46);
      ctx.fillRect(bx + 117, GROUND_Y - 52, 8, 6);
      ctx.fillStyle = biome.ruinHighlight;
      ctx.fillRect(bx + 116, GROUND_Y - 44, 3, 40);
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(bx + 120, GROUND_Y - 34, 3, 4);
      ctx.fillRect(bx + 120, GROUND_Y - 24, 3, 4);
    } else if (landscapeIdx === 2) {
      // Level 3: Starlight City — midground pixel buildings + neon sky-bridge
      ctx.fillStyle = biome.nearHill;
      ctx.fillRect(bx + 8, GROUND_Y - 42, 34, 42);
      ctx.fillRect(bx + 54, GROUND_Y - 54, 42, 54);
      ctx.fillRect(bx + 112, GROUND_Y - 36, 36, 36);
      // Elevated neon sky-bridge
      ctx.fillStyle = biome.ruinColor;
      ctx.fillRect(bx + 42, GROUND_Y - 26, 12, 6);
      ctx.fillRect(bx + 96, GROUND_Y - 24, 16, 6);
      ctx.fillStyle = '#78E8FF';
      ctx.fillRect(bx + 42, GROUND_Y - 26, 12, 2);
      ctx.fillRect(bx + 96, GROUND_Y - 24, 16, 2);
      // Glowing cyan/gold windows
      ctx.fillStyle = biome.starAlpha > 0.25 ? '#78E8FF' : biome.ruinHighlight;
      for (let wy = GROUND_Y - 46; wy < GROUND_Y - 8; wy += 9) {
        ctx.fillRect(bx + 60, wy, 5, 4);
        ctx.fillRect(bx + 70, wy, 5, 4);
        ctx.fillRect(bx + 82, wy, 5, 4);
      }
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(bx + 16, GROUND_Y - 34, 6, 4);
      ctx.fillRect(bx + 28, GROUND_Y - 24, 6, 4);
      ctx.fillRect(bx + 122, GROUND_Y - 28, 6, 4);
    } else if (landscapeIdx === 3) {
      // Level 4: Crystal Peaks — crystal outcrops & floating monolith arch
      ctx.fillStyle = biome.nearHill;
      ctx.fillRect(bx + 4, GROUND_Y - 24, 92, 24);
      ctx.fillRect(bx + 18, GROUND_Y - 34, 58, 10);
      // Glowing crystal shards
      ctx.fillStyle = '#58D8FF';
      ctx.fillRect(bx + 22, GROUND_Y - 22, 6, 22);
      ctx.fillRect(bx + 24, GROUND_Y - 28, 3, 6);
      ctx.fillStyle = '#E878FF';
      ctx.fillRect(bx + 68, GROUND_Y - 18, 6, 18);
      ctx.fillRect(bx + 70, GROUND_Y - 24, 3, 6);
      // Ancient floating rune monolith arch
      ctx.fillStyle = biome.ruinColor;
      ctx.fillRect(bx + 108, GROUND_Y - 48, 8, 48);
      ctx.fillRect(bx + 132, GROUND_Y - 48, 8, 48);
      ctx.fillRect(bx + 104, GROUND_Y - 54, 40, 8);
      ctx.fillStyle = '#78F0A8';
      ctx.fillRect(bx + 111, GROUND_Y - 38, 2, 16);
      ctx.fillRect(bx + 135, GROUND_Y - 38, 2, 16);
      ctx.fillRect(bx + 118, GROUND_Y - 51, 12, 2);
    } else {
      // Level 1: Highland Meadows — rolling hills, pixel pines & stone ruins
      ctx.fillStyle = biome.nearHill;
      ctx.fillRect(bx, GROUND_Y - 26, 98, 26);
      ctx.fillRect(bx + 12, GROUND_Y - 34, 74, 8);
      ctx.fillRect(bx + 26, GROUND_Y - 40, 46, 6);
      ctx.fillStyle = winterTheme ? '#F4FAFF' : biome.grassTrim;
      ctx.fillRect(bx + 26, GROUND_Y - 40, 46, 2);
      ctx.fillRect(bx + 12, GROUND_Y - 34, 14, 2);

      // Classic 8-bit pixel pine trees flanking the hill
      ctx.fillStyle = biome.dirtDark;
      ctx.fillRect(bx + 16, GROUND_Y - 10, 4, 10);
      ctx.fillRect(bx + 78, GROUND_Y - 8, 4, 8);
      ctx.fillStyle = winterTheme ? '#2C6A68' : biome.grassTrim;
      ctx.fillRect(bx + 10, GROUND_Y - 16, 16, 6);
      ctx.fillRect(bx + 12, GROUND_Y - 22, 12, 6);
      ctx.fillRect(bx + 15, GROUND_Y - 27, 6, 5);
      ctx.fillRect(bx + 73, GROUND_Y - 14, 14, 6);
      ctx.fillRect(bx + 76, GROUND_Y - 19, 8, 5);
      if (winterTheme) {
        ctx.fillStyle = '#F4FAFF';
        ctx.fillRect(bx + 15, GROUND_Y - 28, 6, 2);
        ctx.fillRect(bx + 12, GROUND_Y - 22, 12, 2);
        ctx.fillRect(bx + 76, GROUND_Y - 20, 8, 2);
        // Pixel snowman (body + head + red scarf + carrot nose)
        ctx.fillRect(bx + 44, GROUND_Y - 8, 8, 8);
        ctx.fillRect(bx + 45, GROUND_Y - 14, 6, 6);
        ctx.fillStyle = '#E83B48';
        ctx.fillRect(bx + 44, GROUND_Y - 9, 8, 2);
        ctx.fillStyle = '#FF8820';
        ctx.fillRect(bx + 50, GROUND_Y - 12, 3, 1);
        ctx.fillStyle = '#121324';
        ctx.fillRect(bx + 47, GROUND_Y - 13, 1, 1);
        ctx.fillRect(bx + 49, GROUND_Y - 13, 1, 1);
      }

      // Ancient pixel aqueduct / ruin tower
      ctx.fillStyle = biome.ruinColor;
      ctx.fillRect(bx + 106, GROUND_Y - 44, 28, 44);
      ctx.fillRect(bx + 102, GROUND_Y - 48, 8, 6);
      ctx.fillRect(bx + 116, GROUND_Y - 48, 8, 6);
      ctx.fillRect(bx + 130, GROUND_Y - 48, 8, 6);
      ctx.fillStyle = biome.ruinHighlight;
      ctx.fillRect(bx + 108, GROUND_Y - 42, 4, 38);
      if (winterTheme) {
        ctx.fillStyle = '#F4FAFF';
        ctx.fillRect(bx + 102, GROUND_Y - 49, 8, 2);
        ctx.fillRect(bx + 116, GROUND_Y - 49, 8, 2);
        ctx.fillRect(bx + 130, GROUND_Y - 49, 8, 2);
      }
      ctx.fillStyle = biome.skyHorizon;
      ctx.fillRect(bx + 116, GROUND_Y - 26, 8, 12); // window arch
    }
  }
}

const groundBrickPatternCache = new Map<string, CanvasPattern>();

function getGroundBrickPattern(
  ctx: CanvasRenderingContext2D,
  dirtDark: string,
  dirtAccent: string,
): CanvasPattern | null {
  if (typeof document === 'undefined' || typeof ctx.createPattern !== 'function') return null;
  const key = `${dirtDark}|${dirtAccent}`;
  const cached = groundBrickPatternCache.get(key);
  if (cached) return cached;

  const tile = document.createElement('canvas');
  tile.width = 16;
  tile.height = 26;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  // Row 0 (stagger = 8)
  tctx.fillStyle = dirtDark;
  tctx.fillRect(0, 0, 15, 1);
  tctx.fillRect(8, 0, 1, 13);
  tctx.fillStyle = dirtAccent;
  tctx.fillRect(10, 2, 4, 2);

  // Row 1 (stagger = 0)
  tctx.fillStyle = dirtDark;
  tctx.fillRect(0, 13, 15, 1);
  tctx.fillRect(0, 13, 1, 13);
  tctx.fillStyle = dirtAccent;
  tctx.fillRect(2, 15, 4, 2);

  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    if (groundBrickPatternCache.size > 32) groundBrickPatternCache.clear();
    groundBrickPatternCache.set(key, pattern);
  }
  return pattern;
}

function drawGround(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  activeWeather: ActiveWeather = null,
  christmasTheme = false,
  neonTheme = false,
): void {
  const tileSize = 16;
  const scrollOffset = -Math.floor(((state.worldScroll % tileSize) + tileSize) % tileSize);
  const left = view.cameraX - 8;
  const width = view.width + 16;
  const groundBottom = view.height - view.worldOffsetY + 12;
  const isWet = activeWeather === 'rain' || activeWeather === 'storm';
  const isSnow = activeWeather === 'snow';
  const { isAtlantis } = getWorldThemeFlags(state, christmasTheme, neonTheme);

  // Sub-earth fill extending cleanly to bottom of portrait/landscape canvas
  ctx.fillStyle = biome.dirtMain;
  ctx.fillRect(left, GROUND_Y, width, groundBottom - GROUND_Y);

  // Top grass/snow lip with dark 8-bit outline
  ctx.fillStyle = neonTheme ? '#090418' : '#121526';
  ctx.fillRect(left, GROUND_Y - 1, width, 2);
  ctx.fillStyle = isSnow ? '#F4FAFF' : biome.grassTop;
  ctx.fillRect(left, GROUND_Y + 1, width, 5);
  if (neonTheme && !isSnow) {
    ctx.fillStyle = '#B8FFFF';
    ctx.fillRect(left, GROUND_Y + 1, width, 2);
  }
  ctx.fillStyle = isSnow ? '#A8DCF8' : biome.grassTrim;
  ctx.fillRect(left, GROUND_Y + 6, width, 3);

  // Classic NES checkerboard / brick ground masonry repeating to bottom (cached pattern)
  const brickTopY = GROUND_Y + 14;
  if (groundBottom > brickTopY) {
    const pattern = getGroundBrickPattern(ctx, biome.dirtDark, biome.dirtAccent);
    if (pattern) {
      ctx.save();
      ctx.translate(scrollOffset, brickTopY);
      ctx.fillStyle = pattern;
      ctx.fillRect(left - scrollOffset, 0, width + tileSize, groundBottom - brickTopY);
      ctx.restore();
    }
  }

  const maxX = view.cameraX + view.width + tileSize;
  const baseTileIndex = Math.floor(state.worldScroll / tileSize);
  const bioPulse = Math.floor(state.elapsed * 5) % 2 === 0;
  for (let x = scrollOffset - tileSize, idx = 0; x < maxX; x += tileSize, idx++) {
    const worldTile = baseTileIndex + idx;
    // Grass / snow overhang notch
    ctx.fillStyle = isSnow ? '#C4E8FF' : biome.grassTrim;
    ctx.fillRect(x + 4, GROUND_Y + 9, 4, 2);
    ctx.fillRect(x + 12, GROUND_Y + 9, 2, 3);

    // Neon Theme glowing sub-earth circuit traces & pulsing nodes
    if (neonTheme) {
      const nodeOn = (worldTile + (bioPulse ? 1 : 0)) % 3 === 0;
      ctx.fillStyle = nodeOn ? '#00F5FF' : '#FF2E97';
      ctx.fillRect(x + 6, GROUND_Y + 16, 4, 2);
      if (worldTile % 2 === 0) {
        ctx.fillStyle = 'rgba(0, 245, 255, 0.55)';
        ctx.fillRect(x + 7, GROUND_Y + 18, 2, 10);
        ctx.fillRect(x + 7, GROUND_Y + 26, 8, 2);
      }
    }

    // Sunken Atlantis bioluminescent coral trim & glowing veins
    if (isAtlantis && !isSnow) {
      ctx.fillStyle = bioPulse && worldTile % 2 === 0 ? '#98FFF4' : '#58F8E8';
      ctx.fillRect(x + 2, GROUND_Y + 2, 6, 1);
      if (worldTile % 3 === 0) {
        ctx.fillStyle = '#E85888';
        ctx.fillRect(x + 10, GROUND_Y + 1, 3, 2);
        ctx.fillStyle = '#98FFF4';
        ctx.fillRect(x + 11, GROUND_Y + 5, 2, 3);
      }
    }

    // Rain / Storm: glistening puddles on top + water trickling down the terrain masonry
    if (isWet) {
      const hash = ((worldTile * 37) % 11 + 11) % 11;
      if (hash % 2 === 0) {
        // Shimmering puddle on the ground lip
        const puddleW = 8 + (hash % 6);
        ctx.fillStyle = 'rgba(88, 192, 248, 0.72)';
        ctx.fillRect(x + 2, GROUND_Y + 1, puddleW, 3);
        const ripple = Math.floor(state.elapsed * 7 + worldTile) % 3 === 0;
        ctx.fillStyle = '#E8FCFF';
        ctx.fillRect(x + 4 + (ripple ? 2 : 0), GROUND_Y + 2, 3, 1);
      }

      if (hash % 3 === 0) {
        // Animated raindrop splash crown on the ground surface
        const splashPhase = (state.elapsed * 4.5 + hash * 0.7) % 1;
        if (splashPhase < 0.35) {
          const sx = x + 6 + (hash % 5);
          ctx.fillStyle = '#D8F6FF';
          ctx.fillRect(sx - 2, GROUND_Y - 2, 1, 1);
          ctx.fillRect(sx + 2, GROUND_Y - 2, 1, 1);
          ctx.fillRect(sx, GROUND_Y - 3, 1, 1);
        }

        // Animated water trickling / seeping down the underground terrain face
        const trickleSpeed = activeWeather === 'storm' ? 38 : 24;
        const maxLen = Math.min(72, Math.max(24, groundBottom - GROUND_Y - 12));
        const trickleLen = 10 + ((Math.floor(state.elapsed * trickleSpeed + hash * 17)) % maxLen);
        const tx = x + 3 + (hash % 9);
        ctx.fillStyle = 'rgba(72, 178, 242, 0.55)';
        ctx.fillRect(tx, GROUND_Y + 5, 2, trickleLen);
        ctx.fillStyle = 'rgba(210, 244, 255, 0.85)';
        ctx.fillRect(tx, GROUND_Y + 5 + Math.max(0, trickleLen - 4), 2, 3);
      }
    }
  }
}

function drawGeysers(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (!state.geysers || state.geysers.length === 0) return;
  for (let i = 0; i < state.geysers.length; i++) {
    const g = state.geysers[i];
    const gx = Math.round(g.x);
    const gw = Math.round(g.width);
    const gh = Math.round(g.height);
    const topY = GROUND_Y - gh;

    if (g.active) {
      // Shimmering translucent bubble column
      ctx.fillStyle = 'rgba(88, 248, 232, 0.22)';
      ctx.fillRect(gx + 2, topY, gw - 4, gh - 4);
      ctx.fillStyle = 'rgba(152, 255, 244, 0.36)';
      ctx.fillRect(gx + 5, topY + 4, 2, gh - 10);
      ctx.fillRect(gx + gw - 7, topY + 6, 2, gh - 12);
      // Rising pixel bubble rings inside the updraft column
      for (let b = 0; b < 7; b++) {
        const rise = ((state.elapsed * 92 + b * 19 + g.id * 7) % Math.max(16, gh - 10));
        const by = Math.round(GROUND_Y - 8 - rise);
        const sway = Math.round(Math.sin(state.elapsed * 6 + b * 1.4) * 3);
        const bx = gx + 4 + ((b * 7) % Math.max(6, gw - 10)) + sway;
        const bsz = b % 2 === 0 ? 4 : 3;
        ctx.fillStyle = '#58F8E8';
        ctx.fillRect(bx, by, bsz, bsz);
        ctx.fillStyle = '#0E4868';
        if (bsz >= 4) ctx.fillRect(bx + 1, by + 1, 2, 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(bx + 1, by + 1, 1, 1);
      }
      // Upward chevrons at top of column
      const capPulse = Math.floor(state.elapsed * 12) % 3;
      ctx.fillStyle = '#98FFF4';
      ctx.fillRect(gx + Math.round(gw * 0.5) - 3, topY - capPulse, 6, 2);
    } else if (g.phaseTimer < 0.65) {
      // Vent telegraph fizz right before erupting
      const pulse = Math.floor(state.elapsed * 16) % 2 === 0;
      ctx.fillStyle = pulse ? '#98FFF4' : '#58F8E8';
      ctx.fillRect(gx + 6, GROUND_Y - 10, gw - 12, 3);
      ctx.fillRect(gx + 10, GROUND_Y - 14, 3, 3);
    }

    // Seafloor carved Atlantis vent nozzle
    ctx.fillStyle = '#0A1A2C';
    ctx.fillRect(gx - 1, GROUND_Y - 6, gw + 2, 7);
    ctx.fillStyle = '#1E6478';
    ctx.fillRect(gx, GROUND_Y - 5, gw, 5);
    ctx.fillStyle = g.active ? '#98FFF4' : '#38E8C8';
    ctx.fillRect(gx + 2, GROUND_Y - 5, gw - 4, 2);
  }
}

function drawBestDistanceFlag(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  if (state.phase !== 'playing' || state.runStartBestDistance < 25) return;
  const flagX = Math.round(
    state.player.x + state.player.width * 0.5 + (state.runStartBestDistance - state.distance) / 0.085,
  );
  if (flagX < view.cameraX - 48 || flagX > view.cameraX + view.width + 48) return;

  const baseY = GROUND_Y;
  const poleTop = baseY - 34;
  const passed = state.bestDistanceFlagPassed;
  const wave = Math.sin(state.elapsed * 8.5) > 0 ? 1 : 0;

  // Stone base + metallic flagpole with crisp 1px dark outline
  ctx.fillStyle = '#121526';
  ctx.fillRect(flagX - 4, baseY - 3, 9, 4);
  ctx.fillRect(flagX - 1, poleTop - 2, 4, 34);
  ctx.fillStyle = '#7E8BA8';
  ctx.fillRect(flagX - 3, baseY - 2, 7, 2);
  ctx.fillStyle = '#D8E4F8';
  ctx.fillRect(flagX, poleTop, 2, 32);
  // Gold finial ball at pole top
  ctx.fillStyle = passed ? '#78F0A8' : '#FFE05C';
  ctx.fillRect(flagX - 1, poleTop - 2, 4, 3);

  // Waving pixel pennant (gold before passing -> emerald after passing)
  ctx.fillStyle = '#121526';
  ctx.fillRect(flagX + 2, poleTop, 16, 11);
  ctx.fillStyle = passed ? '#38C878' : '#E8A828';
  ctx.fillRect(flagX + 2, poleTop + 1, 14, 9);
  ctx.fillStyle = passed ? '#78F0A8' : '#FFE05C';
  ctx.fillRect(flagX + 2, poleTop + 1, 12, 6);
  ctx.fillRect(flagX + 14, poleTop + 2 + wave, 3, 5);
  // Tiny star accent on flag
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(flagX + 6, poleTop + 3, 2, 2);

  // Crisp pill label above flagpole
  const label = passed ? 'NEW BEST!' : `BEST ${state.runStartBestDistance}m`;
  ctx.save();
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(label).width;
  const pw = Math.ceil(tw) + 8;
  ctx.fillStyle = 'rgba(14, 18, 36, 0.85)';
  ctx.fillRect(Math.round(flagX - pw * 0.5), poleTop - 14, pw, 10);
  ctx.strokeStyle = passed ? '#78F0A8' : '#FFE05C';
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(flagX - pw * 0.5) + 0.5, poleTop - 13.5, pw - 1, 9);
  ctx.fillStyle = passed ? '#78F0A8' : '#FFE05C';
  ctx.fillText(label, flagX, poleTop - 7);
  ctx.restore();
}

function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  activeWeather: ActiveWeather = null,
  christmasTheme = false,
  neonTheme = false,
): void {
  const isWet = activeWeather === 'rain' || activeWeather === 'storm';
  const isSnow = activeWeather === 'snow' || christmasTheme;
  const lightPalette = ['#FF3848', '#FFE05C', '#58E8FF', '#48F088'];
  const blinkPhase = Math.floor(state.elapsed * 4);

  for (let i = 0; i < state.platforms.length; i++) {
    const plat = state.platforms[i];
    const kind = plat.kind ?? 'solid';
    const shakeX =
      plat.crumbling && !plat.collapsed
        ? Math.round(Math.sin(state.elapsed * 58 + plat.id) * 1.6)
        : 0;
    const x = Math.round(plat.x) + shakeX;
    const y = Math.round(plat.y);

    if (kind === 'spring') {
      // Animated Spring Pad: metallic coil + crimson/gold chevron bumper
      const bounceLift = plat.springAnimTimer && plat.springAnimTimer > 0
        ? Math.round(Math.sin((plat.springAnimTimer / 0.35) * Math.PI) * 5)
        : 0;
      const padY = y - bounceLift;

      // Base deck
      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y + 3, plat.width + 2, plat.height - 2);
      ctx.fillStyle = '#4A5674';
      ctx.fillRect(x, y + 4, plat.width, plat.height - 4);
      ctx.fillStyle = '#7E8EB0';
      ctx.fillRect(x + 2, y + 5, plat.width - 4, 2);

      // Coiled spring struts underneath bumper
      ctx.fillStyle = '#D8E4F8';
      ctx.fillRect(x + 10, padY + 4, 3, y + 4 - (padY + 4) + 1);
      ctx.fillRect(x + plat.width - 13, padY + 4, 3, y + 4 - (padY + 4) + 1);

      // Top crimson + gold striped bounce bumper
      ctx.fillStyle = '#121526';
      ctx.fillRect(x + 1, padY - 1, plat.width - 2, 6);
      ctx.fillStyle = '#FF4868';
      ctx.fillRect(x + 2, padY, plat.width - 4, 4);
      ctx.fillStyle = '#FFE05C';
      for (let sx = x + 6; sx < x + plat.width - 8; sx += 10) {
        ctx.fillRect(sx, padY, 4, 4);
      }
      // Bright highlight edge
      ctx.fillStyle = '#FFF6C8';
      ctx.fillRect(x + 4, padY, plat.width - 8, 1);
      continue;
    }

    if (kind === 'crumbling') {
      // Cracked ancient sandstone platform (trembles when stepped on before breaking apart)
      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
      ctx.fillStyle = plat.crumbling ? '#F0B870' : '#D8B078';
      ctx.fillRect(x, y, plat.width, 3);
      ctx.fillStyle = '#9E7246';
      ctx.fillRect(x, y + 3, plat.width, plat.height - 3);
      // Distinct jagged crack fissures so players immediately recognize it
      ctx.fillStyle = '#3E2818';
      for (let cx = x + 10; cx < x + plat.width - 8; cx += 18) {
        ctx.fillRect(cx, y + 1, 2, 4);
        ctx.fillRect(cx + 2, y + 4, 2, 4);
        ctx.fillRect(cx - 1, y + 7, 2, 3);
      }
      ctx.fillStyle = '#E8C890';
      for (let bx = x + 4; bx < x + plat.width - 6; bx += 18) {
        ctx.fillRect(bx, y + 4, 3, 2);
      }
      continue;
    }

    if (kind === 'moving') {
      // Subtle patrol guide rail behind the moving platform
      const amp = Math.round(plat.patrolAmp ?? 18);
      if (plat.patrolAxis === 'y' && typeof plat.originY === 'number') {
        const guideX = x + Math.round(plat.width * 0.5);
        const topG = Math.round(plat.originY - amp);
        ctx.fillStyle = 'rgba(120, 240, 255, 0.28)';
        for (let gy = topG; gy <= Math.round(plat.originY + amp); gy += 5) {
          ctx.fillRect(guideX, gy, 2, 3);
        }
      } else {
        ctx.fillStyle = 'rgba(120, 240, 255, 0.25)';
        ctx.fillRect(x - 6, y + Math.round(plat.height * 0.5), plat.width + 12, 1);
      }

      // Metallic hovering moving platform with glowing rail & chevron ends
      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
      ctx.fillStyle = '#2B3A68';
      ctx.fillRect(x, y, plat.width, plat.height);
      // Glowing cyan top contact rail
      ctx.fillStyle = '#58F0FF';
      ctx.fillRect(x + 2, y, plat.width - 4, 2);
      ctx.fillStyle = '#E4FFFF';
      ctx.fillRect(x + 6, y, plat.width - 12, 1);
      // Center pulsing thruster core
      const corePulse = blinkPhase % 2 === 0;
      ctx.fillStyle = corePulse ? '#FFE05C' : '#58F0FF';
      ctx.fillRect(x + Math.round(plat.width * 0.5) - 6, y + 4, 12, 3);
      // Glowing directional chevron ends
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(x + 1, y + 3, 2, 4);
      ctx.fillRect(x + 3, y + 4, 2, 2);
      ctx.fillRect(x + plat.width - 3, y + 3, 2, 4);
      ctx.fillRect(x + plat.width - 5, y + 4, 2, 2);
      continue;
    }

    if (kind === 'zipRail') {
      // Overhead brass/neon grind rail with animated energy sparks & end brackets
      const h = Math.max(5, plat.height);
      ctx.fillStyle = '#121324';
      ctx.fillRect(x - 2, y - 1, plat.width + 4, h + 2);
      // Heavy brass end stanchions
      ctx.fillStyle = '#C88834';
      ctx.fillRect(x - 1, y - 1, 5, h + 2);
      ctx.fillRect(x + plat.width - 4, y - 1, 5, h + 2);
      ctx.fillStyle = '#FFF098';
      ctx.fillRect(x, y, 2, h);
      ctx.fillRect(x + plat.width - 3, y, 2, h);
      // Main electrified rail beam
      ctx.fillStyle = '#5C3A24';
      ctx.fillRect(x + 4, y + 2, plat.width - 8, Math.max(2, h - 2));
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(x + 4, y, plat.width - 8, 2);
      // Animated neon energy dashes speeding rightward along the grind surface
      const dashShift = Math.floor(state.elapsed * 48) % 14;
      ctx.fillStyle = '#78F8FF';
      for (let rx = x + 4 + dashShift; rx < x + plat.width - 6; rx += 14) {
        ctx.fillRect(rx, y, Math.min(6, x + plat.width - 4 - rx), 2);
      }
      continue;
    }

    // Solid platform (original masonry + weather details)
    // Outline
    ctx.fillStyle = '#121526';
    ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
    // Grass/snow top
    ctx.fillStyle = isSnow ? '#F4FAFF' : biome.grassTop;
    ctx.fillRect(x, y, plat.width, 3);
    // Masonry body (candy-cane stripe accents in Christmas theme, cyber-neon deck in Neon theme)
    if (christmasTheme) {
      for (let bx = x, stripe = 0; bx < x + plat.width; bx += 8, stripe++) {
        ctx.fillStyle = stripe % 2 === 0 ? '#C82838' : '#FFFDF5';
        ctx.fillRect(bx, y + 3, Math.min(8, x + plat.width - bx), plat.height - 3);
      }
      // Twinkling holiday string lights hanging below platform
      for (let lx = x + 6, li = 0; lx < x + plat.width - 4; lx += 12, li++) {
        ctx.fillStyle = lightPalette[(blinkPhase + li + plat.id) % lightPalette.length];
        ctx.fillRect(lx, y + plat.height + 1, 2, 2);
      }
    } else if (neonTheme) {
      // Glowing cyan specular top highlight + obsidian cyber deck + magenta edge brackets
      ctx.fillStyle = '#B8FFFF';
      ctx.fillRect(x + 2, y, Math.max(2, plat.width - 4), 1);
      ctx.fillStyle = '#12082A';
      ctx.fillRect(x, y + 3, plat.width, plat.height - 3);
      ctx.fillStyle = '#FF2E97';
      ctx.fillRect(x, y + 3, 2, plat.height - 3);
      ctx.fillRect(x + plat.width - 2, y + 3, 2, plat.height - 3);
      ctx.fillStyle = '#8C2BFF';
      for (let bx = x + 6; bx < x + plat.width - 6; bx += 12) {
        ctx.fillRect(bx, y + 5, 6, 2);
      }
      // Pulsing neon under-glow diodes
      for (let lx = x + 6, li = 0; lx < x + plat.width - 4; lx += 14, li++) {
        ctx.fillStyle = (blinkPhase + li + plat.id) % 2 === 0 ? '#00F5FF' : '#FF2E97';
        ctx.fillRect(lx, y + plat.height, 4, 1);
      }
    } else {
      ctx.fillStyle = biome.dirtMain;
      ctx.fillRect(x, y + 3, plat.width, plat.height - 3);
      ctx.fillStyle = biome.dirtDark;
      for (let bx = x + 8; bx < x + plat.width; bx += 16) {
        ctx.fillRect(bx, y + 3, 2, plat.height - 3);
      }
      ctx.fillStyle = biome.dirtAccent;
      for (let bx = x + 2; bx < x + plat.width - 4; bx += 16) {
        ctx.fillRect(bx, y + 4, 4, 2);
      }

      if (isWet) {
        // Wet sheen on top + dripping water droplets falling off platform edges
        ctx.fillStyle = 'rgba(110, 212, 255, 0.72)';
        ctx.fillRect(x + 2, y, plat.width - 4, 2);
        for (let dx = x + 8, dIdx = 0; dx < x + plat.width - 6; dx += 18, dIdx++) {
          const dropY = Math.floor((state.elapsed * 32 + dIdx * 9 + plat.id * 5) % 18);
          ctx.fillStyle = 'rgba(92, 194, 250, 0.75)';
          ctx.fillRect(dx, y + plat.height + 1, 1, Math.min(4, dropY));
          if (dropY > 4) {
            ctx.fillStyle = '#D8F6FF';
            ctx.fillRect(dx, y + plat.height + dropY, 1, 2);
          }
        }
      } else if (isSnow) {
        // Crisp 8-bit icicles hanging under snowy platforms
        ctx.fillStyle = '#D8F4FF';
        for (let ix = x + 6; ix < x + plat.width - 6; ix += 14) {
          ctx.fillRect(ix, y + plat.height + 1, 2, 3);
          ctx.fillRect(ix, y + plat.height + 4, 1, 2);
        }
      }
    }
  }
}

function drawPickups(ctx: CanvasRenderingContext2D, state: GameState): void {
  const spinFrame = Math.floor(state.elapsed * 9) % COIN_FRAMES.length;
  for (let i = 0; i < state.pickups.length; i++) {
    const item = state.pickups[i];
    const bob = Math.round(Math.sin(item.bobOffset) * 2.5);
    const x = Math.round(item.x);
    const y = Math.round(item.y + bob);

    if (item.kind === 'coin') {
      drawPixelGrid(ctx, COIN_FRAMES[spinFrame], COIN_PALETTE, x, y, 1);
    } else if (item.kind === 'starCoin') {
      const pulse = Math.floor(state.elapsed * 8 + item.id) % 2 === 0;
      ctx.fillStyle = pulse ? 'rgba(255, 224, 92, 0.42)' : 'rgba(120, 248, 255, 0.35)';
      ctx.fillRect(x - 2, y - 2, 18, 18);
      drawPixelGrid(ctx, STAR_COIN_SPRITE, STAR_COIN_PALETTE, x, y, 1);
      // Orbiting corner glint
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(pulse ? x - 2 : x + 14, pulse ? y : y + 12, 2, 2);
    } else if (item.kind === 'gift') {
      if (Math.floor(state.elapsed * 6 + item.id) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 224, 92, 0.45)';
        ctx.fillRect(x - 1, y - 1, 14, 14);
      }
      drawPixelGrid(ctx, GIFT_SPRITE, GIFT_PALETTE, x, y, 1);
    } else if (item.kind === 'shield') {
      drawPixelGrid(ctx, SHIELD_SPRITE, SHIELD_PALETTE, x, y, 1);
    } else if (item.kind === 'heart') {
      drawPixelGrid(ctx, HEART_SPRITE, HEART_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'magnet') {
      drawPixelGrid(ctx, MAGNET_SPRITE, MAGNET_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'doubleScore') {
      drawPixelGrid(ctx, DOUBLE_STAR_SPRITE, DOUBLE_STAR_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'slowMo') {
      drawPixelGrid(ctx, SLOWMO_SPRITE, SLOWMO_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'turboDash') {
      drawPixelGrid(ctx, TURBO_DASH_SPRITE, TURBO_DASH_PALETTE, x + 1, y + 1, 1);
    }
  }
}

function drawBiomeWeather(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  weatherOverride: WeatherCondition | null = null,
): void {
  const activeWeather: ActiveWeather =
    weatherOverride !== null ? weatherOverride : (biome.weather ?? null);
  if (!activeWeather || activeWeather === 'clear') return;

  const top = -view.worldOffsetY;
  const spanY = GROUND_Y - top;

  if (activeWeather === 'rain' || activeWeather === 'storm') {
    const isStorm = activeWeather === 'storm';
    // Cool overcast/storm atmospheric wash
    ctx.fillStyle = isStorm ? 'rgba(12, 18, 38, 0.28)' : 'rgba(20, 36, 68, 0.14)';
    ctx.fillRect(view.cameraX - 8, top, view.width + 16, spanY + 12);

    const dropCount = isStorm ? 46 : 30;
    for (let i = 0; i < dropCount; i++) {
      const speedY = isStorm ? 230 : 170;
      const speedX = isStorm ? 95 : 55;
      const x =
        view.cameraX +
        ((((i * 37 - state.elapsed * (speedX + (i % 3) * 14)) % view.width) + view.width) %
          view.width);
      const y =
        top + ((((i * 29 + state.elapsed * (speedY + (i % 4) * 22)) % spanY) + spanY) % spanY);
      ctx.fillStyle = i % 3 === 0 ? '#D8F4FF' : '#78C8FF';
      ctx.fillRect(Math.round(x), Math.round(y), 1, isStorm ? 7 : 5);
      ctx.fillRect(Math.round(x) - 1, Math.round(y) + 2, 1, 3);
    }

    // Periodic crisp 8-bit lightning flash during storms
    if (isStorm) {
      const cycle = state.elapsed % 5.4;
      if ((cycle > 4.95 && cycle < 5.05) || (cycle > 5.12 && cycle < 5.19)) {
        ctx.fillStyle = 'rgba(232, 246, 255, 0.32)';
        ctx.fillRect(view.cameraX - 8, top, view.width + 16, spanY + 12);
      }
    }
    return;
  }

  if (activeWeather === 'fog') {
    // Layered translucent 8-bit pixel mist bands drifting slowly
    for (let band = 0; band < 4; band++) {
      const y = GROUND_Y - 58 + band * 15;
      const drift = Math.round(((state.elapsed * (10 + band * 4)) % 80));
      ctx.fillStyle = band % 2 === 0 ? 'rgba(220, 236, 250, 0.22)' : 'rgba(196, 218, 240, 0.16)';
      ctx.fillRect(view.cameraX - 8, y, view.width + 16, 12);
      ctx.fillStyle = 'rgba(244, 250, 255, 0.18)';
      for (let x = view.cameraX - drift; x < view.cameraX + view.width + 40; x += 80) {
        ctx.fillRect(x, y + 3, 44, 4);
      }
    }
    return;
  }

  if (activeWeather === 'bubbles') {
    // Rising underwater pixel bubbles for Sunken Atlantis
    for (let i = 0; i < 28; i++) {
      const sway = Math.sin(state.elapsed * 2.4 + i * 1.1) * 5;
      const x =
        view.cameraX +
        ((((i * 43 + sway - state.elapsed * (10 + (i % 3) * 5)) % view.width) + view.width) %
          view.width);
      const y =
        top +
        ((((i * 31 - state.elapsed * (24 + (i % 4) * 10)) % spanY) + spanY) % spanY);
      const bx = Math.round(x);
      const by = Math.round(y);
      const big = i % 3 === 0;
      ctx.fillStyle = 'rgba(152, 255, 244, 0.65)';
      if (big) {
        ctx.fillRect(bx, by, 4, 1);
        ctx.fillRect(bx, by + 3, 4, 1);
        ctx.fillRect(bx, by, 1, 4);
        ctx.fillRect(bx + 3, by, 1, 4);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(bx + 1, by + 1, 1, 1);
      } else {
        ctx.fillRect(bx, by, 2, 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(bx, by, 1, 1);
      }
    }
    return;
  }

  const count = activeWeather === 'snow' ? 32 : 24;
  for (let i = 0; i < count; i++) {
    if (activeWeather === 'snow') {
      const sway = Math.sin(state.elapsed * 2.2 + i * 1.3) * 6;
      const x =
        view.cameraX +
        ((((i * 47 + sway - state.elapsed * (22 + (i % 3) * 8)) % view.width) + view.width) %
          view.width);
      const y = top + ((((i * 31 + state.elapsed * (30 + (i % 4) * 9)) % spanY) + spanY) % spanY);
      ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : '#C8ECFF';
      ctx.fillRect(Math.round(x), Math.round(y), i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    } else if (activeWeather === 'embers') {
      const x =
        view.cameraX +
        ((((i * 53 - state.elapsed * (18 + (i % 3) * 10)) % view.width) + view.width) % view.width);
      const y = top + ((((i * 37 - state.elapsed * (28 + (i % 4) * 12)) % spanY) + spanY) % spanY);
      ctx.fillStyle = i % 2 === 0 ? '#FFE05C' : '#FF6828';
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  }
}

function drawWindEffects(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  const dir = state.windDirection;
  if (dir === 0 || (state.windTelegraphTimer <= 0 && state.windActiveTimer <= 0)) return;
  const isTelegraph = state.windTelegraphTimer > 0;
  const isTailwind = dir > 0;
  const top = -view.worldOffsetY;
  const spanY = GROUND_Y - top;

  // Flying directional wind streaks
  const streakCount = isTelegraph ? 10 : 22;
  const speed = isTelegraph ? 150 : 340;
  const mainColor = isTailwind
    ? isTelegraph
      ? 'rgba(120, 248, 224, 0.35)'
      : 'rgba(120, 248, 224, 0.72)'
    : isTelegraph
      ? 'rgba(255, 136, 216, 0.35)'
      : 'rgba(255, 136, 216, 0.72)';

  for (let i = 0; i < streakCount; i++) {
    const len = isTelegraph ? 12 + (i % 3) * 6 : 22 + (i % 4) * 10;
    const rawX =
      ((((i * 61 + dir * state.elapsed * (speed + (i % 4) * 40)) % (view.width + 60)) +
        (view.width + 60)) %
        (view.width + 60)) -
      30;
    const x = Math.round(view.cameraX + rawX);
    const y = Math.round(top + 24 + ((i * 29) % Math.max(40, spanY - 34)));
    ctx.fillStyle = mainColor;
    ctx.fillRect(x, y, len, isTelegraph ? 1 : 2);
    if (!isTelegraph && i % 3 === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(isTailwind ? x + len - 4 : x, y, 4, 1);
    }
  }

  // Telegraphed directional wind banner in upper sky
  if (isTelegraph && Math.floor(state.elapsed * 10) % 2 === 0) {
    const label = isTailwind ? '>>> TAILWIND >>>' : '<<< HEADWIND <<<';
    const cx = Math.round(view.cameraX + view.width * 0.5);
    const by = 46;
    ctx.save();
    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width;
    const pw = Math.ceil(tw) + 12;
    ctx.fillStyle = 'rgba(12, 16, 36, 0.82)';
    ctx.fillRect(Math.round(cx - pw * 0.5), by - 10, pw, 14);
    ctx.strokeStyle = isTailwind ? '#78F8E0' : '#FF88D8';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(cx - pw * 0.5) + 0.5, by - 9.5, pw - 1, 13);
    ctx.fillStyle = isTailwind ? '#78F8E0' : '#FF88D8';
    ctx.fillText(label, cx, by);
    ctx.restore();
  }
}

function drawHazards(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  christmasTheme = false,
  neonTheme = false,
): void {
  const wingToggle = Math.floor(state.elapsed * 12) % 2 === 0;
  const warningX = view.cameraX + view.width - 18;
  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    const flash = h.hitFlash > 0;

    if (h.kind === 'spike') {
      const count = h.width > 18 ? 2 : 1;
      const spGrid = christmasTheme ? XMAS_SPIKE_SPRITE : SPIKE_SPRITE;
      const spPal = christmasTheme
        ? XMAS_SPIKE_PALETTE
        : neonTheme
          ? NEON_SPIKE_PALETTE
          : SPIKE_PALETTE;
      for (let s = 0; s < count; s++) {
        drawPixelGrid(ctx, spGrid, spPal, h.x + s * 14, h.y + 4, 1, flash);
      }
    } else if (h.kind === 'hopper') {
      const hopIdle = christmasTheme ? XMAS_HOPPER_IDLE : HOPPER_IDLE;
      const hopCrouch = christmasTheme ? XMAS_HOPPER_CROUCH : HOPPER_CROUCH;
      const hopPal = christmasTheme
        ? XMAS_HOPPER_PALETTE
        : neonTheme
          ? NEON_HOPPER_PALETTE
          : HOPPER_PALETTE;
      ctx.save();
      if (h.stomped) {
        ctx.translate(Math.round(h.x + h.width * 0.5), Math.round(h.y + h.height * 0.5));
        ctx.scale(1, -1); // upside-down KO topple
        drawPixelGrid(ctx, hopIdle, hopPal, -9, -5, 1, flash);
      } else {
        const isTelegraph = h.telegraphTimer > 0;
        const grid = isTelegraph ? hopCrouch : hopIdle;
        const blinkFlash = isTelegraph && Math.floor(state.elapsed * 22) % 2 === 0;
        drawPixelGrid(ctx, grid, hopPal, h.x, h.y + 5, 1, flash || blinkFlash);
      }
      ctx.restore();
    } else if (h.kind === 'swooper') {
      const swUp = christmasTheme ? XMAS_SWOOPER_UP : SWOOPER_UP;
      const swDown = christmasTheme ? XMAS_SWOOPER_DOWN : SWOOPER_DOWN;
      const swPal = christmasTheme
        ? XMAS_SWOOPER_PALETTE
        : neonTheme
          ? NEON_SWOOPER_PALETTE
          : SWOOPER_PALETTE;
      // Right-edge warning telegraph chevron before swooper enters
      if (h.telegraphTimer > 0 && !h.stomped) {
        const blink = Math.floor(state.elapsed * 20) % 2 === 0;
        const wy = Math.round(h.baseY + 2);
        ctx.fillStyle = neonTheme
          ? blink
            ? '#00F5FF'
            : '#FF2E97'
          : blink
            ? '#FFE048'
            : '#FF4858';
        ctx.fillRect(warningX, wy, 12, 12);
        ctx.fillStyle = '#141224';
        ctx.fillRect(warningX + 5, wy + 2, 2, 5);
        ctx.fillRect(warningX + 5, wy + 8, 2, 2);
      } else {
        ctx.save();
        if (h.stomped) {
          ctx.translate(Math.round(h.x + h.width * 0.5), Math.round(h.y + h.height * 0.5));
          ctx.scale(1, -1);
          drawPixelGrid(ctx, swUp, swPal, -10, -5, 1, flash);
        } else {
          drawPixelGrid(
            ctx,
            wingToggle ? swUp : swDown,
            swPal,
            h.x,
            h.y + 2,
            1,
            flash,
          );
        }
        ctx.restore();
      }
    } else if (h.kind === 'flame') {
      const x = Math.round(h.x);
      // Stone brazier base (festive chimney hearth in Christmas, plasma emitter in Neon)
      ctx.fillStyle = '#141628';
      ctx.fillRect(x, GROUND_Y - 12, 16, 12);
      ctx.fillStyle = christmasTheme ? '#9E2A38' : neonTheme ? '#24104C' : '#586484';
      ctx.fillRect(x + 2, GROUND_Y - 10, 12, 10);
      ctx.fillStyle = christmasTheme ? '#F4FAFF' : neonTheme ? '#00F5FF' : '#92A2C8';
      ctx.fillRect(
        x + 1,
        GROUND_Y - 11,
        christmasTheme || neonTheme ? 14 : 4,
        christmasTheme || neonTheme ? 3 : 8,
      );

      if (h.telegraphTimer > 0) {
        // Rising ember / plasma telegraph warning
        const pulse = Math.floor(state.elapsed * 24) % 2 === 0;
        ctx.fillStyle = neonTheme
          ? pulse
            ? '#78FFFF'
            : '#FF2E97'
          : pulse
            ? '#FFF4A8'
            : '#FF8828';
        ctx.fillRect(x + 3, GROUND_Y - 16, 10, 5);
        ctx.fillRect(x + 5, GROUND_Y - 20, 6, 4);
      } else if (h.isActive) {
        // Tall animated 8-bit flame / neon plasma jet
        const flicker = Math.floor(state.elapsed * 18) % 2;
        ctx.fillStyle = neonTheme ? '#FF2E97' : '#E83828';
        ctx.fillRect(x + 2, GROUND_Y - 35 + flicker, 12, 24);
        ctx.fillRect(x + 4, GROUND_Y - 39 - flicker, 8, 6);
        ctx.fillStyle = neonTheme ? '#00F5FF' : '#FF9C28';
        ctx.fillRect(x + 4, GROUND_Y - 32, 8, 21);
        ctx.fillStyle = neonTheme ? '#FFFFFF' : '#FFF4A8';
        ctx.fillRect(x + 6, GROUND_Y - 26 + flicker, 4, 15);
      }
    }
  }
}

const GHOST_RUNNER_PALETTE: Record<string, string> = {
  K: '#0B3A54',
  H: '#38D8F8',
  h: '#B8FFFF',
  V: '#FFFFFF',
  G: '#FFFFFF',
  F: '#E8FFFF',
  L: '#78FFF0',
  E: '#0B3A54',
  S: '#98F8FF',
  R: '#78FFF0',
  r: '#2498C8',
  T: '#58ECFF',
  t: '#2498C8',
  B: '#1E78A8',
  O: '#98FFF4',
  o: '#2488B8',
};

function drawGhostRunner(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  const ghost = state.activeGhost;
  const sample = state.ghostState;
  if (!ghost || !sample || state.phase === 'title') return;

  const ghostX = Math.round(
    state.player.x + (sample.distanceMeters - state.distance) / 0.085,
  );
  if (ghostX < view.cameraX - 42 || ghostX > view.cameraX + view.width + 42) return;

  const spriteSet =
    ghost.hero === 'custom'
      ? CHARACTER_SPRITES.stride
      : (CHARACTER_SPRITES[ghost.hero] ?? CHARACTER_SPRITES.stride);
  let grid = spriteSet.frames.jump;
  if (sample.ducking) {
    grid = spriteSet.frames.duck;
  } else if (sample.heightAboveGroundPx <= 4) {
    const idx = Math.floor(sample.distanceMeters * 0.8) % spriteSet.frames.run.length;
    grid = spriteSet.frames.run[idx];
  }

  const spriteH = grid.length;
  const spriteW = grid[0].length;
  const anchorX = Math.round(ghostX + state.player.width * 0.5);
  const anchorY = Math.round(sample.feetY);

  ctx.save();
  ctx.globalAlpha = sample.finished ? 0.34 : 0.56;
  // Subtle cyan hologram speedlines when ghost is dashing/grinding
  if (sample.special && !sample.finished) {
    ctx.fillStyle = '#78FFF0';
    ctx.fillRect(anchorX - 20, anchorY - Math.round(spriteH * 0.7), 11, 2);
    ctx.fillRect(anchorX - 24, anchorY - Math.round(spriteH * 0.4), 14, 2);
  }
  drawPixelGrid(
    ctx,
    grid,
    GHOST_RUNNER_PALETTE,
    Math.round(anchorX - spriteW * 0.5),
    Math.round(anchorY - spriteH),
    1,
    false,
  );

  // Subtle "GHOST" pixel tag above head
  ctx.globalAlpha = sample.finished ? 0.5 : 0.85;
  ctx.font = '5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  const tagY = Math.round(anchorY - spriteH - 4);
  ctx.fillStyle = '#081C2C';
  ctx.fillText('GHOST', anchorX - 1, tagY);
  ctx.fillText('GHOST', anchorX + 1, tagY);
  ctx.fillText('GHOST', anchorX, tagY - 1);
  ctx.fillText('GHOST', anchorX, tagY + 1);
  ctx.fillStyle = '#78FFF0';
  ctx.fillText('GHOST', anchorX, tagY);
  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player;
  // Invulnerability blink frame
  if (p.invulnTimer > 0 && !p.koActive && Math.floor(state.elapsed * 20) % 2 === 0 && p.hitFlashTimer <= 0) {
    return;
  }

  // Contact shadow on ground or platform
  if (!p.koActive) {
    const shadowY = p.onPlatform ? p.y : GROUND_Y;
    const altitude = Math.max(0, shadowY - p.y);
    const shadowW = Math.max(6, Math.round(14 - altitude * 0.08));
    ctx.fillStyle = 'rgba(12, 14, 30, 0.45)';
    ctx.fillRect(Math.round(p.x + (p.width - shadowW) * 0.5), Math.round(shadowY - 1), shadowW, 3);
  }

  // Zip-Rail grinding sparks trailing behind boots
  if (p.grinding && !p.koActive) {
    const footX = Math.round(p.x + 2);
    const footY = Math.round(p.y - 1);
    const sparkFrame = Math.floor(state.elapsed * 24);
    for (let si = 0; si < 5; si++) {
      const dist = 3 + ((sparkFrame * 3 + si * 5) % 16);
      const lift = ((si * 3 + sparkFrame) % 7) + 1;
      ctx.fillStyle = si % 3 === 0 ? '#FFFFFF' : si % 2 === 0 ? '#FFE858' : '#78F8FF';
      ctx.fillRect(footX - dist, footY - lift, si % 2 === 0 ? 2 : 1, 2);
    }
    ctx.fillStyle = '#FFE858';
    ctx.fillRect(footX - 3, footY - 1, 10, 2);
  }

  // Select sprite frame synced to distance traveled for the active character
  const spriteSet =
    state.characterId === 'custom' && state.customCharacter
      ? buildCustomSpriteSet(state.customCharacter)
      : state.characterId === 'custom'
        ? CHARACTER_SPRITES.stride
        : (CHARACTER_SPRITES[state.characterId] ?? CHARACTER_SPRITES.stride);
  let grid = spriteSet.frames.jump;
  if (p.isDucking) {
    grid = spriteSet.frames.duck;
  } else if (p.onGround) {
    const idx = Math.floor(p.runCycleDist / 16) % spriteSet.frames.run.length;
    grid = spriteSet.frames.run[idx];
  }

  const spriteH = grid.length;
  const spriteW = grid[0].length;
  const effectivePerk = getEffectiveHeroPerk(state);
  const anchorX = Math.round(p.x + p.width * 0.5);
  const anchorY = Math.round(p.y);

  // Air Dash afterimages & electric streaks (drawn behind hero)
  if (p.dashTimer > 0 && !p.koActive) {
    const isVoltDash = effectivePerk === 'volt';
    const ghostOffsets = [6, 12, 18];
    const ghostAlphas = [0.48, 0.28, 0.14];
    for (let gi = ghostOffsets.length - 1; gi >= 0; gi--) {
      ctx.save();
      ctx.globalAlpha = ghostAlphas[gi];
      drawPixelGrid(
        ctx,
        grid,
        spriteSet.palette,
        Math.round(anchorX - spriteW * 0.5 - ghostOffsets[gi]),
        Math.round(anchorY - spriteH),
        1,
        true,
      );
      ctx.restore();
    }
    ctx.fillStyle = isVoltDash ? '#FFE848' : '#78F0FF';
    ctx.fillRect(anchorX - 24, anchorY - Math.round(spriteH * 0.72), 14, 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(anchorX - 28, anchorY - Math.round(spriteH * 0.44), 18, 2);
    ctx.fillStyle = isVoltDash ? '#58E8FF' : '#48A8FF';
    ctx.fillRect(anchorX - 20, anchorY - Math.round(spriteH * 0.2), 12, 2);
  }

  // Shadow Ninja Smoke Dash purple aura & trailing puffs
  if (p.smokeDashTimer > 0 && !p.koActive) {
    const smokeRatio = Math.min(1, p.smokeDashTimer / NINJA_SMOKE_DASH_DURATION);
    ctx.save();
    ctx.globalAlpha = 0.25 + smokeRatio * 0.5;
    ctx.fillStyle = '#7828B8';
    ctx.fillRect(anchorX - 13, anchorY - spriteH - 1, 26, spriteH + 2);
    ctx.fillStyle = '#C858FF';
    for (let si = 0; si < 4; si++) {
      const sx = anchorX - 10 - si * 6;
      const sy = anchorY - 4 - ((si * 5 + Math.floor(state.elapsed * 24)) % Math.max(6, spriteH - 2));
      ctx.fillRect(sx, sy, 5 - (si % 2), 4);
    }
    ctx.fillStyle = '#E8B8FF';
    ctx.fillRect(anchorX - 16, anchorY - Math.round(spriteH * 0.6), 9, 2);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(anchorX, anchorY);
  if (p.koActive) {
    ctx.translate(0, -spriteH * 0.5);
    ctx.rotate(p.koRot);
    ctx.translate(0, spriteH * 0.5);
  } else if (p.emoteTimer > 0 && p.activeEmote === 'backflip') {
    const progress = Math.max(0, Math.min(1, 1 - p.emoteTimer / 0.9));
    ctx.translate(0, -spriteH * 0.5);
    ctx.rotate(-progress * Math.PI * 2);
    ctx.translate(0, spriteH * 0.5);
  }
  ctx.scale(p.scaleX, p.scaleY);

  // Astro Bot low-G glide thruster plumes beneath boots
  if (
    effectivePerk === 'astro' &&
    !p.onGround &&
    !p.koActive &&
    p.vy > 0 &&
    p.vy <= ASTRO_GLIDE_MAX_FALL + 18
  ) {
    const flicker = 4 + (Math.floor(state.elapsed * 28) % 3);
    ctx.fillStyle = 'rgba(72, 240, 255, 0.35)';
    ctx.fillRect(-9, -1, 18, 3);
    ctx.fillStyle = '#48F0FF';
    ctx.fillRect(-6, 0, 4, flicker);
    ctx.fillRect(2, 0, 4, flicker);
    ctx.fillStyle = '#FFF8C0';
    ctx.fillRect(-5, 0, 2, Math.max(2, flicker - 2));
    ctx.fillRect(3, 0, 2, Math.max(2, flicker - 2));
  }

  // Equipped Cape / Jetpack / Angel Wings (drawn behind hero)
  if (state.capeId !== 'none' && !p.koActive) {
    const flutter = Math.round(Math.sin(state.elapsed * 16) * 1.5);
    const backX = -spriteW * 0.5 - 1;
    const bodyY = -spriteH + (p.isDucking ? 3 : 6);
    if (state.capeId === 'hero') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(backX - 6, bodyY - 1 + flutter, 8, 9);
      ctx.fillStyle = '#E83044';
      ctx.fillRect(backX - 5, bodyY + flutter, 6, 7);
      ctx.fillStyle = '#FF7888';
      ctx.fillRect(backX - 4, bodyY + flutter, 4, 2);
    } else if (state.capeId === 'jetpack') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(backX - 4, bodyY, 6, 9);
      ctx.fillStyle = '#B8C8E0';
      ctx.fillRect(backX - 3, bodyY + 1, 4, 7);
      ctx.fillStyle = '#E84048';
      ctx.fillRect(backX - 3, bodyY + 2, 4, 2);
      if (!p.onGround || p.turboDashTimer > 0) {
        const flameH = 4 + (Math.floor(state.elapsed * 24) % 3);
        ctx.fillStyle = '#FF9820';
        ctx.fillRect(backX - 3, bodyY + 9, 4, flameH);
        ctx.fillStyle = '#FFF8A8';
        ctx.fillRect(backX - 2, bodyY + 9, 2, Math.max(2, flameH - 2));
      }
    } else if (state.capeId === 'wings') {
      const flap = p.onGround ? flutter : Math.round(Math.sin(state.elapsed * 24) * 3);
      ctx.fillStyle = '#141224';
      ctx.fillRect(backX - 7, bodyY - 3 + flap, 9, 8);
      ctx.fillStyle = '#FFFDF5';
      ctx.fillRect(backX - 6, bodyY - 2 + flap, 7, 6);
      ctx.fillStyle = '#FFE068';
      ctx.fillRect(backX - 5, bodyY - 1 + flap, 5, 2);
    }
  }

  drawPixelGrid(
    ctx,
    grid,
    spriteSet.palette,
    -spriteW * 0.5,
    -spriteH,
    1,
    p.hitFlashTimer > 0,
  );

  // Equipped Hat / Headgear (anchored cleanly to hero head)
  if (state.hatId !== 'none' && !p.koActive) {
    const headTopY = -spriteH;
    if (state.hatId === 'crown') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(-5, headTopY - 4, 10, 5);
      ctx.fillStyle = '#FFE048';
      ctx.fillRect(-4, headTopY - 3, 2, 3);
      ctx.fillRect(-1, headTopY - 4, 2, 4);
      ctx.fillRect(2, headTopY - 3, 2, 3);
      ctx.fillRect(-4, headTopY - 1, 8, 2);
      ctx.fillStyle = '#FF3858';
      ctx.fillRect(-1, headTopY - 1, 2, 1);
    } else if (state.hatId === 'wizard') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(-6, headTopY - 1, 12, 3);
      ctx.fillRect(-4, headTopY - 4, 8, 4);
      ctx.fillRect(-2, headTopY - 7, 4, 3);
      ctx.fillStyle = '#5844C8';
      ctx.fillRect(-5, headTopY, 10, 1);
      ctx.fillRect(-3, headTopY - 3, 6, 3);
      ctx.fillRect(-1, headTopY - 6, 2, 3);
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(-3, headTopY - 1, 6, 1);
    } else if (state.hatId === 'santa') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(-5, headTopY - 4, 10, 5);
      ctx.fillStyle = '#E8283C';
      ctx.fillRect(-4, headTopY - 3, 7, 3);
      ctx.fillRect(-2, headTopY - 4, 4, 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-4, headTopY - 1, 8, 2);
      ctx.fillRect(3, headTopY - 2, 2, 2);
    } else if (state.hatId === 'visor') {
      const eyeY = headTopY + (p.isDucking ? 3 : 4);
      ctx.fillStyle = '#121324';
      ctx.fillRect(-2, eyeY - 1, 8, 4);
      ctx.fillStyle = '#48F0FF';
      ctx.fillRect(-1, eyeY, 6, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(3, eyeY, 2, 1);
    } else if (state.hatId === 'halo') {
      const bob = Math.round(Math.sin(state.elapsed * 6));
      ctx.fillStyle = '#FFE848';
      ctx.fillRect(-4, headTopY - 5 + bob, 8, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-2, headTopY - 5 + bob, 4, 1);
    }
  }
  ctx.restore();

  // Golden electric aura when Turbo Dash is active
  if (p.turboDashTimer > 0 && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - p.height * 0.5);
    ctx.fillStyle = 'rgba(255, 232, 72, 0.28)';
    ctx.fillRect(cx - 14, cy - 13, 28, 26);
    ctx.fillStyle = '#FFF8C0';
    ctx.fillRect(cx - 18, cy - 6, 8, 2);
    ctx.fillRect(cx - 22, cy + 2, 10, 2);
  }

  // Orbiting Star Shield barrier (diegetic on-character visual)
  if (p.shieldActive && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - p.height * 0.5);
    const r = 16;
    ctx.fillStyle = 'rgba(88, 216, 255, 0.22)';
    ctx.fillRect(cx - r + 2, cy - r + 2, (r - 2) * 2, (r - 2) * 2);
    for (let i = 0; i < 4; i++) {
      const a = state.elapsed * 5 + (i * Math.PI) / 2;
      const sx = Math.round(cx + Math.cos(a) * r) - 1;
      const sy = Math.round(cy + Math.sin(a) * r) - 1;
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#58D8FF';
      ctx.fillRect(sx, sy, 3, 3);
    }
  }

  // Magnet field pixel arcs
  if (p.magnetTimer > 0 && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - p.height * 0.5);
    const pulse = 18 + Math.round(Math.sin(state.elapsed * 12) * 3);
    ctx.fillStyle = 'rgba(255, 144, 216, 0.55)';
    ctx.fillRect(cx - pulse, cy - 2, 2, 4);
    ctx.fillRect(cx + pulse - 2, cy - 2, 2, 4);
    ctx.fillRect(cx - 2, cy - pulse, 4, 2);
  }

  // Ground Slam / Zero-G Thrusters expanding shockwave ring
  if (p.slamShockwaveTimer > 0) {
    const progress = Math.max(0, Math.min(1, 1 - p.slamShockwaveTimer / 0.28));
    const maxR = Math.max(24, p.slamShockwaveRadius || 46);
    const r = Math.round(8 + progress * maxR);
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - 2);
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, 1 - progress * 0.85);
    // Horizontal ground impact wave + twin vertical shock crests
    ctx.fillStyle = '#FF9828';
    ctx.fillRect(cx - r, cy - 2, r * 2, 4);
    ctx.fillStyle = '#FFE858';
    ctx.fillRect(cx - r, cy - 6, 4, 8);
    ctx.fillRect(cx + r - 4, cy - 6, 4, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - r + 1, cy - 8, 2, 5);
    ctx.fillRect(cx + r - 3, cy - 8, 2, 5);
    // Upper expanding shockwave arc pixels
    const arcH = Math.max(4, Math.round(14 * (1 - progress * 0.5)));
    ctx.fillStyle = '#FFE05C';
    ctx.fillRect(cx - Math.round(r * 0.72), cy - arcH, Math.round(r * 1.44), 2);
    ctx.restore();
  }

  // Volt Spark / Chain Lightning jagged 8-bit lightning arc to target
  if (state.voltArcTimer > 0) {
    const startX = Math.round(p.x + p.width * 0.5);
    const startY = Math.round(p.y - p.height * 0.5);
    const endX = Math.round(state.voltArcTargetX);
    const endY = Math.round(state.voltArcTargetY);
    const segments = 6;
    const jitterSeed = Math.floor(state.elapsed * 45);
    ctx.save();
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? '#58E8FF' : '#FFFFFF';
      ctx.lineWidth = pass === 0 ? 3 : 1;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      for (let s = 1; s < segments; s++) {
        const t = s / segments;
        const j = ((s * 17 + jitterSeed * 13) % 11) - 5;
        const px = Math.round(startX + (endX - startX) * t);
        const py = Math.round(startY + (endY - startY) * t + j);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    // Electric impact burst at target
    ctx.fillStyle = '#FFE848';
    ctx.fillRect(endX - 4, endY - 4, 8, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(endX - 2, endY - 2, 4, 4);
    ctx.restore();
  }

  // Hero Victory Emote visual flair (salute, sparkle, crownFlash; backflip handled in transform)
  if (p.emoteTimer > 0 && p.activeEmote && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const topY = Math.round(p.y - p.height);
    const ratio = Math.min(1, p.emoteTimer / 0.9);
    if (p.activeEmote === 'salute') {
      const rise = Math.round((1 - ratio) * 8);
      ctx.fillStyle = '#FFE858';
      ctx.fillRect(cx + 3, topY - 6 - rise, 5, 1);
      ctx.fillRect(cx + 5, topY - 8 - rise, 1, 5);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx + 5, topY - 6 - rise, 1, 1);
    } else if (p.activeEmote === 'sparkle') {
      const sparkColors = ['#FFE858', '#78F0FF', '#FF98E0', '#FFFFFF'];
      for (let si = 0; si < 6; si++) {
        const ang = state.elapsed * 9 + (si * Math.PI) / 3;
        const rad = 11 + (si % 2) * 5;
        const sx = Math.round(cx + Math.cos(ang) * rad);
        const sy = Math.round(topY + p.height * 0.4 + Math.sin(ang) * rad);
        ctx.fillStyle = sparkColors[si % sparkColors.length];
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
      }
    } else if (p.activeEmote === 'crownFlash') {
      const bob = Math.round(Math.sin(state.elapsed * 14) * 2);
      const cy = topY - 11 + bob;
      ctx.save();
      ctx.globalAlpha = 0.28 + ratio * 0.45;
      ctx.fillStyle = '#FFE858';
      ctx.fillRect(cx - 2, cy - 10, 4, 12);
      ctx.restore();
      ctx.fillStyle = '#141224';
      ctx.fillRect(cx - 6, cy - 1, 12, 7);
      ctx.fillStyle = '#FFE048';
      ctx.fillRect(cx - 5, cy + 1, 2, 4);
      ctx.fillRect(cx - 1, cy, 2, 5);
      ctx.fillRect(cx + 3, cy + 1, 2, 4);
      ctx.fillRect(cx - 5, cy + 3, 10, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 1, cy + 1, 2, 1);
    }
  }
}

function drawPet(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.petId === 'none' || state.player.koActive) return;
  const p = state.player;
  if (state.petId === 'fox') {
    const hop = Math.abs(Math.sin(state.elapsed * 11)) * 4;
    const fx = Math.round(p.x - 16);
    const fy = Math.round(GROUND_Y - 9 - hop);
    ctx.fillStyle = 'rgba(12, 14, 30, 0.35)';
    ctx.fillRect(fx + 1, GROUND_Y - 1, 8, 2);
    drawPixelGrid(ctx, PET_FOX_SPRITE, PET_FOX_PALETTE, fx, fy, 1, false);
  } else if (state.petId === 'owl') {
    const hover = Math.sin(state.elapsed * 6.5) * 3.5;
    const ox = Math.round(p.x - 15);
    const oy = Math.round(p.y - p.height - 10 + hover);
    drawPixelGrid(ctx, PET_OWL_SPRITE, PET_OWL_PALETTE, ox, oy, 1, false);
  } else if (state.petId === 'dragon') {
    const hover = Math.sin(state.elapsed * 7.5) * 4;
    const dx = Math.round(p.x - 17);
    const dy = Math.round(p.y - p.height - 7 + hover);
    if (state.petActionTimer < 2.2) {
      ctx.fillStyle = 'rgba(255, 168, 48, 0.45)';
      ctx.fillRect(dx + 8, dy + 2, 4, 4);
    }
    drawPixelGrid(ctx, PET_DRAGON_SPRITE, PET_DRAGON_PALETTE, dx, dy, 1, false);
  } else if (state.petId === 'reindeer') {
    const hover = Math.sin(state.elapsed * 6.8) * 3.5;
    const rx = Math.round(p.x - 17);
    const ry = Math.round(p.y - p.height - 8 + hover);
    // Glowing red nose pulse!
    if (Math.floor(state.elapsed * 8) % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 48, 64, 0.55)';
      ctx.fillRect(rx + 10, ry + 4, 4, 4);
    }
    drawPixelGrid(ctx, PET_REINDEER_SPRITE, PET_REINDEER_PALETTE, rx, ry, 1, false);
  } else if (state.petId === 'cyberCat') {
    const hop = Math.abs(Math.sin(state.elapsed * 12)) * 3.5;
    const cx = Math.round(p.x - 16);
    const cy = Math.round(GROUND_Y - 9 - hop);
    ctx.fillStyle = 'rgba(12, 14, 30, 0.35)';
    ctx.fillRect(cx + 1, GROUND_Y - 1, 8, 2);
    // Neon cyan parry-ready aura when Cyber Cat's orb parry is charged
    if (state.petActionTimer < 2.4) {
      ctx.fillStyle = 'rgba(88, 240, 255, 0.35)';
      ctx.fillRect(cx - 2, cy - 2, 14, 13);
      if (Math.floor(state.elapsed * 12) % 2 === 0) {
        ctx.fillStyle = '#FF48C8';
        ctx.fillRect(cx + 10, cy + 2, 2, 4);
      }
    }
    drawPixelGrid(ctx, PET_CYBER_CAT_SPRITE, PET_CYBER_CAT_PALETTE, cx, cy, 1, false);
  } else if (state.petId === 'phoenix') {
    const hover = Math.sin(state.elapsed * 7.2) * 4;
    const px = Math.round(p.x - 16);
    const py = Math.round(p.y - p.height - 10 + hover);
    // Radiant flame-orb glow & orbiting ember
    const glowReady = state.petActionTimer < 2.6;
    ctx.fillStyle = glowReady ? 'rgba(255, 168, 48, 0.42)' : 'rgba(255, 104, 40, 0.24)';
    ctx.fillRect(px - 2, py - 2, 14, 13);
    const orbAngle = state.elapsed * 8;
    const ox = Math.round(px + 5 + Math.cos(orbAngle) * 7);
    const oy = Math.round(py + 4 + Math.sin(orbAngle) * 5);
    ctx.fillStyle = '#FFE858';
    ctx.fillRect(ox, oy, 2, 2);
    drawPixelGrid(ctx, PET_PHOENIX_SPRITE, PET_PHOENIX_PALETTE, px, py, 1, false);
  }
}

const BOSS_SPRITE_MAP: Record<BossKind, { grid: PixelGrid; palette: Record<string, string> }> = {
  beetle: { grid: BOSS_BEETLE_SPRITE, palette: BOSS_BEETLE_PALETTE },
  golem: { grid: BOSS_GOLEM_SPRITE, palette: BOSS_GOLEM_PALETTE },
  drone: { grid: BOSS_DRONE_SPRITE, palette: BOSS_DRONE_PALETTE },
  wyrm: { grid: BOSS_WYRM_SPRITE, palette: BOSS_WYRM_PALETTE },
  krampus: { grid: BOSS_KRAMPUS_SPRITE, palette: BOSS_KRAMPUS_PALETTE },
  kraken: { grid: BOSS_KRAKEN_SPRITE, palette: BOSS_KRAKEN_PALETTE },
  automaton: { grid: BOSS_AUTOMATON_SPRITE, palette: BOSS_AUTOMATON_PALETTE },
  omega: { grid: BOSS_OMEGA_SPRITE, palette: BOSS_OMEGA_PALETTE },
};

function drawBoss(ctx: CanvasRenderingContext2D, state: GameState): void {
  const boss = state.boss;
  if (!boss) return;

  const { grid, palette } = BOSS_SPRITE_MAP[boss.kind];
  const bx = Math.round(boss.x);
  const by = Math.round(boss.y);

  // Boss ground shadow
  ctx.fillStyle = 'rgba(12, 14, 30, 0.45)';
  ctx.fillRect(bx + 4, GROUND_Y - 2, boss.width - 8, 4);

  // Omega Eclipse 3-phase cosmic radiant aura behind the Final Boss
  if (boss.kind === 'omega') {
    const phase = Math.max(1, state.omegaPhase);
    const cx = Math.round(bx + boss.width * 0.5);
    const cy = Math.round(by + boss.height * 0.5);
    const pulse = Math.round(Math.sin(state.elapsed * (4 + phase * 3)) * 3);
    const auraR = 24 + phase * 4 + pulse;
    ctx.fillStyle =
      phase === 3
        ? 'rgba(255, 72, 128, 0.28)'
        : phase === 2
          ? 'rgba(216, 88, 248, 0.26)'
          : 'rgba(136, 72, 200, 0.22)';
    ctx.fillRect(cx - auraR, cy - auraR + 4, auraR * 2, auraR * 2 - 8);
    ctx.fillRect(cx - auraR + 4, cy - auraR, auraR * 2 - 8, auraR * 2);

    // Inner solar eclipse gold corona ring for Phase 2 & 3
    if (phase >= 2) {
      const ringR = auraR - 4;
      ctx.fillStyle = phase === 3 ? 'rgba(255, 232, 88, 0.42)' : 'rgba(255, 136, 244, 0.34)';
      ctx.fillRect(cx - ringR, cy - ringR, ringR * 2, 2);
      ctx.fillRect(cx - ringR, cy + ringR - 2, ringR * 2, 2);
      ctx.fillRect(cx - ringR, cy - ringR, 2, ringR * 2);
      ctx.fillRect(cx + ringR - 2, cy - ringR, 2, ringR * 2);
    }

    // Orbiting cosmic eclipse shards (4 / 6 / 8 shards accelerating per phase)
    const shardCount = 2 + phase * 2;
    const orbitSpeed = 2.4 + phase * 1.4;
    for (let si = 0; si < shardCount; si++) {
      const a = state.elapsed * orbitSpeed + (si * Math.PI * 2) / shardCount;
      const sx = Math.round(cx + Math.cos(a) * (auraR + 2)) - 2;
      const sy = Math.round(cy + Math.sin(a) * (auraR - 2)) - 2;
      ctx.fillStyle =
        phase === 3
          ? si % 2 === 0
            ? '#FFE858'
            : '#FF4878'
          : si % 2 === 0
            ? '#FF88F4'
            : '#78F8FF';
      ctx.fillRect(sx, sy, 4, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx + 1, sy + 1, 2, 2);
    }
  }

  // Clear telegraph aura & flashing "!" badge right before boss charges or attacks
  const cycle = boss.phaseTimer % 4.6;
  const chargeWarning = boss.phaseTimer > 0 && cycle >= 1.7 && cycle < 2.2;
  if (chargeWarning || (boss.attackTimer < 0.45 && boss.x <= boss.targetX + 20)) {
    ctx.fillStyle = chargeWarning ? 'rgba(255, 56, 88, 0.38)' : 'rgba(255, 168, 56, 0.28)';
    ctx.fillRect(bx - 3, by - 3, boss.width + 6, boss.height + 6);
    if (chargeWarning && Math.floor(state.elapsed * 18) % 2 === 0) {
      const ex = bx + Math.round(boss.width / 2) - 4;
      const ey = by - 14;
      ctx.fillStyle = '#121324';
      ctx.fillRect(ex - 1, ey - 1, 10, 12);
      ctx.fillStyle = '#FF4858';
      ctx.fillRect(ex, ey, 8, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(ex + 3, ey + 1, 2, 5);
      ctx.fillRect(ex + 3, ey + 7, 2, 2);
    }
  }

  drawPixelGrid(ctx, grid, palette, bx, by, 2, boss.hitFlash > 0);
}

function drawBossProjectiles(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  christmasTheme = false,
): void {
  if (!state.bossProjectiles || state.bossProjectiles.length === 0) return;
  const bossKind = state.boss?.kind;
  const isFrost = christmasTheme || bossKind === 'krampus';
  const isKraken = bossKind === 'kraken';
  const isOmega = bossKind === 'omega';
  const pulse = Math.floor(state.elapsed * 16) % 2 === 0;
  for (let i = 0; i < state.bossProjectiles.length; i++) {
    const pr = state.bossProjectiles[i];
    const sz = Math.max(6, Math.round(pr.size));

    // Chrono Automaton & Omega returning gear-saw boomerangs
    if (pr.returning) {
      const cx = Math.round(pr.x);
      const cy = Math.round(pr.y);
      const r = Math.max(5, Math.round(sz * 0.55));
      const spin = state.elapsed * (pr.vx >= 0 ? -15 : 15);
      // Motion trail opposite to velocity
      const tailDir = pr.vx >= 0 ? -1 : 1;
      ctx.fillStyle = isOmega ? 'rgba(255, 136, 244, 0.55)' : 'rgba(244, 200, 96, 0.55)';
      ctx.fillRect(cx + tailDir * (r + 1) - (tailDir < 0 ? 5 : 0), cy - 2, 5, 4);
      ctx.fillRect(cx + tailDir * (r + 6) - (tailDir < 0 ? 3 : 0), cy - 1, 3, 2);
      // Spinning sawtooth gear
      drawSteppedBrassGear(
        ctx,
        cx,
        cy,
        r,
        6,
        spin,
        isOmega ? '#D858F8' : '#E8A838',
        isOmega ? '#FFE858' : '#FFF4A8',
        '#141020',
      );
      // Blazing red/cyan core indicating returning danger
      ctx.fillStyle = pr.vx > 0 ? '#FF4868' : isOmega ? '#78F8FF' : '#FFFFFF';
      ctx.fillRect(cx - 1, cy - 1, 3, 3);
      continue;
    }

    const x = Math.round(pr.x - sz * 0.5);
    const y = Math.round(pr.y - sz * 0.5);
    // Outer retro glow halo
    ctx.fillStyle = isFrost
      ? 'rgba(88, 240, 255, 0.4)'
      : isKraken
        ? 'rgba(88, 248, 232, 0.45)'
        : isOmega
          ? 'rgba(216, 88, 248, 0.48)'
          : 'rgba(255, 72, 168, 0.4)';
    ctx.fillRect(x - 2, y - 2, sz + 4, sz + 4);
    // Crisp dark outline
    ctx.fillStyle = '#121324';
    ctx.fillRect(x - 1, y - 1, sz + 2, sz + 2);
    // Energy/frost/abyssal orb body
    ctx.fillStyle = isFrost
      ? pulse
        ? '#78F4FF'
        : '#38B8F8'
      : isKraken
        ? pulse
          ? '#98FFF4'
          : '#38D8C8'
        : isOmega
          ? pulse
            ? '#FF88F4'
            : '#FFE858'
          : pulse
            ? '#FF58A8'
            : '#FFE048';
    ctx.fillRect(x, y, sz, sz);
    // White-hot pixel core glint
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 2, y + 2, Math.max(2, sz - 4), Math.max(2, sz - 4));
    // Trailing energy tail (orbs travel left)
    ctx.fillStyle = isFrost || isKraken ? 'rgba(168, 244, 255, 0.7)' : 'rgba(255, 168, 88, 0.7)';
    ctx.fillRect(x + sz + 1, y + 2, 4, Math.max(2, sz - 4));
    ctx.fillRect(x + sz + 5, y + 3, 2, Math.max(1, sz - 6));
  }
}

function drawParticlesAndPopups(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }

  ctx.font = '7px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  const placedYs: number[] = [];
  for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
    const ft = state.floatingTexts[i];
    if (!ft.active) continue;
    const halfW = Math.ceil(ctx.measureText(ft.text).width * 0.5) + 6;
    const minTextX = view.cameraX + halfW;
    const maxTextX = view.cameraX + view.width - halfW;
    const rawX = ft.x === VIRTUAL_WIDTH * 0.5 ? view.cameraX + view.width * 0.5 : ft.x;
    const x =
      minTextX <= maxTextX
        ? Math.round(Math.min(maxTextX, Math.max(minTextX, rawX)))
        : Math.round(view.cameraX + view.width * 0.5);
    let y = Math.round(ft.y);
    for (let j = 0; j < placedYs.length; j++) {
      if (Math.abs(y - placedYs[j]) < 10) {
        y = placedYs[j] - 10;
      }
    }
    placedYs.push(y);
    ctx.fillStyle = '#0D1022';
    ctx.fillText(ft.text, x - 1, y);
    ctx.fillText(ft.text, x + 1, y);
    ctx.fillText(ft.text, x, y - 1);
    ctx.fillText(ft.text, x, y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, x, y);
  }
}

function drawSeamlessArtBackdrop(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  img: HTMLImageElement,
  view: RenderViewport,
  nightFactor: number,
  christmasTheme: boolean,
  neonTheme: boolean,
): void {
  const left = view.cameraX - 8;
  const width = view.width + 16;
  const top = -view.worldOffsetY - 8;
  const spanH = GROUND_Y - top;

  // Fill sky behind/above image in case of ultra-tall aspect ratio
  ctx.fillStyle = biome.skyTop;
  ctx.fillRect(left, top, width, spanH);

  const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 16 / 9;
  const drawH = Math.max(spanH, 232);
  const drawW = Math.round(drawH * aspect);
  const drawY = GROUND_Y - drawH;
  const scrollX = state.worldScroll * 0.14;
  const firstTile = Math.floor((left + scrollX) / drawW) - 1;
  const lastTile = Math.ceil((left + width + scrollX) / drawW) + 1;

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, spanH);
  ctx.clip();

  for (let t = firstTile; t <= lastTile; t++) {
    const x = Math.round(t * drawW - scrollX);
    const mirrored = ((t % 2) + 2) % 2 === 1;
    if (mirrored) {
      ctx.save();
      ctx.translate(x + drawW, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, drawW + 1, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(img, x, drawY, drawW + 1, drawH);
    }
  }

  // Smooth Day/Night atmospheric tinting (skip for permanently vivid Christmas & Neon themes)
  if (!christmasTheme && !neonTheme && nightFactor > 0.04) {
    ctx.fillStyle = `rgba(8, 10, 32, ${(nightFactor * 0.44).toFixed(3)})`;
    ctx.fillRect(left, top, width, spanH);
  }

  // Subtle horizon contrast scrim right above GROUND_Y so foreground sprites & hazards stay razor-sharp
  const grad = ctx.createLinearGradient(0, GROUND_Y - 58, 0, GROUND_Y);
  grad.addColorStop(0, 'rgba(8, 10, 26, 0)');
  grad.addColorStop(1, neonTheme ? 'rgba(18, 6, 42, 0.48)' : 'rgba(8, 12, 28, 0.38)');
  ctx.fillStyle = grad;
  ctx.fillRect(left, GROUND_Y - 58, width, 58);

  // Subtle animated Neon horizon pulse overlay
  if (neonTheme) {
    const pulse = 0.08 + 0.06 * Math.sin(state.elapsed * 3.2);
    ctx.fillStyle = `rgba(0, 245, 255, ${pulse.toFixed(3)})`;
    ctx.fillRect(left, GROUND_Y - 12, width, 12);
  }

  ctx.restore();
}

export function renderGameWorld(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  mode: OrientationMode = 'landscape',
  env?: RenderEnvironment,
  screenWidth?: number,
  screenHeight?: number,
): void {
  ctx.imageSmoothingEnabled = false;
  const view = getRenderViewport(mode, screenWidth, screenHeight);
  const christmasTheme = Boolean(env?.christmasTheme ?? state.christmasTheme);
  const winterTheme = !christmasTheme && Boolean(env?.winterTheme);
  const neonTheme = !christmasTheme && !winterTheme && Boolean(env?.neonTheme);
  const baseBiome = christmasTheme
    ? CHRISTMAS_BIOME_PALETTE
    : winterTheme
      ? WINTER_BIOME_PALETTE
      : neonTheme
        ? NEON_BIOME_PALETTE
        : getBlendedBiome(state);
  const nightFactor = typeof env?.nightFactor === 'number' ? env.nightFactor : 0;
  const biome =
    typeof env?.nightFactor === 'number' && !christmasTheme && !neonTheme
      ? applyDayNightCycle(baseBiome, env.nightFactor)
      : baseBiome;
  const activeWeather: ActiveWeather =
    env?.weatherOverride !== undefined && env.weatherOverride !== null
      ? env.weatherOverride
      : (baseBiome.weather ?? null);

  ctx.save();
  // Apply portrait/landscape camera framing
  ctx.translate(-view.cameraX, view.worldOffsetY);

  // Decaying trauma*trauma pixel camera shake
  if (state.shakeTrauma > 0.01) {
    const mag = state.shakeTrauma * state.shakeTrauma * 6;
    const ox = Math.round(Math.sin(state.elapsed * 67) * mag);
    const oy = Math.round(Math.cos(state.elapsed * 83) * mag);
    ctx.translate(ox, oy);
  }

  const backdropId = resolveBackdropId(state, winterTheme, christmasTheme, neonTheme);
  const backdropImg = getBackdropImage(backdropId);
  if (backdropImg) {
    drawSeamlessArtBackdrop(ctx, state, biome, backdropImg, view, nightFactor, christmasTheme, neonTheme);
  } else {
    drawSkyAndCelestial(ctx, state, biome, view, christmasTheme, neonTheme);
    drawParallaxWorld(ctx, state, biome, view, winterTheme, christmasTheme, neonTheme);
  }
  drawGround(ctx, state, biome, view, activeWeather, christmasTheme, neonTheme);
  drawGeysers(ctx, state);
  drawBestDistanceFlag(ctx, state, view);
  drawPlatforms(ctx, state, biome, activeWeather, christmasTheme, neonTheme);
  drawPickups(ctx, state);
  drawHazards(ctx, state, view, christmasTheme, neonTheme);
  drawBoss(ctx, state);
  drawBossProjectiles(ctx, state, christmasTheme);
  drawGhostRunner(ctx, state, view);
  drawPet(ctx, state);
  drawPlayer(ctx, state);
  drawParticlesAndPopups(ctx, state, view);
  drawBiomeWeather(ctx, state, biome, view, env?.weatherOverride ?? null);
  drawWindEffects(ctx, state, view);
  ctx.restore();

  // Subtle cyan/magenta arcade cabinet rim glow in Neon Theme
  if (neonTheme) {
    ctx.fillStyle = 'rgba(0, 245, 255, 0.35)';
    ctx.fillRect(0, 0, view.width, 2);
    ctx.fillStyle = 'rgba(255, 46, 151, 0.35)';
    ctx.fillRect(0, view.height - 2, view.width, 2);
  }

  // Subtle cyan time-dilation border when Slow-Mo Hourglass is active
  if (state.phase === 'playing' && state.player.slowMoTimer > 0 && !state.player.koActive) {
    ctx.fillStyle = 'rgba(104, 224, 255, 0.22)';
    ctx.fillRect(0, 0, view.width, 3);
    ctx.fillRect(0, view.height - 3, view.width, 3);
  }

  // Subtle peripheral crimson warning edge when at 1 heart during active play
  if (state.phase === 'playing' && state.player.hp === 1 && !state.player.koActive) {
    const pulse = 0.14 + 0.1 * Math.sin(state.elapsed * 7);
    ctx.fillStyle = `rgba(232, 48, 72, ${pulse.toFixed(3)})`;
    ctx.fillRect(0, 0, view.width, 4);
    ctx.fillRect(0, view.height - 4, view.width, 4);
    ctx.fillRect(0, 0, 4, view.height);
    ctx.fillRect(view.width - 4, 0, 4, view.height);
  }
}
