import type { TerrainKnot, TerrainSpan } from '../core/types.ts';

export interface TerrainSample {
  /** Whether solid terrain exists under x (false = chasm). */
  solid: boolean;
  /** Surface elevation Y in meters (if solid). */
  y: number;
  /** Analytical slope dy/dx at x (0 if flat or chasm). */
  slope: number;
  /** Active terrain span if solid. */
  span: TerrainSpan | null;
}

export function createTerrainSpan(id: number, knots: TerrainKnot[]): TerrainSpan {
  if (knots.length < 2) {
    throw new Error(`TerrainSpan ${id} requires at least 2 knots`);
  }
  const sorted = [...knots].sort((a, b) => a.x - b.x);
  return {
    id,
    knots: sorted,
    startX: sorted[0].x,
    endX: sorted[sorted.length - 1].x,
  };
}

/**
 * Evaluates a single span at x using C1-continuous cosine interpolation
 * between adjacent knots. Smooth, monotonic (no overshoot spikes!), and
 * fast to differentiate analytically for natural downhill slope physics.
 */
export function sampleSpan(span: TerrainSpan, x: number): { y: number; slope: number } {
  const { knots } = span;
  if (x <= knots[0].x) {
    return { y: knots[0].y, slope: 0 };
  }
  const last = knots.length - 1;
  if (x >= knots[last].x) {
    return { y: knots[last].y, slope: 0 };
  }

  // Binary search for segment containing x
  let lo = 0;
  let hi = last - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (x < knots[mid].x) {
      hi = mid - 1;
    } else if (x > knots[mid + 1].x) {
      lo = mid + 1;
    } else {
      lo = mid;
      break;
    }
  }

  const a = knots[lo];
  const b = knots[lo + 1];
  const dx = b.x - a.x;
  if (dx <= 1e-6) {
    return { y: a.y, slope: 0 };
  }

  const t = (x - a.x) / dx;
  const dy = b.y - a.y;
  // Cosine ease: f(t) = 0.5 * (1 - cos(pi * t)), f'(t) = 0.5 * pi * sin(pi * t)
  const factor = 0.5 * (1 - Math.cos(Math.PI * t));
  const y = a.y + dy * factor;
  const slope = (dy / dx) * 0.5 * Math.PI * Math.sin(Math.PI * t);
  return { y, slope };
}

/**
 * Queries the continuous elevation & slope across all spans in a stage or endless track.
 */
export function sampleTerrain(spans: TerrainSpan[], x: number): TerrainSample {
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    if (x >= span.startX && x <= span.endX) {
      const { y, slope } = sampleSpan(span, x);
      return { solid: true, y, slope, span };
    }
  }
  return { solid: false, y: -999, slope: 0, span: null };
}

/**
 * Evaluates a curved ribbon rail elevation at world X (gentle catenary sag + optional slope).
 */
export function sampleRibbonY(
  x0: number,
  y0: number,
  width: number,
  endY: number,
  x: number
): { y: number; slope: number } {
  const t = Math.max(0, Math.min(1, (x - x0) / Math.max(0.01, width)));
  const sag = -0.65 * Math.sin(Math.PI * t);
  const y = y0 + (endY - y0) * t + sag;
  const slope = ((endY - y0) - 0.65 * Math.PI * Math.cos(Math.PI * t)) / Math.max(0.01, width);
  return { y, slope };
}
