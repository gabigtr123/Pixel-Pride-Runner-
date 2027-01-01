import type { RunnerState, ScarfNode } from './types.ts';

export const SCARF_NODES = 14;

export function createScarf(anchorX: number, anchorY: number): ScarfNode[] {
  const nodes: ScarfNode[] = [];
  for (let i = 0; i < SCARF_NODES; i++) {
    const x = anchorX - i * 0.14;
    const y = anchorY + Math.sin(i * 0.55) * 0.06;
    nodes.push({ x, y, prevX: x, prevY: y });
  }
  return nodes;
}

export function resetScarf(scarf: ScarfNode[], anchorX: number, anchorY: number, facing: 1 | -1 = 1): void {
  for (let i = 0; i < scarf.length; i++) {
    const x = anchorX - facing * i * 0.14;
    const y = anchorY + Math.sin(i * 0.55) * 0.06;
    scarf[i].x = x;
    scarf[i].y = y;
    scarf[i].prevX = x;
    scarf[i].prevY = y;
  }
}

/**
 * Bidirectional Verlet silk scarf that whips cleanly behind the warrior
 * whether sprinting left, sprinting right, standing in an idle breeze, or leaping.
 */
export function updateScarf(
  scarf: ScarfNode[],
  runner: RunnerState,
  flow: number,
  time: number,
  dt: number
): void {
  if (scarf.length === 0) return;

  const facing = runner.facing || 1;
  const shoulderHeight = runner.sliding ? 0.72 : 1.38;
  const anchorX = runner.x - facing * 0.14;
  const anchorY = runner.y + shoulderHeight;

  scarf[0].x = anchorX;
  scarf[0].y = anchorY;
  scarf[0].prevX = anchorX;
  scarf[0].prevY = anchorY;

  const speedAbs = Math.abs(runner.vx);
  const segLen = 0.13 + Math.min(0.08, speedAbs * 0.0045) + (runner.dashing ? 0.05 : 0);
  // Gentle desert breeze even at idle, whipping back opposite facing/velocity when moving
  const windPush = -facing * Math.max(4.8, speedAbs * 0.85) - runner.vx * 0.25;
  const damp = Math.pow(0.05, dt);
  const dtSq = dt * dt;

  for (let i = 1; i < scarf.length; i++) {
    const n = scarf[i];
    const vx = (n.x - n.prevX) * damp;
    const vy = (n.y - n.prevY) * damp;
    n.prevX = n.x;
    n.prevY = n.y;

    const tailWeight = i / scarf.length;
    const breeze = speedAbs < 1.0 ? 0.55 : 1.0;
    const wave =
      Math.sin(time * (7.2 + flow * 3.0) - i * 0.58) * (13.0 + flow * 9.0) * breeze * (0.25 + tailWeight) +
      Math.cos(time * 4.8 - i * 1.05) * 6.5 * tailWeight * breeze;
    const gravitySag = speedAbs < 1.5 && runner.grounded ? -5.2 : 0.8;
    const lift = runner.dashing ? 3.5 : runner.gliding ? 5.5 : gravitySag;

    n.x += vx + windPush * dtSq * 3.6;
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

  for (let i = 1; i < scarf.length; i++) {
    const t = i / scarf.length;
    scarf[i].y += Math.sin(time * 7.4 - i * 0.52) * 0.014 * t;
  }
}
