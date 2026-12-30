import {
  mat4LookAt,
  mat4Multiply,
  mat4Ortho,
  type Camera3DFrame,
  type RGB,
  type Vec3,
} from './math3d';

export interface Sky3DParams {
  skyTop: RGB;
  skyMid: RGB;
  skyHorizon: RGB;
  fogColor: RGB;
  celestialColor: RGB;
  celestialMode: number; // 0 = sun, 1 = sunset, 2 = moon, 3 = neonSynthSun
  starAlpha: number;
  auroraAlpha: number;
  nightFactor: number;
  elapsed: number;
  sunDir: Vec3;
  sunColor: RGB;
  ambientSky: RGB;
  ambientGround: RGB;
  rimColor: RGB;
  rimStrength: number;
  fogDensity: number;
  // Optional HD-2D diorama dynamic lighting & post-FX parameters
  heroLightPos?: Vec3;
  heroLightColor?: RGB;
  heroLightRadius?: number;
  accentLightPos?: Vec3;
  accentLightColor?: RGB;
  accentLightRadius?: number;
  bloomStrength?: number;
  tiltShiftStrength?: number;
  chromaticFlash?: number;
  waterShimmer?: number;
  rainIntensity?: number;
  stormFactor?: number;
  rainWind?: number;
  sunShaftStrength?: number;
}

export interface VoxelBatchWriter {
  reset(): void;
  addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number,
    emissive?: number,
    gloss?: number,
    rotY?: number,
    rotZ?: number,
    rotX?: number,
  ): void;
  addPyramid(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number,
    emissive?: number,
    gloss?: number,
    rotY?: number,
    rotZ?: number,
    rotX?: number,
  ): void;
  addPrism(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number,
    emissive?: number,
    gloss?: number,
    rotY?: number,
    rotZ?: number,
    rotX?: number,
  ): void;
}

const INSTANCE_FLOATS = 16; // 3x4 affine matrix (12 floats) + rgba/mat (4 floats)
const MAX_BOXES = 10240;
const MAX_PYRAMIDS = 2048;
const MAX_PRISMS = 2560;
const SHADOW_MAP_SIZE = 2048;
const SHADOW_LEFT = -280;
const SHADOW_RIGHT = 340;
const SHADOW_BOTTOM = -140;
const SHADOW_TOP = 175;
const SHADOW_NEAR = 10;
const SHADOW_FAR = 580;

function packMaterial(emissive: number, gloss: number): number {
  const eByte = Math.round(Math.max(0, Math.min(1, emissive)) * 255);
  const gFrac = Math.max(0, Math.min(0.992, gloss));
  return eByte + gFrac;
}

function writeInstance(
  buf: Float32Array,
  count: number,
  max: number,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  r: number,
  g: number,
  b: number,
  emissive: number,
  gloss: number,
  rotY: number,
  rotZ: number,
  rotX: number,
): number {
  if (count >= max) return count;
  const o = count * INSTANCE_FLOATS;
  const matPack = packMaterial(emissive, gloss);

  if (rotY === 0 && rotZ === 0 && rotX === 0) {
    buf[o] = sx;
    buf[o + 1] = 0;
    buf[o + 2] = 0;
    buf[o + 3] = cx;

    buf[o + 4] = 0;
    buf[o + 5] = sy;
    buf[o + 6] = 0;
    buf[o + 7] = cy;

    buf[o + 8] = 0;
    buf[o + 9] = 0;
    buf[o + 10] = sz;
    buf[o + 11] = cz;
  } else {
    // R = Ry * Rz * Rx, then scale local axes by (sx, sy, sz)
    const cyr = Math.cos(rotY);
    const syr = Math.sin(rotY);
    const czr = Math.cos(rotZ);
    const szr = Math.sin(rotZ);
    const cxr = Math.cos(rotX);
    const sxr = Math.sin(rotX);

    const r00 = cyr * czr;
    const r01 = cyr * (-szr * cxr) + syr * sxr;
    const r02 = cyr * (szr * sxr) + syr * cxr;

    const r10 = szr;
    const r11 = czr * cxr;
    const r12 = -czr * sxr;

    const r20 = -syr * czr;
    const r21 = syr * szr * cxr + cyr * sxr;
    const r22 = -syr * szr * sxr + cyr * cxr;

    buf[o] = r00 * sx;
    buf[o + 1] = r01 * sy;
    buf[o + 2] = r02 * sz;
    buf[o + 3] = cx;

    buf[o + 4] = r10 * sx;
    buf[o + 5] = r11 * sy;
    buf[o + 6] = r12 * sz;
    buf[o + 7] = cy;

    buf[o + 8] = r20 * sx;
    buf[o + 9] = r21 * sy;
    buf[o + 10] = r22 * sz;
    buf[o + 11] = cz;
  }

  buf[o + 12] = r;
  buf[o + 13] = g;
  buf[o + 14] = b;
  buf[o + 15] = matPack;
  return count + 1;
}

/**
 * Pure data container for a frame's 3D geometry batches.
 * Usable both by the hardware WebGL2 renderer and the Canvas 2D fallback / unit tests.
 */
export class VoxelSceneBatch implements VoxelBatchWriter {
  readonly boxData = new Float32Array(MAX_BOXES * INSTANCE_FLOATS);
  readonly pyramidData = new Float32Array(MAX_PYRAMIDS * INSTANCE_FLOATS);
  readonly prismData = new Float32Array(MAX_PRISMS * INSTANCE_FLOATS);
  boxCount = 0;
  pyramidCount = 0;
  prismCount = 0;

  reset(): void {
    this.boxCount = 0;
    this.pyramidCount = 0;
    this.prismCount = 0;
  }

  addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number,
    emissive = 0,
    gloss = 0.2,
    rotY = 0,
    rotZ = 0,
    rotX = 0,
  ): void {
    this.boxCount = writeInstance(
      this.boxData,
      this.boxCount,
      MAX_BOXES,
      cx,
      cy,
      cz,
      sx,
      sy,
      sz,
      r,
      g,
      b,
      emissive,
      gloss,
      rotY,
      rotZ,
      rotX,
    );
  }

  addPyramid(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number,
    emissive = 0,
    gloss = 0.35,
    rotY = 0,
    rotZ = 0,
    rotX = 0,
  ): void {
    this.pyramidCount = writeInstance(
      this.pyramidData,
      this.pyramidCount,
      MAX_PYRAMIDS,
      cx,
      cy,
      cz,
      sx,
      sy,
      sz,
      r,
      g,
      b,
      emissive,
      gloss,
      rotY,
      rotZ,
      rotX,
    );
  }

  addPrism(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number,
    emissive = 0,
    gloss = 0.55,
    rotY = 0,
    rotZ = 0,
    rotX = 0,
  ): void {
    this.prismCount = writeInstance(
      this.prismData,
      this.prismCount,
      MAX_PRISMS,
      cx,
      cy,
      cz,
      sx,
      sy,
      sz,
      r,
      g,
      b,
      emissive,
      gloss,
      rotY,
      rotZ,
      rotX,
    );
  }
}

interface MeshGeometry {
  vertices: Float32Array; // interleaved: pos(3), normal(3), uv(2) = 8 floats
  indices: Uint16Array;
}

function createBoxGeometry(): MeshGeometry {
  // 6 faces * 4 vertices = 24 vertices (outward CCW winding)
  const v: number[] = [];
  const idx: number[] = [];
  const pushFace = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
  ) => {
    const base = v.length / 8;
    v.push(
      p0[0], p0[1], p0[2], n[0], n[1], n[2], 0, 0,
      p1[0], p1[1], p1[2], n[0], n[1], n[2], 1, 0,
      p2[0], p2[1], p2[2], n[0], n[1], n[2], 1, 1,
      p3[0], p3[1], p3[2], n[0], n[1], n[2], 0, 1,
    );
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const h = 0.5;
  // +Z front
  pushFace([-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h], [0, 0, 1]);
  // -Z back
  pushFace([h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h], [0, 0, -1]);
  // +X right
  pushFace([h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h], [1, 0, 0]);
  // -X left
  pushFace([-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h], [-1, 0, 0]);
  // +Y top
  pushFace([-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h], [0, 1, 0]);
  // -Y bottom
  pushFace([-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h], [0, -1, 0]);

  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

function createPyramidGeometry(): MeshGeometry {
  const v: number[] = [];
  const idx: number[] = [];
  const h = 0.5;
  const apex: [number, number, number] = [0, h, 0];
  const corners: [number, number, number][] = [
    [-h, -h, h],
    [h, -h, h],
    [h, -h, -h],
    [-h, -h, -h],
  ];

  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = apex[0] - a[0];
    const vy = apex[1] - a[1];
    const vz = apex[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const base = v.length / 8;
    v.push(
      a[0], a[1], a[2], nx, ny, nz, 0, 0,
      b[0], b[1], b[2], nx, ny, nz, 1, 0,
      apex[0], apex[1], apex[2], nx, ny, nz, 0.5, 1,
    );
    idx.push(base, base + 1, base + 2);
  }
  // Bottom cap
  const bBase = v.length / 8;
  v.push(
    -h, -h, -h, 0, -1, 0, 0, 0,
    h, -h, -h, 0, -1, 0, 1, 0,
    h, -h, h, 0, -1, 0, 1, 1,
    -h, -h, h, 0, -1, 0, 0, 1,
  );
  idx.push(bBase, bBase + 1, bBase + 2, bBase, bBase + 2, bBase + 3);
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

function createPrismGeometry(sides = 8): MeshGeometry {
  const v: number[] = [];
  const idx: number[] = [];
  const h = 0.5;
  const r = 0.5;

  // Side quads
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const x0 = Math.cos(a0) * r;
    const z0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;
    const nx = Math.cos(am);
    const nz = Math.sin(am);
    const base = v.length / 8;
    // Outward CCW around +Y means stepping from a1 -> a0 on +Z-forward right-handed axes
    v.push(
      x1, -h, z1, nx, 0, nz, 0, 0,
      x0, -h, z0, nx, 0, nz, 1, 0,
      x0, h, z0, nx, 0, nz, 1, 1,
      x1, h, z1, nx, 0, nz, 0, 1,
    );
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Top cap (+Y)
  const topCenter = v.length / 8;
  v.push(0, h, 0, 0, 1, 0, 0.5, 0.5);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    v.push(cx, h, cz, 0, 1, 0, cx + 0.5, cz + 0.5);
  }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    idx.push(topCenter, topCenter + 1 + next, topCenter + 1 + i);
  }

  // Bottom cap (-Y)
  const botCenter = v.length / 8;
  v.push(0, -h, 0, 0, -1, 0, 0.5, 0.5);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    v.push(cx, -h, cz, 0, -1, 0, cx + 0.5, cz + 0.5);
  }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    idx.push(botCenter, botCenter + 1 + i, botCenter + 1 + next);
  }

  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

// ---------- GLSL ES 3.00 SHADERS ----------

const FULLSCREEN_VERT_SRC = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.9999, 1.0);
}
`;

const SKY_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uCelestialColor;
uniform float uCelestialMode;
uniform float uStarAlpha;
uniform float uAuroraAlpha;
uniform float uNightFactor;
uniform float uElapsed;
uniform vec3 uSunDir;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uTanHalfFov;
uniform float uAspect;
uniform float uDirectToScreen;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

vec3 acesToneMap(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 ray = normalize(
    uCamForward +
    uCamRight * (ndc.x * uAspect * uTanHalfFov) +
    uCamUp * (ndc.y * uTanHalfFov)
  );

  vec3 skyTopLin = toLinear(uSkyTop);
  vec3 skyMidLin = toLinear(uSkyMid);
  vec3 skyHorLin = toLinear(uSkyHorizon);
  vec3 celLin = toLinear(uCelestialColor);

  // Calibrated to the level lateral 3D camera pitch (~-3.5 deg) so horizon, zenith, aurora & sun frame cleanly!
  float h = clamp(ray.y * 3.0 + 0.08, 0.0, 1.0);
  vec3 col = mix(skyHorLin, skyMidLin, smoothstep(0.0, 0.45, h));
  col = mix(col, skyTopLin, smoothstep(0.38, 0.96, h));

  // Warm horizon Rayleigh scattering band
  float horizBand = exp(-abs(ray.y + 0.01) * 10.5);
  col += skyHorLin * (0.24 * horizBand * (1.0 - uNightFactor * 0.5));

  // Procedural twinkling pinpoint round starfield (uniform aspect grid + crisp radius!)
  if (uStarAlpha > 0.02 && ray.y > -0.02) {
    vec2 skyGrid = vec2(atan(ray.x, -ray.z) * 68.0, ray.y * 68.0);
    vec2 cell = floor(skyGrid);
    vec2 local = fract(skyGrid) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.968) {
      float twinkle = 0.52 + 0.48 * sin(uElapsed * (2.6 + rnd * 4.5) + rnd * 31.4);
      float starShape = 1.0 - smoothstep(0.02, 0.14, length(local));
      col += vec3(1.15, 1.20, 1.32) * starShape * twinkle * uStarAlpha * smoothstep(-0.01, 0.08, ray.y);
    }
  }

  // Animated Aurora Borealis curtains framed cleanly across the visible upper sky
  if (uAuroraAlpha > 0.02 && ray.y > 0.02) {
    float ax = ray.x * 2.8 + ray.z * 0.6;
    float wave1 = sin(ax * 2.6 + uElapsed * 0.48) * 0.032 + cos(ax * 5.2 - uElapsed * 0.25) * 0.014;
    float band1 = exp(-pow((ray.y - 0.14 - wave1) * 16.0, 2.0));
    float wave2 = cos(ax * 3.1 - uElapsed * 0.38) * 0.028;
    float band2 = exp(-pow((ray.y - 0.19 - wave2) * 18.0, 2.0));
    float curtain = 0.65 + 0.35 * sin(ax * 14.0 + uElapsed * 1.1);
    vec3 auroraCol = mix(vec3(0.08, 0.98, 0.62), vec3(0.56, 0.22, 1.0), clamp(band2 * 1.2, 0.0, 1.0));
    col += auroraCol * (band1 * 0.72 + band2 * 0.52) * curtain * uAuroraAlpha;
  }

  // Celestial disc (Sun / Sunset / Crescent Moon / Giant Neon Synthwave Striped Sun) framed in upper sky!
  float celElev = uCelestialMode > 2.5 ? 0.11 : clamp(uSunDir.y * 0.19, 0.10, 0.18);
  vec3 cDir = normalize(vec3(uSunDir.x * 0.42 + 0.22, celElev, -0.92));
  float dotC = dot(ray, cDir);
  float halo = pow(max(0.0, dotC), 14.0) * 0.46 + pow(max(0.0, dotC), 64.0) * 0.44;
  col += celLin * halo;

  float discEdge = uCelestialMode > 2.5 ? 0.9905 : 0.9968;
  if (dotC > discEdge - 0.0018) {
    float discMask = smoothstep(discEdge - 0.0018, discEdge + 0.0008, dotC);
    vec3 discCol = celLin;
    if (uCelestialMode > 2.5) {
      // Iconic retro Outrun synthwave striped sun!
      float relY = ray.y - cDir.y;
      float stripeY = relY * 95.0;
      float cut = step(0.30, fract(stripeY)) + step(0.012, relY);
      discCol = toLinear(mix(vec3(1.0, 0.14, 0.58), vec3(1.0, 0.90, 0.28), clamp(relY * 14.0 + 0.55, 0.0, 1.0)));
      discMask *= clamp(cut, 0.0, 1.0);
    } else if (uCelestialMode > 1.5 && uCelestialMode < 2.5) {
      // Subtle crescent shadow for moon
      vec3 shadowDir = normalize(cDir + vec3(0.032, 0.016, 0.0));
      float crescent = smoothstep(0.9968, 0.9982, dot(ray, shadowDir));
      discMask *= (1.0 - crescent * 0.80);
    }
    col = mix(col, discCol * 1.65, discMask);
  }

  // Below horizon subtle depth tint (strictly ordered smoothstep!)
  if (ray.y < -0.04) {
    float belowMask = 1.0 - smoothstep(-0.35, -0.04, ray.y);
    col = mix(col, skyHorLin * 0.38, belowMask);
  }

  if (uDirectToScreen > 0.5) {
    col = pow(acesToneMap(col), vec3(1.0 / 2.2));
  }
  outColor = vec4(col, 1.0);
}
`;

const SHADOW_VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 3) in vec4 aRow0;
layout(location = 4) in vec4 aRow1;
layout(location = 5) in vec4 aRow2;

uniform mat4 uLightViewProj;

void main() {
  // Exclude overhead clouds (y > 96) and distant horizon mountains (z < -92) from shadow map
  // so floating clouds never stamp giant grey shadows across distant peaks or the track.
  if (aRow1.w > 96.0 || aRow2.w < -92.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 worldPos = vec3(
    dot(aRow0.xyz, aPos) + aRow0.w,
    dot(aRow1.xyz, aPos) + aRow1.w,
    dot(aRow2.xyz, aPos) + aRow2.w
  );
  gl_Position = uLightViewProj * vec4(worldPos, 1.0);
}
`;

const SHADOW_FRAG_SRC = `#version 300 es
precision mediump float;
void main() {
  // Depth written automatically to DEPTH_COMPONENT24 attachment
}
`;

const VOXEL_VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aRow0;
layout(location = 4) in vec4 aRow1;
layout(location = 5) in vec4 aRow2;
layout(location = 6) in vec4 aColorMat;

uniform mat4 uViewProj;
uniform mat4 uLightViewProj;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;
out vec3 vColor;
out float vEmissive;
out float vGloss;
out vec4 vShadowCoord;
out vec3 vFaceMetrics; // x: world face width (U), y: world face height (V), z: ortho-box mask

void main() {
  vec3 worldPos = vec3(
    dot(aRow0.xyz, aPos) + aRow0.w,
    dot(aRow1.xyz, aPos) + aRow1.w,
    dot(aRow2.xyz, aPos) + aRow2.w
  );

  // Exact normal transform via cofactor matrix (inverse transpose up to positive determinant)
  // so non-uniformly stretched slabs, cliffs, and pyramids stay 100% accurately lit.
  vec3 col0 = vec3(aRow0.x, aRow1.x, aRow2.x);
  vec3 col1 = vec3(aRow0.y, aRow1.y, aRow2.y);
  vec3 col2 = vec3(aRow0.z, aRow1.z, aRow2.z);
  vec3 cof0 = cross(col1, col2);
  vec3 cof1 = cross(col2, col0);
  vec3 cof2 = cross(col0, col1);
  vec3 worldNormal = normalize(mat3(cof0, cof1, cof2) * aNormal);

  // World-space face dimensions along U and V for uniform MagicaVoxel micro-bevels
  vec3 sc = vec3(length(col0), length(col1), length(col2));
  vec3 absN = abs(aNormal);
  float faceW = mix(mix(sc.x, sc.z, step(0.5, absN.x)), sc.x, step(0.5, absN.y));
  float faceH = mix(sc.y, sc.z, step(0.5, absN.y));
  float isOrthoBox = step(0.95, max(absN.x, max(absN.y, absN.z)));

  vWorldPos = worldPos;
  vWorldNormal = worldNormal;
  vUv = aUv;
  vColor = aColorMat.rgb;
  vEmissive = floor(aColorMat.w) / 255.0;
  vGloss = fract(aColorMat.w);
  vFaceMetrics = vec3(faceW, faceH, isOrthoBox);

  // Calibrated single normal-offset prevents surface acne without peter-panning feet/coins
  vec3 biasedPos = worldPos + worldNormal * 0.18;
  vShadowCoord = uLightViewProj * vec4(biasedPos, 1.0);

  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

const VOXEL_FRAG_SRC = `#version 300 es
precision highp float;
precision highp sampler2DShadow;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;
in vec3 vColor;
in float vEmissive;
in float vGloss;
in vec4 vShadowCoord;
in vec3 vFaceMetrics;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uHasShadowMap;
uniform sampler2DShadow uShadowMap;
uniform float uElapsed;
uniform float uWaterShimmer;
uniform float uDirectToScreen;
uniform vec3 uHeroLightPos;
uniform vec3 uHeroLightColor;
uniform float uHeroLightRadius;
uniform vec3 uAccentLightPos;
uniform vec3 uAccentLightColor;
uniform float uAccentLightRadius;

out vec4 outColor;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

// AgX Punchy Filmic Tone Mapping (outputs sRGB directly — do NOT apply a second gamma pow!)
vec3 agxPunchyToSrgb(vec3 val) {
  const mat3 agxMat = mat3(
    0.842479062253094, 0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772, 0.0784336,
    0.0792237451477643, 0.0791661274605434, 0.879142973793104
  );
  const mat3 agxOut = mat3(
    1.19687900512017, -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
    -0.0990297440797205, -0.0989611768448433, 1.15107367264116
  );
  vec3 v = max(val, vec3(1e-6));
  v = agxMat * v;
  v = clamp((log2(v) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 v2 = v * v;
  vec3 v4 = v2 * v2;
  vec3 poly = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
  // Punchy look in sRGB-encoded AgX log space before outset matrix
  poly = pow(max(poly, vec3(0.0)), vec3(1.24));
  float luma = dot(poly, vec3(0.2126, 0.7152, 0.0722));
  poly = luma + (poly - luma) * 1.26;
  return clamp(agxOut * poly, 0.0, 1.0);
}

// Cook-Torrance GGX Microfacet PBR helpers
float dGGX(float ndoth, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = (ndoth * ndoth) * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * d * d, 0.0001);
}

float gSchlickGGX(float ndotx, float rough) {
  float r = rough + 1.0;
  float k = (r * r) * 0.125;
  return ndotx / max(ndotx * (1.0 - k) + k, 0.0001);
}

vec3 fSchlick(float cosTheta, vec3 f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// Band-free procedural 3D micro-grain for tactile voxel terrain/stone/foliage surfaces
float voxelMicroGrain(vec3 p) {
  vec3 q = floor(p * 0.42);
  float h = fract(sin(dot(q, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  return h * 2.0 - 1.0;
}

// Interleaved gradient noise for banding-free rotated Vogel disk PCF
float interleavedNoise(vec2 pos) {
  return fract(52.9829189 * fract(dot(pos, vec2(0.06711056, 0.00583715))));
}

float sampleShadowPCF(vec4 sc, float ndotl) {
  if (uHasShadowMap < 0.5) return 1.0;
  vec3 proj = sc.xyz / sc.w * 0.5 + 0.5;
  if (proj.x < 0.006 || proj.x > 0.994 || proj.y < 0.006 || proj.y > 0.994 || proj.z > 0.998) {
    return 1.0;
  }
  float bias = max(0.00075 * (1.0 - ndotl), 0.00024);
  float refDepth = proj.z - bias;
  float angle = interleavedNoise(gl_FragCoord.xy) * 6.2831853;
  float ca = cos(angle);
  float sa = sin(angle);
  mat2 rot = mat2(ca, -sa, sa, ca);
  vec2 spread = vec2(2.0 / ${SHADOW_MAP_SIZE}.0);

  // 9-tap Vogel spiral disk — velvety soft diorama shadows with zero 3x3 grid banding
  const vec2 POISSON[9] = vec2[9](
    vec2( 0.000,  0.000),
    vec2( 0.354,  0.000),
    vec2(-0.369,  0.338),
    vec2( 0.056, -0.610),
    vec2( 0.440,  0.549),
    vec2(-0.779, -0.171),
    vec2( 0.659, -0.547),
    vec2(-0.157,  0.903),
    vec2(-0.556, -0.789)
  );

  float sum = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 off = (rot * POISSON[i]) * spread;
    sum += texture(uShadowMap, vec3(proj.xy + off, refDepth));
  }
  return sum / 9.0;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  // Animated water ripple normal perturbation + shimmering interference caustics on rivers/oceans
  bool isWaterPlane = uWaterShimmer > 0.5 && N.y > 0.92 && vWorldPos.y < -19.0 && vGloss > 0.84;
  float waterCaustic = 0.0;
  if (isWaterPlane) {
    float w1 = sin(vWorldPos.x * 0.14 + uElapsed * 2.5 + vWorldPos.z * 0.09);
    float w2 = cos(vWorldPos.x * 0.23 - uElapsed * 1.9 + vWorldPos.z * 0.16);
    float w3 = sin((vWorldPos.x - vWorldPos.z) * 0.18 + uElapsed * 2.1);
    N = normalize(vec3((w1 + w2 * 0.6) * 0.085, 1.0, (w2 - w1 * 0.5 + w3 * 0.35) * 0.085));
    float cNet = abs(w1 * w2 + w3 * 0.45);
    waterCaustic = smoothstep(0.62, 1.05, cNet) * 0.24;
  }

  // Uniform world-space MagicaVoxel micro-bevel seam + crisp sunlit top-edge catchlight
  float distU = min(vUv.x, 1.0 - vUv.x) * vFaceMetrics.x;
  float distV = min(vUv.y, 1.0 - vUv.y) * vFaceMetrics.y;
  float edgeWorld = min(distU, distV);
  float seamW = clamp(min(vFaceMetrics.x, vFaceMetrics.y) * 0.14, 0.12, 0.42);
  float edgeMask = smoothstep(0.0, seamW, edgeWorld);

  // Tactile cavity / edge / ground-contact / cliff-overhang AO
  float edgeAO = mix(1.0, mix(0.86, 1.0, edgeMask), vFaceMetrics.z);
  float groundContact = 1.0 - (1.0 - smoothstep(0.0, 2.8, abs(vWorldPos.y))) * (1.0 - abs(N.y)) * 0.17;
  float overhangAO = 1.0 - smoothstep(-5.8, -3.4, vWorldPos.y) * (1.0 - smoothstep(-3.0, -1.6, vWorldPos.y))
    * step(0.4, abs(N.z)) * step(10.0, abs(vWorldPos.z)) * 0.20;
  float totalAO = clamp(edgeAO * groundContact * overhangAO, 0.52, 1.0);

  // Subtle vertical painterly gradient on upright faces + micro-grain on matte terrain/rocks
  float vertShade = mix(1.0, mix(0.93, 1.05, vUv.y), (1.0 - abs(N.y)) * vFaceMetrics.z);
  float grainMask = (1.0 - smoothstep(0.55, 0.85, vGloss)) * (1.0 - vEmissive) * step(4.5, max(vFaceMetrics.x, vFaceMetrics.y));
  float microTex = 1.0 + voxelMicroGrain(vWorldPos) * 0.024 * grainMask;
  float topSheen = (N.y > 0.5) ? 1.07 : ((N.y < -0.5) ? 0.70 : 1.0);

  // Linear-space albedo & environment lights
  vec3 rawAlbedo = toLinear(vColor) * vertShade * microTex * topSheen;
  vec3 sunColLin = toLinear(uSunColor);
  vec3 ambSkyLin = toLinear(uAmbientSky);
  vec3 ambGndLin = toLinear(uAmbientGround);
  vec3 rimColLin = toLinear(uRimColor);
  vec3 fogColLin = toLinear(uFogColor);

  // Occlusion-based chromatic color ramping: shift crevices & shadows toward rich cool sky hues (never dead grey!)
  vec3 shadowHueTint = normalize(ambSkyLin + vec3(0.08, 0.10, 0.22)) * 0.82;
  vec3 albedo = mix(rawAlbedo * shadowHueTint * 1.15, rawAlbedo, totalAO);

  // Directional sun diffuse with subtle wrap-lighting + 9-tap Vogel disk PCF shadow
  float rawNdotL = dot(N, L);
  float ndotl = max(rawNdotL, 0.0);
  float wrapDiff = clamp((rawNdotL + 0.16) / 1.16, 0.0, 1.0);
  float ndotv = max(dot(N, V), 0.001);
  float shadow = sampleShadowPCF(vShadowCoord, ndotl);

  // Stylized Cook-Torrance GGX Microfacet PBR Specular BRDF
  vec3 H = normalize(L + V);
  float ndoth = max(dot(N, H), 0.0);
  float vdoth = max(dot(V, H), 0.0);
  float roughness = clamp(1.0 - vGloss * 0.84, 0.13, 0.94);
  float metalness = smoothstep(0.68, 0.96, vGloss) * 0.52;
  vec3 F0 = mix(vec3(0.04), rawAlbedo, metalness);
  float D = dGGX(ndoth, roughness);
  float G = gSchlickGGX(ndotl, roughness) * gSchlickGGX(ndotv, roughness);
  vec3 F = fSchlick(vdoth, F0);
  vec3 kS = F;
  vec3 kD = (vec3(1.0) - kS) * (1.0 - metalness * 0.65);
  vec3 specBRDF = (D * G * F) / max(4.0 * ndotl * ndotv, 0.001);
  vec3 sunSpec = min(specBRDF * ndotl, vec3(2.2)) * sunColLin * shadow * (0.45 + 0.85 * vGloss);

  // Sky-to-ground hemisphere IBL diffuse + glossy environment mirror reflection
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = mix(ambGndLin, ambSkyLin, hemi) * (0.48 + 0.14 * totalAO);
  // Chromatic sky-bounce fill inside cast shadows for lush Octopath/Pixar shadow depth
  vec3 shadowBounce = ambSkyLin * (1.0 - shadow) * (0.14 + 0.08 * hemi);
  vec3 R = reflect(-V, N);
  float rUp = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 envReflCol = mix(mix(ambGndLin, fogColLin, smoothstep(0.0, 0.55, rUp)), ambSkyLin * 1.25, smoothstep(0.45, 1.0, rUp));
  vec3 fEnv = fSchlick(ndotv, F0);
  float envStrength = isWaterPlane ? 0.82 : (vGloss * vGloss * 0.42);
  vec3 envSpec = envReflCol * fEnv * envStrength * (0.45 + 0.55 * totalAO);

  // Subsurface Scattering (SSS) backlit translucency on matte foliage, clouds & snow ridges
  float backScatter = pow(clamp(dot(V, -L + N * 0.42), 0.0, 1.0), 3.0);
  float sssMask = (1.0 - smoothstep(0.35, 0.72, vGloss)) * (1.0 - vEmissive);
  vec3 sssGlow = rawAlbedo * sunColLin * backScatter * sssMask * (0.20 + 0.18 * shadow);

  // Tactile sunlit micro-bevel catchlights along crisp voxel edges
  float bevelCatch = vFaceMetrics.z * (1.0 - smoothstep(0.0, seamW * 1.1, distV))
    * step(0.5, vUv.y) * (1.0 - abs(N.y)) * (0.045 + 0.10 * vGloss) * (0.35 + 0.65 * shadow);
  float topRimBevel = vFaceMetrics.z * (1.0 - edgeMask) * max(0.0, N.y) * (0.055 + 0.09 * vGloss);

  // Directional Fresnel rim light for crisp 3D miniature figure-ground separation
  float fresnel = pow(1.0 - ndotv, 3.2);
  vec3 rim = rimColLin * fresnel * uRimStrength * (0.30 + 0.70 * hemi);

  // Dynamic local point-light pools (Hero glow + Boss / Accent glow) with soft specular sheen
  vec3 localLight = vec3(0.0);
  if (uHeroLightRadius > 1.0) {
    vec3 toHero = uHeroLightPos - vWorldPos;
    float dH = length(toHero);
    float attH = clamp(1.0 - dH / uHeroLightRadius, 0.0, 1.0);
    vec3 lH = toHero / max(dH, 0.001);
    float ndlH = max(0.24, dot(N, lH));
    vec3 hCol = toLinear(uHeroLightColor);
    localLight += hCol * (attH * attH * ndlH * 0.92);
    float specH = pow(max(dot(N, normalize(lH + V)), 0.0), mix(14.0, 48.0, vGloss)) * vGloss * attH * attH * 0.35;
    sunSpec += hCol * specH;
  }
  if (uAccentLightRadius > 1.0) {
    vec3 toAcc = uAccentLightPos - vWorldPos;
    float dA = length(toAcc);
    float attA = clamp(1.0 - dA / uAccentLightRadius, 0.0, 1.0);
    vec3 lA = toAcc / max(dA, 0.001);
    float ndlA = max(0.24, dot(N, lA));
    vec3 aCol = toLinear(uAccentLightColor);
    localLight += aCol * (attA * attA * ndlA * 1.02);
    float specA = pow(max(dot(N, normalize(lA + V)), 0.0), mix(14.0, 48.0, vGloss)) * vGloss * attA * attA * 0.35;
    sunSpec += aCol * specA;
  }

  // Combine diffuse + GGX specular + IBL sky reflection + SSS + water caustics + rim
  vec3 directDiff = kD * albedo * sunColLin * wrapDiff * shadow * 1.24;
  vec3 lit = albedo * (ambient + shadowBounce + localLight)
    + directDiff
    + sunSpec
    + envSpec
    + sssGlow
    + sunColLin * (bevelCatch + topRimBevel + waterCaustic)
    + rim;

  // Emissive channel outputs HDR radiance (>1.0) so post-processing Bloom produces soft optical halos!
  vec3 emissiveCol = toLinear(vColor) * (1.48 + vEmissive * 1.18) + vec3(0.035);
  vec3 finalCol = mix(lit, emissiveCol, clamp(vEmissive, 0.0, 1.0));

  // Atmospheric distance fog with subtle warm Mie sun in-scattering & ordered depth mist
  float dist = length(uCamPos - vWorldPos);
  float fogDist = max(0.0, dist - 245.0);
  float fogFactor = 1.0 - exp(-fogDist * uFogDensity);
  float depthMist = (1.0 - smoothstep(-185.0, -36.0, vWorldPos.z)) * 0.25;
  float totalFog = clamp(max(fogFactor, depthMist * (1.0 - vEmissive * 0.72)), 0.0, 0.78);
  float sunScatter = pow(max(dot(-V, L), 0.0), 5.0) * 0.18;
  vec3 atmFogCol = mix(fogColLin, sunColLin * 1.1, sunScatter);
  finalCol = mix(finalCol, atmFogCol, totalFog);

  if (uDirectToScreen > 0.5) {
    finalCol = agxPunchyToSrgb(finalCol * 1.38);
  }
  outColor = vec4(max(finalCol, vec3(0.0)), 1.0);
}
`;

// Pass 4: Bright-pass highlight & emissive extraction for soft diorama Bloom
const BLOOM_EXTRACT_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSceneTex;
uniform vec2 uTexelSize;

void main() {
  // 4-tap box filter downsample to prevent shimmering fireflies
  vec3 c =
    texture(uSceneTex, vUv + uTexelSize * vec2(-0.5, -0.5)).rgb +
    texture(uSceneTex, vUv + uTexelSize * vec2( 0.5, -0.5)).rgb +
    texture(uSceneTex, vUv + uTexelSize * vec2(-0.5,  0.5)).rgb +
    texture(uSceneTex, vUv + uTexelSize * vec2( 0.5,  0.5)).rgb;
  c *= 0.25;

  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.28;
  float thresh = 0.86;
  float soft = clamp(luma - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 0.0001);
  float contrib = max(soft, luma - thresh) / max(luma, 0.0001);
  outColor = vec4(c * max(contrib, 0.0), 1.0);
}
`;

// Pass 5: Separable 9-tap Gaussian Blur
const BLOOM_BLUR_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uInputTex;
uniform vec2 uDir;

void main() {
  vec3 col = texture(uInputTex, vUv).rgb * 0.227027;
  col += (texture(uInputTex, vUv + uDir * 1.384615).rgb + texture(uInputTex, vUv - uDir * 1.384615).rgb) * 0.316216;
  col += (texture(uInputTex, vUv + uDir * 3.230769).rgb + texture(uInputTex, vUv - uDir * 3.230769).rgb) * 0.070270;
  outColor = vec4(col, 1.0);
}
`;

// Pass 6: HD-2D Miniature Composite + Volumetric Sun Shafts + Screen-Space Camera-Lens Raindrops + Bloom + AgX Punchy Filmic
const POST_COMPOSITE_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform vec2 uTexelSize;
uniform float uBloomStrength;
uniform float uTiltShiftStrength;
uniform float uChromaticFlash;
uniform float uRainIntensity;
uniform float uStormFactor;
uniform float uRainWind;
uniform float uElapsed;
uniform float uAspect;
uniform vec2 uSunScreenPos;
uniform float uSunShaftStrength;
uniform vec3 uSunColor;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

// AgX Punchy Filmic Tone Mapping (outputs sRGB directly — do NOT apply a second gamma pow!)
vec3 agxPunchyToSrgb(vec3 val) {
  const mat3 agxMat = mat3(
    0.842479062253094, 0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772, 0.0784336,
    0.0792237451477643, 0.0791661274605434, 0.879142973793104
  );
  const mat3 agxOut = mat3(
    1.19687900512017, -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
    -0.0990297440797205, -0.0989611768448433, 1.15107367264116
  );
  vec3 v = max(val, vec3(1e-6));
  v = agxMat * v;
  v = clamp((log2(v) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 v2 = v * v;
  vec3 v4 = v2 * v2;
  vec3 poly = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
  // Punchy look in sRGB-encoded AgX log space before outset matrix
  poly = pow(max(poly, vec3(0.0)), vec3(1.24));
  float luma = dot(poly, vec3(0.2126, 0.7152, 0.0722));
  poly = luma + (poly - luma) * 1.26;
  return clamp(agxOut * poly, 0.0, 1.0);
}

float interleavedNoise(vec2 pos) {
  return fract(52.9829189 * fract(dot(pos, vec2(0.06711056, 0.00583715))));
}

vec3 hash32(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}

// Analytical, cell-bounded impact raindrop layer (ZERO grid seam lines, ZERO donut artifacts!)
// Returns vec4(normalX, normalY, blurMask, splashRing)
vec4 lensImpactLayer(vec2 p, float t, float scale, float density, float seedOffset) {
  vec2 st = p * scale;
  vec2 id = floor(st);
  vec2 gv = fract(st) - 0.5;
  vec3 rnd = hash32(id + seedOffset);
  if (rnd.x > density) return vec4(0.0);

  // Lifecycle: crisp impact -> brief splash ring -> calm blurred water bead -> fade out
  float cycle = fract(t * (0.24 + rnd.y * 0.22) + rnd.z * 11.7);
  float fadeIn = smoothstep(0.0, 0.04, cycle);
  float fadeOut = 1.0 - smoothstep(0.55, 0.94, cycle);
  float life = fadeIn * fadeOut;
  if (life <= 0.001) return vec4(0.0);

  // Natural droplet radius strictly bounded inside cell so splash ring NEVER touches cell edges (<= 0.46)
  float baseR = 0.085 + rnd.z * 0.075;
  float maxFootprint = baseR * 2.15;
  float maxOff = max(0.0, 0.46 - maxFootprint);
  vec2 offs = (rnd.yz - 0.5) * 2.0 * maxOff;

  vec2 d = gv - offs;
  vec2 ell = vec2(d.x, d.y * 0.86);
  float dist = length(ell);

  // Smooth spherical lens dome (r in [0..1]) — exact analytical normal, zero center flat spot!
  float rNorm = dist / baseR;
  float mask = smoothstep(1.0, 0.72, rNorm) * life;
  vec2 normal = (rNorm < 1.0) ? (ell / baseR) * sqrt(max(0.0, 1.0 - rNorm * rNorm)) * mask : vec2(0.0);

  // Delicate expanding splash ring right when the drop lands on the glass
  float impactP = clamp(cycle / 0.16, 0.0, 1.0);
  float ringFade = (1.0 - impactP) * smoothstep(0.0, 0.03, cycle);
  float ringR = baseR * (0.85 + impactP * 1.15);
  float ring = smoothstep(0.024, 0.0, abs(dist - ringR)) * ringFade;

  return vec4(normal, mask, ring);
}

// Sparse slow-sliding gravity drip layer with analytical normals & bounded micro-beads
// Returns vec4(normalX, normalY, blurMask, trailMask)
vec4 lensDripLayer(vec2 p, float t, float scale, float windX, float density, float seedOffset) {
  vec2 grid = vec2(1.8, 0.85) * scale;
  vec2 st = p * grid;
  st.y += t * 0.16;
  vec2 id = floor(st);
  vec3 rnd = hash32(id + seedOffset);
  if (rnd.x > density) return vec4(0.0);

  vec2 gv = fract(st) - 0.5;
  float localT = t * (0.52 + rnd.z * 0.28) + rnd.y * 6.28318;
  float dropY = -sin(localT + sin(localT + sin(localT) * 0.45)) * 0.30;
  float xOff = clamp((rnd.y - 0.5) * 0.42 + sin(p.y * 12.0 + rnd.z * 9.0) * 0.06 + windX * 0.04, -0.32, 0.32);

  // Main teardrop bead (strictly bounded within cell)
  vec2 d = (gv - vec2(xOff, dropY)) / vec2(1.8, 0.85);
  float baseR = 0.042 + rnd.z * 0.018;
  vec2 ell = vec2(d.x, d.y * 0.78);
  float dist = length(ell);
  float rNorm = dist / baseR;
  float mainMask = smoothstep(1.0, 0.68, rNorm);
  vec2 nMain = (rNorm < 1.0) ? (ell / baseR) * sqrt(max(0.0, 1.0 - rNorm * rNorm)) * mainMask : vec2(0.0);

  // Soft wet blur trail + tiny micro-beads behind the sliding drop
  float above = smoothstep(0.0, 0.04, gv.y - dropY) * smoothstep(0.42, dropY, gv.y);
  float xDist = abs(gv.x - xOff) / 1.8;
  float trailBlur = smoothstep(baseR * 0.65, 0.0, xDist) * above * 0.45;

  // Pinched micro-beads along trail (strictly inside cell)
  float beadY = (fract((gv.y + 0.5) * 6.0) - 0.5) / 6.0;
  vec2 bd = vec2(gv.x - xOff, beadY) / vec2(1.8, 0.85);
  float bR = baseR * 0.38;
  float bNorm = length(bd) / bR;
  float beadMask = smoothstep(1.0, 0.60, bNorm) * above * 0.75;
  vec2 nBead = (bNorm < 1.0) ? (bd / bR) * beadMask * 0.55 : vec2(0.0);

  float mask = max(mainMask, max(beadMask, trailBlur));
  vec2 normal = nMain + nBead * (1.0 - mainMask);
  return vec4(normal, mask, trailBlur);
}

void main() {
  // Subtle HD-2D tilt-shift miniature DoF
  float bandDist = abs(vUv.y - 0.52);
  float tiltBlur = smoothstep(0.27, 0.50, bandDist) * uTiltShiftStrength;

  vec3 col;
  if (uChromaticFlash > 0.005) {
    vec2 dir = (vUv - 0.5) * uChromaticFlash * 0.014;
    col = vec3(
      texture(uSceneTex, vUv + dir).r,
      texture(uSceneTex, vUv).g,
      texture(uSceneTex, vUv - dir).b
    );
  } else {
    col = texture(uSceneTex, vUv).rgb;
  }

  if (tiltBlur > 0.01) {
    float r = tiltBlur * 2.4;
    vec3 blurCol = col * 0.32;
    blurCol += texture(uSceneTex, vUv + uTexelSize * vec2( r,  r * 0.7)).rgb * 0.17;
    blurCol += texture(uSceneTex, vUv + uTexelSize * vec2(-r,  r * 0.7)).rgb * 0.17;
    blurCol += texture(uSceneTex, vUv + uTexelSize * vec2( r, -r * 0.7)).rgb * 0.17;
    blurCol += texture(uSceneTex, vUv + uTexelSize * vec2(-r, -r * 0.7)).rgb * 0.17;
    col = mix(col, blurCol, clamp(tiltBlur, 0.0, 0.82));
  }

  // ---- Screen-Space Camera-Lens Raindrops: Clean Localized Blur + Gentle Convex Refraction ----
  if (uRainIntensity > 0.02) {
    float rAmt = clamp(uRainIntensity, 0.0, 1.0);
    float sAmt = clamp(uStormFactor, 0.0, 1.0);
    vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);

    // Keep hero & obstacle lane super clean while letting natural drops hit around the glass
    float laneDist = length((vUv - vec2(0.36, 0.56)) * vec2(1.25, 1.95));
    float laneMask = mix(0.28, 1.0, smoothstep(0.14, 0.52, laneDist));

    float impDens = (0.16 + 0.14 * sAmt) * rAmt;
    float dripDens = (0.14 + 0.12 * sAmt) * rAmt;

    vec4 L1 = lensImpactLayer(p + vec2(0.11, -0.07), uElapsed, 8.5, impDens, 13.7);
    vec4 L2 = lensImpactLayer(p + vec2(-0.29, 0.19), uElapsed * 1.18 + 4.3, 13.0, impDens * 0.85, 47.3);
    vec4 D1 = lensDripLayer(p + vec2(0.05, 0.13), uElapsed, 5.2, uRainWind, dripDens, 91.1);

    // Combine cleanly via max-dominance (zero muddy overlap)
    vec2 n2 = L1.xy + L2.xy * 0.8 + D1.xy;
    float dropMask = clamp(max(max(L1.z, L2.z * 0.9), D1.z) * laneMask, 0.0, 1.0);
    float splashRing = clamp(max(L1.w, L2.w * 0.85) * (0.55 + 0.45 * laneMask), 0.0, 1.0);
    float totalMask = clamp(max(dropMask, splashRing * 0.7), 0.0, 1.0);

    if (totalMask > 0.005) {
      float borderSafe = smoothstep(0.0, 0.04, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
      // Subtle, realistic glass refraction (never scrambles background geometry!)
      vec2 refractOffset = clamp(n2, vec2(-1.0), vec2(1.0)) * (0.011 + 0.005 * sAmt) * borderSafe;
      vec2 refrUv = clamp(vUv - refractOffset, vec2(0.002), vec2(0.998));

      // Smooth 9-tap circular optical defocus blur strictly localized inside each raindrop/splash!
      float blurPx = (6.5 + 4.0 * sAmt) * (0.55 + 0.45 * dropMask);
      vec2 br = uTexelSize * blurPx;
      vec3 blurCol = texture(uSceneTex, refrUv).rgb * 0.20;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2( br.x, 0.0), 0.002, 0.998)).rgb * 0.10;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2(-br.x, 0.0), 0.002, 0.998)).rgb * 0.10;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2(0.0,  br.y), 0.002, 0.998)).rgb * 0.10;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2(0.0, -br.y), 0.002, 0.998)).rgb * 0.10;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2( br.x * 0.707,  br.y * 0.707), 0.002, 0.998)).rgb * 0.10;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2(-br.x * 0.707,  br.y * 0.707), 0.002, 0.998)).rgb * 0.10;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2( br.x * 0.707, -br.y * 0.707), 0.002, 0.998)).rgb * 0.10;
      blurCol += texture(uSceneTex, clamp(refrUv + vec2(-br.x * 0.707, -br.y * 0.707), 0.002, 0.998)).rgb * 0.10;

      // Delicate watery glint & rim (transparent water, never grey soap bubbles!)
      vec3 N3 = normalize(vec3(n2 * 1.25, 0.85));
      vec3 L3 = normalize(vec3(-0.45, 0.75, 0.48));
      float spec = pow(max(dot(N3, L3), 0.0), 26.0) * dropMask;
      float rim = pow(clamp(length(n2), 0.0, 1.0), 2.2) * dropMask;
      float lowerShade = clamp(-n2.y, 0.0, 1.0) * dropMask * 0.09;

      vec3 waterCol = blurCol * (1.0 - lowerShade) + vec3(0.75, 0.90, 1.0) * (rim * 0.14 + spec * 0.34);
      col = mix(col, waterCol, dropMask * 0.92);

      // Subtle translucent impact splash ring flash
      if (splashRing > 0.01) {
        col = mix(col, blurCol + vec3(0.32, 0.44, 0.56), splashRing * 0.38);
      }
    }
  }

  // ---- Screen-Space Volumetric Sun Shafts (Octopath HD-2D Atmospheric Light Scatter) ----
  if (uSunShaftStrength > 0.01) {
    vec2 toSun = uSunScreenPos - vUv;
    float sunDist = length(toSun * vec2(uAspect, 1.0));
    float radialFalloff = exp(-sunDist * 1.45);
    if (radialFalloff > 0.015) {
      vec2 stepUv = toSun * (0.62 / 8.0);
      float jitter = interleavedNoise(gl_FragCoord.xy);
      vec2 rayUv = vUv + stepUv * jitter;
      vec3 shaftAccum = vec3(0.0);
      float decay = 1.0;
      for (int i = 0; i < 8; i++) {
        rayUv += stepUv;
        vec3 s = texture(uBloomTex, clamp(rayUv, vec2(0.002), vec2(0.998))).rgb;
        shaftAccum += s * decay;
        decay *= 0.84;
      }
      vec3 sunTint = mix(vec3(1.0), toLinear(uSunColor), 0.60);
      // Soft atmospheric corona + occluded bloom light shafts (kept subtle so skies never wash out)
      vec3 shafts = (shaftAccum * 0.052 + sunTint * radialFalloff * 0.048) * sunTint * uSunShaftStrength * radialFalloff;
      col += shafts;
    }
  }

  // Add soft optical emissive Bloom
  vec3 bloom = texture(uBloomTex, vUv).rgb;
  col += bloom * uBloomStrength;

  // Gentle miniature camera lens vignette (subtle edge framing without darkening gameplay)
  vec2 vigUv = (vUv - 0.5) * vec2(1.12, 1.0);
  float vig = 1.0 - dot(vigUv, vigUv) * 0.22;
  col *= clamp(vig, 0.80, 1.0);

  // AgX Punchy Filmic Tone Mapping (already outputs sRGB!) + subtle split-tone shadow/highlight harmony
  vec3 srgb = agxPunchyToSrgb(col * 1.38);
  float luma = dot(srgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 splitShadow = vec3(0.95, 0.98, 1.06);
  vec3 splitHigh = vec3(1.03, 1.01, 0.97);
  srgb = clamp(srgb * mix(splitShadow, splitHigh, smoothstep(0.18, 0.78, luma)), 0.0, 1.0);

  outColor = vec4(srgb, 1.0);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

interface InstancedMeshGPU {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  instanceVbo: WebGLBuffer;
  indexCount: number;
}

function freeInstancedMesh(gl: WebGL2RenderingContext, m: InstancedMeshGPU | null): void {
  if (!m) return;
  gl.deleteVertexArray(m.vao);
  gl.deleteBuffer(m.vbo);
  gl.deleteBuffer(m.ibo);
  gl.deleteBuffer(m.instanceVbo);
}

function createInstancedMesh(
  gl: WebGL2RenderingContext,
  geom: MeshGeometry,
  maxInstances: number,
): InstancedMeshGPU | null {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  const instanceVbo = gl.createBuffer();
  if (!vao || !vbo || !ibo || !instanceVbo) {
    if (vao) gl.deleteVertexArray(vao);
    if (vbo) gl.deleteBuffer(vbo);
    if (ibo) gl.deleteBuffer(ibo);
    if (instanceVbo) gl.deleteBuffer(instanceVbo);
    return null;
  }

  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, geom.vertices, gl.STATIC_DRAW);
  const vStride = 8 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, vStride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, vStride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, vStride, 6 * 4);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, gl.STATIC_DRAW);

  gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo);
  gl.bufferData(gl.ARRAY_BUFFER, maxInstances * INSTANCE_FLOATS * 4, gl.DYNAMIC_DRAW);
  const iStride = INSTANCE_FLOATS * 4;
  for (let attr = 0; attr < 4; attr++) {
    const loc = 3 + attr;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, iStride, attr * 16);
    gl.vertexAttribDivisor(loc, 1);
  }

  gl.bindVertexArray(null);
  return { vao, vbo, ibo, instanceVbo, indexCount: geom.indices.length };
}

/**
 * Hardware-accelerated zero-dependency WebGL2 Instanced Voxel & HD-2D Diorama Engine.
 * Features:
 * - Texel-snapped 2048x2048 directional shadow mapping with rotated 9-tap Vogel disk PCF
 * - Linear-space lighting with world-space MagicaVoxel micro-bevels, sunlit edge catchlights,
 *   ground contact AO, cool sky-tinted shadow bounce, dynamic Hero/Accent point lights, and water ripples
 * - Multi-pass HDR Post-Processing: soft emissive Bloom, subtle HD-2D Tilt-Shift miniature DoF,
 *   chromatic impact flash, and Narkowicz ACES Filmic tone mapping (with seamless direct fallback)
 * - Zero per-frame heap allocations in the hot render loop
 */
export class WebGL3DRenderer {
  private gl: WebGL2RenderingContext;
  private skyProg: WebGLProgram;
  private shadowProg: WebGLProgram;
  private voxelProg: WebGLProgram;
  private bloomExtractProg: WebGLProgram | null;
  private bloomBlurProg: WebGLProgram | null;
  private postCompositeProg: WebGLProgram | null;
  private skyVao: WebGLVertexArrayObject;
  private boxMesh: InstancedMeshGPU;
  private pyramidMesh: InstancedMeshGPU;
  private prismMesh: InstancedMeshGPU;

  private shadowFbo: WebGLFramebuffer | null = null;
  private shadowTex: WebGLTexture | null = null;
  private dummyShadowTex: WebGLTexture | null = null;
  private hasShadowMap = false;

  // Offscreen HDR / Post-Processing FBOs
  private hasFloatColor = false;
  private postReady = false;
  private postWidth = 0;
  private postHeight = 0;
  private bloomWidth = 0;
  private bloomHeight = 0;
  private sceneFbo: WebGLFramebuffer | null = null;
  private sceneColorTex: WebGLTexture | null = null;
  private sceneDepthRbo: WebGLRenderbuffer | null = null;
  private sceneMsaaFbo: WebGLFramebuffer | null = null;
  private sceneMsaaColorRbo: WebGLRenderbuffer | null = null;
  private sceneMsaaDepthRbo: WebGLRenderbuffer | null = null;
  private bloomFboA: WebGLFramebuffer | null = null;
  private bloomTexA: WebGLTexture | null = null;
  private bloomFboB: WebGLFramebuffer | null = null;
  private bloomTexB: WebGLTexture | null = null;

  private readonly lightView = new Float32Array(16);
  private readonly lightProj = new Float32Array(16);
  private readonly lightViewProj = new Float32Array(16);
  private readonly scratchLightEye: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly scratchLightTarget: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly scratchUpY: Vec3 = { x: 0, y: 1, z: 0 };

  // Cached uniform locations
  private readonly uSky: Record<string, WebGLUniformLocation | null> = {};
  private readonly uShadowLightVP: WebGLUniformLocation | null;
  private readonly uVoxel: Record<string, WebGLUniformLocation | null> = {};
  private readonly uBloomExtract: Record<string, WebGLUniformLocation | null> = {};
  private readonly uBloomBlur: Record<string, WebGLUniformLocation | null> = {};
  private readonly uPost: Record<string, WebGLUniformLocation | null> = {};

  private disposed = false;

  private constructor(
    gl: WebGL2RenderingContext,
    skyProg: WebGLProgram,
    shadowProg: WebGLProgram,
    voxelProg: WebGLProgram,
    bloomExtractProg: WebGLProgram | null,
    bloomBlurProg: WebGLProgram | null,
    postCompositeProg: WebGLProgram | null,
    skyVao: WebGLVertexArrayObject,
    boxMesh: InstancedMeshGPU,
    pyramidMesh: InstancedMeshGPU,
    prismMesh: InstancedMeshGPU,
  ) {
    this.gl = gl;
    this.skyProg = skyProg;
    this.shadowProg = shadowProg;
    this.voxelProg = voxelProg;
    this.bloomExtractProg = bloomExtractProg;
    this.bloomBlurProg = bloomBlurProg;
    this.postCompositeProg = postCompositeProg;
    this.skyVao = skyVao;
    this.boxMesh = boxMesh;
    this.pyramidMesh = pyramidMesh;
    this.prismMesh = prismMesh;

    // Check optional half-float HDR FBO support (falls back seamlessly to RGBA8 if absent)
    this.hasFloatColor = Boolean(gl.getExtension('EXT_color_buffer_float'));

    const skyNames = [
      'uSkyTop',
      'uSkyMid',
      'uSkyHorizon',
      'uCelestialColor',
      'uCelestialMode',
      'uStarAlpha',
      'uAuroraAlpha',
      'uNightFactor',
      'uElapsed',
      'uSunDir',
      'uCamRight',
      'uCamUp',
      'uCamForward',
      'uTanHalfFov',
      'uAspect',
      'uDirectToScreen',
    ];
    for (const n of skyNames) this.uSky[n] = gl.getUniformLocation(skyProg, n);

    this.uShadowLightVP = gl.getUniformLocation(shadowProg, 'uLightViewProj');

    const voxelNames = [
      'uViewProj',
      'uLightViewProj',
      'uCamPos',
      'uSunDir',
      'uSunColor',
      'uAmbientSky',
      'uAmbientGround',
      'uRimColor',
      'uRimStrength',
      'uFogColor',
      'uFogDensity',
      'uHasShadowMap',
      'uShadowMap',
      'uElapsed',
      'uWaterShimmer',
      'uDirectToScreen',
      'uHeroLightPos',
      'uHeroLightColor',
      'uHeroLightRadius',
      'uAccentLightPos',
      'uAccentLightColor',
      'uAccentLightRadius',
    ];
    for (const n of voxelNames) this.uVoxel[n] = gl.getUniformLocation(voxelProg, n);

    if (bloomExtractProg) {
      this.uBloomExtract.uSceneTex = gl.getUniformLocation(bloomExtractProg, 'uSceneTex');
      this.uBloomExtract.uTexelSize = gl.getUniformLocation(bloomExtractProg, 'uTexelSize');
    }
    if (bloomBlurProg) {
      this.uBloomBlur.uInputTex = gl.getUniformLocation(bloomBlurProg, 'uInputTex');
      this.uBloomBlur.uDir = gl.getUniformLocation(bloomBlurProg, 'uDir');
    }
    if (postCompositeProg) {
      this.uPost.uSceneTex = gl.getUniformLocation(postCompositeProg, 'uSceneTex');
      this.uPost.uBloomTex = gl.getUniformLocation(postCompositeProg, 'uBloomTex');
      this.uPost.uTexelSize = gl.getUniformLocation(postCompositeProg, 'uTexelSize');
      this.uPost.uBloomStrength = gl.getUniformLocation(postCompositeProg, 'uBloomStrength');
      this.uPost.uTiltShiftStrength = gl.getUniformLocation(postCompositeProg, 'uTiltShiftStrength');
      this.uPost.uChromaticFlash = gl.getUniformLocation(postCompositeProg, 'uChromaticFlash');
      this.uPost.uRainIntensity = gl.getUniformLocation(postCompositeProg, 'uRainIntensity');
      this.uPost.uStormFactor = gl.getUniformLocation(postCompositeProg, 'uStormFactor');
      this.uPost.uRainWind = gl.getUniformLocation(postCompositeProg, 'uRainWind');
      this.uPost.uElapsed = gl.getUniformLocation(postCompositeProg, 'uElapsed');
      this.uPost.uAspect = gl.getUniformLocation(postCompositeProg, 'uAspect');
      this.uPost.uSunScreenPos = gl.getUniformLocation(postCompositeProg, 'uSunScreenPos');
      this.uPost.uSunShaftStrength = gl.getUniformLocation(postCompositeProg, 'uSunShaftStrength');
      this.uPost.uSunColor = gl.getUniformLocation(postCompositeProg, 'uSunColor');
    }

    // Bind invariant sampler unit uniforms once at startup
    gl.useProgram(voxelProg);
    gl.uniform1i(this.uVoxel.uShadowMap, 0);
    if (bloomExtractProg) {
      gl.useProgram(bloomExtractProg);
      gl.uniform1i(this.uBloomExtract.uSceneTex, 0);
    }
    if (bloomBlurProg) {
      gl.useProgram(bloomBlurProg);
      gl.uniform1i(this.uBloomBlur.uInputTex, 0);
    }
    if (postCompositeProg) {
      gl.useProgram(postCompositeProg);
      gl.uniform1i(this.uPost.uSceneTex, 0);
      gl.uniform1i(this.uPost.uBloomTex, 1);
    }
    gl.useProgram(null);

    // Static GL state
    gl.depthFunc(gl.LEQUAL);
    gl.clearDepth(1.0);

    this.initShadowMap();
    if (!this.hasShadowMap) {
      this.initDummyShadowTexture();
    }
  }

  static create(canvas: HTMLCanvasElement): WebGL3DRenderer | null {
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl2', {
        antialias: true,
        alpha: false,
        depth: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      return null;
    }
    if (!gl) return null;

    const skyProg = linkProgram(gl, FULLSCREEN_VERT_SRC, SKY_FRAG_SRC);
    const shadowProg = linkProgram(gl, SHADOW_VERT_SRC, SHADOW_FRAG_SRC);
    const voxelProg = linkProgram(gl, VOXEL_VERT_SRC, VOXEL_FRAG_SRC);
    const bloomExtractProg = linkProgram(gl, FULLSCREEN_VERT_SRC, BLOOM_EXTRACT_FRAG_SRC);
    const bloomBlurProg = linkProgram(gl, FULLSCREEN_VERT_SRC, BLOOM_BLUR_FRAG_SRC);
    const postCompositeProg = linkProgram(gl, FULLSCREEN_VERT_SRC, POST_COMPOSITE_FRAG_SRC);

    const skyVao = gl.createVertexArray();
    const boxMesh = createInstancedMesh(gl, createBoxGeometry(), MAX_BOXES);
    const pyramidMesh = createInstancedMesh(gl, createPyramidGeometry(), MAX_PYRAMIDS);
    const prismMesh = createInstancedMesh(gl, createPrismGeometry(8), MAX_PRISMS);

    if (!skyProg || !shadowProg || !voxelProg || !skyVao || !boxMesh || !pyramidMesh || !prismMesh) {
      if (skyProg) gl.deleteProgram(skyProg);
      if (shadowProg) gl.deleteProgram(shadowProg);
      if (voxelProg) gl.deleteProgram(voxelProg);
      if (bloomExtractProg) gl.deleteProgram(bloomExtractProg);
      if (bloomBlurProg) gl.deleteProgram(bloomBlurProg);
      if (postCompositeProg) gl.deleteProgram(postCompositeProg);
      if (skyVao) gl.deleteVertexArray(skyVao);
      freeInstancedMesh(gl, boxMesh);
      freeInstancedMesh(gl, pyramidMesh);
      freeInstancedMesh(gl, prismMesh);
      return null;
    }

    return new WebGL3DRenderer(
      gl,
      skyProg,
      shadowProg,
      voxelProg,
      bloomExtractProg,
      bloomBlurProg,
      postCompositeProg,
      skyVao,
      boxMesh,
      pyramidMesh,
      prismMesh,
    );
  }

  private initShadowMap(): void {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    if (!fbo || !tex) {
      if (fbo) gl.deleteFramebuffer(fbo);
      if (tex) gl.deleteTexture(tex);
      return;
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      SHADOW_MAP_SIZE,
      SHADOW_MAP_SIZE,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);

    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);

    if (complete) {
      this.shadowFbo = fbo;
      this.shadowTex = tex;
      this.hasShadowMap = true;
    } else {
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      this.hasShadowMap = false;
    }
  }

  private initDummyShadowTexture(): void {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      1,
      1,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.dummyShadowTex = tex;
  }

  private freePostTargets(): void {
    const gl = this.gl;
    if (this.sceneFbo) gl.deleteFramebuffer(this.sceneFbo);
    if (this.sceneColorTex) gl.deleteTexture(this.sceneColorTex);
    if (this.sceneDepthRbo) gl.deleteRenderbuffer(this.sceneDepthRbo);
    if (this.sceneMsaaFbo) gl.deleteFramebuffer(this.sceneMsaaFbo);
    if (this.sceneMsaaColorRbo) gl.deleteRenderbuffer(this.sceneMsaaColorRbo);
    if (this.sceneMsaaDepthRbo) gl.deleteRenderbuffer(this.sceneMsaaDepthRbo);
    if (this.bloomFboA) gl.deleteFramebuffer(this.bloomFboA);
    if (this.bloomTexA) gl.deleteTexture(this.bloomTexA);
    if (this.bloomFboB) gl.deleteFramebuffer(this.bloomFboB);
    if (this.bloomTexB) gl.deleteTexture(this.bloomTexB);
    this.sceneFbo = null;
    this.sceneColorTex = null;
    this.sceneDepthRbo = null;
    this.sceneMsaaFbo = null;
    this.sceneMsaaColorRbo = null;
    this.sceneMsaaDepthRbo = null;
    this.bloomFboA = null;
    this.bloomTexA = null;
    this.bloomFboB = null;
    this.bloomTexB = null;
    this.postReady = false;
  }

  private ensurePostTargets(width: number, height: number): boolean {
    if (!this.bloomExtractProg || !this.bloomBlurProg || !this.postCompositeProg) {
      return false;
    }
    if (this.postReady && this.postWidth === width && this.postHeight === height) {
      return true;
    }
    this.freePostTargets();

    const gl = this.gl;
    const bw = Math.max(32, Math.floor(width / 4));
    const bh = Math.max(32, Math.floor(height / 4));
    const maxSamples = Number(gl.getParameter(gl.MAX_SAMPLES) || 0);
    const msaaSamples = Math.min(4, maxSamples);

    const tryFormat = (internalFormat: number, type: number): boolean => {
      const sFbo = gl.createFramebuffer();
      const sTex = gl.createTexture();
      const sDepth = gl.createRenderbuffer();
      const bFboA = gl.createFramebuffer();
      const bTexA = gl.createTexture();
      const bFboB = gl.createFramebuffer();
      const bTexB = gl.createTexture();

      if (!sFbo || !sTex || !sDepth || !bFboA || !bTexA || !bFboB || !bTexB) {
        if (sFbo) gl.deleteFramebuffer(sFbo);
        if (sTex) gl.deleteTexture(sTex);
        if (sDepth) gl.deleteRenderbuffer(sDepth);
        if (bFboA) gl.deleteFramebuffer(bFboA);
        if (bTexA) gl.deleteTexture(bTexA);
        if (bFboB) gl.deleteFramebuffer(bFboB);
        if (bTexB) gl.deleteTexture(bTexB);
        return false;
      }

      const setupColorTex = (tex: WebGLTexture, w: number, h: number) => {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, gl.RGBA, type, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      };

      setupColorTex(sTex, width, height);
      gl.bindRenderbuffer(gl.RENDERBUFFER, sDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sDepth);
      const okScene = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

      setupColorTex(bTexA, bw, bh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bFboA);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bTexA, 0);
      const okA = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

      setupColorTex(bTexB, bw, bh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bFboB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bTexB, 0);
      const okB = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

      // Optional 4x hardware MSAA renderbuffer FBO for razor-sharp diagonal 3D voxel edges
      let msaaFbo: WebGLFramebuffer | null = null;
      let msaaColor: WebGLRenderbuffer | null = null;
      let msaaDepth: WebGLRenderbuffer | null = null;
      if (okScene && okA && okB && msaaSamples >= 2) {
        const mFbo = gl.createFramebuffer();
        const mCol = gl.createRenderbuffer();
        const mDep = gl.createRenderbuffer();
        if (mFbo && mCol && mDep) {
          gl.bindRenderbuffer(gl.RENDERBUFFER, mCol);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, msaaSamples, internalFormat, width, height);
          gl.bindRenderbuffer(gl.RENDERBUFFER, mDep);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, msaaSamples, gl.DEPTH_COMPONENT24, width, height);
          gl.bindFramebuffer(gl.FRAMEBUFFER, mFbo);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, mCol);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mDep);
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
            msaaFbo = mFbo;
            msaaColor = mCol;
            msaaDepth = mDep;
          } else {
            gl.deleteFramebuffer(mFbo);
            gl.deleteRenderbuffer(mCol);
            gl.deleteRenderbuffer(mDep);
          }
        } else {
          if (mFbo) gl.deleteFramebuffer(mFbo);
          if (mCol) gl.deleteRenderbuffer(mCol);
          if (mDep) gl.deleteRenderbuffer(mDep);
        }
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);

      if (okScene && okA && okB) {
        this.sceneFbo = sFbo;
        this.sceneColorTex = sTex;
        this.sceneDepthRbo = sDepth;
        this.sceneMsaaFbo = msaaFbo;
        this.sceneMsaaColorRbo = msaaColor;
        this.sceneMsaaDepthRbo = msaaDepth;
        this.bloomFboA = bFboA;
        this.bloomTexA = bTexA;
        this.bloomFboB = bFboB;
        this.bloomTexB = bTexB;
        this.postWidth = width;
        this.postHeight = height;
        this.bloomWidth = bw;
        this.bloomHeight = bh;
        this.postReady = true;
        return true;
      }

      gl.deleteFramebuffer(sFbo);
      gl.deleteTexture(sTex);
      gl.deleteRenderbuffer(sDepth);
      gl.deleteFramebuffer(bFboA);
      gl.deleteTexture(bTexA);
      gl.deleteFramebuffer(bFboB);
      gl.deleteTexture(bTexB);
      return false;
    };

    // Prefer true HDR RGBA16F when EXT_color_buffer_float is available, otherwise clean RGBA8
    if (this.hasFloatColor && tryFormat(gl.RGBA16F, gl.HALF_FLOAT)) {
      return true;
    }
    return tryFormat(gl.RGBA8, gl.UNSIGNED_BYTE);
  }

  isContextLost(): boolean {
    return this.disposed || this.gl.isContextLost();
  }

  render(batch: VoxelSceneBatch, camera: Camera3DFrame, sky: Sky3DParams): void {
    if (this.isContextLost()) return;
    const gl = this.gl;
    const width = gl.canvas.width;
    const height = gl.canvas.height;
    if (width <= 0 || height <= 0) return;

    // Upload per-frame instance buffers with zero TypedArray view allocations (WebGL2 overload)
    if (batch.boxCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.boxMesh.instanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.boxData, 0, batch.boxCount * INSTANCE_FLOATS);
    }
    if (batch.pyramidCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pyramidMesh.instanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.pyramidData, 0, batch.pyramidCount * INSTANCE_FLOATS);
    }
    if (batch.prismCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.prismMesh.instanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.prismData, 0, batch.prismCount * INSTANCE_FLOATS);
    }

    // Properly normalized directional sun vector (re-normalized after clamping sy!)
    const rawLen = Math.hypot(sky.sunDir.x, sky.sunDir.y, sky.sunDir.z) || 1;
    let sx = sky.sunDir.x / rawLen;
    let sy = Math.max(0.32, sky.sunDir.y / rawLen);
    let sz = sky.sunDir.z / rawLen;
    const normLen = Math.hypot(sx, sy, sz) || 1;
    sx /= normLen;
    sy /= normLen;
    sz /= normLen;

    // Build texel-snapped directional sun orthographic shadow matrix (eliminates shadow edge swimming!)
    const focusX = camera.target.x;
    this.scratchLightTarget.x = focusX;
    this.scratchLightTarget.y = 20;
    this.scratchLightTarget.z = 0;
    this.scratchLightEye.x = focusX + sx * 240;
    this.scratchLightEye.y = 20 + sy * 240;
    this.scratchLightEye.z = sz * 240;
    mat4LookAt(this.lightView, this.scratchLightEye, this.scratchLightTarget, this.scratchUpY);
    mat4Ortho(this.lightProj, SHADOW_LEFT, SHADOW_RIGHT, SHADOW_BOTTOM, SHADOW_TOP, SHADOW_NEAR, SHADOW_FAR);
    mat4Multiply(this.lightViewProj, this.lightProj, this.lightView);

    // Snap shadow projection origin in NDC to exact shadow-map texel boundaries
    const halfMap = SHADOW_MAP_SIZE * 0.5;
    const ox = this.lightViewProj[12] * halfMap;
    const oy = this.lightViewProj[13] * halfMap;
    const snapDx = (Math.round(ox) - ox) / halfMap;
    const snapDy = (Math.round(oy) - oy) / halfMap;
    this.lightViewProj[12] += snapDx;
    this.lightViewProj[13] += snapDy;

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    // Unbind TEXTURE0 before Pass 1 to prevent shadow-map read/write driver feedback warnings
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // ---- PASS 1: Directional Shadow Map (2048x2048 Texel-Snapped) ----
    if (this.hasShadowMap && this.shadowFbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.2, 2.0);
      gl.cullFace(gl.BACK);

      gl.useProgram(this.shadowProg);
      gl.uniformMatrix4fv(this.uShadowLightVP, false, this.lightViewProj);

      this.drawInstanced(this.boxMesh, batch.boxCount);
      this.drawInstanced(this.pyramidMesh, batch.pyramidCount);
      this.drawInstanced(this.prismMesh, batch.prismCount);

      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // Prepare offscreen HDR/post target (prefer 4x MSAA renderbuffer FBO resolved into sceneColorTex)
    const usePost = this.ensurePostTargets(width, height) && Boolean(this.sceneFbo);
    const directFlag = usePost ? 0.0 : 1.0;
    const renderFbo = usePost ? (this.sceneMsaaFbo ?? this.sceneFbo) : null;

    gl.bindFramebuffer(gl.FRAMEBUFFER, renderFbo);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // ---- PASS 2: Procedural 3D Rayleigh Sky Dome ----
    const vm = camera.view;
    const rightX = vm[0], rightY = vm[4], rightZ = vm[8];
    const upX = vm[1], upY = vm[5], upZ = vm[9];
    const fwdX = -vm[2], fwdY = -vm[6], fwdZ = -vm[10];
    const tanHalfFov = Math.tan(((camera.fovDeg * Math.PI) / 180) * 0.5);

    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.skyProg);
    gl.uniform3f(this.uSky.uSkyTop, sky.skyTop.r, sky.skyTop.g, sky.skyTop.b);
    gl.uniform3f(this.uSky.uSkyMid, sky.skyMid.r, sky.skyMid.g, sky.skyMid.b);
    gl.uniform3f(this.uSky.uSkyHorizon, sky.skyHorizon.r, sky.skyHorizon.g, sky.skyHorizon.b);
    gl.uniform3f(
      this.uSky.uCelestialColor,
      sky.celestialColor.r,
      sky.celestialColor.g,
      sky.celestialColor.b,
    );
    gl.uniform1f(this.uSky.uCelestialMode, sky.celestialMode);
    gl.uniform1f(this.uSky.uStarAlpha, sky.starAlpha);
    gl.uniform1f(this.uSky.uAuroraAlpha, sky.auroraAlpha);
    gl.uniform1f(this.uSky.uNightFactor, sky.nightFactor);
    gl.uniform1f(this.uSky.uElapsed, sky.elapsed);
    gl.uniform3f(this.uSky.uSunDir, sx, sy, sz);
    gl.uniform3f(this.uSky.uCamRight, rightX, rightY, rightZ);
    gl.uniform3f(this.uSky.uCamUp, upX, upY, upZ);
    gl.uniform3f(this.uSky.uCamForward, fwdX, fwdY, fwdZ);
    gl.uniform1f(this.uSky.uTanHalfFov, tanHalfFov);
    gl.uniform1f(this.uSky.uAspect, camera.aspect);
    gl.uniform1f(this.uSky.uDirectToScreen, directFlag);

    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // ---- PASS 3: Lit 3D Voxel Diorama with 9-Tap Vogel PCF & Local Dynamic Lights ----
    gl.useProgram(this.voxelProg);
    gl.uniformMatrix4fv(this.uVoxel.uViewProj, false, camera.viewProj);
    gl.uniformMatrix4fv(this.uVoxel.uLightViewProj, false, this.lightViewProj);
    gl.uniform3f(this.uVoxel.uCamPos, camera.eye.x, camera.eye.y, camera.eye.z);
    gl.uniform3f(this.uVoxel.uSunDir, sx, sy, sz);
    gl.uniform3f(this.uVoxel.uSunColor, sky.sunColor.r, sky.sunColor.g, sky.sunColor.b);
    gl.uniform3f(this.uVoxel.uAmbientSky, sky.ambientSky.r, sky.ambientSky.g, sky.ambientSky.b);
    gl.uniform3f(
      this.uVoxel.uAmbientGround,
      sky.ambientGround.r,
      sky.ambientGround.g,
      sky.ambientGround.b,
    );
    gl.uniform3f(this.uVoxel.uRimColor, sky.rimColor.r, sky.rimColor.g, sky.rimColor.b);
    gl.uniform1f(this.uVoxel.uRimStrength, sky.rimStrength);
    gl.uniform3f(this.uVoxel.uFogColor, sky.fogColor.r, sky.fogColor.g, sky.fogColor.b);
    gl.uniform1f(this.uVoxel.uFogDensity, sky.fogDensity);
    gl.uniform1f(this.uVoxel.uHasShadowMap, this.hasShadowMap ? 1.0 : 0.0);
    gl.uniform1f(this.uVoxel.uElapsed, sky.elapsed);
    gl.uniform1f(this.uVoxel.uWaterShimmer, sky.waterShimmer ?? 1.0);
    gl.uniform1f(this.uVoxel.uDirectToScreen, directFlag);

    if (sky.heroLightPos && sky.heroLightColor && (sky.heroLightRadius ?? 0) > 1) {
      gl.uniform3f(this.uVoxel.uHeroLightPos, sky.heroLightPos.x, sky.heroLightPos.y, sky.heroLightPos.z);
      gl.uniform3f(
        this.uVoxel.uHeroLightColor,
        sky.heroLightColor.r,
        sky.heroLightColor.g,
        sky.heroLightColor.b,
      );
      gl.uniform1f(this.uVoxel.uHeroLightRadius, sky.heroLightRadius ?? 0);
    } else {
      gl.uniform1f(this.uVoxel.uHeroLightRadius, 0);
    }

    if (sky.accentLightPos && sky.accentLightColor && (sky.accentLightRadius ?? 0) > 1) {
      gl.uniform3f(
        this.uVoxel.uAccentLightPos,
        sky.accentLightPos.x,
        sky.accentLightPos.y,
        sky.accentLightPos.z,
      );
      gl.uniform3f(
        this.uVoxel.uAccentLightColor,
        sky.accentLightColor.r,
        sky.accentLightColor.g,
        sky.accentLightColor.b,
      );
      gl.uniform1f(this.uVoxel.uAccentLightRadius, sky.accentLightRadius ?? 0);
    } else {
      gl.uniform1f(this.uVoxel.uAccentLightRadius, 0);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hasShadowMap ? this.shadowTex : this.dummyShadowTex);

    this.drawInstanced(this.boxMesh, batch.boxCount);
    this.drawInstanced(this.pyramidMesh, batch.pyramidCount);
    this.drawInstanced(this.prismMesh, batch.prismCount);

    // Resolve 4x MSAA scene renderbuffer into sceneColorTex before Bloom & ACES composite
    if (usePost && this.sceneMsaaFbo && this.sceneFbo) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.sceneMsaaFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sceneFbo);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ---- PASS 4-6: HD-2D Emissive Bloom + Subtle Tilt-Shift DoF + ACES Filmic Composite ----
    if (
      usePost &&
      this.bloomExtractProg &&
      this.bloomBlurProg &&
      this.postCompositeProg &&
      this.sceneColorTex &&
      this.bloomFboA &&
      this.bloomTexA &&
      this.bloomFboB &&
      this.bloomTexB
    ) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.bindVertexArray(this.skyVao);

      // Pass 4: Quarter-res Bloom bright-pass extract
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.viewport(0, 0, this.bloomWidth, this.bloomHeight);
      gl.useProgram(this.bloomExtractProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
      gl.uniform2f(this.uBloomExtract.uTexelSize, 1.0 / width, 1.0 / height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Pass 5a: Horizontal Gaussian blur
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
      gl.useProgram(this.bloomBlurProg);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
      gl.uniform2f(this.uBloomBlur.uDir, 1.4 / this.bloomWidth, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Pass 5b: Vertical Gaussian blur
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
      gl.uniform2f(this.uBloomBlur.uDir, 0.0, 1.4 / this.bloomHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Pass 6: Composite to default backbuffer
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.useProgram(this.postCompositeProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
      gl.uniform2f(this.uPost.uTexelSize, 1.0 / width, 1.0 / height);
      gl.uniform1f(this.uPost.uBloomStrength, sky.bloomStrength ?? 0.36);
      gl.uniform1f(this.uPost.uTiltShiftStrength, sky.tiltShiftStrength ?? 0.42);
      gl.uniform1f(this.uPost.uChromaticFlash, sky.chromaticFlash ?? 0.0);
      gl.uniform1f(this.uPost.uRainIntensity, sky.rainIntensity ?? 0.0);
      gl.uniform1f(this.uPost.uStormFactor, sky.stormFactor ?? 0.0);
      gl.uniform1f(this.uPost.uRainWind, sky.rainWind ?? 0.0);
      gl.uniform1f(this.uPost.uElapsed, sky.elapsed);
      gl.uniform1f(this.uPost.uAspect, width / Math.max(1, height));
      // Project exact sky-dome celestial direction onto screen UV so sun shafts radiate straight from the sun disc
      const celElev = sky.celestialMode > 2.5 ? 0.11 : Math.min(0.18, Math.max(0.1, sy * 0.19));
      const rawCx = sx * 0.42 + 0.22;
      const rawCy = celElev;
      const rawCz = -0.92;
      const cLen = Math.hypot(rawCx, rawCy, rawCz) || 1;
      const cdx = rawCx / cLen;
      const cdy = rawCy / cLen;
      const cdz = rawCz / cLen;
      const cFwd = Math.max(0.15, cdx * fwdX + cdy * fwdY + cdz * fwdZ);
      const cRight = cdx * rightX + cdy * rightY + cdz * rightZ;
      const cUp = cdx * upX + cdy * upY + cdz * upZ;
      const sunUvX = Math.min(0.96, Math.max(0.04, 0.5 + 0.5 * (cRight / (cFwd * camera.aspect * tanHalfFov))));
      const sunUvY = Math.min(0.94, Math.max(0.45, 0.5 + 0.5 * (cUp / (cFwd * tanHalfFov))));
      gl.uniform2f(this.uPost.uSunScreenPos, sunUvX, sunUvY);
      gl.uniform1f(this.uPost.uSunShaftStrength, sky.sunShaftStrength ?? 0.0);
      gl.uniform3f(
        this.uPost.uSunColor,
        sky.celestialColor.r,
        sky.celestialColor.g,
        sky.celestialColor.b,
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Restore clean texture & depth state
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.depthMask(true);
    }

    gl.bindVertexArray(null);
  }

  private drawInstanced(mesh: InstancedMeshGPU, count: number): void {
    if (count <= 0) return;
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, count);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    freeInstancedMesh(gl, this.boxMesh);
    freeInstancedMesh(gl, this.pyramidMesh);
    freeInstancedMesh(gl, this.prismMesh);
    gl.deleteVertexArray(this.skyVao);
    gl.deleteProgram(this.skyProg);
    gl.deleteProgram(this.shadowProg);
    gl.deleteProgram(this.voxelProg);
    if (this.bloomExtractProg) gl.deleteProgram(this.bloomExtractProg);
    if (this.bloomBlurProg) gl.deleteProgram(this.bloomBlurProg);
    if (this.postCompositeProg) gl.deleteProgram(this.postCompositeProg);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    if (this.shadowTex) gl.deleteTexture(this.shadowTex);
    if (this.dummyShadowTex) gl.deleteTexture(this.dummyShadowTex);
    this.freePostTargets();
  }
}
