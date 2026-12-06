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

const MODE_ORDER: readonly GameMode[] = ['endless', 'daily', 'hardcore', 'bossRush', 'odyssey'];
const HERO_ORDER: readonly CharacterId[] = [
  'stride',
  'lily',
  'knight',
  'ninja',
  'astro',
  'volt',
  'golem',
  'custom',
];

const B64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const B64URL_DECODE_TABLE: Int8Array = (() => {
  const table = new Int8Array(128).fill(-1);
  for (let i = 0; i < B64URL_ALPHABET.length; i++) {
    table[B64URL_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

function computeChecksum(bytes: Uint8Array): number {
  let h = 0xffff;
  for (let i = 0; i < 12; i++) {
    h = h ^ (bytes[i] & 0xff);
    h = (h * 31 + 0x9e37) & 0xffff;
  }
  return h;
}

function encodeBase64UrlNoPad(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  const len = bytes.length;
  while (i + 2 < len) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out +=
      B64URL_ALPHABET[(n >>> 18) & 63] +
      B64URL_ALPHABET[(n >>> 12) & 63] +
      B64URL_ALPHABET[(n >>> 6) & 63] +
      B64URL_ALPHABET[n & 63];
    i += 3;
  }
  const rem = len - i;
  if (rem === 1) {
    const n = bytes[i] << 16;
    out += B64URL_ALPHABET[(n >>> 18) & 63] + B64URL_ALPHABET[(n >>> 12) & 63];
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out +=
      B64URL_ALPHABET[(n >>> 18) & 63] +
      B64URL_ALPHABET[(n >>> 12) & 63] +
      B64URL_ALPHABET[(n >>> 6) & 63];
  }
  return out;
}

function decodeBase64UrlNoPad(str: string, expectedBytes: number): Uint8Array | null {
  const expectedChars = Math.ceil((expectedBytes * 4) / 3);
  if (str.length !== expectedChars) return null;

  const vals = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 128) return null;
    const v = B64URL_DECODE_TABLE[code];
    if (v < 0) return null;
    vals[i] = v;
  }

  const out = new Uint8Array(expectedBytes);
  let vi = 0;
  let oi = 0;
  while (vi + 3 < vals.length) {
    const n = (vals[vi] << 18) | (vals[vi + 1] << 12) | (vals[vi + 2] << 6) | vals[vi + 3];
    out[oi++] = (n >>> 16) & 0xff;
    out[oi++] = (n >>> 8) & 0xff;
    out[oi++] = n & 0xff;
    vi += 4;
  }
  const remChars = vals.length - vi;
  if (remChars === 2) {
    if ((vals[vi + 1] & 0x0f) !== 0) return null;
    const n = (vals[vi] << 18) | (vals[vi + 1] << 12);
    out[oi++] = (n >>> 16) & 0xff;
  } else if (remChars === 3) {
    if ((vals[vi + 2] & 0x03) !== 0) return null;
    const n = (vals[vi] << 18) | (vals[vi + 1] << 12) | (vals[vi + 2] << 6);
    out[oi++] = (n >>> 16) & 0xff;
    out[oi++] = (n >>> 8) & 0xff;
  } else if (remChars !== 0) {
    return null;
  }

  return oi === expectedBytes ? out : null;
}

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

  const checksum = computeChecksum(bytes);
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

  const expectedChecksum = computeChecksum(bytes);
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
