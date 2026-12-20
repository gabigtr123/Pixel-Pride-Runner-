import { getBackdropImage, resolveBackdropId } from '../artAssets';
import { GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';

/**
 * Renders the HD-2D painted WebP world backdrop cleanly at high-DPI with seamless mirrored
 * parallax scrolling, smooth day/night atmospheric tinting, and a subtle horizon scrim so
 * crisp 16-bit foreground sprites and hazards pop cleanly — with zero artificial sky ovals
 * or spiky horizon artifacts.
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

  // 1. Multi-stop sky gradient (fallback & upper sky extension on ultra-tall portrait screens)
  const skyGrad = ctx.createLinearGradient(0, top, 0, GROUND_Y);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.55, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(left, top, width, spanH);

  // 2. Seamless HD-2D WebP art backdrop (smoothly filtered for rich painted depth)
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

  // 4. Subtle horizon contrast scrim right above GROUND_Y so pixel sprites & hazards stay razor-sharp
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
  const left = view.cameraX - 16;
  const width = view.width + 32;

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
