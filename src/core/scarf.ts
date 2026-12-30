import type { RunnerState, ScarfNode } from './types.ts';

export const SCARF_NODES = 14;

export function createScarf(anchorX: number, anchorY: number): ScarfNode[] {
  const nodes: ScarfNode[] = [];
  for (let i = 0; i < SCARF_NODES; i++) {
    const x = anchorX - i * 0.14;
    const y = anchorY;
    nodes.push({ x, y, prevX: x, prevY: y });
  }
  return nodes;
}

export function resetScarf(scarf: ScarfNode[], anchorX: number, anchorY: number): void {
  for (let i = 0; i < scarf.length; i++) {
    const x = anchorX - i * 0.14;
    const y = anchorY;
    scarf[i].x = x;
    scarf[i].y = y;
    scarf[i].prevX = x;
    scarf[i].prevY = y;
  }
}

/**
 * Lightweight Verlet cloth ribbon for the hero's flowing scarf.
 * Shared 1:1 between the 2D Canvas renderer and the 3D WebGL2 ribbon mesh.
 * Scarf length gently extends as Flow rises (pure Alto's Odyssey visual feedback).
 */
export function updateScarf(
  scarf: ScarfNode[],
  runner: RunnerState,
  flow: number,
  time: number,
  dt: number
): void {
  if (scarf.length === 0) return;

  const shoulderHeight = runner.sliding ? 0.56 : 1.18;
  const anchorX = runner.x - 0.08;
  const anchorY = runner.y + shoulderHeight;

  scarf[0].x = anchorX;
  scarf[0].y = anchorY;
  scarf[0].prevX = anchorX;
  scarf[0].prevY = anchorY;

  // Segment length grows smoothly with Flow (0.14m calm → 0.27m radiant flow)
  const segLen = 0.14 + flow * 0.13 + (runner.dashing ? 0.05 : 0);
  const windPush = -Math.max(5.5, runner.vx * 0.56);
  const damping = 0.91;
  const dtSq = dt * dt;

  for (let i = 1; i < scarf.length; i++) {
    const n = scarf[i];
    const vx = (n.x - n.prevX) * damping;
    const vy = (n.y - n.prevY) * damping;
    n.prevX = n.x;
    n.prevY = n.y;

    const tailWeight = i / scarf.length;
    const flutter =
      Math.sin(time * (10.5 + flow * 5.0) - i * 0.72) * (12.5 + flow * 9.5) * (0.45 + tailWeight) +
      Math.cos(time * 6.4 - i * 1.15) * 4.5 * tailWeight;
    const lift = runner.dashing ? 2.2 : -1.8;

    n.x += vx + windPush * dtSq * 2.2;
    n.y += vy + (lift + flutter) * dtSq;
  }

  // Distance constraints (3 iterations for silky non-stretchy fabric)
  for (let iter = 0; iter < 3; iter++) {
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
        a.x += dx * diff * 0.35;
        a.y += dy * diff * 0.35;
        b.x -= dx * diff * 0.65;
        b.y -= dy * diff * 0.65;
      }
    }
  }
}
