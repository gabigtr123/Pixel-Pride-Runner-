import { FALL_GRAVITY, GRAVITY, GROUND_Y, MAX_FLOATING_TEXTS } from '../../constants';
import type { GameState } from '../../types';
import {
  projectPointToScreen,
  worldYFrom2D,
  type Camera3DFrame,
} from './math3d';
import type { Sky3DParams, VoxelSceneBatch } from './webgl3dRenderer';

interface SortableBox {
  depth: number;
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  r: number;
  g: number;
  b: number;
}

const fallbackBoxes: SortableBox[] = [];

/**
 * Software Canvas 2D 3D-perspective fallback renderer used only if WebGL2 is unavailable
 * (e.g. legacy browsers or headless test environments). Draws sky dome gradient and
 * depth-sorted perspective-projected 3D shaded voxel boxes so 3D Mode works everywhere.
 */
export function renderBatchCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  batch: VoxelSceneBatch,
  camera: Camera3DFrame,
  sky: Sky3DParams,
  width: number,
  height: number,
): void {
  const toCss = (r: number, g: number, b: number) =>
    `rgb(${Math.round(Math.max(0, Math.min(1, r)) * 255)},${Math.round(Math.max(0, Math.min(1, g)) * 255)},${Math.round(Math.max(0, Math.min(1, b)) * 255)})`;

  // 1. Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, toCss(sky.skyTop.r, sky.skyTop.g, sky.skyTop.b));
  grad.addColorStop(0.55, toCss(sky.skyMid.r, sky.skyMid.g, sky.skyMid.b));
  grad.addColorStop(1, toCss(sky.skyHorizon.r, sky.skyHorizon.g, sky.skyHorizon.b));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Gather projected boxes and sort back-to-front
  fallbackBoxes.length = 0;
  const stride = 16;
  const collect = (buf: Float32Array, count: number) => {
    for (let i = 0; i < count; i++) {
      const o = i * stride;
      const wx = buf[o + 3];
      const wy = buf[o + 7];
      const wz = buf[o + 11];
      const proj = projectPointToScreen(camera.viewProj, wx, wy, wz, width, height);
      if (!proj.visible) continue;
      const sx = Math.hypot(buf[o], buf[o + 4], buf[o + 8]) * proj.scale;
      const sy = Math.hypot(buf[o + 1], buf[o + 5], buf[o + 9]) * proj.scale;
      if (sx < 0.7 && sy < 0.7) continue;
      fallbackBoxes.push({
        depth: proj.depth,
        cx: proj.x,
        cy: proj.y,
        sx,
        sy,
        r: buf[o + 12],
        g: buf[o + 13],
        b: buf[o + 14],
      });
    }
  };
  collect(batch.boxData, batch.boxCount);
  collect(batch.pyramidData, batch.pyramidCount);
  collect(batch.prismData, batch.prismCount);

  fallbackBoxes.sort((a, b) => b.depth - a.depth);
  for (let i = 0; i < fallbackBoxes.length; i++) {
    const b = fallbackBoxes[i];
    const x0 = b.cx - b.sx * 0.5;
    const y0 = b.cy - b.sy * 0.5;
    // Front face
    ctx.fillStyle = toCss(b.r * 0.92, b.g * 0.92, b.b * 0.92);
    ctx.fillRect(x0, y0, Math.max(1, b.sx), Math.max(1, b.sy));
    // Bright top bevel
    ctx.fillStyle = toCss(Math.min(1, b.r * 1.15), Math.min(1, b.g * 1.15), Math.min(1, b.b * 1.15));
    ctx.fillRect(x0, y0, Math.max(1, b.sx), Math.max(1, b.sy * 0.22));
  }
}

function drawOverlayArrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  label?: string,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(11, len * 0.32);

  ctx.strokeStyle = 'rgba(8, 12, 28, 0.9)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * head * 0.55, y1 - uy * head + ux * head * 0.55);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head + uy * head * 0.55, y1 - uy * head - ux * head * 0.55);
  ctx.stroke();

  if (label) {
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#080C1C';
    ctx.fillText(label, x1 + 6, y1 + 4);
    ctx.fillStyle = color;
    ctx.fillText(label, x1 + 5, y1 + 3);
  }
}

/**
 * Renders razor-sharp screen-space & 3D-projected overlays atop the WebGL2 3D viewport:
 * - 3D-projected floating score/combat popups
 * - 3D-projected Storm Lightning telegraph brackets & forked bolts
 * - 3D-projected Scientific Physics Lab force vectors & parabolic jump arc
 * - Peripheral speed lines, Apex Flow Overdrive golden rim, lightning flash & low-HP vignette
 */
export function render3DScreenOverlay(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  camera: Camera3DFrame,
  width: number,
  height: number,
  opts: {
    neonTheme: boolean;
    showPhysicsVectors: boolean;
    clearCanvas: boolean;
  },
): void {
  if (opts.clearCanvas) {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.save();

  // 1. 3D-Projected Storm Lightning Telegraphs & Forked Bolts
  for (let i = 0; i < state.weather.lightningStrikes.length; i++) {
    const ls = state.weather.lightningStrikes[i];
    const groundPt = projectPointToScreen(camera.viewProj, ls.x, 2, 0, width, height);
    const skyPt = projectPointToScreen(camera.viewProj, ls.x, 195, -4, width, height);
    if (!groundPt.visible && !skyPt.visible) continue;

    if (ls.active) {
      ctx.strokeStyle = 'rgba(130, 240, 255, 0.5)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(skyPt.x, skyPt.y);
      const segs = 7;
      for (let s = 1; s < segs; s++) {
        const f = s / segs;
        const jx = Math.sin(ls.seed * 3.1 + s * 11.7) * 16;
        ctx.lineTo(skyPt.x + (groundPt.x - skyPt.x) * f + jx, skyPt.y + (groundPt.y - skyPt.y) * f);
      }
      ctx.lineTo(groundPt.x, groundPt.y);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    } else if (ls.telegraphTimer > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 26);
      const r = Math.max(14, 24 * groundPt.scale * 0.45);
      ctx.strokeStyle = `rgba(255, 228, 92, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(groundPt.x - r, groundPt.y - r * 0.5, r * 2, r);
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFE85C';
      ctx.fillText('⚡', groundPt.x, groundPt.y - r * 0.65);
    }
  }

  // 2. 3D-Projected Floating Score & Combat Popups
  ctx.textAlign = 'center';
  const fontPx = Math.max(11, Math.min(18, Math.round(height * 0.028)));
  ctx.font = `bold ${fontPx}px "Press Start 2P", monospace`;
  for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
    const ft = state.floatingTexts[i];
    if (!ft || !ft.active) continue;
    const p = projectPointToScreen(camera.viewProj, ft.x, worldYFrom2D(ft.y) + 8, 2, width, height);
    if (!p.visible) continue;
    const alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.05, ft.maxLife)));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#080C1C';
    ctx.fillText(ft.text, p.x + 2, p.y + 2);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;

  // 3. 3D-Projected Scientific Physics Lab Overlay (force vectors + 3D parabolic jump arc!)
  if (opts.showPhysicsVectors) {
    const p = state.player;
    const pt = state.physicsTelemetry;
    const wx = p.x + p.width * 0.5;
    const wy = worldYFrom2D(p.y - p.height * 0.5);
    const feetY = worldYFrom2D(p.y);
    const centerPt = projectPointToScreen(camera.viewProj, wx, wy, 4, width, height);

    if (centerPt.visible) {
      // Parabolic jump trajectory projected right into 3D world space!
      if (!p.onGround && p.dashTimer <= 0 && !p.koActive) {
        const g = p.vy < 0 ? GRAVITY : FALL_GRAVITY;
        ctx.fillStyle = 'rgba(120, 240, 255, 0.85)';
        for (let step = 1; step <= 11; step++) {
          const t = step * 0.045;
          const arcX = wx + state.speed * t * 0.32;
          const arcY2d = p.y + p.vy * t + 0.5 * g * t * t;
          if (arcY2d > GROUND_Y) break;
          const dotPt = projectPointToScreen(camera.viewProj, arcX, worldYFrom2D(arcY2d), 3, width, height);
          if (!dotPt.visible) continue;
          ctx.beginPath();
          ctx.arc(dotPt.x, dotPt.y, step % 2 === 0 ? 4.0 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Velocity v (cyan)
      const vTip = projectPointToScreen(
        camera.viewProj,
        wx + Math.max(-42, Math.min(42, (state.speed + p.vxImpulse) * 0.14)),
        wy - Math.max(-36, Math.min(36, p.vy * 0.095)),
        4,
        width,
        height,
      );
      if (vTip.visible) drawOverlayArrow(ctx, centerPt.x, centerPt.y, vTip.x, vTip.y, '#58F0FF', 'v');

      // Gravity mg (gold)
      const mgTip = projectPointToScreen(camera.viewProj, wx, wy - 18, 4, width, height);
      if (mgTip.visible) drawOverlayArrow(ctx, centerPt.x, centerPt.y, mgTip.x, mgTip.y, '#FFE05C', 'mg');

      // Ground Normal N (emerald)
      if (p.onGround) {
        const feetPt = projectPointToScreen(camera.viewProj, wx, feetY, 4, width, height);
        const nTip = projectPointToScreen(camera.viewProj, wx, feetY + 16, 4, width, height);
        if (feetPt.visible && nTip.visible) {
          drawOverlayArrow(ctx, feetPt.x, feetPt.y, nTip.x, nTip.y, '#78F0A8', 'N');
        }
      }

      // Aerodynamic Drag Fd (coral-red, raised slightly above scarf for clear separation)
      const dragLen = Math.min(28, pt.dragForceN * 0.32);
      if (dragLen >= 3) {
        const fdOrigin = projectPointToScreen(camera.viewProj, wx, wy + 8, 4, width, height);
        const fdTip = projectPointToScreen(camera.viewProj, wx - dragLen, wy + 8, 4, width, height);
        if (fdOrigin.visible && fdTip.visible) {
          drawOverlayArrow(ctx, fdOrigin.x, fdOrigin.y, fdTip.x, fdTip.y, '#FF6878', 'Fd');
        }
      }
    }
  }

  // 4. Screen-Space Juice: Speed Lines, Apex Flow Overdrive Rim, Lightning Flash & Low-HP Pulse
  const speedRatio = Math.max(0, Math.min(1, (state.speed - 210) / 85));
  const flowOn = state.flowOverdriveTimer > 0;
  if (state.phase === 'playing' && (speedRatio > 0.12 || flowOn || state.player.dashTimer > 0)) {
    const lineCount = flowOn ? 18 : Math.round(6 + speedRatio * 10);
    ctx.strokeStyle = flowOn
      ? 'rgba(255, 224, 92, 0.36)'
      : opts.neonTheme
        ? 'rgba(0, 245, 255, 0.3)'
        : 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2;
    for (let i = 0; i < lineCount; i++) {
      const seed = (i * 97 + Math.floor(state.elapsed * 24) * 31) % 100;
      const y = (seed / 100) * height;
      const edgeBand = y < height * 0.22 || y > height * 0.78;
      if (!edgeBand && i % 2 === 0) continue;
      const xStart = width - ((state.elapsed * 900 + i * 173) % (width * 0.45));
      const segLen = 36 + (i % 4) * 24;
      ctx.beginPath();
      ctx.moveTo(xStart, y);
      ctx.lineTo(xStart - segLen, y);
      ctx.stroke();
    }
  }

  if (flowOn) {
    const pulse = 0.22 + 0.12 * Math.sin(state.elapsed * 9);
    ctx.strokeStyle = `rgba(255, 224, 92, ${pulse})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, width - 10, height - 10);
  }

  if (state.weather.lightningFlash > 0.02) {
    ctx.fillStyle = `rgba(225, 245, 255, ${state.weather.lightningFlash * 0.32})`;
    ctx.fillRect(0, 0, width, height);
  }

  if (state.phase === 'playing' && state.player.hp === 1) {
    const pulse = 0.14 + 0.1 * Math.sin(state.elapsed * 7);
    ctx.strokeStyle = `rgba(232, 48, 72, ${pulse})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, width - 10, height - 10);
  }

  ctx.restore();
}
