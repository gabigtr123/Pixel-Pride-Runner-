import type { CameraState, RunnerState } from '../core/types.ts';

export const BASE_VIEW_HEIGHT = 12.6;
export const MAX_VIEW_HEIGHT = 16.8;

export function createCamera(startX: number, startY: number): CameraState {
  return {
    x: startX + 3.2,
    y: startY + 1.55,
    viewHeight: BASE_VIEW_HEIGHT,
    shake: 0,
    warp: 0,
    roll: 0,
  };
}

/**
 * Responsive AAA 2.5D action-platformer camera:
 * - Smooth directional look-ahead leading in runner.facing (+1 right / -1 left)
 * - Gentle speed zoom-out when sprinting/dashing, tight framing when standing & fighting
 * - Keeps both the painted panorama AND the arched stone viaduct framed cleanly
 */
export function updateCamera(
  cam: CameraState,
  runner: RunnerState,
  flow: number,
  groundReferenceY: number,
  dt: number
): void {
  const speedAbs = Math.abs(runner.vx);
  const speedRatio = Math.max(0, Math.min(1, (speedAbs - 4) / 14));
  const altitudeAboveGround = Math.max(0, runner.y - groundReferenceY);

  const targetViewHeight = Math.min(
    MAX_VIEW_HEIGHT,
    BASE_VIEW_HEIGHT +
      speedRatio * 1.45 +
      flow * 0.55 +
      cam.warp * 1.15 +
      Math.min(2.8, altitudeAboveGround * 0.32)
  );

  const facing = runner.facing || 1;
  const lookAheadX = facing * (2.65 + speedRatio * 1.65 + cam.warp * 0.8);
  const targetX = runner.x + lookAheadX;
  const targetY = runner.y + 1.52 + Math.min(2.0, altitudeAboveGround * 0.14);

  const targetRoll = runner.grinding
    ? -facing * 0.018
    : runner.grounded && speedAbs > 2.0
      ? Math.max(-0.028, Math.min(0.028, runner.groundSlope * 0.05 * facing))
      : runner.dashing
        ? -facing * 0.020
        : 0;

  // Smooth horizontal damping so reversing facing direction glides cleanly without snap
  const lerpX = 1 - Math.exp(-7.2 * dt);
  const lerpY = 1 - Math.exp(-6.8 * dt);
  const lerpZoom = 1 - Math.exp(-3.6 * dt);
  const lerpRoll = 1 - Math.exp(-5.4 * dt);

  cam.x += (targetX - cam.x) * lerpX;
  cam.y += (targetY - cam.y) * lerpY;
  cam.viewHeight += (targetViewHeight - cam.viewHeight) * lerpZoom;
  cam.roll += (targetRoll - cam.roll) * lerpRoll;
  cam.shake = Math.max(0, cam.shake - dt * 3.4);
  cam.warp = Math.max(0, cam.warp - dt * 2.2);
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
