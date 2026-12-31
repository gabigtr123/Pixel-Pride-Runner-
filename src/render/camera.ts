import type { CameraState, RunnerState } from '../core/types.ts';

/**
 * Closer, bolder, more visceral camera framing!
 * Hero reads ~35% larger on screen so every stride, cloak billow, backflip,
 * crystal shatter, and steep downhill dive feels immediate and exhilarating.
 */
export const BASE_VIEW_HEIGHT = 11.6;
export const MAX_VIEW_HEIGHT = 17.5;

export function createCamera(startX: number, startY: number): CameraState {
  return {
    x: startX + 5.2,
    y: startY + 2.2,
    viewHeight: BASE_VIEW_HEIGHT,
    shake: 0,
    warp: 0,
    roll: 0,
  };
}

export function updateCamera(
  cam: CameraState,
  runner: RunnerState,
  flow: number,
  groundReferenceY: number,
  dt: number
): void {
  const speedRatio = Math.max(0, Math.min(1, (runner.vx - 16) / 16));
  const altitudeAboveGround = Math.max(0, runner.y - groundReferenceY);

  const targetViewHeight = Math.min(
    MAX_VIEW_HEIGHT,
    BASE_VIEW_HEIGHT +
      speedRatio * 2.4 +
      flow * 1.1 +
      cam.warp * 1.7 +
      Math.min(3.6, altitudeAboveGround * 0.42)
  );

  const lookAheadX = targetViewHeight * 0.42 + speedRatio * 2.1 + cam.warp * 1.4;
  const targetX = runner.x + lookAheadX;
  const targetY = runner.y + 1.85 + Math.min(2.4, altitudeAboveGround * 0.16);

  // Subtle heroic camera roll on steep downhill carves, grinds & dives
  const targetRoll = runner.grinding
    ? -0.025
    : runner.grounded
      ? Math.max(-0.04, Math.min(0.04, runner.groundSlope * 0.08))
      : runner.dashing
        ? -0.028
        : 0;

  const lerpX = 1 - Math.exp(-10.5 * dt);
  const lerpY = 1 - Math.exp(-6.2 * dt);
  const lerpZoom = 1 - Math.exp(-3.6 * dt);
  const lerpRoll = 1 - Math.exp(-5.0 * dt);

  cam.x += (targetX - cam.x) * lerpX;
  cam.y += (targetY - cam.y) * lerpY;
  cam.viewHeight += (targetViewHeight - cam.viewHeight) * lerpZoom;
  cam.roll += (targetRoll - cam.roll) * lerpRoll;
  cam.shake = Math.max(0, cam.shake - dt * 3.0);
  cam.warp = Math.max(0, cam.warp - dt * 1.9);
}

export interface ViewportMetrics {
  width: number;
  height: number;
  ppm: number;
  worldLeft: number;
  worldRight: number;
  worldBottom: number;
  worldTop: number;
}

export function getViewportMetrics(
  cam: CameraState,
  width: number,
  height: number
): ViewportMetrics {
  const safeH = Math.max(1, height);
  const safeW = Math.max(1, width);
  const ppm = safeH / cam.viewHeight;
  const halfH = cam.viewHeight * 0.5;
  const halfW = (safeW / ppm) * 0.5;
  return {
    width: safeW,
    height: safeH,
    ppm,
    worldLeft: cam.x - halfW,
    worldRight: cam.x + halfW,
    worldBottom: cam.y - halfH,
    worldTop: cam.y + halfH,
  };
}

export function worldToScreenX(wx: number, cam: CameraState, m: ViewportMetrics): number {
  return m.width * 0.5 + (wx - cam.x) * m.ppm;
}

export function worldToScreenY(wy: number, cam: CameraState, m: ViewportMetrics): number {
  return m.height * 0.5 - (wy - cam.y) * m.ppm;
}
