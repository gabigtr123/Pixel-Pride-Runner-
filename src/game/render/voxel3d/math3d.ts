import { GROUND_Y, PLAYER_X } from '../../constants';
import type { GameState, OrientationMode } from '../../types';

export type Camera3DMode = 'diorama' | 'chase';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface Camera3DFrame {
  eye: Vec3;
  target: Vec3;
  up: Vec3;
  fovDeg: number;
  aspect: number;
  near: number;
  far: number;
  view: Float32Array;
  proj: Float32Array;
  viewProj: Float32Array;
  mode: Camera3DMode;
  yawDeg: number;
  pitchDeg: number;
}

export interface ScreenProjection {
  x: number;
  y: number;
  depth: number;
  scale: number;
  visible: boolean;
}

const HEX_CACHE = new Map<string, RGB>();

/**
 * Parses a `#RRGGBB` or `#RGB` CSS hex string into normalized [0, 1] RGB channels.
 */
export function parseHexRgb(hex: string): RGB {
  const cached = HEX_CACHE.get(hex);
  if (cached) return cached;
  let clean = hex.trim();
  if (clean.startsWith('#')) clean = clean.slice(1);
  let r = 1;
  let g = 1;
  let b = 1;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16) / 255;
    g = parseInt(clean[1] + clean[1], 16) / 255;
    b = parseInt(clean[2] + clean[2], 16) / 255;
  } else if (clean.length >= 6) {
    r = parseInt(clean.slice(0, 2), 16) / 255;
    g = parseInt(clean.slice(2, 4), 16) / 255;
    b = parseInt(clean.slice(4, 6), 16) / 255;
  }
  const rgb: RGB = {
    r: Number.isFinite(r) ? r : 1,
    g: Number.isFinite(g) ? g : 1,
    b: Number.isFinite(b) ? b : 1,
  };
  if (HEX_CACHE.size < 2048) {
    HEX_CACHE.set(hex, rgb);
  }
  return rgb;
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const u = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * u,
    g: a.g + (b.g - a.g) * u,
    b: a.b + (b.b - a.b) * u,
  };
}

export function mixRgbInto(out: RGB, a: RGB, b: RGB, t: number): RGB {
  const u = Math.max(0, Math.min(1, t));
  out.r = a.r + (b.r - a.r) * u;
  out.g = a.g + (b.g - a.g) * u;
  out.b = a.b + (b.b - a.b) * u;
  return out;
}

export function scaleRgb(c: RGB, factor: number): RGB {
  return {
    r: Math.max(0, Math.min(1, c.r * factor)),
    g: Math.max(0, Math.min(1, c.g * factor)),
    b: Math.max(0, Math.min(1, c.b * factor)),
  };
}

export function scaleRgbInto(out: RGB, c: RGB, factor: number): RGB {
  out.r = Math.max(0, Math.min(1, c.r * factor));
  out.g = Math.max(0, Math.min(1, c.g * factor));
  out.b = Math.max(0, Math.min(1, c.b * factor));
  return out;
}

/**
 * Column-major 4x4 perspective projection matrix (WebGL clip space z in [-1, 1]).
 */
export function mat4Perspective(
  out: Float32Array,
  fovYRad: number,
  aspect: number,
  near: number,
  far: number,
): Float32Array {
  const f = 1.0 / Math.tan(fovYRad * 0.5);
  const nf = 1.0 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.1, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

/**
 * Column-major 4x4 orthographic projection matrix (used for directional shadow map).
 */
export function mat4Ortho(
  out: Float32Array,
  left: number,
  right: number,
  bottom: number,
  top: number,
  near: number,
  far: number,
): Float32Array {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = -2 * lr;
  out[5] = -2 * bt;
  out[10] = 2 * nf;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}

/**
 * Column-major 4x4 lookAt view matrix.
 */
export function mat4LookAt(
  out: Float32Array,
  eye: Vec3,
  target: Vec3,
  up: Vec3,
): Float32Array {
  let zx = eye.x - target.x;
  let zy = eye.y - target.y;
  let zz = eye.z - target.z;
  let len = Math.hypot(zx, zy, zz);
  if (len < 1e-6) {
    zx = 0;
    zy = 0;
    zz = 1;
  } else {
    zx /= len;
    zy /= len;
    zz /= len;
  }

  let xx = up.y * zz - up.z * zy;
  let xy = up.z * zx - up.x * zz;
  let xz = up.x * zy - up.y * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-6) {
    xx = 1;
    xy = 0;
    xz = 0;
  } else {
    xx /= len;
    xy /= len;
    xz /= len;
  }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * eye.x + xy * eye.y + xz * eye.z);
  out[13] = -(yx * eye.x + yy * eye.y + yz * eye.z);
  out[14] = -(zx * eye.x + zy * eye.y + zz * eye.z);
  out[15] = 1;
  return out;
}

/**
 * Column-major 4x4 matrix multiply: out = a * b.
 */
export function mat4Multiply(
  out: Float32Array,
  a: Float32Array,
  b: Float32Array,
): Float32Array {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let col = 0; col < 4; col++) {
    const o = col * 4;
    const b0 = b[o];
    const b1 = b[o + 1];
    const b2 = b[o + 2];
    const b3 = b[o + 3];
    out[o] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[o + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[o + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[o + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

/**
 * Projects a 3D world point (in Pixel Stride 3D space where Y=0 is ground, +Y is up)
 * to 2D viewport pixel coordinates (0..width, 0..height).
 * Pass `projScaleY = camera.proj[5]` to avoid pitch attenuation in `scale`, and `out` to avoid allocations.
 */
export function projectPointToScreen(
  viewProj: Float32Array,
  wx: number,
  wy: number,
  wz: number,
  viewportW: number,
  viewportH: number,
  projScaleY?: number,
  out?: ScreenProjection,
): ScreenProjection {
  const cx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12];
  const cy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13];
  const cz = viewProj[2] * wx + viewProj[6] * wy + viewProj[10] * wz + viewProj[14];
  const cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15];

  const target = out ?? { x: -9999, y: -9999, depth: 1, scale: 0, visible: false };
  if (cw <= 0.05) {
    target.x = -9999;
    target.y = -9999;
    target.depth = 1;
    target.scale = 0;
    target.visible = false;
    return target;
  }
  const invW = 1 / cw;
  const ndcX = cx * invW;
  const ndcY = cy * invW;
  const ndcZ = cz * invW;
  const focalY = projScaleY !== undefined && projScaleY > 0 ? projScaleY : Math.hypot(viewProj[1], viewProj[5], viewProj[9]);
  target.x = (ndcX * 0.5 + 0.5) * viewportW;
  target.y = (0.5 - ndcY * 0.5) * viewportH;
  target.depth = cw;
  target.scale = (viewportH * 0.5 * focalY) * invW;
  target.visible = ndcZ >= -1.05 && ndcZ <= 1.05 && ndcX >= -1.6 && ndcX <= 1.6 && ndcY >= -1.6 && ndcY <= 1.6;
  return target;
}

/**
 * Converts a 2D Pixel Stride world Y coordinate (where GROUND_Y=224 and smaller Y is higher)
 * into 3D world Y (where Y=0 is ground and +Y is up).
 */
export function worldYFrom2D(y2d: number): number {
  return GROUND_Y - y2d;
}

const _viewMat = new Float32Array(16);
const _projMat = new Float32Array(16);
const _viewProjMat = new Float32Array(16);

/**
 * Computes the calibrated 3D camera matrices for the current frame with aspect-adaptive framing
 * so the hero and upcoming obstacles stay cleanly framed on 9:21/9:19.5 portrait phones,
 * 4:3 tablets, and 16:9/21:9 widescreen displays in both Diorama and Chase modes.
 */
export function computeCamera3D(
  state: GameState,
  orientation: OrientationMode,
  aspect: number,
  cameraMode: Camera3DMode,
  outView: Float32Array = _viewMat,
  outProj: Float32Array = _projMat,
  outViewProj: Float32Array = _viewProjMat,
): Camera3DFrame {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.1 ? aspect : 16 / 9;
  const isPortrait = orientation === 'portrait' || safeAspect < 0.92;
  const cam = state.camera;
  const titleBlend = 1 - Math.max(0, Math.min(1, cam.launchProgress));
  const speedRatio = Math.max(0, Math.min(1, (state.speed - 140) / 170));
  const dashBoost = state.player.dashTimer > 0 ? 1 : 0;
  const flowBoost = state.flowOverdriveTimer > 0 ? 1 : 0;
  const playerAlt = Math.max(0, GROUND_Y - state.player.y);

  // Smooth trauma^2 3D camera shake
  const shakeMag = state.shakeTrauma > 0.01 ? state.shakeTrauma * state.shakeTrauma * 5.2 : 0;
  const shakeX = shakeMag > 0 ? Math.sin(state.elapsed * 71) * shakeMag * 0.8 : 0;
  const shakeY = shakeMag > 0 ? Math.cos(state.elapsed * 89) * shakeMag : 0;
  const shakeZ = shakeMag > 0 ? Math.sin(state.elapsed * 53) * shakeMag * 0.5 : 0;

  // Dynamic subtle camera roll during Air Dash & Slide-Jump Vaults
  const rollRad =
    dashBoost * -0.028 +
    (state.player.vaultBoostTimer > 0 ? -0.016 : 0) +
    (state.player.tiltAngle * 0.04);

  let eye: Vec3;
  let target: Vec3;
  let fovDeg: number;
  let yawDeg: number;
  let pitchDeg: number;

  if (cameraMode === 'chase') {
    // 3D Chase-Tilt: positioned behind-left of hero looking diagonally ahead down the 3D corridor.
    // Aspect-adaptive pullback & look-ahead guarantee Hero stays at ~15%-26% X on every screen ratio!
    const titleOrbit = titleBlend * Math.sin(state.elapsed * 0.45) * (isPortrait ? 8 : 14);
    fovDeg =
      (isPortrait ? 54 : safeAspect < 1.5 ? 50 : 48) +
      speedRatio * 3.5 +
      dashBoost * 4.5 +
      flowBoost * 2.5 -
      titleBlend * 3;
    const aspectPull = Math.max(1.0, Math.min(2.35, 1.48 / Math.max(0.38, safeAspect)));
    const baseDist = isPortrait ? 132 * aspectPull : 158 * Math.min(1.25, aspectPull);
    const dist = baseDist / Math.max(0.92, Math.min(1.12, cam.zoom));
    const lookOffset = isPortrait
      ? 54 + Math.min(24, safeAspect * 22)
      : Math.min(126, 92 + (safeAspect - 1.0) * 44);
    const lookScale = isPortrait ? 0.38 : Math.min(0.9, safeAspect * 0.56);
    const lookX = PLAYER_X + lookOffset + cam.lookAheadX * lookScale + speedRatio * (isPortrait ? 8 : 18);
    const lookY = (isPortrait ? 24 : 26) + playerAlt * 0.28 + titleBlend * 6;
    target = {
      x: lookX + shakeX * 0.5,
      y: lookY + shakeY * 0.45,
      z: -4,
    };
    eye = {
      x: PLAYER_X - (isPortrait ? 46 : 68) + titleOrbit * 0.45 + shakeX,
      y: (isPortrait ? 84 + (aspectPull - 1) * 14 : 74) + playerAlt * 0.34 + titleBlend * 10 + shakeY,
      z: dist + titleOrbit * 0.35 + shakeZ,
    };
    yawDeg = isPortrait ? 24 : 36;
    pitchDeg = -15;
  } else {
    // 3D Diorama (Default): Elevated 3/4 oblique perspective framing the full runner lane,
    // ground thickness, roadside architecture, and distant 3D mountains/skyscrapers with 100% hitbox clarity.
    const titleSweepX = titleBlend * Math.sin(state.elapsed * 0.38) * (isPortrait ? 10 : 18);
    const titleSweepY = titleBlend * 10;
    const zoomScale = 1 / Math.max(0.94, Math.min(1.08, cam.zoom * (1 + titleBlend * 0.03)));
    fovDeg =
      (isPortrait ? 52 : 41) +
      speedRatio * 2.4 +
      dashBoost * 3.2 +
      flowBoost * 1.8 -
      titleBlend * 2;
    const tanHalfFov = Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
    const horizFactor = Math.max(0.16, tanHalfFov * safeAspect);

    // Guarantee minimum horizontal half-span so hero (PLAYER_X=76) is NEVER clipped on portrait or 4:3!
    const minHalfSpan = isPortrait ? 112 : 158;
    const neededCamZ = minHalfSpan / horizFactor;
    const camZ = Math.max(isPortrait ? 318 : 246, neededCamZ) * zoomScale;

    const baseCenterX = isPortrait ? 140 : safeAspect < 1.5 ? 182 : 192;
    const lookScale = isPortrait ? 0.34 : 0.50;
    const centerX = baseCenterX + cam.lookAheadX * lookScale;
    const centerY = (isPortrait ? 42 : 40) + playerAlt * 0.24 - cam.offsetY * 0.25;

    target = {
      x: centerX + shakeX * 0.4,
      y: centerY + shakeY * 0.4,
      z: -2,
    };
    eye = {
      x: centerX - (isPortrait ? 40 : 66) + titleSweepX + shakeX,
      y: centerY + (isPortrait ? 72 : 56) + titleSweepY + shakeY,
      z: camZ + shakeZ,
    };
    yawDeg = 15;
    pitchDeg = -13;
  }

  const up: Vec3 = {
    x: Math.sin(rollRad),
    y: Math.cos(rollRad),
    z: 0,
  };

  const near = 12;
  const far = 1150;
  mat4LookAt(outView, eye, target, up);
  mat4Perspective(outProj, (fovDeg * Math.PI) / 180, safeAspect, near, far);
  mat4Multiply(outViewProj, outProj, outView);

  return {
    eye,
    target,
    up,
    fovDeg,
    aspect: safeAspect,
    near,
    far,
    view: outView,
    proj: outProj,
    viewProj: outViewProj,
    mode: cameraMode,
    yawDeg,
    pitchDeg,
  };
}
