import * as THREE from 'three';
import type { EnemyKind, RunState, WorldId } from '../core/types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import type { SharedVfxTextures } from './textures.ts';
import { getArtAssets, type EnemySpriteKey } from './artAssets.ts';
import { ORB_POOL_SIZE, SLASH_POOL_SIZE } from '../core/enemies.ts';

interface PaintedEnemyRig {
  group: THREE.Group;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshStandardMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  kind: EnemyKind;
  worldBuiltFor: WorldId;
}

/**
 * Painted 2.5D Enemies Layer:
 * - Renders the 4 hand-painted studio enemy sprites (Obsidian Sentinel Drone, Armored Sand Scarab,
 *   Astral Guardian Golem, Winged Sanctum Guardian) on dynamically lit 2.5D planes
 * - Telegraph flare halo, hover/skitter animations, grounded contact shadow for Scarabs
 * - Glowing plasma orbs & additive slash/parry shockwave arcs
 */
export class Enemies3DLayer {
  readonly group = new THREE.Group();
  private readonly art = getArtAssets();
  private readonly vfx: SharedVfxTextures;

  private readonly rigs = new Map<number, PaintedEnemyRig>();
  private lastStateRef: RunState | null = null;
  private readonly orbMeshes: Array<{
    root: THREE.Group;
    core: THREE.Mesh;
    coreMat: THREE.MeshBasicMaterial;
    haloMat: THREE.SpriteMaterial;
  }> = [];
  private readonly slashMeshes: Array<{
    plane: THREE.Mesh;
    ring: THREE.Mesh;
    planeMat: THREE.MeshBasicMaterial;
    ringMat: THREE.MeshBasicMaterial;
  }> = [];

  private readonly unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  private readonly shadowGeo = new THREE.CircleGeometry(0.85, 18);
  private readonly shadowMat = new THREE.MeshBasicMaterial({
    color: '#07060C',
    transparent: true,
    opacity: 0.40,
    depthWrite: false,
  });

  constructor(vfx: SharedVfxTextures) {
    this.vfx = vfx;
    this.art.preloadThreeTextures();

    const orbCoreGeo = new THREE.SphereGeometry(0.36, 12, 10);
    for (let i = 0; i < ORB_POOL_SIZE; i++) {
      const root = new THREE.Group();
      root.visible = false;
      const coreMat = new THREE.MeshBasicMaterial({ color: '#FF4D6D' });
      const core = new THREE.Mesh(orbCoreGeo, coreMat);
      const haloMat = new THREE.SpriteMaterial({
        map: vfx.glowMap,
        color: '#FF4D6D',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(2.3, 2.3, 1);
      root.add(core, halo);
      this.group.add(root);
      this.orbMeshes.push({ root, core, coreMat, haloMat });
    }

    const slashPlaneGeo = new THREE.PlaneGeometry(3.9, 3.9);
    const ringGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 32);
    for (let i = 0; i < SLASH_POOL_SIZE; i++) {
      const planeMat = new THREE.MeshBasicMaterial({
        map: vfx.slashMap,
        color: '#FFE08A',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const plane = new THREE.Mesh(slashPlaneGeo, planeMat);
      plane.visible = false;
      plane.renderOrder = 6;

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#FFE08A',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.visible = false;
      ring.renderOrder = 6;

      this.group.add(plane, ring);
      this.slashMeshes.push({ plane, ring, planeMat, ringMat });
    }
  }

  private getSpriteKey(kind: EnemyKind, worldId: WorldId): EnemySpriteKey {
    if (kind === 'drone') return 'drone';
    if (kind === 'scarab') return 'scarab';
    return worldId === 'sanctum' ? 'golemWinged' : 'golemAstral';
  }

  private buildEnemyRig(kind: EnemyKind, worldId: WorldId, palette: WorldPalette): PaintedEnemyRig {
    const root = new THREE.Group();
    const spriteKey = this.getSpriteKey(kind, worldId);
    const tex = this.art.getEnemyTexture(spriteKey);

    const spriteMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: '#FFFFFF',
      emissiveIntensity: 0.36,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.68,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });

    const spriteMesh = new THREE.Mesh(this.unitPlaneGeo, spriteMat);
    spriteMesh.renderOrder = 3;

    const glowMat = new THREE.SpriteMaterial({
      map: this.vfx.glowMap,
      color: palette.hazardGlow,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new THREE.Sprite(glowMat);

    if (kind === 'drone') {
      spriteMesh.scale.set(2.35, 2.35, 1);
      spriteMesh.position.set(0, 0.25, 0.06);
      glowSprite.position.set(0, 0.25, -0.18);
      glowSprite.scale.set(2.8, 2.8, 1);
    } else if (kind === 'scarab') {
      // Bottom-aligned scarab sprite (feet at v = 0.06 from bottom)
      const size = 2.48;
      spriteMesh.scale.set(size, size, 1);
      spriteMesh.position.set(0, size * (0.5 - 0.06), 0.06);
      glowSprite.position.set(-0.25, 0.72, -0.16);
      glowSprite.scale.set(2.4, 1.9, 1);

      const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadow.rotation.x = -Math.PI * 0.5;
      shadow.position.set(0, 0.03, 0);
      shadow.scale.set(1.25, 0.52, 1);
      root.add(shadow);
    } else {
      const size = worldId === 'sanctum' ? 4.0 : 3.65;
      spriteMesh.scale.set(size, size, 1);
      spriteMesh.position.set(0, 1.78, 0.06);
      glowSprite.position.set(0, 1.75, -0.22);
      glowSprite.scale.set(4.2, 4.2, 1);
    }

    root.add(glowSprite, spriteMesh);
    this.group.add(root);

    return {
      group: root,
      spriteMesh,
      spriteMat,
      glowSprite,
      glowMat,
      kind,
      worldBuiltFor: worldId,
    };
  }

  update(state: RunState, palette: WorldPalette, worldLeft: number, worldRight: number): void {
    if (state !== this.lastStateRef) {
      this.lastStateRef = state;
      for (const rig of this.rigs.values()) {
        this.group.remove(rig.group);
        rig.spriteMat.dispose();
        rig.glowMat.dispose();
      }
      this.rigs.clear();
    }

    const isObs = palette.id === 'observatory';
    const seen = new Set<number>();

    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.alive || e.x < worldLeft - 6 || e.x > worldRight + 10) continue;
      seen.add(e.id);

      let rig = this.rigs.get(e.id);
      if (!rig || rig.worldBuiltFor !== state.worldId || rig.kind !== e.kind) {
        if (rig) {
          this.group.remove(rig.group);
          rig.spriteMat.dispose();
          rig.glowMat.dispose();
        }
        rig = this.buildEnemyRig(e.kind, state.worldId, palette);
        this.rigs.set(e.id, rig);
      }

      rig.group.position.set(e.x, e.y, 0);

      const tele = Math.min(1, e.telegraphTimer);
      rig.spriteMat.emissiveIntensity = (isObs ? 0.44 : 0.34) + tele * 0.55;
      rig.glowMat.color.set(tele > 0.25 ? '#FFE6B0' : palette.hazardGlow);
      rig.glowMat.opacity = 0.24 + tele * 0.46;

      if (e.kind === 'drone') {
        const hover = Math.sin(state.time * 3.8 + e.phase) * 0.16;
        rig.spriteMesh.position.y = 0.25 + hover;
        rig.spriteMesh.rotation.z = Math.sin(state.time * 2.4 + e.phase) * 0.10 + tele * 0.14;
        const sc = 2.35 * (1 + tele * 0.10);
        rig.spriteMesh.scale.set(sc, sc, 1);
      } else if (e.kind === 'scarab') {
        const skitter = Math.sin(state.time * 16 + e.phase) * 0.05;
        const bounce = Math.abs(Math.sin(state.time * 16 + e.phase)) * 0.06;
        rig.spriteMesh.rotation.z = skitter;
        rig.spriteMesh.position.y = 2.48 * 0.44 + bounce;
      } else {
        const hover = Math.sin(state.time * 2.6 + e.phase) * 0.18;
        const baseSize = state.worldId === 'sanctum' ? 4.0 : 3.65;
        const sc = baseSize * (1 + tele * 0.07);
        rig.spriteMesh.position.set(-tele * 0.28, 1.78 + hover, 0.06);
        rig.spriteMesh.rotation.z = Math.sin(state.time * 1.8 + e.phase) * 0.04;
        rig.spriteMesh.scale.set(sc, sc, 1);
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!seen.has(id)) {
        this.group.remove(rig.group);
        rig.spriteMat.dispose();
        rig.glowMat.dispose();
        this.rigs.delete(id);
      }
    }

    for (let i = 0; i < this.orbMeshes.length; i++) {
      const m = this.orbMeshes[i];
      const o = state.orbs[i];
      if (!o || !o.active) {
        m.root.visible = false;
        continue;
      }
      m.root.visible = true;
      m.root.position.set(o.x, o.y, 0.25);
      const col = o.parried ? palette.accentGlow : o.color;
      m.coreMat.color.set(col);
      m.haloMat.color.set(col);
      const pulse = o.parried ? 1.35 : 1 + Math.sin(state.time * 18 + i) * 0.14;
      m.root.scale.set(pulse, pulse, pulse);
    }

    for (let i = 0; i < this.slashMeshes.length; i++) {
      const m = this.slashMeshes[i];
      const s = state.slashes[i];
      if (!s || !s.active) {
        m.plane.visible = false;
        m.ring.visible = false;
        continue;
      }
      const k = s.life / s.maxLife;
      if (s.kind === 'slash') {
        m.ring.visible = false;
        m.plane.visible = true;
        m.plane.position.set(s.x, s.y, 0.42);
        m.plane.rotation.z = s.angle + (1 - k) * 0.55;
        const sc = (s.radius / 2.0) * (0.9 + (1 - k) * 0.4);
        m.plane.scale.set(sc, sc, 1);
        m.planeMat.color.set(s.color);
        m.planeMat.opacity = Math.sin(k * Math.PI) * 0.94;
      } else {
        m.plane.visible = false;
        m.ring.visible = true;
        m.ring.position.set(s.x, s.y, 0.45);
        m.ring.rotation.x = s.kind === 'slam' ? Math.PI * 0.5 : 0;
        const sc = s.radius * (0.45 + (1 - k) * 1.15);
        m.ring.scale.set(sc, sc, sc);
        m.ringMat.color.set(s.color);
        m.ringMat.opacity = k * 0.90;
      }
    }
  }

  dispose(): void {
    for (const rig of this.rigs.values()) {
      this.group.remove(rig.group);
      rig.spriteMat.dispose();
      rig.glowMat.dispose();
    }
    this.rigs.clear();
    this.unitPlaneGeo.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
  }
}
