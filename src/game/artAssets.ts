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

const imageCache = new Map<BackdropId, HTMLImageElement>();
const failedSet = new Set<BackdropId>();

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

export function getBackdropImage(id: BackdropId): HTMLImageElement | null {
  if (typeof Image === 'undefined' || failedSet.has(id)) return null;
  let img = imageCache.get(id);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onerror = () => {
      failedSet.add(id);
    };
    img.src = BACKDROP_PATHS[id];
    imageCache.set(id, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function preloadBackdrops(): void {
  if (typeof Image === 'undefined') return;
  (Object.keys(BACKDROP_PATHS) as BackdropId[]).forEach((id) => {
    getBackdropImage(id);
  });
}
