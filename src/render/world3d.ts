import * as THREE from 'three';
import type {
  RunState,
  ScenicLandmark,
  TerrainSpan,
  WorldId,
  WorldStructure,
} from '../core/types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import { sampleRibbonY, sampleSpan } from '../world/terrain.ts';
import type { WorldTextureSet } from './textures.ts';

const SKY_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FS = `
uniform float uTime;
uniform float uCamX;
uniform float uStarAlpha;
uniform float uOverdrive;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uCelestial;
uniform vec3 uCelestialGlow;
varying vec2 vUv;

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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.05 + vec2(3.7, 1.9);
    a *= 0.5;
  }
  return v;
}

void main() {
  float y = vUv.y;
  float dayWeight = 1.0 - smoothstep(0.35, 0.65, uStarAlpha);

  vec3 col = y < 0.44
    ? mix(uSkyHorizon, uSkyMid, smoothstep(0.08, 0.44, y))
    : mix(uSkyMid, uSkyTop, smoothstep(0.42, 0.86, y));

  vec2 sunUv = vec2(0.62, 0.45);
  vec2 dVec = (vUv - sunUv) * vec2(1.78, 1.0);
  float dist = length(dVec);

  // Twinkling starfield across upper sky
  if (uStarAlpha > 0.05 && y > 0.35) {
    vec2 sg = floor(vec2(vUv.x * 130.0, vUv.y * 74.0));
    float h = hash21(sg);
    if (h > 0.966) {
      vec2 sf = fract(vec2(vUv.x * 130.0, vUv.y * 74.0)) - 0.5;
      float tw = 0.5 + 0.5 * sin(uTime * (1.8 + fract(h * 19.0) * 2.4) + h * 45.0);
      float star = smoothstep(0.22, 0.02, length(sf)) * tw * uStarAlpha * smoothstep(0.35, 0.62, y);
      col += mix(vec3(0.95, 0.96, 1.0), vec3(0.55, 0.96, 1.0), fract(h * 11.0)) * star * 1.1;
    }
  }

  // Vivid vertical-curtain Northern Lights Aurora (Twilight Observatory!)
  if (uStarAlpha > 0.45 && y > 0.44) {
    float xMask = smoothstep(0.32, 0.52, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x));
    float wave1 = 0.58 + 0.075 * sin(vUv.x * 7.2 + uTime * 0.28) + 0.03 * cos(vUv.x * 14.5 - uTime * 0.19);
    float wave2 = 0.70 + 0.065 * cos(vUv.x * 6.4 - uTime * 0.22 + 1.2) + 0.025 * sin(vUv.x * 12.0 + uTime * 0.15);

    float dy1 = y - wave1;
    float dy2 = y - wave2;
    // Steep bright lower curtain edge, softly streaking upward
    float curtain1 = smoothstep(-0.028, 0.015, dy1) * exp(-max(0.0, dy1) * 6.2);
    float curtain2 = smoothstep(-0.025, 0.015, dy2) * exp(-max(0.0, dy2) * 7.0);

    float rayNoise1 = 0.52 + 0.48 * sin(vUv.x * 46.0 + fbm(vec2(vUv.x * 7.0, uTime * 0.12)) * 5.8);
    float rayNoise2 = 0.48 + 0.52 * sin(vUv.x * 38.0 - fbm(vec2(vUv.x * 5.5 + 3.0, uTime * 0.10)) * 5.2);

    vec3 col1 = mix(vec3(0.06, 0.96, 0.68), vec3(0.28, 0.46, 0.98), smoothstep(0.0, 0.24, max(0.0, dy1)));
    vec3 col2 = mix(vec3(0.10, 0.88, 0.78), vec3(0.48, 0.26, 0.98), smoothstep(0.0, 0.22, max(0.0, dy2)));

    float aMask = xMask * uStarAlpha * smoothstep(0.46, 0.58, y) * (1.0 - smoothstep(0.90, 0.99, y));
    col += col1 * curtain1 * rayNoise1 * aMask * 0.78;
    col += col2 * curtain2 * rayNoise2 * aMask * 0.52;
  }

  // Sunlit multi-octave cumulus clouds
  float cScroll = uCamX * 0.002 + uTime * 0.010;
  vec2 cUv = vec2(vUv.x * 3.4 + cScroll, vUv.y * 3.0);
  float cShape = fbm(cUv);
  float cBand = smoothstep(0.32, 0.56, y) * (1.0 - smoothstep(0.78, 0.95, y));
  float cMask = smoothstep(0.50, 0.78, cShape) * cBand * (dayWeight > 0.1 ? smoothstep(0.10, 0.26, dist) : 0.35);
  if (cMask > 0.01) {
    float cLit = clamp((cShape - fbm(cUv + normalize(sunUv - vUv) * 0.11)) * 2.5 + 0.55, 0.0, 1.0);
    vec3 cCol = mix(mix(uSkyMid, uSkyHorizon, 0.55), uCelestialGlow * 1.05, cLit * 0.65);
    col = mix(col, cCol, cMask * (0.42 * dayWeight + 0.12 * (1.0 - dayWeight)));
  }

  // Soft crepuscular sunbeams + controlled solar disc (suppressed at night!)
  if (dayWeight > 0.02) {
    float ang = atan(dVec.y, dVec.x);
    float beams = 0.55 * pow(max(0.0, 0.5 + 0.5 * sin(ang * 7.0 + uTime * 0.11)), 4.0)
                + 0.45 * pow(max(0.0, 0.5 + 0.5 * cos(ang * 4.0 - uTime * 0.08)), 3.0);
    float beamFade = exp(-dist * 1.45) * smoothstep(0.04, 0.26, dist);
    col += uCelestialGlow * beams * beamFade * (0.20 + uOverdrive * 0.08) * dayWeight;

    float disc = smoothstep(0.056, 0.046, dist);
    float halo = exp(-dist * 4.6) * 0.38;
    col += uCelestialGlow * halo * dayWeight;
    col = mix(col, uCelestial * 1.15, disc * dayWeight);
  }

  gl_FragColor = vec4(col, 1.0);
}`;

function ridgedHeight(x: number, seed: number, baseAmp: number): number {
  const n1 = 1 - Math.abs(Math.sin(x * 0.042 + seed * 1.7));
  const n2 = 1 - Math.abs(Math.sin(x * 0.098 + seed * 3.1 + 0.9));
  const n3 = 1 - Math.abs(Math.cos(x * 0.21 - seed * 2.3));
  // Open dip near center-right horizon so sun / planet / aurora shine uninterrupted
  const frameBias = 0.58 + 0.42 * Math.min(1, Math.abs(Math.sin(x * 0.022 + seed * 0.7)));
  return (Math.pow(n1, 1.7) * 0.58 + Math.pow(n2, 1.85) * 0.28 + Math.pow(n3, 1.5) * 0.14) * baseAmp * frameBias;
}

function createArchedViaductGeo(width: number, totalHeight: number, depthZ: number, bays: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const bayW = width / bays;
  const pillarW = Math.max(0.75, bayW * 0.22);
  const archR = Math.max(0.4, (bayW - pillarW) * 0.5);
  const springY = Math.max(0.4, totalHeight - archR - 1.1);

  shape.moveTo(0, 0);
  for (let b = 0; b < bays; b++) {
    const cx = b * bayW + bayW * 0.5;
    shape.lineTo(cx - archR, 0);
    shape.lineTo(cx - archR, springY);
    shape.absarc(cx, springY, archR, Math.PI, 0, true);
    shape.lineTo(cx + archR, 0);
  }
  shape.lineTo(width, 0);
  shape.lineTo(width, totalHeight);
  shape.lineTo(0, totalHeight);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: true,
    bevelThickness: 0.10,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -depthZ * 0.5);

  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 0.16, uv.getY(i) * 0.16);
  }
  uv.needsUpdate = true;
  return geo;
}

function createTaperedWingGeo(span: number, rootChord: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, rootChord * 0.4);
  s.quadraticCurveTo(span * 0.45, rootChord * 0.95, span, 0.0);
  s.quadraticCurveTo(span * 0.45, -rootChord * 0.15, 0, -rootChord * 0.35);
  s.closePath();
  return new THREE.ShapeGeometry(s, 8);
}

interface MountainData {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  segSun: Float32Array;
  segHeight: Float32Array;
  baseH: number;
}

export class World3DLayer {
  readonly group = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private planetGroup = new THREE.Group();
  private planetMat: THREE.MeshStandardMaterial;
  private planetRingMat: THREE.MeshBasicMaterial;
  private mountains: MountainData[] = [];
  private waterMesh: THREE.Mesh;
  private waterMat: THREE.MeshStandardMaterial;

  private spanGroup = new THREE.Group();
  private structureGroup = new THREE.Group();
  private landmarkGroup = new THREE.Group();
  private shardGroup = new THREE.Group();
  private birdGroup = new THREE.Group();
  private finishGateGroup = new THREE.Group();
  private particleMesh: THREE.InstancedMesh;

  private spanCache = new Map<number, THREE.Group>();
  private structCache = new Map<number, THREE.Group>();
  private landmarkCache = new Map<number, THREE.Group>();
  private shardCache = new Map<number, THREE.Mesh>();
  private birdMeshes: Array<{ root: THREE.Group; lWing: THREE.Mesh; rWing: THREE.Mesh }> = [];
  private builtFinishStageId: string | null = null;
  private currentWorldId: WorldId | null = null;
  private lastMountainWorld: WorldId | null = null;

  private stoneMat: THREE.MeshStandardMaterial;
  private corniceMat: THREE.MeshStandardMaterial;
  private crestMat: THREE.MeshStandardMaterial;
  private deepCliffMat: THREE.MeshStandardMaterial;
  private archVoidMat: THREE.MeshBasicMaterial;
  private runeMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private hazardMat: THREE.MeshStandardMaterial;
  private bronzeMat: THREE.MeshStandardMaterial;
  private domeMat: THREE.MeshStandardMaterial;
  private bannerMat: THREE.MeshStandardMaterial;
  private waterfallMat: THREE.MeshBasicMaterial;
  private shardGeo = new THREE.OctahedronGeometry(0.32, 0);
  private dummyObj = new THREE.Object3D();
  private tempColor = new THREE.Color();
  private cLit = new THREE.Color();
  private cShade = new THREE.Color();
  private cMist = new THREE.Color();
  private cWork = new THREE.Color();

  constructor(tex: WorldTextureSet) {
    this.stoneMat = new THREE.MeshStandardMaterial({
      map: tex.stoneMap,
      bumpMap: tex.stoneBump,
      bumpScale: 0.14,
      roughnessMap: tex.stoneRoughness,
      roughness: 0.90,
      metalness: 0.04,
    });
    this.corniceMat = new THREE.MeshStandardMaterial({
      map: tex.corniceMap,
      bumpMap: tex.corniceBump,
      bumpScale: 0.18,
      roughness: 0.78,
      metalness: 0.14,
    });
    this.crestMat = new THREE.MeshStandardMaterial({
      map: tex.crestMap,
      bumpMap: tex.crestBump,
      bumpScale: 0.10,
      roughness: 0.80,
      metalness: 0.06,
    });
    this.deepCliffMat = new THREE.MeshStandardMaterial({
      color: '#181018',
      roughness: 0.95,
      metalness: 0.02,
    });
    this.archVoidMat = new THREE.MeshBasicMaterial({
      color: '#0A0710',
    });
    this.runeMat = new THREE.MeshStandardMaterial({
      map: tex.runeMap,
      emissiveMap: tex.runeEmissive,
      bumpMap: tex.runeBump,
      bumpScale: 0.16,
      emissive: '#38F2FF',
      emissiveIntensity: 1.55,
      roughness: 0.52,
      metalness: 0.25,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: '#FFE08A',
      emissive: '#FFBE0B',
      emissiveIntensity: 1.25,
      roughness: 0.28,
      metalness: 0.45,
    });
    this.hazardMat = new THREE.MeshStandardMaterial({
      color: '#1E0A10',
      emissive: '#FF4D4D',
      emissiveIntensity: 1.2,
      roughness: 0.30,
      metalness: 0.60,
    });
    this.bronzeMat = new THREE.MeshStandardMaterial({
      color: '#8C6A3D',
      roughness: 0.45,
      metalness: 0.42,
      emissive: '#221406',
      emissiveIntensity: 0.12,
    });
    this.domeMat = new THREE.MeshStandardMaterial({
      color: '#B88B5A',
      roughness: 0.62,
      metalness: 0.22,
    });
    this.bannerMat = new THREE.MeshStandardMaterial({
      color: '#D92638',
      roughness: 0.78,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    this.waterfallMat = new THREE.MeshBasicMaterial({
      color: '#7CE8F2',
      transparent: true,
      opacity: 0.54,
    });

    // Camera-locked Sky Plane sized cleanly to frustum
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uCamX: { value: 0 },
        uStarAlpha: { value: 0 },
        uOverdrive: { value: 0 },
        uSkyTop: { value: new THREE.Color('#1A1635') },
        uSkyMid: { value: new THREE.Color('#C84B31') },
        uSkyHorizon: { value: new THREE.Color('#FFAE42') },
        uCelestial: { value: new THREE.Color('#FFF6D6') },
        uCelestialGlow: { value: new THREE.Color('#FF9E2C') },
      },
    });
    this.skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(235, 92), this.skyMat);
    this.skyMesh.renderOrder = -10;
    this.group.add(this.skyMesh);

    // Real 3D Ringed Planet (Twilight Observatory)
    this.planetMat = new THREE.MeshStandardMaterial({
      map: tex.planetMap,
      roughness: 0.85,
      metalness: 0.02,
      fog: false,
    });
    const planetSphere = new THREE.Mesh(new THREE.SphereGeometry(10.5, 28, 20), this.planetMat);
    const ringGeo = new THREE.RingGeometry(13.8, 23.0, 64, 1);
    const rPos = ringGeo.getAttribute('position') as THREE.BufferAttribute;
    const rUv = ringGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const ry = rPos.getY(i);
      const rad = Math.hypot(rx, ry);
      const u = THREE.MathUtils.clamp((rad - 13.8) / (23.0 - 13.8), 0, 1);
      rUv.setXY(i, u, 0.5);
    }
    rUv.needsUpdate = true;
    this.planetRingMat = new THREE.MeshBasicMaterial({
      map: tex.planetRingMap,
      transparent: true,
      alphaTest: 0.01,
      side: THREE.DoubleSide,
      fog: false,
    });
    const planetRing = new THREE.Mesh(ringGeo, this.planetRingMat);
    planetRing.rotation.x = Math.PI * 0.40;
    planetRing.rotation.y = 0.28;
    this.planetGroup.add(planetSphere, planetRing);
    this.planetGroup.visible = false;
    this.group.add(this.planetGroup);

    // 3 Crisp Low-Poly Flat-Faceted Mountain Ranges (non-indexed solid per-triangle shading!)
    const rangeSpecs = [
      { z: -68, baseH: 26, baseY: -14, seed: 1.1 },
      { z: -48, baseH: 20, baseY: -14, seed: 2.7 },
      { z: -28, baseH: 14, baseY: -14, seed: 4.3 },
    ];
    for (const rs of rangeSpecs) {
      const segs = 90;
      const w = 260;
      // 2 triangles per segment = 6 non-indexed vertices per segment
      const pos = new Float32Array(segs * 6 * 3);
      const col = new Float32Array(segs * 6 * 3);
      const segSun = new Float32Array(segs);
      const segHeight = new Float32Array(segs);

      for (let i = 0; i < segs; i++) {
        const x0 = (i / segs - 0.5) * w;
        const x1 = ((i + 1) / segs - 0.5) * w;
        const h0 = ridgedHeight(x0, rs.seed, rs.baseH);
        const h1 = ridgedHeight(x1, rs.seed, rs.baseH);
        const y0 = rs.baseY + h0;
        const y1 = rs.baseY + h1;
        const yBot = rs.baseY - 20;

        // Sharp binary sunlit vs shadow flank based on slope direction
        segSun[i] = h1 < h0 ? 1.0 : 0.0;
        segHeight[i] = Math.max(h0, h1) / rs.baseH;

        const base = i * 18;
        // Two solid non-indexed triangles per segment (zero gaps, crisp flat facet shading!)
        pos[base] = x0; pos[base + 1] = yBot; pos[base + 2] = 0;
        pos[base + 3] = x1; pos[base + 4] = yBot; pos[base + 5] = 0;
        pos[base + 6] = x1; pos[base + 7] = y1; pos[base + 8] = 0;

        pos[base + 9] = x0; pos[base + 10] = yBot; pos[base + 11] = 0;
        pos[base + 12] = x1; pos[base + 13] = y1; pos[base + 14] = 0;
        pos[base + 15] = x0; pos[base + 16] = y0; pos[base + 17] = 0;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = rs.z;
      this.group.add(mesh);
      this.mountains.push({ mesh, geo, segSun, segHeight, baseH: rs.baseH });
    }

    // World-Aware Abyss / Reflective Sea
    this.waterMat = new THREE.MeshStandardMaterial({
      color: '#8F4628',
      roughness: 0.88,
      metalness: 0.05,
      normalMap: tex.waterNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
    });
    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(240, 80), this.waterMat);
    this.waterMesh.rotation.x = -Math.PI * 0.5;
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    this.group.add(
      this.landmarkGroup,
      this.spanGroup,
      this.structureGroup,
      this.shardGroup,
      this.finishGateGroup,
      this.birdGroup
    );

    // Sleek Tapered Silhouetted Gliding Birds
    const birdMat = new THREE.MeshBasicMaterial({ color: '#141320', side: THREE.DoubleSide });
    const lWingGeo = createTaperedWingGeo(-0.85, 0.24);
    const rWingGeo = createTaperedWingGeo(0.85, 0.24);
    for (let i = 0; i < 18; i++) {
      const root = new THREE.Group();
      const lWing = new THREE.Mesh(lWingGeo, birdMat);
      const rWing = new THREE.Mesh(rWingGeo, birdMat);
      root.add(lWing, rWing);
      root.visible = false;
      this.birdGroup.add(root);
      this.birdMeshes.push({ root, lWing, rWing });
    }

    // Instanced 3D Particles Pool (soft spherical motes — zero sharp kite diamonds!)
    const pGeo = new THREE.SphereGeometry(0.24, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, 260);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.group.add(this.particleMesh);
  }

  applyTextures(tex: WorldTextureSet, worldId: WorldId): void {
    this.stoneMat.map = tex.stoneMap;
    this.stoneMat.bumpMap = tex.stoneBump;
    this.stoneMat.roughnessMap = tex.stoneRoughness;
    this.stoneMat.needsUpdate = true;

    this.corniceMat.map = tex.corniceMap;
    this.corniceMat.bumpMap = tex.corniceBump;
    this.corniceMat.needsUpdate = true;

    this.crestMat.map = tex.crestMap;
    this.crestMat.bumpMap = tex.crestBump;
    this.crestMat.needsUpdate = true;

    this.runeMat.map = tex.runeMap;
    this.runeMat.emissiveMap = tex.runeEmissive;
    this.runeMat.bumpMap = tex.runeBump;
    this.runeMat.needsUpdate = true;

    this.waterMat.normalMap = tex.waterNormal;
    this.waterMat.needsUpdate = true;
    this.planetMat.map = tex.planetMap;
    this.planetMat.needsUpdate = true;
    this.planetRingMat.map = tex.planetRingMap;
    this.planetRingMat.needsUpdate = true;

    if (this.currentWorldId !== worldId) {
      this.currentWorldId = worldId;
      this.lastMountainWorld = null;
      this.clearCaches();
    }
  }

  private clearCaches(): void {
    for (const g of this.spanCache.values()) this.spanGroup.remove(g);
    this.spanCache.clear();
    for (const g of this.structCache.values()) this.structureGroup.remove(g);
    this.structCache.clear();
    for (const g of this.landmarkCache.values()) this.landmarkGroup.remove(g);
    this.landmarkCache.clear();
    for (const m of this.shardCache.values()) this.shardGroup.remove(m);
    this.shardCache.clear();
    this.finishGateGroup.clear();
    this.builtFinishStageId = null;
  }

  private recolorMountains(palette: WorldPalette): void {
    const litHex =
      palette.id === 'dunes'
        ? '#B85A34'
        : palette.id === 'sanctum'
          ? '#4D8AA0'
          : '#243C5E';
    const shadeCols = [palette.farLayer, palette.midLayer, palette.terrainDeep];
    const mistHex =
      palette.id === 'dunes'
        ? '#8D3D24'
        : palette.id === 'sanctum'
          ? '#204F66'
          : '#081024';

    this.cMist.set(mistHex);
    for (let mIdx = 0; mIdx < this.mountains.length; mIdx++) {
      const md = this.mountains[mIdx];
      this.cShade.set(shadeCols[mIdx]);
      this.cLit.set(litHex).lerp(this.cShade, mIdx * 0.25);

      const colAttr = md.geo.getAttribute('color') as THREE.BufferAttribute;
      const arr = colAttr.array as Float32Array;
      for (let i = 0; i < md.segSun.length; i++) {
        // Crisp flat-faceted contrast: right-facing sun flank vs deep shadowed flank
        const isSun = md.segSun[i] > 0.5;
        const hRatio = Math.max(0.25, Math.min(1, md.segHeight[i]));
        this.cWork.copy(this.cShade);
        if (isSun) {
          this.cWork.lerp(this.cLit, 0.58 * hRatio);
        } else {
          this.cWork.multiplyScalar(0.84);
        }
        const b = i * 18;
        // Triangle 1: (x0,yBot), (x1,yBot), (x1,y1) — slightly darker lower facet
        arr[b] = this.cMist.r; arr[b + 1] = this.cMist.g; arr[b + 2] = this.cMist.b;
        arr[b + 3] = this.cMist.r; arr[b + 4] = this.cMist.g; arr[b + 5] = this.cMist.b;
        arr[b + 6] = this.cWork.r; arr[b + 7] = this.cWork.g; arr[b + 8] = this.cWork.b;
        // Triangle 2: (x0,yBot), (x1,y1), (x0,y0) — crisp lit/shaded upper peak facet
        arr[b + 9] = this.cMist.r; arr[b + 10] = this.cMist.g; arr[b + 11] = this.cMist.b;
        arr[b + 12] = this.cWork.r; arr[b + 13] = this.cWork.g; arr[b + 14] = this.cWork.b;
        arr[b + 15] = this.cWork.r; arr[b + 16] = this.cWork.g; arr[b + 17] = this.cWork.b;
      }
      colAttr.needsUpdate = true;
    }
  }

  private buildSpanMesh(span: TerrainSpan): THREE.Group {
    const g = new THREE.Group();
    const step = 1.4;
    const len = span.endX - span.startX;
    const segs = Math.max(4, Math.ceil(len / step));
    const dx = len / segs;

    const topPos: number[] = [];
    const topUv: number[] = [];
    const topIdx: number[] = [];

    const cornPos: number[] = [];
    const cornUv: number[] = [];
    const cornIdx: number[] = [];

    const wallPos: number[] = [];
    const wallUv: number[] = [];
    const wallIdx: number[] = [];

    const skirtPos: number[] = [];
    const skirtIdx: number[] = [];

    const zF = 2.4;
    const zB = -2.4;
    const corniceH = 0.62;
    const wallH = 7.4;

    for (let i = 0; i <= segs; i++) {
      const x = i === segs ? span.endX : span.startX + i * dx;
      const y = sampleSpan(span, x).y;

      // Top walkable flagstone deck
      topPos.push(x, y, zB, x, y, zF);
      topUv.push(x * 0.24, 0, x * 0.24, 1);
      if (i < segs) {
        const a = i * 2;
        topIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }

      // Crisp 0.62m carved temple cornice molding lip
      cornPos.push(x, y - corniceH, zF + 0.08, x, y + 0.02, zF + 0.08);
      cornUv.push(x * 0.30, 0, x * 0.30, 1);
      if (i < segs) {
        const a = i * 2;
        cornIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }

      // Weathered stone aqueduct wall beneath cornice
      wallPos.push(x, y - corniceH - wallH, zF, x, y - corniceH, zF);
      wallUv.push(x * 0.14, 0, x * 0.14, 1);
      if (i < segs) {
        const a = i * 2;
        wallIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }

      // Deep chasm skirt below stone wall
      skirtPos.push(x, -36, zF - 0.04, x, y - corniceH - wallH + 0.1, zF - 0.04);
      if (i < segs) {
        const a = i * 2;
        skirtIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
    topGeo.setIndex(topIdx);
    topGeo.computeVertexNormals();
    const topMesh = new THREE.Mesh(topGeo, this.crestMat);
    topMesh.receiveShadow = true;

    const cornGeo = new THREE.BufferGeometry();
    cornGeo.setAttribute('position', new THREE.Float32BufferAttribute(cornPos, 3));
    cornGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cornUv, 2));
    cornGeo.setIndex(cornIdx);
    cornGeo.computeVertexNormals();
    const cornMesh = new THREE.Mesh(cornGeo, this.corniceMat);
    cornMesh.receiveShadow = true;

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
    wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUv, 2));
    wallGeo.setIndex(wallIdx);
    wallGeo.computeVertexNormals();
    const wallMesh = new THREE.Mesh(wallGeo, this.stoneMat);
    wallMesh.receiveShadow = true;

    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.setIndex(skirtIdx);
    skirtGeo.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(skirtGeo, this.deepCliffMat);

    g.add(topMesh, cornMesh, wallMesh, skirtMesh);

    // Semicircular recessed dark viaduct arch bays spaced cleanly along span front face!
    const archSpacing = 7.4;
    const archShape = new THREE.Shape();
    const r = 1.90;
    archShape.moveTo(-r, -5.6);
    archShape.lineTo(-r, -1.65);
    archShape.absarc(0, -1.65, r, Math.PI, 0, true);
    archShape.lineTo(r, -5.6);
    archShape.closePath();
    const archVoidGeo = new THREE.ShapeGeometry(archShape, 14);
    const archTrimGeo = new THREE.TorusGeometry(r + 0.16, 0.24, 6, 18, Math.PI);
    const pierGeo = new THREE.BoxGeometry(0.95, 7.6, 0.36);
    const keystoneGeo = new THREE.BoxGeometry(0.55, 0.62, 0.32);

    for (let ax = span.startX + 4.4; ax <= span.endX - 4.4; ax += archSpacing) {
      const ay = sampleSpan(span, ax).y;
      const bay = new THREE.Group();
      bay.position.set(ax, ay - corniceH, zF + 0.04);

      const voidMesh = new THREE.Mesh(archVoidGeo, this.archVoidMat);
      voidMesh.position.z = 0.01;
      const trim = new THREE.Mesh(archTrimGeo, this.corniceMat);
      trim.position.set(0, -1.65, 0.08);
      const ks = new THREE.Mesh(keystoneGeo, this.stoneMat);
      ks.position.set(0, 0.28, 0.14);
      const pierL = new THREE.Mesh(pierGeo, this.stoneMat);
      pierL.position.set(-r - 0.55, -3.7, 0.10);

      bay.add(voidMesh, trim, ks, pierL);
      g.add(bay);
    }

    // End caps
    const sy0 = sampleSpan(span, span.startX).y;
    const sy1 = sampleSpan(span, span.endX).y;
    const capGeo0 = new THREE.BoxGeometry(0.45, 24, 4.86);
    const cap0 = new THREE.Mesh(capGeo0, this.stoneMat);
    cap0.position.set(span.startX + 0.16, sy0 - 12, 0);
    const cap1 = new THREE.Mesh(capGeo0, this.stoneMat);
    cap1.position.set(span.endX - 0.16, sy1 - 12, 0);
    g.add(cap0, cap1);

    return g;
  }

  private buildStructureMesh(s: WorldStructure): THREE.Group {
    const g = new THREE.Group();
    const cx = s.x + s.width * 0.5;

    if (s.kind === 'platform') {
      const bays = Math.max(2, Math.round(s.width / 5.2));
      const geo = createArchedViaductGeo(s.width, 13.0, 2.8, bays);
      const mesh = new THREE.Mesh(geo, this.stoneMat);
      mesh.position.set(s.x, s.y - 12.6, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.36, 0.55, 3.2), this.corniceMat);
      cornice.position.set(cx, s.y + 0.25, 0);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.44, 0.28, 3.3), this.crestMat);
      deck.position.set(cx, s.y + 0.68, 0);
      deck.receiveShadow = true;
      g.add(cornice, deck);
    } else if (s.kind === 'arch') {
      const clearance = s.clearance ?? 1.25;
      const archGeo = createArchedViaductGeo(s.width, s.height + 0.6, 3.2, 1);
      const mesh = new THREE.Mesh(archGeo, this.stoneMat);
      mesh.position.set(s.x, s.y + clearance - 0.4, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.3, 0.46, 3.4), this.corniceMat);
      cornice.position.set(cx, s.y + clearance + s.height + 0.12, 0);
      g.add(cornice);

      const pGeo = new THREE.BoxGeometry(0.95, clearance + 0.5, 0.95);
      const pL = new THREE.Mesh(pGeo, this.stoneMat);
      pL.position.set(s.x + 0.5, s.y + clearance * 0.5, -1.6);
      const pR = new THREE.Mesh(pGeo, this.stoneMat);
      pR.position.set(s.x + s.width - 0.5, s.y + clearance * 0.5, -1.6);
      g.add(pL, pR);
    } else if (s.kind === 'monolith') {
      // Grounded stepped plinth extending 6m downward so monolith never floats!
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.9, 6.2, 2.5), this.stoneMat);
      plinth.position.set(cx, s.y - 3.0, 0);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.45, 0.36, 2.1), this.corniceMat);
      trim.position.set(cx, s.y + 0.14, 0);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(s.width, s.height + 0.4, 1.85), this.runeMat);
      shaft.position.set(cx, s.y + s.height * 0.5 + 0.15, 0);
      shaft.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(s.width * 0.65, 1.0, 4), this.bronzeMat);
      cap.position.set(cx, s.y + s.height + 0.80, 0);
      cap.rotation.y = Math.PI * 0.25;
      g.add(plinth, trim, shaft, cap);
    } else if (s.kind === 'ribbon') {
      const endY = s.endY ?? s.y;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 18; i++) {
        const wx = s.x + (s.width * i) / 18;
        pts.push(new THREE.Vector3(wx, sampleRibbonY(s.x, s.y, s.width, endY, wx).y, 0));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.15, 8, false), this.accentMat);
      g.add(tube);

      const postGeo = new THREE.CylinderGeometry(0.18, 0.26, 20, 8);
      const p0 = new THREE.Mesh(postGeo, this.stoneMat);
      p0.position.set(s.x, s.y - 10, 0);
      const p1 = new THREE.Mesh(postGeo, this.stoneMat);
      p1.position.set(s.x + s.width, endY - 10, 0);
      const orbGeo = new THREE.OctahedronGeometry(0.36, 0);
      const o0 = new THREE.Mesh(orbGeo, this.accentMat);
      o0.position.set(s.x, s.y, 0);
      const o1 = new THREE.Mesh(orbGeo, this.accentMat);
      o1.position.set(s.x + s.width, endY, 0);
      g.add(p0, p1, o0, o1);
    } else if (s.kind === 'bounce') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.55, 0.42, 16), this.stoneMat);
      base.position.set(cx, s.y + 0.18, 0);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.10, 8, 24), this.accentMat);
      glow.rotation.x = Math.PI * 0.5;
      glow.position.set(cx, s.y + 0.42, 0);
      g.add(base, glow);
    } else if (s.kind === 'ring') {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(s.height * 0.5, 0.14, 10, 28), this.bronzeMat);
      torus.rotation.y = Math.PI * 0.5;
      torus.position.set(cx, s.y + s.height * 0.5, 0);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(s.height * 0.44, 0.05, 8, 24), this.accentMat);
      inner.rotation.y = Math.PI * 0.5;
      inner.position.set(cx, s.y + s.height * 0.5, 0);
      g.add(torus, inner);
    } else if (s.kind === 'gate') {
      const d = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.13, 6, 4), this.accentMat);
      d.position.set(cx, s.y + s.height * 0.5, 0);
      d.rotation.y = Math.PI * 0.5;
      g.add(d);
    } else if (s.kind === 'barrier') {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.72, s.height, 5), this.accentMat);
      crystal.position.set(cx, s.y + s.height * 0.5, 0);
      crystal.castShadow = true;
      g.add(crystal);
    } else if (s.kind === 'boulder') {
      const sphere = new THREE.Mesh(new THREE.DodecahedronGeometry(s.width * 0.5, 1), this.stoneMat);
      const runeCore = new THREE.Mesh(new THREE.TorusGeometry(s.width * 0.46, 0.07, 6, 12), this.hazardMat);
      sphere.add(runeCore);
      sphere.castShadow = true;
      g.add(sphere);
    } else if (s.kind === 'hazard') {
      const spGeo = new THREE.ConeGeometry(0.36, s.height, 4);
      for (let k = -1; k <= 1; k++) {
        const sp = new THREE.Mesh(spGeo, this.hazardMat);
        sp.position.set(cx + k * 0.55, s.y + s.height * (k === 0 ? 0.5 : 0.36), 0);
        sp.scale.y = k === 0 ? 1.0 : 0.72;
        g.add(sp);
      }
    } else if (s.kind === 'bridge') {
      const slabW = (s.width - 0.5) / 3;
      for (let k = 0; k < 3; k++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(slabW, s.height, 2.8), this.stoneMat);
        slab.position.set(s.x + slabW * 0.5 + k * (slabW + 0.25), s.y + s.height * 0.5, 0);
        slab.receiveShadow = true;
        g.add(slab);
      }
    } else if (s.kind === 'banner') {
      // Matte tapered cloth pennant on dark bronze pole (zero white emissive washout!)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, s.height, 6), this.bronzeMat);
      pole.position.set(s.x, s.y + s.height * 0.5, -1.75);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), this.bronzeMat);
      finial.position.set(s.x, s.y + s.height + 0.16, -1.75);

      const penShape = new THREE.Shape();
      penShape.moveTo(0, 0.32);
      penShape.lineTo(-1.7, 0.14);
      penShape.lineTo(-1.35, 0.0);
      penShape.lineTo(-1.7, -0.18);
      penShape.lineTo(0, -0.32);
      penShape.closePath();
      const flag = new THREE.Mesh(new THREE.ShapeGeometry(penShape), this.bannerMat);
      flag.position.set(s.x, s.y + s.height - 0.42, -1.73);
      g.add(pole, finial, flag);
    } else if (s.kind === 'updraft') {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(s.width * 0.35, s.width * 0.45, s.height, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#A8F5FF',
          transparent: true,
          opacity: 0.12,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      col.position.set(cx, s.y + s.height * 0.5, 0);
      g.add(col);
    }

    return g;
  }

  private buildLandmarkMesh(lm: ScenicLandmark): THREE.Group {
    const g = new THREE.Group();
    const s = lm.scale;
    const z = lm.layer === 'far' ? -25 : -14.5;
    g.position.set(lm.x, lm.y, z);

    if (lm.kind === 'aqueduct' || lm.kind === 'ruinArch') {
      const bays = lm.kind === 'aqueduct' ? 3 : 1;
      const geo = createArchedViaductGeo(bays * 4.4 * s, 14 * s, 1.8 * s, bays);
      const m = new THREE.Mesh(geo, this.stoneMat);
      m.position.set(-bays * 2.2 * s, -5.0 * s, 0);
      g.add(m);
    } else if (lm.kind === 'templeDome') {
      // Atmospheric weathered sandstone/bronze domed sanctuary (never shiny chrome!)
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.6 * s, 6.5 * s, 3.8 * s), this.stoneMat);
      base.position.set(0, 0.2 * s, 0);
      const corn = new THREE.Mesh(new THREE.BoxGeometry(4.95 * s, 0.55 * s, 4.1 * s), this.corniceMat);
      corn.position.set(0, 3.6 * s, 0);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.1 * s, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        this.domeMat
      );
      dome.position.set(0, 3.8 * s, 0);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24 * s, 1.6 * s, 6), this.bronzeMat);
      spire.position.set(0, 6.5 * s, 0);
      g.add(base, corn, dome, spire);
    } else if (lm.kind === 'waterfall') {
      const frame = new THREE.Mesh(createArchedViaductGeo(5.2 * s, 16 * s, 2.0 * s, 1), this.stoneMat);
      frame.position.set(-2.6 * s, -5.5 * s, -0.8);
      const stream = new THREE.Mesh(new THREE.PlaneGeometry(2.3 * s, 18 * s), this.waterfallMat);
      stream.position.set(0, 1.8 * s, 0.25);
      g.add(frame, stream);
    } else if (lm.kind === 'astrolabe' || lm.kind === 'ring') {
      // Subtle antique bronze architectural rings (never blinding white portals!)
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.7 * s, 0.16 * s, 8, 28), this.bronzeMat);
      r1.position.set(0, 4.8 * s, 0);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.8 * s, 0.10 * s, 8, 24), this.bronzeMat);
      r2.position.set(0, 4.8 * s, 0);
      r2.rotation.y = 0.65;
      g.add(r1, r2);
    } else if (lm.kind === 'obelisk' || lm.kind === 'monolithPair') {
      const count = lm.kind === 'monolithPair' ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const h = (k === 0 ? 9.5 : 7.0) * s;
        // Grounded pedestal base extending downward so monoliths never float above sea
        const ped = new THREE.Mesh(new THREE.BoxGeometry(2.0 * s, 6.0 * s, 2.0 * s), this.stoneMat);
        ped.position.set(k * 2.6 * s, -2.5 * s, 0);
        const ob = new THREE.Mesh(new THREE.BoxGeometry(1.25 * s, h, 1.25 * s), this.runeMat);
        ob.position.set(k * 2.6 * s, h * 0.45, 0);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.92 * s, 1.4 * s, 4), this.bronzeMat);
        cap.position.set(k * 2.6 * s, h * 0.95, 0);
        cap.rotation.y = Math.PI * 0.25;
        g.add(ped, ob, cap);
      }
    } else if (lm.kind === 'cypress') {
      // Weathered broken fluted ruin pillar on stepped stone pedestal (no bare cone!)
      const stepBase = new THREE.Mesh(new THREE.BoxGeometry(2.2 * s, 3.2 * s, 2.2 * s), this.stoneMat);
      stepBase.position.set(0, -1.2 * s, 0);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 0.65 * s, 1.55 * s), this.corniceMat);
      plinth.position.set(0, 0.65 * s, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * s, 0.56 * s, 4.4 * s, 10), this.stoneMat);
      col.position.set(0, 3.1 * s, 0);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25 * s, 0.38 * s, 1.25 * s), this.corniceMat);
      cap.position.set(0, 5.35 * s, 0);
      g.add(stepBase, plinth, col, cap);
    } else {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.55 * s, 6.8 * s, 5), this.deepCliffMat);
      sp.position.set(0, -0.5 * s, 0);
      g.add(sp);
    }
    return g;
  }

  update(state: RunState, palette: WorldPalette, worldLeft: number, worldRight: number): void {
    const cam = state.camera;

    // Update Palette-Synced PBR Materials
    this.deepCliffMat.color.set(palette.terrainDeep);
    this.archVoidMat.color.set(palette.id === 'observatory' ? '#050814' : palette.id === 'sanctum' ? '#0B1824' : '#12080A');
    this.runeMat.emissive.set(palette.accent);
    this.accentMat.color.set(palette.accentGlow);
    this.accentMat.emissive.set(palette.accent);
    this.accentMat.emissiveIntensity = state.overdrive ? 1.8 : 1.25;
    this.hazardMat.color.set(palette.hazard);
    this.hazardMat.emissive.set(palette.hazardGlow);
    this.bronzeMat.color.set(palette.id === 'observatory' ? '#707E96' : '#8C6A3D');
    this.domeMat.color.set(palette.id === 'observatory' ? '#2B3A54' : palette.id === 'sanctum' ? '#6D8291' : '#9E6846');
    this.bannerMat.color.set(palette.scarfBase);
    this.waterfallMat.color.set(palette.id === 'sanctum' ? '#7CE8F2' : palette.celestialGlow);

    // Update Camera-Locked Sky Dome
    this.skyMesh.position.set(cam.x, cam.y + 1.5, -105);
    this.skyMat.uniforms.uTime.value = state.time;
    this.skyMat.uniforms.uCamX.value = cam.x;
    this.skyMat.uniforms.uStarAlpha.value = palette.starAlpha;
    this.skyMat.uniforms.uOverdrive.value = state.overdrive ? 1.0 : 0.0;
    this.skyMat.uniforms.uSkyTop.value.set(palette.skyTop);
    this.skyMat.uniforms.uSkyMid.value.set(palette.skyMid);
    this.skyMat.uniforms.uSkyHorizon.value.set(palette.skyHorizon);
    this.skyMat.uniforms.uCelestial.value.set(palette.celestial);
    this.skyMat.uniforms.uCelestialGlow.value.set(palette.celestialGlow);

    // Update 3D Ringed Planet (visible in Twilight Observatory)
    this.planetGroup.visible = palette.starAlpha > 0.35;
    if (this.planetGroup.visible) {
      this.planetGroup.position.set(cam.x - 24, cam.y + 11.5, -78);
      this.planetGroup.rotation.y = state.time * 0.02;
    }

    // Recolor Sculpted Faceted Mountains per world
    if (this.lastMountainWorld !== palette.id) {
      this.lastMountainWorld = palette.id;
      this.recolorMountains(palette);
    }
    const pRates = [0.05, 0.12, 0.22];
    for (let i = 0; i < this.mountains.length; i++) {
      const m = this.mountains[i].mesh;
      const offset = (cam.x * pRates[i]) % 60;
      m.position.x = cam.x - offset;
      m.position.y = cam.y * 0.20;
    }

    // World-Aware Abyss / Reflective Sea strictly below visible terrain spans
    let minSpanY = cam.y - 4.0;
    for (let i = 0; i < state.spans.length; i++) {
      const sp = state.spans[i];
      if (sp.endX < worldLeft - 4 || sp.startX > worldRight + 4) continue;
      for (let k = 0; k < sp.knots.length; k++) {
        if (sp.knots[k].y < minSpanY) minSpanY = sp.knots[k].y;
      }
    }
    const seaY = Math.min(minSpanY - 3.6, cam.y - 8.2);
    this.waterMesh.position.set(cam.x, seaY, -42.4);
    if (palette.id === 'dunes') {
      this.waterMat.color.set('#8F4628');
      this.waterMat.roughness = 0.88;
      this.waterMat.metalness = 0.05;
    } else if (palette.id === 'observatory') {
      this.waterMat.color.set('#071529');
      this.waterMat.roughness = 0.20;
      this.waterMat.metalness = 0.42;
    } else {
      this.waterMat.color.set('#0E314A');
      this.waterMat.roughness = 0.22;
      this.waterMat.metalness = 0.38;
    }
    if (this.waterMat.normalMap) {
      this.waterMat.normalMap.offset.set(state.time * 0.032 + cam.x * 0.008, state.time * 0.018);
    }

    // Sync Terrain Spans
    const seenSpans = new Set<number>();
    for (let i = 0; i < state.spans.length; i++) {
      const sp = state.spans[i];
      if (sp.endX < worldLeft - 10 || sp.startX > worldRight + 14) continue;
      seenSpans.add(sp.id);
      if (!this.spanCache.has(sp.id)) {
        const mesh = this.buildSpanMesh(sp);
        this.spanCache.set(sp.id, mesh);
        this.spanGroup.add(mesh);
      }
    }
    for (const [id, g] of this.spanCache.entries()) {
      if (!seenSpans.has(id)) {
        this.spanGroup.remove(g);
        this.spanCache.delete(id);
      }
    }

    // Sync Structures
    const seenStructs = new Set<number>();
    for (let i = 0; i < state.structures.length; i++) {
      const s = state.structures[i];
      if (s.shattered || s.x + s.width < worldLeft - 10 || s.x > worldRight + 14) continue;
      seenStructs.add(s.id);
      let g = this.structCache.get(s.id);
      if (!g) {
        g = this.buildStructureMesh(s);
        this.structCache.set(s.id, g);
        this.structureGroup.add(g);
      }
      if (s.kind === 'boulder') {
        g.position.set(s.x + s.width * 0.5, s.y + s.width * 0.5, 0);
        g.rotation.z = -(s.rot ?? 0);
      } else if (s.kind === 'bridge' && s.collapsed) {
        g.position.y = -(s.fallOffset ?? 0);
      } else if (s.kind === 'ring' || s.kind === 'gate') {
        g.visible = !s.triggered || s.kind === 'ring';
        g.scale.setScalar(s.triggered ? 0.88 : 1.0);
      }
    }
    for (const [id, g] of this.structCache.entries()) {
      if (!seenStructs.has(id)) {
        this.structureGroup.remove(g);
        this.structCache.delete(id);
      }
    }

    // Sync Scenic Landmarks (SKIP 'fore' layer in 3D so zero black cones clip the bridge!)
    const seenLms = new Set<number>();
    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.layer === 'fore') continue;
      if (lm.x < worldLeft - 26 || lm.x > worldRight + 26) continue;
      const key = Math.round(lm.x * 10) * 10 + (lm.layer === 'far' ? 1 : 2);
      seenLms.add(key);
      if (!this.landmarkCache.has(key)) {
        const g = this.buildLandmarkMesh(lm);
        this.landmarkCache.set(key, g);
        this.landmarkGroup.add(g);
      }
    }
    for (const [key, g] of this.landmarkCache.entries()) {
      if (!seenLms.has(key)) {
        this.landmarkGroup.remove(g);
        this.landmarkCache.delete(key);
      }
    }

    // Sync Shards
    const seenShards = new Set<number>();
    for (let i = 0; i < state.shards.length; i++) {
      const sh = state.shards[i];
      if ((sh.collected && sh.collectAnim >= 1) || sh.x < worldLeft - 6 || sh.x > worldRight + 10) continue;
      seenShards.add(sh.id);
      let m = this.shardCache.get(sh.id);
      if (!m) {
        m = new THREE.Mesh(this.shardGeo, this.accentMat);
        this.shardCache.set(sh.id, m);
        this.shardGroup.add(m);
      }
      const bob = Math.sin(state.time * 3.6 + sh.phase) * 0.16;
      const sc = sh.collected ? Math.max(0.01, 1 - sh.collectAnim) : 1;
      m.position.set(sh.x, sh.y + bob, 0);
      m.rotation.y = state.time * 2.4 + sh.phase;
      m.scale.set(sc * 0.85, sc * 1.38, sc * 0.85);
    }
    for (const [id, m] of this.shardCache.entries()) {
      if (!seenShards.has(id)) {
        this.shardGroup.remove(m);
        this.shardCache.delete(id);
      }
    }

    // Sanctum Finish Gate
    if (state.mode === 'stage' && state.stageLength > 0 && state.stageId !== this.builtFinishStageId) {
      this.finishGateGroup.clear();
      this.builtFinishStageId = state.stageId;
      const gx = state.stageLength;
      const sp = state.spans.find((t) => gx >= t.startX && gx <= t.endX);
      const gy = sp ? sampleSpan(sp, gx).y : 0;
      const arch = new THREE.Mesh(createArchedViaductGeo(6.4, 9.2, 3.2, 1), this.stoneMat);
      arch.position.set(gx - 3.2, gy - 0.2, 0);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.72, 34, 10), this.accentMat);
      beacon.position.set(gx, gy + 17, -1.8);
      this.finishGateGroup.add(arch, beacon);
    } else if (state.mode !== 'stage' && this.builtFinishStageId !== null) {
      this.finishGateGroup.clear();
      this.builtFinishStageId = null;
    }

    // Birds
    for (let i = 0; i < this.birdMeshes.length; i++) {
      const bm = this.birdMeshes[i];
      const b = state.birds[i];
      if (!b || !b.active) {
        bm.root.visible = false;
        continue;
      }
      bm.root.visible = true;
      bm.root.position.set(b.x, b.y, b.z);
      const flap = Math.sin(b.wingPhase) * 0.45;
      bm.lWing.rotation.z = flap;
      bm.rWing.rotation.z = -flap;
      bm.root.scale.setScalar(b.scale * 2.0);
    }

    // Instanced Particles (delicate glowing motes — zero giant diamond wedges!)
    let count = 0;
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const sc = p.size * (p.kind === 'ring' ? 1.6 * (1 - t) + 0.45 : 0.4 + 0.7 * t);
      this.dummyObj.position.set(p.x, p.y, p.kind === 'wind' ? -0.6 : 0.35);
      this.dummyObj.scale.set(
        p.kind === 'wind' ? sc * 0.24 : sc,
        p.kind === 'wind' ? sc * 0.12 : sc,
        p.kind === 'wind' ? 0.12 : sc
      );
      this.dummyObj.rotation.set(0, state.time * 4 + i, p.kind === 'shard' ? i : 0);
      this.dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(count, this.dummyObj.matrix);
      this.tempColor.set(p.color).multiplyScalar(0.55 + t * 0.75);
      this.particleMesh.setColorAt(count, this.tempColor);
      count++;
    }
    this.particleMesh.count = count;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.clearCaches();
    this.skyMat.dispose();
    this.planetMat.dispose();
    this.planetRingMat.dispose();
    this.waterMat.dispose();
    this.stoneMat.dispose();
    this.corniceMat.dispose();
    this.crestMat.dispose();
    this.deepCliffMat.dispose();
    this.archVoidMat.dispose();
    this.runeMat.dispose();
    this.accentMat.dispose();
    this.hazardMat.dispose();
    this.bronzeMat.dispose();
    this.domeMat.dispose();
    this.bannerMat.dispose();
    this.waterfallMat.dispose();
    this.shardGeo.dispose();
    for (const md of this.mountains) {
      md.geo.dispose();
      (md.mesh.material as THREE.Material).dispose();
    }
  }
}
