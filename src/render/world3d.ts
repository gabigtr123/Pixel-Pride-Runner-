import * as THREE from 'three';
import type {
  RunState,
  TerrainSpan,
  WorldId,
  WorldStructure,
} from '../core/types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import { sampleRibbonY, sampleSpan } from '../world/terrain.ts';
import type { WorldTextureSet } from './textures.ts';
import { getArtAssets } from './artAssets.ts';

const VIADUCT_WALL_H = 6.8;
// stone_*.png is 1024x512 (2:1) containing 2 semicircular arches -> 13.6m wide per repeat!
const VIADUCT_TILE_W = VIADUCT_WALL_H * 2.0;

function createTaperedWingGeo(span: number, rootChord: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, rootChord * 0.4);
  s.quadraticCurveTo(span * 0.45, rootChord * 0.95, span, 0.0);
  s.quadraticCurveTo(span * 0.45, -rootChord * 0.15, 0, -rootChord * 0.35);
  s.closePath();
  return new THREE.ShapeGeometry(s, 8);
}

function createSunbeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
    hGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.32, 'rgba(255,255,255,0.45)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
    hGrad.addColorStop(0.68, 'rgba(255,255,255,0.45)');
    hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 128, 256);

    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    vGrad.addColorStop(0.75, 'rgba(255,255,255,0.45)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 128, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pure 2.5D Atmospheric Diorama World Layer:
 * - Plane 1 (z = -54): Full-bleed hand-painted 16:9 world panoramas
 * - Plane 2 (z = -12): Fog-bathed 3D mid-background temple colonnades & obelisks
 * - Plane 3 (z = -4.6): Volumetric diagonal sunbeams / mist shafts / aurora rays
 * - Plane 4 (z = [-1.85, +1.85]): Extruded 2.5D curved viaduct decks with open arches,
 *   tangent-space normal maps, rear arch depth, and glowing bronze fire braziers
 * - Plane 5 (z = +4.6): Low-edge foreground silhouette ruin columns for true 2.5D parallax
 */
export class World3DLayer {
  readonly group = new THREE.Group();
  private readonly art = getArtAssets();

  private readonly panoramaMat: THREE.MeshBasicMaterial;
  private readonly panoramaMesh: THREE.Mesh;
  private readonly hazeMat: THREE.MeshBasicMaterial;
  private readonly hazeMesh: THREE.Mesh;
  private readonly sunbeamTex: THREE.CanvasTexture;
  private readonly sunbeamMat: THREE.MeshBasicMaterial;
  private readonly sunbeamMeshes: THREE.Mesh[] = [];

  private readonly spanGroup = new THREE.Group();
  private readonly structureGroup = new THREE.Group();
  private readonly shardGroup = new THREE.Group();
  private readonly birdGroup = new THREE.Group();
  private readonly finishGateGroup = new THREE.Group();
  private readonly particleMesh: THREE.InstancedMesh;

  private readonly spanCache = new Map<number, THREE.Group>();
  private readonly brazierFlamesBySpan = new Map<number, THREE.Mesh[]>();
  private readonly structCache = new Map<number, THREE.Group>();
  private readonly shardCache = new Map<number, THREE.Mesh>();
  private readonly birdMeshes: Array<{ root: THREE.Group; lWing: THREE.Mesh; rWing: THREE.Mesh }> = [];
  private builtFinishStageId: string | null = null;
  private currentWorldId: WorldId | null = null;
  private lastStateRef: RunState | null = null;

  private readonly viaductFrontMat: THREE.MeshStandardMaterial;
  private readonly viaductBackMat: THREE.MeshStandardMaterial;
  private readonly stoneSolidMat: THREE.MeshStandardMaterial;
  private readonly corniceMat: THREE.MeshStandardMaterial;
  private readonly crestMat: THREE.MeshStandardMaterial;
  private readonly runeMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly hazardMat: THREE.MeshStandardMaterial;
  private readonly bronzeMat: THREE.MeshStandardMaterial;
  private readonly bannerMat: THREE.MeshStandardMaterial;
  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly flameHaloMat: THREE.MeshBasicMaterial;

  private readonly shardGeo = new THREE.OctahedronGeometry(0.32, 0);
  private readonly brazierBaseGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.62, 8);
  private readonly brazierBowlGeo = new THREE.CylinderGeometry(0.42, 0.20, 0.22, 8);
  private readonly brazierFlameGeo = new THREE.OctahedronGeometry(0.20, 0);
  private readonly brazierHaloGeo = new THREE.SphereGeometry(0.46, 8, 8);
  private readonly dummyObj = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();

  constructor(tex: WorldTextureSet) {
    this.art.preloadThreeTextures();

    // Hand-painted 16:9 World Panorama (unaffected by fog so art stays razor-crisp!)
    this.panoramaMat = new THREE.MeshBasicMaterial({
      map: this.art.getBgTexture('dunes'),
      depthWrite: false,
      fog: false,
    });
    this.panoramaMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.panoramaMat);
    this.panoramaMesh.renderOrder = -20;
    this.group.add(this.panoramaMesh);

    // Subtle mid-depth atmospheric depth veil separating panorama from 3D viaduct planes
    this.hazeMat = new THREE.MeshBasicMaterial({
      color: '#F5A562',
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
      fog: false,
    });
    this.hazeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.hazeMat);
    this.hazeMesh.renderOrder = -12;
    this.group.add(this.hazeMesh);

    // Volumetric diagonal light shafts (soft additive feathered rays drifting behind viaduct)
    this.sunbeamTex = createSunbeamTexture();
    this.sunbeamMat = new THREE.MeshBasicMaterial({
      map: this.sunbeamTex,
      color: '#FFD998',
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const beamGeo = new THREE.PlaneGeometry(4.8, 22);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(beamGeo, this.sunbeamMat);
      m.rotation.z = -0.34;
      m.renderOrder = -4;
      this.group.add(m);
      this.sunbeamMeshes.push(m);
    }

    this.flameMat = new THREE.MeshBasicMaterial({
      color: '#FFF0B0',
      transparent: true,
      opacity: 0.96,
    });
    this.flameHaloMat = new THREE.MeshBasicMaterial({
      color: '#FFB84D',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Painted transparent arched viaduct stone + tangent-space normal map
    this.viaductFrontMat = new THREE.MeshStandardMaterial({
      map: this.art.getStoneTexture('dunes'),
      normalMap: this.art.getStoneNormalTexture('dunes'),
      normalScale: new THREE.Vector2(1.15, 1.15),
      transparent: true,
      alphaTest: 0.16,
      roughness: 0.84,
      metalness: 0.05,
      emissive: '#FFFFFF',
      emissiveMap: this.art.getStoneTexture('dunes'),
      emissiveIntensity: 0.14,
      side: THREE.DoubleSide,
    });

    // Recessed rear viaduct arch plane for genuine 2.5D architectural depth inside arches!
    this.viaductBackMat = new THREE.MeshStandardMaterial({
      map: this.art.getStoneTexture('dunes'),
      color: '#6C6470',
      transparent: true,
      alphaTest: 0.16,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    this.stoneSolidMat = new THREE.MeshStandardMaterial({
      map: tex.stoneMap,
      bumpMap: tex.stoneBump,
      bumpScale: 0.12,
      roughnessMap: tex.stoneRoughness,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.corniceMat = new THREE.MeshStandardMaterial({
      map: tex.corniceMap,
      bumpMap: tex.corniceBump,
      bumpScale: 0.14,
      roughness: 0.78,
      metalness: 0.12,
    });
    this.crestMat = new THREE.MeshStandardMaterial({
      map: tex.crestMap,
      bumpMap: tex.crestBump,
      bumpScale: 0.10,
      roughness: 0.76,
      metalness: 0.08,
    });
    this.runeMat = new THREE.MeshStandardMaterial({
      map: tex.runeMap,
      emissiveMap: tex.runeEmissive,
      bumpMap: tex.runeBump,
      bumpScale: 0.16,
      emissive: '#38F2FF',
      emissiveIntensity: 1.55,
      roughness: 0.50,
      metalness: 0.25,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: '#FFE08A',
      emissive: '#FFBE0B',
      emissiveIntensity: 1.35,
      roughness: 0.26,
      metalness: 0.42,
    });
    this.hazardMat = new THREE.MeshStandardMaterial({
      color: '#1E0A10',
      emissive: '#FF4D4D',
      emissiveIntensity: 1.25,
      roughness: 0.30,
      metalness: 0.60,
    });
    this.bronzeMat = new THREE.MeshStandardMaterial({
      color: '#96703E',
      roughness: 0.44,
      metalness: 0.45,
      emissive: '#221406',
      emissiveIntensity: 0.12,
    });
    this.bannerMat = new THREE.MeshStandardMaterial({
      color: '#D92638',
      roughness: 0.76,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    this.group.add(
      this.spanGroup,
      this.structureGroup,
      this.shardGroup,
      this.finishGateGroup,
      this.birdGroup
    );

    // Sleek Tapered Silhouetted Gliding Birds
    const birdMat = new THREE.MeshBasicMaterial({
      color: '#1E1624',
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
    });
    const lWingGeo = createTaperedWingGeo(-0.68, 0.14);
    const rWingGeo = createTaperedWingGeo(0.68, 0.14);
    for (let i = 0; i < 18; i++) {
      const root = new THREE.Group();
      const lWing = new THREE.Mesh(lWingGeo, birdMat);
      const rWing = new THREE.Mesh(rWingGeo, birdMat);
      root.add(lWing, rWing);
      root.visible = false;
      this.birdGroup.add(root);
      this.birdMeshes.push({ root, lWing, rWing });
    }

    // Soft Glowing Particle Motes (gold dust / turquoise mist / stardust)
    const pGeo = new THREE.SphereGeometry(0.22, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, 260);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.group.add(this.particleMesh);
  }

  applyTextures(tex: WorldTextureSet, worldId: WorldId): void {
    const bgTex = this.art.getBgTexture(worldId);
    const stoneTex = this.art.getStoneTexture(worldId);
    const stoneNorm = this.art.getStoneNormalTexture(worldId);

    this.panoramaMat.map = bgTex;
    this.panoramaMat.needsUpdate = true;

    this.viaductFrontMat.map = stoneTex;
    this.viaductFrontMat.emissiveMap = stoneTex;
    this.viaductFrontMat.normalMap = stoneNorm;
    this.viaductFrontMat.needsUpdate = true;

    this.viaductBackMat.map = stoneTex;
    this.viaductBackMat.needsUpdate = true;

    this.stoneSolidMat.map = tex.stoneMap;
    this.stoneSolidMat.bumpMap = tex.stoneBump;
    this.stoneSolidMat.roughnessMap = tex.stoneRoughness;
    this.stoneSolidMat.needsUpdate = true;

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

    if (this.currentWorldId !== worldId) {
      this.currentWorldId = worldId;
      this.clearCaches();
    }
  }

  private disposeGroupGeometries(group: THREE.Group): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const g = obj.geometry;
        if (
          g &&
          g !== this.shardGeo &&
          g !== this.brazierBaseGeo &&
          g !== this.brazierBowlGeo &&
          g !== this.brazierFlameGeo &&
          g !== this.brazierHaloGeo
        ) {
          g.dispose();
        }
      }
    });
  }

  private clearCaches(): void {
    for (const g of this.spanCache.values()) {
      this.spanGroup.remove(g);
      this.disposeGroupGeometries(g);
    }
    this.spanCache.clear();
    this.brazierFlamesBySpan.clear();
    for (const g of this.structCache.values()) {
      this.structureGroup.remove(g);
      this.disposeGroupGeometries(g);
    }
    this.structCache.clear();
    for (const m of this.shardCache.values()) this.shardGroup.remove(m);
    this.shardCache.clear();
    this.disposeGroupGeometries(this.finishGateGroup);
    this.finishGateGroup.clear();
    this.builtFinishStageId = null;
  }

  /**
   * Builds a 2.5D curved viaduct span:
   * - Top walkable flagstone deck (3.7m deep in Z so perspective reveals sunlit masonry top!)
   * - Front transparent arched viaduct face (`stone_*.png` + normal map) at z = +1.85
   * - Recessed rear transparent arched viaduct face at z = -1.85 for genuine 3D arch depth!
   */
  private buildSpanMesh(span: TerrainSpan): THREE.Group {
    const g = new THREE.Group();
    const step = 1.25;
    const len = span.endX - span.startX;
    const segs = Math.max(4, Math.ceil(len / step));
    const dx = len / segs;

    const topPos: number[] = [];
    const topUv: number[] = [];
    const topIdx: number[] = [];

    const frontPos: number[] = [];
    const frontUv: number[] = [];
    const frontIdx: number[] = [];

    const backPos: number[] = [];
    const backUv: number[] = [];
    const backIdx: number[] = [];

    const zF = 1.85;
    const zB = -1.85;

    for (let i = 0; i <= segs; i++) {
      const x = i === segs ? span.endX : span.startX + i * dx;
      const y = sampleSpan(span, x).y;
      const uStone = x / VIADUCT_TILE_W;

      // Top walkable flagstone deck
      topPos.push(x, y, zB, x, y, zF);
      topUv.push(x * 0.28, 0, x * 0.28, 1);
      if (i < segs) {
        const a = i * 2;
        topIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }

      // Front carved arched viaduct wall (v=1 top cornice, v=0 open arch bottom!)
      frontPos.push(x, y - VIADUCT_WALL_H, zF, x, y + 0.02, zF);
      frontUv.push(uStone, 0, uStone, 1);
      if (i < segs) {
        const a = i * 2;
        frontIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }

      // Rear recessed arched viaduct wall for true 3D depth parallax through open arches
      backPos.push(x, y - VIADUCT_WALL_H, zB, x, y + 0.02, zB);
      backUv.push(uStone, 0, uStone, 1);
      if (i < segs) {
        const a = i * 2;
        backIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
    topGeo.setIndex(topIdx);
    topGeo.computeVertexNormals();
    const topMesh = new THREE.Mesh(topGeo, this.crestMat);
    topMesh.receiveShadow = true;

    const frontGeo = new THREE.BufferGeometry();
    frontGeo.setAttribute('position', new THREE.Float32BufferAttribute(frontPos, 3));
    frontGeo.setAttribute('uv', new THREE.Float32BufferAttribute(frontUv, 2));
    frontGeo.setIndex(frontIdx);
    frontGeo.computeVertexNormals();
    const frontMesh = new THREE.Mesh(frontGeo, this.viaductFrontMat);
    frontMesh.receiveShadow = true;

    const backGeo = new THREE.BufferGeometry();
    backGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
    backGeo.setAttribute('uv', new THREE.Float32BufferAttribute(backUv, 2));
    backGeo.setIndex(backIdx);
    backGeo.computeVertexNormals();
    const backMesh = new THREE.Mesh(backGeo, this.viaductBackMat);

    // Subtle stone end-buttresses capping gap edges cleanly
    const sy0 = sampleSpan(span, span.startX).y;
    const sy1 = sampleSpan(span, span.endX).y;
    const capGeo = new THREE.BoxGeometry(0.42, VIADUCT_WALL_H, zF - zB + 0.04);
    const cap0 = new THREE.Mesh(capGeo, this.stoneSolidMat);
    cap0.position.set(span.startX + 0.16, sy0 - VIADUCT_WALL_H * 0.5, 0);
    const cap1 = new THREE.Mesh(capGeo, this.stoneSolidMat);
    cap1.position.set(span.endX - 0.16, sy1 - VIADUCT_WALL_H * 0.5, 0);

    // Sculpted 3D back-edge temple braziers every 14.5m along the viaduct for warm depth rhythm
    const flames: THREE.Mesh[] = [];
    const brazierStep = 14.5;
    const firstBx = Math.ceil((span.startX + 4.0) / brazierStep) * brazierStep;
    for (let bx = firstBx; bx <= span.endX - 4.0; bx += brazierStep) {
      const by = sampleSpan(span, bx).y;
      const base = new THREE.Mesh(this.brazierBaseGeo, this.crestMat);
      base.position.set(bx, by + 0.31, -1.68);
      const bowl = new THREE.Mesh(this.brazierBowlGeo, this.bronzeMat);
      bowl.position.set(bx, by + 0.72, -1.68);
      const flame = new THREE.Mesh(this.brazierFlameGeo, this.flameMat);
      flame.position.set(bx, by + 1.02, -1.68);
      flame.scale.set(0.85, 1.45, 0.85);
      const halo = new THREE.Mesh(this.brazierHaloGeo, this.flameHaloMat);
      halo.position.set(bx, by + 1.04, -1.68);
      g.add(base, bowl, flame, halo);
      flames.push(flame);
    }
    this.brazierFlamesBySpan.set(span.id, flames);

    g.add(backMesh, topMesh, frontMesh, cap0, cap1);
    return g;
  }

  private buildStructureMesh(s: WorldStructure): THREE.Group {
    const g = new THREE.Group();
    const cx = s.x + s.width * 0.5;

    if (s.kind === 'platform') {
      // Sleek carved floating temple bridge deck (never blocks lower path with a 6.8m wall!)
      const deck = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.24, 0.34, 3.25), this.crestMat);
      deck.position.set(cx, s.y + s.height - 0.17, 0);
      deck.receiveShadow = true;

      const frieze = new THREE.Mesh(new THREE.BoxGeometry(s.width - 0.1, 0.44, 2.85), this.corniceMat);
      frieze.position.set(cx, s.y + s.height - 0.56, 0);

      const underTrim = new THREE.Mesh(new THREE.BoxGeometry(s.width - 0.6, 0.14, 2.35), this.bronzeMat);
      underTrim.position.set(cx, s.y + s.height - 0.85, 0);

      const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(s.width - 1.2, 0.08, 1.6), this.accentMat);
      runeStrip.position.set(cx, s.y + s.height - 0.96, 0);

      const bracketGeo = new THREE.BoxGeometry(0.65, 0.95, 2.55);
      const bL = new THREE.Mesh(bracketGeo, this.stoneSolidMat);
      bL.position.set(s.x + 0.45, s.y + s.height - 0.62, 0);
      const bR = new THREE.Mesh(bracketGeo, this.stoneSolidMat);
      bR.position.set(s.x + s.width - 0.45, s.y + s.height - 0.62, 0);
      g.add(deck, frieze, underTrim, runeStrip, bL, bR);
    } else if (s.kind === 'arch') {
      // Low slide-under carved stone lintel & flanking columns matching exact physics bounds
      const clearance = s.clearance ?? 1.2;
      const lintelH = Math.max(0.55, s.height - clearance);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(s.width, lintelH, 2.9), this.stoneSolidMat);
      lintel.position.set(cx, s.y + clearance + lintelH * 0.5, 0);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.3, 0.28, 3.15), this.corniceMat);
      cornice.position.set(cx, s.y + s.height - 0.12, 0);
      const pGeo = new THREE.BoxGeometry(0.78, clearance + 0.4, 0.78);
      const pL = new THREE.Mesh(pGeo, this.stoneSolidMat);
      pL.position.set(s.x + 0.42, s.y + clearance * 0.5, -1.45);
      const pR = new THREE.Mesh(pGeo, this.stoneSolidMat);
      pR.position.set(s.x + s.width - 0.42, s.y + clearance * 0.5, -1.45);
      g.add(lintel, cornice, pL, pR);
    } else if (s.kind === 'monolith') {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.75, 4.2, 2.1), this.stoneSolidMat);
      plinth.position.set(cx, s.y - 2.0, 0);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.4, 0.34, 1.9), this.corniceMat);
      trim.position.set(cx, s.y + 0.12, 0);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(s.width, s.height + 0.35, 1.55), this.runeMat);
      shaft.position.set(cx, s.y + s.height * 0.5 + 0.14, 0);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(s.width * 0.64, 0.95, 4), this.bronzeMat);
      cap.position.set(cx, s.y + s.height + 0.75, 0);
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

      const postGeo = new THREE.CylinderGeometry(0.16, 0.24, 14, 8);
      const p0 = new THREE.Mesh(postGeo, this.stoneSolidMat);
      p0.position.set(s.x, s.y - 7, 0);
      const p1 = new THREE.Mesh(postGeo, this.stoneSolidMat);
      p1.position.set(s.x + s.width, endY - 7, 0);
      const orbGeo = new THREE.OctahedronGeometry(0.36, 0);
      const o0 = new THREE.Mesh(orbGeo, this.accentMat);
      o0.position.set(s.x, s.y, 0);
      const o1 = new THREE.Mesh(orbGeo, this.accentMat);
      o1.position.set(s.x + s.width, endY, 0);
      g.add(p0, p1, o0, o1);
    } else if (s.kind === 'bounce') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.50, 0.38, 16), this.stoneSolidMat);
      base.position.set(cx, s.y + 0.16, 0);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.10, 8, 24), this.accentMat);
      glow.rotation.x = Math.PI * 0.5;
      glow.position.set(cx, s.y + 0.40, 0);
      g.add(base, glow);
    } else if (s.kind === 'ring') {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(s.height * 0.5, 0.14, 10, 28), this.bronzeMat);
      torus.rotation.y = Math.PI * 0.34;
      torus.position.set(cx, s.y + s.height * 0.5, 0);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(s.height * 0.44, 0.055, 8, 24), this.accentMat);
      inner.rotation.y = Math.PI * 0.34;
      inner.position.set(cx, s.y + s.height * 0.5, 0);
      g.add(torus, inner);
    } else if (s.kind === 'gate') {
      const d = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.13, 6, 4), this.accentMat);
      d.position.set(cx, s.y + s.height * 0.5, 0);
      d.rotation.y = Math.PI * 0.34;
      g.add(d);
    } else if (s.kind === 'barrier') {
      // Sculpted faceted crystal barrier cluster on a bronze socket
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.32, 6), this.bronzeMat);
      base.position.set(cx, s.y + 0.16, 0);
      const mainCrystal = new THREE.Mesh(new THREE.ConeGeometry(0.56, s.height, 6), this.accentMat);
      mainCrystal.position.set(cx, s.y + s.height * 0.5 + 0.1, 0);
      const sideL = new THREE.Mesh(new THREE.ConeGeometry(0.34, s.height * 0.68, 5), this.accentMat);
      sideL.position.set(cx - 0.38, s.y + s.height * 0.36, 0.14);
      sideL.rotation.z = 0.24;
      const sideR = new THREE.Mesh(new THREE.ConeGeometry(0.32, s.height * 0.62, 5), this.accentMat);
      sideR.position.set(cx + 0.38, s.y + s.height * 0.32, -0.14);
      sideR.rotation.z = -0.26;
      g.add(base, mainCrystal, sideL, sideR);
    } else if (s.kind === 'boulder') {
      const sphere = new THREE.Mesh(new THREE.DodecahedronGeometry(s.width * 0.5, 1), this.stoneSolidMat);
      const runeCore = new THREE.Mesh(new THREE.TorusGeometry(s.width * 0.46, 0.07, 6, 12), this.hazardMat);
      sphere.add(runeCore);
      g.add(sphere);
    } else if (s.kind === 'hazard') {
      // Sculpted obsidian iron plinth + jagged asymmetric crimson-ember thorns
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(s.width * 0.94, 0.24, 1.45), this.stoneSolidMat);
      plinth.position.set(cx, s.y + 0.12, 0);
      g.add(plinth);
      const offsets = [
        { dx: -0.62, h: 0.72, rz: 0.22, z: 0.18 },
        { dx: -0.22, h: 0.92, rz: 0.08, z: -0.14 },
        { dx: 0.14, h: 1.05, rz: -0.05, z: 0.12 },
        { dx: 0.58, h: 0.76, rz: -0.24, z: -0.16 },
      ];
      for (let k = 0; k < offsets.length; k++) {
        const o = offsets[k];
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.24, s.height * o.h, 5), this.hazardMat);
        sp.position.set(cx + o.dx, s.y + 0.18 + s.height * o.h * 0.45, o.z);
        sp.rotation.z = o.rz;
        g.add(sp);
      }
    } else if (s.kind === 'bridge') {
      const slabW = (s.width - 0.5) / 3;
      for (let k = 0; k < 3; k++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(slabW, s.height, 2.8), this.stoneSolidMat);
        slab.position.set(s.x + slabW * 0.5 + k * (slabW + 0.25), s.y + s.height * 0.5, 0);
        slab.receiveShadow = true;
        g.add(slab);
      }
    } else if (s.kind === 'banner') {
      // Ornate bronze war-standard with golden crossbar & gently swaying silk cloth
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, s.height, 8), this.bronzeMat);
      pole.position.set(s.x, s.y + s.height * 0.5, -1.55);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 6), this.bronzeMat);
      crossbar.rotation.z = Math.PI * 0.5;
      crossbar.position.set(s.x, s.y + s.height - 0.22, -1.53);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), this.accentMat);
      finial.position.set(s.x, s.y + s.height + 0.16, -1.55);

      const clothShape = new THREE.Shape();
      clothShape.moveTo(-0.36, 0);
      clothShape.lineTo(0.36, 0);
      clothShape.lineTo(0.32, -1.42);
      clothShape.lineTo(0, -1.78);
      clothShape.lineTo(-0.32, -1.42);
      clothShape.closePath();
      const flag = new THREE.Mesh(new THREE.ShapeGeometry(clothShape, 4), this.bannerMat);
      flag.name = 'banner-cloth';
      flag.position.set(s.x, s.y + s.height - 0.24, -1.51);
      g.add(pole, crossbar, finial, flag);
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

  update(
    state: RunState,
    palette: WorldPalette,
    worldLeft: number,
    worldRight: number,
    camAspect: number,
    camDistZ: number
  ): void {
    if (state !== this.lastStateRef) {
      this.lastStateRef = state;
      this.clearCaches();
    }

    const cam = state.camera;

    // Update Palette-Synced Materials (color-graded to blend seamlessly with painted horizons)
    this.viaductFrontMat.color.set(
      palette.id === 'observatory' ? '#7E95BD' : palette.id === 'sanctum' ? '#92B2BF' : '#BD7C60'
    );
    this.viaductFrontMat.emissiveIntensity = palette.id === 'observatory' ? 0.14 : 0.07;
    this.viaductBackMat.color.set(
      palette.id === 'observatory' ? '#2A3650' : palette.id === 'sanctum' ? '#485C68' : '#5E4039'
    );
    this.runeMat.emissive.set(palette.accent);
    this.accentMat.color.set(palette.accentGlow);
    this.accentMat.emissive.set(palette.accent);
    this.accentMat.emissiveIntensity = state.overdrive ? 1.85 : 1.35;
    this.hazardMat.color.set(palette.hazard);
    this.hazardMat.emissive.set(palette.hazardGlow);
    this.bronzeMat.color.set(palette.id === 'observatory' ? '#7B8CA8' : '#96703E');
    this.bannerMat.color.set(
      palette.id === 'observatory' ? '#1E5B7A' : palette.id === 'sanctum' ? '#A83232' : '#9E222E'
    );

    // Position & Aspect-Cover-Scale the Hand-Painted 16:9 World Panorama at z = -54
    const bgZ = -54;
    const distFromCam = camDistZ - bgZ;
    const visH = cam.viewHeight * (distFromCam / Math.max(1, camDistZ));
    const visW = visH * camAspect;
    const artAspect = 16 / 9;
    const zoom = 1.16;
    let planeW = visW * zoom;
    let planeH = planeW / artAspect;
    if (planeH < visH * zoom) {
      planeH = visH * zoom;
      planeW = planeH * artAspect;
    }

    // Gentle smooth horizontal & vertical parallax pan inside the 16% overscan margin
    const maxPanX = Math.max(0.5, (planeW - visW) * 0.42);
    const panX = -Math.sin(cam.x * 0.0042) * maxPanX;
    const maxPanY = Math.max(0.4, (planeH - visH) * 0.35);
    const panY = Math.max(-maxPanY, Math.min(maxPanY, -cam.y * 0.14));

    this.panoramaMesh.scale.set(planeW, planeH, 1);
    this.panoramaMesh.position.set(cam.x + panX, cam.y + 0.45 + panY, bgZ);

    // Subtle atmospheric depth veil at z = -18
    const hazeZ = -18;
    const hDist = camDistZ - hazeZ;
    const hH = cam.viewHeight * (hDist / Math.max(1, camDistZ)) * 1.25;
    const hW = hH * camAspect;
    this.hazeMesh.scale.set(hW, hH, 1);
    this.hazeMesh.position.set(cam.x, cam.y, hazeZ);
    this.hazeMat.color.set(
      palette.id === 'dunes' ? '#F29A52' : palette.id === 'sanctum' ? '#7CE2F2' : '#1B3A63'
    );
    this.hazeMat.opacity = state.overdrive ? 0.10 : 0.05;

    // Volumetric diagonal light shafts drifting across the 2.5D depth space
    this.sunbeamMat.color.set(
      palette.id === 'observatory' ? '#6EE7F8' : palette.id === 'sanctum' ? '#B8F6FF' : '#FFE09E'
    );
    this.sunbeamMat.opacity = state.overdrive ? 0.15 : palette.id === 'observatory' ? 0.09 : 0.11;
    const beamSpacing = 13.5;
    const baseBeamIdx = Math.floor(cam.x / beamSpacing) - 2;
    for (let i = 0; i < this.sunbeamMeshes.length; i++) {
      const slot = baseBeamIdx + i;
      const bm = this.sunbeamMeshes[i];
      const sway = Math.sin(state.time * 0.45 + slot * 1.3) * 0.85;
      bm.position.set(slot * beamSpacing + sway, cam.y + 3.4, -4.8 - (i % 2) * 1.6);
      bm.scale.set(0.85 + (Math.abs(slot) % 3) * 0.28, 1.0, 1.0);
    }

    // Brazier flame & halo color sync
    this.flameMat.color.set(
      palette.id === 'observatory' ? '#B8FFFF' : palette.id === 'sanctum' ? '#D6FCFF' : '#FFF1B8'
    );
    this.flameHaloMat.color.set(
      palette.id === 'observatory' ? '#38F2FF' : palette.id === 'sanctum' ? '#5CE6FF' : '#FFAD33'
    );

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
      const flames = this.brazierFlamesBySpan.get(sp.id);
      if (flames) {
        for (let f = 0; f < flames.length; f++) {
          const fl = flames[f];
          const phase = state.time * 9.5 + fl.position.x * 0.7;
          fl.rotation.y = state.time * 2.2 + f;
          fl.scale.set(
            0.78 + Math.sin(phase) * 0.12,
            1.35 + Math.cos(phase * 1.3) * 0.28,
            0.78 + Math.sin(phase) * 0.12
          );
        }
      }
    }
    for (const [id, g] of this.spanCache.entries()) {
      if (!seenSpans.has(id)) {
        this.spanGroup.remove(g);
        this.spanCache.delete(id);
        this.brazierFlamesBySpan.delete(id);
      }
    }

    // Sync Interactive Structures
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
      } else if (s.kind === 'banner') {
        const cloth = g.getObjectByName('banner-cloth');
        if (cloth) {
          const gust = 0.08 + (s.ripple ?? 0) * 0.35;
          cloth.rotation.x = Math.sin(state.time * 4.2 + s.x * 0.4) * gust;
          cloth.rotation.z = Math.cos(state.time * 3.1 + s.x * 0.3) * (gust * 0.65);
        }
      }
    }
    for (const [id, g] of this.structCache.entries()) {
      if (!seenStructs.has(id)) {
        this.structureGroup.remove(g);
        this.disposeGroupGeometries(g);
        this.structCache.delete(id);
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

    // Monumental Sanctum Finish Portal Archway
    if (state.mode === 'stage' && state.stageLength > 0 && state.stageId !== this.builtFinishStageId) {
      this.disposeGroupGeometries(this.finishGateGroup);
      this.finishGateGroup.clear();
      this.builtFinishStageId = state.stageId;
      const gx = state.stageLength;
      const sp = state.spans.find((t) => gx >= t.startX && gx <= t.endX);
      const gy = sp ? sampleSpan(sp, gx).y : 0;

      const plinthGeo = new THREE.BoxGeometry(1.65, 0.9, 2.7);
      const pillarGeo = new THREE.BoxGeometry(1.05, 7.6, 2.1);
      const pL = new THREE.Mesh(pillarGeo, this.runeMat);
      pL.position.set(gx - 2.3, gy + 4.4, 0);
      const pR = new THREE.Mesh(pillarGeo, this.runeMat);
      pR.position.set(gx + 2.3, gy + 4.4, 0);
      const plL = new THREE.Mesh(plinthGeo, this.stoneSolidMat);
      plL.position.set(gx - 2.3, gy + 0.45, 0);
      const plR = new THREE.Mesh(plinthGeo, this.stoneSolidMat);
      plR.position.set(gx + 2.3, gy + 0.45, 0);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.05, 2.75), this.corniceMat);
      lintel.position.set(gx, gy + 8.6, 0);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.65, 2.3), this.bronzeMat);
      crown.position.set(gx, gy + 9.4, 0);
      const portalVeil = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 7.6),
        this.flameHaloMat
      );
      portalVeil.position.set(gx, gy + 4.2, -0.15);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 28, 10), this.accentMat);
      beacon.position.set(gx, gy + 15, -1.6);
      this.finishGateGroup.add(plL, plR, pL, pR, lintel, crown, portalVeil, beacon);
    } else if (state.mode !== 'stage' && this.builtFinishStageId !== null) {
      this.disposeGroupGeometries(this.finishGateGroup);
      this.finishGateGroup.clear();
      this.builtFinishStageId = null;
    }

    // Gliding Birds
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
      bm.root.scale.setScalar(b.scale * 1.28);
    }

    // Instanced Glowing Particles
    let count = 0;
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const sc = p.size * (p.kind === 'ring' ? 1.5 * (1 - t) + 0.45 : 0.38 + 0.68 * t);
      const zDepth = p.kind === 'wind' ? -0.8 : p.kind === 'ember' || p.kind === 'petal' ? (i % 3 === 0 ? 2.6 : -0.4) : 0.35;
      this.dummyObj.position.set(p.x, p.y, zDepth);
      this.dummyObj.scale.set(
        p.kind === 'wind' ? sc * 0.24 : sc,
        p.kind === 'wind' ? sc * 0.12 : sc,
        p.kind === 'wind' ? 0.12 : sc
      );
      this.dummyObj.rotation.set(0, state.time * 4 + i, p.kind === 'shard' ? i : 0);
      this.dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(count, this.dummyObj.matrix);
      this.tempColor.set(p.color).multiplyScalar(0.6 + t * 0.7);
      this.particleMesh.setColorAt(count, this.tempColor);
      count++;
    }
    this.particleMesh.count = count;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.clearCaches();
    this.panoramaMat.dispose();
    this.hazeMat.dispose();
    this.sunbeamTex.dispose();
    this.sunbeamMat.dispose();
    this.flameMat.dispose();
    this.flameHaloMat.dispose();
    this.viaductFrontMat.dispose();
    this.viaductBackMat.dispose();
    this.stoneSolidMat.dispose();
    this.corniceMat.dispose();
    this.crestMat.dispose();
    this.runeMat.dispose();
    this.accentMat.dispose();
    this.hazardMat.dispose();
    this.bronzeMat.dispose();
    this.bannerMat.dispose();
    this.shardGeo.dispose();
    this.brazierBaseGeo.dispose();
    this.brazierBowlGeo.dispose();
    this.brazierFlameGeo.dispose();
    this.brazierHaloGeo.dispose();
  }
}
