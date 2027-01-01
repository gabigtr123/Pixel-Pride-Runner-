import * as THREE from 'three';
import type { WorldId } from '../core/types.ts';

export type HeroPoseKey = 'idle' | 'run1' | 'run2' | 'jump' | 'slash' | 'slide';
export type EnemySpriteKey = 'drone' | 'scarab' | 'golemAstral' | 'golemWinged';

const BASE = './art/v11';

function loadHtmlImage(src: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  return img;
}

function makeThreeTexture(
  src: string,
  options: {
    srgb?: boolean;
    repeatX?: boolean;
    maxAnisotropy?: number;
  } = {}
): THREE.Texture {
  const tex = new THREE.Texture();
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = options.repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = options.maxAnisotropy ?? 4;

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = src;
  }
  return tex;
}

export function isImageReady(img: HTMLImageElement | null): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

/**
 * Shared singleton bank of all 19 hand-painted STRIDE v11 production assets
 * served from `./art/v11/` for both Three.js 2.5D WebGL and Illustrated 2D canvas.
 */
export class ArtAssetBank {
  readonly bgImg: Record<WorldId, HTMLImageElement | null>;
  readonly heroImg: Record<HeroPoseKey, HTMLImageElement | null>;
  readonly enemyImg: Record<EnemySpriteKey, HTMLImageElement | null>;
  readonly stoneImg: Record<WorldId, HTMLImageElement | null>;

  private bgTexCache: Partial<Record<WorldId, THREE.Texture>> = {};
  private heroTexCache: Partial<Record<HeroPoseKey, THREE.Texture>> = {};
  private enemyTexCache: Partial<Record<EnemySpriteKey, THREE.Texture>> = {};
  private stoneTexCache: Partial<Record<WorldId, THREE.Texture>> = {};
  private stoneNormCache: Partial<Record<WorldId, THREE.Texture>> = {};

  constructor() {
    this.bgImg = {
      dunes: loadHtmlImage(`${BASE}/bg_dunes.webp`),
      sanctum: loadHtmlImage(`${BASE}/bg_sanctum.webp`),
      observatory: loadHtmlImage(`${BASE}/bg_observatory.webp`),
    };
    this.heroImg = {
      idle: loadHtmlImage(`${BASE}/hero_idle.png`),
      run1: loadHtmlImage(`${BASE}/hero_run1.png`),
      run2: loadHtmlImage(`${BASE}/hero_run2.png`),
      jump: loadHtmlImage(`${BASE}/hero_jump.png`),
      slash: loadHtmlImage(`${BASE}/hero_slash.png`),
      slide: loadHtmlImage(`${BASE}/hero_slide.png`),
    };
    this.enemyImg = {
      drone: loadHtmlImage(`${BASE}/enemy_drone.png`),
      scarab: loadHtmlImage(`${BASE}/enemy_scarab.png`),
      golemAstral: loadHtmlImage(`${BASE}/enemy_golem_astral.png`),
      golemWinged: loadHtmlImage(`${BASE}/enemy_golem_winged.png`),
    };
    this.stoneImg = {
      dunes: loadHtmlImage(`${BASE}/stone_dunes.png`),
      sanctum: loadHtmlImage(`${BASE}/stone_sanctum.png`),
      observatory: loadHtmlImage(`${BASE}/stone_observatory.png`),
    };
  }

  getBgTexture(worldId: WorldId): THREE.Texture {
    let tex = this.bgTexCache[worldId];
    if (!tex) {
      tex = makeThreeTexture(`${BASE}/bg_${worldId}.webp`, { srgb: true, repeatX: false });
      this.bgTexCache[worldId] = tex;
    }
    return tex;
  }

  getHeroTexture(pose: HeroPoseKey): THREE.Texture {
    let tex = this.heroTexCache[pose];
    if (!tex) {
      tex = makeThreeTexture(`${BASE}/hero_${pose}.png`, { srgb: true, repeatX: false });
      this.heroTexCache[pose] = tex;
    }
    return tex;
  }

  getEnemyTexture(key: EnemySpriteKey): THREE.Texture {
    let tex = this.enemyTexCache[key];
    if (!tex) {
      const file =
        key === 'golemAstral'
          ? 'enemy_golem_astral.png'
          : key === 'golemWinged'
            ? 'enemy_golem_winged.png'
            : `enemy_${key}.png`;
      tex = makeThreeTexture(`${BASE}/${file}`, { srgb: true, repeatX: false });
      this.enemyTexCache[key] = tex;
    }
    return tex;
  }

  getStoneTexture(worldId: WorldId): THREE.Texture {
    let tex = this.stoneTexCache[worldId];
    if (!tex) {
      tex = makeThreeTexture(`${BASE}/stone_${worldId}.png`, { srgb: true, repeatX: true });
      this.stoneTexCache[worldId] = tex;
    }
    return tex;
  }

  getStoneNormalTexture(worldId: WorldId): THREE.Texture {
    let tex = this.stoneNormCache[worldId];
    if (!tex) {
      tex = makeThreeTexture(`${BASE}/stone_norm_${worldId}.webp`, { srgb: false, repeatX: true });
      this.stoneNormCache[worldId] = tex;
    }
    return tex;
  }

  preloadThreeTextures(): void {
    const worlds: WorldId[] = ['dunes', 'sanctum', 'observatory'];
    const poses: HeroPoseKey[] = ['idle', 'run1', 'run2', 'jump', 'slash', 'slide'];
    const enemies: EnemySpriteKey[] = ['drone', 'scarab', 'golemAstral', 'golemWinged'];
    for (const w of worlds) {
      this.getBgTexture(w);
      this.getStoneTexture(w);
      this.getStoneNormalTexture(w);
    }
    for (const p of poses) this.getHeroTexture(p);
    for (const e of enemies) this.getEnemyTexture(e);
  }
}

let sharedBank: ArtAssetBank | null = null;

export function getArtAssets(): ArtAssetBank {
  if (!sharedBank) {
    sharedBank = new ArtAssetBank();
  }
  return sharedBank;
}
