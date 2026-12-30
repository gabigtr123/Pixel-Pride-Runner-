import type { RunState, WorldStructure } from '../core/types.ts';
import { sampleGhostAt } from '../core/physics.ts';
import {
  hexToRgb,
  lerpHex,
  sampleEndlessPalette,
  WORLD_PALETTES,
  type WorldPalette,
} from '../world/palettes.ts';
import { sampleRibbonY, sampleSpan } from '../world/terrain.ts';
import {
  FLOATS_PER_VERTEX,
  GeometryBatch,
  mat4LookAt,
  mat4Multiply,
  mat4Ortho,
  mat4Perspective,
} from './meshes3d.ts';

const FULLSCREEN_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.999, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uCelestial;
uniform vec3 uCelestialGlow;
uniform float uAspect;
uniform float uStarAlpha;
uniform float uTime;
uniform float uLightPulse;
uniform float uOverdrive;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 col = y < 0.50
    ? mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.50, y))
    : mix(uSkyMid, uSkyTop, smoothstep(0.50, 1.0, y));

  // Soft stylized horizontal cloud strata drifting gently across mid-sky
  float cWave = sin(vUv.x * 7.5 + uTime * 0.09) * 0.025 + cos(vUv.x * 13.0 - uTime * 0.06) * 0.014;
  float cloud1 = exp(-pow((y - (0.58 + cWave)) * 22.0, 2.0)) * (0.45 + 0.55 * sin(vUv.x * 4.2 + uTime * 0.05));
  float cloud2 = exp(-pow((y - (0.44 - cWave * 0.7)) * 26.0, 2.0)) * (0.45 + 0.55 * cos(vUv.x * 5.8 - uTime * 0.07));
  col = mix(col, uSkyHorizon * 1.06, clamp((cloud1 + cloud2) * 0.14, 0.0, 0.22));

  // Starfield & Dual-Curtain Aurora in Twilight Observatory
  if (uStarAlpha > 0.02 && y > 0.38) {
    vec2 grid = floor(vec2(vUv.x * 84.0, vUv.y * 48.0));
    float h = hash21(grid);
    if (h > 0.964) {
      vec2 f = fract(vec2(vUv.x * 84.0, vUv.y * 48.0)) - 0.5;
      float d = length(f);
      float tw = 0.55 + 0.45 * sin(uTime * (1.8 + fract(h * 19.0) * 2.2) + h * 40.0);
      float star = smoothstep(0.24, 0.02, d) * tw * uStarAlpha * smoothstep(0.38, 0.62, y);
      col += vec3(1.0, 0.98, 0.92) * star * 1.15;
    }
    if (uStarAlpha > 0.45) {
      float wave1 = 0.72 + 0.052 * sin(vUv.x * 4.4 + uTime * 0.36) + 0.022 * cos(vUv.x * 9.5 - uTime * 0.22);
      float wave2 = 0.61 + 0.042 * cos(vUv.x * 5.8 - uTime * 0.28);
      float band1 = exp(-pow((y - wave1) * 8.5, 2.0)) * uStarAlpha * 0.46;
      float band2 = exp(-pow((y - wave2) * 10.5, 2.0)) * uStarAlpha * 0.28;
      col += vec3(0.36, 1.0, 0.92) * band1 + vec3(0.84, 0.48, 1.0) * band2;
    }
  }

  // Celestial Sun / Moon Disc + Vivid Volumetric Diagonal God-Rays
  vec2 sunUv = vec2(0.74, 0.75);
  vec2 diff = (vUv - sunUv) * vec2(uAspect, 1.0);
  float dist = length(diff);
  float sunR = 0.068;

  // Sweeping diagonal volumetric light beams streaming down-left from the sun/moon
  float diag = (vUv.x - sunUv.x) * uAspect * 0.68 - (vUv.y - sunUv.y) * 0.92;
  float beam1 = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(diag * 7.8 + uTime * 0.18));
  float beam2 = smoothstep(0.2, 0.95, 0.5 + 0.5 * cos(diag * 4.6 - uTime * 0.14 + 0.8));
  float rayMask = exp(-dist * 0.78) * smoothstep(0.08, 0.52, vUv.y);
  col += uCelestialGlow * (beam1 * 0.24 + beam2 * 0.16) * rayMask;

  float halo = exp(-dist * 4.4) * 0.55;
  float ring1 = smoothstep(0.004, 0.0, abs(dist - sunR * 1.68)) * 0.22;
  float ring2 = smoothstep(0.003, 0.0, abs(dist - sunR * 2.35)) * 0.10;
  float disc = smoothstep(sunR + 0.004, sunR - 0.003, dist);

  col += uCelestialGlow * halo;
  col = mix(col, uCelestial * 1.45, clamp(disc, 0.0, 1.0));
  col += uCelestial * (ring1 + ring2);
  col += uCelestialGlow * (uLightPulse * 0.22 + uOverdrive * 0.07);

  fragColor = vec4(col, 1.0);
}`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightVP;
void main() {
  gl_Position = uLightVP * vec4(aPos, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

const SCENE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aEmissive;

uniform mat4 uViewProj;
uniform mat4 uLightVP;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;
out float vEmissive;
out vec4 vLightPos;

void main() {
  vWorldPos = aPos;
  vNormal = aNormal;
  vColor = aColor;
  vEmissive = aEmissive;
  vLightPos = uLightVP * vec4(aPos, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const SCENE_FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in float vEmissive;
in vec4 vLightPos;

uniform vec3 uSunDir;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uMistColor;
uniform vec3 uCamPos;
uniform vec3 uHeroLightPos;
uniform vec3 uHeroLightColor;
uniform float uHeroLightStrength;
uniform float uTime;
uniform float uLightPulse;
uniform sampler2DShadow uShadowMap;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float computeShadow(vec4 lightPos, vec3 n) {
  vec3 proj = lightPos.xyz / lightPos.w * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.99) {
    return 1.0;
  }
  float bias = max(0.0028, 0.0055 * (1.0 - max(dot(n, uSunDir), 0.0)));
  vec2 texel = vec2(1.0 / 1536.0);
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      sum += texture(uShadowMap, vec3(proj.xy + vec2(x, y) * texel, proj.z - bias));
    }
  }
  return sum / 9.0;
}

void main() {
  vec3 n = normalize(vNormal);
  float ndl = max(dot(n, uSunDir), 0.0);
  float shadow = computeShadow(vLightPos, n);

  // Monument Valley crisp directional + luminous sky-bounce architectural shading
  float hemi = n.y * 0.5 + 0.5;
  vec3 skyFill = mix(uSkyTop * 0.48, uSkyHorizon * 0.96, hemi);
  vec3 sunKey = vec3(1.12, 1.05, 0.96) * (ndl * (0.34 + 0.66 * shadow));

  // Carved horizontal stone strata & subtle vertical cliff fluting
  float strata = 1.0;
  if (abs(n.z) > 0.7 && vWorldPos.z > 1.8 && vEmissive < 0.1) {
    float band = sin(vWorldPos.y * 2.1 + sin(vWorldPos.x * 0.14) * 1.1);
    float seam = smoothstep(0.92, 0.99, abs(sin(vWorldPos.y * 1.05)));
    strata = 0.88 + 0.14 * smoothstep(-0.3, 0.6, band) - seam * 0.12;
  }

  // Dynamic Hero / Flow Aura Point Light illuminating dunes, marble & arch undersides!
  vec3 toHero = uHeroLightPos - vWorldPos;
  float heroDistSq = dot(toHero, toHero) + 0.85;
  float heroAtten = uHeroLightStrength / (1.0 + heroDistSq * 0.095);
  float heroWrap = max(0.25, dot(n, normalize(toHero)) * 0.6 + 0.4);
  vec3 pointLight = uHeroLightColor * heroAtten * heroWrap;

  // Fresnel rim & Journey-style sunlit sand/marble sparkle
  vec3 viewDir = normalize(uCamPos - vWorldPos);
  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8) * 0.18 * max(n.y, 0.0);
  float sparkle = 0.0;
  if (n.y > 0.7 && vWorldPos.z > -2.6 && vEmissive < 0.1) {
    vec2 cell = floor(vWorldPos.xz * 4.8);
    float h = hash21(cell);
    float tw = 0.5 + 0.5 * sin(uTime * 4.2 + h * 50.0 + vWorldPos.x * 1.4);
    sparkle = step(0.94, h) * tw * shadow * 0.34;
  }

  // Sleek Anisotropic Horizontal Mirror Sea Shader (zero polka-dots, melts softly into shoreline mist!)
  vec3 surface;
  float extraWaterMist = 0.0;
  if (vEmissive < -0.5) {
    // Long silky horizontal wind streaks along X, finely layered in Z
    float streak1 = 0.5 + 0.5 * sin(vWorldPos.z * 5.2 - uTime * 2.1 + sin(vWorldPos.x * 0.24) * 2.2);
    float streak2 = 0.5 + 0.5 * cos(vWorldPos.z * 9.4 + uTime * 1.5 - vWorldPos.x * 0.16);
    float shimmer = pow(streak1 * 0.65 + streak2 * 0.35, 3.2);
    // Soft sun/moon reflection column aligned cleanly beneath the celestial orb
    float sunAlign = exp(-pow((vWorldPos.x - (uCamPos.x + 8.5)) * 0.11, 2.0));
    vec3 waterBase = mix(uSkyTop * 0.78, uSkyHorizon * 0.84, smoothstep(-3.0, -20.0, vWorldPos.z));
    surface = waterBase + uHeroLightColor * (sunAlign * (0.28 + 0.55 * shimmer) + shimmer * 0.06);
    // Melt both the far shoreline (-22..-13) and near cliff seam (-3.2..-2.4) gently into horizon mist!
    extraWaterMist = max(smoothstep(-13.5, -22.5, vWorldPos.z), smoothstep(-3.6, -2.3, vWorldPos.z) * 0.55);
  } else {
    vec3 lit = vColor * strata * (skyFill * 0.64 + sunKey * 0.72) + pointLight + uSkyHorizon * (rim + sparkle);
    vec3 emissiveCol = vColor * (1.25 + vEmissive * 0.85);
    surface = mix(lit, emissiveCol, clamp(vEmissive, 0.0, 1.0));
  }

  float depthZ = max(0.0, -vWorldPos.z - 2.6);
  float mistFactor = 1.0 - exp(-depthZ * 0.042);
  float lowMist = smoothstep(uCamPos.y - 10.5, uCamPos.y - 25.0, vWorldPos.y) * 0.48;
  float totalMist = clamp(max(max(mistFactor, lowMist), extraWaterMist), 0.0, 0.94);

  // Foreground silhouette pillars (z > 3.2) darken subtly for Ori/Hollow Knight cinematic framing
  float foreDarken = smoothstep(3.2, 4.8, vWorldPos.z) * 0.55;
  surface *= (1.0 - foreDarken);

  vec3 finalCol = mix(surface, uMistColor, totalMist);
  finalCol += uSkyHorizon * (uLightPulse * 0.14);

  fragColor = vec4(max(finalCol, 0.0), 1.0);
}`;

const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
out vec4 fragColor;
void main() {
  vec3 col = texture(uScene, vUv).rgb;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // Soft knee threshold extracts celestial sun, shards, rings, overdrive scarf & lanterns
  float weight = smoothstep(0.82, 1.38, lum);
  fragColor = vec4(col * weight, 1.0);
}`;

const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
  const float W[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 sum = texture(uTex, vUv).rgb * W[0];
  for (int i = 1; i < 5; i++) {
    vec2 off = uDir * float(i);
    sum += texture(uTex, vUv + off).rgb * W[i];
    sum += texture(uTex, vUv - off).rgb * W[i];
  }
  fragColor = vec4(sum, 1.0);
}`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uOverdrive;
uniform float uWarp;
out vec4 fragColor;

// Calibrated Filmic Highlight Roll-Off (preserves rich saturation & shadows, zero milky washout!)
vec3 filmicSoftClip(vec3 x) {
  vec3 a = x * (x + 0.0245786) - 0.000090537;
  vec3 b = x * (0.983729 * x + 0.4329510) + 0.238081;
  return clamp(a / b, 0.0, 1.0);
}

void main() {
  // Whisper-subtle radial chromatic edge shimmer ONLY during Overdrive / Speed Ring warp
  vec2 centered = vUv - 0.5;
  float r2 = dot(centered, centered);
  float ca = (uOverdrive * 0.0035 + uWarp * 0.0025) * r2;

  vec3 scene;
  if (ca > 0.0002) {
    scene.r = texture(uScene, vUv + centered * ca).r;
    scene.g = texture(uScene, vUv).g;
    scene.b = texture(uScene, vUv - centered * ca).b;
  } else {
    scene = texture(uScene, vUv).rgb;
  }

  vec3 bloom = texture(uBloom, vUv).rgb;
  vec3 combined = scene + bloom * (0.62 + uOverdrive * 0.28);

  // Gentle soft highlight roll-off without lifting shadows or double-gamma encoding
  vec3 mapped = mix(clamp(combined, 0.0, 1.0), filmicSoftClip(combined * 1.12), smoothstep(0.65, 1.45, max(combined.r, max(combined.g, combined.b))));

  // Gallery framing vignette (subtle edge focus)
  float vig = 1.0 - r2 * (0.28 + uOverdrive * 0.10);
  mapped *= vig;

  fragColor = vec4(clamp(mapped, 0.0, 1.0), 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('Failed to create WebGL2 shader');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || 'unknown error';
    gl.deleteShader(sh);
    throw new Error(`Shader compile error: ${info}`);
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('Failed to create WebGL2 program');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || 'unknown error';
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${info}`);
  }
  return prog;
}

function getActivePalette(state: RunState): WorldPalette {
  if (state.mode === 'endless' && !state.isTitleDemo) {
    return sampleEndlessPalette(state.skyCycle);
  }
  return WORLD_PALETTES[state.worldId];
}

const SHADOW_SIZE = 1536;
const FOV_DEG = 26;
const FOV_RAD = (FOV_DEG * Math.PI) / 180;

export class Monument3DRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private cssW = 0;
  private cssH = 0;
  private dpr = 0;
  private hdrSupported = false;

  private skyProg: WebGLProgram;
  private shadowProg: WebGLProgram;
  private sceneProg: WebGLProgram;
  private bloomExtractProg: WebGLProgram;
  private bloomBlurProg: WebGLProgram;
  private compositeProg: WebGLProgram;

  private quadVao: WebGLVertexArrayObject;
  private sceneVao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;

  private shadowFbo: WebGLFramebuffer;
  private shadowTex: WebGLTexture;

  // Offscreen HDR + Ping-Pong Bloom FBOs
  private hdrFbo: WebGLFramebuffer;
  private hdrColorTex: WebGLTexture;
  private hdrDepthRb: WebGLRenderbuffer;
  private bloomFboA: WebGLFramebuffer;
  private bloomTexA: WebGLTexture;
  private bloomFboB: WebGLFramebuffer;
  private bloomTexB: WebGLTexture;
  private bloomW = 1;
  private bloomH = 1;

  private batch = new GeometryBatch();

  private skyLocs: Record<string, WebGLUniformLocation | null>;
  private shadowLightVpLoc: WebGLUniformLocation | null;
  private sceneLocs: Record<string, WebGLUniformLocation | null>;
  private extractSceneLoc: WebGLUniformLocation | null;
  private blurTexLoc: WebGLUniformLocation | null;
  private blurDirLoc: WebGLUniformLocation | null;
  private compSceneLoc: WebGLUniformLocation | null;
  private compBloomLoc: WebGLUniformLocation | null;
  private compOverdriveLoc: WebGLUniformLocation | null;
  private compWarpLoc: WebGLUniformLocation | null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false, // Post-process composite renders full-res cleanly
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is unavailable');
    }
    this.gl = gl;
    this.hdrSupported = Boolean(gl.getExtension('EXT_color_buffer_float'));

    this.skyProg = linkProgram(gl, FULLSCREEN_VS, SKY_FS);
    this.shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS);
    this.sceneProg = linkProgram(gl, SCENE_VS, SCENE_FS);
    this.bloomExtractProg = linkProgram(gl, FULLSCREEN_VS, BLOOM_EXTRACT_FS);
    this.bloomBlurProg = linkProgram(gl, FULLSCREEN_VS, BLOOM_BLUR_FS);
    this.compositeProg = linkProgram(gl, FULLSCREEN_VS, COMPOSITE_FS);

    this.skyLocs = {
      uSkyTop: gl.getUniformLocation(this.skyProg, 'uSkyTop'),
      uSkyMid: gl.getUniformLocation(this.skyProg, 'uSkyMid'),
      uSkyHorizon: gl.getUniformLocation(this.skyProg, 'uSkyHorizon'),
      uCelestial: gl.getUniformLocation(this.skyProg, 'uCelestial'),
      uCelestialGlow: gl.getUniformLocation(this.skyProg, 'uCelestialGlow'),
      uAspect: gl.getUniformLocation(this.skyProg, 'uAspect'),
      uStarAlpha: gl.getUniformLocation(this.skyProg, 'uStarAlpha'),
      uTime: gl.getUniformLocation(this.skyProg, 'uTime'),
      uLightPulse: gl.getUniformLocation(this.skyProg, 'uLightPulse'),
      uOverdrive: gl.getUniformLocation(this.skyProg, 'uOverdrive'),
    };
    this.shadowLightVpLoc = gl.getUniformLocation(this.shadowProg, 'uLightVP');
    this.sceneLocs = {
      uViewProj: gl.getUniformLocation(this.sceneProg, 'uViewProj'),
      uLightVP: gl.getUniformLocation(this.sceneProg, 'uLightVP'),
      uSunDir: gl.getUniformLocation(this.sceneProg, 'uSunDir'),
      uSkyTop: gl.getUniformLocation(this.sceneProg, 'uSkyTop'),
      uSkyHorizon: gl.getUniformLocation(this.sceneProg, 'uSkyHorizon'),
      uMistColor: gl.getUniformLocation(this.sceneProg, 'uMistColor'),
      uCamPos: gl.getUniformLocation(this.sceneProg, 'uCamPos'),
      uHeroLightPos: gl.getUniformLocation(this.sceneProg, 'uHeroLightPos'),
      uHeroLightColor: gl.getUniformLocation(this.sceneProg, 'uHeroLightColor'),
      uHeroLightStrength: gl.getUniformLocation(this.sceneProg, 'uHeroLightStrength'),
      uTime: gl.getUniformLocation(this.sceneProg, 'uTime'),
      uLightPulse: gl.getUniformLocation(this.sceneProg, 'uLightPulse'),
      uShadowMap: gl.getUniformLocation(this.sceneProg, 'uShadowMap'),
    };
    this.extractSceneLoc = gl.getUniformLocation(this.bloomExtractProg, 'uScene');
    this.blurTexLoc = gl.getUniformLocation(this.bloomBlurProg, 'uTex');
    this.blurDirLoc = gl.getUniformLocation(this.bloomBlurProg, 'uDir');
    this.compSceneLoc = gl.getUniformLocation(this.compositeProg, 'uScene');
    this.compBloomLoc = gl.getUniformLocation(this.compositeProg, 'uBloom');
    this.compOverdriveLoc = gl.getUniformLocation(this.compositeProg, 'uOverdrive');
    this.compWarpLoc = gl.getUniformLocation(this.compositeProg, 'uWarp');

    const quadVao = gl.createVertexArray();
    const sceneVao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!quadVao || !sceneVao || !vbo) {
      throw new Error('Failed to create WebGL2 buffers');
    }
    this.quadVao = quadVao;
    this.sceneVao = sceneVao;
    this.vbo = vbo;

    gl.bindVertexArray(this.sceneVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.batch.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS_PER_VERTEX * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
    gl.bindVertexArray(null);

    // Shadow map FBO
    const shadowTex = gl.createTexture();
    const shadowFbo = gl.createFramebuffer();
    if (!shadowTex || !shadowFbo) throw new Error('Failed to create shadow resources');
    this.shadowTex = shadowTex;
    this.shadowFbo = shadowFbo;

    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // HDR Scene + Bloom Ping-Pong FBOs
    const hdrFbo = gl.createFramebuffer();
    const hdrColorTex = gl.createTexture();
    const hdrDepthRb = gl.createRenderbuffer();
    const bloomFboA = gl.createFramebuffer();
    const bloomTexA = gl.createTexture();
    const bloomFboB = gl.createFramebuffer();
    const bloomTexB = gl.createTexture();
    if (!hdrFbo || !hdrColorTex || !hdrDepthRb || !bloomFboA || !bloomTexA || !bloomFboB || !bloomTexB) {
      throw new Error('Failed to create HDR bloom resources');
    }
    this.hdrFbo = hdrFbo;
    this.hdrColorTex = hdrColorTex;
    this.hdrDepthRb = hdrDepthRb;
    this.bloomFboA = bloomFboA;
    this.bloomTexA = bloomTexA;
    this.bloomFboB = bloomFboB;
    this.bloomTexB = bloomTexB;

    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  private allocateRenderTargets(w: number, h: number): void {
    const gl = this.gl;
    const internalFmt = this.hdrSupported ? gl.RGBA16F : gl.RGBA8;
    const texType = this.hdrSupported ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    const setupTex = (tex: WebGLTexture, tw: number, th: number): void => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, tw, th, 0, gl.RGBA, texType, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };

    setupTex(this.hdrColorTex, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.hdrDepthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdrFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.hdrColorTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.hdrDepthRb);

    this.bloomW = Math.max(1, Math.floor(w * 0.5));
    this.bloomH = Math.max(1, Math.floor(h * 0.5));
    setupTex(this.bloomTexA, this.bloomW, this.bloomH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexA, 0);

    setupTex(this.bloomTexB, this.bloomW, this.bloomH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexB, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    if (this.cssW === safeW && this.cssH === safeH && this.dpr === dpr) return;
    this.cssW = safeW;
    this.cssH = safeH;
    this.dpr = dpr;
    this.canvas.width = Math.floor(safeW * dpr);
    this.canvas.height = Math.floor(safeH * dpr);
    this.allocateRenderTargets(this.canvas.width, this.canvas.height);
  }

  render(state: RunState): void {
    const gl = this.gl;
    const palette = getActivePalette(state);
    const cam = state.camera;
    const aspect = Math.max(0.5, this.cssW / Math.max(1, this.cssH));

    const dist = (cam.viewHeight * 0.5) / Math.tan(FOV_RAD * 0.5);
    const shakeX = cam.shake > 0 ? Math.sin(state.time * 58) * cam.shake * 0.25 : 0;
    const shakeY = cam.shake > 0 ? Math.cos(state.time * 67) * cam.shake * 0.18 : 0;

    const eye: [number, number, number] = [cam.x + shakeX, cam.y + 1.65 + shakeY, dist];
    const target: [number, number, number] = [cam.x + shakeX, cam.y + shakeY, 0];
    const proj = mat4Perspective(FOV_RAD, aspect, 1.0, 175.0);
    const view = mat4LookAt(eye, target, [0, 1, 0]);
    const viewProj = mat4Multiply(proj, view);

    const halfW = cam.viewHeight * 0.5 * aspect;
    const worldLeft = cam.x - halfW - 8;
    const worldRight = cam.x + halfW + 8;

    // Build all sculpted 3D geometry
    this.batch.reset();
    this.buildBackgroundMonuments(state, palette, worldLeft, worldRight);
    this.buildMirrorSea3D(state, palette, worldLeft, worldRight);
    this.buildBirds3D(state, palette, worldLeft, worldRight);
    this.buildTerrain3D(state, palette, worldLeft, worldRight);
    if (state.mode === 'stage' && state.stageLength > 0) {
      this.buildSanctumGate3D(state, palette, worldLeft, worldRight);
    }
    this.buildStructures3D(state, palette, worldLeft, worldRight);
    this.buildShards3D(state, palette, worldLeft, worldRight);
    this.buildGhostCompanion3D(state, palette, worldLeft, worldRight);
    this.buildScarf3D(state, palette);
    this.buildHero3D(state, palette);
    this.buildParticles3D(state);
    this.buildForegroundSilhouettes(state, palette, worldLeft, worldRight);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.batch.data.subarray(0, this.batch.vertexCount * FLOATS_PER_VERTEX));

    const sunDir = palette.sunDir;
    const lightEye: [number, number, number] = [
      cam.x + sunDir[0] * 34,
      cam.y + sunDir[1] * 34,
      sunDir[2] * 34,
    ];
    const lightView = mat4LookAt(lightEye, [cam.x, cam.y, 0], [0, 1, 0]);
    const lightProj = mat4Ortho(-halfW - 8, halfW + 8, -18, 18, 2, 95);
    const lightVP = mat4Multiply(lightProj, lightView);

    // --- Pass 1: 1536x1536 Shadow Depth Map ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.8, 2.5);

    gl.useProgram(this.shadowProg);
    gl.uniformMatrix4fv(this.shadowLightVpLoc, false, lightVP);
    gl.bindVertexArray(this.sceneVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.batch.vertexCount);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // --- Pass 2: Offscreen HDR Sky + Diorama Scene ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdrFbo);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const skyTop = hexToRgb(palette.skyTop);
    const skyMid = hexToRgb(palette.skyMid);
    const skyHorizon = hexToRgb(palette.skyHorizon);
    const celestial = hexToRgb(palette.celestial);
    const celestialGlow = hexToRgb(palette.celestialGlow);
    const mistColor = hexToRgb(palette.mist);
    const accentGlow = hexToRgb(palette.accentGlow);

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.skyProg);
    gl.uniform3fv(this.skyLocs.uSkyTop, skyTop);
    gl.uniform3fv(this.skyLocs.uSkyMid, skyMid);
    gl.uniform3fv(this.skyLocs.uSkyHorizon, skyHorizon);
    gl.uniform3fv(this.skyLocs.uCelestial, celestial);
    gl.uniform3fv(this.skyLocs.uCelestialGlow, celestialGlow);
    gl.uniform1f(this.skyLocs.uAspect, aspect);
    gl.uniform1f(this.skyLocs.uStarAlpha, palette.starAlpha);
    gl.uniform1f(this.skyLocs.uTime, state.time);
    gl.uniform1f(this.skyLocs.uLightPulse, state.lightPulse);
    gl.uniform1f(this.skyLocs.uOverdrive, state.overdrive ? 1.0 : 0.0);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.useProgram(this.sceneProg);
    gl.uniformMatrix4fv(this.sceneLocs.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(this.sceneLocs.uLightVP, false, lightVP);
    gl.uniform3fv(this.sceneLocs.uSunDir, sunDir);
    gl.uniform3fv(this.sceneLocs.uSkyTop, skyTop);
    gl.uniform3fv(this.sceneLocs.uSkyHorizon, skyHorizon);
    gl.uniform3fv(this.sceneLocs.uMistColor, mistColor);
    gl.uniform3fv(this.sceneLocs.uCamPos, eye);
    gl.uniform3f(
      this.sceneLocs.uHeroLightPos,
      state.runner.x,
      state.runner.y + 1.35,
      0.85
    );
    gl.uniform3fv(this.sceneLocs.uHeroLightColor, accentGlow);
    gl.uniform1f(
      this.sceneLocs.uHeroLightStrength,
      0.32 + state.flow * 0.65 + (state.overdrive ? 0.6 : 0) + (state.runner.dashing ? 0.45 : 0)
    );
    gl.uniform1f(this.sceneLocs.uTime, state.time);
    gl.uniform1f(this.sceneLocs.uLightPulse, state.lightPulse);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(this.sceneLocs.uShadowMap, 0);

    gl.bindVertexArray(this.sceneVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.batch.vertexCount);

    // --- Pass 3: Half-Res Separable Gaussian HDR Bloom ---
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.quadVao);

    // 3a. Extract HDR bright glow
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
    gl.viewport(0, 0, this.bloomW, this.bloomH);
    gl.useProgram(this.bloomExtractProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrColorTex);
    gl.uniform1i(this.extractSceneLoc, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 3b. 2-iteration separable blur for velvety wide halo
    gl.useProgram(this.bloomBlurProg);
    gl.uniform1i(this.blurTexLoc, 0);
    for (let pass = 0; pass < 2; pass++) {
      const spread = pass === 0 ? 1.35 : 2.55;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
      gl.uniform2f(this.blurDirLoc, spread / this.bloomW, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
      gl.uniform2f(this.blurDirLoc, 0, spread / this.bloomH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // --- Pass 4: Final Cinematic Composite to Screen ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.compositeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrColorTex);
    gl.uniform1i(this.compSceneLoc, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
    gl.uniform1i(this.compBloomLoc, 1);
    gl.uniform1f(this.compOverdriveLoc, state.overdrive ? 1.0 : 0.0);
    gl.uniform1f(this.compWarpLoc, cam.warp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private buildMirrorSea3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    // Gleaming animated Mirror Sea shimmering deep inside canyons and along the lower vista!
    const b = this.batch;
    const seaY = state.camera.y - 6.8;
    const skyH = hexToRgb(p.skyHorizon);
    b.pushQuad(
      worldLeft - 24, seaY, -2.5,
      worldRight + 24, seaY, -2.5,
      worldRight + 24, seaY, -24.0,
      worldLeft - 24, seaY, -24.0,
      skyH[0], skyH[1], skyH[2],
      -1.0 // Sentinel for animated Mirror Water shader in SCENE_FS
    );
  }

  private buildBackgroundMonuments(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const b = this.batch;
    const farC = hexToRgb(p.farLayer);
    const midC = hexToRgb(p.midLayer);
    const archTop = hexToRgb(p.archTop);
    const shadeC = hexToRgb(p.archShade);
    const accentGlow = hexToRgb(p.accentGlow);
    const baseFloor = state.camera.y - 34;

    // 3 rich mountain & mesa horizon depth planes receding softly into atmospheric mist
    const layers = [
      { z: -42, col: farC, amp: 8.5, base: state.camera.y + 1.4, freq: 0.032, step: 6.0 },
      { z: -26, col: farC, amp: 5.4, base: state.camera.y - 1.8, freq: 0.048, step: 4.5 },
      { z: -13, col: midC, amp: 3.4, base: state.camera.y - 4.4, freq: 0.075, step: 3.2 },
    ];

    for (const L of layers) {
      const xStart = Math.floor((worldLeft - 32) / L.step) * L.step;
      const xEnd = worldRight + 32;
      for (let x = xStart; x < xEnd; x += L.step) {
        const y0 =
          L.base +
          Math.sin(x * L.freq) * L.amp * 0.65 +
          Math.cos(x * L.freq * 0.48 + 1.2) * L.amp * 0.45;
        const x1 = x + L.step;
        const y1 =
          L.base +
          Math.sin(x1 * L.freq) * L.amp * 0.65 +
          Math.cos(x1 * L.freq * 0.48 + 1.2) * L.amp * 0.45;
        b.pushQuad(
          x, baseFloor, L.z,
          x1, baseFloor, L.z,
          x1, y1, L.z,
          x, y0, L.z,
          L.col[0], L.col[1], L.col[2], 0
        );
      }
    }

    // Rich Monument Valley architectural monuments, temple domes, waterfalls & swaying cypresses
    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.layer === 'fore') continue;
      if (lm.x < worldLeft - 28 || lm.x > worldRight + 28) continue;
      const z = lm.layer === 'far' ? -20.5 : -10.2;
      const topC = lm.layer === 'far' ? farC : midC;
      const s = lm.scale;
      const y = lm.y - 1.8;

      if (lm.kind === 'templeDome') {
        b.pushTempleDome(lm.x, y + 2.2 * s, z, s, archTop, topC, shadeC, accentGlow);
      } else if (lm.kind === 'waterfall') {
        // Architectural marble cascade pouring into shimmering canyon mist!
        const wY = y + 6.0 * s;
        b.pushBox(lm.x, wY, z, 4.2 * s, 1.1 * s, 2.0 * s, archTop, topC, shadeC);
        b.pushBox(lm.x - 1.8 * s, wY - 6 * s, z, 0.85 * s, 12 * s, 1.8 * s, topC, topC, shadeC);
        b.pushBox(lm.x + 1.8 * s, wY - 6 * s, z, 0.85 * s, 12 * s, 1.8 * s, topC, topC, shadeC);
        const shimmer = 0.85 + 0.15 * Math.sin(state.time * 6 + lm.x);
        b.pushBox(
          lm.x,
          wY - 6.8 * s,
          z + 0.35,
          1.45 * s,
          13.6 * s,
          0.25,
          accentGlow,
          [accentGlow[0] * shimmer, accentGlow[1] * shimmer, accentGlow[2]],
          accentGlow,
          0.78
        );
      } else if (lm.kind === 'cypress') {
        const sway = Math.sin(state.time * 2.1 + lm.x * 0.4) * 0.12;
        b.pushFrustum(lm.x, y - 1.0, y + 5.8 * s, z + 2.5, 0.62 * s, 0.08 * s, 6, shadeC, sway);
        b.pushFrustum(lm.x + 1.4 * s, y - 1.0, y + 4.2 * s, z + 3.0, 0.48 * s, 0.07 * s, 6, topC, sway * 0.8);
      } else if (lm.kind === 'spire' || lm.kind === 'obelisk' || lm.kind === 'monolithPair') {
        const count = lm.kind === 'monolithPair' ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const ox = lm.x + k * 2.8 * s;
          const h = (k === 0 ? 10.2 : 7.6) * s;
          b.pushBox(ox, y + h * 0.5 - 3, z, 1.35 * s, h + 6, 1.35 * s, archTop, topC, shadeC);
          b.pushPyramid(ox, y + h, z, 0.72 * s, 1.7 * s, 0.72 * s, archTop, shadeC);
          // Warm glowing temple lantern slit near obelisk crown
          b.pushBox(ox, y + h * 0.78, z + 0.72 * s, 0.24 * s, 1.25 * s, 0.12, accentGlow, accentGlow, accentGlow, 1.15);
        }
      } else if (lm.kind === 'ruinArch' || lm.kind === 'aqueduct') {
        const bays = lm.kind === 'aqueduct' ? 3 : 1;
        const bayW = 3.8 * s;
        const deckY = y + 6.4 * s;
        for (let k = 0; k < bays; k++) {
          const bx0 = lm.x - bayW * 0.5 + k * bayW;
          b.pushArchSpan(bx0, bx0 + bayW, deckY, 1.8 * s, z, 1.6 * s, archTop, topC, shadeC);
        }
        for (let k = 0; k <= bays; k++) {
          const px = lm.x - bayW * 0.5 + k * bayW;
          b.pushBox(px, deckY - 6.8 * s, z, 0.88 * s, 13.0 * s, 1.5 * s, archTop, topC, shadeC);
        }
      } else if (lm.kind === 'ring' || lm.kind === 'astrolabe') {
        const segs = 16;
        const R = 3.5 * s;
        const cy = y + 6.2 * s;
        const rot1 = state.time * 0.35;
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2 + rot1;
          b.pushBox(lm.x + Math.cos(a) * R, cy + Math.sin(a) * R, z, 0.42 * s, 0.42 * s, 0.52 * s, archTop, topC, shadeC);
        }
        if (lm.kind === 'astrolabe') {
          const R2 = 2.2 * s;
          const rot2 = -state.time * 0.65;
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2 + rot2;
            b.pushBox(
              lm.x + Math.cos(a) * R2,
              cy + Math.sin(a) * R2 * 0.65,
              z + Math.sin(a) * R2 * 0.65,
              0.26 * s,
              0.26 * s,
              0.26 * s,
              accentGlow,
              archTop,
              shadeC,
              0.72
            );
          }
          b.pushOctahedron(lm.x, cy, z, 0.56 * s, 1.45, state.time * 1.1, accentGlow, archTop, 1.25);
        }
      }
    }
  }

  private buildForegroundSilhouettes(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    // Cinematic Ori / Alto foreground silhouettes whipping past z = +4.6!
    const b = this.batch;
    const deepC = hexToRgb(p.terrainDeep);
    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.layer !== 'fore') continue;
      if (lm.x < worldLeft - 8 || lm.x > worldRight + 8) continue;
      const s = lm.scale;
      b.pushBox(lm.x, lm.y - 2.0, 4.6, 0.65 * s, 9.5 * s, 0.65 * s, deepC, deepC, deepC);
      b.pushPyramid(lm.x, lm.y + 2.75 * s, 4.6, 0.42 * s, 1.2 * s, 0.42 * s, deepC, deepC);
    }
  }

  private buildBirds3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const b = this.batch;
    const birdC = hexToRgb(p.heroBody);
    for (let i = 0; i < state.birds.length; i++) {
      const bird = state.birds[i];
      if (!bird.active || bird.x < worldLeft - 10 || bird.x > worldRight + 10) continue;
      const s = bird.scale * 1.45;
      const flap = Math.sin(bird.wingPhase) * s * 0.72;
      b.pushTri(
        bird.x + s * 0.7, bird.y, bird.z,
        bird.x - s * 0.4, bird.y, bird.z,
        bird.x - s * 0.1, bird.y + flap, bird.z + s * 1.1,
        birdC[0], birdC[1], birdC[2], 0
      );
      b.pushTri(
        bird.x + s * 0.7, bird.y, bird.z,
        bird.x - s * 0.1, bird.y + flap, bird.z - s * 1.1,
        bird.x - s * 0.4, bird.y, bird.z,
        birdC[0], birdC[1], birdC[2], 0
      );
    }
  }

  private buildTerrain3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const b = this.batch;
    const crestC = hexToRgb(p.terrainCrest);
    const mainC = hexToRgb(p.terrainMain);
    const deepC = hexToRgb(p.terrainDeep);
    const accentGlow = hexToRgb(p.accentGlow);

    const zFront = 2.35;
    const zBack = -2.35;
    const skirtBottom = state.camera.y - 34;
    const step = 0.65;

    for (let i = 0; i < state.spans.length; i++) {
      const span = state.spans[i];
      if (span.endX < worldLeft - 2 || span.startX > worldRight + 2) continue;

      const hasPrevAdjacent =
        i > 0 && Math.abs(state.spans[i - 1].endX - span.startX) < 0.2;
      const hasNextAdjacent =
        i + 1 < state.spans.length && Math.abs(state.spans[i + 1].startX - span.endX) < 0.2;

      const x0 = Math.max(span.startX, worldLeft - 2);
      const x1 = Math.min(span.endX, worldRight + 2);
      const segs = Math.max(2, Math.ceil((x1 - x0) / step));
      const dx = (x1 - x0) / segs;

      let prevX = x0;
      let prevY = sampleSpan(span, prevX).y;

      if (!hasPrevAdjacent && Math.abs(x0 - span.startX) < 0.05) {
        b.pushQuad(
          prevX, skirtBottom, zBack,
          prevX, skirtBottom, zFront,
          prevX, prevY, zFront,
          prevX, prevY, zBack,
          mainC[0], mainC[1], mainC[2], 0
        );
      }

      for (let s = 1; s <= segs; s++) {
        const curX = s === segs ? x1 : x0 + s * dx;
        const curY = sampleSpan(span, curX).y;
        const bevelY0 = prevY - 0.34;
        const bevelY1 = curY - 0.34;

        b.pushQuad(
          prevX, prevY, zFront,
          curX, curY, zFront,
          curX, curY, zBack,
          prevX, prevY, zBack,
          crestC[0], crestC[1], crestC[2], 0
        );

        b.pushQuad(
          prevX, bevelY0, zFront + 0.08,
          curX, bevelY1, zFront + 0.08,
          curX, curY, zFront,
          prevX, prevY, zFront,
          crestC[0] * 0.86, crestC[1] * 0.86, crestC[2] * 0.86, 0
        );

        const midY0 = prevY - 3.6;
        const midY1 = curY - 3.6;
        b.pushQuad(
          prevX, midY0, zFront + 0.08,
          curX, midY1, zFront + 0.08,
          curX, bevelY1, zFront + 0.08,
          prevX, bevelY0, zFront + 0.08,
          mainC[0], mainC[1], mainC[2], 0
        );
        // Sculpted stepped stone ledge mid-cliff so the foreground wall has Monument Valley depth!
        const ledgeY0 = midY0 - 0.45;
        const ledgeY1 = midY1 - 0.45;
        b.pushQuad(
          prevX, ledgeY0, zFront + 0.24,
          curX, ledgeY1, zFront + 0.24,
          curX, midY1, zFront + 0.08,
          prevX, midY0, zFront + 0.08,
          crestC[0] * 0.55, crestC[1] * 0.55, crestC[2] * 0.55, 0
        );
        b.pushQuad(
          prevX, skirtBottom, zFront + 0.24,
          curX, skirtBottom, zFront + 0.24,
          curX, ledgeY1, zFront + 0.24,
          prevX, ledgeY0, zFront + 0.24,
          deepC[0], deepC[1], deepC[2], 0
        );

        prevX = curX;
        prevY = curY;
      }

      // Embedded glowing cliffside temple alcove lanterns every 16m along solid cliffs
      const firstLantern = Math.ceil(x0 / 16) * 16;
      for (let lx = firstLantern; lx <= x1 - 1.5; lx += 16) {
        const ly = sampleSpan(span, lx).y - 2.0;
        b.pushBox(lx, ly, zFront + 0.14, 0.46, 0.96, 0.16, deepC, deepC, deepC);
        b.pushBox(lx, ly, zFront + 0.2, 0.22, 0.54, 0.08, accentGlow, accentGlow, accentGlow, 1.15);
      }

      if (!hasNextAdjacent && Math.abs(x1 - span.endX) < 0.05) {
        b.pushQuad(
          prevX, skirtBottom, zFront,
          prevX, skirtBottom, zBack,
          prevX, prevY, zBack,
          prevX, prevY, zFront,
          deepC[0], deepC[1], deepC[2], 0
        );
      }
    }
  }

  private buildStructures3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const b = this.batch;
    const archTop = hexToRgb(p.archTop);
    const archFace = hexToRgb(p.archFace);
    const archShade = hexToRgb(p.archShade);
    const accent = hexToRgb(p.accent);
    const accentGlow = hexToRgb(p.accentGlow);
    const hazard = hexToRgb(p.hazard);
    const hazardGlow = hexToRgb(p.hazardGlow);
    const colBottom = state.camera.y - 26;

    for (let i = 0; i < state.structures.length; i++) {
      const s: WorldStructure = state.structures[i];
      if (s.shattered) continue;
      if (s.x + s.width < worldLeft - 4 || s.x > worldRight + 4) continue;

      const cx = s.x + s.width * 0.5;

      if (s.kind === 'banner') {
        // Slender architectural pole + glowing lantern + physically wind-rippling 3D silk banner!
        const poleH = s.height;
        b.pushBox(s.x, s.y + poleH * 0.5, -1.65, 0.14, poleH, 0.14, archTop, archFace, archShade);
        const lit = s.triggered ? 1.35 : 0.75;
        b.pushOctahedron(s.x, s.y + poleH + 0.25, -1.65, 0.24, 1.3, state.time * 1.8, accentGlow, accent, lit);
        const segs = 5;
        const rippleBoost = 1 + (s.ripple ?? 0) * 2.6;
        const bCol = s.triggered ? accentGlow : accent;
        for (let k = 0; k < segs; k++) {
          const xA = s.x - k * 0.44;
          const xB = s.x - (k + 1) * 0.44;
          const wA = Math.sin(state.time * 7.5 * rippleBoost - k * 0.8 + s.id) * 0.16 * (k / segs) * rippleBoost;
          const wB = Math.sin(state.time * 7.5 * rippleBoost - (k + 1) * 0.8 + s.id) * 0.16 * ((k + 1) / segs) * rippleBoost;
          const yTop = s.y + poleH - 0.15;
          const hA = 0.65 * (1 - (k / segs) * 0.55);
          const hB = 0.65 * (1 - ((k + 1) / segs) * 0.55);
          b.pushQuad(
            xA, yTop - hA + wA, -1.62,
            xB, yTop - hB + wB, -1.62,
            xB, yTop + wB, -1.62,
            xA, yTop + wA, -1.62,
            bCol[0], bCol[1], bCol[2], s.triggered ? 0.95 : 0.35
          );
        }
        continue;
      }

      if (s.kind === 'bounce') {
        // Sculpted Glowing Lotus Resonance Pad
        const pulse = 1 + 0.08 * Math.sin(state.time * 5.2 + s.id);
        b.pushFrustum(cx, s.y - 0.1, s.y + 0.35, 0, s.width * 0.55, s.width * 0.42, 8, archFace);
        b.pushFrustum(cx, s.y + 0.32, s.y + 0.52, 0, s.width * 0.44 * pulse, s.width * 0.36 * pulse, 8, accentGlow, 0, 1.3);
        b.pushOctahedron(cx, s.y + 0.85 + Math.sin(state.time * 4) * 0.12, 0, 0.28, 1.2, state.time * 2.5, accentGlow, accent, 1.25);
        continue;
      }

      if (s.kind === 'ring') {
        // Continuous gleaming 3D Torus Halo Ring (zero disconnected squares!)
        const cy = s.y + s.height * 0.5;
        const R = s.height * 0.52;
        const col = s.triggered ? accentGlow : accent;
        const em = s.triggered ? 0.65 : 1.38;
        b.pushTorusRing(cx, cy, 0, R, R * 0.82, 0.14, 16, col, accentGlow, em);
        continue;
      }

      if (s.kind === 'updraft') {
        for (let k = 0; k < 7; k++) {
          const phase = (state.time * 1.5 + k * 0.16) % 1;
          const fx = s.x + s.width * (0.1 + k * 0.13) + Math.sin(state.time * 3.0 + k) * 0.25;
          const fy = s.y + phase * s.height;
          const fz = Math.cos(state.time * 2.5 + k * 1.4) * 0.9;
          const h = 1.85 * Math.sin(phase * Math.PI);
          if (h > 0.15) {
            b.pushBox(fx, fy, fz, 0.09, h, 0.09, accentGlow, accentGlow, accent, 1.15);
          }
        }
        continue;
      }

      if (s.kind === 'bridge') {
        const drop = s.fallOffset ?? 0;
        if (drop > 24) continue;
        const shake = s.triggered && !s.collapsed ? Math.sin(state.time * 75) * 0.09 : 0;
        const slabs = 3;
        const gap = 0.22;
        const slabW = (s.width - gap * (slabs - 1)) / slabs;
        for (let k = 0; k < slabs; k++) {
          const sx = s.x + slabW * 0.5 + k * (slabW + gap);
          const sy = s.y + s.height * 0.5 + shake - drop * (1 + k * 0.22);
          b.pushBox(sx, sy, 0, slabW, s.height, 2.7, archTop, archFace, archShade);
          b.pushBox(sx, sy + s.height * 0.38, 0, slabW + 0.08, s.height * 0.24, 2.95, archTop, archTop, archFace);
        }
        continue;
      }

      if (s.kind === 'platform') {
        // Monument Valley Arched Stone Viaduct (real curved stone arches underneath!)
        const bays = Math.max(2, Math.round(s.width / 5.5));
        const bayW = s.width / bays;
        for (let k = 0; k < bays; k++) {
          b.pushArchSpan(
            s.x + k * bayW,
            s.x + (k + 1) * bayW,
            s.y + s.height - 0.14,
            1.45,
            0,
            2.9,
            archTop,
            archFace,
            archShade
          );
        }
        const colH = Math.max(4, s.y - 1.3 - colBottom);
        const colCy = s.y - 1.3 - colH * 0.5;
        for (let k = 0; k <= bays; k++) {
          const px = s.x + k * bayW;
          b.pushBox(px, colCy, 0, 0.72, colH, 1.9, archTop, archFace, archShade);
        }
        continue;
      }

      if (s.kind === 'arch') {
        const clearance = s.clearance ?? 1.18;
        const lintelBot = s.y + clearance;
        const lintelH = s.height - clearance;
        b.pushBox(cx, lintelBot + lintelH - 0.12, 0, s.width + 0.35, 0.26, 3.45, archTop, archTop, archFace);
        b.pushBox(cx, lintelBot + lintelH * 0.44, 0, s.width, lintelH * 0.88, 2.9, archTop, archFace, archShade);

        const pH = clearance + 0.6;
        const pCy = s.y + clearance * 0.5 - 0.25;
        b.pushBox(s.x + 0.4, pCy, -1.25, 0.65, pH, 0.65, archTop, archFace, archShade);
        b.pushBox(s.x + s.width - 0.4, pCy, -1.25, 0.65, pH, 0.65, archTop, archFace, archShade);
        b.pushBox(s.x + 0.4, pCy, 1.25, 0.55, pH, 0.55, archTop, archFace, archShade);
        b.pushBox(s.x + s.width - 0.4, pCy, 1.25, 0.55, pH, 0.55, archTop, archFace, archShade);
        // Subtle glowing archway ceiling lantern guiding the slide!
        b.pushBox(cx, lintelBot - 0.04, 0, s.width * 0.55, 0.08, 0.24, accentGlow, accentGlow, accent, 1.05);
        continue;
      }

      if (s.kind === 'ribbon') {
        const endY = s.endY ?? s.y;
        const postH0 = Math.max(4, s.y - colBottom);
        const postH1 = Math.max(4, endY - colBottom);
        b.pushBox(s.x, s.y - postH0 * 0.5, 0, 0.32, postH0, 0.32, archTop, archFace, archShade);
        b.pushBox(s.x + s.width, endY - postH1 * 0.5, 0, 0.32, postH1, 0.32, archTop, archFace, archShade);
        b.pushOctahedron(s.x, s.y + 0.34, 0, 0.3, 1.35, state.time * 1.5, accentGlow, accent, 1.25);
        b.pushOctahedron(s.x + s.width, endY + 0.34, 0, 0.3, 1.35, -state.time * 1.5, accentGlow, accent, 1.25);

        const segs = 18;
        for (let k = 0; k < segs; k++) {
          const xA = s.x + (s.width * k) / segs;
          const xB = s.x + (s.width * (k + 1)) / segs;
          const yA = sampleRibbonY(s.x, s.y, s.width, endY, xA).y;
          const yB = sampleRibbonY(s.x, s.y, s.width, endY, xB).y;
          b.pushQuad(
            xA, yA + 0.07, 0.28,
            xB, yB + 0.07, 0.28,
            xB, yB + 0.07, -0.28,
            xA, yA + 0.07, -0.28,
            accentGlow[0], accentGlow[1], accentGlow[2], 1.28
          );
          b.pushQuad(
            xA, yA - 0.08, 0.28,
            xB, yB - 0.08, 0.28,
            xB, yB + 0.07, 0.28,
            xA, yA + 0.07, 0.28,
            accent[0], accent[1], accent[2], 1.1
          );
        }
        continue;
      }

      if (s.kind === 'monolith') {
        const bodyH = s.height * 0.88;
        b.pushBox(cx, s.y + bodyH * 0.5 - 0.3, 0, s.width, bodyH + 0.6, 2.3, archTop, archFace, archShade);
        b.pushPyramid(cx, s.y + bodyH, 0, s.width * 0.5, s.height * 0.22, 1.15, archTop, archShade);
        const glowCol = s.triggered ? accentGlow : accent;
        b.pushBox(s.x - 0.06, s.y + bodyH * 0.52, 0, 0.16, bodyH * 0.78, 0.68, glowCol, glowCol, glowCol, 1.28);
        continue;
      }

      if (s.kind === 'gate') {
        const cy = s.y + s.height * 0.5;
        const ry = s.height * 0.52;
        const rz = 1.65;
        const thick = 0.18;
        const col = s.triggered ? accentGlow : accent;
        const emissive = s.triggered ? 0.65 : 1.38;

        const pts: Array<[number, number, number]> = [
          [cx, cy + ry, 0],
          [cx, cy, rz],
          [cx, cy - ry, 0],
          [cx, cy, -rz],
        ];
        for (let k = 0; k < 4; k++) {
          const a = pts[k];
          const c = pts[(k + 1) % 4];
          const segSteps = 3;
          for (let j = 0; j < segSteps; j++) {
            const t = (j + 0.5) / segSteps;
            b.pushBox(
              a[0] + (c[0] - a[0]) * t,
              a[1] + (c[1] - a[1]) * t,
              a[2] + (c[2] - a[2]) * t,
              thick * 1.4,
              thick * 2.2,
              thick * 2.2,
              accentGlow,
              col,
              col,
              emissive
            );
          }
        }
        b.pushOctahedron(cx, cy + ry + 0.35, 0, 0.24, 1.4, state.time * 2.4, accentGlow, accent, 1.35);
        continue;
      }

      if (s.kind === 'barrier') {
        b.pushPyramid(cx, s.y, 0, s.width * 0.58, s.height, 0.95, accentGlow, accent, 1.05);
        b.pushPyramid(cx - 0.22, s.y, 0.48, s.width * 0.32, s.height * 0.62, 0.48, accentGlow, accent, 0.92);
        b.pushPyramid(cx + 0.22, s.y, -0.45, s.width * 0.32, s.height * 0.58, 0.48, accentGlow, accent, 0.92);
        continue;
      }

      if (s.kind === 'hazard') {
        b.pushPyramid(cx, s.y - 0.05, 0, s.width * 0.28, s.height, 0.68, hazardGlow, hazard, 0.35);
        b.pushPyramid(cx - s.width * 0.26, s.y - 0.05, 0.55, s.width * 0.22, s.height * 0.74, 0.52, hazardGlow, hazard, 0.3);
        b.pushPyramid(cx + s.width * 0.26, s.y - 0.05, -0.48, s.width * 0.22, s.height * 0.72, 0.52, hazardGlow, hazard, 0.3);
      }
    }
  }

  private buildSanctumGate3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const gx = state.stageLength;
    if (gx < worldLeft - 10 || gx > worldRight + 10) return;
    const b = this.batch;
    const archTop = hexToRgb(p.archTop);
    const archFace = hexToRgb(p.archFace);
    const archShade = hexToRgb(p.archShade);
    const accent = hexToRgb(p.accent);
    const accentGlow = hexToRgb(p.accentGlow);

    const span = state.spans.find((sp) => gx >= sp.startX && gx <= sp.endX);
    const gy = span ? sampleSpan(span, gx).y : 0;
    const gateH = 7.4;

    b.pushBox(gx, gy + gateH * 0.5, -2.2, 1.15, gateH, 1.15, archTop, archFace, archShade);
    b.pushBox(gx, gy + gateH * 0.5, 2.2, 1.15, gateH, 1.15, archTop, archFace, archShade);
    b.pushBox(gx, gy + gateH + 0.45, 0, 1.5, 0.9, 6.2, archTop, archFace, archShade);
    b.pushPyramid(gx, gy + gateH + 0.9, -2.2, 0.65, 1.4, 0.65, archTop, archShade);
    b.pushPyramid(gx, gy + gateH + 0.9, 2.2, 0.65, 1.4, 0.65, archTop, archShade);

    b.pushOctahedron(
      gx,
      gy + gateH * 0.58 + Math.sin(state.time * 2.4) * 0.28,
      0,
      0.66,
      1.48,
      state.time * 1.4,
      accentGlow,
      accent,
      1.45
    );
    b.pushBox(gx, gy + 14, -1.6, 0.34, 28, 0.34, accentGlow, accentGlow, accentGlow, 1.25);
  }

  private buildShards3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const b = this.batch;
    const accent = hexToRgb(p.accent);
    const accentGlow = hexToRgb(p.accentGlow);

    for (let i = 0; i < state.shards.length; i++) {
      const sh = state.shards[i];
      if (sh.collected && sh.collectAnim >= 1) continue;
      if (sh.x < worldLeft - 2 || sh.x > worldRight + 2) continue;

      const bob = Math.sin(state.time * 3.6 + sh.phase) * 0.14;
      const scale = sh.collected ? Math.max(0.01, 1 - sh.collectAnim) : 1;
      b.pushOctahedron(
        sh.x,
        sh.y + bob,
        0,
        0.28 * scale,
        1.45,
        state.time * 2.3 + sh.phase,
        accentGlow,
        accent,
        1.25
      );
    }
  }

  private buildGhostCompanion3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const g = sampleGhostAt(state.ghostPlayback, state.time);
    if (!g || g.x < worldLeft - 2 || g.x > worldRight + 2) return;
    const b = this.batch;
    const glow = hexToRgb(p.accentGlow);
    b.pushFrustum(g.x, g.y + 0.3, g.y + 1.24, -0.85, 0.32, 0.14, 6, glow, 0.16, 1.15);
    b.pushOctahedron(g.x + 0.12, g.y + 1.4, -0.85, 0.2, 1.1, state.time * 1.6, glow, glow, 1.25);
  }

  private buildScarf3D(state: RunState, p: WorldPalette): void {
    const scarf = state.scarf;
    if (scarf.length < 2) return;
    const b = this.batch;
    const col = hexToRgb(lerpHex(p.scarfBase, p.scarfFlow, state.overdrive ? 1.0 : state.flow));
    const emissive = state.overdrive ? 1.38 : 0.35 + state.flow * 0.78;

    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i - 1];
      const c = scarf[i];
      const t0 = (i - 1) / scarf.length;
      const t1 = i / scarf.length;
      const widthScale = state.overdrive ? 1.38 : 1.0;
      const h0 = 0.14 * widthScale * (1 - t0 * 0.72);
      const h1 = 0.14 * widthScale * (1 - t1 * 0.72);
      const z0 = Math.sin(state.time * 9.0 - (i - 1) * 0.55) * 0.18 * t0;
      const z1 = Math.sin(state.time * 9.0 - i * 0.55) * 0.18 * t1;

      b.pushQuad(
        a.x, a.y - h0, z0 + 0.05,
        c.x, c.y - h1, z1 + 0.05,
        c.x, c.y + h1, z1 + 0.05,
        a.x, a.y + h0, z0 + 0.05,
        col[0], col[1], col[2], emissive
      );
      b.pushQuad(
        a.x, a.y + h0, z0 + 0.05,
        c.x, c.y + h1, z1 + 0.05,
        c.x, c.y + h1, z1 - 0.14,
        a.x, a.y + h0, z0 - 0.14,
        col[0], col[1], col[2], emissive * 0.92
      );
    }
  }

  private buildHero3D(state: RunState, p: WorldPalette): void {
    const r = state.runner;
    const b = this.batch;
    const bodyC = hexToRgb(p.heroBody);
    const rimC = hexToRgb(lerpHex(p.scarfBase, p.accentGlow, state.overdrive ? 1.0 : state.flow));
    const accentGlow = hexToRgb(p.accentGlow);

    if (r.dashing || state.overdrive) {
      const len = r.dashing ? 2.6 : 1.6;
      b.pushQuad(
        r.x - len, r.y + 0.85, 0,
        r.x + 0.25, r.y + 0.34, 0,
        r.x + 0.25, r.y + 1.36, 0,
        r.x - len, r.y + 0.85, 0,
        accentGlow[0], accentGlow[1], accentGlow[2], r.dashing ? 1.35 : 0.72
      );
    }

    if (r.gliding) {
      b.pushTri(
        r.x + 0.28, r.y + 1.2, 0,
        r.x - 1.05, r.y + 0.94, 1.25,
        r.x - 0.58, r.y + 0.65, 0.12,
        bodyC[0], bodyC[1], bodyC[2], 0
      );
      b.pushTri(
        r.x + 0.28, r.y + 1.2, 0,
        r.x - 0.58, r.y + 0.65, -0.12,
        r.x - 1.05, r.y + 0.94, -1.25,
        bodyC[0], bodyC[1], bodyC[2], 0
      );
      b.pushBox(r.x - 0.75, r.y + 1.0, 0.92, 0.72, 0.06, 0.09, accentGlow, accentGlow, accentGlow, 1.35);
      b.pushBox(r.x - 0.75, r.y + 1.0, -0.92, 0.72, 0.06, 0.09, accentGlow, accentGlow, accentGlow, 1.35);
    }

    if (r.sliding) {
      b.pushFrustum(r.x, r.y + 0.06, r.y + 0.72, 0, 0.42 * r.squashX, 0.18, 6, bodyC, -0.35, 0);
      b.pushOctahedron(r.x + 0.08, r.y + 0.68, 0, 0.21, 1.05, 0.4, bodyC, bodyC, 0);
      return;
    }

    const totalLean = r.leanAngle + r.spinAngle;
    const stride = r.grounded ? Math.sin(r.runPhase) * 0.3 : 0.28;
    b.pushBox(r.x + stride * 0.55, r.y + 0.28, 0.14, 0.14, 0.56, 0.14, bodyC, bodyC, bodyC);
    b.pushBox(r.x - stride * 0.55, r.y + 0.28, -0.14, 0.14, 0.56, 0.14, bodyC, bodyC, bodyC);

    // Sculpted Journey / Alto cloak with glowing embroidered hem
    b.pushFrustum(r.x, r.y + 0.34, r.y + 1.28 * r.squashY, 0, 0.4 * r.squashX, 0.16 * r.squashX, 8, bodyC, totalLean, 0);
    b.pushFrustum(r.x, r.y + 0.32, r.y + 0.42, 0, 0.41 * r.squashX, 0.38 * r.squashX, 8, rimC, totalLean, 0.75 + state.flow * 0.55);

    b.pushFrustum(
      r.x + Math.sin(totalLean) * 0.84,
      r.y + 1.15 * r.squashY,
      r.y + 1.26 * r.squashY,
      0,
      0.22,
      0.19,
      8,
      rimC,
      totalLean,
      0.75 + state.flow * 0.6
    );

    const headX = r.x + Math.sin(totalLean) * 1.05;
    const headY = r.y + 0.34 + Math.cos(totalLean) * 1.1 * r.squashY;
    b.pushOctahedron(headX, headY, 0, 0.23, 1.12, 0.35, bodyC, bodyC, 0);
    b.pushPyramid(headX - 0.12, headY - 0.05, 0, 0.14, 0.34, 0.14, bodyC, bodyC);
  }

  private buildParticles3D(state: RunState): void {
    const b = this.batch;
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;
      const col = hexToRgb(pt.color);

      if (pt.kind === 'wind') {
        const len = pt.size * 1.55 * Math.sin(t * Math.PI);
        if (len > 0.15) {
          b.pushBox(pt.x, pt.y, -2.8, len, 0.045, 0.045, col, col, col, 0.95);
        }
        continue;
      }

      const sz = Math.max(0.05, pt.size * t);
      if (pt.kind === 'ring') {
        const rad = pt.size + (1 - t) * 2.6;
        const segs = 14;
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          b.pushBox(pt.x, pt.y + Math.sin(a) * rad, Math.cos(a) * rad, 0.09, 0.09, 0.09, col, col, col, 1.3);
        }
      } else {
        b.pushOctahedron(
          pt.x,
          pt.y,
          pt.kind === 'petal' || pt.kind === 'ember' ? -1.4 : 0.18,
          sz,
          1.2,
          state.time * 4 + i,
          col,
          col,
          pt.kind === 'dust' ? 0.68 : 1.2
        );
      }
    }
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.skyProg);
    gl.deleteProgram(this.shadowProg);
    gl.deleteProgram(this.sceneProg);
    gl.deleteProgram(this.bloomExtractProg);
    gl.deleteProgram(this.bloomBlurProg);
    gl.deleteProgram(this.compositeProg);
    gl.deleteVertexArray(this.quadVao);
    gl.deleteVertexArray(this.sceneVao);
    gl.deleteBuffer(this.vbo);
    gl.deleteFramebuffer(this.shadowFbo);
    gl.deleteTexture(this.shadowTex);
    gl.deleteFramebuffer(this.hdrFbo);
    gl.deleteTexture(this.hdrColorTex);
    gl.deleteRenderbuffer(this.hdrDepthRb);
    gl.deleteFramebuffer(this.bloomFboA);
    gl.deleteTexture(this.bloomTexA);
    gl.deleteFramebuffer(this.bloomFboB);
    gl.deleteTexture(this.bloomTexB);
  }
}
