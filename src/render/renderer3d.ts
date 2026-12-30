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

const SKY_VS = `#version 300 es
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
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 col = y < 0.48
    ? mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.48, y))
    : mix(uSkyMid, uSkyTop, smoothstep(0.48, 1.0, y));

  // Twinkling starfield & gossamer aurora
  if (uStarAlpha > 0.02 && y > 0.42) {
    vec2 grid = floor(vec2(vUv.x * 78.0, vUv.y * 44.0));
    float h = hash21(grid);
    if (h > 0.968) {
      vec2 f = fract(vec2(vUv.x * 78.0, vUv.y * 44.0)) - 0.5;
      float d = length(f);
      float tw = 0.55 + 0.45 * sin(uTime * (1.6 + fract(h * 19.0) * 2.0) + h * 40.0);
      float star = smoothstep(0.24, 0.02, d) * tw * uStarAlpha * smoothstep(0.42, 0.65, y);
      col += vec3(1.0, 0.98, 0.93) * star * 0.85;
    }
    if (uStarAlpha > 0.45) {
      float wave1 = 0.72 + 0.045 * sin(vUv.x * 4.8 + uTime * 0.35) + 0.02 * cos(vUv.x * 10.5 - uTime * 0.22);
      float wave2 = 0.64 + 0.038 * cos(vUv.x * 6.2 - uTime * 0.28);
      float band1 = exp(-pow((y - wave1) * 11.0, 2.0)) * uStarAlpha * 0.24;
      float band2 = exp(-pow((y - wave2) * 13.0, 2.0)) * uStarAlpha * 0.14;
      col += vec3(0.46, 0.94, 0.88) * band1 + vec3(0.76, 0.56, 0.96) * band2;
    }
  }

  // Minimalist Celestial Sun / Moon Disc + Volumetric Diagonal Sunbeams
  vec2 sunUv = vec2(0.74, 0.74);
  vec2 diff = (vUv - sunUv) * vec2(uAspect, 1.0);
  float dist = length(diff);
  float sunR = 0.068;

  // Feathered diagonal atmospheric god-rays drifting quietly from the celestial disc
  float diag = (vUv.x - sunUv.x) * uAspect * 0.78 - (vUv.y - sunUv.y) * 0.92;
  float beam1 = pow(max(0.0, 0.5 + 0.5 * sin(diag * 11.0 + uTime * 0.2)), 3.0);
  float beam2 = pow(max(0.0, 0.5 + 0.5 * cos(diag * 6.5 - uTime * 0.14 + 1.2)), 2.5);
  float rayMask = exp(-dist * 1.15) * smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
  col += uCelestialGlow * (beam1 * 0.12 + beam2 * 0.09) * rayMask;

  float halo = exp(-dist * 5.2) * 0.38;
  float ring = smoothstep(0.004, 0.0, abs(dist - sunR * 1.65)) * 0.15;
  float disc = smoothstep(sunR + 0.004, sunR - 0.003, dist);

  col += uCelestialGlow * halo;
  col = mix(col, uCelestial, clamp(disc + ring, 0.0, 1.0));
  col = mix(col, uCelestialGlow, uLightPulse * 0.14);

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

  // Monument Valley crisp architectural plane shading
  float hemi = n.y * 0.5 + 0.5;
  vec3 skyFill = mix(uSkyTop * 0.52, uSkyHorizon * 0.92, hemi);
  vec3 sunKey = vec3(1.08, 1.03, 0.96) * (ndl * (0.38 + 0.62 * shadow));

  // Gentle Fresnel rim on sloped crests & hero
  vec3 viewDir = normalize(uCamPos - vWorldPos);
  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0) * 0.14 * max(n.y, 0.0);

  // Journey-inspired micro-sand/marble sparkle along sunlit walkable crests
  float sparkle = 0.0;
  if (n.y > 0.72 && vWorldPos.z > -2.5 && vEmissive < 0.1) {
    vec2 cell = floor(vWorldPos.xz * 4.5);
    float h = hash21(cell);
    float twinkle = 0.5 + 0.5 * sin(uTime * 3.5 + h * 50.0 + vWorldPos.x * 1.2);
    sparkle = step(0.955, h) * twinkle * shadow * 0.22;
  }

  vec3 lit = vColor * (skyFill * 0.66 + sunKey * 0.68) + uSkyHorizon * (rim + sparkle);
  vec3 surface = mix(lit, vColor * 1.18, clamp(vEmissive, 0.0, 1.0));

  // Atmospheric depth mist into background Z (keeps playable plane z=0 razor-sharp!)
  float depthZ = max(0.0, -vWorldPos.z - 2.6);
  float mistFactor = 1.0 - exp(-depthZ * 0.044);
  float lowMist = smoothstep(uCamPos.y - 9.0, uCamPos.y - 24.0, vWorldPos.y) * 0.55;
  float totalMist = clamp(max(mistFactor, lowMist), 0.0, 0.92);

  vec3 finalCol = mix(surface, uMistColor, totalMist);
  finalCol = mix(finalCol, uSkyHorizon, uLightPulse * 0.12);

  finalCol = clamp(finalCol, 0.0, 1.0);
  fragColor = vec4(finalCol, 1.0);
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

  private skyProg: WebGLProgram;
  private shadowProg: WebGLProgram;
  private sceneProg: WebGLProgram;

  private skyVao: WebGLVertexArrayObject;
  private sceneVao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;

  private shadowFbo: WebGLFramebuffer;
  private shadowTex: WebGLTexture;

  private batch = new GeometryBatch();

  private skyLocs: Record<string, WebGLUniformLocation | null>;
  private shadowLightVpLoc: WebGLUniformLocation | null;
  private sceneLocs: Record<string, WebGLUniformLocation | null>;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is unavailable');
    }
    this.gl = gl;

    this.skyProg = linkProgram(gl, SKY_VS, SKY_FS);
    this.shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS);
    this.sceneProg = linkProgram(gl, SCENE_VS, SCENE_FS);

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
      uTime: gl.getUniformLocation(this.sceneProg, 'uTime'),
      uLightPulse: gl.getUniformLocation(this.sceneProg, 'uLightPulse'),
      uShadowMap: gl.getUniformLocation(this.sceneProg, 'uShadowMap'),
    };

    const skyVao = gl.createVertexArray();
    const sceneVao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!skyVao || !sceneVao || !vbo) {
      throw new Error('Failed to create WebGL2 buffers');
    }
    this.skyVao = skyVao;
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

    const shadowTex = gl.createTexture();
    const shadowFbo = gl.createFramebuffer();
    if (!shadowTex || !shadowFbo) {
      throw new Error('Failed to create shadow map resources');
    }
    this.shadowTex = shadowTex;
    this.shadowFbo = shadowFbo;

    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      SHADOW_SIZE,
      SHADOW_SIZE,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
    );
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

    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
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
    const proj = mat4Perspective(FOV_RAD, aspect, 1.0, 160.0);
    const view = mat4LookAt(eye, target, [0, 1, 0]);
    const viewProj = mat4Multiply(proj, view);

    const halfW = cam.viewHeight * 0.5 * aspect;
    const worldLeft = cam.x - halfW - 6;
    const worldRight = cam.x + halfW + 6;

    this.batch.reset();
    this.buildBackgroundMonuments(state, palette, worldLeft, worldRight);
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

    // --- Pass 1: Shadow Depth Map ---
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

    // --- Pass 2: Main Viewport Sky + Diorama Scene ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const skyTop = hexToRgb(palette.skyTop);
    const skyMid = hexToRgb(palette.skyMid);
    const skyHorizon = hexToRgb(palette.skyHorizon);
    const celestial = hexToRgb(palette.celestial);
    const celestialGlow = hexToRgb(palette.celestialGlow);
    const mistColor = hexToRgb(palette.mist);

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
    gl.bindVertexArray(this.skyVao);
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
    gl.uniform1f(this.sceneLocs.uTime, state.time);
    gl.uniform1f(this.sceneLocs.uLightPulse, state.lightPulse);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(this.sceneLocs.uShadowMap, 0);

    gl.bindVertexArray(this.sceneVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.batch.vertexCount);
    gl.bindVertexArray(null);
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
    const shadeC = hexToRgb(p.archShade);
    const accentGlow = hexToRgb(p.accentGlow);
    const baseFloor = state.camera.y - 34;

    const layers = [
      { z: -26, col: farC, amp: 5.2, base: state.camera.y - 2.0, freq: 0.045, step: 4.5 },
      { z: -13, col: midC, amp: 3.4, base: state.camera.y - 4.4, freq: 0.075, step: 3.2 },
    ];

    for (const L of layers) {
      const xStart = Math.floor((worldLeft - 24) / L.step) * L.step;
      const xEnd = worldRight + 24;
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

    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.x < worldLeft - 24 || lm.x > worldRight + 24) continue;
      const z = lm.layer === 'far' ? -19.5 : -9.8;
      const topC = lm.layer === 'far' ? farC : midC;
      const s = lm.scale;
      const y = lm.y - 2.0;

      if (lm.kind === 'spire' || lm.kind === 'obelisk' || lm.kind === 'monolithPair') {
        const count = lm.kind === 'monolithPair' ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const ox = lm.x + k * 2.8 * s;
          const h = (k === 0 ? 10.2 : 7.6) * s;
          b.pushBox(ox, y + h * 0.5 - 3, z, 1.35 * s, h + 6, 1.35 * s, topC, topC, shadeC);
          b.pushPyramid(ox, y + h, z, 0.72 * s, 1.6 * s, 0.72 * s, topC, shadeC);
        }
      } else if (lm.kind === 'ruinArch' || lm.kind === 'aqueduct') {
        const bays = lm.kind === 'aqueduct' ? 3 : 1;
        const bayW = 3.6 * s;
        const deckY = y + 6.4 * s;
        b.pushBox(
          lm.x + ((bays - 1) * bayW) * 0.5,
          deckY,
          z,
          bays * bayW + 1.4 * s,
          1.1 * s,
          1.8 * s,
          topC,
          topC,
          shadeC
        );
        for (let k = 0; k <= bays; k++) {
          const px = lm.x - bayW * 0.5 + k * bayW;
          b.pushBox(px, deckY - 6.5 * s, z, 0.9 * s, 12.5 * s, 1.5 * s, topC, topC, shadeC);
        }
      } else if (lm.kind === 'ring' || lm.kind === 'astrolabe') {
        // Monument Valley rotating celestial astrolabe rings
        const segs = 16;
        const R = 3.4 * s;
        const cy = y + 6.2 * s;
        const rot1 = state.time * 0.35;
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2 + rot1;
          const rx = lm.x + Math.cos(a) * R;
          const ry = cy + Math.sin(a) * R;
          b.pushBox(rx, ry, z, 0.42 * s, 0.42 * s, 0.52 * s, topC, topC, shadeC);
        }
        if (lm.kind === 'astrolabe') {
          const R2 = 2.15 * s;
          const rot2 = -state.time * 0.65;
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2 + rot2;
            const rx = lm.x + Math.cos(a) * R2;
            const ry = cy + Math.sin(a) * R2 * 0.65;
            const rz = z + Math.sin(a) * R2 * 0.65;
            b.pushBox(rx, ry, rz, 0.26 * s, 0.26 * s, 0.26 * s, accentGlow, topC, shadeC, 0.45);
          }
          b.pushOctahedron(lm.x, cy, z, 0.52 * s, 1.4, state.time * 1.1, accentGlow, topC, 0.85);
        }
      }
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
      // Origami twin-wing gliding silhouette in 3D space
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

        const midY0 = prevY - 4.2;
        const midY1 = curY - 4.2;
        b.pushQuad(
          prevX, midY0, zFront + 0.08,
          curX, midY1, zFront + 0.08,
          curX, bevelY1, zFront + 0.08,
          prevX, bevelY0, zFront + 0.08,
          mainC[0], mainC[1], mainC[2], 0
        );
        b.pushQuad(
          prevX, skirtBottom, zFront + 0.08,
          curX, skirtBottom, zFront + 0.08,
          curX, midY1, zFront + 0.08,
          prevX, midY0, zFront + 0.08,
          deepC[0], deepC[1], deepC[2], 0
        );

        prevX = curX;
        prevY = curY;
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
      if (s.x + s.width < worldLeft - 4 || s.x > worldRight + 4) continue;

      const cx = s.x + s.width * 0.5;

      if (s.kind === 'updraft') {
        // Ascending luminous 3D wind filaments rising smoothly out of the chasm
        for (let k = 0; k < 6; k++) {
          const phase = (state.time * 1.45 + k * 0.19) % 1;
          const fx = s.x + s.width * (0.12 + k * 0.15) + Math.sin(state.time * 3.0 + k) * 0.25;
          const fy = s.y + phase * s.height;
          const fz = Math.cos(state.time * 2.5 + k * 1.4) * 0.9;
          const h = 1.65 * Math.sin(phase * Math.PI);
          if (h > 0.15) {
            b.pushBox(fx, fy, fz, 0.09, h, 0.09, accentGlow, accentGlow, accent, 0.92);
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
        b.pushBox(cx, s.y + s.height - 0.14, 0, s.width + 0.35, 0.28, 3.3, archTop, archTop, archFace);
        b.pushBox(cx, s.y + s.height * 0.38, 0, s.width, s.height * 0.72, 2.8, archTop, archFace, archShade);

        const colH = Math.max(4, s.y - colBottom);
        const colCy = s.y - colH * 0.5;
        b.pushBox(s.x + 1.1, colCy, 0, 0.75, colH, 1.8, archTop, archFace, archShade);
        b.pushBox(s.x + s.width - 1.1, colCy, 0, 0.75, colH, 1.8, archTop, archFace, archShade);
        if (s.width > 11) {
          b.pushBox(cx, colCy, 0, 0.75, colH, 1.8, archTop, archFace, archShade);
        }
        continue;
      }

      if (s.kind === 'arch') {
        const clearance = s.clearance ?? 1.18;
        const lintelBot = s.y + clearance;
        const lintelH = s.height - clearance;
        b.pushBox(cx, lintelBot + lintelH - 0.12, 0, s.width + 0.3, 0.24, 3.4, archTop, archTop, archFace);
        b.pushBox(cx, lintelBot + lintelH * 0.44, 0, s.width, lintelH * 0.88, 2.9, archTop, archFace, archShade);

        const pH = clearance + 0.6;
        const pCy = s.y + clearance * 0.5 - 0.25;
        b.pushBox(s.x + 0.4, pCy, -1.25, 0.65, pH, 0.65, archTop, archFace, archShade);
        b.pushBox(s.x + s.width - 0.4, pCy, -1.25, 0.65, pH, 0.65, archTop, archFace, archShade);
        b.pushBox(s.x + 0.4, pCy, 1.25, 0.55, pH, 0.55, archTop, archFace, archShade);
        b.pushBox(s.x + s.width - 0.4, pCy, 1.25, 0.55, pH, 0.55, archTop, archFace, archShade);
        continue;
      }

      if (s.kind === 'ribbon') {
        const endY = s.endY ?? s.y;
        const postH0 = Math.max(4, s.y - colBottom);
        const postH1 = Math.max(4, endY - colBottom);
        b.pushBox(s.x, s.y - postH0 * 0.5, 0, 0.32, postH0, 0.32, archTop, archFace, archShade);
        b.pushBox(s.x + s.width, endY - postH1 * 0.5, 0, 0.32, postH1, 0.32, archTop, archFace, archShade);
        b.pushOctahedron(s.x, s.y + 0.32, 0, 0.28, 1.3, state.time * 1.5, accentGlow, accent, 0.85);
        b.pushOctahedron(s.x + s.width, endY + 0.32, 0, 0.28, 1.3, -state.time * 1.5, accentGlow, accent, 0.85);

        const segs = 18;
        for (let k = 0; k < segs; k++) {
          const xA = s.x + (s.width * k) / segs;
          const xB = s.x + (s.width * (k + 1)) / segs;
          const yA = sampleRibbonY(s.x, s.y, s.width, endY, xA).y;
          const yB = sampleRibbonY(s.x, s.y, s.width, endY, xB).y;
          b.pushQuad(
            xA, yA + 0.06, 0.26,
            xB, yB + 0.06, 0.26,
            xB, yB + 0.06, -0.26,
            xA, yA + 0.06, -0.26,
            accentGlow[0], accentGlow[1], accentGlow[2], 0.92
          );
          b.pushQuad(
            xA, yA - 0.08, 0.26,
            xB, yB - 0.08, 0.26,
            xB, yB + 0.06, 0.26,
            xA, yA + 0.06, 0.26,
            accent[0], accent[1], accent[2], 0.82
          );
        }
        continue;
      }

      if (s.kind === 'monolith') {
        const bodyH = s.height * 0.88;
        b.pushBox(cx, s.y + bodyH * 0.5 - 0.3, 0, s.width, bodyH + 0.6, 2.3, archTop, archFace, archShade);
        b.pushPyramid(cx, s.y + bodyH, 0, s.width * 0.5, s.height * 0.22, 1.15, archTop, archShade);
        const glowCol = s.triggered ? accentGlow : accent;
        b.pushBox(s.x - 0.06, s.y + bodyH * 0.52, 0, 0.14, bodyH * 0.76, 0.65, glowCol, glowCol, glowCol, 0.88);
        continue;
      }

      if (s.kind === 'gate') {
        const cy = s.y + s.height * 0.5;
        const ry = s.height * 0.52;
        const rz = 1.65;
        const thick = 0.18;
        const col = s.triggered ? accentGlow : accent;
        const emissive = s.triggered ? 0.5 : 0.95;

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
            const px = a[0] + (c[0] - a[0]) * t;
            const py = a[1] + (c[1] - a[1]) * t;
            const pz = a[2] + (c[2] - a[2]) * t;
            b.pushBox(px, py, pz, thick * 1.4, thick * 2.2, thick * 2.2, accentGlow, col, col, emissive);
          }
        }
        b.pushOctahedron(cx, cy + ry + 0.35, 0, 0.22, 1.35, state.time * 2.4, accentGlow, accent, 0.95);
        continue;
      }

      if (s.kind === 'barrier') {
        if (s.shattered) continue;
        b.pushPyramid(cx, s.y, 0, s.width * 0.58, s.height, 0.95, accentGlow, accent, 0.72);
        b.pushPyramid(cx - 0.22, s.y, 0.48, s.width * 0.32, s.height * 0.62, 0.48, accentGlow, accent, 0.65);
        b.pushPyramid(cx + 0.22, s.y, -0.45, s.width * 0.32, s.height * 0.58, 0.48, accentGlow, accent, 0.65);
        continue;
      }

      if (s.kind === 'hazard') {
        b.pushPyramid(cx, s.y - 0.05, 0, s.width * 0.28, s.height, 0.68, hazardGlow, hazard, 0.16);
        b.pushPyramid(cx - s.width * 0.26, s.y - 0.05, 0.55, s.width * 0.22, s.height * 0.74, 0.52, hazardGlow, hazard, 0.14);
        b.pushPyramid(cx + s.width * 0.26, s.y - 0.05, -0.48, s.width * 0.22, s.height * 0.72, 0.52, hazardGlow, hazard, 0.14);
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
      0.62,
      1.45,
      state.time * 1.4,
      accentGlow,
      accent,
      0.98
    );
    b.pushBox(gx, gy + 14, -1.6, 0.28, 28, 0.28, accentGlow, accentGlow, accentGlow, 0.85);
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
        0.27 * scale,
        1.42,
        state.time * 2.3 + sh.phase,
        accentGlow,
        accent,
        0.86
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
    // Serene floating holographic echo gliding slightly behind z = -0.85
    b.pushFrustum(g.x, g.y + 0.3, g.y + 1.24, -0.85, 0.32, 0.14, 6, glow, 0.16, 0.85);
    b.pushOctahedron(g.x + 0.12, g.y + 1.4, -0.85, 0.2, 1.1, state.time * 1.6, glow, glow, 0.92);
  }

  private buildScarf3D(state: RunState, p: WorldPalette): void {
    const scarf = state.scarf;
    if (scarf.length < 2) return;
    const b = this.batch;
    const col = hexToRgb(lerpHex(p.scarfBase, p.scarfFlow, state.flow));
    const emissive = 0.25 + state.flow * 0.58;

    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i - 1];
      const c = scarf[i];
      const t0 = (i - 1) / scarf.length;
      const t1 = i / scarf.length;
      const h0 = 0.13 * (1 - t0 * 0.72);
      const h1 = 0.13 * (1 - t1 * 0.72);
      const z0 = Math.sin(state.time * 9.0 - (i - 1) * 0.55) * 0.16 * t0;
      const z1 = Math.sin(state.time * 9.0 - i * 0.55) * 0.16 * t1;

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
        c.x, c.y + h1, z1 - 0.12,
        a.x, a.y + h0, z0 - 0.12,
        col[0], col[1], col[2], emissive * 0.9
      );
    }
  }

  private buildHero3D(state: RunState, p: WorldPalette): void {
    const r = state.runner;
    const b = this.batch;
    const bodyC = hexToRgb(p.heroBody);
    const rimC = hexToRgb(lerpHex(p.scarfBase, p.accentGlow, state.flow));
    const accentGlow = hexToRgb(p.accentGlow);

    if (r.dashing) {
      b.pushQuad(
        r.x - 2.3, r.y + 0.82, 0,
        r.x + 0.2, r.y + 0.32, 0,
        r.x + 0.2, r.y + 1.32, 0,
        r.x - 2.3, r.y + 0.82, 0,
        accentGlow[0], accentGlow[1], accentGlow[2], 0.92
      );
    }

    // Unfurled 3D Wingsuit Cloak Sails when Cloak-Gliding!
    if (r.gliding) {
      b.pushTri(
        r.x + 0.25, r.y + 1.18, 0,
        r.x - 0.95, r.y + 0.92, 1.15,
        r.x - 0.55, r.y + 0.65, 0.12,
        bodyC[0], bodyC[1], bodyC[2], 0
      );
      b.pushTri(
        r.x + 0.25, r.y + 1.18, 0,
        r.x - 0.55, r.y + 0.65, -0.12,
        r.x - 0.95, r.y + 0.92, -1.15,
        bodyC[0], bodyC[1], bodyC[2], 0
      );
      // Glowing wingtip strips
      b.pushBox(r.x - 0.72, r.y + 0.98, 0.85, 0.65, 0.05, 0.08, accentGlow, accentGlow, accentGlow, 0.9);
      b.pushBox(r.x - 0.72, r.y + 0.98, -0.85, 0.65, 0.05, 0.08, accentGlow, accentGlow, accentGlow, 0.9);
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

    b.pushFrustum(
      r.x,
      r.y + 0.34,
      r.y + 1.28 * r.squashY,
      0,
      0.38 * r.squashX,
      0.16 * r.squashX,
      8,
      bodyC,
      totalLean,
      0
    );

    b.pushFrustum(
      r.x + Math.sin(totalLean) * 0.84,
      r.y + 1.15 * r.squashY,
      r.y + 1.26 * r.squashY,
      0,
      0.21,
      0.19,
      8,
      rimC,
      totalLean,
      0.45 + state.flow * 0.45
    );

    const headX = r.x + Math.sin(totalLean) * 1.05;
    const headY = r.y + 0.34 + Math.cos(totalLean) * 1.1 * r.squashY;
    b.pushOctahedron(headX, headY, 0, 0.23, 1.12, 0.35, bodyC, bodyC, 0);
    b.pushPyramid(headX - 0.12, headY - 0.05, 0, 0.14, 0.32, 0.14, bodyC, bodyC);
  }

  private buildParticles3D(state: RunState): void {
    const b = this.batch;
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;
      const col = hexToRgb(pt.color);

      if (pt.kind === 'wind') {
        const len = pt.size * 1.4 * Math.sin(t * Math.PI);
        if (len > 0.15) {
          b.pushBox(pt.x, pt.y, -2.8, len, 0.04, 0.04, col, col, col, 0.72);
        }
        continue;
      }

      const sz = Math.max(0.05, pt.size * t);
      if (pt.kind === 'ring') {
        const rad = pt.size + (1 - t) * 2.4;
        const segs = 12;
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          b.pushBox(
            pt.x,
            pt.y + Math.sin(a) * rad,
            Math.cos(a) * rad,
            0.08,
            0.08,
            0.08,
            col,
            col,
            col,
            0.9
          );
        }
      } else {
        b.pushOctahedron(
          pt.x,
          pt.y,
          0.18,
          sz,
          1.2,
          state.time * 4 + i,
          col,
          col,
          pt.kind === 'dust' ? 0.64 : 0.88
        );
      }
    }
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.skyProg);
    gl.deleteProgram(this.shadowProg);
    gl.deleteProgram(this.sceneProg);
    gl.deleteVertexArray(this.skyVao);
    gl.deleteVertexArray(this.sceneVao);
    gl.deleteBuffer(this.vbo);
    gl.deleteFramebuffer(this.shadowFbo);
    gl.deleteTexture(this.shadowTex);
  }
}
