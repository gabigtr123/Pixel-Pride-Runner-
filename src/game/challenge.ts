import {
  computeShareChecksum,
  decodeBase64UrlNoPad,
  encodeBase64UrlNoPad,
  HERO_ORDER,
  MODE_ORDER,
} from './codec';
import type { CharacterId, GameMode } from './types';

export interface ChallengeSpec {
  seed: number;
  mode: GameMode;
  startLevel: number;
  hero: CharacterId;
  targetScore: number;
}

export const CHALLENGE_CODE_PREFIX = 'PS5C-';
export const CHALLENGE_CODE_VERSION = 1;

export function encodeChallengeCode(spec: ChallengeSpec): string {
  const seed = (Number.isFinite(spec.seed) ? Math.trunc(spec.seed) : 0) >>> 0;
  const modeCode = MODE_ORDER.indexOf(spec.mode);
  const safeModeCode = modeCode >= 0 ? modeCode : 0;
  const startLevel = Math.max(1, Math.min(8, Math.round(spec.startLevel || 1)));
  const heroCode = HERO_ORDER.indexOf(spec.hero);
  const safeHeroCode = heroCode >= 0 ? heroCode : 0;
  const targetScore = Math.max(0, Math.min(0xffffffff, Math.floor(spec.targetScore || 0))) >>> 0;

  const bytes = new Uint8Array(14);
  bytes[0] = CHALLENGE_CODE_VERSION;
  bytes[1] = (seed >>> 24) & 0xff;
  bytes[2] = (seed >>> 16) & 0xff;
  bytes[3] = (seed >>> 8) & 0xff;
  bytes[4] = seed & 0xff;
  bytes[5] = safeModeCode;
  bytes[6] = startLevel;
  bytes[7] = safeHeroCode;
  bytes[8] = (targetScore >>> 24) & 0xff;
  bytes[9] = (targetScore >>> 16) & 0xff;
  bytes[10] = (targetScore >>> 8) & 0xff;
  bytes[11] = targetScore & 0xff;

  const checksum = computeShareChecksum(bytes, 12);
  bytes[12] = (checksum >>> 8) & 0xff;
  bytes[13] = checksum & 0xff;

  return CHALLENGE_CODE_PREFIX + encodeBase64UrlNoPad(bytes);
}

export function decodeChallengeCode(code: string): ChallengeSpec | null {
  if (typeof code !== 'string') return null;
  const trimmed = code.trim();
  if (!trimmed.startsWith(CHALLENGE_CODE_PREFIX)) return null;
  const payload = trimmed.slice(CHALLENGE_CODE_PREFIX.length);
  const bytes = decodeBase64UrlNoPad(payload, 14);
  if (!bytes) return null;

  if (bytes[0] !== CHALLENGE_CODE_VERSION) return null;

  const expectedChecksum = computeShareChecksum(bytes, 12);
  const actualChecksum = ((bytes[12] << 8) | bytes[13]) & 0xffff;
  if (expectedChecksum !== actualChecksum) return null;

  const modeCode = bytes[5];
  const startLevel = bytes[6];
  const heroCode = bytes[7];
  if (modeCode >= MODE_ORDER.length) return null;
  if (startLevel < 1 || startLevel > 8) return null;
  if (heroCode >= HERO_ORDER.length) return null;

  const seed =
    (((bytes[1] << 24) >>> 0) | (bytes[2] << 16) | (bytes[3] << 8) | bytes[4]) >>> 0;
  const targetScore =
    (((bytes[8] << 24) >>> 0) | (bytes[9] << 16) | (bytes[10] << 8) | bytes[11]) >>> 0;

  return {
    seed,
    mode: MODE_ORDER[modeCode],
    startLevel,
    hero: HERO_ORDER[heroCode],
    targetScore,
  };
}

/**
 * Deterministic 32-bit PRNG (Mulberry32) for seeded Challenge runs.
 */
export function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
