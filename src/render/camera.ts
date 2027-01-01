import type { CameraState, RunnerState } from '../core/types.ts';

/**
 * Closer, bolder, more visceral camera framing!
 * Hero reads ~35% larger on screen so every stride, cloak billow, backflip,
 * crystal shatter, and steep downhill dive feels immediate and exhilarating.
 */
export const BASE_VIEW_HEIGHT = 12.6;
export const MAX_VIEW_HEIGHT = 17.8;

export function createCamera(startX: number, startY: number): CameraState {
  return {
    x: startX + 4.8,
    y: startY + 1.85,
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
  const speedRatio = Math.max(0, Math.min(1, (runner.vx - 13) / 16));
  const altitudeAboveGround = Math.max(0, runner.y - groundReferenceY);

  const targetViewHeight = Math.min(
    MAX_VIEW_HEIGHT,
    BASE_VIEW_HEIGHT +
      speedRatio * 2.1 +
      flow * 0.9 +
      cam.warp * 1.4 +
      Math.min(3.2, altitudeAboveGround * 0.36)
  );

  const lookAheadX = targetViewHeight * 0.36 + speedRatio * 1.5 + cam.warp * 1.1;
  const targetX = runner.x + lookAheadX;
  const targetY = runner.y + 1.48 + Math.min(2.1, altitudeAboveGround * 0.14);

  const targetRoll = runner.grinding
    ? -0.020
    : runner.grounded
      ? Math.max(-0.032, Math.min(0.032, runner.groundSlope * 0.06))
      : runner.dashing
        ? -0.022
        : 0;

  const lerpX = 1 - Math.exp(-11.0 * dt);
  const lerpY = 1 - Math.exp(-6.8 * dt);
  const lerpZoom = 1 - Math.exp(-3.8 * dt);
  const lerpRoll = 1 - Math.exp(-5.2 * dt);

  cam.x += (targetX - cam.x) * lerpX;
  cam.y += (targetY - cam.y) * lerpY;
  cam.viewHeight += (targetViewHeight - cam.viewHeight) * lerpZoom;
  cam.roll += (targetRoll - cam.roll) * lerpRoll;
  cam.shake = Math.max(0, cam.shake - dt * 3.2);
  cam.warp = Math.max(0, cam.warp - dt * 2.0);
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
