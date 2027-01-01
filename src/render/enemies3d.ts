import * as THREE from 'three';
import type { EnemyKind, RunState, WorldId } from '../core/types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import type { SharedVfxTextures } from './textures.ts';
import { ORB_POOL_SIZE, SLASH_POOL_SIZE } from '../core/enemies.ts';

interface EnemyRig {
  group: THREE.Group;
  kind: EnemyKind;
  coreMat: THREE.MeshStandardMaterial;
  worldBuiltFor: WorldId;
  parts: {
    ring?: THREE.Group;
    legs?: THREE.Group[];
    leftHand?: THREE.Group;
    rightHand?: THREE.Group;
    leftWing?: THREE.Group;
    rightWing?: THREE.Group;
    helm?: THREE.Group;
    pelvis?: THREE.Mesh;
  };
}

/**
 * Manages sculpted articulated 3D enemies:
 * - Obsidian Sentinel Drone (faceted core, gold inner ring, 6 beveled razor fins)
 * - Armored Sand Scarab (multi-plated faceted carapace, dorsal gold ridges, mandibles, 6 bent 2-segment legs)
 * - Astral / Winged Sanctum Guardian Golem (chevron chest armor, horned helm, pauldrons, detached gauntlets, 5-feather stone/gold wings)
 */
export class Enemies3DLayer {
  readonly group = new THREE.Group();
  private rigs = new Map<number, EnemyRig>();
  private orbMeshes: Array<{ root: THREE.Group; core: THREE.Mesh; coreMat: THREE.MeshBasicMaterial; haloMat: THREE.SpriteMaterial }> = [];
  private slashMeshes: Array<{ plane: THREE.Mesh; ring: THREE.Mesh; planeMat: THREE.MeshBasicMaterial; ringMat: THREE.MeshBasicMaterial }> = [];
  private armorMat: THREE.MeshStandardMaterial;
  private goldMat: THREE.MeshStandardMaterial;
  private wingMat: THREE.MeshStandardMaterial;
  private vfx: SharedVfxTextures;

  constructor(vfx: SharedVfxTextures) {
    this.vfx = vfx;
    this.armorMat = new THREE.MeshStandardMaterial({
      color: '#191722',
      roughness: 0.45,
      metalness: 0.62,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: '#B88A3E',
      roughness: 0.36,
      metalness: 0.58,
    });
    this.wingMat = new THREE.MeshStandardMaterial({
      color: '#73828E',
      roughness: 0.58,
      metalness: 0.30,
    });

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
      halo.scale.set(2.2, 2.2, 1);
      root.add(core, halo);
      this.group.add(root);
      this.orbMeshes.push({ root, core, coreMat, haloMat });
    }

    const slashPlaneGeo = new THREE.PlaneGeometry(3.8, 3.8);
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

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#FFE08A',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.visible = false;

      this.group.add(plane, ring);
      this.slashMeshes.push({ plane, ring, planeMat, ringMat });
    }
  }

  private buildEnemyRig(kind: EnemyKind, worldId: WorldId, palette: WorldPalette): EnemyRig {
    const root = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: palette.hazardGlow,
      emissive: palette.hazardGlow,
      emissiveIntensity: 1.85,
      roughness: 0.15,
    });
    const parts: EnemyRig['parts'] = {};

    if (kind === 'drone') {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.40, 0), coreMat);
      root.add(core);
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 6, 16), this.goldMat);
      root.add(innerRing);

      const ring = new THREE.Group();
      const plateGeo = new THREE.ConeGeometry(0.24, 0.90, 4);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const plate = new THREE.Mesh(plateGeo, this.armorMat);
        plate.position.set(Math.cos(a) * 0.76, Math.sin(a) * 0.76, Math.sin(a * 2) * 0.14);
        plate.rotation.z = a - Math.PI * 0.5;
        plate.rotation.y = 0.35;
        plate.scale.set(1, 1, 0.55);
        plate.castShadow = true;
        ring.add(plate);
      }
      root.add(ring);
      parts.ring = ring;
    } else if (kind === 'scarab') {
      // Multi-plated obsidian beetle carapace
      const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), this.armorMat);
      shell.scale.set(1.28, 0.68, 0.95);
      shell.position.set(0, 0.66, 0);
      shell.castShadow = true;
      root.add(shell);

      // Segmented dorsal gold armor ribs
      for (let r = -1; r <= 1; r++) {
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.18, r === 0 ? 0.92 : 0.74),
          this.goldMat
        );
        rib.position.set(r * 0.36, 0.96 - Math.abs(r) * 0.06, 0);
        rib.rotation.z = r * -0.18;
        root.add(rib);
      }

      // Glowing underbelly furnace & visor eye slit
      const underCore = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.58), coreMat);
      underCore.position.set(0, 0.44, 0);
      root.add(underCore);

      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.48), coreMat);
      eye.position.set(-0.76, 0.68, 0);
      root.add(eye);

      // Curved front mandibles
      const mandGeo = new THREE.ConeGeometry(0.10, 0.42, 4);
      for (const side of [-1, 1]) {
        const m = new THREE.Mesh(mandGeo, this.goldMat);
        m.position.set(-0.88, 0.50, side * 0.24);
        m.rotation.z = Math.PI * 0.65;
        m.rotation.y = side * 0.35;
        root.add(m);
      }

      // 6 articulated 2-segment bent insect legs (femur + tibia!)
      const legs: THREE.Group[] = [];
      const femurGeo = new THREE.BoxGeometry(0.10, 0.40, 0.10);
      const tibiaGeo = new THREE.BoxGeometry(0.08, 0.44, 0.08);
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const row = Math.floor(i / 2);
        const pivot = new THREE.Group();
        pivot.position.set((row - 1) * 0.48, 0.60, side * 0.50);

        const femur = new THREE.Mesh(femurGeo, this.armorMat);
        femur.position.set(0, 0.06, side * 0.20);
        femur.rotation.x = side * 0.85;

        const tibia = new THREE.Mesh(tibiaGeo, this.goldMat);
        tibia.position.set(0, -0.24, side * 0.38);
        tibia.rotation.x = side * -0.28;

        pivot.add(femur, tibia);
        root.add(pivot);
        legs.push(pivot);
      }
      parts.legs = legs;
    } else {
      // Sculpted Astral / Winged Sanctum Guardian Golem
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), this.armorMat);
      body.scale.set(0.95, 1.12, 0.82);
      body.position.set(0, 1.32, 0);
      body.castShadow = true;
      root.add(body);

      // Gold chevron armor ribs framing glowing chest heart
      const chevL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.88), this.goldMat);
      chevL.position.set(-0.34, 1.48, 0);
      chevL.rotation.z = 0.52;
      const chevR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.54, 0.72), this.goldMat);
      chevR.position.set(-0.24, 1.06, 0);
      chevR.rotation.z = -0.58;
      root.add(chevL, chevR);

      const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), coreMat);
      heart.position.set(-0.56, 1.32, 0);
      root.add(heart);

      // Floating lower crystal pelvis shard
      const pelvis = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.68, 4), this.armorMat);
      pelvis.rotation.x = Math.PI;
      pelvis.position.set(0, 0.42, 0);
      root.add(pelvis);
      parts.pelvis = pelvis;

      // Floating horned diamond helm + twin crest horns + glowing visor
      const helm = new THREE.Group();
      helm.position.set(0, 2.34, 0);
      const helmCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.armorMat);
      helmCore.scale.set(0.85, 1.25, 0.85);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.36), coreMat);
      visor.position.set(-0.28, 0, 0);
      const hornGeo = new THREE.ConeGeometry(0.11, 0.56, 4);
      const hornL = new THREE.Mesh(hornGeo, this.goldMat);
      hornL.position.set(0.04, 0.46, 0.24);
      hornL.rotation.x = 0.38;
      const hornR = new THREE.Mesh(hornGeo, this.goldMat);
      hornR.position.set(0.04, 0.46, -0.24);
      hornR.rotation.x = -0.38;
      helm.add(helmCore, visor, hornL, hornR);
      root.add(helm);
      parts.helm = helm;

      // Broad angled gold-rimmed pauldrons
      const pauldronGeo = new THREE.BoxGeometry(0.58, 0.46, 0.48);
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(pauldronGeo, this.armorMat);
        p.position.set(0.12, 1.82, side * 0.86);
        p.rotation.z = 0.28;
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.52), this.goldMat);
        rim.position.set(0, 0.22, 0);
        p.add(rim);
        root.add(p);
      }

      // Detached armored forearms + glowing palm emitters
      const makeHand = (zSide: number): THREE.Group => {
        const hg = new THREE.Group();
        const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), this.armorMat);
        const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.26), this.goldMat);
        bracer.position.set(0.28, 0.06, 0);
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), coreMat);
        palm.position.set(-0.22, 0, 0);
        hg.add(fist, bracer, palm);
        hg.position.set(-0.88, 1.18, zSide * 0.82);
        return hg;
      };
      const leftHand = makeHand(1);
      const rightHand = makeHand(-1);
      root.add(leftHand, rightHand);
      parts.leftHand = leftHand;
      parts.rightHand = rightHand;

      // Sculpted 5-feather stone-and-gold wings with circular medallions in Azure Sanctum!
      if (worldId === 'sanctum') {
        const makeWing = (side: number): THREE.Group => {
          const wg = new THREE.Group();
          wg.position.set(0.34, 1.72, side * 0.42);
          const med = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 6, 14), this.goldMat);
          med.position.set(0.25, 0.42, side * 0.12);
          wg.add(med);
          for (let f = 0; f < 5; f++) {
            const blade = new THREE.Mesh(
              new THREE.BoxGeometry(0.28, 1.75 - f * 0.24, 0.08),
              f % 2 === 0 ? this.goldMat : this.wingMat
            );
            blade.position.set(0.26 + f * 0.26, 0.72 - f * 0.28, side * f * 0.11);
            blade.rotation.z = -0.38 - f * 0.22;
            wg.add(blade);
          }
          return wg;
        };
        const leftWing = makeWing(1);
        const rightWing = makeWing(-1);
        root.add(leftWing, rightWing);
        parts.leftWing = leftWing;
        parts.rightWing = rightWing;
      }
    }

    this.group.add(root);
    return { group: root, kind, coreMat, worldBuiltFor: worldId, parts };
  }

  update(state: RunState, palette: WorldPalette, worldLeft: number, worldRight: number): void {
    this.armorMat.color.set(palette.heroBody);
    this.goldMat.color.set(palette.id === 'observatory' ? '#C4A05A' : '#B88A3E');
    this.wingMat.color.set(palette.archFace);

    const seen = new Set<number>();
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.alive || e.x < worldLeft - 6 || e.x > worldRight + 10) continue;
      seen.add(e.id);

      let rig = this.rigs.get(e.id);
      if (!rig || rig.worldBuiltFor !== state.worldId) {
        if (rig) {
          this.group.remove(rig.group);
          rig.coreMat.dispose();
        }
        rig = this.buildEnemyRig(e.kind, state.worldId, palette);
        this.rigs.set(e.id, rig);
      }

      rig.group.position.set(e.x, e.y, 0);
      rig.coreMat.color.set(e.telegraphTimer > 0.2 ? '#FFFFFF' : palette.hazardGlow);
      rig.coreMat.emissive.set(palette.hazardGlow);
      rig.coreMat.emissiveIntensity = 1.6 + e.telegraphTimer * 1.1;

      if (e.kind === 'drone' && rig.parts.ring) {
        rig.parts.ring.rotation.z = state.time * (2.6 + e.telegraphTimer * 4.5) + e.phase;
        rig.parts.ring.rotation.y = Math.sin(state.time * 2 + e.phase) * 0.35;
      } else if (e.kind === 'scarab' && rig.parts.legs) {
        for (let l = 0; l < rig.parts.legs.length; l++) {
          rig.parts.legs[l].rotation.z = Math.sin(state.time * 14 + l * 1.8) * 0.32;
        }
      } else if (e.kind === 'golem') {
        if (rig.parts.helm) {
          rig.parts.helm.position.y = 2.34 + Math.sin(state.time * 3.1 + e.phase) * 0.09;
        }
        if (rig.parts.pelvis) {
          rig.parts.pelvis.position.y = 0.42 - Math.sin(state.time * 3.1 + e.phase) * 0.08;
        }
        const thrust = e.telegraphTimer * 0.65;
        if (rig.parts.leftHand) {
          rig.parts.leftHand.position.set(-0.88 - thrust, 1.18 + Math.sin(state.time * 3 + e.phase) * 0.14, 0.82);
        }
        if (rig.parts.rightHand) {
          rig.parts.rightHand.position.set(-0.88 - thrust, 1.18 - Math.sin(state.time * 3 + e.phase) * 0.14, -0.82);
        }
        if (rig.parts.leftWing && rig.parts.rightWing) {
          const flap = Math.sin(state.time * 3.8 + e.phase) * 0.22;
          rig.parts.leftWing.rotation.x = flap;
          rig.parts.rightWing.rotation.x = -flap;
        }
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!seen.has(id)) {
        this.group.remove(rig.group);
        rig.coreMat.dispose();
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
        m.plane.position.set(s.x, s.y, 0.4);
        m.plane.rotation.z = s.angle + (1 - k) * 0.55;
        const sc = (s.radius / 2.0) * (0.9 + (1 - k) * 0.4);
        m.plane.scale.set(sc, sc, 1);
        m.planeMat.color.set(s.color);
        m.planeMat.opacity = Math.sin(k * Math.PI) * 0.92;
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
      rig.coreMat.dispose();
    }
    this.rigs.clear();
    this.armorMat.dispose();
    this.goldMat.dispose();
    this.wingMat.dispose();
    void this.vfx;
  }
}
