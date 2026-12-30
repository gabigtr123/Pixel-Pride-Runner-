import { GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';
import type { BiomeTransitionFrame } from './biomeTransition';
import { hexToRgba } from './colorUtils';

/**
 * Pixel Stride v8.1 "Worldcraft" — Clean Natural Lighting & Atmospheric Pass.
 *
 * Deliberately eliminates floating circular light blotches around the hero/pickups and
 * harsh polygonal sunbeam bars. Uses physically grounded light cues instead:
 * - Soft edge-less upper-sky solar warmth during clear sunny/dawn skies
 * - Crisp wet-ground specular lip reflections during Rain/Storm
 * - Subtle 1px twinkling pixel glints on rare pickups & star coins (zero fuzzy circles!)
 * - Clean lightning flash & whisper-light screen-edge status indicators
 */

let cachedLightCtx: CanvasRenderingContext2D | null = null;
let cachedWarmKey = '';
let cachedWarmWash: CanvasGradient | null = null;
let cachedShaftKey = '';
let cachedShaftGrad: CanvasGradient | null = null;
let cachedNightKey = '';
let cachedNightWash: CanvasGradient | null = null;
let cachedReflColor = '';
let cachedReflGrad: CanvasGradient | null = null;
let cachedTopEdgeNormal: CanvasGradient | null = null;
let cachedTopEdgeNeon: CanvasGradient | null = null;
let cachedBottomEdgeNormal: CanvasGradient | null = null;
let cachedTopFrost: CanvasGradient | null = null;
let cachedBottomHeat: CanvasGradient | null = null;

function ensureLightingCache(ctx: CanvasRenderingContext2D): void {
  if (cachedLightCtx === ctx) return;
  cachedLightCtx = ctx;
  cachedWarmKey = '';
  cachedWarmWash = null;
  cachedShaftKey = '';
  cachedShaftGrad = null;
  cachedNightKey = '';
  cachedNightWash = null;
  cachedReflColor = '';
  cachedReflGrad = null;

  const normalGrad = ctx.createLinearGradient(0, 0, 0, 26);
  normalGrad.addColorStop(0, 'rgba(6, 10, 26, 0.16)');
  normalGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  cachedTopEdgeNormal = normalGrad;

  const bottomGrad = ctx.createLinearGradient(0, 0, 0, 22);
  bottomGrad.addColorStop(0, 'rgba(6, 12, 30, 0)');
  bottomGrad.addColorStop(1, 'rgba(8, 14, 34, 0.18)');
  cachedBottomEdgeNormal = bottomGrad;

  const neonGrad = ctx.createLinearGradient(0, 0, 0, 26);
  neonGrad.addColorStop(0, 'rgba(12, 4, 32, 0.24)');
  neonGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  cachedTopEdgeNeon = neonGrad;

  const frostGrad = ctx.createLinearGradient(0, 0, 0, 18);
  frostGrad.addColorStop(0, 'rgba(200, 240, 255, 1)');
  frostGrad.addColorStop(1, 'rgba(200, 240, 255, 0)');
  cachedTopFrost = frostGrad;

  const heatGrad = ctx.createLinearGradient(0, 0, 0, 28);
  heatGrad.addColorStop(0, 'rgba(255, 112, 36, 0)');
  heatGrad.addColorStop(1, 'rgba(255, 104, 32, 1)');
  cachedBottomHeat = heatGrad;
}

export function drawSunbeamsAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  nightFactor: number,
  transition?: BiomeTransitionFrame,
): void {
  ensureLightingCache(ctx);
  const top = Math.round(-view.worldOffsetY - 48);
  const vw = Math.round(view.width);
  const w = state.weather;

  // Split-tone cool-indigo upper atmospheric depth on night/dusk/neon skies so warm lights pop
  if (nightFactor > 0.22) {
    const nightKey = `${vw}|${top}`;
    if (cachedNightKey !== nightKey || !cachedNightWash) {
      cachedNightKey = nightKey;
      const ng = ctx.createLinearGradient(0, top, 0, GROUND_Y);
      ng.addColorStop(0, 'rgba(18, 28, 72, 0.14)');
      ng.addColorStop(0.62, 'rgba(14, 24, 58, 0.05)');
      ng.addColorStop(1, 'rgba(10, 18, 42, 0)');
      cachedNightWash = ng;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, (nightFactor - 0.22) * 1.15);
    ctx.translate(view.cameraX, 0);
    ctx.fillStyle = cachedNightWash;
    ctx.fillRect(-64, top, view.width + 128, GROUND_Y - top);
    ctx.restore();
  }

  const isSunBiome = (c: BiomePalette['celestialType']) => c === 'sun' || c === 'dawn';
  let biomeSunWeight = isSunBiome(biome.celestialType) ? 1 : 0;
  if (transition && transition.isTransitioning) {
    const fromW = isSunBiome(transition.fromPalette.celestialType) ? 1 : 0;
    const toW = isSunBiome(transition.toPalette.celestialType) ? 1 : 0;
    biomeSunWeight = fromW * (1 - transition.skyT) + toW * transition.skyT;
  }
  if (biomeSunWeight <= 0.02) return;
  const sunStrength =
    biomeSunWeight *
    Math.max(
      0,
      (1 - nightFactor * 0.9) *
        (1 - w.fogDensity * 0.85) *
        (1 - w.wetness * 0.75) *
        (1 - w.snowAccumulation * 0.85),
    );
  if (sunStrength <= 0.04) return;

  const warmKey = `${biome.celestialColor}|${vw}|${top}`;
  if (cachedWarmKey !== warmKey || !cachedWarmWash) {
    cachedWarmKey = warmKey;
    const grad = ctx.createLinearGradient(vw, top, vw * 0.2, GROUND_Y);
    grad.addColorStop(0, hexToRgba(biome.celestialColor, 0.11));
    grad.addColorStop(0.52, hexToRgba(biome.celestialColor, 0.036));
    grad.addColorStop(1, hexToRgba(biome.celestialColor, 0));
    cachedWarmWash = grad;
  }

  // Soft Gaussian-feathered vertical gradient shared by drifting HD-2D volumetric sun shafts
  const shaftKey = `${biome.celestialColor}|${top}`;
  if (cachedShaftKey !== shaftKey || !cachedShaftGrad) {
    cachedShaftKey = shaftKey;
    const sg = ctx.createLinearGradient(0, top, 0, GROUND_Y);
    sg.addColorStop(0, hexToRgba(biome.celestialColor, 0.085));
    sg.addColorStop(0.45, hexToRgba(biome.celestialColor, 0.038));
    sg.addColorStop(1, hexToRgba(biome.celestialColor, 0));
    cachedShaftGrad = sg;
  }

  // Soft edge-less warm sunlight wash + 3 ultra-soft drifting volumetric sun shafts
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = sunStrength;
  ctx.translate(view.cameraX, 0);
  ctx.fillStyle = cachedWarmWash;
  ctx.fillRect(-64, top, view.width + 128, GROUND_Y - top);

  // Overlapping feathered diagonal light curtains (softened via layered translucent widths, zero hard edges)
  const beamSpan = GROUND_Y - top;
  const drift = Math.sin(state.elapsed * 0.35) * 14;
  ctx.fillStyle = cachedShaftGrad;
  for (let i = 0; i < 3; i++) {
    const baseX = view.width * (0.48 + i * 0.21) + drift * (0.6 + i * 0.25);
    const beamW = 34 + i * 14;
    const skewX = -beamSpan * 0.34;
    const pulse = 0.72 + 0.28 * Math.sin(state.elapsed * (0.55 + i * 0.19) + i * 2.1);

    // Outer soft penumbra + inner warm core
    for (let layer = 0; layer < 2; layer++) {
      const halfW = layer === 0 ? beamW : beamW * 0.45;
      ctx.globalAlpha = sunStrength * pulse * (layer === 0 ? 0.42 : 0.55);
      ctx.beginPath();
      ctx.moveTo(baseX - halfW, top);
      ctx.lineTo(baseX + halfW, top);
      ctx.lineTo(baseX + skewX + halfW * 1.35, GROUND_Y);
      ctx.lineTo(baseX + skewX - halfW * 1.35, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawWetGroundReflections(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
): void {
  const wetness = state.weather.wetness;
  if (wetness <= 0.12) return;

  ensureLightingCache(ctx);
  if (cachedReflColor !== biome.skyHorizon || !cachedReflGrad) {
    cachedReflColor = biome.skyHorizon;
    const grad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 9);
    grad.addColorStop(0, hexToRgba(biome.skyHorizon, 0.3));
    grad.addColorStop(0.55, hexToRgba(biome.skyHorizon, 0.1));
    grad.addColorStop(1, hexToRgba(biome.skyHorizon, 0));
    cachedReflGrad = grad;
  }

  const left = view.cameraX - 64;
  const width = view.width + 128;

  // Wet specular sky sheen along the top lip of the ground + shimmering specular water glints
  ctx.save();
  ctx.globalAlpha = wetness;
  ctx.fillStyle = cachedReflGrad;
  ctx.fillRect(left, GROUND_Y, width, 9);

  // Subtle world-locked shimmering specular caustic ticks along wet ground surface
  const step = 28;
  const startX = Math.floor(left / step) * step;
  const endX = left + width;
  ctx.fillStyle = hexToRgba(biome.celestialColor, 0.34);
  for (let gx = startX; gx < endX; gx += step) {
    const wave = Math.sin(gx * 0.13 + state.elapsed * 4.4) * Math.cos(gx * 0.07 - state.elapsed * 2.6);
    if (wave <= 0.25) continue;
    const shimmerAlpha = wetness * Math.min(1, (wave - 0.25) * 1.15) * 0.65;
    ctx.globalAlpha = shimmerAlpha;
    const len = 5 + Math.floor(wave * 7);
    ctx.fillRect(Math.round(gx), GROUND_Y + 1, len, 1);
  }
  ctx.restore();
}

/**
 * Draws crisp pixel-art sparkles on rare pickups & subtle fog-visibility beacon ticks.
 * Zero floating radial circles stamped behind or around the hero!
 */
export function drawUnderSpriteGlows(ctx: CanvasRenderingContext2D, state: GameState): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Crisp 1px twinkling star-glints on rare powerups & star coins (keeps 16-bit art razor-sharp)
  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    if (pk.collected || pk.kind === 'coin') continue;
    const phase = (state.elapsed * 4.5 + pk.id * 0.7) % 1;
    if (phase > 0.45) continue;
    const cx = Math.round(pk.x + pk.width * 0.5);
    const cy = Math.round(pk.y + pk.height * 0.5 + Math.sin(pk.bobOffset) * 2.5);
    const offset = phase < 0.22 ? -6 : 6;
    ctx.fillStyle =
      pk.kind === 'shield' ? '#98F4FF' : pk.kind === 'heart' ? '#FF92B0' : '#FFF4A8';
    ctx.fillRect(cx + offset - 1, cy - 6, 3, 1);
    ctx.fillRect(cx + offset, cy - 7, 1, 3);
  }

  ctx.restore();
}

export function drawLightningFlashOverlay(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  const flash = state.weather.lightningFlash;
  if (flash > 0.02) {
    ctx.fillStyle = `rgba(232, 246, 255, ${(flash * 0.34).toFixed(3)})`;
    ctx.fillRect(view.cameraX - 64, -view.worldOffsetY - 48, view.width + 128, view.height + 96);
  }
}

export function drawScreenPostEffects(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  neonTheme: boolean,
): void {
  const w = state.weather;
  ensureLightingCache(ctx);

  // Subtle top/bottom linear atmospheric framing (no dark circular ring vignette)
  ctx.fillStyle = (neonTheme ? cachedTopEdgeNeon : cachedTopEdgeNormal)!;
  ctx.fillRect(0, 0, view.width, 26);

  if (cachedBottomEdgeNormal && w.heatShimmer <= 0.2) {
    ctx.save();
    ctx.translate(0, view.height - 22);
    ctx.fillStyle = cachedBottomEdgeNormal;
    ctx.fillRect(0, 0, view.width, 22);
    ctx.restore();
  }

  // Subtle frosty edge trim during snowstorms (linear top/bottom mist, not a circle)
  if (w.snowAccumulation > 0.25 && cachedTopFrost) {
    ctx.save();
    ctx.globalAlpha = w.snowAccumulation * 0.14;
    ctx.fillStyle = cachedTopFrost;
    ctx.fillRect(0, 0, view.width, 18);
    ctx.restore();
  }

  // Warm heat-haze rim along bottom edge in Heat regime
  if (w.heatShimmer > 0.2 && cachedBottomHeat) {
    ctx.save();
    ctx.translate(0, view.height - 28);
    ctx.globalAlpha = w.heatShimmer * 0.16;
    ctx.fillStyle = cachedBottomHeat;
    ctx.fillRect(0, 0, view.width, 28);
    ctx.restore();
  }

  // Crisp Neon accent hairlines
  if (neonTheme) {
    ctx.fillStyle = 'rgba(0, 245, 255, 0.28)';
    ctx.fillRect(0, 0, view.width, 2);
    ctx.fillStyle = 'rgba(255, 46, 151, 0.28)';
    ctx.fillRect(0, view.height - 2, view.width, 2);
  }

  // Slow-Mo cyan rim
  if (state.phase === 'playing' && state.player.slowMoTimer > 0 && !state.player.koActive) {
    ctx.fillStyle = 'rgba(104, 224, 255, 0.24)';
    ctx.fillRect(0, 0, view.width, 3);
    ctx.fillRect(0, view.height - 3, view.width, 3);
  }

  // Low-HP crimson heartbeat edge pulse
  if (state.phase === 'playing' && state.player.hp === 1 && !state.player.koActive) {
    const pulse = 0.14 + 0.1 * Math.sin(state.elapsed * 7.5);
    ctx.fillStyle = `rgba(244, 52, 82, ${pulse.toFixed(3)})`;
    ctx.fillRect(0, 0, view.width, 3);
    ctx.fillRect(0, view.height - 3, view.width, 3);
    ctx.fillRect(0, 0, 3, view.height);
    ctx.fillRect(view.width - 3, 0, 3, view.height);
  }
}
