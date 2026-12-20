import { getBackdropImage, resolveBackdropId } from '../artAssets';
import { GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';

/**
 * Renders the high-DPI illustrated sky, HD-2D WebP art backdrop, atmospheric parallax hills,
 * drifting volumetric clouds, and dynamic wind-swaying midground foliage.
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
  const left = view.cameraX - 12;
  const width = view.width + 24;
  const top = -view.worldOffsetY - 12;
  const spanH = GROUND_Y - top;

  // 1. Rich multi-stop sky gradient (fallback & upper sky extension)
  const skyGrad = ctx.createLinearGradient(0, top, 0, GROUND_Y);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.55, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(left, top, width, spanH);

  // 2. Seamless HD-2D WebP art backdrop (smoothly filtered for rich painted look)
  const backdropId = resolveBackdropId(state, winterTheme, christmasTheme, neonTheme);
  const img = getBackdropImage(backdropId);
  if (img) {
    const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 16 / 9;
    const drawH = Math.max(spanH, 236);
    const drawW = drawH * aspect;
    const drawY = GROUND_Y - drawH;
    const scrollX = state.worldScroll * 0.14;
    const firstTile = Math.floor((left + scrollX) / drawW) - 1;
    const lastTile = Math.ceil((left + width + scrollX) / drawW) + 1;

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, width, spanH);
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
  } else {
    // Rich painted fallback silhouette ridges when WebP hasn't loaded yet
    drawFallbackParallaxRidges(ctx, state, biome, view, top, spanH);
  }

  // 3. Soft drifting volumetric cloud wisps
  const windDrift = state.weather.windVx * 0.12;
  ctx.save();
  const cloudAlpha = Math.max(0.14, 0.24 + state.weather.wetness * 0.22 + state.weather.fogDensity * 0.18);
  for (let i = 0; i < 6; i++) {
    const span = width + 180;
    const speed = 10 + (i % 3) * 6 + Math.abs(windDrift);
    const cx = left - 90 + ((((i * 117 - state.elapsed * speed) % span) + span) % span);
    const cy = top + 28 + (i % 3) * 26;
    const rw = 52 + (i % 3) * 24;
    const rh = 14 + (i % 2) * 7;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    grad.addColorStop(0, hexToRgba(biome.cloudMain, cloudAlpha));
    grad.addColorStop(0.65, hexToRgba(biome.cloudShadow, cloudAlpha * 0.55));
    grad.addColorStop(1, hexToRgba(biome.cloudShadow, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 4. Smooth Day/Night atmospheric color wash (skip for permanently vivid Christmas & Neon themes)
  if (!christmasTheme && !neonTheme && nightFactor > 0.03) {
    const dusk = Math.sin(nightFactor * Math.PI); // peaks at sunset/dawn (0.5)
    if (dusk > 0.1) {
      ctx.fillStyle = `rgba(255, 118, 64, ${(dusk * 0.16).toFixed(3)})`;
      ctx.fillRect(left, top, width, spanH);
    }
    ctx.fillStyle = `rgba(8, 12, 36, ${(nightFactor * 0.46).toFixed(3)})`;
    ctx.fillRect(left, top, width, spanH);
  }

  // 5. Atmospheric horizon depth haze so foreground illustrated characters pop cleanly
  const hazeGrad = ctx.createLinearGradient(0, GROUND_Y - 68, 0, GROUND_Y);
  hazeGrad.addColorStop(0, 'rgba(10, 14, 30, 0)');
  hazeGrad.addColorStop(
    1,
    neonTheme
      ? 'rgba(20, 8, 48, 0.52)'
      : state.weather.fogDensity > 0.25
        ? `rgba(205, 224, 240, ${(0.25 + state.weather.fogDensity * 0.28).toFixed(3)})`
        : 'rgba(10, 14, 32, 0.36)',
  );
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(left, GROUND_Y - 68, width, 68);

  // 6. Animated wind-swaying midground foliage silhouettes right behind the track
  drawSwayingHorizonFoliage(ctx, state, biome, view, neonTheme);
}

/**
 * Draws fast-scrolling blurred/dark foreground silhouettes at the bottom edge for cinematic depth.
 */
export function drawForegroundSilhouettes(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
): void {
  const left = view.cameraX - 24;
  const right = view.cameraX + view.width + 24;
  const scroll = state.worldScroll * 1.48;
  const sway = Math.sin(state.elapsed * 3.4) * (2.5 + Math.abs(state.weather.windVx) * 0.08) + state.weather.windVx * 0.06;
  const spacing = 110;
  const firstIdx = Math.floor((left + scroll) / spacing) - 1;
  const lastIdx = Math.ceil((right + scroll) / spacing) + 1;

  ctx.save();
  ctx.fillStyle = hexToRgba(biome.dirtDark, 0.55);
  for (let idx = firstIdx; idx <= lastIdx; idx++) {
    const x = idx * spacing - scroll;
    const h = 14 + (Math.abs(idx * 37) % 14);
    const yBase = view.height - view.worldOffsetY + 4;
    ctx.beginPath();
    ctx.moveTo(x - 16, yBase);
    ctx.quadraticCurveTo(x - 4 + sway * 0.6, yBase - h, x + 2 + sway, yBase - h - 4);
    ctx.quadraticCurveTo(x + 12 + sway * 0.5, yBase - h * 0.6, x + 18, yBase);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFallbackParallaxRidges(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  top: number,
  spanH: number,
): void {
  const left = view.cameraX - 16;
  const width = view.width + 32;

  // Celestial orb with soft halo
  const cx = view.cameraX + view.width * 0.76;
  const cy = top + Math.min(72, spanH * 0.28);
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
  halo.addColorStop(0, biome.celestialColor);
  halo.addColorStop(0.35, hexToRgba(biome.celestialColor, 0.35));
  halo.addColorStop(1, hexToRgba(biome.celestialColor, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fill();

  // Far mountain curve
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

  // Near rolling hill curve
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

function drawSwayingHorizonFoliage(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  neonTheme: boolean,
): void {
  const left = view.cameraX - 16;
  const right = view.cameraX + view.width + 16;
  const scroll = state.worldScroll * 0.55;
  const spacing = 32;
  const first = Math.floor((left + scroll) / spacing) - 1;
  const last = Math.ceil((right + scroll) / spacing) + 1;
  const windBend = state.weather.windVx * 0.08;

  ctx.save();
  ctx.fillStyle = neonTheme ? 'rgba(0, 245, 255, 0.22)' : hexToRgba(biome.nearHill, 0.65);
  for (let i = first; i <= last; i++) {
    const x = i * spacing - scroll;
    const h = 7 + (Math.abs(i * 19) % 10);
    const sway = Math.sin(state.elapsed * 4.2 + i * 0.9) * 2.2 + windBend;
    ctx.beginPath();
    ctx.moveTo(x - 4, GROUND_Y);
    ctx.quadraticCurveTo(x + sway * 0.5, GROUND_Y - h * 0.7, x + sway, GROUND_Y - h);
    ctx.quadraticCurveTo(x + 3 + sway * 0.4, GROUND_Y - h * 0.5, x + 5, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha.toFixed(3)})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}
