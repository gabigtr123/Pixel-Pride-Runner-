import { GROUND_Y } from '../constants';
import type { GameState, RenderViewport } from '../types';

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

  // 1. Heat Thermal Updrafts (drawn behind foreground precipitation)
  if (w.thermals.length > 0) {
    ctx.save();
    for (let i = 0; i < w.thermals.length; i++) {
      const t = w.thermals[i];
      const grad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y - t.height);
      grad.addColorStop(0, 'rgba(255, 132, 48, 0.32)');
      grad.addColorStop(0.55, 'rgba(255, 198, 92, 0.16)');
      grad.addColorStop(1, 'rgba(255, 224, 140, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(t.x, GROUND_Y - t.height, t.width, t.height);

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
    const layers = [
      { count: Math.round((isStorm ? 36 : 22) * intensity), len: isStorm ? 10 : 7, speedY: 220, alpha: 0.28, width: 0.8 },
      { count: Math.round((isStorm ? 42 : 26) * intensity), len: isStorm ? 14 : 10, speedY: 310, alpha: 0.48, width: 1.1 },
      { count: Math.round((isStorm ? 22 : 14) * intensity), len: isStorm ? 20 : 14, speedY: 420, alpha: 0.65, width: 1.5 },
    ];

    for (let l = 0; l < layers.length; l++) {
      const layer = layers[l];
      ctx.strokeStyle = `rgba(190, 232, 255, ${layer.alpha})`;
      ctx.lineWidth = layer.width;
      ctx.beginPath();
      for (let i = 0; i < layer.count; i++) {
        const seed = i * 73 + l * 191;
        const speedX = -slant * 2.4 + (i % 4) * 14;
        const x =
          view.cameraX +
          ((((seed * 19 - state.elapsed * speedX) % view.width) + view.width) % view.width);
        const y =
          top +
          ((((seed * 31 + state.elapsed * (layer.speedY + (i % 5) * 28)) % spanY) + spanY) % spanY);
        const dx = (slant / layer.speedY) * layer.len * 1.4;
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + layer.len);
      }
      ctx.stroke();
    }

    // Animated raindrop ground splash rings
    const splashCount = Math.round((isStorm ? 14 : 8) * intensity);
    ctx.strokeStyle = 'rgba(204, 240, 255, 0.52)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < splashCount; i++) {
      const cycle = (state.elapsed * 3.6 + i * 0.37) % 1;
      const sx =
        view.cameraX +
        ((((i * 67 + Math.floor(state.elapsed * 3.6 + i * 0.37) * 97) % view.width) + view.width) % view.width);
      const rx = 1.5 + cycle * 6.5;
      const ry = 0.6 + cycle * 1.8;
      ctx.globalAlpha = (1 - cycle) * 0.6;
      ctx.beginPath();
      ctx.ellipse(sx, GROUND_Y + 0.5, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Telegraphed Storm Lightning Strikes (reticle -> multi-branch glowing bolt)
  if (w.lightningStrikes.length > 0) {
    ctx.save();
    for (let i = 0; i < w.lightningStrikes.length; i++) {
      const bolt = w.lightningStrikes[i];
      if (!bolt.active) {
        // Pulsing danger reticle on the ground + vertical ion column
        const urgency = 1 - Math.max(0, bolt.telegraphTimer / 1.15);
        const pulse = 0.55 + 0.45 * Math.sin(state.elapsed * (16 + urgency * 24));
        const colGrad = ctx.createLinearGradient(0, top, 0, GROUND_Y);
        colGrad.addColorStop(0, 'rgba(120, 232, 255, 0)');
        colGrad.addColorStop(1, `rgba(255, 240, 128, ${(0.24 * urgency * pulse).toFixed(3)})`);
        ctx.fillStyle = colGrad;
        ctx.fillRect(bolt.x - 10, top, 20, spanY);

        ctx.strokeStyle = `rgba(255, 232, 92, ${(0.5 + urgency * 0.5).toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(bolt.x, GROUND_Y, 18 * (1 - urgency * 0.35), 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Multi-branch illustrated electric bolt
        const fade = Math.max(0, bolt.strikeTimer / 0.28);
        ctx.globalCompositeOperation = 'lighter';
        // Outer blue glow
        drawJaggedBolt(ctx, bolt.x, top, GROUND_Y, bolt.seed, 7, `rgba(96, 208, 255, ${(0.55 * fade).toFixed(3)})`);
        // Crisp white-gold core
        drawJaggedBolt(ctx, bolt.x, top, GROUND_Y, bolt.seed, 2.4, `rgba(255, 255, 240, ${(0.95 * fade).toFixed(3)})`);
        // Ground impact flare
        const flare = ctx.createRadialGradient(bolt.x, GROUND_Y, 2, bolt.x, GROUND_Y, 34);
        flare.addColorStop(0, `rgba(255, 255, 230, ${(0.9 * fade).toFixed(3)})`);
        flare.addColorStop(0.5, `rgba(110, 224, 255, ${(0.45 * fade).toFixed(3)})`);
        flare.addColorStop(1, 'rgba(110, 224, 255, 0)');
        ctx.fillStyle = flare;
        ctx.beginPath();
        ctx.arc(bolt.x, GROUND_Y, 34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 4. 3-Depth-Plane Snowflakes
  if (w.current === 'snow' && w.intensity > 0.04) {
    const intensity = w.intensity;
    ctx.save();
    const flakes = Math.round(64 * intensity);
    for (let i = 0; i < flakes; i++) {
      const depth = i % 3; // 0 = far, 1 = mid, 2 = near
      const speedY = 24 + depth * 18 + (i % 4) * 5;
      const sway = Math.sin(state.elapsed * (1.8 + depth * 0.6) + i * 1.3) * (6 + depth * 4);
      const windX = (-w.windVx + 22) * (0.6 + depth * 0.35);
      const x =
        view.cameraX +
        ((((i * 47 + sway - state.elapsed * windX) % view.width) + view.width) % view.width);
      const y = top + ((((i * 31 + state.elapsed * speedY) % spanY) + spanY) % spanY);
      const radius = 0.9 + depth * 0.75;
      ctx.fillStyle = depth === 2 ? 'rgba(255, 255, 255, 0.92)' : `rgba(214, 240, 255, ${(0.42 + depth * 0.22).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Volumetric Fog Ribbons
  if (w.fogDensity > 0.05) {
    const fd = w.fogDensity;
    ctx.save();
    for (let band = 0; band < 4; band++) {
      const y = GROUND_Y - 76 + band * 20;
      const speed = 12 + band * 7 + Math.abs(w.windVx) * 0.2;
      const offset = (state.elapsed * speed) % 140;
      const grad = ctx.createLinearGradient(0, y - 14, 0, y + 18);
      grad.addColorStop(0, 'rgba(218, 234, 248, 0)');
      grad.addColorStop(0.5, `rgba(220, 236, 250, ${(fd * (0.18 + band * 0.045)).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(218, 234, 248, 0)');
      ctx.fillStyle = grad;
      for (let x = left - offset; x < left + width + 140; x += 140) {
        ctx.beginPath();
        ctx.ellipse(x + 70, y, 88, 16 + band * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 6. Rising Glowing Embers in Heat Regime
  if (w.heatShimmer > 0.05) {
    const hs = w.heatShimmer;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const embers = Math.round(34 * hs);
    for (let i = 0; i < embers; i++) {
      const sway = Math.sin(state.elapsed * 3.1 + i * 1.4) * 8;
      const x =
        view.cameraX +
        ((((i * 53 + sway - state.elapsed * (24 + (i % 3) * 10)) % view.width) + view.width) % view.width);
      const y = top + ((((i * 37 - state.elapsed * (34 + (i % 4) * 14)) % spanY) + spanY) % spanY);
      const r = 1.1 + (i % 3) * 0.55;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 96, 0.85)' : 'rgba(255, 108, 44, 0.78)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 7. Organic Translucent Breeze Wisps & Wind-Carried Flecks (World 8 gusts or strong storm wind)
  const effectiveWind = state.windActiveTimer > 0 ? state.windDirection * 78 : w.windVx;
  if (Math.abs(effectiveWind) > 32 || state.windTelegraphTimer > 0) {
    const dir = state.windTelegraphTimer > 0 ? (state.windDirection || -1) : Math.sign(effectiveWind);
    const strength = state.windTelegraphTimer > 0 ? 0.45 : Math.min(1, Math.abs(effectiveWind) / 110);
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const cycleSpeed = 0.85 + (i % 3) * 0.25;
      const phase = (state.elapsed * cycleSpeed + i * 0.29) % 1;
      const env = Math.sin(phase * Math.PI);
      const alpha = env * 0.24 * strength;
      if (alpha <= 0.015) continue;

      const xStart =
        dir > 0
          ? view.cameraX - 24 + phase * (view.width + 48)
          : view.cameraX + view.width + 24 - phase * (view.width + 48);
      const y = top + 34 + ((i * 31) % Math.max(60, spanY - 48));
      const len = 18 + (i % 3) * 10;
      const xEnd = xStart - dir * len;

      const grad = ctx.createLinearGradient(xStart, y, xEnd, y);
      grad.addColorStop(0, `rgba(232, 246, 255, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(232, 246, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xStart, y);
      ctx.lineTo(xEnd, y + Math.sin(state.elapsed * 3.5 + i) * 1.4);
      ctx.stroke();

      // Tiny wind-borne leaf / dust speck riding the breeze
      ctx.fillStyle = `rgba(244, 248, 255, ${(alpha * 1.4).toFixed(3)})`;
      ctx.fillRect(Math.round(xStart), Math.round(y - 1), 2, 1);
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
