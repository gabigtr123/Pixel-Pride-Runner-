import { wrapIndex } from './codec';
import { BIOMES } from './constants';
import type { GameState } from './types';

export type BackdropId =
  | 'highlands'
  | 'canyon'
  | 'starlight'
  | 'dawn'
  | 'winter'
  | 'volcanic'
  | 'neon'
  | 'atlantis'
  | 'clockwork'
  | 'astral';

export type ParallaxPlane = 'far' | 'mid' | 'near';

export const BACKDROP_PATHS: Record<BackdropId, string> = {
  highlands: './art/layers/highlands-mid.webp',
  canyon: './art/layers/canyon-mid.webp',
  starlight: './art/layers/starlight-mid.webp',
  dawn: './art/layers/dawn-mid.webp',
  winter: './art/layers/winter-mid.webp',
  volcanic: './art/layers/volcanic-mid.webp',
  neon: './art/layers/neon-mid.webp',
  atlantis: './art/layers/atlantis-mid.webp',
  clockwork: './art/layers/clockwork-mid.webp',
  astral: './art/layers/astral-mid.webp',
};

export const CLOUDS_LAYER_PATH = './art/layers/clouds.webp';

export function getParallaxLayerPath(id: BackdropId, plane: ParallaxPlane): string {
  return `./art/layers/${id}-${plane}.webp`;
}

const FAILED_RETRY_MS = 15_000;
const layerCache = new Map<string, HTMLImageElement>();
const failedUntil = new Map<string, number>();

function loadCachedImage(key: string, path: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const retryAt = failedUntil.get(key);
  if (retryAt !== undefined && Date.now() < retryAt) return null;
  let img = layerCache.get(key);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onerror = () => {
      layerCache.delete(key);
      failedUntil.set(key, Date.now() + FAILED_RETRY_MS);
    };
    img.onload = () => {
      failedUntil.delete(key);
    };
    img.src = path;
    layerCache.set(key, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function resolveBackdropId(
  state: Pick<GameState, 'level' | 'zoneIndex'>,
  winterTheme = false,
  christmasTheme = false,
  neonTheme = false,
): BackdropId {
  if (neonTheme) return 'neon';
  if (christmasTheme || winterTheme) return 'winter';

  const worldIdx = Math.max(0, state.level - 1) % 8;
  const biomeIdx = wrapIndex(state.zoneIndex, BIOMES.length);

  if (biomeIdx === 7 || (biomeIdx < 6 && worldIdx === 5)) return 'atlantis';
  if (biomeIdx === 8 || (biomeIdx < 6 && worldIdx === 6)) return 'clockwork';
  if (biomeIdx === 9 || (biomeIdx < 6 && worldIdx === 7)) return 'astral';
  if (biomeIdx === 6 || (biomeIdx < 6 && worldIdx === 4)) return 'neon';
  if (biomeIdx === 5) return 'volcanic';
  if (biomeIdx === 4) return 'winter';
  if (biomeIdx === 3) return 'dawn';
  if (biomeIdx === 2) return 'starlight';
  if (biomeIdx === 1) return 'canyon';
  return 'highlands';
}

export function getParallaxLayerImage(
  id: BackdropId,
  plane: ParallaxPlane,
): HTMLImageElement | null {
  return loadCachedImage(`${id}:${plane}`, getParallaxLayerPath(id, plane));
}

export function getCloudsLayerImage(): HTMLImageElement | null {
  return loadCachedImage('__clouds__', CLOUDS_LAYER_PATH);
}

export function preloadBackdrops(): void {
  if (typeof Image === 'undefined') return;
  getCloudsLayerImage();
  const planes: ParallaxPlane[] = ['far', 'mid', 'near'];
  (Object.keys(BACKDROP_PATHS) as BackdropId[]).forEach((id) => {
    for (let i = 0; i < planes.length; i++) {
      getParallaxLayerImage(id, planes[i]);
    }
  });
}
