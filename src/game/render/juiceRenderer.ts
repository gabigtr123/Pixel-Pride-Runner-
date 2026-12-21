import { BIOMES, GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';

/**
 * v8.0 "Apex Overdrive" HD-2D Visual Juice Renderer:
 * - Biome-tailored ambient life motes (golden pollen, fireflies, sand glints, frost sparkles &
 *   hero cold breath puffs, cyber data rain, underwater caustics/bubbles, brass steam)
 * - Expanding pooled radial shockwave rings on stomps, vaults, dashes, slams, and boss hits
 * - Peripheral arcade/anime velocity speed lines during Dash, Vault, Hydroplane & Flow Overdrive
 * - Pulsing Apex Flow golden edge glow & subtle impact edge-split flash (never blurs pixel art!)
 */

export function drawBiomeAmbientMotes(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  _biome: BiomePalette,
  view: RenderViewport,
  winterTheme: boolean,
  christmasTheme: boolean,
  neonTheme: boolean,
): void {
  const left = view.cameraX - 24;
  const width = view.width + 48;
  const top = -view.worldOffsetY - 12;
  const spanY = Math.max(80, GROUND_Y - top);
  const z = state.zoneIndex % BIOMES.length;

  ctx.save();

  const isCold = winterTheme || christmasTheme || z === 4 || state.weather.current === 'snow';
  const isCyber = neonTheme || z === 6;
  const isAtlantis = !isCold && !isCyber && z === 7;
  const isClockwork = !isCold && !isCyber && z === 8;
  const isVolcanic = !isCold && !isCyber && z === 5;
  const isStarlight = !isCold && !isCyber && (z === 2 || z === 3 || z === 9);
  const isCanyon = !isCold && !isCyber && z === 1;

  if (isCyber) {
    // Crisp digital data-bit glints streaming vertically in the distance
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const speedY = 38 + (i % 4) * 18;
      const x =
        left +
        ((((i * 61 - state.worldScroll * (0.22 + (i % 3) * 0.08)) % width) + width) % width);
      const y = top + ((((i * 37 + state.elapsed * speedY) % spanY) + spanY) % spanY);
      const flicker = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(state.elapsed * 9 + i * 1.7));
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(255, 46, 151, ${(flicker * 0.45).toFixed(3)})`
          : `rgba(0, 245, 255, ${(flicker * 0.5).toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1.5, 4 + (i % 3) * 2);
    }
  } else if (isAtlantis) {
    // Translucent rising ocean bubbles + gentle ground caustic light ripples
    ctx.strokeStyle = 'rgba(152, 255, 244, 0.46)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 16; i++) {
      const sway = Math.sin(state.elapsed * 2.5 + i * 1.3) * 5;
      const x =
        left +
        ((((i * 53 + sway - state.worldScroll * 0.2) % width) + width) % width);
      const y = top + ((((i * 41 - state.elapsed * (22 + (i % 4) * 9)) % spanY) + spanY) % spanY);
      const r = 1.2 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    const causticAlpha = 0.09 + 0.04 * Math.sin(state.elapsed * 3.1);
    ctx.fillStyle = `rgba(92, 248, 232, ${causticAlpha.toFixed(3)})`;
    for (let i = 0; i < 6; i++) {
      const cx =
        left +
        ((((i * 88 - state.worldScroll * 0.35 + Math.sin(state.elapsed * 2 + i) * 14) % width) + width) % width);
      ctx.beginPath();
      ctx.ellipse(cx, GROUND_Y - 2, 18 + (i % 3) * 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isClockwork) {
    // Rising warm brass steam puffs & tiny gilded dust glints
    for (let i = 0; i < 12; i++) {
      const cycle = (state.elapsed * (0.45 + (i % 3) * 0.14) + i * 0.31) % 1;
      const x =
        left +
        ((((i * 73 - state.worldScroll * 0.26 + Math.sin(cycle * 6 + i) * 6) % width) + width) % width);
      const y = GROUND_Y - 6 - cycle * 56;
      const r = 2.5 + cycle * 6.5;
      ctx.fillStyle = `rgba(235, 224, 206, ${((1 - cycle) * 0.18).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isCold) {
    // Delicate shimmering ice diamond dust + subtle hero cold breath puff
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const x =
        left +
        ((((i * 67 - state.worldScroll * 0.25 + Math.sin(state.elapsed * 1.9 + i) * 8) % width) + width) % width);
      const y = top + 16 + ((((i * 39 + state.elapsed * 14) % (spanY - 20)) + (spanY - 20)) % (spanY - 20));
      const glint = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(state.elapsed * 5 + i * 2.3), 2);
      ctx.fillStyle = `rgba(204, 244, 255, ${(glint * 0.55).toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1.5, 1.5);
    }
    // Periodic cold breath wisp from running hero
    if (!state.player.koActive) {
      const breathPhase = (state.elapsed * 0.9) % 1;
      if (breathPhase < 0.55) {
        const bp = breathPhase / 0.55;
        const bx = state.player.x + state.player.width + 2 - bp * 12;
        const by = state.player.y - state.player.height + 6 - bp * 7;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(232, 246, 255, ${((1 - bp) * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(bx, by, 1.5 + bp * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (isVolcanic) {
    // Rising volcanic ash flecks & warm floating sparks
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const x =
        left +
        ((((i * 59 - state.worldScroll * 0.28 + Math.sin(state.elapsed * 3.4 + i) * 7) % width) + width) % width);
      const y = top + ((((i * 43 - state.elapsed * (28 + (i % 4) * 10)) % spanY) + spanY) % spanY);
      const a = 0.4 + 0.4 * Math.sin(state.elapsed * 6 + i);
      ctx.fillStyle = i % 2 === 0 ? `rgba(255, 188, 72, ${a.toFixed(3)})` : `rgba(255, 96, 48, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.1 + (i % 2) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isStarlight) {
    // Glowing twilight fireflies bobbing lazily across the foreground air
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const x =
        left +
        ((((i * 71 - state.worldScroll * 0.22 + Math.sin(state.elapsed * 1.4 + i * 1.7) * 12) % width) + width) % width);
      const y =
        GROUND_Y - 14 - ((i * 29) % 108) + Math.cos(state.elapsed * 2.1 + i * 1.3) * 7;
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(state.elapsed * 3.8 + i * 2.4));
      const color = i % 3 === 0 ? '120, 240, 255' : '255, 228, 112';
      const glow = ctx.createRadialGradient(x, y, 0.4, x, y, 4.5);
      glow.addColorStop(0, `rgba(${color}, ${(pulse * 0.85).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isCanyon) {
    // Golden desert dust motes sparkling in warm canyon cross-breeze
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const x =
        left +
        ((((i * 63 - state.worldScroll * 0.32 - state.elapsed * 18) % width) + width) % width);
      const y =
        GROUND_Y - 8 - ((i * 23) % 116) + Math.sin(state.elapsed * 2.6 + i) * 5;
      const a = 0.28 + 0.34 * (0.5 + 0.5 * Math.sin(state.elapsed * 4.2 + i));
      ctx.fillStyle = `rgba(255, 214, 140, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), 2, 1.5);
    }
  } else {
    // Emerald Highlands / Sunny Meadow: golden floating pollen & occasional tiny leaf flecks
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const x =
        left +
        ((((i * 69 - state.worldScroll * 0.22 + Math.sin(state.elapsed * 1.5 + i * 1.2) * 10) % width) + width) % width);
      const y =
        GROUND_Y - 10 - ((i * 27) % 118) + Math.sin(state.elapsed * 2.0 + i * 0.9) * 6;
      const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(state.elapsed * 3.2 + i * 1.9));
      ctx.fillStyle =
        i % 4 === 0
          ? `rgba(176, 255, 168, ${(a * 0.72).toFixed(3)})`
          : `rgba(255, 242, 168, ${(a * 0.75).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, i % 4 === 0 ? 1.4 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Draws pooled expanding radial impact shockwave rings in world space.
 */
export function drawImpactRings(ctx: CanvasRenderingContext2D, state: GameState): void {
  const rings = state.camera.impactRings;
  let hasActive = false;
  for (let i = 0; i < rings.length; i++) {
    if (rings[i].active) {
      hasActive = true;
      break;
    }
  }
  if (!hasActive) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    if (!r.active || r.maxLife <= 0) continue;
    const t = Math.max(0, Math.min(1, r.life / r.maxLife));
    // Soft outer glow stroke
    ctx.globalAlpha = t * 0.36;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.lineWidth * (1.8 + (1 - t) * 1.2);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp inner core ring
    ctx.globalAlpha = t * 0.9;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(0.8, r.lineWidth * 0.55 * t);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Screen-space v8 Speed Lines + Apex Flow Overdrive Rim + Brief Impact Edge Pulse.
 * Designed to hug the outer frame edges so the center gameplay lane stays 100% crisp & readable.
 */
export function drawSpeedLinesAndPostJuice(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  const p = state.player;
  const inPlay = state.phase === 'playing' && !p.koActive;

  // 1. Peripheral Anime/Arcade Speed Lines during high-velocity bursts
  const flowBoost = inPlay && state.flowOverdriveTimer > 0 ? 0.62 : 0;
  const turboBoost = inPlay && p.turboDashTimer > 0 ? 0.85 : 0;
  const dashBoost = inPlay && p.dashTimer > 0 ? 0.92 : 0;
  const vaultBoost = inPlay && p.vaultBoostTimer > 0 ? 0.68 : 0;
  const hydroBoost = inPlay && state.weather.hydroplaneTimer > 0 ? 0.65 : 0;
  const speedIntensity = Math.max(flowBoost, turboBoost, dashBoost, vaultBoost, hydroBoost);

  if (speedIntensity > 0.05) {
    const isGold = flowBoost >= dashBoost && (flowBoost > 0 || turboBoost > 0);
    const strokeRgb = isGold ? '255, 224, 92' : '120, 240, 255';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lineCount = Math.round(14 * speedIntensity);
    for (let i = 0; i < lineCount; i++) {
      const fromRight = i % 2 === 0;
      const bandY = ((i * 37 + Math.floor(state.elapsed * 28) * 19) % Math.max(40, view.height - 20)) + 10;
      // Keep top/bottom bands denser and center vertical lane clearer
      const centerDist = Math.abs(bandY - view.height * 0.5) / (view.height * 0.5);
      if (centerDist < 0.25 && i % 3 !== 0) continue;

      const phase = (state.elapsed * (8.5 + (i % 4) * 2.2) + i * 0.43) % 1;
      const len = (24 + (i % 4) * 14) * speedIntensity;
      const xStart = fromRight
        ? view.width + 6 - phase * (view.width * 0.28)
        : -6 + phase * (view.width * 0.16);
      const xEnd = fromRight ? xStart - len : xStart + len;
      const alpha = (1 - phase) * 0.48 * speedIntensity * (0.55 + centerDist * 0.45);

      const grad = ctx.createLinearGradient(xStart, bandY, xEnd, bandY);
      grad.addColorStop(0, `rgba(${strokeRgb}, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${strokeRgb}, 0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.1 + (i % 2) * 0.7;
      ctx.beginPath();
      ctx.moveTo(xStart, bandY);
      ctx.lineTo(xEnd, bandY);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Apex Flow Overdrive golden pulsing corner rim
  if (inPlay && state.flowOverdriveTimer > 0) {
    const pulse = 0.14 + 0.08 * Math.sin(state.elapsed * 9.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rim = ctx.createRadialGradient(
      view.width * 0.5,
      view.height * 0.5,
      Math.min(view.width, view.height) * 0.36,
      view.width * 0.5,
      view.height * 0.5,
      Math.max(view.width, view.height) * 0.72,
    );
    rim.addColorStop(0, 'rgba(255, 224, 92, 0)');
    rim.addColorStop(1, `rgba(255, 208, 72, ${pulse.toFixed(3)})`);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.restore();
  }

  // 3. Brief crisp chromatic edge split on heavy impacts (outer 5px border only — zero sprite blur!)
  const cf = state.camera.chromaticFlash;
  if (cf > 0.04) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const barW = 3 + cf * 4;
    ctx.fillStyle = `rgba(0, 245, 255, ${(cf * 0.34).toFixed(3)})`;
    ctx.fillRect(0, 0, barW, view.height);
    ctx.fillStyle = `rgba(255, 46, 151, ${(cf * 0.34).toFixed(3)})`;
    ctx.fillRect(view.width - barW, 0, barW, view.height);
    ctx.restore();
  }
}
