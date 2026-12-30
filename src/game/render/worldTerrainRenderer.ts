import { BIOMES, GROUND_Y } from "../constants";
import { getSmoothWorldScroll } from "./backdropRenderer";
import type { BiomeTransitionFrame } from "./biomeTransition";
import type { BiomePalette, GameState, RenderViewport } from "../types";
import type { WeatherCondition } from "../weather";

export type ActiveWeather = WeatherCondition | "embers" | "bubbles" | null;

export const PLASTIC_BRICK_COLORS: ReadonlyArray<readonly [string, string, string]> = [
  ['#E02828', '#FF847C', '#8C1414'], // Classic Red
  ['#1E6CE0', '#74B8FF', '#103C88'], // Classic Royal Blue
  ['#F8C818', '#FFF6A8', '#A87408'], // Classic Yellow
  ['#24B444', '#7CF494', '#126824'], // Classic Green
  ['#F47818', '#FFC078', '#9C4208'], // Bright Orange
  ['#F2F5FA', '#FFFFFF', '#9CB0C8'], // Crisp White
];

function isAtlantisBiome(state: GameState, christmasTheme: boolean, neonTheme = false): boolean {
  if (neonTheme || christmasTheme) return false;
  const worldIdx = Math.max(0, state.level - 1) % 8;
  const biomeIdx = ((Math.floor(state.zoneIndex) % BIOMES.length) + BIOMES.length) % BIOMES.length;
  return biomeIdx === 7 || (biomeIdx < 6 && worldIdx === 5);
}

export function drawSteppedBrassGear(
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


let cachedGroundBrickCtx: CanvasRenderingContext2D | null = null;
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
  if (cachedGroundBrickCtx !== ctx) {
    cachedGroundBrickCtx = ctx;
    groundBrickPatternCache.clear();
  }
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

export function drawGround(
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
  const isAtlantis = isAtlantisBiome(state, christmasTheme, neonTheme);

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

export function drawGeysers(ctx: CanvasRenderingContext2D, state: GameState): void {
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

export function drawBestDistanceFlag(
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
