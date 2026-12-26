import {
  ASTRO_GLIDE_MAX_FALL,
  BIOMES,
  GROUND_Y,
  MAX_FLOATING_TEXTS,
  MAX_PARTICLES,
  NINJA_SMOKE_DASH_DURATION,
  VIRTUAL_WIDTH,
} from "../constants";
import { buildCustomSpriteSet } from "../creator";
import { getEffectiveHeroPerk } from "../engine";
import { getSmoothWorldScroll } from "./backdropRenderer";
import type { BiomeTransitionFrame } from "./biomeTransition";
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
} from "../sprites";
import type { BiomePalette, BossKind, GameState, RenderViewport } from "../types";
import type { WeatherCondition } from "../weather";

export type ActiveWeather = WeatherCondition | "embers" | "bubbles" | null;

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

const PLASTIC_HOPPER_PALETTE: Record<string, string> = {
  K: '#122218',
  G: '#28C848',
  g: '#14842E',
  L: '#B4FFC4',
  W: '#FFFFFF',
  R: '#E82828',
  Y: '#FFD618',
};

const PLASTIC_SWOOPER_PALETTE: Record<string, string> = {
  K: '#1A1032',
  P: '#8C38E8',
  p: '#521898',
  L: '#E4B8FF',
  E: '#FFD618',
  R: '#FF4878',
};

const PLASTIC_BRICK_COLORS: ReadonlyArray<readonly [string, string, string]> = [
  ['#E02828', '#FF847C', '#8C1414'], // Classic Red
  ['#1E6CE0', '#74B8FF', '#103C88'], // Classic Royal Blue
  ['#F8C818', '#FFF6A8', '#A87408'], // Classic Yellow
  ['#24B444', '#7CF494', '#126824'], // Classic Green
  ['#F47818', '#FFC078', '#9C4208'], // Bright Orange
  ['#F2F5FA', '#FFFFFF', '#9CB0C8'], // Crisp White
];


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
  for (let i = 0; i < teeth; i++) {
    const a = angle + (i * Math.PI * 2) / teeth;
    const tx = Math.round(cx + Math.cos(a) * outerR - toothSize * 0.5);
    const ty = Math.round(cy + Math.sin(a) * outerR - toothSize * 0.5);
    ctx.fillStyle = darkColor;
    ctx.fillRect(tx - 1, ty - 1, toothSize + 2, toothSize + 2);
    ctx.fillStyle = i % 2 === 0 ? highlightColor : mainColor;
    ctx.fillRect(tx, ty, toothSize, toothSize);
  }
  ctx.fillStyle = darkColor;
  ctx.fillRect(Math.round(cx - innerR - 1), Math.round(cy - innerR * 0.7 - 1), innerR * 2 + 2, Math.round(innerR * 1.4) + 2);
  ctx.fillRect(Math.round(cx - innerR * 0.7 - 1), Math.round(cy - innerR - 1), Math.round(innerR * 1.4) + 2, innerR * 2 + 2);
  ctx.fillStyle = mainColor;
  ctx.fillRect(Math.round(cx - innerR), Math.round(cy - innerR * 0.7), innerR * 2, Math.round(innerR * 1.4));
  ctx.fillRect(Math.round(cx - innerR * 0.7), Math.round(cy - innerR), Math.round(innerR * 1.4), innerR * 2);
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
  ctx.fillStyle = highlightColor;
  ctx.fillRect(Math.round(cx - 2), Math.round(cy - 2), 4, 4);
}

const groundBrickPatternCache = new Map<string, CanvasPattern>();
let cachedEarthDepthCtx: CanvasRenderingContext2D | null = null;
let cachedEarthDepthEndY = -1;
let cachedEarthDepthGrad: CanvasGradient | null = null;

function getEarthDepthGradient(ctx: CanvasRenderingContext2D, endY: number): CanvasGradient {
  const qEndY = Math.round(endY);
  if (cachedEarthDepthGrad && cachedEarthDepthCtx === ctx && cachedEarthDepthEndY === qEndY) {
    return cachedEarthDepthGrad;
  }
  const grad = ctx.createLinearGradient(0, GROUND_Y + 10, 0, qEndY);
  grad.addColorStop(0, 'rgba(6, 10, 22, 0.36)');
  grad.addColorStop(0.22, 'rgba(6, 10, 22, 0)');
  grad.addColorStop(1, 'rgba(6, 10, 22, 0.44)');
  cachedEarthDepthCtx = ctx;
  cachedEarthDepthEndY = qEndY;
  cachedEarthDepthGrad = grad;
  return grad;
}

function getGroundBrickPattern(
  ctx: CanvasRenderingContext2D,
  dirtMain: string,
  dirtDark: string,
  dirtAccent: string,
): CanvasPattern | null {
  if (typeof document === 'undefined' || typeof ctx.createPattern !== 'function') return null;
  const key = `v81|${dirtMain}|${dirtDark}|${dirtAccent}`;
  const cached = groundBrickPatternCache.get(key);
  if (cached) return cached;

  const tile = document.createElement('canvas');
  tile.width = 32;
  tile.height = 32;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  // Base earth body
  tctx.fillStyle = dirtMain;
  tctx.fillRect(0, 0, 32, 32);

  // Subtle dark depth mottling + varied stratified stone masonry (2 staggered rows)
  tctx.fillStyle = 'rgba(8, 10, 22, 0.16)';
  tctx.fillRect(0, 16, 16, 16);
  tctx.fillRect(16, 0, 16, 16);

  // Row 0 stones (y=0..15)
  tctx.fillStyle = dirtDark;
  tctx.fillRect(0, 0, 32, 1);
  tctx.fillRect(15, 0, 1, 16);
  tctx.fillRect(31, 0, 1, 16);
  // Top bevel highlights & tiny stone flecks
  tctx.fillStyle = dirtAccent;
  tctx.fillRect(2, 2, 10, 2);
  tctx.fillRect(2, 4, 2, 4);
  tctx.fillRect(18, 2, 9, 2);
  tctx.fillRect(22, 9, 3, 2);
  // Subtle recessed underside shadow per stone
  tctx.fillStyle = 'rgba(8, 10, 22, 0.22)';
  tctx.fillRect(1, 14, 14, 2);
  tctx.fillRect(17, 14, 14, 2);

  // Row 1 stones (staggered by 8px, y=16..31)
  tctx.fillStyle = dirtDark;
  tctx.fillRect(0, 16, 32, 1);
  tctx.fillRect(7, 16, 1, 16);
  tctx.fillRect(23, 16, 1, 16);
  tctx.fillStyle = dirtAccent;
  tctx.fillRect(10, 18, 10, 2);
  tctx.fillRect(10, 20, 2, 4);
  tctx.fillRect(26, 18, 5, 2);
  tctx.fillRect(1, 18, 4, 2);
  tctx.fillRect(14, 25, 3, 2);
  tctx.fillStyle = 'rgba(8, 10, 22, 0.22)';
  tctx.fillRect(0, 30, 7, 2);
  tctx.fillRect(9, 30, 14, 2);
  tctx.fillRect(25, 30, 7, 2);

  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    if (groundBrickPatternCache.size > 32) groundBrickPatternCache.clear();
    groundBrickPatternCache.set(key, pattern);
  }
  return pattern;
}

let cachedPlasticBrickCtx: CanvasRenderingContext2D | null = null;
let cachedPlasticBrickPattern: CanvasPattern | null = null;

function getPlasticGroundBrickPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === 'undefined' || typeof ctx.createPattern !== 'function') return null;
  if (cachedPlasticBrickPattern && cachedPlasticBrickCtx === ctx) return cachedPlasticBrickPattern;

  // 64x32 interlocking glossy multicolor ABS plastic bricks (4 staggered courses of 8px tall bricks!)
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 32;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const paintBrick = (x: number, y: number, w: number, h: number, colIdx: number) => {
    const [body, hi, sh] = PLASTIC_BRICK_COLORS[colIdx % PLASTIC_BRICK_COLORS.length];
    tctx.fillStyle = sh;
    tctx.fillRect(x, y, w, h);
    tctx.fillStyle = body;
    tctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    tctx.fillStyle = hi;
    tctx.fillRect(x + 1, y + 1, w - 3, 1);
    tctx.fillRect(x + 1, y + 1, 1, Math.min(3, h - 2));
    // Subtle glossy molded ABS reflection dot
    tctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    tctx.fillRect(x + 3, y + 2, Math.max(2, w - 8), 1);
    tctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    tctx.fillRect(x + 1, y + h - 2, w - 2, 1);
  };

  // Row 0 (y=0..7): Red 24px, Blue 16px, Yellow 24px
  paintBrick(0, 0, 24, 8, 0);
  paintBrick(24, 0, 16, 8, 1);
  paintBrick(40, 0, 24, 8, 2);

  // Row 1 (y=8..15, staggered): Orange 16px, White 24px, Red 24px
  paintBrick(0, 8, 16, 8, 4);
  paintBrick(16, 8, 24, 8, 5);
  paintBrick(40, 8, 24, 8, 0);

  // Row 2 (y=16..23): Blue 24px, Yellow 24px, Green 16px
  paintBrick(0, 16, 24, 8, 1);
  paintBrick(24, 16, 24, 8, 2);
  paintBrick(48, 16, 16, 8, 3);

  // Row 3 (y=24..31, staggered): Yellow 16px, Red 24px, Blue 24px
  paintBrick(0, 24, 16, 8, 2);
  paintBrick(16, 24, 24, 8, 0);
  paintBrick(40, 24, 24, 8, 1);

  const pattern = ctx.createPattern(tile, 'repeat');
  cachedPlasticBrickCtx = ctx;
  cachedPlasticBrickPattern = pattern;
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
  plasticTheme = false,
  transition?: BiomeTransitionFrame,
): void {
  const tileSize = 16;
  const patternTile = plasticTheme ? 64 : 32;
  const smoothScroll = getSmoothWorldScroll(state);
  const scrollOffset = -(((smoothScroll % tileSize) + tileSize) % tileSize);
  const patternScrollOffset = -(((smoothScroll % patternTile) + patternTile) % patternTile);
  const left = view.cameraX - 64;
  const width = view.width + 128;
  const groundBottom = view.height - view.worldOffsetY + 64;
  const isWet = activeWeather === 'rain' || activeWeather === 'storm';
  const isSnow = activeWeather === 'snow';
  const { isAtlantis } = getWorldThemeFlags(state, christmasTheme, neonTheme);

  // Sub-earth fill extending cleanly to bottom of portrait/landscape canvas
  ctx.fillStyle = biome.dirtMain;
  ctx.fillRect(left, GROUND_Y, width, groundBottom - GROUND_Y);

  // Rich underground masonry repeating to bottom (zero-churn crossfade during biome transitions!)
  const brickTopY = GROUND_Y + 10;
  if (groundBottom > brickTopY) {
    if (plasticTheme) {
      const pPat = getPlasticGroundBrickPattern(ctx);
      if (pPat) {
        ctx.save();
        ctx.translate(patternScrollOffset, brickTopY);
        ctx.fillStyle = pPat;
        ctx.fillRect(left - patternScrollOffset, 0, width + patternTile, groundBottom - brickTopY);
        ctx.restore();
      }
      // Gentle studio shading toward bottom
      ctx.fillStyle = getEarthDepthGradient(ctx, Math.min(groundBottom, GROUND_Y + 112));
      ctx.fillRect(left, GROUND_Y + 10, width, groundBottom - (GROUND_Y + 10));
    } else if (transition && transition.isTransitioning && transition.paletteT < 0.995) {
      // Cross-fade two static cached biome brick patterns with zero offscreen canvas allocations!
      const fromPat = getGroundBrickPattern(
        ctx,
        transition.fromPalette.dirtMain,
        transition.fromPalette.dirtDark,
        transition.fromPalette.dirtAccent,
      );
      const toPat = getGroundBrickPattern(
        ctx,
        transition.toPalette.dirtMain,
        transition.toPalette.dirtDark,
        transition.toPalette.dirtAccent,
      );
      const p32Off = -(((smoothScroll % 32) + 32) % 32);
      if (fromPat) {
        ctx.save();
        ctx.translate(p32Off, GROUND_Y + 12);
        ctx.fillStyle = fromPat;
        ctx.fillRect(left - p32Off, 0, width + 32, groundBottom - (GROUND_Y + 12));
        ctx.restore();
      }
      if (toPat && transition.paletteT > 0.005) {
        ctx.save();
        ctx.globalAlpha = transition.paletteT;
        ctx.translate(p32Off, GROUND_Y + 12);
        ctx.fillStyle = toPat;
        ctx.fillRect(left - p32Off, 0, width + 32, groundBottom - (GROUND_Y + 12));
        ctx.restore();
      }
      ctx.fillStyle = getEarthDepthGradient(ctx, Math.min(groundBottom, GROUND_Y + 96));
      ctx.fillRect(left, GROUND_Y + 10, width, groundBottom - (GROUND_Y + 10));
    } else {
      const pattern = getGroundBrickPattern(ctx, biome.dirtMain, biome.dirtDark, biome.dirtAccent);
      if (pattern) {
        ctx.save();
        ctx.translate(patternScrollOffset, GROUND_Y + 12);
        ctx.fillStyle = pattern;
        ctx.fillRect(left - patternScrollOffset, 0, width + patternTile, groundBottom - (GROUND_Y + 12));
        ctx.restore();
      }
      ctx.fillStyle = getEarthDepthGradient(ctx, Math.min(groundBottom, GROUND_Y + 96));
      ctx.fillRect(left, GROUND_Y + 10, width, groundBottom - (GROUND_Y + 10));
    }
  }

  if (plasticTheme) {
    // Classic LEGO-style green studded baseplate strip along GROUND_Y!
    const plateMain = isSnow ? '#F4FAFF' : '#24B844';
    const plateHi = isSnow ? '#FFFFFF' : '#7CF898';
    const plateTrim = isSnow ? '#A4D8F8' : '#147A2C';
    const plateDark = isSnow ? '#5684B0' : '#0B461A';

    // Raised cylindrical studs sticking up cleanly along the baseplate every 8px!
    const studStep = 8;
    const studOff = -(((smoothScroll % studStep) + studStep) % studStep);
    const maxStudX = view.cameraX + view.width + 64 + studStep;
    for (let sx = studOff - studStep * 8; sx < maxStudX; sx += studStep) {
      const rx = Math.round(sx);
      ctx.fillStyle = plateDark;
      ctx.fillRect(rx + 1, GROUND_Y - 3, 6, 3);
      ctx.fillStyle = plateMain;
      ctx.fillRect(rx + 2, GROUND_Y - 2, 4, 2);
      ctx.fillStyle = plateHi;
      ctx.fillRect(rx + 2, GROUND_Y - 2, 2, 1);
    }

    // Thick glossy molded baseplate rim
    ctx.fillStyle = plateDark;
    ctx.fillRect(left, GROUND_Y, width, 10);
    ctx.fillStyle = plateMain;
    ctx.fillRect(left, GROUND_Y + 1, width, 6);
    ctx.fillStyle = plateHi;
    ctx.fillRect(left, GROUND_Y + 1, width, 1);
    ctx.fillStyle = plateTrim;
    ctx.fillRect(left, GROUND_Y + 7, width, 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fillRect(left, GROUND_Y + 10, width, 2);
    return;
  }

  // Lush 3-tone shaded topsoil lip with crisp dark outline & sunlit top rim
  ctx.fillStyle = neonTheme ? '#090418' : '#101424';
  ctx.fillRect(left, GROUND_Y - 1, width, 2);
  ctx.fillStyle = isSnow ? '#F4FAFF' : biome.grassTop;
  ctx.fillRect(left, GROUND_Y + 1, width, 5);
  // Crisp sunlit specular top edge on grass/snow/rail
  ctx.fillStyle = neonTheme
    ? '#C8FFFF'
    : isSnow
      ? '#FFFFFF'
      : 'rgba(255, 255, 225, 0.34)';
  ctx.fillRect(left, GROUND_Y + 1, width, 1);
  // Deeper shaded foliage/turf trim + under-lip shadow
  ctx.fillStyle = isSnow ? '#9AD4F6' : biome.grassTrim;
  ctx.fillRect(left, GROUND_Y + 6, width, 3);
  ctx.fillStyle = 'rgba(8, 10, 22, 0.48)';
  ctx.fillRect(left, GROUND_Y + 9, width, 3);

  const maxX = view.cameraX + view.width + 64 + tileSize;
  const baseTileIndex = Math.floor(smoothScroll / tileSize);
  const bioPulse = Math.floor(state.elapsed * 5) % 2 === 0;
  const windLean = state.windActiveTimer > 0 ? Math.sign(state.windDirection) : Math.sin(state.elapsed * 3.2) > 0.2 ? 1 : 0;

  for (let x = scrollOffset - tileSize * 4, idx = -3; x < maxX; x += tileSize, idx++) {
    const worldTile = baseTileIndex + idx;
    const hTile = ((worldTile * 2654435761) >>> 0) % 13;

    // Animated swaying surface grass blades / snow crests / neon rail ticks
    if (!neonTheme && hTile % 2 === 0) {
      ctx.fillStyle = isSnow ? '#FFFFFF' : biome.grassTop;
      const bx = x + 3 + (hTile % 9);
      ctx.fillRect(bx, GROUND_Y - 2, 1, 2);
      ctx.fillRect(bx + windLean, GROUND_Y - 3, 1, 1);
      if (hTile % 4 === 0) {
        ctx.fillRect(bx + 3, GROUND_Y - 2, 1, 2);
      }
    }

    // Varied organic turf overhang notches & under-lip shadow
    ctx.fillStyle = 'rgba(8, 10, 22, 0.42)';
    ctx.fillRect(x + 3, GROUND_Y + 11, 5, 2);
    ctx.fillStyle = isSnow ? '#C4E8FF' : biome.grassTrim;
    ctx.fillRect(x + 3, GROUND_Y + 9, 5, 2);
    ctx.fillRect(x + 11, GROUND_Y + 9, 3, hTile % 3 === 0 ? 4 : 2);
    // Occasional tiny topsoil root or pebble accent
    if (hTile === 5 || hTile === 11) {
      ctx.fillStyle = biome.dirtDark;
      ctx.fillRect(x + 6, GROUND_Y + 13, 3, 2);
      ctx.fillStyle = biome.dirtAccent;
      ctx.fillRect(x + 6, GROUND_Y + 13, 2, 1);
    }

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
        const puddleW = 8 + (hash % 6);
        ctx.fillStyle = 'rgba(88, 192, 248, 0.72)';
        ctx.fillRect(x + 2, GROUND_Y + 1, puddleW, 3);
        const ripple = Math.floor(state.elapsed * 7 + worldTile) % 3 === 0;
        ctx.fillStyle = '#E8FCFF';
        ctx.fillRect(x + 4 + (ripple ? 2 : 0), GROUND_Y + 2, 3, 1);
      }

      if (hash % 3 === 0) {
        const splashPhase = (state.elapsed * 4.5 + hash * 0.7) % 1;
        if (splashPhase < 0.35) {
          const sx = x + 6 + (hash % 5);
          ctx.fillStyle = '#D8F6FF';
          ctx.fillRect(sx - 2, GROUND_Y - 2, 1, 1);
          ctx.fillRect(sx + 2, GROUND_Y - 2, 1, 1);
          ctx.fillRect(sx, GROUND_Y - 3, 1, 1);
        }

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

function drawPlasticStudPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  body: string,
  hi: string,
  sh: string,
): void {
  // Raised cylindrical plastic studs along top surface every 8px
  for (let sx = x + 2; sx + 5 <= x + w - 1; sx += 8) {
    ctx.fillStyle = sh;
    ctx.fillRect(sx - 1, y - 3, 6, 3);
    ctx.fillStyle = body;
    ctx.fillRect(sx, y - 2, 4, 2);
    ctx.fillStyle = hi;
    ctx.fillRect(sx, y - 2, 2, 1);
  }
  // Glossy molded brick shell
  ctx.fillStyle = sh;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = body;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = hi;
  ctx.fillRect(x, y, Math.max(1, w - 1), 2);
  ctx.fillRect(x, y, 1, Math.max(1, h - 1));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(x, y + h - 2, w, 2);
  // Subtle vertical brick joints for multi-brick plates
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let jx = x + 16; jx < x + w - 4; jx += 16) {
    ctx.fillRect(jx, y + 1, 1, Math.max(1, h - 2));
  }
}

function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  activeWeather: ActiveWeather = null,
  christmasTheme = false,
  neonTheme = false,
  plasticTheme = false,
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
      const bounceLift = plat.springAnimTimer && plat.springAnimTimer > 0
        ? Math.round(Math.sin((plat.springAnimTimer / 0.35) * Math.PI) * 5)
        : 0;
      const padY = y - bounceLift;

      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, y + 4, plat.width, plat.height - 4, '#1E6CE0', '#74B8FF', '#103C88');
        ctx.fillStyle = '#F2F5FA';
        ctx.fillRect(x + 9, padY + 4, 4, y + 4 - (padY + 4) + 1);
        ctx.fillRect(x + plat.width - 13, padY + 4, 4, y + 4 - (padY + 4) + 1);
        drawPlasticStudPlate(ctx, x + 2, padY, plat.width - 4, 5, '#E02828', '#FF8880', '#8C1414');
        ctx.fillStyle = '#FFD618';
        for (let sx = x + 6; sx < x + plat.width - 8; sx += 10) {
          ctx.fillRect(sx, padY + 1, 4, 3);
        }
        continue;
      }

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
      if (plasticTheme) {
        // Loose amber/tan plastic bricks that shake apart into loose studs!
        drawPlasticStudPlate(
          ctx,
          x,
          y,
          plat.width,
          plat.height,
          plat.crumbling ? '#FF9828' : '#E89834',
          '#FFE098',
          '#8C4A10',
        );
        ctx.fillStyle = '#582808';
        for (let cx = x + 12; cx < x + plat.width - 6; cx += 16) {
          ctx.fillRect(cx, y, 2, plat.height);
        }
        continue;
      }
      // Cracked ancient sandstone platform (trembles when stepped on before breaking apart)
      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
      ctx.fillStyle = plat.crumbling ? '#F0B870' : '#D8B078';
      ctx.fillRect(x, y, plat.width, 3);
      ctx.fillStyle = '#9E7246';
      ctx.fillRect(x, y + 3, plat.width, plat.height - 3);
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
      const amp = Math.round(plat.patrolAmp ?? 18);
      if (plat.patrolAxis === 'y' && typeof plat.originY === 'number') {
        const guideX = x + Math.round(plat.width * 0.5);
        const topG = Math.round(plat.originY - amp);
        ctx.fillStyle = plasticTheme ? 'rgba(255, 214, 24, 0.45)' : 'rgba(120, 240, 255, 0.28)';
        for (let gy = topG; gy <= Math.round(plat.originY + amp); gy += 5) {
          ctx.fillRect(guideX, gy, 2, 3);
        }
      } else {
        ctx.fillStyle = plasticTheme ? 'rgba(255, 214, 24, 0.4)' : 'rgba(120, 240, 255, 0.25)';
        ctx.fillRect(x - 6, y + Math.round(plat.height * 0.5), plat.width + 12, 1);
      }

      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, y, plat.width, plat.height, '#F4F6FA', '#FFFFFF', '#5A6E8C');
        ctx.fillStyle = '#1E70E0';
        ctx.fillRect(x + 2, y + 3, plat.width - 4, 3);
        ctx.fillStyle = '#FFD618';
        ctx.fillRect(x + 2, y + 2, 4, 4);
        ctx.fillRect(x + plat.width - 6, y + 2, 4, 4);
        continue;
      }

      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
      ctx.fillStyle = '#2B3A68';
      ctx.fillRect(x, y, plat.width, plat.height);
      ctx.fillStyle = '#58F0FF';
      ctx.fillRect(x + 2, y, plat.width - 4, 2);
      ctx.fillStyle = '#E4FFFF';
      ctx.fillRect(x + 6, y, plat.width - 12, 1);
      const corePulse = blinkPhase % 2 === 0;
      ctx.fillStyle = corePulse ? '#FFE05C' : '#58F0FF';
      ctx.fillRect(x + Math.round(plat.width * 0.5) - 6, y + 4, 12, 3);
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(x + 1, y + 3, 2, 4);
      ctx.fillRect(x + 3, y + 4, 2, 2);
      ctx.fillRect(x + plat.width - 3, y + 3, 2, 4);
      ctx.fillRect(x + plat.width - 5, y + 4, 2, 2);
      continue;
    }

    if (kind === 'zipRail') {
      const h = Math.max(5, plat.height);
      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, y, plat.width, h, '#FFD618', '#FFF8B8', '#A47208');
        ctx.fillStyle = '#E02828';
        ctx.fillRect(x - 1, y - 1, 5, h + 2);
        ctx.fillRect(x + plat.width - 4, y - 1, 5, h + 2);
        const dashShift = Math.floor(state.elapsed * 48) % 14;
        ctx.fillStyle = '#FFFFFF';
        for (let rx = x + 4 + dashShift; rx < x + plat.width - 6; rx += 14) {
          ctx.fillRect(rx, y + 1, Math.min(5, x + plat.width - 4 - rx), 2);
        }
        continue;
      }
      ctx.fillStyle = '#121324';
      ctx.fillRect(x - 2, y - 1, plat.width + 4, h + 2);
      ctx.fillStyle = '#C88834';
      ctx.fillRect(x - 1, y - 1, 5, h + 2);
      ctx.fillRect(x + plat.width - 4, y - 1, 5, h + 2);
      ctx.fillStyle = '#FFF098';
      ctx.fillRect(x, y, 2, h);
      ctx.fillRect(x + plat.width - 3, y, 2, h);
      ctx.fillStyle = '#5C3A24';
      ctx.fillRect(x + 4, y + 2, plat.width - 8, Math.max(2, h - 2));
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(x + 4, y, plat.width - 8, 2);
      const dashShift = Math.floor(state.elapsed * 48) % 14;
      ctx.fillStyle = '#78F8FF';
      for (let rx = x + 4 + dashShift; rx < x + plat.width - 6; rx += 14) {
        ctx.fillRect(rx, y, Math.min(6, x + plat.width - 4 - rx), 2);
      }
      continue;
    }

    // Solid platform!
    if (plasticTheme) {
      const [body, hi, sh] = PLASTIC_BRICK_COLORS[Math.abs(plat.id) % 4];
      drawPlasticStudPlate(ctx, x, y, plat.width, plat.height, body, hi, sh);
      continue;
    }

    // Solid platform (original masonry + weather details)
    ctx.fillStyle = '#121526';
    ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
    ctx.fillStyle = isSnow ? '#F4FAFF' : biome.grassTop;
    ctx.fillRect(x, y, plat.width, 3);
    if (christmasTheme) {
      for (let bx = x, stripe = 0; bx < x + plat.width; bx += 8, stripe++) {
        ctx.fillStyle = stripe % 2 === 0 ? '#C82838' : '#FFFDF5';
        ctx.fillRect(bx, y + 3, Math.min(8, x + plat.width - bx), plat.height - 3);
      }
      for (let lx = x + 6, li = 0; lx < x + plat.width - 4; lx += 12, li++) {
        ctx.fillStyle = lightPalette[(blinkPhase + li + plat.id) % lightPalette.length];
        ctx.fillRect(lx, y + plat.height + 1, 2, 2);
      }
    } else if (neonTheme) {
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
        ctx.fillStyle = '#D8F4FF';
        for (let ix = x + 6; ix < x + plat.width - 6; ix += 14) {
          ctx.fillRect(ix, y + plat.height + 1, 2, 3);
          ctx.fillRect(ix, y + plat.height + 4, 1, 2);
        }
      }
    }
  }
}

function drawPlasticGoldStud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spinFrame: number,
  isJewel = false,
): void {
  // Iconic LEGO 1x1 shiny round gold stud (or translucent cyan/gold jewel stud for Star Coins!)
  const w = spinFrame === 2 ? 6 : spinFrame === 1 || spinFrame === 3 ? 8 : 10;
  const h = isJewel ? 12 : 10;
  const ox = x + Math.floor((10 - w) * 0.5);
  const rimDark = isJewel ? '#106498' : '#8C5808';
  const body = isJewel ? '#48E8FF' : '#FFD618';
  const hi = isJewel ? '#E4FFFF' : '#FFF8B8';
  const mid = isJewel ? '#18A8E0' : '#E8A410';

  ctx.fillStyle = rimDark;
  ctx.fillRect(ox, y + 1, w, h - 2);
  ctx.fillRect(ox + 1, y, Math.max(2, w - 2), h);
  ctx.fillStyle = body;
  ctx.fillRect(ox + 1, y + 1, Math.max(2, w - 2), h - 2);
  // Inner cylindrical stud boss ring
  if (w >= 8) {
    ctx.fillStyle = mid;
    ctx.fillRect(ox + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = body;
    ctx.fillRect(ox + 3, y + 3, Math.max(2, w - 6), Math.max(2, h - 6));
  }
  // Glossy white plastic specular glint
  ctx.fillStyle = hi;
  ctx.fillRect(ox + 2, y + 1, Math.max(2, w - 5), 1);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(ox + 2, y + 2, 2, 2);
}

function drawPickups(ctx: CanvasRenderingContext2D, state: GameState, plasticTheme = false): void {
  const spinFrame = Math.floor(state.elapsed * 9) % COIN_FRAMES.length;
  for (let i = 0; i < state.pickups.length; i++) {
    const item = state.pickups[i];
    const bob = Math.round(Math.sin(item.bobOffset) * 2.5);
    const x = Math.round(item.x);
    const y = Math.round(item.y + bob);

    if (item.kind === 'coin') {
      if (plasticTheme) {
        drawPlasticGoldStud(ctx, x, y, spinFrame, false);
      } else {
        drawPixelGrid(ctx, COIN_FRAMES[spinFrame], COIN_PALETTE, x, y, 1);
      }
    } else if (item.kind === 'starCoin') {
      const pulse = Math.floor(state.elapsed * 8 + item.id) % 2 === 0;
      ctx.fillStyle = pulse ? 'rgba(255, 224, 92, 0.42)' : 'rgba(120, 248, 255, 0.35)';
      ctx.fillRect(x - 2, y - 2, 18, 18);
      if (plasticTheme) {
        drawPlasticGoldStud(ctx, x + 2, y + 1, 0, true);
      } else {
        drawPixelGrid(ctx, STAR_COIN_SPRITE, STAR_COIN_PALETTE, x, y, 1);
      }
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

function drawPlasticConeSpike(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  whiteFlash: boolean,
): void {
  // Iconic LEGO translucent red/orange 1x1 plastic cone piece on a dark studded brick base!
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (whiteFlash) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rx + 1, ry + 10, 12, 4);
    ctx.fillRect(rx + 3, ry + 5, 8, 5);
    ctx.fillRect(rx + 5, ry + 1, 4, 4);
    return;
  }
  // Dark baseplate rim
  ctx.fillStyle = '#181C2E';
  ctx.fillRect(rx, ry + 11, 14, 4);
  ctx.fillStyle = '#384464';
  ctx.fillRect(rx + 1, ry + 12, 12, 2);
  // Bright translucent red/orange plastic cone tiers
  ctx.fillStyle = '#8C1014';
  ctx.fillRect(rx + 1, ry + 7, 12, 5);
  ctx.fillRect(rx + 3, ry + 3, 8, 4);
  ctx.fillRect(rx + 5, ry, 4, 3);
  ctx.fillStyle = '#F02828';
  ctx.fillRect(rx + 2, ry + 8, 10, 3);
  ctx.fillRect(rx + 4, ry + 4, 6, 4);
  ctx.fillStyle = '#FF6C24';
  ctx.fillRect(rx + 5, ry + 1, 4, 3);
  // Glossy white plastic specular edge
  ctx.fillStyle = '#FFF4C8';
  ctx.fillRect(rx + 3, ry + 8, 2, 3);
  ctx.fillRect(rx + 4, ry + 4, 2, 3);
  ctx.fillRect(rx + 5, ry + 1, 2, 1);
}

function drawHazards(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  christmasTheme = false,
  neonTheme = false,
  plasticTheme = false,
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
      ctx.fillStyle = 'rgba(10, 14, 28, 0.42)';
      ctx.fillRect(Math.round(h.x) + 1, GROUND_Y - 1, h.width - 2, 2);
      for (let s = 0; s < count; s++) {
        if (plasticTheme) {
          drawPlasticConeSpike(ctx, h.x + s * 14, h.y + 3, flash);
        } else {
          drawPixelGrid(ctx, spGrid, spPal, h.x + s * 14, h.y + 4, 1, flash);
        }
      }
    } else if (h.kind === 'hopper') {
      const hopIdle = christmasTheme ? XMAS_HOPPER_IDLE : HOPPER_IDLE;
      const hopCrouch = christmasTheme ? XMAS_HOPPER_CROUCH : HOPPER_CROUCH;
      const hopPal = christmasTheme
        ? XMAS_HOPPER_PALETTE
        : neonTheme
          ? NEON_HOPPER_PALETTE
          : plasticTheme
            ? PLASTIC_HOPPER_PALETTE
            : HOPPER_PALETTE;
      if (!h.stomped) {
        const alt = Math.max(0, GROUND_Y - (h.y + h.height));
        const sw = Math.max(6, Math.round(14 - alt * 0.1));
        ctx.fillStyle = 'rgba(10, 14, 28, 0.44)';
        ctx.fillRect(Math.round(h.x + (h.width - sw) * 0.5), GROUND_Y - 1, sw, 2);
      }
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
        if (plasticTheme) {
          // Tiny raised yellow brick stud atop hopper!
          const hx = Math.round(h.x) + 6;
          const hy = Math.round(h.y) + 3;
          ctx.fillStyle = '#122218';
          ctx.fillRect(hx - 1, hy, 6, 3);
          ctx.fillStyle = '#FFD618';
          ctx.fillRect(hx, hy + 1, 4, 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(hx, hy + 1, 2, 1);
        }
      }
      ctx.restore();
    } else if (h.kind === 'swooper') {
      const swUp = christmasTheme ? XMAS_SWOOPER_UP : SWOOPER_UP;
      const swDown = christmasTheme ? XMAS_SWOOPER_DOWN : SWOOPER_DOWN;
      const swPal = christmasTheme
        ? XMAS_SWOOPER_PALETTE
        : neonTheme
          ? NEON_SWOOPER_PALETTE
          : plasticTheme
            ? PLASTIC_SWOOPER_PALETTE
            : SWOOPER_PALETTE;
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
      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, GROUND_Y - 11, 16, 11, '#2C344A', '#6C7898', '#101420');
      } else {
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
      }

      if (h.telegraphTimer > 0) {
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
        const flicker = Math.floor(state.elapsed * 18) % 2;
        if (plasticTheme) {
          // Stacked translucent LEGO orange/yellow flame bricks!
          drawPlasticStudPlate(ctx, x + 2, GROUND_Y - 21 + flicker, 12, 10, '#FF5C18', '#FFD090', '#982008');
          drawPlasticStudPlate(ctx, x + 4, GROUND_Y - 31 - flicker, 8, 10, '#FFA818', '#FFF4A8', '#A84808');
          drawPlasticStudPlate(ctx, x + 6, GROUND_Y - 38 + flicker, 4, 7, '#FFF458', '#FFFFFF', '#B87808');
        } else {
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

function drawPlayer(ctx: CanvasRenderingContext2D, state: GameState, plasticTheme = false): void {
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
  } else if (Math.abs(p.tiltAngle) > 0.015) {
    const clampedTilt = Math.max(-0.18, Math.min(0.22, p.tiltAngle * 0.55));
    ctx.translate(0, -spriteH * 0.35);
    ctx.rotate(clampedTilt);
    ctx.translate(0, spriteH * 0.35);
  }
  ctx.scale(p.scaleX, p.scaleY);

  // Crisp pixel sparks trailing boots during Apex Flow Overdrive or Slide-Jump Vault (no radial circle!)
  if (!p.koActive && (state.flowOverdriveTimer > 0 || p.vaultBoostTimer > 0)) {
    const isFlow = state.flowOverdriveTimer > 0;
    const sparkCol = isFlow ? '#FFE05C' : '#78F0FF';
    const f = Math.floor(state.elapsed * 18);
    for (let si = 0; si < 3; si++) {
      const sx = -9 - ((f * 2 + si * 4) % 9);
      const sy = -3 - ((si * 6 + f) % Math.max(8, spriteH - 4));
      ctx.fillStyle = si === 0 ? '#FFFFFF' : sparkCol;
      ctx.fillRect(sx, sy, si === 0 ? 2 : 1, 1);
    }
  }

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

  // Plastic Mode: iconic LEGO minifigure head stud & glossy ABS specular shine
  if (plasticTheme && !p.koActive) {
    const headTopY = -spriteH;
    // Glossy molded plastic catch-light on helmet/torso
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillRect(-3, headTopY + 2, 3, 1);
    ctx.fillRect(-3, headTopY + 3, 1, 2);
    ctx.fillRect(-2, headTopY + Math.min(10, Math.floor(spriteH * 0.45)), 2, 1);
    if (state.hatId === 'none' || state.hatId === 'visor' || state.hatId === 'halo') {
      // Classic cylindrical yellow minifigure stud atop head
      ctx.fillStyle = '#121324';
      ctx.fillRect(-3, headTopY - 3, 6, 3);
      ctx.fillStyle = '#FFD618';
      ctx.fillRect(-2, headTopY - 2, 4, 2);
      ctx.fillStyle = '#FFF8C0';
      ctx.fillRect(-2, headTopY - 2, 2, 1);
    }
  }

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
  plasticTheme = false,
): void {
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    const rx = Math.round(pt.x);
    const ry = Math.round(pt.y);
    if (plasticTheme) {
      const sz = Math.max(2, Math.round(pt.size));
      ctx.fillStyle = '#141828';
      ctx.fillRect(rx - 1, ry - 1, sz + 2, sz + 2);
      ctx.fillStyle = pt.color;
      ctx.fillRect(rx, ry, sz, sz);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(rx, ry, Math.max(1, sz - 1), 1);
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(rx, ry, pt.size, pt.size);
    }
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


/**
 * Draws crisp, ground-integrated v7.0 interactive weather surface patches (recessed rain puddles
 * with animated ripples, crystalline ice patches flush along the top lip, and pixel snowdrifts).
 */
export function drawWeatherSurfacePatches(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  plasticTheme = false,
): void {
  const patches = state.weather.puddlesAndPatches;
  for (let i = 0; i < patches.length; i++) {
    const patch = patches[i];
    const x = Math.round(patch.x);
    const w = Math.round(patch.width);
    if (plasticTheme) {
      // Glossy translucent LEGO tile plates snapped cleanly onto the plastic baseplate
      const isIce = patch.kind === "ice";
      const isPuddle = patch.kind === "puddle";
      const rim = isPuddle ? "#1058A8" : isIce ? "#2C88CC" : "#8CC4E8";
      const fill = isPuddle ? "#2CA4F8" : isIce ? "#88E8FF" : "#F0F8FF";
      const hi = "#FFFFFF";
      ctx.fillStyle = rim;
      ctx.fillRect(x, GROUND_Y - 1, w, 5);
      ctx.fillStyle = fill;
      ctx.fillRect(x + 1, GROUND_Y, Math.max(2, w - 2), 3);
      ctx.fillStyle = hi;
      ctx.fillRect(x + 2, GROUND_Y, Math.max(2, w - 4), 1);
      // Raised glossy micro-studs along the translucent plate
      for (let sx = x + 3; sx < x + w - 5; sx += 8) {
        ctx.fillStyle = rim;
        ctx.fillRect(sx, GROUND_Y - 3, 5, 2);
        ctx.fillStyle = fill;
        ctx.fillRect(sx + 1, GROUND_Y - 3, 3, 1);
        ctx.fillStyle = hi;
        ctx.fillRect(sx + 1, GROUND_Y - 3, 2, 1);
      }
      continue;
    }
    if (patch.kind === "puddle") {
      // Recessed shimmering rain puddle seated cleanly inside the top ground lip
      ctx.fillStyle = "#18466E";
      ctx.fillRect(x, GROUND_Y + 1, w, 4);
      ctx.fillStyle = "#3E98D8";
      ctx.fillRect(x + 2, GROUND_Y + 1, Math.max(2, w - 4), 3);
      const rip = Math.round(Math.sin(state.elapsed * 7 + patch.id) * 3);
      ctx.fillStyle = "#C8F4FF";
      ctx.fillRect(x + Math.round(w * 0.25) + rip, GROUND_Y + 2, Math.max(4, Math.round(w * 0.28)), 1);
    } else if (patch.kind === "ice") {
      // Crystalline ice crust flush along top surface with pixel specular glints
      ctx.fillStyle = "#4898CC";
      ctx.fillRect(x, GROUND_Y + 1, w, 5);
      ctx.fillStyle = "#98E8FF";
      ctx.fillRect(x + 1, GROUND_Y + 1, Math.max(2, w - 2), 3);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x + 3, GROUND_Y + 1, Math.min(10, Math.max(2, w - 8)), 1);
      ctx.fillRect(x + Math.max(4, w - 14), GROUND_Y + 2, 6, 1);
    } else {
      // Stepped 16-bit pixel snowdrift mound
      ctx.fillStyle = "#CBE8FA";
      ctx.fillRect(x + 2, GROUND_Y - 2, Math.max(4, w - 4), 3);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x + 6, GROUND_Y - 4, Math.max(4, w - 12), 2);
      ctx.fillRect(x + 2, GROUND_Y - 2, Math.max(4, w - 4), 1);
    }
  }
}

/**
 * Draws crisp rigid-body rotating pixel debris shards, droplets, and sparks
 * (or tumbling glossy loose LEGO bricks with studs in Plastic Mode!).
 */
export function drawPixelDebris(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  plasticTheme = false,
): void {
  for (let i = 0; i < state.debris.length; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    const alpha = Math.max(0, Math.min(1, d.life / d.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(d.x), Math.round(d.y));
    ctx.rotate(d.rotation);
    if (plasticTheme) {
      const [body, hi, sh] = PLASTIC_BRICK_COLORS[i % PLASTIC_BRICK_COLORS.length];
      const bw = d.shape === "spark" ? 4 : 6;
      const bh = 4;
      const hx = -Math.floor(bw / 2);
      const hy = -Math.floor(bh / 2);
      // Tiny top stud on flying plastic brick
      ctx.fillStyle = sh;
      ctx.fillRect(hx + 1, hy - 2, bw - 2, 2);
      ctx.fillStyle = body;
      ctx.fillRect(hx + 2, hy - 1, Math.max(1, bw - 4), 1);
      // Brick body with glossy top specular edge
      ctx.fillStyle = sh;
      ctx.fillRect(hx - 1, hy - 1, bw + 2, bh + 2);
      ctx.fillStyle = body;
      ctx.fillRect(hx, hy, bw, bh);
      ctx.fillStyle = hi;
      ctx.fillRect(hx, hy, bw - 1, 1);
    } else {
      ctx.fillStyle = d.color;
      const s = Math.max(2, Math.round(d.size * 0.75));
      ctx.fillRect(-Math.floor(s / 2), -Math.floor(s / 2), s, d.shape === "spark" ? 1 : s);
    }
    ctx.restore();
  }
}

export {
  drawGround,
  drawGeysers,
  drawBestDistanceFlag,
  drawPlatforms,
  drawPickups,
  drawHazards,
  drawGhostRunner,
  drawPlayer,
  drawPet,
  drawBoss,
  drawBossProjectiles,
  drawParticlesAndPopups,
};
