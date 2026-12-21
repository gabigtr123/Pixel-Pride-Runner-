import {
  getCloudsLayerImage,
  getParallaxLayerImage,
  resolveBackdropId,
  type BackdropId,
} from '../artAssets';
import { BACKDROP_CROSSFADE_SECONDS, GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';

/**
 * Pixel Stride v8.2 — True 4-Plane Crisp 16-Bit Pixel-Art Parallax World Engine.
 *
 * Replaces single-layer blurry AI wallpapers with genuine multi-plane 16-bit transparent pixel art:
 *   Plane 0 (0.00x–0.03x): Smooth Day/Golden-Hour/Night atmospheric sky, single crisp Sun/Moon/
 *                          Synthwave Sun/Ringed Planet, animated Aurora/Nebula/Caustics,
 *                          twinkling pixel stars, distant bird flocks & 16-bit drifting pixel clouds
 *   Plane 1 (0.08x):       Transparent crisp 16-bit FAR horizon layer (*-far.webp)
 *   Plane 2 (0.24x):       Transparent crisp 16-bit MIDGROUND landmark layer (*-mid.webp)
 *                          with open arches revealing Plane 1 & the live sky behind them
 *   Plane 3 (0.52x):       Transparent crisp 16-bit NEAR trackside layer (*-near.webp)
 *                          bridging smoothly into the 1.0x shaded foreground masonry & sprites
 */

let activeBackdropId: BackdropId | null = null;
let prevBackdropId: BackdropId | null = null;
let crossfadeStartElapsed = 0;
let lastObservedElapsed = 0;

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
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

function mixHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = parseHexRgb(hexA);
  const [br, bg, bb] = parseHexRgb(hexB);
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const b = Math.round(ab + (bb - ab) * clamped);
  return `rgb(${r},${g},${b})`;
}

const PARALLAX_UPSCALE = 3;

interface SmoothLayerCacheEntry {
  pattern: CanvasPattern | null;
  natW: number;
  natH: number;
}

const smoothLayerCache = new WeakMap<HTMLImageElement, SmoothLayerCacheEntry>();

/**
 * Returns sub-step extrapolated visual scroll so 60Hz/75Hz/90Hz/120Hz/144Hz monitors
 * never suffer 1x/2x/3x fixed-timestep accumulator beat judder while keeping physics deterministic.
 */
export function getSmoothWorldScroll(state: GameState): number {
  if (
    state.phase === 'playing' &&
    state.hitstopTimer <= 0 &&
    !state.player.koActive &&
    state.physicsAccumulator > 0
  ) {
    return state.worldScroll + Math.min(state.physicsAccumulator, 0.016) * state.speed;
  }
  return state.worldScroll;
}

function getSmoothElapsed(state: GameState): number {
  if (
    state.phase === 'playing' &&
    state.hitstopTimer <= 0 &&
    !state.player.koActive &&
    state.physicsAccumulator > 0
  ) {
    return state.elapsed + Math.min(state.physicsAccumulator, 0.016);
  }
  return state.elapsed;
}

function getSmoothLayerEntry(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
): SmoothLayerCacheEntry | null {
  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) return null;
  const cached = smoothLayerCache.get(img);
  if (cached) return cached;

  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  const upW = natW * PARALLAX_UPSCALE;
  const upH = natH * PARALLAX_UPSCALE;

  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = upW;
  off.height = upH;
  const octx = off.getContext('2d');
  if (!octx) return null;

  // Nearest-neighbor upscale ONCE at load time so every 16-bit texel stays a crisp 3x3 block,
  // then hardware bilinear + repeat-x gives razor-sharp pixel art with zero-judder sub-pixel glide!
  octx.imageSmoothingEnabled = false;
  octx.drawImage(img, 0, 0, upW, upH);

  const pattern = ctx.createPattern(off, 'repeat-x');
  const entry: SmoothLayerCacheEntry = { pattern, natW, natH };
  smoothLayerCache.set(img, entry);
  return entry;
}

/**
 * Draws a razor-sharp 16-bit transparent pixel-art layer with true sub-pixel smooth scrolling
 * and zero horizontal tile seams (Sharp-Bilinear 3x pre-upscaled repeat-x pattern).
 */
function drawSmoothPixelLayer(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  scrollPx: number,
  left: number,
  right: number,
  bottomY: number,
  alpha: number,
  scale = 1,
): void {
  if (!img || alpha <= 0.005 || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
  const entry = getSmoothLayerEntry(ctx, img);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const drawY = bottomY - drawH;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (entry && entry.pattern) {
    const wrapped = ((scrollPx % drawW) + drawW) % drawW;
    const patScale = scale / PARALLAX_UPSCALE;
    ctx.translate(-wrapped, drawY);
    ctx.scale(patScale, patScale);
    ctx.fillStyle = entry.pattern;
    const rectX = (left + wrapped) / patScale;
    const rectW = (right - left) / patScale;
    ctx.fillRect(rectX, 0, rectW, entry.natH * PARALLAX_UPSCALE);
  } else {
    const firstTile = Math.floor((left + scrollPx) / drawW) - 1;
    const lastTile = Math.ceil((right + scrollPx) / drawW) + 1;
    for (let t = firstTile; t <= lastTile; t++) {
      const x = t * drawW - scrollPx;
      ctx.drawImage(img, x, drawY, drawW, drawH);
    }
  }
  ctx.restore();
}

let cachedGradCtx: CanvasRenderingContext2D | null = null;
const cachedGradients = new Map<string, CanvasGradient>();

function getCachedLinearGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: ReadonlyArray<readonly [number, string]>,
): CanvasGradient {
  if (cachedGradCtx !== ctx) {
    cachedGradCtx = ctx;
    cachedGradients.clear();
  }
  const existing = cachedGradients.get(key);
  if (existing) return existing;
  if (cachedGradients.size > 48) cachedGradients.clear();
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  for (let i = 0; i < stops.length; i++) {
    grad.addColorStop(stops[i][0], stops[i][1]);
  }
  cachedGradients.set(key, grad);
  return grad;
}

function drawBiomeLayerStack(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  smoothElapsed: number,
  id: BackdropId,
  skyHorCol: string,
  left: number,
  right: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const farImg = getParallaxLayerImage(id, 'far');
  const midImg = getParallaxLayerImage(id, 'mid');
  const nearImg = getParallaxLayerImage(id, 'near');

  // Plane 1: Far Horizon (0.08x parallax — sub-pixel smooth!)
  drawSmoothPixelLayer(ctx, farImg, smoothScroll * 0.08, left, right, GROUND_Y - 12, alpha, 1);

  // Subtle atmospheric perspective mist veil separating Far (0.08x) from Midground (0.24x)
  if (alpha > 0.25) {
    ctx.save();
    ctx.globalAlpha = alpha * (id === 'neon' || id === 'volcanic' ? 0.14 : 0.24);
    ctx.fillStyle = getCachedLinearGradient(
      ctx,
      `mist|${skyHorCol}`,
      0,
      GROUND_Y - 108,
      0,
      GROUND_Y - 18,
      [
        [0, 'rgba(0,0,0,0)'],
        [0.6, skyHorCol],
        [1, 'rgba(0,0,0,0)'],
      ],
    );
    ctx.fillRect(left, GROUND_Y - 108, right - left, 90);
    ctx.restore();
  }

  // Clockwork Skyship bonus: giant slowly rotating brass sky-gears turning between Far and Mid!
  if (id === 'clockwork' && alpha > 0.2) {
    drawClockworkMidGears(ctx, smoothScroll, smoothElapsed, left, right, alpha);
  }

  // Plane 2: Midground Landmarks (0.24x parallax — arches/bridges/villages/viaducts)
  drawSmoothPixelLayer(ctx, midImg, smoothScroll * 0.24, left, right, GROUND_Y + 2, alpha, 1);

  // Plane 3: Near Trackside Foreground (0.52x parallax — bushes, fences, lanterns, cacti, crystals)
  drawSmoothPixelLayer(ctx, nearImg, smoothScroll * 0.52, left, right, GROUND_Y + 2, alpha, 1);
}

export function drawIllustratedBackdrop(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  nightFactor: number,
  winterTheme: boolean,
  christmasTheme: boolean,
  neonTheme: boolean,
): void {
  const left = view.cameraX - 64;
  const width = view.width + 128;
  const right = left + width;
  const top = -view.worldOffsetY - 48;
  const spanH = GROUND_Y - top;

  const smoothScroll = getSmoothWorldScroll(state);
  const smoothElapsed = getSmoothElapsed(state);

  const backdropId = resolveBackdropId(state, winterTheme, christmasTheme, neonTheme);
  const effectiveNight = christmasTheme || neonTheme ? 0 : Math.max(0, Math.min(1, nightFactor));
  const duskFactor = Math.sin(effectiveNight * Math.PI);

  // Track smooth cross-fade transitions between biomes/themes
  if (state.elapsed < lastObservedElapsed - 0.5) {
    activeBackdropId = backdropId;
    prevBackdropId = null;
    crossfadeStartElapsed = state.elapsed;
  }
  lastObservedElapsed = state.elapsed;

  if (activeBackdropId === null) {
    activeBackdropId = backdropId;
  } else if (activeBackdropId !== backdropId) {
    prevBackdropId = activeBackdropId;
    activeBackdropId = backdropId;
    crossfadeStartElapsed = state.elapsed;
  }

  let fadeT = 1;
  if (prevBackdropId !== null) {
    const fadeDuration = state.phase === 'title' ? 0.45 : BACKDROP_CROSSFADE_SECONDS;
    const dtFade = Math.max(0, state.elapsed - crossfadeStartElapsed);
    fadeT = Math.min(1, dtFade / fadeDuration);
    if (fadeT >= 1) prevBackdropId = null;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, spanH + 4);
  ctx.clip();

  // =========================================================================
  // PLANE 0: Dynamic Atmospheric Sky + Horizon Bounce Glow + Celestial + Clouds
  // =========================================================================
  const skyTopCol = effectiveNight > 0.04 ? mixHex(biome.skyTop, '#080C22', effectiveNight * 0.8) : biome.skyTop;
  const skyMidCol =
    duskFactor > 0.14
      ? mixHex(mixHex(biome.skyMid, '#D86A4C', duskFactor * 0.36), '#141E46', effectiveNight * 0.76)
      : effectiveNight > 0.04
        ? mixHex(biome.skyMid, '#141E46', effectiveNight * 0.76)
        : biome.skyMid;
  const skyHorCol =
    duskFactor > 0.14
      ? mixHex(mixHex(biome.skyHorizon, '#F8B064', duskFactor * 0.42), '#263668', effectiveNight * 0.7)
      : effectiveNight > 0.04
        ? mixHex(biome.skyHorizon, '#263668', effectiveNight * 0.7)
        : biome.skyHorizon;
  const skyBotCol = mixHex(skyHorCol, '#FFF4DC', effectiveNight > 0.45 ? 0.04 : 0.16);
  const qTop = Math.round(top);

  ctx.fillStyle = getCachedLinearGradient(
    ctx,
    `sky|${qTop}|${skyTopCol}|${skyMidCol}|${skyHorCol}|${skyBotCol}`,
    0,
    qTop,
    0,
    GROUND_Y,
    [
      [0, skyTopCol],
      [0.52, skyMidCol],
      [0.88, skyHorCol],
      [1, skyBotCol],
    ],
  );
  ctx.fillRect(left, top, width, spanH);

  // Soft natural horizon light glow
  if (backdropId !== 'atlantis' && backdropId !== 'starlight' && effectiveNight < 0.7) {
    const glowRgb =
      backdropId === 'neon'
        ? '255, 52, 152'
        : backdropId === 'volcanic'
          ? '255, 112, 42'
          : backdropId === 'canyon' || duskFactor > 0.25
            ? '255, 196, 112'
            : backdropId === 'astral'
              ? '184, 112, 255'
              : '255, 246, 212';
    ctx.fillStyle = getCachedLinearGradient(
      ctx,
      `hglow|${glowRgb}`,
      0,
      GROUND_Y - 118,
      0,
      GROUND_Y,
      [
        [0, `rgba(${glowRgb}, 0)`],
        [0.68, `rgba(${glowRgb}, 0.22)`],
        [1, `rgba(${glowRgb}, 0)`],
      ],
    );
    ctx.fillRect(left, GROUND_Y - 118, width, 118);
  }

  // Twinkling crisp pixel stars (Night, Starlight, Winter/Christmas, Neon, Astral)
  const starVis = Math.max(
    effectiveNight > 0.22 ? (effectiveNight - 0.22) / 0.78 : 0,
    backdropId === 'starlight' || backdropId === 'astral'
      ? 0.92
      : backdropId === 'neon'
        ? 0.78
        : christmasTheme || backdropId === 'winter'
          ? 0.62
          : biome.starAlpha * 0.75,
  );
  if (starVis > 0.06 && state.weather.fogDensity < 0.7) {
    drawTwinklingStars(ctx, state, smoothScroll, smoothElapsed, left, top, width, Math.min(134, spanH * 0.56), starVis);
  }

  // Biome upper-sky phenomena: Aurora Borealis, Astral Nebula, Atlantis Surface Caustics
  if (christmasTheme || winterTheme || backdropId === 'winter') {
    drawAuroraRibbons(ctx, state, left, top, width, GROUND_Y - 122, christmasTheme ? 1.0 : 0.76);
  } else if (backdropId === 'astral') {
    drawAstralNebulaBands(ctx, state, left, top, width, GROUND_Y - 98);
  } else if (backdropId === 'atlantis') {
    drawAtlantisCausticRays(ctx, state, left, top, width, spanH);
  }

  // Single crisp celestial body (positioned cleanly clear of top HUD/pills!)
  drawCelestialBody(ctx, biome, view, backdropId, top, effectiveNight);

  // Drifting 16-bit pixel cumulus clouds (0.03x parallax — silky sub-pixel glide!)
  if (
    backdropId !== 'atlantis' &&
    backdropId !== 'neon' &&
    backdropId !== 'astral' &&
    backdropId !== 'volcanic'
  ) {
    const cloudImg = getCloudsLayerImage();
    const cloudAlpha =
      backdropId === 'starlight'
        ? 0.22
        : effectiveNight > 0.45
          ? 0.34
          : backdropId === 'winter' || christmasTheme
            ? 0.48
            : 0.88;
    const cloudScroll = smoothScroll * 0.03 + smoothElapsed * 3.6;
    const cloudBottom = Math.max(top + 82, GROUND_Y - 118);
    drawSmoothPixelLayer(ctx, cloudImg, cloudScroll, left, right, cloudBottom, cloudAlpha, 0.82);
  }

  // Distant pixel bird flock in clear sunlit/dawn vistas
  if (
    (backdropId === 'highlands' || backdropId === 'dawn' || backdropId === 'canyon') &&
    effectiveNight < 0.35 &&
    state.weather.current !== 'storm' &&
    state.weather.current !== 'snow' &&
    state.weather.fogDensity < 0.45
  ) {
    drawDistantBirdFlock(ctx, smoothScroll, smoothElapsed, left, top, width, backdropId);
  }

  // =========================================================================
  // PLANES 1, 2 & 3: True 3-Speed Crisp 16-Bit Pixel-Art Parallax Layers!
  // =========================================================================
  const hasCurrentArt =
    getParallaxLayerImage(backdropId, 'far') !== null ||
    getParallaxLayerImage(backdropId, 'mid') !== null;

  if (hasCurrentArt) {
    if (prevBackdropId !== null && fadeT < 1) {
      const smooth = fadeT * fadeT * (3 - 2 * fadeT);
      drawBiomeLayerStack(ctx, smoothScroll, smoothElapsed, prevBackdropId, skyHorCol, left, right, 1 - smooth);
      drawBiomeLayerStack(ctx, smoothScroll, smoothElapsed, backdropId, skyHorCol, left, right, smooth);
    } else {
      drawBiomeLayerStack(ctx, smoothScroll, smoothElapsed, backdropId, skyHorCol, left, right, 1);
    }
  } else {
    drawFallbackRidges(ctx, smoothScroll, biome, left, right);
  }

  // Smooth Day/Night atmospheric wash feathered cleanly from upper sky down over the 16-bit layers
  if (!christmasTheme && !neonTheme && effectiveNight > 0.04) {
    const washTop = Math.round(Math.min(top, GROUND_Y - 190));
    const qNight = Math.round(effectiveNight * 50) / 50;
    ctx.fillStyle = getCachedLinearGradient(
      ctx,
      `wash|${washTop}|${qNight}`,
      0,
      washTop,
      0,
      GROUND_Y,
      [
        [0, 'rgba(8, 14, 38, 0)'],
        [0.45, `rgba(8, 14, 38, ${(qNight * 0.36).toFixed(3)})`],
        [1, `rgba(8, 14, 38, ${(qNight * 0.44).toFixed(3)})`],
      ],
    );
    ctx.fillRect(left, washTop, width, GROUND_Y - washTop);
  }

  // Subtle footing contrast scrim right above GROUND_Y so the hero, coins & hazards pop cleanly
  const fogBucket = state.weather.fogDensity > 0.25 ? Math.round(state.weather.fogDensity * 20) / 20 : 0;
  const hazeBot = neonTheme
    ? 'rgba(18, 6, 44, 0.36)'
    : fogBucket > 0
      ? `rgba(205, 224, 240, ${(0.18 + fogBucket * 0.22).toFixed(3)})`
      : 'rgba(8, 12, 26, 0.24)';
  ctx.fillStyle = getCachedLinearGradient(
    ctx,
    `haze|${hazeBot}`,
    0,
    GROUND_Y - 26,
    0,
    GROUND_Y,
    [
      [0, 'rgba(8, 12, 26, 0)'],
      [1, hazeBot],
    ],
  );
  ctx.fillRect(left, GROUND_Y - 26, width, 26);

  ctx.restore();
}

function drawTwinklingStars(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  smoothScroll: number,
  smoothElapsed: number,
  left: number,
  top: number,
  width: number,
  spanY: number,
  visibility: number,
): void {
  ctx.save();
  for (let i = 0; i < 32; i++) {
    const sx = left + ((((i * 73 + Math.floor(i * 19) - smoothScroll * 0.015) % width) + width) % width);
    const sy = top + 10 + ((i * 37 + (i % 5) * 11) % Math.max(24, Math.floor(spanY)));
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(smoothElapsed * (2.0 + (i % 4) * 0.85) + i * 2.1));
    const a = visibility * twinkle * (1 - state.weather.fogDensity * 0.65);
    if (a <= 0.08) continue;
    ctx.fillStyle =
      i % 6 === 0
        ? `rgba(176, 232, 255, ${a.toFixed(3)})`
        : i % 9 === 0
          ? `rgba(255, 234, 172, ${a.toFixed(3)})`
          : `rgba(255, 255, 255, ${a.toFixed(3)})`;
    const size = i % 7 === 0 ? 1.8 : 1.1;
    ctx.fillRect(sx, sy, size, size);
  }
  ctx.restore();
}

function drawAuroraRibbons(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  left: number,
  top: number,
  width: number,
  baseY: number,
  strength: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const step = 12;
  const startX = Math.floor(left / step) * step;
  const y0 = Math.max(top + 26, baseY - 18);
  const qStrength = Math.round(strength * 20) / 20;
  // Single cached unit-height vertical gradient reused across all columns (0 per-frame allocations!)
  const unitGrad = getCachedLinearGradient(
    ctx,
    `aurora|${qStrength}`,
    0,
    0,
    0,
    1,
    [
      [0, 'rgba(64, 242, 184, 0)'],
      [0.42, `rgba(64, 242, 184, ${(0.18 * qStrength).toFixed(3)})`],
      [0.75, `rgba(116, 168, 255, ${(0.13 * qStrength).toFixed(3)})`],
      [1, 'rgba(170, 92, 255, 0)'],
    ],
  );
  ctx.fillStyle = unitGrad;
  for (let x = startX; x < left + width + step; x += step) {
    const wave = Math.sin(state.elapsed * 1.1 + x * 0.018) * 10 + Math.cos(state.elapsed * 0.65 + x * 0.009) * 5;
    const h = 24 + Math.sin(state.elapsed * 1.5 + x * 0.024) * 9;
    const bandTop = y0 + wave - 10;
    const bandH = h + 10;
    ctx.save();
    ctx.translate(x, bandTop);
    ctx.scale(1, bandH);
    ctx.fillRect(0, 0, step + 1, 1);
    ctx.restore();
  }
  ctx.restore();
}

function drawAstralNebulaBands(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  left: number,
  top: number,
  width: number,
  baseY: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const y0 = Math.max(top + 28, baseY - 26);
  const qLeft = Math.round(left);
  const qWidth = Math.round(width);
  const qY0 = Math.round(y0);
  ctx.fillStyle = getCachedLinearGradient(
    ctx,
    `neb|${qLeft}|${qWidth}|${qY0}`,
    qLeft,
    qY0,
    qLeft + qWidth,
    qY0 + 52,
    [
      [0, 'rgba(180, 72, 255, 0.09)'],
      [0.35, 'rgba(92, 212, 255, 0.15)'],
      [0.7, 'rgba(255, 88, 196, 0.13)'],
      [1, 'rgba(180, 72, 255, 0.07)'],
    ],
  );
  ctx.beginPath();
  ctx.moveTo(left, y0 + 22);
  for (let x = left; x <= left + width + 24; x += 24) {
    ctx.lineTo(x, y0 + Math.sin(x * 0.014 + state.elapsed * 0.4) * 11);
  }
  for (let x = left + width + 24; x >= left; x -= 24) {
    ctx.lineTo(x, y0 + 34 + Math.cos(x * 0.012 - state.elapsed * 0.35) * 9);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAtlantisCausticRays(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  left: number,
  top: number,
  width: number,
  spanH: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const spacing = 84;
  const first = Math.floor(left / spacing) * spacing;
  for (let rx = first; rx < left + width + spacing; rx += spacing) {
    const idx = Math.round(rx / spacing);
    const sway = Math.sin(state.elapsed * 1.1 + idx * 1.3) * 10;
    const alpha = 0.05 + 0.03 * Math.sin(state.elapsed * 1.8 + idx * 0.9);
    const grad = ctx.createLinearGradient(rx + sway, top, rx + sway + 34, top + spanH);
    grad.addColorStop(0, `rgba(128, 255, 244, ${(alpha * 1.5).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(72, 232, 224, ${alpha.toFixed(3)})`);
    grad.addColorStop(1, 'rgba(72, 232, 224, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(rx + sway - 8, top);
    ctx.lineTo(rx + sway + 14, top);
    ctx.lineTo(rx + sway + 48, GROUND_Y);
    ctx.lineTo(rx + sway + 10, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCelestialBody(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  view: RenderViewport,
  id: BackdropId,
  top: number,
  effectiveNight: number,
): void {
  if (id === 'atlantis') return;
  // Positioned cleanly in the open mid-upper sky so it never collides with top HUD pills or HI score!
  const cx = view.cameraX + view.width * (view.mode === 'portrait' ? 0.78 : 0.72);
  const cy =
    id === 'canyon' || id === 'volcanic'
      ? Math.max(top + 66, GROUND_Y - 126)
      : id === 'neon'
        ? Math.max(top + 64, GROUND_Y - 134)
        : Math.max(top + 62, GROUND_Y - 146);

  ctx.save();
  if (id === 'neon') {
    const r = 24;
    const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.5);
    halo.addColorStop(0, 'rgba(255, 72, 168, 0.30)');
    halo.addColorStop(0.6, 'rgba(136, 42, 255, 0.12)');
    halo.addColorStop(1, 'rgba(136, 42, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    const sunG = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    sunG.addColorStop(0, '#FFF288');
    sunG.addColorStop(0.45, '#FF7848');
    sunG.addColorStop(1, '#FF2E97');
    ctx.fillStyle = sunG;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#14082E';
    for (let s = 0; s < 5; s++) {
      const sy = Math.round(cy + 2 + s * 4.5);
      ctx.fillRect(cx - r, sy, r * 2, 1 + Math.floor(s * 0.5));
    }
    ctx.restore();
  } else if (id === 'astral') {
    const r = 16;
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
    halo.addColorStop(0, 'rgba(216, 152, 255, 0.28)');
    halo.addColorStop(1, 'rgba(216, 152, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();

    const pGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    pGrad.addColorStop(0, '#FFE4B8');
    pGrad.addColorStop(0.55, '#B468F0');
    pGrad.addColorStop(1, '#3E1C72');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 226, 156, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.9, r * 0.4, -0.26, 0, Math.PI * 2);
    ctx.stroke();
  } else if (effectiveNight > 0.52 || id === 'starlight' || id === 'winter') {
    const r = 13;
    const moonHalo = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 2.8);
    moonHalo.addColorStop(0, 'rgba(220, 238, 255, 0.22)');
    moonHalo.addColorStop(1, 'rgba(220, 238, 255, 0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F2F7FF';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(148, 172, 212, 0.40)';
    ctx.beginPath();
    ctx.arc(cx - 3.5, cy - 2.5, 2.8, 0, Math.PI * 2);
    ctx.arc(cx + 3.5, cy + 3.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const r = id === 'canyon' || id === 'volcanic' ? 18 : 13;
    const warmCol = id === 'volcanic' ? '255, 128, 56' : id === 'canyon' ? '255, 206, 108' : '255, 246, 192';
    const sunHalo = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 3.8);
    sunHalo.addColorStop(0, `rgba(${warmCol}, 0.30)`);
    sunHalo.addColorStop(0.42, `rgba(${warmCol}, 0.10)`);
    sunHalo.addColorStop(1, `rgba(${warmCol}, 0)`);
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = biome.celestialColor;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 248, 0.72)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.18, cy - r * 0.18, r * 0.54, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawClockworkMidGears(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  smoothElapsed: number,
  left: number,
  right: number,
  alpha: number,
): void {
  const scroll = smoothScroll * 0.15;
  const span = 180;
  const first = Math.floor((left + scroll) / span) - 1;
  const last = Math.ceil((right + scroll) / span) + 1;
  ctx.save();
  ctx.globalAlpha = alpha * 0.72;
  for (let i = first; i <= last; i++) {
    const cx = i * span - scroll + 80;
    const cy = GROUND_Y - 82 - (Math.abs(i * 19) % 24);
    const r = 20 + (Math.abs(i * 7) % 10);
    const dir = i % 2 === 0 ? 1 : -1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(smoothElapsed * 0.45 * dir + i);
    const innerR = Math.round(r * 0.74);
    const tooth = Math.max(3, Math.round(r * 0.22));
    ctx.fillStyle = '#5E3B20';
    ctx.fillRect(-tooth, -r - 3, tooth * 2, (r + 3) * 2);
    ctx.fillRect(-r - 3, -tooth, (r + 3) * 2, tooth * 2);
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-tooth, -r - 2, tooth * 2, (r + 2) * 2);
    ctx.fillRect(-r - 2, -tooth, (r + 2) * 2, tooth * 2);
    ctx.restore();
    ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);
    ctx.fillStyle = '#C89242';
    ctx.fillRect(-innerR + 2, -innerR + 2, innerR * 2 - 4, 2);
    ctx.fillRect(-innerR + 2, innerR - 4, innerR * 2 - 4, 2);
    ctx.fillStyle = '#2A160C';
    const hr = Math.max(4, Math.round(r * 0.3));
    ctx.fillRect(-hr, -hr, hr * 2, hr * 2);
    ctx.restore();
  }
  ctx.restore();
}

function drawDistantBirdFlock(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  smoothElapsed: number,
  left: number,
  top: number,
  width: number,
  id: BackdropId,
): void {
  ctx.save();
  const span = width + 80;
  const flockBaseX =
    left + (((span - ((smoothElapsed * 15 + smoothScroll * 0.05) % span)) + span) % span) - 40;
  const flockBaseY = Math.max(top + 48, GROUND_Y - 122 + Math.sin(smoothElapsed * 0.55) * 8);
  ctx.fillStyle = id === 'canyon' || id === 'dawn' ? 'rgba(64, 28, 48, 0.5)' : 'rgba(28, 46, 74, 0.45)';
  for (let b = 0; b < 4; b++) {
    const bx = flockBaseX + b * 11 + (b % 2) * 3;
    const by = flockBaseY + Math.abs(b - 1.5) * 4.5 + Math.sin(smoothElapsed * 2.4 + b) * 2;
    const wingUp = Math.sin(smoothElapsed * 7.5 + b * 1.4) > 0;
    ctx.fillRect(bx, by, 1.2, 1.2);
    ctx.fillRect(bx - 2, wingUp ? by - 1 : by + 1, 2, 1);
    ctx.fillRect(bx + 1, wingUp ? by - 1 : by + 1, 2, 1);
  }
  ctx.restore();
}

function drawFallbackRidges(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  biome: BiomePalette,
  left: number,
  right: number,
): void {
  const farScroll = smoothScroll * 0.08;
  ctx.fillStyle = biome.farMountain;
  ctx.beginPath();
  ctx.moveTo(left, GROUND_Y);
  for (let x = left; x <= right + 24; x += 24) {
    const wx = x + farScroll;
    const h = 44 + Math.sin(wx * 0.012) * 22 + Math.cos(wx * 0.027) * 12;
    ctx.lineTo(x, GROUND_Y - h);
  }
  ctx.lineTo(right + 24, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  const nearScroll = smoothScroll * 0.24;
  ctx.fillStyle = biome.nearHill;
  ctx.beginPath();
  ctx.moveTo(left, GROUND_Y);
  for (let x = left; x <= right + 18; x += 18) {
    const wx = x + nearScroll;
    const h = 20 + Math.sin(wx * 0.022 + 1.4) * 11 + Math.cos(wx * 0.048) * 5;
    ctx.lineTo(x, GROUND_Y - h);
  }
  ctx.lineTo(right + 18, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}
