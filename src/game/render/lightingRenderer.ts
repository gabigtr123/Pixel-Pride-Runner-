import { GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';
import { hexToRgba } from './backdropRenderer';

/**
 * Refined HD-2D Modern Lighting & Atmospheric Pass:
 * - Subtle directional sunbeams only during sunny/dawn clear skies
 * - Real-time wet-ground reflections during Rain/Storm
 * - Tasteful additive radial bloom behind pickups, flames, boss cores, and hero lantern in Fog/Night
 *   (calibrated so crisp 16-bit pixel sprites stay sharp and readable!)
 * - Screen-space lightning flash bloom + cinematic frost/heat/low-HP vignettes
 */
export function drawSunbeamsAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  nightFactor: number,
): void {
  if (biome.celestialType !== 'sun' && biome.celestialType !== 'dawn') return;
  const w = state.weather;
  const sunStrength = Math.max(0, (1 - nightFactor * 0.9) * (1 - w.fogDensity * 0.8) * (1 - w.wetness * 0.7) * (1 - w.snowAccumulation * 0.8));
  if (sunStrength <= 0.1) return;

  const top = -view.worldOffsetY - 10;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beamColor = hexToRgba(biome.celestialColor, 0.065 * sunStrength);
  const beamFade = hexToRgba(biome.celestialColor, 0);

  for (let i = 0; i < 3; i++) {
    const baseX = view.cameraX + view.width * (0.28 + i * 0.28) + Math.sin(state.elapsed * 0.35 + i) * 12;
    const grad = ctx.createLinearGradient(baseX, top, baseX - 54, GROUND_Y);
    grad.addColorStop(0, beamColor);
    grad.addColorStop(0.75, hexToRgba(biome.celestialColor, 0.02 * sunStrength));
    grad.addColorStop(1, beamFade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - 16, top);
    ctx.lineTo(baseX + 22, top);
    ctx.lineTo(baseX - 28, GROUND_Y);
    ctx.lineTo(baseX - 76, GROUND_Y);
    ctx.closePath();
    ctx.fill();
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

  const left = view.cameraX - 64;
  const width = view.width + 128;

  ctx.save();
  const reflGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 14);
  reflGrad.addColorStop(0, hexToRgba(biome.skyHorizon, 0.28 * wetness));
  reflGrad.addColorStop(1, hexToRgba(biome.skyHorizon, 0));
  ctx.fillStyle = reflGrad;
  ctx.fillRect(left, GROUND_Y, width, 14);

  const p = state.player;
  if (!p.koActive && p.y >= GROUND_Y - 56) {
    const proximity = 1 - Math.max(0, GROUND_Y - p.y) / 56;
    const cx = p.x + p.width * 0.5;
    const pRefl = ctx.createRadialGradient(cx, GROUND_Y + 5, 1, cx, GROUND_Y + 6, 14);
    pRefl.addColorStop(0, `rgba(120, 236, 255, ${(0.26 * wetness * proximity).toFixed(3)})`);
    pRefl.addColorStop(1, 'rgba(120, 236, 255, 0)');
    ctx.fillStyle = pRefl;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y + 6, 13, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws subtle glowing aura behind coins, powerups, and boss cores BEFORE sprites so crisp
 * 16-bit pixel artwork renders cleanly ON TOP of the glow instead of being washed out.
 */
export function drawUnderSpriteGlows(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  nightFactor: number,
  neonTheme: boolean,
): void {
  const w = state.weather;
  const p = state.player;
  const px = p.x + p.width * 0.5;
  const py = p.y - p.height * 0.52;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Subtle Hero Lantern / Aura (stronger in Fog, Night, Neon, Flow Overdrive, or Turbo Dash)
  const flowGlow = state.flowOverdriveTimer > 0 ? 0.44 : 0;
  const haloStrength = Math.max(
    neonTheme ? 0.26 : 0.08,
    nightFactor * 0.28,
    w.fogDensity * 0.48,
    p.turboDashTimer > 0 ? 0.42 : 0,
    flowGlow,
    p.vaultBoostTimer > 0 ? 0.34 : 0,
  );
  if (haloStrength > 0.1) {
    const haloRadius =
      32 +
      w.fogDensity * 30 +
      (p.turboDashTimer > 0 || state.flowOverdriveTimer > 0 ? 15 : 0);
    const heroHalo = ctx.createRadialGradient(px, py, 2, px, py, haloRadius);
    const haloColor =
      state.flowOverdriveTimer > 0 || p.turboDashTimer > 0
        ? '255, 224, 92'
        : p.vaultBoostTimer > 0
          ? '120, 240, 255'
          : p.shieldActive
            ? '110, 235, 255'
            : neonTheme
              ? '0, 245, 255'
              : '255, 240, 196';
    heroHalo.addColorStop(0, `rgba(${haloColor}, ${(haloStrength * 0.55).toFixed(3)})`);
    heroHalo.addColorStop(0.55, `rgba(${haloColor}, ${(haloStrength * 0.16).toFixed(3)})`);
    heroHalo.addColorStop(1, `rgba(${haloColor}, 0)`);
    ctx.fillStyle = heroHalo;
    ctx.beginPath();
    ctx.arc(px, py, haloRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Soft halos behind coins & power-ups (boosted in fog/night)
  const beaconBoost = 1 + w.fogDensity * 0.75 + nightFactor * 0.45;
  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    if (pk.collected) continue;
    const cx = pk.x + pk.width * 0.5;
    const cy = pk.y + pk.height * 0.5;
    const radius = pk.kind === 'coin' ? 9 : 14;
    const rgb =
      pk.kind === 'shield'
        ? '88, 232, 255'
        : pk.kind === 'heart'
          ? '255, 88, 128'
          : pk.kind === 'starCoin'
            ? '255, 232, 92'
            : '255, 212, 84';
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
    g.addColorStop(0, `rgba(${rgb}, ${Math.min(0.42, 0.16 * beaconBoost).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Boss core aura
  if (state.boss) {
    const b = state.boss;
    const bx = b.x + b.width * 0.5;
    const by = b.y + b.height * 0.5;
    const bg = ctx.createRadialGradient(bx, by, 6, bx, by, 40);
    bg.addColorStop(0, b.enraged ? 'rgba(255, 72, 112, 0.34)' : 'rgba(184, 92, 255, 0.28)');
    bg.addColorStop(1, 'rgba(184, 92, 255, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, 40, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = `rgba(232, 246, 255, ${(flash * 0.42).toFixed(3)})`;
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

  // Subtle edge vignette
  const vig = ctx.createRadialGradient(
    view.width * 0.5,
    view.height * 0.5,
    Math.min(view.width, view.height) * 0.4,
    view.width * 0.5,
    view.height * 0.5,
    Math.max(view.width, view.height) * 0.74,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, neonTheme ? 'rgba(14, 4, 34, 0.28)' : 'rgba(6, 10, 22, 0.18)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, view.width, view.height);

  // Frost rim during snowstorms
  if (w.snowAccumulation > 0.2) {
    const frost = ctx.createRadialGradient(
      view.width * 0.5,
      view.height * 0.5,
      Math.min(view.width, view.height) * 0.42,
      view.width * 0.5,
      view.height * 0.5,
      Math.max(view.width, view.height) * 0.74,
    );
    frost.addColorStop(0, 'rgba(200, 240, 255, 0)');
    frost.addColorStop(1, `rgba(184, 232, 255, ${(w.snowAccumulation * 0.18).toFixed(3)})`);
    ctx.fillStyle = frost;
    ctx.fillRect(0, 0, view.width, view.height);
  }

  // Warm heat-haze edge glow in Heat regime
  if (w.heatShimmer > 0.2) {
    const heat = ctx.createLinearGradient(0, view.height - 36, 0, view.height);
    heat.addColorStop(0, 'rgba(255, 112, 36, 0)');
    heat.addColorStop(1, `rgba(255, 104, 32, ${(w.heatShimmer * 0.2).toFixed(3)})`);
    ctx.fillStyle = heat;
    ctx.fillRect(0, view.height - 36, view.width, 36);
  }

  // Neon rim
  if (neonTheme) {
    ctx.fillStyle = 'rgba(0, 245, 255, 0.35)';
    ctx.fillRect(0, 0, view.width, 2);
    ctx.fillStyle = 'rgba(255, 46, 151, 0.35)';
    ctx.fillRect(0, view.height - 2, view.width, 2);
  }

  // Slow-Mo cyan rim
  if (state.phase === 'playing' && state.player.slowMoTimer > 0 && !state.player.koActive) {
    ctx.fillStyle = 'rgba(104, 224, 255, 0.26)';
    ctx.fillRect(0, 0, view.width, 3);
    ctx.fillRect(0, view.height - 3, view.width, 3);
  }

  // Low-HP crimson heartbeat rim
  if (state.phase === 'playing' && state.player.hp === 1 && !state.player.koActive) {
    const pulse = 0.16 + 0.11 * Math.sin(state.elapsed * 7.5);
    ctx.fillStyle = `rgba(244, 52, 82, ${pulse.toFixed(3)})`;
    ctx.fillRect(0, 0, view.width, 4);
    ctx.fillRect(0, view.height - 4, view.width, 4);
    ctx.fillRect(0, 0, 4, view.height);
    ctx.fillRect(view.width - 4, 0, 4, view.height);
  }
}
