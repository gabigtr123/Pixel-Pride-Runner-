import * as THREE from 'three';
import type { GameState } from '../core/types.ts';
import { addOutlineMesh, createToonMaterial } from './toonMaterials.ts';

/**
 * 100% True 3D Articulated Low-Poly Hero Rig (ZERO 2D cutouts!):
 * - Sculpted hooded knight/ronin helm with glowing amber visor
 * - Armored torso + gold shoulder pauldrons + articulated legs & arms
 * - 4-segment articulated 3D flowing crimson cape
 * - Gleaming 3D Sunblade sword + 3D parry shield aura
 */
export class HeroMesh3D {
  readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly swordArmPivot = new THREE.Group();
  private readonly offArmPivot = new THREE.Group();
  private readonly capeGeo: THREE.PlaneGeometry;
  private readonly parryAura: THREE.Mesh;
  private readonly swordBladeMat: THREE.MeshToonMaterial;
  private readonly bladeLight: THREE.PointLight;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    const track = <T extends { dispose: () => void }>(o: T): T => {
      this.disposables.push(o);
      return o;
    };

    const cloakMat = track(createToonMaterial('#2F284F'));
    const armorMat = track(createToonMaterial('#4B4373'));
    const darkMat = track(createToonMaterial('#191529'));
    const goldMat = track(createToonMaterial('#E8B44C', { emissive: '#6E420D', emissiveIntensity: 0.25 }));
    const crimsonMat = track(
      new THREE.MeshToonMaterial({
        color: '#E02A4B',
        emissive: '#6B0D20',
        emissiveIntensity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    const visorMat = track(new THREE.MeshBasicMaterial({ color: '#FFF4B8' }));
    this.swordBladeMat = track(
      createToonMaterial('#FFF3C2', { emissive: '#FFBE42', emissiveIntensity: 0.85 })
    );

    this.root.add(this.bodyPivot);

    // Sculpted Tapered Armored Chestplate (broader shoulders, athletic waist)
    const torsoGeo = track(new THREE.CylinderGeometry(0.26, 0.19, 0.64, 6));
    const torso = new THREE.Mesh(torsoGeo, armorMat);
    torso.position.y = 0.88;
    torso.castShadow = true;
    torso.add(addOutlineMesh(torsoGeo, 1.09));
    this.bodyPivot.add(torso);

    // Gold belt buckle & armored tassets
    const belt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.21, 0.24, 0.16, 6)), goldMat);
    belt.position.y = 0.58;
    this.bodyPivot.add(belt);

    // Crimson neck scarf collar
    const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.28, 0.16, 7)), crimsonMat);
    collar.position.y = 1.22;
    this.bodyPivot.add(collar);

    // Sculpted Pointed Hooded Helm & Glowing Visor Eyes
    this.headGroup.position.set(0, 1.43, 0);
    const hoodGeo = track(new THREE.DodecahedronGeometry(0.25, 0));
    const hood = new THREE.Mesh(hoodGeo, cloakMat);
    hood.castShadow = true;
    hood.add(addOutlineMesh(hoodGeo, 1.10));
    this.headGroup.add(hood);

    const hoodTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.18, 0.34, 5)), cloakMat);
    hoodTip.position.set(-0.18, 0.08, 0);
    hoodTip.rotation.z = 1.15;
    this.headGroup.add(hoodTip);

    const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.20, 0.07, 0.18)), visorMat);
    visor.position.set(0.16, 0.02, 0);
    this.headGroup.add(visor);
    this.bodyPivot.add(this.headGroup);

    // Sculpted Tapered Gold Shoulder Pauldrons
    const pauldronGeo = track(new THREE.ConeGeometry(0.20, 0.24, 5));
    const leftPauldron = new THREE.Mesh(pauldronGeo, goldMat);
    leftPauldron.position.set(0, 1.16, -0.24);
    leftPauldron.rotation.x = -0.5;
    const rightPauldron = new THREE.Mesh(pauldronGeo, goldMat);
    rightPauldron.position.set(0, 1.16, 0.24);
    rightPauldron.rotation.x = 0.5;
    this.bodyPivot.add(leftPauldron, rightPauldron);

    // Tapered Articulated Legs & Armored Greaves
    const legGeo = track(new THREE.CylinderGeometry(0.10, 0.07, 0.56, 6));
    this.leftLegPivot.position.set(0, 0.58, -0.11);
    const leftLeg = new THREE.Mesh(legGeo, darkMat);
    leftLeg.position.y = -0.28;
    leftLeg.castShadow = true;
    this.leftLegPivot.add(leftLeg);

    this.rightLegPivot.position.set(0, 0.58, 0.11);
    const rightLeg = new THREE.Mesh(legGeo, darkMat);
    rightLeg.position.y = -0.28;
    rightLeg.castShadow = true;
    this.rightLegPivot.add(rightLeg);
    this.bodyPivot.add(this.leftLegPivot, this.rightLegPivot);

    // Articulated Off-Arm
    const armGeo = track(new THREE.CylinderGeometry(0.08, 0.06, 0.48, 5));
    this.offArmPivot.position.set(0, 1.12, -0.24);
    const offArm = new THREE.Mesh(armGeo, cloakMat);
    offArm.position.y = -0.22;
    this.offArmPivot.add(offArm);
    this.bodyPivot.add(this.offArmPivot);

    // Articulated Sword Arm + Sculpted Crossguard & Tapered Diamond 3D Sunblade
    this.swordArmPivot.position.set(0.05, 1.12, 0.25);
    const swordArm = new THREE.Mesh(armGeo, cloakMat);
    swordArm.position.y = -0.22;
    this.swordArmPivot.add(swordArm);

    const crossguard = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.34, 0.12)), goldMat);
    crossguard.position.set(0.18, -0.44, 0);
    this.swordArmPivot.add(crossguard);

    const bladeGeo = track(new THREE.ConeGeometry(0.09, 1.25, 4));
    bladeGeo.rotateZ(-Math.PI * 0.5);
    const blade = new THREE.Mesh(bladeGeo, this.swordBladeMat);
    blade.position.set(0.84, -0.44, 0);
    blade.castShadow = true;
    this.swordArmPivot.add(blade);
    this.bodyPivot.add(this.swordArmPivot);

    // Continuous Connected Flowing 3D Crimson Cape Mesh (ZERO disconnected floating cubes!)
    this.capeGeo = track(new THREE.PlaneGeometry(1.15, 0.42, 6, 1));
    const capeMesh = new THREE.Mesh(this.capeGeo, crimsonMat);
    capeMesh.position.set(-0.18, 1.16, 0);
    capeMesh.castShadow = true;
    this.bodyPivot.add(capeMesh);

    // 3D Timed Parry Ring Aura
    this.parryAura = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.72, 0.06, 8, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#6EF3FF', transparent: true, opacity: 0.85 }))
    );
    this.parryAura.position.set(0.45, 0.95, 0);
    this.parryAura.rotation.y = Math.PI * 0.5;
    this.parryAura.visible = false;
    this.bodyPivot.add(this.parryAura);

    // Dynamic blade & hero warm PointLight
    this.bladeLight = new THREE.PointLight('#FFE08A', 2.8, 7.0, 1.5);
    this.bladeLight.position.set(0.4, 1.1, 0.8);
    this.bodyPivot.add(this.bladeLight);
  }

  update(state: GameState): void {
    const p = state.player;
    this.root.position.set(p.x, p.y, 0);

    const targetRotY = p.facing > 0 ? 0 : Math.PI;
    this.bodyPivot.rotation.y += (targetRotY - this.bodyPivot.rotation.y) * 0.38;

    const hasEmber = state.relics.includes('ember_edge');
    this.swordBladeMat.emissive.set(hasEmber ? '#FF6B2B' : '#FFBE42');
    this.bladeLight.color.set(p.parryTimer > 0 ? '#6EF3FF' : hasEmber ? '#FF8C42' : '#FFE08A');

    this.parryAura.visible = p.parryTimer > 0 || p.parrySuccessTimer > 0;
    if (this.parryAura.visible) {
      this.parryAura.scale.setScalar(1.0 + Math.sin(state.time * 28) * 0.1);
    }

    this.bodyPivot.visible = !(p.invulnTimer > 0 && p.dodgeTimer <= 0 && Math.floor(state.time * 22) % 2 === 0);
    this.bodyPivot.rotation.z = 0;
    this.bodyPivot.position.y = 0;

    if (p.action === 'dodge') {
      const frac = 1 - p.dodgeTimer / 0.22;
      this.bodyPivot.rotation.z = -frac * Math.PI * 2;
      this.bodyPivot.position.y = 0.65 * Math.sin(frac * Math.PI) * 0.35;
      this.leftLegPivot.rotation.z = 0.9;
      this.rightLegPivot.rotation.z = -0.7;
      this.swordArmPivot.rotation.z = -1.2;
    } else if (p.action === 'attack' || p.action === 'pogo') {
      const swingFrac = 1 - p.attackTimer / 0.20;
      if (p.isPogoAttack) {
        this.swordArmPivot.rotation.z = -1.55 + Math.sin(swingFrac * Math.PI) * 0.4;
        this.bodyPivot.rotation.z = -0.18;
      } else if (p.attackCombo === 1) {
        this.swordArmPivot.rotation.z = 1.8 - swingFrac * 3.1;
        this.bodyPivot.rotation.z = -0.18;
      } else if (p.attackCombo === 2) {
        this.swordArmPivot.rotation.z = -1.4 + swingFrac * 3.0;
        this.bodyPivot.rotation.z = 0.12;
      } else {
        this.swordArmPivot.rotation.z = 2.2 - swingFrac * 3.8;
        this.bodyPivot.rotation.z = -0.28;
      }
      this.leftLegPivot.rotation.z = 0.45;
      this.rightLegPivot.rotation.z = -0.45;
    } else if (p.action === 'parry') {
      this.swordArmPivot.rotation.z = 1.35;
      this.offArmPivot.rotation.z = 0.7;
      this.bodyPivot.rotation.z = 0.12;
    } else if (p.action === 'wallSlide') {
      this.bodyPivot.rotation.z = 0.14;
      this.leftLegPivot.rotation.z = 0.35;
      this.rightLegPivot.rotation.z = -0.15;
      this.swordArmPivot.rotation.z = 0.8;
    } else if (p.action === 'jump' || p.action === 'fall') {
      this.leftLegPivot.rotation.z = p.vy > 0 ? 0.55 : 0.25;
      this.rightLegPivot.rotation.z = p.vy > 0 ? -0.35 : -0.45;
      this.swordArmPivot.rotation.z = p.vy > 0 ? 0.65 : -0.45;
      this.offArmPivot.rotation.z = -0.5;
    } else if (p.action === 'run') {
      const s = Math.sin(p.runCycle);
      this.leftLegPivot.rotation.z = s * 0.78;
      this.rightLegPivot.rotation.z = -s * 0.78;
      this.offArmPivot.rotation.z = -s * 0.62;
      this.swordArmPivot.rotation.z = -0.55 + s * 0.22;
      this.bodyPivot.rotation.z = -0.14;
      this.bodyPivot.position.y = Math.abs(Math.cos(p.runCycle)) * 0.08;
    } else {
      const breathe = Math.sin(state.time * 2.8);
      this.leftLegPivot.rotation.z = 0.08;
      this.rightLegPivot.rotation.z = -0.08;
      this.offArmPivot.rotation.z = -0.12 + breathe * 0.06;
      this.swordArmPivot.rotation.z = -0.32 + breathe * 0.08;
      this.headGroup.position.y = 1.43 + breathe * 0.025;
    }

    // Smooth continuous vertex ripple on the 3D crimson cape mesh!
    const pos = this.capeGeo.attributes.position as THREE.BufferAttribute;
    const speedRatio = Math.min(1, Math.abs(p.vx) / 8.8);
    const cols = 7;
    for (let col = 0; col < cols; col++) {
      const t = col / (cols - 1); // 0 at neck, 1 at trailing hem
      const len = 0.55 + speedRatio * 0.55;
      const cx = -t * len;
      const sag = -t * (0.72 - speedRatio * 0.48);
      const wave = Math.sin(state.time * (5.2 + speedRatio * 8.0) - t * 4.2) * (0.04 + t * (0.08 + speedRatio * 0.14));
      const halfW = 0.16 + t * 0.08;
      // Top row vertex (z = +halfW) and bottom row vertex (z = -halfW)
      pos.setXYZ(col, cx, sag + wave, halfW);
      pos.setXYZ(cols + col, cx, sag + wave - 0.10, -halfW);
    }
    pos.needsUpdate = true;
    this.capeGeo.computeVertexNormals();
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
