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
  highlands: './art/bg-highlands.webp',
  canyon: './art/bg-canyon.webp',
  starlight: './art/bg-starlight.webp',
  dawn: './art/bg-dawn.webp',
  winter: './art/bg-winter.webp',
  volcanic: './art/bg-volcanic.webp',
  neon: './art/bg-neon.webp',
  atlantis: './art/bg-atlantis.webp',
  clockwork: './art/bg-clockwork.webp',
  astral: './art/bg-astral.webp',
};

export const CLOUDS_LAYER_PATH = './art/layers/clouds.webp';

export function getParallaxLayerPath(id: BackdropId, plane: ParallaxPlane): string {
  return `./art/layers/${id}-${plane}.webp`;
}

const layerCache = new Map<string, HTMLImageElement>();
const failedKeys = new Set<string>();

function loadCachedImage(key: string, path: string): HTMLImageElement | null {
  if (typeof Image === 'undefined' || failedKeys.has(key)) return null;
  let img = layerCache.get(key);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onerror = () => {
      failedKeys.add(key);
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
  const biomeIdx = ((state.zoneIndex % BIOMES.length) + BIOMES.length) % BIOMES.length;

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

/** Legacy helper preserved for backwards compatibility; returns midground parallax layer. */
export function getBackdropImage(id: BackdropId): HTMLImageElement | null {
  return getParallaxLayerImage(id, 'mid');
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
