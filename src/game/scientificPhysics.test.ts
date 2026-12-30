import assert from 'node:assert/strict';
import test from 'node:test';
import { makeSeededRng } from './challenge';
import {
  FIXED_PHYSICS_DT,
  GROUND_Y,
  MAX_PHYSICS_SUBSTEPS,
  SPRING_LAUNCH_VELOCITY,
} from './constants';
import {
  createInitialState,
  extractHudSnapshot,
  resolveZoneDisplayName,
  startNewRun,
  stepSimulation,
} from './engine';
import { getPreviousDateKey } from './daily';
import {
  getOdysseyGhostKey,
  sampleGhostPlayback,
  type GhostData,
} from './ghost';
import { getOdysseyStage } from './odyssey';
import {
  addCoinsToBank,
  createDefaultShopState,
  recordLeaderboardRun,
} from './shop';
import {
  consumePhysicsSubsteps,
  resolvePlayerSurface,
  spawnDebris,
  stepDebrisPhysics,
} from './physics';
import { BiomeTransitionController } from './render/biomeTransition';
import {
  BIOME_ATMOSPHERES,
  HERO_CD_AREA_M2,
  HERO_MASS_KG,
  METERS_PER_PIXEL,
  PLASTIC_ATMOSPHERE,
  computeApexHeight,
  computeJumpVelocityForHeight,
  computeTerminalVelocity,
  expSmooth,
  getBiomeAtmosphere,
  resolveRigidBodyGroundImpact,
  stepAnalyticalOscillator,
  stepVelocityVerletFluid2D,
  stepVerticalKinematics,
  sweptVerticalLandingTOI,
} from './scientificPhysics';
import type { InputFrame } from './types';
import { PLASTIC_BIOME_PALETTE } from './weather';

const IDLE: InputFrame = {
  jumpHeld: false,
  jumpJustPressed: false,
  jumpJustReleased: false,
  duckHeld: false,
  duckJustPressed: false,
  dashJustPressed: false,
};

test('Analytical Damped Harmonic Oscillator: exact 30Hz/60Hz/120Hz/240Hz invariance & unconditional stability across all 3 regimes', () => {
  const cases = [
    { name: 'underdamped', k: 280, c: 12 },   // zeta < 1
    { name: 'critical', k: 100, c: 20 },      // zeta = 1
    { name: 'overdamped', k: 100, c: 45 },    // zeta > 1
  ];

  for (const cfg of cases) {
    const totalT = 0.25;
    const direct = stepAnalyticalOscillator(1.35, -4.2, 1.0, cfg.k, cfg.c, totalT);

    for (const hz of [30, 60, 120, 240]) {
      const steps = Math.round(totalT * hz);
      const dt = totalT / steps;
      let x = 1.35;
      let v = -4.2;
      for (let i = 0; i < steps; i++) {
        const res = stepAnalyticalOscillator(x, v, 1.0, cfg.k, cfg.c, dt);
        x = res.x;
        v = res.v;
      }
      assert.ok(
        Math.abs(x - direct.x) < 1e-6,
        `${cfg.name} @ ${hz}Hz position mismatch: ${x} vs ${direct.x}`,
      );
      assert.ok(
        Math.abs(v - direct.v) < 1e-5,
        `${cfg.name} @ ${hz}Hz velocity mismatch: ${v} vs ${direct.v}`,
      );
    }

    // Unconditional stability even at huge dt = 1.0s (where explicit Euler explodes!)
    const huge = stepAnalyticalOscillator(1.4, 15.0, 1.0, cfg.k, cfg.c, 1.0);
    assert.ok(Number.isFinite(huge.x) && Number.isFinite(huge.v), `${cfg.name} must remain finite at dt=1s`);
    assert.ok(Math.abs(huge.x - 1.0) < 0.12, `${cfg.name} should converge smoothly toward target at dt=1s (got ${huge.x})`);
  }
});

test('Analytical expSmooth is exactly frame-rate independent (1 step vs 60 substeps)', () => {
  const direct = expSmooth(0, 100, 6.5, 0.5);
  let stepped = 0;
  for (let i = 0; i < 60; i++) {
    stepped = expSmooth(stepped, 100, 6.5, 0.5 / 60);
  }
  assert.ok(Math.abs(stepped - direct) < 1e-9, `expSmooth mismatch: ${stepped} vs ${direct}`);
});

test('Kinematics & Terminal Velocity: jump/apex inversion and exact terminal-velocity substep splitting', () => {
  const g = 860;
  const targetH = 64;
  const v0 = computeJumpVelocityForHeight(targetH, g);
  assert.ok(v0 < 0, 'Jump launch velocity must point upward (negative y)');
  const apex = computeApexHeight(v0, g);
  assert.ok(Math.abs(apex - targetH) < 1e-9, `Apex height should invert exactly (${apex} vs ${targetH})`);

  // Already at terminal velocity: zero spurious +0.5*g*dt^2 overshoot!
  const atTerm = stepVerticalKinematics(100, 420, 1080, 420, 0.1);
  assert.ok(Math.abs(atTerm.y - 142) < 1e-9, `At terminal speed, y must advance linearly by v_max*dt (got ${atTerm.y})`);
  assert.equal(atTerm.vy, 420);
  assert.equal(atTerm.effectiveAccel, 0);

  // Crossing terminal velocity mid-step splits exactly into t_cap + t_rem
  const crossing = stepVerticalKinematics(0, 400, 1000, 420, 0.1);
  assert.ok(Math.abs(crossing.y - 41.8) < 1e-6, `Exact terminal crossing y should be 41.8 (got ${crossing.y})`);
  assert.equal(crossing.vy, 420);

  // Swept vertical TOI
  const toi = sweptVerticalLandingTOI(190, 210, 200);
  assert.ok(Math.abs(toi - 0.5) < 1e-9, `Mid-step landing TOI should be 0.5 (got ${toi})`);
  assert.equal(sweptVerticalLandingTOI(150, 180, 200), -1, 'No crossing returns -1 sentinel when still above surface');
});

test('Symplectic Velocity-Verlet: vacuum mechanical energy conservation, quadratic drag terminal velocity & Magnus deflection', () => {
  // 1. Vacuum conservation: drag = 0, magnus = 0, buoyancy = 0 -> E_k + E_p = const!
  const vac = { x: 0, y: 100, vx: 120, vy: -240 };
  const g = 540;
  const energy = (b: typeof vac) => 0.5 * (b.vx * b.vx + b.vy * b.vy) - g * b.y;
  const e0 = energy(vac);
  for (let i = 0; i < 600; i++) {
    stepVelocityVerletFluid2D(
      vac,
      {
        gravityPx: g,
        buoyancyRatio: 0,
        windVx: 0,
        airDensity: 0,
        dragCoeffPerPx: 0,
        omegaRadS: 0,
        magnusScale: 0,
      },
      1 / 120,
    );
  }
  const e1 = energy(vac);
  assert.ok(Math.abs(e1 - e0) / Math.abs(e0) < 1e-4, `Symplectic Verlet must conserve energy in vacuum (${e0} vs ${e1})`);

  // 2. Quadratic drag converges to exact analytical terminal velocity v_t = sqrt(g / k)
  const kDrag = 0.004;
  const expectedVt = Math.sqrt(g / kDrag);
  const falling = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let i = 0; i < 1200; i++) {
    stepVelocityVerletFluid2D(
      falling,
      {
        gravityPx: g,
        buoyancyRatio: 0,
        windVx: 0,
        airDensity: 1.225,
        dragCoeffPerPx: kDrag,
        omegaRadS: 0,
        magnusScale: 0,
      },
      1 / 120,
    );
  }
  assert.ok(
    Math.abs(falling.vy - expectedVt) / expectedVt < 0.005,
    `Quadratic drag terminal speed should converge to ${expectedVt.toFixed(2)} (got ${falling.vy.toFixed(2)})`,
  );

  // Verify SI terminal velocity helper matches sqrt(2mg / (rho * CdA))
  const siVt = computeTerminalVelocity(HERO_MASS_KG, 9.80665, 1.225, HERO_CD_AREA_M2);
  const expectedSiVt = Math.sqrt((2 * HERO_MASS_KG * 9.80665) / (1.225 * HERO_CD_AREA_M2));
  assert.ok(Math.abs(siVt - expectedSiVt) < 1e-9);

  // 3. Magnus spin lift curves spinning projectiles vertically vs non-spinning control
  const control = { x: 0, y: 100, vx: 220, vy: 0 };
  const backspin = { x: 0, y: 100, vx: 220, vy: 0 };
  const topspin = { x: 0, y: 100, vx: 220, vy: 0 };
  for (let i = 0; i < 60; i++) {
    stepVelocityVerletFluid2D(
      control,
      { gravityPx: g, buoyancyRatio: 0, windVx: 0, airDensity: 1.225, dragCoeffPerPx: 0.002, omegaRadS: 0, magnusScale: 0.015 },
      1 / 120,
    );
    stepVelocityVerletFluid2D(
      backspin,
      { gravityPx: g, buoyancyRatio: 0, windVx: 0, airDensity: 1.225, dragCoeffPerPx: 0.002, omegaRadS: -18, magnusScale: 0.015 },
      1 / 120,
    );
    stepVelocityVerletFluid2D(
      topspin,
      { gravityPx: g, buoyancyRatio: 0, windVx: 0, airDensity: 1.225, dragCoeffPerPx: 0.002, omegaRadS: 18, magnusScale: 0.015 },
      1 / 120,
    );
  }
  assert.ok(backspin.y < control.y - 2, `Backspin must generate upward Magnus lift (backspin y=${backspin.y}, control y=${control.y})`);
  assert.ok(topspin.y > control.y + 2, `Topspin must dip downward via Magnus force (topspin y=${topspin.y}, control y=${control.y})`);
});

test('2D Rigid-Body Ground Impact: restitution, Coulomb friction cone & spin-velocity coupling', () => {
  const backspinHit = resolveRigidBodyGroundImpact(100, 180, -30, 4, 0.5, 0.85, 540, 1 / 120);
  const topspinHit = resolveRigidBodyGroundImpact(100, 180, 30, 4, 0.5, 0.85, 540, 1 / 120);
  assert.ok(Math.abs(backspinHit.vy - -90) < 1e-6, 'Normal bounce velocity must equal -e * vy');
  assert.ok(
    topspinHit.vx > backspinHit.vx + 10,
    `Topspin should kick forward more than backspin (top=${topspinHit.vx}, back=${backspinHit.vx})`,
  );

  const iceHit = resolveRigidBodyGroundImpact(160, 180, 0, 4, 0.5, 0.14, 540, 1 / 120);
  const roadHit = resolveRigidBodyGroundImpact(160, 180, 0, 4, 0.5, 0.85, 540, 1 / 120);
  assert.ok(iceHit.vx > roadHit.vx + 15, `Ice bounce should preserve more horizontal speed than dry road (${iceHit.vx} vs ${roadHit.vx})`);
});

test('Biome Atmospheric Physics: Sunken Atlantis buoyancy & Astral exosphere low drag + live SI Telemetry', () => {
  const seaLevel = getBiomeAtmosphere(0, 'classic');
  const atlantis = getBiomeAtmosphere(7, 'classic');
  const astral = getBiomeAtmosphere(9, 'classic');
  const plastic = getBiomeAtmosphere(0, 'plastic');

  assert.equal(seaLevel, BIOME_ATMOSPHERES[0]);
  assert.equal(plastic, PLASTIC_ATMOSPHERE);
  assert.ok(atlantis.buoyancyRatio >= 0.4, `Sunken Atlantis must have strong Archimedes buoyancy (got ${atlantis.buoyancyRatio})`);
  assert.ok(astral.airDensityKgM3 < seaLevel.airDensityKgM3 * 0.45, `Astral exosphere must have thin air density (got ${astral.airDensityKgM3})`);

  // Verify debris falls slower in Atlantis (Archimedes buoyancy) than in Highlands
  const stateLand = createInitialState(0, 'playing', 'stride');
  stateLand.zoneIndex = 0;
  const stateSea = createInitialState(0, 'playing', 'stride');
  stateSea.zoneIndex = 7;

  spawnDebris(stateLand, 120, 100, 1, ['#FFFFFF'], 'shard', 45, 155, 0.4, () => 0.5);
  spawnDebris(stateSea, 120, 100, 1, ['#FFFFFF'], 'shard', 45, 155, 0.4, () => 0.5);
  stateLand.debris[0].vx = 0;
  stateLand.debris[0].vy = 0;
  stateLand.debris[0].vRot = 0;
  stateSea.debris[0].vx = 0;
  stateSea.debris[0].vy = 0;
  stateSea.debris[0].vRot = 0;

  for (let i = 0; i < 30; i++) {
    stepDebrisPhysics(stateLand, 1 / 60);
    stepDebrisPhysics(stateSea, 1 / 60);
  }
  assert.ok(
    stateSea.debris[0].y < stateLand.debris[0].y - 5,
    `Atlantis buoyancy should reduce debris fall distance (${stateSea.debris[0].y} vs ${stateLand.debris[0].y})`,
  );

  // Verify live SI telemetry is populated accurately during simulation
  const sim = createInitialState(0, 'playing', 'stride');
  stepSimulation(sim, 1 / 60, IDLE, makeSeededRng(42));
  const hud = extractHudSnapshot(sim);
  const expectedVxMs = sim.speed * METERS_PER_PIXEL;
  assert.ok(Math.abs(hud.physics.vxMs - expectedVxMs) < 0.05, 'Telemetry vxMs should match calibrated SI speed');
  assert.ok(hud.physics.kineticEnergyJ > 1000, 'Sprinting hero kinetic energy should be realistic (> 1 kJ)');
  assert.ok(hud.physics.reynoldsNumber > 1e5, 'Sprinting humanoid Reynolds number should be turbulent (> 1e5)');
  assert.ok(Math.abs(hud.physics.gForce - 1.0) < 0.05, `Running on level ground must read ~1.00G (got ${hud.physics.gForce})`);
  assert.equal(hud.physics.atmosphereLabel, 'ISA Sea Level');
});

test('Bug Regression 1.1: Physics accumulator caps residual after lag spikes (no 2x spiral)', () => {
  const state = createInitialState(0, 'playing', 'stride');
  state.physicsAccumulator = 0.08;
  const substeps = consumePhysicsSubsteps(state, 0.05);
  assert.equal(substeps.length, MAX_PHYSICS_SUBSTEPS);
  assert.ok(
    state.physicsAccumulator <= FIXED_PHYSICS_DT + 1e-6,
    `Accumulator must cap residual <= 1 substep (got ${state.physicsAccumulator})`,
  );
  assert.equal(consumePhysicsSubsteps(state, Number.NaN).length, 0);
  assert.equal(consumePhysicsSubsteps(state, -0.1).length, 0);
});

test('Bug Regression 1.2: Hitstop freeze-frames latch Jump, Dash, and Duck inputs instead of swallowing them', () => {
  const rng = makeSeededRng(1202);
  const state = createInitialState(0, 'playing', 'stride');
  state.hitstopTimer = 0.012; // ends on frame 1

  // Player taps Jump during hitstop freeze-frame
  stepSimulation(state, 1 / 60, { ...IDLE, jumpHeld: true, jumpJustPressed: true }, rng);
  assert.equal(state.hitstopTimer, 0, 'Hitstop timer expires cleanly');
  assert.ok(state.player.jumpBufferTimer > 0, 'Jump press must be buffered during hitstop');

  // Next frame exits hitstop with no new press -> buffered jump executes!
  stepSimulation(state, 1 / 60, { ...IDLE, jumpHeld: true }, rng);
  assert.equal(state.player.onGround, false, 'Latched hitstop jump must fire as soon as freeze-frame ends');
  assert.ok(state.player.vy < -200, `Hero should launch upward (vy=${state.player.vy})`);

  // Also verify Dash input latched during hitstop
  state.hitstopTimer = 0.012;
  stepSimulation(state, 1 / 60, { ...IDLE, dashJustPressed: true }, rng);
  assert.equal(state.hitstopDashQueued, true, 'Dash press must be latched during hitstop');
  stepSimulation(state, 1 / 60, IDLE, rng);
  assert.ok(state.player.dashTimer > 0, 'Latched hitstop dash must fire as soon as freeze-frame ends');
});

test('Bug Regression 1.3: Buffered jump does NOT overwrite Spring Pad launch velocity', () => {
  const rng = makeSeededRng(1303);
  const state = createInitialState(0, 'playing', 'stride');
  state.player.y = GROUND_Y - 65;
  state.player.vy = 160;
  state.player.onGround = false;
  state.player.coyoteTimer = 0;
  state.player.jumpsRemaining = 0; // Spent double-jump in midair; player buffers jump right before hitting Spring Pad
  state.player.jumpBufferTimer = 0.1;
  state.platforms.push({
    id: 999,
    x: state.player.x - 10,
    y: GROUND_Y - 64,
    width: 56,
    height: 10,
    kind: 'spring',
    originX: state.player.x - 10,
    originY: GROUND_Y - 64,
    patrolAxis: 'x',
    patrolAmp: 0,
    patrolSpeed: 0,
    patrolPhase: 0,
    crumbling: false,
    crumbleTimer: 0,
    collapsed: false,
    fallVy: 0,
    springAnimTimer: 0,
  });

  stepSimulation(state, 1 / 60, IDLE, rng);
  assert.equal(state.player.jumpBufferTimer, 0, 'Spring Pad launch must clear jumpBufferTimer');
  assert.ok(
    state.player.vy < SPRING_LAUNCH_VELOCITY * 0.85,
    `Spring Pad launch velocity must stay sky-high (got vy=${state.player.vy}, launch=${SPRING_LAUNCH_VELOCITY})`,
  );
});

test('Bug Regression 1.4: One-way platform drop-through does NOT trigger same-step Ground Slam / fast-fall', () => {
  const rng = makeSeededRng(1404);
  const state = createInitialState(0, 'playing', 'stride');
  state.platforms.push({
    id: 1001,
    x: state.player.x - 12,
    y: GROUND_Y - 56,
    width: 64,
    height: 10,
    kind: 'solid',
    originX: state.player.x - 12,
    originY: GROUND_Y - 56,
    patrolAxis: 'x',
    patrolAmp: 0,
    patrolSpeed: 0,
    patrolPhase: 0,
    crumbling: false,
    crumbleTimer: 0,
    collapsed: false,
    fallVy: 0,
    springAnimTimer: 0,
  });
  state.player.y = GROUND_Y - 56;
  state.player.onGround = true;
  state.player.onPlatform = true;
  state.player.vy = 0;

  stepSimulation(state, 1 / 120, { ...IDLE, duckHeld: true, duckJustPressed: true }, rng);
  assert.equal(state.player.onPlatform, false, 'Player should drop off the platform');
  assert.equal(state.player.slamArmed, false, 'Same-substep drop-through must NOT arm Ground Slam');
  assert.ok(state.player.vy < 180, `Drop-through vy should be gentle (~110px/s), not slam speed (got ${state.player.vy})`);
});

test('Bug Regression 1.6: Elevated platforms ignore ground ice/puddle patches underneath', () => {
  const state = createInitialState(0, 'playing', 'stride');
  state.weather.puddlesAndPatches.push({
    id: 1,
    kind: 'ice',
    x: state.player.x - 20,
    width: 80,
    splashTimer: 0,
  });
  state.player.onGround = true;
  state.player.onPlatform = false;
  assert.equal(resolvePlayerSurface(state), 'ice', 'Ground runner over ice patch should feel ice traction');

  state.player.onPlatform = true;
  assert.equal(resolvePlayerSurface(state), 'normal', 'Runner standing on elevated platform must ignore ground ice below');
});

test('Bug Regression 2.1, 3.1 & 3.2: startLevel persists zoneIndex, Plastic Mode displays BRICK WORLD without self-crossfades', () => {
  const rng = makeSeededRng(2101);
  const title = createInitialState(0, 'title', 'stride');
  title.visualTheme = 'plastic';
  const started = startNewRun(title, { startLevel: 4 });

  assert.equal(started.level, 4, 'startLevel=4 must set level=4');
  assert.equal(started.zoneIndex, 3, 'startLevel=4 must start at zoneIndex=3');
  assert.equal(started.visualTheme, 'plastic');

  stepSimulation(started, 1 / 60, IDLE, rng);
  assert.equal(started.zoneIndex, 3, 'zoneIndex must NOT snap back to 0 on tick 1');

  const hud = extractHudSnapshot(started);
  assert.equal(hud.zoneName, 'BRICK WORLD', 'Plastic Mode HUD must show BRICK WORLD instead of classic biome name');
  assert.equal(hud.visualTheme, 'plastic');

  // BiomeTransitionController must NOT trigger spurious crossfades when zoneIndex ticks inside fixed Plastic theme
  const btc = new BiomeTransitionController();
  const f1 = btc.update({
    elapsed: 1.0,
    targetId: 'plastic',
    targetPalette: PLASTIC_BIOME_PALETTE,
    zoneIndex: 0,
    isTitle: false,
    distance: 100,
    allowAnticipation: false,
  });
  assert.equal(f1.isTransitioning, false);
  assert.equal(f1.activeId, 'plastic');

  const f2 = btc.update({
    elapsed: 2.0,
    targetId: 'plastic',
    targetPalette: PLASTIC_BIOME_PALETTE,
    zoneIndex: 1,
    isTitle: false,
    distance: 410,
    allowAnticipation: false,
  });
  assert.equal(f2.isTransitioning, false, 'Fixed Plastic theme must NOT self-crossfade when zoneIndex increments');
  assert.equal(f2.activeId, 'plastic');
});

test('Audit Regression: Boss projectile loop does not crash when Second Wind clears bossProjectiles mid-iteration', () => {
  const rng = makeSeededRng(4101);
  const state = createInitialState(0, 'playing', 'stride');
  state.gadgets.push('secondWind');
  state.player.secondWindUsed = false;
  state.player.hp = 1;
  state.player.invulnTimer = 0;

  // Put two projectiles in flight where index 1 hits the player and clears bossProjectiles.length = 0
  state.bossProjectiles.push(
    {
      id: 1,
      x: state.player.x + 200,
      y: state.player.y - 12,
      vx: -60,
      size: 10,
    },
    {
      id: 2,
      x: state.player.x + state.player.width * 0.5,
      y: state.player.y - state.player.height * 0.5,
      vx: -10,
      size: 14,
    },
  );

  assert.doesNotThrow(() => {
    stepSimulation(state, 1 / 120, IDLE, rng);
  }, 'Clearing state.bossProjectiles on Second Wind must not crash loop iteration');
  assert.equal(state.player.secondWindUsed, true, 'Second Wind should trigger on lethal boss projectile');
  assert.equal(state.bossProjectiles.length, 0, 'Second Wind should clear all boss projectiles');
});

test('Audit Regression: >120Hz consumePhysicsSubsteps preserves prior accumulator remainder', () => {
  const state = createInitialState(0, 'playing', 'stride');
  state.physicsAccumulator = 0.002;
  const frameDt = 1 / 240; // ~0.0041667s; combined with 0.002s is still < FIXED_PHYSICS_DT (0.0083333s)
  const steps = consumePhysicsSubsteps(state, frameDt);
  assert.equal(steps.length, 1);
  assert.ok(
    Math.abs(steps[0] - (0.002 + frameDt)) < 1e-9,
    `Expected full accumulated dt ${0.002 + frameDt}, got ${steps[0]}`,
  );
  assert.equal(state.physicsAccumulator, 0);
});

test('Audit Regression: Odyssey+ Remix ghost key & cached O(1) ghost playback sampling', () => {
  assert.equal(getOdysseyGhostKey(3, false), 'odyssey_3');
  assert.equal(getOdysseyGhostKey(3, true), 'odyssey_remix_3');

  const ghost: GhostData = {
    seed: 12345,
    mode: 'odyssey',
    stageOrLevel: 3,
    hero: 'stride',
    finalDistance: 30,
    frames: [
      { deltaDistStep: 10, heightStep: 0, ducking: false, special: false }, // +2.0m
      { deltaDistStep: 15, heightStep: 4, ducking: false, special: false }, // +3.0m
      { deltaDistStep: 20, heightStep: 2, ducking: true, special: false },  // +4.0m
    ],
  };

  // At t = 0.25s (frame index 1.25): distStart = 2.0m, curr delta = 3.0m -> 2.0 + 0.25 * 3.0 = 2.75m
  const sample = sampleGhostPlayback(ghost, 0.25);
  assert.ok(Math.abs(sample.distanceMeters - 2.75) < 1e-6, `Expected 2.75m, got ${sample.distanceMeters}`);
  assert.equal(sample.finished, false);

  // Past end of ghost recording: uses cached total distance in O(1)
  const finishedSample = sampleGhostPlayback(ghost, 10.0);
  assert.equal(finishedSample.finished, true);
  assert.equal(finishedSample.distanceMeters, 30);
});

test('Code Review Regression: NaN guards on shop bank, leaderboard, odyssey stage, daily date & biome atmosphere', () => {
  const shop = createDefaultShopState();
  const afterNaNCoins = addCoinsToBank(shop, Number.NaN);
  assert.equal(afterNaNCoins.coinsBank, shop.coinsBank);

  const afterNaNRun = recordLeaderboardRun(shop, {
    score: Number.NaN,
    distance: 100,
    characterId: 'stride',
    dateKey: '2026-12-29',
  });
  assert.equal(afterNaNRun.leaderboard.length, 0);

  const stage = getOdysseyStage(Number.NaN);
  assert.equal(stage.stage, 1);

  assert.ok(!getPreviousDateKey('not-a-date').includes('NaN'));
  assert.equal(getBiomeAtmosphere(Number.NaN).label, BIOME_ATMOSPHERES[0].label);
  assert.equal(resolveZoneDisplayName({ zoneIndex: Number.NaN, christmasTheme: false, visualTheme: 'classic' }), 'SUNLIT HIGHLANDS');
});

test('Code Review Regression: startNewRun propagates christmasTheme to visualTheme, resets windVx, and sets dragon pet cooldown', () => {
  const prev = createInitialState(0, 'playing', 'stride');
  prev.weather.windVx = -75;
  prev.weather.targetWindVx = -75;

  const next = startNewRun(prev, {
    christmasTheme: true,
    petId: 'dragon',
  });
  assert.equal(next.visualTheme, 'christmas');
  assert.equal(resolveZoneDisplayName(next), "SANTA'S VILLAGE");
  assert.equal(next.weather.windVx, 0);
  assert.equal(next.weather.targetWindVx, 0);
  assert.equal(next.petActionTimer, 20);
});

test('Code Review Regression: Omega Eclipse Phase 2 stomp clamps projTimer and queues telegraph SFX', () => {
  const rng = makeSeededRng(777);
  const state = createInitialState(0, 'playing', 'stride');
  const bossY = GROUND_Y - 36;
  state.boss = {
    id: 99,
    kind: 'omega',
    name: 'OMEGA ECLIPSE',
    x: state.player.x,
    y: bossY,
    baseY: bossY,
    targetX: 280,
    width: 34,
    height: 30,
    hp: 6,
    maxHp: 8,
    phaseTimer: 2.5,
    attackTimer: 5,
    projTimer: 2.2,
    hitFlash: 0,
    stompCooldown: 0,
    pendingLevel: 9,
  };
  state.omegaPhase = 1;
  state.player.y = bossY + 4;
  state.player.vy = 180;
  state.player.onGround = false;

  stepSimulation(state, 1 / 120, IDLE, rng);
  assert.equal(state.omegaPhase, 2);
  assert.ok((state.boss?.projTimer ?? 99) <= 0.55, `Expected projTimer <= 0.55, got ${state.boss?.projTimer}`);
  assert.ok(
    state.audioQueue.some((e) => e.type === 'telegraph'),
    'Expected Omega Phase 2 stomp transition to queue telegraph audio event',
  );
});


