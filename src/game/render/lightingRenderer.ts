import { GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';
import { hexToRgba } from './backdropRenderer';

/**
 * Modern 2D Lighting & Atmospheric Post-Pass:
 * - Directional sunbeams / god-rays
 * - Soft elliptical contact shadows under player, enemies, and bosses
 * - Additive radial glow halos on pickups, hero aura, flames, and boss cores
 * - Real-time wet-ground reflection strip during rain/storm
 * - Hero lantern cone in fog/night + lightning flash bloom + vignette
 */
export function drawSunbeamsAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  nightFactor: number,
): void {
  const w = state.weather;
  const sunStrength = Math.max(0, (1 - nightFactor * 0.85) * (1 - w.fogDensity * 0.75) * (1 - w.wetness * 0.6));
  if (sunStrength <= 0.08) return;

  const top = -view.worldOffsetY - 10;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beamColor = hexToRgba(biome.celestialColor, 0.085 * sunStrength);
  const beamFade = hexToRgba(biome.celestialColor, 0);

  for (let i = 0; i < 3; i++) {
    const baseX = view.cameraX + view.width * (0.28 + i * 0.28) + Math.sin(state.elapsed * 0.4 + i) * 14;
    const grad = ctx.createLinearGradient(baseX, top, baseX - 54, GROUND_Y);
    grad.addColorStop(0, beamColor);
    grad.addColorStop(0.75, hexToRgba(biome.celestialColor, 0.03 * sunStrength));
    grad.addColorStop(1, beamFade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - 18, top);
    ctx.lineTo(baseX + 26, top);
    ctx.lineTo(baseX - 28, GROUND_Y);
    ctx.lineTo(baseX - 82, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawContactShadows(
  ctx: CanvasRenderingContext2D,
  state: GameState,
): void {
  ctx.save();
  const p = state.player;
  if (!p.koActive) {
    const heightAboveGround = Math.max(0, GROUND_Y - p.y);
    const factor = Math.max(0.22, 1 - heightAboveGround / 140);
    ctx.fillStyle = `rgba(6, 10, 24, ${(0.42 * factor).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      p.x + p.width * 0.5,
      GROUND_Y + 1.5,
      (p.width * 0.68) * factor,
      3.2 * factor,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    if (h.stomped) continue;
    const dist = Math.max(0, GROUND_Y - (h.y + h.height));
    const factor = Math.max(0.18, 1 - dist / 130);
    ctx.fillStyle = `rgba(6, 10, 24, ${(0.34 * factor).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(h.x + h.width * 0.5, GROUND_Y + 1.5, h.width * 0.55 * factor, 2.6 * factor, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (state.boss) {
    const b = state.boss;
    const dist = Math.max(0, GROUND_Y - (b.y + b.height));
    const factor = Math.max(0.2, 1 - dist / 160);
    ctx.fillStyle = `rgba(6, 10, 24, ${(0.45 * factor).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(b.x + b.width * 0.5, GROUND_Y + 2, b.width * 0.52 * factor, 4.2 * factor, 0, 0, Math.PI * 2);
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

  const left = view.cameraX - 8;
  const width = view.width + 16;

  ctx.save();
  // Shimmering sky reflection glaze across wet ground surface
  const reflGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 18);
  reflGrad.addColorStop(0, hexToRgba(biome.skyHorizon, 0.34 * wetness));
  reflGrad.addColorStop(1, hexToRgba(biome.skyHorizon, 0));
  ctx.fillStyle = reflGrad;
  ctx.fillRect(left, GROUND_Y, width, 18);

  // Subtle mirrored glow reflection of the player directly under their feet
  const p = state.player;
  if (!p.koActive && p.y >= GROUND_Y - 56) {
    const proximity = 1 - Math.max(0, GROUND_Y - p.y) / 56;
    const cx = p.x + p.width * 0.5;
    const pRefl = ctx.createRadialGradient(cx, GROUND_Y + 6, 1, cx, GROUND_Y + 8, 16);
    pRefl.addColorStop(0, `rgba(120, 236, 255, ${(0.32 * wetness * proximity).toFixed(3)})`);
    pRefl.addColorStop(1, 'rgba(120, 236, 255, 0)');
    ctx.fillStyle = pRefl;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y + 7, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawDynamicLightingPass(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  nightFactor: number,
  neonTheme: boolean,
): void {
  const w = state.weather;
  const p = state.player;
  const px = p.x + p.width * 0.5;
  const py = p.y - p.height * 0.55;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Hero Lantern / Visor Halo (intensifies in Fog, Night, or Neon)
  const haloStrength = Math.max(
    neonTheme ? 0.35 : 0.14,
    nightFactor * 0.38,
    w.fogDensity * 0.55,
    p.turboDashTimer > 0 ? 0.5 : 0,
  );
  const haloRadius = 38 + w.fogDensity * 34 + (p.turboDashTimer > 0 ? 18 : 0);
  const heroHalo = ctx.createRadialGradient(px, py, 3, px, py, haloRadius);
  const haloColor = p.shieldActive
    ? '110, 235, 255'
    : p.turboDashTimer > 0
      ? '255, 224, 92'
      : neonTheme
        ? '0, 245, 255'
        : '255, 240, 196';
  heroHalo.addColorStop(0, `rgba(${haloColor}, ${(haloStrength * 0.65).toFixed(3)})`);
  heroHalo.addColorStop(0.5, `rgba(${haloColor}, ${(haloStrength * 0.22).toFixed(3)})`);
  heroHalo.addColorStop(1, `rgba(${haloColor}, 0)`);
  ctx.fillStyle = heroHalo;
  ctx.beginPath();
  ctx.arc(px, py, haloRadius, 0, Math.PI * 2);
  ctx.fill();

  // 2. Glowing beacons on pickups & flames (extra bright in fog/night so gameplay stays crystal-clear!)
  const beaconBoost = 1 + w.fogDensity * 0.8 + nightFactor * 0.5;
  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    if (pk.collected) continue;
    const cx = pk.x + pk.width * 0.5;
    const cy = pk.y + pk.height * 0.5;
    const radius = pk.kind === 'coin' ? 11 : 18;
    const rgb =
      pk.kind === 'shield'
        ? '88, 232, 255'
        : pk.kind === 'heart'
          ? '255, 88, 128'
          : pk.kind === 'starCoin'
            ? '255, 232, 92'
            : '255, 212, 84';
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
    g.addColorStop(0, `rgba(${rgb}, ${Math.min(0.65, 0.24 * beaconBoost).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Hazard danger glow in fog/night
  if (w.fogDensity > 0.2 || nightFactor > 0.4) {
    for (let i = 0; i < state.hazards.length; i++) {
      const h = state.hazards[i];
      if (h.stomped) continue;
      const cx = h.x + h.width * 0.5;
      const cy = h.y + h.height * 0.5;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 20);
      g.addColorStop(0, `rgba(255, 76, 96, ${(0.28 * Math.max(w.fogDensity, nightFactor)).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 76, 96, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Boss core aura
  if (state.boss) {
    const b = state.boss;
    const bx = b.x + b.width * 0.5;
    const by = b.y + b.height * 0.5;
    const bg = ctx.createRadialGradient(bx, by, 6, bx, by, 44);
    bg.addColorStop(0, b.enraged ? 'rgba(255, 72, 112, 0.42)' : 'rgba(184, 92, 255, 0.34)');
    bg.addColorStop(1, 'rgba(184, 92, 255, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, 44, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // 5. Screen-space lightning flash bloom
  if (w.lightningFlash > 0.02) {
    ctx.fillStyle = `rgba(232, 246, 255, ${(w.lightningFlash * 0.45).toFixed(3)})`;
    ctx.fillRect(view.cameraX - 12, -view.worldOffsetY - 12, view.width + 24, view.height + 24);
  }
}

export function drawScreenPostEffects(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  neonTheme: boolean,
): void {
  const w = state.weather;

  // Subtle cinematic vignette for rich frame contrast
  const vig = ctx.createRadialGradient(
    view.width * 0.5,
    view.height * 0.5,
    Math.min(view.width, view.height) * 0.36,
    view.width * 0.5,
    view.height * 0.5,
    Math.max(view.width, view.height) * 0.72,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, neonTheme ? 'rgba(14, 4, 34, 0.34)' : 'rgba(6, 10, 22, 0.24)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, view.width, view.height);

  // Frost rim during snowstorms
  if (w.snowAccumulation > 0.2) {
    const frost = ctx.createRadialGradient(
      view.width * 0.5,
      view.height * 0.5,
      Math.min(view.width, view.height) * 0.4,
      view.width * 0.5,
      view.height * 0.5,
      Math.max(view.width, view.height) * 0.72,
    );
    frost.addColorStop(0, 'rgba(200, 240, 255, 0)');
    frost.addColorStop(1, `rgba(184, 232, 255, ${(w.snowAccumulation * 0.22).toFixed(3)})`);
    ctx.fillStyle = frost;
    ctx.fillRect(0, 0, view.width, view.height);
  }

  // Warm heat-haze top/bottom glow in Heat regime
  if (w.heatShimmer > 0.2) {
    const heat = ctx.createLinearGradient(0, view.height - 40, 0, view.height);
    heat.addColorStop(0, 'rgba(255, 112, 36, 0)');
    heat.addColorStop(1, `rgba(255, 104, 32, ${(w.heatShimmer * 0.24).toFixed(3)})`);
    ctx.fillStyle = heat;
    ctx.fillRect(0, view.height - 40, view.width, 40);
  }

  // Slow-Mo cyan rim
  if (state.phase === 'playing' && state.player.slowMoTimer > 0 && !state.player.koActive) {
    ctx.strokeStyle = 'rgba(104, 224, 255, 0.42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, view.width - 4, view.height - 4);
  }

  // Low-HP crimson heartbeat vignette
  if (state.phase === 'playing' && state.player.hp === 1 && !state.player.koActive) {
    const pulse = 0.16 + 0.12 * Math.sin(state.elapsed * 7.5);
    ctx.strokeStyle = `rgba(244, 52, 82, ${pulse.toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, view.width - 6, view.height - 6);
  }
}
