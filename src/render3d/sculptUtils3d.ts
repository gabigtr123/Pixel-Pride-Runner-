import * as THREE from 'three';
import { createSmoothOutlineMesh } from './toonMaterials.ts';

export type TrackFn = <T extends { dispose: () => void }>(obj: T) => T;

/** Helper that attaches a smooth-normal BackSide ink outline and tracks its geometry & material. */
export function attachOutline(
  mesh: THREE.Mesh,
  track: TrackFn,
  thickness = 0.015,
  color = '#0B0714'
): THREE.Mesh {
  const outline = createSmoothOutlineMesh(mesh.geometry, thickness, color);
  track(outline.geometry);
  track(outline.material as THREE.Material);
  mesh.add(outline);
  return outline;
}

/**
 * Builds a beveled double-edged 2D blade silhouette extruded along Z, centered at Z=0,
 * extending along +X from x = 0 (ricasso base) to x = length (razor diamond point).
 */
export function createExtrudedBladeGeo(
  length: number,
  baseHalfW: number,
  midHalfW: number,
  tipStartFrac = 0.78,
  thickness = 0.026,
  bevel = 0.012
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, baseHalfW * 0.82);
  shape.lineTo(length * 0.08, baseHalfW * 1.18);
  shape.lineTo(length * 0.26, baseHalfW * 0.90);
  shape.lineTo(length * tipStartFrac, midHalfW);
  shape.lineTo(length, 0);
  shape.lineTo(length * tipStartFrac, -midHalfW);
  shape.lineTo(length * 0.26, -baseHalfW * 0.90);
  shape.lineTo(length * 0.08, -baseHalfW * 1.18);
  shape.lineTo(0, -baseHalfW * 0.82);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export interface SwordBuildOpts {
  bladeLength: number;
  bladeWidth?: number;
  bladeMat: THREE.Material;
  fullerMat: THREE.Material;
  guardMat: THREE.Material;
  gripMat: THREE.Material;
  guardSpan?: number;
  bladeThickness?: number;
}

/**
 * Sculpted fantasy sword with grip centered at (0, 0, 0), extending forward along +X:
 * faceted gem pommel, ribbed leather grip + gold spacer rings, swept winged crossguard quillons,
 * central diamond jewel, beveled double-edged blade, and glowing fuller channel.
 */
export function buildSculptedSword(track: TrackFn, opts: SwordBuildOpts): THREE.Group {
  const g = new THREE.Group();
  const baseW = opts.bladeWidth ?? 0.085;
  const guardSpan = opts.guardSpan ?? baseW * 2.5;
  const thick = opts.bladeThickness ?? 0.028;

  // Faceted pommel gem at x = -0.17
  const pommelGeo = track(new THREE.OctahedronGeometry(0.056, 0));
  const pommel = new THREE.Mesh(pommelGeo, opts.guardMat);
  pommel.position.set(-0.17, 0, 0);
  pommel.scale.set(1.15, 0.95, 0.85);
  pommel.castShadow = true;
  attachOutline(pommel, track, 0.01);
  g.add(pommel);

  // Ribbed leather grip along X
  const gripGeo = track(new THREE.CylinderGeometry(0.029, 0.032, 0.21, 8));
  gripGeo.rotateZ(Math.PI * 0.5);
  const grip = new THREE.Mesh(gripGeo, opts.gripMat);
  grip.position.set(-0.06, 0, 0);
  g.add(grip);

  // Gold grip spacer rings
  const ringGeo = track(new THREE.TorusGeometry(0.033, 0.008, 6, 10));
  ringGeo.rotateY(Math.PI * 0.5);
  for (const rx of [-0.11, -0.05, 0.01]) {
    const ring = new THREE.Mesh(ringGeo, opts.guardMat);
    ring.position.set(rx, 0, 0);
    g.add(ring);
  }

  // Swept winged V-curved crossguard quillons at x = +0.04
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.03, 0);
  guardShape.lineTo(0.02, guardSpan * 0.45);
  guardShape.lineTo(0.11, guardSpan);
  guardShape.lineTo(0.04, guardSpan * 0.98);
  guardShape.lineTo(-0.05, guardSpan * 0.42);
  guardShape.lineTo(-0.07, 0);
  guardShape.lineTo(-0.05, -guardSpan * 0.42);
  guardShape.lineTo(0.04, -guardSpan * 0.98);
  guardShape.lineTo(0.11, -guardSpan);
  guardShape.lineTo(0.02, -guardSpan * 0.45);
  guardShape.closePath();

  const guardGeo = track(
    new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.010,
      bevelSegments: 2,
    })
  );
  guardGeo.translate(0, 0, -0.028);
  guardGeo.computeVertexNormals();
  const guard = new THREE.Mesh(guardGeo, opts.guardMat);
  guard.position.set(0.05, 0, 0);
  guard.castShadow = true;
  attachOutline(guard, track, 0.012);
  g.add(guard);

  // Raised diamond sun-jewel embedded at crossguard center
  const jewelGeo = track(new THREE.OctahedronGeometry(0.042, 0));
  const jewel = new THREE.Mesh(jewelGeo, opts.fullerMat);
  jewel.position.set(0.055, 0, 0);
  jewel.scale.set(0.95, 0.95, 1.15);
  g.add(jewel);

  // Beveled double-edged blade extending from x = +0.04
  const bladeGeo = track(
    createExtrudedBladeGeo(opts.bladeLength, baseW, baseW * 0.72, 0.78, thick, 0.011)
  );
  const blade = new THREE.Mesh(bladeGeo, opts.bladeMat);
  blade.position.set(0.04, 0, 0);
  blade.castShadow = true;
  attachOutline(blade, track, 0.013);
  g.add(blade);

  // Inlaid glowing fuller strip along the lower 60% of the blade
  const fullerLen = opts.bladeLength * 0.60;
  const fullerGeo = track(
    new THREE.BoxGeometry(fullerLen, baseW * 0.30, thick + 0.026)
  );
  const fuller = new THREE.Mesh(fullerGeo, opts.fullerMat);
  fuller.position.set(0.04 + opts.bladeLength * 0.08 + fullerLen * 0.5, 0, 0);
  g.add(fuller);

  return g;
}

/**
 * Domed round targe buckler centered on local XY plane facing +Z (attach to forearm).
 */
export function buildSculptedBuckler(
  track: TrackFn,
  radius: number,
  faceMat: THREE.Material,
  rimMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const profile = [
    new THREE.Vector2(0, 0.065),
    new THREE.Vector2(radius * 0.45, 0.048),
    new THREE.Vector2(radius * 0.85, 0.018),
    new THREE.Vector2(radius, 0),
  ];
  const dishGeo = track(new THREE.LatheGeometry(profile, 12));
  dishGeo.rotateX(Math.PI * 0.5);
  dishGeo.computeVertexNormals();
  const dish = new THREE.Mesh(dishGeo, faceMat);
  dish.castShadow = true;
  attachOutline(dish, track, 0.012);
  g.add(dish);

  const rimGeo = track(new THREE.TorusGeometry(radius, 0.024, 6, 14));
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.castShadow = true;
  attachOutline(rim, track, 0.01);
  g.add(rim);

  const bossGeo = track(new THREE.SphereGeometry(radius * 0.28, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5));
  bossGeo.rotateX(Math.PI * 0.5);
  const boss = new THREE.Mesh(bossGeo, rimMat);
  boss.position.set(0, 0, 0.045);
  g.add(boss);

  const rivetGeo = track(new THREE.SphereGeometry(0.018, 6, 5));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rivet = new THREE.Mesh(rivetGeo, rimMat);
    rivet.position.set(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72, 0.032);
    g.add(rivet);
  }
  return g;
}

/**
 * Heraldic Gothic Heater/Kite Tower Greatshield (~1.26m tall, ~0.76m wide) facing +X,
 * centered at grip (0, 0, 0) with raised trim frame, 8 steel rivets & 3D gilded Sun-Crest boss.
 */
export function buildTowerGreatshield(
  track: TrackFn,
  bodyMat: THREE.Material,
  trimMat: THREE.Material,
  emblemMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Shape lies in ZY plane conceptually, built in XY then rotated so face normal points +X
  const hw = 0.37;
  const topY = 0.62;
  const botY = -0.64;

  const shape = new THREE.Shape();
  shape.moveTo(0, topY + 0.05);
  shape.lineTo(hw * 0.45, topY + 0.01);
  shape.lineTo(hw, topY - 0.06);
  shape.lineTo(hw * 0.96, 0.05);
  shape.quadraticCurveTo(hw * 0.72, -0.44, 0, botY);
  shape.quadraticCurveTo(-hw * 0.72, -0.44, -hw * 0.96, 0.05);
  shape.lineTo(-hw, topY - 0.06);
  shape.lineTo(-hw * 0.45, topY + 0.01);
  shape.closePath();

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.024,
      bevelSegments: 2,
    })
  );
  bodyGeo.translate(0, 0, -0.045);
  bodyGeo.rotateY(Math.PI * 0.5);
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  attachOutline(body, track, 0.018);
  g.add(body);

  // Raised border rim bars (inner vertical spine & horizontal crossband)
  const vBarGeo = track(new THREE.BoxGeometry(0.055, 1.12, 0.075));
  const vBar = new THREE.Mesh(vBarGeo, trimMat);
  vBar.position.set(0.055, -0.02, 0);
  g.add(vBar);

  const hBarGeo = track(new THREE.BoxGeometry(0.055, 0.08, 0.66));
  const hBar = new THREE.Mesh(hBarGeo, trimMat);
  hBar.position.set(0.055, 0.16, 0);
  g.add(hBar);

  const browGeo = track(new THREE.BoxGeometry(0.06, 0.07, 0.72));
  const brow = new THREE.Mesh(browGeo, trimMat);
  brow.position.set(0.058, 0.52, 0);
  g.add(brow);

  // 3D Gilded Sun-Crest boss medallion in shield center
  const bossGeo = track(new THREE.CylinderGeometry(0.15, 0.19, 0.09, 8));
  bossGeo.rotateZ(Math.PI * 0.5);
  const boss = new THREE.Mesh(bossGeo, emblemMat);
  boss.position.set(0.078, 0.16, 0);
  boss.castShadow = true;
  attachOutline(boss, track, 0.012);
  g.add(boss);

  // 4 sunburst rays on shield face
  const rayGeo = track(new THREE.ConeGeometry(0.045, 0.16, 4));
  for (let r = 0; r < 4; r++) {
    const ray = new THREE.Mesh(rayGeo, emblemMat);
    const a = r * (Math.PI * 0.5) + Math.PI * 0.25;
    ray.position.set(0.092, 0.16 + Math.sin(a) * 0.17, Math.cos(a) * 0.17);
    ray.rotation.x = a - Math.PI * 0.5;
    g.add(ray);
  }

  // 8 steel perimeter rivets
  const rivetGeo = track(new THREE.SphereGeometry(0.022, 6, 5));
  const rivetCoords: Array<[number, number]> = [
    [-0.28, 0.44],
    [0.28, 0.44],
    [-0.31, 0.16],
    [0.31, 0.16],
    [-0.28, -0.14],
    [0.28, -0.14],
    [-0.17, -0.40],
    [0.17, -0.40],
  ];
  for (const [rz, ry] of rivetCoords) {
    const rv = new THREE.Mesh(rivetGeo, trimMat);
    rv.position.set(0.07, ry, rz);
    g.add(rv);
  }

  return g;
}

/**
 * Heavy flanged warhammer extending along +X from hand grip (0, 0, 0) to tip (~1.05m).
 * Includes pommel ring, iron-banded haft, chamfered striking maul head, 4 studs,
 * curved back raven-beak spike, and top spear tip.
 */
export function buildFlangedWarhammer(
  track: TrackFn,
  haftMat: THREE.Material,
  steelMat: THREE.Material,
  goldMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Pommel cap & ring at x = -0.22
  const pommelGeo = track(new THREE.CylinderGeometry(0.048, 0.036, 0.10, 6));
  pommelGeo.rotateZ(Math.PI * 0.5);
  const pommel = new THREE.Mesh(pommelGeo, goldMat);
  pommel.position.set(-0.22, 0, 0);
  attachOutline(pommel, track, 0.01);
  g.add(pommel);

  // Iron-banded pole-haft along +X
  const haftGeo = track(new THREE.CylinderGeometry(0.032, 0.036, 1.18, 8));
  haftGeo.rotateZ(Math.PI * 0.5);
  const haft = new THREE.Mesh(haftGeo, haftMat);
  haft.position.set(0.35, 0, 0);
  haft.castShadow = true;
  attachOutline(haft, track, 0.011);
  g.add(haft);

  const bandGeo = track(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 8));
  bandGeo.rotateZ(Math.PI * 0.5);
  for (const bx of [0.16, 0.44, 0.68]) {
    const band = new THREE.Mesh(bandGeo, goldMat);
    band.position.set(bx, 0, 0);
    g.add(band);
  }

  // Heavy chamfered maul head mounted perpendicular to haft at x = 0.84
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.11, -0.09);
  headShape.lineTo(0.11, -0.09);
  headShape.lineTo(0.16, -0.14);
  headShape.lineTo(0.16, 0.14);
  headShape.lineTo(0.11, 0.09);
  headShape.lineTo(-0.11, 0.09);
  headShape.lineTo(-0.15, 0.06);
  headShape.lineTo(-0.15, -0.06);
  headShape.closePath();

  const maulGeo = track(
    new THREE.ExtrudeGeometry(headShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
    })
  );
  maulGeo.translate(0, 0, -0.11);
  maulGeo.computeVertexNormals();
  const maul = new THREE.Mesh(maulGeo, steelMat);
  maul.position.set(0.84, 0.04, 0);
  maul.rotation.z = Math.PI * 0.5;
  maul.castShadow = true;
  attachOutline(maul, track, 0.015);
  g.add(maul);

  // Brass collar framing socket
  const collarGeo = track(new THREE.BoxGeometry(0.18, 0.22, 0.25));
  const collar = new THREE.Mesh(collarGeo, goldMat);
  collar.position.set(0.84, 0.02, 0);
  g.add(collar);

  // 4 striking impact studs on the striking face (pointing +Y in weapon local)
  const studGeo = track(new THREE.ConeGeometry(0.032, 0.075, 4));
  for (const [sx, sz] of [
    [-0.07, -0.07],
    [0.07, -0.07],
    [-0.07, 0.07],
    [0.07, 0.07],
  ]) {
    const stud = new THREE.Mesh(studGeo, goldMat);
    stud.position.set(0.84 + sx, 0.23, sz);
    g.add(stud);
  }

  // Curved back armor-piercing raven-beak spike (-Y side)
  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.84, -0.10, 0),
    new THREE.Vector3(0.79, -0.24, 0),
    new THREE.Vector3(0.69, -0.34, 0),
  ]);
  const beakGeo = track(new THREE.TubeGeometry(beakCurve, 6, 0.032, 5, false));
  const beak = new THREE.Mesh(beakGeo, steelMat);
  beak.castShadow = true;
  attachOutline(beak, track, 0.011);
  g.add(beak);

  // Top spear spike tip extending past x = 0.94
  const tipGeo = track(new THREE.ConeGeometry(0.048, 0.24, 4));
  tipGeo.rotateZ(-Math.PI * 0.5);
  const tip = new THREE.Mesh(tipGeo, steelMat);
  tip.position.set(1.04, 0, 0);
  tip.castShadow = true;
  attachOutline(tip, track, 0.011);
  g.add(tip);

  return g;
}

export interface RecurveBowRig {
  group: THREE.Group;
  updateDraw: (drawRatio: number, showArrow: boolean) => void;
}

/**
 * S-curve double-recurve bow sculpted via CatmullRomCurve3 TubeGeometry in XY plane,
 * grip centered at (0, 0, 0), facing forward along +X.
 * Includes dynamic bowstrings & nocked arrow that visibly draw back along -X.
 */
export function buildRecurveBowAndArrow(
  track: TrackFn,
  limbMat: THREE.Material,
  goldMat: THREE.Material,
  stringMat: THREE.Material,
  arrowGlowMat: THREE.Material
): RecurveBowRig {
  const g = new THREE.Group();

  const pts = [
    new THREE.Vector3(0.04, -0.66, 0),
    new THREE.Vector3(-0.08, -0.56, 0),
    new THREE.Vector3(-0.02, -0.36, 0),
    new THREE.Vector3(0.07, -0.16, 0),
    new THREE.Vector3(0.01, 0, 0),
    new THREE.Vector3(0.07, 0.16, 0),
    new THREE.Vector3(-0.02, 0.36, 0),
    new THREE.Vector3(-0.08, 0.56, 0),
    new THREE.Vector3(0.04, 0.66, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const limbGeo = track(new THREE.TubeGeometry(curve, 24, 0.028, 7, false));
  const limbs = new THREE.Mesh(limbGeo, limbMat);
  limbs.castShadow = true;
  attachOutline(limbs, track, 0.012);
  g.add(limbs);

  // Brass riser handle & horn nock caps
  const riserGeo = track(new THREE.CylinderGeometry(0.038, 0.038, 0.20, 8));
  const riser = new THREE.Mesh(riserGeo, goldMat);
  riser.position.set(0.01, 0, 0);
  g.add(riser);

  const nockGeo = track(new THREE.ConeGeometry(0.030, 0.10, 5));
  const topNock = new THREE.Mesh(nockGeo, goldMat);
  topNock.position.set(0.06, 0.68, 0);
  topNock.rotation.z = -0.6;
  const botNock = new THREE.Mesh(nockGeo, goldMat);
  botNock.position.set(0.06, -0.68, 0);
  botNock.rotation.z = -Math.PI + 0.6;
  g.add(topNock, botNock);

  // Dynamic upper & lower bowstring meshes (unit cylinder scaled between tip & draw center)
  const strGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 1.0, 5));
  const topString = new THREE.Mesh(strGeo, stringMat);
  const botString = new THREE.Mesh(strGeo, stringMat);
  g.add(topString, botString);

  // Nocked glowing 3D arrow group extending along +X from its nock tail
  const arrowGroup = new THREE.Group();
  const shaftGeo = track(new THREE.CylinderGeometry(0.011, 0.011, 0.72, 6));
  shaftGeo.rotateZ(Math.PI * 0.5);
  const shaft = new THREE.Mesh(shaftGeo, limbMat);
  shaft.position.set(0.36, 0, 0);
  arrowGroup.add(shaft);

  const headGeo = track(new THREE.ConeGeometry(0.042, 0.16, 4));
  headGeo.rotateZ(-Math.PI * 0.5);
  const head = new THREE.Mesh(headGeo, arrowGlowMat);
  head.position.set(0.76, 0, 0);
  arrowGroup.add(head);

  const fletchGeo = track(new THREE.BoxGeometry(0.11, 0.055, 0.008));
  for (let i = 0; i < 3; i++) {
    const fl = new THREE.Mesh(fletchGeo, arrowGlowMat);
    fl.position.set(0.08, 0, 0);
    fl.rotation.x = (i * Math.PI * 2) / 3;
    arrowGroup.add(fl);
  }
  g.add(arrowGroup);

  const tipTop = new THREE.Vector3(0.04, 0.65, 0);
  const tipBot = new THREE.Vector3(0.04, -0.65, 0);
  const nockPos = new THREE.Vector3(-0.08, 0, 0);
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);

  const placeSeg = (mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void => {
    mid.addVectors(a, b).multiplyScalar(0.5);
    dir.subVectors(b, a);
    const len = dir.length();
    mesh.position.copy(mid);
    mesh.scale.set(1, Math.max(0.01, len), 1);
    dir.normalize();
    mesh.quaternion.setFromUnitVectors(upAxis, dir);
  };

  const updateDraw = (drawRatio: number, showArrow: boolean): void => {
    const d = Math.max(0, Math.min(1, drawRatio));
    nockPos.set(-0.06 - d * 0.42, 0, 0);
    placeSeg(topString, tipTop, nockPos);
    placeSeg(botString, tipBot, nockPos);
    arrowGroup.visible = showArrow;
    if (showArrow) {
      arrowGroup.position.copy(nockPos);
    }
  };
  updateDraw(0, false);

  return { group: g, updateDraw };
}

/**
 * Angled leather back quiver with brass mouth-ring and 3 feathered arrows.
 */
export function buildBackQuiver(
  track: TrackFn,
  leatherMat: THREE.Material,
  trimMat: THREE.Material,
  fletchMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const tubeGeo = track(new THREE.CylinderGeometry(0.11, 0.08, 0.56, 8));
  const tube = new THREE.Mesh(tubeGeo, leatherMat);
  tube.castShadow = true;
  attachOutline(tube, track, 0.012);
  g.add(tube);

  const mouthGeo = track(new THREE.TorusGeometry(0.11, 0.018, 6, 10));
  mouthGeo.rotateX(Math.PI * 0.5);
  const mouth = new THREE.Mesh(mouthGeo, trimMat);
  mouth.position.y = 0.27;
  g.add(mouth);

  const shaftGeo = track(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 5));
  const fletchGeo = track(new THREE.BoxGeometry(0.055, 0.09, 0.01));
  const offsets: Array<[number, number, number]> = [
    [-0.03, 0.34, 0.02],
    [0.03, 0.37, -0.02],
    [0.0, 0.39, 0.03],
  ];
  for (const [ox, oy, oz] of offsets) {
    const s = new THREE.Mesh(shaftGeo, trimMat);
    s.position.set(ox, oy, oz);
    g.add(s);
    const f = new THREE.Mesh(fletchGeo, fletchMat);
    f.position.set(ox, oy + 0.09, oz);
    f.rotation.y = ox * 10;
    g.add(f);
  }
  return g;
}

/**
 * Sculpted armored boot/sabaton with origin (0, 0, 0) at the ANKLE joint.
 * Sole bottom sits strictly at y = -0.14 * scale so legs ground cleanly on y = 0.
 */
export function buildArmoredBoot(
  track: TrackFn,
  plateMat: THREE.Material,
  soleMat: THREE.Material,
  trimMat: THREE.Material,
  scale = 1
): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  // Flat dark sole resting at y = -0.14 (height 0.045, center y = -0.1175)
  const soleGeo = track(new THREE.BoxGeometry(0.28, 0.045, 0.145));
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.position.set(0.075, -0.1175, 0);
  sole.castShadow = true;
  attachOutline(sole, track, 0.01);
  g.add(sole);

  // Sculpted armored foot vamp extending forward toward +X toe
  const vampShape = new THREE.Shape();
  vampShape.moveTo(-0.07, -0.095);
  vampShape.lineTo(0.21, -0.095);
  vampShape.lineTo(0.18, -0.03);
  vampShape.lineTo(0.05, 0.02);
  vampShape.lineTo(-0.06, 0.02);
  vampShape.closePath();

  const vampGeo = track(
    new THREE.ExtrudeGeometry(vampShape, {
      depth: 0.125,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.010,
      bevelSegments: 2,
    })
  );
  vampGeo.translate(0, 0, -0.0625);
  vampGeo.computeVertexNormals();
  const vamp = new THREE.Mesh(vampGeo, plateMat);
  vamp.castShadow = true;
  attachOutline(vamp, track, 0.011);
  g.add(vamp);

  // Flared ankle cuff guard ring
  const cuffGeo = track(new THREE.CylinderGeometry(0.088, 0.072, 0.065, 8));
  const cuff = new THREE.Mesh(cuffGeo, trimMat);
  cuff.position.set(0, 0.01, 0);
  attachOutline(cuff, track, 0.009);
  g.add(cuff);

  return g;
}

/**
 * Curved spherical-shell shoulder pauldron/spaulder with overlapping lower trim lame band.
 * Hugs naturally over the shoulder ball joint (never sticks out like a floating cone!).
 */
export function buildCurvedPauldron(
  track: TrackFn,
  plateMat: THREE.Material,
  trimMat: THREE.Material,
  radius = 0.165
): THREE.Group {
  const g = new THREE.Group();
  const domeGeo = track(
    new THREE.SphereGeometry(radius, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48)
  );
  const dome = new THREE.Mesh(domeGeo, plateMat);
  dome.castShadow = true;
  attachOutline(dome, track, 0.012);
  g.add(dome);

  const lameGeo = track(new THREE.TorusGeometry(radius * 0.98, 0.022, 6, 12));
  lameGeo.rotateX(Math.PI * 0.5);
  const lame = new THREE.Mesh(lameGeo, trimMat);
  lame.position.y = 0.012;
  attachOutline(lame, track, 0.009);
  g.add(lame);

  return g;
}
