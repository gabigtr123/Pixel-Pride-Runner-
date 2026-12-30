import type {
  AmbientBird,
  AmbientParticle,
  GameMode,
  GhostSample,
  HudSnapshot,
  InputState,
  RunState,
  StageDefinition,
  WorldId,
} from './types.ts';
import { createScarf, updateScarf } from './scarf.ts';
import { createCamera, updateCamera } from '../render/camera.ts';
import { sampleRibbonY, sampleTerrain, createTerrainSpan } from '../world/terrain.ts';
import { WORLD_PALETTES } from '../world/palettes.ts';
import { appendEndlessChunk } from '../world/endless.ts';

export const FIXED_DT = 1 / 120;
export const RUNNER_HALF_W = 0.28;
export const RUNNER_STAND_H = 1.62;
export const RUNNER_SLIDE_H = 0.78;

const GRAVITY = -38.0;
const APEX_GRAVITY = -22.5;
const GLIDE_MAX_FALL = -2.85;
const JUMP_VY = 14.8;
const DOUBLE_JUMP_VY = 13.4;
const DIVE_VY = -24.5;
const DASH_DURATION = 0.20;
const DASH_COOLDOWN = 0.92;
const DASH_SPEED_BONUS = 12.8;
const COYOTE_TIME = 0.115;
const JUMP_BUFFER_TIME = 0.125;
const DASH_BUFFER_TIME = 0.11;
const BRIDGE_GRACE_TIME = 0.44;
const PARTICLE_POOL_SIZE = 144;
const BIRD_POOL_SIZE = 14;

function createParticlePool(): AmbientParticle[] {
  const pool: AmbientParticle[] = [];
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 0.1,
      life: 0,
      maxLife: 0.5,
      color: '#FFFFFF',
      kind: 'dust',
    });
  }
  return pool;
}

function createBirdPool(startX: number, startY: number): AmbientBird[] {
  const pool: AmbientBird[] = [];
  for (let i = 0; i < BIRD_POOL_SIZE; i++) {
    const initial = i < 5;
    pool.push({
      active: initial,
      x: startX + 12 + i * 7.5,
      y: startY + 6.5 + (i % 3) * 1.4,
      z: -5.5 - (i % 4) * 1.8,
      vx: 4.5 + (i % 3) * 1.2,
      vy: 0.15,
      wingPhase: i * 1.1,
      scale: 0.28 + (i % 3) * 0.06,
    });
  }
  return pool;
}

export function spawnBirdFlock(state: RunState, originX: number, originY: number, count = 4): void {
  for (let i = 0; i < count; i++) {
    const b = state.birds[state.birdCursor];
    state.birdCursor = (state.birdCursor + 1) % state.birds.length;
    b.active = true;
    b.x = originX + (i - count * 0.5) * 1.1;
    b.y = originY + 1.4 + (i % 3) * 0.7;
    b.z = -3.6 - (i % 4) * 1.4;
    b.vx = state.runner.vx * 0.62 + 3.5 + i * 0.8;
    b.vy = 2.6 + (i % 2) * 1.1;
    b.wingPhase = i * 0.9;
    b.scale = 0.26 + (i % 3) * 0.06;
  }
}

export function spawnParticle(
  state: RunState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  maxLife: number,
  color: string,
  kind: AmbientParticle['kind']
): void {
  const p = state.particles[state.particleCursor];
  state.particleCursor = (state.particleCursor + 1) % state.particles.length;
  p.active = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.size = size;
  p.life = maxLife;
  p.maxLife = maxLife;
  p.color = color;
  p.kind = kind;
}

export function sampleGhostAt(
  ghost: GhostSample[] | null,
  time: number
): { x: number; y: number; sliding: boolean; gliding: boolean } | null {
  if (!ghost || ghost.length < 2) return null;
  if (time <= ghost[0].t) {
    return {
      x: ghost[0].x,
      y: ghost[0].y,
      sliding: ghost[0].sliding > 0,
      gliding: ghost[0].gliding > 0,
    };
  }
  const last = ghost[ghost.length - 1];
  if (time >= last.t) return null;

  let lo = 0;
  let hi = ghost.length - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (time < ghost[mid].t) hi = mid - 1;
    else if (time > ghost[mid + 1].t) lo = mid + 1;
    else {
      lo = mid;
      break;
    }
  }
  const a = ghost[lo];
  const b = ghost[lo + 1];
  const span = Math.max(0.001, b.t - a.t);
  const f = Math.max(0, Math.min(1, (time - a.t) / span));
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    sliding: a.sliding > 0,
    gliding: a.gliding > 0,
  };
}

export function createStageRun(
  stage: StageDefinition,
  ghostPlayback: GhostSample[] | null = null
): RunState {
  const startX = 4.0;
  const startTerrain = sampleTerrain(stage.spans, startX);
  const startY = startTerrain.solid ? startTerrain.y : 0;

  const structures = stage.structures.map((s) => ({
    ...s,
    triggered: false,
    shattered: false,
    shatterTime: 0,
    collapseTimer: 0,
    collapsed: false,
    fallOffset: 0,
  }));
  const shards = stage.shards.map((s) => ({
    ...s,
    collected: false,
    collectAnim: 0,
  }));

  return {
    mode: 'stage',
    phase: 'playing',
    worldId: stage.worldId,
    stageId: stage.id,
    stageName: stage.name,
    stageSubtitle: stage.subtitle,
    stageLength: stage.length,
    baseSpeed: stage.baseSpeed,
    zenMode: false,
    time: 0,
    distance: 0,
    shardsCollected: 0,
    totalShards: shards.length,
    shardGoal: stage.shardGoal,
    shardStreak: 0,
    shardStreakTimer: 0,
    somersaultsLanded: 0,
    flow: 0.14,
    peakFlow: 0.14,
    skyCycle: WORLD_PALETTES[stage.worldId].defaultSkyCycle,
    lightPulse: 0,
    hitstopTimer: 0,
    runner: {
      x: startX,
      y: startY,
      vx: stage.baseSpeed,
      vy: 0,
      grounded: true,
      groundSlope: startTerrain.slope,
      sliding: false,
      diving: false,
      gliding: false,
      inUpdraft: false,
      dashing: false,
      dashTimer: 0,
      dashCooldown: 0,
      grinding: false,
      grindStructureId: null,
      jumpsUsed: 0,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      dashBufferTimer: 0,
      runPhase: 0,
      leanAngle: 0,
      spinAngle: 0,
      spinArmed: false,
      spinCompleted: false,
      squashX: 1,
      squashY: 1,
      invulnTimer: 0,
      wallKickTimer: 0,
      zenRescueTimer: 0,
    },
    scarf: createScarf(startX, startY + 1.18),
    camera: createCamera(startX, startY),
    spans: stage.spans,
    structures,
    shards,
    landmarks: stage.landmarks,
    particles: createParticlePool(),
    particleCursor: 0,
    birds: createBirdPool(startX, startY),
    birdCursor: 5,
    ghostPlayback,
    ghostRecording: [{ t: 0, x: startX, y: startY, sliding: 0, gliding: 0 }],
    ghostRecordTimer: 0,
    events: [],
    endlessCursorX: stage.length,
    endlessCursorY: startY,
    endlessNextId: 9000,
    isTitleDemo: false,
    completeGlideTimer: 0,
  };
}

export function createEndlessRun(
  worldId: WorldId,
  isTitleDemo = false,
  zenMode = false
): RunState {
  const startX = 4.0;
  const startY = 0;
  const introSpan = createTerrainSpan(1, [
    { x: -24, y: 0 },
    { x: 18, y: 0 },
    { x: 42, y: -1.4 },
  ]);

  const state: RunState = {
    mode: 'endless' as GameMode,
    phase: isTitleDemo ? 'title' : 'playing',
    worldId,
    stageId: null,
    stageName: isTitleDemo
      ? WORLD_PALETTES[worldId].title
      : zenMode
        ? 'Zen Horizon'
        : 'Endless Horizon',
    stageSubtitle: isTitleDemo
      ? WORLD_PALETTES[worldId].subtitle
      : zenMode
        ? 'Infinite serene glide'
        : 'Dawn to Starlight',
    stageLength: 0,
    baseSpeed: isTitleDemo ? 13.5 : 15.0,
    zenMode: !isTitleDemo && zenMode,
    time: 0,
    distance: 0,
    shardsCollected: 0,
    totalShards: 0,
    shardGoal: 0,
    shardStreak: 0,
    shardStreakTimer: 0,
    somersaultsLanded: 0,
    flow: isTitleDemo ? 0.38 : 0.16,
    peakFlow: 0.16,
    skyCycle: WORLD_PALETTES[worldId].defaultSkyCycle,
    lightPulse: 0,
    hitstopTimer: 0,
    runner: {
      x: startX,
      y: startY,
      vx: isTitleDemo ? 13.5 : 15.0,
      vy: 0,
      grounded: true,
      groundSlope: 0,
      sliding: false,
      diving: false,
      gliding: false,
      inUpdraft: false,
      dashing: false,
      dashTimer: 0,
      dashCooldown: 0,
      grinding: false,
      grindStructureId: null,
      jumpsUsed: 0,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      dashBufferTimer: 0,
      runPhase: 0,
      leanAngle: 0,
      spinAngle: 0,
      spinArmed: false,
      spinCompleted: false,
      squashX: 1,
      squashY: 1,
      invulnTimer: 0,
      wallKickTimer: 0,
      zenRescueTimer: 0,
    },
    scarf: createScarf(startX, startY + 1.18),
    camera: createCamera(startX, startY),
    spans: [introSpan],
    structures: [],
    shards: [],
    landmarks: [
      { x: 31, y: -1.4, kind: 'astrolabe', scale: 1.12, layer: 'mid' },
      { x: 58, y: -2.0, kind: 'spire', scale: 1.32, layer: 'far' },
    ],
    particles: createParticlePool(),
    particleCursor: 0,
    birds: createBirdPool(startX, startY),
    birdCursor: 5,
    ghostPlayback: null,
    ghostRecording: [],
    ghostRecordTimer: 0,
    events: [],
    endlessCursorX: 42,
    endlessCursorY: -1.4,
    endlessNextId: 100,
    isTitleDemo,
    completeGlideTimer: 0,
  };

  for (let i = 0; i < 4; i++) {
    appendEndlessChunk(state, isTitleDemo);
  }
  return state;
}

function computeDemoInput(state: RunState): InputState {
  const r = state.runner;
  let shouldSlide = false;
  for (let i = 0; i < state.structures.length; i++) {
    const s = state.structures[i];
    if (s.kind === 'arch' && r.x >= s.x - 1.8 && r.x <= s.x + s.width + 0.4) {
      shouldSlide = true;
      break;
    }
  }
  return {
    jumpHeld: false,
    jumpPressed: false,
    diveHeld: shouldSlide,
    dashPressed: false,
  };
}

function addFlow(state: RunState, delta: number): void {
  state.flow = Math.max(0, Math.min(1, state.flow + delta));
  if (state.flow > state.peakFlow) {
    state.peakFlow = state.flow;
  }
}

export function stepRun(state: RunState, rawInput: InputState, dt: number): void {
  if (state.phase === 'paused' || state.phase === 'fallen') {
    return;
  }

  // Tactile micro-hitstop on crystal shatter: particles & birds keep breathing while motion pauses briefly
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    state.camera.shake = Math.max(0, state.camera.shake - dt * 2.0);
    updateParticles(state, dt * 0.45);
    updateBirds(state, dt * 0.45);
    return;
  }

  const input = state.isTitleDemo ? computeDemoInput(state) : rawInput;
  const r = state.runner;
  const palette = WORLD_PALETTES[state.worldId];

  state.time += dt;
  state.lightPulse = Math.max(0, state.lightPulse - dt * 2.2);
  if (state.shardStreakTimer > 0) {
    state.shardStreakTimer = Math.max(0, state.shardStreakTimer - dt);
    if (state.shardStreakTimer === 0) state.shardStreak = 0;
  }

  if (state.mode === 'endless' && !state.isTitleDemo) {
    state.skyCycle = (state.skyCycle + dt / 150) % 1;
  }

  if (state.mode === 'endless') {
    while (state.endlessCursorX < r.x + 135) {
      appendEndlessChunk(state, state.isTitleDemo);
    }
  }

  // Ambient drifting wind filaments across the sky
  if (Math.random() < dt * (2.6 + state.flow * 3.8)) {
    spawnParticle(
      state,
      state.camera.x + state.camera.viewHeight * 0.95,
      state.camera.y + (Math.random() - 0.35) * state.camera.viewHeight * 0.72,
      -(10 + Math.random() * 8 + state.flow * 6),
      (Math.random() - 0.5) * 0.8,
      0.9 + Math.random() * 1.4,
      1.6,
      palette.skyHorizon,
      'wind'
    );
  }

  // Serene Sanctum completion glide
  if (state.phase === 'complete') {
    state.completeGlideTimer += dt;
    const prevX = r.x;
    r.vx = Math.max(0, r.vx - 9.5 * dt);
    r.x += r.vx * dt;
    const ground = sampleTerrain(state.spans, r.x);
    if (ground.solid) {
      if (r.y <= ground.y + 0.2 || r.grounded) {
        r.y = ground.y;
        r.vy = 0;
        r.grounded = true;
        r.groundSlope = ground.slope;
      } else {
        r.vy += GRAVITY * dt;
        r.y = Math.max(ground.y, r.y + r.vy * dt);
      }
    }
    r.sliding = false;
    r.dashing = false;
    r.gliding = false;
    r.spinAngle = 0;
    r.runPhase += (r.x - prevX) * 1.15;
    r.squashX += (1 - r.squashX) * Math.min(1, dt * 14);
    r.squashY += (1 - r.squashY) * Math.min(1, dt * 14);
    updateScarf(state.scarf, r, state.flow, state.time, dt);
    updateCamera(state.camera, r, state.flow, ground.solid ? ground.y : r.y, dt);
    updateParticles(state, dt);
    updateBirds(state, dt);
    return;
  }

  // --- Timers & Input Buffers ---
  r.dashCooldown = Math.max(0, r.dashCooldown - dt);
  r.invulnTimer = Math.max(0, r.invulnTimer - dt);
  r.wallKickTimer = Math.max(0, r.wallKickTimer - dt);
  r.zenRescueTimer = Math.max(0, r.zenRescueTimer - dt);

  if (input.jumpPressed) {
    r.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    r.jumpBufferTimer = Math.max(0, r.jumpBufferTimer - dt);
  }

  if (input.dashPressed) {
    r.dashBufferTimer = DASH_BUFFER_TIME;
  } else {
    r.dashBufferTimer = Math.max(0, r.dashBufferTimer - dt);
  }

  if (r.grounded || r.grinding) {
    r.coyoteTimer = COYOTE_TIME;
    r.jumpsUsed = 0;
  } else {
    r.coyoteTimer = Math.max(0, r.coyoteTimer - dt);
  }

  // --- Update Crumble Bridges ---
  for (let i = 0; i < state.structures.length; i++) {
    const s = state.structures[i];
    if (s.kind !== 'bridge') continue;
    if (s.triggered && !s.collapsed) {
      s.collapseTimer = (s.collapseTimer ?? 0) + dt;
      if (s.collapseTimer >= BRIDGE_GRACE_TIME) {
        s.collapsed = true;
      }
    }
    if (s.collapsed) {
      s.fallOffset = (s.fallOffset ?? 0) + 18.0 * dt;
    }
  }

  // --- Light Dash Activation ---
  if (r.dashBufferTimer > 0 && r.dashCooldown <= 0 && !r.dashing) {
    r.dashing = true;
    r.dashTimer = DASH_DURATION;
    r.dashCooldown = DASH_COOLDOWN;
    r.dashBufferTimer = 0;
    r.diving = false;
    r.gliding = false;
    r.grinding = false;
    r.grindStructureId = null;
    r.vy = Math.max(0, r.vy * 0.15);
    r.vx = Math.max(r.vx, state.baseSpeed + DASH_SPEED_BONUS);
    r.squashX = 1.28;
    r.squashY = 0.78;
    state.events.push({ type: 'dash' });
    for (let i = 0; i < 8; i++) {
      spawnParticle(
        state,
        r.x - 0.2,
        r.y + 0.8 + (Math.random() - 0.5) * 0.7,
        -4 - Math.random() * 6,
        (Math.random() - 0.5) * 2.2,
        0.16 + Math.random() * 0.12,
        0.34,
        palette.accentGlow,
        'spark'
      );
    }
  }

  // --- Jump & Double Jump ---
  if (r.jumpBufferTimer > 0) {
    const canPrimaryJump = r.grounded || r.grinding || r.coyoteTimer > 0;
    const canDoubleJump = !canPrimaryJump && r.jumpsUsed < 2;
    if (canPrimaryJump || canDoubleJump) {
      const isSecond = !canPrimaryJump;
      r.vy = isSecond ? DOUBLE_JUMP_VY : JUMP_VY;
      r.grounded = false;
      r.grinding = false;
      r.grindStructureId = null;
      r.sliding = false;
      r.diving = false;
      r.gliding = false;
      r.coyoteTimer = 0;
      r.jumpBufferTimer = 0;
      r.jumpsUsed = isSecond ? 2 : 1;
      if (isSecond) {
        r.spinArmed = true;
      }
      r.squashX = 0.82;
      r.squashY = 1.24;
      state.events.push({ type: 'jump', second: isSecond });

      const burstCount = isSecond ? 7 : 5;
      for (let i = 0; i < burstCount; i++) {
        spawnParticle(
          state,
          r.x + (Math.random() - 0.5) * 0.5,
          r.y + 0.08,
          (Math.random() - 0.5) * 3.2 - r.vx * 0.12,
          0.6 + Math.random() * 2.2,
          isSecond ? 0.15 : 0.18,
          0.38,
          isSecond ? palette.accentGlow : palette.terrainCrest,
          isSecond ? 'spark' : 'dust'
        );
      }
    }
  }

  // Variable jump height (gentle cut if jump released early while ascending)
  if (!input.jumpHeld && r.vy > 6.5 && !r.dashing && r.wallKickTimer <= 0 && !r.inUpdraft) {
    r.vy -= 48.0 * dt;
  }

  // --- Slide, Momentum Dive, Cloak Glide & Aerial Somersault ---
  if (r.grounded && !r.dashing) {
    r.sliding = input.diveHeld;
    r.diving = false;
    r.gliding = false;
  } else if (!r.grounded && !r.grinding && !r.dashing) {
    r.sliding = false;
    if (input.diveHeld) {
      r.diving = true;
      r.gliding = false;
      r.vy = Math.min(r.vy, DIVE_VY);
    } else {
      r.diving = false;
      // Cloak Wingsuit Glide: hold Jump while descending after Jump/Updraft for silky soaring!
      const canGlide = input.jumpHeld && (r.vy < -0.6 || r.inUpdraft) && (r.jumpsUsed >= 1 || r.inUpdraft);
      r.gliding = canGlide;
      if (r.gliding) {
        r.vy = Math.max(r.vy, GLIDE_MAX_FALL);
        addFlow(state, dt * 0.06);
        if (Math.random() < dt * 20) {
          spawnParticle(
            state,
            r.x - 0.35,
            r.y + 1.05,
            -r.vx * 0.22,
            (Math.random() - 0.5) * 0.6,
            0.12,
            0.36,
            palette.accentGlow,
            'spark'
          );
        }
      }
    }

    // Graceful Sky Somersault when armed (after double jump, monolith kick, gate, or updraft)
    if (r.spinArmed && input.jumpHeld && !r.spinCompleted) {
      r.spinAngle += dt * 11.4; // Smooth ~0.55s full 360° backflip
      if (r.spinAngle >= Math.PI * 2) {
        r.spinAngle = 0;
        r.spinCompleted = true;
        r.spinArmed = false;
        spawnParticle(state, r.x, r.y + 0.9, 0, 0, 0.35, 0.34, palette.accentGlow, 'ring');
      }
    } else if (r.spinAngle > 0 && !input.jumpHeld) {
      // Ease upright cleanly if player releases mid-spin
      r.spinAngle = Math.max(0, r.spinAngle - dt * 14);
    }
  }

  // --- Horizontal Speed & Slope Momentum ---
  const endlessPaceBonus =
    state.mode === 'endless' && !state.isTitleDemo
      ? Math.min(6.2, state.distance * 0.0045)
      : 0;
  const flowBonus = state.flow * 3.8;
  const targetCruise = state.baseSpeed + endlessPaceBonus + flowBonus;

  if (r.dashing) {
    r.dashTimer -= dt;
    r.vy = 0;
    if (r.dashTimer <= 0) {
      r.dashing = false;
    }
  } else {
    if (r.grounded && r.groundSlope < -0.05) {
      const slopeBoost = -r.groundSlope * (r.sliding ? 26.0 : 14.0);
      r.vx += slopeBoost * dt;
      if (r.sliding) {
        addFlow(state, dt * 0.16);
      }
    }
    // Slight forward wind lift while Cloak-Gliding
    if (r.gliding && r.vx < targetCruise + 2.5) {
      r.vx += 4.2 * dt;
    }
    const maxAllowed = targetCruise + 11.5;
    if (r.vx < targetCruise) {
      r.vx += (targetCruise - r.vx) * Math.min(1, dt * 4.5);
    } else if (r.vx > targetCruise) {
      r.vx -= (r.vx - targetCruise) * Math.min(1, dt * 1.45);
    }
    r.vx = Math.min(r.vx, maxAllowed);
  }

  if (!state.isTitleDemo) {
    state.flow = Math.max(0.08, state.flow - dt * 0.025);
  }

  // --- Ascending Wind Draft Lift (Updraft Columns) ---
  r.inUpdraft = false;
  for (let i = 0; i < state.structures.length; i++) {
    const s = state.structures[i];
    if (s.kind !== 'updraft') continue;
    if (
      r.x + RUNNER_HALF_W >= s.x &&
      r.x - RUNNER_HALF_W <= s.x + s.width &&
      r.y + RUNNER_STAND_H >= s.y &&
      r.y <= s.y + s.height
    ) {
      r.inUpdraft = true;
      r.grounded = false;
      r.diving = false;
      r.dashCooldown = 0;
      r.spinArmed = true;
      const liftAccel = r.gliding ? 72.0 : 54.0;
      const maxLiftVy = r.gliding ? 14.2 : 10.6;
      r.vy = Math.min(maxLiftVy, r.vy + liftAccel * dt);
      addFlow(state, dt * 0.18);
      if (!s.triggered) {
        s.triggered = true;
        state.events.push({ type: 'updraft' });
        spawnBirdFlock(state, s.x + s.width * 0.5, r.y + 1.5, 4);
      }
      if (Math.random() < dt * 26) {
        spawnParticle(
          state,
          s.x + Math.random() * s.width,
          r.y - 0.3 + Math.random() * 1.2,
          (Math.random() - 0.5) * 1.4,
          7.5 + Math.random() * 5.0,
          0.13,
          0.45,
          palette.accentGlow,
          'spark'
        );
      }
    }
  }

  // --- Integrate Position ---
  const prevX = r.x;
  const prevY = r.y;
  r.x += r.vx * dt;

  if (r.grinding && r.grindStructureId !== null) {
    const rail = state.structures.find((s) => s.id === r.grindStructureId);
    if (rail && rail.kind === 'ribbon' && r.x <= rail.x + rail.width + 0.15) {
      const endY = rail.endY ?? rail.y;
      const sample = sampleRibbonY(rail.x, rail.y, rail.width, endY, r.x);
      r.y = sample.y;
      r.vy = 0;
      r.groundSlope = sample.slope;
      addFlow(state, dt * 0.24);
      if (Math.random() < 0.45) {
        spawnParticle(
          state,
          r.x - 0.15,
          r.y + 0.06,
          -r.vx * 0.25,
          1.2 + Math.random() * 1.5,
          0.11,
          0.26,
          palette.accentGlow,
          'spark'
        );
      }
    } else {
      r.grinding = false;
      r.grindStructureId = null;
      r.vy = 6.6;
      r.dashCooldown = 0;
      r.spinArmed = true;
    }
  } else if (!r.dashing) {
    if (!r.inUpdraft) {
      const g = Math.abs(r.vy) < 3.2 && input.jumpHeld && !r.diving ? APEX_GRAVITY : GRAVITY;
      r.vy += g * dt;
      if (r.gliding) {
        r.vy = Math.max(r.vy, GLIDE_MAX_FALL);
      }
    }
    r.y += r.vy * dt;
  }

  // --- Terrain, Viaducts, Arches & Crumble Bridges Landing ---
  const terrain = sampleTerrain(state.spans, r.x);
  let landedY: number | null = null;
  let landedSlope = 0;
  let landedBridge: typeof state.structures[number] | null = null;

  if (terrain.solid) {
    const wasOnGround = r.grounded && prevY <= terrain.y + 0.55;
    const crossedDown = prevY >= terrain.y - 0.35 && r.y <= terrain.y + 0.05 && r.vy <= 0;
    const ledgeMantle =
      !r.grounded &&
      r.vy <= 4 &&
      prevY < terrain.y &&
      terrain.y - r.y <= 0.72 &&
      r.x - terrain.span!.startX < 1.8;
    if (wasOnGround || crossedDown || ledgeMantle) {
      landedY = terrain.y;
      landedSlope = terrain.slope;
    }
  }

  for (let i = 0; i < state.structures.length; i++) {
    const s = state.structures[i];
    if (r.x + RUNNER_HALF_W < s.x || r.x - RUNNER_HALF_W > s.x + s.width) continue;

    if (s.kind === 'platform' || s.kind === 'arch' || (s.kind === 'bridge' && !s.collapsed)) {
      const topY = s.y + s.height;
      if (prevY >= topY - 0.38 && r.y <= topY + 0.08 && r.vy <= 0) {
        if (landedY === null || topY > landedY) {
          landedY = topY;
          landedSlope = 0;
          landedBridge = s.kind === 'bridge' ? s : null;
        }
      }
    } else if (s.kind === 'ribbon' && !r.grinding && r.vy <= 2.0) {
      const endY = s.endY ?? s.y;
      const sample = sampleRibbonY(s.x, s.y, s.width, endY, r.x);
      if (prevY >= sample.y - 0.55 && r.y <= sample.y + 0.45) {
        r.grinding = true;
        r.grindStructureId = s.id;
        r.y = sample.y;
        r.vy = 0;
        r.grounded = false;
        r.diving = false;
        r.gliding = false;
        r.dashCooldown = 0;
        state.events.push({ type: 'grindStart' });
        addFlow(state, 0.12);
      }
    }
  }

  if (!r.grinding) {
    if (landedY !== null) {
      const wasAirborne = !r.grounded;
      const impactSpeed = -r.vy;
      r.y = landedY;
      r.vy = 0;
      r.grounded = true;
      r.groundSlope = landedSlope;
      r.jumpsUsed = 0;
      r.gliding = false;
      r.dashCooldown = Math.min(r.dashCooldown, 0.05);

      // Trigger crumble bridge graceful drop after feet touch it
      if (landedBridge && !landedBridge.triggered) {
        landedBridge.triggered = true;
        landedBridge.collapseTimer = 0;
        state.events.push({ type: 'bridgeCrumble' });
        for (let k = 0; k < 6; k++) {
          spawnParticle(
            state,
            landedBridge.x + Math.random() * landedBridge.width,
            landedBridge.y,
            (Math.random() - 0.5) * 2.0,
            -1.2 - Math.random() * 2.2,
            0.16,
            0.48,
            palette.archFace,
            'dust'
          );
        }
      }

      if (wasAirborne) {
        // Sky Somersault clean landing reward!
        if (r.spinCompleted) {
          state.somersaultsLanded++;
          r.vx = Math.min(r.vx + 4.8, targetCruise + 9.5);
          addFlow(state, 0.24);
          state.lightPulse = Math.max(state.lightPulse, 0.45);
          state.events.push({ type: 'somersault' });
          spawnParticle(state, r.x, r.y + 0.15, 0, 0, 0.45, 0.42, palette.accentGlow, 'ring');
        }
        r.spinAngle = 0;
        r.spinArmed = false;
        r.spinCompleted = false;

        if (impactSpeed > 3.0) {
          if (r.diving) {
            r.vx = Math.min(r.vx + 6.5, targetCruise + 9.8);
            r.sliding = input.diveHeld;
            addFlow(state, 0.18);
            state.camera.shake = Math.max(state.camera.shake, 0.22);
          }
          r.diving = false;
          r.squashX = Math.min(1.32, 1.08 + impactSpeed * 0.01);
          r.squashY = Math.max(0.72, 0.92 - impactSpeed * 0.008);
          state.events.push({ type: 'land', impact: Math.min(1, impactSpeed / 22) });

          for (let i = 0; i < 6; i++) {
            spawnParticle(
              state,
              r.x + (Math.random() - 0.5) * 0.6,
              r.y + 0.05,
              (Math.random() - 0.5) * 4.0,
              0.5 + Math.random() * 1.6,
              0.16,
              0.34,
              palette.terrainCrest,
              'dust'
            );
          }
        }
      }
    } else {
      r.grounded = false;
      r.groundSlope = 0;
    }
  }

  // --- Structure Interactions (Gates, Barriers, Monoliths, Arches, Hazards) ---
  const heroH = r.sliding ? RUNNER_SLIDE_H : RUNNER_STAND_H;
  const heroLeft = r.x - RUNNER_HALF_W;
  const heroRight = r.x + RUNNER_HALF_W;
  const heroBottom = r.y;
  const heroTop = r.y + heroH;

  for (let i = 0; i < state.structures.length; i++) {
    const s = state.structures[i];
    if (s.shattered) {
      s.shatterTime = (s.shatterTime ?? 0) + dt;
      continue;
    }

    if (s.kind === 'gate' && !s.triggered) {
      if (
        heroRight >= s.x - 0.35 &&
        heroLeft <= s.x + s.width + 0.35 &&
        heroTop >= s.y - 0.3 &&
        heroBottom <= s.y + s.height + 0.3
      ) {
        s.triggered = true;
        r.dashCooldown = 0;
        r.jumpsUsed = Math.min(r.jumpsUsed, 1);
        r.spinArmed = true;
        r.vx = Math.max(r.vx + 4.8, targetCruise + 5.8);
        if (!r.grounded) {
          r.vy = Math.max(r.vy, 5.8);
        }
        addFlow(state, 0.24);
        state.lightPulse = 0.65;
        state.events.push({ type: 'gate', flow: state.flow });
        spawnBirdFlock(state, s.x + 2.5, s.y + s.height, 5);
        spawnParticle(state, s.x + s.width * 0.5, s.y + s.height * 0.5, 0, 0, 0.6, 0.45, palette.accentGlow, 'ring');
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2;
          spawnParticle(
            state,
            s.x + s.width * 0.5,
            s.y + s.height * 0.5,
            Math.cos(ang) * 5.5 + r.vx * 0.25,
            Math.sin(ang) * 5.5,
            0.14,
            0.42,
            palette.accentGlow,
            'spark'
          );
        }
      }
      continue;
    }

    if (s.kind === 'barrier') {
      if (
        heroRight >= s.x + 0.1 &&
        heroLeft <= s.x + s.width - 0.1 &&
        heroTop >= s.y + 0.1 &&
        heroBottom <= s.y + s.height - 0.15
      ) {
        if (r.dashing || r.invulnTimer > 0) {
          s.shattered = true;
          s.shatterTime = 0;
          addFlow(state, 0.22);
          state.hitstopTimer = 0.026;
          state.camera.shake = Math.max(state.camera.shake, 0.28);
          state.events.push({ type: 'shatter' });
          for (let k = 0; k < 14; k++) {
            spawnParticle(
              state,
              s.x + s.width * 0.5,
              s.y + Math.random() * s.height,
              r.vx * 0.5 + 3 + Math.random() * 7,
              (Math.random() - 0.3) * 8,
              0.22 + Math.random() * 0.14,
              0.55,
              palette.accent,
              'shard'
            );
          }
        } else if (!state.isTitleDemo) {
          if (handleHazardOrFall(state)) return;
        }
      }
      continue;
    }

    if (s.kind === 'monolith') {
      if (
        !s.triggered &&
        heroRight >= s.x - 0.15 &&
        heroLeft <= s.x + s.width * 0.7 &&
        heroTop >= s.y + 0.2 &&
        heroBottom <= s.y + s.height + 0.2
      ) {
        s.triggered = true;
        r.vy = 16.4;
        r.vx = Math.max(r.vx, targetCruise + 4.0);
        r.grounded = false;
        r.diving = false;
        r.gliding = false;
        r.dashing = false;
        r.jumpsUsed = 1;
        r.dashCooldown = 0;
        r.wallKickTimer = 0.18;
        r.spinArmed = true;
        r.squashX = 0.78;
        r.squashY = 1.28;
        addFlow(state, 0.20);
        state.camera.shake = Math.max(state.camera.shake, 0.18);
        state.events.push({ type: 'wallKick' });
        for (let k = 0; k < 9; k++) {
          spawnParticle(
            state,
            s.x,
            r.y + 0.8,
            -2 - Math.random() * 4,
            1 + Math.random() * 5,
            0.15,
            0.4,
            palette.accentGlow,
            'spark'
          );
        }
      }
      continue;
    }

    if (s.kind === 'arch') {
      const clearance = s.clearance ?? 1.18;
      const lintelBottom = s.y + clearance;
      const lintelTop = s.y + s.height;
      if (
        heroRight >= s.x + 0.22 &&
        heroLeft <= s.x + s.width - 0.22 &&
        heroTop > lintelBottom + 0.12 &&
        heroBottom < lintelTop - 0.22
      ) {
        if (r.dashing) {
          r.sliding = true;
        } else if (!state.isTitleDemo) {
          if (handleHazardOrFall(state)) return;
        }
      }
      continue;
    }

    if (s.kind === 'hazard' && !state.isTitleDemo && r.invulnTimer <= 0) {
      const padX = s.width * 0.24;
      const padY = s.height * 0.24;
      if (
        heroRight >= s.x + padX &&
        heroLeft <= s.x + s.width - padX &&
        heroTop >= s.y + 0.08 &&
        heroBottom <= s.y + s.height - padY
      ) {
        if (handleHazardOrFall(state)) return;
      }
    }
  }

  // --- Collect Light Shards ---
  const pickupRadiusSq = 1.15 * 1.15;
  const heroCenterY = r.y + heroH * 0.55;
  for (let i = 0; i < state.shards.length; i++) {
    const sh = state.shards[i];
    if (sh.collected) {
      sh.collectAnim = Math.min(1, sh.collectAnim + dt * 3.5);
      continue;
    }
    const dx = sh.x - r.x;
    const dy = sh.y - heroCenterY;
    if (dx * dx + dy * dy <= pickupRadiusSq) {
      sh.collected = true;
      sh.collectAnim = 0.01;
      state.shardsCollected++;
      state.shardStreak = Math.min(10, state.shardStreak + 1);
      state.shardStreakTimer = 1.8;
      addFlow(state, 0.045);
      state.events.push({ type: 'shard', streak: state.shardStreak });
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 + state.time;
        spawnParticle(
          state,
          sh.x,
          sh.y,
          Math.cos(ang) * 2.8 + r.vx * 0.2,
          Math.sin(ang) * 2.8 + 0.8,
          0.12,
          0.35,
          palette.accentGlow,
          'spark'
        );
      }
    }
  }

  // --- Ghost Recording (Stage Mode) ---
  if (state.mode === 'stage' && !state.isTitleDemo) {
    state.ghostRecordTimer += dt;
    if (state.ghostRecordTimer >= 0.12) {
      state.ghostRecordTimer = 0;
      state.ghostRecording.push({
        t: state.time,
        x: r.x,
        y: r.y,
        sliding: r.sliding ? 1 : 0,
        gliding: r.gliding ? 1 : 0,
      });
    }
  }

  // --- Distance & Stage Finish Check ---
  state.distance += Math.max(0, r.x - prevX);
  if (state.mode === 'stage' && state.stageLength > 0 && r.x >= state.stageLength) {
    state.phase = 'complete';
    state.lightPulse = 0.9;
    state.events.push({ type: 'complete' });
    spawnBirdFlock(state, r.x + 3.0, r.y + 4.0, 6);
  }

  // --- Chasm Fall Detection ---
  const fallFloor = state.camera.y - state.camera.viewHeight * 0.65 - 6.0;
  if (r.y < fallFloor) {
    if (state.isTitleDemo) {
      r.y = 2.0;
      r.vy = 0;
    } else {
      if (handleHazardOrFall(state, true)) return;
    }
  }

  // --- Visual Articulation, Running Dust, Scarf, Birds & Camera ---
  if (r.grounded && !r.sliding) {
    r.runPhase += (r.x - prevX) * 1.35;
    if (Math.random() < dt * 16) {
      spawnParticle(
        state,
        r.x - 0.15,
        r.y + 0.06,
        -r.vx * 0.14 - Math.random() * 1.2,
        0.3 + Math.random() * 0.9,
        0.13 + Math.random() * 0.08,
        0.42,
        palette.terrainCrest,
        'dust'
      );
    }
  }
  const targetLean = r.dashing
    ? 0.38
    : r.gliding
      ? 0.56
      : r.sliding
        ? -0.22
        : r.grounded
          ? Math.atan(r.groundSlope) * 0.75 + 0.14
          : Math.max(-0.32, Math.min(0.32, -r.vy * 0.018));
  r.leanAngle += (targetLean - r.leanAngle) * Math.min(1, dt * 12);
  r.squashX += (1 - r.squashX) * Math.min(1, dt * 12);
  r.squashY += (1 - r.squashY) * Math.min(1, dt * 12);

  updateScarf(state.scarf, r, state.flow, state.time, dt);
  const camGroundY = terrain.solid ? terrain.y : Math.min(r.y, state.camera.y - 2.4);
  updateCamera(state.camera, r, state.flow, camGroundY, dt);
  updateParticles(state, dt);
  updateBirds(state, dt);
}

function handleHazardOrFall(state: RunState, fromChasm = false): boolean {
  if (state.zenMode) {
    // Alto's Odyssey Zen Mode: dissolve gently into light & lift cleanly back onto the horizon!
    const r = state.runner;
    const palette = WORLD_PALETTES[state.worldId];
    let rescueY = state.camera.y + 1.5;
    for (let x = r.x; x < r.x + 28; x += 2) {
      const t = sampleTerrain(state.spans, x);
      if (t.solid) {
        rescueY = t.y + 3.8;
        if (fromChasm) r.x = Math.max(r.x, x);
        break;
      }
    }
    r.y = rescueY;
    r.vy = 7.2;
    r.grounded = false;
    r.diving = false;
    r.gliding = true;
    r.invulnTimer = 1.65;
    r.zenRescueTimer = 0.85;
    r.dashCooldown = 0;
    state.lightPulse = 0.55;
    state.events.push({ type: 'zenRescue' });
    spawnParticle(state, r.x, r.y + 0.8, 0, 0, 0.5, 0.5, palette.accentGlow, 'ring');
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      spawnParticle(
        state,
        r.x,
        r.y + 0.8,
        Math.cos(a) * 4.5,
        Math.sin(a) * 4.5,
        0.15,
        0.48,
        palette.accentGlow,
        'spark'
      );
    }
    return false;
  }

  state.phase = 'fallen';
  state.camera.shake = 0.45;
  state.events.push({ type: 'fall' });
  return true;
}

function updateParticles(state: RunState, dt: number): void {
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'shard') {
      p.vy -= 18 * dt;
    } else if (p.kind === 'dust') {
      p.vx *= 0.96;
      p.vy += 0.4 * dt;
    }
  }
}

function updateBirds(state: RunState, dt: number): void {
  const camX = state.camera.x;
  const camY = state.camera.y;
  for (let i = 0; i < state.birds.length; i++) {
    const b = state.birds[i];
    if (!b.active) continue;
    b.wingPhase += dt * (7.5 + (i % 3) * 1.4);
    b.x += b.vx * dt;
    b.y += (b.vy + Math.sin(b.wingPhase * 0.4) * 0.55) * dt;
    b.vy *= 1 - Math.min(1, dt * 1.2);
    // Recycle birds smoothly ahead of the horizon when they drift far behind
    if (b.x < camX - 38 || b.x > camX + 68 || b.y > camY + 26) {
      if (i < 5) {
        b.x = camX + 26 + i * 5.2;
        b.y = camY + 2.5 + (i % 3) * 2.1;
        b.vx = 4.2 + (i % 3) * 1.1;
        b.vy = 0.1;
      } else {
        b.active = false;
      }
    }
  }
}

export function computeStarsEarned(state: RunState): number {
  if (state.mode !== 'stage' || state.phase !== 'complete') return 0;
  let stars = 1;
  if (state.shardsCollected >= state.shardGoal) stars++;
  if (state.peakFlow >= 0.65) stars++;
  return stars;
}

export function getHudSnapshot(state: RunState): HudSnapshot {
  const progress =
    state.mode === 'stage' && state.stageLength > 0
      ? Math.max(0, Math.min(1, state.runner.x / state.stageLength))
      : 0;
  return {
    phase: state.phase,
    mode: state.mode,
    worldId: state.worldId,
    stageId: state.stageId,
    stageName: state.stageName,
    stageSubtitle: state.stageSubtitle,
    zenMode: state.zenMode,
    progress,
    distance: Math.floor(state.distance),
    shardsCollected: state.shardsCollected,
    shardGoal: state.shardGoal,
    flow: state.flow,
    peakFlow: state.peakFlow,
    somersaultsLanded: state.somersaultsLanded,
    starsEarned: computeStarsEarned(state),
    dashReady: state.runner.dashCooldown <= 0.01,
    gliding: state.runner.gliding,
  };
}
