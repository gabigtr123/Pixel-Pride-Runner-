import { GHOST_MAX_FRAMES, GHOST_SAMPLE_INTERVAL, GHOST_STORAGE_KEY, GROUND_Y } from './constants';
import type { CharacterId, GameMode } from './types';

export { GHOST_STORAGE_KEY } from './constants';

export const GHOST_CODE_PREFIX = 'PS6G-';
export const GHOST_CODE_VERSION = 1;

export interface GhostKeyframe {
  deltaDistStep: number; // 0..255 (0.2m units)
  heightStep: number; // 0..63 (4px steps above GROUND_Y)
  ducking: boolean;
  special: boolean;
}

export interface GhostData {
  seed: number;
  mode: GameMode;
  stageOrLevel: number; // 1..8
  hero: CharacterId;
  finalDistance: number; // 0..65535
  frames: GhostKeyframe[]; // 0..600 (5Hz)
}

export interface GhostSample {
  distanceMeters: number;
  heightAboveGroundPx: number;
  feetY: number;
  ducking: boolean;
  special: boolean;
  finished: boolean;
}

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

function computeGhostChecksum(bytes: Uint8Array, payloadLen: number): number {
  let h = 0xffff;
  for (let i = 0; i < payloadLen; i++) {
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

function decodeBase64UrlNoPad(str: string): Uint8Array | null {
  if (str.length === 0) return null;
  const remChars = str.length % 4;
  if (remChars === 1) return null;

  const vals = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 128) return null;
    const v = B64URL_DECODE_TABLE[code];
    if (v < 0) return null;
    vals[i] = v;
  }

  const fullGroups = Math.floor(vals.length / 4);
  const outLen = fullGroups * 3 + (remChars === 2 ? 1 : remChars === 3 ? 2 : 0);
  const out = new Uint8Array(outLen);

  let vi = 0;
  let oi = 0;
  while (vi + 3 < vals.length) {
    const n = (vals[vi] << 18) | (vals[vi + 1] << 12) | (vals[vi + 2] << 6) | vals[vi + 3];
    out[oi++] = (n >>> 16) & 0xff;
    out[oi++] = (n >>> 8) & 0xff;
    out[oi++] = n & 0xff;
    vi += 4;
  }
  if (remChars === 2) {
    if ((vals[vi + 1] & 0x0f) !== 0) return null;
    const n = (vals[vi] << 18) | (vals[vi + 1] << 12);
    out[oi++] = (n >>> 16) & 0xff;
  } else if (remChars === 3) {
    if ((vals[vi + 2] & 0x03) !== 0) return null;
    const n = (vals[vi] << 18) | (vals[vi + 1] << 12) | (vals[vi + 2] << 6);
    out[oi++] = (n >>> 16) & 0xff;
    out[oi++] = (n >>> 8) & 0xff;
  }

  return oi === outLen ? out : null;
}

export function encodeGhostCode(data: GhostData): string {
  const seed = (Number.isFinite(data.seed) ? Math.trunc(data.seed) : 0) >>> 0;
  const modeIdx = MODE_ORDER.indexOf(data.mode);
  const modeCode = modeIdx >= 0 ? modeIdx : 0;
  const stageOrLevel = Math.max(1, Math.min(8, Math.round(data.stageOrLevel || 1)));
  const heroIdx = HERO_ORDER.indexOf(data.hero);
  const heroCode = heroIdx >= 0 ? heroIdx : 0;
  const frameCount = Math.max(0, Math.min(GHOST_MAX_FRAMES, data.frames.length));
  const finalDistance = Math.max(0, Math.min(0xffff, Math.round(data.finalDistance || 0)));

  const payloadLen = 12 + frameCount * 2;
  const bytes = new Uint8Array(payloadLen + 2);

  bytes[0] = GHOST_CODE_VERSION;
  bytes[1] = (seed >>> 24) & 0xff;
  bytes[2] = (seed >>> 16) & 0xff;
  bytes[3] = (seed >>> 8) & 0xff;
  bytes[4] = seed & 0xff;
  bytes[5] = modeCode;
  bytes[6] = stageOrLevel;
  bytes[7] = heroCode;
  bytes[8] = (frameCount >>> 8) & 0xff;
  bytes[9] = frameCount & 0xff;
  bytes[10] = (finalDistance >>> 8) & 0xff;
  bytes[11] = finalDistance & 0xff;

  for (let i = 0; i < frameCount; i++) {
    const f = data.frames[i];
    const delta = Math.max(0, Math.min(255, Math.round(f.deltaDistStep)));
    const hStep = Math.max(0, Math.min(63, Math.round(f.heightStep)));
    bytes[12 + i * 2] = delta;
    bytes[12 + i * 2 + 1] = (hStep & 0x3f) | (f.ducking ? 0x40 : 0) | (f.special ? 0x80 : 0);
  }

  const checksum = computeGhostChecksum(bytes, payloadLen);
  bytes[payloadLen] = (checksum >>> 8) & 0xff;
  bytes[payloadLen + 1] = checksum & 0xff;

  return GHOST_CODE_PREFIX + encodeBase64UrlNoPad(bytes);
}

export function decodeGhostCode(code: string): GhostData | null {
  if (typeof code !== 'string') return null;
  const trimmed = code.trim();
  if (!trimmed.startsWith(GHOST_CODE_PREFIX)) return null;
  const payload = trimmed.slice(GHOST_CODE_PREFIX.length);
  const bytes = decodeBase64UrlNoPad(payload);
  if (!bytes || bytes.length < 14) return null;

  if (bytes[0] !== GHOST_CODE_VERSION) return null;

  const frameCount = ((bytes[8] << 8) | bytes[9]) & 0xffff;
  if (frameCount > GHOST_MAX_FRAMES) return null;

  const payloadLen = 12 + frameCount * 2;
  if (bytes.length !== payloadLen + 2) return null;

  const expectedChecksum = computeGhostChecksum(bytes, payloadLen);
  const actualChecksum = ((bytes[payloadLen] << 8) | bytes[payloadLen + 1]) & 0xffff;
  if (expectedChecksum !== actualChecksum) return null;

  const modeCode = bytes[5];
  const stageOrLevel = bytes[6];
  const heroCode = bytes[7];
  if (modeCode >= MODE_ORDER.length) return null;
  if (stageOrLevel < 1 || stageOrLevel > 8) return null;
  if (heroCode >= HERO_ORDER.length) return null;

  const seed =
    (((bytes[1] << 24) >>> 0) | (bytes[2] << 16) | (bytes[3] << 8) | bytes[4]) >>> 0;
  const finalDistance = ((bytes[10] << 8) | bytes[11]) & 0xffff;

  const frames: GhostKeyframe[] = [];
  for (let i = 0; i < frameCount; i++) {
    const deltaDistStep = bytes[12 + i * 2];
    const yAndFlags = bytes[12 + i * 2 + 1];
    frames.push({
      deltaDistStep,
      heightStep: yAndFlags & 0x3f,
      ducking: (yAndFlags & 0x40) !== 0,
      special: (yAndFlags & 0x80) !== 0,
    });
  }

  return {
    seed,
    mode: MODE_ORDER[modeCode],
    stageOrLevel,
    hero: HERO_ORDER[heroCode],
    finalDistance,
    frames,
  };
}

export function sampleGhostPlayback(ghost: GhostData, elapsedSec: number): GhostSample {
  const frames = ghost.frames;
  if (frames.length === 0) {
    return {
      distanceMeters: elapsedSec > 0 ? ghost.finalDistance : 0,
      heightAboveGroundPx: 0,
      feetY: GROUND_Y,
      ducking: false,
      special: false,
      finished: elapsedSec > 0,
    };
  }

  const safeElapsed = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const floatIdx = safeElapsed / GHOST_SAMPLE_INTERVAL;
  const idx = Math.floor(floatIdx);

  if (idx >= frames.length) {
    let totalDist = 0;
    for (let i = 0; i < frames.length; i++) {
      totalDist += frames[i].deltaDistStep * 0.2;
    }
    const last = frames[frames.length - 1];
    const hPx = last.heightStep * 4;
    return {
      distanceMeters: Math.max(totalDist, ghost.finalDistance),
      heightAboveGroundPx: hPx,
      feetY: GROUND_Y - hPx,
      ducking: last.ducking,
      special: last.special,
      finished: true,
    };
  }

  const cumDist = getGhostCumulativeDistances(ghost);
  const distStart = cumDist[idx];
  const frac = floatIdx - idx;
  const curr = frames[idx];
  const next = idx + 1 < frames.length ? frames[idx + 1] : curr;
  const distEnd = cumDist[idx + 1];
  const distanceMeters = distStart + (distEnd - distStart) * frac;
  const h0 = curr.heightStep * 4;
  const h1 = next.heightStep * 4;
  const heightAboveGroundPx = h0 + (h1 - h0) * frac;

  return {
    distanceMeters,
    heightAboveGroundPx,
    feetY: GROUND_Y - heightAboveGroundPx,
    ducking: curr.ducking,
    special: curr.special,
    finished: false,
  };
}

const ghostCumulativeDistCache = new WeakMap<GhostData, Float64Array>();

function getGhostCumulativeDistances(ghost: GhostData): Float64Array {
  const frames = ghost.frames;
  let cached = ghostCumulativeDistCache.get(ghost);
  if (cached && cached.length === frames.length + 1) {
    return cached;
  }
  cached = new Float64Array(frames.length + 1);
  let acc = 0;
  for (let i = 0; i < frames.length; i++) {
    cached[i] = acc;
    acc += frames[i].deltaDistStep * 0.2;
  }
  cached[frames.length] = acc;
  ghostCumulativeDistCache.set(ghost, cached);
  return cached;
}

const ODYSSEY_GHOST_KEY_RE = /^odyssey_(?:remix_)?[1-8]$/;
const DAILY_GHOST_KEY_RE = /^daily_\d{4}-\d{2}-\d{2}$/;

export function getOdysseyGhostKey(stage: number, remix = false): string {
  const s = Math.max(1, Math.min(8, Math.round(stage)));
  return remix ? `odyssey_remix_${s}` : `odyssey_${s}`;
}

export function getDailyGhostKey(dateKey: string): string {
  return `daily_${dateKey}`;
}

function pruneGhostStore(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  const dailyKeys: string[] = [];

  for (const key of Object.keys(map)) {
    const val = map[key];
    if (typeof val !== 'string' || !val.startsWith(GHOST_CODE_PREFIX)) continue;
    if (ODYSSEY_GHOST_KEY_RE.test(key)) {
      out[key] = val;
    } else if (DAILY_GHOST_KEY_RE.test(key)) {
      dailyKeys.push(key);
    }
  }

  // Keep only the 3 most recent Daily PB ghosts (lexicographic YYYY-MM-DD descending)
  dailyKeys.sort().reverse();
  for (let i = 0; i < Math.min(3, dailyKeys.length); i++) {
    const k = dailyKeys[i];
    out[k] = map[k];
  }

  return out;
}

export function loadAllGhostCodes(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(GHOST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const filtered: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') filtered[k] = v;
    }
    return pruneGhostStore(filtered);
  } catch {
    return {};
  }
}

export function loadGhost(key: string): GhostData | null {
  const all = loadAllGhostCodes();
  const code = all[key];
  if (!code) return null;
  return decodeGhostCode(code);
}

export function saveGhostIfBetter(key: string, ghost: GhostData): boolean {
  if (!ODYSSEY_GHOST_KEY_RE.test(key) && !DAILY_GHOST_KEY_RE.test(key)) {
    return false;
  }
  const existing = loadGhost(key);
  if (existing && existing.finalDistance >= ghost.finalDistance) {
    return false;
  }
  const all = loadAllGhostCodes();
  all[key] = encodeGhostCode(ghost);
  const pruned = pruneGhostStore(all);
  try {
    window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(pruned));
    return true;
  } catch {
    return false;
  }
}
