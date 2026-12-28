import { GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';
import { hexToRgba } from './backdropRenderer';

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
import type { BiomeTransitionFrame } from './biomeTransition';

export function drawSunbeamsAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  nightFactor: number,
  transition?: BiomeTransitionFrame,
): void {
  const isSunBiome = (c: BiomePalette['celestialType']) => c === 'sun' || c === 'dawn';
  let biomeSunWeight = isSunBiome(biome.celestialType) ? 1 : 0;
  if (transition && transition.isTransitioning) {
    const fromW = isSunBiome(transition.fromPalette.celestialType) ? 1 : 0;
    const toW = isSunBiome(transition.toPalette.celestialType) ? 1 : 0;
    biomeSunWeight = fromW * (1 - transition.skyT) + toW * transition.skyT;
  }
  if (biomeSunWeight <= 0.02) return;
  const w = state.weather;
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

  // Soft edge-less warm sunlight wash from upper-right sky (no harsh diagonal polygons)
  const left = view.cameraX - 64;
  const top = -view.worldOffsetY - 48;
  const width = view.width + 128;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const warmWash = ctx.createLinearGradient(
    view.cameraX + view.width,
    top,
    view.cameraX + view.width * 0.25,
    GROUND_Y,
  );
  warmWash.addColorStop(0, hexToRgba(biome.celestialColor, 0.08 * sunStrength));
  warmWash.addColorStop(0.55, hexToRgba(biome.celestialColor, 0.025 * sunStrength));
  warmWash.addColorStop(1, hexToRgba(biome.celestialColor, 0));
  ctx.fillStyle = warmWash;
  ctx.fillRect(left, top, width, GROUND_Y - top);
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

  const left = view.cameraX - 64;
  const width = view.width + 128;

  // Subtle wet specular sheen strictly along the top lip of the ground (no floating cyan oval!)
  ctx.save();
  const reflGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 7);
  reflGrad.addColorStop(0, hexToRgba(biome.skyHorizon, 0.24 * wetness));
  reflGrad.addColorStop(1, hexToRgba(biome.skyHorizon, 0));
  ctx.fillStyle = reflGrad;
  ctx.fillRect(left, GROUND_Y, width, 7);
  ctx.restore();
}

/**
 * Draws crisp pixel-art sparkles on rare pickups & subtle fog-visibility beacon ticks.
 * Zero floating radial circles stamped behind or around the hero!
 */
export function drawUnderSpriteGlows(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  _nightFactor: number,
  _neonTheme: boolean,
): void {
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
      pk.kind === 'shield'
        ? '#98F4FF'
        : pk.kind === 'heart'
          ? '#FF92B0'
          : '#FFF4A8';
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

let cachedPostCtx: CanvasRenderingContext2D | null = null;
let cachedTopEdgeNormal: CanvasGradient | null = null;
let cachedTopEdgeNeon: CanvasGradient | null = null;

export function drawScreenPostEffects(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  neonTheme: boolean,
): void {
  const w = state.weather;

  if (cachedPostCtx !== ctx) {
    cachedPostCtx = ctx;
    const normalGrad = ctx.createLinearGradient(0, 0, 0, 26);
    normalGrad.addColorStop(0, 'rgba(6, 10, 22, 0.14)');
    normalGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    cachedTopEdgeNormal = normalGrad;

    const neonGrad = ctx.createLinearGradient(0, 0, 0, 26);
    neonGrad.addColorStop(0, 'rgba(12, 4, 30, 0.22)');
    neonGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    cachedTopEdgeNeon = neonGrad;
  }

  // Subtle top/bottom linear atmospheric framing (no dark circular ring vignette)
  ctx.fillStyle = (neonTheme ? cachedTopEdgeNeon : cachedTopEdgeNormal)!;
  ctx.fillRect(0, 0, view.width, 26);

  // Subtle frosty edge trim during snowstorms (linear top/bottom mist, not a circle)
  if (w.snowAccumulation > 0.25) {
    const frostH = 18;
    const topFrost = ctx.createLinearGradient(0, 0, 0, frostH);
    topFrost.addColorStop(0, `rgba(200, 240, 255, ${(w.snowAccumulation * 0.14).toFixed(3)})`);
    topFrost.addColorStop(1, 'rgba(200, 240, 255, 0)');
    ctx.fillStyle = topFrost;
    ctx.fillRect(0, 0, view.width, frostH);
  }

  // Warm heat-haze rim along bottom edge in Heat regime
  if (w.heatShimmer > 0.2) {
    const heat = ctx.createLinearGradient(0, view.height - 28, 0, view.height);
    heat.addColorStop(0, 'rgba(255, 112, 36, 0)');
    heat.addColorStop(1, `rgba(255, 104, 32, ${(w.heatShimmer * 0.16).toFixed(3)})`);
    ctx.fillStyle = heat;
    ctx.fillRect(0, view.height - 28, view.width, 28);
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
    const pulse = 0.14 + 0.10 * Math.sin(state.elapsed * 7.5);
    ctx.fillStyle = `rgba(244, 52, 82, ${pulse.toFixed(3)})`;
    ctx.fillRect(0, 0, view.width, 3);
    ctx.fillRect(0, view.height - 3, view.width, 3);
    ctx.fillRect(0, 0, 3, view.height);
    ctx.fillRect(view.width - 3, 0, 3, view.height);
  }
}
