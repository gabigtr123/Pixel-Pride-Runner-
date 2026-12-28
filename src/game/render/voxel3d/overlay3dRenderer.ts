import { FALL_GRAVITY, GRAVITY, GROUND_Y, MAX_FLOATING_TEXTS } from '../../constants';
import type { GameState } from '../../types';
import {
  projectPointToScreen,
  worldYFrom2D,
  type Camera3DFrame,
  type ScreenProjection,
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

const fallbackFloors: SortableBox[] = [];
const fallbackBoxes: SortableBox[] = [];

// Reusable projection scratch structs to avoid per-frame allocations
const _p0: ScreenProjection = { x: 0, y: 0, depth: 1, scale: 1, visible: false };
const _p1: ScreenProjection = { x: 0, y: 0, depth: 1, scale: 1, visible: false };
const _p2: ScreenProjection = { x: 0, y: 0, depth: 1, scale: 1, visible: false };

function rgbCss(r: number, g: number, b: number): string {
  const ri = Math.round(Math.max(0, Math.min(1, r)) * 255);
  const gi = Math.round(Math.max(0, Math.min(1, g)) * 255);
  const bi = Math.round(Math.max(0, Math.min(1, b)) * 255);
  return `rgb(${ri},${gi},${bi})`;
}

/**
 * Software Canvas 2D 3D-perspective fallback renderer used only if WebGL2 is unavailable
 * (e.g. legacy browsers or headless test environments). Draws sky dome gradient, background
 * floor planes first (preventing single-centroid sorting pops), and depth-sorted 3D voxels.
 */
export function renderBatchCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  batch: VoxelSceneBatch,
  camera: Camera3DFrame,
  sky: Sky3DParams,
  width: number,
  height: number,
): void {
  // 1. Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, rgbCss(sky.skyTop.r, sky.skyTop.g, sky.skyTop.b));
  grad.addColorStop(0.55, rgbCss(sky.skyMid.r, sky.skyMid.g, sky.skyMid.b));
  grad.addColorStop(1, rgbCss(sky.skyHorizon.r, sky.skyHorizon.g, sky.skyHorizon.b));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Gather projected boxes, separating giant flat floor planes from normal 3D voxels
  fallbackFloors.length = 0;
  fallbackBoxes.length = 0;
  const stride = 16;
  const focalY = camera.proj[5];

  const collect = (buf: Float32Array, count: number) => {
    for (let i = 0; i < count; i++) {
      const o = i * stride;
      const wx = buf[o + 3];
      const wy = buf[o + 7];
      const wz = buf[o + 11];
      const proj = projectPointToScreen(camera.viewProj, wx, wy, wz, width, height, focalY, _p0);
      if (!proj.visible) continue;
      const rawW = Math.hypot(buf[o], buf[o + 4], buf[o + 8]);
      const rawH = Math.hypot(buf[o + 1], buf[o + 5], buf[o + 9]);
      const sx = rawW * proj.scale;
      const sy = rawH * proj.scale;
      if (sx < 0.7 && sy < 0.7) continue;

      const entry: SortableBox = {
        depth: proj.depth,
        cx: proj.x,
        cy: proj.y,
        sx,
        sy,
        r: buf[o + 12],
        g: buf[o + 13],
        b: buf[o + 14],
      };

      // Giant ground/river/valley slabs always draw behind track & gameplay entities
      if (rawW > 500 && rawH <= 6 && wy < -14) {
        fallbackFloors.push(entry);
      } else {
        fallbackBoxes.push(entry);
      }
    }
  };
  collect(batch.boxData, batch.boxCount);
  collect(batch.pyramidData, batch.pyramidCount);
  collect(batch.prismData, batch.prismCount);

  const drawList = (list: SortableBox[]) => {
    list.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const x0 = b.cx - b.sx * 0.5;
      const y0 = b.cy - b.sy * 0.5;
      ctx.fillStyle = rgbCss(b.r * 0.92, b.g * 0.92, b.b * 0.92);
      ctx.fillRect(x0, y0, Math.max(1, b.sx), Math.max(1, b.sy));
      ctx.fillStyle = rgbCss(Math.min(1, b.r * 1.15), Math.min(1, b.g * 1.15), Math.min(1, b.b * 1.15));
      ctx.fillRect(x0, y0, Math.max(1, b.sx), Math.max(1, b.sy * 0.22));
    }
  };

  drawList(fallbackFloors);
  drawList(fallbackBoxes);
}

function drawOverlayArrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  uiScale: number,
  label?: string,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 6 * uiScale) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(11 * uiScale, len * 0.32);

  ctx.strokeStyle = 'rgba(8, 12, 28, 0.9)';
  ctx.lineWidth = 4.2 * uiScale;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2 * uiScale;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * head * 0.55, y1 - uy * head + ux * head * 0.55);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head + uy * head * 0.55, y1 - uy * head - ux * head * 0.55);
  ctx.stroke();

  if (label) {
    const fpx = Math.round(11 * uiScale);
    ctx.font = `bold ${fpx}px monospace`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#080C1C';
    ctx.fillText(label, x1 + 6 * uiScale, y1 + 4 * uiScale);
    ctx.fillStyle = color;
    ctx.fillText(label, x1 + 5 * uiScale, y1 + 3 * uiScale);
  }
}

/**
 * Renders DPR-calibrated screen-space & 3D-projected overlays atop the WebGL2 3D viewport:
 * - 3D-projected Swooper & Boss charge '!' telegraph warning badges
 * - 3D-projected floating score/combat popups
 * - 3D-projected Storm Lightning telegraph brackets & forked bolts
 * - 3D-projected Scientific Physics Lab force vectors, center-of-mass crosshair, debris vectors & jump arc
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
    dpr?: number;
  },
): void {
  if (opts.clearCanvas) {
    ctx.clearRect(0, 0, width, height);
  }

  const uiScale = Math.max(1, Math.min(2.5, opts.dpr ?? 1));
  const focalY = camera.proj[5];

  ctx.save();

  // 1. 3D-Projected Storm Lightning Telegraphs & Forked Bolts
  for (let i = 0; i < state.weather.lightningStrikes.length; i++) {
    const ls = state.weather.lightningStrikes[i];
    const groundPt = projectPointToScreen(camera.viewProj, ls.x, 2, 0, width, height, focalY, _p0);
    const skyPt = projectPointToScreen(camera.viewProj, ls.x, 195, -4, width, height, focalY, _p1);
    if (!groundPt.visible && !skyPt.visible) continue;

    if (ls.active) {
      ctx.strokeStyle = 'rgba(130, 240, 255, 0.5)';
      ctx.lineWidth = 9 * uiScale;
      ctx.beginPath();
      ctx.moveTo(skyPt.x, skyPt.y);
      const segs = 7;
      for (let s = 1; s < segs; s++) {
        const f = s / segs;
        const jx = Math.sin(ls.seed * 3.1 + s * 11.7) * 16 * uiScale;
        ctx.lineTo(skyPt.x + (groundPt.x - skyPt.x) * f + jx, skyPt.y + (groundPt.y - skyPt.y) * f);
      }
      ctx.lineTo(groundPt.x, groundPt.y);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.2 * uiScale;
      ctx.stroke();
    } else if (ls.telegraphTimer > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 26);
      const r = Math.max(14 * uiScale, 24 * groundPt.scale * 0.45);
      ctx.strokeStyle = `rgba(255, 228, 92, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 2.6 * uiScale;
      ctx.strokeRect(groundPt.x - r, groundPt.y - r * 0.5, r * 2, r);
      ctx.font = `bold ${Math.round(14 * uiScale)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFE85C';
      ctx.fillText('⚡', groundPt.x, groundPt.y - r * 0.65);
    }
  }

  // 2. 3D-Projected Swooper & Boss Charge '!' Telegraph Warning Badges
  const drawWarningBadge = (bx: number, by: number, color: string) => {
    const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 28);
    const r = 13 * uiScale * pulse;
    ctx.fillStyle = 'rgba(10, 12, 28, 0.82)';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4 * uiScale;
    ctx.stroke();
    ctx.font = `bold ${Math.round(13 * uiScale)}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText('!', bx, by + uiScale);
    ctx.textBaseline = 'alphabetic';
  };

  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    if (h.kind === 'swooper' && h.telegraphTimer > 0 && !h.stomped) {
      const sp = projectPointToScreen(
        camera.viewProj,
        Math.min(h.x, 380),
        worldYFrom2D(h.y + h.height * 0.5),
        0,
        width,
        height,
        focalY,
        _p0,
      );
      if (sp.visible) {
        const clampedX = Math.max(24 * uiScale, Math.min(width - 28 * uiScale, sp.x));
        const clampedY = Math.max(54 * uiScale, Math.min(height - 54 * uiScale, sp.y));
        drawWarningBadge(clampedX, clampedY, '#FF5470');
      }
    }
  }

  if (state.boss && state.boss.attackTimer > 0 && state.boss.attackTimer < 0.45) {
    const b = state.boss;
    const bp = projectPointToScreen(
      camera.viewProj,
      b.x + b.width * 0.5,
      worldYFrom2D(b.y) + 18,
      2,
      width,
      height,
      focalY,
      _p0,
    );
    if (bp.visible) {
      drawWarningBadge(bp.x, bp.y, '#FFE05C');
    }
  }

  // 3. 3D-Projected Floating Score & Combat Popups
  ctx.textAlign = 'center';
  const fontPx = Math.max(Math.round(11 * uiScale), Math.min(Math.round(18 * uiScale), Math.round(height * 0.028)));
  ctx.font = `bold ${fontPx}px "Press Start 2P", monospace`;
  for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
    const ft = state.floatingTexts[i];
    if (!ft || !ft.active) continue;
    const p = projectPointToScreen(camera.viewProj, ft.x, worldYFrom2D(ft.y) + 8, 2, width, height, focalY, _p0);
    if (!p.visible) continue;
    const alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.05, ft.maxLife)));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#080C1C';
    ctx.fillText(ft.text, p.x + 2 * uiScale, p.y + 2 * uiScale);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;

  // 4. 3D-Projected Scientific Physics Lab Overlay (CoM crosshair, force vectors, debris vectors & jump arc!)
  if (opts.showPhysicsVectors) {
    const p = state.player;
    const pt = state.physicsTelemetry;
    const wx = p.x + p.width * 0.5;
    const wy = worldYFrom2D(p.y - p.height * 0.5);
    const feetY = worldYFrom2D(p.y);
    const centerPt = projectPointToScreen(camera.viewProj, wx, wy, 4, width, height, focalY, _p0);

    if (centerPt.visible) {
      // Center-of-Mass crosshair
      const cr = 5.5 * uiScale;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.6 * uiScale;
      ctx.beginPath();
      ctx.moveTo(centerPt.x - cr, centerPt.y);
      ctx.lineTo(centerPt.x + cr, centerPt.y);
      ctx.moveTo(centerPt.x, centerPt.y - cr);
      ctx.lineTo(centerPt.x, centerPt.y + cr);
      ctx.stroke();

      // Parabolic jump trajectory projected into 3D world space
      if (!p.onGround && p.dashTimer <= 0 && !p.koActive) {
        const g = p.vy < 0 ? GRAVITY : FALL_GRAVITY;
        ctx.fillStyle = 'rgba(120, 240, 255, 0.85)';
        for (let step = 1; step <= 11; step++) {
          const t = step * 0.045;
          const arcX = wx + state.speed * t * 0.32;
          const arcY2d = p.y + p.vy * t + 0.5 * g * t * t;
          if (arcY2d > GROUND_Y) break;
          const dotPt = projectPointToScreen(camera.viewProj, arcX, worldYFrom2D(arcY2d), 3, width, height, focalY, _p1);
          if (!dotPt.visible) continue;
          ctx.beginPath();
          ctx.arc(dotPt.x, dotPt.y, (step % 2 === 0 ? 3.8 : 2.6) * uiScale, 0, Math.PI * 2);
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
        focalY,
        _p1,
      );
      if (vTip.visible) drawOverlayArrow(ctx, centerPt.x, centerPt.y, vTip.x, vTip.y, '#58F0FF', uiScale, 'v');

      // Gravity mg (gold)
      const mgTip = projectPointToScreen(camera.viewProj, wx, wy - 18, 4, width, height, focalY, _p1);
      if (mgTip.visible) drawOverlayArrow(ctx, centerPt.x, centerPt.y, mgTip.x, mgTip.y, '#FFE05C', uiScale, 'mg');

      // Ground Normal N (emerald)
      if (p.onGround) {
        const feetPt = projectPointToScreen(camera.viewProj, wx, feetY, 4, width, height, focalY, _p1);
        const nTip = projectPointToScreen(camera.viewProj, wx, feetY + 16, 4, width, height, focalY, _p2);
        if (feetPt.visible && nTip.visible) {
          drawOverlayArrow(ctx, feetPt.x, feetPt.y, nTip.x, nTip.y, '#78F0A8', uiScale, 'N');
        }
      }

      // Aerodynamic Drag Fd (coral-red)
      const dragLen = Math.min(28, pt.dragForceN * 0.32);
      if (dragLen >= 3) {
        const fdOrigin = projectPointToScreen(camera.viewProj, wx, wy + 8, 4, width, height, focalY, _p1);
        const fdTip = projectPointToScreen(camera.viewProj, wx - dragLen, wy + 8, 4, width, height, focalY, _p2);
        if (fdOrigin.visible && fdTip.visible) {
          drawOverlayArrow(ctx, fdOrigin.x, fdOrigin.y, fdTip.x, fdTip.y, '#FF6878', uiScale, 'Fd');
        }
      }

      // Bouncing rigid-body debris velocity vectors (2D/3D Physics Lab parity!)
      for (let i = 0; i < state.debris.length; i++) {
        const d = state.debris[i];
        if (!d.active) continue;
        const dp0 = projectPointToScreen(camera.viewProj, d.x, worldYFrom2D(d.y), 2, width, height, focalY, _p1);
        const dp1 = projectPointToScreen(
          camera.viewProj,
          d.x + d.vx * 0.08,
          worldYFrom2D(d.y + d.vy * 0.08),
          2,
          width,
          height,
          focalY,
          _p2,
        );
        if (dp0.visible && dp1.visible) {
          drawOverlayArrow(ctx, dp0.x, dp0.y, dp1.x, dp1.y, '#FFA858', uiScale * 0.72);
        }
      }
    }
  }

  // 5. Screen-Space Juice: DPR-scaled Speed Lines, Apex Flow Overdrive Rim, Lightning Flash & Low-HP Pulse
  const speedRatio = Math.max(0, Math.min(1, (state.speed - 210) / 85));
  const flowOn = state.flowOverdriveTimer > 0;
  if (state.phase === 'playing' && (speedRatio > 0.12 || flowOn || state.player.dashTimer > 0)) {
    const lineCount = flowOn ? 18 : Math.round(6 + speedRatio * 10);
    ctx.strokeStyle = flowOn
      ? 'rgba(255, 224, 92, 0.36)'
      : opts.neonTheme
        ? 'rgba(0, 245, 255, 0.3)'
        : 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2 * uiScale;
    for (let i = 0; i < lineCount; i++) {
      const seed = (i * 97 + Math.floor(state.elapsed * 24) * 31) % 100;
      const y = (seed / 100) * height;
      const edgeBand = y < height * 0.22 || y > height * 0.78;
      if (!edgeBand && i % 2 === 0) continue;
      const xStart = width - ((state.elapsed * 900 * uiScale + i * 173 * uiScale) % (width * 0.45));
      const segLen = (36 + (i % 4) * 24) * uiScale;
      ctx.beginPath();
      ctx.moveTo(xStart, y);
      ctx.lineTo(xStart - segLen, y);
      ctx.stroke();
    }
  }

  if (flowOn) {
    const pulse = 0.22 + 0.12 * Math.sin(state.elapsed * 9);
    ctx.strokeStyle = `rgba(255, 224, 92, ${pulse})`;
    ctx.lineWidth = 10 * uiScale;
    ctx.strokeRect(5 * uiScale, 5 * uiScale, width - 10 * uiScale, height - 10 * uiScale);
  }

  if (state.weather.lightningFlash > 0.02) {
    ctx.fillStyle = `rgba(225, 245, 255, ${state.weather.lightningFlash * 0.32})`;
    ctx.fillRect(0, 0, width, height);
  }

  if (state.phase === 'playing' && state.player.hp === 1) {
    const pulse = 0.14 + 0.1 * Math.sin(state.elapsed * 7);
    ctx.strokeStyle = `rgba(232, 48, 72, ${pulse})`;
    ctx.lineWidth = 10 * uiScale;
    ctx.strokeRect(5 * uiScale, 5 * uiScale, width - 10 * uiScale, height - 10 * uiScale);
  }

  ctx.restore();
}
