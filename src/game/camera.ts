import {
  BASE_SPEED,
  CAMERA_MAX_LOOKAHEAD_X,
  CAMERA_ZOOM_DAMPING,
  CAMERA_ZOOM_STIFFNESS,
  GROUND_Y,
  MAX_IMPACT_RINGS,
  MAX_SPEED,
} from './constants';
import { expSmooth, stepAnalyticalOscillator } from './scientificPhysics';
import type { CameraState, GameState, ImpactRing } from './types';

function createImpactRingPool(): ImpactRing[] {
  return Array.from({ length: MAX_IMPACT_RINGS }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 2,
    maxRadius: 28,
    color: '#FFE05C',
    lineWidth: 2,
    life: 0,
    maxLife: 0.35,
  }));
}

export function createInitialCameraState(isTitle = true): CameraState {
  return {
    lookAheadX: 0,
    offsetY: 0,
    zoom: 1,
    zoomVelocity: 0,
    launchProgress: isTitle ? 0 : 1,
    chromaticFlash: 0,
    impactRings: createImpactRingPool(),
    ringCursor: 0,
  };
}

/**
 * Triggers a crisp micro FOV zoom punch + optional trauma shake + brief chromatic pulse.
 * Positive zoomDelta zooms slightly in (e.g. +0.04 on slam/boss hit), negative widens slightly (e.g. -0.025 on dash).
 */
export function triggerCameraPunch(
  state: GameState,
  zoomImpulse: number,
  shakeAdd = 0,
  chromaticAdd = 0,
): void {
  state.camera.zoomVelocity += zoomImpulse;
  if (shakeAdd > 0) {
    state.shakeTrauma = Math.min(1, state.shakeTrauma + shakeAdd);
  }
  if (chromaticAdd > 0) {
    state.camera.chromaticFlash = Math.min(1, state.camera.chromaticFlash + chromaticAdd);
  }
}

/**
 * Spawns an expanding pooled shockwave ring (zero GC allocation).
 */
export function spawnImpactRing(
  state: GameState,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
  lineWidth = 2,
  duration = 0.32,
): void {
  const cam = state.camera;
  const ring = cam.impactRings[cam.ringCursor];
  cam.ringCursor = (cam.ringCursor + 1) % cam.impactRings.length;
  ring.active = true;
  ring.x = x;
  ring.y = y;
  ring.radius = Math.max(2, maxRadius * 0.14);
  ring.maxRadius = maxRadius;
  ring.color = color;
  ring.lineWidth = lineWidth;
  ring.life = duration;
  ring.maxLife = duration;
}

/**
 * Advances the v8.0 Dynamic Camera using exact exponential relaxation and analytical ODE zoom:
 * - Seamless Title -> Playing launch sweep
 * - Speed & boost look-ahead so fast runs grant extra reaction visibility ahead
 * - Gentle vertical altitude tracking with deadzone when jumping/gliding high
 * - Closed-form analytical damped harmonic oscillator for micro-zoom punch settling to 1.0
 * - Pooled impact ring expansion & chromatic flash decay
 */
export function stepCamera(state: GameState, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const cam = state.camera;
  const p = state.player;

  // 1. Launch sweep progress (0 on Title -> 1 in Playing)
  const targetLaunch = state.phase === 'title' ? 0 : 1;
  cam.launchProgress = expSmooth(cam.launchProgress, targetLaunch, 4.5, dt);

  // 2. Speed-based horizontal look-ahead (shifts world gently left so player sees further right)
  let targetLookAhead = 0;
  if (state.phase === 'playing' && !p.koActive) {
    const speedRatio = Math.max(0, Math.min(1.4, (state.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)));
    const boostExtra =
      (p.dashTimer > 0 ? 8 : 0) +
      (p.turboDashTimer > 0 ? 7 : 0) +
      (state.weather.hydroplaneTimer > 0 ? 5 : 0) +
      (state.flowOverdriveTimer > 0 ? 4 : 0);
    targetLookAhead = Math.min(CAMERA_MAX_LOOKAHEAD_X, speedRatio * 14 + boostExtra);
  }
  cam.lookAheadX = expSmooth(cam.lookAheadX, targetLookAhead, 4.2, dt);

  // 3. Soft vertical altitude deadzone tracking (shifts camera slightly up when hero leaps high)
  let targetOffsetY = 0;
  if (state.phase === 'playing' && !p.koActive) {
    const altitude = Math.max(0, GROUND_Y - p.y);
    if (altitude > 54) {
      targetOffsetY = Math.min(14, (altitude - 54) * 0.22);
    }
  }
  cam.offsetY = expSmooth(cam.offsetY, targetOffsetY, 5.0, dt);

  // 4. Analytical damped harmonic oscillator for micro-zoom punch (returns cleanly to 1.000)
  const targetZoom =
    state.phase === 'playing' && state.flowOverdriveTimer > 0
      ? 1.015
      : state.phase === 'playing' && p.dashTimer > 0
        ? 0.985
        : 1.0;
  const zOsc = stepAnalyticalOscillator(
    cam.zoom,
    cam.zoomVelocity,
    targetZoom,
    CAMERA_ZOOM_STIFFNESS,
    CAMERA_ZOOM_DAMPING,
    dt,
  );
  cam.zoom = Math.max(0.94, Math.min(1.07, zOsc.x));
  cam.zoomVelocity = zOsc.v;

  // 5. Decay chromatic impact flash
  cam.chromaticFlash = Math.max(0, cam.chromaticFlash - dt * 6.5);

  // 6. Step pooled impact shockwave rings
  for (let i = 0; i < cam.impactRings.length; i++) {
    const r = cam.impactRings[i];
    if (!r.active) continue;
    r.life -= dt;
    if (r.life <= 0) {
      r.active = false;
      continue;
    }
    const progress = 1 - r.life / r.maxLife;
    // Ease-out cubic expansion
    const eased = 1 - Math.pow(1 - progress, 3);
    r.radius = r.maxRadius * (0.14 + 0.86 * eased);
  }
}
