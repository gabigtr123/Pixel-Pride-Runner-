/**
 * Shared color parsing & perceptual interpolation helpers for the Canvas 2D renderers.
 */

export function parseHexRgb(hex: string): [number, number, number] {
  const start = hex.charCodeAt(0) === 35 ? 1 : 0; // '#'
  if (hex.length - start !== 6) return [128, 128, 128];
  const r = parseInt(hex.slice(start, start + 2), 16);
  const g = parseInt(hex.slice(start + 2, start + 4), 16);
  const b = parseInt(hex.slice(start + 4, start + 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [128, 128, 128];
  return [r, g, b];
}

export function hexToRgba(hex: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const start = hex.charCodeAt(0) === 35 ? 1 : 0;
  if (hex.length - start !== 6) return `rgba(255,255,255,${clamped.toFixed(3)})`;
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r},${g},${b},${clamped.toFixed(3)})`;
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = parseHexRgb(hexA);
  const [br, bg, bb] = parseHexRgb(hexB);
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const b = Math.round(ab + (bb - ab) * clamped);
  return `rgb(${r},${g},${b})`;
}

/**
 * Perceptual gamma-2.0 linear-light color interpolation so cross-biome skies
 * stay luminous and vibrant instead of dipping into muddy gray midpoints.
 */
export function lerpColorPerceptual(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0.001) return hexA;
  if (clamped >= 0.999) return hexB;
  const [ar, ag, ab] = parseHexRgb(hexA);
  const [br, bg, bb] = parseHexRgb(hexB);
  const inv = 1 - clamped;
  const r = Math.round(Math.sqrt(ar * ar * inv + br * br * clamped));
  const g = Math.round(Math.sqrt(ag * ag * inv + bg * bg * clamped));
  const b = Math.round(Math.sqrt(ab * ab * inv + bb * bb * clamped));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
