import {
  BEST_DISTANCE_STORAGE_KEY,
  BEST_SCORE_STORAGE_KEY,
  CHARACTER_STORAGE_KEY,
  MODE_BEST_SCORES_STORAGE_KEY,
  MUTED_STORAGE_KEY,
} from './constants';
import type { CharacterId, GameMode } from './types';

export const TOUCH_CONTROLS_STORAGE_KEY = 'pixel_stride_touch_controls';

export function readStorage(key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage failures in sandboxed frames
  }
}

export function loadBestScore(): number {
  const raw = readStorage(BEST_SCORE_STORAGE_KEY);
  const parsed = raw ? parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function saveBestScore(score: number): void {
  writeStorage(BEST_SCORE_STORAGE_KEY, String(Math.round(score)));
}

export function loadBestDistance(): number {
  const raw = readStorage(BEST_DISTANCE_STORAGE_KEY);
  const parsed = raw ? parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function saveBestDistance(distance: number): void {
  writeStorage(BEST_DISTANCE_STORAGE_KEY, String(Math.floor(distance)));
}

export function loadModeBestScores(legacyBest: number): Record<GameMode, number> {
  const base: Record<GameMode, number> = {
    endless: 0,
    daily: 0,
    hardcore: 0,
    bossRush: 0,
    odyssey: 0,
  };
  try {
    const raw = readStorage(MODE_BEST_SCORES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<GameMode, unknown>>;
      const safe = (v: unknown) =>
        typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
      base.endless = safe(parsed.endless);
      base.daily = safe(parsed.daily);
      base.hardcore = safe(parsed.hardcore);
      base.bossRush = safe(parsed.bossRush);
      base.odyssey = safe(parsed.odyssey);
    }
  } catch {
    // Ignore storage parse failures
  }
  if (
    base.endless === 0 &&
    base.daily === 0 &&
    base.hardcore === 0 &&
    base.bossRush === 0 &&
    base.odyssey === 0 &&
    legacyBest > 0
  ) {
    base.endless = Math.floor(legacyBest);
  }
  return base;
}

export function saveModeBestScores(scores: Record<GameMode, number>): void {
  writeStorage(MODE_BEST_SCORES_STORAGE_KEY, JSON.stringify(scores));
}

export function loadMuted(): boolean {
  return readStorage(MUTED_STORAGE_KEY) === '1';
}

export function saveMuted(muted: boolean): void {
  writeStorage(MUTED_STORAGE_KEY, muted ? '1' : '0');
}

export function loadCharacter(): CharacterId {
  const raw = readStorage(CHARACTER_STORAGE_KEY);
  if (raw === 'lily' || raw === 'lacramioara') return 'lily';
  if (
    raw === 'knight' ||
    raw === 'ninja' ||
    raw === 'astro' ||
    raw === 'volt' ||
    raw === 'golem' ||
    raw === 'custom'
  ) {
    return raw;
  }
  return 'stride';
}

export function saveCharacter(id: CharacterId): void {
  writeStorage(CHARACTER_STORAGE_KEY, id);
}

export function loadTouchControlsPref(): boolean {
  return readStorage(TOUCH_CONTROLS_STORAGE_KEY) !== '0';
}

export function saveTouchControlsPref(show: boolean): void {
  writeStorage(TOUCH_CONTROLS_STORAGE_KEY, show ? '1' : '0');
}
