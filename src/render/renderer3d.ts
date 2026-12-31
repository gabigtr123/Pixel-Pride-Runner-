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
uniform float uCamX;
uniform float uLightPulse;
uniform float uOverdrive;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.48;
  }
  return v;
}

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  // Rich atmospheric 3-stop sky with deep zenith richness
  vec3 col = y < 0.48
    ? mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.48, y))
    : mix(uSkyMid, uSkyTop, smoothstep(0.48, 1.0, y));

  vec2 sunUv = vec2(0.74, 0.74);
  vec2 diff = (vUv - sunUv) * vec2(uAspect, 1.0);
  float dist = length(diff);
  float sunR = 0.068;

  // Starfield, Mythic Ringed Planet & Dual-Curtain Aurora in Twilight Observatory
  if (uStarAlpha > 0.02 && y > 0.32) {
    vec2 grid = floor(vec2(vUv.x * 92.0, vUv.y * 54.0));
    float h = hash21(grid);
    if (h > 0.960) {
      vec2 f = fract(vec2(vUv.x * 92.0, vUv.y * 54.0)) - 0.5;
      float d = length(f);
      float tw = 0.52 + 0.48 * sin(uTime * (1.8 + fract(h * 19.0) * 2.5) + h * 40.0);
      float star = smoothstep(0.24, 0.015, d) * tw * uStarAlpha * smoothstep(0.32, 0.58, y);
      col += mix(vec3(1.0, 0.96, 0.88), vec3(0.75, 0.95, 1.0), fract(h * 7.0)) * star * 1.3;
    }

    if (uStarAlpha > 0.45) {
      // Nebula cloud wisps
      float neb = fbm(vec2(vUv.x * 3.2 + uTime * 0.012, vUv.y * 3.0));
      col += mix(vec3(0.28, 0.12, 0.48), vec3(0.14, 0.48, 0.58), neb) * smoothstep(0.46, 0.78, neb) * uStarAlpha * 0.35;

      // Colossal Mythic Ringed Planet hovering in upper-left sky!
      vec2 pCenter = vec2(0.24, 0.74);
      vec2 pd = (vUv - pCenter) * vec2(uAspect, 1.0);
      float pr = 0.115;
      float pDist = length(pd);
      // Tilted planetary ring
      float tilt = -0.32;
      vec2 rp = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * pd;
      float ringD = length(vec2(rp.x * 0.52, rp.y * 2.65));
      float ringBand = smoothstep(0.145, 0.128, ringD) * smoothstep(0.088, 0.102, ringD);
      float ringFront = step(0.0, -rp.y);

      if (ringBand > 0.01 && (pDist > pr || ringFront > 0.5)) {
        col = mix(col, vec3(0.86, 0.78, 0.96), ringBand * 0.42 * uStarAlpha);
      }
      if (pDist < pr) {
        float nz = sqrt(max(0.0, pr * pr - pDist * pDist)) / pr;
        vec3 pNorm = normalize(vec3(pd / pr, nz));
        float pLit = smoothstep(-0.15, 0.85, dot(pNorm, normalize(vec3(0.68, 0.35, 0.62))));
        float bands = 0.85 + 0.15 * sin(rp.y * 45.0 + fbm(pd * 12.0) * 3.0);
        vec3 planetCol = mix(uSkyTop * 0.65, vec3(0.76, 0.56, 0.86) * bands, pLit);
        float pRim = pow(1.0 - nz, 3.0) * pLit;
        planetCol += vec3(0.55, 0.96, 0.95) * pRim * 0.75;
        col = mix(col, planetCol, smoothstep(pr, pr - 0.004, pDist) * uStarAlpha * 0.92);
      }

      // Vivid dual-curtain emerald-cyan & violet aurora ribbons
      float wave1 = 0.70 + 0.055 * sin(vUv.x * 4.2 + uTime * 0.38) + 0.024 * cos(vUv.x * 9.5 - uTime * 0.22);
      float wave2 = 0.59 + 0.045 * cos(vUv.x * 5.6 - uTime * 0.28);
      float band1 = exp(-pow((y - wave1) * 7.8, 2.0)) * uStarAlpha * 0.52;
      float band2 = exp(-pow((y - wave2) * 9.5, 2.0)) * uStarAlpha * 0.32;
      col += vec3(0.32, 1.0, 0.92) * band1 + vec3(0.86, 0.44, 1.0) * band2;
    }
  }

  // Volumetric Multi-Octave Backlit Painterly Clouds (soft luminous edges, zero dark halo!)
  float cloudScroll = uCamX * 0.0038 + uTime * 0.014;
  vec2 cUv = vec2(vUv.x * uAspect * 1.45 + cloudScroll, vUv.y * 2.4);
  float cShape = fbm(cUv);
  float cDetail = fbm(cUv * 2.3 + vec2(3.1, -1.4));
  float cloudBand = smoothstep(0.30, 0.56, y) * (1.0 - smoothstep(0.76, 0.95, y));
  float sunClear = smoothstep(0.08, 0.24, dist);
  float cloudMask = smoothstep(0.50, 0.76, cShape * 0.78 + cDetail * 0.22) * cloudBand * sunClear;
  if (cloudMask > 0.01) {
    float cSun = fbm(cUv + normalize(sunUv - vUv) * 0.14);
    float edgeLight = clamp((cShape - cSun) * 2.8 + 0.52, 0.0, 1.0);
    float sunProx = exp(-dist * 1.8);
    vec3 cloudShadow = mix(uSkyMid, uSkyHorizon, 0.48);
    vec3 cloudLit = mix(uSkyHorizon * 1.08, uCelestialGlow * 1.18, 0.42 + sunProx * 0.52);
    vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.2, 0.85, edgeLight));
    col = mix(col, cloudCol, cloudMask * (0.48 - uStarAlpha * 0.24));
  }

  // Radial Crepuscular God-Rays fanning cinematically from the Celestial Sun/Moon!
  float angle = atan(diff.y, diff.x);
  float rays =
    0.55 * pow(max(0.0, 0.5 + 0.5 * sin(angle * 9.0 + uTime * 0.18)), 3.0) +
    0.45 * pow(max(0.0, 0.5 + 0.5 * cos(angle * 5.0 - uTime * 0.12 + 0.7)), 2.5);
  float rayFade = exp(-dist * 1.25) * smoothstep(0.04, 0.25, dist);
  col += uCelestialGlow * rays * rayFade * (0.28 + uOverdrive * 0.10);

  // Luminous Celestial Disc + Atmospheric Corona + Astrolabe Rings
  float halo = exp(-dist * 4.2) * 0.56;
  float ring1 = smoothstep(0.004, 0.0, abs(dist - sunR * 1.68)) * 0.20;
  float ring2 = smoothstep(0.003, 0.0, abs(dist - sunR * 2.38)) * 0.09;
  float disc = smoothstep(sunR + 0.004, sunR - 0.003, dist);

  col += uCelestialGlow * halo;
  col = mix(col, uCelestial * 1.42, clamp(disc, 0.0, 1.0));
  col += uCelestial * (ring1 + ring2);
  col += uCelestialGlow * (uLightPulse * 0.18 + uOverdrive * 0.06);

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
uniform vec3 uSkyMid;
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

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.1 + vec2(4.1, 2.7);
    a *= 0.48;
  }
  return v;
}

float computeShadow(vec4 lightPos, vec3 n) {
  vec3 proj = lightPos.xyz / lightPos.w * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.99) {
    return 1.0;
  }
  float bias = max(0.0026, 0.0052 * (1.0 - max(dot(n, uSunDir), 0.0)));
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
  vec3 viewDir = normalize(uCamPos - vWorldPos);

  // --- REAL FRESNEL PROCEDURAL ANIMATED WATER (vEmissive < -0.5) ---
  if (vEmissive < -0.5) {
    vec2 wp = vWorldPos.xz;
    float w1 = fbm2(vec2(wp.x * 0.30 - uTime * 0.42, wp.y * 1.05 + uTime * 0.22));
    float w2 = fbm2(vec2(wp.x * 0.72 + uTime * 0.32, wp.y * 2.0 - uTime * 0.34));
    vec3 wn = normalize(vec3((w1 - 0.5) * 0.26, 1.0, (w2 - 0.5) * 0.38));

    float fresnel = pow(1.0 - max(dot(wn, viewDir), 0.0), 3.0);
    vec3 deepSea = mix(uSkyTop * 0.52, uSkyMid * 0.74, 0.45 + 0.3 * w1);
    vec3 skyRefl = mix(uSkyMid, uSkyHorizon * 1.06, 0.55 + 0.35 * w2);
    vec3 waterCol = mix(deepSea, skyRefl, clamp(0.28 + fresnel * 0.76, 0.0, 1.0));

    // Crisp sun/moon GGX specular glitter trail across water ripples
    vec3 halfVec = normalize(uSunDir + viewDir);
    float spec = pow(max(dot(wn, halfVec), 0.0), 40.0);
    float sunAlign = exp(-pow((vWorldPos.x - (uCamPos.x + 6.5)) * 0.095, 2.0));
    waterCol += uHeroLightColor * (spec * 1.35 + sunAlign * w2 * 0.38);

    // Subtle shoreline foam shimmer near cliffs
    float shoreFoam = smoothstep(-3.6, -2.1, vWorldPos.z) * (1.0 - smoothstep(-1.8, 1.2, vWorldPos.z)) * smoothstep(0.45, 0.76, w2);
    waterCol = mix(waterCol, uSkyHorizon * 1.14, shoreFoam * 0.36);

    float farFade = smoothstep(-14.0, -26.0, vWorldPos.z);
    vec3 finalWater = mix(waterCol, uMistColor, clamp(farFade * 0.88 + 0.08, 0.0, 0.94));
    fragColor = vec4(max(finalWater, 0.0), 1.0);
    return;
  }

  // --- PROCEDURAL PAINTERLY STONE, MARBLE, SAND & GEOLOGICAL MOUNTAIN DETAIL ---
  float matDetail = 1.0;
  float specPower = 0.0;
  if (vEmissive < 0.12) {
    if (vWorldPos.z < -11.8) {
      // Distant parallax mountains: smooth painterly geological strata (NEVER masonry bricks!)
      float ridgeNoise = fbm2(vWorldPos.xy * 0.14);
      float strata = 0.94 + 0.08 * sin(vWorldPos.y * 0.32 + ridgeNoise * 3.5);
      matDetail = strata * (0.94 + 0.10 * ridgeNoise);
    } else if (n.y > 0.65) {
      // Top walkable crests: wind-swept sand ripples & veined stone grain + sunlight sheen!
      float ripple = sin(vWorldPos.x * 2.6 + fbm2(vWorldPos.xz * 0.9) * 3.8);
      float grain = fbm2(vWorldPos.xz * 2.4);
      matDetail = 0.91 + 0.09 * ripple + 0.07 * (grain - 0.5);
      n = normalize(n + vec3(ripple * 0.08, 0.0, (grain - 0.5) * 0.08));
      specPower = 0.24;
    } else {
      // Foreground architecture & cliffs: carved ashlar stone courses + weathered fBM patina!
      vec2 wallUv = abs(n.z) > 0.5 ? vWorldPos.xy : vWorldPos.zy;
      float stoneNoise = fbm2(wallUv * 0.75);
      float row = floor(wallUv.y * 0.85);
      float courseY = fract(wallUv.y * 0.85);
      float courseX = fract(wallUv.x * 0.45 + mod(row, 2.0) * 0.5);
      float mortar = smoothstep(0.03, 0.08, courseY) * smoothstep(0.02, 0.06, courseX);
      float blockShade = 0.93 + 0.12 * hash21(vec2(floor(wallUv.x * 0.45 + mod(row, 2.0) * 0.5), row));
      matDetail = (0.88 + 0.20 * stoneNoise) * mix(0.84, 1.0, mortar) * blockShade;
      if (vWorldPos.z > 1.8) {
        float strata = 0.91 + 0.12 * sin(vWorldPos.y * 1.45 + stoneNoise * 2.5);
        matDetail *= strata;
      }
      specPower = 0.08;
    }
  }

  float ndl = max(dot(n, uSunDir), 0.0);
  float shadow = computeShadow(vLightPos, n);

  // Rich split-tone warm key + cool atmospheric sky hemisphere fill (soft indirect bounce under arches)
  float hemi = n.y * 0.5 + 0.5;
  vec3 skyFill = mix(uSkyMid * 0.58, uSkyHorizon * 0.92, hemi);
  vec3 sunKey = vec3(1.14, 1.05, 0.94) * (ndl * (0.30 + 0.70 * shadow));

  // Specular sunlight kiss on walkable stone/sand crests
  vec3 halfV = normalize(uSunDir + viewDir);
  float spec = pow(max(dot(n, halfV), 0.0), 22.0) * specPower * shadow;

  // Dynamic Hero / Overdrive Point Light illuminating nearby dunes & arches (masked off hero's own dark cloak!)
  vec3 toHero = uHeroLightPos - vWorldPos;
  float heroDist = length(toHero);
  float heroDistSq = heroDist * heroDist + 0.8;
  float selfMask = smoothstep(0.65, 1.85, heroDist);
  float heroAtten = (uHeroLightStrength * selfMask) / (1.0 + heroDistSq * 0.09);
  float heroWrap = max(0.28, dot(n, toHero / max(heroDist, 0.001)) * 0.65 + 0.35);
  vec3 pointLight = uHeroLightColor * heroAtten * heroWrap;

  // Fresnel rim + Journey-style sunlit sparkle on walkable crests
  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8) * 0.20 * max(n.y, 0.0);
  float sparkle = 0.0;
  if (n.y > 0.7 && vWorldPos.z > -2.6 && vEmissive < 0.1) {
    vec2 cell = floor(vWorldPos.xz * 5.2);
    float h = hash21(cell);
    float tw = 0.5 + 0.5 * sin(uTime * 4.5 + h * 50.0 + vWorldPos.x * 1.4);
    sparkle = step(0.935, h) * tw * shadow * 0.40;
  }

  vec3 lit = vColor * matDetail * (skyFill * 0.62 + sunKey * 0.76) + pointLight + uSkyHorizon * (rim + sparkle + spec);
  vec3 emissiveCol = vColor * (1.22 + vEmissive * 0.65);
  vec3 surface = mix(lit, emissiveCol, clamp(vEmissive, 0.0, 1.0));

  float depthZ = max(0.0, -vWorldPos.z - 2.6);
  float mistFactor = 1.0 - exp(-depthZ * 0.042);
  float lowMist = smoothstep(uCamPos.y - 11.0, uCamPos.y - 26.0, vWorldPos.y) * 0.45;
  float totalMist = clamp(max(mistFactor, lowMist), 0.0, 0.88);

  // Cinematic foreground silhouette darkening (z > 3.2)
  float foreDarken = smoothstep(3.2, 4.8, vWorldPos.z) * 0.58;
  surface *= (1.0 - foreDarken);

  vec3 finalCol = mix(surface, uMistColor, totalMist);
  finalCol += uSkyHorizon * (uLightPulse * 0.12);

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
  float weight = smoothstep(0.92, 1.48, lum);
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
uniform vec3 uAccentGlow;
uniform float uOverdrive;
uniform float uWarp;
uniform float uSpeedNorm;
uniform float uTime;
out vec4 fragColor;

vec3 filmicSoftClip(vec3 x) {
  vec3 a = x * (x + 0.0245786) - 0.000090537;
  vec3 b = x * (0.983729 * x + 0.4329510) + 0.238081;
  return clamp(a / b, 0.0, 1.0);
}

void main() {
  vec2 centered = vUv - 0.5;
  float r2 = dot(centered, centered);
  float ca = (uOverdrive * 0.0032 + uWarp * 0.0028) * r2;

  vec3 scene;
  if (ca > 0.0002) {
    scene.r = texture(uScene, vUv + centered * ca).r;
    scene.g = texture(uScene, vUv).g;
    scene.b = texture(uScene, vUv - centered * ca).b;
  } else {
    scene = texture(uScene, vUv).rgb;
  }

  vec3 bloom = texture(uBloom, vUv).rgb;
  vec3 combined = scene + bloom * (0.48 + uOverdrive * 0.16);

  // Delicate peripheral wind whisper streaks ONLY during burst warp / Overdrive (never harsh spokes!)
  float speedIntensity = clamp((uSpeedNorm - 0.55) * 0.4 + uOverdrive * 0.28 + uWarp * 0.55, 0.0, 0.85);
  if (speedIntensity > 0.05) {
    float ang = atan(centered.y, centered.x);
    float rad = length(centered);
    float streak = pow(max(0.0, sin(ang * 56.0 + floor(uTime * 16.0) * 1.9)), 24.0);
    float edgeMask = smoothstep(0.46, 0.70, rad);
    combined += uAccentGlow * streak * edgeMask * speedIntensity * 0.10;
  }

  // Calibrated highlight roll-off (rich deep shadows, vivid mids, jewel-like bloom — zero washout!)
  vec3 mapped = mix(
    clamp(combined, 0.0, 1.0),
    filmicSoftClip(combined * 1.10),
    smoothstep(0.72, 1.55, max(combined.r, max(combined.g, combined.b)))
  );

  // Subtle cinematic vignette
  float vig = 1.0 - r2 * (0.24 + uOverdrive * 0.06);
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
const FOV_DEG = 28;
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
  private compLocs: Record<string, WebGLUniformLocation | null>;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is unavailable');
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
      uCamX: gl.getUniformLocation(this.skyProg, 'uCamX'),
      uLightPulse: gl.getUniformLocation(this.skyProg, 'uLightPulse'),
      uOverdrive: gl.getUniformLocation(this.skyProg, 'uOverdrive'),
    };
    this.shadowLightVpLoc = gl.getUniformLocation(this.shadowProg, 'uLightVP');
    this.sceneLocs = {
      uViewProj: gl.getUniformLocation(this.sceneProg, 'uViewProj'),
      uLightVP: gl.getUniformLocation(this.sceneProg, 'uLightVP'),
      uSunDir: gl.getUniformLocation(this.sceneProg, 'uSunDir'),
      uSkyTop: gl.getUniformLocation(this.sceneProg, 'uSkyTop'),
      uSkyMid: gl.getUniformLocation(this.sceneProg, 'uSkyMid'),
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
    this.compLocs = {
      uScene: gl.getUniformLocation(this.compositeProg, 'uScene'),
      uBloom: gl.getUniformLocation(this.compositeProg, 'uBloom'),
      uAccentGlow: gl.getUniformLocation(this.compositeProg, 'uAccentGlow'),
      uOverdrive: gl.getUniformLocation(this.compositeProg, 'uOverdrive'),
      uWarp: gl.getUniformLocation(this.compositeProg, 'uWarp'),
      uSpeedNorm: gl.getUniformLocation(this.compositeProg, 'uSpeedNorm'),
      uTime: gl.getUniformLocation(this.compositeProg, 'uTime'),
    };

    const quadVao = gl.createVertexArray();
    const sceneVao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!quadVao || !sceneVao || !vbo) throw new Error('Failed to create WebGL2 buffers');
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

    // Subtle heroic 3/4 lateral angle (-1.8m trailing X eye offset) gives gorgeous 3D depth on arches & rings!
    const eye: [number, number, number] = [cam.x - 1.4 + shakeX, cam.y + 1.55 + shakeY, dist];
    const target: [number, number, number] = [cam.x + shakeX, cam.y + shakeY, 0];
    const up: [number, number, number] = [Math.sin(cam.roll), Math.cos(cam.roll), 0];
    const proj = mat4Perspective(FOV_RAD, aspect, 1.0, 185.0);
    const view = mat4LookAt(eye, target, up);
    const viewProj = mat4Multiply(proj, view);

    const halfW = cam.viewHeight * 0.5 * aspect;
    const worldLeft = cam.x - halfW - 10;
    const worldRight = cam.x + halfW + 10;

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
    this.buildAfterimages3D(state, palette);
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

    // --- Pass 2: Offscreen HDR Sky + Sculpted Diorama Scene ---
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
    gl.uniform1f(this.skyLocs.uCamX, cam.x);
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
    gl.uniform3fv(this.sceneLocs.uSkyMid, skyMid);
    gl.uniform3fv(this.sceneLocs.uSkyHorizon, skyHorizon);
    gl.uniform3fv(this.sceneLocs.uMistColor, mistColor);
    gl.uniform3fv(this.sceneLocs.uCamPos, eye);
    gl.uniform3f(this.sceneLocs.uHeroLightPos, state.runner.x, state.runner.y + 1.35, 0.9);
    gl.uniform3fv(this.sceneLocs.uHeroLightColor, accentGlow);
    gl.uniform1f(
      this.sceneLocs.uHeroLightStrength,
      0.38 + state.flow * 0.72 + (state.overdrive ? 0.65 : 0) + (state.runner.dashing ? 0.5 : 0)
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

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
    gl.viewport(0, 0, this.bloomW, this.bloomH);
    gl.useProgram(this.bloomExtractProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrColorTex);
    gl.uniform1i(this.extractSceneLoc, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(this.bloomBlurProg);
    gl.uniform1i(this.blurTexLoc, 0);
    for (let pass = 0; pass < 2; pass++) {
      const spread = pass === 0 ? 1.4 : 2.6;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
      gl.uniform2f(this.blurDirLoc, spread / this.bloomW, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
      gl.uniform2f(this.blurDirLoc, 0, spread / this.bloomH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // --- Pass 4: Final Cinematic Composite + Speed Lines ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.compositeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrColorTex);
    gl.uniform1i(this.compLocs.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
    gl.uniform1i(this.compLocs.uBloom, 1);
    gl.uniform3fv(this.compLocs.uAccentGlow, accentGlow);
    gl.uniform1f(this.compLocs.uOverdrive, state.overdrive ? 1.0 : 0.0);
    gl.uniform1f(this.compLocs.uWarp, cam.warp);
    gl.uniform1f(this.compLocs.uSpeedNorm, Math.max(0, Math.min(1, (state.runner.vx - 16) / 14)));
    gl.uniform1f(this.compLocs.uTime, state.time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private buildMirrorSea3D(
    state: RunState,
    p: WorldPalette,
    worldLeft: number,
    worldRight: number
  ): void {
    const b = this.batch;
    // Anchor water cleanly below visible terrain spans so high Lotus Vaults never lift the sea over the ground!
    let minSpanY = state.camera.y - 4.0;
    for (let i = 0; i < state.spans.length; i++) {
      const sp = state.spans[i];
      if (sp.endX < worldLeft - 4 || sp.startX > worldRight + 4) continue;
      for (let k = 0; k < sp.knots.length; k++) {
        if (sp.knots[k].y < minSpanY) minSpanY = sp.knots[k].y;
      }
    }
    const seaY = Math.min(minSpanY - 2.4, state.camera.y - 6.8);
    const skyH = hexToRgb(p.skyHorizon);
    b.pushQuad(
      worldLeft - 26, seaY, -2.36,
      worldRight + 26, seaY, -2.36,
      worldRight + 26, seaY, -28.0,
      worldLeft - 26, seaY, -28.0,
      skyH[0], skyH[1], skyH[2],
      -1.0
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
          0.88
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
          b.pushBox(ox, y + h * 0.5 - 3, z, 1.4 * s, h + 6, 1.4 * s, archTop, topC, shadeC);
          // Stepped crown collar + pyramid
          b.pushBox(ox, y + h - 0.1, z, 1.65 * s, 0.4 * s, 1.65 * s, archTop, archTop, shadeC);
          b.pushPyramid(ox, y + h + 0.1, z, 0.72 * s, 1.75 * s, 0.72 * s, archTop, shadeC);
          b.pushBox(ox, y + h * 0.76, z + 0.74 * s, 0.24 * s, 1.35 * s, 0.12, accentGlow, accentGlow, accentGlow, 1.25);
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
        const cy = y + 6.0 * s;
        b.pushTorusRing(lm.x, cy, z, 3.3 * s, 0.5 * s, 0.2 * s, 18, archTop, topC, 0.35);
        if (lm.kind === 'astrolabe') {
          b.pushTorusRing(lm.x, cy, z, 2.1 * s, 2.1 * s, 0.14 * s, 16, accentGlow, archTop, 0.85);
          b.pushOctahedron(lm.x, cy, z, 0.58 * s, 1.45, state.time * 1.1, accentGlow, archTop, 1.32);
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
    const b = this.batch;
    const deepC = hexToRgb(p.terrainDeep);
    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.layer !== 'fore') continue;
      if (lm.x < worldLeft - 8 || lm.x > worldRight + 8) continue;
      const s = lm.scale;
      b.pushBox(lm.x, lm.y - 2.0, 4.4, 0.65 * s, 8.8 * s, 0.65 * s, deepC, deepC, deepC);
      b.pushPyramid(lm.x, lm.y + 2.4 * s, 4.4, 0.42 * s, 1.2 * s, 0.42 * s, deepC, deepC);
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
      const s = bird.scale * 1.15;
      const flap = Math.sin(bird.wingPhase) * s * 0.42;
      const thick = s * 0.14;
      // Graceful swept gull V-wings (4-segment curved silhouette)
      b.pushQuad(
        bird.x - s * 0.85, bird.y + flap, bird.z,
        bird.x, bird.y + s * 0.18, bird.z,
        bird.x, bird.y + s * 0.18 - thick, bird.z,
        bird.x - s * 0.85, bird.y + flap - thick * 0.5, bird.z,
        birdC[0], birdC[1], birdC[2], 0
      );
      b.pushQuad(
        bird.x, bird.y + s * 0.18, bird.z,
        bird.x + s * 0.85, bird.y + flap, bird.z,
        bird.x + s * 0.85, bird.y + flap - thick * 0.5, bird.z,
        bird.x, bird.y + s * 0.18 - thick, bird.z,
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

        const midY0 = prevY - 3.2;
        const midY1 = curY - 3.2;
        b.pushQuad(
          prevX, midY0, zFront + 0.08,
          curX, midY1, zFront + 0.08,
          curX, bevelY1, zFront + 0.08,
          prevX, bevelY0, zFront + 0.08,
          mainC[0], mainC[1], mainC[2], 0
        );

        const ledgeY0 = midY0 - 0.42;
        const ledgeY1 = midY1 - 0.42;
        b.pushQuad(
          prevX, ledgeY0, zFront + 0.24,
          curX, ledgeY1, zFront + 0.24,
          curX, midY1, zFront + 0.08,
          prevX, midY0, zFront + 0.08,
          crestC[0] * 0.62, crestC[1] * 0.62, crestC[2] * 0.62, 0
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

      // Wind-swaying golden/emerald grasses & reeds along the back edge of terrain crests!
      const firstReed = Math.ceil(x0 / 4.5) * 4.5;
      for (let rx = firstReed; rx <= x1 - 1.0; rx += 4.5) {
        const ry = sampleSpan(span, rx).y;
        const sway = Math.sin(state.time * 3.8 + rx * 0.9) * 0.22;
        b.pushTri(
          rx - 0.08, ry, -1.9,
          rx + 0.08, ry, -1.9,
          rx + sway, ry + 0.72, -1.9,
          crestC[0], crestC[1], crestC[2], 0.1
        );
        b.pushTri(
          rx + 0.28, ry, -1.75,
          rx + 0.42, ry, -1.75,
          rx + 0.35 + sway * 1.15, ry + 0.54, -1.75,
          crestC[0], crestC[1], crestC[2], 0.1
        );
      }

      // Embedded carved cliffside temple lantern alcoves every 15m
      const firstLantern = Math.ceil(x0 / 15) * 15;
      for (let lx = firstLantern; lx <= x1 - 1.5; lx += 15) {
        const ly = sampleSpan(span, lx).y - 1.85;
        b.pushBox(lx, ly, zFront + 0.16, 0.54, 1.05, 0.16, deepC, deepC, deepC);
        b.pushBox(lx, ly, zFront + 0.22, 0.24, 0.58, 0.08, accentGlow, accentGlow, accentGlow, 1.25);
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

      if (s.kind === 'boulder') {
        // Rolling faceted ancient rune-carved stone boulder!
        const rad = s.width * 0.5;
        const cy = s.y + rad;
        b.pushOctahedron(cx, cy, 0, rad, 1.02, (s.rot ?? 0) * 0.7, archFace, archShade, 0);
        b.pushOctahedron(cx, cy, 0, rad * 0.88, 1.05, (s.rot ?? 0) + 0.78, archTop, hazard, 0.2);
        b.pushOctahedron(cx, cy, 0, rad * 0.42, 1.1, -(s.rot ?? 0), hazardGlow, accentGlow, 1.2);
        continue;
      }

      if (s.kind === 'banner') {
        const poleH = s.height;
        b.pushBox(s.x, s.y + poleH * 0.5, -1.65, 0.14, poleH, 0.14, archTop, archFace, archShade);
        const lit = s.triggered ? 1.4 : 0.8;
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
            bCol[0], bCol[1], bCol[2], s.triggered ? 1.0 : 0.38
          );
        }
        continue;
      }

      if (s.kind === 'bounce') {
        const pulse = 1 + 0.08 * Math.sin(state.time * 5.2 + s.id);
        b.pushFrustum(cx, s.y - 0.1, s.y + 0.35, 0, s.width * 0.55, s.width * 0.42, 8, archFace);
        b.pushFrustum(cx, s.y + 0.32, s.y + 0.52, 0, s.width * 0.44 * pulse, s.width * 0.36 * pulse, 8, accentGlow, 0, 1.35);
        b.pushOctahedron(cx, s.y + 0.88 + Math.sin(state.time * 4) * 0.12, 0, 0.28, 1.25, state.time * 2.5, accentGlow, accent, 1.3);
        continue;
      }

      if (s.kind === 'ring') {
        const cy = s.y + s.height * 0.5;
        const R = s.height * 0.52;
        const col = s.triggered ? accentGlow : accent;
        const em = s.triggered ? 0.65 : 1.42;
        b.pushTorusRing(cx, cy, 0, R, R * 0.82, 0.15, 16, col, accentGlow, em);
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
            b.pushBox(fx, fy, fz, 0.09, h, 0.09, accentGlow, accentGlow, accent, 1.2);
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
        b.pushBox(cx, lintelBot - 0.04, 0, s.width * 0.55, 0.08, 0.24, accentGlow, accentGlow, accent, 1.1);
        continue;
      }

      if (s.kind === 'ribbon') {
        const endY = s.endY ?? s.y;
        const postH0 = Math.max(4, s.y - colBottom);
        const postH1 = Math.max(4, endY - colBottom);
        b.pushBox(s.x, s.y - postH0 * 0.5, 0, 0.32, postH0, 0.32, archTop, archFace, archShade);
        b.pushBox(s.x + s.width, endY - postH1 * 0.5, 0, 0.32, postH1, 0.32, archTop, archFace, archShade);
        b.pushOctahedron(s.x, s.y + 0.34, 0, 0.3, 1.35, state.time * 1.5, accentGlow, accent, 1.3);
        b.pushOctahedron(s.x + s.width, endY + 0.34, 0, 0.3, 1.35, -state.time * 1.5, accentGlow, accent, 1.3);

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
            accentGlow[0], accentGlow[1], accentGlow[2], 1.32
          );
          b.pushQuad(
            xA, yA - 0.08, 0.28,
            xB, yB - 0.08, 0.28,
            xB, yB + 0.07, 0.28,
            xA, yA + 0.07, 0.28,
            accent[0], accent[1], accent[2], 1.12
          );
        }
        continue;
      }

      if (s.kind === 'monolith') {
        const bodyH = s.height * 0.88;
        b.pushBox(cx, s.y + bodyH * 0.5 - 0.3, 0, s.width, bodyH + 0.6, 2.3, archTop, archFace, archShade);
        b.pushPyramid(cx, s.y + bodyH, 0, s.width * 0.5, s.height * 0.22, 1.15, archTop, archShade);
        const glowCol = s.triggered ? accentGlow : accent;
        b.pushBox(s.x - 0.06, s.y + bodyH * 0.52, 0, 0.16, bodyH * 0.78, 0.68, glowCol, glowCol, glowCol, 1.32);
        continue;
      }

      if (s.kind === 'gate') {
        const cy = s.y + s.height * 0.5;
        const ry = s.height * 0.52;
        const col = s.triggered ? accentGlow : accent;
        const emissive = s.triggered ? 0.65 : 1.42;
        b.pushTorusRing(cx, cy, 0, ry, 1.65, 0.16, 4, col, accentGlow, emissive);
        b.pushOctahedron(cx, cy + ry + 0.38, 0, 0.26, 1.42, state.time * 2.4, accentGlow, accent, 1.38);
        continue;
      }

      if (s.kind === 'barrier') {
        b.pushPyramid(cx, s.y, 0, s.width * 0.58, s.height, 0.95, accentGlow, accent, 1.12);
        b.pushPyramid(cx - 0.22, s.y, 0.48, s.width * 0.32, s.height * 0.62, 0.48, accentGlow, accent, 0.96);
        b.pushPyramid(cx + 0.22, s.y, -0.45, s.width * 0.32, s.height * 0.58, 0.48, accentGlow, accent, 0.96);
        continue;
      }

      if (s.kind === 'hazard') {
        b.pushPyramid(cx, s.y - 0.05, 0, s.width * 0.28, s.height, 0.68, hazardGlow, hazard, 0.38);
        b.pushPyramid(cx - s.width * 0.26, s.y - 0.05, 0.55, s.width * 0.22, s.height * 0.74, 0.52, hazardGlow, hazard, 0.32);
        b.pushPyramid(cx + s.width * 0.26, s.y - 0.05, -0.48, s.width * 0.22, s.height * 0.72, 0.52, hazardGlow, hazard, 0.32);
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
        0.29 * scale,
        1.45,
        state.time * 2.3 + sh.phase,
        accentGlow,
        accent,
        1.3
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

  private buildAfterimages3D(state: RunState, p: WorldPalette): void {
    const b = this.batch;
    const glow = hexToRgb(p.accentGlow);
    for (let i = 0; i < state.afterimages.length; i++) {
      const g = state.afterimages[i];
      if (!g.active) continue;
      const t = g.life / g.maxLife;
      const col: [number, number, number] = [glow[0] * t, glow[1] * t, glow[2] * t];
      b.pushFrustum(
        g.x,
        g.y + 0.32,
        g.y + (g.sliding ? 0.72 : 1.26),
        -0.18,
        0.34 * t,
        0.14 * t,
        6,
        col,
        g.leanAngle + g.spinAngle,
        0.95 * t
      );
    }
  }

  private buildScarf3D(state: RunState, p: WorldPalette): void {
    const scarf = state.scarf;
    if (scarf.length < 2) return;
    const b = this.batch;
    const col = hexToRgb(lerpHex(p.scarfBase, p.scarfFlow, state.overdrive ? 1.0 : state.flow));
    const emissive = state.overdrive ? 1.45 : 0.42 + state.flow * 0.85;

    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i - 1];
      const c = scarf[i];
      const t0 = (i - 1) / scarf.length;
      const t1 = i / scarf.length;
      const widthScale = state.overdrive ? 1.45 : 1.08;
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

    // Shimmering Aegis Flow Shield orbiting ring
    if (r.hasShield && !state.isTitleDemo) {
      const shieldPulse = 1.05 + 0.06 * Math.sin(state.time * 4.5);
      b.pushTorusRing(
        r.x,
        r.y + 0.88,
        0,
        shieldPulse,
        shieldPulse * 0.55,
        0.032,
        14,
        accentGlow,
        accentGlow,
        0.95
      );
    }

    if (r.dashing || state.overdrive) {
      const len = r.dashing ? 2.8 : 1.75;
      b.pushQuad(
        r.x - len, r.y + 0.85, 0,
        r.x + 0.25, r.y + 0.34, 0,
        r.x + 0.25, r.y + 1.36, 0,
        r.x - len, r.y + 0.85, 0,
        accentGlow[0], accentGlow[1], accentGlow[2], r.dashing ? 1.4 : 0.78
      );
    }

    if (r.gliding) {
      b.pushTri(
        r.x + 0.3, r.y + 1.24, 0,
        r.x - 1.15, r.y + 0.96, 1.35,
        r.x - 0.6, r.y + 0.64, 0.12,
        bodyC[0], bodyC[1], bodyC[2], 0
      );
      b.pushTri(
        r.x + 0.3, r.y + 1.24, 0,
        r.x - 0.6, r.y + 0.64, -0.12,
        r.x - 1.15, r.y + 0.96, -1.35,
        bodyC[0], bodyC[1], bodyC[2], 0
      );
      b.pushBox(r.x - 0.78, r.y + 1.02, 0.96, 0.78, 0.06, 0.09, accentGlow, accentGlow, accentGlow, 1.4);
      b.pushBox(r.x - 0.78, r.y + 1.02, -0.96, 0.78, 0.06, 0.09, accentGlow, accentGlow, accentGlow, 1.4);
    }

    if (r.sliding) {
      b.pushFrustum(r.x, r.y + 0.06, r.y + 0.72, 0, 0.44 * r.squashX, 0.18, 8, bodyC, -0.35, 0);
      b.pushOctahedron(r.x + 0.08, r.y + 0.68, 0, 0.22, 1.05, 0.4, bodyC, bodyC, 0);
      return;
    }

    const totalLean = r.leanAngle + r.spinAngle;
    // Articulated 2-segment expressive running stride (hip -> knee -> foot)
    const phase = r.grounded ? r.runPhase : 0.7;
    for (let leg = 0; leg < 2; leg++) {
      const zOff = leg === 0 ? 0.13 : -0.13;
      const pLeg = phase + leg * Math.PI;
      const hipX = r.x;
      const hipY = r.y + 0.56;
      const kneeX = hipX + Math.sin(pLeg) * 0.24;
      const kneeY = hipY - 0.26 + Math.max(0, Math.cos(pLeg)) * 0.08;
      const footX = kneeX + Math.sin(pLeg - 0.55) * 0.22;
      const footY = Math.max(r.y + 0.04, kneeY - 0.26);
      b.pushBox((hipX + kneeX) * 0.5, (hipY + kneeY) * 0.5, zOff, 0.13, 0.3, 0.12, bodyC, bodyC, bodyC);
      b.pushBox((kneeX + footX) * 0.5, (kneeY + footY) * 0.5, zOff, 0.11, 0.28, 0.11, bodyC, bodyC, bodyC);
    }

    // Layered Sculpted Traveler Cloak + Golden Embroidered Hem & Shoulder Mantle
    b.pushFrustum(r.x, r.y + 0.36, r.y + 1.32 * r.squashY, 0, 0.44 * r.squashX, 0.18 * r.squashX, 10, bodyC, totalLean, 0);
    b.pushFrustum(r.x, r.y + 0.34, r.y + 0.45, 0, 0.45 * r.squashX, 0.41 * r.squashX, 10, rimC, totalLean, 0.88 + state.flow * 0.6);

    // Shoulder mantle + glowing collar
    b.pushFrustum(
      r.x + Math.sin(totalLean) * 0.86,
      r.y + 1.15 * r.squashY,
      r.y + 1.29 * r.squashY,
      0,
      0.26,
      0.2,
      10,
      rimC,
      totalLean,
      0.85 + state.flow * 0.65
    );

    const headX = r.x + Math.sin(totalLean) * 1.08;
    const headY = r.y + 0.36 + Math.cos(totalLean) * 1.12 * r.squashY;
    b.pushOctahedron(headX, headY, 0, 0.24, 1.12, 0.35, bodyC, bodyC, 0);
    // Swept hood peak
    b.pushPyramid(headX - 0.14, headY - 0.04, 0, 0.15, 0.36, 0.15, bodyC, bodyC);
    // Gleaming luminous traveler eyes/visor facing forward!
    b.pushBox(headX + 0.19, headY + 0.02, 0.06, 0.07, 0.06, 0.14, accentGlow, accentGlow, accentGlow, 1.5);
  }

  private buildParticles3D(state: RunState): void {
    const b = this.batch;
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;
      const col = hexToRgb(pt.color);

      if (pt.kind === 'wind') {
        const len = pt.size * 1.65 * Math.sin(t * Math.PI);
        if (len > 0.15) {
          b.pushBox(pt.x, pt.y, -2.8, len, 0.048, 0.048, col, col, col, 1.0);
        }
        continue;
      }

      const sz = Math.max(0.05, pt.size * t);
      if (pt.kind === 'ring') {
        const rad = pt.size + (1 - t) * 2.8;
        b.pushTorusRing(pt.x, pt.y, 0, rad, rad * 0.65, 0.055 * t, 14, col, col, 1.35 * t);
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
          pt.kind === 'dust' ? 0.68 : 1.25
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
