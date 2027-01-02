import * as THREE from 'three';
import type { EnemyState, GameState } from '../core/types.ts';
import {
  attachOutline,
  buildArmoredBoot,
  buildBackQuiver,
  buildCurvedPauldron,
  buildFlangedWarhammer,
  buildRecurveBowAndArrow,
  buildSculptedBuckler,
  buildSculptedSword,
  buildTowerGreatshield,
  type RecurveBowRig,
  type TrackFn,
} from './sculptUtils3d.ts';
import { createCharacterMaterial } from './toonMaterials.ts';

interface EnemyRig3D {
  kind: EnemyState['kind'];
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headPivot: THREE.Group;
  leftThigh: THREE.Group;
  leftKnee: THREE.Group;
  rightThigh: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  weaponHand: THREE.Group;
  bodyMat: THREE.MeshToonMaterial;
  accentMats: THREE.MeshToonMaterial[];
  weaponMat: THREE.MeshToonMaterial;
  baseWeaponEmissive: string;
  baseWeaponEmissiveInt: number;
  eyeMat: THREE.MeshBasicMaterial;
  bowRig?: RecurveBowRig;
  shieldGroup?: THREE.Group;
  capeGeo?: THREE.PlaneGeometry;
  orbitGlaives: THREE.Group[];
  hpBg: THREE.Mesh;
  hpFill: THREE.Mesh;
  windupDuration: number;
  disposables: Array<{ dispose: () => void }>;
}

/** Shared helper to assemble a grounded 2-joint leg pair with armored boots. */
function addLegPair(
  track: TrackFn,
  pelvisGroup: THREE.Group,
  opts: {
    zOffset: number;
    thighLen: number;
    shinLen: number;
    thighRadius: [number, number];
    shinRadius: [number, number];
    bootScale: number;
    thighMat: THREE.Material;
    shinMat: THREE.Material;
    soleMat: THREE.Material;
    trimMat: THREE.Material;
    cuisseMat?: THREE.Material;
    wingedKnee?: boolean;
  }
): {
  leftThigh: THREE.Group;
  leftKnee: THREE.Group;
  rightThigh: THREE.Group;
  rightKnee: THREE.Group;
} {
  const hipGeo = track(new THREE.SphereGeometry(opts.thighRadius[0] * 0.96, 8, 6));
  const thighGeo = track(new THREE.CylinderGeometry(opts.thighRadius[0], opts.thighRadius[1], opts.thighLen, 8));
  const kneeGeo = track(new THREE.OctahedronGeometry(opts.shinRadius[0] * 1.15, 1));
  const shinGeo = track(new THREE.CylinderGeometry(opts.shinRadius[0], opts.shinRadius[1], opts.shinLen, 8));
  const cuisseGeo = opts.cuisseMat
    ? track(new THREE.BoxGeometry(opts.thighRadius[0] * 0.62, opts.thighLen * 0.72, opts.thighRadius[0] * 1.35))
    : null;
  const wingGeo = opts.wingedKnee ? track(new THREE.ConeGeometry(0.055, 0.22, 4)) : null;

  const makeLeg = (zOff: number): { thigh: THREE.Group; knee: THREE.Group } => {
    const thigh = new THREE.Group();
    thigh.position.set(0, 0, zOff);
    thigh.add(new THREE.Mesh(hipGeo, opts.thighMat));

    const thighMesh = new THREE.Mesh(thighGeo, opts.thighMat);
    thighMesh.position.y = -opts.thighLen * 0.5;
    thighMesh.castShadow = true;
    attachOutline(thighMesh, track, 0.012);
    thigh.add(thighMesh);

    if (cuisseGeo && opts.cuisseMat) {
      const cuisse = new THREE.Mesh(cuisseGeo, opts.cuisseMat);
      cuisse.position.set(opts.thighRadius[0] * 0.66, -opts.thighLen * 0.46, 0);
      attachOutline(cuisse, track, 0.010);
      thigh.add(cuisse);
    }

    const knee = new THREE.Group();
    knee.position.set(0, -opts.thighLen, 0);
    const kneeCap = new THREE.Mesh(kneeGeo, opts.trimMat);
    kneeCap.position.set(opts.shinRadius[0] * 0.55, 0, 0);
    attachOutline(kneeCap, track, 0.010);
    knee.add(kneeCap);

    if (wingGeo) {
      const sideSign = zOff >= 0 ? 1 : -1;
      const wing = new THREE.Mesh(wingGeo, opts.trimMat);
      wing.position.set(0.02, 0.04, sideSign * (opts.shinRadius[0] + 0.05));
      wing.rotation.x = sideSign * 0.5;
      wing.rotation.z = 0.7;
      knee.add(wing);
    }

    const shinMesh = new THREE.Mesh(shinGeo, opts.shinMat);
    shinMesh.position.y = -opts.shinLen * 0.5;
    shinMesh.castShadow = true;
    attachOutline(shinMesh, track, 0.012);
    knee.add(shinMesh);

    const ankle = new THREE.Group();
    ankle.position.set(0, -opts.shinLen, 0);
    ankle.add(buildArmoredBoot(track, opts.shinMat, opts.soleMat, opts.trimMat, opts.bootScale));
    knee.add(ankle);

    thigh.add(knee);
    pelvisGroup.add(thigh);
    return { thigh, knee };
  };

  const left = makeLeg(-opts.zOffset);
  const right = makeLeg(opts.zOffset);
  return {
    leftThigh: left.thigh,
    leftKnee: left.knee,
    rightThigh: right.thigh,
    rightKnee: right.knee,
  };
}

/** Shared helper to assemble a 2-joint arm pair with curved pauldrons & gauntlets. */
function addArmPair(
  track: TrackFn,
  torsoGroup: THREE.Group,
  opts: {
    yOffset: number;
    zOffset: number;
    upperLen: number;
    foreLen: number;
    upperRadius: [number, number];
    foreRadius: [number, number];
    pauldronRadius: number;
    upperMat: THREE.Material;
    foreMat: THREE.Material;
    handMat: THREE.Material;
    trimMat: THREE.Material;
    doublePauldron?: boolean;
  }
): {
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
} {
  const upperGeo = track(new THREE.CylinderGeometry(opts.upperRadius[0], opts.upperRadius[1], opts.upperLen, 8));
  const jointGeo = track(new THREE.SphereGeometry(opts.upperRadius[1] * 1.08, 7, 6));
  const foreGeo = track(new THREE.CylinderGeometry(opts.foreRadius[0], opts.foreRadius[1], opts.foreLen, 8));
  const fistGeo = track(new THREE.DodecahedronGeometry(opts.foreRadius[0] * 1.12, 0));

  const makeArm = (zOff: number): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const sign = zOff >= 0 ? 1 : -1;
    const shoulder = new THREE.Group();
    shoulder.position.set(0, opts.yOffset, zOff);

    const pauldron = buildCurvedPauldron(track, opts.foreMat, opts.trimMat, opts.pauldronRadius);
    pauldron.position.set(0, 0.03, sign * 0.02);
    pauldron.rotation.x = sign * 0.44;
    shoulder.add(pauldron);

    if (opts.doublePauldron) {
      const upperWing = buildCurvedPauldron(track, opts.trimMat, opts.foreMat, opts.pauldronRadius * 0.85);
      upperWing.position.set(-0.10, 0.12, sign * 0.10);
      upperWing.rotation.x = sign * 0.72;
      shoulder.add(upperWing);
    }

    const upperMesh = new THREE.Mesh(upperGeo, opts.upperMat);
    upperMesh.position.y = -opts.upperLen * 0.5;
    upperMesh.castShadow = true;
    attachOutline(upperMesh, track, 0.011);
    shoulder.add(upperMesh);

    const elbow = new THREE.Group();
    elbow.position.set(0, -opts.upperLen, 0);
    elbow.add(new THREE.Mesh(jointGeo, opts.foreMat));

    const foreMesh = new THREE.Mesh(foreGeo, opts.foreMat);
    foreMesh.position.y = -opts.foreLen * 0.5;
    foreMesh.castShadow = true;
    attachOutline(foreMesh, track, 0.011);
    elbow.add(foreMesh);

    const fist = new THREE.Mesh(fistGeo, opts.handMat);
    fist.position.set(0, -opts.foreLen, 0);
    attachOutline(fist, track, 0.009);
    elbow.add(fist);

    shoulder.add(elbow);
    torsoGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const left = makeArm(-opts.zOffset);
  const right = makeArm(opts.zOffset);
  return {
    leftShoulder: left.shoulder,
    leftElbow: left.elbow,
    rightShoulder: right.shoulder,
    rightElbow: right.elbow,
  };
}

/** Shared helper for floating non-boss enemy health bar. */
function makeHpBar(
  track: TrackFn,
  root: THREE.Group,
  hpBgGeo: THREE.PlaneGeometry,
  hpFillGeo: THREE.PlaneGeometry,
  hpBgMat: THREE.MeshBasicMaterial,
  height: number
): { hpBg: THREE.Mesh; hpFill: THREE.Mesh } {
  const hpBg = new THREE.Mesh(hpBgGeo, hpBgMat);
  hpBg.position.set(0, height + 0.42, 0.14);
  hpBg.visible = false;
  const hpFillMat = track(new THREE.MeshBasicMaterial({ color: '#FF4D6D' }));
  const hpFill = new THREE.Mesh(hpFillGeo, hpFillMat);
  hpFill.position.set(0, height + 0.42, 0.16);
  hpFill.visible = false;
  root.add(hpBg, hpFill);
  return { hpBg, hpFill };
}

/**
 * 1. HOLLOW SWORDSMAN (~1.68m):
 * Gunmetal cuirass over tattered maroon tunic, Gothic Sallet helm with dorsal crest fin,
 * twin crimson eye-slits, Iron Targe buckler & beveled Iron Broadsword.
 */
function buildSwordsmanRig(
  e: EnemyState,
  hpBgGeo: THREE.PlaneGeometry,
  hpFillGeo: THREE.PlaneGeometry,
  hpBgMat: THREE.MeshBasicMaterial
): EnemyRig3D {
  const disposables: Array<{ dispose: () => void }> = [];
  const track: TrackFn = (o) => {
    disposables.push(o);
    return o;
  };

  const bodyMat = track(createCharacterMaterial('#5A6478', { rimColor: '#B6CCF0', rimStrength: 0.46 }));
  const maroonMat = track(createCharacterMaterial('#5E1E2E', { rimColor: '#FF6E88', rimStrength: 0.34, doubleSide: true }));
  const darkIronMat = track(createCharacterMaterial('#2A2536', { rimColor: '#8B94B0', rimStrength: 0.25 }));
  const brassMat = track(createCharacterMaterial('#C7954B', { rimColor: '#FFE8B0', rimStrength: 0.45 }));
  const weaponMat = track(
    createCharacterMaterial('#D4DEED', { emissive: '#382B42', emissiveIntensity: 0.22, rimColor: '#FFFFFF', rimStrength: 0.65 })
  );
  const fullerMat = track(createCharacterMaterial('#99AECB', { rimColor: '#E8F2FF', rimStrength: 0.5 }));
  const voidMat = track(new THREE.MeshBasicMaterial({ color: '#08040F' }));
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: '#FF3B5C' }));

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Pelvis at y = 0.72 -> 0.31 + 0.27 + 0.14 = 0.72 -> sole at y = 0.00
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.72, 0);
  bodyPivot.add(pelvisGroup);

  const fauldGeo = track(new THREE.CylinderGeometry(0.18, 0.23, 0.22, 10));
  fauldGeo.scale(0.86, 1, 1.12);
  const fauld = new THREE.Mesh(fauldGeo, bodyMat);
  fauld.position.y = 0.02;
  fauld.castShadow = true;
  attachOutline(fauld, track, 0.012);
  pelvisGroup.add(fauld);

  const tunicTailGeo = track(new THREE.BoxGeometry(0.025, 0.30, 0.20));
  const frontTunic = new THREE.Mesh(tunicTailGeo, maroonMat);
  frontTunic.position.set(0.17, -0.14, 0);
  frontTunic.rotation.z = -0.08;
  const backTunic = new THREE.Mesh(tunicTailGeo, maroonMat);
  backTunic.position.set(-0.17, -0.15, 0);
  backTunic.rotation.z = 0.12;
  pelvisGroup.add(frontTunic, backTunic);

  const legs = addLegPair(track, pelvisGroup, {
    zOffset: 0.12,
    thighLen: 0.31,
    shinLen: 0.27,
    thighRadius: [0.09, 0.07],
    shinRadius: [0.076, 0.06],
    bootScale: 1.0,
    thighMat: maroonMat,
    shinMat: bodyMat,
    soleMat: darkIronMat,
    trimMat: brassMat,
    cuisseMat: bodyMat,
  });

  // Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.72, 0);
  bodyPivot.add(torsoGroup);

  const cuirassProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.17, 0.02),
    new THREE.Vector2(0.165, 0.12),
    new THREE.Vector2(0.22, 0.30),
    new THREE.Vector2(0.255, 0.45),
    new THREE.Vector2(0.21, 0.54),
    new THREE.Vector2(0.13, 0.57),
    new THREE.Vector2(0, 0.57),
  ];
  const cuirassGeo = track(new THREE.LatheGeometry(cuirassProfile, 11));
  cuirassGeo.scale(0.80, 1, 1.12);
  cuirassGeo.computeVertexNormals();
  const cuirass = new THREE.Mesh(cuirassGeo, bodyMat);
  cuirass.castShadow = true;
  attachOutline(cuirass, track, 0.014);
  torsoGroup.add(cuirass);

  const scarfGeo = track(new THREE.TorusGeometry(0.175, 0.048, 7, 12));
  scarfGeo.rotateX(Math.PI * 0.5);
  const scarf = new THREE.Mesh(scarfGeo, maroonMat);
  scarf.position.y = 0.55;
  attachOutline(scarf, track, 0.010);
  torsoGroup.add(scarf);

  // Head: Gothic Sallet / Kettle Helm with swept neck tail & dorsal fin
  const headPivot = new THREE.Group();
  headPivot.position.set(0.01, 0.72, 0);
  torsoGroup.add(headPivot);

  const helmProfile = [
    new THREE.Vector2(0, 0.25),
    new THREE.Vector2(0.13, 0.22),
    new THREE.Vector2(0.20, 0.12),
    new THREE.Vector2(0.215, -0.02),
    new THREE.Vector2(0.265, -0.11),
    new THREE.Vector2(0.295, -0.16),
    new THREE.Vector2(0, -0.16),
  ];
  const helmGeo = track(new THREE.LatheGeometry(helmProfile, 12));
  helmGeo.scale(1.16, 1, 0.96);
  helmGeo.computeVertexNormals();
  const helm = new THREE.Mesh(helmGeo, bodyMat);
  helm.position.set(-0.02, 0.02, 0);
  helm.castShadow = true;
  attachOutline(helm, track, 0.013);
  headPivot.add(helm);

  const crestShape = new THREE.Shape();
  crestShape.moveTo(-0.24, 0.10);
  crestShape.lineTo(-0.10, 0.27);
  crestShape.lineTo(0.08, 0.30);
  crestShape.lineTo(0.18, 0.16);
  crestShape.lineTo(0.05, 0.14);
  crestShape.closePath();
  const crestGeo = track(
    new THREE.ExtrudeGeometry(crestShape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 })
  );
  crestGeo.translate(0, 0, -0.016);
  const crest = new THREE.Mesh(crestGeo, brassMat);
  crest.castShadow = true;
  attachOutline(crest, track, 0.009);
  headPivot.add(crest);

  const visorGeo = track(new THREE.BoxGeometry(0.12, 0.085, 0.24));
  const visorVoid = new THREE.Mesh(visorGeo, voidMat);
  visorVoid.position.set(0.18, -0.01, 0);
  headPivot.add(visorVoid);

  const eyeGeo = track(new THREE.BoxGeometry(0.05, 0.036, 0.068));
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(0.228, -0.005, -0.062);
  lEye.rotation.x = 0.22;
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.228, -0.005, 0.062);
  rEye.rotation.x = -0.22;
  headPivot.add(lEye, rEye);

  // Arms + Iron Targe Buckler + Iron Broadsword
  const arms = addArmPair(track, torsoGroup, {
    yOffset: 0.46,
    zOffset: 0.29,
    upperLen: 0.25,
    foreLen: 0.24,
    upperRadius: [0.068, 0.058],
    foreRadius: [0.064, 0.050],
    pauldronRadius: 0.16,
    upperMat: maroonMat,
    foreMat: bodyMat,
    handMat: darkIronMat,
    trimMat: brassMat,
  });

  const buckler = buildSculptedBuckler(track, 0.23, darkIronMat, brassMat);
  buckler.position.set(0.07, -0.15, -0.08);
  buckler.rotation.set(0, Math.PI * 0.62, 0);
  arms.leftElbow.add(buckler);

  const weaponHand = new THREE.Group();
  weaponHand.position.set(0.02, -0.24, 0);
  weaponHand.add(
    buildSculptedSword(track, {
      bladeLength: 0.98,
      bladeWidth: 0.082,
      bladeMat: weaponMat,
      fullerMat,
      guardMat: brassMat,
      gripMat: darkIronMat,
      guardSpan: 0.22,
      bladeThickness: 0.026,
    })
  );
  arms.rightElbow.add(weaponHand);

  const { hpBg, hpFill } = makeHpBar(track, root, hpBgGeo, hpFillGeo, hpBgMat, e.h);
  return {
    kind: 'swordsman',
    root,
    bodyPivot,
    torsoGroup,
    headPivot,
    leftThigh: legs.leftThigh,
    leftKnee: legs.leftKnee,
    rightThigh: legs.rightThigh,
    rightKnee: legs.rightKnee,
    leftShoulder: arms.leftShoulder,
    leftElbow: arms.leftElbow,
    rightShoulder: arms.rightShoulder,
    rightElbow: arms.rightElbow,
    weaponHand,
    bodyMat,
    accentMats: [bodyMat],
    weaponMat,
    baseWeaponEmissive: '#382B42',
    baseWeaponEmissiveInt: 0.22,
    eyeMat,
    orbitGlaives: [],
    hpBg,
    hpFill,
    windupDuration: 0.45,
    disposables,
  };
}

/**
 * 2. CITADEL ARCHER (~1.60m):
 * Lean emerald-slate brigandine hunter, pointed ranger cowl + face mask + glowing sniper eyes,
 * diagonal back quiver with feathered arrows, and dynamic S-curve Recurve Bow + glowing drawn arrow!
 */
function buildArcherRig(
  e: EnemyState,
  hpBgGeo: THREE.PlaneGeometry,
  hpFillGeo: THREE.PlaneGeometry,
  hpBgMat: THREE.MeshBasicMaterial
): EnemyRig3D {
  const disposables: Array<{ dispose: () => void }> = [];
  const track: TrackFn = (o) => {
    disposables.push(o);
    return o;
  };

  const bodyMat = track(createCharacterMaterial('#2D5E68', { rimColor: '#8CF0E8', rimStrength: 0.48 }));
  const leatherMat = track(createCharacterMaterial('#4F3326', { rimColor: '#AD7B62', rimStrength: 0.30 }));
  const slateMat = track(createCharacterMaterial('#1F2D3A', { rimColor: '#76A6C4', rimStrength: 0.28 }));
  const brassMat = track(createCharacterMaterial('#D9AA5B', { rimColor: '#FFF2C2', rimStrength: 0.46 }));
  const cloakMat = track(createCharacterMaterial('#234650', { rimColor: '#7BE3D9', rimStrength: 0.42, doubleSide: true }));
  const stringMat = track(new THREE.MeshBasicMaterial({ color: '#E8F2F7' }));
  const arrowGlowMat = track(
    createCharacterMaterial('#FF4D6D', { emissive: '#FF3655', emissiveIntensity: 1.15, rimColor: '#FFD6DE', rimStrength: 0.55 })
  );
  const voidMat = track(new THREE.MeshBasicMaterial({ color: '#070B12' }));
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: '#FF6E4D' }));

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.72, 0);
  bodyPivot.add(pelvisGroup);

  const beltGeo = track(new THREE.CylinderGeometry(0.165, 0.175, 0.10, 10));
  const belt = new THREE.Mesh(beltGeo, leatherMat);
  belt.position.y = 0.04;
  attachOutline(belt, track, 0.011);
  pelvisGroup.add(belt);

  // Split ranger cloak coattails behind waist
  const tailGeo = track(new THREE.BoxGeometry(0.024, 0.36, 0.16));
  for (const tz of [-0.09, 0.09]) {
    const tail = new THREE.Mesh(tailGeo, cloakMat);
    tail.position.set(-0.16, -0.15, tz);
    tail.rotation.z = 0.22;
    attachOutline(tail, track, 0.009);
    pelvisGroup.add(tail);
  }

  const legs = addLegPair(track, pelvisGroup, {
    zOffset: 0.105,
    thighLen: 0.31,
    shinLen: 0.27,
    thighRadius: [0.078, 0.062],
    shinRadius: [0.066, 0.054],
    bootScale: 1.0,
    thighMat: slateMat,
    shinMat: leatherMat,
    soleMat: slateMat,
    trimMat: brassMat,
  });

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.72, 0);
  bodyPivot.add(torsoGroup);

  const vestProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.15, 0.02),
    new THREE.Vector2(0.148, 0.14),
    new THREE.Vector2(0.195, 0.34),
    new THREE.Vector2(0.215, 0.46),
    new THREE.Vector2(0.175, 0.54),
    new THREE.Vector2(0.11, 0.56),
    new THREE.Vector2(0, 0.56),
  ];
  const vestGeo = track(new THREE.LatheGeometry(vestProfile, 10));
  vestGeo.scale(0.80, 1, 1.06);
  vestGeo.computeVertexNormals();
  const vest = new THREE.Mesh(vestGeo, bodyMat);
  vest.castShadow = true;
  attachOutline(vest, track, 0.013);
  torsoGroup.add(vest);

  // Diagonal leather harness + quiver on back
  const strapGeo = track(new THREE.BoxGeometry(0.35, 0.05, 0.44));
  const strap = new THREE.Mesh(strapGeo, leatherMat);
  strap.position.set(0, 0.30, 0);
  strap.rotation.x = -0.6;
  torsoGroup.add(strap);

  const quiver = buildBackQuiver(track, leatherMat, brassMat, arrowGlowMat);
  quiver.position.set(-0.22, 0.32, -0.05);
  quiver.rotation.z = -0.45;
  quiver.rotation.x = 0.25;
  torsoGroup.add(quiver);

  // Head: Pointed Ranger Cowl + Mask + Twin Sniper Eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0.01, 0.70, 0);
  torsoGroup.add(headPivot);

  const cowlProfile = [
    new THREE.Vector2(0, 0.27),
    new THREE.Vector2(0.10, 0.25),
    new THREE.Vector2(0.185, 0.16),
    new THREE.Vector2(0.215, 0.02),
    new THREE.Vector2(0.20, -0.14),
    new THREE.Vector2(0, -0.14),
  ];
  const cowlGeo = track(new THREE.LatheGeometry(cowlProfile, 10));
  cowlGeo.scale(1.12, 1, 0.94);
  cowlGeo.computeVertexNormals();
  const cowl = new THREE.Mesh(cowlGeo, cloakMat);
  cowl.position.set(-0.02, 0.01, 0);
  cowl.castShadow = true;
  attachOutline(cowl, track, 0.013);
  headPivot.add(cowl);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.05, 0.22, 0),
    new THREE.Vector3(-0.24, 0.16, 0),
    new THREE.Vector3(-0.36, 0.02, 0),
  ]);
  const cowlTailGeo = track(new THREE.TubeGeometry(tailCurve, 8, 0.075, 6, false));
  const cowlTail = new THREE.Mesh(cowlTailGeo, cloakMat);
  attachOutline(cowlTail, track, 0.011);
  headPivot.add(cowlTail);

  const faceVoid = new THREE.Mesh(track(new THREE.CylinderGeometry(0.125, 0.13, 0.22, 8)), voidMat);
  faceVoid.position.set(0.11, 0.01, 0);
  faceVoid.scale.set(0.75, 1, 1.05);
  headPivot.add(faceVoid);

  const mask = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.10, 0.22)), leatherMat);
  mask.position.set(0.15, -0.075, 0);
  attachOutline(mask, track, 0.008);
  headPivot.add(mask);

  const eyeGeo = track(new THREE.BoxGeometry(0.05, 0.032, 0.062));
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(0.205, 0.025, -0.055);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.205, 0.025, 0.055);
  headPivot.add(lEye, rEye);

  // Arms: Left = Recurve Bow aiming +X, Right = Draw Hand
  const arms = addArmPair(track, torsoGroup, {
    yOffset: 0.45,
    zOffset: 0.25,
    upperLen: 0.24,
    foreLen: 0.23,
    upperRadius: [0.058, 0.048],
    foreRadius: [0.054, 0.042],
    pauldronRadius: 0.125,
    upperMat: bodyMat,
    foreMat: leatherMat,
    handMat: slateMat,
    trimMat: brassMat,
  });

  const weaponHand = new THREE.Group();
  weaponHand.position.set(0.02, -0.23, 0);
  const bowRig = buildRecurveBowAndArrow(track, leatherMat, brassMat, stringMat, arrowGlowMat);
  bowRig.group.rotation.z = -Math.PI * 0.5;
  weaponHand.add(bowRig.group);
  arms.leftElbow.add(weaponHand);

  const { hpBg, hpFill } = makeHpBar(track, root, hpBgGeo, hpFillGeo, hpBgMat, e.h);
  return {
    kind: 'archer',
    root,
    bodyPivot,
    torsoGroup,
    headPivot,
    leftThigh: legs.leftThigh,
    leftKnee: legs.leftKnee,
    rightThigh: legs.rightThigh,
    rightKnee: legs.rightKnee,
    leftShoulder: arms.leftShoulder,
    leftElbow: arms.leftElbow,
    rightShoulder: arms.rightShoulder,
    rightElbow: arms.rightElbow,
    weaponHand,
    bodyMat,
    accentMats: [bodyMat],
    weaponMat: arrowGlowMat,
    baseWeaponEmissive: '#FF3655',
    baseWeaponEmissiveInt: 1.15,
    eyeMat,
    bowRig,
    orbitGlaives: [],
    hpBg,
    hpFill,
    windupDuration: 0.65,
    disposables,
  };
}

/**
 * 3. SHIELDED BRUTE (~2.02m):
 * Broad obsidian-steel juggernaut, brass gorget & cross-grilled great-bascinet helm with curved bull horns,
 * towering gilded Sun-Crest Heater Greatshield, and heavy flanged warhammer.
 */
function buildBruteRig(
  e: EnemyState,
  hpBgGeo: THREE.PlaneGeometry,
  hpFillGeo: THREE.PlaneGeometry,
  hpBgMat: THREE.MeshBasicMaterial
): EnemyRig3D {
  const disposables: Array<{ dispose: () => void }> = [];
  const track: TrackFn = (o) => {
    disposables.push(o);
    return o;
  };

  const bodyMat = track(createCharacterMaterial('#584D66', { rimColor: '#C2B0EA', rimStrength: 0.48 }));
  const brassMat = track(createCharacterMaterial('#E0A848', { emissive: '#593608', emissiveIntensity: 0.22, rimColor: '#FFE8A0', rimStrength: 0.56 }));
  const leatherMat = track(createCharacterMaterial('#3B2420', { rimColor: '#8F6054', rimStrength: 0.26 }));
  const crimsonMat = track(createCharacterMaterial('#751C31', { rimColor: '#FF708D', rimStrength: 0.36, doubleSide: true }));
  const weaponMat = track(
    createCharacterMaterial('#A3AEBF', { emissive: '#3B283A', emissiveIntensity: 0.24, rimColor: '#EFF5FF', rimStrength: 0.62 })
  );
  const voidMat = track(new THREE.MeshBasicMaterial({ color: '#0A050D' }));
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: '#FF5A36' }));

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Pelvis at y = 0.84 -> 0.36 + 0.31 + 0.14*1.22 (0.1708) = 0.8408
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.84, 0);
  bodyPivot.add(pelvisGroup);

  const beltGeo = track(new THREE.CylinderGeometry(0.28, 0.30, 0.16, 10));
  beltGeo.scale(0.88, 1, 1.18);
  const belt = new THREE.Mesh(beltGeo, brassMat);
  belt.position.y = 0.04;
  belt.castShadow = true;
  attachOutline(belt, track, 0.014);
  pelvisGroup.add(belt);

  // Lobster-tail armored hip plates
  const plateGeo = track(new THREE.BoxGeometry(0.18, 0.28, 0.14));
  for (const sz of [-0.30, 0.30]) {
    const hip = new THREE.Mesh(plateGeo, bodyMat);
    hip.position.set(0, -0.09, sz);
    hip.rotation.x = sz > 0 ? -0.22 : 0.22;
    hip.castShadow = true;
    attachOutline(hip, track, 0.012);
    pelvisGroup.add(hip);
  }
  const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.34, 0.30)), crimsonMat);
  skirt.position.set(0.24, -0.14, 0);
  attachOutline(skirt, track, 0.010);
  pelvisGroup.add(skirt);

  const legs = addLegPair(track, pelvisGroup, {
    zOffset: 0.18,
    thighLen: 0.36,
    shinLen: 0.31,
    thighRadius: [0.125, 0.10],
    shinRadius: [0.108, 0.088],
    bootScale: 1.22,
    thighMat: leatherMat,
    shinMat: bodyMat,
    soleMat: leatherMat,
    trimMat: brassMat,
    cuisseMat: bodyMat,
  });

  // Broad juggernaut torso (1.32x wider silhouette!)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.84, 0);
  bodyPivot.add(torsoGroup);

  const cuirassProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.26, 0.03),
    new THREE.Vector2(0.27, 0.18),
    new THREE.Vector2(0.35, 0.42),
    new THREE.Vector2(0.38, 0.62),
    new THREE.Vector2(0.30, 0.72),
    new THREE.Vector2(0.18, 0.74),
    new THREE.Vector2(0, 0.74),
  ];
  const cuirassGeo = track(new THREE.LatheGeometry(cuirassProfile, 12));
  cuirassGeo.scale(0.84, 1, 1.16);
  cuirassGeo.computeVertexNormals();
  const cuirass = new THREE.Mesh(cuirassGeo, bodyMat);
  cuirass.castShadow = true;
  attachOutline(cuirass, track, 0.016);
  torsoGroup.add(cuirass);

  const gorgetGeo = track(new THREE.CylinderGeometry(0.23, 0.28, 0.14, 10));
  const gorget = new THREE.Mesh(gorgetGeo, brassMat);
  gorget.position.y = 0.71;
  attachOutline(gorget, track, 0.012);
  torsoGroup.add(gorget);

  // Brass chest crossband trim
  const chestBand = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.56, 0.14)), brassMat);
  chestBand.position.set(0.28, 0.38, 0);
  torsoGroup.add(chestBand);

  // Bull-horned Great-Bascinet Helm
  const headPivot = new THREE.Group();
  headPivot.position.set(0.04, 0.90, 0);
  torsoGroup.add(headPivot);

  const helmProfile = [
    new THREE.Vector2(0, 0.28),
    new THREE.Vector2(0.16, 0.24),
    new THREE.Vector2(0.235, 0.10),
    new THREE.Vector2(0.25, -0.06),
    new THREE.Vector2(0.24, -0.22),
    new THREE.Vector2(0, -0.22),
  ];
  const helmGeo = track(new THREE.LatheGeometry(helmProfile, 10));
  helmGeo.scale(1.06, 1, 1.0);
  helmGeo.computeVertexNormals();
  const helm = new THREE.Mesh(helmGeo, bodyMat);
  helm.castShadow = true;
  attachOutline(helm, track, 0.015);
  headPivot.add(helm);

  const visorVoid = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.09, 0.28)), voidMat);
  visorVoid.position.set(0.20, 0.02, 0);
  headPivot.add(visorVoid);

  const furnaceSlit = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.045, 0.22)), eyeMat);
  furnaceSlit.position.set(0.255, 0.02, 0);
  headPivot.add(furnaceSlit);

  // Brass vertical/horizontal cross-grille over visor
  const hGrille = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.028, 0.30)), brassMat);
  hGrille.position.set(0.268, 0.02, 0);
  const vGrille = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.26, 0.036)), brassMat);
  vGrille.position.set(0.268, -0.02, 0);
  headPivot.add(hGrille, vGrille);

  // Sweeping curved 3D Bull Horns (CatmullRomCurve3 TubeGeometry)
  for (const sign of [-1, 1]) {
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.14, sign * 0.20),
      new THREE.Vector3(0.04, 0.24, sign * 0.36),
      new THREE.Vector3(0.16, 0.36, sign * 0.38),
      new THREE.Vector3(0.25, 0.44, sign * 0.30),
    ]);
    const hornGeo = track(new THREE.TubeGeometry(hCurve, 10, 0.048, 7, false));
    // Taper horn to menacing point
    const hp = hornGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      const y = hp.getY(i);
      const frac = Math.max(0, Math.min(1, (y - 0.14) / 0.30));
      const sc = 1 - frac * 0.72;
      const pt = hCurve.getPoint(frac);
      hp.setXYZ(
        i,
        pt.x + (hp.getX(i) - pt.x) * sc,
        pt.y + (hp.getY(i) - pt.y) * sc,
        pt.z + (hp.getZ(i) - pt.z) * sc
      );
    }
    hp.needsUpdate = true;
    hornGeo.computeVertexNormals();
    const horn = new THREE.Mesh(hornGeo, brassMat);
    horn.castShadow = true;
    attachOutline(horn, track, 0.011);
    headPivot.add(horn);
  }

  // Arms: Left = Tower Greatshield, Right = Flanged Warhammer
  const arms = addArmPair(track, torsoGroup, {
    yOffset: 0.60,
    zOffset: 0.42,
    upperLen: 0.32,
    foreLen: 0.29,
    upperRadius: [0.095, 0.082],
    foreRadius: [0.088, 0.072],
    pauldronRadius: 0.225,
    upperMat: leatherMat,
    foreMat: bodyMat,
    handMat: leatherMat,
    trimMat: brassMat,
  });

  const shieldGroup = buildTowerGreatshield(track, bodyMat, brassMat, brassMat);
  shieldGroup.position.set(0.46, 0.26, -0.18);
  shieldGroup.rotation.set(0, -0.34, 0); // upright kite greatshield angled slightly toward camera so Sun-Crest boss gleams!
  torsoGroup.add(shieldGroup);

  const weaponHand = new THREE.Group();
  weaponHand.position.set(0.04, -0.29, 0);
  weaponHand.add(buildFlangedWarhammer(track, leatherMat, weaponMat, brassMat));
  arms.rightElbow.add(weaponHand);

  const { hpBg, hpFill } = makeHpBar(track, root, hpBgGeo, hpFillGeo, hpBgMat, e.h);
  return {
    kind: 'brute',
    root,
    bodyPivot,
    torsoGroup,
    headPivot,
    leftThigh: legs.leftThigh,
    leftKnee: legs.leftKnee,
    rightThigh: legs.rightThigh,
    rightKnee: legs.rightKnee,
    leftShoulder: arms.leftShoulder,
    leftElbow: arms.leftElbow,
    rightShoulder: arms.rightShoulder,
    rightElbow: arms.rightElbow,
    weaponHand,
    bodyMat,
    accentMats: [bodyMat],
    weaponMat,
    baseWeaponEmissive: '#3B283A',
    baseWeaponEmissiveInt: 0.24,
    eyeMat,
    shieldGroup,
    orbitGlaives: [],
    hpBg,
    hpFill,
    windupDuration: 0.65,
    disposables,
  };
}

/**
 * 4. THE SUN-KING WARDEN BOSS (~2.55m towering regal monarch):
 * 5-spire Solar Crown, gilded war-mask greathelm, ornate gold & royal crimson cuirass with sunburst medallion,
 * double-tiered winged arch-pauldrons, vertex-animated royal cape, colossal 1.65m Solar Greatsword,
 * and 3 orbiting 3D Solar Glaive/Chakram blades!
 */
function buildSunKingBossRig(
  e: EnemyState,
  hpBgGeo: THREE.PlaneGeometry,
  hpFillGeo: THREE.PlaneGeometry,
  hpBgMat: THREE.MeshBasicMaterial
): EnemyRig3D {
  const disposables: Array<{ dispose: () => void }> = [];
  const track: TrackFn = (o) => {
    disposables.push(o);
    return o;
  };

  const bodyMat = track(createCharacterMaterial('#911C36', { rimColor: '#FF7A94', rimStrength: 0.50, doubleSide: true }));
  const goldMat = track(
    createCharacterMaterial('#EBB54B', { emissive: '#6E4008', emissiveIntensity: 0.30, rimColor: '#FFF2B2', rimStrength: 0.62 })
  );
  const obsidianMat = track(createCharacterMaterial('#241428', { rimColor: '#B388FF', rimStrength: 0.36 }));
  const weaponMat = track(
    createCharacterMaterial('#FFE69E', { emissive: '#FF8A2B', emissiveIntensity: 0.72, rimColor: '#FFFFFF', rimStrength: 0.72 })
  );
  const fullerMat = track(
    createCharacterMaterial('#FFF8D6', { emissive: '#FFB830', emissiveIntensity: 1.05, rimColor: '#FFFFFF', rimStrength: 0.5 })
  );
  const voidMat = track(new THREE.MeshBasicMaterial({ color: '#09030D' }));
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: '#FFF2A6' }));

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Pelvis at y = 1.12 -> 0.48 + 0.43 + 0.14*1.50 (0.21) = 1.12 -> sole flush at y = 0.00!
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 1.12, 0);
  bodyPivot.add(pelvisGroup);

  const waistBelt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.30, 0.18, 12)), goldMat);
  waistBelt.scale.set(0.84, 1, 1.16);
  waistBelt.position.y = 0.05;
  attachOutline(waistBelt, track, 0.015);
  pelvisGroup.add(waistBelt);

  // Split royal crimson-and-gold armored tabard panels
  const tabardShape = new THREE.Shape();
  tabardShape.moveTo(-0.18, 0);
  tabardShape.lineTo(0.18, 0);
  tabardShape.lineTo(0.22, -0.58);
  tabardShape.lineTo(0, -0.74);
  tabardShape.lineTo(-0.22, -0.58);
  tabardShape.closePath();
  const tabardGeo = track(
    new THREE.ExtrudeGeometry(tabardShape, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 })
  );
  tabardGeo.translate(0, 0, -0.014);
  tabardGeo.rotateY(Math.PI * 0.5);
  tabardGeo.computeVertexNormals();
  const fTabard = new THREE.Mesh(tabardGeo, bodyMat);
  fTabard.position.set(0.25, 0.04, 0);
  fTabard.rotation.z = -0.08;
  attachOutline(fTabard, track, 0.012);
  const bTabard = new THREE.Mesh(tabardGeo, bodyMat);
  bTabard.position.set(-0.25, 0.04, 0);
  bTabard.rotation.z = 0.10;
  attachOutline(bTabard, track, 0.012);
  pelvisGroup.add(fTabard, bTabard);

  const trimStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.60, 0.07)), goldMat);
  trimStrip.position.set(0.27, -0.26, 0);
  pelvisGroup.add(trimStrip);

  const legs = addLegPair(track, pelvisGroup, {
    zOffset: 0.21,
    thighLen: 0.48,
    shinLen: 0.43,
    thighRadius: [0.145, 0.112],
    shinRadius: [0.125, 0.098],
    bootScale: 1.50,
    thighMat: obsidianMat,
    shinMat: goldMat,
    soleMat: obsidianMat,
    trimMat: goldMat,
    cuisseMat: goldMat,
    wingedKnee: true,
  });

  // Regal torso (~0.88m tall)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.12, 0);
  bodyPivot.add(torsoGroup);

  const cuirassProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.27, 0.02),
    new THREE.Vector2(0.25, 0.18),
    new THREE.Vector2(0.36, 0.48),
    new THREE.Vector2(0.42, 0.72),
    new THREE.Vector2(0.34, 0.84),
    new THREE.Vector2(0.21, 0.88),
    new THREE.Vector2(0, 0.88),
  ];
  const cuirassGeo = track(new THREE.LatheGeometry(cuirassProfile, 14));
  cuirassGeo.scale(0.80, 1, 1.16);
  cuirassGeo.computeVertexNormals();
  const cuirass = new THREE.Mesh(cuirassGeo, obsidianMat);
  cuirass.castShadow = true;
  attachOutline(cuirass, track, 0.018);
  torsoGroup.add(cuirass);

  // Ornate golden breastplate harness + 3D Sunburst Chest Medallion
  const chestPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.34, 0.25, 0.44, 10)), goldMat);
  chestPlate.scale.set(0.82, 1, 1.12);
  chestPlate.position.set(0.05, 0.56, 0);
  attachOutline(chestPlate, track, 0.014);
  torsoGroup.add(chestPlate);

  const sunDiscGeo = track(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12));
  sunDiscGeo.rotateZ(Math.PI * 0.5);
  const sunDisc = new THREE.Mesh(sunDiscGeo, bodyMat);
  sunDisc.position.set(0.34, 0.56, 0);
  torsoGroup.add(sunDisc);

  const rayGeo = track(new THREE.ConeGeometry(0.036, 0.18, 4));
  for (let r = 0; r < 8; r++) {
    const ray = new THREE.Mesh(rayGeo, fullerMat);
    const a = (r * Math.PI * 2) / 8;
    ray.position.set(0.35, 0.56 + Math.sin(a) * 0.19, Math.cos(a) * 0.19);
    ray.rotation.x = a - Math.PI * 0.5;
    torsoGroup.add(ray);
  }

  // Royal Crimson Mantle & Vertex-Animated Cape
  const mantle = new THREE.Mesh(track(new THREE.TorusGeometry(0.34, 0.09, 8, 14)), bodyMat);
  mantle.rotation.x = Math.PI * 0.5;
  mantle.scale.set(0.95, 1.18, 1);
  mantle.position.set(-0.02, 0.85, 0);
  attachOutline(mantle, track, 0.014);
  torsoGroup.add(mantle);

  const capeGeo = track(new THREE.PlaneGeometry(1.85, 0.72, 9, 3));
  const capeMesh = new THREE.Mesh(capeGeo, bodyMat);
  capeMesh.position.set(-0.26, 0.82, 0);
  capeMesh.castShadow = true;
  torsoGroup.add(capeMesh);

  // Towering Gilded War-Mask Greathelm + 5-Spire Radiant Solar Crown!
  const headPivot = new THREE.Group();
  headPivot.position.set(0.03, 1.09, 0);
  torsoGroup.add(headPivot);

  const helmProfile = [
    new THREE.Vector2(0, 0.30),
    new THREE.Vector2(0.18, 0.25),
    new THREE.Vector2(0.24, 0.08),
    new THREE.Vector2(0.23, -0.14),
    new THREE.Vector2(0.19, -0.24),
    new THREE.Vector2(0, -0.24),
  ];
  const helmGeo = track(new THREE.LatheGeometry(helmProfile, 12));
  helmGeo.scale(1.06, 1, 0.96);
  helmGeo.computeVertexNormals();
  const helm = new THREE.Mesh(helmGeo, goldMat);
  helm.castShadow = true;
  attachOutline(helm, track, 0.016);
  headPivot.add(helm);

  const visorVoid = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.09, 0.26)), voidMat);
  visorVoid.position.set(0.19, 0.01, 0);
  headPivot.add(visorVoid);

  const eyeGeo = track(new THREE.BoxGeometry(0.055, 0.042, 0.078));
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(0.248, 0.015, -0.068);
  lEye.rotation.x = 0.25;
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.248, 0.015, 0.068);
  rEye.rotation.x = -0.25;
  headPivot.add(lEye, rEye);

  // 5-Spire Radiant Solar Crown fanning across top of greathelm
  const crownBand = new THREE.Mesh(track(new THREE.TorusGeometry(0.235, 0.042, 7, 14)), goldMat);
  crownBand.rotation.x = Math.PI * 0.5;
  crownBand.position.y = 0.16;
  headPivot.add(crownBand);

  const spireSpecs = [
    { x: -0.20, z: -0.16, y: 0.36, h: 0.42, rx: -0.35, rz: 0.48 },
    { x: -0.10, z: -0.12, y: 0.44, h: 0.54, rx: -0.22, rz: 0.22 },
    { x: 0.02, z: 0.0, y: 0.52, h: 0.68, rx: 0.0, rz: 0.0 },
    { x: 0.12, z: 0.12, y: 0.44, h: 0.54, rx: 0.22, rz: -0.22 },
    { x: 0.22, z: 0.16, y: 0.36, h: 0.42, rx: 0.35, rz: -0.48 },
  ];
  for (const sp of spireSpecs) {
    const spireGeo = track(new THREE.ConeGeometry(0.070, sp.h, 4));
    const spire = new THREE.Mesh(spireGeo, goldMat);
    spire.position.set(sp.x, sp.y, sp.z);
    spire.rotation.set(sp.rx, 0, sp.rz);
    spire.castShadow = true;
    attachOutline(spire, track, 0.013);
    headPivot.add(spire);
  }

  // Arms with double-tiered winged arch-pauldrons & colossal 1.65m Solar Greatsword
  const arms = addArmPair(track, torsoGroup, {
    yOffset: 0.72,
    zOffset: 0.48,
    upperLen: 0.40,
    foreLen: 0.36,
    upperRadius: [0.11, 0.092],
    foreRadius: [0.10, 0.080],
    pauldronRadius: 0.26,
    upperMat: obsidianMat,
    foreMat: goldMat,
    handMat: obsidianMat,
    trimMat: bodyMat,
    doublePauldron: true,
  });

  const weaponHand = new THREE.Group();
  weaponHand.position.set(0.04, -0.36, 0);
  weaponHand.add(
    buildSculptedSword(track, {
      bladeLength: 1.65,
      bladeWidth: 0.145,
      bladeMat: weaponMat,
      fullerMat,
      guardMat: goldMat,
      gripMat: obsidianMat,
      guardSpan: 0.40,
      bladeThickness: 0.042,
    })
  );
  arms.rightElbow.add(weaponHand);

  // 3 Floating Sculpted 3D Solar Glaive / Chakram Blades orbiting the monarch
  const orbitGlaives: THREE.Group[] = [];
  const ringGeo = track(new THREE.TorusGeometry(0.24, 0.032, 6, 14));
  const bladeDiamondGeo = track(new THREE.OctahedronGeometry(0.11, 0));
  bladeDiamondGeo.scale(2.4, 0.65, 0.45);
  for (let k = 0; k < 3; k++) {
    const glaive = new THREE.Group();
    const ring = new THREE.Mesh(ringGeo, goldMat);
    attachOutline(ring, track, 0.010);
    glaive.add(ring);
    for (let d = 0; d < 4; d++) {
      const dm = new THREE.Mesh(bladeDiamondGeo, weaponMat);
      const a = (d * Math.PI) / 2;
      dm.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0);
      dm.rotation.z = a;
      glaive.add(dm);
    }
    root.add(glaive);
    orbitGlaives.push(glaive);
  }

  const { hpBg, hpFill } = makeHpBar(track, root, hpBgGeo, hpFillGeo, hpBgMat, e.h);
  return {
    kind: 'sunking',
    root,
    bodyPivot,
    torsoGroup,
    headPivot,
    leftThigh: legs.leftThigh,
    leftKnee: legs.leftKnee,
    rightThigh: legs.rightThigh,
    rightKnee: legs.rightKnee,
    leftShoulder: arms.leftShoulder,
    leftElbow: arms.leftElbow,
    rightShoulder: arms.rightShoulder,
    rightElbow: arms.rightElbow,
    weaponHand,
    bodyMat,
    accentMats: [bodyMat, goldMat],
    weaponMat,
    baseWeaponEmissive: '#FF8A2B',
    baseWeaponEmissiveInt: 0.72,
    eyeMat,
    capeGeo,
    orbitGlaives,
    hpBg,
    hpFill,
    windupDuration: 0.60,
    disposables,
  };
}

/**
 * Manages 4 Bespoke Multi-Jointed 100% True 3D Cel-Shaded Enemy & Boss Rigs:
 * - Hollow Swordsman, Citadel Archer, Shielded Brute, The Sun-King Warden
 */
export class EnemiesLayer3D {
  readonly group = new THREE.Group();
  private readonly rigs = new Map<string, EnemyRig3D>();
  private readonly hpBgGeo = new THREE.PlaneGeometry(1.15, 0.14);
  private readonly hpFillGeo = new THREE.PlaneGeometry(1.08, 0.08);
  private readonly hpBgMat = new THREE.MeshBasicMaterial({ color: '#0A0714' });

  private buildRig(e: EnemyState): EnemyRig3D {
    let rig: EnemyRig3D;
    if (e.kind === 'archer') rig = buildArcherRig(e, this.hpBgGeo, this.hpFillGeo, this.hpBgMat);
    else if (e.kind === 'brute') rig = buildBruteRig(e, this.hpBgGeo, this.hpFillGeo, this.hpBgMat);
    else if (e.kind === 'sunking') rig = buildSunKingBossRig(e, this.hpBgGeo, this.hpFillGeo, this.hpBgMat);
    else rig = buildSwordsmanRig(e, this.hpBgGeo, this.hpFillGeo, this.hpBgMat);
    this.group.add(rig.root);
    return rig;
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
        rig.bodyPivot.rotation.z = (1 - frac) * 3.2;
        rig.bodyPivot.scale.setScalar(frac);
        rig.hpBg.visible = false;
        rig.hpFill.visible = false;
        for (const og of rig.orbitGlaives) og.visible = false;
        continue;
      }

      rig.bodyPivot.scale.setScalar(1.0);

      // Subtle 3/4 facing angle so chest depth, pauldrons & shields read cleanly toward camera
      const targetRotY = e.facing > 0 ? -0.20 : -Math.PI + 0.20;
      rig.bodyPivot.rotation.y += (targetRotY - rig.bodyPivot.rotation.y) * 0.34;

      // Emissive state feedback: hit-flash, deep crimson-amber windup (armor stays metallic!), cyan stagger, boss Phase 2
      let emColor = '#000000';
      let emInt = 0;
      if (e.hitFlashTimer > 0) {
        emColor = '#FFE6A3';
        emInt = 1.15;
      } else if (e.aiState === 'windup') {
        emColor = '#B8261A';
        emInt = 0.26 + Math.sin(state.time * 30) * 0.12;
      } else if (e.aiState === 'stagger') {
        emColor = '#5CE6FF';
        emInt = 0.52;
      } else if (e.isBoss && e.phase2) {
        emColor = '#D91E46';
        emInt = 0.36;
      }
      for (const m of rig.accentMats) {
        m.emissive.set(emColor);
        m.emissiveIntensity = emInt;
      }

      if (e.aiState === 'windup') {
        rig.weaponMat.emissive.set('#FF7A29');
        rig.weaponMat.emissiveIntensity = 0.92 + Math.sin(state.time * 34) * 0.28;
      } else if (e.isBoss) {
        rig.eyeMat.color.set(e.phase2 ? '#FF4D6D' : '#FFF2A6');
        rig.weaponMat.emissive.set(e.phase2 ? '#FF3655' : rig.baseWeaponEmissive);
        rig.weaponMat.emissiveIntensity = e.phase2 ? 1.05 : rig.baseWeaponEmissiveInt;
      } else {
        rig.weaponMat.emissive.set(rig.baseWeaponEmissive);
        rig.weaponMat.emissiveIntensity = rig.baseWeaponEmissiveInt;
      }

      // Reset neutral joint pose
      rig.bodyPivot.rotation.z = e.aiState === 'stagger' ? 0.22 : 0;
      rig.bodyPivot.position.y = 0;
      rig.torsoGroup.rotation.set(0, 0, 0);
      rig.weaponHand.rotation.z = 0;

      // Archetype-specific multi-joint procedural animation
      if (e.kind === 'archer') {
        const drawProg =
          e.aiState === 'windup'
            ? Math.max(0.15, Math.min(1, 1 - e.stateTimer / rig.windupDuration))
            : 0;
        rig.bowRig?.updateDraw(drawProg, e.aiState === 'windup');
        rig.eyeMat.color.set(e.aiState === 'windup' ? '#FF2E4D' : '#FF6E4D');

        if (e.aiState === 'windup') {
          rig.torsoGroup.rotation.y = -0.18;
          rig.leftShoulder.rotation.z = 1.48; // aim bow arm horizontally forward
          rig.leftElbow.rotation.z = 0.08;
          rig.rightShoulder.rotation.z = 1.35 + drawProg * 0.25;
          rig.rightElbow.rotation.z = 1.35 + drawProg * 0.55;
        } else if (e.aiState === 'attack' || e.aiState === 'recover') {
          rig.leftShoulder.rotation.z = 1.45;
          rig.leftElbow.rotation.z = 0.10;
          rig.rightShoulder.rotation.z = -0.45;
          rig.rightElbow.rotation.z = 0.85;
        } else if (Math.abs(e.vx) > 0.4) {
          const s = Math.sin(e.animTime * 9.5);
          rig.leftThigh.rotation.z = s * 0.65;
          rig.leftKnee.rotation.z = -Math.max(0.08, -s * 0.72 + 0.18);
          rig.rightThigh.rotation.z = -s * 0.65;
          rig.rightKnee.rotation.z = -Math.max(0.08, s * 0.72 + 0.18);
          rig.leftShoulder.rotation.z = 0.85;
          rig.leftElbow.rotation.z = 0.25;
          rig.rightShoulder.rotation.z = -s * 0.45;
          rig.rightElbow.rotation.z = 0.7;
        } else {
          const br = Math.sin(e.animTime * 2.5);
          rig.leftThigh.rotation.z = 0.1;
          rig.leftKnee.rotation.z = -0.12;
          rig.rightThigh.rotation.z = -0.1;
          rig.rightKnee.rotation.z = -0.08;
          rig.leftShoulder.rotation.z = 0.95 + br * 0.04;
          rig.leftElbow.rotation.z = 0.22;
          rig.rightShoulder.rotation.z = -0.18 + br * 0.05;
          rig.rightElbow.rotation.z = 0.65;
        }
      } else if (e.kind === 'brute') {
        if (e.aiState === 'stagger') {
          // Guard broken: swing upright shield outward so vulnerability reads unmistakably
          rig.torsoGroup.rotation.z = 0.16;
          rig.leftShoulder.rotation.z = -0.95;
          rig.leftElbow.rotation.z = 0.45;
          rig.rightShoulder.rotation.z = -0.65;
          rig.rightElbow.rotation.z = 0.4;
          rig.weaponHand.rotation.z = -0.3;
          if (rig.shieldGroup) {
            rig.shieldGroup.position.set(0.16, 0.30, -0.54);
            rig.shieldGroup.rotation.set(0, -1.25, -0.22);
          }
        } else if (e.aiState === 'windup') {
          rig.torsoGroup.rotation.z = 0.18;
          rig.torsoGroup.rotation.y = 0.28;
          rig.leftShoulder.rotation.z = 0.45;
          rig.leftElbow.rotation.z = 0.9;
          rig.rightShoulder.rotation.z = 2.15;
          rig.rightElbow.rotation.z = 0.45;
          rig.weaponHand.rotation.z = 0.45;
          if (rig.shieldGroup) {
            rig.shieldGroup.position.set(0.46, 0.26, -0.18);
            rig.shieldGroup.rotation.set(0, -0.36, 0.08);
          }
        } else if (e.aiState === 'attack') {
          rig.torsoGroup.rotation.z = -0.26;
          rig.torsoGroup.rotation.y = -0.35;
          rig.leftShoulder.rotation.z = 0.35;
          rig.leftElbow.rotation.z = 0.8;
          rig.rightShoulder.rotation.z = -0.78;
          rig.rightElbow.rotation.z = 0.20;
          rig.weaponHand.rotation.z = 0.15;
          if (rig.shieldGroup) {
            rig.shieldGroup.position.set(0.44, 0.22, -0.26);
            rig.shieldGroup.rotation.set(0, -0.52, -0.06);
          }
        } else if (Math.abs(e.vx) > 0.3) {
          const s = Math.sin(e.animTime * 6.5);
          rig.bodyPivot.position.y = Math.abs(Math.cos(e.animTime * 6.5)) * 0.06;
          rig.leftThigh.rotation.z = s * 0.52;
          rig.leftKnee.rotation.z = -Math.max(0.06, -s * 0.58 + 0.14);
          rig.rightThigh.rotation.z = -s * 0.52;
          rig.rightKnee.rotation.z = -Math.max(0.06, s * 0.58 + 0.14);
          rig.leftShoulder.rotation.z = 0.42;
          rig.leftElbow.rotation.z = 0.85;
          rig.rightShoulder.rotation.z = -0.20 + s * 0.18;
          rig.rightElbow.rotation.z = 0.48;
          rig.weaponHand.rotation.z = 0.72;
          if (rig.shieldGroup) {
            rig.shieldGroup.position.set(0.46, 0.26 + Math.sin(e.animTime * 6.5) * 0.02, -0.18);
            rig.shieldGroup.rotation.set(0, -0.34, 0);
          }
        } else {
          const br = Math.sin(e.animTime * 2.0);
          rig.leftThigh.rotation.z = 0.08;
          rig.leftKnee.rotation.z = -0.08;
          rig.rightThigh.rotation.z = -0.08;
          rig.rightKnee.rotation.z = -0.08;
          rig.leftShoulder.rotation.z = 0.45 + br * 0.03;
          rig.leftElbow.rotation.z = 0.88;
          rig.rightShoulder.rotation.z = -0.18 + br * 0.04;
          rig.rightElbow.rotation.z = 0.50;
          rig.weaponHand.rotation.z = 0.78;
          if (rig.shieldGroup) {
            rig.shieldGroup.position.set(0.46, 0.26 + br * 0.015, -0.18);
            rig.shieldGroup.rotation.set(0, -0.34, 0);
          }
        }
      } else if (e.kind === 'sunking') {
        if (e.aiState === 'leap') {
          rig.torsoGroup.rotation.z = -0.24;
          rig.rightShoulder.rotation.z = 2.45;
          rig.rightElbow.rotation.z = 0.25;
          rig.leftShoulder.rotation.z = -0.55;
          rig.leftElbow.rotation.z = 0.5;
          rig.leftThigh.rotation.z = 0.55;
          rig.leftKnee.rotation.z = -0.7;
          rig.rightThigh.rotation.z = -0.45;
          rig.rightKnee.rotation.z = -0.5;
        } else if (e.aiState === 'windup') {
          rig.torsoGroup.rotation.y = 0.35;
          rig.torsoGroup.rotation.z = 0.14;
          rig.rightShoulder.rotation.z = 2.35;
          rig.rightElbow.rotation.z = 0.38;
          rig.leftShoulder.rotation.z = 0.55;
          rig.leftElbow.rotation.z = 0.65;
        } else if (e.aiState === 'attack') {
          rig.torsoGroup.rotation.y = -0.48;
          rig.torsoGroup.rotation.z = -0.26;
          rig.rightShoulder.rotation.z = -0.82;
          rig.rightElbow.rotation.z = 0.18;
          rig.leftShoulder.rotation.z = -0.65;
          rig.leftElbow.rotation.z = 0.6;
        } else if (Math.abs(e.vx) > 0.4) {
          const s = Math.sin(e.animTime * 6.2);
          rig.bodyPivot.position.y = Math.abs(Math.cos(e.animTime * 6.2)) * 0.08;
          rig.leftThigh.rotation.z = s * 0.58;
          rig.leftKnee.rotation.z = -Math.max(0.08, -s * 0.65 + 0.16);
          rig.rightThigh.rotation.z = -s * 0.58;
          rig.rightKnee.rotation.z = -Math.max(0.08, s * 0.65 + 0.16);
          rig.leftShoulder.rotation.z = -s * 0.32 + 0.18;
          rig.leftElbow.rotation.z = 0.62;
          rig.rightShoulder.rotation.z = -0.35 + s * 0.22;
          rig.rightElbow.rotation.z = 0.45;
          rig.weaponHand.rotation.z = -0.15;
        } else {
          const br = Math.sin(e.animTime * 2.1);
          rig.leftThigh.rotation.z = 0.1;
          rig.leftKnee.rotation.z = -0.1;
          rig.rightThigh.rotation.z = -0.1;
          rig.rightKnee.rotation.z = -0.06;
          rig.leftShoulder.rotation.z = 0.22 + br * 0.04;
          rig.leftElbow.rotation.z = 0.68;
          rig.rightShoulder.rotation.z = -0.32 + br * 0.05;
          rig.rightElbow.rotation.z = 0.52;
          rig.weaponHand.rotation.z = -0.18;
        }

        // Royal Sun-King flowing cape ripple
        if (rig.capeGeo) {
          const pos = rig.capeGeo.attributes.position as THREE.BufferAttribute;
          const speedRatio = Math.min(1, Math.abs(e.vx) / 7.5);
          const cols = 10;
          const rows = 4;
          for (let row = 0; row < rows; row++) {
            const vCentered = (row / (rows - 1) - 0.5) * 2;
            for (let col = 0; col < cols; col++) {
              const u = col / (cols - 1);
              const len = 0.95 + speedRatio * 0.85;
              const cx = -u * len;
              const sag = -u * (1.28 - speedRatio * 0.52);
              const wave = Math.sin(state.time * (4.2 + speedRatio * 6) - u * 4.0) * (0.04 + u * 0.18);
              const halfW = 0.30 + u * 0.22;
              pos.setXYZ(row * cols + col, cx, sag + wave, vCentered * halfW);
            }
          }
          pos.needsUpdate = true;
          rig.capeGeo.computeVertexNormals();
        }

        // Orbiting 3D Solar Glaive/Chakram blades
        for (let b = 0; b < rig.orbitGlaives.length; b++) {
          const ang = state.time * (e.phase2 ? 4.2 : 2.1) + (b * Math.PI * 2) / rig.orbitGlaives.length;
          const og = rig.orbitGlaives[b];
          og.visible = true;
          og.position.set(Math.cos(ang) * 1.72, 2.35 + Math.sin(ang * 2) * 0.26, Math.sin(ang) * 0.92);
          og.rotation.y = state.time * 3.8;
          og.rotation.z = state.time * (e.phase2 ? 8.5 : 4.5);
        }
      } else {
        // Hollow Swordsman
        if (e.aiState === 'windup') {
          rig.torsoGroup.rotation.y = 0.26;
          rig.torsoGroup.rotation.z = 0.12;
          rig.rightShoulder.rotation.z = 2.05;
          rig.rightElbow.rotation.z = 0.45;
          rig.leftShoulder.rotation.z = 0.45;
          rig.leftElbow.rotation.z = 0.85;
        } else if (e.aiState === 'attack') {
          rig.torsoGroup.rotation.y = -0.36;
          rig.torsoGroup.rotation.z = -0.22;
          rig.rightShoulder.rotation.z = -0.82;
          rig.rightElbow.rotation.z = 0.25;
          rig.leftShoulder.rotation.z = -0.45;
          rig.leftElbow.rotation.z = 0.65;
        } else if (Math.abs(e.vx) > 0.4) {
          const s = Math.sin(e.animTime * 9.0);
          rig.bodyPivot.position.y = Math.abs(Math.cos(e.animTime * 9.0)) * 0.06;
          rig.leftThigh.rotation.z = s * 0.72;
          rig.leftKnee.rotation.z = -Math.max(0.08, -s * 0.82 + 0.18);
          rig.rightThigh.rotation.z = -s * 0.72;
          rig.rightKnee.rotation.z = -Math.max(0.08, s * 0.82 + 0.18);
          rig.leftShoulder.rotation.z = 0.35 - s * 0.30;
          rig.leftElbow.rotation.z = 0.82;
          rig.rightShoulder.rotation.z = -0.32 + s * 0.25;
          rig.rightElbow.rotation.z = 0.52;
        } else {
          const br = Math.sin(e.animTime * 2.5);
          rig.leftThigh.rotation.z = 0.1;
          rig.leftKnee.rotation.z = -0.1;
          rig.rightThigh.rotation.z = -0.1;
          rig.rightKnee.rotation.z = -0.06;
          rig.leftShoulder.rotation.z = 0.25 + br * 0.04;
          rig.leftElbow.rotation.z = 0.82;
          rig.rightShoulder.rotation.z = -0.28 + br * 0.05;
          rig.rightElbow.rotation.z = 0.55;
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
