import { BIOMES, GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';

/**
 * Pixel Stride v8.1 "Worldcraft" — Crisp Pixel-Cohesive Visual Juice Renderer.
 * - Biome-tailored crisp 1–2px ambient life motes (pollen, fireflies, frost glints, data bits,
 *   bubbles, brass steam, volcanic sparks) — zero blurry radial blobs!
 * - Expanding shockwave rings on stomps, vaults, dashes, slams, and boss hits
 * - Clean, directional RIGHT-TO-LEFT slipstream speed lines locked to stable outer sky lanes
 *   (zero chaotic left-to-right jitter or 28Hz random Y teleporting!)
 * - Clean linear Apex Flow Overdrive golden top/bottom cinema rim (zero circular radial blotch!)
 */

import type { BiomeTransitionFrame } from './biomeTransition';

type MoteProfile =
  | 'plastic'
  | 'cyber'
  | 'atlantis'
  | 'clockwork'
  | 'cold'
  | 'volcanic'
  | 'starlight'
  | 'canyon'
  | 'highlands';

function resolveMoteProfile(
  zoneIndex: number,
  state: GameState,
  winterTheme: boolean,
  christmasTheme: boolean,
  neonTheme: boolean,
  plasticTheme: boolean,
): MoteProfile {
  if (plasticTheme) return 'plastic';
  const z = ((zoneIndex % BIOMES.length) + BIOMES.length) % BIOMES.length;
  if (winterTheme || christmasTheme || z === 4 || state.weather.current === 'snow') return 'cold';
  if (neonTheme || z === 6) return 'cyber';
  if (z === 7) return 'atlantis';
  if (z === 8) return 'clockwork';
  if (z === 5) return 'volcanic';
  if (z === 2 || z === 3 || z === 9) return 'starlight';
  if (z === 1) return 'canyon';
  return 'highlands';
}

const PLASTIC_STUD_COLORS = ['#FFD618', '#FF4048', '#2C88FF', '#34D058', '#FFFFFF'] as const;

function drawMoteProfile(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  profile: MoteProfile,
  left: number,
  top: number,
  width: number,
  spanY: number,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = false;

  if (profile === 'plastic') {
    for (let i = 0; i < 12; i++) {
      const x =
        left +
        ((((i * 67 - state.worldScroll * 0.28 + Math.sin(state.elapsed * 1.8 + i * 1.4) * 7) % width) + width) % width);
      const y =
        GROUND_Y - 12 - ((i * 29) % 118) + Math.sin(state.elapsed * 2.2 + i) * 5;
      const rx = Math.round(x);
      const ry = Math.round(y);
      const glint = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(state.elapsed * 4.5 + i * 1.9));
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * glint * 0.78));
      ctx.fillStyle = PLASTIC_STUD_COLORS[i % PLASTIC_STUD_COLORS.length];
      ctx.fillRect(rx, ry, 3, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(rx, ry, 1, 1);
    }
  } else if (profile === 'cyber') {
    for (let i = 0; i < 14; i++) {
      const speedY = 34 + (i % 4) * 14;
      const x =
        left +
        ((((i * 61 - state.worldScroll * (0.24 + (i % 3) * 0.08)) % width) + width) % width);
      const y = top + ((((i * 37 + state.elapsed * speedY) % spanY) + spanY) % spanY);
      const flicker = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(state.elapsed * 8 + i * 1.7));
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(255, 46, 151, ${(flicker * 0.42).toFixed(3)})`
          : `rgba(0, 245, 255, ${(flicker * 0.46).toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 3 + (i % 3) * 2);
    }
  } else if (profile === 'atlantis') {
    for (let i = 0; i < 14; i++) {
      const sway = Math.sin(state.elapsed * 2.4 + i * 1.3) * 4;
      const x =
        left +
        ((((i * 53 + sway - state.worldScroll * 0.24) % width) + width) % width);
      const y = top + ((((i * 41 - state.elapsed * (20 + (i % 4) * 8)) % spanY) + spanY) % spanY);
      const rx = Math.round(x);
      const ry = Math.round(y);
      const sz = i % 3 === 0 ? 3 : 2;
      ctx.fillStyle = 'rgba(130, 252, 244, 0.42)';
      ctx.fillRect(rx, ry, sz, sz);
      ctx.fillStyle = 'rgba(235, 255, 255, 0.78)';
      ctx.fillRect(rx, ry, 1, 1);
    }
  } else if (profile === 'clockwork') {
    for (let i = 0; i < 10; i++) {
      const cycle = (state.elapsed * (0.42 + (i % 3) * 0.12) + i * 0.31) % 1;
      const x =
        left +
        ((((i * 73 - state.worldScroll * 0.28 + Math.sin(cycle * 5 + i) * 5) % width) + width) % width);
      const y = GROUND_Y - 6 - cycle * 48;
      const sz = 2 + Math.round(cycle * 3);
      ctx.fillStyle = `rgba(235, 224, 206, ${((1 - cycle) * 0.2).toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), sz, sz);
    }
  } else if (profile === 'cold') {
    for (let i = 0; i < 14; i++) {
      const x =
        left +
        ((((i * 67 - state.worldScroll * 0.26 + Math.sin(state.elapsed * 1.8 + i) * 6) % width) + width) % width);
      const y = top + 16 + ((((i * 39 + state.elapsed * 12) % (spanY - 20)) + (spanY - 20)) % (spanY - 20));
      const glint = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(state.elapsed * 4.5 + i * 2.3), 2);
      ctx.fillStyle = `rgba(210, 246, 255, ${(glint * 0.55).toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    if (!state.player.koActive) {
      const breathPhase = (state.elapsed * 0.85) % 1;
      if (breathPhase < 0.45) {
        const bp = breathPhase / 0.45;
        const bx = Math.round(state.player.x + state.player.width + 1 - bp * 10);
        const by = Math.round(state.player.y - state.player.height + 5 - bp * 5);
        const sz = bp > 0.5 ? 3 : 2;
        ctx.fillStyle = `rgba(232, 246, 255, ${((1 - bp) * 0.36).toFixed(3)})`;
        ctx.fillRect(bx, by, sz, sz);
      }
    }
  } else if (profile === 'volcanic') {
    for (let i = 0; i < 14; i++) {
      const x =
        left +
        ((((i * 59 - state.worldScroll * 0.28 + Math.sin(state.elapsed * 3.1 + i) * 6) % width) + width) % width);
      const y = top + ((((i * 43 - state.elapsed * (26 + (i % 4) * 9)) % spanY) + spanY) % spanY);
      const a = 0.38 + 0.38 * Math.sin(state.elapsed * 5.5 + i);
      ctx.fillStyle = i % 2 === 0 ? `rgba(255, 196, 82, ${a.toFixed(3)})` : `rgba(255, 96, 48, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), i % 3 === 0 ? 2 : 1, 1);
    }
  } else if (profile === 'starlight') {
    for (let i = 0; i < 12; i++) {
      const x =
        left +
        ((((i * 71 - state.worldScroll * 0.24 + Math.sin(state.elapsed * 1.4 + i * 1.7) * 10) % width) + width) % width);
      const y =
        GROUND_Y - 14 - ((i * 29) % 100) + Math.cos(state.elapsed * 2.0 + i * 1.3) * 6;
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(state.elapsed * 3.6 + i * 2.4));
      const color = i % 3 === 0 ? '130, 242, 255' : '255, 228, 118';
      const rx = Math.round(x);
      const ry = Math.round(y);
      ctx.fillStyle = `rgba(${color}, ${(pulse * 0.28).toFixed(3)})`;
      ctx.fillRect(rx - 1, ry - 1, 3, 3);
      ctx.fillStyle = `rgba(${color}, ${(pulse * 0.92).toFixed(3)})`;
      ctx.fillRect(rx, ry, 1, 1);
    }
  } else if (profile === 'canyon') {
    for (let i = 0; i < 14; i++) {
      const x =
        left +
        ((((i * 63 - state.worldScroll * 0.34 - state.elapsed * 16) % width) + width) % width);
      const y =
        GROUND_Y - 8 - ((i * 23) % 108) + Math.sin(state.elapsed * 2.4 + i) * 4;
      const a = 0.26 + 0.32 * (0.5 + 0.5 * Math.sin(state.elapsed * 4.0 + i));
      ctx.fillStyle = `rgba(255, 218, 148, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), 2, 1);
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const x =
        left +
        ((((i * 69 - state.worldScroll * 0.25 + Math.sin(state.elapsed * 1.5 + i * 1.2) * 8) % width) + width) % width);
      const y =
        GROUND_Y - 10 - ((i * 27) % 112) + Math.sin(state.elapsed * 1.9 + i * 0.9) * 5;
      const a = 0.24 + 0.42 * (0.5 + 0.5 * Math.sin(state.elapsed * 3.0 + i * 1.9));
      ctx.fillStyle =
        i % 4 === 0
          ? `rgba(176, 255, 168, ${(a * 0.72).toFixed(3)})`
          : `rgba(255, 244, 178, ${(a * 0.72).toFixed(3)})`;
      ctx.fillRect(Math.round(x), Math.round(y), i % 4 === 0 ? 2 : 1, 1);
    }
  }

  ctx.restore();
}

export function drawBiomeAmbientMotes(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  _biome: BiomePalette,
  view: RenderViewport,
  winterTheme: boolean,
  christmasTheme: boolean,
  neonTheme: boolean,
  plasticTheme = false,
  transition?: BiomeTransitionFrame,
): void {
  const left = view.cameraX - 24;
  const width = view.width + 48;
  const top = -view.worldOffsetY - 12;
  const spanY = Math.max(80, GROUND_Y - top);

  const activeProfile = resolveMoteProfile(
    state.zoneIndex,
    state,
    winterTheme,
    christmasTheme,
    neonTheme,
    plasticTheme,
  );

  if (transition && transition.isTransitioning && transition.prevId !== null) {
    const prevIsPlastic = transition.prevId === 'plastic';
    const prevIsNeon = transition.prevId === 'neon';
    const prevIsWinter = transition.prevId === 'winter';
    const prevProfile = resolveMoteProfile(
      transition.prevZoneIndex,
      state,
      prevIsWinter,
      false,
      prevIsNeon,
      prevIsPlastic,
    );
    if (prevProfile !== activeProfile) {
      drawMoteProfile(ctx, state, prevProfile, left, top, width, spanY, 1 - transition.moteT);
      drawMoteProfile(ctx, state, activeProfile, left, top, width, spanY, transition.moteT);
      return;
    }
  }

  drawMoteProfile(ctx, state, activeProfile, left, top, width, spanY, 1);
}

/**
 * Draws pooled expanding impact shockwave rings in world space on stomps, vaults & slams.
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
    ctx.globalAlpha = t * 0.32;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.lineWidth * (1.4 + (1 - t) * 0.8);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = t * 0.78;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(0.7, r.lineWidth * 0.48 * t);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// Stable, non-jittering outer vertical bands for directional right-to-left slipstream streaks
const SLIPSTREAM_LANES = [0.09, 0.16, 0.24, 0.72, 0.79, 0.86];

/**
 * Screen-space Directional Slipstream Speed Lines + Linear Apex Flow Edge Pulse.
 * Every streak flows cleanly RIGHT-TO-LEFT on rock-steady outer sky lanes (never random jitter!).
 */
export function drawSpeedLinesAndPostJuice(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  const p = state.player;
  const inPlay = state.phase === 'playing' && !p.koActive;

  // 1. Directional RIGHT-TO-LEFT Slipstream Streaks (only during active high-speed bursts)
  const flowBoost = inPlay && state.flowOverdriveTimer > 0 ? 0.48 : 0;
  const turboBoost = inPlay && p.turboDashTimer > 0 ? 0.78 : 0;
  const dashBoost = inPlay && p.dashTimer > 0 ? 0.85 : 0;
  const vaultBoost = inPlay && p.vaultBoostTimer > 0 ? 0.52 : 0;
  const hydroBoost = inPlay && state.weather.hydroplaneTimer > 0 ? 0.52 : 0;
  const speedIntensity = Math.max(flowBoost, turboBoost, dashBoost, vaultBoost, hydroBoost);

  if (speedIntensity > 0.08) {
    const isGold = flowBoost >= dashBoost && (flowBoost > 0 || turboBoost > 0);
    const strokeRgb = isGold ? '255, 232, 132' : '188, 246, 255';
    ctx.save();
    for (let i = 0; i < SLIPSTREAM_LANES.length; i++) {
      const bandY = Math.round(view.height * SLIPSTREAM_LANES[i]);
      const speed = 2.6 + (i % 3) * 0.9;
      const phase = (state.elapsed * speed + i * 0.31) % 1;
      // Smooth sine fade-in and fade-out across horizontal travel (right -> left)
      const env = Math.sin(phase * Math.PI);
      const alpha = env * 0.26 * speedIntensity;
      if (alpha <= 0.02) continue;

      const len = (22 + (i % 3) * 14) * (0.7 + speedIntensity * 0.5);
      const xHead = view.width + len - phase * (view.width + len * 2);
      const xTail = xHead + len;

      const grad = ctx.createLinearGradient(xHead, bandY, xTail, bandY);
      grad.addColorStop(0, `rgba(${strokeRgb}, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${strokeRgb}, 0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xHead, bandY + 0.5);
      ctx.lineTo(xTail, bandY + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Clean Linear Apex Flow Overdrive Golden Top/Bottom Cinema Hairline (zero circular blotch!)
  if (inPlay && state.flowOverdriveTimer > 0) {
    const pulse = 0.22 + 0.14 * Math.sin(state.elapsed * 8.5);
    ctx.save();
    const topGlow = ctx.createLinearGradient(0, 0, 0, 12);
    topGlow.addColorStop(0, `rgba(255, 218, 88, ${(pulse * 0.9).toFixed(3)})`);
    topGlow.addColorStop(1, 'rgba(255, 218, 88, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, view.width, 12);

    const botGlow = ctx.createLinearGradient(0, view.height - 12, 0, view.height);
    botGlow.addColorStop(0, 'rgba(255, 218, 88, 0)');
    botGlow.addColorStop(1, `rgba(255, 218, 88, ${(pulse * 0.9).toFixed(3)})`);
    ctx.fillStyle = botGlow;
    ctx.fillRect(0, view.height - 12, view.width, 12);
    ctx.restore();
  }

  // 3. Brief crisp edge impact accent (outer 3px only)
  const cf = state.camera.chromaticFlash;
  if (cf > 0.06) {
    ctx.save();
    ctx.fillStyle = `rgba(120, 240, 255, ${(cf * 0.24).toFixed(3)})`;
    ctx.fillRect(0, 0, 3, view.height);
    ctx.fillStyle = `rgba(255, 88, 168, ${(cf * 0.24).toFixed(3)})`;
    ctx.fillRect(view.width - 3, 0, 3, view.height);
    ctx.restore();
  }
}
