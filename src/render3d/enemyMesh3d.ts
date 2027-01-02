import * as THREE from 'three';
import type { EnemyState, GameState } from '../core/types.ts';
import { addOutlineMesh, createToonMaterial } from './toonMaterials.ts';

interface EnemyRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  weaponPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  bodyMat: THREE.MeshToonMaterial;
  weaponMat: THREE.MeshToonMaterial;
  hpBg: THREE.Mesh;
  hpFill: THREE.Mesh;
  orbitBlades: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Manages 100% True 3D Articulated Low-Poly Enemy & Boss Rigs:
 * - Hollow Swordsman (horned iron helm + sweeping 3D broadsword)
 * - Citadel Archer (cloaked hood + glowing 3D recurve bow)
 * - Shielded Brute (heavy armored torso + huge gilded 3D tower shield + warhammer)
 * - The Sun-King Warden (towering 1.6x crowned 3D monarch + solar greatsword + orbiting halo blades)
 */
export class EnemiesLayer3D {
  readonly group = new THREE.Group();
  private readonly rigs = new Map<string, EnemyRig3D>();
  private readonly hpBgGeo = new THREE.PlaneGeometry(1.15, 0.14);
  private readonly hpFillGeo = new THREE.PlaneGeometry(1.08, 0.08);
  private readonly hpBgMat = new THREE.MeshBasicMaterial({ color: '#0A0714' });

  private buildRig(e: EnemyState): EnemyRig3D {
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(o: T): T => {
      disposables.push(o);
      return o;
    };

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const weaponPivot = new THREE.Group();
    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    const orbitBlades: THREE.Mesh[] = [];
    root.add(bodyPivot);

    const scale = e.isBoss ? 1.55 : e.kind === 'brute' ? 1.18 : 1.0;
    bodyPivot.scale.setScalar(scale);

    const primaryColor =
      e.kind === 'sunking'
        ? '#8A2438'
        : e.kind === 'brute'
          ? '#4D4259'
          : e.kind === 'archer'
            ? '#2F4D5E'
            : '#4A3A4F';

    const bodyMat = track(createToonMaterial(primaryColor));
    const darkMat = track(createToonMaterial('#191424'));
    const goldMat = track(createToonMaterial('#E8B44C', { emissive: '#6E3F0C', emissiveIntensity: 0.25 }));
    const weaponMat = track(
      createToonMaterial(e.isBoss ? '#FFBE42' : '#B8C4D9', {
        emissive: e.isBoss ? '#FF6B2B' : '#332238',
        emissiveIntensity: e.isBoss ? 0.75 : 0.2,
      })
    );
    const eyeMat = track(new THREE.MeshBasicMaterial({ color: e.isBoss ? '#FFE08A' : '#FF4D6D' }));

    // Sculpted Tapered Armored Torso + Shoulder Pauldrons
    const torsoGeo = track(new THREE.CylinderGeometry(0.30, 0.21, 0.68, 6));
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 0.90;
    torso.castShadow = true;
    torso.add(addOutlineMesh(torsoGeo, 1.09));
    bodyPivot.add(torso);

    const pauldronGeo = track(new THREE.ConeGeometry(0.18, 0.22, 5));
    const pL = new THREE.Mesh(pauldronGeo, goldMat);
    pL.position.set(0, 1.18, -0.26);
    pL.rotation.x = -0.5;
    const pR = new THREE.Mesh(pauldronGeo, goldMat);
    pR.position.set(0, 1.18, 0.26);
    pR.rotation.x = 0.5;
    bodyPivot.add(pL, pR);

    // Head + Glowing Eyes
    const headGeo = track(new THREE.DodecahedronGeometry(0.25, 0));
    const head = new THREE.Mesh(headGeo, darkMat);
    head.position.y = 1.44;
    head.castShadow = true;
    head.add(addOutlineMesh(headGeo, 1.1));
    bodyPivot.add(head);

    const eye = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.08, 0.20)), eyeMat);
    eye.position.set(0.18, 1.45, 0);
    bodyPivot.add(eye);

    // Horned Crown / Helm Crest
    if (e.isBoss) {
      for (let c = -1; c <= 1; c++) {
        const spike = new THREE.Mesh(track(new THREE.ConeGeometry(0.08, 0.38, 4)), goldMat);
        spike.position.set(0, 1.78, c * 0.16);
        bodyPivot.add(spike);
      }
      const orbGeo = track(new THREE.OctahedronGeometry(0.18, 0));
      for (let k = 0; k < 3; k++) {
        const ob = new THREE.Mesh(orbGeo, weaponMat);
        root.add(ob);
        orbitBlades.push(ob);
      }
    } else if (e.kind === 'swordsman' || e.kind === 'brute') {
      const hornGeo = track(new THREE.ConeGeometry(0.06, 0.24, 4));
      const h1 = new THREE.Mesh(hornGeo, goldMat);
      h1.position.set(0, 1.68, 0.15);
      h1.rotation.x = 0.35;
      const h2 = new THREE.Mesh(hornGeo, goldMat);
      h2.position.set(0, 1.68, -0.15);
      h2.rotation.x = -0.35;
      bodyPivot.add(h1, h2);
    }

    // Tapered Armored Legs
    const legGeo = track(new THREE.CylinderGeometry(0.11, 0.08, 0.56, 6));
    leftLeg.position.set(0, 0.56, -0.13);
    const ll = new THREE.Mesh(legGeo, darkMat);
    ll.position.y = -0.28;
    leftLeg.add(ll);

    rightLeg.position.set(0, 0.56, 0.13);
    const rl = new THREE.Mesh(legGeo, darkMat);
    rl.position.y = -0.28;
    rightLeg.add(rl);
    bodyPivot.add(leftLeg, rightLeg);

    // Weapon / Shield per archetype
    weaponPivot.position.set(0.12, 1.08, 0.28);
    if (e.kind === 'archer') {
      const bow = new THREE.Mesh(track(new THREE.TorusGeometry(0.38, 0.045, 6, 12, Math.PI)), goldMat);
      bow.position.set(0.24, -0.12, 0);
      bow.rotation.z = -Math.PI * 0.5;
      weaponPivot.add(bow);
    } else if (e.kind === 'brute') {
      const shieldGeo = track(new THREE.BoxGeometry(0.14, 1.15, 0.72));
      const shield = new THREE.Mesh(shieldGeo, goldMat);
      shield.position.set(0.42, 0.88, 0.12);
      shield.castShadow = true;
      shield.add(addOutlineMesh(shieldGeo, 1.06));
      bodyPivot.add(shield);

      const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6)), darkMat);
      shaft.position.set(0.1, -0.35, 0);
      const hammerHead = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.28, 0.32)), weaponMat);
      hammerHead.position.set(0.1, -0.82, 0);
      weaponPivot.add(shaft, hammerHead);
    } else {
      const bladeLen = e.isBoss ? 1.65 : 1.15;
      const guard = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.32, 0.12)), goldMat);
      guard.position.set(0.12, -0.22, 0);
      const bladeGeo = track(new THREE.ConeGeometry(0.10, bladeLen, 4));
      bladeGeo.rotateZ(-Math.PI * 0.5);
      const blade = new THREE.Mesh(bladeGeo, weaponMat);
      blade.position.set(0.12 + bladeLen * 0.5, -0.22, 0);
      blade.castShadow = true;
      weaponPivot.add(guard, blade);
    }
    bodyPivot.add(weaponPivot);

    // Floating 3D HP Bar (hidden for Boss, which uses the dedicated HUD Boss Bar)
    const hpBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBg.position.set(0, e.h + 0.45, 0.1);
    hpBg.visible = false;

    const hpFillMat = track(new THREE.MeshBasicMaterial({ color: '#FF4D6D' }));
    const hpFill = new THREE.Mesh(this.hpFillGeo, hpFillMat);
    hpFill.position.set(0, e.h + 0.45, 0.12);
    hpFill.visible = false;
    root.add(hpBg, hpFill);

    this.group.add(root);
    return {
      root,
      bodyPivot,
      weaponPivot,
      leftLeg,
      rightLeg,
      bodyMat,
      weaponMat,
      hpBg,
      hpFill,
      orbitBlades,
      disposables,
    };
  }

  private disposeRig(rig: EnemyRig3D): void {
    this.group.remove(rig.root);
    for (const d of rig.disposables) d.dispose();
  }

  update(state: GameState): void {
    const activeIds = new Set<string>();

    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      const isDying = !e.alive && e.deathTimer > 0;
      if (!e.alive && !isDying) continue;
      activeIds.add(e.id);

      let rig = this.rigs.get(e.id);
      if (!rig) {
        rig = this.buildRig(e);
        this.rigs.set(e.id, rig);
      }

      rig.root.position.set(e.x, e.y, 0);

      if (isDying) {
        const frac = Math.max(0.01, e.deathTimer / (e.isBoss ? 1.1 : 0.45));
        rig.bodyPivot.rotation.z = (1 - frac) * 3.8;
        rig.bodyPivot.scale.setScalar((e.isBoss ? 1.55 : 1.0) * frac);
        rig.hpBg.visible = false;
        rig.hpFill.visible = false;
        continue;
      }

      // Facing
      const targetRotY = e.facing > 0 ? 0 : Math.PI;
      rig.bodyPivot.rotation.y += (targetRotY - rig.bodyPivot.rotation.y) * 0.35;

      // Hit-flash, Windup orange telegraph, & Boss Phase 2 enraged crimson glow!
      if (e.hitFlashTimer > 0) {
        rig.bodyMat.emissive.set('#FFE6A3');
        rig.bodyMat.emissiveIntensity = 1.25;
      } else if (e.aiState === 'windup') {
        rig.bodyMat.emissive.set('#FF6E30');
        rig.bodyMat.emissiveIntensity = 0.65 + Math.sin(state.time * 32) * 0.25;
      } else if (e.aiState === 'stagger') {
        rig.bodyMat.emissive.set('#5CE6FF');
        rig.bodyMat.emissiveIntensity = 0.55;
      } else if (e.isBoss && e.phase2) {
        rig.bodyMat.emissive.set('#FF2E55');
        rig.bodyMat.emissiveIntensity = 0.45;
      } else {
        rig.bodyMat.emissive.set('#000000');
        rig.bodyMat.emissiveIntensity = 0;
      }

      // Limb & weapon animations
      rig.bodyPivot.rotation.z = e.aiState === 'stagger' ? 0.28 : 0;
      if (e.aiState === 'windup') {
        rig.weaponPivot.rotation.z = 1.95;
      } else if (e.aiState === 'attack') {
        rig.weaponPivot.rotation.z = -1.25;
      } else if (Math.abs(e.vx) > 0.5) {
        const s = Math.sin(e.animTime * 9.5);
        rig.leftLeg.rotation.z = s * 0.65;
        rig.rightLeg.rotation.z = -s * 0.65;
        rig.weaponPivot.rotation.z = -0.25 + s * 0.15;
      } else {
        rig.leftLeg.rotation.z = 0;
        rig.rightLeg.rotation.z = 0;
        rig.weaponPivot.rotation.z = -0.2 + Math.sin(e.animTime * 2.5) * 0.08;
      }

      // Orbiting Sun-King halo blades
      if (rig.orbitBlades.length > 0) {
        for (let b = 0; b < rig.orbitBlades.length; b++) {
          const ang = state.time * (e.phase2 ? 4.4 : 2.2) + (b * Math.PI * 2) / rig.orbitBlades.length;
          const ob = rig.orbitBlades[b];
          ob.position.set(Math.cos(ang) * 1.55, 2.2 + Math.sin(ang * 2) * 0.28, Math.sin(ang) * 0.85);
          ob.rotation.y = state.time * 4;
          ob.rotation.x = state.time * 2.5;
        }
      }

      // Floating HP bar for non-boss damaged enemies
      const showHp = !e.isBoss && e.hp < e.maxHp;
      rig.hpBg.visible = showHp;
      rig.hpFill.visible = showHp;
      if (showHp) {
        const ratio = Math.max(0.03, e.hp / e.maxHp);
        rig.hpFill.scale.x = ratio;
        rig.hpFill.position.x = -(1 - ratio) * 0.54;
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.disposeRig(rig);
        this.rigs.delete(id);
      }
    }
  }

  clearAll(): void {
    for (const rig of this.rigs.values()) {
      this.disposeRig(rig);
    }
    this.rigs.clear();
  }

  dispose(): void {
    this.clearAll();
    this.hpBgGeo.dispose();
    this.hpFillGeo.dispose();
    this.hpBgMat.dispose();
  }
}
