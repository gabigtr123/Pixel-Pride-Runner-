import * as THREE from 'three';
import type { GameState } from '../core/types.ts';
import {
  attachOutline,
  buildArmoredBoot,
  buildCurvedPauldron,
  buildSculptedBuckler,
  buildSculptedSword,
} from './sculptUtils3d.ts';
import { createCharacterMaterial } from './toonMaterials.ts';

/**
 * 100% True 3D Sculpted Cel-Shaded Hero Rig — "The Sunblade Knight-Errant":
 * - Multi-jointed 2-segment legs (cuisse, knee-cop, greave, grounded armored sabaton)
 * - V-tapered LatheGeometry breastplate cuirass, leather belt & buckle, hip tassets, tabard tails
 * - 10×4 vertex-animated swallowtail crimson cape + layered scarf collar
 * - Draped LatheGeometry pointed hood, cheek plates, gold brow coronet, recessed void & twin glowing eye-slits
 * - 2-jointed arms with curved pauldrons, vambraces, gloved gauntlets, domed buckler & beveled Sunblade
 */
export class HeroMesh3D {
  readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly pelvisGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headPivot = new THREE.Group();

  private readonly leftThighPivot = new THREE.Group();
  private readonly leftKneePivot = new THREE.Group();
  private readonly leftAnklePivot = new THREE.Group();
  private readonly rightThighPivot = new THREE.Group();
  private readonly rightKneePivot = new THREE.Group();
  private readonly rightAnklePivot = new THREE.Group();

  private readonly leftShoulderPivot = new THREE.Group();
  private readonly leftElbowPivot = new THREE.Group();
  private readonly rightShoulderPivot = new THREE.Group();
  private readonly rightElbowPivot = new THREE.Group();
  private readonly swordHandPivot = new THREE.Group();

  private readonly frontTabard = new THREE.Mesh();
  private readonly backTabard = new THREE.Mesh();
  private readonly capeGeo: THREE.PlaneGeometry;
  private readonly parryAura: THREE.Mesh;
  private readonly swordBladeMat: THREE.MeshToonMaterial;
  private readonly swordFullerMat: THREE.MeshToonMaterial;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly bladeLight: THREE.PointLight;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    const track = <T extends { dispose: () => void }>(o: T): T => {
      this.disposables.push(o);
      return o;
    };

    // Sculpted Knight-Errant Palette with Fresnel Cel-Rim Highlights
    const plateMat = track(
      createCharacterMaterial('#8C9BB8', {
        rimColor: '#E3F0FF',
        rimStrength: 0.48,
      })
    );
    const gambesonMat = track(
      createCharacterMaterial('#3A3260', {
        rimColor: '#A6BDFF',
        rimStrength: 0.44,
      })
    );
    const goldMat = track(
      createCharacterMaterial('#F0B94D', {
        emissive: '#6E420A',
        emissiveIntensity: 0.22,
        rimColor: '#FFF4B8',
        rimStrength: 0.56,
      })
    );
    const leatherMat = track(
      createCharacterMaterial('#3D2520', {
        rimColor: '#9A6C5C',
        rimStrength: 0.22,
      })
    );
    const crimsonMat = track(
      createCharacterMaterial('#E02649', {
        emissive: '#590A1A',
        emissiveIntensity: 0.24,
        rimColor: '#FF8FA3',
        rimStrength: 0.50,
        doubleSide: true,
      })
    );
    const faceVoidMat = track(new THREE.MeshBasicMaterial({ color: '#080510' }));
    this.eyeMat = track(new THREE.MeshBasicMaterial({ color: '#FFF2A6' }));
    this.swordBladeMat = track(
      createCharacterMaterial('#EDF4FF', {
        emissive: '#FFB84D',
        emissiveIntensity: 0.42,
        rimColor: '#FFFFFF',
        rimStrength: 0.72,
      })
    );
    this.swordFullerMat = track(
      createCharacterMaterial('#FFF3B8', {
        emissive: '#FFB030',
        emissiveIntensity: 0.95,
        rimColor: '#FFFFFF',
        rimStrength: 0.45,
      })
    );

    this.root.add(this.bodyPivot);

    // ─── PELVIS & MULTI-JOINTED LEGS (Hip at y = 0.78 -> sole strictly at y = 0.00) ───
    this.pelvisGroup.position.set(0, 0.78, 0);
    this.bodyPivot.add(this.pelvisGroup);

    const pelvisGeo = track(new THREE.CylinderGeometry(0.19, 0.165, 0.16, 10));
    pelvisGeo.scale(0.84, 1, 1.15);
    const pelvis = new THREE.Mesh(pelvisGeo, gambesonMat);
    pelvis.castShadow = true;
    attachOutline(pelvis, track, 0.013);
    this.pelvisGroup.add(pelvis);

    // Thick leather waist belt + beveled gold sun-buckle
    const beltGeo = track(new THREE.CylinderGeometry(0.205, 0.205, 0.085, 12));
    beltGeo.scale(0.86, 1, 1.16);
    const belt = new THREE.Mesh(beltGeo, leatherMat);
    belt.position.y = 0.06;
    belt.castShadow = true;
    attachOutline(belt, track, 0.011);
    this.pelvisGroup.add(belt);

    const buckleGeo = track(new THREE.BoxGeometry(0.055, 0.10, 0.11));
    const buckle = new THREE.Mesh(buckleGeo, goldMat);
    buckle.position.set(0.175, 0.06, 0);
    attachOutline(buckle, track, 0.009);
    this.pelvisGroup.add(buckle);

    // Side armored hip tassets
    const tassetShape = new THREE.Shape();
    tassetShape.moveTo(-0.10, 0);
    tassetShape.lineTo(0.10, 0);
    tassetShape.lineTo(0.12, -0.22);
    tassetShape.lineTo(0, -0.28);
    tassetShape.lineTo(-0.11, -0.22);
    tassetShape.closePath();
    const tassetGeo = track(
      new THREE.ExtrudeGeometry(tassetShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.007,
        bevelSegments: 2,
      })
    );
    tassetGeo.translate(0, 0, -0.018);
    tassetGeo.computeVertexNormals();
    const leftTasset = new THREE.Mesh(tassetGeo, plateMat);
    leftTasset.position.set(0, 0.03, -0.215);
    leftTasset.rotation.x = 0.16;
    leftTasset.castShadow = true;
    attachOutline(leftTasset, track, 0.011);
    const rightTasset = new THREE.Mesh(tassetGeo, plateMat);
    rightTasset.position.set(0, 0.03, 0.215);
    rightTasset.rotation.x = -0.16;
    rightTasset.castShadow = true;
    attachOutline(rightTasset, track, 0.011);
    this.pelvisGroup.add(leftTasset, rightTasset);

    // Split crimson cloth tabard tails (front & rear)
    const tabardShape = new THREE.Shape();
    tabardShape.moveTo(-0.11, 0);
    tabardShape.lineTo(0.11, 0);
    tabardShape.lineTo(0.13, -0.34);
    tabardShape.lineTo(0, -0.44);
    tabardShape.lineTo(-0.13, -0.34);
    tabardShape.closePath();
    const tabardGeo = track(
      new THREE.ExtrudeGeometry(tabardShape, {
        depth: 0.018,
        bevelEnabled: false,
      })
    );
    tabardGeo.translate(0, 0, -0.009);
    tabardGeo.rotateY(Math.PI * 0.5);
    tabardGeo.computeVertexNormals();

    this.frontTabard.geometry = tabardGeo;
    this.frontTabard.material = crimsonMat;
    this.frontTabard.position.set(0.165, 0.04, 0);
    this.frontTabard.castShadow = true;
    attachOutline(this.frontTabard, track, 0.009);

    this.backTabard.geometry = tabardGeo;
    this.backTabard.material = crimsonMat;
    this.backTabard.position.set(-0.165, 0.04, 0);
    this.backTabard.castShadow = true;
    attachOutline(this.backTabard, track, 0.009);
    this.pelvisGroup.add(this.frontTabard, this.backTabard);

    // Shared leg geometries: thigh = 0.34m, shin = 0.30m, boot sole = -0.14m -> total 0.78m
    const thighGeo = track(new THREE.CylinderGeometry(0.095, 0.075, 0.34, 8));
    const kneeGeo = track(new THREE.OctahedronGeometry(0.088, 1));
    const shinGeo = track(new THREE.CylinderGeometry(0.080, 0.064, 0.30, 8));
    const hipBallGeo = track(new THREE.SphereGeometry(0.088, 8, 6));

    const buildLeg = (
      thighPivot: THREE.Group,
      kneePivot: THREE.Group,
      anklePivot: THREE.Group,
      zOff: number
    ): void => {
      thighPivot.position.set(0, 0, zOff);
      const hipBall = new THREE.Mesh(hipBallGeo, gambesonMat);
      thighPivot.add(hipBall);

      const thigh = new THREE.Mesh(thighGeo, gambesonMat);
      thigh.position.y = -0.17;
      thigh.castShadow = true;
      attachOutline(thigh, track, 0.012);
      thighPivot.add(thigh);

      // Front armored cuisse plate on thigh
      const cuisseGeo = track(new THREE.BoxGeometry(0.055, 0.24, 0.125));
      const cuisse = new THREE.Mesh(cuisseGeo, plateMat);
      cuisse.position.set(0.06, -0.16, 0);
      attachOutline(cuisse, track, 0.010);
      thighPivot.add(cuisse);

      kneePivot.position.set(0, -0.34, 0);
      const kneeCop = new THREE.Mesh(kneeGeo, goldMat);
      kneeCop.position.set(0.045, 0, 0);
      kneeCop.scale.set(0.95, 1.0, 0.95);
      kneeCop.castShadow = true;
      attachOutline(kneeCop, track, 0.010);
      kneePivot.add(kneeCop);

      const shin = new THREE.Mesh(shinGeo, plateMat);
      shin.position.y = -0.15;
      shin.castShadow = true;
      attachOutline(shin, track, 0.012);
      kneePivot.add(shin);

      anklePivot.position.set(0, -0.30, 0);
      const boot = buildArmoredBoot(track, plateMat, leatherMat, goldMat, 1.0);
      anklePivot.add(boot);

      kneePivot.add(anklePivot);
      thighPivot.add(kneePivot);
      this.pelvisGroup.add(thighPivot);
    };

    buildLeg(this.leftThighPivot, this.leftKneePivot, this.leftAnklePivot, -0.12);
    buildLeg(this.rightThighPivot, this.rightKneePivot, this.rightAnklePivot, 0.12);

    // ─── TORSO GROUP (Waist pivot at y = 0.78) ───
    this.torsoGroup.position.set(0, 0.78, 0);
    this.bodyPivot.add(this.torsoGroup);

    // V-tapered LatheGeometry knight cuirass (athletic waist flaring to heroic broad chest)
    const cuirassProfile = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.175, 0.02),
      new THREE.Vector2(0.165, 0.10),
      new THREE.Vector2(0.215, 0.28),
      new THREE.Vector2(0.258, 0.44),
      new THREE.Vector2(0.228, 0.54),
      new THREE.Vector2(0.145, 0.58),
      new THREE.Vector2(0.00, 0.58),
    ];
    const cuirassGeo = track(new THREE.LatheGeometry(cuirassProfile, 12));
    cuirassGeo.scale(0.76, 1, 1.12);
    cuirassGeo.computeVertexNormals();
    const cuirass = new THREE.Mesh(cuirassGeo, plateMat);
    cuirass.castShadow = true;
    attachOutline(cuirass, track, 0.014);
    this.torsoGroup.add(cuirass);

    // Golden Sun-Crest chest emblem & raised collar trim
    const emblemGeo = track(new THREE.OctahedronGeometry(0.088, 0));
    const emblem = new THREE.Mesh(emblemGeo, goldMat);
    emblem.position.set(0.195, 0.36, 0);
    emblem.scale.set(0.45, 1.25, 1.0);
    attachOutline(emblem, track, 0.009);
    this.torsoGroup.add(emblem);

    const gorgetGeo = track(new THREE.TorusGeometry(0.155, 0.032, 7, 12));
    gorgetGeo.rotateX(Math.PI * 0.5);
    const gorget = new THREE.Mesh(gorgetGeo, goldMat);
    gorget.position.set(0, 0.56, 0);
    attachOutline(gorget, track, 0.010);
    this.torsoGroup.add(gorget);

    // Diagonal leather baldric strap across chest
    const baldricGeo = track(new THREE.BoxGeometry(0.39, 0.065, 0.52));
    const baldric = new THREE.Mesh(baldricGeo, leatherMat);
    baldric.position.set(0.01, 0.30, 0);
    baldric.rotation.x = 0.62;
    this.torsoGroup.add(baldric);

    // Draped crimson scarf collar ring wrapped around neck
    const scarfGeo = track(new THREE.TorusGeometry(0.20, 0.062, 8, 14));
    scarfGeo.rotateX(Math.PI * 0.5);
    scarfGeo.scale(0.95, 1.08, 1.0);
    const scarf = new THREE.Mesh(scarfGeo, crimsonMat);
    scarf.position.set(0, 0.57, 0);
    scarf.castShadow = true;
    attachOutline(scarf, track, 0.012);
    this.torsoGroup.add(scarf);

    // Flowing 10×4 Vertex-Animated Swallowtail Crimson Cape attached to shoulders
    this.capeGeo = track(new THREE.PlaneGeometry(1.22, 0.48, 9, 3));
    const capeMesh = new THREE.Mesh(this.capeGeo, crimsonMat);
    capeMesh.position.set(-0.15, 0.53, 0);
    capeMesh.castShadow = true;
    this.torsoGroup.add(capeMesh);

    // ─── HEAD PIVOT (Hooded Knight-Errant Helm with Twin Angled Glowing Eye-Slits) ───
    this.headPivot.position.set(0.02, 0.74, 0);
    this.torsoGroup.add(this.headPivot);

    // Outer sculpted draped cowl hood (LatheGeometry elongated backward)
    const hoodProfile = [
      new THREE.Vector2(0.00, 0.29),
      new THREE.Vector2(0.11, 0.27),
      new THREE.Vector2(0.205, 0.19),
      new THREE.Vector2(0.245, 0.05),
      new THREE.Vector2(0.235, -0.10),
      new THREE.Vector2(0.19, -0.19),
      new THREE.Vector2(0.00, -0.19),
    ];
    const hoodGeo = track(new THREE.LatheGeometry(hoodProfile, 12));
    hoodGeo.scale(1.12, 1.0, 0.96);
    hoodGeo.computeVertexNormals();
    const hood = new THREE.Mesh(hoodGeo, gambesonMat);
    hood.position.set(-0.02, 0.01, 0);
    hood.castShadow = true;
    attachOutline(hood, track, 0.014);
    this.headPivot.add(hood);

    // Swept pointed hood tail curling backward
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.06, 0.22, 0),
      new THREE.Vector3(-0.26, 0.18, 0),
      new THREE.Vector3(-0.42, 0.04, 0),
    ]);
    const hoodTailGeo = track(new THREE.TubeGeometry(tailCurve, 10, 0.095, 7, false));
    // Taper tail toward tip
    const tPos = hoodTailGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const frac = Math.max(0, Math.min(1, (-0.06 - x) / 0.36));
      const scale = 1 - frac * 0.72;
      tPos.setY(i, 0.16 + (tPos.getY(i) - 0.16) * scale);
      tPos.setZ(i, tPos.getZ(i) * scale);
    }
    tPos.needsUpdate = true;
    hoodTailGeo.computeVertexNormals();
    const hoodTail = new THREE.Mesh(hoodTailGeo, gambesonMat);
    hoodTail.castShadow = true;
    attachOutline(hoodTail, track, 0.013);
    this.headPivot.add(hoodTail);

    // Recessed deep shadow void inside hood opening
    const voidGeo = track(new THREE.CylinderGeometry(0.155, 0.16, 0.27, 10));
    const voidFace = new THREE.Mesh(voidGeo, faceVoidMat);
    voidFace.position.set(0.125, -0.01, 0);
    voidFace.scale.set(0.76, 1, 1.06);
    this.headPivot.add(voidFace);

    // Dark indigo cheek-guards tucked cleanly into cowl sides so twin eyes dominate silhouette
    const cheekGeo = track(new THREE.BoxGeometry(0.09, 0.15, 0.048));
    const cheekL = new THREE.Mesh(cheekGeo, gambesonMat);
    cheekL.position.set(0.145, -0.075, -0.155);
    cheekL.rotation.y = 0.28;
    attachOutline(cheekL, track, 0.008);
    const cheekR = new THREE.Mesh(cheekGeo, gambesonMat);
    cheekR.position.set(0.145, -0.075, 0.155);
    cheekR.rotation.y = -0.28;
    attachOutline(cheekR, track, 0.008);
    this.headPivot.add(cheekL, cheekR);

    // Burnished gold brow coronet / hood rim arch
    const browGeo = track(new THREE.TorusGeometry(0.20, 0.026, 7, 14, Math.PI * 1.15));
    browGeo.rotateY(Math.PI * 0.5);
    browGeo.rotateZ(-Math.PI * 0.08);
    const brow = new THREE.Mesh(browGeo, goldMat);
    brow.position.set(0.115, 0.07, 0);
    brow.rotation.z = -0.25;
    attachOutline(brow, track, 0.009);
    this.headPivot.add(brow);

    // Twin fierce angled glowing Knight eye-slits piercing out of shadow void
    const eyeGeo = track(new THREE.BoxGeometry(0.06, 0.032, 0.082));
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(0.236, 0.02, -0.068);
    leftEye.rotation.x = 0.28;
    leftEye.rotation.y = 0.22;
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.236, 0.02, 0.068);
    rightEye.rotation.x = -0.28;
    rightEye.rotation.y = -0.22;
    this.headPivot.add(leftEye, rightEye);

    // ─── MULTI-JOINTED ARMS (Left = Buckler, Right = Sunblade) ───
    const upperArmGeo = track(new THREE.CylinderGeometry(0.068, 0.058, 0.26, 8));
    const forearmGeo = track(new THREE.CylinderGeometry(0.064, 0.050, 0.25, 8));
    const fistGeo = track(new THREE.DodecahedronGeometry(0.068, 0));
    const jointGeo = track(new THREE.SphereGeometry(0.068, 7, 6));

    // Left Arm (Far Side -Z): Curved Pauldron + Vambrace + Sculpted Buckler
    this.leftShoulderPivot.position.set(0.0, 0.48, -0.30);
    const lPauldron = buildCurvedPauldron(track, plateMat, goldMat, 0.165);
    lPauldron.position.set(0, 0.03, -0.02);
    lPauldron.rotation.x = -0.45;
    this.leftShoulderPivot.add(lPauldron);

    const lUpper = new THREE.Mesh(upperArmGeo, gambesonMat);
    lUpper.position.y = -0.13;
    lUpper.castShadow = true;
    attachOutline(lUpper, track, 0.011);
    this.leftShoulderPivot.add(lUpper);

    this.leftElbowPivot.position.set(0, -0.26, 0);
    this.leftElbowPivot.add(new THREE.Mesh(jointGeo, plateMat));
    const lForearm = new THREE.Mesh(forearmGeo, plateMat);
    lForearm.position.y = -0.125;
    lForearm.castShadow = true;
    attachOutline(lForearm, track, 0.011);
    const lFist = new THREE.Mesh(fistGeo, leatherMat);
    lFist.position.set(0, -0.26, 0);
    attachOutline(lFist, track, 0.009);
    const buckler = buildSculptedBuckler(track, 0.24, plateMat, goldMat);
    buckler.position.set(0.06, -0.16, -0.09);
    buckler.rotation.set(0, Math.PI * 0.62, 0);
    this.leftElbowPivot.add(lForearm, lFist, buckler);
    this.leftShoulderPivot.add(this.leftElbowPivot);
    this.torsoGroup.add(this.leftShoulderPivot);

    // Right Arm (Near Camera Side +Z): Curved Pauldron + Vambrace + Sculpted Sunblade
    this.rightShoulderPivot.position.set(0.0, 0.48, 0.30);
    const rPauldron = buildCurvedPauldron(track, plateMat, goldMat, 0.165);
    rPauldron.position.set(0, 0.03, 0.02);
    rPauldron.rotation.x = 0.45;
    this.rightShoulderPivot.add(rPauldron);

    const rUpper = new THREE.Mesh(upperArmGeo, gambesonMat);
    rUpper.position.y = -0.13;
    rUpper.castShadow = true;
    attachOutline(rUpper, track, 0.011);
    this.rightShoulderPivot.add(rUpper);

    this.rightElbowPivot.position.set(0, -0.26, 0);
    this.rightElbowPivot.add(new THREE.Mesh(jointGeo, plateMat));
    const rForearm = new THREE.Mesh(forearmGeo, plateMat);
    rForearm.position.y = -0.125;
    rForearm.castShadow = true;
    attachOutline(rForearm, track, 0.011);
    const rFist = new THREE.Mesh(fistGeo, leatherMat);
    rFist.position.set(0, -0.26, 0);
    attachOutline(rFist, track, 0.009);

    this.swordHandPivot.position.set(0.02, -0.26, 0);
    const sunblade = buildSculptedSword(track, {
      bladeLength: 1.12,
      bladeWidth: 0.09,
      bladeMat: this.swordBladeMat,
      fullerMat: this.swordFullerMat,
      guardMat: goldMat,
      gripMat: leatherMat,
      guardSpan: 0.25,
      bladeThickness: 0.028,
    });
    this.swordHandPivot.add(sunblade);

    this.rightElbowPivot.add(rForearm, rFist, this.swordHandPivot);
    this.rightShoulderPivot.add(this.rightElbowPivot);
    this.torsoGroup.add(this.rightShoulderPivot);

    // ─── PARRY RING AURA & BLADE LIGHT ───
    this.parryAura = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.76, 0.058, 8, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#6EF3FF', transparent: true, opacity: 0.88 }))
    );
    this.parryAura.position.set(0.45, 0.96, 0);
    this.parryAura.rotation.y = Math.PI * 0.5;
    this.parryAura.visible = false;
    this.bodyPivot.add(this.parryAura);

    this.bladeLight = new THREE.PointLight('#FFE08A', 2.8, 7.2, 1.5);
    this.bladeLight.position.set(0.45, 1.12, 0.85);
    this.bodyPivot.add(this.bladeLight);
  }

  update(state: GameState): void {
    const p = state.player;
    this.root.position.set(p.x, p.y, 0);

    // Heroic 3/4 facing angle so chest depth, both eye-slits, buckler & sword read clearly
    const targetRotY = p.facing > 0 ? -0.22 : -Math.PI + 0.22;
    this.bodyPivot.rotation.y += (targetRotY - this.bodyPivot.rotation.y) * 0.36;

    const hasEmber = state.relics.includes('ember_edge');
    const parrying = p.parryTimer > 0 || p.parrySuccessTimer > 0;
    this.swordBladeMat.emissive.set(hasEmber ? '#FF5E2B' : '#FFB84D');
    this.swordFullerMat.emissive.set(parrying ? '#6EF3FF' : hasEmber ? '#FF7824' : '#FFB030');
    this.swordFullerMat.color.set(parrying ? '#D6FAFF' : hasEmber ? '#FFD0A0' : '#FFF3B8');
    this.eyeMat.color.set(parrying || p.dodgeTimer > 0 ? '#6EF3FF' : '#FFF2A6');
    this.bladeLight.color.set(parrying ? '#6EF3FF' : hasEmber ? '#FF8C42' : '#FFE08A');

    this.parryAura.visible = parrying;
    if (parrying) {
      this.parryAura.scale.setScalar(1.0 + Math.sin(state.time * 28) * 0.1);
    }

    this.bodyPivot.visible = !(p.invulnTimer > 0 && p.dodgeTimer <= 0 && Math.floor(state.time * 22) % 2 === 0);

    // Reset dynamic transforms before applying pose
    this.bodyPivot.rotation.z = 0;
    this.bodyPivot.position.y = 0;
    this.torsoGroup.rotation.set(0, 0, 0);
    this.headPivot.rotation.set(0, 0, 0);
    this.headPivot.position.y = 0.74;
    this.leftAnklePivot.rotation.z = 0;
    this.rightAnklePivot.rotation.z = 0;
    this.swordHandPivot.rotation.z = 0;

    if (p.action === 'dodge') {
      const frac = 1 - p.dodgeTimer / 0.22;
      this.bodyPivot.rotation.z = -frac * Math.PI * 2;
      this.bodyPivot.position.y = 0.55 * Math.sin(frac * Math.PI) * 0.38;
      this.torsoGroup.rotation.z = -0.35;
      this.leftThighPivot.rotation.z = 1.05;
      this.leftKneePivot.rotation.z = -1.35;
      this.rightThighPivot.rotation.z = 0.85;
      this.rightKneePivot.rotation.z = -1.25;
      this.leftShoulderPivot.rotation.z = 0.75;
      this.leftElbowPivot.rotation.z = 1.05;
      this.rightShoulderPivot.rotation.z = -0.95;
      this.rightElbowPivot.rotation.z = 0.9;
      this.swordHandPivot.rotation.z = -0.55;
    } else if (p.action === 'attack' || p.action === 'pogo') {
      const swingFrac = 1 - p.attackTimer / 0.20;
      if (p.isPogoAttack) {
        this.torsoGroup.rotation.z = -0.22;
        this.rightShoulderPivot.rotation.z = -0.35;
        this.rightElbowPivot.rotation.z = 0.15;
        this.swordHandPivot.rotation.z = -1.35 + Math.sin(swingFrac * Math.PI) * 0.35;
        this.leftThighPivot.rotation.z = 0.6;
        this.leftKneePivot.rotation.z = -0.9;
        this.rightThighPivot.rotation.z = -0.45;
        this.rightKneePivot.rotation.z = -0.5;
        this.leftShoulderPivot.rotation.z = -0.5;
        this.leftElbowPivot.rotation.z = 0.8;
      } else if (p.attackCombo === 1) {
        this.torsoGroup.rotation.y = -0.38 + swingFrac * 0.85;
        this.torsoGroup.rotation.z = -0.22;
        this.rightShoulderPivot.rotation.z = 2.05 - swingFrac * 2.85;
        this.rightElbowPivot.rotation.z = 0.55 - swingFrac * 0.4;
        this.swordHandPivot.rotation.z = 0.25 - swingFrac * 0.45;
        this.leftShoulderPivot.rotation.z = -0.55;
        this.leftElbowPivot.rotation.z = 0.65;
        this.leftThighPivot.rotation.z = 0.55;
        this.leftKneePivot.rotation.z = -0.35;
        this.rightThighPivot.rotation.z = -0.50;
        this.rightKneePivot.rotation.z = -0.18;
      } else if (p.attackCombo === 2) {
        this.torsoGroup.rotation.y = 0.42 - swingFrac * 0.88;
        this.torsoGroup.rotation.z = 0.14;
        this.rightShoulderPivot.rotation.z = -0.65 + swingFrac * 2.75;
        this.rightElbowPivot.rotation.z = 0.65 - swingFrac * 0.45;
        this.swordHandPivot.rotation.z = -0.35 + swingFrac * 0.55;
        this.leftShoulderPivot.rotation.z = 0.35;
        this.leftElbowPivot.rotation.z = 0.9;
        this.leftThighPivot.rotation.z = 0.45;
        this.leftKneePivot.rotation.z = -0.28;
        this.rightThighPivot.rotation.z = -0.42;
        this.rightKneePivot.rotation.z = -0.22;
      } else {
        this.torsoGroup.rotation.y = -0.48 + swingFrac * 1.02;
        this.torsoGroup.rotation.z = -0.30;
        this.rightShoulderPivot.rotation.z = 2.35 - swingFrac * 3.35;
        this.rightElbowPivot.rotation.z = 0.35;
        this.swordHandPivot.rotation.z = 0.20;
        this.leftShoulderPivot.rotation.z = -0.75;
        this.leftElbowPivot.rotation.z = 0.7;
        this.leftThighPivot.rotation.z = 0.62;
        this.leftKneePivot.rotation.z = -0.30;
        this.rightThighPivot.rotation.z = -0.58;
        this.rightKneePivot.rotation.z = -0.20;
      }
    } else if (p.action === 'parry') {
      this.torsoGroup.rotation.y = -0.28;
      this.torsoGroup.rotation.z = 0.10;
      this.leftShoulderPivot.rotation.z = 0.95;
      this.leftElbowPivot.rotation.z = 0.95;
      this.rightShoulderPivot.rotation.z = 0.82;
      this.rightElbowPivot.rotation.z = 1.08;
      this.swordHandPivot.rotation.z = 0.55;
      this.leftThighPivot.rotation.z = 0.25;
      this.leftKneePivot.rotation.z = -0.30;
      this.rightThighPivot.rotation.z = -0.28;
      this.rightKneePivot.rotation.z = -0.20;
    } else if (p.action === 'wallSlide') {
      this.torsoGroup.rotation.z = 0.16;
      this.leftThighPivot.rotation.z = 0.42;
      this.leftKneePivot.rotation.z = -0.55;
      this.rightThighPivot.rotation.z = -0.15;
      this.rightKneePivot.rotation.z = -0.35;
      this.leftShoulderPivot.rotation.z = 1.15;
      this.leftElbowPivot.rotation.z = 0.65;
      this.rightShoulderPivot.rotation.z = 0.55;
      this.rightElbowPivot.rotation.z = 0.60;
      this.swordHandPivot.rotation.z = 0.2;
    } else if (p.action === 'jump' || p.action === 'fall') {
      const rising = p.vy > 0;
      this.torsoGroup.rotation.z = rising ? -0.12 : 0.06;
      this.leftThighPivot.rotation.z = rising ? 0.68 : 0.30;
      this.leftKneePivot.rotation.z = rising ? -0.82 : -0.45;
      this.rightThighPivot.rotation.z = rising ? -0.35 : -0.50;
      this.rightKneePivot.rotation.z = rising ? -0.22 : -0.68;
      this.leftShoulderPivot.rotation.z = rising ? 0.42 : -0.38;
      this.leftElbowPivot.rotation.z = 0.72;
      this.rightShoulderPivot.rotation.z = rising ? 0.35 : -0.45;
      this.rightElbowPivot.rotation.z = 0.55;
      this.swordHandPivot.rotation.z = rising ? 0.2 : -0.25;
    } else if (p.action === 'run') {
      const s = Math.sin(p.runCycle);
      const c = Math.cos(p.runCycle);
      this.bodyPivot.position.y = Math.abs(c) * 0.085;
      this.torsoGroup.rotation.z = -0.18;
      this.torsoGroup.rotation.y = s * 0.14;
      this.leftThighPivot.rotation.z = s * 0.82;
      this.leftKneePivot.rotation.z = -Math.max(0.08, -s * 0.92 + 0.24);
      this.leftAnklePivot.rotation.z = Math.max(-0.35, s * 0.25);
      this.rightThighPivot.rotation.z = -s * 0.82;
      this.rightKneePivot.rotation.z = -Math.max(0.08, s * 0.92 + 0.24);
      this.rightAnklePivot.rotation.z = Math.max(-0.35, -s * 0.25);
      this.leftShoulderPivot.rotation.z = -s * 0.55 + 0.15;
      this.leftElbowPivot.rotation.z = 0.85;
      this.rightShoulderPivot.rotation.z = -0.38 + s * 0.28;
      this.rightElbowPivot.rotation.z = 0.52;
      this.swordHandPivot.rotation.z = -0.22;
    } else {
      const breathe = Math.sin(state.time * 2.6);
      this.headPivot.position.y = 0.74 + breathe * 0.018;
      this.torsoGroup.rotation.z = breathe * 0.02;
      this.leftThighPivot.rotation.z = 0.12;
      this.leftKneePivot.rotation.z = -0.10;
      this.rightThighPivot.rotation.z = -0.12;
      this.rightKneePivot.rotation.z = -0.06;
      this.leftShoulderPivot.rotation.z = 0.12 + breathe * 0.04;
      this.leftElbowPivot.rotation.z = 0.78;
      this.rightShoulderPivot.rotation.z = -0.26 + breathe * 0.05;
      this.rightElbowPivot.rotation.z = 0.58;
      this.swordHandPivot.rotation.z = -0.18;
    }

    // Subtle tabard sway driven by horizontal velocity
    const speedRatio = Math.min(1, Math.abs(p.vx) / 8.8);
    const sway = Math.sin(state.time * 6.5) * 0.07;
    this.frontTabard.rotation.z = -speedRatio * 0.35 + sway;
    this.backTabard.rotation.z = -speedRatio * 0.55 - sway;

    // Flowing 10×4 Vertex-Animated Swallowtail Crimson Cape
    const pos = this.capeGeo.attributes.position as THREE.BufferAttribute;
    const cols = 10;
    const rows = 4;
    for (let row = 0; row < rows; row++) {
      const v = row / (rows - 1); // 0 = -Z edge, 1 = +Z edge
      const vCentered = (v - 0.5) * 2; // -1..+1
      const notch = 1.0 - (1.0 - Math.abs(vCentered)) * 0.18; // dramatic swallowtail notch at center hem
      for (let col = 0; col < cols; col++) {
        const u = col / (cols - 1); // 0 at neck, 1 at trailing hem
        const len = (0.68 + speedRatio * 0.62) * (1.0 - (1.0 - notch) * u);
        const cx = -u * len;
        const sag = -u * (0.76 - speedRatio * 0.50);
        const wave =
          Math.sin(state.time * (5.2 + speedRatio * 8.5) - u * 4.5 + Math.abs(vCentered) * 0.6) *
          (0.02 + u * (0.07 + speedRatio * 0.14));
        const halfW = 0.17 + u * 0.15;
        const cz = vCentered * halfW;
        const billowX = (1.0 - Math.abs(vCentered)) * -0.05 * u;
        pos.setXYZ(row * cols + col, cx + billowX, sag + wave, cz);
      }
    }
    pos.needsUpdate = true;
    this.capeGeo.computeVertexNormals();
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
