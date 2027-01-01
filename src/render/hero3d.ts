import * as THREE from 'three';
import type { RunState } from '../core/types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import type { SharedVfxTextures } from './textures.ts';
import { SCARF_NODES } from '../core/scarf.ts';

function buildScarfGeometry(segments: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(segments * 2 * 3);
  const uvs = new Float32Array(segments * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i < segments; i++) {
    const t = i / (segments - 1);
    uvs[i * 4] = t;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = t;
    uvs[i * 4 + 3] = 1;
    if (i < segments - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Full human-proportioned (~2.1m scaled 1.15x) articulated hooded warrior rig with:
 * - Deep dark obsidian-slate tunic, antique bronze trim & chest diamond core (zero white blowout!)
 * - Split billowing cloak coattails & sharp hooded silhouette
 * - 2-segment arms wielding a curved luminous Sunblade scimitar
 * - 2-segment athletic legs animated through sprint/leap/slide/grind/slash poses
 * - Flowing twin-tail silk scarf extruded along perpendicular tangent normals
 */
export class Hero3DRig {
  readonly group = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly leftForearmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly rightForearmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly leftShinPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly rightShinPivot = new THREE.Group();
  private readonly coatLeft: THREE.Mesh;
  private readonly coatRight: THREE.Mesh;

  private readonly tunicMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly bladeMat: THREE.MeshStandardMaterial;
  private readonly scarfMatMain: THREE.MeshStandardMaterial;
  private readonly scarfMatSub: THREE.MeshStandardMaterial;
  private readonly slashMesh: THREE.Mesh;
  private readonly slashMat: THREE.MeshBasicMaterial;
  private readonly shieldMesh: THREE.Mesh;
  private readonly shieldMat: THREE.MeshBasicMaterial;

  private readonly mainScarfGeo: THREE.BufferGeometry;
  private readonly subScarfGeo: THREE.BufferGeometry;
  readonly mainScarfMesh: THREE.Mesh;
  readonly subScarfMesh: THREE.Mesh;
  readonly trailGroup = new THREE.Group();

  constructor(vfx: SharedVfxTextures) {
    this.tunicMat = new THREE.MeshStandardMaterial({
      color: '#171522',
      roughness: 0.72,
      metalness: 0.10,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: '#B88A3E',
      roughness: 0.42,
      metalness: 0.42,
      emissive: '#3B250A',
      emissiveIntensity: 0.08,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: '#FFF6D6',
      emissive: '#FFBE0B',
      emissiveIntensity: 1.85,
      roughness: 0.15,
    });
    this.bladeMat = new THREE.MeshStandardMaterial({
      color: '#FFF4C8',
      emissive: '#FFAE2B',
      emissiveIntensity: 1.45,
      roughness: 0.18,
      metalness: 0.55,
    });
    this.scarfMatMain = new THREE.MeshStandardMaterial({
      color: '#D92638',
      emissive: '#8A1220',
      emissiveIntensity: 0.24,
      roughness: 0.58,
      side: THREE.DoubleSide,
    });
    this.scarfMatSub = new THREE.MeshStandardMaterial({
      color: '#FFB703',
      emissive: '#A85200',
      emissiveIntensity: 0.24,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });

    this.group.add(this.bodyGroup);
    this.bodyGroup.add(this.torsoPivot);
    this.torsoPivot.position.set(0, 0.92, 0);

    // Athletic torso + sculpted bronze armor cuirass + glowing core + belt sash
    const torsoMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.58, 10),
      this.tunicMat
    );
    torsoMesh.position.set(0, 0.26, 0);
    torsoMesh.scale.set(0.90, 1, 1.15);
    torsoMesh.castShadow = true;
    this.torsoPivot.add(torsoMesh);

    const chestPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.30, 0.32, 0.36),
      this.trimMat
    );
    chestPlate.position.set(0.06, 0.32, 0);
    chestPlate.castShadow = true;
    this.torsoPivot.add(chestPlate);

    const chestCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      this.eyeMat
    );
    chestCore.position.set(0.22, 0.34, 0);
    this.torsoPivot.add(chestCore);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.11, 10),
      this.trimMat
    );
    belt.position.set(0, 0.02, 0);
    this.torsoPivot.add(belt);

    // Split billowing cloak coattails behind waist
    const flapGeo = new THREE.BoxGeometry(0.32, 0.44, 0.15);
    this.coatLeft = new THREE.Mesh(flapGeo, this.tunicMat);
    this.coatLeft.position.set(-0.14, -0.18, 0.12);
    this.coatLeft.rotation.z = -0.35;
    this.coatRight = new THREE.Mesh(flapGeo, this.tunicMat);
    this.coatRight.position.set(-0.14, -0.18, -0.12);
    this.coatRight.rotation.z = -0.52;
    this.torsoPivot.add(this.coatLeft, this.coatRight);

    // Scarf Collar Wrap
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.08, 8, 14),
      this.scarfMatMain
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.56, 0);
    this.torsoPivot.add(collar);

    // Sharp Hooded Head + trailing peak + bronze trim + recessed dark face + glowing eyes
    const headGroup = new THREE.Group();
    headGroup.position.set(0.04, 0.72, 0);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), this.tunicMat);
    hood.scale.set(1.10, 1.02, 0.96);
    hood.castShadow = true;
    headGroup.add(hood);

    const hoodTail = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.48, 8), this.tunicMat);
    hoodTail.rotation.z = 1.18;
    hoodTail.position.set(-0.24, 0.07, 0);
    headGroup.add(hoodTail);

    const hoodRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.028, 6, 12, Math.PI * 1.25),
      this.trimMat
    );
    hoodRim.rotation.y = Math.PI * 0.5;
    hoodRim.rotation.z = -Math.PI * 0.1;
    hoodRim.position.set(0.14, 0.0, 0);
    headGroup.add(hoodRim);

    const eyeGeo = new THREE.SphereGeometry(0.036, 8, 6);
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(0.20, 0.015, 0.068);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.20, 0.015, -0.068);
    headGroup.add(leftEye, rightEye);
    this.torsoPivot.add(headGroup);

    // Shoulder Pauldrons
    const pauldronGeo = new THREE.SphereGeometry(0.145, 8, 8);
    const lp = new THREE.Mesh(pauldronGeo, this.trimMat);
    lp.position.set(0, 0.48, 0.24);
    lp.scale.set(1.15, 0.70, 1.15);
    const rp = new THREE.Mesh(pauldronGeo, this.trimMat);
    rp.position.set(0, 0.48, -0.24);
    rp.scale.set(1.15, 0.70, 1.15);
    this.torsoPivot.add(lp, rp);

    const upperArmGeo = new THREE.CapsuleGeometry(0.068, 0.22, 4, 8);
    const foreArmGeo = new THREE.CapsuleGeometry(0.058, 0.22, 4, 8);
    const thighGeo = new THREE.CapsuleGeometry(0.092, 0.28, 4, 8);
    const shinGeo = new THREE.CapsuleGeometry(0.075, 0.30, 4, 8);

    // Left Arm (back Z+)
    this.leftArmPivot.position.set(0, 0.46, 0.25);
    const lUpper = new THREE.Mesh(upperArmGeo, this.tunicMat);
    lUpper.position.set(0, -0.15, 0);
    this.leftArmPivot.add(lUpper);
    this.leftForearmPivot.position.set(0, -0.30, 0);
    const lFore = new THREE.Mesh(foreArmGeo, this.trimMat);
    lFore.position.set(0, -0.14, 0);
    this.leftForearmPivot.add(lFore);
    this.leftArmPivot.add(this.leftForearmPivot);
    this.torsoPivot.add(this.leftArmPivot);

    // Right Arm (front weapon arm Z-)
    this.rightArmPivot.position.set(0, 0.46, -0.25);
    const rUpper = new THREE.Mesh(upperArmGeo, this.tunicMat);
    rUpper.position.set(0, -0.15, 0);
    this.rightArmPivot.add(rUpper);
    this.rightForearmPivot.position.set(0, -0.30, 0);
    const rFore = new THREE.Mesh(foreArmGeo, this.trimMat);
    rFore.position.set(0, -0.14, 0);
    this.rightForearmPivot.add(rFore);

    // Curved Luminous Sunblade (ExtrudeGeometry scimitar)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.028);
    bladeShape.quadraticCurveTo(0.45, -0.08, 1.08, 0.08);
    bladeShape.quadraticCurveTo(1.26, 0.15, 1.38, 0.24);
    bladeShape.quadraticCurveTo(0.88, 0.03, 0, 0.048);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.034,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    bladeGeo.translate(0, 0, -0.017);
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0.08, -0.26, -0.02);
    swordGroup.rotation.z = -0.35;

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.22, 8), this.trimMat);
    hilt.rotation.z = Math.PI * 0.5;
    hilt.position.x = -0.08;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.09), this.trimMat);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    swordGroup.add(hilt, guard, blade);
    this.rightForearmPivot.add(swordGroup);

    this.rightArmPivot.add(this.rightForearmPivot);
    this.torsoPivot.add(this.rightArmPivot);

    // Left Leg
    this.leftLegPivot.position.set(0, 0.90, 0.12);
    const lThigh = new THREE.Mesh(thighGeo, this.tunicMat);
    lThigh.position.set(0, -0.20, 0);
    lThigh.castShadow = true;
    this.leftLegPivot.add(lThigh);
    this.leftShinPivot.position.set(0, -0.42, 0);
    const lShin = new THREE.Mesh(shinGeo, this.trimMat);
    lShin.position.set(0, -0.21, 0);
    lShin.castShadow = true;
    const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.13), this.tunicMat);
    lBoot.position.set(0.06, -0.42, 0);
    this.leftShinPivot.add(lShin, lBoot);
    this.leftLegPivot.add(this.leftShinPivot);
    this.bodyGroup.add(this.leftLegPivot);

    // Right Leg
    this.rightLegPivot.position.set(0, 0.90, -0.12);
    const rThigh = new THREE.Mesh(thighGeo, this.tunicMat);
    rThigh.position.set(0, -0.20, 0);
    rThigh.castShadow = true;
    this.rightLegPivot.add(rThigh);
    this.rightShinPivot.position.set(0, -0.42, 0);
    const rShin = new THREE.Mesh(shinGeo, this.trimMat);
    rShin.position.set(0, -0.21, 0);
    rShin.castShadow = true;
    const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.13), this.tunicMat);
    rBoot.position.set(0.06, -0.42, 0);
    this.rightShinPivot.add(rShin, rBoot);
    this.rightLegPivot.add(this.rightShinPivot);
    this.bodyGroup.add(this.rightLegPivot);

    // Dynamic sweeping Crescent Blade Slash Arc
    this.slashMat = new THREE.MeshBasicMaterial({
      map: vfx.slashMap,
      color: '#FFE08A',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.slashMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), this.slashMat);
    this.slashMesh.position.set(1.2, 1.1, 0.25);
    this.group.add(this.slashMesh);

    // Brief Impact Shield Flash Shell (only on hit invulnerability!)
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: '#6BF0E8',
      wireframe: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.28, 1), this.shieldMat);
    this.shieldMesh.position.set(0, 1.1, 0);
    this.group.add(this.shieldMesh);

    // Twin-Tail Silk Scarf
    this.mainScarfGeo = buildScarfGeometry(SCARF_NODES);
    this.subScarfGeo = buildScarfGeometry(SCARF_NODES);
    this.mainScarfMesh = new THREE.Mesh(this.mainScarfGeo, this.scarfMatMain);
    this.mainScarfMesh.frustumCulled = false;
    this.subScarfMesh = new THREE.Mesh(this.subScarfGeo, this.scarfMatSub);
    this.subScarfMesh.frustumCulled = false;
    this.trailGroup.add(this.mainScarfMesh, this.subScarfMesh);
  }

  update(state: RunState, palette: WorldPalette): void {
    const r = state.runner;
    this.group.position.set(r.x, r.y, 0);

    const isObs = palette.id === 'observatory';
    this.tunicMat.color.set(palette.heroBody);
    this.trimMat.color.set(isObs ? '#6A839E' : '#B88A3E');
    this.eyeMat.color.set(palette.accentGlow);
    this.eyeMat.emissive.set(palette.accent);
    this.bladeMat.color.set(palette.accentGlow);
    this.bladeMat.emissive.set(state.overdrive ? palette.accentGlow : palette.accent);
    this.bladeMat.emissiveIntensity = r.slashTimer > 0 || state.overdrive ? 2.1 : 1.45;
    this.scarfMatMain.color.set(palette.scarfBase);
    this.scarfMatMain.emissive.set(palette.scarfBase);
    this.scarfMatMain.emissiveIntensity = state.overdrive ? 0.95 : isObs ? 0.55 : 0.24;
    this.scarfMatSub.color.set(palette.scarfFlow);
    this.scarfMatSub.emissive.set(palette.scarfFlow);
    this.scarfMatSub.emissiveIntensity = state.overdrive ? 1.05 : isObs ? 0.62 : 0.28;

    // 1.15x heroic scale for crisp combat presence
    this.bodyGroup.scale.set(r.squashX * 1.15, r.squashY * 1.15, 1.15);
    this.bodyGroup.rotation.z = -(r.leanAngle + r.spinAngle);

    // Dynamic cloak flap flutter
    const flutter = Math.sin(state.time * 12) * 0.14;
    this.coatLeft.rotation.z = -0.35 - Math.min(0.45, r.vx * 0.025) + flutter;
    this.coatRight.rotation.z = -0.52 - Math.min(0.45, r.vx * 0.025) - flutter;

    if (r.sliding) {
      this.torsoPivot.position.set(0, 0.52, 0);
      this.torsoPivot.rotation.z = 0.78;
      this.leftLegPivot.position.set(0.18, 0.46, 0.12);
      this.leftLegPivot.rotation.z = 1.15;
      this.leftShinPivot.rotation.z = -0.35;
      this.rightLegPivot.position.set(0.10, 0.44, -0.12);
      this.rightLegPivot.rotation.z = 0.55;
      this.rightShinPivot.rotation.z = -1.25;
      this.rightArmPivot.rotation.z = -0.85;
      this.leftArmPivot.rotation.z = 0.95;
    } else if (r.slashTimer > 0 || r.dashing) {
      this.torsoPivot.position.set(0.08, 0.92, 0);
      this.torsoPivot.rotation.z = -0.32;
      this.leftLegPivot.position.set(-0.08, 0.88, 0.12);
      this.leftLegPivot.rotation.z = -0.78;
      this.leftShinPivot.rotation.z = -0.25;
      this.rightLegPivot.position.set(0.06, 0.88, -0.12);
      this.rightLegPivot.rotation.z = 0.85;
      this.rightShinPivot.rotation.z = -0.95;
      this.rightArmPivot.rotation.z = 1.48 - (r.slashTimer / 0.26) * 2.1;
      this.rightForearmPivot.rotation.z = 0.22;
      this.leftArmPivot.rotation.z = -1.05;
      this.leftForearmPivot.rotation.z = 0.45;
    } else if (r.grinding) {
      this.torsoPivot.position.set(0, 0.94, 0);
      this.torsoPivot.rotation.z = -0.18;
      this.leftLegPivot.position.set(0, 0.90, 0.12);
      this.leftLegPivot.rotation.z = -0.38;
      this.leftShinPivot.rotation.z = -0.45;
      this.rightLegPivot.position.set(0, 0.90, -0.12);
      this.rightLegPivot.rotation.z = 0.58;
      this.rightShinPivot.rotation.z = -0.55;
      this.rightArmPivot.rotation.z = 0.55;
      this.leftArmPivot.rotation.z = -0.75;
    } else if (!r.grounded) {
      this.torsoPivot.position.set(0, 0.96, 0);
      this.torsoPivot.rotation.z = r.gliding ? -0.35 : -0.14;
      this.leftLegPivot.position.set(0, 0.90, 0.12);
      this.leftLegPivot.rotation.z = -0.62;
      this.leftShinPivot.rotation.z = -0.78;
      this.rightLegPivot.position.set(0, 0.90, -0.12);
      this.rightLegPivot.rotation.z = 0.72;
      this.rightShinPivot.rotation.z = -0.82;
      this.rightArmPivot.rotation.z = r.gliding ? -0.9 : 0.75;
      this.rightForearmPivot.rotation.z = 0.45;
      this.leftArmPivot.rotation.z = r.gliding ? -1.1 : -0.65;
      this.leftForearmPivot.rotation.z = 0.45;
    } else {
      const p = r.runPhase;
      const bounce = Math.abs(Math.sin(p)) * 0.09;
      this.torsoPivot.position.set(0, 0.92 + bounce, 0);
      this.torsoPivot.rotation.z = -0.22;
      this.leftLegPivot.position.set(0, 0.90 + bounce, 0.12);
      this.rightLegPivot.position.set(0, 0.90 + bounce, -0.12);

      const sL = Math.sin(p);
      const sR = Math.sin(p + Math.PI);
      this.leftLegPivot.rotation.z = sL * 0.78;
      this.leftShinPivot.rotation.z = -Math.max(0.12, -Math.cos(p) * 1.05 + 0.35);
      this.rightLegPivot.rotation.z = sR * 0.78;
      this.rightShinPivot.rotation.z = -Math.max(0.12, -Math.cos(p + Math.PI) * 1.05 + 0.35);

      this.leftArmPivot.rotation.z = sR * 0.75;
      this.leftForearmPivot.rotation.z = 0.65;
      this.rightArmPivot.rotation.z = -0.35 + sL * 0.42;
      this.rightForearmPivot.rotation.z = 0.38;
    }

    if (r.slashTimer > 0) {
      const k = r.slashTimer / 0.26;
      this.slashMat.opacity = Math.sin(k * Math.PI) * 0.92;
      this.slashMat.color.set(palette.accentGlow);
      this.slashMesh.rotation.z = -0.35 + (1 - k) * 0.65;
      const sc = 0.85 + (1 - k) * 0.38;
      this.slashMesh.scale.set(sc, sc, 1);
      this.slashMesh.visible = true;
    } else {
      this.slashMesh.visible = false;
    }

    if (r.invulnTimer > 0) {
      this.shieldMat.opacity = Math.min(0.55, r.invulnTimer * 0.55);
      this.shieldMat.color.set(palette.accentGlow);
      this.shieldMesh.rotation.y = state.time * 4.5;
      this.shieldMesh.rotation.x = state.time * 2.2;
      this.shieldMesh.visible = true;
    } else {
      this.shieldMesh.visible = false;
    }

    this.updateScarfMesh(this.mainScarfGeo, state, 0, 0.19, 1.04, 0.18);
    this.updateScarfMesh(this.subScarfGeo, state, 1.35, 0.13, 0.86, -0.22);
  }

  private updateScarfMesh(
    geo: THREE.BufferGeometry,
    state: RunState,
    phaseOffset: number,
    baseHalfW: number,
    lenScale: number,
    zOff: number
  ): void {
    const scarf = state.scarf;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const count = Math.min(SCARF_NODES, scarf.length);
    const sxArr = new Float32Array(count);
    const syArr = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const n = scarf[i];
      const rippleY = Math.sin(state.time * 10.5 - i * 0.65 + phaseOffset) * 0.17 * t * lenScale;
      sxArr[i] = scarf[0].x + (n.x - scarf[0].x) * lenScale;
      syArr[i] = scarf[0].y + 0.18 + (n.y - scarf[0].y) * lenScale + rippleY;
    }

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(count - 1, i + 1);
      let tx = sxArr[i1] - sxArr[i0];
      let ty = syArr[i1] - syArr[i0];
      const tLen = Math.hypot(tx, ty) || 1;
      tx /= tLen;
      ty /= tLen;
      // Perpendicular 2D normal so vertical/curved swoops keep silky ribbon width!
      const nx = -ty;
      const ny = tx;

      const halfW = baseHalfW * (1 - t * 0.72) * (state.overdrive ? 1.25 : 1.0);
      const z = zOff + Math.sin(state.time * 7.5 - i * 0.52 + phaseOffset) * 0.22 * t;

      arr[i * 6] = sxArr[i] - nx * halfW;
      arr[i * 6 + 1] = syArr[i] - ny * halfW;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = sxArr[i] + nx * halfW;
      arr[i * 6 + 4] = syArr[i] + ny * halfW;
      arr[i * 6 + 5] = z;
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  dispose(): void {
    this.mainScarfGeo.dispose();
    this.subScarfGeo.dispose();
    this.tunicMat.dispose();
    this.trimMat.dispose();
    this.eyeMat.dispose();
    this.bladeMat.dispose();
    this.scarfMatMain.dispose();
    this.scarfMatSub.dispose();
    this.slashMat.dispose();
    this.shieldMat.dispose();
  }
}
