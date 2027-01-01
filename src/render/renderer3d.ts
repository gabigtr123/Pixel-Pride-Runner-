import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { RunState, WorldId } from '../core/types.ts';
import { sampleEndlessPalette, WORLD_PALETTES, type WorldPalette } from '../world/palettes.ts';
import { createSharedVfxTextures, createWorldTextures, type SharedVfxTextures, type WorldTextureSet } from './textures.ts';
import { Hero3DRig } from './hero3d.ts';
import { Enemies3DLayer } from './enemies3d.ts';
import { World3DLayer } from './world3d.ts';

function getActivePalette(state: RunState): WorldPalette {
  if (state.mode === 'endless' && !state.isTitleDemo) {
    return sampleEndlessPalette(state.skyCycle);
  }
  return WORLD_PALETTES[state.worldId];
}

/**
 * Real Three.js 3D Action-Runner Engine (Monument3DRenderer):
 * ACES Filmic tone mapping + PMREM RoomEnvironment reflections + PCF soft shadows +
 * EffectComposer with calibrated UnrealBloomPass (threshold 0.88, crisp dark silhouettes).
 */
export class Monument3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private heroLight: THREE.PointLight;

  private vfxTextures: SharedVfxTextures;
  private worldTextures: WorldTextureSet;
  private activeWorldId: WorldId;

  private worldLayer: World3DLayer;
  private heroRig: Hero3DRig;
  private enemiesLayer: Enemies3DLayer;

  private cssW = 0;
  private cssH = 0;
  private dpr = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#B85A34', 0.008);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.16;

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 220);

    // Dramatic split-tone lighting (zero white ceiling washout!)
    this.hemiLight = new THREE.HemisphereLight('#FFD6A5', '#121020', 0.56);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFE2B0', 1.95);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -16;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.heroLight = new THREE.PointLight('#FFBE0B', 0.8, 9, 2.0);
    this.scene.add(this.heroLight);

    // Procedural PBR textures + modular scene layers
    this.vfxTextures = createSharedVfxTextures();
    this.activeWorldId = 'dunes';
    this.worldTextures = createWorldTextures('dunes');

    this.worldLayer = new World3DLayer(this.worldTextures);
    this.heroRig = new Hero3DRig(this.vfxTextures);
    this.enemiesLayer = new Enemies3DLayer(this.vfxTextures);

    this.scene.add(
      this.worldLayer.group,
      this.heroRig.trailGroup,
      this.heroRig.group,
      this.enemiesLayer.group
    );

    // Post-processing pipeline (calibrated bloom: only true emissives glow!)
    const w = Math.max(1, canvas.clientWidth || 1280);
    const h = Math.max(1, canvas.clientHeight || 720);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.30, 0.36, 0.96);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.resize(w, h);
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    if (this.cssW === safeW && this.cssH === safeH && this.dpr === dpr) return;
    this.cssW = safeW;
    this.cssH = safeH;
    this.dpr = dpr;

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(safeW, safeH, false);
    this.composer.setSize(safeW, safeH);
    this.bloomPass.resolution.set(safeW, safeH);
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
  }

  render(state: RunState): void {
    const palette = getActivePalette(state);

    // Swap procedural PBR world texture atlas cleanly when switching worlds
    if (this.activeWorldId !== state.worldId) {
      const nextTex = createWorldTextures(state.worldId);
      this.worldLayer.applyTextures(nextTex, state.worldId);
      this.worldTextures.dispose();
      this.worldTextures = nextTex;
      this.activeWorldId = state.worldId;
    }

    // Update Fog & Lighting per world
    if (this.scene.fog instanceof THREE.FogExp2) {
      if (state.worldId === 'observatory') {
        this.scene.fog.color.set('#0A142B');
        this.scene.fog.density = 0.0085;
      } else if (state.worldId === 'dunes') {
        this.scene.fog.color.set('#B85A34');
        this.scene.fog.density = 0.008;
      } else {
        this.scene.fog.color.set('#2E6A85');
        this.scene.fog.density = 0.0075;
      }
    }
    this.hemiLight.color.set(state.worldId === 'observatory' ? '#3E6B8F' : palette.skyHorizon);
    this.hemiLight.groundColor.set(palette.terrainDeep);
    this.hemiLight.intensity = state.worldId === 'observatory' ? 0.38 : 0.56;
    this.sunLight.color.set(palette.celestialGlow);
    this.sunLight.intensity = state.worldId === 'observatory' ? 1.35 : 1.95;

    // Camera parity with 2D viewHeight + subtle heroic 3/4 lateral perspective + Dutch roll
    const cam = state.camera;
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const distZ = (cam.viewHeight * 0.5) / Math.tan(fovRad * 0.5);
    const shakeX = cam.shake > 0 ? Math.sin(state.time * 58) * cam.shake * 0.25 : 0;
    const shakeY = cam.shake > 0 ? Math.cos(state.time * 67) * cam.shake * 0.18 : 0;

    this.camera.position.set(cam.x - 1.1 + shakeX, cam.y + 0.85 + shakeY, distZ);
    this.camera.lookAt(cam.x + 0.2 + shakeX, cam.y + 0.15 + shakeY, 0);
    this.camera.rotateZ(cam.roll);

    // Track directional sun shadow frustum smoothly along camera X
    this.sunLight.position.set(
      cam.x + palette.sunDir[0] * 28,
      cam.y + palette.sunDir[1] * 28,
      palette.sunDir[2] * 28
    );
    this.sunLight.target.position.set(cam.x, cam.y, 0);
    this.sunLight.target.updateMatrixWorld();

    // Dynamic hero point light spikes modestly on slash, parry & overdrive (never bleaches torso)
    const r = state.runner;
    this.heroLight.position.set(r.x + 0.85, r.y + 1.1, 1.4);
    this.heroLight.color.set(palette.accentGlow);
    this.heroLight.intensity =
      state.overdrive ? 2.6 : r.slashTimer > 0 ? 3.4 : 0.7 + state.lightPulse * 1.8;

    const halfW = (cam.viewHeight * this.camera.aspect) * 0.5;
    const worldLeft = cam.x - halfW - 6;
    const worldRight = cam.x + halfW + 10;

    // Update modular 3D layers
    this.worldLayer.update(state, palette, worldLeft, worldRight);
    this.heroRig.update(state, palette);
    this.enemiesLayer.update(state, palette, worldLeft, worldRight);

    this.composer.render();
  }

  dispose(): void {
    this.worldLayer.dispose();
    this.heroRig.dispose();
    this.enemiesLayer.dispose();
    this.worldTextures.dispose();
    this.vfxTextures.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
