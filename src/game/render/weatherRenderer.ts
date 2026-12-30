import { GROUND_Y } from '../constants';
import type { GameState, RenderViewport } from '../types';

interface RainLayerSpec {
  readonly baseCount: number;
  readonly len: number;
  readonly speedY: number;
  readonly strokeStyle: string;
  readonly width: number;
}

const RAIN_LAYERS: readonly RainLayerSpec[] = [
  { baseCount: 22, len: 7, speedY: 220, strokeStyle: 'rgba(190, 232, 255, 0.28)', width: 0.8 },
  { baseCount: 26, len: 10, speedY: 310, strokeStyle: 'rgba(190, 232, 255, 0.48)', width: 1.1 },
  { baseCount: 14, len: 14, speedY: 420, strokeStyle: 'rgba(190, 232, 255, 0.65)', width: 1.5 },
];

const STORM_LAYERS: readonly RainLayerSpec[] = [
  { baseCount: 36, len: 10, speedY: 220, strokeStyle: 'rgba(190, 232, 255, 0.28)', width: 0.8 },
  { baseCount: 42, len: 14, speedY: 310, strokeStyle: 'rgba(190, 232, 255, 0.48)', width: 1.1 },
  { baseCount: 22, len: 20, speedY: 420, strokeStyle: 'rgba(190, 232, 255, 0.65)', width: 1.5 },
];

const SNOW_DEPTH_COLORS: readonly string[] = [
  'rgba(214, 240, 255, 0.42)',
  'rgba(214, 240, 255, 0.64)',
  'rgba(255, 255, 255, 0.92)',
];

const EMBER_COLORS: readonly string[] = [
  'rgba(255, 224, 96, 0.85)',
  'rgba(255, 108, 44, 0.78)',
];

const WIND_LENGTHS: readonly number[] = [18, 28, 38];

let cachedWeatherCtx: CanvasRenderingContext2D | null = null;
let cachedThermalGrad: CanvasGradient | null = null;
let cachedFogGrad: CanvasGradient | null = null;
let cachedWindPosGrads: CanvasGradient[] = [];
let cachedWindNegGrads: CanvasGradient[] = [];

function ensureWeatherGradCache(ctx: CanvasRenderingContext2D): void {
  if (cachedWeatherCtx === ctx) return;
  cachedWeatherCtx = ctx;

  // Unit-height thermal gradient: draw with translate(t.x, GROUND_Y) + scale(1, t.height)
  const thermal = ctx.createLinearGradient(0, 0, 0, -1);
  thermal.addColorStop(0, 'rgba(255, 132, 48, 0.32)');
  thermal.addColorStop(0.55, 'rgba(255, 198, 92, 0.16)');
  thermal.addColorStop(1, 'rgba(255, 224, 140, 0)');
  cachedThermalGrad = thermal;

  // Local-space fog band gradient centered at y=0, modulated by ctx.globalAlpha
  const fog = ctx.createLinearGradient(0, -14, 0, 18);
  fog.addColorStop(0, 'rgba(218, 234, 248, 0)');
  fog.addColorStop(0.5, 'rgba(220, 236, 250, 1)');
  fog.addColorStop(1, 'rgba(218, 234, 248, 0)');
  cachedFogGrad = fog;

  // Local-space wind wisp gradients for each length bucket & direction, modulated by ctx.globalAlpha
  cachedWindPosGrads = WIND_LENGTHS.map((len) => {
    const g = ctx.createLinearGradient(0, 0, -len, 0);
    g.addColorStop(0, 'rgba(232, 246, 255, 1)');
    g.addColorStop(1, 'rgba(232, 246, 255, 0)');
    return g;
  });
  cachedWindNegGrads = WIND_LENGTHS.map((len) => {
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(232, 246, 255, 1)');
    g.addColorStop(1, 'rgba(232, 246, 255, 0)');
    return g;
  });
}

/**
 * Renders the v7.0 Dynamic Weather Engine visuals:
 * - 3-depth-plane slanted rain streaks + ground splash rings
 * - Multi-branch jagged illustrated lightning bolts + ground telegraph reticles
 * - 3-depth-plane tumbling snowflakes + breath puffs
 * - Layered volumetric fog mist ribbons
 * - Rising heat thermal updraft columns + glowing embers
 * - Curved wind gust stream ribbons
 */
export function drawWeatherEffects(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  const w = state.weather;
  const top = -view.worldOffsetY - 48;
  const spanY = GROUND_Y - top;
  const left = view.cameraX - 64;
  const width = view.width + 128;

  ensureWeatherGradCache(ctx);

  // 1. Heat Thermal Updrafts (drawn behind foreground precipitation)
  if (w.thermals.length > 0 && cachedThermalGrad) {
    ctx.save();
    for (let i = 0; i < w.thermals.length; i++) {
      const t = w.thermals[i];
      ctx.save();
      ctx.translate(t.x, GROUND_Y);
      ctx.scale(1, t.height);
      ctx.fillStyle = cachedThermalGrad;
      ctx.fillRect(0, -1, t.width, 1);
      ctx.restore();

      // Rising wavy shimmer ribbons
      ctx.strokeStyle = 'rgba(255, 224, 144, 0.45)';
      ctx.lineWidth = 1.4;
      for (let s = 0; s < 3; s++) {
        const sx = t.x + (t.width / 4) * (s + 1);
        ctx.beginPath();
        for (let dy = 0; dy <= t.height; dy += 12) {
          const wave = Math.sin(t.phase + dy * 0.08 + s * 1.9) * 3.2;
          const y = GROUND_Y - dy;
          if (dy === 0) ctx.moveTo(sx + wave, y);
          else ctx.lineTo(sx + wave, y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. Rain & Storm 3-Depth-Plane Precipitation
  if ((w.current === 'rain' || w.current === 'storm') && w.intensity > 0.04) {
    const isStorm = w.current === 'storm';
    const intensity = w.intensity;
    ctx.save();
    // Overcast storm wash
    ctx.fillStyle = isStorm
      ? `rgba(10, 18, 38, ${(0.28 * intensity).toFixed(3)})`
      : `rgba(18, 34, 62, ${(0.14 * intensity).toFixed(3)})`;
    ctx.fillRect(left, top, width, spanY + 12);

    const slant = (isStorm ? -44 : -22) + w.windVx * 0.42;
    const layers = isStorm ? STORM_LAYERS : RAIN_LAYERS;

    for (let l = 0; l < layers.length; l++) {
      const layer = layers[l];
      const count = Math.round(layer.baseCount * intensity);
      ctx.strokeStyle = layer.strokeStyle;
      ctx.lineWidth = layer.width;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const seed = i * 73 + l * 191;
        const speedX = -slant * 2.4 + (i % 4) * 14;
        const x =
          left +
          ((((seed * 19 - state.elapsed * speedX) % width) + width) % width);
        const y =
          top +
          ((((seed * 31 + state.elapsed * (layer.speedY + (i % 5) * 28)) % spanY) + spanY) % spanY);
        const dx = (slant / layer.speedY) * layer.len * 1.4;
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + layer.len);
      }
      ctx.stroke();
    }

    // Animated raindrop ground & platform splash crowns (ripple ring + popping micro-droplets)
    const splashCount = Math.round((isStorm ? 20 : 12) * intensity);
    ctx.strokeStyle = 'rgba(204, 240, 255, 0.58)';
    ctx.fillStyle = 'rgba(224, 248, 255, 0.82)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < splashCount; i++) {
      const rate = isStorm ? 4.4 : 3.6;
      const rawCycle = state.elapsed * rate + i * 0.37;
      const bucket = Math.floor(rawCycle);
      const cycle = rawCycle - bucket;
      const sx =
        left +
        ((((i * 67 + bucket * 97) % width) + width) % width);
      const rx = 1.6 + cycle * (isStorm ? 8.2 : 6.5);
      const ry = 0.6 + cycle * 2.1;
      ctx.globalAlpha = (1 - cycle) * 0.68;
      ctx.beginPath();
      ctx.ellipse(sx, GROUND_Y + 0.5, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Ballistic micro-droplet crown popping upward from impact
      if (cycle < 0.68) {
        const p = cycle / 0.68;
        const arcH = (isStorm ? 6.8 : 4.8) * p * (1 - p) * 4;
        const spread = 1.2 + p * (isStorm ? 5.6 : 4.0);
        const dropSz = Math.max(0.8, 1.5 * (1 - p * 0.55));
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.fillRect(sx - spread, GROUND_Y - arcH, dropSz, dropSz);
        ctx.fillRect(sx + spread, GROUND_Y - arcH * 0.92, dropSz, dropSz);
        ctx.fillRect(sx + ((i % 2 === 0 ? 1 : -1) * spread * 0.35), GROUND_Y - arcH * 1.18, dropSz * 0.85, dropSz * 0.85);
      }
    }

    // Elevated platform roof splashes so rain visibly impacts every ledge
    for (let pi = 0; pi < state.platforms.length; pi++) {
      const plat = state.platforms[pi];
      if (plat.x + plat.width < left || plat.x > left + width) continue;
      const pCount = Math.max(2, Math.min(4, Math.round((plat.width / 32) * intensity)));
      for (let j = 0; j < pCount; j++) {
        const rawCycle = state.elapsed * (isStorm ? 4.8 : 3.8) + pi * 0.71 + j * 0.43;
        const bucket = Math.floor(rawCycle);
        const cycle = rawCycle - bucket;
        const frac = (((pi * 31 + j * 53 + bucket * 29) % 100) + 100) % 100 / 100;
        const sx = plat.x + 3 + frac * Math.max(4, plat.width - 6);
        ctx.globalAlpha = (1 - cycle) * 0.65;
        ctx.beginPath();
        ctx.ellipse(sx, plat.y + 0.4, 1.2 + cycle * 4.8, 0.5 + cycle * 1.3, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (cycle < 0.62) {
          const p = cycle / 0.62;
          const arcH = 4.2 * p * (1 - p) * 4;
          const spread = 0.8 + p * 3.4;
          ctx.globalAlpha = (1 - p) * 0.8;
          ctx.fillRect(sx - spread, plat.y - arcH, 1.1, 1.1);
          ctx.fillRect(sx + spread, plat.y - arcH * 0.9, 1.1, 1.1);
        }
      }
    }
    ctx.restore();
  }

  // 3. Telegraphed Storm Lightning Strikes (crisp pixel ground static + ⚡ badge + forked bolt — zero vector ovals!)
  if (w.lightningStrikes.length > 0) {
    ctx.save();
    for (let i = 0; i < w.lightningStrikes.length; i++) {
      const bolt = w.lightningStrikes[i];
      const bx = Math.round(bolt.x);
      if (!bolt.active) {
        const urgency = 1 - Math.max(0, bolt.telegraphTimer / 1.15);
        const blink = Math.floor(state.elapsed * (12 + urgency * 20)) % 2 === 0;
        ctx.imageSmoothingEnabled = false;

        // Ground electric scorch strip + closing pixel brackets along GROUND_Y (no awkward ellipse!)
        const span = Math.max(8, Math.round(18 * (1 - urgency * 0.42)));
        ctx.fillStyle = '#0D1226';
        ctx.fillRect(bx - span - 1, GROUND_Y - 2, (span + 1) * 2, 4);
        ctx.fillStyle = blink ? '#FFF4A8' : '#58E8FF';
        ctx.fillRect(bx - span, GROUND_Y - 1, span * 2, 2);
        // Crisp corner bracket ticks on ground target
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(bx - span, GROUND_Y - 4, 2, 4);
        ctx.fillRect(bx + span - 2, GROUND_Y - 4, 2, 4);

        // Crackling rising pixel static sparks snapping upward from the ground target
        const sparkCount = 3 + Math.floor(urgency * 3);
        for (let s = 0; s < sparkCount; s++) {
          const spPhase = (state.elapsed * (5.5 + urgency * 4) + s * 0.37 + bolt.seed) % 1;
          const sx = bx + Math.round(Math.sin(bolt.seed * 7 + s * 3.1 + Math.floor(state.elapsed * 16)) * (span - 2));
          const sy = Math.round(GROUND_Y - 3 - spPhase * (14 + urgency * 18));
          ctx.fillStyle = s % 2 === 0 ? '#FFE858' : '#78F4FF';
          ctx.fillRect(sx, sy, 2, 2);
          if (spPhase < 0.45) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(sx + (s % 2 === 0 ? 1 : -1), sy - 2, 1, 2);
          }
        }

        // Flickering dashed stepped-leader preview line right before impact (urgency > 0.5)
        if (urgency > 0.5 && blink) {
          ctx.fillStyle = 'rgba(184, 242, 255, 0.58)';
          for (let ly = Math.round(top + 12); ly < GROUND_Y - 16; ly += 12) {
            const jx = Math.round(Math.sin(bolt.seed * 5.3 + ly * 0.14) * 5);
            ctx.fillRect(bx + jx, ly, 1, 5);
          }
        }

        // Crisp 16-bit floating ⚡ warning badge hovering cleanly above strike zone
        const badgeY = Math.round(GROUND_Y - 26 - Math.sin(state.elapsed * 10) * 1.5);
        ctx.fillStyle = '#0E1226';
        ctx.fillRect(bx - 6, badgeY - 7, 12, 13);
        ctx.fillStyle = blink ? '#FFE048' : '#FF5848';
        ctx.fillRect(bx - 5, badgeY - 6, 10, 11);
        ctx.fillStyle = '#121528';
        ctx.fillRect(bx - 4, badgeY - 5, 8, 9);
        // Pixel lightning glyph inside badge
        ctx.fillStyle = blink ? '#FFFFFF' : '#FFE858';
        ctx.fillRect(bx, badgeY - 4, 2, 3);
        ctx.fillRect(bx - 2, badgeY - 1, 4, 2);
        ctx.fillRect(bx - 1, badgeY + 1, 2, 3);
      } else {
        // Multi-branch forked illustrated lightning bolt + crisp pixel ground plasma burst
        const fade = Math.max(0, bolt.strikeTimer / 0.28);
        ctx.globalCompositeOperation = 'lighter';
        drawJaggedBolt(ctx, bolt.x, top, GROUND_Y, bolt.seed, 5.5, `rgba(96, 208, 255, ${(0.55 * fade).toFixed(3)})`);
        drawJaggedBolt(ctx, bolt.x, top, GROUND_Y, bolt.seed, 2.0, `rgba(255, 255, 240, ${(0.96 * fade).toFixed(3)})`);
        // Forked side branches splitting mid-sky
        const midY = top + (GROUND_Y - top) * 0.42;
        drawForkBranch(ctx, bolt.x + Math.sin(bolt.seed * 13.7 + 19.6) * 12, midY, -1, 34, bolt.seed + 3, fade);
        drawForkBranch(ctx, bolt.x + Math.sin(bolt.seed * 13.7 + 29.4) * 12, midY + 22, 1, 28, bolt.seed + 7, fade);

        // Crisp pixel ground plasma impact burst (horizontal shock bar + upward spark chevrons, no giant blurry circle!)
        ctx.globalCompositeOperation = 'source-over';
        ctx.imageSmoothingEnabled = false;
        const burstW = Math.round(18 + (1 - fade) * 16);
        ctx.fillStyle = `rgba(96, 224, 255, ${(0.75 * fade).toFixed(3)})`;
        ctx.fillRect(bx - burstW, GROUND_Y - 4, burstW * 2, 5);
        ctx.fillStyle = `rgba(255, 255, 232, ${(0.95 * fade).toFixed(3)})`;
        ctx.fillRect(bx - Math.round(burstW * 0.6), GROUND_Y - 6, Math.round(burstW * 1.2), 6);
        for (let k = -2; k <= 2; k++) {
          if (k === 0) continue;
          const sx = bx + k * Math.round(4 + (1 - fade) * 7);
          const sy = GROUND_Y - Math.round(6 + Math.abs(k) * 4 + (1 - fade) * 10);
          ctx.fillStyle = k % 2 === 0 ? '#FFE858' : '#78F8FF';
          ctx.fillRect(sx, sy, 2, 3);
        }
      }
    }
    ctx.restore();
  }

  // 4. 3-Depth-Plane Snowflakes (batched into 3 fills instead of 64 individual arc draws)
  if (w.current === 'snow' && w.intensity > 0.04) {
    const intensity = w.intensity;
    ctx.save();
    const flakes = Math.round(64 * intensity);
    for (let depth = 0; depth < 3; depth++) {
      const radius = 0.9 + depth * 0.75;
      const windX = (-w.windVx + 22) * (0.6 + depth * 0.35);
      const swayFreq = 1.8 + depth * 0.6;
      const swayAmp = 6 + depth * 4;
      const baseSpeedY = 24 + depth * 18;
      ctx.fillStyle = SNOW_DEPTH_COLORS[depth];
      ctx.beginPath();
      for (let i = depth; i < flakes; i += 3) {
        const speedY = baseSpeedY + (i % 4) * 5;
        const sway = Math.sin(state.elapsed * swayFreq + i * 1.3) * swayAmp;
        const x =
          left +
          ((((i * 47 + sway - state.elapsed * windX) % width) + width) % width);
        const y = top + ((((i * 31 + state.elapsed * speedY) % spanY) + spanY) % spanY);
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Volumetric Fog Ribbons (reuses cached local-space gradient)
  if (w.fogDensity > 0.05 && cachedFogGrad) {
    const fd = w.fogDensity;
    ctx.save();
    ctx.fillStyle = cachedFogGrad;
    for (let band = 0; band < 4; band++) {
      const y = GROUND_Y - 76 + band * 20;
      const speed = 12 + band * 7 + Math.abs(w.windVx) * 0.2;
      const offset = (state.elapsed * speed) % 140;
      ctx.save();
      ctx.translate(0, y);
      ctx.globalAlpha = fd * (0.18 + band * 0.045);
      const ry = 16 + band * 2;
      ctx.beginPath();
      for (let x = left - offset; x < left + width + 140; x += 140) {
        ctx.moveTo(x + 70 + 88, 0);
        ctx.ellipse(x + 70, 0, 88, ry, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 6. Rising Glowing Embers in Heat Regime (batched into 2 fills by color)
  if (w.heatShimmer > 0.05) {
    const hs = w.heatShimmer;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const embers = Math.round(34 * hs);
    for (let parity = 0; parity < 2; parity++) {
      ctx.fillStyle = EMBER_COLORS[parity];
      ctx.beginPath();
      for (let i = parity; i < embers; i += 2) {
        const sway = Math.sin(state.elapsed * 3.1 + i * 1.4) * 8;
        const x =
          left +
          ((((i * 53 + sway - state.elapsed * (24 + (i % 3) * 10)) % width) + width) % width);
        const y = top + ((((i * 37 - state.elapsed * (34 + (i % 4) * 14)) % spanY) + spanY) % spanY);
        const r = 1.1 + (i % 3) * 0.55;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // 7. Organic Translucent Breeze Wisps & Wind-Carried Flecks (World 8 gusts or strong storm wind)
  const effectiveWind = state.windActiveTimer > 0 ? state.windDirection * 78 : w.windVx;
  if (Math.abs(effectiveWind) > 32 || state.windTelegraphTimer > 0) {
    const dir = state.windTelegraphTimer > 0 ? (state.windDirection || -1) : Math.sign(effectiveWind);
    const strength = state.windTelegraphTimer > 0 ? 0.45 : Math.min(1, Math.abs(effectiveWind) / 110);
    const windGrads = dir > 0 ? cachedWindPosGrads : cachedWindNegGrads;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const lenIdx = i % 3;
      const cycleSpeed = 0.85 + lenIdx * 0.25;
      const phase = (state.elapsed * cycleSpeed + i * 0.29) % 1;
      const env = Math.sin(phase * Math.PI);
      const alpha = env * 0.24 * strength;
      if (alpha <= 0.015) continue;

      const xStart =
        dir > 0
          ? view.cameraX - 24 + phase * (view.width + 48)
          : view.cameraX + view.width + 24 - phase * (view.width + 48);
      const y = top + 34 + ((i * 31) % Math.max(60, spanY - 48));
      const len = WIND_LENGTHS[lenIdx];
      const waveY = Math.sin(state.elapsed * 3.5 + i) * 1.4;

      ctx.save();
      ctx.translate(xStart, y);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = windGrads[lenIdx];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dir * len, waveY);
      ctx.stroke();

      // Tiny wind-borne leaf / dust speck riding the breeze
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      ctx.fillStyle = '#F4F8FF';
      ctx.fillRect(0, -1, 2, 1);
      ctx.restore();
    }
    ctx.restore();
  }
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  bottomY: number,
  seed: number,
  lineWidth: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const segments = 10;
  let curX = x;
  ctx.moveTo(curX, topY);
  for (let s = 1; s < segments; s++) {
    const t = s / segments;
    const jitter = Math.sin(seed * 13.7 + s * 4.9) * 14;
    curX = x + jitter;
    ctx.lineTo(curX, topY + (bottomY - topY) * t);
  }
  ctx.lineTo(x, bottomY);
  ctx.stroke();
}

function drawForkBranch(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  dir: number,
  length: number,
  seed: number,
  fade: number,
): void {
  ctx.strokeStyle = `rgba(128, 226, 255, ${(0.72 * fade).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  let cx = startX;
  let cy = startY;
  for (let s = 1; s <= 4; s++) {
    cx += dir * (length * 0.22 + Math.abs(Math.sin(seed * 9.3 + s * 2.7)) * 4);
    cy += length * 0.24;
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
}

// Reusable tiny offscreen canvas for fast, Safari-safe optical defocus blur inside 2D screen raindrops
let rainBlurCanvas: HTMLCanvasElement | null = null;
let rainBlurCtx: CanvasRenderingContext2D | null = null;

function hash2D(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Dramatic screen-space camera-lens raindrops for 2D Canvas mode:
 * - Captures a low-res downscaled snapshot of the rendered frame for true localized optical blur
 * - Clips each convex teardrop/impact bead and draws the blurred, refracted scene inside it
 * - Renders initial glass impact splash rings, top-left specular glints, lower meniscus rims,
 *   and gravity-sliding drip trails leaving pinched-off micro-beads
 */
export function drawScreenRainLens2D(
  ctx: CanvasRenderingContext2D,
  state: GameState,
): void {
  const w = state.weather;
  const isRaining = w.current === 'rain' || w.current === 'storm';
  const activeRain = isRaining ? w.intensity : 0;
  const lingerWet = w.wetness > 0.14 ? (w.wetness - 0.14) * 0.48 : 0;
  const rainAmt = Math.max(0, Math.min(1, Math.max(activeRain, lingerWet)));
  if (rainAmt <= 0.03) return;

  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  if (cw <= 0 || ch <= 0) return;

  const isStorm = w.current === 'storm';
  const stormAmt = isStorm ? Math.max(0, Math.min(1, w.intensity)) : 0;
  const t = state.elapsed;
  const minDim = Math.min(cw, ch);

  // Downscale current rendered frame into reusable scratch canvas (~1/10 scale) for smooth lens defocus blur
  let hasBlurSnapshot = false;
  if (typeof document !== 'undefined') {
    if (!rainBlurCanvas) {
      rainBlurCanvas = document.createElement('canvas');
      rainBlurCtx = rainBlurCanvas.getContext('2d');
    }
    if (rainBlurCanvas && rainBlurCtx) {
      const bw = Math.max(40, Math.min(180, Math.round(cw / 10)));
      const bh = Math.max(40, Math.min(180, Math.round(ch / 10)));
      if (rainBlurCanvas.width !== bw || rainBlurCanvas.height !== bh) {
        rainBlurCanvas.width = bw;
        rainBlurCanvas.height = bh;
      }
      rainBlurCtx.imageSmoothingEnabled = true;
      rainBlurCtx.drawImage(ctx.canvas, 0, 0, bw, bh);
      hasBlurSnapshot = true;
    }
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;

  const drawOpticalDrop = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    alpha: number,
    impactPhase: number,
  ) => {
    if (alpha <= 0.02 || rx < 1.5) return;

    // 1. Fresh impact splash burst ring + micro-droplets right when drop hits the lens
    if (impactPhase > 0 && impactPhase < 1) {
      const ringAlpha = (1 - impactPhase) * alpha * 0.72;
      const ringR = rx * (0.85 + impactPhase * 2.15);
      ctx.save();
      ctx.strokeStyle = `rgba(210, 242, 255, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, minDim * 0.0022 * (1 - impactPhase * 0.5));
      ctx.beginPath();
      ctx.ellipse(cx, cy, ringR, ringR * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(225, 248, 255, ${(ringAlpha * 0.9).toFixed(3)})`;
      for (let s = 0; s < 4; s++) {
        const ang = s * 1.5708 + (cx * 0.03);
        const sr = ringR * 1.08;
        const dr = Math.max(1.1, rx * 0.16 * (1 - impactPhase * 0.6));
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * sr, cy + Math.sin(ang) * sr, dr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Convex blurred & refracted water lens bead
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    if (hasBlurSnapshot && rainBlurCanvas) {
      // Slight lens magnification + inverted vertical refraction shift inside the droplet
      const zoom = 1.08;
      const shiftX = (cx - cw * 0.5) * -0.025;
      const shiftY = ry * 0.45;
      const dw = cw * zoom;
      const dh = ch * zoom;
      const dx = cx - (cx / cw) * dw + shiftX;
      const dy = cy - (cy / ch) * dh + shiftY;
      ctx.drawImage(rainBlurCanvas, dx, dy, dw, dh);
      // Slight translucent water tint for optical depth
      ctx.fillStyle = 'rgba(170, 218, 255, 0.11)';
      ctx.fillRect(cx - rx - 1, cy - ry - 1, rx * 2 + 2, ry * 2 + 2);
    } else {
      ctx.fillStyle = 'rgba(180, 224, 255, 0.24)';
      ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    }

    // Subtle dark lower meniscus crescent for 3D bubble thickness
    ctx.strokeStyle = 'rgba(12, 28, 56, 0.34)';
    ctx.lineWidth = Math.max(1.2, rx * 0.22);
    ctx.beginPath();
    ctx.arc(cx, cy + ry * 0.08, Math.max(rx, ry) * 0.92, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();

    // Bright top-left sky specular catchlight
    ctx.fillStyle = 'rgba(242, 252, 255, 0.82)';
    ctx.beginPath();
    ctx.ellipse(
      cx - rx * 0.30,
      cy - ry * 0.32,
      Math.max(1.2, rx * 0.28),
      Math.max(1.0, ry * 0.18),
      -0.45,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    // Crisp thin Fresnel rim around the droplet
    ctx.save();
    ctx.strokeStyle = `rgba(205, 240, 255, ${(alpha * 0.42).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.0, minDim * 0.0014);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  // Layer A: Dramatic static impact droplets hitting the lens, splashing, blurring & evaporating
  const staticCount = Math.round((22 + stormAmt * 16) * rainAmt);
  for (let i = 0; i < staticCount; i++) {
    const speed = 0.24 + hash2D(i * 17 + 3) * 0.22;
    const rawCycle = t * speed + hash2D(i * 31 + 7) * 9.0;
    const bucket = Math.floor(rawCycle);
    const cycle = rawCycle - bucket;

    const u = 0.04 + hash2D(bucket * 53 + i * 19 + 1) * 0.92;
    const v = 0.06 + hash2D(bucket * 29 + i * 43 + 5) * 0.88;
    const cx = u * cw;
    const cy = v * ch;

    // Slight relief right over the hero so obstacles remain readable
    const heroDist = Math.hypot((u - 0.30) * 1.4, (v - 0.62) * 1.8);
    const relief = heroDist < 0.28 ? 0.62 : 1.0;

    const fadeIn = Math.min(1, cycle / 0.05);
    const fadeOut = cycle > 0.62 ? Math.max(0, 1 - (cycle - 0.62) / 0.34) : 1;
    const alpha = fadeIn * fadeOut * rainAmt * relief * 0.92;

    const baseR = minDim * (0.012 + hash2D(bucket * 11 + i * 37) * (0.018 + stormAmt * 0.006));
    const swell = 0.82 + 0.24 * Math.min(1, cycle / 0.14);
    const rx = baseR * swell;
    const ry = rx * (1.14 + hash2D(i * 7 + bucket) * 0.16);
    const impactPhase = cycle < 0.16 ? cycle / 0.16 : -1;

    drawOpticalDrop(cx, cy, rx, ry, alpha, impactPhase);
  }

  // Layer B: Heavy gravity-sliding drips with organic wobble & pinched-off micro-bead trails
  const dripCount = Math.round((8 + stormAmt * 7) * rainAmt);
  const windShift = (w.windVx / 140) * cw * 0.04;
  for (let i = 0; i < dripCount; i++) {
    const rate = 0.16 + hash2D(i * 41 + 9) * 0.14 + stormAmt * 0.05;
    const rawPhase = t * rate + hash2D(i * 61 + 2) * 5.0;
    const bucket = Math.floor(rawPhase);
    const p = rawPhase - bucket;

    // Stick-slip gravity progression down the lens
    const slideY = p + Math.sin(p * Math.PI * 4 + i) * 0.032;
    const baseX = (0.05 + hash2D(bucket * 37 + i * 23) * 0.90) * cw;
    const wiggle = Math.sin(slideY * 14 + i * 2.1) * minDim * 0.012 + windShift * slideY;
    const cx = baseX + wiggle;
    const cy = (0.04 + slideY * 0.94) * ch;

    const fade = Math.min(1, p / 0.08) * (p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1);
    const alpha = fade * rainAmt * 0.95;
    const rx = minDim * (0.014 + hash2D(bucket * 13 + i * 29) * 0.011);
    const ry = rx * 1.38;

    // Pinched-off micro-beads trailing above the sliding drop
    for (let k = 1; k <= 4; k++) {
      const tp = slideY - k * 0.055;
      if (tp <= 0.01) continue;
      const tFade = (1 - k * 0.20) * alpha * 0.78;
      const tx = baseX + Math.sin(tp * 14 + i * 2.1) * minDim * 0.012 + windShift * tp;
      const ty = (0.04 + tp * 0.94) * ch;
      const tr = rx * (0.46 - k * 0.06);
      drawOpticalDrop(tx, ty, tr, tr * 1.15, tFade, -1);
    }

    drawOpticalDrop(cx, cy, rx, ry, alpha, p < 0.07 ? p / 0.07 : -1);
  }

  ctx.restore();
}
