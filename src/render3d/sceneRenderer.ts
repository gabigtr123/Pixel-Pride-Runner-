import * as THREE from 'three';
import { PARTICLE_POOL_SIZE, PROJECTILE_POOL_SIZE, SLASH_POOL_SIZE } from '../core/constants.ts';
import type { GameState, RoomId } from '../core/types.ts';
import { EnemiesLayer3D } from './enemyMesh3d.ts';
import { HeroMesh3D } from './heroMesh3d.ts';
import { buildRoom3D, type BuiltRoom3D } from './roomBuilder3d.ts';
import { BIOME_THEMES } from './toonMaterials.ts';

export interface ProjectedPopup {
  id: number;
  xPct: number;
  yPct: number;
  text: string;
  crit: boolean;
  color: string;
  alpha: number;
}

/**
 * Main True 3D Cel-Shaded Scene Renderer (Three.js):
 * - PCFSoftShadowMap sun shadows + hemisphere fill + flickering 3D torch PointLights
 * - Room-clamped perspective camera with smooth follow & combat impact shake
 * - 3D slash crescent ribbons, glowing 3D projectiles, 3D low-poly spark/shard particles
 * - Clean 3D-to-screen projection for floating damage/parry/backstab callouts
 */
export class CitadelSceneRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly heroMesh = new HeroMesh3D();
  private readonly enemiesLayer = new EnemiesLayer3D();
  private currentRoomId: RoomId | null = null;
  private builtRoom: BuiltRoom3D | null = null;

  private readonly projGeo: THREE.OctahedronGeometry;
  private readonly slashGeo: THREE.ExtrudeGeometry;
  private readonly partGeo: THREE.OctahedronGeometry;
  private readonly projectileMeshes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  private readonly slashMeshes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  private readonly particleMeshes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  private readonly tmpVec = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 120);
    this.camera.position.set(8, 5, 16.5);

    this.hemiLight = new THREE.HemisphereLight('#F09D78', '#24152E', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFD699', 2.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 55;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -12;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.045;
    this.scene.add(this.sunLight, this.sunLight.target);

    // Non-shadow-casting Back-Rim light to carve heroic cel-shaded character silhouettes
    this.rimLight = new THREE.DirectionalLight('#FFE6A8', 1.35);
    this.scene.add(this.rimLight, this.rimLight.target);

    this.scene.add(this.heroMesh.root, this.enemiesLayer.group);

    // Pooled 3D Projectiles
    this.projGeo = new THREE.OctahedronGeometry(0.28, 0);
    for (let i = 0; i < PROJECTILE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#FF4D6D' });
      const mesh = new THREE.Mesh(this.projGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectileMeshes.push({ mesh, mat });
    }

    // Pooled Tapered Beveled 3D Crescent Blade-Wave Slash Ribbons
    const crescent = new THREE.Shape();
    const outerR = 1.42;
    const innerR = 0.96;
    const segs = 18;
    const aStart = -Math.PI * 0.44;
    const aEnd = Math.PI * 0.44;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const a = aStart + (aEnd - aStart) * t;
      const r = outerR - Math.pow(Math.abs(t - 0.5) * 2, 2.2) * 0.14;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (s === 0) crescent.moveTo(x, y);
      else crescent.lineTo(x, y);
    }
    for (let s = segs; s >= 0; s--) {
      const t = s / segs;
      const a = aStart + (aEnd - aStart) * t;
      const taper = Math.sin(t * Math.PI); // razor-thin at tips, bold sweeping belly
      const r = outerR - 0.04 - taper * (outerR - innerR);
      crescent.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    crescent.closePath();

    this.slashGeo = new THREE.ExtrudeGeometry(crescent, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    this.slashGeo.translate(0, 0, -0.03);
    this.slashGeo.computeVertexNormals();

    for (let i = 0; i < SLASH_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#FFE48F',
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.slashGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.slashMeshes.push({ mesh, mat });
    }

    // Pooled 3D Low-Poly Spark & Dust Cubes
    this.partGeo = new THREE.OctahedronGeometry(1, 0);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#FFE08A' });
      const mesh = new THREE.Mesh(this.partGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particleMeshes.push({ mesh, mat });
    }
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private syncRoom(state: GameState): void {
    if (this.currentRoomId === state.roomId && this.builtRoom) return;
    if (this.builtRoom) {
      this.scene.remove(this.builtRoom.group);
      this.builtRoom.dispose();
    }
    this.enemiesLayer.clearAll();
    this.currentRoomId = state.roomId;
    this.builtRoom = buildRoom3D(state.room);
    this.scene.add(this.builtRoom.group);

    const theme = BIOME_THEMES[state.room.biomeTone];
    this.scene.background = new THREE.Color(theme.skyTop);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
    this.sunLight.color.set(theme.sunColor);
    this.sunLight.intensity = theme.sunIntensity;
    this.rimLight.color.set(theme.sunDisc);
    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
  }

  render(state: GameState): ProjectedPopup[] {
    this.syncRoom(state);

    // Camera positioning with subtle combat impact shake
    const shake = state.camera.shake * 0.35;
    const sx = shake > 0.01 ? Math.sin(state.time * 68) * shake : 0;
    const sy = shake > 0.01 ? Math.cos(state.time * 58) * shake * 0.75 : 0;
    this.camera.position.set(state.camera.x + sx, state.camera.y + 0.8 + sy, 16.2);
    this.camera.lookAt(state.camera.x + sx * 0.4, state.camera.y + sy * 0.4, 0);

    // Keep shadow-casting directional sun centered around player for crisp shadows
    this.sunLight.position.set(state.camera.x + 9, state.camera.y + 15, 11);
    this.sunLight.target.position.set(state.camera.x, state.camera.y - 2, 0);

    // Keep back-rim light tracking camera so cel-shaded silhouettes stay razor sharp
    this.rimLight.position.set(state.camera.x - 7, state.camera.y + 9, -11);
    this.rimLight.target.position.set(state.camera.x, state.camera.y, 0);

    // Animate room torches, chests & Sanctuary Shrine crystal
    if (this.builtRoom) {
      for (const t of this.builtRoom.torchLights) {
        const flick = Math.sin(state.time * 13 + t.phase) * 0.65 + Math.cos(state.time * 21 + t.phase) * 0.35;
        t.light.intensity = t.baseIntensity + flick * 0.9;
        t.flame.scale.setScalar(0.95 + flick * 0.14);
        t.flame.rotation.y = state.time * 4 + t.phase;
      }
      for (const chest of state.room.chests) {
        const entry = this.builtRoom.chestLids.get(chest.id);
        if (!entry) continue;
        const targetRot = chest.opened ? -1.15 : 0;
        entry.lidPivot.rotation.x += (targetRot - entry.lidPivot.rotation.x) * 0.18;
        entry.glow.intensity = chest.opened ? 0 : 3.0 + Math.sin(state.time * 4) * 0.6;
      }
      if (this.builtRoom.shrineCrystal) {
        this.builtRoom.shrineCrystal.rotation.y = state.time * 1.4;
        this.builtRoom.shrineCrystal.position.y = 2.45 + Math.sin(state.time * 2.6) * 0.18;
      }
    }

    // Update 3D Hero & 3D Enemies
    this.heroMesh.update(state);
    this.enemiesLayer.update(state);

    // Update 3D Projectiles
    for (let i = 0; i < this.projectileMeshes.length; i++) {
      const p = state.projectiles[i];
      const slot = this.projectileMeshes[i];
      if (!p || !p.active) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      slot.mesh.position.set(p.x, p.y, 0.15);
      slot.mesh.rotation.z = state.time * 14;
      slot.mesh.rotation.y = state.time * 10;
      slot.mat.color.set(p.color);
    }

    // Update 3D Tapered Crescent Sword Slash Ribbons
    for (let i = 0; i < this.slashMeshes.length; i++) {
      const s = state.slashes[i];
      const slot = this.slashMeshes[i];
      if (!s || !s.active) {
        slot.mesh.visible = false;
        continue;
      }
      const k = s.life / s.maxLife;
      slot.mesh.visible = true;
      slot.mesh.position.set(s.x, s.y, 0.35);
      if (s.isPogo) {
        slot.mesh.rotation.set(0, 0, -Math.PI * 0.5);
      } else {
        const sweep = (1 - k) * 0.65;
        const baseZ = s.facing > 0 ? -0.35 + sweep : Math.PI + 0.35 - sweep;
        slot.mesh.rotation.set(0, 0, baseZ);
      }
      const sc = (s.combo === 2 ? 1.28 : 1.0) * (0.85 + (1 - k) * 0.28);
      slot.mesh.scale.setScalar(sc);
      slot.mat.color.set(s.color);
      slot.mat.opacity = Math.min(0.95, k * 1.65);
    }

    // Update 3D Particles
    for (let i = 0; i < this.particleMeshes.length; i++) {
      const pt = state.particles[i];
      const slot = this.particleMeshes[i];
      if (!pt || !pt.active) {
        slot.mesh.visible = false;
        continue;
      }
      const k = Math.max(0.05, pt.life / pt.maxLife);
      slot.mesh.visible = true;
      slot.mesh.position.set(pt.x, pt.y, pt.z);
      slot.mesh.scale.setScalar(pt.size * k);
      slot.mesh.rotation.x = state.time * 8 + i;
      slot.mesh.rotation.y = state.time * 6 + i;
      slot.mat.color.set(pt.color);
    }

    this.renderer.render(this.scene, this.camera);

    // Project active floating Damage / Parry / Backstab popups to 2D screen percentages
    const projected: ProjectedPopup[] = [];
    for (let i = 0; i < state.popups.length; i++) {
      const pp = state.popups[i];
      if (!pp.active) continue;
      this.tmpVec.set(pp.x, pp.y, 0.3).project(this.camera);
      const xPct = (this.tmpVec.x * 0.5 + 0.5) * 100;
      const yPct = (-this.tmpVec.y * 0.5 + 0.5) * 100;
      if (xPct < 4 || xPct > 96 || yPct < 6 || yPct > 92) continue;
      projected.push({
        id: i,
        xPct,
        yPct,
        text: pp.text,
        crit: pp.crit,
        color: pp.color,
        alpha: Math.min(1, (pp.life / pp.maxLife) * 2.2),
      });
    }
    return projected;
  }

  dispose(): void {
    if (this.builtRoom) this.builtRoom.dispose();
    this.heroMesh.dispose();
    this.enemiesLayer.dispose();
    this.projGeo.dispose();
    this.slashGeo.dispose();
    this.partGeo.dispose();
    for (const s of this.projectileMeshes) s.mat.dispose();
    for (const s of this.slashMeshes) s.mat.dispose();
    for (const s of this.particleMeshes) s.mat.dispose();
    this.renderer.dispose();
  }
}
