import * as THREE from 'three';
import type { RoomTemplate } from '../core/types.ts';

export interface Biome3DTheme {
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  stonePrimary: string;
  stoneAlt: string;
  stoneTrim: string;
  backWall: string;
  woodBridge: string;
  torchLight: string;
  sunDisc: string;
  spireColor: string;
}

export const BIOME_THEMES: Record<RoomTemplate['biomeTone'], Biome3DTheme> = {
  sunset: {
    skyTop: '#261838',
    skyBottom: '#D9734E',
    fogColor: '#3A213B',
    fogDensity: 0.017,
    sunColor: '#FFD699',
    sunIntensity: 2.3,
    hemiSky: '#F09D78',
    hemiGround: '#24152E',
    stonePrimary: '#634452',
    stoneAlt: '#523645',
    stoneTrim: '#B57B5C',
    backWall: '#312033',
    woodBridge: '#7D4E38',
    torchLight: '#FF9E44',
    sunDisc: '#FFE6A8',
    spireColor: '#3D223C',
  },
  twilight: {
    skyTop: '#12132B',
    skyBottom: '#4C366B',
    fogColor: '#1E1A3B',
    fogDensity: 0.018,
    sunColor: '#C2D4FF',
    sunIntensity: 2.0,
    hemiSky: '#8E88CC',
    hemiGround: '#141126',
    stonePrimary: '#464266',
    stoneAlt: '#383454',
    stoneTrim: '#7B77A8',
    backWall: '#221E38',
    woodBridge: '#5C444D',
    torchLight: '#FF8552',
    sunDisc: '#E6F0FF',
    spireColor: '#251E42',
  },
  sanctum: {
    skyTop: '#0E2433',
    skyBottom: '#3E8E8C',
    fogColor: '#173645',
    fogDensity: 0.016,
    sunColor: '#B8FFF2',
    sunIntensity: 2.1,
    hemiSky: '#7CE8D8',
    hemiGround: '#11222E',
    stonePrimary: '#3C6270',
    stoneAlt: '#2E4F5C',
    stoneTrim: '#78B8AD',
    backWall: '#1B3440',
    woodBridge: '#59635E',
    torchLight: '#5CF2D6',
    sunDisc: '#E3FFFA',
    spireColor: '#1E404D',
  },
  throne: {
    skyTop: '#1F0D1E',
    skyBottom: '#9E383B',
    fogColor: '#2B1324',
    fogDensity: 0.016,
    sunColor: '#FFBA7A',
    sunIntensity: 2.4,
    hemiSky: '#E67A6E',
    hemiGround: '#1C0D1A',
    stonePrimary: '#543542',
    stoneAlt: '#422834',
    stoneTrim: '#D6994B',
    backWall: '#291724',
    woodBridge: '#6E3B34',
    torchLight: '#FF7038',
    sunDisc: '#FFD480',
    spireColor: '#36182A',
  },
};

let cachedGradientMap: THREE.DataTexture | null = null;

/**
 * 4-band crisp cel-shading gradient map for THREE.MeshToonMaterial.
 * Gives every 3D low-poly mesh clean hand-crafted stylized lighting bands.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  const data = new Uint8Array([72, 138, 204, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

export function createToonMaterial(
  color: string | number,
  options?: { emissive?: string | number; emissiveIntensity?: number }
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
  });
}

/**
 * Adds a subtle inverted-hull dark cel outline around key hero/enemy/boss meshes
 * so 3D low-poly characters read crisply against any background.
 */
export function addOutlineMesh(
  geo: THREE.BufferGeometry,
  scale = 1.07,
  color = '#0D0816'
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(scale);
  return mesh;
}
