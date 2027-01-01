import type { RunnerState, ScarfNode } from './types.ts';

export const SCARF_NODES = 14;

export function createScarf(anchorX: number, anchorY: number): ScarfNode[] {
  const nodes: ScarfNode[] = [];
  for (let i = 0; i < SCARF_NODES; i++) {
    const x = anchorX - i * 0.16;
    const y = anchorY + Math.sin(i * 0.55) * 0.08;
    nodes.push({ x, y, prevX: x, prevY: y });
  }
  return nodes;
}

export function resetScarf(scarf: ScarfNode[], anchorX: number, anchorY: number): void {
  for (let i = 0; i < scarf.length; i++) {
    const x = anchorX - i * 0.16;
    const y = anchorY + Math.sin(i * 0.55) * 0.08;
    scarf[i].x = x;
    scarf[i].y = y;
    scarf[i].prevX = x;
    scarf[i].prevY = y;
  }
}

/**
 * Flowing Verlet silk cloth ribbon for the warrior's scarf.
 * Uses time-normalized damping and expressive travelling S-wave impulses
 * so the cloth billows gracefully instead of turning into a stiff horizontal plank.
 */
export function updateScarf(
  scarf: ScarfNode[],
  runner: RunnerState,
  flow: number,
  time: number,
  dt: number
): void {
  if (scarf.length === 0) return;

  const shoulderHeight = runner.sliding ? 0.62 : 1.32;
  const anchorX = runner.x - 0.12;
  const anchorY = runner.y + shoulderHeight;

  scarf[0].x = anchorX;
  scarf[0].y = anchorY;
  scarf[0].prevX = anchorX;
  scarf[0].prevY = anchorY;

  const segLen = 0.17 + flow * 0.11 + (runner.dashing ? 0.06 : 0);
  const windPush = -Math.max(9.0, runner.vx * 0.85);
  const damp = Math.pow(0.06, dt);
  const dtSq = dt * dt;

  for (let i = 1; i < scarf.length; i++) {
    const n = scarf[i];
    const vx = (n.x - n.prevX) * damp;
    const vy = (n.y - n.prevY) * damp;
    n.prevX = n.x;
    n.prevY = n.y;

    const tailWeight = i / scarf.length;
    const wave =
      Math.sin(time * (8.5 + flow * 3.5) - i * 0.62) * (18.0 + flow * 12.0) * (0.35 + tailWeight) +
      Math.cos(time * 5.2 - i * 1.15) * 9.0 * tailWeight;
    const lift = runner.dashing ? 4.2 : runner.gliding ? 6.5 : 1.6;

    n.x += vx + windPush * dtSq * 3.4;
    n.y += vy + (lift + wave) * dtSq;
  }

  for (let iter = 0; iter < 4; iter++) {
    scarf[0].x = anchorX;
    scarf[0].y = anchorY;
    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i - 1];
      const b = scarf[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1e-4;
      const diff = (dist - segLen) / dist;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.30;
        a.y += dy * diff * 0.30;
        b.x -= dx * diff * 0.70;
        b.y -= dy * diff * 0.70;
      }
    }
  }

  // Artistic travelling S-curve billow so the silhouette always reads silky and alive
  for (let i = 1; i < scarf.length; i++) {
    const t = i / scarf.length;
    scarf[i].y += Math.sin(time * 7.8 - i * 0.55) * 0.018 * t;
  }
}
