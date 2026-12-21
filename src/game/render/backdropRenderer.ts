import { getBackdropImage, resolveBackdropId, type BackdropId } from '../artAssets';
import { BACKDROP_CROSSFADE_SECONDS, GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';

// Smooth 2.4s cross-fade tracker between HD-2D painted WebP backdrops
let activeBackdropId: BackdropId | null = null;
let prevBackdropId: BackdropId | null = null;
let crossfadeStartElapsed = 0;
let lastObservedElapsed = 0;

function drawTiledBackdropImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  state: GameState,
  left: number,
  top: number,
  width: number,
  spanH: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const aspect =
    img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 16 / 9;
  const drawH = Math.max(spanH, 246);
  const drawW = drawH * aspect;
  const drawY = GROUND_Y - drawH + 2;
  const scrollX = state.worldScroll * 0.14;
  const firstTile = Math.floor((left + scrollX) / drawW) - 1;
  const lastTile = Math.ceil((left + width + scrollX) / drawW) + 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.beginPath();
  ctx.rect(left, top, width, spanH + 4);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let t = firstTile; t <= lastTile; t++) {
    const x = t * drawW - scrollX;
    const mirrored = ((t % 2) + 2) % 2 === 1;
    if (mirrored) {
      ctx.save();
      ctx.translate(x + drawW, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, drawW + 1.5, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(img, x, drawY, drawW + 1.5, drawH);
    }
  }
  ctx.restore();
}

/**
 * Renders the HD-2D painted WebP world backdrop cleanly at high-DPI with:
 * - Seamless mirrored parallax scrolling & generous dynamic-camera overscan
 * - Smooth 2.4s cross-fades across biome & theme transitions (no harsh cuts)
 * - Smooth day/night atmospheric tinting + crisp twinkling night stars
 * - Subtle distant pixel silhouette sky-birds gliding in clear daytime vistas
 * - Calibrated horizon scrim so 16-bit foreground sprites & hazards stay razor-sharp
 */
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
  const top = -view.worldOffsetY - 48;
  const spanH = GROUND_Y - top;

  // 1. Multi-stop sky gradient (fallback & upper sky extension on ultra-tall portrait screens)
  const skyGrad = ctx.createLinearGradient(0, top, 0, GROUND_Y);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.55, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(left, top, width, spanH);

  // 2. Track smooth cross-fade state across biomes & themes
  const backdropId = resolveBackdropId(state, winterTheme, christmasTheme, neonTheme);
  // Reset tracker cleanly if a brand-new run restarted elapsed clock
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
    if (fadeT >= 1) {
      prevBackdropId = null;
    }
  }

  const curImg = getBackdropImage(backdropId);
  const prevImg = prevBackdropId ? getBackdropImage(prevBackdropId) : null;

  if (curImg) {
    if (prevImg && fadeT < 1) {
      // Smooth cross-dissolve from previous biome art into new biome art
      drawTiledBackdropImage(ctx, prevImg, state, left, top, width, spanH, 1);
      // Smoothstep easing for cinematic fade
      const smooth = fadeT * fadeT * (3 - 2 * fadeT);
      drawTiledBackdropImage(ctx, curImg, state, left, top, width, spanH, smooth);
    } else {
      drawTiledBackdropImage(ctx, curImg, state, left, top, width, spanH, 1);
    }
  } else {
    drawFallbackParallaxRidges(ctx, state, biome, view, top, spanH);
  }

  // 3. Smooth Day/Night atmospheric color wash (skip for permanently vivid Christmas & Neon themes)
  if (!christmasTheme && !neonTheme && nightFactor > 0.03) {
    const dusk = Math.sin(nightFactor * Math.PI);
    if (dusk > 0.1) {
      ctx.fillStyle = `rgba(255, 118, 64, ${(dusk * 0.14).toFixed(3)})`;
      ctx.fillRect(left, top, width, spanH);
    }
    ctx.fillStyle = `rgba(8, 12, 36, ${(nightFactor * 0.44).toFixed(3)})`;
    ctx.fillRect(left, top, width, spanH);
  }

  // 4. Crisp twinkling pixel stars during Night or Starlight/Astral biomes
  const starVisibility = Math.max(
    nightFactor > 0.25 ? (nightFactor - 0.25) / 0.75 : 0,
    biome.celestialType === 'moon' || state.zoneIndex === 9 ? 0.65 : 0,
  );
  if (starVisibility > 0.08 && state.weather.fogDensity < 0.65) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const starSpanY = Math.min(132, spanH * 0.56);
    for (let i = 0; i < 24; i++) {
      const sx =
        left +
        ((((i * 79 + Math.floor(i * 17) - state.worldScroll * 0.03) % width) + width) % width);
      const sy = top + 12 + ((i * 43) % Math.max(24, Math.floor(starSpanY)));
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.elapsed * (2.2 + (i % 4) * 0.9) + i * 2.1));
      const a = starVisibility * twinkle * (1 - state.weather.fogDensity * 0.7);
      if (a <= 0.08) continue;
      ctx.fillStyle =
        i % 5 === 0
          ? `rgba(180, 232, 255, ${a.toFixed(3)})`
          : i % 7 === 0
            ? `rgba(255, 236, 176, ${a.toFixed(3)})`
            : `rgba(255, 255, 255, ${a.toFixed(3)})`;
      const size = i % 6 === 0 ? 2 : 1;
      ctx.fillRect(Math.round(sx), Math.round(sy), size, size);
    }
    ctx.restore();
  }

  // 5. Distant pixel silhouette flock of sky birds on clear sunlit/dawn horizons (Alto's Odyssey touch!)
  const birdsAllowed =
    (biome.celestialType === 'sun' || biome.celestialType === 'dawn') &&
    nightFactor < 0.35 &&
    !neonTheme &&
    !winterTheme &&
    !christmasTheme &&
    state.weather.current !== 'storm' &&
    state.weather.current !== 'snow' &&
    state.weather.fogDensity < 0.45;
  if (birdsAllowed) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const birdSpan = width + 80;
    const flockBaseX =
      left + (((birdSpan - ((state.elapsed * 16 + state.worldScroll * 0.06) % birdSpan)) + birdSpan) % birdSpan) - 40;
    const flockBaseY = Math.max(top + 28, GROUND_Y - 128 + Math.sin(state.elapsed * 0.55) * 9);
    ctx.fillStyle = biome.celestialType === 'dawn' ? 'rgba(64, 28, 48, 0.55)' : 'rgba(28, 46, 74, 0.48)';
    for (let b = 0; b < 4; b++) {
      const bx = Math.round(flockBaseX + b * 11 + (b % 2) * 3);
      const by = Math.round(flockBaseY + Math.abs(b - 1.5) * 4.5 + Math.sin(state.elapsed * 2.4 + b) * 2);
      const wingUp = Math.sin(state.elapsed * 7.5 + b * 1.4) > 0;
      // Crisp 5px pixel bird silhouette
      ctx.fillRect(bx, by, 1, 1);
      ctx.fillRect(bx - 2, wingUp ? by - 1 : by + 1, 2, 1);
      ctx.fillRect(bx + 1, wingUp ? by - 1 : by + 1, 2, 1);
    }
    ctx.restore();
  }

  // 6. Subtle horizon contrast scrim right above GROUND_Y so pixel sprites & hazards stay razor-sharp
  const hazeGrad = ctx.createLinearGradient(0, GROUND_Y - 56, 0, GROUND_Y);
  hazeGrad.addColorStop(0, 'rgba(8, 12, 28, 0)');
  hazeGrad.addColorStop(
    1,
    neonTheme
      ? 'rgba(20, 8, 48, 0.48)'
      : state.weather.fogDensity > 0.25
        ? `rgba(205, 224, 240, ${(0.22 + state.weather.fogDensity * 0.25).toFixed(3)})`
        : 'rgba(8, 12, 28, 0.34)',
  );
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(left, GROUND_Y - 56, width, 56);

  // Subtle Neon horizon pulse line
  if (neonTheme) {
    const pulse = 0.08 + 0.06 * Math.sin(state.elapsed * 3.2);
    ctx.fillStyle = `rgba(0, 245, 255, ${pulse.toFixed(3)})`;
    ctx.fillRect(left, GROUND_Y - 10, width, 10);
  }
}

function drawFallbackParallaxRidges(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  top: number,
  spanH: number,
): void {
  const left = view.cameraX - 64;
  const width = view.width + 128;

  const cx = view.cameraX + view.width * 0.76;
  const cy = top + Math.min(72, spanH * 0.28);
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 40);
  halo.addColorStop(0, biome.celestialColor);
  halo.addColorStop(0.35, hexToRgba(biome.celestialColor, 0.3));
  halo.addColorStop(1, hexToRgba(biome.celestialColor, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 40, 0, Math.PI * 2);
  ctx.fill();

  const farScroll = state.worldScroll * 0.12;
  ctx.fillStyle = biome.farMountain;
  ctx.beginPath();
  ctx.moveTo(left, GROUND_Y);
  for (let x = left; x <= left + width + 24; x += 24) {
    const wx = x + farScroll;
    const h = 44 + Math.sin(wx * 0.012) * 22 + Math.cos(wx * 0.027) * 12;
    ctx.lineTo(x, GROUND_Y - h);
  }
  ctx.lineTo(left + width + 24, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  const nearScroll = state.worldScroll * 0.28;
  ctx.fillStyle = biome.nearHill;
  ctx.beginPath();
  ctx.moveTo(left, GROUND_Y);
  for (let x = left; x <= left + width + 18; x += 18) {
    const wx = x + nearScroll;
    const h = 20 + Math.sin(wx * 0.022 + 1.4) * 11 + Math.cos(wx * 0.048) * 5;
    ctx.lineTo(x, GROUND_Y - h);
  }
  ctx.lineTo(left + width + 18, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha.toFixed(3)})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}
