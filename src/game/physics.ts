import {
  CLOTH_NODES,
  CLOTH_SEGMENT_LEN,
  FIXED_PHYSICS_DT,
  GROUND_Y,
  MAX_DEBRIS,
  MAX_PHYSICS_SUBSTEPS,
  SPRING_DAMPING,
  SPRING_STIFFNESS,
  SURFACE_TRACTION,
  TILT_DAMPING,
  TILT_STIFFNESS,
} from './constants';
import type { ClothNode, DebrisParticle, GameState, PlayerState, SurfaceType } from './types';

/**
 * Creates a fresh 5-node Verlet cloth chain anchored behind the hero's shoulders.
 */
export function createInitialCloth(anchorX: number, anchorY: number): ClothNode[] {
  const nodes: ClothNode[] = [];
  for (let i = 0; i < CLOTH_NODES; i++) {
    const x = anchorX - i * CLOTH_SEGMENT_LEN;
    nodes.push({ x, y: anchorY + i * 0.4, prevX: x, prevY: anchorY + i * 0.4 });
  }
  return nodes;
}

/**
 * Pre-allocates the rigid-body debris ring buffer (zero GC allocations during gameplay).
 */
export function createDebrisPool(): DebrisParticle[] {
  return Array.from({ length: MAX_DEBRIS }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    rotation: 0,
    vRot: 0,
    restitution: 0.45,
    color: '#FFFFFF',
    accentColor: '#CCCCCC',
    life: 0,
    maxLife: 0.8,
    shape: 'shard',
  }));
}

/**
 * Spawns physically simulated rotating debris with ground bounce and wind advection.
 */
export function spawnDebris(
  state: GameState,
  x: number,
  y: number,
  count: number,
  colors: string[],
  shape: DebrisParticle['shape'] = 'shard',
  speedMin = 45,
  speedMax = 155,
  restitution = 0.48,
  rng: () => number = Math.random,
): void {
  for (let i = 0; i < count; i++) {
    const d = state.debris[state.debrisCursor];
    state.debrisCursor = (state.debrisCursor + 1) % state.debris.length;
    const angle = -Math.PI * 0.15 - rng() * Math.PI * 0.7;
    const spd = speedMin + rng() * (speedMax - speedMin);
    d.active = true;
    d.x = x + (rng() - 0.5) * 8;
    d.y = y + (rng() - 0.5) * 6;
    d.vx = Math.cos(angle) * spd - state.speed * 0.18;
    d.vy = Math.sin(angle) * spd - 35;
    d.size = shape === 'droplet' ? 2 + rng() * 2.2 : 2.6 + rng() * 3.4;
    d.rotation = rng() * Math.PI * 2;
    d.vRot = (rng() - 0.5) * 18;
    d.restitution = restitution;
    d.color = colors[Math.floor(rng() * colors.length)] ?? '#FFFFFF';
    d.accentColor = '#FFFFFF';
    d.maxLife = 0.55 + rng() * 0.55;
    d.life = d.maxLife;
    d.shape = shape;
  }
}

/**
 * Triggers a spring-damper squash/stretch impulse on the player (takeoff, landing, stomp, dash).
 */
export function applyPlayerSpringImpulse(
  player: PlayerState,
  scaleXImpulse: number,
  scaleYImpulse: number,
  tiltImpulse = 0,
): void {
  player.scaleVx += scaleXImpulse;
  player.scaleVy += scaleYImpulse;
  player.tiltVelocity += tiltImpulse;
}

/**
 * Computes how many 120Hz fixed physics substeps to run for a frame dt while preserving
 * exact accumulator remainder (deterministic across 60Hz, 120Hz, and 144Hz monitors).
 */
export function consumePhysicsSubsteps(state: GameState, rawDt: number): number[] {
  const clamped = Math.min(Math.max(rawDt, 0), 0.05);
  state.physicsAccumulator += clamped;
  const steps: number[] = [];
  let count = 0;
  while (state.physicsAccumulator >= FIXED_PHYSICS_DT && count < MAX_PHYSICS_SUBSTEPS) {
    steps.push(FIXED_PHYSICS_DT);
    state.physicsAccumulator -= FIXED_PHYSICS_DT;
    count++;
  }
  // If frame dt was smaller than 1/120s (e.g. 144Hz/240Hz or unit test micro-steps),
  // avoid stalling by stepping residual dt directly when accumulator is tiny.
  if (steps.length === 0 && clamped > 0) {
    steps.push(clamped);
    state.physicsAccumulator = 0;
  }
  return steps;
}

/**
 * Resolves the player's current surface traction profile based on grinding, surface patches,
 * and active weather wetness/snow cover.
 */
export function resolvePlayerSurface(state: GameState): SurfaceType {
  const p = state.player;
  if (p.grinding) return 'rail';
  if (!p.onGround) return 'normal';

  const w = state.weather;
  if (w.physicsEnabled) {
    const pxCenter = p.x + p.width * 0.5;
    for (let i = 0; i < w.puddlesAndPatches.length; i++) {
      const patch = w.puddlesAndPatches[i];
      if (pxCenter >= patch.x && pxCenter <= patch.x + patch.width) {
        if (patch.kind === 'ice') return 'ice';
        if (patch.kind === 'puddle') return 'wet';
        if (patch.kind === 'snowdrift') return 'snow';
      }
    }
    if (w.wetness > 0.35) return 'wet';
    if (w.snowAccumulation > 0.45) return 'snow';
  }
  return 'normal';
}

/**
 * Integrates horizontal speed with surface traction, slide glide, and decaying momentum impulses.
 */
export function integrateHorizontalMomentum(
  state: GameState,
  baseTargetSpeed: number,
  dt: number,
): number {
  const p = state.player;
  const profile = SURFACE_TRACTION[p.surface];
  const slideMult = p.isDucking && p.onGround ? profile.slideSpeedMult : 1;
  const desired = baseTargetSpeed * slideMult;

  const blend = 1 - Math.exp(-profile.accelRate * dt);
  state.speed += (desired - state.speed) * blend;

  // Decay transient horizontal momentum impulse (hydroplane boost / wind burst / knockback)
  if (Math.abs(p.vxImpulse) > 0.25) {
    const impulseDecay = Math.exp(-(p.surface === 'ice' ? 2.4 : 5.2) * dt);
    p.vxImpulse *= impulseDecay;
  } else {
    p.vxImpulse = 0;
  }

  return Math.max(60, state.speed + p.vxImpulse);
}

/**
 * Updates spring-damper squash/stretch, dynamic body tilt, and 5-node Verlet cape/scarf cloth.
 */
export function stepPlayerBodyDynamics(state: GameState, dt: number): void {
  const p = state.player;

  // 1. Damped harmonic oscillator for squash & stretch (scaleX, scaleY -> 1.0)
  const fx = (1 - p.scaleX) * SPRING_STIFFNESS - p.scaleVx * SPRING_DAMPING;
  const fy = (1 - p.scaleY) * SPRING_STIFFNESS - p.scaleVy * SPRING_DAMPING;
  p.scaleVx += fx * dt;
  p.scaleVy += fy * dt;
  p.scaleX = Math.max(0.62, Math.min(1.45, p.scaleX + p.scaleVx * dt));
  p.scaleY = Math.max(0.58, Math.min(1.48, p.scaleY + p.scaleVy * dt));

  // 2. Dynamic forward lean / air pitch tilt
  let targetTilt = 0.08 + Math.min(0.14, (state.speed - 140) * 0.00075);
  if (p.isDucking) {
    targetTilt = -0.18;
  } else if (p.dashTimer > 0) {
    targetTilt = 0.34;
  } else if (!p.onGround) {
    targetTilt = Math.max(-0.24, Math.min(0.28, p.vy * 0.00065));
  }
  const fTilt = (targetTilt - p.tiltAngle) * TILT_STIFFNESS - p.tiltVelocity * TILT_DAMPING;
  p.tiltVelocity += fTilt * dt;
  p.tiltAngle = Math.max(-0.45, Math.min(0.55, p.tiltAngle + p.tiltVelocity * dt));

  // 3. 5-Node Verlet cloth chain for flowing scarf/cape
  if (!p.cloth || p.cloth.length !== CLOTH_NODES) {
    p.cloth = createInitialCloth(p.x + 4, p.y - p.height + 8);
  }
  const anchorX = p.x + (p.isDucking ? 3 : 5);
  const anchorY = p.y - p.height + (p.isDucking ? 5 : 8);
  const windPush = -state.speed * 0.52 + state.weather.windVx * 0.65;
  const flutterPhase = state.elapsed * 14;

  p.cloth[0].x = anchorX;
  p.cloth[0].y = anchorY;
  p.cloth[0].prevX = anchorX;
  p.cloth[0].prevY = anchorY;

  for (let i = 1; i < p.cloth.length; i++) {
    const node = p.cloth[i];
    const vx = (node.x - node.prevX) * 0.86;
    const vy = (node.y - node.prevY) * 0.86;
    node.prevX = node.x;
    node.prevY = node.y;
    const flutter = Math.sin(flutterPhase - i * 1.1) * (16 + Math.abs(state.weather.windVx) * 0.25);
    node.x += vx + windPush * dt * dt * 16;
    node.y += vy + (240 + flutter) * dt * dt;
  }

  // Distance constraint relaxation (3 iterations for crisp cloth silhouette)
  for (let iter = 0; iter < 3; iter++) {
    p.cloth[0].x = anchorX;
    p.cloth[0].y = anchorY;
    for (let i = 1; i < p.cloth.length; i++) {
      const a = p.cloth[i - 1];
      const b = p.cloth[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const diff = (dist - CLOTH_SEGMENT_LEN) / dist;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.35;
        a.y += dy * diff * 0.35;
        b.x -= dx * diff * 0.65;
        b.y -= dy * diff * 0.65;
      }
      if (b.y > GROUND_Y - 1) {
        b.y = GROUND_Y - 1;
      }
    }
  }
}

/**
 * Steps rigid-body debris particles with gravity, wind advection, spin, and ground bounce.
 */
export function stepDebrisPhysics(state: GameState, dt: number): void {
  const windForce = state.weather.windVx * 1.4;
  for (let i = 0; i < state.debris.length; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    d.life -= dt;
    if (d.life <= 0) {
      d.active = false;
      continue;
    }
    const grav = d.shape === 'leaf' ? 140 : d.shape === 'spark' ? 240 : 540;
    d.vx += windForce * dt;
    d.vy += grav * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.rotation += d.vRot * dt;

    if (d.y >= GROUND_Y - d.size * 0.5) {
      d.y = GROUND_Y - d.size * 0.5;
      if (Math.abs(d.vy) > 32 && d.restitution > 0.05) {
        d.vy = -d.vy * d.restitution;
        d.vx *= 0.72;
        d.vRot *= 0.65;
      } else {
        d.vy = 0;
        d.vx *= 0.84;
        d.vRot *= 0.6;
      }
    }
  }
}
