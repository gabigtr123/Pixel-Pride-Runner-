import { ODYSSEY_STORAGE_KEY } from './constants';
import type { BossKind } from './types';

export { ODYSSEY_STORAGE_KEY } from './constants';

export interface OdysseyStage {
  stage: number;
  name: string;
  biomeIndex: number;
  seed: number;
  boss: BossKind;
  targetScore: number;
  lengthMeters: number;
  mechanicHint: string;
}

export interface OdysseyProgress {
  stars: number[]; // length 8, each 0..3
  odysseyPlusUnlocked: boolean;
}

export const ODYSSEY_STAGE_COUNT = 8;

export const ODYSSEY_STAGES: readonly OdysseyStage[] = [
  {
    stage: 1,
    name: 'HIGHLAND MEADOWS',
    biomeIndex: 0,
    seed: 60101,
    boss: 'beetle',
    targetScore: 1500,
    lengthMeters: 400,
    mechanicHint: 'JUMP & STOMP',
  },
  {
    stage: 2,
    name: 'PYRAMID CANYON',
    biomeIndex: 1,
    seed: 60202,
    boss: 'golem',
    targetScore: 2200,
    lengthMeters: 400,
    mechanicHint: 'SPRING PADS & SLAM',
  },
  {
    stage: 3,
    name: 'STARLIGHT CITY',
    biomeIndex: 2,
    seed: 60303,
    boss: 'drone',
    targetScore: 3000,
    lengthMeters: 400,
    mechanicHint: 'SWOOPERS & AIR DASH',
  },
  {
    stage: 4,
    name: 'CRYSTAL PEAKS',
    biomeIndex: 3,
    seed: 60404,
    boss: 'wyrm',
    targetScore: 3800,
    lengthMeters: 400,
    mechanicHint: 'MOVING PLATFORMS',
  },
  {
    stage: 5,
    name: 'CYBER SKYWAY',
    biomeIndex: 6,
    seed: 60505,
    boss: 'drone',
    targetScore: 4500,
    lengthMeters: 400,
    mechanicHint: 'CRUMBLING & SPEED',
  },
  {
    stage: 6,
    name: 'SUNKEN ATLANTIS',
    biomeIndex: 7,
    seed: 60606,
    boss: 'kraken',
    targetScore: 5200,
    lengthMeters: 420,
    mechanicHint: 'BUBBLE GEYSERS',
  },
  {
    stage: 7,
    name: 'CLOCKWORK SKYSHIP',
    biomeIndex: 8,
    seed: 60707,
    boss: 'automaton',
    targetScore: 6000,
    lengthMeters: 420,
    mechanicHint: 'ZIP-RAILS & GEARS',
  },
  {
    stage: 8,
    name: 'ASTRAL CITADEL',
    biomeIndex: 9,
    seed: 60808,
    boss: 'omega',
    targetScore: 7500,
    lengthMeters: 450,
    mechanicHint: 'WIND GUSTS & OMEGA',
  },
] as const;

export function getOdysseyStage(stage: number): OdysseyStage {
  const idx = Math.max(0, Math.min(ODYSSEY_STAGES.length - 1, Math.round(stage) - 1));
  return ODYSSEY_STAGES[idx];
}

export function computeStageStars(
  cleared: boolean,
  score: number,
  targetScore: number,
  hitsTaken: number,
  starCoins: number,
): number {
  if (!cleared) return 0;
  let stars = 1;
  if (score >= targetScore || hitsTaken <= 1) {
    stars += 1;
  }
  if (starCoins >= 3) {
    stars += 1;
  }
  return stars;
}

export function createDefaultOdysseyProgress(): OdysseyProgress {
  return {
    stars: [0, 0, 0, 0, 0, 0, 0, 0],
    odysseyPlusUnlocked: false,
  };
}

export function isStageUnlocked(progress: OdysseyProgress, stage: number): boolean {
  const s = Math.round(stage);
  if (s <= 1) return s === 1;
  if (s > ODYSSEY_STAGE_COUNT) return false;
  return (progress.stars[s - 2] ?? 0) >= 1;
}

export function recordOdysseyStageResult(
  progress: OdysseyProgress,
  stage: number,
  starsEarned: number,
  omegaCleared = false,
): OdysseyProgress {
  const idx = Math.round(stage) - 1;
  if (idx < 0 || idx >= ODYSSEY_STAGE_COUNT) return progress;
  const clampedStars = Math.max(0, Math.min(3, Math.round(starsEarned)));
  const nextStars = Array.from({ length: ODYSSEY_STAGE_COUNT }, (_, i) => progress.stars[i] ?? 0);
  nextStars[idx] = Math.max(nextStars[idx], clampedStars);
  const odysseyPlusUnlocked =
    progress.odysseyPlusUnlocked || omegaCleared || (idx === ODYSSEY_STAGE_COUNT - 1 && clampedStars >= 1);
  return {
    stars: nextStars,
    odysseyPlusUnlocked,
  };
}

export function getTotalOdysseyStars(progress: OdysseyProgress): number {
  let total = 0;
  for (let i = 0; i < ODYSSEY_STAGE_COUNT; i++) {
    total += Math.max(0, Math.min(3, Math.round(progress.stars[i] ?? 0)));
  }
  return total;
}

function safeStarInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(3, Math.round(value)));
}

export function loadOdysseyProgress(): OdysseyProgress {
  try {
    const raw = window.localStorage.getItem(ODYSSEY_STORAGE_KEY);
    if (!raw) return createDefaultOdysseyProgress();
    const parsed = JSON.parse(raw) as Partial<OdysseyProgress>;
    const stars = Array.from({ length: ODYSSEY_STAGE_COUNT }, (_, i) =>
      Array.isArray(parsed.stars) ? safeStarInt(parsed.stars[i]) : 0,
    );
    return {
      stars,
      odysseyPlusUnlocked: Boolean(parsed.odysseyPlusUnlocked) || stars[ODYSSEY_STAGE_COUNT - 1] >= 1,
    };
  } catch {
    return createDefaultOdysseyProgress();
  }
}

export function saveOdysseyProgress(progress: OdysseyProgress): void {
  try {
    window.localStorage.setItem(ODYSSEY_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage failures
  }
}
