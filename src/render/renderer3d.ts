import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { RunState, WorldId } from '../core/types.ts';
import { sampleEndlessPalette, WORLD_PALETTES, type WorldPalette } from '../world/palettes.ts';
import {
  createSharedVfxTextures,
  createWorldTextures,
  type SharedVfxTextures,
  type WorldTextureSet,
} from './textures.ts';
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
 * Painted 2.5D WebGL Depth Engine (Monument3DRenderer):
 * Renders real hand-painted panoramas, see-through normal-mapped arched viaducts with 3D depth,
 * painted hooded warrior & enemy sprites, silky twin-tail 3D scarf, dynamic point lights,
 * ACES Filmic tone mapping, and restrained UnrealBloomPass strictly on bright emissive VFX.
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
  private camAngleOffset = -0.75;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#B85A34', 0.0052);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.24;

    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 220);

    // Rich split-tone warm-sun / cool-shadow lighting for normal-mapped stone & painted sprites
    this.hemiLight = new THREE.HemisphereLight('#FFE0B8', '#1C182B', 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFE5BC', 1.95);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 60;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 14;
    this.sunLight.shadow.camera.bottom = -14;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.heroLight = new THREE.PointLight('#FFBE0B', 1.25, 13, 1.7);
    this.scene.add(this.heroLight);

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

    const w = Math.max(1, canvas.clientWidth || 1280);
    const h = Math.max(1, canvas.clientHeight || 720);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.30, 0.36, 0.92);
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

    // Swap painted panorama + arched viaduct stone textures cleanly when switching worlds
    if (this.activeWorldId !== state.worldId) {
      const nextTex = createWorldTextures(state.worldId);
      this.worldLayer.applyTextures(nextTex, state.worldId);
      this.worldTextures.dispose();
      this.worldTextures = nextTex;
      this.activeWorldId = state.worldId;
    }

    // Subtle atmospheric fog strictly on 3D architectural planes (panorama has fog: false)
    if (this.scene.fog instanceof THREE.FogExp2) {
      if (state.worldId === 'observatory') {
        this.scene.fog.color.set('#0B1833');
        this.scene.fog.density = 0.0064;
      } else if (state.worldId === 'dunes') {
        this.scene.fog.color.set('#C4673B');
        this.scene.fog.density = 0.0052;
      } else {
        this.scene.fog.color.set('#3A7E99');
        this.scene.fog.density = 0.0048;
      }
    }

    this.hemiLight.color.set(state.worldId === 'observatory' ? '#6CA6CE' : '#FFE4BD');
    this.hemiLight.groundColor.set(palette.terrainDeep);
    this.hemiLight.intensity = state.worldId === 'observatory' ? 0.72 : 0.90;
    this.sunLight.color.set(state.worldId === 'observatory' ? '#A6E8FF' : '#FFE5BA');
    this.sunLight.intensity = state.worldId === 'observatory' ? 1.62 : 2.02;

    // 2.5D lateral perspective camera with gentle elevated angle & smooth facing yaw reveal
    const cam = state.camera;
    const r = state.runner;
    const targetAngleOffset = -r.facing * 0.95;
    this.camAngleOffset += (targetAngleOffset - this.camAngleOffset) * 0.07;

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const distZ = (cam.viewHeight * 0.5) / Math.tan(fovRad * 0.5);
    const shakeX = cam.shake > 0 ? Math.sin(state.time * 58) * cam.shake * 0.25 : 0;
    const shakeY = cam.shake > 0 ? Math.cos(state.time * 67) * cam.shake * 0.18 : 0;

    this.camera.position.set(cam.x + this.camAngleOffset + shakeX, cam.y + 1.08 + shakeY, distZ);
    this.camera.lookAt(cam.x + r.facing * 0.22 + shakeX, cam.y + 0.14 + shakeY, 0);
    this.camera.rotateZ(cam.roll);

    this.sunLight.position.set(
      cam.x + palette.sunDir[0] * 26,
      cam.y + palette.sunDir[1] * 26,
      Math.max(12, palette.sunDir[2] * 26)
    );
    this.sunLight.target.position.set(cam.x, cam.y, 0);
    this.sunLight.target.updateMatrixWorld();

    // Dynamic warm Sunblade light illuminating the normal-mapped viaduct stone & hero in facing dir!
    this.heroLight.position.set(r.x + r.facing * 1.1, r.y + 1.25, 2.35);
    this.heroLight.color.set(palette.accentGlow);
    this.heroLight.intensity =
      r.slashTimer > 0 ? 4.4 : state.overdrive ? 3.4 : 1.3 + state.lightPulse * 2.1;

    const halfW = cam.viewHeight * this.camera.aspect * 0.5;
    const worldLeft = cam.x - halfW - 6;
    const worldRight = cam.x + halfW + 10;

    this.worldLayer.update(state, palette, worldLeft, worldRight, this.camera.aspect, distZ);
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
