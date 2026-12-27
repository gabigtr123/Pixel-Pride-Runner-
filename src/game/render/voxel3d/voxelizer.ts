import type { PixelGrid } from '../../sprites';
import { parseHexRgb } from './math3d';

export interface VoxelSpan {
  /** Center X in normalized sprite pixels (0..width) */
  cx: number;
  /** Center Y in upward pixel space (0 = bottom of sprite, height = top) */
  cy: number;
  /** Center Z offset in voxel depth units (usually 0) */
  cz: number;
  /** Span dimensions */
  sx: number;
  sy: number;
  sz: number;
  /** Base linear-ish RGB [0..1] */
  r: number;
  g: number;
  b: number;
  /** Emissive intensity [0..1] for glowing visors, eyes, gems, neon */
  emissive: number;
  /** Specular glossiness [0..1] */
  gloss: number;
}

export interface VoxelSpriteModel {
  width: number;
  height: number;
  maxDepth: number;
  spans: readonly VoxelSpan[];
}

export interface VoxelExtrudeProfile {
  /** Minimum thickness in voxels for silhouette edge pixels */
  edgeDepth: number;
  /** Maximum inflated thickness in voxels for interior core pixels */
  coreDepth: number;
  /** Base specular glossiness */
  gloss: number;
  /** Palette keys treated as bright/emissive accents (e.g. visor, eyes, core) */
  emissiveKeys?: string;
}

export const HERO_VOXEL_PROFILE: VoxelExtrudeProfile = {
  edgeDepth: 2.0,
  coreDepth: 5.2,
  gloss: 0.28,
  emissiveKeys: 'VEG',
};

export const BOSS_VOXEL_PROFILE: VoxelExtrudeProfile = {
  edgeDepth: 3.0,
  coreDepth: 8.5,
  gloss: 0.42,
  emissiveKeys: 'EYGCA',
};

export const PET_VOXEL_PROFILE: VoxelExtrudeProfile = {
  edgeDepth: 1.8,
  coreDepth: 4.2,
  gloss: 0.35,
  emissiveKeys: 'EY',
};

export const HAZARD_VOXEL_PROFILE: VoxelExtrudeProfile = {
  edgeDepth: 2.2,
  coreDepth: 5.4,
  gloss: 0.38,
  emissiveKeys: 'ERY',
};

export const PICKUP_VOXEL_PROFILE: VoxelExtrudeProfile = {
  edgeDepth: 2.0,
  coreDepth: 3.6,
  gloss: 0.72,
  emissiveKeys: 'YWGCM',
};

const modelCache = new WeakMap<
  PixelGrid,
  WeakMap<Record<string, string>, Map<string, VoxelSpriteModel>>
>();

/**
 * Computes a 2-pass Manhattan distance transform from empty/transparent pixels so
 * interior torso/head pixels inflate thicker in Z than thin outline pixels.
 * Gives every 2D PixelGrid sprite a sculpted, chunky 3D Dot Game Heroes / MagicaVoxel feel!
 */
export function computePixelDepthMap(grid: PixelGrid): {
  width: number;
  height: number;
  dist: Uint8Array;
  maxDist: number;
} {
  const height = grid.length;
  let width = 0;
  for (let r = 0; r < height; r++) {
    if (grid[r].length > width) width = grid[r].length;
  }
  const dist = new Uint8Array(width * height);
  if (width === 0 || height === 0) {
    return { width, height, dist, maxDist: 0 };
  }

  const INF = 250;
  for (let r = 0; r < height; r++) {
    const line = grid[r];
    for (let c = 0; c < width; c++) {
      const ch = c < line.length ? line[c] : '.';
      const solid = ch !== '.' && ch !== ' ';
      dist[r * width + c] = solid ? INF : 0;
    }
  }

  // Forward pass (top-left -> bottom-right)
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const idx = r * width + c;
      let d = dist[idx];
      if (d === 0) continue;
      if (r === 0 || c === 0 || r === height - 1 || c === width - 1) {
        d = 1;
      }
      if (r > 0) {
        const up = dist[(r - 1) * width + c] + 1;
        if (up < d) d = up;
      }
      if (c > 0) {
        const left = dist[idx - 1] + 1;
        if (left < d) d = left;
      }
      dist[idx] = d;
    }
  }

  // Backward pass (bottom-right -> top-left)
  let maxDist = 0;
  for (let r = height - 1; r >= 0; r--) {
    for (let c = width - 1; c >= 0; c--) {
      const idx = r * width + c;
      let d = dist[idx];
      if (d === 0) continue;
      if (r < height - 1) {
        const down = dist[(r + 1) * width + c] + 1;
        if (down < d) d = down;
      }
      if (c < width - 1) {
        const right = dist[idx + 1] + 1;
        if (right < d) d = right;
      }
      dist[idx] = d;
      if (d > maxDist) maxDist = d;
    }
  }

  return { width, height, dist, maxDist };
}

function quantizeDepth(
  distVal: number,
  maxDist: number,
  edgeDepth: number,
  coreDepth: number,
): number {
  if (maxDist <= 1) return edgeDepth;
  const t = Math.max(0, Math.min(1, (distVal - 1) / Math.max(1, maxDist - 1)));
  // Smooth rounded dome profile sqrt(t) for natural 3D volume
  const curved = Math.sqrt(t);
  const raw = edgeDepth + (coreDepth - edgeDepth) * curved;
  return Math.round(raw * 2) * 0.5;
}

/**
 * Converts a 2D PixelGrid + palette into a cached, greedy-meshed, distance-inflated 3D voxel model.
 * Horizontal runs of identical (char, quantizedDepth) merge into single 3D spans, cutting instance count by ~65%.
 */
export function buildVoxelSpriteModel(
  grid: PixelGrid,
  palette: Record<string, string>,
  profile: VoxelExtrudeProfile = HERO_VOXEL_PROFILE,
): VoxelSpriteModel {
  let palMap = modelCache.get(grid);
  if (!palMap) {
    palMap = new WeakMap();
    modelCache.set(grid, palMap);
  }
  let profMap = palMap.get(palette);
  if (!profMap) {
    profMap = new Map();
    palMap.set(palette, profMap);
  }
  const profKey = `${profile.edgeDepth}:${profile.coreDepth}:${profile.gloss}:${profile.emissiveKeys ?? ''}`;
  const existing = profMap.get(profKey);
  if (existing) return existing;

  const { width, height, dist, maxDist } = computePixelDepthMap(grid);
  const spans: VoxelSpan[] = [];
  const emissiveSet = profile.emissiveKeys ?? '';

  for (let r = 0; r < height; r++) {
    const line = grid[r];
    const rowY = height - 1 - r + 0.5; // Bottom row is y = 0.5, top row is height - 0.5
    let c = 0;
    while (c < width) {
      const ch = c < line.length ? line[c] : '.';
      if (ch === '.' || ch === ' ') {
        c++;
        continue;
      }
      const colorHex = palette[ch];
      if (!colorHex) {
        c++;
        continue;
      }
      const d0 = dist[r * width + c];
      const depth = quantizeDepth(d0, maxDist, profile.edgeDepth, profile.coreDepth);

      // Greedy horizontal merge of adjacent identical color + depth pixels
      let endC = c + 1;
      while (endC < width) {
        const nextCh = endC < line.length ? line[endC] : '.';
        if (nextCh !== ch) break;
        const nextDepth = quantizeDepth(
          dist[r * width + endC],
          maxDist,
          profile.edgeDepth,
          profile.coreDepth,
        );
        if (nextDepth !== depth) break;
        endC++;
      }

      const spanW = endC - c;
      const rgb = parseHexRgb(colorHex);
      const lum = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
      const isEmissiveChar = emissiveSet.includes(ch) && lum > 0.45;
      const isOutline = ch === 'K' || lum < 0.12;

      spans.push({
        cx: c + spanW * 0.5,
        cy: rowY,
        cz: 0,
        sx: spanW,
        sy: 1.0,
        sz: isOutline ? Math.max(1.5, depth * 0.85) : depth,
        r: rgb.r,
        g: rgb.g,
        b: rgb.b,
        emissive: isEmissiveChar ? 0.55 : 0.0,
        gloss: isOutline ? 0.08 : isEmissiveChar ? 0.7 : profile.gloss,
      });

      c = endC;
    }
  }

  const model: VoxelSpriteModel = {
    width,
    height,
    maxDepth: profile.coreDepth,
    spans,
  };
  profMap.set(profKey, model);
  return model;
}
