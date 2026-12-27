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
const MAX_BOXES = 7168;
const MAX_PYRAMIDS = 1024;
const MAX_PRISMS = 1536;
const SHADOW_MAP_SIZE = 1024;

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

const SKY_VERT_SRC = `#version 300 es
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

  float h = clamp(ray.y * 1.45 + 0.14, 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.42, h));
  col = mix(col, uSkyTop, smoothstep(0.36, 0.96, h));

  // Subtle warm horizon scattering glow
  float horizBand = exp(-abs(ray.y + 0.02) * 8.5);
  col += uSkyHorizon * (0.14 * horizBand * (1.0 - uNightFactor * 0.55));

  // Procedural twinkling pixel-crisp starfield
  if (uStarAlpha > 0.02 && ray.y > -0.02) {
    vec2 skyGrid = vec2(atan(ray.x, -ray.z) * 28.0, ray.y * 56.0);
    vec2 cell = floor(skyGrid);
    vec2 local = fract(skyGrid) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.962) {
      float twinkle = 0.55 + 0.45 * sin(uElapsed * (2.5 + rnd * 4.0) + rnd * 31.4);
      float starShape = smoothstep(0.34, 0.05, length(local));
      col += vec3(0.95, 0.98, 1.0) * starShape * twinkle * uStarAlpha * smoothstep(-0.02, 0.18, ray.y);
    }
  }

  // Animated Aurora Borealis ribbons in Winter / Peaks / Christmas
  if (uAuroraAlpha > 0.02 && ray.y > 0.04) {
    float ax = ray.x * 2.6 + ray.z * 0.7;
    float wave1 = sin(ax * 2.4 + uElapsed * 0.45) * 0.08 + cos(ax * 5.2 - uElapsed * 0.25) * 0.035;
    float band1 = exp(-pow((ray.y - 0.30 - wave1) * 9.5, 2.0));
    float wave2 = cos(ax * 3.1 - uElapsed * 0.38) * 0.07;
    float band2 = exp(-pow((ray.y - 0.40 - wave2) * 11.0, 2.0));
    float curtain = 0.65 + 0.35 * sin(ax * 14.0 + uElapsed * 1.1);
    vec3 auroraCol = mix(vec3(0.18, 0.95, 0.68), vec3(0.62, 0.34, 0.98), clamp(band2 * 1.2, 0.0, 1.0));
    col += auroraCol * (band1 * 0.52 + band2 * 0.38) * curtain * uAuroraAlpha;
  }

  // Celestial disc (Sun / Sunset / Moon / Neon Synthwave Sun)
  vec3 cDir = normalize(vec3(uSunDir.x * 0.75 + 0.22, max(0.16, uSunDir.y * 0.62), -0.82));
  float dotC = dot(ray, cDir);
  float halo = pow(max(0.0, dotC), 14.0) * 0.36;
  col += uCelestialColor * halo;

  float discEdge = uCelestialMode > 2.5 ? 0.986 : 0.9945;
  if (dotC > discEdge - 0.0025) {
    float discMask = smoothstep(discEdge - 0.0025, discEdge + 0.001, dotC);
    vec3 discCol = uCelestialColor;
    if (uCelestialMode > 2.5) {
      // Neon Overdrive synthwave striped sun!
      float stripeY = (ray.y - cDir.y) * 58.0;
      float cut = step(0.28, fract(stripeY)) + step(0.02, ray.y - cDir.y);
      discCol = mix(vec3(1.0, 0.16, 0.56), vec3(1.0, 0.88, 0.30), clamp((ray.y - cDir.y) * 9.0 + 0.5, 0.0, 1.0));
      discMask *= clamp(cut, 0.0, 1.0);
    } else if (uCelestialMode > 1.5 && uCelestialMode < 2.5) {
      // Subtle crescent shadow for moon
      vec3 shadowDir = normalize(cDir + vec3(0.045, 0.022, 0.0));
      float crescent = smoothstep(0.9945, 0.9965, dot(ray, shadowDir));
      discMask *= (1.0 - crescent * 0.78);
    }
    col = mix(col, discCol * 1.18, discMask);
  }

  // Below horizon subtle depth tint
  if (ray.y < -0.04) {
    col = mix(col, uSkyHorizon * 0.42, smoothstep(-0.04, -0.35, ray.y));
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

  vWorldPos = worldPos;
  vWorldNormal = worldNormal;
  vUv = aUv;
  vColor = aColorMat.rgb;
  vEmissive = floor(aColorMat.w) / 255.0;
  vGloss = fract(aColorMat.w);

  // Normal-offset shadow coordinate prevents surface acne on angled slopes
  vec3 biasedPos = worldPos + worldNormal * 0.45;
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

out vec4 outColor;

float sampleShadowPCF(vec4 sc, float ndotl) {
  if (uHasShadowMap < 0.5) return 1.0;
  vec3 proj = sc.xyz / sc.w * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.998) {
    return 1.0;
  }
  float bias = max(0.0014 * (1.0 - ndotl), 0.00055);
  float refDepth = proj.z - bias;
  vec2 texel = vec2(1.0 / ${SHADOW_MAP_SIZE}.0);
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      sum += texture(uShadowMap, vec3(proj.xy + vec2(float(x), float(y)) * texel * 1.25, refDepth));
    }
  }
  return sum / 9.0;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  // Subtle voxel face micro-bevel & edge AO for MagicaVoxel / diorama crispness
  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float edgeAO = mix(0.89, 1.0, smoothstep(0.0, 0.085, edgeDist));
  float topSheen = (N.y > 0.5) ? 1.05 : ((N.y < -0.5) ? 0.78 : 1.0);

  // Wrapped directional diffuse + soft 3x3 PCF shadow
  float rawNdotL = dot(N, L);
  float diff = clamp((rawNdotL + 0.16) / 1.16, 0.0, 1.0);
  float shadow = sampleShadowPCF(vShadowCoord, max(0.0, rawNdotL));
  // Soften shadow floor so shadowed faces keep rich hemisphere bounce color
  float litShadow = mix(0.36, 1.0, shadow);

  // Sky-to-Ground hemisphere ambient lighting
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = mix(uAmbientGround, uAmbientSky, hemi) * 0.58;

  // Blinn-Phong specular highlight scaled by material gloss (gleams on Plastic Brick, Coins & Ice)
  vec3 H = normalize(L + V);
  float specPow = mix(10.0, 68.0, vGloss);
  float spec = pow(max(dot(N, H), 0.0), specPow) * vGloss * 0.65 * shadow * step(0.0, rawNdotL);

  // Subtle directional Fresnel rim light for crisp 3D figure-ground separation
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
  vec3 rim = uRimColor * fresnel * uRimStrength * (0.35 + 0.65 * hemi);

  vec3 baseCol = vColor * edgeAO * topSheen;
  vec3 lit = baseCol * (ambient + uSunColor * diff * litShadow * 0.92) + uSunColor * spec + rim;

  // Emissive channel bypasses shadows & darkness (glows at night & in Neon mode!)
  vec3 finalCol = mix(lit, vColor * 1.28 + vec3(0.06), clamp(vEmissive, 0.0, 1.0));

  // Exponential distance + height atmospheric fog into biome horizon
  float dist = length(uCamPos - vWorldPos);
  float fogDist = max(0.0, dist - 220.0);
  float fogFactor = 1.0 - exp(-fogDist * uFogDensity);
  // Extra depth mist for far background mountains/towers (z < -30)
  float depthMist = smoothstep(-28.0, -175.0, vWorldPos.z) * 0.42;
  float totalFog = clamp(max(fogFactor, depthMist * (1.0 - vEmissive * 0.65)), 0.0, 0.88);
  finalCol = mix(finalCol, uFogColor, totalFog);

  // Filmic gentle shoulder to prevent clipped highlights
  finalCol = finalCol / (finalCol * 0.18 + vec3(0.86));

  outColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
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

function createInstancedMesh(
  gl: WebGL2RenderingContext,
  geom: MeshGeometry,
  maxInstances: number,
): InstancedMeshGPU | null {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  const instanceVbo = gl.createBuffer();
  if (!vao || !vbo || !ibo || !instanceVbo) return null;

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
 * Hardware-accelerated zero-dependency WebGL2 Instanced Voxel & 3D Diorama Engine.
 * Supports 2-pass 1024x1024 PCF soft shadows, 3 instanced primitives (Box, Pyramid, Prism),
 * procedural Rayleigh sky dome with stars/aurora/synth-sun, and zero per-frame allocations.
 */
export class WebGL3DRenderer {
  private gl: WebGL2RenderingContext;
  private skyProg: WebGLProgram;
  private shadowProg: WebGLProgram;
  private voxelProg: WebGLProgram;
  private skyVao: WebGLVertexArrayObject;
  private boxMesh: InstancedMeshGPU;
  private pyramidMesh: InstancedMeshGPU;
  private prismMesh: InstancedMeshGPU;
  private shadowFbo: WebGLFramebuffer | null = null;
  private shadowTex: WebGLTexture | null = null;
  private hasShadowMap = false;

  private readonly lightView = new Float32Array(16);
  private readonly lightProj = new Float32Array(16);
  private readonly lightViewProj = new Float32Array(16);

  // Cached uniform locations
  private readonly uSky: Record<string, WebGLUniformLocation | null> = {};
  private readonly uShadowLightVP: WebGLUniformLocation | null;
  private readonly uVoxel: Record<string, WebGLUniformLocation | null> = {};

  private disposed = false;

  private constructor(
    gl: WebGL2RenderingContext,
    skyProg: WebGLProgram,
    shadowProg: WebGLProgram,
    voxelProg: WebGLProgram,
    skyVao: WebGLVertexArrayObject,
    boxMesh: InstancedMeshGPU,
    pyramidMesh: InstancedMeshGPU,
    prismMesh: InstancedMeshGPU,
  ) {
    this.gl = gl;
    this.skyProg = skyProg;
    this.shadowProg = shadowProg;
    this.voxelProg = voxelProg;
    this.skyVao = skyVao;
    this.boxMesh = boxMesh;
    this.pyramidMesh = pyramidMesh;
    this.prismMesh = prismMesh;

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
    ];
    for (const n of voxelNames) this.uVoxel[n] = gl.getUniformLocation(voxelProg, n);

    this.initShadowMap();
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

    const skyProg = linkProgram(gl, SKY_VERT_SRC, SKY_FRAG_SRC);
    const shadowProg = linkProgram(gl, SHADOW_VERT_SRC, SHADOW_FRAG_SRC);
    const voxelProg = linkProgram(gl, VOXEL_VERT_SRC, VOXEL_FRAG_SRC);
    const skyVao = gl.createVertexArray();
    const boxMesh = createInstancedMesh(gl, createBoxGeometry(), MAX_BOXES);
    const pyramidMesh = createInstancedMesh(gl, createPyramidGeometry(), MAX_PYRAMIDS);
    const prismMesh = createInstancedMesh(gl, createPrismGeometry(8), MAX_PRISMS);

    if (!skyProg || !shadowProg || !voxelProg || !skyVao || !boxMesh || !pyramidMesh || !prismMesh) {
      if (skyProg) gl.deleteProgram(skyProg);
      if (shadowProg) gl.deleteProgram(shadowProg);
      if (voxelProg) gl.deleteProgram(voxelProg);
      if (skyVao) gl.deleteVertexArray(skyVao);
      return null;
    }

    return new WebGL3DRenderer(
      gl,
      skyProg,
      shadowProg,
      voxelProg,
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
    if (!fbo || !tex) return;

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

  isContextLost(): boolean {
    return this.disposed || this.gl.isContextLost();
  }

  render(batch: VoxelSceneBatch, camera: Camera3DFrame, sky: Sky3DParams): void {
    if (this.isContextLost()) return;
    const gl = this.gl;
    const width = gl.canvas.width;
    const height = gl.canvas.height;
    if (width <= 0 || height <= 0) return;

    // Upload per-frame instance buffers in single sub-data transfers
    if (batch.boxCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.boxMesh.instanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.boxData.subarray(0, batch.boxCount * INSTANCE_FLOATS));
    }
    if (batch.pyramidCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pyramidMesh.instanceVbo);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        batch.pyramidData.subarray(0, batch.pyramidCount * INSTANCE_FLOATS),
      );
    }
    if (batch.prismCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.prismMesh.instanceVbo);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        batch.prismData.subarray(0, batch.prismCount * INSTANCE_FLOATS),
      );
    }

    // Build directional sun orthographic shadow matrix focused on gameplay corridor
    const sLen = Math.hypot(sky.sunDir.x, sky.sunDir.y, sky.sunDir.z) || 1;
    const sx = sky.sunDir.x / sLen;
    const sy = Math.max(0.28, sky.sunDir.y / sLen);
    const sz = sky.sunDir.z / sLen;
    const focusX = camera.target.x;
    const lightEye: Vec3 = { x: focusX + sx * 220, y: 20 + sy * 220, z: sz * 220 };
    const lightTarget: Vec3 = { x: focusX, y: 20, z: 0 };
    mat4LookAt(this.lightView, lightEye, lightTarget, { x: 0, y: 1, z: 0 });
    mat4Ortho(this.lightProj, -240, 260, -140, 175, 20, 520);
    mat4Multiply(this.lightViewProj, this.lightProj, this.lightView);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);

    // ---- PASS 1: Directional Shadow Map ----
    if (this.hasShadowMap && this.shadowFbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      gl.clearDepth(1.0);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2.0, 4.0);
      gl.cullFace(gl.BACK);

      gl.useProgram(this.shadowProg);
      gl.uniformMatrix4fv(this.uShadowLightVP, false, this.lightViewProj);

      this.drawInstanced(this.boxMesh, batch.boxCount);
      this.drawInstanced(this.pyramidMesh, batch.pyramidCount);
      this.drawInstanced(this.prismMesh, batch.prismCount);

      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ---- PASS 2: Main Viewport — Procedural 3D Sky Dome ----
    gl.viewport(0, 0, width, height);
    gl.clearDepth(1.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // Extract camera basis vectors directly from view matrix rows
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

    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // ---- PASS 3: Lit 3D Voxel Diorama with PCF Soft Shadows ----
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

    if (this.hasShadowMap && this.shadowTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(this.uVoxel.uShadowMap, 0);
    }

    this.drawInstanced(this.boxMesh, batch.boxCount);
    this.drawInstanced(this.pyramidMesh, batch.pyramidCount);
    this.drawInstanced(this.prismMesh, batch.prismCount);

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
    const freeMesh = (m: InstancedMeshGPU) => {
      gl.deleteVertexArray(m.vao);
      gl.deleteBuffer(m.vbo);
      gl.deleteBuffer(m.ibo);
      gl.deleteBuffer(m.instanceVbo);
    };
    freeMesh(this.boxMesh);
    freeMesh(this.pyramidMesh);
    freeMesh(this.prismMesh);
    gl.deleteVertexArray(this.skyVao);
    gl.deleteProgram(this.skyProg);
    gl.deleteProgram(this.shadowProg);
    gl.deleteProgram(this.voxelProg);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    if (this.shadowTex) gl.deleteTexture(this.shadowTex);
  }
}
