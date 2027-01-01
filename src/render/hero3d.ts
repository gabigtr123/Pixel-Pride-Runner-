import * as THREE from 'three';
import type { RunState } from '../core/types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import type { SharedVfxTextures } from './textures.ts';
import { getArtAssets, type HeroPoseKey } from './artAssets.ts';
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

const HERO_PLANE_SIZE = 2.72;
// Hero feet are aligned at y = 0.94 from top (v = 0.06 from bottom) in 512x512 sprites
const HERO_FOOT_CENTER_Y = HERO_PLANE_SIZE * (0.5 - 0.06);

/**
 * Painted 2.5D Hooded Warrior Rig:
 * - Renders the 6 hand-painted studio character sprites (idle, run1, run2, jump, slash, slide)
 *   on a dynamically lit WebGL plane with grounded contact shadow, squash/stretch & velocity lean
 * - Silky twin-tail flowing 3D silk scarf anchored cleanly behind the warrior's collar
 * - Additive golden Sunblade crescent slash arc & overdrive/invulnerability rim feedback
 */
export class Hero3DRig {
  readonly group = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly trailGroup = new THREE.Group();

  private readonly art = getArtAssets();
  private readonly spriteGeo: THREE.PlaneGeometry;
  private readonly spriteMat: THREE.MeshStandardMaterial;
  private readonly spriteMesh: THREE.Mesh;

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

  private activePose: HeroPoseKey = 'run1';

  constructor(vfx: SharedVfxTextures) {
    this.art.preloadThreeTextures();

    this.group.add(this.bodyGroup);

    // Grounded dark contact shadow directly under warrior boots
    this.shadowGeo = new THREE.CircleGeometry(0.68, 20);
    this.shadowMat = new THREE.MeshBasicMaterial({
      color: '#07060C',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.position.set(0.05, 0.03, 0.02);
    this.shadowMesh.scale.set(1.25, 0.52, 1);
    this.group.add(this.shadowMesh);

    // Soft additive Sunblade / Overdrive backlight halo behind sprite
    this.auraMat = new THREE.SpriteMaterial({
      map: vfx.glowMap,
      color: '#FFBE0B',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraSprite = new THREE.Sprite(this.auraMat);
    this.auraSprite.position.set(0.28, 1.18, -0.22);
    this.auraSprite.scale.set(2.9, 2.9, 1);
    this.bodyGroup.add(this.auraSprite);

    // Hand-painted Hooded Warrior 2.5D Sprite Plane (lit by sun & dynamic heroLight!)
    this.spriteGeo = new THREE.PlaneGeometry(HERO_PLANE_SIZE, HERO_PLANE_SIZE);
    this.spriteMat = new THREE.MeshStandardMaterial({
      map: this.art.getHeroTexture('run1'),
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.72,
      metalness: 0.05,
      emissive: '#FFFFFF',
      emissiveMap: this.art.getHeroTexture('run1'),
      emissiveIntensity: 0.34,
      side: THREE.DoubleSide,
    });
    this.spriteMesh = new THREE.Mesh(this.spriteGeo, this.spriteMat);
    this.spriteMesh.position.set(0.05, HERO_FOOT_CENTER_Y, 0.08);
    this.spriteMesh.renderOrder = 3;
    this.bodyGroup.add(this.spriteMesh);

    // Sweeping Golden Crescent Blade Slash Arc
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
    this.slashMesh.position.set(1.35, 1.18, 0.32);
    this.slashMesh.renderOrder = 5;
    this.group.add(this.slashMesh);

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

    // Flowing Twin-Tail Silk Scarf streaming cleanly behind collar (z < 0)
    this.scarfMatMain = new THREE.MeshStandardMaterial({
      color: '#D92638',
      emissive: '#9E1424',
      emissiveIntensity: 0.36,
      roughness: 0.56,
      side: THREE.DoubleSide,
    });
    this.scarfMatSub = new THREE.MeshStandardMaterial({
      color: '#FFB703',
      emissive: '#B86200',
      emissiveIntensity: 0.38,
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
  }

  private pickPose(state: RunState): HeroPoseKey {
    const r = state.runner;
    if (r.sliding) return 'slide';
    if (r.slashTimer > 0) return 'slash';
    if (!r.grounded) return 'jump';
    if (Math.abs(r.vx) < 1.2) return 'idle';
    return Math.sin(r.runPhase) >= 0 ? 'run1' : 'run2';
  }

  update(state: RunState, palette: WorldPalette): void {
    const r = state.runner;
    this.group.position.set(r.x, r.y, 0);

    // Switch painted sprite pose cleanly
    const pose = this.pickPose(state);
    if (pose !== this.activePose) {
      this.activePose = pose;
      const tex = this.art.getHeroTexture(pose);
      this.spriteMat.map = tex;
      this.spriteMat.emissiveMap = tex;
      this.spriteMat.needsUpdate = true;
    }

    // World-coherent lighting tint & self-illumination so painted art stays vibrant
    const isObs = palette.id === 'observatory';
    this.spriteMat.emissiveIntensity =
      r.slashTimer > 0
        ? 0.58
        : state.overdrive
          ? 0.52
          : isObs
            ? 0.44
            : 0.34;

    if (r.invulnTimer > 0) {
      const blink = Math.sin(state.time * 32) > 0 ? 1.0 : 0.62;
      this.spriteMat.opacity = blink;
    } else {
      this.spriteMat.opacity = 1.0;
    }

    // Athletic sprint bob, squash/stretch, velocity lean & flip spin
    const runBob =
      r.grounded && !r.sliding && !r.grinding && r.slashTimer <= 0
        ? Math.abs(Math.sin(r.runPhase)) * 0.085
        : 0;
    const baseY = r.sliding ? HERO_FOOT_CENTER_Y - 0.14 : HERO_FOOT_CENTER_Y + runBob;
    const xShift = r.slashTimer > 0 ? 0.18 : 0.04;
    this.spriteMesh.position.set(xShift, baseY, 0.08);

    const scaleBoost = r.slashTimer > 0 ? 1.07 : 1.0;
    this.bodyGroup.scale.set(r.squashX * scaleBoost, r.squashY * scaleBoost, 1);
    const leanExtra = r.grinding ? -0.10 : r.gliding ? -0.16 : 0;
    this.bodyGroup.rotation.z = -(r.leanAngle * 0.65 + r.spinAngle + leanExtra);

    // Contact shadow visible when grounded or grinding
    this.shadowMesh.visible = r.grounded || r.grinding;
    if (this.shadowMesh.visible) {
      this.shadowMat.opacity = r.sliding ? 0.50 : 0.40;
      this.shadowMesh.scale.set(r.sliding ? 1.65 : 1.25, 0.52, 1);
    }

    // Backlight Sunblade / Overdrive aura
    this.auraMat.color.set(palette.accentGlow);
    this.auraMat.opacity = state.overdrive ? 0.42 : r.slashTimer > 0 ? 0.48 : isObs ? 0.28 : 0.18;
    const auraSc = state.overdrive ? 3.5 : r.slashTimer > 0 ? 3.6 : 2.7;
    this.auraSprite.scale.set(auraSc, auraSc, 1);

    // Harmonize scarf with warrior's painted crimson neck wrap & gold trim across all worlds
    this.scarfMatMain.color.set('#C42334');
    this.scarfMatMain.emissive.set(state.overdrive ? '#FF6B35' : '#6E101C');
    this.scarfMatMain.emissiveIntensity = state.overdrive ? 0.85 : isObs ? 0.42 : 0.24;
    this.scarfMatSub.color.set(state.overdrive ? '#FFE699' : '#E8A535');
    this.scarfMatSub.emissive.set(state.overdrive ? '#FFBE0B' : '#8A4F10');
    this.scarfMatSub.emissiveIntensity = state.overdrive ? 0.95 : isObs ? 0.45 : 0.26;

    // Alternating 3-hit Crescent Sunblade Slash Arc
    if (r.slashTimer > 0) {
      const k = Math.min(1, r.slashTimer / 0.24);
      const comboFlip = r.slashCombo % 2 === 1 ? -1 : 1;
      this.slashMat.opacity = Math.sin(k * Math.PI) * 0.96;
      this.slashMat.color.set(palette.accentGlow);
      this.slashMesh.rotation.z = comboFlip * (-0.38 + (1 - k) * 0.78);
      const sc = 0.88 + (1 - k) * 0.42;
      this.slashMesh.scale.set(sc, sc * comboFlip, 1);
      this.slashMesh.visible = true;
    } else {
      this.slashMesh.visible = false;
    }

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

    this.updateScarfMesh(this.mainScarfGeo, state, 0, 0.125, 0.94, -0.06);
    this.updateScarfMesh(this.subScarfGeo, state, 1.45, 0.082, 0.78, -0.14);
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
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const count = Math.min(SCARF_NODES, scarf.length);
    const sxArr = new Float32Array(count);
    const syArr = new Float32Array(count);

    // Anchor tightly behind the warrior's painted crimson collar
    const anchorX = r.x - 0.18;
    const anchorY = r.y + (r.sliding ? 0.78 : 1.38);

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const n = scarf[i];
      const waveAmp = Math.pow(t, 1.35);
      const rippleY = Math.sin(state.time * 10.5 - i * 0.58 + phaseOffset) * 0.16 * waveAmp * lenScale;
      const dx = (n.x - scarf[0].x) * lenScale;
      const dy = (n.y - scarf[0].y) * lenScale * 0.62;
      sxArr[i] = anchorX + dx - t * 0.28;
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
      const z = zOff + Math.sin(state.time * 7.5 - i * 0.52 + phaseOffset) * 0.14 * t;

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
    this.spriteGeo.dispose();
    this.spriteMat.dispose();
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
