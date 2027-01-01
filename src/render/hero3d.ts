import * as THREE from 'three';
import type { RunState } from '../core/types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import type { SharedVfxTextures } from './textures.ts';
import { getArtAssets, type HeroRigPartKey } from './artAssets.ts';
import { computeHeroPose, RIG_JOINTS, RIG_PART_SIZE_M, RIG_SWORD_SIZE_M } from './heroPose.ts';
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
 * 60fps Articulated Painted 2.5D Skeletal Warrior Rig:
 * - Renders the 6 extracted hand-painted studio limb textures (`head`, `torso`, `arm_back`,
 *   `arm_sword`, `thigh`, `shin`) in a true hierarchical WebGL joint rig driven by `computeHeroPose`
 * - Smooth breathing idle, opposing 2-segment sprint stride, knee bends, bidirectional facing flip,
 *   3-hit Sunblade slash combo swings, low combat slide, grounded shadow & twin silk scarf!
 */
export class Hero3DRig {
  readonly group = new THREE.Group();
  readonly facingGroup = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly trailGroup = new THREE.Group();

  private readonly art = getArtAssets();
  private readonly partGeo: THREE.PlaneGeometry;
  private readonly swordGeo: THREE.PlaneGeometry;
  private readonly limbMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly pelvisGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly frontArmPivot = new THREE.Group();
  private readonly backArmPivot = new THREE.Group();
  private readonly frontHipPivot = new THREE.Group();
  private readonly frontKneePivot = new THREE.Group();
  private readonly backHipPivot = new THREE.Group();
  private readonly backKneePivot = new THREE.Group();

  private readonly shadowGeo: THREE.CircleGeometry;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly shadowMesh: THREE.Mesh;

  private readonly auraMat: THREE.SpriteMaterial;
  private readonly auraSprite: THREE.Sprite;

  private readonly scarfMatMain: THREE.MeshStandardMaterial;
  private readonly scarfMatSub: THREE.MeshStandardMaterial;
  private readonly mainScarfGeo: THREE.BufferGeometry;
  private readonly subScarfGeo: THREE.BufferGeometry;
  readonly mainScarfMesh: THREE.Mesh;
  readonly subScarfMesh: THREE.Mesh;

  private readonly slashGeo: THREE.PlaneGeometry;
  private readonly slashMat: THREE.MeshBasicMaterial;
  private readonly slashMesh: THREE.Mesh;

  private readonly shieldGeo: THREE.RingGeometry;
  private readonly shieldMat: THREE.MeshBasicMaterial;
  private readonly shieldMesh: THREE.Mesh;

  private readonly ghostGeo: THREE.PlaneGeometry;
  private readonly ghostMeshes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];

  constructor(vfx: SharedVfxTextures) {
    this.art.preloadThreeTextures();

    this.group.add(this.facingGroup);
    this.facingGroup.add(this.bodyGroup);

    this.partGeo = new THREE.PlaneGeometry(RIG_PART_SIZE_M, RIG_PART_SIZE_M);
    this.swordGeo = new THREE.PlaneGeometry(RIG_SWORD_SIZE_M, RIG_SWORD_SIZE_M);

    const makeLimbMesh = (
      key: HeroRigPartKey,
      geo: THREE.PlaneGeometry,
      tint: string,
      renderOrder: number
    ): THREE.Mesh => {
      const tex = this.art.getRigTexture(key);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        color: tint,
        emissive: tint,
        emissiveIntensity: 0.36,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.72,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
      this.limbMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = renderOrder;
      return mesh;
    };

    // Assemble hierarchical painted skeleton (back-to-front Z layering prevents any z-fighting!)
    this.bodyGroup.add(this.pelvisGroup);

    // Torso + Head + Arms
    this.pelvisGroup.add(this.torsoGroup);
    const torsoMesh = makeLimbMesh('torso', this.partGeo, '#FFFFFF', 4);
    torsoMesh.position.z = 0.06;
    this.torsoGroup.add(torsoMesh);

    this.headPivot.position.set(RIG_JOINTS.neckX, RIG_JOINTS.neckY, 0.09);
    this.headPivot.add(makeLimbMesh('head', this.partGeo, '#FFFFFF', 5));
    this.torsoGroup.add(this.headPivot);

    this.backArmPivot.position.set(RIG_JOINTS.shBackX, RIG_JOINTS.shBackY, -0.06);
    this.backArmPivot.add(makeLimbMesh('arm_back', this.partGeo, '#C8C2D0', 1));
    this.torsoGroup.add(this.backArmPivot);

    this.frontArmPivot.position.set(RIG_JOINTS.shFrontX, RIG_JOINTS.shFrontY, 0.13);
    this.frontArmPivot.add(makeLimbMesh('arm_sword', this.swordGeo, '#FFFFFF', 6));
    this.torsoGroup.add(this.frontArmPivot);

    // Back Leg (darker depth tint behind front leg & tunic)
    this.backHipPivot.position.set(RIG_JOINTS.hipBackX, RIG_JOINTS.hipBackY, -0.03);
    this.backHipPivot.add(makeLimbMesh('thigh', this.partGeo, '#B0AAB8', 2));
    this.backKneePivot.position.set(0, -RIG_JOINTS.thighLen, -0.015);
    this.backKneePivot.add(makeLimbMesh('shin', this.partGeo, '#B0AAB8', 2));
    this.backHipPivot.add(this.backKneePivot);
    this.pelvisGroup.add(this.backHipPivot);

    // Front Leg (drapes cleanly behind torso tunic skirt!)
    this.frontHipPivot.position.set(RIG_JOINTS.hipFrontX, RIG_JOINTS.hipFrontY, 0.02);
    this.frontHipPivot.add(makeLimbMesh('thigh', this.partGeo, '#FFFFFF', 3));
    this.frontKneePivot.position.set(0, -RIG_JOINTS.thighLen, -0.008);
    this.frontKneePivot.add(makeLimbMesh('shin', this.partGeo, '#FFFFFF', 3));
    this.frontHipPivot.add(this.frontKneePivot);
    this.pelvisGroup.add(this.frontHipPivot);

    // Grounded contact shadow directly under warrior boots
    this.shadowGeo = new THREE.CircleGeometry(0.72, 20);
    this.shadowMat = new THREE.MeshBasicMaterial({
      color: '#07060C',
      transparent: true,
      opacity: 0.40,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.position.set(0, 0.03, 0.02);
    this.shadowMesh.scale.set(1.25, 0.52, 1);
    this.group.add(this.shadowMesh);

    // Subtle Sunblade / Overdrive warm backlight aura
    this.auraMat = new THREE.SpriteMaterial({
      map: vfx.glowMap,
      color: '#FFBE0B',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraSprite = new THREE.Sprite(this.auraMat);
    this.auraSprite.position.set(0.24, 1.15, -0.24);
    this.auraSprite.scale.set(2.8, 2.8, 1);
    this.bodyGroup.add(this.auraSprite);

    // Sweeping Golden Crescent Blade Slash Arc (inside facingGroup so it mirrors automatically!)
    this.slashGeo = new THREE.PlaneGeometry(3.8, 3.8);
    this.slashMat = new THREE.MeshBasicMaterial({
      map: vfx.slashMap,
      color: '#FFE08A',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.slashMesh = new THREE.Mesh(this.slashGeo, this.slashMat);
    this.slashMesh.position.set(1.38, 1.14, 0.34);
    this.slashMesh.renderOrder = 8;
    this.facingGroup.add(this.slashMesh);

    // Crisp luminous ring flash during brief hit invulnerability
    this.shieldGeo = new THREE.RingGeometry(1.18, 1.32, 32);
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: '#6BF0E8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shieldMesh = new THREE.Mesh(this.shieldGeo, this.shieldMat);
    this.shieldMesh.position.set(0, 1.12, 0.24);
    this.group.add(this.shieldMesh);

    // Flowing Twin-Tail Crimson-Gold Silk Scarf streaming behind collar
    this.scarfMatMain = new THREE.MeshStandardMaterial({
      color: '#C42334',
      emissive: '#6E101C',
      emissiveIntensity: 0.26,
      roughness: 0.56,
      side: THREE.DoubleSide,
    });
    this.scarfMatSub = new THREE.MeshStandardMaterial({
      color: '#E8A535',
      emissive: '#8A4F10',
      emissiveIntensity: 0.28,
      roughness: 0.50,
      side: THREE.DoubleSide,
    });
    this.mainScarfGeo = buildScarfGeometry(SCARF_NODES);
    this.subScarfGeo = buildScarfGeometry(SCARF_NODES);
    this.mainScarfMesh = new THREE.Mesh(this.mainScarfGeo, this.scarfMatMain);
    this.mainScarfMesh.frustumCulled = false;
    this.subScarfMesh = new THREE.Mesh(this.subScarfGeo, this.scarfMatSub);
    this.subScarfMesh.frustumCulled = false;
    this.trailGroup.add(this.mainScarfMesh, this.subScarfMesh);

    // Pooled Shadow Dash / Overdrive warrior afterimage ghosts!
    this.ghostGeo = new THREE.PlaneGeometry(2.35, 2.35);
    const dashTex = this.art.getHeroTexture('slash');
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: dashTex,
        color: '#FFD97A',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.ghostGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.trailGroup.add(mesh);
      this.ghostMeshes.push({ mesh, mat });
    }
  }

  update(state: RunState, palette: WorldPalette): void {
    const r = state.runner;
    const facing = r.facing || 1;
    this.group.position.set(r.x, r.y, 0);
    this.facingGroup.scale.set(facing * 1.15, 1.15, 1);

    // Drive all 6 skeletal joints from shared 60fps forward-kinematics solver!
    const pose = computeHeroPose(state);
    this.pelvisGroup.position.set(0, pose.hipY, 0);
    this.torsoGroup.rotation.z = pose.torso;
    this.headPivot.rotation.z = pose.head;
    this.frontArmPivot.rotation.z = pose.fArm;
    this.backArmPivot.rotation.z = pose.bArm;
    this.frontHipPivot.rotation.z = pose.fThigh;
    this.frontKneePivot.rotation.z = pose.fKnee;
    this.backHipPivot.rotation.z = pose.bThigh;
    this.backKneePivot.rotation.z = pose.bKnee;

    // Squash/stretch, somersault spin & dynamic self-illumination
    const isObs = palette.id === 'observatory';
    const emissiveBoost =
      r.slashTimer > 0 ? 0.58 : state.overdrive ? 0.52 : isObs ? 0.44 : 0.34;
    const blinkOpacity = r.invulnTimer > 0 ? (Math.sin(state.time * 32) > 0 ? 1.0 : 0.58) : 1.0;

    for (let i = 0; i < this.limbMaterials.length; i++) {
      const m = this.limbMaterials[i];
      m.emissiveIntensity = emissiveBoost;
      m.opacity = blinkOpacity;
    }

    this.bodyGroup.scale.set(r.squashX, r.squashY, 1);
    this.pelvisGroup.rotation.z = -r.spinAngle;

    // Contact shadow visible when grounded or grinding
    this.shadowMesh.visible = r.grounded || r.grinding;
    if (this.shadowMesh.visible) {
      this.shadowMat.opacity = r.sliding ? 0.48 : 0.38;
      this.shadowMesh.scale.set(r.sliding ? 1.65 : 1.25, 0.52, 1);
    }

    // Backlight Sunblade / Overdrive aura
    this.auraMat.color.set(palette.accentGlow);
    this.auraMat.opacity = state.overdrive ? 0.42 : r.slashTimer > 0 ? 0.48 : isObs ? 0.26 : 0.16;
    const auraSc = state.overdrive ? 3.4 : r.slashTimer > 0 ? 3.5 : 2.6;
    this.auraSprite.scale.set(auraSc, auraSc, 1);

    // Harmonized crimson-gold silk scarf
    this.scarfMatMain.color.set('#C42334');
    this.scarfMatMain.emissive.set(state.overdrive ? '#FF6B35' : '#6E101C');
    this.scarfMatMain.emissiveIntensity = state.overdrive ? 0.85 : isObs ? 0.42 : 0.24;
    this.scarfMatSub.color.set(state.overdrive ? '#FFE699' : '#E8A535');
    this.scarfMatSub.emissive.set(state.overdrive ? '#FFBE0B' : '#8A4F10');
    this.scarfMatSub.emissiveIntensity = state.overdrive ? 0.95 : isObs ? 0.45 : 0.26;

    // World-space directional slash arcs are rendered cleanly by Enemies3DLayer (avoid duplicate overlapping crescents)
    this.slashMesh.visible = false;

    // Brief Impact Invulnerability Ring
    if (r.invulnTimer > 0) {
      this.shieldMat.opacity = Math.min(0.65, r.invulnTimer * 0.65);
      this.shieldMat.color.set(palette.accentGlow);
      const pulse = 0.96 + Math.sin(state.time * 16) * 0.06;
      this.shieldMesh.scale.set(pulse, pulse, 1);
      this.shieldMesh.visible = true;
    } else {
      this.shieldMesh.visible = false;
    }

    this.updateScarfMesh(this.mainScarfGeo, state, 0, 0.12, 0.94, -0.09);
    this.updateScarfMesh(this.subScarfGeo, state, 1.45, 0.08, 0.78, -0.15);

    // Sync glowing Shadow Dash / Overdrive / Flip afterimage silhouettes
    for (let i = 0; i < this.ghostMeshes.length; i++) {
      const gm = this.ghostMeshes[i];
      const a = state.afterimages[i];
      if (!a || !a.active) {
        gm.mesh.visible = false;
        continue;
      }
      const frac = Math.max(0, Math.min(1, a.life / a.maxLife));
      gm.mesh.visible = true;
      gm.mesh.position.set(a.x, a.y + (a.sliding ? 0.65 : 1.08), -0.14 - i * 0.005);
      gm.mesh.scale.set((a.facing ?? facing) * (0.94 + frac * 0.08), a.sliding ? 0.62 : 1.0, 1);
      gm.mesh.rotation.z = -a.spinAngle;
      gm.mat.color.set(state.overdrive ? '#FFE08A' : palette.accentGlow);
      gm.mat.opacity = frac * 0.42;
    }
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
    const r = state.runner;
    const facing = r.facing || 1;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const count = Math.min(SCARF_NODES, scarf.length);
    const sxArr = new Float32Array(count);
    const syArr = new Float32Array(count);

    const anchorX = r.x - facing * 0.14;
    const anchorY = r.y + (r.sliding ? 0.72 : 1.44);

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const n = scarf[i];
      const waveAmp = Math.pow(t, 1.35);
      const rippleY = Math.sin(state.time * 9.5 - i * 0.56 + phaseOffset) * 0.14 * waveAmp * lenScale;
      const dx = (n.x - scarf[0].x) * lenScale;
      const dy = (n.y - scarf[0].y) * lenScale * 0.65;
      sxArr[i] = anchorX + dx - facing * t * 0.18;
      syArr[i] = anchorY + dy + rippleY;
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
      const nx = -ty;
      const ny = tx;

      const halfW = baseHalfW * (1 - t * 0.78) * (state.overdrive ? 1.18 : 1.0);
      const z = zOff + Math.sin(state.time * 7.5 - i * 0.52 + phaseOffset) * 0.12 * t;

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
    this.partGeo.dispose();
    this.swordGeo.dispose();
    for (const m of this.limbMaterials) m.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.auraMat.dispose();
    this.mainScarfGeo.dispose();
    this.subScarfGeo.dispose();
    this.scarfMatMain.dispose();
    this.scarfMatSub.dispose();
    this.slashGeo.dispose();
    this.slashMat.dispose();
    this.shieldGeo.dispose();
    this.shieldMat.dispose();
  }
}
