import { wrapIndex } from './codec';
import type { SurfaceType, VisualTheme } from './types';

/**
 * Pixel Stride — Scientific Mathematical Physics Engine ("Straight Up Science")
 *
 * Implements textbook classical mechanics, rigid-body dynamics, and fluid dynamics
 * calibrated to SI units while maintaining rock-solid 60Hz/120Hz/240Hz determinism:
 *
 * 1. Closed-Form Analytical Damped Harmonic Oscillator:
 *      x'' + 2*zeta*omega_n*x' + omega_n^2*(x - x_eq) = 0
 *    Exact time evolution across underdamped (zeta < 1), critically damped (zeta = 1),
 *    and overdamped (zeta > 1) regimes — unconditionally stable at any timestep dt.
 *
 * 2. Symplectic Velocity-Verlet Integration & Exact Terminal-Velocity Kinematics:
 *      x(t+dt) = x(t) + v(t)*dt + 0.5*a(t)*dt^2
 *      v(t+dt) = v(t) + 0.5*(a(t) + a(t+dt))*dt
 *    Preserves mechanical energy E = 0.5*m*v^2 + m*g*h in conservative fields.
 *
 * 3. Fluid Dynamics — Quadratic Aerodynamic Drag, Magnus Lift, Archimedes Buoyancy & Strouhal Flutter:
 *      F_drag   = -0.5 * rho * C_d * A * |v_rel| * v_rel
 *      F_magnus = S * rho * (omega x v_rel)
 *      F_buoy   = rho_fluid * V * g
 *      f_strouh = St * |U| / L   (St ~= 0.20 Von Karman vortex shedding)
 *
 * 4. 2D Rigid-Body Oblique Ground Collision Impulse with Coulomb Friction Cone & Spin Coupling:
 *      J_n = -(1 + e) * v_n * m
 *      J_t = clamp(-v_slip / (1/m + r^2/I), -mu_k*|J_n|, +mu_k*|J_n|),  I = (1/6)*m*s^2
 *      v_x' = v_x + J_t / m,   omega' = omega - (r * J_t) / I
 *
 * 5. Continuous Swept Collision Time-of-Impact (TOI) & Live SI Physics Telemetry:
 *      v (m/s), E_k (J), E_p (J), E_tot (J), p (kg*m/s), F_d (N), Re, G-load, mu_k, rho (kg/m^3).
 */

export const METERS_PER_PIXEL = 0.085;
export const HERO_MASS_KG = 62.0;
export const HERO_CD_AREA_M2 = 0.42; // C_d * A for sprinting humanoid
export const HERO_CHAR_LENGTH_M = 1.72;
export const STROUHAL_NUMBER = 0.2;

export interface AtmosphereProfile {
  readonly label: string;
  readonly airDensityKgM3: number; // rho (kg/m^3)
  readonly dynamicViscosityPaS: number; // mu (Pa*s)
  readonly temperatureK: number; // K
  readonly buoyancyRatio: number; // F_buoy / F_grav for light debris/particles (0..0.55)
  readonly dragScale: number; // normalized aerodynamic coupling factor
}

/**
 * Scientifically calibrated atmospheric/fluid properties for all 10 biomes.
 * Matches BIOMES order in constants.ts:
 *  0 Highlands, 1 Amber Canyon, 2 Starlight Citadel, 3 Dawn Peaks, 4 Frost Tundra,
 *  5 Volcanic Forge, 6 Cyber Neon, 7 Sunken Atlantis, 8 Clockwork Skyship, 9 Astral Citadel
 */
export const BIOME_ATMOSPHERES: readonly AtmosphereProfile[] = [
  {
    label: 'ISA Sea Level',
    airDensityKgM3: 1.225,
    dynamicViscosityPaS: 1.81e-5,
    temperatureK: 288.15,
    buoyancyRatio: 0.001,
    dragScale: 1.0,
  },
  {
    label: 'Arid Canyon',
    airDensityKgM3: 1.135,
    dynamicViscosityPaS: 1.91e-5,
    temperatureK: 312.0,
    buoyancyRatio: 0.001,
    dragScale: 0.93,
  },
  {
    label: 'Nocturnal Air',
    airDensityKgM3: 1.265,
    dynamicViscosityPaS: 1.76e-5,
    temperatureK: 279.0,
    buoyancyRatio: 0.001,
    dragScale: 1.03,
  },
  {
    label: '3.2km Alpine',
    airDensityKgM3: 0.89,
    dynamicViscosityPaS: 1.69e-5,
    temperatureK: 266.0,
    buoyancyRatio: 0.001,
    dragScale: 0.73,
  },
  {
    label: 'Polar Arctic',
    airDensityKgM3: 1.385,
    dynamicViscosityPaS: 1.62e-5,
    temperatureK: 253.0,
    buoyancyRatio: 0.001,
    dragScale: 1.13,
  },
  {
    label: 'Volcanic Thermal',
    airDensityKgM3: 0.915,
    dynamicViscosityPaS: 2.24e-5,
    temperatureK: 385.0,
    buoyancyRatio: 0.12, // hot convective updraft buoyancy on ash/shards
    dragScale: 0.75,
  },
  {
    label: 'Humid Metro',
    airDensityKgM3: 1.238,
    dynamicViscosityPaS: 1.84e-5,
    temperatureK: 295.0,
    buoyancyRatio: 0.001,
    dragScale: 1.01,
  },
  {
    label: 'Abyssal Hydro',
    airDensityKgM3: 2.45, // effective hydrodynamic drag density scaled for playable 2D feel
    dynamicViscosityPaS: 1.0e-3, // liquid water dynamic viscosity (Pa*s)
    temperatureK: 281.0,
    buoyancyRatio: 0.42, // Archimedes upward buoyancy on submerged debris & shards!
    dragScale: 2.0,
  },
  {
    label: 'Skyship Altitude',
    airDensityKgM3: 0.96,
    dynamicViscosityPaS: 1.71e-5,
    temperatureK: 270.0,
    buoyancyRatio: 0.001,
    dragScale: 0.78,
  },
  {
    label: 'Thin Exosphere',
    airDensityKgM3: 0.44,
    dynamicViscosityPaS: 1.45e-5,
    temperatureK: 220.0,
    buoyancyRatio: 0.0,
    dragScale: 0.36,
  },
];

export const PLASTIC_ATMOSPHERE: AtmosphereProfile = {
  label: 'ABS Playroom',
  airDensityKgM3: 1.204, // 20 C indoor room air
  dynamicViscosityPaS: 1.82e-5,
  temperatureK: 293.15,
  buoyancyRatio: 0.001,
  dragScale: 0.98,
};

/**
 * Real Coulomb kinetic friction coefficients (mu_k) per surface material.
 */
export const SURFACE_COULOMB_MU: Record<SurfaceType, number> = {
  normal: 0.85, // rubber-soled shoe / brick on dry turf/earth
  wet: 0.38, // hydro-lubricated wet surface
  ice: 0.08, // crystalline ice sheet
  snow: 0.46, // packed powder snow
  rail: 0.05, // low-friction steel grind rail
};

export function getBiomeAtmosphere(
  zoneIndex: number,
  visualTheme?: VisualTheme,
): AtmosphereProfile {
  if (visualTheme === 'plastic') return PLASTIC_ATMOSPHERE;
  if (visualTheme === 'winter' || visualTheme === 'christmas') return BIOME_ATMOSPHERES[4];
  if (visualTheme === 'neon') return BIOME_ATMOSPHERES[6];
  return BIOME_ATMOSPHERES[wrapIndex(zoneIndex, BIOME_ATMOSPHERES.length)];
}

export interface OscillatorResult {
  x: number;
  v: number;
}

/**
 * Exact closed-form analytical solution of the damped harmonic oscillator:
 *   x'' + c * x' + k * (x - target) = 0
 * where omega_n = sqrt(k), zeta = c / (2 * omega_n).
 *
 * Unconditionally stable for ANY dt >= 0 and exact across all frame rates (30/60/120/240Hz).
 */
export function stepAnalyticalOscillator(
  x: number,
  v: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): OscillatorResult {
  if (!Number.isFinite(dt) || dt <= 0) {
    return { x, v };
  }
  if (stiffness <= 0) {
    // Pure viscous damping: v' = -c*v
    if (damping <= 0) {
      return { x: x + v * dt, v };
    }
    const e = Math.exp(-damping * dt);
    return {
      x: x + (v / damping) * (1 - e),
      v: v * e,
    };
  }

  const u0 = x - target;
  const omegaN = Math.sqrt(stiffness);
  const zeta = Math.max(0, damping) / (2 * omegaN);

  if (zeta < 1 - 1e-5) {
    // Underdamped: oscillatory decay
    const omegaD = omegaN * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omegaN * dt);
    const cosTerm = Math.cos(omegaD * dt);
    const sinTerm = Math.sin(omegaD * dt);
    const A = u0;
    const B = (v + zeta * omegaN * u0) / omegaD;
    const u = decay * (A * cosTerm + B * sinTerm);
    const du =
      decay *
      ((-zeta * omegaN * A + omegaD * B) * cosTerm +
        (-zeta * omegaN * B - omegaD * A) * sinTerm);
    return { x: target + u, v: du };
  }

  if (zeta <= 1 + 1e-5) {
    // Critically damped: fastest non-oscillatory return
    const decay = Math.exp(-omegaN * dt);
    const c2 = v + omegaN * u0;
    const u = decay * (u0 + c2 * dt);
    const du = decay * (v - omegaN * c2 * dt);
    return { x: target + u, v: du };
  }

  // Overdamped: two real negative exponential roots
  const rootDisc = Math.sqrt(zeta * zeta - 1);
  const r1 = -omegaN * (zeta - rootDisc);
  const r2 = -omegaN * (zeta + rootDisc);
  const c1 = (v - r2 * u0) / (r1 - r2);
  const c2 = u0 - c1;
  const e1 = Math.exp(r1 * dt);
  const e2 = Math.exp(r2 * dt);
  return {
    x: target + c1 * e1 + c2 * e2,
    v: c1 * r1 * e1 + c2 * r2 * e2,
  };
}

/**
 * Exact analytical frame-rate-independent exponential relaxation:
 *   x(t + dt) = target + (x(t) - target) * exp(-rate * dt)
 */
export function expSmooth(current: number, target: number, rate: number, dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0 || rate <= 0) return current;
  return target + (current - target) * Math.exp(-rate * dt);
}

/**
 * Exact kinematic jump launch velocity required to reach a given apex height:
 *   v_0 = -sqrt(2 * g * h)
 */
export function computeJumpVelocityForHeight(heightPx: number, gravityPxS2: number): number {
  if (heightPx <= 0 || gravityPxS2 <= 0) return 0;
  return -Math.sqrt(2 * gravityPxS2 * heightPx);
}

/**
 * Exact kinematic apex height reached from vertical velocity vy under gravity g:
 *   h = v_y^2 / (2 * g)  (for upward motion vy < 0)
 */
export function computeApexHeight(vy: number, gravityPxS2: number): number {
  if (vy >= 0 || gravityPxS2 <= 0) return 0;
  return (vy * vy) / (2 * gravityPxS2);
}

/**
 * Terminal velocity for quadratic aerodynamic drag:
 *   v_t = sqrt((2 * m * g) / (rho * C_d * A))
 */
export function computeTerminalVelocity(
  massKg: number,
  gravityMs2: number,
  airDensityKgM3: number,
  cdAreaM2: number,
): number {
  const denom = airDensityKgM3 * cdAreaM2;
  if (massKg <= 0 || gravityMs2 <= 0 || denom <= 1e-9) return Infinity;
  return Math.sqrt((2 * massKg * gravityMs2) / denom);
}

/**
 * Quadratic aerodynamic drag acceleration vector in 2D:
 *   a_drag = -(0.5 * rho * C_d * A / m) * |v_rel| * v_rel
 * where v_rel = v - v_wind.
 */
export function computeQuadraticDragAccel2D(
  vx: number,
  vy: number,
  windVx: number,
  windVy: number,
  dragCoeffPerLen: number,
): { ax: number; ay: number } {
  const relVx = vx - windVx;
  const relVy = vy - windVy;
  const relSpeed = Math.hypot(relVx, relVy);
  if (relSpeed < 1e-6 || dragCoeffPerLen <= 0) {
    return { ax: 0, ay: 0 };
  }
  const factor = -dragCoeffPerLen * relSpeed;
  return {
    ax: factor * relVx,
    ay: factor * relVy,
  };
}

/**
 * 2D Magnus lift acceleration for a spinning body in airflow:
 *   a_M = magnusCoeff * rho * (omega x v_rel)
 * In screen-down Y coordinates (+x right, +y down, +omega clockwise):
 *   omega x v_rel = (-omega * v_rel_y, +omega * v_rel_x)
 */
export function computeMagnusAccel2D(
  vx: number,
  vy: number,
  windVx: number,
  windVy: number,
  omegaRadS: number,
  airDensityKgM3: number,
  magnusScale = 0.012,
): { ax: number; ay: number } {
  if (Math.abs(omegaRadS) < 1e-4 || airDensityKgM3 <= 0) {
    return { ax: 0, ay: 0 };
  }
  const relVx = vx - windVx;
  const relVy = vy - windVy;
  const k = magnusScale * airDensityKgM3 * omegaRadS;
  return {
    ax: -k * relVy,
    ay: k * relVx,
  };
}

/**
 * Von Karman vortex-shedding Strouhal frequency for cloth/flag flutter:
 *   f_s = St * |U| / L   (omega_s = 2*pi*f_s)
 */
export function computeStrouhalAngularFreq(
  relAirSpeedPx: number,
  characteristicLenPx: number,
): number {
  const safeLen = Math.max(4, characteristicLenPx);
  const freqHz = (STROUHAL_NUMBER * Math.abs(relAirSpeedPx)) / safeLen;
  return 2 * Math.PI * Math.max(1.2, Math.min(9.5, freqHz));
}

export interface VerticalKinematicsResult {
  y: number;
  vy: number;
  effectiveAccel: number;
}

/**
 * Exact terminal-velocity-aware vertical kinematic integration (2nd-order exact under constant a).
 * Correctly splits the substep if vy reaches maxFallSpeed mid-step so no spurious
 * +0.5*g*dt^2 displacement is added once at terminal velocity!
 */
export function stepVerticalKinematics(
  y: number,
  vy: number,
  gravity: number,
  maxFallSpeed: number,
  dt: number,
): VerticalKinematicsResult {
  if (!Number.isFinite(dt) || dt <= 0) return { y, vy, effectiveAccel: 0 };
  if (gravity > 0 && vy >= maxFallSpeed) {
    // Already at terminal velocity -> pure uniform motion, net acceleration = 0
    return {
      y: y + maxFallSpeed * dt,
      vy: maxFallSpeed,
      effectiveAccel: 0,
    };
  }
  const nextVyUncapped = vy + gravity * dt;
  if (gravity > 0 && nextVyUncapped > maxFallSpeed) {
    // Reaches terminal velocity partway through the substep at tCap
    const tCap = Math.max(0, (maxFallSpeed - vy) / gravity);
    const tRem = Math.max(0, dt - tCap);
    const dyAccel = vy * tCap + 0.5 * gravity * tCap * tCap;
    const dyConst = maxFallSpeed * tRem;
    return {
      y: y + dyAccel + dyConst,
      vy: maxFallSpeed,
      effectiveAccel: (maxFallSpeed - vy) / dt,
    };
  }
  return {
    y: y + vy * dt + 0.5 * gravity * dt * dt,
    vy: nextVyUncapped,
    effectiveAccel: gravity,
  };
}

export interface VerletBody2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * 2nd-order Symplectic Velocity-Verlet step for a 2D body experiencing gravity,
 * Archimedes buoyancy, quadratic aerodynamic drag, and spinning Magnus lift.
 */
export function stepVelocityVerletFluid2D(
  body: VerletBody2D,
  params: {
    gravityPx: number;
    buoyancyRatio: number;
    windVx: number;
    windVy?: number;
    airDensity: number;
    dragCoeffPerPx: number;
    omegaRadS?: number;
    magnusScale?: number;
  },
  dt: number,
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const windVx = params.windVx;
  const windVy = params.windVy ?? 0;
  const omega = params.omegaRadS ?? 0;
  const magnusScale = params.magnusScale ?? 0.012;
  const dragCoeff = params.dragCoeffPerPx;
  const netGravity = params.gravityPx * (1 - Math.max(0, Math.min(0.85, params.buoyancyRatio)));
  const magnusK = Math.abs(omega) >= 1e-4 && params.airDensity > 0 ? magnusScale * params.airDensity * omega : 0;

  // Initial fluid acceleration (inlined to avoid 4 heap allocations per debris particle per substep)
  const relVx0 = body.vx - windVx;
  const relVy0 = body.vy - windVy;
  let ax0 = 0;
  let ay0 = netGravity;
  if (dragCoeff > 0) {
    const relSpeed0 = Math.hypot(relVx0, relVy0);
    if (relSpeed0 >= 1e-6) {
      const f0 = -dragCoeff * relSpeed0;
      ax0 += f0 * relVx0;
      ay0 += f0 * relVy0;
    }
  }
  if (magnusK !== 0) {
    ax0 += -magnusK * relVy0;
    ay0 += magnusK * relVx0;
  }

  // Symplectic position advance
  body.x += body.vx * dt + 0.5 * ax0 * dt * dt;
  body.y += body.vy * dt + 0.5 * ay0 * dt * dt;

  // Predictor velocity for velocity-dependent fluid forces (Heun-Verlet correction)
  const relVx1 = body.vx + ax0 * dt - windVx;
  const relVy1 = body.vy + ay0 * dt - windVy;
  let ax1 = 0;
  let ay1 = netGravity;
  if (dragCoeff > 0) {
    const relSpeed1 = Math.hypot(relVx1, relVy1);
    if (relSpeed1 >= 1e-6) {
      const f1 = -dragCoeff * relSpeed1;
      ax1 += f1 * relVx1;
      ay1 += f1 * relVy1;
    }
  }
  if (magnusK !== 0) {
    ax1 += -magnusK * relVy1;
    ay1 += magnusK * relVx1;
  }

  body.vx += 0.5 * (ax0 + ax1) * dt;
  body.vy += 0.5 * (ay0 + ay1) * dt;
}

export interface RigidBodyImpactOut {
  vx: number;
  vy: number;
  omega: number;
  bounced: boolean;
}

/**
 * 2D Rigid-Body Oblique Ground Collision Impulse Solver (Square/Brick Inertia I = (1/6)*m*s^2).
 *
 * Computes:
 *  - Normal impulse J_n = -(1 + e) * v_y * m
 *  - Contact-point slip velocity v_slip = v_x - omega * r   (r = size / 2)
 *  - Coulomb friction cone impulse J_t = clamp(-v_slip / (1/m + r^2/I), -mu*|J_n|, +mu*|J_n|)
 *  - Coupled linear + angular post-impact velocities (real rolling convergence & spin-kick!)
 *  - Continuous Coulomb kinetic friction sliding when resting on the surface.
 */
export function resolveRigidBodyGroundImpact(
  vx: number,
  vy: number,
  omega: number,
  sizePx: number,
  restitution: number,
  muKinetic: number,
  gravityPx: number,
  dt: number,
): RigidBodyImpactOut {
  const r = Math.max(1, sizePx * 0.5);
  // For a square/brick of side s = 2r: I/m = s^2 / 6 = (2/3)*r^2 -> r^2 / (I/m) = 1.5
  const invMassTerm = 1.0; // m = 1 normalized
  const invInertiaOverR2 = 1.5; // r^2 / (I/m)
  const kTangential = invMassTerm + invInertiaOverR2; // 2.5

  if (vy > 30 && restitution > 0.05) {
    // Impulsive oblique bounce
    const jn = -(1 + restitution) * vy; // negative (upward impulse in screen-down Y)
    const maxJt = muKinetic * Math.abs(jn);
    const vSlip = vx - omega * r;
    const rawJt = -vSlip / kTangential;
    const jt = Math.max(-maxJt, Math.min(maxJt, rawJt));

    const nextVx = vx + jt;
    const nextVy = -vy * restitution;
    // Delta omega = -(r * jt) / I  = -(jt / r) * (r^2 / I) = -1.5 * jt / r
    const nextOmega = omega - (invInertiaOverR2 * jt) / r;
    return {
      vx: nextVx,
      vy: nextVy,
      omega: nextOmega,
      bounced: true,
    };
  }

  // Resting / sliding contact: continuous Coulomb kinetic friction F_f = -mu_k * m * g * sgn(v_x)
  const decel = muKinetic * gravityPx * dt;
  let nextVx = vx;
  if (Math.abs(vx) <= decel) {
    nextVx = 0;
  } else {
    nextVx -= Math.sign(vx) * decel;
  }
  // Roll-without-slip coupling omega -> v_x / r with angular friction damping
  const targetOmega = nextVx / r;
  const nextOmega = expSmooth(omega, targetOmega, 8.5 + muKinetic * 6, dt);
  return {
    vx: nextVx,
    vy: 0,
    omega: Math.abs(nextOmega) < 0.05 ? 0 : nextOmega,
    bounced: false,
  };
}

/**
 * Continuous Swept Time-of-Impact (TOI) for downward landing onto a horizontal one-way surface.
 * Returns parametric t in [0, 1] when the feet segment [prevY -> nextY] crosses surfaceY, or -1 if no hit.
 */
export function sweptVerticalLandingTOI(
  prevY: number,
  nextY: number,
  surfaceY: number,
  snapMargin = 4,
): number {
  if (nextY < surfaceY) return -1;
  if (prevY > surfaceY + snapMargin) return -1;
  const dy = nextY - prevY;
  if (dy <= 1e-6) return 0;
  return Math.max(0, Math.min(1, (surfaceY - prevY) / dy));
}

export interface PhysicsTelemetry {
  speedMs: number;
  vxMs: number;
  vyMs: number;
  altitudeM: number;
  kineticEnergyJ: number;
  potentialEnergyJ: number;
  mechanicalEnergyJ: number;
  momentumKgMs: number;
  dragForceN: number;
  frictionCoeff: number;
  airDensityKgM3: number;
  reynoldsNumber: number;
  gForce: number;
  atmosphereLabel: string;
  axPx: number;
  ayPx: number;
}

export function createInitialPhysicsTelemetry(): PhysicsTelemetry {
  return {
    speedMs: 0,
    vxMs: 0,
    vyMs: 0,
    altitudeM: 0,
    kineticEnergyJ: 0,
    potentialEnergyJ: 0,
    mechanicalEnergyJ: 0,
    momentumKgMs: 0,
    dragForceN: 0,
    frictionCoeff: SURFACE_COULOMB_MU.normal,
    airDensityKgM3: BIOME_ATMOSPHERES[0].airDensityKgM3,
    reynoldsNumber: 0,
    gForce: 1.0,
    atmosphereLabel: BIOME_ATMOSPHERES[0].label,
    axPx: 0,
    ayPx: 0,
  };
}

/**
 * Updates live SI scientific physics telemetry in-place (zero GC allocation per substep).
 */
export function updatePhysicsTelemetry(
  out: PhysicsTelemetry,
  params: {
    vxPx: number;
    vyPx: number;
    axPx: number;
    ayPx: number;
    windVxPx: number;
    altitudePx: number;
    onGround: boolean;
    surface: SurfaceType;
    zoneIndex: number;
    visualTheme?: 'classic' | 'winter' | 'christmas' | 'neon' | 'plastic';
    gravityPx: number;
  },
): void {
  const atmo = getBiomeAtmosphere(params.zoneIndex, params.visualTheme);
  const vxMs = params.vxPx * METERS_PER_PIXEL;
  const vyMs = params.vyPx * METERS_PER_PIXEL;
  const speedMs = Math.hypot(vxMs, vyMs);
  const altitudeM = Math.max(0, params.altitudePx * METERS_PER_PIXEL);

  // Relative air velocity (runner moves +vx into ambient wind windVx)
  const relAirMs = Math.hypot((params.vxPx - params.windVxPx) * METERS_PER_PIXEL, vyMs);
  const dragForceN = 0.5 * atmo.airDensityKgM3 * HERO_CD_AREA_M2 * relAirMs * relAirMs;

  // Exact mechanical energy in SI Joules (calibrated to game gravity g_game in m/s^2)
  const gameGravityMs2 = Math.max(1, params.gravityPx * METERS_PER_PIXEL);
  const kineticEnergyJ = 0.5 * HERO_MASS_KG * speedMs * speedMs;
  const potentialEnergyJ = HERO_MASS_KG * gameGravityMs2 * altitudeM;

  // Felt proper acceleration (G-load): on ground = 1G vertical normal + horizontal accel;
  // in freefall = drag/thrust only (~0G at apex freefall, spikes during slam/bounce/dash!)
  const axMs2 = params.axPx * METERS_PER_PIXEL;
  const ayMs2 = params.ayPx * METERS_PER_PIXEL;
  const properAy = params.onGround
    ? gameGravityMs2 - ayMs2
    : Math.max(0, gameGravityMs2 - ayMs2);
  const gForce = Math.hypot(axMs2, properAy) / gameGravityMs2;

  // Reynolds number Re = rho * v * L / mu
  const reynoldsNumber =
    (atmo.airDensityKgM3 * relAirMs * HERO_CHAR_LENGTH_M) / Math.max(1e-7, atmo.dynamicViscosityPaS);

  out.speedMs = speedMs;
  out.vxMs = vxMs;
  out.vyMs = vyMs;
  out.altitudeM = altitudeM;
  out.kineticEnergyJ = kineticEnergyJ;
  out.potentialEnergyJ = potentialEnergyJ;
  out.mechanicalEnergyJ = kineticEnergyJ + potentialEnergyJ;
  out.momentumKgMs = HERO_MASS_KG * speedMs;
  out.dragForceN = dragForceN;
  out.frictionCoeff = SURFACE_COULOMB_MU[params.surface];
  out.airDensityKgM3 = atmo.airDensityKgM3;
  out.reynoldsNumber = reynoldsNumber;
  out.gForce = Math.min(12, Math.max(0, gForce));
  out.atmosphereLabel = atmo.label;
  out.axPx = params.axPx;
  out.ayPx = params.ayPx;
}
