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
 * 5-band crisp cel-shading gradient map for THREE.MeshToonMaterial.
 * Keeps dark armor midtones readable while giving curved plates a bright specular band.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  const data = new Uint8Array([68, 118, 172, 222, 255]);
  const tex = new THREE.DataTexture(data, 5, 1, THREE.RedFormat);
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

export interface CharacterMaterialOptions {
  emissive?: string | number;
  emissiveIntensity?: number;
  rimColor?: string | number;
  rimStrength?: number;
  doubleSide?: boolean;
}

/**
 * Stylized character cel-shading material with an injected stepped Fresnel rim highlight.
 * Ensures sculpted bevels, armor plates, hoods, horns, and capes pop cleanly off dark walls.
 */
export function createCharacterMaterial(
  color: string | number,
  options?: CharacterMaterialOptions
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
    side: options?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });

  const rimColor = new THREE.Color(options?.rimColor ?? '#FFDDA8');
  const rimStrength = options?.rimStrength ?? 0.36;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRimColor;
uniform float uRimStrength;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float fresnelRim = 1.0 - clamp( abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 0.0, 1.0 );
float celRim = smoothstep( 0.54, 0.74, fresnelRim );
outgoingLight += uRimColor * ( celRim * uRimStrength );
#include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'stride-cel-rim-v1';

  return mat;
}

/**
 * Creates a smooth-normal-extruded BackSide ink outline mesh for any BufferGeometry.
 * Eliminates blobby stretched corners on extruded blades, shields, lathed armor & cylinders.
 * Caller owns disposal of the returned mesh's geometry and material via track().
 */
export function createSmoothOutlineMesh(
  sourceGeo: THREE.BufferGeometry,
  thickness = 0.015,
  color = '#0B0714'
): THREE.Mesh {
  const geo = sourceGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;

  // Accumulate averaged smooth normals per quantized vertex position so split hard edges stay watertight
  const accum = new Map<string, [number, number, number]>();
  for (let i = 0; i < posAttr.count; i++) {
    const key = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const prev = accum.get(key);
    if (prev) {
      prev[0] += nx;
      prev[1] += ny;
      prev[2] += nz;
    } else {
      accum.set(key, [nx, ny, nz]);
    }
  }

  for (const val of accum.values()) {
    const len = Math.hypot(val[0], val[1], val[2]);
    if (len > 1e-6) {
      val[0] /= len;
      val[1] /= len;
      val[2] /= len;
    }
  }

  for (let i = 0; i < posAttr.count; i++) {
    const key = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
    const sn = accum.get(key);
    if (sn) {
      posAttr.setXYZ(
        i,
        posAttr.getX(i) + sn[0] * thickness,
        posAttr.getY(i) + sn[1] * thickness,
        posAttr.getZ(i) + sn[2] * thickness
      );
    }
  }
  posAttr.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Legacy-compatible helper delegating to smooth normal extrusion outlines.
 * Pass a thickness (or small scale value > 1.0 which is mapped to thickness).
 */
export function addOutlineMesh(
  geo: THREE.BufferGeometry,
  thicknessOrScale = 0.015,
  color = '#0B0714'
): THREE.Mesh {
  const thickness = thicknessOrScale > 0.5 ? (thicknessOrScale - 1.0) * 0.22 : thicknessOrScale;
  return createSmoothOutlineMesh(geo, Math.max(0.01, thickness), color);
}
