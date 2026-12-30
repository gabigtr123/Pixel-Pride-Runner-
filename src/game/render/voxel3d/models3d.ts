import type {
  BossKind,
  CharacterId,
  CustomCharacterConfig,
  HazardKind,
  PetId,
  PickupKind,
} from '../../types';
import { parseHexRgb, type RGB } from './math3d';
import type { VoxelBatchWriter } from './webgl3dRenderer';

export interface Hero3DAnim {
  px: number;
  py: number;
  pz: number;
  scaleX: number;
  scaleY: number;
  rotZ: number;
  runCycleDist: number;
  onGround: boolean;
  isDucking: boolean;
  elapsed: number;
  whiteFlash: boolean;
  emissiveBoost: number;
  glossBoost: number;
  isGhost?: boolean;
}

const WHITE_RGB: RGB = { r: 1, g: 1, b: 1 };
const DARK_EYE: RGB = parseHexRgb('#121426');

function colOrFlash(c: RGB, whiteFlash: boolean): RGB {
  return whiteFlash ? WHITE_RGB : c;
}

function getPalRgb(palette: Record<string, string>, key: string, fallbackHex: string): RGB {
  return parseHexRgb(palette[key] ?? fallbackHex);
}

/**
 * Helper to emit a 3D box/pyramid/prism in hero-local coordinates (lx, ly, lz) rotated cleanly
 * around the hero's center pivot (px, pivotY, pz) by `rotZ` and scaled by `(scaleX, scaleY)`.
 */
function emitPart(
  batch: VoxelBatchWriter,
  kind: 'box' | 'pyramid' | 'prism',
  px: number,
  pivotY: number,
  pz: number,
  scaleX: number,
  scaleY: number,
  cosZ: number,
  sinZ: number,
  rotZ: number,
  lx: number,
  ly: number,
  lz: number,
  sx: number,
  sy: number,
  sz: number,
  col: RGB,
  emissive: number,
  gloss: number,
  localRotY = 0,
  localRotZ = 0,
  localRotX = 0,
): void {
  const slx = lx * scaleX;
  const sly = ly * scaleY;
  const wx = px + slx * cosZ - sly * sinZ;
  const wy = pivotY + slx * sinZ + sly * cosZ;
  const wz = pz + lz;
  const totalRotZ = rotZ + localRotZ;
  if (kind === 'pyramid') {
    batch.addPyramid(wx, wy, wz, sx * scaleX, sy * scaleY, sz, col.r, col.g, col.b, emissive, gloss, localRotY, totalRotZ, localRotX);
  } else if (kind === 'prism') {
    batch.addPrism(wx, wy, wz, sx * scaleX, sy * scaleY, sz, col.r, col.g, col.b, emissive, gloss, localRotY, totalRotZ, localRotX);
  } else {
    batch.addBox(wx, wy, wz, sx * scaleX, sy * scaleY, sz, col.r, col.g, col.b, emissive, gloss, localRotY, totalRotZ, localRotX);
  }
}

/**
 * Emits a genuine, articulated 3D voxel figurine for any playable Hero (Stride, Lily, Knight,
 * Ninja, Astro, Volt, Golem, or live Custom Hero) or Holographic Ghost Runner — ZERO 2D sprite copying!
 * Features articulated swinging arms & legs, sculpted 3D head/hair/visor/helmet, and hero-specific 3D gear.
 */
export function emitHero3DModel(
  batch: VoxelBatchWriter,
  characterId: CharacterId,
  palette: Record<string, string>,
  customCharacter: CustomCharacterConfig | undefined,
  anim: Hero3DAnim,
): void {
  const {
    px,
    py,
    pz,
    scaleX,
    scaleY,
    rotZ,
    runCycleDist,
    onGround,
    isDucking,
    elapsed,
    whiteFlash,
    emissiveBoost,
    glossBoost,
    isGhost = false,
  } = anim;

  const hair = colOrFlash(getPalRgb(palette, 'H', '#304488'), whiteFlash);
  const hairHi = colOrFlash(getPalRgb(palette, 'h', '#5878D0'), whiteFlash);
  const visor = colOrFlash(getPalRgb(palette, 'V', palette.E ?? '#FFE066'), whiteFlash);
  const skin = colOrFlash(getPalRgb(palette, 'S', '#FFCC98'), whiteFlash);
  const scarf = colOrFlash(getPalRgb(palette, 'R', '#E83B48'), whiteFlash);
  const tunic = colOrFlash(getPalRgb(palette, 'T', '#F4F2E8'), whiteFlash);
  const trim = colOrFlash(getPalRgb(palette, 't', '#B8C2DC'), whiteFlash);
  const pants = colOrFlash(getPalRgb(palette, 'B', '#283668'), whiteFlash);
  const boots = colOrFlash(getPalRgb(palette, 'O', '#F09028'), whiteFlash);

  const baseEm = whiteFlash ? 0.92 : isGhost ? 0.72 : emissiveBoost;
  const visorEm = whiteFlash ? 0.95 : isGhost ? 0.92 : Math.max(0.58, emissiveBoost + 0.45);
  const baseGloss = Math.min(0.95, (characterId === 'knight' || characterId === 'astro' ? 0.62 : 0.28) + glossBoost);
  const isGolem = characterId === 'golem';
  const isFemale = characterId === 'lily' || (characterId === 'custom' && customCharacter?.gender === 'female');

  // Dynamic stride kinematics
  const stridePhase = runCycleDist * 0.145;
  const runSwing = onGround && !isDucking ? Math.sin(stridePhase) * 0.78 : 0;
  const runBob = onGround && !isDucking ? Math.abs(Math.sin(stridePhase)) * 1.25 : 0;
  const duckDrop = isDucking ? -5.8 : 0;

  const legLRot = isDucking ? 0.85 : !onGround ? 0.52 : runSwing;
  const legRRot = isDucking ? -0.55 : !onGround ? -0.45 : -runSwing;
  const armLRot = isDucking ? -0.75 : !onGround ? 0.62 : -runSwing * 0.85;
  const armRRot = isDucking ? -0.55 : !onGround ? -0.42 : runSwing * 0.85;

  const bodyLean = isDucking ? -0.28 : onGround ? -0.08 : 0;
  const effRotZ = rotZ + bodyLean;
  const cosZ = Math.cos(effRotZ);
  const sinZ = Math.sin(effRotZ);
  const pivotY = py + (isDucking ? 8.2 : 11.9) * scaleY;

  const p = (
    kind: 'box' | 'pyramid' | 'prism',
    lx: number,
    ly: number,
    lz: number,
    sx: number,
    sy: number,
    sz: number,
    col: RGB,
    em = baseEm,
    gl = baseGloss,
    ry = 0,
    rz = 0,
    rx = 0,
  ) => emitPart(batch, kind, px, pivotY, pz, scaleX, scaleY, cosZ, sinZ, effRotZ, lx, ly, lz, sx, sy, sz, col, em, gl, ry, rz, rx);

  // ---- 1. Articulated 3D Left & Right Legs + Chunky Boots (z = ±2.3) ----
  const hipY = (isDucking ? -2.2 : -3.4) + runBob * 0.35;
  const legLen = isDucking ? 4.4 : 6.4;
  const emitLeg = (sideZ: number, ang: number) => {
    const dx = Math.sin(ang) * (legLen * 0.48);
    const dy = -Math.cos(ang) * (legLen * 0.48);
    const legW = isGolem ? 4.0 : 3.2;
    p('box', dx, hipY + dy, sideZ, legW, legLen, legW, pants, baseEm, baseGloss * 0.8, 0, ang);
    const footX = Math.sin(ang) * legLen + 1.0 * Math.cos(ang);
    const footY = hipY - Math.cos(ang) * legLen - 0.8;
    p('box', footX, footY, sideZ, isGolem ? 5.6 : 5.0, 2.7, legW + 0.4, boots, baseEm, Math.min(0.95, baseGloss + 0.18), 0, ang * 0.6);
  };
  emitLeg(-2.3, legLRot);
  emitLeg(2.3, legRRot);

  // ---- 2. Sculpted 3D Torso, Belt & Neck Scarf Collar ----
  const torsoY = 1.0 + runBob + duckDrop * 0.35;
  const torsoW = isGolem ? 9.4 : 7.6;
  const torsoH = isDucking ? 6.4 : 7.8;
  const torsoD = isGolem ? 9.6 : 7.8;
  p('box', 0, torsoY, 0, torsoW, torsoH, torsoD, tunic, baseEm, baseGloss);
  // Belt / waist trim
  p('box', 0, torsoY - torsoH * 0.36, 0, torsoW + 0.5, 1.8, torsoD + 0.5, trim, baseEm, baseGloss + 0.1);
  // Chest emblem / core
  if (isGolem) {
    const coreCol = colOrFlash(getPalRgb(palette, 'G', '#FFE878'), whiteFlash);
    p('box', torsoW * 0.46, torsoY + 0.6, 0, 1.4, 3.4, 3.4, coreCol, visorEm, 0.9);
  } else {
    p('box', torsoW * 0.48, torsoY + 0.8, 0, 1.0, 2.6, 3.0, scarf, baseEm + 0.08, baseGloss + 0.15);
  }
  // 3D Neck Scarf / Collar ring
  p('box', 0, torsoY + torsoH * 0.52, 0, torsoW + 1.1, 2.2, torsoD + 1.1, scarf, baseEm + 0.06, baseGloss);
  // Cute trailing 3D scarf tail if no separate Verlet cape covers it
  p('box', -torsoW * 0.62, torsoY + torsoH * 0.42 + Math.sin(elapsed * 14) * 0.6, 0, 3.6, 2.0, 4.4, scarf, baseEm + 0.06, baseGloss, 0, Math.sin(elapsed * 12) * 0.18);

  // ---- 3. Articulated 3D Left & Right Arms + Hands (z = ±5.0) ----
  const shY = torsoY + torsoH * 0.32;
  const armZ = isGolem ? 6.2 : 5.0;
  const armLen = isGolem ? 7.2 : 6.0;
  const armW = isGolem ? 3.8 : 2.8;
  const emitArm = (sideZ: number, ang: number) => {
    const dx = Math.sin(ang) * (armLen * 0.45);
    const dy = -Math.cos(ang) * (armLen * 0.45);
    // Armored pauldrons for Knight / Golem / Volt
    if (characterId === 'knight' || isGolem || characterId === 'volt') {
      p('box', 0, shY + 0.8, sideZ, armW + 1.4, 2.8, armW + 1.2, characterId === 'volt' ? scarf : hairHi, baseEm + (characterId === 'volt' ? 0.35 : 0), baseGloss + 0.2);
    }
    p('box', dx, shY + dy, sideZ, armW, armLen, armW, tunic, baseEm, baseGloss, 0, ang);
    const handX = Math.sin(ang) * armLen;
    const handY = shY - Math.cos(ang) * armLen;
    p('box', handX, handY, sideZ, armW + 0.3, 2.4, armW + 0.3, characterId === 'knight' || characterId === 'astro' ? boots : skin, baseEm, baseGloss, 0, ang);
  };
  emitArm(-armZ, armLRot);
  emitArm(armZ, armRRot);

  // ---- 4. Sculpted 3D Head, Face, Eyes/Visor & Signature Hero Gear ----
  const headY = torsoY + torsoH * 0.5 + 4.8;
  const headW = isGolem ? 9.8 : 8.8;
  const headH = isGolem ? 8.6 : 8.2;
  const headD = isGolem ? 9.8 : 8.6;

  // Main head cube
  const headBaseCol =
    characterId === 'knight' || characterId === 'astro' || characterId === 'ninja' || isGolem
      ? hair
      : skin;
  p('box', 0.2, headY, 0, headW, headH, headD, headBaseCol, baseEm, baseGloss);

  // Front-facing 3D Visor / Eyes (wraps slightly onto +Z so readable from both Diorama & Chase!)
  if (characterId === 'astro' || characterId === 'knight' || characterId === 'volt' || characterId === 'stride') {
    // Sleek glowing 3D sports/space/knight visor band wrapping front (+X) & front-side corners!
    p('box', headW * 0.46, headY + 0.5, 0, 1.6, characterId === 'astro' ? 4.2 : 2.6, headD * 0.88, visor, visorEm, 0.94);
  } else if (characterId === 'ninja') {
    // Ninja face band + twin glowing fierce eyes
    p('box', headW * 0.46, headY + 0.5, 0, 1.4, 2.4, headD * 0.78, skin, baseEm, 0.2);
    p('box', headW * 0.52, headY + 0.6, -2.0, 1.0, 1.3, 1.8, visor, visorEm, 0.95);
    p('box', headW * 0.52, headY + 0.6, 2.0, 1.0, 1.3, 1.8, visor, visorEm, 0.95);
  } else if (isGolem) {
    // Glowing amber recessed golem eyes
    p('box', headW * 0.50, headY + 0.4, -2.2, 1.2, 1.8, 2.0, visor, visorEm, 0.95);
    p('box', headW * 0.50, headY + 0.4, 2.2, 1.2, 1.8, 2.0, visor, visorEm, 0.95);
  } else {
    // Expressive 3D pixel eyes on Lily / Custom Hero
    const eyeCol = colOrFlash(DARK_EYE, whiteFlash);
    p('box', headW * 0.50, headY + 0.4, -2.0, 1.0, 2.0, 1.6, eyeCol, baseEm, 0.6);
    p('box', headW * 0.50, headY + 0.4, 2.0, 1.0, 2.0, 1.6, eyeCol, baseEm, 0.6);
    p('box', headW * 0.53, headY + 0.9, 2.1, 0.6, 0.7, 0.7, WHITE_RGB, 0.7, 0.9);
    p('box', headW * 0.53, headY + 0.9, -1.9, 0.6, 0.7, 0.7, WHITE_RGB, 0.7, 0.9);
  }

  // Hero-specific 3D hair, crests, plumes, jetpacks, and weapons!
  if (characterId === 'knight') {
    // Steel helmet ridge + tall royal cobalt 3D plume!
    p('box', -0.2, headY + headH * 0.52, 0, headW * 0.95, 2.0, 2.4, hairHi, baseEm, 0.85);
    p('box', -2.8, headY + headH * 0.68, 0, 5.4, 3.0, 2.2, scarf, baseEm + 0.1, 0.5, 0, -0.25);
  } else if (characterId === 'ninja') {
    // Headband + fluttering tails + diagonal 3D katana strapped across back!
    p('box', 0, headY + 2.2, 0, headW + 0.7, 1.6, headD + 0.7, scarf, baseEm + 0.25, 0.5);
    p('box', -headW * 0.72, headY + 1.8 + Math.sin(elapsed * 16) * 0.7, -1.4, 4.6, 1.3, 1.4, scarf, baseEm + 0.3, 0.5, 0, -0.3);
    p('box', -torsoW * 0.58, torsoY + 1.5, 0, 1.6, 13.5, 1.8, hairHi, baseEm, 0.85, 0, -0.58);
    p('box', -torsoW * 0.58 + 3.2, torsoY + 7.2, 0, 3.0, 1.4, 2.8, scarf, baseEm + 0.2, 0.8, 0, -0.58);
  } else if (characterId === 'astro') {
    // Space helmet top sheen + antenna + twin 3D thruster pack cylinders on back!
    p('prism', -0.4, headY + headH * 0.62, 0, 1.2, 3.6, 1.2, hairHi, baseEm, 0.85);
    p('box', -0.4, headY + headH * 0.86, 0, 2.2, 2.2, 2.2, visor, visorEm, 0.95);
    p('prism', -torsoW * 0.62, torsoY + 0.6, -2.2, 3.4, 6.8, 3.4, hairHi, baseEm, 0.82);
    p('prism', -torsoW * 0.62, torsoY + 0.6, 2.2, 3.4, 6.8, 3.4, hairHi, baseEm, 0.82);
    p('pyramid', -torsoW * 0.62, torsoY - 4.0, -2.2, 2.8, 3.4, 2.8, scarf, 0.85, 0.8, 0, Math.PI);
    p('pyramid', -torsoW * 0.62, torsoY - 4.0, 2.2, 2.8, 3.4, 2.8, scarf, 0.85, 0.8, 0, Math.PI);
  } else if (characterId === 'volt') {
    // Electric lightning bolt crest atop helmet!
    p('box', 0, headY + headH * 0.50, 0, headW + 0.5, 2.2, headD + 0.5, hair, baseEm, 0.6);
    p('pyramid', 1.2, headY + headH * 0.82, 0, 3.4, 5.2, 2.4, visor, visorEm, 0.95, 0, -0.35);
    p('pyramid', -2.0, headY + headH * 0.72, 0, 2.8, 4.0, 2.2, scarf, visorEm, 0.95, 0, -0.45);
  } else if (isGolem) {
    // Carved granite brow ridge & crystalline shoulder spikes
    p('box', 1.0, headY + headH * 0.42, 0, headW + 1.0, 2.6, headD + 0.6, hairHi, baseEm, 0.32);
    p('pyramid', -1.0, headY + headH * 0.74, 0, 4.2, 3.8, 4.2, visor, visorEm, 0.85);
  } else {
    // Stride / Lily / Custom: sculpted 3D hair cap + bangs + highlight spikes / ponytail!
    p('box', -0.4, headY + headH * 0.44, 0, headW + 0.8, 3.0, headD + 0.8, hair, baseEm, baseGloss);
    p('box', -headW * 0.44, headY + 0.6, 0, 2.4, headH * 0.82, headD + 0.6, hair, baseEm, baseGloss);
    p('box', -0.8, headY + headH * 0.66, 0, headW * 0.72, 2.0, headD * 0.74, hairHi, baseEm, baseGloss + 0.1);
    if (isFemale) {
      // Bouncing 3D ponytail + emerald ribbon + white lily blossom!
      const ponyBob = Math.sin(stridePhase) * 0.25;
      p('box', -headW * 0.68, headY + 0.2, 0, 4.4, 4.4, 4.2, hair, baseEm, baseGloss, 0, -0.25 + ponyBob);
      p('box', -headW * 0.88, headY - 2.4, 0, 3.4, 4.2, 3.4, hairHi, baseEm, baseGloss, 0, -0.35 + ponyBob);
      const leafCol = colOrFlash(getPalRgb(palette, 'L', '#48C868'), whiteFlash);
      const flowerCol = colOrFlash(getPalRgb(palette, 'F', '#FFFDF5'), whiteFlash);
      p('box', -headW * 0.48, headY + 2.4, 0, 2.2, 2.2, 5.2, leafCol, baseEm, 0.4);
      p('box', -1.0, headY + 3.6, headD * 0.52, 2.8, 2.8, 1.4, flowerCol, baseEm + 0.12, 0.5);
    } else {
      // Windswept hero hair spikes on top/back
      p('pyramid', -2.6, headY + headH * 0.76, 0, 4.2, 3.8, 4.6, hair, baseEm, baseGloss, 0, 0.45);
      p('pyramid', 1.4, headY + headH * 0.76, 0, 3.6, 3.2, 4.2, hairHi, baseEm, baseGloss, 0, -0.3);
    }
  }
}

/**
 * Emits a genuine articulated 3D Hopper (squashing/bouncing 3D Slime-Frog / Mech-Hopper)
 * or 3D Swooper (aerodynamic 3D Bat-Drone with real flapping articulated 3D wings!).
 */
export function emitEnemy3DModel(
  batch: VoxelBatchWriter,
  kind: Exclude<HazardKind, 'spike' | 'flame'>,
  cx: number,
  baseY: number,
  elapsed: number,
  id: number,
  opts: {
    crouch: boolean;
    stomped: boolean;
    koSpin: number;
    whiteFlash: boolean;
    neonTheme: boolean;
    christmasTheme: boolean;
    plasticTheme: boolean;
  },
): void {
  const { crouch, stomped, koSpin, whiteFlash, neonTheme, christmasTheme, plasticTheme } = opts;
  const em = whiteFlash ? 0.92 : neonTheme ? 0.35 : 0;
  const gloss = plasticTheme ? 0.88 : neonTheme ? 0.72 : 0.42;

  if (kind === 'hopper') {
    const bodyCol = colOrFlash(
      neonTheme
        ? parseHexRgb('#00E8FF')
        : christmasTheme
          ? parseHexRgb('#E43448')
          : plasticTheme
            ? parseHexRgb('#24C448')
            : parseHexRgb('#48C858'),
      whiteFlash,
    );
    const bellyCol = colOrFlash(
      neonTheme
        ? parseHexRgb('#161438')
        : christmasTheme
          ? parseHexRgb('#FFF8EE')
          : parseHexRgb('#98F288'),
      whiteFlash,
    );
    const eyeCol = colOrFlash(neonTheme ? parseHexRgb('#FF2E97') : parseHexRgb('#FFE848'), whiteFlash);

    const sx = crouch ? 1.18 : 1.0;
    const sy = crouch ? 0.78 : 1.0;
    const pivotY = baseY + 7.5 * sy;
    const rotZ = stomped ? koSpin + Math.PI : 0;
    const cosZ = Math.cos(rotZ);
    const sinZ = Math.sin(rotZ);

    const hp = (
      shape: 'box' | 'pyramid' | 'prism',
      lx: number,
      ly: number,
      lz: number,
      w: number,
      h: number,
      d: number,
      c: RGB,
      e = em,
      g = gloss,
    ) => emitPart(batch, shape, cx, pivotY, 0, sx, sy, cosZ, sinZ, rotZ, lx, ly, lz, w, h, d, c, e, g);

    // Stubby bouncing 3D frog feet (z = ±4.6)
    hp('box', -1.8, -5.8, -4.6, 5.2, 2.8, 3.4, bellyCol);
    hp('box', -1.8, -5.8, 4.6, 5.2, 2.8, 3.4, bellyCol);
    // Chunky stepped 3D dome body
    hp('box', 0, -1.2, 0, 14.5, 8.0, 12.2, bodyCol);
    hp('box', 0.4, 3.8, 0, 11.2, 4.4, 9.8, bodyCol);
    // Light belly stripe
    hp('box', -2.0, -3.2, 0, 12.4, 2.8, 12.6, bellyCol);
    // Bulging 3D eyes facing -X toward the approaching runner!
    hp('box', -6.8, 1.8, -3.2, 2.6, 3.2, 3.2, WHITE_RGB, whiteFlash ? 0.95 : 0.2, 0.8);
    hp('box', -6.8, 1.8, 3.2, 2.6, 3.2, 3.2, WHITE_RGB, whiteFlash ? 0.95 : 0.2, 0.8);
    hp('box', -7.8, 1.8, -3.2, 1.2, 1.8, 1.8, neonTheme ? eyeCol : DARK_EYE, neonTheme ? 0.92 : 0.1, 0.9);
    hp('box', -7.8, 1.8, 3.2, 1.2, 1.8, 1.8, neonTheme ? eyeCol : DARK_EYE, neonTheme ? 0.92 : 0.1, 0.9);
    // Top crest: Santa hat in Xmas, LEGO stud in Plastic, glowing fin/sprout in Classic/Neon
    if (christmasTheme) {
      hp('pyramid', 0.5, 8.6, 0, 7.6, 6.4, 7.6, parseHexRgb('#E82838'));
      hp('box', 2.4, 11.2, 0, 2.6, 2.6, 2.6, WHITE_RGB, 0.25, 0.5);
    } else if (plasticTheme) {
      hp('prism', 0, 6.8, 0, 4.6, 1.8, 4.6, bodyCol, 0, 0.94);
    } else {
      hp('pyramid', 1.2, 7.4, 0, 3.6, 4.0, 3.6, eyeCol, neonTheme ? 0.88 : 0.25, 0.8);
    }
  } else {
    // 3D Swooper: aerodynamic winged 3D bat-drone with REAL flapping articulated 3D wings!
    const bodyCol = colOrFlash(
      neonTheme
        ? parseHexRgb('#B838FF')
        : christmasTheme
          ? parseHexRgb('#D82838')
          : plasticTheme
            ? parseHexRgb('#1E6CE0')
            : parseHexRgb('#6C34A8'),
      whiteFlash,
    );
    const wingCol = colOrFlash(
      neonTheme
        ? parseHexRgb('#FF2E97')
        : christmasTheme
          ? parseHexRgb('#34B858')
          : plasticTheme
            ? parseHexRgb('#F8C818')
            : parseHexRgb('#9C54E8'),
      whiteFlash,
    );
    const eyeCol = colOrFlash(neonTheme ? parseHexRgb('#00F5FF') : parseHexRgb('#FFE848'), whiteFlash);

    const flap = Math.sin(elapsed * 15 + id * 1.7) * 0.62;
    const pivotY = baseY + 6.5;
    const rotZ = stomped ? koSpin + Math.PI : Math.sin(elapsed * 8 + id) * 0.1;
    const cosZ = Math.cos(rotZ);
    const sinZ = Math.sin(rotZ);

    const sp = (
      shape: 'box' | 'pyramid' | 'prism',
      lx: number,
      ly: number,
      lz: number,
      w: number,
      h: number,
      d: number,
      c: RGB,
      e = em,
      g = gloss,
      rx = 0,
    ) => emitPart(batch, shape, cx, pivotY, 0, 1, 1, cosZ, sinZ, rotZ, lx, ly, lz, w, h, d, c, e, g, 0, 0, rx);

    // Aerodynamic fuselage body
    sp('box', 0, 0, 0, 12.0, 6.2, 7.4, bodyCol);
    // Pointed bat ears
    sp('pyramid', -2.6, 4.4, -2.4, 2.8, 3.4, 2.8, wingCol);
    sp('pyramid', -2.6, 4.4, 2.4, 2.8, 3.4, 2.8, wingCol);
    // Glowing fierce eyes facing -X
    sp('box', -6.0, 0.8, -2.0, 1.4, 2.0, 2.0, eyeCol, 0.92, 0.95);
    sp('box', -6.0, 0.8, 2.0, 1.4, 2.0, 2.0, eyeCol, 0.92, 0.95);
    // Articulated flapping Left & Right 3D Wings extending along ±Z!
    const wingY = Math.sin(flap) * 3.4;
    sp('box', 1.2, 1.0 + wingY, -7.8, 7.8, 1.6, 9.5, wingCol, em + 0.12, gloss, flap);
    sp('box', 1.2, 1.0 + wingY, 7.8, 7.8, 1.6, 9.5, wingCol, em + 0.12, gloss, -flap);
    // Outer wingtips
    sp('box', 2.4, 1.0 + wingY * 1.6, -13.6, 5.4, 1.2, 5.2, bodyCol, em, gloss, flap * 1.25);
    sp('box', 2.4, 1.0 + wingY * 1.6, 13.6, 5.4, 1.2, 5.2, bodyCol, em, gloss, -flap * 1.25);
  }
}

/**
 * Emits a towering, handcrafted articulated 3D Voxel Boss for ALL 8 Bosses!
 */
export function emitBoss3DModel(
  batch: VoxelBatchWriter,
  kind: BossKind,
  bx: number,
  by: number,
  width: number,
  height: number,
  elapsed: number,
  opts: {
    whiteFlash: boolean;
    enraged: boolean;
    omegaPhase: number;
  },
): void {
  const { whiteFlash, enraged, omegaPhase } = opts;
  const flashEm = whiteFlash ? 0.94 : enraged ? 0.24 : 0.08;
  const c = (hex: string): RGB => (whiteFlash ? WHITE_RGB : parseHexRgb(hex));
  const bob = Math.sin(elapsed * 3.2) * 1.8;

  if (kind === 'beetle') {
    // Iron Beetle: armored 3D scarab dome + metallic horn + glowing red visor + 6 scuttling 3D legs!
    const armor = c('#4A5A78');
    const armorHi = c('#8CA2C8');
    const horn = c('#F2C248');
    const eye = c('#FF3248');
    batch.addBox(bx, by + 13, 0, 34, 16, 24, armor.r, armor.g, armor.b, flashEm, 0.72);
    batch.addBox(bx + 2, by + 22, 0, 26, 7, 20, armorHi.r, armorHi.g, armorHi.b, flashEm, 0.82);
    batch.addBox(bx - 16, by + 11, 0, 8, 11, 18, armor.r * 0.85, armor.g * 0.85, armor.b * 0.85, flashEm, 0.65);
    // Glowing crimson visor
    batch.addBox(bx - 20.5, by + 12, 0, 2.2, 4.2, 14, eye.r, eye.g, eye.b, 0.95, 0.92);
    // Curved golden rhinoceros horn facing -X!
    batch.addPyramid(bx - 24, by + 18, 0, 6.5, 13, 6.5, horn.r, horn.g, horn.b, 0.28, 0.9, 0, 0.68);
    // 6 scuttling 3D legs
    for (let l = -1; l <= 1; l++) {
      const step = Math.sin(elapsed * 12 + l * 2.1) * 2.2;
      batch.addBox(bx + l * 10, by + 4 + Math.max(0, step), -13.5, 4.2, 8.5, 3.6, armorHi.r, armorHi.g, armorHi.b, flashEm, 0.6);
      batch.addBox(bx + l * 10, by + 4 + Math.max(0, -step), 13.5, 4.2, 8.5, 3.6, armorHi.r, armorHi.g, armorHi.b, flashEm, 0.6);
    }
  } else if (kind === 'golem') {
    // Sand Golem: towering stacked sandstone monolith + glowing turquoise rune core + giant swinging boulder fists!
    const stone = c('#D6A258');
    const stoneDk = c('#9E6A32');
    const rune = c('#38F4E8');
    batch.addBox(bx, by + 15, 0, 26, 22, 22, stone.r, stone.g, stone.b, flashEm, 0.22);
    batch.addBox(bx, by + 29, 0, 18, 11, 18, stoneDk.r, stoneDk.g, stoneDk.b, flashEm, 0.24);
    batch.addBox(bx - 13.5, by + 16, 0, 2.2, 8.5, 8.5, rune.r, rune.g, rune.b, 0.95, 0.9);
    // Glowing eyes
    batch.addBox(bx - 9.4, by + 30, -4.2, 1.8, 3.2, 3.4, rune.r, rune.g, rune.b, 0.96, 0.92);
    batch.addBox(bx - 9.4, by + 30, 4.2, 1.8, 3.2, 3.4, rune.r, rune.g, rune.b, 0.96, 0.92);
    // Massive swinging 3D boulder fists
    const swing = Math.sin(elapsed * 4.5) * 4.5;
    batch.addBox(bx - 8, by + 13 + swing, -16, 12, 12, 10, stoneDk.r, stoneDk.g, stoneDk.b, flashEm, 0.25);
    batch.addBox(bx - 8, by + 13 - swing, 16, 12, 12, 10, stoneDk.r, stoneDk.g, stoneDk.b, flashEm, 0.25);
  } else if (kind === 'drone') {
    // Neon Drone: hovering 3D octagonal cyberpunk core + glowing magenta eye + twin thruster pods!
    const hull = c('#1C1442');
    const cyan = c('#00F5FF');
    const pink = c('#FF2E97');
    batch.addPrism(bx, by + 18 + bob, 0, 28, 16, 28, hull.r, hull.g, hull.b, flashEm, 0.78);
    batch.addPrism(bx, by + 18 + bob, 0, 31, 3.2, 31, cyan.r, cyan.g, cyan.b, 0.92, 0.92);
    batch.addBox(bx - 14.5, by + 18 + bob, 0, 3.0, 8.5, 11, pink.r, pink.g, pink.b, 0.96, 0.95);
    // Orbiting side thruster pods
    batch.addBox(bx + 2, by + 19 + bob * 1.4, -18, 11, 8, 6, hull.r, hull.g, hull.b, flashEm, 0.72);
    batch.addBox(bx + 2, by + 19 + bob * 1.4, 18, 11, 8, 6, hull.r, hull.g, hull.b, flashEm, 0.72);
    batch.addPyramid(bx + 2, by + 11 + bob * 1.4, -18, 5, 7, 5, cyan.r, cyan.g, cyan.b, 0.94, 0.9, 0, Math.PI);
    batch.addPyramid(bx + 2, by + 11 + bob * 1.4, 18, 5, 7, 5, cyan.r, cyan.g, cyan.b, 0.94, 0.9, 0, Math.PI);
  } else if (kind === 'wyrm') {
    // Crystal Wyrm: 5-segment undulating 3D crystal serpent with horns & glowing dorsal spikes!
    const body = c('#48D8FF');
    const spine = c('#D478FF');
    const eye = c('#FFE848');
    // Head
    const hy = by + 16 + Math.sin(elapsed * 4.2) * 3.5;
    batch.addBox(bx - 10, hy, 0, 16, 13, 14, body.r, body.g, body.b, Math.max(0.32, flashEm), 0.92);
    batch.addBox(bx - 18.5, hy + 1.5, -4, 2.0, 3.2, 3.2, eye.r, eye.g, eye.b, 0.96, 0.95);
    batch.addBox(bx - 18.5, hy + 1.5, 4, 2.0, 3.2, 3.2, eye.r, eye.g, eye.b, 0.96, 0.95);
    batch.addPyramid(bx - 6, hy + 10, -4.5, 4.2, 8.5, 4.2, spine.r, spine.g, spine.b, 0.65, 0.95, 0, -0.35);
    batch.addPyramid(bx - 6, hy + 10, 4.5, 4.2, 8.5, 4.2, spine.r, spine.g, spine.b, 0.65, 0.95, 0, -0.35);
    // 4 sinusoidal waving 3D crystal body segments
    for (let s = 1; s <= 4; s++) {
      const sy = by + 15 + Math.sin(elapsed * 4.2 - s * 0.9) * 5.2;
      const sz = 12 - s * 1.6;
      const sx = bx - 8 + s * 11;
      batch.addBox(sx, sy, Math.cos(elapsed * 3.2 - s) * 2.4, 10, sz, sz, body.r, body.g, body.b, Math.max(0.28, flashEm), 0.92);
      batch.addPyramid(sx, sy + sz * 0.65, 0, 4.5, 6.5, 4.5, spine.r, spine.g, spine.b, 0.62, 0.95);
    }
  } else if (kind === 'krampus') {
    // Frost Krampus: hulking horned 3D winter demon with curved ram horns, frosted shoulders & ice claws!
    const fur = c('#34385C');
    const coat = c('#B82438');
    const frost = c('#88EEFF');
    const horn = c('#E8E4D8');
    batch.addBox(bx, by + 16 + bob, 0, 24, 22, 20, coat.r, coat.g, coat.b, flashEm, 0.35);
    batch.addBox(bx, by + 30 + bob, 0, 17, 13, 16, fur.r, fur.g, fur.b, flashEm, 0.3);
    // Glowing frost eyes
    batch.addBox(bx - 9, by + 31 + bob, -3.8, 2.0, 3.0, 3.2, frost.r, frost.g, frost.b, 0.96, 0.95);
    batch.addBox(bx - 9, by + 31 + bob, 3.8, 2.0, 3.0, 3.2, frost.r, frost.g, frost.b, 0.96, 0.95);
    // Massive curved 3D ram horns
    batch.addPyramid(bx - 2, by + 40 + bob, -7.5, 5.2, 11, 5.2, horn.r, horn.g, horn.b, 0.12, 0.5, 0, 0.25, -0.45);
    batch.addPyramid(bx - 2, by + 40 + bob, 7.5, 5.2, 11, 5.2, horn.r, horn.g, horn.b, 0.12, 0.5, 0, 0.25, 0.45);
    // Icy pauldrons & claws
    batch.addBox(bx, by + 24 + bob, -13, 10, 8, 7, frost.r, frost.g, frost.b, 0.42, 0.92);
    batch.addBox(bx, by + 24 + bob, 13, 10, 8, 7, frost.r, frost.g, frost.b, 0.42, 0.92);
  } else if (kind === 'kraken') {
    // Abyss Kraken: bulbous 3D deep-sea cephalopod mantle + glowing spots + 4 waving 3D tentacles!
    const mantle = c('#1C7898');
    const glow = c('#48F8D8');
    const eye = c('#FFE048');
    batch.addBox(bx, by + 24 + bob, 0, 24, 18, 22, mantle.r, mantle.g, mantle.b, flashEm, 0.65);
    batch.addPyramid(bx + 3, by + 37 + bob, 0, 20, 12, 18, mantle.r * 1.1, mantle.g * 1.1, mantle.b * 1.1, flashEm, 0.72);
    batch.addBox(bx - 12.5, by + 22 + bob, -5.5, 2.2, 4.4, 4.4, eye.r, eye.g, eye.b, 0.96, 0.95);
    batch.addBox(bx - 12.5, by + 22 + bob, 5.5, 2.2, 4.4, 4.4, eye.r, eye.g, eye.b, 0.96, 0.95);
    // 4 articulated waving 3D tentacles
    for (let t = 0; t < 4; t++) {
      const tz = (t - 1.5) * 7.5;
      for (let seg = 0; seg < 3; seg++) {
        const wave = Math.sin(elapsed * 5.2 + t * 1.4 + seg * 0.9) * 3.8;
        batch.addBox(bx - 5 + wave, by + 12 - seg * 5.2 + bob, tz, 5.4 - seg * 0.9, 6.0, 5.0 - seg * 0.8, seg === 2 ? glow.r : mantle.r, seg === 2 ? glow.g : mantle.g, seg === 2 ? glow.b : mantle.b, seg === 2 ? 0.65 : flashEm, 0.6);
      }
    }
  } else if (kind === 'automaton') {
    // Chrono Automaton: brass 3D clockwork titan + spinning golden back gear + glowing cyan furnace core!
    const brass = c('#C88C34');
    const gold = c('#FFE062');
    const core = c('#48F4FF');
    batch.addBox(bx, by + 17, 0, 24, 24, 22, brass.r, brass.g, brass.b, flashEm, 0.78);
    batch.addBox(bx, by + 32, 0, 16, 10, 16, brass.r * 1.08, brass.g * 1.08, brass.b * 1.08, flashEm, 0.82);
    batch.addBox(bx - 12.5, by + 18, 0, 2.4, 8.5, 8.5, core.r, core.g, core.b, 0.96, 0.95);
    batch.addBox(bx - 8.5, by + 32, 0, 2.0, 3.2, 11, core.r, core.g, core.b, 0.95, 0.95);
    // Giant spinning golden gear mounted on the back!
    batch.addPrism(bx + 14, by + 21, 0, 24, 3.6, 24, gold.r, gold.g, gold.b, 0.35, 0.92, 0, elapsed * 2.8, Math.PI * 0.5);
    // Articulated piston arms
    const pist = Math.sin(elapsed * 6) * 4;
    batch.addBox(bx - 10 + pist, by + 15, -15, 14, 6.5, 6.5, gold.r, gold.g, gold.b, flashEm, 0.82);
    batch.addBox(bx - 10 - pist, by + 15, 15, 14, 6.5, 6.5, gold.r, gold.g, gold.b, flashEm, 0.82);
  } else {
    // Omega Eclipse: cosmic 3D winged eclipse overlord escalating across Phases 1–3!
    const voidCol = c('#1C103A');
    const magenta = c('#FF32B8');
    const solar = c('#FFE454');
    const scale = 1.0 + Math.max(0, omegaPhase - 1) * 0.08;
    const cy = by + height * 0.52 + bob;
    batch.addBox(bx, cy, 0, 24 * scale, 26 * scale, 22 * scale, voidCol.r, voidCol.g, voidCol.b, flashEm, 0.75);
    // Radiant white-hot eclipse core & crowned head
    batch.addPrism(bx - 12.5 * scale, cy + 2, 0, 11 * scale, 3.2, 11 * scale, solar.r, solar.g, solar.b, 0.98, 0.96, 0, elapsed * 3.5, Math.PI * 0.5);
    batch.addBox(bx, cy + 17 * scale, 0, 15 * scale, 11 * scale, 15 * scale, voidCol.r * 1.2, voidCol.g * 1.2, voidCol.b * 1.2, flashEm, 0.82);
    batch.addBox(bx - 8 * scale, cy + 17 * scale, 0, 2.2, 3.6, 11 * scale, magenta.r, magenta.g, magenta.b, 0.98, 0.95);
    // Floating golden eclipse crown spikes
    batch.addPyramid(bx, cy + 26 * scale, -4.5, 4, 8, 4, solar.r, solar.g, solar.b, 0.92, 0.95);
    batch.addPyramid(bx, cy + 28 * scale, 0, 4.8, 10, 4.8, solar.r, solar.g, solar.b, 0.96, 0.95);
    batch.addPyramid(bx, cy + 26 * scale, 4.5, 4, 8, 4, solar.r, solar.g, solar.b, 0.92, 0.95);
    // Articulated cosmic energy wings fanning outward in 3D!
    const wingBeat = Math.sin(elapsed * 5.5) * 0.35;
    for (let s = -1; s <= 1; s += 2) {
      batch.addBox(bx + 6, cy + 6, s * 18 * scale, 14 * scale, 5.2, 14 * scale, magenta.r, magenta.g, magenta.b, 0.92, 0.92, 0, 0.25, s * (0.35 + wingBeat));
      batch.addBox(bx + 10, cy - 3, s * 16 * scale, 11 * scale, 4.2, 11 * scale, solar.r, solar.g, solar.b, 0.88, 0.92, 0, -0.2, s * (0.25 - wingBeat));
    }
    // Keep width referenced cleanly
    void width;
  }
}

/**
 * Emits an adorable, articulated 3D Voxel Pet Companion (Fox, Owl, Dragon, Reindeer, Cyber Cat, Phoenix).
 */
export function emitPet3DModel(
  batch: VoxelBatchWriter,
  petId: PetId,
  px: number,
  py: number,
  pz: number,
  elapsed: number,
): void {
  if (petId === 'none') return;
  const yaw = Math.sin(elapsed * 2.4) * 0.14;
  const flap = Math.sin(elapsed * 14) * 0.55;

  if (petId === 'fox') {
    const fur = parseHexRgb('#F47824');
    const cream = parseHexRgb('#FFF4E4');
    batch.addBox(px, py + 4.5, pz, 10, 5.5, 6.2, fur.r, fur.g, fur.b, 0, 0.35, yaw);
    batch.addBox(px + 5.2, py + 7.2, pz, 6.2, 5.5, 5.8, fur.r, fur.g, fur.b, 0, 0.35, yaw);
    batch.addBox(px + 8.4, py + 6.2, pz, 2.8, 2.4, 3.2, cream.r, cream.g, cream.b, 0, 0.35, yaw);
    batch.addPyramid(px + 4.5, py + 11.2, pz - 1.8, 2.4, 3.2, 2.4, fur.r, fur.g, fur.b, 0, 0.35);
    batch.addPyramid(px + 4.5, py + 11.2, pz + 1.8, 2.4, 3.2, 2.4, fur.r, fur.g, fur.b, 0, 0.35);
    // Fluffy wagging white-tipped tail
    const wag = Math.sin(elapsed * 10) * 1.4;
    batch.addBox(px - 6.8, py + 6.2, pz + wag * 0.4, 6.2, 3.6, 3.6, fur.r, fur.g, fur.b, 0, 0.35, yaw, 0.35);
    batch.addBox(px - 9.4, py + 7.2, pz + wag * 0.6, 3.0, 3.2, 3.2, cream.r, cream.g, cream.b, 0.1, 0.4, yaw, 0.35);
  } else if (petId === 'owl') {
    const brown = parseHexRgb('#8C5C38');
    const belly = parseHexRgb('#F2DFC4');
    const eye = parseHexRgb('#FFE448');
    batch.addBox(px, py + 6, pz, 8.2, 9.2, 7.6, brown.r, brown.g, brown.b, 0, 0.3, yaw);
    batch.addBox(px + 3.8, py + 5.2, pz, 1.4, 5.6, 5.2, belly.r, belly.g, belly.b, 0, 0.3, yaw);
    batch.addBox(px + 4.2, py + 8.2, pz - 1.9, 1.4, 2.4, 2.4, eye.r, eye.g, eye.b, 0.72, 0.9);
    batch.addBox(px + 4.2, py + 8.2, pz + 1.9, 1.4, 2.4, 2.4, eye.r, eye.g, eye.b, 0.72, 0.9);
    batch.addBox(px - 0.5, py + 6.5 + Math.sin(flap) * 2, pz - 5.6, 5.2, 1.6, 5.2, brown.r, brown.g, brown.b, 0, 0.3, yaw, 0, flap);
    batch.addBox(px - 0.5, py + 6.5 + Math.sin(flap) * 2, pz + 5.6, 5.2, 1.6, 5.2, brown.r, brown.g, brown.b, 0, 0.3, yaw, 0, -flap);
  } else if (petId === 'dragon') {
    const scale = parseHexRgb('#28B868');
    const gold = parseHexRgb('#FFE058');
    const flame = parseHexRgb('#FF5418');
    batch.addBox(px, py + 5.5, pz, 10.5, 5.8, 6.2, scale.r, scale.g, scale.b, 0.12, 0.5, yaw);
    batch.addBox(px + 5.8, py + 7.5, pz, 5.8, 5.2, 5.2, scale.r, scale.g, scale.b, 0.15, 0.5, yaw);
    batch.addPyramid(px + 4.8, py + 11.4, pz - 1.6, 2.0, 3.2, 2.0, gold.r, gold.g, gold.b, 0.35, 0.8);
    batch.addPyramid(px + 4.8, py + 11.4, pz + 1.6, 2.0, 3.2, 2.0, gold.r, gold.g, gold.b, 0.35, 0.8);
    batch.addBox(px, py + 7.5 + Math.sin(flap) * 2.2, pz - 5.8, 6.2, 1.4, 6.5, flame.r, flame.g, flame.b, 0.45, 0.6, yaw, 0, flap);
    batch.addBox(px, py + 7.5 + Math.sin(flap) * 2.2, pz + 5.8, 6.2, 1.4, 6.5, flame.r, flame.g, flame.b, 0.45, 0.6, yaw, 0, -flap);
    batch.addBox(px - 7.5, py + 5.5, pz, 4.6, 2.4, 2.4, flame.r, flame.g, flame.b, 0.9, 0.8, yaw);
  } else if (petId === 'reindeer') {
    const brown = parseHexRgb('#9C5E34');
    const antler = parseHexRgb('#E6D0A4');
    const nose = parseHexRgb('#FF2438');
    batch.addBox(px, py + 5.2, pz, 10.5, 6.0, 6.2, brown.r, brown.g, brown.b, 0, 0.3, yaw);
    batch.addBox(px + 5.4, py + 8.5, pz, 5.8, 5.6, 5.4, brown.r, brown.g, brown.b, 0, 0.3, yaw);
    // Glowing red Rudolph nose!
    batch.addBox(px + 8.8, py + 7.8, pz, 2.4, 2.4, 2.4, nose.r, nose.g, nose.b, 0.96, 0.95);
    batch.addBox(px + 4.4, py + 13.0, pz - 2.2, 1.6, 4.8, 1.6, antler.r, antler.g, antler.b, 0, 0.4);
    batch.addBox(px + 4.4, py + 13.0, pz + 2.2, 1.6, 4.8, 1.6, antler.r, antler.g, antler.b, 0, 0.4);
  } else if (petId === 'cyberCat') {
    const body = parseHexRgb('#1E2648');
    const cyan = parseHexRgb('#00F5FF');
    const pink = parseHexRgb('#FF38B8');
    batch.addBox(px, py + 4.5, pz, 9.8, 5.2, 6.0, body.r, body.g, body.b, 0.1, 0.72, yaw);
    batch.addBox(px + 5.0, py + 7.2, pz, 6.0, 5.4, 5.8, body.r, body.g, body.b, 0.1, 0.72, yaw);
    batch.addBox(px + 8.1, py + 7.4, pz, 1.2, 2.2, 4.6, cyan.r, cyan.g, cyan.b, 0.96, 0.95);
    batch.addPyramid(px + 4.5, py + 11.2, pz - 1.9, 2.2, 3.0, 2.2, pink.r, pink.g, pink.b, 0.85, 0.9);
    batch.addPyramid(px + 4.5, py + 11.2, pz + 1.9, 2.2, 3.0, 2.2, pink.r, pink.g, pink.b, 0.85, 0.9);
    batch.addBox(px - 6.8, py + 6.5, pz, 5.5, 1.6, 1.6, cyan.r, cyan.g, cyan.b, 0.9, 0.9, yaw, 0.5);
  } else {
    // Phoenix: radiant golden-crimson firebird with sweeping glowing wings!
    const crimson = parseHexRgb('#FF3828');
    const gold = parseHexRgb('#FFE448');
    batch.addBox(px, py + 6.0, pz, 10.5, 5.6, 6.0, crimson.r, crimson.g, crimson.b, 0.65, 0.75, yaw);
    batch.addBox(px + 5.5, py + 7.8, pz, 5.2, 4.8, 4.8, gold.r, gold.g, gold.b, 0.82, 0.85, yaw);
    batch.addBox(px, py + 7.2 + Math.sin(flap) * 2.4, pz - 6.8, 7.6, 1.5, 8.2, gold.r, gold.g, gold.b, 0.92, 0.9, yaw, 0, flap);
    batch.addBox(px, py + 7.2 + Math.sin(flap) * 2.4, pz + 6.8, 7.6, 1.5, 8.2, gold.r, gold.g, gold.b, 0.92, 0.9, yaw, 0, -flap);
    batch.addBox(px - 8.2, py + 5.8, pz, 7.2, 2.2, 3.6, gold.r, gold.g, gold.b, 0.88, 0.85, yaw);
  }
}

/**
 * Emits a crisp, sculpted 3D voxel power-up icon (Shield, Heart, Magnet, Gift, Double Score, Slow-Mo, Turbo Dash).
 */
export function emitPickup3DModel(
  batch: VoxelBatchWriter,
  kind: Exclude<PickupKind, 'coin' | 'starCoin'>,
  cx: number,
  cy: number,
  spin: number,
): void {
  if (kind === 'boostRing') {
    // Iconic 3D Octagonal Glowing Chrono Boost Ring oriented perpendicular to the runner lane!
    const segs = 8;
    const radY = 12.5;
    const radZ = 9.5;
    const pulse = 0.85 + 0.15 * Math.sin(spin * 2.4);
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2 + spin * 0.35;
      const sy = Math.cos(ang) * radY;
      const sz = Math.sin(ang) * radZ;
      const isCyan = s % 2 === 1;
      batch.addBox(
        cx,
        cy + sy,
        sz,
        3.2,
        6.2,
        3.4,
        isCyan ? 0.35 : 1.0,
        isCyan ? 0.94 : 0.86,
        isCyan ? 1.0 : 0.22,
        0.86 * pulse,
        0.96,
        0,
        0,
        ang,
      );
    }
    // Spinning inner star-crystal core inviting the hero through the gate
    batch.addBox(cx, cy, 0, 2.8, 5.2, 5.2, 0.72, 0.98, 1.0, 0.95, 0.98, spin * 1.4, Math.PI * 0.25);
    return;
  }
  if (kind === 'shield') {
    batch.addPrism(cx, cy, 0, 11.0, 3.4, 11.0, 0.25, 0.88, 1.0, 0.58, 0.95, spin, 0, Math.PI * 0.5);
    batch.addBox(cx, cy, 0, 5.2, 5.2, 4.4, 0.85, 0.98, 1.0, 0.92, 0.96, spin);
  } else if (kind === 'heart') {
    const red = parseHexRgb('#FF2E58');
    const hi = parseHexRgb('#FF88A8');
    const c = Math.cos(spin);
    const s = Math.sin(spin);
    // Two rounded top lobes + tapered tip rotating smoothly in 3D!
    batch.addBox(cx - 2.6 * c, cy + 2.2, 2.6 * s, 5.0, 5.0, 4.8, red.r, red.g, red.b, 0.45, 0.85, spin);
    batch.addBox(cx + 2.6 * c, cy + 2.2, -2.6 * s, 5.0, 5.0, 4.8, red.r, red.g, red.b, 0.45, 0.85, spin);
    batch.addBox(cx, cy - 1.2, 0, 6.2, 4.8, 4.6, red.r, red.g, red.b, 0.45, 0.85, spin);
    batch.addPyramid(cx, cy - 5.0, 0, 5.4, 4.4, 4.4, hi.r, hi.g, hi.b, 0.55, 0.9, spin, Math.PI);
  } else if (kind === 'magnet') {
    // True 3D U-shaped horseshoe magnet with crimson arch & silver poles!
    const c = Math.cos(spin);
    const s = Math.sin(spin);
    batch.addBox(cx, cy + 3.6, 0, 9.6, 3.0, 3.4, 0.95, 0.22, 0.30, 0.45, 0.82, spin);
    batch.addBox(cx - 3.4 * c, cy - 0.6, 3.4 * s, 2.8, 6.0, 3.4, 0.95, 0.22, 0.30, 0.45, 0.82, spin);
    batch.addBox(cx + 3.4 * c, cy - 0.6, -3.4 * s, 2.8, 6.0, 3.4, 0.95, 0.22, 0.30, 0.45, 0.82, spin);
    batch.addBox(cx - 3.4 * c, cy - 4.4, 3.4 * s, 3.0, 2.4, 3.6, 0.88, 0.94, 1.0, 0.72, 0.96, spin);
    batch.addBox(cx + 3.4 * c, cy - 4.4, -3.4 * s, 3.0, 2.4, 3.6, 0.88, 0.94, 1.0, 0.72, 0.96, spin);
  } else if (kind === 'gift') {
    // 3D wrapped holiday gift box with crossed golden ribbon & bow!
    batch.addBox(cx, cy, 0, 10.2, 9.6, 10.2, 0.92, 0.20, 0.32, 0.28, 0.65, spin);
    batch.addBox(cx, cy, 0, 10.8, 2.2, 10.8, 1.0, 0.84, 0.22, 0.55, 0.88, spin);
    batch.addBox(cx, cy, 0, 2.4, 10.2, 10.8, 1.0, 0.84, 0.22, 0.55, 0.88, spin);
    batch.addBox(cx, cy + 5.8, 0, 5.2, 2.4, 3.0, 1.0, 0.92, 0.42, 0.72, 0.92, spin);
  } else if (kind === 'doubleScore') {
    // Radiant rotating 3D golden double-star gem!
    batch.addBox(cx, cy, 0, 7.6, 7.6, 4.4, 1.0, 0.86, 0.20, 0.75, 0.95, spin, Math.PI * 0.25);
    batch.addBox(cx, cy, 0, 7.6, 7.6, 4.4, 1.0, 0.95, 0.55, 0.85, 0.96, spin);
  } else if (kind === 'slowMo') {
    // 3D crystal hourglass with golden endcaps & glowing cyan sand!
    batch.addBox(cx, cy + 5.0, 0, 8.2, 1.8, 8.2, 1.0, 0.84, 0.28, 0.45, 0.9, spin);
    batch.addBox(cx, cy - 5.0, 0, 8.2, 1.8, 8.2, 1.0, 0.84, 0.28, 0.45, 0.9, spin);
    batch.addPyramid(cx, cy + 2.2, 0, 6.4, 4.8, 6.4, 0.45, 0.95, 1.0, 0.78, 0.95, spin, Math.PI);
    batch.addPyramid(cx, cy - 2.2, 0, 6.4, 4.8, 6.4, 0.45, 0.95, 1.0, 0.78, 0.95, spin);
  } else {
    // Turbo Dash: chunky 3D golden lightning bolt!
    batch.addBox(cx + 1.2, cy + 3.0, 0, 4.2, 6.2, 3.6, 1.0, 0.88, 0.22, 0.88, 0.95, spin, -0.35);
    batch.addBox(cx - 1.2, cy - 3.0, 0, 4.2, 6.2, 3.6, 1.0, 0.72, 0.16, 0.92, 0.95, spin, -0.35);
  }
}
