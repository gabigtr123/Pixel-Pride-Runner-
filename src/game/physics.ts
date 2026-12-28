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
import {
  computeStrouhalAngularFreq,
  getBiomeAtmosphere,
  resolveRigidBodyGroundImpact,
  stepAnalyticalOscillator,
  stepVelocityVerletFluid2D,
  SURFACE_COULOMB_MU,
} from './scientificPhysics';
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
 * Spawns physically simulated rotating debris with ground bounce, Magnus spin, and wind advection.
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
 * exact accumulator remainder and bounding excess backlog after lag spikes (no 2x spiral).
 */
export function consumePhysicsSubsteps(state: GameState, rawDt: number): number[] {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return [];
  const clamped = Math.min(rawDt, 0.05);
  state.physicsAccumulator += clamped;
  const steps: number[] = [];
  let count = 0;
  while (state.physicsAccumulator >= FIXED_PHYSICS_DT && count < MAX_PHYSICS_SUBSTEPS) {
    steps.push(FIXED_PHYSICS_DT);
    state.physicsAccumulator -= FIXED_PHYSICS_DT;
    count++;
  }
  // Prevent spiral-of-death / 2x fast-forward backlog after transient frame drops (< 30 FPS)
  if (count >= MAX_PHYSICS_SUBSTEPS && state.physicsAccumulator > FIXED_PHYSICS_DT) {
    state.physicsAccumulator = FIXED_PHYSICS_DT;
  }
  // If frame dt was smaller than 1/120s (e.g. 144Hz/240Hz or unit test micro-steps),
  // avoid stalling by stepping the full accumulated dt directly without dropping prior remainder.
  if (steps.length === 0 && state.physicsAccumulator > 0) {
    steps.push(state.physicsAccumulator);
    state.physicsAccumulator = 0;
  }
  return steps;
}

/**
 * Resolves the player's current surface traction profile based on grinding, ground-level
 * surface patches (ignoring ground patches while elevated on a platform), and weather state.
 */
export function resolvePlayerSurface(state: GameState): SurfaceType {
  const p = state.player;
  if (p.grinding) return 'rail';
  if (!p.onGround) return 'normal';

  const w = state.weather;
  if (w.physicsEnabled) {
    if (!p.onPlatform) {
      const pxCenter = p.x + p.width * 0.5;
      for (let i = 0; i < w.puddlesAndPatches.length; i++) {
        const patch = w.puddlesAndPatches[i];
        if (pxCenter >= patch.x && pxCenter <= patch.x + patch.width) {
          if (patch.kind === 'ice') return 'ice';
          if (patch.kind === 'puddle') return 'wet';
          if (patch.kind === 'snowdrift') return 'snow';
        }
      }
    }
    if (w.wetness > 0.35) return 'wet';
    if (w.snowAccumulation > 0.45) return 'snow';
  }
  return 'normal';
}

/**
 * Integrates horizontal speed with surface traction, slide glide, and Coulomb-coupled impulse decay.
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

  // Decay transient horizontal momentum impulse proportionally to Coulomb surface friction mu_k
  if (Math.abs(p.vxImpulse) > 0.25) {
    const mu = SURFACE_COULOMB_MU[p.surface];
    const decayRate = p.onGround ? 1.9 + mu * 3.9 : 2.8;
    const impulseDecay = Math.exp(-decayRate * dt);
    p.vxImpulse *= impulseDecay;
  } else {
    p.vxImpulse = 0;
  }

  return Math.max(60, state.speed + p.vxImpulse);
}

/**
 * Updates exact closed-form damped harmonic oscillators (squash/stretch & body pitch)
 * and frame-rate-independent aerodynamic Verlet cloth with Von Karman Strouhal flutter.
 */
export function stepPlayerBodyDynamics(state: GameState, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const p = state.player;

  // 1. Exact analytical damped harmonic oscillators for squash & stretch (unconditionally stable)
  const sx = stepAnalyticalOscillator(p.scaleX, p.scaleVx, 1, SPRING_STIFFNESS, SPRING_DAMPING, dt);
  const sy = stepAnalyticalOscillator(p.scaleY, p.scaleVy, 1, SPRING_STIFFNESS, SPRING_DAMPING, dt);
  p.scaleX = Math.max(0.62, Math.min(1.45, sx.x));
  p.scaleVx = sx.v;
  p.scaleY = Math.max(0.58, Math.min(1.48, sy.x));
  p.scaleVy = sy.v;

  // 2. Exact analytical damped harmonic oscillator for forward lean / air pitch tilt
  let targetTilt = 0.08 + Math.min(0.14, (state.speed - 140) * 0.00075);
  if (p.isDucking) {
    targetTilt = -0.18;
  } else if (p.dashTimer > 0) {
    targetTilt = 0.34;
  } else if (!p.onGround) {
    targetTilt = Math.max(-0.24, Math.min(0.28, p.vy * 0.00065));
  }
  const tilt = stepAnalyticalOscillator(
    p.tiltAngle,
    p.tiltVelocity,
    targetTilt,
    TILT_STIFFNESS,
    TILT_DAMPING,
    dt,
  );
  p.tiltAngle = Math.max(-0.45, Math.min(0.55, tilt.x));
  p.tiltVelocity = tilt.v;

  // 3. 5-Node frame-rate-independent Verlet cloth chain with quadratic air drag & Strouhal vortex flutter
  if (!p.cloth || p.cloth.length !== CLOTH_NODES) {
    p.cloth = createInitialCloth(p.x + 4, p.y - p.height + 8);
  }
  const atmo = getBiomeAtmosphere(state.zoneIndex, state.visualTheme);
  const anchorX = p.x + (p.isDucking ? 3 : 5);
  const anchorY = p.y - p.height + (p.isDucking ? 5 : 8);

  // Relative airflow velocity past the hero (negative X = trailing behind hero)
  const relAirVx = -state.speed + state.weather.windVx;
  const airSpeed = Math.abs(relAirVx);
  // Quadratic aerodynamic force F_d = 0.5 * rho * C_d * v * |v| scaled to cloth mass
  const aeroAccelX = Math.sign(relAirVx) * 0.0068 * atmo.dragScale * airSpeed * airSpeed;
  const netGravityY = 240 * (1 - atmo.buoyancyRatio);
  const strouhalOmega = computeStrouhalAngularFreq(airSpeed, CLOTH_SEGMENT_LEN * (CLOTH_NODES - 1));
  const flutterPhase = state.elapsed * strouhalOmega;
  // Exact dt-independent viscous damping exp(-c * dt) (equivalent to 0.86 at 120Hz: -ln(0.86)*120 ~= 18.1/s)
  const verletDamping = Math.exp(-18.1 * dt);

  p.cloth[0].x = anchorX;
  p.cloth[0].y = anchorY;
  p.cloth[0].prevX = anchorX;
  p.cloth[0].prevY = anchorY;

  for (let i = 1; i < p.cloth.length; i++) {
    const node = p.cloth[i];
    const vx = (node.x - node.prevX) * verletDamping;
    const vy = (node.y - node.prevY) * verletDamping;
    node.prevX = node.x;
    node.prevY = node.y;
    // Von Karman vortex-shedding transverse lift wave along scarf nodes
    const flutterAmp = (14 + airSpeed * 0.08 + Math.abs(state.weather.windVx) * 0.25) * atmo.dragScale;
    const flutter = Math.sin(flutterPhase - i * 1.15) * flutterAmp;
    node.x += vx + aeroAccelX * dt * dt;
    node.y += vy + (netGravityY + flutter) * dt * dt;
  }

  // Position-Based Distance Constraint relaxation (3 iterations for crisp cloth silhouette)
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
 * Steps rigid-body debris particles using Symplectic Velocity-Verlet fluid integration
 * (gravity + Archimedes buoyancy + quadratic aerodynamic drag + Magnus spin lift)
 * and 2D rigid-body oblique ground collision impulse with Coulomb friction cone & spin coupling.
 */
export function stepDebrisPhysics(state: GameState, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const atmo = getBiomeAtmosphere(state.zoneIndex, state.visualTheme);
  const muSurface = SURFACE_COULOMB_MU[state.player.surface];
  const windVx = state.weather.windVx;

  for (let i = 0; i < state.debris.length; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    d.life -= dt;
    if (d.life <= 0) {
      d.active = false;
      continue;
    }

    const grav = d.shape === 'leaf' ? 140 : d.shape === 'spark' ? 240 : 540;
    const baseDrag =
      d.shape === 'leaf' ? 0.012 : d.shape === 'spark' ? 0.005 : d.shape === 'droplet' ? 0.004 : 0.0032;
    const dragCoeffPerPx = baseDrag * atmo.dragScale;
    const buoyancy = d.shape === 'leaf' ? Math.min(0.65, atmo.buoyancyRatio + 0.15) : atmo.buoyancyRatio;

    stepVelocityVerletFluid2D(
      d,
      {
        gravityPx: grav,
        buoyancyRatio: buoyancy,
        windVx,
        windVy: 0,
        airDensity: atmo.airDensityKgM3,
        dragCoeffPerPx,
        omegaRadS: d.vRot,
        magnusScale: d.shape === 'shard' ? 0.014 : 0.006,
      },
      dt,
    );
    d.rotation += d.vRot * dt;
    // Aerodynamic rotational drag decays spin exponentially
    d.vRot *= Math.exp(-(0.85 * atmo.dragScale) * dt);

    const floorY = GROUND_Y - d.size * 0.5;
    if (d.y >= floorY) {
      d.y = floorY;
      const impact = resolveRigidBodyGroundImpact(
        d.vx,
        d.vy,
        d.vRot,
        d.size,
        d.restitution,
        muSurface,
        grav * (1 - buoyancy),
        dt,
      );
      d.vx = impact.vx;
      d.vy = impact.vy;
      d.vRot = impact.omega;
    }
  }
}
