import type { CameraState, RunnerState } from '../core/types.ts';

export const BASE_VIEW_HEIGHT = 15.5;
export const MAX_VIEW_HEIGHT = 20.5;

export function createCamera(startX: number, startY: number): CameraState {
  return {
    x: startX + 6.5,
    y: startY + 2.8,
    viewHeight: BASE_VIEW_HEIGHT,
    shake: 0,
  };
}

/**
 * Shared Alto's Odyssey-style breathing camera:
 * - Positions the hero in the graceful left-third (~28% from left) so the player
 *   always has a generous horizon view of upcoming terrain & architecture.
 * - Smoothly zooms out slightly when soaring high or gliding at high Flow speed.
 */
export function updateCamera(
  cam: CameraState,
  runner: RunnerState,
  flow: number,
  groundReferenceY: number,
  dt: number
): void {
  const speedRatio = Math.max(0, Math.min(1, (runner.vx - 14) / 14));
  const altitudeAboveGround = Math.max(0, runner.y - groundReferenceY);

  const targetViewHeight = Math.min(
    MAX_VIEW_HEIGHT,
    BASE_VIEW_HEIGHT + speedRatio * 2.2 + flow * 1.1 + Math.min(2.4, altitudeAboveGround * 0.28)
  );

  // Place hero ~26% from left edge (offset depends on current viewHeight assuming ~16:9 framing)
  const lookAheadX = targetViewHeight * 0.42 + speedRatio * 1.6;
  const targetX = runner.x + lookAheadX;
  const targetY = runner.y + 2.4 + Math.min(2.0, altitudeAboveGround * 0.15);

  const lerpX = 1 - Math.exp(-9.5 * dt);
  const lerpY = 1 - Math.exp(-5.5 * dt);
  const lerpZoom = 1 - Math.exp(-3.2 * dt);

  cam.x += (targetX - cam.x) * lerpX;
  cam.y += (targetY - cam.y) * lerpY;
  cam.viewHeight += (targetViewHeight - cam.viewHeight) * lerpZoom;
  cam.shake = Math.max(0, cam.shake - dt * 2.8);
}

/**
 * Pure 2D viewport projection helpers derived from the exact CameraState
 * used by the 3D WebGL2 diorama renderer.
 */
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
