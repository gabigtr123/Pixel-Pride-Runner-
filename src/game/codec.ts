import type { CharacterId, GameMode } from './types';

export const MODE_ORDER: readonly GameMode[] = ['endless', 'daily', 'hardcore', 'bossRush', 'odyssey'];
export const HERO_ORDER: readonly CharacterId[] = [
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

export function computeShareChecksum(bytes: Uint8Array, payloadLen: number): number {
  let h = 0xffff;
  for (let i = 0; i < payloadLen; i++) {
    h = h ^ (bytes[i] & 0xff);
    h = (h * 31 + 0x9e37) & 0xffff;
  }
  return h;
}

export function encodeBase64UrlNoPad(bytes: Uint8Array): string {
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

export function decodeBase64UrlNoPad(str: string, expectedBytes?: number): Uint8Array | null {
  if (str.length === 0) return null;
  if (expectedBytes !== undefined) {
    const expectedChars = Math.ceil((expectedBytes * 4) / 3);
    if (str.length !== expectedChars) return null;
  }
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
  if (expectedBytes !== undefined && outLen !== expectedBytes) return null;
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

/** Clamps and rounds a persisted integer safely, returning `min` for non-numeric/non-finite inputs. */
export function safeStorageInt(val: unknown, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

/** Wraps an arbitrary (possibly negative or non-finite) numeric index safely into `[0, len - 1]`. */
export function wrapIndex(index: number, len: number): number {
  if (len <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  const i = Math.floor(index);
  return ((i % len) + len) % len;
}
